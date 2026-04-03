import { useMutation } from "@tanstack/react-query";
import { Button, Input, Label, Spinner, TextField, useToast } from "heroui-native";
import { useState } from "react";
import { Text, View } from "react-native";

import { Container } from "@/components/container";
import { GlassPanel } from "@/components/glass-panel";
import { authClient } from "@/lib/auth-client";
import { queryClient, trpc } from "@/utils/trpc";

export default function ScannerScreen() {
  const { data: session } = authClient.useSession();
  const { toast } = useToast();
  const [tagCode, setTagCode] = useState("");

  const collectLaundry = useMutation(
    trpc.studentCollectLaundry.mutationOptions({
      onSuccess(data) {
        toast.show({
          variant: "success",
          label: data.message,
        });
        setTagCode("");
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
          <Text className="text-2xl font-bold text-foreground mb-2">Scanner locked</Text>
          <Text className="text-muted leading-6">
            Sign in before using the collection flow. The actual barcode camera integration can be
            layered on top of this mutation next.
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
        <Text className="text-3xl font-bold text-foreground mb-2">Collect by scan</Text>
        <Text className="text-muted leading-6">
          This is the student-side collection slice. Enter a tag code or wire the same field to a
          camera scanner later. The backend already validates owner vs proxy.
        </Text>
      </GlassPanel>

      <GlassPanel className="p-5 gap-4">
        <TextField>
          <Label>Bag tag code</Label>
          <Input
            value={tagCode}
            onChangeText={setTagCode}
            placeholder="LDR-2026-001"
            autoCapitalize="characters"
          />
        </TextField>

        <Button
          onPress={() => collectLaundry.mutate({ tagCode: tagCode.trim() })}
          isDisabled={!tagCode.trim() || collectLaundry.isPending}
        >
          {collectLaundry.isPending ? (
            <Spinner size="sm" color="default" />
          ) : (
            <Button.Label>Mark As Collected</Button.Label>
          )}
        </Button>
      </GlassPanel>

      <GlassPanel className="p-5">
        <Text className="text-foreground text-xl font-bold mb-3">Worker counter behavior</Text>
        <View className="gap-3">
          <View className="rounded-3xl bg-white/10 p-4">
            <Text className="text-foreground font-semibold mb-1">Scan 1</Text>
            <Text className="text-muted leading-6">
              If laundry is scheduled that day, the worker scan marks the bag as submitted.
            </Text>
          </View>
          <View className="rounded-3xl bg-white/10 p-4">
            <Text className="text-foreground font-semibold mb-1">Scan 2</Text>
            <Text className="text-muted leading-6">
              The next worker scan marks the same bag as washed and flags that a push notification
              should be sent.
            </Text>
          </View>
        </View>
      </GlassPanel>
    </Container>
  );
}
