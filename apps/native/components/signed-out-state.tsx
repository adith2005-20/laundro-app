import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { EmptyStatePanel } from "@/components/app-primitives";
import { useUITheme } from "@/lib/ui-theme";

export function SignedOutState({
  title = "Sign in required",
  message = "Use the Profile tab to sign in and continue.",
}: {
  title?: string;
  message?: string;
}) {
  const theme = useUITheme();

  return (
    <View style={{ gap: 16 }}>
      <EmptyStatePanel
        icon="lock-closed-outline"
        title={title}
        message={message}
        tone="info"
      />
      <Pressable
        onPress={() => router.push("/profile")}
        style={{
          borderRadius: 22,
          borderCurve: "continuous",
          backgroundColor: theme.accent,
          alignItems: "center",
          paddingVertical: 16,
          boxShadow: theme.shadow,
        }}
      >
        <Text
          style={{
            color: "#FFFFFF",
            fontSize: 15,
            fontFamily: "Inter_800ExtraBold",
          }}
        >
          Open Profile
        </Text>
      </Pressable>
    </View>
  );
}
