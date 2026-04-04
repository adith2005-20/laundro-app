import type { PropsWithChildren, ReactNode } from "react";
import { View } from "react-native";

import { Container } from "@/components/container";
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
  title: _title,
  role: _role,
  subtitle: _subtitle,
  eyebrow: _eyebrow,
  headerAccessory: _headerAccessory,
  contentGap = 18,
}: ScreenShellProps) {
  const theme = useUITheme();

  return (
    <Container
      style={{
        backgroundColor: theme.appBg,
      }}
      scrollViewProps={{
        contentContainerStyle: {
          paddingHorizontal: 20,
          paddingTop: 18,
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
          backgroundColor: theme.accentMuted,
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
      {children}
    </Container>
  );
}
