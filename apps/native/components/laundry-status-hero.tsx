import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useThemeColor } from "heroui-native";
import { useEffect } from "react";
import { Text, View, useWindowDimensions } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { GlassPanel } from "@/components/glass-panel";

type LaundryStatus = "scheduled" | "submitted" | "washed" | "collected";

type LaundryStatusHeroProps = {
  headline: string;
  subheadline: string;
  status: LaundryStatus;
};

function OrbitingBadge({ color, delay }: { color: string; delay: number }) {
  const spin = useSharedValue(0);

  useEffect(() => {
    spin.value = withRepeat(
      withTiming(1, {
        duration: 4800 + delay,
        easing: Easing.linear,
      }),
      -1,
      false,
    );
  }, [delay, spin]);

  const orbitStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.value * 360}deg` }],
  }));

  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          inset: 0,
          alignItems: "center",
          justifyContent: "center",
        },
        orbitStyle,
      ]}
    >
      <View
        style={{
          width: 16,
          height: 16,
          borderRadius: 999,
          backgroundColor: color,
          position: "absolute",
          top: 8,
        }}
      />
    </Animated.View>
  );
}

function AnimatedLaundryGlyph({ status }: { status: LaundryStatus }) {
  const primary = useThemeColor("accent");
  const success = useThemeColor("success");
  const warning = "#F59E0B";
  const pulse = useSharedValue(1);

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(1.08, { duration: 900, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [pulse]);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  const shellColor = status === "washed" || status === "collected" ? success : primary;

  return (
    <View style={{ width: 180, height: 180, alignItems: "center", justifyContent: "center" }}>
      {status === "submitted" ? (
        <>
          <OrbitingBadge color={primary} delay={0} />
          <OrbitingBadge color={warning} delay={900} />
          <OrbitingBadge color={success} delay={1700} />
        </>
      ) : null}

      <Animated.View
        style={[
          {
            width: 128,
            height: 128,
            borderRadius: 999,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: `${shellColor}22`,
            borderWidth: 1,
            borderColor: `${shellColor}44`,
          },
          pulseStyle,
        ]}
      >
        {status === "submitted" ? (
          <MaterialCommunityIcons name="washing-machine" size={62} color={primary} />
        ) : null}
        {status === "washed" ? (
          <MaterialCommunityIcons name="tshirt-crew-outline" size={62} color={success} />
        ) : null}
        {status === "collected" ? (
          <Ionicons name="checkmark-done-circle-outline" size={62} color={success} />
        ) : null}
        {status === "scheduled" ? (
          <Ionicons name="calendar-clear-outline" size={62} color={warning} />
        ) : null}
      </Animated.View>
    </View>
  );
}

export function LaundryStatusHero({
  headline,
  subheadline,
  status,
}: LaundryStatusHeroProps) {
  const foreground = useThemeColor("foreground");
  const muted = useThemeColor("muted");
  const { height } = useWindowDimensions();
  const heroHeight = Math.max(260, Math.min(340, height * 0.32));

  return (
    <GlassPanel
      style={{
        minHeight: heroHeight,
        padding: 24,
        justifyContent: "space-between",
        backgroundColor: "rgba(17, 24, 39, 0.18)",
      }}
    >
      <View
        style={{
          position: "absolute",
          top: -40,
          right: -20,
          width: 180,
          height: 180,
          borderRadius: 999,
          backgroundColor: "rgba(59, 130, 246, 0.18)",
        }}
      />
      <View
        style={{
          position: "absolute",
          bottom: -50,
          left: -30,
          width: 160,
          height: 160,
          borderRadius: 999,
          backgroundColor: "rgba(16, 185, 129, 0.18)",
        }}
      />

      <View style={{ gap: 8 }}>
        <Text
          selectable
          style={{
            color: foreground,
            fontSize: 30,
            lineHeight: 34,
            fontWeight: "800",
            maxWidth: "74%",
          }}
        >
          {headline}
        </Text>
        <Text selectable style={{ color: muted, fontSize: 15, lineHeight: 22, maxWidth: "74%" }}>
          {subheadline}
        </Text>
      </View>

      <View style={{ position: "absolute", right: 8, bottom: 8 }}>
        <AnimatedLaundryGlyph status={status} />
      </View>
    </GlassPanel>
  );
}
