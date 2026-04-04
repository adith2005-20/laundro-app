import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, Text, View } from "react-native";

import { GlassPanel } from "@/components/glass-panel";
import { useUITheme } from "@/lib/ui-theme";

type IconName = ComponentProps<typeof Ionicons>["name"];
type Tone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";

function getToneColors(theme: ReturnType<typeof useUITheme>, tone: Tone) {
  switch (tone) {
    case "accent":
      return {
        bg: theme.accentMuted,
        fg: theme.accentText,
      };
    case "success":
      return {
        bg: theme.successMuted,
        fg: theme.success,
      };
    case "warning":
      return {
        bg: theme.warningMuted,
        fg: theme.warning,
      };
    case "danger":
      return {
        bg: theme.dangerMuted,
        fg: theme.danger,
      };
    case "info":
      return {
        bg: theme.infoMuted,
        fg: theme.info,
      };
    default:
      return {
        bg: theme.panelAlt,
        fg: theme.text,
      };
  }
}

export function SectionHeading({
  eyebrow,
  title,
  detail,
  actionLabel,
  onAction,
}: {
  eyebrow?: string;
  title: string;
  detail?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const theme = useUITheme();

  return (
    <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start", justifyContent: "space-between" }}>
      <View style={{ flex: 1, gap: 6 }}>
        {eyebrow ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View
              style={{
                height: 7,
                width: 7,
                borderRadius: 999,
                backgroundColor: theme.accent,
              }}
            />
            <Text
              style={{
                color: theme.textSoft,
                fontSize: 11,
                letterSpacing: 1,
                textTransform: "uppercase",
                fontFamily: "Inter_700Bold",
              }}
            >
              {eyebrow}
            </Text>
          </View>
        ) : null}
        <Text
          style={{
            color: theme.text,
            fontSize: 23,
            fontFamily: "Inter_800ExtraBold",
          }}
        >
          {title}
        </Text>
        {detail ? (
          <Text style={{ color: theme.textMuted, lineHeight: 21 }}>
            {detail}
          </Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          style={{
            borderRadius: 999,
            backgroundColor: theme.panelAlt,
            paddingHorizontal: 14,
            paddingVertical: 10,
            borderWidth: 1,
            borderColor: theme.surfaceStroke,
          }}
        >
          <Text style={{ color: theme.text, fontFamily: "Inter_700Bold", fontSize: 13 }}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function StatusPill({
  label,
  tone = "neutral",
  icon,
}: {
  label: string;
  tone?: Tone;
  icon?: IconName;
}) {
  const theme = useUITheme();
  const colors = getToneColors(theme, tone);

  return (
    <View
      style={{
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 7,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 8,
        backgroundColor: colors.bg,
        borderWidth: 1,
        borderColor: theme.isLight ? "rgba(28, 19, 12, 0.06)" : "rgba(255,255,255,0.08)",
      }}
    >
      {icon ? <Ionicons name={icon} size={14} color={colors.fg} /> : null}
      <Text style={{ color: colors.fg, fontFamily: "Inter_700Bold", fontSize: 12 }}>
        {label}
      </Text>
    </View>
  );
}

export function MetricTile({
  label,
  value,
  detail,
  tone = "neutral",
  icon,
}: {
  label: string;
  value: string;
  detail?: string;
  tone?: Tone;
  icon?: IconName;
}) {
  const theme = useUITheme();
  const colors = getToneColors(theme, tone);
  const valueFontSize = value.length > 20 ? 17 : value.length > 12 ? 21 : 28;

  return (
    <GlassPanel style={{ flex: 1, minHeight: 148, padding: 16, gap: 12 }}>
      <View
        style={{
          height: 4,
          width: 42,
          borderRadius: 999,
          backgroundColor: colors.fg,
          opacity: 0.85,
        }}
      />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <Text
          style={{
            color: theme.textSoft,
            fontSize: 12,
            letterSpacing: 0.6,
            textTransform: "uppercase",
            fontFamily: "Inter_700Bold",
          }}
        >
          {label}
        </Text>
        {icon ? (
          <View
            style={{
              height: 30,
              width: 30,
              borderRadius: 999,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.bg,
            }}
          >
            <Ionicons name={icon} size={16} color={colors.fg} />
          </View>
        ) : null}
      </View>
      <Text
        numberOfLines={2}
        style={{
          color: theme.text,
          fontSize: valueFontSize,
          lineHeight: valueFontSize + 4,
          fontFamily: "Inter_900Black",
        }}
      >
        {value}
      </Text>
      {detail ? (
        <Text style={{ color: theme.textMuted, fontSize: 13, lineHeight: 19 }}>
          {detail}
        </Text>
      ) : null}
    </GlassPanel>
  );
}

export function InlineBanner({
  tone = "info",
  title,
  detail,
  icon,
}: {
  tone?: Tone;
  title: string;
  detail?: string;
  icon?: IconName;
}) {
  const theme = useUITheme();
  const colors = getToneColors(theme, tone);

  return (
    <View
      style={{
        borderRadius: 26,
        backgroundColor: colors.bg,
        paddingLeft: 22,
        paddingRight: 16,
        paddingVertical: 14,
        gap: 6,
        borderWidth: 1,
        borderColor: theme.isLight ? "rgba(28, 19, 12, 0.06)" : "rgba(255,255,255,0.08)",
        overflow: "hidden",
      }}
    >
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 14,
          bottom: 14,
          left: 12,
          width: 4,
          borderRadius: 999,
          backgroundColor: colors.fg,
          opacity: 0.9,
        }}
      />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        {icon ? <Ionicons name={icon} size={16} color={colors.fg} /> : null}
        <Text style={{ color: colors.fg, fontFamily: "Inter_800ExtraBold", fontSize: 14 }}>
          {title}
        </Text>
      </View>
      {detail ? (
        <Text style={{ color: theme.isLight ? "#5F5148" : theme.textMuted, lineHeight: 20 }}>
          {detail}
        </Text>
      ) : null}
    </View>
  );
}

export function EmptyStatePanel({
  icon,
  title,
  message,
  tone = "neutral",
  actionLabel,
  onAction,
}: {
  icon: IconName;
  title: string;
  message: string;
  tone?: Tone;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const theme = useUITheme();
  const colors = getToneColors(theme, tone);

  return (
    <GlassPanel style={{ padding: 18, gap: 14 }}>
      <View
        style={{
          height: 44,
          width: 44,
          borderRadius: 999,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.bg,
        }}
      >
        <Ionicons name={icon} size={20} color={colors.fg} />
      </View>
      <View style={{ gap: 6 }}>
        <Text style={{ color: theme.text, fontSize: 18, fontFamily: "Inter_800ExtraBold" }}>
          {title}
        </Text>
        <Text style={{ color: theme.textMuted, lineHeight: 21 }}>
          {message}
        </Text>
      </View>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          style={{
            alignSelf: "flex-start",
            borderRadius: 999,
            backgroundColor: theme.panelAlt,
            paddingHorizontal: 14,
            paddingVertical: 10,
          }}
        >
          <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </GlassPanel>
  );
}

function SkeletonBlock({
  width = "100%",
  height,
  radius = 18,
}: {
  width?: number | `${number}%` | "100%";
  height: number;
  radius?: number;
}) {
  const theme = useUITheme();
  const opacity = useRef(new Animated.Value(theme.isLight ? 0.55 : 0.42)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: theme.isLight ? 0.92 : 0.72,
          duration: 780,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: theme.isLight ? 0.55 : 0.42,
          duration: 780,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );

    loop.start();

    return () => {
      loop.stop();
    };
  }, [opacity, theme.isLight]);

  return (
    <Animated.View
      style={{
        width,
        height,
        borderRadius: radius,
        backgroundColor: theme.isLight ? "#E8DDCE" : "#272B25",
        opacity,
      }}
    />
  );
}

export function LoadingPanel({
  title = "Loading",
  message = "Pulling the latest laundry data for this view.",
}: {
  title?: string;
  message?: string;
}) {
  const theme = useUITheme();

  return (
    <GlassPanel style={{ padding: 18, gap: 16 }}>
      <View style={{ gap: 10 }}>
        <SkeletonBlock width="32%" height={14} radius={999} />
        <SkeletonBlock width="68%" height={28} radius={14} />
        <SkeletonBlock width="56%" height={16} radius={10} />
      </View>
      <View
        style={{
          borderRadius: 28,
          backgroundColor: theme.panelAlt,
          padding: 16,
          gap: 14,
        }}
      >
        <SkeletonBlock width="100%" height={184} radius={24} />
        <View style={{ gap: 12 }}>
          <SkeletonBlock width="48%" height={18} radius={10} />
          <SkeletonBlock width="100%" height={14} radius={10} />
          <SkeletonBlock width="84%" height={14} radius={10} />
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1, gap: 10 }}>
          <SkeletonBlock width="100%" height={112} radius={24} />
        </View>
        <View style={{ flex: 1, gap: 10 }}>
          <SkeletonBlock width="100%" height={112} radius={24} />
        </View>
      </View>
      <View style={{ gap: 10 }}>
        <Text style={{ color: theme.textSoft, fontSize: 12, fontFamily: "Inter_700Bold" }}>
          {title}
        </Text>
        <Text style={{ color: theme.textMuted, lineHeight: 21 }}>
          {message}
        </Text>
      </View>
    </GlassPanel>
  );
}
