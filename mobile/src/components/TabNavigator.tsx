import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeBottomTabNavigator } from "@react-navigation/bottom-tabs/unstable";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { CalendarDays, DoorOpen, Music, Users } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { SafeAreaView as NativeSafeAreaView } from "react-native-screens/experimental";
import ScheduleScreen from "../screens/app/MonthlySchedulesScreen";
import ManageMinistryMembersScreen from "../screens/app/ManageMinistryMembersScreen";
import MusicScreen from "../screens/app/MusicScreen";
import RoomsScreen from "../screens/app/RoomsScreen";
import { useAuthStore } from "../stores/useAuthStore";
import { useMinistryStore } from "../stores/useMinistryStore";
import { useNotificationStore } from "../stores/useNotificationStore";
import type { MainTabParamList, RootStackParamList } from "../types/navigation";
import { getProfileAvatarUri } from "../utils/profileAvatar";
import HeaderPrimary from "./Header/HeaderPrimary";
import NotificationsModal from "./utils/NotificationsModal";
import { useColors } from "../theme/useColors";

const Tab = createBottomTabNavigator<MainTabParamList>();
const NativeTab = Platform.OS === "ios" ? createNativeBottomTabNavigator<MainTabParamList>() : null;

const tabs = [
  { name: "Schedules", label: "Escalas", component: ScheduleScreen, Icon: CalendarDays, symbol: "calendar" },
  { name: "Rooms", label: "Salas", component: RoomsScreen, Icon: DoorOpen, symbol: "door.left.hand.open" },
  { name: "Music", label: "Músicas", component: MusicScreen, Icon: Music, symbol: "music.note" },
  { name: "ManageMembers", label: "Equipe", component: ManageMinistryMembersScreen, Icon: Users, symbol: "person.2" },
] as const;

export default function TabNavigator() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { profile, session } = useAuthStore();
  const { userMinistries, userMinistriesUserId, error, fetchUserMinistries } = useMinistryStore();
  const unreadCount = useNotificationStore((state) => state.unreadCount);
  const [notificationsVisible, setNotificationsVisible] = useState(false);
  useEffect(() => {
    if (session?.user?.id) void fetchUserMinistries();
  }, [fetchUserMinistries, session?.user?.id]);
  const showTeam = profile?.role === "admin" ||
    (!error && userMinistriesUserId === session?.user?.id && userMinistries.some((ministry) => ministry.is_leader));
  const visibleTabs = tabs.filter(({ name }) => name !== "ManageMembers" || showTeam);

  function renderHeader(title: string) {
    const content = (
      <View style={{ paddingHorizontal: 20, paddingTop: 10 }}>
        <HeaderPrimary
          title={title === "Escalas" ? "MJCP" : title}
          subtitle={title === "Escalas" ? "Juntos para servir · Escalas" : undefined}
          avatarUri={getProfileAvatarUri(profile?.avatar_url) ?? undefined}
          avatarLabel={profile?.full_name ?? undefined}
          notificationUnreadCount={unreadCount}
          onAvatarPress={() => navigation.navigate("Profile")}
          onNotificationPress={() => setNotificationsVisible(true)}
        />
      </View>
    );
    const style = { backgroundColor: colors.surface };

    return NativeTab ? (
      <NativeSafeAreaView
        edges={{ top: true, left: true, right: true }}
        style={{ ...style, flex: 0 }}
      >
        {content}
      </NativeSafeAreaView>
    ) : (
      <SafeAreaView edges={["top", "left", "right"]} style={style}>
        {content}
      </SafeAreaView>
    );
  }

  return (
    <>
      {NativeTab ? (
        <NativeTab.Navigator
          initialRouteName="Schedules"
          screenOptions={{
            lazy: true,
            // iOS 26 owns the glass background; neutral tint follows system contrast.
            tabBarActiveTintColor: colors.primary,
            // The screen layout already reserves the native tab bar inset.
            overrideScrollViewContentInsetAdjustmentBehavior: false,
          }}
          screenLayout={({ children }) => (
            <NativeSafeAreaView edges={{ bottom: true }} style={{ backgroundColor: colors.background }}>
              {children}
            </NativeSafeAreaView>
          )}
        >
          {visibleTabs.map(({ name, label, component, symbol }) => (
            <NativeTab.Screen
              key={name}
              name={name}
              component={component}
              options={{
                header: () => renderHeader(label),
                tabBarLabel: label,
                tabBarIcon: { type: "sfSymbol", name: symbol },
              }}
            />
          ))}
        </NativeTab.Navigator>
      ) : (
        <Tab.Navigator
          initialRouteName="Schedules"
          screenOptions={{
            tabBarActiveTintColor: colors.highlight,
            tabBarInactiveTintColor: colors.inkForeground,
            tabBarStyle: {
              backgroundColor: colors.ink,
              borderTopWidth: 1,
              borderTopColor: colors.ink,
              height: 45 + (insets.bottom > 0 ? insets.bottom : 24),
            },
            tabBarLabelStyle: { fontSize: 12 },
          }}
        >
          {visibleTabs.map(({ name, label, component, Icon }) => (
            <Tab.Screen
              key={name}
              name={name}
              component={component}
              options={{
                header: () => renderHeader(label),
                tabBarLabel: label,
                tabBarIcon: ({ color, size }) => <Icon color={color} size={size} />,
              }}
            />
          ))}
        </Tab.Navigator>
      )}
      <NotificationsModal visible={notificationsVisible} onDismiss={() => setNotificationsVisible(false)} />
    </>
  );
}
