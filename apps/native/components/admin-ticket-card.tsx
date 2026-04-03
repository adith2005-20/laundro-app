import { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { formatAdminDateTime } from "@/lib/admin-runtime";
import { useUITheme } from "@/lib/ui-theme";

type TicketStatus = "open" | "in_progress" | "resolved";

type AdminTicketCardProps = {
  ticket: {
    id: string;
    category: "general" | "missing_clothes";
    title: string;
    description: string;
    status: TicketStatus;
    adminNotes: string | null;
    createdAt: Date | string;
    studentName: string;
    registrationNumber: string | null;
    block: string | null;
    roomNumber: string | null;
  };
  pending?: boolean;
  onUpdate: (input: { grievanceId: string; status: TicketStatus; adminNotes?: string }) => void;
};

const statusLabels: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  resolved: "Resolved",
};

export function AdminTicketCard({ ticket, pending, onUpdate }: AdminTicketCardProps) {
  const theme = useUITheme();
  const [note, setNote] = useState(ticket.adminNotes ?? "");
  const isPriority = ticket.category === "missing_clothes";

  useEffect(() => {
    setNote(ticket.adminNotes ?? "");
  }, [ticket.adminNotes, ticket.id]);

  return (
    <View
      style={{
        gap: 12,
        borderRadius: 24,
        borderCurve: "continuous",
        backgroundColor: isPriority ? theme.panelSoft : theme.panelAlt,
        padding: 16,
      }}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={{ color: theme.text, fontSize: 18, fontFamily: "Inter_800ExtraBold" }}>
            {ticket.title}
          </Text>
          <Text style={{ color: theme.textSoft }}>
            {ticket.studentName}
            {ticket.registrationNumber ? ` • ${ticket.registrationNumber}` : ""}
          </Text>
        </View>

        <View
          style={{
            borderRadius: 999,
            backgroundColor: isPriority ? theme.accentMuted : theme.panelBg,
            paddingHorizontal: 10,
            paddingVertical: 8,
            alignSelf: "flex-start",
          }}
        >
          <Text
            style={{
              color: isPriority ? theme.accentText : theme.text,
              fontSize: 12,
              fontFamily: "Inter_700Bold",
            }}
          >
            {isPriority ? "Missing clothes" : statusLabels[ticket.status]}
          </Text>
        </View>
      </View>

      <Text style={{ color: theme.textMuted, lineHeight: 22 }}>{ticket.description}</Text>

      <Text style={{ color: theme.textSoft, lineHeight: 20 }}>
        {ticket.block && ticket.roomNumber ? `${ticket.block}-${ticket.roomNumber}` : "Room not set"}
        {" • "}
        {formatAdminDateTime(ticket.createdAt)}
      </Text>

      <View
        style={{
          borderRadius: 22,
          borderCurve: "continuous",
          backgroundColor: theme.inputBg,
          paddingHorizontal: 14,
          paddingVertical: 12,
        }}
      >
        <TextInput
          accessibilityLabel={`Admin note for ${ticket.title}`}
          value={note}
          onChangeText={setNote}
          placeholder="Add a note or reply"
          placeholderTextColor={theme.textSoft}
          multiline
          numberOfLines={3}
          style={{
            minHeight: 64,
            color: theme.text,
            fontFamily: "Inter_600SemiBold",
            textAlignVertical: "top",
          }}
        />
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {(["open", "in_progress", "resolved"] as TicketStatus[]).map((status) => {
          const active = ticket.status === status;
          return (
            <Pressable
              key={status}
              accessibilityRole="button"
              accessibilityLabel={`Mark ${ticket.title} as ${statusLabels[status]}`}
              disabled={pending}
              onPress={() =>
                onUpdate({
                  grievanceId: ticket.id,
                  status,
                  adminNotes: note.trim() || undefined,
                })
              }
              style={{
                flexGrow: 1,
                borderRadius: 18,
                borderCurve: "continuous",
                backgroundColor: active ? theme.accent : theme.panelBg,
                paddingHorizontal: 12,
                paddingVertical: 12,
                opacity: pending ? 0.7 : 1,
              }}
            >
              <Text
                style={{
                  color: active ? "#FFFFFF" : theme.text,
                  textAlign: "center",
                  fontFamily: "Inter_700Bold",
                  fontSize: 13,
                }}
              >
                {statusLabels[status]}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
