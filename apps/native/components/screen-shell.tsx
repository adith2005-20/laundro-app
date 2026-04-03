import type { PropsWithChildren } from "react";
import { Text, View } from "react-native";

import { Container } from "@/components/container";
import { RoleBadge } from "@/components/role-badge";
import { useUITheme } from "@/lib/ui-theme";

type ScreenShellProps = PropsWithChildren<{
  title: string;
  role: "student" | "worker" | "admin";
}>;

export function ScreenShell({ children, title, role }: ScreenShellProps) {
  const theme = useUITheme();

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
          gap: 16,
        },
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <Text
          style={{
            color: theme.text,
            fontSize: 30,
            lineHeight: 34,
            fontFamily: "Inter_900Black",
            flex: 1,
          }}
        >
          {title}
        </Text>
        <RoleBadge role={role} />
      </View>
      {children}
    </Container>
  );
}
