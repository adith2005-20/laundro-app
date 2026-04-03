import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import z from "zod";

import { AdminAccessGate } from "@/components/admin-access-gate";
import { AdminFilterChip } from "@/components/admin-filter-chip";
import { AdminScheduleCalendar } from "@/components/admin-schedule-calendar";
import { GlassPanel } from "@/components/glass-panel";
import { ScreenShell } from "@/components/screen-shell";
import { useDemoApp } from "@/contexts/demo-app-context";
import {
  adminWeekdayOptions,
  buildEntriesFromRules,
  deriveRulesFromEntries,
  formatMonthLabel,
  getCurrentAcademicYear,
  getCurrentMonthValue,
} from "@/lib/admin-runtime";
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

const adminScheduleRuleSchema = z.object({
  academicYear: z.string().trim().min(1, "Academic year is required"),
  block: z.string().trim().min(1, "Block is required"),
  roomNumber: z.string().trim().min(1, "Room number is required"),
  weekday: z.number().int().min(0).max(6),
});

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

  const [count, setCount] = useState(0);
  const [proxyRegistrationNumber, setProxyRegistrationNumber] = useState("");
  const [academicYear, setAcademicYear] = useState(getCurrentAcademicYear());
  const [month, setMonth] = useState(getCurrentMonthValue());
  const [block, setBlock] = useState("A");
  const [roomNumber, setRoomNumber] = useState("101");
  const [weekday, setWeekday] = useState(1);
  const [roomRules, setRoomRules] = useState<
    Array<{ id: string; block: string; roomNumber: string; weekday: number }>
  >([]);
  const [adminMessage, setAdminMessage] = useState<string | null>(null);
  const publishedAdminSchedule = useQuery(
    trpc.adminMonthlySchedule.queryOptions(
      {
        academicYear,
        month,
      },
      {
        enabled: isLive && role === "admin",
      },
    ),
  );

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

  const saveMonthlySchedule = useMutation(
    trpc.adminSaveMonthlySchedule.mutationOptions({
      onSuccess(data) {
        setAdminMessage(`Saved ${data.entryCount} room-day entries for ${formatMonthLabel(data.month)}`);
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
  const adminScheduleEntries = useMemo(
    () =>
      demo.schedules.filter(
        (item) => item.academicYear === academicYear && item.serviceDate.startsWith(month),
      ),
    [academicYear, demo.schedules, month],
  );
  const previewEntries = useMemo(
    () => buildEntriesFromRules(month, roomRules),
    [month, roomRules],
  );
  const sourceAdminScheduleEntries = isLive
    ? publishedAdminSchedule.data ?? []
    : adminScheduleEntries;

  useEffect(() => {
    if (role !== "admin") {
      return;
    }

    setRoomRules(deriveRulesFromEntries(sourceAdminScheduleEntries));
  }, [role, sourceAdminScheduleEntries]);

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

  function addRoomRule() {
    const parsed = adminScheduleRuleSchema.safeParse({
      academicYear,
      block,
      roomNumber,
      weekday,
    });

    if (!parsed.success) {
      setAdminMessage(parsed.error.issues[0]?.message ?? "Room rule is incomplete");
      return;
    }

    const nextRule = {
      id: `${parsed.data.block.trim().toUpperCase()}:${parsed.data.roomNumber.trim()}:${parsed.data.weekday}`,
      block: parsed.data.block.trim().toUpperCase(),
      roomNumber: parsed.data.roomNumber.trim(),
      weekday: parsed.data.weekday,
    };

    setRoomRules((current) => {
      if (current.some((rule) => rule.id === nextRule.id)) {
        return current;
      }
      return [...current, nextRule].sort((left, right) => left.id.localeCompare(right.id));
    });
    setAdminMessage(`Added ${nextRule.block}-${nextRule.roomNumber} to the ${adminWeekdayOptions.find((item) => item.value === nextRule.weekday)?.label} cycle`);
  }

  function saveAdminSchedule() {
    if (!roomRules.length) {
      setAdminMessage("Add at least one room rule before saving the month");
      return;
    }

    try {
      hapticImpact();
      if (!isLive) {
        const result = demo.adminSaveMonthlySchedule({
          academicYear,
          month,
          entries: previewEntries,
        });
        setAdminMessage(result.message);
        hapticSuccess();
        return;
      }

      saveMonthlySchedule.mutate({
        academicYear,
        month,
        entries: previewEntries,
      });
    } catch (error) {
      setAdminMessage(error instanceof Error ? error.message : "Schedule save failed");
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
      <AdminAccessGate role={role} title="Schedule publishing">
        <ScreenShell
          title="Schedule publishing"
          role="admin"
        >
          {isLive && publishedAdminSchedule.isPending ? (
            <GlassPanel className="p-5">
              <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>Loading month schedule...</Text>
            </GlassPanel>
          ) : null}

          {isLive && publishedAdminSchedule.error ? (
            <GlassPanel className="p-5" style={{ backgroundColor: theme.panelSoft }}>
              <Text style={{ color: theme.accentText, fontFamily: "Inter_700Bold" }}>
                {publishedAdminSchedule.error.message}
              </Text>
            </GlassPanel>
          ) : null}

          <GlassPanel className="p-5" style={{ gap: 16 }}>
            <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold" }}>
              Monthly room plan
            </Text>
            <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
              Assign each room to a weekday and publish the whole month in one save. Students and
              dhobi workers read directly from this schedule.
            </Text>

            <InputField
              label="Academic year"
              value={academicYear}
              onChangeText={setAcademicYear}
              placeholder="2026-27"
            />
            <InputField
              label="Month"
              value={month}
              onChangeText={setMonth}
              placeholder="2026-04"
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

            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.textSoft }}>Laundry day</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {adminWeekdayOptions.map((item) => (
                  <AdminFilterChip
                    key={item.value}
                    label={item.label}
                    active={weekday === item.value}
                    onPress={() => setWeekday(item.value)}
                  />
                ))}
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add room schedule rule"
              onPress={addRoomRule}
              style={{
                borderRadius: 24,
                borderCurve: "continuous",
                backgroundColor: theme.panelAlt,
                alignItems: "center",
                paddingVertical: 16,
              }}
            >
              <Text style={{ color: theme.text, fontFamily: "Inter_800ExtraBold", fontSize: 16 }}>
                Add room rule
              </Text>
            </Pressable>
          </GlassPanel>

          <GlassPanel className="p-5">
            <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 14 }}>
              Active room rules
            </Text>
            <View style={{ gap: 10 }}>
              {roomRules.length ? (
                roomRules.map((rule) => (
                  <View
                    key={rule.id}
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
                        {rule.block}-{rule.roomNumber}
                      </Text>
                      <Text style={{ color: theme.textSoft }}>
                        {adminWeekdayOptions.find((item) => item.value === rule.weekday)?.label} every week
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${rule.block}-${rule.roomNumber}`}
                      onPress={() =>
                        setRoomRules((current) => current.filter((item) => item.id !== rule.id))
                      }
                      style={{
                        borderRadius: 999,
                        backgroundColor: theme.panelBg,
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                      }}
                    >
                      <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>Remove</Text>
                    </Pressable>
                  </View>
                ))
              ) : (
                <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
                  Add room rules to build the month calendar.
                </Text>
              )}
            </View>
          </GlassPanel>

          <GlassPanel className="p-5">
            <View style={{ gap: 8, marginBottom: 16 }}>
              <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold" }}>
                Calendar preview
              </Text>
              <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
                {formatMonthLabel(month)} with {previewEntries.length} scheduled room-day entries.
              </Text>
            </View>
            <AdminScheduleCalendar month={month} entries={previewEntries} />
          </GlassPanel>

          <GlassPanel className="p-5" style={{ gap: 14 }}>
            <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold" }}>
              Publish month
            </Text>
            <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
              Saving replaces the currently published entries for this academic year and month.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Save ${formatMonthLabel(month)} schedule`}
              onPress={saveAdminSchedule}
              style={{
                borderRadius: 24,
                borderCurve: "continuous",
                backgroundColor: theme.accent,
                alignItems: "center",
                paddingVertical: 16,
              }}
            >
              <Text style={{ color: "#FFFFFF", fontFamily: "Inter_800ExtraBold", fontSize: 16 }}>
                {saveMonthlySchedule.isPending ? "Saving..." : "Save month schedule"}
              </Text>
            </Pressable>
            {adminMessage ? (
              <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>{adminMessage}</Text>
            ) : null}
          </GlassPanel>
        </ScreenShell>
      </AdminAccessGate>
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
