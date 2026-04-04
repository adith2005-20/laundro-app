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
import { SignIn } from "@/components/sign-in";
import { SignUp } from "@/components/sign-up";
import { ThemeToggle } from "@/components/theme-toggle";
import { useAppTheme } from "@/contexts/app-theme-context";
import { useAppNotifications } from "@/contexts/notifications-context";
import { authClient } from "@/lib/auth-client";
import { formatDateTime, formatFloorLabel } from "@/lib/app-runtime";
import { useUITheme } from "@/lib/ui-theme";
import { queryClient, trpc } from "@/utils/trpc";

type BannerState = {
  tone: "success" | "warning" | "danger" | "info";
  title: string;
  detail?: string;
};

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
        backgroundColor: variant === "solid" ? theme.accent : theme.panelAlt,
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
          fontSize: 16,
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
  multiline,
  autoCapitalize = "sentences",
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  multiline?: boolean;
  autoCapitalize?: "characters" | "sentences" | "none";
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
          multiline={multiline}
          numberOfLines={multiline ? 4 : 1}
          style={{
            color: theme.text,
            fontSize: 16,
            fontFamily: "Inter_700Bold",
            minHeight: multiline ? 88 : undefined,
            textAlignVertical: multiline ? "top" : "center",
          }}
        />
      </View>
    </View>
  );
}

function TicketCard({
  title,
  description,
  meta,
  statusLabel,
  tone = "info",
  note,
}: {
  title: string;
  description: string;
  meta: string;
  statusLabel: string;
  tone?: "info" | "danger" | "warning" | "success";
  note?: string | null;
}) {
  const theme = useUITheme();
  const formattedStatus = statusLabel
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

  return (
    <View
      style={{
        borderRadius: 24,
        backgroundColor: theme.panelAlt,
        borderWidth: 1,
        borderColor: theme.surfaceStroke,
        padding: 16,
        gap: 10,
      }}
    >
      <View style={{ gap: 6 }}>
        <Text style={{ color: theme.text, fontFamily: "Inter_700Bold", fontSize: 16 }}>
          {title}
        </Text>
        <Text style={{ color: theme.textMuted, lineHeight: 21 }}>
          {description}
        </Text>
      </View>
      <StatusPill label={formattedStatus} tone={tone} />
      <Text style={{ color: theme.textSoft, fontSize: 12 }}>
        {meta}
      </Text>
      {note ? (
        <Text style={{ color: theme.text, lineHeight: 21 }}>
          Admin note: {note}
        </Text>
      ) : null}
    </View>
  );
}

