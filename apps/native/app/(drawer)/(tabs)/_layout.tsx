import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";

import { useDemoApp } from "@/contexts/demo-app-context";
import { authClient } from "@/lib/auth-client";
import { useUITheme } from "@/lib/ui-theme";

export default function TabLayout() {
  const theme = useUITheme();
  const { data: session } = authClient.useSession();
  const demo = useDemoApp();
  const liveRole = (session?.user as { role?: "student" | "worker" | "admin" } | undefined)?.role;
  const role = liveRole ?? demo.currentUser.role;
  const activeBackground = role === "student"
    ? theme.accentMuted
    : role === "worker"
      ? theme.warningMuted
      : theme.infoMuted;

  const tabConfig = {
    student: {
      index: { title: "Home", icon: "home" as const },
      forum: { title: "Forum", icon: "chatbubbles" as const },
      scanner: { title: "Collect", icon: "scan" as const },
      schedule: { title: "Schedule", icon: "calendar-clear" as const },
      profile: { title: "Profile", icon: "person-circle" as const },
    },
    worker: {
      index: { title: "Board", icon: "grid" as const },
      forum: { title: "Forum", icon: "chatbubbles" as const },
      scanner: { title: "Scan", icon: "scan" as const },
      schedule: { title: "Ops", icon: "layers" as const },
      profile: { title: "Account", icon: "person-circle" as const },
    },
    admin: {
      index: { title: "Overview", icon: "stats-chart" as const },
      forum: { title: "Forum", icon: "chatbubbles" as const },
      scanner: { title: "Assign", icon: "barcode" as const },
      schedule: { title: "Calendar", icon: "calendar-clear" as const },
      profile: { title: "Admin", icon: "shield-checkmark" as const },
    },
  }[role];

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          position: "absolute",
          left: 16,
          right: 16,
          bottom: 18,
          height: 80,
          borderRadius: 28,
          backgroundColor: theme.tabBarBg,
          borderTopWidth: 0,
          borderWidth: 1,
          borderColor: theme.surfaceStroke,
          paddingTop: 10,
          paddingBottom: 10,
          paddingHorizontal: 10,
          boxShadow: theme.shadow,
        },
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: theme.textMuted,
        tabBarActiveBackgroundColor: activeBackground,
        tabBarLabelStyle: {
          fontSize: 11,
          fontFamily: "Inter_700Bold",
          marginTop: -1,
        },
        sceneStyle: {
          backgroundColor: theme.appBg,
        },
        tabBarItemStyle: {
          borderRadius: 20,
          marginHorizontal: 3,
        },
        tabBarIconStyle: {
          marginBottom: 1,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: tabConfig.index.title,
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <Ionicons name={tabConfig.index.icon} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="forum/index"
        options={{
          title: tabConfig.forum.title,
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <Ionicons name={tabConfig.forum.icon} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="forum/[postId]"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="scanner"
        options={{
          title: tabConfig.scanner.title,
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <Ionicons name={tabConfig.scanner.icon} size={size + 2} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="schedule"
        options={{
          title: tabConfig.schedule.title,
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <Ionicons name={tabConfig.schedule.icon} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: tabConfig.profile.title,
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <Ionicons name={tabConfig.profile.icon} size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
