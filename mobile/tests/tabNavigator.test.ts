import assert from "node:assert/strict";
import test from "node:test";
import { mountScreen } from "./screenTestHelpers";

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
    assert.deepEqual(
      app.findAll(ios ? "NativeTab" : "JSTab").map((screen) => screen.props.name),
      ["Schedules", "Rooms", "Music"],
    );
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
