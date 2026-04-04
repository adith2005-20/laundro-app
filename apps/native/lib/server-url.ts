import { env } from "@laundro/env/native";
import { Platform } from "react-native";

function isIpAddress(value: string) {
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(value);
}

export function getServerBaseUrl() {
  const configuredUrl = new URL(env.EXPO_PUBLIC_SERVER_URL);

  if (Platform.OS !== "web" || typeof window === "undefined") {
    return configuredUrl.origin;
  }

  const currentHostname = window.location.hostname;
  if (configuredUrl.hostname === "localhost" || configuredUrl.hostname === "127.0.0.1" || isIpAddress(configuredUrl.hostname)) {
    configuredUrl.hostname = currentHostname;
  }

  return configuredUrl.origin;
}
