import type { PropsWithChildren } from "react";
import { Text } from "react-native";

import { GlassPanel } from "@/components/glass-panel";
import { ScreenShell } from "@/components/screen-shell";
import type { AppRole } from "@/lib/app-runtime";
import { useUITheme } from "@/lib/ui-theme";

type AdminAccessGateProps = PropsWithChildren<{
  role: AppRole;
  title: string;
}>;

export function AdminAccessGate({ children, role, title }: AdminAccessGateProps) {
  const theme = useUITheme();

  if (role === "admin") {
    return children;
  }

  return (
    <ScreenShell title={title} role={role}>
      <GlassPanel className="p-5">
        <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold" }}>
          Admin only
        </Text>
        <Text style={{ color: theme.textMuted, lineHeight: 22, marginTop: 12 }}>
          This area is available only to authenticated admins. Switch back to an admin persona or
          sign in with an admin account to continue.
        </Text>
      </GlassPanel>
    </ScreenShell>
  );
}
