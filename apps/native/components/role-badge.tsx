import { Text, View } from "react-native";

import { useUITheme } from "@/lib/ui-theme";

type RoleBadgeProps = {
  role: "student" | "worker" | "admin";
};

const roleLabels = {
  student: "Student",
  worker: "Worker",
  admin: "Admin",
} as const;

export function RoleBadge({ role }: RoleBadgeProps) {
  const theme = useUITheme();
  const colors = role === "student"
    ? { backgroundColor: theme.accentMuted, textColor: theme.accentText }
    : role === "worker"
      ? { backgroundColor: theme.warningMuted, textColor: theme.warning }
      : { backgroundColor: theme.infoMuted, textColor: theme.info };

  return (
    <View
      style={{
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: colors.backgroundColor,
        borderWidth: 1,
        borderColor: theme.isLight ? "rgba(28, 19, 12, 0.06)" : "rgba(255,255,255,0.08)",
      }}
    >
      <Text
        style={{
          color: colors.textColor,
          fontFamily: "Inter_700Bold",
          fontSize: 12,
          letterSpacing: 0.5,
          textTransform: "uppercase",
        }}
      >
        {roleLabels[role]}
      </Text>
    </View>
  );
}
