import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import {
  EmptyStatePanel,
  InlineBanner,
  LoadingPanel,
  MetricTile,
  SectionHeading,
  StatusPill,
} from "@/components/app-primitives";
import { GlassPanel } from "@/components/glass-panel";
import { ScreenShell } from "@/components/screen-shell";
import { useDemoApp } from "@/contexts/demo-app-context";
import {
  formatCompactFloorLabel,
  formatFloorLabel,
  formatHumanDate,
  formatHumanMonth,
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
import { hapticImpact, hapticSelection, hapticSuccess } from "@/lib/haptics";
import { useUITheme } from "@/lib/ui-theme";
import { queryClient, trpc } from "@/utils/trpc";

type BannerState = {
  tone: "success" | "warning" | "danger" | "info";
  title: string;
  detail?: string;
};

function InputField({
  label,
  value,
  onChangeText,
  placeholder,
  autoCapitalize = "characters",
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  autoCapitalize?: "characters" | "none" | "sentences";
}) {
  const theme = useUITheme();
  return (
    <View style={{ gap: 8 }}>
      <Text
        style={{
          color: theme.textSoft,
          fontSize: 12,
          letterSpacing: 0.7,
          textTransform: "uppercase",
          fontFamily: "Inter_700Bold",
        }}
      >
        {label}
      </Text>
      <View
        style={{
          borderRadius: 22,
          borderCurve: "continuous",
          backgroundColor: theme.inputBg,
          borderWidth: 1,
          borderColor: theme.surfaceStroke,
          paddingHorizontal: 16,
          paddingVertical: 14,
        }}
      >
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={theme.textSoft}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          style={{ color: theme.text, fontSize: 16, fontFamily: "Inter_700Bold" }}
        />
      </View>
    </View>
  );
}

function ActionButton({
  label,
  onPress,
  tone = "accent",
}: {
  label: string;
  onPress: () => void;
  tone?: "accent" | "neutral";
}) {
  const theme = useUITheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        borderRadius: 24,
        borderCurve: "continuous",
        backgroundColor: tone === "accent" ? theme.accent : theme.panelAlt,
        borderWidth: 1,
        borderColor:
          tone === "accent"
            ? theme.isLight
              ? "rgba(255,255,255,0.24)"
              : "rgba(255,255,255,0.08)"
            : theme.surfaceStroke,
        alignItems: "center",
        paddingVertical: 16,
        paddingHorizontal: 14,
        boxShadow: tone === "accent" ? theme.shadow : undefined,
      }}
    >
      <Text
        style={{
          color: tone === "accent" ? "#FFFFFF" : theme.text,
          fontFamily: "Inter_800ExtraBold",
          fontSize: 15,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function QueueCard({
  title,
  subtitle,
  meta,
  status,
}: {
  title: string;
  subtitle: string;
  meta: string;
  status: LaundryStatus;
}) {
  const theme = useUITheme();

  return (
    <View
      style={{
        borderRadius: 24,
        backgroundColor: theme.panelAlt,
        borderWidth: 1,
        borderColor: theme.surfaceStroke,
        padding: 16,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <Text style={{ flex: 1, color: theme.text, fontSize: 16, fontFamily: "Inter_700Bold" }}>
          {title}
        </Text>
        <StatusPill label={getLaundryStatusLabel(status)} tone={getLaundryStatusTone(status)} />
      </View>
      <Text style={{ color: theme.textMuted, lineHeight: 20 }}>
        {subtitle}
      </Text>
      <Text style={{ color: theme.textSoft, fontSize: 12 }}>
        {meta}
      </Text>
    </View>
  );
}

export default function ScheduleScreen() {
  const theme = useUITheme();
  const { data: session } = authClient.useSession();
  const demo = useDemoApp();
  const fallbackSnapshot = {
    currentUser: demo.currentUser,
    users: demo.users,
    tags: demo.tags,
    schedules: demo.schedules,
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
  const [count, setCount] = useState(0);
  const [proxyRegistrationNumber, setProxyRegistrationNumber] = useState("");
  const [academicYear, setAcademicYear] = useState("2026-27");
  const [monthKey, setMonthKey] = useState(getCurrentMonthKey());
  const [block, setBlock] = useState("A");
  const [roomNumber, setRoomNumber] = useState("1");
  const [serviceDate, setServiceDate] = useState(`${getCurrentMonthKey()}-01`);
  const [draftEntries, setDraftEntries] = useState<Array<{ id: string; serviceDate: string; block: string; roomNumber: string }>>([]);
  const [banner, setBanner] = useState<BannerState | null>(null);
  const isValidMonthKey = /^\d{4}-\d{2}$/.test(monthKey);

  const studentSummary = useQuery(
    trpc.studentHomeSummary.queryOptions(undefined, {
      enabled: isLive && role === "student",
    }),
  );
  const studentSchedule = useQuery(
    trpc.studentMonthlySchedule.queryOptions(undefined, {
      enabled: isLive && role === "student",
    }),
  );
  const adminStats = useQuery(
    trpc.adminDashboardStats.queryOptions(undefined, {
      enabled: isLive && role === "admin",
    }),
  );

  const studentFallback = buildStudentFallback(fallbackSnapshot, liveRegistrationNumber);
  const adminFallback = buildAdminFallback(fallbackSnapshot, monthKey);
  const workerFallback = buildWorkerFallback(fallbackSnapshot);
  const adminStatsData = isLive && adminStats.data
    ? { ...adminFallback.stats, ...adminStats.data }
    : adminFallback.stats;
  const studentSummaryData =
    isLive && studentSummary.data ? studentSummary.data : studentFallback.summary;
  const studentScheduleEntries =
    isLive && studentSchedule.data ? studentSchedule.data : studentFallback.schedule;
  const adminMonthEntries = adminFallback.monthEntries;
  const workerBoardData = workerFallback;
  const isStudentFallback = isLive && (!!studentSummary.error || !!studentSchedule.error);
  const isAdminFallback = isLive;
  const isWorkerFallback = isLive;

  useEffect(() => {
    if (!banner) {
      return;
    }

    const timeoutId = setTimeout(() => {
      setBanner(null);
    }, 2600);

    return () => clearTimeout(timeoutId);
  }, [banner]);

  useEffect(() => {
    if (role !== "student") {
      return;
    }

    setCount(studentSummaryData.latestOrder?.clothesCount ?? 0);
    setProxyRegistrationNumber(studentSummaryData.proxy?.proxyRegistrationNumber ?? "");
  }, [
    role,
    studentSummaryData.latestOrder?.clothesCount,
    studentSummaryData.proxy?.proxyRegistrationNumber,
  ]);

  const setClothesCount = useMutation(
    trpc.studentSetClothesCount.mutationOptions({
      onSuccess() {
        queryClient.invalidateQueries();
        setBanner({
          tone: "success",
          title: "Clothes count synced",
          detail: "The latest bag count is now saved for the upcoming cycle.",
        });
      },
      onError(error) {
        setBanner({
          tone: "danger",
          title: "Count sync failed",
          detail: error.message,
        });
      },
    }),
  );

  const setProxy = useMutation(
    trpc.studentSetProxy.mutationOptions({
      onSuccess(data) {
        queryClient.invalidateQueries();
        setBanner({
          tone: "success",
          title: data.proxy ? "Proxy saved" : "Proxy removed",
          detail: data.proxy
            ? "Collection verification now includes the selected proxy."
            : "Only the owner can collect this bag until a new proxy is added.",
        });
      },
      onError(error) {
        setBanner({
          tone: "danger",
          title: "Proxy update failed",
          detail: error.message,
        });
      },
    }),
  );

  const createMonthlySchedule = useMutation(
    trpc.adminCreateMonthlySchedule.mutationOptions({
      onSuccess(data) {
        setBanner({
          tone: "success",
          title: "Schedule published",
          detail: `Published ${data.length} slot${data.length === 1 ? "" : "s"} to the monthly calendar.`,
        });
        setDraftEntries([]);
        queryClient.invalidateQueries();
      },
      onError(error) {
        setBanner({
          tone: "danger",
          title: "Schedule publish failed",
          detail: error.message,
        });
      },
    }),
  );

  function syncCount() {
    try {
      hapticImpact();
      if (!isLive) {
        demo.studentSetClothesCount({ clothesCount: count });
        hapticSuccess();
        setBanner({
          tone: "success",
          title: "Clothes count synced",
          detail: "The upcoming bag count was updated in demo mode.",
        });
        return;
      }
      setClothesCount.mutate({ clothesCount: count });
    } catch (error) {
      setBanner({
        tone: "danger",
        title: "Count sync failed",
        detail: error instanceof Error ? error.message : "Unable to update the bag count.",
      });
    }
  }

  function saveProxy(registrationNumber?: string) {
    try {
      hapticImpact();
      if (!isLive) {
        demo.studentSetProxy({
          registrationNumber,
        });
        hapticSuccess();
        setBanner({
          tone: "success",
          title: registrationNumber ? "Proxy saved" : "Proxy removed",
          detail: registrationNumber
            ? "Demo mode will now allow this proxy to collect."
            : "Collection access has reverted to the owner only.",
        });
        return;
      }
      setProxy.mutate({
        registrationNumber,
      });
    } catch (error) {
      setBanner({
        tone: "danger",
        title: "Proxy update failed",
        detail: error instanceof Error ? error.message : "Unable to update the proxy.",
      });
    }
  }

  function addDraftEntry(next: { serviceDate: string; block: string; roomNumber: string }) {
    const normalized = {
      serviceDate: next.serviceDate.trim(),
      block: next.block.trim().toUpperCase(),
      roomNumber: next.roomNumber.trim(),
    };

    if (!normalized.serviceDate || !normalized.block || !normalized.roomNumber) {
      setBanner({
        tone: "warning",
        title: "Complete the schedule row",
        detail: "Date, block, and floor are required before you add a draft slot.",
      });
      return;
    }

    const duplicate = draftEntries.some(
      (entry) =>
        entry.serviceDate === normalized.serviceDate &&
        entry.block === normalized.block &&
        entry.roomNumber === normalized.roomNumber,
    );

    if (duplicate) {
      setBanner({
        tone: "warning",
        title: "Draft already added",
        detail: "That block-floor date combination is already in the publish queue.",
      });
      return;
    }

    setDraftEntries((current) =>
      current.concat({
        id: `${normalized.serviceDate}-${normalized.block}-${normalized.roomNumber}`,
        ...normalized,
      }),
    );
    setBanner({
      tone: "info",
      title: "Draft slot added",
      detail: `${formatFloorLabel(normalized.block, normalized.roomNumber)} on ${normalized.serviceDate} is ready to publish.`,
    });
  }

  function generateWeeklyDraft() {
    const seedDate = serviceDate.trim() || `${monthKey}-01`;
    const base = new Date(`${seedDate}T00:00:00.000Z`);

    if (Number.isNaN(base.getTime())) {
      setBanner({
        tone: "warning",
        title: "Pick a valid start date",
        detail: "Use YYYY-MM-DD so the weekly generator knows where to begin.",
      });
      return;
    }

    const nextEntries: Array<{ id: string; serviceDate: string; block: string; roomNumber: string }> = [];
    const cursor = new Date(base);

    while (cursor.toISOString().slice(0, 7) === monthKey && nextEntries.length < 5) {
      const nextServiceDate = cursor.toISOString().slice(0, 10);
      nextEntries.push({
        id: `${nextServiceDate}-${block.trim().toUpperCase()}-${roomNumber.trim()}`,
        serviceDate: nextServiceDate,
        block: block.trim().toUpperCase(),
        roomNumber: roomNumber.trim(),
      });
      cursor.setUTCDate(cursor.getUTCDate() + 7);
    }

    nextEntries.forEach((entry) => addDraftEntry(entry));
  }

  function publishSchedule() {
    try {
      hapticImpact();
      if (!draftEntries.length) {
        setBanner({
          tone: "warning",
          title: "No draft entries yet",
          detail: "Add one or more floor slots before publishing the month.",
        });
        return;
      }

      if (!isLive) {
        draftEntries.forEach((entry) => {
          demo.adminPublishSchedule({
            academicYear,
            block: entry.block,
            roomNumber: entry.roomNumber,
            serviceDate: entry.serviceDate,
          });
        });
        hapticSuccess();
        setDraftEntries([]);
        setBanner({
          tone: "success",
          title: "Demo schedule published",
          detail: "The monthly floor plan was added to the demo calendar.",
        });
        return;
      }

      createMonthlySchedule.mutate({
        academicYear,
        entries: draftEntries.map((entry) => ({
          serviceDate: entry.serviceDate,
          block: entry.block,
          roomNumber: entry.roomNumber,
        })),
      });
    } catch (error) {
      setBanner({
        tone: "danger",
        title: "Schedule publish failed",
        detail: error instanceof Error ? error.message : "Unable to publish the month.",
      });
    }
  }

  if (role === "student") {
    const scheduleEntries = studentScheduleEntries;
    const isLoadingStudent =
      isLive &&
      !isStudentFallback &&
      (studentSummary.isLoading || studentSchedule.isLoading);

    return (
      <ScreenShell
        title="Prep and schedule"
        role="student"
        eyebrow="Student prep"
        subtitle="Handle the only two things you should need before drop-off: bag count and proxy access."
      >
        {banner ? (
          <InlineBanner tone={banner.tone} title={banner.title} detail={banner.detail} icon="notifications-outline" />
        ) : null}

        {isStudentFallback ? (
          <InlineBanner
            tone="warning"
            title="Showing sample prep data"
            detail="Live student schedule or summary data is unavailable, so this screen is using hardcoded sample values."
            icon="alert-circle-outline"
          />
        ) : null}

        {isLoadingStudent ? (
          <LoadingPanel
            title="Loading prep details"
            message="Fetching your monthly floor schedule, latest bag count, and current proxy."
          />
        ) : null}

        <GlassPanel className="p-5" style={{ gap: 18 }}>
          <SectionHeading
            eyebrow="Bag prep"
            title="Clothes counter"
            detail="Designed for one-hand use while you pack the bag. Keep tapping and sync once."
          />
          <View className="flex-row items-center gap-3">
            <Pressable
              onPress={() => {
                hapticSelection();
                setCount((current) => Math.max(0, current - 1));
              }}
              style={{
                height: 60,
                width: 60,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 999,
                backgroundColor: theme.panelAlt,
                borderWidth: 1,
                borderColor: theme.surfaceStroke,
              }}
            >
              <Text style={{ color: theme.text, fontSize: 30, fontFamily: "Inter_900Black" }}>-</Text>
            </Pressable>
            <View
              style={{
                flex: 1,
                borderRadius: 30,
                backgroundColor: theme.panelAlt,
                borderWidth: 1,
                borderColor: theme.surfaceStroke,
                paddingHorizontal: 16,
                paddingVertical: 18,
                alignItems: "center",
                gap: 4,
              }}
            >
              <Text style={{ color: theme.textSoft }}>Packed today</Text>
              <Text style={{ color: theme.text, fontSize: 44, fontFamily: "Inter_900Black" }}>{count}</Text>
            </View>
            <Pressable
              onPress={() => {
                hapticSelection();
                setCount((current) => Math.min(100, current + 1));
              }}
              style={{
                height: 60,
                width: 60,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 999,
                backgroundColor: theme.panelAlt,
                borderWidth: 1,
                borderColor: theme.surfaceStroke,
              }}
            >
              <Text style={{ color: theme.text, fontSize: 30, fontFamily: "Inter_900Black" }}>+</Text>
            </Pressable>
          </View>
          <ActionButton
            label={setClothesCount.isPending ? "Syncing count..." : "Sync bag count"}
            onPress={syncCount}
          />
        </GlassPanel>

        <GlassPanel className="p-5" style={{ gap: 18 }}>
          <SectionHeading
            eyebrow="Collection access"
            title="Proxy collector"
            detail="If someone else might collect for you, save their registration number here before the bag is washed."
          />
          {proxyRegistrationNumber ? (
            <InlineBanner
              tone="info"
              title="Proxy active"
              detail={`${proxyRegistrationNumber} is currently approved to collect this bag.`}
              icon="people-outline"
            />
          ) : null}
          <InputField
            label="Proxy registration number"
            value={proxyRegistrationNumber}
            onChangeText={setProxyRegistrationNumber}
            placeholder="22BCE1099"
          />
          <View className="flex-row gap-3">
            <View style={{ flex: 1 }}>
              <ActionButton
                label={setProxy.isPending ? "Saving..." : "Save proxy"}
                onPress={() => saveProxy(proxyRegistrationNumber.trim() || undefined)}
              />
            </View>
            <View style={{ flex: 1 }}>
              <ActionButton
                label="Remove proxy"
                tone="neutral"
                onPress={() => {
                  hapticImpact();
                  setProxyRegistrationNumber("");
                  saveProxy(undefined);
                }}
              />
            </View>
          </View>
        </GlassPanel>

        <GlassPanel className="p-5" style={{ gap: 16 }}>
          <SectionHeading
            eyebrow="Calendar"
            title="Monthly schedule"
            detail="Floor slots published by the admin appear here automatically."
          />
          {scheduleEntries.length ? (
            scheduleEntries.map((entry) => (
              <View key={entry.id} style={{ borderRadius: 24, backgroundColor: theme.panelAlt, padding: 16, gap: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                  <Text style={{ color: theme.text, fontSize: 18, fontFamily: "Inter_700Bold" }}>
                    {formatHumanDate(entry.serviceDate)}
                  </Text>
                  <StatusPill label={formatCompactFloorLabel(entry.block, entry.roomNumber)} tone="accent" />
                </View>
                <Text style={{ color: theme.textMuted }}>
                  Floor pickup slot for your hostel lane.
                </Text>
              </View>
            ))
          ) : (
            <EmptyStatePanel
              icon="calendar-clear-outline"
              title="No monthly entries yet"
              message="Ask your block admin to publish this month’s floor schedule. It will land here automatically."
              tone="warning"
            />
          )}
        </GlassPanel>
      </ScreenShell>
    );
  }

  if (role === "admin") {
    const monthEntries = adminMonthEntries;
    const floorsInMonth = new Set(monthEntries.map((entry) => formatCompactFloorLabel(entry.block, entry.roomNumber)));

    return (
      <ScreenShell
        title="Schedule builder"
        role="admin"
        eyebrow="Admin calendar"
        subtitle="Compose floor slots, review the month before publishing, and keep the calendar readable for both students and dhobi staff."
      >
        {banner ? (
          <InlineBanner tone={banner.tone} title={banner.title} detail={banner.detail} icon="notifications-outline" />
        ) : null}

        {isAdminFallback ? (
          <InlineBanner
            tone="warning"
            title="Showing sample admin planner data"
            detail="Some admin month-planning endpoints are unavailable, so this planner is filling with hardcoded schedule and metric samples."
            icon="alert-circle-outline"
          />
        ) : null}

        {isLive && adminStats.isLoading ? (
          <LoadingPanel
            title="Loading month planner"
            message="Fetching the current calendar and the latest admin metrics."
          />
        ) : null}

        <GlassPanel className="p-5" style={{ gap: 16 }}>
          <SectionHeading
            eyebrow="Draft composer"
            title="Build the month"
            detail="Add one floor slot at a time or generate a weekly lane from a single seed date."
          />
          <View className="flex-row gap-3">
            <View style={{ flex: 1 }}>
              <InputField
                label="Academic year"
                value={academicYear}
                onChangeText={setAcademicYear}
                placeholder="2026-27"
                autoCapitalize="none"
              />
            </View>
            <View style={{ flex: 1 }}>
              <InputField
                label="Month"
                value={monthKey}
                onChangeText={setMonthKey}
                placeholder="2026-04"
                autoCapitalize="none"
              />
            </View>
          </View>
          <View className="flex-row gap-3">
            <View style={{ flex: 1 }}>
              <InputField
                label="Service date"
                value={serviceDate}
                onChangeText={setServiceDate}
                placeholder={`${monthKey}-07`}
                autoCapitalize="none"
              />
            </View>
            <View style={{ flex: 1 }}>
              <InputField label="Block" value={block} onChangeText={setBlock} placeholder="A" />
            </View>
            <View style={{ flex: 1 }}>
              <InputField
                label="Floor"
                value={roomNumber}
                onChangeText={setRoomNumber}
                placeholder="1"
                autoCapitalize="none"
              />
            </View>
          </View>
          <View className="flex-row gap-3">
            <View style={{ flex: 1 }}>
              <ActionButton
                label="Add one slot"
                onPress={() => addDraftEntry({ serviceDate, block, roomNumber })}
              />
            </View>
            <View style={{ flex: 1 }}>
              <ActionButton
                label="Generate weekly lane"
                tone="neutral"
                onPress={generateWeeklyDraft}
              />
            </View>
          </View>
          {draftEntries.length ? (
            <View style={{ gap: 10 }}>
              {draftEntries.map((entry) => (
                <View
                  key={entry.id}
                  style={{
                    borderRadius: 22,
                    backgroundColor: theme.panelAlt,
                    padding: 14,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                  }}
                >
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>
                      {formatFloorLabel(entry.block, entry.roomNumber)}
                    </Text>
                    <Text style={{ color: theme.textMuted }}>
                      {entry.serviceDate}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() =>
                      setDraftEntries((current) => current.filter((item) => item.id !== entry.id))
                    }
                    style={{
                      borderRadius: 999,
                      backgroundColor: theme.panelBg,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                    }}
                  >
                    <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>Remove</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
          <ActionButton
            label={createMonthlySchedule.isPending ? "Publishing..." : "Publish draft month"}
            onPress={publishSchedule}
          />
        </GlassPanel>

        <View className="flex-row gap-3">
          <MetricTile
            label="This month"
            value={String(monthEntries.length)}
            detail={`${formatHumanMonth(isValidMonthKey ? monthKey : getCurrentMonthKey())} entries already published.`}
            tone="accent"
            icon="calendar-outline"
          />
          <MetricTile
            label="Unique floor lanes"
            value={String(floorsInMonth.size)}
            detail="Distinct block-floor combinations active this month."
            tone="info"
            icon="grid-outline"
          />
        </View>

        <GlassPanel className="p-5" style={{ gap: 16 }}>
          <SectionHeading
            eyebrow="Published"
            title="Live monthly calendar"
            detail="Review what students and workers are already seeing for this month."
          />
          {monthEntries.length ? (
            monthEntries.map((entry) => (
              <View key={entry.id} style={{ borderRadius: 24, backgroundColor: theme.panelAlt, padding: 16, gap: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                  <Text style={{ color: theme.text, fontSize: 18, fontFamily: "Inter_700Bold" }}>
                    {formatHumanDate(entry.serviceDate)}
                  </Text>
                  <StatusPill label={formatCompactFloorLabel(entry.block, entry.roomNumber)} tone="accent" />
                </View>
                <Text style={{ color: theme.textMuted }}>
                  {entry.academicYear} academic year slot.
                </Text>
              </View>
            ))
          ) : (
            <EmptyStatePanel
              icon="calendar-clear-outline"
              title="This month is empty"
              message="Start with a single floor lane or generate weekly entries to seed the month."
              tone="warning"
            />
          )}
        </GlassPanel>
      </ScreenShell>
    );
  }

  const workerQueue = workerBoardData.queue;
  const awaitingDropOff = workerQueue.filter((item) => !item.orderStatus || item.orderStatus === "scheduled");
  const inWash = workerQueue.filter((item) => item.orderStatus === "submitted");
  const readyRack = workerQueue.filter((item) => item.orderStatus === "washed");
  const collected = workerQueue.filter((item) => item.orderStatus === "collected");

  return (
    <ScreenShell
      title="Worker operations"
      role="worker"
      eyebrow="Worker queue"
      subtitle="Use this board as the shift checklist: what still needs the first scan, what is in wash, and what is ready on the rack."
    >
      {isWorkerFallback ? (
        <InlineBanner
          tone="warning"
          title="Showing sample worker queue data"
          detail="The live worker board is unavailable, so this screen is showing hardcoded queue examples."
          icon="alert-circle-outline"
        />
      ) : null}

      <InlineBanner
        tone="info"
        title="Fast-path workflow"
        detail="Run high-speed scanning from the Scan tab. This board is the quieter planning surface beside it."
        icon="scan-outline"
      />

      <View className="flex-row gap-3">
        <MetricTile
          label="Awaiting drop-off"
          value={String(awaitingDropOff.length)}
          detail="Students scheduled today who still need the first scan."
          tone="warning"
          icon="hourglass-outline"
        />
        <MetricTile
          label="Ready on rack"
          value={String(readyRack.length)}
          detail="Bag has been washed and is now collectible."
          tone="success"
          icon="checkmark-done-outline"
        />
      </View>

      <GlassPanel className="p-5" style={{ gap: 16 }}>
        <SectionHeading
          eyebrow="Needs first scan"
          title="Drop-off queue"
          detail="These floors are due today but are still waiting for the initial bag acceptance scan."
        />
        {awaitingDropOff.length ? (
          awaitingDropOff.map((item) => (
            <QueueCard
              key={`${item.studentId}-${item.block}-${item.roomNumber}`}
              title={`${item.studentName} • ${formatCompactFloorLabel(item.block, item.roomNumber)}`}
              subtitle={item.tagCode ? `${item.tagCode} • ${item.registrationNumber ?? "No reg no"}` : "No active tag assigned yet"}
              meta="Waiting for submission scan"
              status="scheduled"
            />
          ))
        ) : (
          <EmptyStatePanel
            icon="checkmark-circle-outline"
            title="Drop-off queue is clear"
            message="Every currently scheduled bag has already crossed the first scan."
            tone="success"
          />
        )}
      </GlassPanel>

      <GlassPanel className="p-5" style={{ gap: 16 }}>
        <SectionHeading
          eyebrow="Needs second scan"
          title="Wash-return queue"
          detail="These bags have been accepted already and still need the washed scan."
        />
        {inWash.length ? (
          inWash.map((item) => (
            <QueueCard
              key={`${item.studentId}-${item.block}-${item.roomNumber}`}
              title={`${item.studentName} • ${formatCompactFloorLabel(item.block, item.roomNumber)}`}
              subtitle={`${item.tagCode ?? "No tag"} • ${item.clothesCount} clothes planned`}
              meta="Waiting for washed scan"
              status="submitted"
            />
          ))
        ) : (
          <EmptyStatePanel
            icon="water-outline"
            title="Wash-return queue is clear"
            message="No bags are currently stuck between submission and washed."
            tone="info"
          />
        )}
      </GlassPanel>

      <GlassPanel className="p-5" style={{ gap: 16 }}>
        <SectionHeading
          eyebrow="Rack status"
          title="Ready for collection"
          detail="Bags already washed and visible to the student side as ready."
        />
        {readyRack.length ? (
          readyRack.map((item) => (
            <QueueCard
              key={`${item.studentId}-${item.block}-${item.roomNumber}`}
              title={`${item.studentName} • ${formatCompactFloorLabel(item.block, item.roomNumber)}`}
              subtitle={`${item.tagCode ?? "No tag"} • ${item.registrationNumber ?? "No reg no"}`}
              meta="Student or proxy can now collect"
              status="washed"
            />
          ))
        ) : (
          <EmptyStatePanel
            icon="shirt-outline"
            title="No bags on the ready rack"
            message="As soon as the second scan happens, those bags show up here."
            tone="neutral"
          />
        )}
        {collected.length ? (
          <InlineBanner
            tone="success"
            title={`${collected.length} bag${collected.length > 1 ? "s" : ""} already collected`}
            detail="Collected bags are out of the active queue for the rest of the shift."
            icon="archive-outline"
          />
        ) : null}
      </GlassPanel>
    </ScreenShell>
  );
}
