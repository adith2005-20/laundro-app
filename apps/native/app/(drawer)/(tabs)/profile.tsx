import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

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
  const { data: session } = authClient.useSession();
  const demo = useDemoApp();
  const theme = useAppTheme();
  const liveRole = (session?.user as { role?: "student" | "worker" | "admin" } | undefined)?.role;
  const role = liveRole ?? demo.currentUser.role;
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

  const [category, setCategory] = useState<"general" | "missing_clothes">("general");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [adminNote, setAdminNote] = useState("");

  const createGrievance = useMutation(
    trpc.studentCreateGrievance.mutationOptions({
      onSuccess() {
        setTitle("");
        setDescription("");
        queryClient.invalidateQueries();
      },
    }),
  );

  const updateGrievance = useMutation(
    trpc.adminUpdateGrievanceStatus.mutationOptions({
      onSuccess() {
        setAdminNote("");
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
    try {
      if (!isLive) {
        demo.studentCreateGrievance({ category, title, description });
        setTitle("");
        setDescription("");
        return;
      }
      createGrievance.mutate({
        category,
        title: title.trim(),
        description: description.trim(),
      });
    } catch {
      return;
    }
  }

  function signOut() {
    authClient.signOut();
    queryClient.invalidateQueries();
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
    const users = isLive ? adminUsers.data ?? [] : demo.users;
    const grievances = isLive
      ? adminGrievances.data ?? []
      : demo.grievances.map((item) => ({
          ...item,
          studentName: demo.users.find((user) => user.id === item.userId)?.name ?? "Student",
          registrationNumber:
            demo.users.find((user) => user.id === item.userId)?.registrationNumber ?? null,
        }));

    return (
      <ScreenShell
        title="Users and tickets"
        role="admin"
      >
        <GlassPanel className="p-5">
          <Text style={{ color: ui.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 16 }}>Worker login</Text>
          <Text style={{ color: ui.textMuted, lineHeight: 22 }}>
            Any Better Auth account can sign in. The account becomes a dhobi worker only after its
            role is set to worker. In demo mode you can switch directly to the worker persona for
            testing without touching the backend.
          </Text>
        </GlassPanel>

        <GlassPanel className="p-5">
          <Text style={{ color: ui.text, fontSize: 22, fontFamily: "Inter_800ExtraBold", marginBottom: 16 }}>Users</Text>
          <View style={{ gap: 12 }}>
            {users.map((user) => (
              <View key={user.id} style={{ borderRadius: 24, backgroundColor: ui.panelAlt, padding: 16 }}>
                <Text style={{ color: ui.text, fontFamily: "Inter_700Bold" }}>{user.name}</Text>
                <Text style={{ color: ui.textSoft, marginTop: 4 }}>{user.email}</Text>
                <Text style={{ color: ui.textMuted, marginTop: 8 }}>
                  {user.role}
                  {"registrationNumber" in user && user.registrationNumber
                    ? ` • ${user.registrationNumber}`
                    : ""}
                </Text>
              </View>
            ))}
          </View>
        </GlassPanel>

        <GlassPanel className="p-5" style={{ gap: 14 }}>
          <Text style={{ color: ui.text, fontSize: 22, fontFamily: "Inter_800ExtraBold" }}>Grievance queue</Text>
          {grievances.map((item) => (
            <View key={item.id} style={{ gap: 10, borderRadius: 24, backgroundColor: ui.panelAlt, padding: 16 }}>
              <Text style={{ color: ui.text, fontFamily: "Inter_700Bold" }}>{item.title}</Text>
              <Text style={{ color: ui.textSoft }}>{item.studentName}</Text>
              <Text style={{ color: ui.textMuted, lineHeight: 22 }}>{item.description}</Text>
              <Text style={{ color: ui.textSoft }}>
                {item.category} • {item.status}
              </Text>
              <InputField
                label="Admin note"
                value={adminNote}
                onChangeText={setAdminNote}
                placeholder="Add a quick note"
              />
              <View className="flex-row gap-3">
                <Pressable
                  onPress={() => {
                    if (!isLive) {
                      demo.adminUpdateGrievanceStatus({
                        grievanceId: item.id,
                        status: "in_progress",
                        adminNotes: adminNote,
                      });
                      return;
                    }
                    updateGrievance.mutate({
                      grievanceId: item.id,
                      status: "in_progress",
                      adminNotes: adminNote,
                    });
                  }}
                  style={{ flex: 1, borderRadius: 20, backgroundColor: ui.panelSoft, paddingVertical: 12 }}
                >
                  <Text style={{ textAlign: "center", color: ui.accentText, fontFamily: "Inter_700Bold" }}>In progress</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    if (!isLive) {
                      demo.adminUpdateGrievanceStatus({
                        grievanceId: item.id,
                        status: "resolved",
                        adminNotes: adminNote,
                      });
                      return;
                    }
                    updateGrievance.mutate({
                      grievanceId: item.id,
                      status: "resolved",
                      adminNotes: adminNote,
                    });
                  }}
                  style={{ flex: 1, borderRadius: 20, backgroundColor: ui.accent, paddingVertical: 12 }}
                >
                  <Text style={{ textAlign: "center", color: "#FFFFFF", fontFamily: "Inter_700Bold" }}>Resolve</Text>
                </Pressable>
              </View>
            </View>
          ))}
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
