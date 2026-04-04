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
import { SignedOutState } from "@/components/signed-out-state";
import {
  formatDateTime,
  formatCompactFloorLabel,
  formatFloorLabel,
  formatHumanDate,
  getLaundryStatusLabel,
  getLaundryStatusTone,
  getTodayDate,
  type LaundryStatus,
} from "@/lib/app-runtime";
import { authClient } from "@/lib/auth-client";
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
  const sessionState = authClient.useSession();
  const session = sessionState.data;
  const isSessionPending = sessionState.isPending;
  const liveRole = (session?.user as { role?: "student" | "worker" | "admin" } | undefined)?.role;
  const role = liveRole ?? "student";
  const isLive = !!session?.user;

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

  if (isSessionPending) {
    return (
      <ScreenShell title="Laundry" role="student">
        <LoadingPanel title="Loading account" message="Checking your session and pulling the latest laundry state." />
      </ScreenShell>
    );
  }

  if (!session?.user) {
    return (
      <ScreenShell title="Laundry" role="student">
        <SignedOutState />
      </ScreenShell>
    );
  }

  if (role === "student") {
    const summary = liveStudentSummary.data;
    const grievances = liveStudentGrievances.data ?? [];
    const isLoadingStudent = liveStudentSummary.isLoading || liveStudentGrievances.isLoading;
    const isStudentError = !!liveStudentSummary.error || !!liveStudentGrievances.error;

    if (isLoadingStudent) {
      return (
        <ScreenShell title="Laundry board" role="student">
          <LoadingPanel title="Loading your cycle" message="Fetching today’s laundry state." />
        </ScreenShell>
      );
    }

    if (isStudentError || !summary) {
      return (
        <ScreenShell title="Laundry board" role="student">
          <InlineBanner
            tone="danger"
            title="Could not load laundry data"
            detail={liveStudentSummary.error?.message ?? liveStudentGrievances.error?.message ?? "Try reloading the app."}
            icon="alert-circle-outline"
          />
        </ScreenShell>
      );
    }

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
              title: "Tag not assigned",
              detail: "Ask the admin to map your laundry tag.",
              icon: "pricetag-outline" as const,
            }
          : nextDate === getTodayDate()
            ? {
                tone: "warning" as const,
                title: "Laundry is today",
                detail: "Pack your bag and head to the dhobi counter.",
                icon: "calendar-outline" as const,
              }
            : {
                tone: "accent" as const,
                title: "Next cycle planned",
                detail: "Your next service date is already scheduled.",
                icon: "sparkles-outline" as const,
              };

    const currentStageIndex = {
      scheduled: 0,
      submitted: 1,
      washed: 2,
      collected: 3,
    }[status];

    return (
      <ScreenShell title="Laundry board" role="student">
        <LaundryStatusHero headline={headline} subheadline={subheadline} status={status} />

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
    const workerBoard = liveWorkerBoard.data;
    const isLoadingWorker = liveWorkerBoard.isLoading;
    const isWorkerError = !!liveWorkerBoard.error;

    if (isLoadingWorker) {
      return (
        <ScreenShell title="Dhobi floor" role="worker">
          <LoadingPanel title="Loading today’s queue" message="Fetching the live worker board." />
        </ScreenShell>
      );
    }

    if (isWorkerError || !workerBoard) {
      return (
        <ScreenShell title="Dhobi floor" role="worker">
          <InlineBanner
            tone="danger"
            title="Could not load worker queue"
            detail={liveWorkerBoard.error?.message ?? "Try reloading the app."}
            icon="alert-circle-outline"
          />
        </ScreenShell>
      );
    }

    const queue = workerBoard.queue;
    const recentActivity = workerBoard.recentActivity;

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
        subtitle="Today’s live queue."
      >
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
                  title={`${item.studentName} • ${item.accessType === "open_slot" ? "Open bag" : formatCompactFloorLabel(item.block, item.roomNumber)}`}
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
                        : item.accessType === "open_slot"
                          ? "Waiting for open-bag drop-off scan"
                          : "Waiting for drop-off scan"
                  }
                  status={(item.orderStatus === "washed" && !item.rackId ? "submitted" : item.orderStatus ?? "scheduled") as LaundryStatus}
                  statusLabel={item.accessType === "open_slot" && (item.orderStatus ?? "scheduled") === "scheduled" ? "open bag" : undefined}
                  statusTone={item.accessType === "open_slot" && (item.orderStatus ?? "scheduled") === "scheduled" ? "info" : undefined}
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

  const adminStats = liveAdminStats.data;
  const adminUsers = liveAdminUsers.data ?? [];
  const adminTags = (liveAdminTagInventory.data?.tags ?? []).map((tag) => ({
    ...tag,
    studentName: tag.assignedStudentName,
  }));
  const adminGrievances = liveAdminGrievances.data ?? [];
  const adminMonth = liveAdminMonth.data ?? [];
  const isAdminError =
    !!liveAdminStats.error ||
    !!liveAdminUsers.error ||
    !!liveAdminTagInventory.error ||
    !!liveAdminMonth.error ||
    !!liveAdminGrievances.error;
  const isLoadingAdmin =
    liveAdminStats.isLoading ||
    liveAdminUsers.isLoading ||
    liveAdminTagInventory.isLoading ||
    liveAdminMonth.isLoading ||
    liveAdminGrievances.isLoading;

  if (isLoadingAdmin) {
    return (
      <ScreenShell title="Ops overview" role="admin">
        <LoadingPanel title="Loading admin metrics" message="Fetching live dashboard data." />
      </ScreenShell>
    );
  }

  if (isAdminError || !adminStats) {
    return (
      <ScreenShell title="Ops overview" role="admin">
        <InlineBanner
          tone="danger"
          title="Could not load admin data"
          detail={
            liveAdminStats.error?.message ??
            liveAdminUsers.error?.message ??
            liveAdminTagInventory.error?.message ??
            liveAdminMonth.error?.message ??
            liveAdminGrievances.error?.message ??
            "Try reloading the app."
          }
          icon="alert-circle-outline"
        />
      </ScreenShell>
    );
  }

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
      subtitle="Live operations at a glance."
    >
      <View className="flex-row gap-3">
        <MetricTile
          label="Students"
          value={String(adminStats.totalStudents)}
          detail="Current student accounts that can be mapped to tags."
          tone="accent"
          icon="school-outline"
        />
        <MetricTile
          label="Assigned tags"
          value={String(adminStats.mappedTags)}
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
            value={String(adminStats.unmappedTags)}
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
          detail="Submission activity from the live backend."
        />
        <View className="flex-row gap-3">
          <MetricTile
            label="Submitted today"
            value={String(adminStats.submissionsToday)}
            tone="accent"
            icon="download-outline"
          />
          <MetricTile
            label="This week"
            value={String(adminStats.submissionsThisWeek)}
            tone="info"
            icon="calendar-outline"
          />
        </View>
        <View className="flex-row gap-3">
          <MetricTile
            label="Open complaints"
            value={String(adminStats.openComplaints)}
            tone="warning"
            icon="chatbubble-ellipses-outline"
          />
          <MetricTile
            label="Missing clothes"
            value={String(adminStats.missingClothesOpen)}
            tone="danger"
            icon="alert-circle-outline"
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
