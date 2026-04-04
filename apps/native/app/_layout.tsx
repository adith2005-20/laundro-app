import "@/global.css";
import {
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  Inter_900Black,
  useFonts,
} from "@expo-google-fonts/inter";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { HeroUINativeProvider } from "heroui-native";
import { useEffect } from "react";
import { Text, TextInput } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AppThemeProvider } from "@/contexts/app-theme-context";
import { DemoAppProvider } from "@/contexts/demo-app-context";
import { AppNotificationsProvider } from "@/contexts/notifications-context";
import { queryClient } from "@/utils/trpc";

export const unstable_settings = {
  initialRouteName: "(drawer)",
};

function StackLayout() {
  return (
    <Stack screenOptions={{}}>
      <Stack.Screen name="(drawer)" options={{ headerShown: false }} />
      <Stack.Screen name="modal" options={{ title: "Modal", presentation: "modal" }} />
    </Stack>
  );
}

function applyGlobalTypographyDefaults() {
  const NativeText = Text as typeof Text & {
    defaultProps?: { style?: unknown; maxFontSizeMultiplier?: number };
  };
  const NativeTextInput = TextInput as typeof TextInput & {
    defaultProps?: { style?: unknown; maxFontSizeMultiplier?: number };
  };
  const textDefaults = NativeText.defaultProps ?? {};
  const inputDefaults = NativeTextInput.defaultProps ?? {};

  NativeText.defaultProps = {
    ...textDefaults,
    maxFontSizeMultiplier: 1.1,
    style: [{ fontFamily: "Inter_500Medium", color: "#F4F6FB" }, textDefaults.style],
  };

  NativeTextInput.defaultProps = {
    ...inputDefaults,
    maxFontSizeMultiplier: 1.1,
    style: [{ fontFamily: "Inter_500Medium", color: "#F4F6FB" }, inputDefaults.style],
  };
}

function AppBootstrap() {
  const [fontsLoaded] = useFonts({
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    Inter_900Black,
  });

  useEffect(() => {
    if (fontsLoaded) {
      applyGlobalTypographyDefaults();
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) {
    return null;
  }

  return <StackLayout />;
}

export default function Layout() {
  return (
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <KeyboardProvider>
            <AppThemeProvider>
              <HeroUINativeProvider
                config={{
                  devInfo: {
                    stylingPrinciples: false,
                  },
                  textProps: {
                    allowFontScaling: false,
                    maxFontSizeMultiplier: 1.1,
                  },
                }}
              >
                <DemoAppProvider>
                  <AppNotificationsProvider>
                    <AppBootstrap />
                  </AppNotificationsProvider>
                </DemoAppProvider>
              </HeroUINativeProvider>
            </AppThemeProvider>
          </KeyboardProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </QueryClientProvider>
  );
}
