import { useMemo } from "react";

import { useAppTheme } from "@/contexts/app-theme-context";

export function useUITheme() {
  const { isLight } = useAppTheme();

  return useMemo(
    () =>
      isLight
        ? {
            isLight,
            appBg: "#FBF7F2",
            panelBg: "#FFFFFF",
            panelAlt: "#F8F2EE",
            panelSoft: "#FFF1F4",
            inputBg: "#F3EEEA",
            text: "#171117",
            textMuted: "#6E6470",
            textSoft: "#8A8088",
            accent: "#FF385C",
            accentMuted: "#FFE2E8",
            accentText: "#B4234A",
            success: "#1F9D68",
            successMuted: "#E7F7F0",
            warning: "#D97706",
            borderSoft: "rgba(23, 17, 23, 0.06)",
            shadow: "0 12px 30px rgba(33, 35, 38, 0.08)",
            tabBarBg: "#FFFFFFF2",
          }
        : {
            isLight,
            appBg: "#0E1014",
            panelBg: "#171A20",
            panelAlt: "#1F232C",
            panelSoft: "#261C24",
            inputBg: "#232730",
            text: "#F6F7FB",
            textMuted: "#B0B6C2",
            textSoft: "#838C99",
            accent: "#FF5A77",
            accentMuted: "#3A2430",
            accentText: "#FFC7D2",
            success: "#49C58B",
            successMuted: "#173127",
            warning: "#F2A53A",
            borderSoft: "rgba(255, 255, 255, 0.06)",
            shadow: "0 18px 38px rgba(0, 0, 0, 0.34)",
            tabBarBg: "#171A20F2",
          },
    [isLight],
  );
}
