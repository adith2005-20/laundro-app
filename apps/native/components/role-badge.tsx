import { Text, View } from "react-native";

import { useUITheme } from "@/lib/ui-theme";

type RoleBadgeProps = {
  role: "student" | "worker" | "admin";
};

const roleStyles = {
  student: {
    backgroundColor: "#FFE9EF",
    textColor: "#B4234A",
    label: "Student",
  },
  worker: {
    backgroundColor: "#FFF1DE",
    textColor: "#A35A00",
    label: "Worker",
  },
  admin: {
    backgroundColor: "#E7F7F0",
    textColor: "#156F52",
    label: "Admin",
  },
} as const;

export function RoleBadge({ role }: RoleBadgeProps) {
  const theme = useUITheme();
  const style = roleStyles[role];

  return (
    <View
      style={{
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: theme.isLight ? style.backgroundColor : theme.panelAlt,
      }}
    >
      <Text
        style={{
          color: theme.isLight ? style.textColor : theme.textMuted,
          fontFamily: "Inter_700Bold",
          fontSize: 13,
        }}
      >
        {style.label}
      </Text>
    </View>
  );
}
