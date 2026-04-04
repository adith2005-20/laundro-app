import { useMutation, useQuery } from "@tanstack/react-query";
import { useToast } from "heroui-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";

import { AdminAccessGate } from "@/components/admin-access-gate";
import { AdminScheduleCalendar } from "@/components/admin-schedule-calendar";
import { GlassPanel } from "@/components/glass-panel";
import { ScreenShell } from "@/components/screen-shell";
import { useDemoApp } from "@/contexts/demo-app-context";
import {
  formatMonthLabel,
  getCurrentAcademicYear,
  getCurrentMonthValue,
  parseScheduleCsv,
  type AdminScheduleEntry,
} from "@/lib/admin-runtime";
import { authClient } from "@/lib/auth-client";
import { formatHumanDate } from "@/lib/app-runtime";
import { hapticError, hapticImpact, hapticSelection, hapticSuccess } from "@/lib/haptics";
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
  const { toast } = useToast();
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
  const [note, setNote] = useState("");
  const [noteExpanded, setNoteExpanded] = useState(false);
  const [proxyRegistrationNumber, setProxyRegistrationNumber] = useState("");
  const [academicYear, setAcademicYear] = useState(getCurrentAcademicYear());
  const [month, setMonth] = useState(getCurrentMonthValue());
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [uploadedEntries, setUploadedEntries] = useState<AdminScheduleEntry[]>([]);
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
    if (isLive && studentSummary.data?.latestOrder?.note !== undefined) {
      setNote(studentSummary.data.latestOrder.note ?? "");
      setNoteExpanded(!!studentSummary.data.latestOrder.note);
    }
    if (isLive && studentSummary.data?.proxy?.proxyRegistrationNumber) {
      setProxyRegistrationNumber(studentSummary.data.proxy.proxyRegistrationNumber);
    }
  }, [isLive, studentSummary.data?.latestOrder?.clothesCount, studentSummary.data?.latestOrder?.note, studentSummary.data?.proxy?.proxyRegistrationNumber]);

  useEffect(() => {
    if (!isLive) {
      const currentStudentOrders = demo.orders
        .filter((item) => item.userId === demo.currentUser.id)
        .sort((left, right) => right.serviceDate.localeCompare(left.serviceDate));
      setCount(currentStudentOrders[0]?.clothesCount ?? 0);
      const existingNote = currentStudentOrders[0]?.note ?? "";
      setNote(existingNote);
      setNoteExpanded(!!existingNote);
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
        toast.show({
          variant: "success",
          label: "Count synced",
          duration: 3000,
        });
      },
      onError(error) {
        toast.show({
          variant: "danger",
          label: error.message || "Count sync failed",
          duration: 3000,
        });
      },
    }),
  );

  const setProxy = useMutation(
    trpc.studentSetProxy.mutationOptions({
      async onSuccess(data) {
        queryClient.invalidateQueries();
        await studentSummary.refetch();
        toast.show({
          variant: "success",
          label: data.proxy ? "Proxy saved" : "Proxy removed",
          duration: 3000,
        });
      },
      onError(error) {
        toast.show({
          variant: "danger",
          label: error.message || "Proxy update failed",
          duration: 3000,
        });
      },
    }),
  );

  const saveMonthlySchedule = useMutation(
    trpc.adminSaveMonthlySchedule.mutationOptions({
      onSuccess(data) {
        setAdminMessage(`Saved ${data.entryCount} room-day entries for ${formatMonthLabel(data.month)}`);
        setUploadedEntries([]);
        setCsvFileName(null);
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
  const publishedEntries = isLive ? publishedAdminSchedule.data ?? [] : adminScheduleEntries;
  const previewEntries = uploadedEntries.length ? uploadedEntries : publishedEntries;

  function syncCount() {
    try {
      hapticImpact();
      if (!isLive) {
        demo.studentSetClothesCount({ clothesCount: count, note: note.trim() || undefined });
        hapticSuccess();
        return;
      }
      setClothesCount.mutate({ clothesCount: count, note: note.trim() || undefined });
    } catch (error) {
      setAdminMessage(error instanceof Error ? error.message : "Count sync failed");
    }
  }

  function saveProxy() {
    const registrationNumber = proxyRegistrationNumber.trim().toUpperCase();

    if (!registrationNumber) {
      toast.show({
        variant: "warning",
        label: "Enter a proxy registration number",
        duration: 3000,
      });
      return;
    }

    try {
      hapticImpact();
      if (!isLive) {
        demo.studentSetProxy({
          registrationNumber,
        });
        hapticSuccess();
        toast.show({
          variant: "success",
          label: "Proxy saved",
          duration: 3000,
        });
        return;
      }
      setProxy.mutate({
        registrationNumber,
      });
    } catch (error) {
      setAdminMessage(error instanceof Error ? error.message : "Proxy update failed");
    }
  }

  async function importCsvSchedule() {
    try {
      hapticImpact();
      const result = await DocumentPicker.getDocumentAsync({
        type: ["text/csv", "text/comma-separated-values", "application/vnd.ms-excel"],
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (result.canceled) {
        return;
      }

      const asset = result.assets[0];
      if (!asset?.uri) {
        throw new Error("Selected file could not be read");
      }

      const raw = await FileSystem.readAsStringAsync(asset.uri);
      const parsed = parseScheduleCsv(raw);

      setMonth(parsed.month);
      setUploadedEntries(parsed.entries);
      setCsvFileName(asset.name ?? "schedule.csv");
      setAdminMessage(
        `Imported ${parsed.entries.length} schedule rows for ${formatMonthLabel(parsed.month)}`,
      );
      hapticSuccess();
    } catch (error) {
      hapticError();
      setAdminMessage(error instanceof Error ? error.message : "CSV import failed");
    }
  }

  function clearImportedCsv() {
    setUploadedEntries([]);
    setCsvFileName(null);
    setAdminMessage("Removed the uploaded CSV preview");
  }

  function saveAdminSchedule() {
    if (!uploadedEntries.length) {
      setAdminMessage("Upload a monthly CSV before saving the schedule");
      return;
    }

    try {
      hapticImpact();
      if (!isLive) {
        const result = demo.adminSaveMonthlySchedule({
          academicYear,
          month,
          entries: uploadedEntries,
        });
        setAdminMessage(result.message);
        hapticSuccess();
        setUploadedEntries([]);
        setCsvFileName(null);
        return;
      }

      saveMonthlySchedule.mutate({
        academicYear,
        month,
        entries: uploadedEntries,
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

          {/* Zomato/Swiggy-style special instructions */}
          <Pressable
            onPress={() => {
              hapticSelection();
              setNoteExpanded((prev) => !prev);
            }}
            style={{
              marginTop: 16,
              borderRadius: 20,
              borderCurve: "continuous",
              backgroundColor: note.trim() ? theme.accentMuted : theme.panelAlt,
              paddingHorizontal: 16,
              paddingVertical: 14,
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
            }}
          >
            <Ionicons
              name={note.trim() ? "document-text" : "document-text-outline"}
              size={20}
              color={note.trim() ? theme.accentText : theme.textSoft}
            />
            <View style={{ flex: 1 }}>
              <Text
                numberOfLines={1}
                style={{
                  color: note.trim() ? theme.accentText : theme.textSoft,
                  fontFamily: "Inter_700Bold",
                  fontSize: 14,
                }}
              >
                {note.trim()
                  ? note.trim()
                  : "Add special instructions"}
              </Text>
            </View>
            <Ionicons
              name={noteExpanded ? "chevron-up" : "chevron-down"}
              size={18}
              color={note.trim() ? theme.accentText : theme.textSoft}
            />
          </Pressable>

          {noteExpanded ? (
            <View
              style={{
                marginTop: 10,
                borderRadius: 20,
                borderCurve: "continuous",
                backgroundColor: theme.inputBg,
                padding: 16,
                gap: 8,
              }}
            >
              <TextInput
                value={note}
                onChangeText={(text) => {
                  if (text.length <= 500) {
                    setNote(text);
                  }
                }}
                placeholder={"e.g. Use Ezzey detergent for woolens, handle silk kurta with care..."}
                placeholderTextColor={theme.textSoft}
                multiline
                numberOfLines={3}
                style={{
                  color: theme.text,
                  fontSize: 15,
                  fontFamily: "Inter_700Bold",
                  minHeight: 72,
                  textAlignVertical: "top",
                }}
              />
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  Special care instructions for the dhobi
                </Text>
                <Text
                  style={{
                    color: note.length > 450 ? theme.accentText : theme.textMuted,
                    fontSize: 12,
                    fontFamily: "Inter_700Bold",
                  }}
                >
                  {note.length}/500
                </Text>
              </View>
            </View>
          ) : null}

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
                    toast.show({
                      variant: "success",
                      label: "Proxy removed",
                      duration: 3000,
                    });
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
              Monthly CSV import
            </Text>
            <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
              Upload a CSV for one month, preview the imported room-wise rows, then publish it.
              Students and dhobi workers read directly from this schedule.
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
            <View
              style={{
                borderRadius: 22,
                borderCurve: "continuous",
                backgroundColor: theme.panelAlt,
                padding: 16,
                gap: 8,
              }}
            >
              <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>
                Required CSV columns
              </Text>
              <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
                `serviceDate`, `block`, and either `roomNumber` or `roomStart` + `roomEnd`
              </Text>
              <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
                Supported date formats: `YYYY-MM-DD` or `DD/MM/YYYY`
              </Text>
              <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
                Room ranges are expanded during import. Example with one room column:
                `serviceDate,block,roomNumber` then `2026-04-07,A,101-301`
              </Text>
              <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
                Example with range columns: `serviceDate,block,roomStart,roomEnd` then
                `2026-04-07,A,101,301`
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Upload schedule CSV"
              onPress={() => {
                void importCsvSchedule();
              }}
              style={{
                borderRadius: 24,
                borderCurve: "continuous",
                backgroundColor: theme.accent,
                alignItems: "center",
                paddingVertical: 16,
              }}
            >
              <Text style={{ color: "#FFFFFF", fontFamily: "Inter_800ExtraBold", fontSize: 16 }}>
                Upload CSV
              </Text>
            </Pressable>
          </GlassPanel>

          <GlassPanel className="p-5">
            <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 14 }}>
              Imported file
            </Text>
            <View style={{ gap: 10 }}>
              {csvFileName ? (
                <>
                  <View
                    style={{
                      borderRadius: 22,
                      backgroundColor: theme.panelAlt,
                      padding: 14,
                      gap: 6,
                    }}
                  >
                    <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>{csvFileName}</Text>
                    <Text style={{ color: theme.textSoft }}>
                      {uploadedEntries.length} rows ready for {formatMonthLabel(month)}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear uploaded CSV"
                    onPress={clearImportedCsv}
                    style={{
                      borderRadius: 20,
                      backgroundColor: theme.panelBg,
                      alignItems: "center",
                      paddingVertical: 12,
                    }}
                  >
                    <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>Clear import</Text>
                  </Pressable>
                </>
              ) : (
                <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
                  No CSV uploaded yet. Pick a monthly schedule file to preview it here.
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
                {csvFileName
                  ? `${formatMonthLabel(month)} from the uploaded CSV.`
                  : `${formatMonthLabel(month)} currently published on the system.`}
              </Text>
            </View>
            <AdminScheduleCalendar month={month} entries={previewEntries} />
          </GlassPanel>

          <GlassPanel className="p-5" style={{ gap: 14 }}>
            <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold" }}>
              Publish month
            </Text>
            <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
              Saving replaces the currently published entries for this academic year and month with
              the uploaded CSV rows.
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
                {saveMonthlySchedule.isPending ? "Saving..." : "Save uploaded month"}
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
