import { useMutation, useQuery } from "@tanstack/react-query";
import { useToast } from "heroui-native";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { AdminAccessGate } from "@/components/admin-access-gate";
import { AdminFilterChip } from "@/components/admin-filter-chip";
import { AdminTicketCard } from "@/components/admin-ticket-card";
import { GlassPanel } from "@/components/glass-panel";
import { ScreenShell } from "@/components/screen-shell";
import { SignIn } from "@/components/sign-in";
import { ThemeToggle } from "@/components/theme-toggle";
import { SignUp } from "@/components/sign-up";
import { useAppTheme } from "@/contexts/app-theme-context";
import { useDemoApp } from "@/contexts/demo-app-context";
import { authClient } from "@/lib/auth-client";
import { useUITheme } from "@/lib/ui-theme";
import { queryClient, trpc } from "@/utils/trpc";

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
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  multiline?: boolean;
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
          autoCapitalize="sentences"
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

export default function ProfileScreen() {
  const ui = useUITheme();
  const { toast } = useToast();
  const { data: session } = authClient.useSession();
  const demo = useDemoApp();
  const theme = useAppTheme();
  const liveRole = (session?.user as { role?: "student" | "worker" | "admin" } | undefined)?.role;
  const role = liveRole ?? demo.currentUser.role;
  const isLive = !!session?.user;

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

  const [category, setCategory] = useState<"general" | "missing_clothes">("general");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [ticketFilter, setTicketFilter] = useState<"all" | "open" | "in_progress" | "resolved">(
    "all",
  );
  const [adminMessage, setAdminMessage] = useState<string | null>(null);

  const createGrievance = useMutation(
    trpc.studentCreateGrievance.mutationOptions({
      async onSuccess() {
        setTitle("");
        setDescription("");
        queryClient.invalidateQueries();
        await studentGrievances.refetch();
        toast.show({
          variant: "success",
          label: "Grievance submitted",
          duration: 3000,
        });
      },
      onError(error) {
        toast.show({
          variant: "danger",
          label: error.message || "Failed to submit grievance",
          duration: 3000,
        });
      },
    }),
  );

  const updateGrievance = useMutation(
    trpc.adminUpdateGrievanceStatus.mutationOptions({
      onSuccess() {
        setAdminMessage("Ticket updated");
        queryClient.invalidateQueries();
      },
    }),
  );

  const currentIdentity = isLive
    ? {
        name: session.user.name,
        email: session.user.email,
        registrationNumber: (session.user as { registrationNumber?: string | null }).registrationNumber ?? null,
      }
    : demo.currentUser;

  function submitGrievance() {
    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();

    if (trimmedTitle.length < 3) {
      toast.show({
        variant: "danger",
        label: "Title must be at least 3 characters",
        duration: 3000,
      });
      return;
    }

    if (trimmedDescription.length < 10) {
      toast.show({
        variant: "danger",
        label: "Description must be at least 10 characters",
        duration: 3000,
      });
      return;
    }

    try {
      if (!isLive) {
        demo.studentCreateGrievance({ category, title: trimmedTitle, description: trimmedDescription });
        setTitle("");
        setDescription("");
        toast.show({
          variant: "success",
          label: "Grievance submitted",
          duration: 3000,
        });
        return;
      }
      createGrievance.mutate({
        category,
        title: trimmedTitle,
        description: trimmedDescription,
      });
    } catch (error) {
      toast.show({
        variant: "danger",
        label: error instanceof Error ? error.message : "Failed to submit grievance",
        duration: 3000,
      });
      return;
    }
  }

  function signOut() {
    authClient.signOut();
    queryClient.invalidateQueries();
  }

  function updateAdminTicket(input: {
    grievanceId: string;
    status: "open" | "in_progress" | "resolved";
    adminNotes?: string;
  }) {
    try {
      if (!isLive) {
        const result = demo.adminUpdateGrievanceStatus(input);
        setAdminMessage(result.message);
        return;
      }

      updateGrievance.mutate(input);
    } catch (error) {
      setAdminMessage(error instanceof Error ? error.message : "Ticket update failed");
    }
  }

  if (role === "student") {
    const grievances = isLive
      ? studentGrievances.data ?? []
      : demo.grievances.filter((item) => item.userId === demo.currentUser.id);

    return (
      <ScreenShell
        title="Profile and help"
        role="student"
      >
        <GlassPanel className="p-5">
          <Text style={{ color: ui.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 16 }}>
            Profile
          </Text>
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
            <View style={{ borderRadius: 24, backgroundColor: ui.panelAlt, padding: 16 }}>
              <Text style={{ color: ui.textSoft }}>Name</Text>
              <Text style={{ color: ui.text, fontSize: 18, fontFamily: "Inter_700Bold", marginTop: 8 }}>{currentIdentity.name}</Text>
            </View>
            <View style={{ borderRadius: 24, backgroundColor: ui.panelAlt, padding: 16 }}>
              <Text style={{ color: ui.textSoft }}>Email</Text>
              <Text style={{ color: ui.text, fontSize: 18, fontFamily: "Inter_700Bold", marginTop: 8 }}>{currentIdentity.email}</Text>
            </View>
            <View style={{ borderRadius: 24, backgroundColor: ui.panelAlt, padding: 16 }}>
              <Text style={{ color: ui.textSoft }}>Reg no</Text>
              <Text style={{ color: ui.text, fontSize: 18, fontFamily: "Inter_700Bold", marginTop: 8 }}>
                {currentIdentity.registrationNumber ?? "Not set"}
              </Text>
            </View>
          </View>
        </GlassPanel>

        <GlassPanel className="p-5" style={{ gap: 14 }}>
          <Text style={{ color: ui.text, fontSize: 22, fontFamily: "Inter_800ExtraBold" }}>Issue</Text>
          <View className="flex-row gap-3">
            <Pressable
              onPress={() => setCategory("general")}
              style={{
                flex: 1,
                borderRadius: 999,
                paddingHorizontal: 16,
                paddingVertical: 12,
                backgroundColor: category === "general" ? ui.accent : ui.panelAlt,
              }}
            >
              <Text
                style={{
                  textAlign: "center",
                  color: category === "general" ? "#FFFFFF" : ui.text,
                  fontFamily: "Inter_700Bold",
                }}
              >
                General
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setCategory("missing_clothes")}
              style={{
                flex: 1,
                borderRadius: 999,
                paddingHorizontal: 16,
                paddingVertical: 12,
                backgroundColor: category === "missing_clothes" ? ui.accent : ui.panelAlt,
              }}
            >
              <Text
                style={{
                  textAlign: "center",
                  color: category === "missing_clothes" ? "#FFFFFF" : ui.text,
                  fontFamily: "Inter_700Bold",
                }}
              >
                Missing clothes
              </Text>
            </Pressable>
          </View>
          <InputField label="Title" value={title} onChangeText={setTitle} placeholder="One shirt missing" />
          <InputField
            label="Description"
            value={description}
            onChangeText={setDescription}
            placeholder="Add enough detail for the admin to investigate."
            multiline
          />
          <ActionButton
            label={createGrievance.isPending ? "Submitting..." : "Submit grievance"}
            onPress={submitGrievance}
          />
        </GlassPanel>

        <GlassPanel className="p-5">
          <Text style={{ color: ui.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 16 }}>
            Tickets
          </Text>
          <View style={{ gap: 12 }}>
            {grievances.length ? (
              grievances.map((item) => (
                <View key={item.id} style={{ borderRadius: 24, backgroundColor: ui.panelAlt, padding: 16 }}>
                  <Text style={{ color: ui.text, fontFamily: "Inter_700Bold" }}>{item.title}</Text>
                  <Text style={{ color: ui.textMuted, marginTop: 8, lineHeight: 22 }}>{item.description}</Text>
                  <Text style={{ color: ui.textSoft, marginTop: 12 }}>
                    {item.category} • {item.status}
                  </Text>
                  {item.adminNotes ? (
                    <Text style={{ color: ui.text, marginTop: 12 }}>Admin note: {item.adminNotes}</Text>
                  ) : null}
                </View>
              ))
            ) : (
              <Text style={{ color: ui.textMuted, lineHeight: 22 }}>No grievances submitted yet.</Text>
            )}
          </View>
        </GlassPanel>

        {isLive ? (
          <ActionButton label="Sign out" onPress={signOut} variant="outline" />
        ) : (
          <>
            <GlassPanel className="p-5">
              <Text style={{ color: ui.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 16 }}>Demo personas</Text>
              <View style={{ gap: 10 }}>
                {demo.users.map((user) => (
                  <Pressable
                    key={user.id}
                    onPress={() => demo.switchPersona(user.id)}
                    style={{
                      borderRadius: 24,
                      padding: 16,
                      backgroundColor: demo.currentUser.id === user.id ? ui.accentMuted : ui.panelAlt,
                    }}
                  >
                    <Text style={{ color: demo.currentUser.id === user.id ? ui.accentText : ui.text, fontFamily: "Inter_700Bold" }}>{user.name}</Text>
                    <Text style={{ color: ui.textSoft, marginTop: 4 }}>
                      {user.role} {user.registrationNumber ? `• ${user.registrationNumber}` : ""}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </GlassPanel>

            <GlassPanel className="p-5">
              <Text style={{ color: ui.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 16 }}>Sign in</Text>
              <Text style={{ color: ui.textMuted, lineHeight: 22, marginBottom: 16 }}>
                Demo personas cover the complete test flow. For real auth, sign in or create an
                account below, then have an admin switch your role to worker or admin if needed.
              </Text>
              <View style={{ gap: 16 }}>
                <SignIn />
                <SignUp />
              </View>
            </GlassPanel>
          </>
        )}
      </ScreenShell>
    );
  }

  if (role === "admin") {
    const grievances = isLive
      ? adminGrievances.data ?? []
      : demo.grievances.map((item) => ({
          ...item,
          studentName: demo.users.find((user) => user.id === item.userId)?.name ?? "Student",
          registrationNumber:
            demo.users.find((user) => user.id === item.userId)?.registrationNumber ?? null,
          block: demo.users.find((user) => user.id === item.userId)?.block ?? null,
          roomNumber: demo.users.find((user) => user.id === item.userId)?.roomNumber ?? null,
        }));
    const filteredGeneralTickets = grievances.filter((item) => {
      if (item.category !== "general") {
        return false;
      }

      if (ticketFilter === "all") {
        return true;
      }

      return item.status === ticketFilter;
    });
    const missingClothesTickets = grievances.filter(
      (item) => item.category === "missing_clothes" && item.status !== "resolved",
    );

    return (
      <AdminAccessGate role={role} title="Tickets and admin">
        <ScreenShell
          title="Tickets and admin"
          role="admin"
        >
          {isLive && adminGrievances.isPending ? (
            <GlassPanel className="p-5">
              <Text style={{ color: ui.text, fontFamily: "Inter_700Bold" }}>Loading ticket queue...</Text>
            </GlassPanel>
          ) : null}

          {isLive && adminGrievances.error ? (
            <GlassPanel className="p-5" style={{ backgroundColor: ui.panelSoft }}>
              <Text style={{ color: ui.accentText, fontFamily: "Inter_700Bold" }}>
                {adminGrievances.error.message}
              </Text>
            </GlassPanel>
          ) : null}

          <GlassPanel className="p-5">
            <Text style={{ color: ui.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 12 }}>
              Complaint control room
            </Text>
            <Text style={{ color: ui.textMuted, lineHeight: 22 }}>
              Missing clothes complaints stay in a separate priority queue. General grievances can
              be filtered by status and updated with an admin note.
            </Text>
            {adminMessage ? (
              <Text style={{ color: ui.text, fontFamily: "Inter_700Bold", marginTop: 14 }}>
                {adminMessage}
              </Text>
            ) : null}
          </GlassPanel>

          <GlassPanel className="p-5">
            <Text style={{ color: ui.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 14 }}>
              Missing clothes priority
            </Text>
            <View style={{ gap: 12 }}>
              {missingClothesTickets.length ? (
                missingClothesTickets.map((item) => (
                  <AdminTicketCard
                    key={item.id}
                    ticket={item}
                    pending={updateGrievance.isPending}
                    onUpdate={updateAdminTicket}
                  />
                ))
              ) : (
                <Text style={{ color: ui.textMuted, lineHeight: 22 }}>
                  No open missing clothes complaints right now.
                </Text>
              )}
            </View>
          </GlassPanel>

          <GlassPanel className="p-5">
            <View style={{ gap: 12, marginBottom: 16 }}>
              <Text style={{ color: ui.text, fontSize: 22, fontFamily: "Inter_800ExtraBold" }}>
                General grievances
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <AdminFilterChip label="All" active={ticketFilter === "all"} onPress={() => setTicketFilter("all")} />
                <AdminFilterChip label="Open" active={ticketFilter === "open"} onPress={() => setTicketFilter("open")} />
                <AdminFilterChip
                  label="In progress"
                  active={ticketFilter === "in_progress"}
                  onPress={() => setTicketFilter("in_progress")}
                />
                <AdminFilterChip
                  label="Resolved"
                  active={ticketFilter === "resolved"}
                  onPress={() => setTicketFilter("resolved")}
                />
              </View>
            </View>
            <View style={{ gap: 12 }}>
              {filteredGeneralTickets.length ? (
                filteredGeneralTickets.map((item) => (
                  <AdminTicketCard
                    key={item.id}
                    ticket={item}
                    pending={updateGrievance.isPending}
                    onUpdate={updateAdminTicket}
                  />
                ))
              ) : (
                <Text style={{ color: ui.textMuted, lineHeight: 22 }}>
                  No general grievances match the current filter.
                </Text>
              )}
            </View>
          </GlassPanel>

          {!isLive ? (
            <GlassPanel className="p-5">
              <Text style={{ color: ui.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 16 }}>Demo personas</Text>
              <View style={{ gap: 10 }}>
                {demo.users.map((user) => (
                  <Pressable
                    key={user.id}
                    onPress={() => demo.switchPersona(user.id)}
                    style={{
                      borderRadius: 24,
                      padding: 16,
                      backgroundColor: demo.currentUser.id === user.id ? ui.accentMuted : ui.panelAlt,
                    }}
                  >
                    <Text style={{ color: demo.currentUser.id === user.id ? ui.accentText : ui.text, fontFamily: "Inter_700Bold" }}>{user.name}</Text>
                    <Text style={{ color: ui.textSoft, marginTop: 4 }}>{user.role}</Text>
                  </Pressable>
                ))}
              </View>
            </GlassPanel>
          ) : (
            <ActionButton label="Sign out" onPress={signOut} variant="outline" />
          )}
        </ScreenShell>
      </AdminAccessGate>
    );
  }

  return (
    <ScreenShell
      title="Worker account"
      role="worker"
    >
      <GlassPanel className="p-5">
        <Text style={{ color: ui.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 16 }}>Account</Text>
        <View style={{ gap: 12 }}>
          <View style={{ borderRadius: 24, backgroundColor: ui.panelAlt, padding: 16 }}>
            <Text style={{ color: ui.textSoft }}>Name</Text>
            <Text style={{ color: ui.text, fontSize: 18, fontFamily: "Inter_700Bold", marginTop: 8 }}>{currentIdentity.name}</Text>
          </View>
          <View style={{ borderRadius: 24, backgroundColor: ui.panelAlt, padding: 16 }}>
            <Text style={{ color: ui.textSoft }}>Email</Text>
            <Text style={{ color: ui.text, fontSize: 18, fontFamily: "Inter_700Bold", marginTop: 8 }}>{currentIdentity.email}</Text>
          </View>
        </View>
      </GlassPanel>

      <GlassPanel className="p-5">
        <Text style={{ color: ui.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 16 }}>Testing</Text>
        <Text style={{ color: ui.textMuted, lineHeight: 22 }}>
          To test the complete flow without touching real roles, stay in demo mode and switch
          between student owner, worker, and proxy personas. For real backend testing, sign in
          with any account and promote it to worker from admin tools or directly in the database.
        </Text>
      </GlassPanel>

      {!isLive ? (
        <GlassPanel className="p-5">
          <Text style={{ color: ui.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 16 }}>Demo personas</Text>
          <View style={{ gap: 10 }}>
            {demo.users.map((user) => (
              <Pressable
                key={user.id}
                onPress={() => demo.switchPersona(user.id)}
                style={{
                  borderRadius: 24,
                  padding: 16,
                  backgroundColor: demo.currentUser.id === user.id ? ui.accentMuted : ui.panelAlt,
                }}
              >
                <Text style={{ color: demo.currentUser.id === user.id ? ui.accentText : ui.text, fontFamily: "Inter_700Bold" }}>{user.name}</Text>
                <Text style={{ color: ui.textSoft, marginTop: 4 }}>{user.role}</Text>
              </Pressable>
            ))}
          </View>
        </GlassPanel>
      ) : (
        <ActionButton label="Sign out" onPress={signOut} variant="outline" />
      )}
    </ScreenShell>
  );
}
