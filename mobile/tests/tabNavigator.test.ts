import assert from "node:assert/strict";
import test from "node:test";
import { mountScreen } from "./screenTestHelpers";
import { colors } from "../src/theme/colors";

function mountTabs(platform: "ios" | "android" | "web", access: "member" | "leader" | "admin" | "stale") {
  const userId = "current-user";
  return mountScreen("src/components/TabNavigator.tsx", {
    "@react-navigation/bottom-tabs": {
      createBottomTabNavigator: () => ({ Navigator: "JSTabs", Screen: "JSTab" }),
    },
    "@react-navigation/bottom-tabs/unstable": {
      createNativeBottomTabNavigator: () => ({ Navigator: "NativeTabs", Screen: "NativeTab" }),
    },
    "react-native": { Platform: { OS: platform }, View: "View" },
    "react-native-safe-area-context": {
      SafeAreaView: "SafeAreaView",
      useSafeAreaInsets: () => ({ bottom: 24 }),
    },
    "react-native-screens/experimental": { SafeAreaView: "NativeSafeAreaView" },
    ScheduleScreen: { default: "ScheduleScreen" },
    MonthlySchedulesScreen: { default: "ScheduleScreen" },
    RoomsScreen: { default: "RoomsScreen" },
    MusicScreen: { default: "MusicScreen" },
    ManageMinistryMembersScreen: { default: "ManageMinistryMembersScreen" },
    profileAvatar: { getProfileAvatarUri: () => null },
    useAuthStore: {
      useAuthStore: () => ({
        profile: { role: access === "admin" ? "admin" : "member" },
        session: { user: { id: userId } },
      }),
    },
    useMinistryStore: {
      useMinistryStore: () => ({
        userMinistries: [{ is_leader: access === "leader" || access === "stale" }],
        userMinistriesUserId: access === "stale" ? "previous-user" : userId,
        fetchUserMinistries: () => Promise.resolve(),
      }),
    },
    useNotificationStore: { useNotificationStore: () => 0 },
  });
}

test("only iOS uses system tabs and all platforms open on Escalas", () => {
  for (const platform of ["ios", "android", "web"] as const) {
    const app = mountTabs(platform, "member");
    const ios = platform === "ios";
    const [navigator] = app.findAll(ios ? "NativeTabs" : "JSTabs");
    assert.ok(navigator, platform);
    assert.equal(app.findAll(ios ? "JSTabs" : "NativeTabs").length, 0);
    assert.equal(navigator.props.initialRouteName, "Schedules");
    if (ios) {
      assert.equal(navigator.props.screenOptions.tabBarActiveTintColor, colors.primary);
      assert.equal(navigator.props.screenOptions.tabBarStyle, undefined);
    }
    assert.deepEqual(
      app.findAll(ios ? "NativeTab" : "JSTab").map((screen) => screen.props.name),
      ["Schedules", "Rooms", "Music"],
    );
    app.cleanup();
  }
});

test("JS tabs use ink with gold active and white inactive; Escalas preserves header actions", () => {
  for (const platform of ["android", "web"] as const) {
    const app = mountTabs(platform, "member");
    const options = app.findAll("JSTabs")[0].props.screenOptions;
    assert.equal(options.tabBarStyle.backgroundColor, colors.ink);
    assert.equal(options.tabBarActiveTintColor, colors.highlight);
    assert.equal(options.tabBarInactiveTintColor, colors.inkForeground);
    const header = app.findAll("JSTab")[0].props.options.header();
    const props = header.props.children.props.children.props;
    assert.equal(props.title, "MJCP");
    assert.match(props.subtitle, /Escalas/);
    assert.equal(typeof props.onAvatarPress, "function");
    assert.equal(typeof props.onNotificationPress, "function");
    app.cleanup();
  }
});

test("iOS registers Equipe only for an admin or a leader of the current session", () => {
  for (const access of ["leader", "admin", "stale"] as const) {
    const app = mountTabs("ios", access);
    const routes = app.findAll("NativeTab").map((screen) => screen.props.name);
    assert.equal(routes.includes("ManageMembers"), access !== "stale", access);
    app.cleanup();
  }
});
