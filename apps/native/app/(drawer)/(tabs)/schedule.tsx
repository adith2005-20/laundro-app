import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { GlassPanel } from "@/components/glass-panel";
import { ScreenShell } from "@/components/screen-shell";
import { useDemoApp } from "@/contexts/demo-app-context";
import { authClient } from "@/lib/auth-client";
import { formatHumanDate } from "@/lib/app-runtime";
import { hapticImpact, hapticSelection, hapticSuccess } from "@/lib/haptics";
import { useUITheme } from "@/lib/ui-theme";
import { queryClient, trpc } from "@/utils/trpc";

function InputField({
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
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={theme.textSoft}
          autoCapitalize="characters"
          style={{ color: theme.text, fontSize: 16, fontFamily: "Inter_700Bold" }}
        />
      </View>
    </View>
  );
}

export default function ScheduleScreen() {
  const theme = useUITheme();
  const { data: session } = authClient.useSession();
  const demo = useDemoApp();
  const liveRole = (session?.user as { role?: "student" | "worker" | "admin" } | undefined)?.role;
  const role = liveRole ?? demo.currentUser.role;
  const isLive = !!session?.user;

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

  const [count, setCount] = useState(0);
  const [proxyRegistrationNumber, setProxyRegistrationNumber] = useState("");
  const [academicYear, setAcademicYear] = useState("2026-27");
  const [block, setBlock] = useState("A");
  const [roomNumber, setRoomNumber] = useState("101");
  const [adminMessage, setAdminMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isLive && studentSummary.data?.latestOrder?.clothesCount !== undefined) {
      setCount(studentSummary.data.latestOrder.clothesCount);
    }
    if (isLive && studentSummary.data?.proxy?.proxyRegistrationNumber) {
      setProxyRegistrationNumber(studentSummary.data.proxy.proxyRegistrationNumber);
    }
  }, [isLive, studentSummary.data?.latestOrder?.clothesCount, studentSummary.data?.proxy?.proxyRegistrationNumber]);

  useEffect(() => {
    if (!isLive) {
      const currentStudentOrders = demo.orders
        .filter((item) => item.userId === demo.currentUser.id)
        .sort((left, right) => right.serviceDate.localeCompare(left.serviceDate));
      setCount(currentStudentOrders[0]?.clothesCount ?? 0);
      const proxyLink = demo.proxies.find(
        (item) => item.ownerUserId === demo.currentUser.id && item.active,
      );
      const proxyUser = demo.users.find((item) => item.id === proxyLink?.proxyUserId);
      setProxyRegistrationNumber(proxyUser?.registrationNumber ?? "");
    }
  }, [demo.currentUser.id, demo.orders, demo.proxies, demo.users, isLive]);

  const setClothesCount = useMutation(
    trpc.studentSetClothesCount.mutationOptions({
      onSuccess() {
        queryClient.invalidateQueries();
      },
    }),
  );

  const setProxy = useMutation(
    trpc.studentSetProxy.mutationOptions({
      onSuccess() {
        queryClient.invalidateQueries();
      },
    }),
  );

  const createMonthlySchedule = useMutation(
    trpc.adminCreateMonthlySchedule.mutationOptions({
      onSuccess(data) {
        setAdminMessage(`Published ${data.length} entries for ${block}-${roomNumber}`);
        queryClient.invalidateQueries();
      },
    }),
  );

  const demoStudentSchedule = useMemo(
    () =>
      demo.schedules
        .filter(
          (item) =>
            item.block === demo.currentUser.block && item.roomNumber === demo.currentUser.roomNumber,
        )
        .sort((left, right) => left.serviceDate.localeCompare(right.serviceDate)),
    [demo.currentUser.block, demo.currentUser.roomNumber, demo.schedules],
  );

  function syncCount() {
    try {
      hapticImpact();
      if (!isLive) {
        demo.studentSetClothesCount({ clothesCount: count });
        hapticSuccess();
        return;
      }
      setClothesCount.mutate({ clothesCount: count });
    } catch (error) {
      setAdminMessage(error instanceof Error ? error.message : "Count sync failed");
    }
  }

  function saveProxy() {
    try {
      hapticImpact();
      if (!isLive) {
        demo.studentSetProxy({
          registrationNumber: proxyRegistrationNumber.trim() || undefined,
        });
        hapticSuccess();
        return;
      }
      setProxy.mutate({
        registrationNumber: proxyRegistrationNumber.trim() || undefined,
      });
    } catch (error) {
      setAdminMessage(error instanceof Error ? error.message : "Proxy update failed");
    }
  }

  function publishSchedule() {
    try {
      hapticImpact();
      if (!isLive) {
        const next = demo.adminPublishSchedule({
          academicYear,
          block,
          roomNumber,
        });
        setAdminMessage(next.message);
        hapticSuccess();
        return;
      }

      createMonthlySchedule.mutate({
        academicYear,
        entries: [0, 7, 14, 21].map((offset) => {
          const date = new Date();
          date.setDate(date.getDate() + offset);
          return {
            serviceDate: date.toISOString().slice(0, 10),
            block: block.trim().toUpperCase(),
            roomNumber: roomNumber.trim(),
          };
        }),
      });
    } catch (error) {
      setAdminMessage(error instanceof Error ? error.message : "Schedule publish failed");
    }
  }

  if (role === "student") {
    const scheduleEntries = isLive ? studentSchedule.data ?? [] : demoStudentSchedule;

    return (
      <ScreenShell
        title="Prep and schedule"
        role="student"
      >
        <GlassPanel className="p-5">
          <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 16 }}>
            Counter
          </Text>
          <View className="flex-row items-center gap-3">
            <Pressable
              onPress={() => {
                hapticSelection();
                setCount((current) => Math.max(0, current - 1));
              }}
              style={{
                height: 56,
                width: 56,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 999,
                backgroundColor: theme.panelAlt,
              }}
            >
              <Text style={{ color: theme.text, fontSize: 28, fontFamily: "Inter_900Black" }}>-</Text>
            </Pressable>
            <View style={{ flex: 1, borderRadius: 28, backgroundColor: theme.panelAlt, paddingHorizontal: 16, paddingVertical: 20, alignItems: "center" }}>
              <Text style={{ color: theme.textSoft, marginBottom: 4 }}>Count</Text>
              <Text style={{ color: theme.text, fontSize: 42, fontFamily: "Inter_900Black" }}>{count}</Text>
            </View>
            <Pressable
              onPress={() => {
                hapticSelection();
                setCount((current) => Math.min(100, current + 1));
              }}
              style={{
                height: 56,
                width: 56,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 999,
                backgroundColor: theme.panelAlt,
              }}
            >
              <Text style={{ color: theme.text, fontSize: 28, fontFamily: "Inter_900Black" }}>+</Text>
            </Pressable>
          </View>
          <Pressable
            onPress={syncCount}
            style={{
              marginTop: 16,
              borderRadius: 24,
              borderCurve: "continuous",
              backgroundColor: theme.accent,
              alignItems: "center",
              paddingVertical: 16,
            }}
          >
            <Text style={{ color: "#FFFFFF", fontFamily: "Inter_800ExtraBold", fontSize: 16 }}>
              {setClothesCount.isPending ? "Syncing..." : "Sync count"}
            </Text>
          </Pressable>
        </GlassPanel>

        <GlassPanel className="p-5" style={{ gap: 16 }}>
          <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold" }}>
            Proxy
          </Text>
          <InputField
            label="Proxy registration number"
            value={proxyRegistrationNumber}
            onChangeText={setProxyRegistrationNumber}
            placeholder="22BCE1099"
          />
          <View className="flex-row gap-3">
            <Pressable
              onPress={saveProxy}
              style={{
                flex: 1,
                borderRadius: 24,
                borderCurve: "continuous",
                backgroundColor: theme.accent,
                alignItems: "center",
                paddingVertical: 16,
              }}
            >
              <Text style={{ color: "#FFFFFF", fontFamily: "Inter_800ExtraBold", fontSize: 16 }}>
                {setProxy.isPending ? "Saving..." : "Save proxy"}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                hapticImpact();
                setProxyRegistrationNumber("");
                try {
                  if (!isLive) {
                    demo.studentSetProxy({ registrationNumber: undefined });
                    hapticSuccess();
                    return;
                  }
                  setProxy.mutate({ registrationNumber: undefined });
                } catch (error) {
                  setAdminMessage(error instanceof Error ? error.message : "Proxy removal failed");
                }
              }}
              style={{
                flex: 1,
                borderRadius: 24,
                borderCurve: "continuous",
                backgroundColor: theme.panelAlt,
                alignItems: "center",
                paddingVertical: 16,
              }}
            >
              <Text style={{ color: theme.text, fontFamily: "Inter_800ExtraBold" }}>Remove proxy</Text>
            </Pressable>
          </View>
        </GlassPanel>

        <GlassPanel className="p-5">
          <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 16 }}>
            Month
          </Text>
          <View style={{ gap: 12 }}>
            {scheduleEntries.length ? (
              scheduleEntries.map((entry) => (
                <View key={entry.id} style={{ borderRadius: 24, backgroundColor: theme.panelAlt, padding: 16 }}>
                  <Text style={{ color: theme.text, fontSize: 18, fontFamily: "Inter_700Bold" }}>{formatHumanDate(entry.serviceDate)}</Text>
                  <Text style={{ color: theme.textSoft, marginTop: 4 }}>
                    {entry.block} Block • Room {entry.roomNumber}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
                No monthly entries yet. Ask your block admin to publish the room-wise schedule.
              </Text>
            )}
          </View>
        </GlassPanel>
      </ScreenShell>
    );
  }

  if (role === "admin") {
    return (
      <ScreenShell
        title="Schedule publishing"
        role="admin"
      >
        <GlassPanel className="p-5" style={{ gap: 16 }}>
          <InputField
            label="Academic year"
            value={academicYear}
            onChangeText={setAcademicYear}
            placeholder="2026-27"
          />
          <View className="flex-row gap-3">
            <View style={{ flex: 1 }}>
              <InputField label="Block" value={block} onChangeText={setBlock} placeholder="A" />
            </View>
            <View style={{ flex: 1 }}>
              <InputField
                label="Room number"
                value={roomNumber}
                onChangeText={setRoomNumber}
                placeholder="101"
              />
            </View>
          </View>
          <Pressable
            onPress={publishSchedule}
            style={{
              borderRadius: 24,
              borderCurve: "continuous",
              backgroundColor: theme.accent,
              alignItems: "center",
              paddingVertical: 16,
            }}
          >
            <Text style={{ color: "#FFFFFF", fontFamily: "Inter_800ExtraBold", fontSize: 16 }}>
              {createMonthlySchedule.isPending ? "Publishing..." : "Publish 4-week schedule"}
            </Text>
          </Pressable>
        </GlassPanel>

        <GlassPanel className="p-5">
          <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 16 }}>
            Notes
          </Text>
          <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
            This creates four weekly entries for the given room as a simple admin-side seed. It is
            enough to test the student home, count-sync, worker scan, and collection flow.
          </Text>
          {adminMessage ? <Text style={{ color: theme.text, marginTop: 16, fontFamily: "Inter_700Bold" }}>{adminMessage}</Text> : null}
        </GlassPanel>

        <GlassPanel className="p-5">
          <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 16 }}>
            Totals
          </Text>
          <View className="flex-row gap-3">
            <View style={{ flex: 1, borderRadius: 24, backgroundColor: theme.panelAlt, padding: 16 }}>
              <Text style={{ color: theme.textSoft }}>Users</Text>
              <Text style={{ color: theme.text, fontSize: 28, fontFamily: "Inter_900Black", marginTop: 8 }}>
                {isLive ? adminStats.data?.users ?? 0 : demo.users.length}
              </Text>
            </View>
            <View style={{ flex: 1, borderRadius: 24, backgroundColor: theme.panelAlt, padding: 16 }}>
              <Text style={{ color: theme.textSoft }}>Orders</Text>
              <Text style={{ color: theme.text, fontSize: 28, fontFamily: "Inter_900Black", marginTop: 8 }}>
                {isLive ? adminStats.data?.orders ?? 0 : demo.orders.length}
              </Text>
            </View>
          </View>
        </GlassPanel>
      </ScreenShell>
    );
  }

  return (
    <ScreenShell
      title="Worker operations"
      role="worker"
    >
      <GlassPanel className="p-5">
        <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 16 }}>
          Today
        </Text>
        <View style={{ gap: 12 }}>
          <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
            1. Student arrives with bag. Worker scans the barcode to mark the bag submitted.
          </Text>
          <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
            2. After washing and drying, worker scans the same tag again to mark it washed.
          </Text>
          <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
            3. Student or proxy later scans the tag from their side to collect the bag.
          </Text>
        </View>
      </GlassPanel>

      <GlassPanel className="p-5">
        <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 16 }}>
          Tags
        </Text>
        <View style={{ gap: 12 }}>
          {demo.tags.map((tag) => (
            <View key={tag.id} style={{ borderRadius: 24, backgroundColor: theme.panelAlt, padding: 16 }}>
              <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>{tag.code}</Text>
              <Text style={{ color: theme.textSoft, marginTop: 4 }}>{tag.status}</Text>
            </View>
          ))}
        </View>
      </GlassPanel>
    </ScreenShell>
  );
}
