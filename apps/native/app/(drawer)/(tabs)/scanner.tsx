import { useMutation, useQuery } from "@tanstack/react-query";
import { CameraView, useCameraPermissions, type BarcodeScanningResult, type BarcodeType } from "expo-camera";
import LottieView from "lottie-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import {
  EmptyStatePanel,
  InlineBanner,
  LoadingPanel,
  MetricTile,
  SectionHeading,
  StatusPill,
} from "@/components/app-primitives";
import { BarcodeInput } from "@/components/barcode-input";
import { GlassPanel } from "@/components/glass-panel";
import { ScreenShell } from "@/components/screen-shell";
import { useDemoApp } from "@/contexts/demo-app-context";
import {
  formatCompactFloorLabel,
  formatFloorLabel,
  getLaundryStatusLabel,
  getLaundryStatusTone,
  type LaundryStatus,
} from "@/lib/app-runtime";
import { authClient } from "@/lib/auth-client";
import {
  buildAdminFallback,
  buildWorkerFallback,
} from "@/lib/fallback-data";
import { hapticError, hapticImpact, hapticSuccess } from "@/lib/haptics";
import { useUITheme } from "@/lib/ui-theme";
import { queryClient, trpc } from "@/utils/trpc";

const successAnimation = require("@/assets/lottie/success-check.json");
const warningAnimation = require("@/assets/lottie/warning.json");

const barcodeTypes: BarcodeType[] = [
  "qr",
  "code128",
  "code39",
  "code93",
  "ean13",
  "ean8",
  "pdf417",
  "aztec",
  "datamatrix",
];

type FeedbackState = {
  id: number;
  kind: "success" | "error";
  title: string;
  message: string;
  detail?: string;
};

type SessionEvent = {
  id: number;
  kind: "success" | "error";
  tagCode: string;
  title: string;
  message: string;
  detail?: string;
  at: string;
  status?: LaundryStatus;
};

type AdminMode = "single" | "bulk" | "replace";

function ScannerFrame({ color }: { color: string }) {
  const cornerStyle = {
    position: "absolute" as const,
    width: 42,
    height: 42,
    borderColor: color,
  };

  return (
    <View
      pointerEvents="none"
      style={{
        width: 248,
        height: 248,
        borderRadius: 36,
        alignSelf: "center",
      }}
    >
      <View style={[cornerStyle, { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 20 }]} />
      <View style={[cornerStyle, { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 20 }]} />
      <View style={[cornerStyle, { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 20 }]} />
      <View style={[cornerStyle, { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 20 }]} />
    </View>
  );
}

