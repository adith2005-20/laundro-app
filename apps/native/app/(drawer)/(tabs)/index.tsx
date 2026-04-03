import { useQuery } from "@tanstack/react-query";
import { Text, View } from "react-native";

import { GlassPanel } from "@/components/glass-panel";
import { LaundryStatusHero } from "@/components/laundry-status-hero";
import { RoleBadge } from "@/components/role-badge";
import { ScreenShell } from "@/components/screen-shell";
import { useDemoApp } from "@/contexts/demo-app-context";
import { authClient } from "@/lib/auth-client";
import { formatHumanDate, getScheduleCopy, getTodayDate, type LaundryStatus } from "@/lib/app-runtime";
import { useUITheme } from "@/lib/ui-theme";
import { trpc } from "@/utils/trpc";

function DashboardCard({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  const theme = useUITheme();
  return (
    <GlassPanel className="flex-1 p-4">
      <Text style={{ color: theme.textSoft, fontSize: 13 }}>{label}</Text>
      <Text style={{ color: theme.text, fontSize: 28, fontFamily: "Inter_900Black", marginTop: 8 }}>
        {value}
      </Text>
    </GlassPanel>
  );
}

export default function HomeScreen() {
  const theme = useUITheme();
  const { data: session } = authClient.useSession();
  const demo = useDemoApp();
  const liveRole = (session?.user as { role?: "student" | "worker" | "admin" } | undefined)?.role;
  const role = liveRole ?? demo.currentUser.role;
  const isLive = !!session?.user;

  const liveStudentSummary = useQuery(
    trpc.studentHomeSummary.queryOptions(undefined, {
      enabled: isLive && role === "student",
    }),
  );
  const liveAdminStats = useQuery(
    trpc.adminDashboardStats.queryOptions(undefined, {
      enabled: isLive && role === "admin",
    }),
  );
  const liveAdminUsers = useQuery(
    trpc.adminListUsers.queryOptions(undefined, {
      enabled: isLive && role === "admin",
    }),
  );
  const liveAdminGrievances = useQuery(
    trpc.adminListGrievances.queryOptions(undefined, {
      enabled: isLive && role === "admin",
    }),
  );

  if (role === "student") {
    const demoTag = demo.tags.find(
      (item) => item.assignedUserId === demo.currentUser.id && item.status === "assigned",
    );
    const demoSchedule = demo.schedules
      .filter(
        (item) =>
          item.block === demo.currentUser.block &&
          item.roomNumber === demo.currentUser.roomNumber &&
          item.serviceDate >= getTodayDate(),
      )
      .sort((left, right) => left.serviceDate.localeCompare(right.serviceDate))[0];
    const demoLatestOrder = demo.orders
      .filter((item) => item.userId === demo.currentUser.id)
      .sort((left, right) => right.serviceDate.localeCompare(left.serviceDate))[0];
    const summary = isLive ? liveStudentSummary.data : null;
    const headline = isLive
      ? summary?.statusCard.headline ?? "Loading..."
      : getScheduleCopy(demoSchedule?.serviceDate ?? null).headline;
    const subheadline = isLive
      ? summary?.statusCard.subheadline ?? "Fetching your latest cycle."
      : getScheduleCopy(demoSchedule?.serviceDate ?? null).subheadline;
    const status = (isLive
      ? summary?.statusCard.status
      : demoLatestOrder?.status ?? "scheduled") as LaundryStatus;
    const nextDate = isLive ? summary?.nextSchedule?.serviceDate : demoSchedule?.serviceDate;
    const tagCode = isLive ? summary?.tag?.code : demoTag?.code;
    const clothesCount = isLive ? summary?.latestOrder?.clothesCount : demoLatestOrder?.clothesCount;
    const registrationNumber = isLive
      ? summary?.profile.registrationNumber
      : demo.currentUser.registrationNumber;
    const openIssues = isLive
      ? summary?.openGrievanceCount
      : demo.grievances.filter(
          (item) => item.userId === demo.currentUser.id && item.status !== "resolved",
        ).length;
    const latestNotification = demo.notifications.find((item) => item.userId === demo.currentUser.id);
    const proxyLink = demo.proxies.find(
      (item) => item.ownerUserId === demo.currentUser.id && item.active,
    );
    const proxyUser = demo.users.find((item) => item.id === proxyLink?.proxyUserId);

    return (
      <ScreenShell
        title="Laundry board"
        role="student"
      >
        {!isLive ? (
          <GlassPanel className="p-4">
            <Text style={{ color: theme.accentText, fontFamily: "Inter_700Bold" }}>Demo mode</Text>
          </GlassPanel>
        ) : null}

        <LaundryStatusHero headline={headline} subheadline={subheadline} status={status} />

        <View className="flex-row gap-3">
          <DashboardCard
            label="Assigned tag"
            value={tagCode ?? "Not assigned"}
          />
          <DashboardCard
            label="Clothes planned"
            value={String(clothesCount ?? 0)}
          />
        </View>

        <GlassPanel className="p-5">
          <View className="flex-row items-start justify-between">
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold" }}>
                This cycle
              </Text>
            </View>
            <RoleBadge role="student" />
          </View>
          <View style={{ gap: 12, marginTop: 18 }}>
            <View style={{ borderRadius: 24, backgroundColor: theme.panelAlt, padding: 16 }}>
              <Text style={{ color: theme.textSoft, fontSize: 13 }}>Pickup</Text>
              <Text style={{ color: theme.text, fontSize: 18, fontFamily: "Inter_700Bold", marginTop: 4 }}>
                {nextDate ? formatHumanDate(nextDate) : "Not scheduled"}
              </Text>
            </View>
            <View style={{ borderRadius: 24, backgroundColor: theme.panelAlt, padding: 16 }}>
              <Text style={{ color: theme.textSoft, fontSize: 13 }}>Proxy</Text>
              <Text style={{ color: theme.text, fontSize: 18, fontFamily: "Inter_700Bold", marginTop: 4 }}>
                {isLive
                  ? summary?.proxy?.proxyName ?? "No proxy assigned"
                  : proxyUser?.name ?? "No proxy assigned"}
              </Text>
            </View>
            <View style={{ borderRadius: 24, backgroundColor: theme.panelAlt, padding: 16 }}>
              <Text style={{ color: theme.textSoft, fontSize: 13 }}>Reg no</Text>
              <Text style={{ color: theme.text, fontSize: 18, fontFamily: "Inter_700Bold", marginTop: 4 }}>
                {registrationNumber ?? "Missing"}
              </Text>
            </View>
          </View>
        </GlassPanel>

        <GlassPanel className="p-5">
          <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 16 }}>
            Status
          </Text>
          <View className="flex-row gap-3">
            <DashboardCard
              label="Open issues"
              value={String(openIssues ?? 0)}
            />
            <DashboardCard
              label="Collect"
              value={status === "washed" ? "Yes" : "No"}
            />
          </View>
          {latestNotification ? (
            <View style={{ borderRadius: 24, backgroundColor: theme.accentMuted, padding: 16, marginTop: 16 }}>
              <Text style={{ color: theme.accentText, fontFamily: "Inter_700Bold" }}>{latestNotification.title}</Text>
            </View>
          ) : null}
        </GlassPanel>
      </ScreenShell>
    );
  }

  if (role === "worker") {
    const recentScans = demo.recentScans.slice(0, 4);

    return (
      <ScreenShell
        title="Dhobi counter"
        role="worker"
      >
        <GlassPanel className="p-5">
          <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 12 }}>
            Flow
          </Text>
          <View style={{ gap: 12 }}>
            <View style={{ borderRadius: 24, backgroundColor: theme.panelAlt, padding: 16 }}>
              <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>Scan 1</Text>
              <Text style={{ color: theme.textMuted, marginTop: 8, lineHeight: 22 }}>
                Accept the bag only if laundry is scheduled for that student today. This marks the
                status as submitted.
              </Text>
            </View>
            <View style={{ borderRadius: 24, backgroundColor: theme.panelAlt, padding: 16 }}>
              <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>Scan 2</Text>
              <Text style={{ color: theme.textMuted, marginTop: 8, lineHeight: 22 }}>
                Scan again after washing and drying. The student side moves to washed and the app
                can trigger a notification.
              </Text>
            </View>
          </View>
        </GlassPanel>

        <GlassPanel className="p-5">
          <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 16 }}>
            Recent
          </Text>
          <View style={{ gap: 12 }}>
            {recentScans.length ? (
              recentScans.map((scan) => (
                <View key={scan.id} style={{ borderRadius: 24, backgroundColor: theme.panelAlt, padding: 16 }}>
                  <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>
                    {scan.studentName} • {scan.stage}
                  </Text>
                  <Text style={{ color: theme.textSoft, marginTop: 4 }}>{scan.tagCode}</Text>
                  <Text style={{ color: theme.textMuted, marginTop: 8 }}>{scan.message}</Text>
                </View>
              ))
            ) : (
              <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
                No scans yet in this session. Use the Scan tab to run the flow.
              </Text>
            )}
          </View>
        </GlassPanel>
      </ScreenShell>
    );
  }

  return (
    <ScreenShell
      title="Ops overview"
      role="admin"
    >
      <View className="flex-row gap-3">
        <DashboardCard
          label="Users"
          value={String(isLive ? liveAdminUsers.data?.length ?? 0 : demo.users.length)}
        />
        <DashboardCard
          label="Open issues"
          value={String(
            isLive
              ? liveAdminGrievances.data?.filter((item) => item.status !== "resolved").length ?? 0
              : demo.grievances.filter((item) => item.status !== "resolved").length,
          )}
        />
      </View>

      <View className="flex-row gap-3">
        <DashboardCard
          label="Tags"
          value={String(isLive ? liveAdminStats.data?.tags ?? 0 : demo.tags.length)}
        />
        <DashboardCard
          label="Orders"
          value={String(isLive ? liveAdminStats.data?.orders ?? 0 : demo.orders.length)}
        />
      </View>

      <GlassPanel className="p-5">
        <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 16 }}>
          Focus
        </Text>
        <View style={{ gap: 12 }}>
          <Text style={{ color: theme.textMuted, lineHeight: 22 }}>Map tags. Publish room dates. Clear tickets.</Text>
        </View>
      </GlassPanel>
    </ScreenShell>
  );
}
