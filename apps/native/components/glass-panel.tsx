import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { cn, useThemeColor } from "heroui-native";
import type { PropsWithChildren } from "react";
import { View, type ViewProps } from "react-native";

type GlassPanelProps = PropsWithChildren<
  ViewProps & {
    className?: string;
  }
>;

export function GlassPanel({ children, className, style, ...props }: GlassPanelProps) {
  const background = useThemeColor("background");
  const liquidGlassAvailable = isLiquidGlassAvailable();

  if (liquidGlassAvailable) {
    return (
      <GlassView
        glassEffectStyle="regular"
        tintColor={background}
        className={cn("overflow-hidden rounded-[28px]", className)}
        style={style}
        {...props}
      >
        {children}
      </GlassView>
    );
  }

  return (
    <View
      className={cn("overflow-hidden rounded-[28px] border border-white/15 bg-white/10", className)}
      style={style}
      {...props}
    >
      {children}
    </View>
  );
}
