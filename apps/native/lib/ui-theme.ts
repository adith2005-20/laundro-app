import { useMemo } from "react";

import { useAppTheme } from "@/contexts/app-theme-context";

export function useUITheme() {
  const { isLight } = useAppTheme();

  return useMemo(
    () =>
      isLight
        ? {
            isLight,
            appBg: "#F7F1E9",
            panelBg: "#FFF8EF",
            panelAlt: "#F1E7D8",
            panelSoft: "#FAE7DE",
            inputBg: "#EFE2D2",
            text: "#16120D",
            textMuted: "#6B6054",
            textSoft: "#918578",
            accent: "#D9653B",
            accentMuted: "#F7DCCF",
            accentText: "#7E2F1D",
            success: "#247E61",
            successMuted: "#DBF0E8",
            warning: "#B87A24",
            warningMuted: "#F8E4BF",
            danger: "#C4515A",
            dangerMuted: "#F8DFE3",
            info: "#426EAA",
            infoMuted: "#E3ECF8",
            borderSoft: "rgba(28, 19, 12, 0.08)",
            surfaceStroke: "rgba(28, 19, 12, 0.08)",
            shadow: "0 18px 34px rgba(47, 31, 18, 0.08)",
            tabBarBg: "#FFF8EFF2",
          }
        : {
            isLight,
            appBg: "#0F110F",
            panelBg: "#171915",
            panelAlt: "#1F231E",
            panelSoft: "#261E1C",
            inputBg: "#232620",
            text: "#F6F1E7",
            textMuted: "#BBB1A4",
            textSoft: "#8F887D",
            accent: "#FF835A",
            accentMuted: "#40231C",
            accentText: "#FFD8C9",
            success: "#58C592",
            successMuted: "#183126",
            warning: "#E0A64A",
            warningMuted: "#332714",
            danger: "#F2838A",
            dangerMuted: "#392226",
            info: "#8CB8F2",
            infoMuted: "#1B2A3A",
            borderSoft: "rgba(255, 255, 255, 0.06)",
            surfaceStroke: "rgba(255, 255, 255, 0.08)",
            shadow: "0 28px 44px rgba(0, 0, 0, 0.38)",
            tabBarBg: "#171915F0",
          },
    [isLight],
  );
}
