import { useQuery } from "@tanstack/react-query";
import { Card, Chip, Spinner, useThemeColor } from "heroui-native";
import { Text, View } from "react-native";

import { Container } from "@/components/container";
import { GlassPanel } from "@/components/glass-panel";
import { LaundryStatusHero } from "@/components/laundry-status-hero";
import { authClient } from "@/lib/auth-client";
import { trpc } from "@/utils/trpc";

export default function Home() {
  const { data: session } = authClient.useSession();
  const summary = useQuery(trpc.studentHomeSummary.queryOptions(undefined, { enabled: !!session?.user }));

  const foreground = useThemeColor("foreground");
  const muted = useThemeColor("muted");

  if (!session?.user) {
    return (
      <Container className="px-5 pt-5">
        <GlassPanel className="p-6">
          <Text className="text-2xl font-bold text-foreground mb-2">Sign in first</Text>
          <Text className="text-muted text-base leading-6">
            The student dashboard uses your authenticated account, assigned tag, and room schedule.
          </Text>
        </GlassPanel>
      </Container>
    );
  }

  if (summary.isLoading || !summary.data) {
    return (
      <Container className="px-5 pt-5">
        <View className="flex-1 items-center justify-center gap-3">
          <Spinner size="lg" color="default" />
          <Text className="text-muted">Loading your laundry board...</Text>
        </View>
      </Container>
    );
  }

  const data = summary.data;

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
      <LaundryStatusHero
        headline={data.statusCard.headline}
        subheadline={data.statusCard.subheadline}
        status={data.statusCard.status}
      />

      <View className="flex-row gap-3">
        <GlassPanel className="flex-1 p-4">
          <Text className="text-muted mb-1">Assigned tag</Text>
          <Text selectable className="text-foreground text-2xl font-bold">
            {data.tag?.code ?? "Not assigned"}
          </Text>
          <Text className="text-muted mt-2">
            {data.tag ? `AY ${data.tag.academicYear}` : "Collect a tag from your block admin."}
          </Text>
        </GlassPanel>

        <GlassPanel className="flex-1 p-4">
          <Text className="text-muted mb-1">Clothes planned</Text>
          <Text selectable className="text-foreground text-2xl font-bold">
            {data.latestOrder?.clothesCount ?? 0}
          </Text>
          <Text className="text-muted mt-2">Sync this from the Schedule tab while packing.</Text>
        </GlassPanel>
      </View>

      <GlassPanel className="p-5">
        <View className="flex-row items-start justify-between mb-4">
          <View className="flex-1 pr-4">
            <Text className="text-foreground text-xl font-bold mb-1">This cycle</Text>
            <Text className="text-muted leading-6">
              Your bag moves from scheduled to submitted, washed, and collected without extra taps
              at the worker counter.
            </Text>
          </View>
          <Chip color="accent" variant="secondary" size="sm">
            <Chip.Label>{data.latestOrder?.status ?? "scheduled"}</Chip.Label>
          </Chip>
        </View>

        <View className="gap-3">
          <Card variant="secondary" className="p-4">
            <Text className="text-muted mb-1">Next pickup date</Text>
            <Text selectable className="text-foreground text-lg font-semibold">
              {data.nextSchedule?.serviceDate ?? "Not scheduled"}
            </Text>
          </Card>

          <Card variant="secondary" className="p-4">
            <Text className="text-muted mb-1">Proxy collector</Text>
            <Text selectable className="text-foreground text-lg font-semibold">
              {data.proxy?.proxyName ?? "No proxy assigned"}
            </Text>
            <Text selectable className="text-muted mt-1">
              {data.proxy?.proxyRegistrationNumber ?? "Assign a proxy from the Schedule tab."}
            </Text>
          </Card>
        </View>
      </GlassPanel>

      <GlassPanel className="p-5">
        <Text className="text-foreground text-xl font-bold mb-4">Quick health</Text>
        <View className="flex-row gap-3">
          <View className="flex-1 rounded-3xl bg-white/10 p-4">
            <Text className="text-muted mb-1">Registration</Text>
            <Text selectable style={{ color: foreground, fontSize: 18, fontWeight: "700" }}>
              {data.profile.registrationNumber ?? "Missing"}
            </Text>
          </View>

          <View className="flex-1 rounded-3xl bg-white/10 p-4">
            <Text className="text-muted mb-1">Open issues</Text>
            <Text
              selectable
              style={{
                color: foreground,
                fontSize: 18,
                fontWeight: "700",
                fontVariant: ["tabular-nums"],
              }}
            >
              {data.openGrievanceCount}
            </Text>
          </View>
        </View>

        <Text style={{ color: muted, marginTop: 16, lineHeight: 21 }}>
          Worker-side scan and admin scheduling are wired on the backend. This app slice exposes
          the student flow first.
        </Text>
      </GlassPanel>
    </Container>
  );
}
