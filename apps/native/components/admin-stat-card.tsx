import { Text, View } from "react-native";

import { GlassPanel } from "@/components/glass-panel";
import { useUITheme } from "@/lib/ui-theme";

type AdminStatCardProps = {
  label: string;
  value: string;
  detail?: string;
  tone?: "default" | "accent" | "warning";
};

export function AdminStatCard({
  label,
  value,
  detail,
  tone = "default",
}: AdminStatCardProps) {
  const theme = useUITheme();

  const accentColor =
    tone === "accent" ? theme.accentText : tone === "warning" ? theme.warning : theme.text;
  const panelColor =
    tone === "accent" ? theme.accentMuted : tone === "warning" ? theme.panelSoft : theme.panelBg;

  return (
    <GlassPanel className="p-4" style={{ backgroundColor: panelColor, flex: 1 }}>
      <View style={{ gap: 8 }}>
        <Text style={{ color: theme.textSoft, fontSize: 13 }}>{label}</Text>
        <Text
          selectable
          style={{
            color: accentColor,
            fontSize: 28,
            fontFamily: "Inter_900Black",
            fontVariant: ["tabular-nums"],
          }}
        >
          {value}
        </Text>
        {detail ? (
          <Text style={{ color: theme.textMuted, lineHeight: 20, minHeight: 40 }}>{detail}</Text>
        ) : null}
      </View>
    </GlassPanel>
  );
}