export default function ProfileScreen() {
  const ui = useUITheme();
  const sessionState = authClient.useSession();
  const session = sessionState.data;
  const isSessionPending = sessionState.isPending;
  const notifications = useAppNotifications();
  const theme = useAppTheme();
  const liveRole = (session?.user as { role?: "student" | "worker" | "admin" } | undefined)?.role;
  const role = liveRole ?? "student";
  const isLive = !!session?.user;

  const adminUsers = useQuery(
    trpc.adminListUsers.queryOptions(undefined, {
      enabled: isLive && role === "admin",
    }),
  );
  const adminGrievances = useQuery(
    trpc.adminListGrievances.queryOptions(undefined, {
      enabled: isLive && role === "admin",
    }),
  );
  const studentGrievances = useQuery(
    trpc.studentListGrievances.queryOptions(undefined, {
      enabled: isLive && role === "student",
    }),
  );
  const workerBoard = useQuery(
    trpc.workerBoard.queryOptions(undefined, {
      enabled: isLive && role === "worker",
    }),
  );

  const [generalTitle, setGeneralTitle] = useState("");
  const [generalDescription, setGeneralDescription] = useState("");
  const [missingTitle, setMissingTitle] = useState("");
  const [missingDescription, setMissingDescription] = useState("");
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<BannerState | null>(null);

  useEffect(() => {
    if (!banner) {
      return;
    }

    const timeoutId = setTimeout(() => {
      setBanner(null);
    }, 2600);

    return () => clearTimeout(timeoutId);
  }, [banner]);

  const createGrievance = useMutation(
    trpc.studentCreateGrievance.mutationOptions({
      onSuccess(_, variables) {
        if (variables.category === "missing_clothes") {
          setMissingTitle("");
          setMissingDescription("");
        } else {
          setGeneralTitle("");
          setGeneralDescription("");
        }
        queryClient.invalidateQueries();
        setBanner({
          tone: "success",
          title: variables.category === "missing_clothes" ? "Missing-clothes case opened" : "Support request submitted",
          detail: "You can track status updates from the ticket lists below.",
        });
      },
      onError(error) {
        setBanner({
          tone: "danger",
          title: "Could not submit the ticket",
          detail: error.message,
        });
      },
    }),
  );

  const updateGrievance = useMutation(
    trpc.adminUpdateGrievanceStatus.mutationOptions({
      onSuccess(data) {
        queryClient.invalidateQueries();
        setBanner({
          tone: "success",
          title: "Ticket updated",
          detail: `Status moved to ${data.status}.`,
        });
      },
      onError(error) {
        setBanner({
          tone: "danger",
          title: "Ticket update failed",
          detail: error.message,
        });
      },
    }),
  );

  const currentIdentity = isLive
    ? {
        name: session.user.name,
        email: session.user.email,
        registrationNumber: (session.user as { registrationNumber?: string | null }).registrationNumber ?? null,
      }
    : null;

  function submitGrievance(category: "general" | "missing_clothes", title: string, description: string) {
    try {
      const payload = {
        category,
        title: title.trim(),
        description: description.trim(),
      };

      createGrievance.mutate(payload);
    } catch {
      return;
    }
  }

  async function signOut() {
    await notifications.unregisterDevice();
    authClient.signOut();
    queryClient.invalidateQueries();
  }

  if (isSessionPending) {
    return (
      <ScreenShell title="Account" role="student">
        <LoadingPanel title="Loading account" message="Checking your session and device settings." />
      </ScreenShell>
    );
  }

  if (!session?.user || !currentIdentity) {
    return (
      <ScreenShell title="Account" role="student">
        <GlassPanel className="p-5">
          <View style={{ gap: 16 }}>
            <SignIn />
            <SignUp />
          </View>
        </GlassPanel>
      </ScreenShell>
    );
  }

  if (role === "student") {
    const grievances = studentGrievances.data ?? [];
    if (studentGrievances.isLoading) {
      return (
        <ScreenShell title="Account" role="student">
          <LoadingPanel title="Loading account" message="Fetching your tickets and device state." />
        </ScreenShell>
      );
    }

    if (studentGrievances.error) {
      return (
        <ScreenShell title="Account" role="student">
          <InlineBanner
            tone="danger"
            title="Could not load account data"
            detail={studentGrievances.error.message}
            icon="alert-circle-outline"
          />
        </ScreenShell>
      );
    }
    const notificationTone = notifications.permissionStatus === "granted"
      ? notifications.mode === "push"
        ? "success"
        : "info"
      : "warning";
    const notificationStatusLabel = notifications.permissionStatus === "granted"
      ? notifications.mode === "push"
        ? "Push ready"
        : "Local alerts"
      : notifications.permissionStatus === "denied"
        ? "Blocked"
        : "Off";
    const permissionLabel = notifications.permissionStatus === "granted"
      ? "Allowed"
      : notifications.permissionStatus === "denied"
        ? "Denied"
        : "Not asked";
    const tokenPreview = notifications.expoPushToken
      ? `${notifications.expoPushToken.slice(0, 14)}...${notifications.expoPushToken.slice(-8)}`
      : "Not available yet";
    const generalTickets = grievances.filter((item) => item.category === "general");
    const missingTickets = grievances.filter((item) => item.category === "missing_clothes");

    return (
      <ScreenShell
        title="Account"
        role="student"
        subtitle="Account, notifications, and support."
      >
        {banner ? (
          <InlineBanner tone={banner.tone} title={banner.title} detail={banner.detail} icon="notifications-outline" />
        ) : null}

        <GlassPanel className="p-5" style={{ gap: 16 }}>
          <SectionHeading
            eyebrow="Profile"
            title="Account details"
            detail="Identity, theme, and registration details stay compact here so help stays the focus."
          />
          <View style={{ gap: 12 }}>
            <View style={{ borderRadius: 24, backgroundColor: ui.panelAlt, padding: 16 }}>
              <View className="flex-row items-center justify-between">
                <View style={{ gap: 4 }}>
                  <Text style={{ color: ui.textSoft }}>Appearance</Text>
                  <Text style={{ color: ui.text, fontSize: 18, fontFamily: "Inter_700Bold" }}>
                    {theme.isLight ? "Light mode" : "Dark mode"}
                  </Text>
                </View>
                <ThemeToggle />
              </View>
            </View>
            <View className="flex-row gap-3">
              <MetricTile label="Name" value={currentIdentity.name} tone="neutral" icon="person-outline" />
              <MetricTile
                label="Reg no"
                value={currentIdentity.registrationNumber ?? "Not set"}
                tone="accent"
                icon="card-outline"
              />
            </View>
            <View style={{ borderRadius: 24, backgroundColor: ui.panelAlt, padding: 16 }}>
              <Text style={{ color: ui.textSoft }}>Email</Text>
              <Text style={{ color: ui.text, fontSize: 18, fontFamily: "Inter_700Bold", marginTop: 8 }}>
                {currentIdentity.email}
              </Text>
            </View>
          </View>
        </GlassPanel>

        <GlassPanel className="p-5" style={{ gap: 16 }}>
          <SectionHeading
            eyebrow="Help desk"
            title="General support"
            detail="Use this for schedule confusion, proxy issues, or anything that is not about missing items."
          />
          <InputField
            label="Title"
            value={generalTitle}
            onChangeText={setGeneralTitle}
            placeholder="Laundry date did not appear"
          />
          <InputField
            label="Description"
            value={generalDescription}
            onChangeText={setGeneralDescription}
            placeholder="Describe the issue clearly so the block admin can act on it."
            multiline
          />
          <ActionButton
            label={createGrievance.isPending ? "Submitting..." : "Submit support request"}
            onPress={() => submitGrievance("general", generalTitle, generalDescription)}
          />
        </GlassPanel>

        <GlassPanel className="p-5" style={{ gap: 16 }}>
          <SectionHeading
            eyebrow="Device alerts"
            title="Push notifications"
            detail="Turn on native alerts for laundry-day reminders and washed-ready updates."
          />
          <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>
            <StatusPill label={notificationStatusLabel} tone={notificationTone} icon="notifications-outline" />
            <StatusPill
              label={permissionLabel}
              tone={notifications.permissionStatus === "granted" ? "success" : "warning"}
              icon="shield-checkmark-outline"
            />
          </View>
          <InlineBanner
            tone={notificationTone}
            title={
              notifications.mode === "push"
                ? "Device is ready for push delivery"
                : notifications.permissionStatus === "granted"
                  ? "Local device alerts are enabled"
                  : "Notifications are currently off"
            }
            detail={
              notifications.registrationNote ??
              (notifications.mode === "push"
                ? "Expo push token captured and linked to your account. Server-side laundry reminders can now reach this device."
                : notifications.permissionStatus === "granted"
                  ? "The app can already show native local alerts for laundry-day reminders and washed-ready updates."
                  : "Enable notifications to receive laundry reminders on this device.")
            }
            icon="notifications-outline"
          />
          <View style={{ borderRadius: 24, backgroundColor: ui.panelAlt, padding: 16, gap: 8 }}>
            <Text style={{ color: ui.textSoft }}>Push token</Text>
            <Text style={{ color: ui.text, fontFamily: "Inter_700Bold" }}>
              {tokenPreview}
            </Text>
          </View>
          <View className="flex-row gap-3">
            <View style={{ flex: 1 }}>
              <ActionButton
                label={
                  notifications.isRegistering
                    ? "Enabling..."
                    : notifications.permissionStatus === "granted"
                      ? "Refresh notifications"
                      : "Enable notifications"
                }
                onPress={() => {
                  void notifications.enableNotifications();
                }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <ActionButton
                label="Send test alert"
                variant="outline"
                onPress={() => {
                  void notifications.sendTestNotification();
                }}
              />
            </View>
          </View>
        </GlassPanel>

        <GlassPanel className="p-5" style={{ gap: 16 }}>
          <SectionHeading
            eyebrow="Priority lane"
            title="Missing clothes"
            detail="This is intentionally separate so missing-item cases stand out for the admin team."
          />
          <InlineBanner
            tone="danger"
            title="Open a missing-clothes case"
            detail="Include color, brand, and the cycle date if you know it. That makes rack checks much faster."
            icon="alert-circle-outline"
          />
          <InputField
            label="Title"
            value={missingTitle}
            onChangeText={setMissingTitle}
            placeholder="One blue T-shirt missing"
          />
          <InputField
            label="Description"
            value={missingDescription}
            onChangeText={setMissingDescription}
            placeholder="Mention color, count, last known cycle, and anything distinctive."
            multiline
          />
          <ActionButton
            label={createGrievance.isPending ? "Submitting..." : "Submit missing-clothes case"}
            onPress={() => submitGrievance("missing_clothes", missingTitle, missingDescription)}
          />
        </GlassPanel>

        <GlassPanel className="p-5" style={{ gap: 16 }}>
          <SectionHeading
            eyebrow="Ticket history"
            title="Missing-clothes cases"
            detail="This queue stays separate from general support so the highest-friction issues remain visible."
          />
          {missingTickets.length ? (
            missingTickets.map((item) => (
              <TicketCard
                key={item.id}
                title={item.title}
                description={item.description}
                meta={formatDateTime(item.createdAt)}
                statusLabel={item.status}
                note={item.adminNotes}
                tone={item.status === "resolved" ? "success" : "danger"}
              />
            ))
          ) : (
            <EmptyStatePanel
              icon="shirt-outline"
              title="No missing-clothes cases"
              message="If anything goes missing, it appears here as a separate prioritized queue."
              tone="success"
            />
          )}
        </GlassPanel>

        <GlassPanel className="p-5" style={{ gap: 16 }}>
          <SectionHeading
            eyebrow="Ticket history"
            title="General support"
            detail="Everything else you have raised lives here."
          />
          {generalTickets.length ? (
            generalTickets.map((item) => (
              <TicketCard
                key={item.id}
                title={item.title}
                description={item.description}
                meta={formatDateTime(item.createdAt)}
                statusLabel={item.status}
                note={item.adminNotes}
                tone={item.status === "resolved" ? "success" : "info"}
              />
            ))
          ) : (
            <EmptyStatePanel
              icon="chatbubble-ellipses-outline"
              title="No general tickets"
              message="General support requests appear here once you submit them."
              tone="info"
            />
          )}
        </GlassPanel>

        <ActionButton label="Sign out" onPress={signOut} variant="outline" />
      </ScreenShell>
    );
  }

  if (role === "admin") {
    const users = adminUsers.data ?? [];
    const grievances = adminGrievances.data ?? [];
    if (adminUsers.isLoading || adminGrievances.isLoading) {
      return (
        <ScreenShell title="Admin desk" role="admin">
          <LoadingPanel title="Loading admin desk" message="Fetching users and ticket queues." />
        </ScreenShell>
      );
    }

    if (adminUsers.error || adminGrievances.error) {
      return (
        <ScreenShell title="Admin desk" role="admin">
          <InlineBanner
            tone="danger"
            title="Could not load admin desk"
            detail={adminUsers.error?.message ?? adminGrievances.error?.message ?? "Try reloading the app."}
            icon="alert-circle-outline"
          />
        </ScreenShell>
      );
    }

    const missingQueue = grievances.filter((item) => item.category === "missing_clothes");
    const generalQueue = grievances.filter((item) => item.category !== "missing_clothes");
    const activeUsers = users.filter((user) => user.role === "student").length;

    function updateTicket(grievanceId: string, status: "in_progress" | "resolved") {
      const note = adminNotes[grievanceId]?.trim();

      updateGrievance.mutate({
        grievanceId,
        status,
        adminNotes: note || undefined,
      });
    }

    return (
      <ScreenShell
        title="Admin desk"
        role="admin"
        subtitle="Users and live grievance queues."
      >
        {banner ? (
          <InlineBanner tone={banner.tone} title={banner.title} detail={banner.detail} icon="notifications-outline" />
        ) : null}

        <View className="flex-row gap-3">
          <MetricTile
            label="Student accounts"
            value={String(activeUsers)}
            detail="Students who can be mapped to tags and monthly schedules."
            tone="accent"
            icon="school-outline"
          />
          <MetricTile
            label="Open tickets"
            value={String(grievances.filter((item) => item.status !== "resolved").length)}
            detail="All unresolved tickets across both queues."
            tone="warning"
            icon="chatbubble-ellipses-outline"
          />
        </View>

        <GlassPanel className="p-5" style={{ gap: 16 }}>
          <SectionHeading
            eyebrow="Roster"
            title="Users"
            detail="Keep identity and hostel placement visible while mapping tags or reviewing complaints."
          />
          {users.map((user) => (
            <View key={user.id} style={{ borderRadius: 24, backgroundColor: ui.panelAlt, padding: 16, gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <Text style={{ color: ui.text, fontFamily: "Inter_700Bold", fontSize: 16 }}>
                  {user.name}
                </Text>
                <StatusPill
                  label={user.role}
                  tone={user.role === "admin" ? "accent" : user.role === "worker" ? "warning" : "info"}
                />
              </View>
              <Text style={{ color: ui.textSoft }}>{user.email}</Text>
              <Text style={{ color: ui.textMuted }}>
                {user.registrationNumber ? `${user.registrationNumber} • ` : ""}
                {user.block && user.roomNumber ? formatFloorLabel(user.block, user.roomNumber) : "No floor mapped"}
              </Text>
            </View>
          ))}
        </GlassPanel>

        <GlassPanel className="p-5" style={{ gap: 16 }}>
          <SectionHeading
            eyebrow="Priority queue"
            title="Missing clothes"
            detail="This queue deserves its own section so it does not disappear inside general support noise."
          />
          {missingQueue.length ? (
            missingQueue.map((item) => (
              <View key={item.id} style={{ gap: 12, borderRadius: 24, backgroundColor: ui.panelAlt, padding: 16 }}>
                <TicketCard
                  title={item.title}
                  description={item.description}
                  meta={`${item.studentName} • ${item.registrationNumber ?? "No reg no"} • ${formatDateTime(item.createdAt)}`}
                  statusLabel={item.status}
                  note={item.adminNotes}
                  tone={item.status === "resolved" ? "success" : "danger"}
                />
                <InputField
                  label="Admin note"
                  value={adminNotes[item.id] ?? item.adminNotes ?? ""}
                  onChangeText={(value) =>
                    setAdminNotes((current) => ({
                      ...current,
                      [item.id]: value,
                    }))
                  }
                  placeholder="Add inspection notes"
                />
                <View className="flex-row gap-3">
                  <View style={{ flex: 1 }}>
                    <ActionButton label="In progress" onPress={() => updateTicket(item.id, "in_progress")} variant="outline" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <ActionButton label="Resolve case" onPress={() => updateTicket(item.id, "resolved")} />
                  </View>
                </View>
              </View>
            ))
          ) : (
            <EmptyStatePanel
              icon="checkmark-circle-outline"
              title="No missing-clothes cases"
              message="That priority queue is clear right now."
              tone="success"
            />
          )}
        </GlassPanel>

        <GlassPanel className="p-5" style={{ gap: 16 }}>
          <SectionHeading
            eyebrow="General queue"
            title="Other tickets"
            detail="Everything that is not a missing-clothes case stays here."
          />
          {generalQueue.length ? (
            generalQueue.map((item) => (
              <View key={item.id} style={{ gap: 12, borderRadius: 24, backgroundColor: ui.panelAlt, padding: 16 }}>
                <TicketCard
                  title={item.title}
                  description={item.description}
                  meta={`${item.studentName} • ${item.registrationNumber ?? "No reg no"} • ${formatDateTime(item.createdAt)}`}
                  statusLabel={item.status}
                  note={item.adminNotes}
                  tone={item.status === "resolved" ? "success" : "info"}
                />
                <InputField
                  label="Admin note"
                  value={adminNotes[item.id] ?? item.adminNotes ?? ""}
                  onChangeText={(value) =>
                    setAdminNotes((current) => ({
                      ...current,
                      [item.id]: value,
                    }))
                  }
                  placeholder="Add a quick note"
                />
                <View className="flex-row gap-3">
                  <View style={{ flex: 1 }}>
                    <ActionButton label="In progress" onPress={() => updateTicket(item.id, "in_progress")} variant="outline" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <ActionButton label="Resolve" onPress={() => updateTicket(item.id, "resolved")} />
                  </View>
                </View>
              </View>
            ))
          ) : (
            <EmptyStatePanel
              icon="chatbubble-ellipses-outline"
              title="No general tickets"
              message="General admin support is clear right now."
              tone="info"
            />
          )}
        </GlassPanel>

        <ActionButton label="Sign out" onPress={signOut} variant="outline" />
      </ScreenShell>
    );
  }

  const workerQueue = workerBoard.data?.queue ?? [];
  if (workerBoard.isLoading) {
    return (
      <ScreenShell title="Worker account" role="worker">
        <LoadingPanel title="Loading worker account" message="Fetching today’s live worker summary." />
      </ScreenShell>
    );
  }

  if (workerBoard.error) {
    return (
      <ScreenShell title="Worker account" role="worker">
        <InlineBanner
          tone="danger"
          title="Could not load worker account"
          detail={workerBoard.error.message}
          icon="alert-circle-outline"
        />
      </ScreenShell>
    );
  }

  const readyCount = workerQueue.filter((item) => item.orderStatus === "washed").length;
  const submittedCount = workerQueue.filter((item) => item.orderStatus === "submitted").length;

  return (
    <ScreenShell
      title="Worker account"
      role="worker"
      subtitle="Live shift summary."
    >
      {banner ? (
        <InlineBanner tone={banner.tone} title={banner.title} detail={banner.detail} icon="notifications-outline" />
      ) : null}

      <GlassPanel className="p-5" style={{ gap: 16 }}>
        <SectionHeading
          eyebrow="Account"
          title="Worker identity"
          detail="Keep the screen personal but operational, not decorative."
        />
        <View className="flex-row gap-3">
          <MetricTile label="Name" value={currentIdentity.name} icon="person-outline" />
          <MetricTile label="Email" value={currentIdentity.email} icon="mail-outline" tone="info" />
        </View>
      </GlassPanel>

      <View className="flex-row gap-3">
        <MetricTile
          label="Awaiting washed scan"
          value={String(submittedCount)}
          detail="Bags already accepted and still in the wash-return queue."
          tone="warning"
          icon="water-outline"
        />
        <MetricTile
          label="Ready to collect"
          value={String(readyCount)}
          detail="Bags already visible to students as ready."
          tone="success"
          icon="checkmark-done-outline"
        />
      </View>

      <GlassPanel className="p-5" style={{ gap: 16 }}>
        <SectionHeading
          eyebrow="Scanning"
          title="Recovery"
          detail="Use the scan tab for live bag handling."
        />
        <InlineBanner
          tone="info"
          title="Use manual entry if the camera is blocked"
          detail="Only use it when the camera cannot read the bag tag."
          icon="scan-outline"
        />
        <InlineBanner
          tone="accent"
          title="Check the queue before rescanning"
          detail="Avoid rescanning a bag that is already washed or collected."
          icon="eye-outline"
        />
      </GlassPanel>

      <ActionButton label="Sign out" onPress={signOut} variant="outline" />
    </ScreenShell>
  );
}
