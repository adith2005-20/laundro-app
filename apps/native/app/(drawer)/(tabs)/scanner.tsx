import { useMutation } from "@tanstack/react-query";
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
  type BarcodeType,
} from "expo-camera";
import LottieView from "lottie-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useDemoApp } from "@/contexts/demo-app-context";
import { authClient } from "@/lib/auth-client";
import { hapticError, hapticImpact, hapticSelection, hapticSuccess } from "@/lib/haptics";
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

const FEEDBACK_DURATION_MS = 2400;
const REPEAT_SCAN_COOLDOWN_MS = 2800;

type FeedbackState = {
  id: number;
  kind: "success" | "error";
  title: string;
  message: string;
  detail?: string;
};

type WorkerMode = "submission" | "washing" | "keep_in_rack";

function formatRackLabel(rack: { block: string; name: string }) {
  return `${rack.block}-${rack.name}`;
}

function ScannerFrame({ color }: { color: string }) {
  const cornerStyle = {
    position: "absolute" as const,
    width: 42,
    height: 42,
    borderColor: color,
  };

  return (
    <View
      style={{
        pointerEvents: "none",
        width: 248,
        height: 248,
        borderRadius: 36,
        alignSelf: "center",
      }}
    >
      <View
        style={[
          cornerStyle,
          { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 20 },
        ]}
      />
      <View
        style={[
          cornerStyle,
          { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 20 },
        ]}
      />
      <View
        style={[
          cornerStyle,
          {
            bottom: 0,
            left: 0,
            borderBottomWidth: 4,
            borderLeftWidth: 4,
            borderBottomLeftRadius: 20,
          },
        ]}
      />
      <View
        style={[
          cornerStyle,
          {
            bottom: 0,
            right: 0,
            borderBottomWidth: 4,
            borderRightWidth: 4,
            borderBottomRightRadius: 20,
          },
        ]}
      />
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
  const animationSource =
    feedback.kind === "success" ? successAnimation : warningAnimation;

  return (
    <View
      style={{
        pointerEvents: "none",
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
  const [workerMode, setWorkerMode] = useState<WorkerMode>("submission");
  const [pendingRackTagCode, setPendingRackTagCode] = useState<string | null>(null);
  const scanLockRef = useRef(false);
  const unlockTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastScanRef = useRef<{ tagCode: string; at: number } | null>(null);

  const workerProcess = useMutation(trpc.workerProcessLaundry.mutationOptions());
  const workerPlaceOnRack = useMutation(trpc.workerPlaceLaundryOnRack.mutationOptions());
  const studentCollect = useMutation(trpc.studentCollectLaundry.mutationOptions());
  const adminAssign = useMutation(trpc.adminAssignTagToStudent.mutationOptions());

  const adminTargetRegistrationNumber = useMemo(() => {
    if (!isLive) {
      return demo.users.find((item) => item.role === "student")?.registrationNumber ?? null;
    }

    return (
      (session?.user as { registrationNumber?: string | null } | undefined)?.registrationNumber ??
      null
    );
  }, [demo.users, isLive, session?.user]);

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
      if (unlockTimeoutRef.current) {
        clearTimeout(unlockTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (role !== "worker" || workerMode !== "keep_in_rack") {
      setPendingRackTagCode(null);
    }
  }, [role, workerMode]);

  function scheduleUnlock() {
    if (unlockTimeoutRef.current) {
      clearTimeout(unlockTimeoutRef.current);
    }

    unlockTimeoutRef.current = setTimeout(() => {
      scanLockRef.current = false;
    }, FEEDBACK_DURATION_MS);
  }

  function showFeedback(next: Omit<FeedbackState, "id">) {
    setFeedbackId((current) => {
      const id = current + 1;
      setFeedback({ id, ...next });
      return id;
    });
  }

  async function executeWorkerScan(tagCode: string) {
    if (workerMode === "keep_in_rack") {
      if (!pendingRackTagCode) {
        setPendingRackTagCode(tagCode);
        return {
          title: "Bag selected",
          message: "Now scan the rack QR to complete placement.",
          detail: tagCode,
        };
      }

      if (!isLive) {
        const data = demo.workerPlaceLaundryOnRack({
          tagCode: pendingRackTagCode,
          rackQrCode: tagCode,
        });
        setPendingRackTagCode(null);
        queryClient.invalidateQueries();
        return {
          title: "Kept on rack",
          message: data.message,
          detail: data.rackLabel,
        };
      }

      const data = await workerPlaceOnRack.mutateAsync({
        tagCode: pendingRackTagCode,
        rackQrCode: tagCode,
      });
      setPendingRackTagCode(null);
      await queryClient.invalidateQueries();
      return {
        title: "Kept on rack",
        message: data.message,
        detail: formatRackLabel(data.rack),
      };
    }

    if (!isLive) {
      const data = demo.workerProcessLaundry({ mode: workerMode, tagCode });
      queryClient.invalidateQueries();
      return {
        title: workerMode === "washing" ? "Wash logged" : "Bag submitted",
        message: data.message,
        detail: data.studentName,
      };
    }

    const data = await workerProcess.mutateAsync({ mode: workerMode, tagCode });
    await queryClient.invalidateQueries();
    return {
      title: workerMode === "washing" ? "Wash logged" : "Bag submitted",
      message: data.message,
      detail: data.student.name,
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
    if (!adminTargetRegistrationNumber) {
      throw new Error("No student target is configured for tag assignment");
    }

    if (!isLive) {
      const data = demo.adminAssignTag({
        tagCode,
        registrationNumber: adminTargetRegistrationNumber,
        academicYear: "2026-27",
      });
      queryClient.invalidateQueries();
      return {
        title: "Tag assigned",
        message: data.message,
        detail: adminTargetRegistrationNumber,
      };
    }

    const data = await adminAssign.mutateAsync({
      tagCode,
      registrationNumber: adminTargetRegistrationNumber,
      academicYear: "2026-27",
    });
    await queryClient.invalidateQueries();
    return {
      title: "Tag assigned",
      message: `${data.tag.code} mapped successfully`,
      detail: data.student.registrationNumber ?? data.student.name,
    };
  }

  async function handleScannedCode(rawTagCode: string) {
    const tagCode = rawTagCode.trim().toUpperCase();
    if (!tagCode || scanLockRef.current || isProcessing || feedback) {
      return;
    }

    const now = Date.now();
    if (
      lastScanRef.current?.tagCode === tagCode &&
      now - lastScanRef.current.at < REPEAT_SCAN_COOLDOWN_MS
    ) {
      return;
    }

    scanLockRef.current = true;
    lastScanRef.current = { tagCode, at: now };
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
        title:
          role === "worker"
            ? "Scan blocked"
            : role === "admin"
              ? "Assign failed"
              : "Collection blocked",
        message:
          error instanceof Error ? error.message : "The scan could not be completed",
        detail: role === "worker"
          ? workerMode === "keep_in_rack" && pendingRackTagCode
            ? "Bag is still selected. Scan the rack QR again."
            : "No status change was applied"
          : undefined,
      });
    } finally {
      setIsProcessing(false);
      scheduleUnlock();
    }
  }

  async function handleBarcodeScanned(result: BarcodeScanningResult) {
    await handleScannedCode(result.data);
  }

  const headerTitle =
    role === "worker"
      ? workerMode === "submission"
        ? "Submission scan"
        : workerMode === "washing"
          ? "Washing scan"
          : "Keep in rack"
      : role === "admin"
        ? "Tag assign"
        : "Collection scan";
  const headerDetail =
    role === "worker"
      ? workerMode === "keep_in_rack"
        ? pendingRackTagCode
          ? `Bag ${pendingRackTagCode} locked. Scan the rack QR now.`
          : "Scan the bag tag first, then scan the rack QR."
        : workerMode === "washing"
          ? "Point at the bag barcode after the wash is done."
          : "Point at the bag barcode when the student submits it."
      : role === "admin"
        ? adminTargetRegistrationNumber
          ? `Target ${adminTargetRegistrationNumber}`
          : "Use the Desk tab for tag mapping"
        : "Owner or proxy";
  const frameInstruction =
    role === "worker"
      ? workerMode === "keep_in_rack" && pendingRackTagCode
        ? "Center the rack QR inside the frame"
        : "Center the bag barcode inside the frame"
      : role === "admin" && !adminTargetRegistrationNumber
        ? "Select a student and assign tags from the Desk tab"
        : "Center the barcode inside the frame";
  const cameraEnabled = (role !== "admin" || !!adminTargetRegistrationNumber) && !isProcessing && !feedback;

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
        <Text
          style={{
            color: theme.text,
            fontSize: 28,
            fontFamily: "Inter_900Black",
            textAlign: "center",
          }}
        >
          Camera access needed
        </Text>
        <Text
          style={{
            color: theme.textMuted,
            textAlign: "center",
            lineHeight: 22,
          }}
        >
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
          <Text
            style={{
              color: "#FFFFFF",
              fontFamily: "Inter_800ExtraBold",
              fontSize: 16,
            }}
          >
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
        onBarcodeScanned={cameraEnabled ? handleBarcodeScanned : undefined}
      />

      {role === "worker" ? (
        <View
          style={{
            position: "absolute",
            top: 54,
            left: 16,
            right: 16,
            gap: 10,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              gap: 8,
              padding: 6,
              borderRadius: 28,
              backgroundColor: "rgba(0,0,0,0.52)",
            }}
          >
            {[
              { key: "submission" as const, label: "Submission" },
              { key: "washing" as const, label: "Washing" },
              { key: "keep_in_rack" as const, label: "Keep in rack" },
            ].map((modeOption) => {
              const active = workerMode === modeOption.key;

              return (
                <Pressable
                  key={modeOption.key}
                  onPress={() => {
                    hapticSelection();
                    setWorkerMode(modeOption.key);
                  }}
                  style={{
                    flex: 1,
                    borderRadius: 22,
                    backgroundColor: active ? theme.accent : "rgba(255,255,255,0.08)",
                    paddingVertical: 12,
                    paddingHorizontal: 10,
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      color: "#FFFFFF",
                      fontSize: 13,
                      fontFamily: active ? "Inter_800ExtraBold" : "Inter_700Bold",
                    }}
                  >
                    {modeOption.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {workerMode === "keep_in_rack" && pendingRackTagCode ? (
            <Pressable
              onPress={() => {
                hapticSelection();
                setPendingRackTagCode(null);
              }}
              style={{
                alignSelf: "center",
                borderRadius: 999,
                backgroundColor: "rgba(0,0,0,0.52)",
                paddingHorizontal: 16,
                paddingVertical: 10,
              }}
            >
              <Text style={{ color: "#FFFFFF", fontFamily: "Inter_700Bold", fontSize: 13 }}>
                Clear selected bag
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View
        style={{
          pointerEvents: "none",
          ...StyleSheet.absoluteFillObject,
          justifyContent: "space-between",
          paddingTop: role === "worker" ? 148 : 68,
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
            <Text
              style={{
                color: "#FFFFFF",
                fontFamily: "Inter_700Bold",
                fontSize: 14,
              }}
            >
              {headerTitle}
            </Text>
          </View>
          <Text
            style={{
              color: "rgba(255,255,255,0.78)",
              fontSize: 13,
              fontFamily: "Inter_600SemiBold",
            }}
          >
            {isProcessing ? "Checking..." : headerDetail}
          </Text>
        </View>

        <View style={{ alignItems: "center", gap: 18 }}>
          <ScannerFrame
            color={feedback?.kind === "error" ? theme.warning : theme.accent}
          />
          <Text style={{ color: "rgba(255,255,255,0.82)", fontSize: 13 }}>
            {frameInstruction}
          </Text>
        </View>
      </View>

      {feedback ? <FeedbackOverlay feedback={feedback} theme={theme} /> : null}
    </View>
  );
}
