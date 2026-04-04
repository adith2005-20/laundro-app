import { useMutation, useQuery } from "@tanstack/react-query";
import { CameraView, useCameraPermissions, type BarcodeScanningResult, type BarcodeType } from "expo-camera";
import LottieView from "lottie-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { AdminAccessGate } from "@/components/admin-access-gate";
import { BarcodeInput } from "@/components/barcode-input";
import { GlassPanel } from "@/components/glass-panel";
import { ScreenShell } from "@/components/screen-shell";
import { useDemoApp } from "@/contexts/demo-app-context";
import { getCurrentAcademicYear } from "@/lib/admin-runtime";
import { authClient } from "@/lib/auth-client";
import { hapticError, hapticImpact, hapticSuccess } from "@/lib/haptics";
import { useUITheme } from "@/lib/ui-theme";
import { queryClient, trpc } from "@/utils/trpc";

const successAnimation = require("@/assets/lottie/success-check.json");
const warningAnimation = require("@/assets/lottie/warning.json");
const FEEDBACK_DURATION_MS = 2400;
const SCAN_LOCK_DURATION_MS = FEEDBACK_DURATION_MS + 350;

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
  note?: string | null;
};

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

function FeedbackOverlay({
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
              color: feedback.kind === "success" ? theme.success : theme.accentText,
              fontSize: 13,
              fontFamily: "Inter_700Bold",
              textAlign: "center",
            }}
          >
            {feedback.detail}
          </Text>
        ) : null}
        {feedback.note ? (
          <View
            style={{
              marginTop: 12,
              borderRadius: 16,
              backgroundColor: theme.accentMuted,
              paddingHorizontal: 14,
              paddingVertical: 10,
              flexDirection: "row",
              alignItems: "flex-start",
              gap: 8,
              width: "100%",
            }}
          >
            <Ionicons name="document-text" size={16} color={theme.accentText} style={{ marginTop: 2 }} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.accentText, fontFamily: "Inter_700Bold", fontSize: 11, marginBottom: 3 }}>Student instructions</Text>
              <Text style={{ color: theme.text, fontSize: 13, lineHeight: 18 }}>{feedback.note}</Text>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function AdminInputField({
  label,
  value,
  onChangeText,
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
}) {
  const theme = useUITheme();

  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: theme.textSoft }}>{label}</Text>
      <View
        style={{
          borderRadius: 22,
          borderCurve: "continuous",
          backgroundColor: theme.inputBg,
          paddingHorizontal: 16,
          paddingVertical: 14,
        }}
      >
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={theme.textSoft}
          autoCapitalize="characters"
          autoCorrect={false}
          style={{ color: theme.text, fontSize: 16, fontFamily: "Inter_700Bold" }}
        />
      </View>
    </View>
  );
}