function OverlayFeedback({
  feedback,
  theme,
}: {
  feedback: FeedbackState;
  theme: ReturnType<typeof useUITheme>;
}) {
  const animationSource = feedback.kind === "success" ? successAnimation : warningAnimation;

  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        inset: 0,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 24,
        backgroundColor: "rgba(0,0,0,0.34)",
      }}
    >
      <View
        style={{
          width: "100%",
          maxWidth: 320,
          borderRadius: 32,
          borderCurve: "continuous",
          backgroundColor: theme.panelBg,
          paddingHorizontal: 22,
          paddingTop: 22,
          paddingBottom: 20,
          alignItems: "center",
          boxShadow: theme.shadow,
        }}
      >
        <LottieView
          key={feedback.id}
          source={animationSource}
          autoPlay
          loop={false}
          style={{ width: 110, height: 110 }}
        />
        <Text
          style={{
            marginTop: 6,
            color: theme.text,
            fontSize: 24,
            fontFamily: "Inter_800ExtraBold",
            textAlign: "center",
          }}
        >
          {feedback.title}
        </Text>
        <Text
          style={{
            marginTop: 8,
            color: theme.textMuted,
            fontSize: 15,
            lineHeight: 22,
            textAlign: "center",
          }}
        >
          {feedback.message}
        </Text>
        {feedback.detail ? (
          <Text
            style={{
              marginTop: 10,
              color: feedback.kind === "success" ? theme.success : theme.danger,
              fontSize: 13,
              fontFamily: "Inter_700Bold",
              textAlign: "center",
            }}
          >
            {feedback.detail}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function WorkerFeedback({
  feedback,
}: {
  feedback: FeedbackState;
}) {
  return (
    <View style={{ position: "absolute", top: 82, left: 16, right: 16 }}>
      <InlineBanner
        tone={feedback.kind === "success" ? "success" : "danger"}
        title={feedback.title}
        detail={feedback.detail ? `${feedback.message} • ${feedback.detail}` : feedback.message}
        icon={feedback.kind === "success" ? "checkmark-circle-outline" : "alert-circle-outline"}
      />
    </View>
  );
}

function QueueItem({
  title,
  detail,
  meta,
  status,
}: {
  title: string;
  detail: string;
  meta: string;
  status: LaundryStatus;
}) {
  const theme = useUITheme();

  return (
    <View
      style={{
        borderRadius: 22,
        backgroundColor: theme.panelAlt,
        borderWidth: 1,
        borderColor: theme.surfaceStroke,
        padding: 14,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <Text style={{ flex: 1, color: theme.text, fontFamily: "Inter_700Bold" }}>{title}</Text>
        <StatusPill label={getLaundryStatusLabel(status)} tone={getLaundryStatusTone(status)} />
      </View>
      <Text style={{ color: theme.textMuted, lineHeight: 20 }}>{detail}</Text>
      <Text style={{ color: theme.textSoft, fontSize: 12 }}>{meta}</Text>
    </View>
  );
}

export default function ScannerScreen() {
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
  const [permission, requestPermission] = useCameraPermissions();
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [feedbackId, setFeedbackId] = useState(0);
  const [sessionEvents, setSessionEvents] = useState<SessionEvent[]>([]);
  const [manualEntryOpen, setManualEntryOpen] = useState(false);
  const [lastFailedTag, setLastFailedTag] = useState<string | null>(null);

  const [adminMode, setAdminMode] = useState<AdminMode>("single");
  const [academicYear, setAcademicYear] = useState("2026-27");
  const [studentSearch, setStudentSearch] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [bulkQueue, setBulkQueue] = useState<
    Array<{ id: string; studentId: string; studentName: string; registrationNumber: string; tagCode: string }>
  >([]);
  const [selectedLostTagCode, setSelectedLostTagCode] = useState<string | null>(null);
  const [adminBanner, setAdminBanner] = useState<{
    tone: "success" | "warning" | "danger" | "info";
    title: string;
    detail?: string;
  } | null>(null);
  const [isApplyingBulk, setIsApplyingBulk] = useState(false);

  const adminUsers = useQuery(
    trpc.adminListUsers.queryOptions(undefined, {
      enabled: isLive && role === "admin",
    }),
  );

  const workerFallback = buildWorkerFallback(fallbackSnapshot);
  const adminFallback = buildAdminFallback(fallbackSnapshot);
  const workerBoardData = workerFallback;
  const isWorkerFallback = isLive;
  const isAdminFallback = isLive;

  const workerScan = useMutation(trpc.workerScanLaundry.mutationOptions());
  const studentCollect = useMutation(trpc.studentCollectLaundry.mutationOptions());
  const adminAssign = useMutation(trpc.adminAssignTagToStudent.mutationOptions());

  useEffect(() => {
    if (!feedback) {
      return;
    }

    const timeoutId = setTimeout(
      () => {
        setFeedback(null);
      },
      role === "worker" ? 1100 : 2200,
    );

    return () => clearTimeout(timeoutId);
  }, [feedback, role]);

  useEffect(() => {
    if (!adminBanner) {
      return;
    }

    const timeoutId = setTimeout(() => {
      setAdminBanner(null);
    }, 2600);

    return () => clearTimeout(timeoutId);
  }, [adminBanner]);

  const workerQueue = workerBoardData.queue;
  const nextDue = workerQueue.find((item) => !item.orderStatus || item.orderStatus === "scheduled");

  const adminUsersData = isLive && adminUsers.data ? adminUsers.data : adminFallback.users;
  const liveStudents = adminUsersData.filter(
    (user) => user.role === "student" && !!user.registrationNumber,
  );
  const studentOptions = liveStudents;
  const filteredStudents = studentOptions.filter((student) => {
    const needle = studentSearch.trim().toLowerCase();
    if (!needle) {
      return true;
    }

    return (
      student.name.toLowerCase().includes(needle) ||
      (student.registrationNumber ?? "").toLowerCase().includes(needle) ||
      `${student.block ?? ""}${student.roomNumber ?? ""}`.toLowerCase().includes(needle)
    );
  });
  const selectedStudent =
    studentOptions.find((student) => student.id === selectedStudentId) ?? null;

  const adminTagRows = adminFallback.tags;
  const selectedStudentActiveTags = selectedStudent
    ? adminTagRows.filter(
        (tag) => tag.assignedUserId === selectedStudent.id && tag.status === "assigned",
      )
    : [];
  const unassignedTagPresets = adminTagRows
    .filter((tag) => tag.status === "unassigned")
    .slice(0, 8)
    .map((tag) => tag.code);

  function pushSessionEvent(event: Omit<SessionEvent, "id" | "at">) {
    setSessionEvents((current) => [
      {
        ...event,
        id: current.length ? current[0]!.id + 1 : 1,
        at: new Date().toISOString(),
      },
      ...current,
    ].slice(0, 10));
  }

  function showFeedback(next: Omit<FeedbackState, "id">) {
    setFeedbackId((current) => {
      const id = current + 1;
      setFeedback({ id, ...next });
      return id;
    });
  }

  async function executeWorkerScan(tagCode: string) {
    if (!isLive) {
      const data = demo.workerScanLaundry({ tagCode });
      queryClient.invalidateQueries();
      return {
        title: data.stage === "washed" ? "Bag washed" : "Bag submitted",
        message: data.message,
        detail: data.shouldNotifyStudent ? "Student notified" : "Ready for the next scan",
        status: data.stage,
      };
    }

    const data = await workerScan.mutateAsync({ tagCode });
    await queryClient.invalidateQueries();
    return {
      title: data.stage === "washed" ? "Bag washed" : "Bag submitted",
      message: data.message,
      detail: data.student.name,
      status: data.stage,
    };
  }

  async function executeStudentScan(tagCode: string) {
    if (!isLive) {
      const data = demo.studentCollectLaundry({ tagCode });
      queryClient.invalidateQueries();
      return {
        title: "Collected",
        message: data.message,
        detail: data.collectedBy === "proxy" ? "Proxy handoff" : "Owner handoff",
        status: "collected" as const,
      };
    }

    const data = await studentCollect.mutateAsync({ tagCode });
    await queryClient.invalidateQueries();
    return {
      title: "Collected",
      message: data.message,
      detail: data.collectedBy === "proxy" ? "Proxy handoff" : "Owner handoff",
      status: "collected" as const,
    };
  }

  async function executeAdminScan(tagCode: string) {
    if (!selectedStudent?.registrationNumber) {
      throw new Error("Select a student before scanning a tag");
    }

    if (adminMode === "bulk") {
      const duplicate = bulkQueue.some(
        (item) =>
          item.studentId === selectedStudent.id &&
          item.tagCode.trim().toUpperCase() === tagCode.trim().toUpperCase(),
      );

      if (duplicate) {
        throw new Error("This student-tag pair is already in the bulk queue");
      }

      setBulkQueue((current) =>
        current.concat({
          id: `${selectedStudent.id}-${tagCode}`,
          studentId: selectedStudent.id,
          studentName: selectedStudent.name,
          registrationNumber: selectedStudent.registrationNumber!,
          tagCode,
        }),
      );

      return {
        title: "Added to queue",
        message: `${selectedStudent.name} is queued for annual mapping`,
        detail: tagCode,
        status: undefined,
      };
    }

    if (adminMode === "replace") {
      if (!isLive) {
        const data = demo.adminReplaceLostTag({
          newTagCode: tagCode,
          registrationNumber: selectedStudent.registrationNumber,
          academicYear,
          lostTagCode: selectedLostTagCode ?? undefined,
        });
        queryClient.invalidateQueries();
        return {
          title: "Tag replaced",
          message: data.message,
          detail: selectedStudent.registrationNumber,
          status: undefined,
        };
      }

      const data = await adminAssign.mutateAsync({
        tagCode,
        registrationNumber: selectedStudent.registrationNumber,
        academicYear,
      });
      await queryClient.invalidateQueries();
      return {
        title: "Replacement assigned",
        message: selectedLostTagCode
          ? `${data.tag.code} assigned. Mark ${selectedLostTagCode} as lost when the backend replacement flow is added.`
          : `${data.tag.code} assigned as the replacement tag.`,
        detail: data.student.registrationNumber ?? data.student.name,
        status: undefined,
      };
    }

    if (!isLive) {
      const data = demo.adminAssignTag({
        tagCode,
        registrationNumber: selectedStudent.registrationNumber,
        academicYear,
      });
      queryClient.invalidateQueries();
      return {
        title: "Tag assigned",
        message: data.message,
        detail: selectedStudent.registrationNumber,
        status: undefined,
      };
    }

    const data = await adminAssign.mutateAsync({
      tagCode,
      registrationNumber: selectedStudent.registrationNumber,
      academicYear,
    });
    await queryClient.invalidateQueries();
    return {
      title: "Tag assigned",
      message: `${data.tag.code} mapped successfully`,
      detail: data.student.registrationNumber ?? data.student.name,
      status: undefined,
    };
  }

  async function handleCode(tagCode: string) {
    if (isProcessing || feedback || !tagCode.trim()) {
      return;
    }

    const normalized = tagCode.trim().toUpperCase();
    setIsProcessing(true);
    hapticImpact();

    try {
      const next =
        role === "worker"
          ? await executeWorkerScan(normalized)
          : role === "admin"
            ? await executeAdminScan(normalized)
            : await executeStudentScan(normalized);

      hapticSuccess();
      if (role === "worker") {
        pushSessionEvent({
          kind: "success",
          tagCode: normalized,
          title: next.title,
          message: next.message,
          detail: next.detail,
          status: next.status as LaundryStatus | undefined,
        });
      }
      showFeedback({
        kind: "success",
        title: next.title,
        message: next.message,
        detail: next.detail,
      });
      setLastFailedTag(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : "The scan could not be completed";
      hapticError();
      setLastFailedTag(normalized);
      if (role === "worker") {
        pushSessionEvent({
          kind: "error",
          tagCode: normalized,
          title: "Scan blocked",
          message,
        });
      }
      showFeedback({
        kind: "error",
        title:
          role === "worker"
            ? "Scan blocked"
            : role === "admin"
              ? adminMode === "replace"
                ? "Replacement blocked"
                : "Assign blocked"
              : "Collection blocked",
        message,
        detail: role === "worker" ? "No status change was applied" : undefined,
      });
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleBarcodeScanned(result: BarcodeScanningResult) {
    await handleCode(result.data);
  }

  async function applyBulkQueue() {
    if (!bulkQueue.length || isApplyingBulk) {
      return;
    }

    setIsApplyingBulk(true);
    const failures: typeof bulkQueue = [];
    let successCount = 0;

    for (const entry of bulkQueue) {
      try {
        if (!isLive) {
          demo.adminAssignTag({
            tagCode: entry.tagCode,
            registrationNumber: entry.registrationNumber,
            academicYear,
          });
        } else {
          await adminAssign.mutateAsync({
            tagCode: entry.tagCode,
            registrationNumber: entry.registrationNumber,
            academicYear,
          });
        }
        successCount += 1;
      } catch {
        failures.push(entry);
      }
    }

    await queryClient.invalidateQueries();
    setBulkQueue(failures);
    setIsApplyingBulk(false);
    setAdminBanner({
      tone: failures.length ? "warning" : "success",
      title: failures.length ? "Bulk mapping partially applied" : "Bulk mapping complete",
      detail: failures.length
        ? `${successCount} mapped, ${failures.length} still need attention.`
        : `${successCount} student tag mapping${successCount === 1 ? "" : "s"} completed.`,
    });
  }

  if (role === "admin") {
    return (
      <ScreenShell
        title="Tag assignment"
        role="admin"
        eyebrow="Admin mapping"
        subtitle="Search the student first, then scan or enter the tag. Switch between one-by-one mapping, bulk annual queueing, and lost-tag replacement."
      >
        {adminBanner ? (
          <InlineBanner tone={adminBanner.tone} title={adminBanner.title} detail={adminBanner.detail} icon="notifications-outline" />
        ) : null}

        {isAdminFallback ? (
          <InlineBanner
            tone="warning"
            title="Showing sample mapping data"
            detail="The live tag inventory or roster could not load, so this screen is using hardcoded student and tag samples."
            icon="alert-circle-outline"
          />
        ) : null}

        {isLive && !isAdminFallback && adminUsers.isLoading ? (
          <LoadingPanel
            title="Loading mapping tools"
            message="Fetching students and the current tag inventory."
          />
        ) : null}

        <GlassPanel className="p-5" style={{ gap: 16 }}>
          <SectionHeading
            eyebrow="Mode"
            title="Assignment workflow"
            detail="Pick the mode before scanning so the camera knows whether it should assign instantly, queue, or replace."
          />
          <View className="flex-row gap-3">
            {[
              { key: "single", label: "Single map" },
              { key: "bulk", label: "Bulk queue" },
              { key: "replace", label: "Replace lost" },
            ].map((mode) => (
              <Pressable
                key={mode.key}
                onPress={() => setAdminMode(mode.key as AdminMode)}
                style={{
                  flex: 1,
                  borderRadius: 999,
                  backgroundColor: adminMode === mode.key ? theme.accent : theme.panelAlt,
                  paddingVertical: 12,
                  paddingHorizontal: 12,
                }}
              >
                <Text
                  style={{
                    textAlign: "center",
                    color: adminMode === mode.key ? "#FFFFFF" : theme.text,
                    fontFamily: "Inter_700Bold",
                  }}
                >
                  {mode.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <InputField
            label="Academic year"
            value={academicYear}
            onChangeText={setAcademicYear}
            placeholder="2026-27"
          />
        </GlassPanel>

        <GlassPanel className="p-5" style={{ gap: 16 }}>
          <SectionHeading
            eyebrow="Target student"
            title="Search before scanning"
            detail="This is the missing step in the current flow. Tag assignment is much safer once the student is explicitly selected."
          />
          <InputField
            label="Search by name, reg no, or floor"
            value={studentSearch}
            onChangeText={setStudentSearch}
            placeholder="Aarya or 22BCE1001"
            autoCapitalize="none"
          />
          {selectedStudent ? (
            <View style={{ borderRadius: 24, backgroundColor: theme.panelAlt, padding: 16, gap: 12 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ color: theme.text, fontSize: 18, fontFamily: "Inter_800ExtraBold" }}>
                    {selectedStudent.name}
                  </Text>
                  <Text style={{ color: theme.textMuted }}>
                    {selectedStudent.registrationNumber} • {formatFloorLabel(selectedStudent.block, selectedStudent.roomNumber)}
                  </Text>
                </View>
                <StatusPill label={adminMode === "replace" ? "Replacement mode" : adminMode === "bulk" ? "Bulk queue" : "Single map"} tone={adminMode === "replace" ? "warning" : adminMode === "bulk" ? "info" : "accent"} />
              </View>
              {selectedStudentActiveTags.length ? (
                <View style={{ gap: 10 }}>
                  <Text style={{ color: theme.textSoft }}>Current active tags</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                    {selectedStudentActiveTags.map((tag) => (
                      <Pressable
                        key={tag.id}
                        onPress={() => setSelectedLostTagCode(tag.code)}
                        style={{
                          borderRadius: 999,
                          backgroundColor:
                            selectedLostTagCode === tag.code ? theme.warningMuted : theme.panelBg,
                          paddingHorizontal: 14,
                          paddingVertical: 10,
                          borderWidth: 1,
                          borderColor: selectedLostTagCode === tag.code ? theme.warning : theme.surfaceStroke,
                        }}
                      >
                        <Text
                          style={{
                            color: selectedLostTagCode === tag.code ? theme.warning : theme.text,
                            fontFamily: "Inter_700Bold",
                          }}
                        >
                          {tag.code}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : (
                <InlineBanner
                  tone="info"
                  title="No active tag mapped yet"
                  detail="This is normal for a first-time annual assignment."
                  icon="pricetag-outline"
                />
              )}
            </View>
          ) : (
            <EmptyStatePanel
              icon="person-outline"
              title="Select a student"
              message="Search by registration number or name, then pick a student before scanning any tag."
              tone="warning"
            />
          )}
          <View style={{ gap: 10 }}>
            {filteredStudents.slice(0, 5).map((student) => (
              <Pressable
                key={student.id}
                onPress={() => {
                  setSelectedStudentId(student.id);
                  setStudentSearch(student.registrationNumber ?? student.name);
                }}
                style={{
                  borderRadius: 22,
                  backgroundColor: theme.panelAlt,
                  padding: 14,
                }}
              >
                <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>{student.name}</Text>
                <Text style={{ color: theme.textMuted, marginTop: 4 }}>
                  {student.registrationNumber} • {formatFloorLabel(student.block, student.roomNumber)}
                </Text>
              </Pressable>
            ))}
          </View>
        </GlassPanel>

        <GlassPanel className="p-5" style={{ gap: 16 }}>
          <SectionHeading
            eyebrow="Scanner"
            title="Scan or enter a tag"
            detail={
              adminMode === "bulk"
                ? "Bulk mode queues student-tag pairs first, then applies them in one pass."
                : adminMode === "replace"
                  ? "Replacement mode marks the selected active tag lost before assigning the new one."
                  : "Single map assigns immediately as soon as the tag is read."
            }
          />
          {permission?.granted ? (
            <View
              style={{
                height: 240,
                overflow: "hidden",
                borderRadius: 28,
                backgroundColor: "#000",
              }}
            >
              <CameraView
                style={{ flex: 1 }}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes }}
                onBarcodeScanned={selectedStudent && !isProcessing ? handleBarcodeScanned : undefined}
              />
              <View
                pointerEvents="none"
                style={{
                  ...StyleSheet.absoluteFillObject,
                  paddingTop: 24,
                  paddingBottom: 24,
                  justifyContent: "space-between",
                }}
              >
                <View style={{ alignItems: "center" }}>
                  <Text style={{ color: "#FFFFFF", fontFamily: "Inter_700Bold", fontSize: 14 }}>
                    {selectedStudent ? `Target ${selectedStudent.registrationNumber}` : "Pick a student first"}
                  </Text>
                </View>
                <View style={{ alignItems: "center", gap: 12 }}>
                  <ScannerFrame color={theme.accent} />
                  <Text style={{ color: "rgba(255,255,255,0.8)", fontSize: 13 }}>
                    Center the barcode inside the frame
                  </Text>
                </View>
              </View>
            </View>
          ) : (
            <EmptyStatePanel
              icon="camera-outline"
              title="Camera access is off"
              message="You can still keep mapping tags right now with manual barcode entry below."
              tone="info"
            />
          )}
          {!permission?.granted ? (
            <ActionButton label="Allow camera" onPress={() => requestPermission()} />
          ) : null}
          <BarcodeInput
            label="Manual barcode entry"
            hint="Useful when a tag is scratched, the camera is blocked, or you are bulk-mapping from a printed list."
            actionLabel={adminMode === "bulk" ? "Add to bulk queue" : adminMode === "replace" ? "Replace with this tag" : "Assign this tag"}
            onSubmit={handleCode}
            presets={unassignedTagPresets}
            pending={isProcessing}
          />
        </GlassPanel>

        {adminMode === "bulk" ? (
          <GlassPanel className="p-5" style={{ gap: 16 }}>
            <SectionHeading
              eyebrow="Bulk queue"
              title="Annual mapping batch"
              detail="Queue multiple student-tag pairs, then apply them together when the desk is ready."
            />
            {bulkQueue.length ? (
              <>
                {bulkQueue.map((entry) => (
                  <QueueItem
                    key={entry.id}
                    title={entry.studentName}
                    detail={`${entry.registrationNumber} • ${entry.tagCode}`}
                    meta="Queued for mapping"
                    status="submitted"
                  />
                ))}
                <ActionButton
                  label={isApplyingBulk ? "Applying queue..." : "Apply queued mappings"}
                  onPress={applyBulkQueue}
                />
              </>
            ) : (
              <EmptyStatePanel
                icon="albums-outline"
                title="Queue is empty"
                message="Select a student, then scan tags to build the annual mapping batch."
                tone="info"
              />
            )}
          </GlassPanel>
        ) : null}
      </ScreenShell>
    );
  }

  if (!permission?.granted) {
    return (
      <ScreenShell
        title={role === "worker" ? "Worker scan" : "Collection scan"}
        role={role}
        eyebrow={role === "worker" ? "Worker scanner" : "Student collection"}
        subtitle={
          role === "worker"
            ? "Camera access powers the fast path, but manual entry still keeps the queue moving."
            : "Allow camera access for the smoothest collection flow, or enter the tag manually below."
        }
      >
        <EmptyStatePanel
          icon="camera-outline"
          title="Camera access needed"
          message="The scanner uses the live feed for the quickest experience, but you can still keep moving with manual entry."
          tone="info"
        />
        <ActionButton label="Allow camera" onPress={() => requestPermission()} />
        <BarcodeInput
          label="Manual barcode entry"
          hint={role === "worker" ? "Useful when the camera is blocked or bags are moving too quickly." : "Enter the bag code if you cannot use the live camera right now."}
          actionLabel={role === "worker" ? "Run worker scan" : "Collect with this tag"}
          onSubmit={handleCode}
          presets={role === "worker" ? workerQueue.slice(0, 5).map((item) => item.tagCode).filter(Boolean) as string[] : []}
          pending={isProcessing}
        />
      </ScreenShell>
    );
  }

  if (role === "worker") {
    const awaitingDropOff = workerQueue.filter((item) => !item.orderStatus || item.orderStatus === "scheduled");
    const readyRack = workerQueue.filter((item) => item.orderStatus === "washed");
    const submittedCount = sessionEvents.filter((item) => item.kind === "success" && item.status === "submitted").length;
    const washedCount = sessionEvents.filter((item) => item.kind === "success" && item.status === "washed").length;
    const errorCount = sessionEvents.filter((item) => item.kind === "error").length;

    return (
      <View style={{ flex: 1, backgroundColor: "#000" }}>
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes }}
          onBarcodeScanned={isProcessing || feedback ? undefined : handleBarcodeScanned}
        />

        <View
          pointerEvents="none"
          style={{
            ...StyleSheet.absoluteFillObject,
            justifyContent: "space-between",
            paddingTop: 30,
            paddingBottom: manualEntryOpen ? 290 : 124,
            paddingHorizontal: 16,
          }}
        >
          <View style={{ gap: 12 }}>
            <View style={{ alignItems: "center" }}>
              <StatusPill label="Continuous worker scan" tone="accent" icon="scan-outline" />
            </View>
            {isWorkerFallback ? (
              <InlineBanner
                tone="warning"
                title="Sample worker queue"
                detail="Live queue data is unavailable, so scan hints and counters are using hardcoded examples."
                icon="alert-circle-outline"
              />
            ) : null}
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <MetricTile label="Session" value={String(sessionEvents.length)} tone="accent" icon="flash-outline" />
                </View>
                <View style={{ flex: 1 }}>
                  <MetricTile label="Submitted" value={String(submittedCount)} tone="info" icon="download-outline" />
                </View>
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <MetricTile label="Washed" value={String(washedCount)} tone="success" icon="checkmark-done-outline" />
                </View>
                <View style={{ flex: 1 }}>
                  <MetricTile label="Blocked" value={String(errorCount)} tone="danger" icon="alert-circle-outline" />
                </View>
              </View>
            </View>
          </View>

          <View style={{ alignItems: "center", gap: 16 }}>
            <ScannerFrame color={feedback?.kind === "error" ? theme.warning : theme.accent} />
            <Text style={{ color: "rgba(255,255,255,0.82)", fontSize: 13 }}>
              {isProcessing ? "Checking..." : "Keep moving. No tap is needed between scans."}
            </Text>
          </View>

          <View style={{ gap: 10 }}>
            {nextDue ? (
              <GlassPanel style={{ padding: 14, backgroundColor: theme.panelBg }}>
                <Text style={{ color: theme.textSoft, fontSize: 12 }}>Next due bag</Text>
                <Text style={{ color: theme.text, fontFamily: "Inter_700Bold", marginTop: 6 }}>
                  {nextDue.studentName} • {formatCompactFloorLabel(nextDue.block, nextDue.roomNumber)}
                </Text>
                <Text style={{ color: theme.textMuted, marginTop: 4 }}>
                  {nextDue.tagCode ?? "No active tag"} • waiting for first scan
                </Text>
              </GlassPanel>
            ) : null}
            {sessionEvents.slice(0, 3).map((item) => (
              <GlassPanel key={item.id} style={{ padding: 12, backgroundColor: item.kind === "success" ? theme.panelBg : theme.panelSoft }}>
                <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>
                  {item.title} • {item.tagCode}
                </Text>
                <Text style={{ color: theme.textMuted, marginTop: 4 }}>
                  {item.message}
                </Text>
              </GlassPanel>
            ))}
          </View>
        </View>

        <View
          style={{
            position: "absolute",
            left: 16,
            right: 16,
            bottom: 32,
            gap: 12,
          }}
        >
          {manualEntryOpen ? (
            <GlassPanel className="p-5" style={{ gap: 16 }}>
              <BarcodeInput
                label="Manual fallback"
                hint="Type the tag if the camera misses it or if a damaged barcode needs a second path."
                actionLabel="Run worker scan"
                onSubmit={handleCode}
                presets={awaitingDropOff.slice(0, 6).map((item) => item.tagCode).filter(Boolean) as string[]}
                pending={isProcessing}
              />
              {lastFailedTag ? (
                <Pressable
                  onPress={() => handleCode(lastFailedTag)}
                  style={{
                    borderRadius: 20,
                    backgroundColor: theme.panelAlt,
                    paddingVertical: 12,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>
                    Retry last blocked tag {lastFailedTag}
                  </Text>
                </Pressable>
              ) : null}
            </GlassPanel>
          ) : null}
          <View style={{ flexDirection: "row", gap: 12 }}>
            <View style={{ flex: 1 }}>
              <ActionButton
                label={manualEntryOpen ? "Hide fallback" : "Manual fallback"}
                onPress={() => setManualEntryOpen((current) => !current)}
                variant="outline"
              />
            </View>
            <View style={{ flex: 1 }}>
              <ActionButton
                label={`Ready rack ${readyRack.length}`}
                onPress={() => setManualEntryOpen(true)}
              />
            </View>
          </View>
        </View>

        {feedback ? <WorkerFeedback feedback={feedback} /> : null}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes }}
        onBarcodeScanned={isProcessing || feedback ? undefined : handleBarcodeScanned}
      />

      <View
        pointerEvents="none"
        style={{
          ...StyleSheet.absoluteFillObject,
          justifyContent: "space-between",
          paddingTop: 68,
          paddingBottom: 148,
          paddingHorizontal: 20,
        }}
      >
        <View style={{ alignItems: "center", gap: 8 }}>
          <View
            style={{
              borderRadius: 999,
              backgroundColor: "rgba(0,0,0,0.52)",
              paddingHorizontal: 14,
              paddingVertical: 8,
            }}
          >
            <Text style={{ color: "#FFFFFF", fontFamily: "Inter_700Bold", fontSize: 14 }}>Collection scan</Text>
          </View>
          <Text style={{ color: "rgba(255,255,255,0.78)", fontSize: 13, fontFamily: "Inter_600SemiBold" }}>
            {isProcessing ? "Checking owner or proxy..." : "Owner or approved proxy"}
          </Text>
        </View>

        <View style={{ alignItems: "center", gap: 18 }}>
          <ScannerFrame color={feedback?.kind === "error" ? theme.warning : theme.accent} />
          <Text style={{ color: "rgba(255,255,255,0.82)", fontSize: 13 }}>
            Center the barcode inside the frame
          </Text>
        </View>
      </View>

      <View style={{ position: "absolute", left: 16, right: 16, bottom: 28 }}>
        <Pressable
          onPress={() => setManualEntryOpen((current) => !current)}
          style={{
            borderRadius: 24,
            backgroundColor: "rgba(0,0,0,0.58)",
            paddingVertical: 14,
            alignItems: "center",
          }}
        >
          <Text style={{ color: "#FFFFFF", fontFamily: "Inter_700Bold" }}>
            {manualEntryOpen ? "Hide manual entry" : "Use manual entry"}
          </Text>
        </Pressable>
      </View>

      {manualEntryOpen ? (
        <View
          style={{
            position: "absolute",
            left: 16,
            right: 16,
            bottom: 86,
          }}
        >
          <GlassPanel className="p-5" style={{ gap: 14 }}>
            <BarcodeInput
              label="Manual collection"
              hint="Enter the bag code if the live camera path is not available."
              actionLabel="Collect with this tag"
              onSubmit={handleCode}
              pending={isProcessing}
            />
          </GlassPanel>
        </View>
      ) : null}

      {feedback ? <OverlayFeedback feedback={feedback} theme={theme} /> : null}
    </View>
  );
}

function ActionButton({
  label,
  onPress,
  variant = "solid",
}: {
  label: string;
  onPress: () => void;
  variant?: "solid" | "outline";
}) {
  const theme = useUITheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        borderRadius: 24,
        borderCurve: "continuous",
        alignItems: "center",
        paddingVertical: 16,
        backgroundColor: variant === "solid" ? theme.accent : theme.panelBg,
        borderWidth: 1,
        borderColor:
          variant === "solid"
            ? theme.isLight
              ? "rgba(255,255,255,0.24)"
              : "rgba(255,255,255,0.08)"
            : theme.surfaceStroke,
        boxShadow: variant === "solid" ? theme.shadow : undefined,
      }}
    >
      <Text
        style={{
          color: variant === "solid" ? "#FFFFFF" : theme.text,
          fontFamily: "Inter_800ExtraBold",
          fontSize: 15,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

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
