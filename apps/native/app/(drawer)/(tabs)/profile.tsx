import { useMutation, useQuery } from "@tanstack/react-query";
import { Button, Input, Label, Spinner, TextField, useToast } from "heroui-native";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Container } from "@/components/container";
import { GlassPanel } from "@/components/glass-panel";
import { authClient } from "@/lib/auth-client";
import { queryClient, trpc } from "@/utils/trpc";

export default function ProfileScreen() {
  const { data: session } = authClient.useSession();
  const { toast } = useToast();
  const me = useQuery(trpc.me.queryOptions(undefined, { enabled: !!session?.user }));
  const summary = useQuery(trpc.studentHomeSummary.queryOptions(undefined, { enabled: !!session?.user }));
  const grievances = useQuery(
    trpc.studentListGrievances.queryOptions(undefined, { enabled: !!session?.user }),
  );

  const [category, setCategory] = useState<"general" | "missing_clothes">("general");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const createGrievance = useMutation(
    trpc.studentCreateGrievance.mutationOptions({
      onSuccess() {
        toast.show({
          variant: "success",
          label: "Issue submitted",
        });
        setTitle("");
        setDescription("");
        queryClient.invalidateQueries();
      },
      onError(error) {
        toast.show({
          variant: "danger",
          label: error.message,
        });
      },
    }),
  );

  if (!session?.user) {
    return (
      <Container className="px-5 pt-5">
        <GlassPanel className="p-6">
          <Text className="text-2xl font-bold text-foreground mb-2">Profile unavailable</Text>
          <Text className="text-muted leading-6">
            Sign in to manage your account, see your assigned tag, and submit grievances.
          </Text>
        </GlassPanel>
      </Container>
    );
  }

  return (
    <Container
      className="px-5 pt-5"
      scrollViewProps={{
        contentContainerStyle: {
          paddingBottom: 120,
          gap: 16,
        },
      }}
    >
      <GlassPanel className="p-5">
        <Text className="text-foreground text-3xl font-bold mb-4">Profile</Text>
        <View className="gap-3">
          <View className="rounded-[24px] bg-white/10 p-4">
            <Text className="text-muted mb-1">Name</Text>
            <Text selectable className="text-foreground text-lg font-semibold">
              {session.user.name}
            </Text>
          </View>
          <View className="rounded-[24px] bg-white/10 p-4">
            <Text className="text-muted mb-1">Email</Text>
            <Text selectable className="text-foreground text-lg font-semibold">
              {session.user.email}
            </Text>
          </View>
          <View className="flex-row gap-3">
            <View className="flex-1 rounded-[24px] bg-white/10 p-4">
              <Text className="text-muted mb-1">Role</Text>
              <Text selectable className="text-foreground text-lg font-semibold">
                {me.data?.user.role ?? "student"}
              </Text>
            </View>
            <View className="flex-1 rounded-[24px] bg-white/10 p-4">
              <Text className="text-muted mb-1">Tag</Text>
              <Text selectable className="text-foreground text-lg font-semibold">
                {summary.data?.tag?.code ?? "Unassigned"}
              </Text>
            </View>
          </View>
        </View>
      </GlassPanel>

      <GlassPanel className="p-5 gap-4">
        <Text className="text-foreground text-xl font-bold">Submit grievance</Text>
        <View className="flex-row gap-3">
          <Pressable
            onPress={() => setCategory("general")}
            className={`flex-1 rounded-full px-4 py-3 ${
              category === "general" ? "bg-primary" : "bg-white/10"
            }`}
          >
            <Text className="text-center text-foreground font-semibold">General</Text>
          </Pressable>
          <Pressable
            onPress={() => setCategory("missing_clothes")}
            className={`flex-1 rounded-full px-4 py-3 ${
              category === "missing_clothes" ? "bg-primary" : "bg-white/10"
            }`}
          >
            <Text className="text-center text-foreground font-semibold">Missing clothes</Text>
          </Pressable>
        </View>

        <TextField>
          <Label>Title</Label>
          <Input value={title} onChangeText={setTitle} placeholder="One shirt missing" />
        </TextField>

        <TextField>
          <Label>Description</Label>
          <Input
            value={description}
            onChangeText={setDescription}
            placeholder="Tell the admin what happened"
            multiline
            numberOfLines={4}
          />
        </TextField>

        <Button
          onPress={() =>
            createGrievance.mutate({
              category,
              title: title.trim(),
              description: description.trim(),
            })
          }
          isDisabled={!title.trim() || !description.trim() || createGrievance.isPending}
        >
          {createGrievance.isPending ? (
            <Spinner size="sm" color="default" />
          ) : (
            <Button.Label>Submit Issue</Button.Label>
          )}
        </Button>
      </GlassPanel>

      <GlassPanel className="p-5">
        <Text className="text-foreground text-xl font-bold mb-4">Issue history</Text>
        <View className="gap-3">
          {grievances.data?.length ? (
            grievances.data.map((item) => (
              <View key={item.id} className="rounded-[24px] bg-white/10 p-4">
                <Text className="text-foreground font-semibold">{item.title}</Text>
                <Text className="text-muted mt-1">{item.description}</Text>
                <Text selectable className="text-muted mt-2">
                  {item.category} • {item.status}
                </Text>
                {item.adminNotes ? (
                  <Text className="text-foreground mt-2">Admin note: {item.adminNotes}</Text>
                ) : null}
              </View>
            ))
          ) : (
            <Text className="text-muted leading-6">
              No issues raised yet. Missing clothes complaints will also appear here as a separate
              category.
            </Text>
          )}
        </View>
      </GlassPanel>

      <Button
        variant="outline"
        onPress={() => {
          authClient.signOut();
          queryClient.invalidateQueries();
        }}
      >
        <Button.Label>Sign Out</Button.Label>
      </Button>
    </Container>
  );
}
