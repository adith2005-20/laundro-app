import { cn } from "heroui-native";
import type { PropsWithChildren } from "react";
import { View, type ViewProps } from "react-native";

import { useUITheme } from "@/lib/ui-theme";

type GlassPanelProps = PropsWithChildren<
  ViewProps & {
    className?: string;
  }
>;

export function GlassPanel({ children, className, style, ...props }: GlassPanelProps) {
  const theme = useUITheme();

  return (
    <View
      className={cn("overflow-hidden rounded-[28px]", className)}
      style={[
        {
          borderRadius: 28,
          borderCurve: "continuous",
          backgroundColor: theme.panelBg,
          borderWidth: 1,
          borderColor: theme.surfaceStroke,
          boxShadow: theme.shadow,
          overflow: "hidden",
        },
        style,
      ]}
      {...props}
    >
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 1,
          backgroundColor: theme.isLight ? "rgba(255,255,255,0.7)" : "rgba(255,255,255,0.08)",
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: -48,
          right: -18,
          height: 120,
          width: 120,
          borderRadius: 999,
          backgroundColor: theme.accentMuted,
          opacity: theme.isLight ? 0.55 : 0.3,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          bottom: -68,
          left: -20,
          height: 136,
          width: 136,
          borderRadius: 999,
          backgroundColor: theme.infoMuted,
          opacity: theme.isLight ? 0.4 : 0.22,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 18,
          left: 18,
          right: 18,
          height: 1,
          backgroundColor: theme.isLight ? "rgba(255,255,255,0.3)" : "rgba(255,255,255,0.03)",
        }}
      />
      {children}
    </View>
  );
}
