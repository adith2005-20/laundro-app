import { useQuery } from "@tanstack/react-query";
import { Text, View } from "react-native";

import {
  EmptyStatePanel,
  InlineBanner,
  LoadingPanel,
  MetricTile,
  SectionHeading,
  StatusPill,
} from "@/components/app-primitives";
import { GlassPanel } from "@/components/glass-panel";
import { LaundryStatusHero } from "@/components/laundry-status-hero";
import { ScreenShell } from "@/components/screen-shell";
import { useDemoApp } from "@/contexts/demo-app-context";
import {
  formatDateTime,
  formatCompactFloorLabel,
  formatFloorLabel,
  formatHumanDate,
  getCurrentMonthKey,
  getLaundryStatusLabel,
  getLaundryStatusTone,
  getTodayDate,
  type LaundryStatus,
} from "@/lib/app-runtime";
import { authClient } from "@/lib/auth-client";
import {
  buildAdminFallback,
  buildStudentFallback,
  buildWorkerFallback,
} from "@/lib/fallback-data";
import { useUITheme } from "@/lib/ui-theme";
import { trpc } from "@/utils/trpc";

function QueueItem({
  title,
  detail,
  meta,
  status,
  statusLabel,
  statusTone,
}: {
  title: string;
  detail: string;
  meta: string;
  status: LaundryStatus;
  statusLabel?: string;
  statusTone?: "accent" | "success" | "warning" | "danger" | "info";
}) {
  const theme = useUITheme();

  return (
    <View
      style={{
        borderRadius: 24,
        backgroundColor: theme.panelAlt,
        padding: 16,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: theme.text, fontFamily: "Inter_700Bold", fontSize: 16 }}>
            {title}
          </Text>
          <Text style={{ color: theme.textMuted, lineHeight: 20 }}>
            {detail}
          </Text>
        </View>
        <StatusPill
          label={statusLabel ?? getLaundryStatusLabel(status)}
          tone={statusTone ?? getLaundryStatusTone(status)}
        />
      </View>
      <Text style={{ color: theme.textSoft, fontSize: 12 }}>
        {meta}
      </Text>
    </View>
  );
}

function CycleStep({
  label,
  active,
  complete,
}: {
  label: string;
  active: boolean;
  complete: boolean;
}) {
  const theme = useUITheme();
  const fill = complete
    ? theme.success
    : active
      ? theme.accent
      : theme.panelAlt;
  const textColor = complete || active ? theme.text : theme.textSoft;

  return (
    <View style={{ flex: 1, gap: 10 }}>
      <View
        style={{
          height: 10,
          borderRadius: 999,
          backgroundColor: fill,
        }}
      />
      <Text
        style={{
          color: textColor,
          fontSize: 12,
          fontFamily: active || complete ? "Inter_700Bold" : "Inter_500Medium",
        }}
      >
        {label}
      </Text>
    </View>
  );
}

