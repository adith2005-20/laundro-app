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
          boxShadow: theme.shadow,
        },
        style,
      ]}
      {...props}
    >
      {children}
    </View>
  );
}
