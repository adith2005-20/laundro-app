import { Ionicons } from "@expo/vector-icons";
import LottieView from "lottie-react-native";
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
import { useUITheme } from "@/lib/ui-theme";

type LaundryStatus = "scheduled" | "submitted" | "washed" | "collected";

type LaundryStatusHeroProps = {
  headline: string;
  subheadline: string;
  status: LaundryStatus;
};

const washingMachineAnimation = require("@/assets/lottie/washing-machine.json");
const successAnimation = require("@/assets/lottie/success-check.json");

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
  const theme = useUITheme();
  const primary = theme.accent;
  const success = theme.success;
  const warning = theme.warning;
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
    <View style={{ width: 160, height: 160, alignItems: "center", justifyContent: "center" }}>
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
            width: 124,
            height: 124,
            borderRadius: 999,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: theme.isLight ? "#FFFFFFCC" : theme.panelAlt,
          },
          pulseStyle,
        ]}
      >
        {status === "submitted" ? (
          <LottieView autoPlay loop source={washingMachineAnimation} style={{ width: 84, height: 84 }} />
        ) : null}
        {status === "washed" ? (
          <LottieView autoPlay loop={false} source={successAnimation} style={{ width: 94, height: 94 }} />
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
  const theme = useUITheme();
  const { height } = useWindowDimensions();
  const heroHeight = Math.max(250, Math.min(312, height * 0.285));
  const tone = status === "washed" || status === "collected"
    ? theme.isLight
      ? "#FDEFD9"
      : "#16221D"
    : theme.isLight
      ? "#FFE8EE"
      : "#24171D";
  const accentBlob = status === "washed" || status === "collected"
    ? theme.isLight
      ? "#FFD68A"
      : "rgba(73, 197, 139, 0.26)"
    : theme.isLight
      ? "#FF8DA4"
      : "rgba(255, 90, 119, 0.28)";

  return (
    <GlassPanel
      style={{
        minHeight: heroHeight,
        padding: 24,
        justifyContent: "space-between",
        backgroundColor: tone,
      }}
    >
      <View
        style={{
          position: "absolute",
          top: -46,
          right: -34,
          width: 196,
          height: 196,
          borderRadius: 999,
          backgroundColor: accentBlob,
        }}
      />
      <View
        style={{
          position: "absolute",
          bottom: -58,
          left: -34,
          width: 164,
          height: 164,
          borderRadius: 999,
          backgroundColor: theme.isLight ? "#FFFFFFB8" : "rgba(255,255,255,0.04)",
        }}
      />

      <View style={{ gap: 10 }}>
        <View
          style={{
            alignSelf: "flex-start",
            borderRadius: 999,
            backgroundColor: theme.isLight ? "#FFFFFFA6" : "rgba(255,255,255,0.08)",
            paddingHorizontal: 12,
            paddingVertical: 7,
          }}
        >
          <Text
            style={{
              color: theme.isLight ? theme.accentText : theme.accentText,
              fontFamily: "Inter_700Bold",
              fontSize: 12,
            }}
          >
            {status}
          </Text>
        </View>
        <Text
          selectable
          style={{
            color: theme.text,
            fontSize: 30,
            lineHeight: 34,
            fontFamily: "Inter_900Black",
            maxWidth: "58%",
          }}
        >
          {headline}
        </Text>
        <Text
          selectable
          style={{
            color: theme.textMuted,
            fontSize: 15,
            lineHeight: 22,
            maxWidth: "58%",
          }}
        >
          {subheadline}
        </Text>
      </View>

      <View style={{ position: "absolute", right: 6, bottom: 8 }}>
        <AnimatedLaundryGlyph status={status} />
      </View>
    </GlassPanel>
  );
}