export default function HomeScreen() {
  const theme = useUITheme();
  const { data: session } = authClient.useSession();
  const demo = useDemoApp();
  const fallbackSnapshot = {
    currentUser: demo.currentUser,
    users: demo.users,
    tags: demo.tags,
    schedules: demo.schedules,
    racks: demo.racks,
    orders: demo.orders,
    proxies: demo.proxies,
    grievances: demo.grievances,
    notifications: demo.notifications,
    recentScans: demo.recentScans,
  };
  const liveRole = (session?.user as { role?: "student" | "worker" | "admin" } | undefined)?.role;
  const role = liveRole ?? demo.currentUser.role;
  const isLive = !!session?.user;
  const liveRegistrationNumber =
    (session?.user as { registrationNumber?: string | null } | undefined)?.registrationNumber ?? null;
  const studentFallback = buildStudentFallback(fallbackSnapshot, liveRegistrationNumber);
  const workerFallback = buildWorkerFallback(fallbackSnapshot);
  const adminFallback = buildAdminFallback(fallbackSnapshot, getCurrentMonthKey());

  const liveStudentSummary = useQuery(
    trpc.studentHomeSummary.queryOptions(undefined, {
      enabled: isLive && role === "student",
    }),
  );
  const liveStudentGrievances = useQuery(
    trpc.studentListGrievances.queryOptions(undefined, {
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
  const liveAdminTagInventory = useQuery(
    trpc.adminTagInventory.queryOptions(undefined, {
      enabled: isLive && role === "admin",
    }),
  );
  const liveAdminMonth = useQuery(
    trpc.adminMonthlySchedule.queryOptions(undefined, {
      enabled: isLive && role === "admin",
    }),
  );
  const liveAdminGrievances = useQuery(
    trpc.adminListGrievances.queryOptions(undefined, {
      enabled: isLive && role === "admin",
    }),
  );
  const liveWorkerBoard = useQuery(
    trpc.workerBoard.queryOptions(undefined, {
      enabled: isLive && role === "worker",
    }),
  );

  if (role === "student") {
    const summary = isLive && liveStudentSummary.data ? liveStudentSummary.data : studentFallback.summary;
    const grievances = isLive && liveStudentGrievances.data
      ? liveStudentGrievances.data
      : studentFallback.grievances;
    const headline = summary.statusCard.headline;
    const subheadline = summary.statusCard.subheadline;
    const status = summary.statusCard.status as LaundryStatus;
    const nextDate = summary.nextSchedule?.serviceDate;
    const tagCode = summary.tag?.code;
    const clothesCount = summary.latestOrder?.clothesCount;
    const rackLabel = summary.latestOrder?.rackName
      ? `${summary.latestOrder.rackBlock ?? "Rack"}-${summary.latestOrder.rackName}`
      : null;
    const isRackReady = summary.latestOrder?.status === "washed" && !!summary.latestOrder?.rackId;
    const isAwaitingRackPlacement =
      summary.latestOrder?.status === "submitted" && !!summary.latestOrder?.washedAt;
    const registrationNumber = summary.profile.registrationNumber;
    const openIssues = summary.openGrievanceCount;
    const proxyName = summary.proxy?.proxyName;
    const isStudentFallback = isLive && (!!liveStudentSummary.error || !!liveStudentGrievances.error);
    const isLoadingStudent =
      isLive &&
      !isStudentFallback &&
      (liveStudentSummary.isLoading || liveStudentGrievances.isLoading);
    const cycleGuidance = isRackReady
      ? {
          tone: "success" as const,
          title: "Collection is unlocked",
          detail: rackLabel
            ? `Head to rack ${rackLabel}, collect the bag, and scan the tag once to close this cycle.`
            : "Head to the dhobi desk and scan the tag once to close this cycle.",
          icon: "checkmark-done-outline" as const,
        }
      : isAwaitingRackPlacement
        ? {
            tone: "info" as const,
            title: "Bag is washed",
            detail: "The worker still needs to keep it on a rack before collection unlocks.",
            icon: "hourglass-outline" as const,
          }
      : status === "submitted"
        ? {
            tone: "info" as const,
            title: "Bag is with the dhobi",
            detail: "The next worker scans cover washing first and then rack placement.",
            icon: "water-outline" as const,
          }
        : !tagCode
          ? {
              tone: "warning" as const,
              title: "Tag mapping is still pending",
              detail: "Your admin needs to map a laundry tag before the scan-based flow can start.",
              icon: "pricetag-outline" as const,
            }
          : nextDate === getTodayDate()
            ? {
                tone: "warning" as const,
                title: "Laundry day is live today",
                detail: "Pack your bag, update the clothes count, and hand it over before the dhobi desk gets busy.",
                icon: "calendar-outline" as const,
              }
            : {
                tone: "accent" as const,
                title: "Cycle is lined up",
                detail: "Your next drop is already scheduled, so this screen stays focused on readiness rather than alerts.",
                icon: "sparkles-outline" as const,
              };

    const currentStageIndex = {
      scheduled: 0,
      submitted: 1,
      washed: 2,
      collected: 3,
    }[status];

    return (
      <ScreenShell
        title="Laundry board"
        role="student"
        eyebrow="Student workspace"
        subtitle="Track the current cycle, see updates at a glance, and know exactly when collection is unlocked."
      >
        {!isLive ? (
          <InlineBanner
            tone="info"
            title="Demo mode"
            detail="Persona switching stays available below while we shape the full student flow."
            icon="flask-outline"
          />
        ) : null}

        {isStudentFallback ? (
          <InlineBanner
            tone="warning"
            title="Showing sample student data"
            detail="Some live student endpoints are unavailable right now, so this screen is falling back to seeded app data."
            icon="alert-circle-outline"
          />
        ) : null}

        <LaundryStatusHero headline={headline} subheadline={subheadline} status={status} />

        {isLoadingStudent ? (
          <LoadingPanel
            title="Loading your cycle"
            message="Pulling the latest schedule, proxy, and grievance data."
          />
        ) : null}

        <View className="flex-row gap-3">
          <MetricTile
            label="Assigned tag"
            value={tagCode ?? "Pending"}
            detail={tagCode ? "This is the code that will be scanned at drop-off and collection." : "Once your admin maps a tag, it appears here automatically."}
            tone={tagCode ? "accent" : "warning"}
            icon="pricetag-outline"
          />
          <MetricTile
            label="Clothes planned"
            value={String(clothesCount ?? 0)}
            detail="Update this count while packing so the dhobi side sees the latest number."
            tone="info"
            icon="shirt-outline"
          />
        </View>

        <GlassPanel className="p-5" style={{ gap: 18 }}>
          <SectionHeading
            eyebrow="Cycle deck"
            title="Current cycle"
            detail="Everything important for this bag in one quieter, more focused workspace."
          />
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
            <StatusPill label={getLaundryStatusLabel(status)} tone={getLaundryStatusTone(status)} />
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              <StatusPill
                label={formatCompactFloorLabel(summary.profile.block, summary.profile.roomNumber)}
                tone="info"
                icon="layers-outline"
              />
              <StatusPill
                label={openIssues ? `${openIssues} issue${openIssues > 1 ? "s" : ""}` : "Support clear"}
                tone={openIssues ? "danger" : "success"}
                icon="chatbubble-ellipses-outline"
              />
            </View>
          </View>

          <InlineBanner
            tone={cycleGuidance.tone}
            title={cycleGuidance.title}
            detail={cycleGuidance.detail}
            icon={cycleGuidance.icon}
          />

          {rackLabel ? (
            <InlineBanner
              tone={isRackReady ? "success" : "info"}
              title={`Collection rack ${rackLabel}`}
              detail={isRackReady
                ? "This rack is now visible to you because the worker completed the rack scan."
                : "The wash is done. Final rack placement is still being confirmed."}
              icon="albums-outline"
            />
          ) : null}

          <View className="flex-row gap-3">
            <MetricTile
              label="Next service date"
              value={nextDate ? formatHumanDate(nextDate) : "Not set"}
              detail={formatFloorLabel(summary.profile.block, summary.profile.roomNumber)}
              tone={nextDate ? "accent" : "warning"}
              icon="calendar-outline"
            />
            <MetricTile
              label={rackLabel ? "Collection rack" : "Proxy"}
              value={rackLabel ?? proxyName ?? "Not set"}
              detail={rackLabel
                ? isRackReady
                  ? "Go to this rack before scanning at handoff."
                  : "Rack placement is in progress."
                : proxyName
                  ? "This student is approved to collect on your behalf."
                  : "Assign a proxy before collection if someone else may need to pick up your bag."}
              tone={rackLabel ? (isRackReady ? "success" : "info") : proxyName ? "info" : "neutral"}
              icon={rackLabel ? "albums-outline" : "people-outline"}
            />
          </View>

          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <Text style={{ color: theme.textSoft, fontSize: 12 }}>
                Reg no {registrationNumber ?? "Missing"}
              </Text>
              <Text style={{ color: theme.textSoft, fontSize: 12 }}>
                {isRackReady
                  ? "Ready to collect now"
                  : isAwaitingRackPlacement
                    ? "Waiting for rack placement"
                    : "Collection opens after rack placement"}
              </Text>
            </View>
            <View style={{ flexDirection: "row", gap: 10 }}>
              {["Scheduled", "Submitted", "Washed", "Collected"].map((label, index) => (
                <CycleStep
                  key={label}
                  label={label}
                  active={currentStageIndex === index}
                  complete={currentStageIndex > index}
                />
              ))}
            </View>
          </View>
        </GlassPanel>

        <View className="flex-row gap-3">
          <MetricTile
            label="Open support"
            value={String(openIssues ?? 0)}
            detail="General complaints and missing-clothes cases are tracked separately below."
            tone={openIssues ? "danger" : "success"}
            icon="chatbubble-ellipses-outline"
          />
          <MetricTile
            label="Collection unlocked"
            value={isRackReady ? "Yes" : "No"}
            detail={isRackReady
              ? rackLabel
                ? `Bag is ready on rack ${rackLabel}.`
                : "Your next scan should complete the handoff."
              : isAwaitingRackPlacement
                ? "The bag is washed but not yet kept on a rack."
                : "Collection becomes available only after the rack scan."}
            tone={isRackReady ? "success" : "neutral"}
            icon="scan-outline"
          />
        </View>
      </ScreenShell>
    );
  }

  if (role === "worker") {
    const workerBoard = isLive && liveWorkerBoard.data ? liveWorkerBoard.data : workerFallback;
    const queue = workerBoard.queue;
    const recentActivity = workerBoard.recentActivity;
    const isWorkerFallback = isLive && !!liveWorkerBoard.error;
    const isLoadingWorker = isLive && !isWorkerFallback && liveWorkerBoard.isLoading;

    const dueQueue = queue.filter((item) => !item.orderStatus || item.orderStatus === "scheduled");
    const washQueue = queue.filter(
      (item) => item.orderStatus === "submitted" && !item.washedAt,
    );
    const awaitingRackQueue = queue.filter(
      (item) =>
        (item.orderStatus === "submitted" && !!item.washedAt)
        || (item.orderStatus === "washed" && !item.rackId),
    );
    const readyQueue = queue.filter(
      (item) => item.orderStatus === "washed" && !!item.rackId,
    );
    const collectedQueue = queue.filter((item) => item.orderStatus === "collected");

    return (
      <ScreenShell
        title="Dhobi floor"
        role="worker"
        eyebrow="Worker operations"
        subtitle="Today’s rack, scan pressure, and the bags that still need action all in one worker-first view."
      >
        {!isLive ? (
          <InlineBanner
            tone="info"
            title="Demo board"
            detail="Use the Scan tab to move bags through submitted and washed states, then watch the queue update here."
            icon="flask-outline"
          />
        ) : null}

        {isWorkerFallback ? (
          <InlineBanner
            tone="warning"
            title="Showing sample worker data"
            detail="The live worker board could not load, so this view is using hardcoded queue and scan examples."
            icon="alert-circle-outline"
          />
        ) : null}

        {isLoadingWorker ? (
          <LoadingPanel
            title="Loading today’s queue"
            message="Pulling scheduled floors, active bags, and recent scan activity."
          />
        ) : null}

        <View className="flex-row gap-3">
          <MetricTile
            label="Due today"
            value={String(queue.length)}
            detail="Students scheduled for today across all active floors."
            tone="accent"
            icon="grid-outline"
          />
          <MetricTile
            label="Awaiting first scan"
            value={String(dueQueue.length)}
            detail="Bags that should still be accepted at drop-off."
            tone="warning"
            icon="hourglass-outline"
          />
        </View>

        <View className="flex-row gap-3">
          <MetricTile
            label="In wash cycle"
            value={String(washQueue.length)}
            detail="Bags submitted but not yet returned as washed."
            tone="info"
            icon="water-outline"
          />
          <MetricTile
            label="Awaiting rack"
            value={String(awaitingRackQueue.length)}
            detail="Washed bags that still need the rack QR step."
            tone={awaitingRackQueue.length ? "warning" : "neutral"}
            icon="albums-outline"
          />
        </View>

        <View className="flex-row gap-3">
          <MetricTile
            label="Ready on rack"
            value={String(readyQueue.length)}
            detail="Collection is now unlocked for these students or proxies."
            tone="success"
            icon="checkmark-done-outline"
          />
          <MetricTile
            label="Collected"
            value={String(collectedQueue.length)}
            detail="Completed handoffs already closed this shift."
            tone="neutral"
            icon="archive-outline"
          />
        </View>

        <GlassPanel className="p-5" style={{ gap: 16 }}>
          <SectionHeading
            eyebrow="Queue"
            title="Next up"
            detail="Students whose bags still need the first or second scan today."
          />
          {queue.length ? (
            <View style={{ gap: 12 }}>
              {[...dueQueue, ...washQueue, ...awaitingRackQueue, ...readyQueue].slice(0, 6).map((item) => (
                <QueueItem
                  key={`${item.studentId}-${item.serviceDate}`}
                  title={`${item.studentName} • ${formatCompactFloorLabel(item.block, item.roomNumber)}`}
                  detail={item.tagCode
                    ? item.rackName
                      ? `${item.tagCode} • Rack ${item.rackBlock ?? "?"}-${item.rackName}`
                      : `${item.tagCode} • ${item.registrationNumber ?? "No reg no"}`
                    : "No active tag assigned yet"}
                  meta={
                    item.orderStatus === "submitted" && item.washedAt
                      ? `Washed ${formatDateTime(item.washedAt)} • scan rack next`
                      : item.orderStatus === "submitted"
                        ? `Submitted ${formatDateTime(item.submittedAt)}`
                        : item.orderStatus === "washed"
                          ? item.rackName
                            ? `Ready on rack ${item.rackBlock ?? "?"}-${item.rackName}`
                            : "Rack placement still pending"
                          : "Waiting for drop-off scan"
                  }
                  status={(item.orderStatus === "washed" && !item.rackId ? "submitted" : item.orderStatus ?? "scheduled") as LaundryStatus}
                />
              ))}
              {awaitingRackQueue.length ? (
                <InlineBanner
                  tone="warning"
                  title={`${awaitingRackQueue.length} bag${awaitingRackQueue.length > 1 ? "s" : ""} still need a rack scan`}
                  detail="Use Keep in rack mode after the wash scan so students can see the exact rack."
                  icon="albums-outline"
                />
              ) : null}
              {collectedQueue.length ? (
                <InlineBanner
                  tone="success"
                  title={`${collectedQueue.length} bag${collectedQueue.length > 1 ? "s" : ""} already collected`}
                  detail="Collected bags stay visible here so the shift has a clean close-out picture."
                  icon="archive-outline"
                />
              ) : null}
            </View>
          ) : (
            <EmptyStatePanel
              icon="calendar-clear-outline"
              title="No floors scheduled today"
              message="Once today’s floor slots are published, the queue appears here automatically."
              tone="info"
            />
          )}
        </GlassPanel>

        <GlassPanel className="p-5" style={{ gap: 16 }}>
          <SectionHeading
            eyebrow="Recent activity"
            title="Latest scans"
            detail="A compact history of what moved most recently on the floor."
          />
          {recentActivity.length ? (
            recentActivity.slice(0, 6).map((item) => (
              <QueueItem
                key={item.orderId}
                title={item.studentName}
                detail={item.rackName
                  ? `${item.tagCode ?? "Tag pending"} • Rack ${item.rackBlock ?? "?"}-${item.rackName}`
                  : item.washedAt && item.status === "submitted"
                    ? `${item.tagCode ?? "Tag pending"} • Washed, waiting for rack`
                    : `${item.tagCode ?? "Tag pending"} • ${item.registrationNumber ?? "No reg no"}`}
                meta={`Updated ${formatDateTime(item.updatedAt ?? item.rackPlacedAt ?? item.collectedAt ?? item.washedAt ?? item.submittedAt)}`}
                status={(item.status === "washed" && !item.rackName ? "submitted" : item.status) as LaundryStatus}
              />
            ))
          ) : (
            <EmptyStatePanel
              icon="scan-outline"
              title="No scan history yet"
              message="Once the shift starts, submitted, washing, and rack events collect here."
              tone="neutral"
            />
          )}
        </GlassPanel>
      </ScreenShell>
    );
  }

  const adminStats = isLive && liveAdminStats.data
    ? { ...adminFallback.stats, ...liveAdminStats.data }
    : adminFallback.stats;
  const adminUsers = isLive && liveAdminUsers.data ? liveAdminUsers.data : adminFallback.users;
  const adminTags = isLive && liveAdminTagInventory.data
    ? liveAdminTagInventory.data.tags.map((tag) => ({
        ...tag,
        studentName: tag.assignedStudentName,
      }))
    : adminFallback.tags;
  const adminGrievances = isLive && liveAdminGrievances.data
    ? liveAdminGrievances.data
    : adminFallback.grievances;
  const adminMonth = isLive && liveAdminMonth.data ? liveAdminMonth.data : adminFallback.monthEntries;
  const isAdminFallback =
    isLive &&
    (!!liveAdminStats.error ||
      !!liveAdminUsers.error ||
      !!liveAdminTagInventory.error ||
      !!liveAdminMonth.error ||
      !!liveAdminGrievances.error);
  const isLoadingAdmin =
    isLive &&
    !isAdminFallback &&
    (liveAdminStats.isLoading ||
      liveAdminUsers.isLoading ||
      liveAdminTagInventory.isLoading ||
      liveAdminMonth.isLoading ||
      liveAdminGrievances.isLoading);

  const openMissing = adminGrievances.filter(
    (item) => item.category === "missing_clothes" && item.status !== "resolved",
  );
  const openGeneral = adminGrievances.filter(
    (item) => item.category !== "missing_clothes" && item.status !== "resolved",
  );
  const monthFloors = new Set(adminMonth.map((item) => formatCompactFloorLabel(item.block, item.roomNumber)));

  return (
    <ScreenShell
      title="Ops overview"
      role="admin"
      eyebrow="Admin control"
      subtitle="See adoption, token health, today’s throughput, and the queues that still need attention before the day closes."
    >
      {!isLive ? (
        <InlineBanner
          tone="info"
          title="Demo dashboard"
          detail="This view uses seeded users, tags, schedules, and grievances so you can shape the admin experience before the backend is fully live."
          icon="flask-outline"
        />
      ) : null}

      {isAdminFallback ? (
        <InlineBanner
          tone="warning"
          title="Showing sample admin data"
          detail="Some admin endpoints are missing or unavailable, so overview cards are using hardcoded fallback values where needed."
          icon="alert-circle-outline"
        />
      ) : null}

      {isLoadingAdmin ? (
        <LoadingPanel
          title="Loading admin metrics"
          message="Pulling users, tag health, grievances, and schedule activity."
        />
      ) : null}

      <View className="flex-row gap-3">
        <MetricTile
          label="Students"
          value={String(adminStats.students ?? adminUsers.filter((item) => item.role === "student").length)}
          detail="Current student accounts that can be mapped to tags."
          tone="accent"
          icon="school-outline"
        />
        <MetricTile
          label="Assigned tags"
          value={String(adminStats.assignedTags ?? adminTags.filter((item) => item.status === "assigned").length)}
          detail="Active tags already mapped and ready for dhobi use."
          tone="success"
          icon="pricetag-outline"
        />
      </View>

      <View className="flex-row gap-3">
        <MetricTile
          label="Missing-clothes queue"
          value={String(adminStats.missingClothesOpen ?? openMissing.length)}
          detail="These should stay visibly separate from general complaints."
          tone="danger"
          icon="alert-circle-outline"
        />
        <MetricTile
          label="Floors this month"
          value={String(monthFloors.size)}
          detail="Unique block-floor lanes already published in the monthly schedule."
          tone="info"
          icon="calendar-outline"
        />
      </View>

      <GlassPanel className="p-5" style={{ gap: 16 }}>
        <SectionHeading
          eyebrow="Tag health"
          title="Mapping health"
          detail="The annual token workflow is only smooth if unassigned and lost tags stay visible."
        />
        <View className="flex-row gap-3">
          <MetricTile
            label="Unassigned"
            value={String(adminStats.unassignedTags ?? adminTags.filter((item) => item.status === "unassigned").length)}
            tone="warning"
            icon="radio-button-off-outline"
          />
          <MetricTile
            label="Lost / replaced"
            value={String(adminStats.lostTags ?? adminTags.filter((item) => item.status === "lost").length)}
            tone="danger"
            icon="warning-outline"
          />
        </View>
        {adminTags.slice(0, 4).map((tag) => (
          <QueueItem
            key={tag.id}
            title={tag.code}
            detail={
              tag.studentName
                ? `${tag.studentName} • ${tag.registrationNumber ?? "No reg no"}`
                : "Still waiting to be mapped to a student"
            }
            meta={`${tag.academicYear} • ${formatFloorLabel(tag.block, tag.roomNumber)}`}
            status="scheduled"
            statusLabel={tag.status}
            statusTone={tag.status === "assigned" ? "success" : tag.status === "lost" ? "danger" : "warning"}
          />
        ))}
      </GlassPanel>

      <GlassPanel className="p-5" style={{ gap: 16 }}>
        <SectionHeading
          eyebrow="Today"
          title="Laundry pulse"
          detail="A denser snapshot of today’s schedule load and how far it has moved."
        />
        <View className="flex-row gap-3">
          <MetricTile
            label="Floors live today"
            value={String(adminStats.todaySchedules ?? demo.schedules.filter((item) => item.serviceDate === getTodayDate()).length)}
            tone="accent"
            icon="today-outline"
          />
          <MetricTile
            label="Washed today"
            value={String(adminStats.todayWashed ?? demo.orders.filter((item) => item.serviceDate === getTodayDate() && item.status === "washed").length)}
            tone="success"
            icon="shirt-outline"
          />
        </View>
        <View className="flex-row gap-3">
          <MetricTile
            label="Submitted today"
            value={String(adminStats.todaySubmitted ?? demo.orders.filter((item) => item.serviceDate === getTodayDate() && item.status === "submitted").length)}
            tone="info"
            icon="download-outline"
          />
          <MetricTile
            label="Collected today"
            value={String(adminStats.todayCollected ?? demo.orders.filter((item) => item.serviceDate === getTodayDate() && item.status === "collected").length)}
            tone="warning"
            icon="scan-outline"
          />
        </View>
      </GlassPanel>

      <GlassPanel className="p-5" style={{ gap: 16 }}>
        <SectionHeading
          eyebrow="Support"
          title="Priority queues"
          detail="Keep missing-clothes cases visible and keep the general grievance queue moving."
        />
        {openMissing.length ? (
          openMissing.slice(0, 3).map((item) => (
            <InlineBanner
              key={item.id}
              tone="danger"
              title={item.title}
              detail={`${item.studentName} • ${item.registrationNumber ?? "No reg no"} • ${item.status}`}
              icon="alert-circle-outline"
            />
          ))
        ) : (
          <InlineBanner
            tone="success"
            title="No missing-clothes cases are open"
            detail="That queue is clear right now."
            icon="checkmark-circle-outline"
          />
        )}
        <InlineBanner
          tone={openGeneral.length ? "warning" : "success"}
          title={`${openGeneral.length} general grievance${openGeneral.length === 1 ? "" : "s"} still open`}
          detail="The admin profile screen now works better as a true triage desk for those tickets."
          icon="chatbubble-ellipses-outline"
        />
      </GlassPanel>
    </ScreenShell>
  );
}
