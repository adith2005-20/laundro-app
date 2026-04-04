import type { PropsWithChildren, ReactNode } from "react";
import { Text, View } from "react-native";

import { Container } from "@/components/container";
import { RoleBadge } from "@/components/role-badge";
import { useUITheme } from "@/lib/ui-theme";

type ScreenShellProps = PropsWithChildren<{
  title: string;
  role: "student" | "worker" | "admin";
  subtitle?: string;
  eyebrow?: string;
  headerAccessory?: ReactNode;
  contentGap?: number;
}>;

export function ScreenShell({
  children,
  title,
  role,
  subtitle,
  eyebrow,
  headerAccessory,
  contentGap = 18,
}: ScreenShellProps) {
  const theme = useUITheme();
  const roleAccent = role === "student"
    ? theme.accentMuted
    : role === "worker"
      ? theme.warningMuted
      : theme.infoMuted;
  const roleEdge = role === "student"
    ? theme.accent
    : role === "worker"
      ? theme.warning
      : theme.info;

  return (
    <Container
      style={{
        backgroundColor: theme.appBg,
      }}
      scrollViewProps={{
        contentContainerStyle: {
          paddingHorizontal: 20,
          paddingTop: 68,
          paddingBottom: 144,
          gap: contentGap,
        },
      }}
    >
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: -48,
          right: -72,
          height: 220,
          width: 220,
          borderRadius: 999,
          backgroundColor: roleAccent,
          opacity: theme.isLight ? 0.34 : 0.18,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 240,
          left: -96,
          height: 240,
          width: 240,
          borderRadius: 999,
          backgroundColor: theme.panelAlt,
          opacity: theme.isLight ? 0.6 : 0.16,
        }}
      />
      <View
        style={{
          position: "relative",
          borderRadius: 34,
          borderCurve: "continuous",
          backgroundColor: theme.panelBg,
          borderWidth: 1,
          borderColor: theme.surfaceStroke,
          paddingHorizontal: 20,
          paddingVertical: 22,
          overflow: "hidden",
          boxShadow: theme.shadow,
          gap: 12,
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 1,
            backgroundColor: theme.isLight ? "rgba(255,255,255,0.72)" : "rgba(255,255,255,0.08)",
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: -48,
            right: -10,
            height: 150,
            width: 150,
            borderRadius: 999,
            backgroundColor: roleAccent,
            opacity: theme.isLight ? 0.88 : 0.34,
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            bottom: -42,
            left: -14,
            height: 118,
            width: 118,
            borderRadius: 999,
            backgroundColor: theme.panelAlt,
            opacity: theme.isLight ? 0.8 : 0.42,
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 16,
            left: 20,
            height: 5,
            width: 60,
            borderRadius: 999,
            backgroundColor: roleEdge,
          }}
        />
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <View style={{ flex: 1, gap: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              {eyebrow ? (
                <Text
                  style={{
                    color: theme.textSoft,
                    fontSize: 12,
                    letterSpacing: 1.1,
                    textTransform: "uppercase",
                    fontFamily: "Inter_700Bold",
                  }}
                >
                  {eyebrow}
                </Text>
              ) : null}
              <RoleBadge role={role} />
            </View>
            <Text
              style={{
                color: theme.text,
                fontSize: 36,
                lineHeight: 40,
                fontFamily: "Inter_900Black",
                maxWidth: 560,
              }}
            >
              {title}
            </Text>
            {subtitle ? (
              <Text
                style={{
                  color: theme.textMuted,
                  fontSize: 15,
                  lineHeight: 22,
                  maxWidth: 520,
                }}
              >
                {subtitle}
              </Text>
            ) : null}
          </View>
          {headerAccessory}
        </View>
      </View>
      {children}
    </Container>
  );
}
