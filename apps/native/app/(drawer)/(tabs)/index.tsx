import { useQuery } from "@tanstack/react-query";
import { Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { AdminAccessGate } from "@/components/admin-access-gate";
import { AdminActivityChart } from "@/components/admin-activity-chart";
import { AdminStatCard } from "@/components/admin-stat-card";
import { GlassPanel } from "@/components/glass-panel";
import { LaundryStatusHero } from "@/components/laundry-status-hero";
import { RoleBadge } from "@/components/role-badge";
import { ScreenShell } from "@/components/screen-shell";
import { useDemoApp } from "@/contexts/demo-app-context";
import { getCurrentMonthValue } from "@/lib/admin-runtime";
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
  const currentMonth = getCurrentMonthValue();

  const liveStudentSummary = useQuery(
    trpc.studentHomeSummary.queryOptions(undefined, {
      enabled: isLive && role === "student",
    }),
  );
  const liveAdminStats = useQuery(
    trpc.adminDashboardStats.queryOptions({ month: currentMonth }, {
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
    const orderNote = isLive ? summary?.latestOrder?.note : demoLatestOrder?.note;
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
            {orderNote ? (
              <View style={{ borderRadius: 24, backgroundColor: theme.accentMuted, padding: 16, flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
                <Ionicons name="document-text" size={18} color={theme.accentText} style={{ marginTop: 2 }} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.accentText, fontFamily: "Inter_700Bold", fontSize: 13, marginBottom: 4 }}>Special instructions</Text>
                  <Text style={{ color: theme.text, fontSize: 14, lineHeight: 20 }}>{orderNote}</Text>
                </View>
              </View>
            ) : null}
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
                  {scan.note ? (
                    <View style={{ borderRadius: 16, backgroundColor: theme.accentMuted, padding: 10, marginTop: 8, flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                      <Ionicons name="document-text" size={14} color={theme.accentText} style={{ marginTop: 1 }} />
                      <Text style={{ color: theme.text, fontSize: 13, lineHeight: 18, flex: 1 }}>{scan.note}</Text>
                    </View>
                  ) : null}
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

  const demoMonthlyActivity = Array.from({ length: 31 }, (_, index) => {
    const serviceDate = `${currentMonth}-${String(index + 1).padStart(2, "0")}`;
    return {
      serviceDate,
      count: demo.orders.filter((item) => item.serviceDate === serviceDate).length,
    };
  });
  const demoOpenComplaints = demo.grievances.filter((item) => item.status !== "resolved");
  const demoMissingClothes = demoOpenComplaints.filter((item) => item.category === "missing_clothes");
  const overviewStats = isLive
    ? liveAdminStats.data
    : {
        totalStudents: demo.users.filter((item) => item.role === "student").length,
        mappedTags: demo.tags.filter((item) => item.status === "assigned").length,
        unmappedTags: demo.tags.filter((item) => item.status === "unassigned").length,
        lostTags: demo.tags.filter((item) => item.status === "lost").length,
        submissionsToday: demo.orders.filter((item) => item.submittedAt?.slice(0, 10) === getTodayDate()).length,
        submissionsThisWeek: demo.orders.filter((item) => item.submittedAt).length,
        openComplaints: demoOpenComplaints.length,
        missingClothesOpen: demoMissingClothes.length,
        monthlyActivity: demoMonthlyActivity,
      };
  const priorityQueue = (isLive ? liveAdminGrievances.data ?? [] : demo.grievances.map((item) => ({
    ...item,
    studentName: demo.users.find((user) => user.id === item.userId)?.name ?? "Student",
    registrationNumber: demo.users.find((user) => user.id === item.userId)?.registrationNumber ?? null,
    block: demo.users.find((user) => user.id === item.userId)?.block ?? null,
    roomNumber: demo.users.find((user) => user.id === item.userId)?.roomNumber ?? null,
  })))
    .filter((item) => item.category === "missing_clothes" && item.status !== "resolved")
    .slice(0, 4);

  return (
    <AdminAccessGate role={role} title="Ops overview">
      <ScreenShell
        title="Ops overview"
        role="admin"
      >
        {isLive && liveAdminStats.isPending ? (
          <GlassPanel className="p-5">
            <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>Loading admin dashboard...</Text>
          </GlassPanel>
        ) : null}

        {isLive && (liveAdminStats.error || liveAdminGrievances.error) ? (
          <GlassPanel className="p-5" style={{ backgroundColor: theme.panelSoft }}>
            <Text style={{ color: theme.accentText, fontFamily: "Inter_700Bold" }}>
              {liveAdminStats.error?.message
                ?? liveAdminGrievances.error?.message
                ?? "Admin data could not be loaded"}
            </Text>
          </GlassPanel>
        ) : null}

        <View className="flex-row gap-3">
          <AdminStatCard
            label="Students"
            value={String(overviewStats?.totalStudents ?? 0)}
            detail="Registered student accounts in the system"
          />
          <AdminStatCard
            label="Open complaints"
            value={String(overviewStats?.openComplaints ?? 0)}
            detail="Tickets waiting on admin or worker action"
            tone="warning"
          />
        </View>

        <View className="flex-row gap-3">
          <AdminStatCard
            label="Mapped tags"
            value={String(overviewStats?.mappedTags ?? 0)}
            detail={`${overviewStats?.unmappedTags ?? 0} still unmapped`}
            tone="accent"
          />
          <AdminStatCard
            label="Missing clothes"
            value={String(overviewStats?.missingClothesOpen ?? 0)}
            detail={`${overviewStats?.lostTags ?? 0} tags marked lost`}
            tone="warning"
          />
        </View>

        <View className="flex-row gap-3">
          <AdminStatCard
            label="Submitted today"
            value={String(overviewStats?.submissionsToday ?? 0)}
            detail="Bags scanned in at the counter today"
          />
          <AdminStatCard
            label="Submitted this week"
            value={String(overviewStats?.submissionsThisWeek ?? 0)}
            detail="Through the current Monday to Sunday cycle"
          />
        </View>

        <GlassPanel className="p-5">
          <View style={{ gap: 8, marginBottom: 18 }}>
            <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold" }}>
              Monthly activity
            </Text>
            <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
              Laundry volume for {currentMonth}. Use this to spot heavy room clusters and quieter
              days before you publish next month’s calendar.
            </Text>
          </View>
          <AdminActivityChart points={overviewStats?.monthlyActivity ?? []} />
        </GlassPanel>

        <GlassPanel className="p-5">
          <View style={{ gap: 8, marginBottom: 16 }}>
            <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold" }}>
              Priority queue
            </Text>
            <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
              Missing clothes complaints stay visible here until resolved.
            </Text>
          </View>
          <View style={{ gap: 12 }}>
            {priorityQueue.length ? (
              priorityQueue.map((ticket) => (
                <View
                  key={ticket.id}
                  style={{
                    borderRadius: 24,
                    backgroundColor: theme.panelSoft,
                    padding: 16,
                  }}
                >
                  <Text style={{ color: theme.accentText, fontFamily: "Inter_800ExtraBold" }}>
                    {ticket.title}
                  </Text>
                  <Text style={{ color: theme.text, marginTop: 8 }}>
                    {ticket.studentName}
                    {ticket.registrationNumber ? ` • ${ticket.registrationNumber}` : ""}
                  </Text>
                  <Text style={{ color: theme.textMuted, marginTop: 8, lineHeight: 22 }}>
                    {ticket.description}
                  </Text>
                  <Text style={{ color: theme.accentText, marginTop: 10, fontFamily: "Inter_700Bold" }}>
                    {ticket.block && ticket.roomNumber ? `${ticket.block}-${ticket.roomNumber}` : "Room pending"}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
                No open missing clothes complaints right now.
              </Text>
            )}
          </View>
        </GlassPanel>

        <GlassPanel className="p-5">
          <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 12 }}>
            Admin flow
          </Text>
          <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
            Assign fresh tags from the Assign tab, publish room-wise weekdays from Calendar, and
            work through the ticket queue from Admin.
          </Text>
        </GlassPanel>
      </ScreenShell>
    </AdminAccessGate>
  );
}
