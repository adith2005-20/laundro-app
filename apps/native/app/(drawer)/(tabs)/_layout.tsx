import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { useThemeColor } from "heroui-native";

export default function TabLayout() {
  const themeColorForeground = useThemeColor("foreground");
  const themeColorBackground = useThemeColor("background");
  const themeColorAccent = useThemeColor("accent");

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          position: "absolute",
          height: 76,
          left: 14,
          right: 14,
          bottom: 16,
          borderRadius: 28,
          backgroundColor: `${themeColorBackground}F2`,
          borderTopWidth: 0,
          paddingTop: 10,
          paddingBottom: 10,
          paddingHorizontal: 8,
        },
        tabBarActiveTintColor: themeColorAccent,
        tabBarInactiveTintColor: themeColorForeground,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "700",
        },
        sceneStyle: {
          backgroundColor: themeColorBackground,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <Ionicons name="home" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="scanner"
        options={{
          title: "Scan",
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <Ionicons name="scan-circle" size={size + 4} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="schedule"
        options={{
          title: "Schedule",
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <Ionicons name="calendar-clear" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <Ionicons name="person-circle" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