export default function ScannerScreen() {
  const theme = useUITheme();
  const { data: session } = authClient.useSession();
  const demo = useDemoApp();
  const liveRole = (session?.user as { role?: "student" | "worker" | "admin" } | undefined)?.role;
  const role = liveRole ?? demo.currentUser.role;
  const isLive = !!session?.user;
  const [permission, requestPermission] = useCameraPermissions();
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [feedbackId, setFeedbackId] = useState(0);
  const scanLockRef = useRef(false);
  const scanLockTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastScanRef = useRef<{ code: string; at: number } | null>(null);

  const workerScan = useMutation(trpc.workerScanLaundry.mutationOptions());
  const studentCollect = useMutation(trpc.studentCollectLaundry.mutationOptions());
  const adminAssign = useMutation(trpc.adminAssignTagToStudent.mutationOptions());
  const [academicYear, setAcademicYear] = useState(getCurrentAcademicYear());
  const [registrationNumber, setRegistrationNumber] = useState("");

  const adminUsers = useQuery(
    trpc.adminListUsers.queryOptions(undefined, {
      enabled: isLive && role === "admin",
    }),
  );
  const adminTagInventory = useQuery(
    trpc.adminTagInventory.queryOptions(
      {
        academicYear,
      },
      {
        enabled: isLive && role === "admin",
      },
    ),
  );
  const normalizedRegistrationNumber = registrationNumber.trim().toUpperCase();
  const studentRoster = isLive ? adminUsers.data ?? [] : demo.users;
  const matchedStudent = studentRoster.find(
    (item) =>
      item.role === "student"
      && item.registrationNumber?.trim().toUpperCase() === normalizedRegistrationNumber,
  );
  const adminInventory = useMemo(() => {
    if (isLive) {
      return (
        adminTagInventory.data ?? {
          mappedCount: 0,
          unmappedCount: 0,
          lostCount: 0,
          tags: [],
        }
      );
    }

    const tags = demo.tags.filter((item) => item.academicYear === academicYear);
    return {
      mappedCount: tags.filter((item) => item.status === "assigned").length,
      unmappedCount: tags.filter((item) => item.status === "unassigned").length,
      lostCount: tags.filter((item) => item.status === "lost").length,
      tags: tags.map((item) => {
        const student = demo.users.find((user) => user.id === item.assignedUserId);
        return {
          ...item,
          assignedStudentName: student?.name ?? null,
          registrationNumber: student?.registrationNumber ?? null,
          block: student?.block ?? null,
          roomNumber: student?.roomNumber ?? null,
        };
      }),
    };
  }, [academicYear, adminTagInventory.data, demo.tags, demo.users, isLive]);
  const unmappedTags = adminInventory.tags.filter((item) => item.status === "unassigned");
  const mappedTags = [...adminInventory.tags]
    .filter((item) => item.status === "assigned")
    .sort((left, right) => (right.assignedAt ?? "").localeCompare(left.assignedAt ?? ""))
    .slice(0, 5);

  useEffect(() => {
    if (!feedback) {
      return;
    }

    const timeoutId = setTimeout(() => {
      setFeedback(null);
    }, FEEDBACK_DURATION_MS);

    return () => clearTimeout(timeoutId);
  }, [feedback]);

  useEffect(() => {
    return () => {
      if (scanLockTimeoutRef.current) {
        clearTimeout(scanLockTimeoutRef.current);
      }
    };
  }, []);

  function lockScanner(duration = SCAN_LOCK_DURATION_MS) {
    scanLockRef.current = true;

    if (scanLockTimeoutRef.current) {
      clearTimeout(scanLockTimeoutRef.current);
    }

    scanLockTimeoutRef.current = setTimeout(() => {
      scanLockRef.current = false;
      scanLockTimeoutRef.current = null;
    }, duration);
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
      const scanEvent = demo.recentScans[0];
      return {
        title: data.stage === "washed" ? "Bag washed" : "Bag submitted",
        message: data.message,
        detail: data.shouldNotifyStudent ? "Student notified" : "Ready for next scan",
        note: scanEvent?.note ?? null,
      };
    }

    const data = await workerScan.mutateAsync({ tagCode });
    await queryClient.invalidateQueries();
    return {
      title: data.stage === "washed" ? "Bag washed" : "Bag submitted",
      message: data.message,
      detail: data.student.name,
      note: data.note ?? null,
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
      };
    }

    const data = await studentCollect.mutateAsync({ tagCode });
    await queryClient.invalidateQueries();
    return {
      title: "Collected",
      message: data.message,
      detail: data.collectedBy === "proxy" ? "Proxy handoff" : "Owner handoff",
    };
  }

  async function executeAdminScan(tagCode: string) {
    if (!normalizedRegistrationNumber) {
      throw new Error("Enter a student registration number before scanning");
    }

    if (!matchedStudent) {
      throw new Error("Student not found for the entered registration number");
    }

    if (!isLive) {
      const data = demo.adminAssignTag({
        tagCode,
        registrationNumber: normalizedRegistrationNumber,
        academicYear,
      });
      queryClient.invalidateQueries();
      return {
        title: "Tag assigned",
        message: data.message,
        detail: normalizedRegistrationNumber,
      };
    }

    const data = await adminAssign.mutateAsync({
      tagCode,
      registrationNumber: normalizedRegistrationNumber,
      academicYear,
    });
    await queryClient.invalidateQueries();
    return {
      title: "Tag assigned",
      message: `${data.tag.code} mapped successfully`,
      detail: data.replacedTagCode
        ? `Replaced ${data.replacedTagCode}`
        : data.student.registrationNumber ?? data.student.name,
    };
  }

  async function processTagCode(tagCode: string) {
    if (scanLockRef.current || isProcessing || feedback) {
      return;
    }

    if (!tagCode) {
      return;
    }

    const now = Date.now();
    if (
      lastScanRef.current?.code === tagCode &&
      now - lastScanRef.current.at < SCAN_LOCK_DURATION_MS
    ) {
      return;
    }

    lastScanRef.current = { code: tagCode, at: now };
    lockScanner();

    setIsProcessing(true);
    hapticImpact();

    try {
      const next =
        role === "worker"
          ? await executeWorkerScan(tagCode)
          : role === "admin"
            ? await executeAdminScan(tagCode)
            : await executeStudentScan(tagCode);

      hapticSuccess();
      showFeedback({
        kind: "success",
        ...next,
      });
    } catch (error) {
      hapticError();
      showFeedback({
        kind: "error",
        title: role === "worker" ? "Scan blocked" : role === "admin" ? "Assign failed" : "Collection blocked",
        message: error instanceof Error ? error.message : "The scan could not be completed",
        detail: role === "worker" ? "No status change was applied" : undefined,
      });
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleBarcodeScanned(result: BarcodeScanningResult) {
    const tagCode = result.data.trim().toUpperCase();
    await processTagCode(tagCode);
  }

  const headerTitle =
    role === "worker" ? "Worker scan" : role === "admin" ? "Tag assign" : "Collection scan";
  const headerDetail =
    role === "worker"
      ? "Point at bag barcode"
      : role === "admin"
        ? matchedStudent
          ? `${matchedStudent.name} • ${normalizedRegistrationNumber}`
          : "Enter registration number first"
        : "Owner or proxy";

  if (role === "admin") {
    return (
      <AdminAccessGate role={role} title="Tag assign">
        <ScreenShell title="Tag assign" role="admin">
          {isLive && (adminUsers.isPending || adminTagInventory.isPending) ? (
            <GlassPanel className="p-5">
              <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>Loading tag inventory...</Text>
            </GlassPanel>
          ) : null}

          {isLive && (adminUsers.error || adminTagInventory.error) ? (
            <GlassPanel className="p-5" style={{ backgroundColor: theme.panelSoft }}>
              <Text style={{ color: theme.accentText, fontFamily: "Inter_700Bold" }}>
                {adminUsers.error?.message ?? adminTagInventory.error?.message ?? "Admin tools could not be loaded"}
              </Text>
            </GlassPanel>
          ) : null}

          <GlassPanel className="p-5" style={{ gap: 12 }}>
            <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold" }}>
              One-time mapping flow
            </Text>
            <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
              Enter a student registration number, then scan one unmapped QR or barcode tag. Each
              student keeps one active tag per academic year.
            </Text>
            <AdminInputField
              label="Academic year"
              value={academicYear}
              onChangeText={setAcademicYear}
              placeholder="2026-27"
            />
            <AdminInputField
              label="Student registration number"
              value={registrationNumber}
              onChangeText={setRegistrationNumber}
              placeholder="22BCE1001"
            />
            <View
              style={{
                borderRadius: 22,
                backgroundColor: matchedStudent ? theme.accentMuted : theme.panelAlt,
                padding: 16,
              }}
            >
              <Text
                style={{
                  color: matchedStudent ? theme.accentText : theme.text,
                  fontFamily: "Inter_700Bold",
                }}
              >
                {matchedStudent ? matchedStudent.name : "Student lookup"}
              </Text>
              <Text style={{ color: theme.textMuted, marginTop: 6, lineHeight: 22 }}>
                {matchedStudent
                  ? `${matchedStudent.block ?? "-"}-${matchedStudent.roomNumber ?? "-"} • ${matchedStudent.registrationNumber ?? "No reg"}`
                  : "Enter a valid student registration number before scanning the physical tag."}
              </Text>
            </View>
          </GlassPanel>

          <GlassPanel className="p-5" style={{ gap: 16 }}>
            <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold" }}>
              Scan or type the tag
            </Text>
            {permission?.granted ? (
              <View
                style={{
                  height: 300,
                  overflow: "hidden",
                  borderRadius: 28,
                  borderCurve: "continuous",
                  backgroundColor: "#000",
                  position: "relative",
                }}
              >
                <CameraView
                  style={{ flex: 1 }}
                  facing="back"
                  barcodeScannerSettings={{ barcodeTypes }}
                  onBarcodeScanned={
                    isProcessing || feedback || !matchedStudent ? undefined : handleBarcodeScanned
                  }
                />
                <View
                  pointerEvents="none"
                  style={{
                    ...StyleSheet.absoluteFillObject,
                    justifyContent: "space-between",
                    paddingTop: 20,
                    paddingBottom: 24,
                    paddingHorizontal: 20,
                  }}
                >
                  <View style={{ alignItems: "center", gap: 6 }}>
                    <View
                      style={{
                        borderRadius: 999,
                        backgroundColor: "rgba(0,0,0,0.52)",
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                      }}
                    >
                      <Text style={{ color: "#FFFFFF", fontFamily: "Inter_700Bold", fontSize: 14 }}>
                        {headerTitle}
                      </Text>
                    </View>
                    <Text
                      style={{
                        color: "rgba(255,255,255,0.78)",
                        fontSize: 13,
                        fontFamily: "Inter_600SemiBold",
                        textAlign: "center",
                      }}
                    >
                      {isProcessing ? "Checking..." : headerDetail}
                    </Text>
                  </View>

                  <View style={{ alignItems: "center", gap: 14 }}>
                    <ScannerFrame color={feedback?.kind === "error" ? theme.warning : theme.accent} />
                    <Text style={{ color: "rgba(255,255,255,0.82)", fontSize: 13 }}>
                      Center the tag inside the frame
                    </Text>
                  </View>
                </View>

                {feedback ? <FeedbackOverlay feedback={feedback} theme={theme} /> : null}
              </View>
            ) : (
              <View
                style={{
                  borderRadius: 24,
                  backgroundColor: theme.panelAlt,
                  padding: 16,
                  gap: 12,
                }}
              >
                <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>Camera optional</Text>
                <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
                  You can grant camera access for live scans or type a tag manually below.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Allow camera"
                  onPress={() => {
                    hapticImpact();
                    requestPermission();
                  }}
                  style={{
                    borderRadius: 20,
                    backgroundColor: theme.accent,
                    alignItems: "center",
                    paddingVertical: 14,
                  }}
                >
                  <Text style={{ color: "#FFFFFF", fontFamily: "Inter_800ExtraBold" }}>Allow camera</Text>
                </Pressable>
              </View>
            )}

            <BarcodeInput
              label="Manual fallback"
              hint="Use this if the student scans from their phone or if you are testing without the camera."
              actionLabel={adminAssign.isPending || isProcessing ? "Assigning..." : "Assign tag"}
              onSubmit={(code) => {
                void processTagCode(code);
              }}
              presets={unmappedTags.slice(0, 6).map((item) => item.code)}
              pending={adminAssign.isPending || isProcessing}
            />
          </GlassPanel>

          <View className="flex-row gap-3">
            <GlassPanel className="p-4" style={{ flex: 1 }}>
              <Text style={{ color: theme.textSoft }}>Mapped</Text>
              <Text style={{ color: theme.text, fontSize: 30, fontFamily: "Inter_900Black", marginTop: 8 }}>
                {adminInventory.mappedCount}
              </Text>
            </GlassPanel>
            <GlassPanel className="p-4" style={{ flex: 1 }}>
              <Text style={{ color: theme.textSoft }}>Unmapped</Text>
              <Text style={{ color: theme.accentText, fontSize: 30, fontFamily: "Inter_900Black", marginTop: 8 }}>
                {adminInventory.unmappedCount}
              </Text>
            </GlassPanel>
            <GlassPanel className="p-4" style={{ flex: 1 }}>
              <Text style={{ color: theme.textSoft }}>Lost</Text>
              <Text style={{ color: theme.warning, fontSize: 30, fontFamily: "Inter_900Black", marginTop: 8 }}>
                {adminInventory.lostCount}
              </Text>
            </GlassPanel>
          </View>

          <GlassPanel className="p-5">
            <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 14 }}>
              Unmapped stock
            </Text>
            <View style={{ gap: 10 }}>
              {unmappedTags.length ? (
                unmappedTags.slice(0, 8).map((tag) => (
                  <View key={tag.id} style={{ borderRadius: 22, backgroundColor: theme.panelAlt, padding: 14 }}>
                    <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>{tag.code}</Text>
                    <Text style={{ color: theme.textSoft, marginTop: 4 }}>{tag.academicYear}</Text>
                  </View>
                ))
              ) : (
                <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
                  No unmapped tags left for this academic year.
                </Text>
              )}
            </View>
          </GlassPanel>

          <GlassPanel className="p-5">
            <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 14 }}>
              Recent assignments
            </Text>
            <View style={{ gap: 10 }}>
              {mappedTags.length ? (
                mappedTags.map((tag) => (
                  <View key={tag.id} style={{ borderRadius: 22, backgroundColor: theme.panelAlt, padding: 14 }}>
                    <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>
                      {tag.code} • {tag.assignedStudentName ?? "Student"}
                    </Text>
                    <Text style={{ color: theme.textSoft, marginTop: 4 }}>
                      {tag.registrationNumber ?? "No reg"} {tag.block && tag.roomNumber ? `• ${tag.block}-${tag.roomNumber}` : ""}
                    </Text>
                  </View>
                ))
              ) : (
                <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
                  No mapped tags to show yet.
                </Text>
              )}
            </View>
          </GlassPanel>
        </ScreenShell>
      </AdminAccessGate>
    );
  }

  if (!permission) {
    return <View style={{ flex: 1, backgroundColor: "#000" }} />;
  }

  if (!permission.granted) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: theme.appBg,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 28,
          gap: 16,
        }}
      >
        <Text style={{ color: theme.text, fontSize: 28, fontFamily: "Inter_900Black", textAlign: "center" }}>
          Camera access needed
        </Text>
        <Text style={{ color: theme.textMuted, textAlign: "center", lineHeight: 22 }}>
          The scanner uses the live camera feed only.
        </Text>
        <Pressable
          onPress={() => {
            hapticImpact();
            requestPermission();
          }}
          style={{
            marginTop: 8,
            borderRadius: 24,
            backgroundColor: theme.accent,
            paddingHorizontal: 22,
            paddingVertical: 16,
          }}
        >
          <Text style={{ color: "#FFFFFF", fontFamily: "Inter_800ExtraBold", fontSize: 16 }}>
            Allow camera
          </Text>
        </Pressable>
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
            <Text style={{ color: "#FFFFFF", fontFamily: "Inter_700Bold", fontSize: 14 }}>{headerTitle}</Text>
          </View>
          <Text style={{ color: "rgba(255,255,255,0.78)", fontSize: 13, fontFamily: "Inter_600SemiBold" }}>
            {isProcessing ? "Checking..." : headerDetail}
          </Text>
        </View>

        <View style={{ alignItems: "center", gap: 18 }}>
          <ScannerFrame color={feedback?.kind === "error" ? theme.warning : theme.accent} />
          <Text style={{ color: "rgba(255,255,255,0.82)", fontSize: 13 }}>
            Center the barcode inside the frame
          </Text>
        </View>
      </View>

      {feedback ? <FeedbackOverlay feedback={feedback} theme={theme} /> : null}
    </View>
  );
}
