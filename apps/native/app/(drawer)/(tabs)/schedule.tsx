import { useMutation, useQuery } from "@tanstack/react-query";
import { Button, Input, Label, Spinner, TextField, useToast } from "heroui-native";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Container } from "@/components/container";
import { GlassPanel } from "@/components/glass-panel";
import { authClient } from "@/lib/auth-client";
import { queryClient, trpc } from "@/utils/trpc";

export default function ScheduleScreen() {
  const { data: session } = authClient.useSession();
  const { toast } = useToast();

  const summary = useQuery(trpc.studentHomeSummary.queryOptions(undefined, { enabled: !!session?.user }));
  const schedule = useQuery(
    trpc.studentMonthlySchedule.queryOptions(undefined, { enabled: !!session?.user }),
  );

  const [count, setCount] = useState(0);
  const [proxyRegistrationNumber, setProxyRegistrationNumber] = useState("");

  useEffect(() => {
    if (summary.data?.latestOrder?.clothesCount !== undefined) {
      setCount(summary.data.latestOrder.clothesCount);
    }
    if (summary.data?.proxy?.proxyRegistrationNumber) {
      setProxyRegistrationNumber(summary.data.proxy.proxyRegistrationNumber);
    }
  }, [summary.data?.latestOrder?.clothesCount, summary.data?.proxy?.proxyRegistrationNumber]);

  const syncClothesCount = useMutation(
    trpc.studentSetClothesCount.mutationOptions({
      onSuccess() {
        toast.show({
          variant: "success",
          label: "Clothes count synced",
        });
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

  const saveProxy = useMutation(
    trpc.studentSetProxy.mutationOptions({
      onSuccess(data) {
        toast.show({
          variant: "success",
          label: data.proxy ? "Proxy updated" : "Proxy removed",
        });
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
          <Text className="text-2xl font-bold text-foreground mb-2">Schedule unavailable</Text>
          <Text className="text-muted leading-6">
            Sign in to see your room-wise schedule, sync your clothes count, and assign a proxy.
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
        <Text className="text-foreground text-3xl font-bold mb-2">Prep your bag</Text>
        <Text className="text-muted leading-6">
          Use the counter while dropping clothes into the bag, then sync once. The next worker scan
          will pick up from this planned count.
        </Text>
      </GlassPanel>

      <GlassPanel className="p-5">
        <Text className="text-foreground text-xl font-bold mb-4">Clothes counter</Text>
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => setCount((current) => Math.max(0, current - 1))}
            className="h-14 w-14 items-center justify-center rounded-full bg-white/10"
          >
            <Text className="text-foreground text-2xl font-bold">-</Text>
          </Pressable>

          <View className="flex-1 rounded-[28px] bg-white/10 px-4 py-5 items-center">
            <Text className="text-muted mb-1">Current count</Text>
            <Text className="text-foreground text-4xl font-bold" style={{ fontVariant: ["tabular-nums"] }}>
              {count}
            </Text>
          </View>

          <Pressable
            onPress={() => setCount((current) => Math.min(100, current + 1))}
            className="h-14 w-14 items-center justify-center rounded-full bg-white/10"
          >
            <Text className="text-foreground text-2xl font-bold">+</Text>
          </Pressable>
        </View>

        <Button
          className="mt-4"
          onPress={() => syncClothesCount.mutate({ clothesCount: count })}
          isDisabled={syncClothesCount.isPending}
        >
          {syncClothesCount.isPending ? (
            <Spinner size="sm" color="default" />
          ) : (
            <Button.Label>Sync Count</Button.Label>
          )}
        </Button>
      </GlassPanel>

      <GlassPanel className="p-5 gap-4">
        <Text className="text-foreground text-xl font-bold">Proxy assignment</Text>
        <TextField>
          <Label>Proxy registration number</Label>
          <Input
            value={proxyRegistrationNumber}
            onChangeText={setProxyRegistrationNumber}
            placeholder="22BCE0000"
            autoCapitalize="characters"
          />
        </TextField>
        <View className="flex-row gap-3">
          <Button
            className="flex-1"
            onPress={() =>
              saveProxy.mutate({
                registrationNumber: proxyRegistrationNumber.trim() || undefined,
              })
            }
            isDisabled={saveProxy.isPending}
          >
            {saveProxy.isPending ? (
              <Spinner size="sm" color="default" />
            ) : (
              <Button.Label>Save Proxy</Button.Label>
            )}
          </Button>
          <Button
            className="flex-1"
            variant="outline"
            onPress={() => {
              setProxyRegistrationNumber("");
              saveProxy.mutate({ registrationNumber: undefined });
            }}
            isDisabled={saveProxy.isPending}
          >
            <Button.Label>Remove Proxy</Button.Label>
          </Button>
        </View>
      </GlassPanel>

      <GlassPanel className="p-5">
        <Text className="text-foreground text-xl font-bold mb-4">Full schedule</Text>
        {schedule.isLoading ? (
          <View className="py-8 items-center">
            <Spinner size="lg" color="default" />
          </View>
        ) : (
          <View className="gap-3">
            {schedule.data?.length ? (
              schedule.data.map((entry) => (
                <View key={entry.id} className="rounded-[24px] bg-white/10 p-4">
                  <Text selectable className="text-foreground text-lg font-semibold">
                    {entry.serviceDate}
                  </Text>
                  <Text selectable className="text-muted mt-1">
                    {entry.block} Block, Room {entry.roomNumber}
                  </Text>
                </View>
              ))
            ) : (
              <Text className="text-muted leading-6">
                No monthly entries found for your room yet. Once the admin publishes the block
                schedule, it will appear here.
              </Text>
            )}
          </View>
        )}
      </GlassPanel>
    </Container>
  );
}
