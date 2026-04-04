import { Pressable, Text } from "react-native";

import { useUITheme } from "@/lib/ui-theme";

type AdminFilterChipProps = {
  label: string;
  active: boolean;
  onPress: () => void;
  tone?: "default" | "priority";
};

export function AdminFilterChip({
  label,
  active,
  onPress,
  tone = "default",
}: AdminFilterChipProps) {
  const theme = useUITheme();
  const isPriority = tone === "priority";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Filter by ${label}`}
      onPress={onPress}
      style={{
        borderRadius: 999,
        borderCurve: "continuous",
        backgroundColor: active
          ? isPriority
            ? theme.panelSoft
            : theme.accent
          : theme.panelAlt,
        paddingHorizontal: 14,
        paddingVertical: 10,
      }}
    >
      <Text
        style={{
          color: active
            ? isPriority
              ? theme.accentText
              : "#FFFFFF"
            : theme.text,
          fontFamily: "Inter_700Bold",
          fontSize: 13,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
