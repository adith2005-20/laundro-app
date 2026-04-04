import { db } from "@laundro/db";
import { user } from "@laundro/db/schema/auth";
import {
  laundryOrder,
  laundrySchedule,
  laundryTag,
  notificationDelivery,
  notificationDevice,
} from "@laundro/db/schema/laundry";
import { env } from "@laundro/env/server";
import { and, desc, eq, gte, inArray, isNotNull, isNull } from "drizzle-orm";

const APP_TIME_ZONE = "Asia/Kolkata";
const EXPO_PUSH_ENDPOINT = "https://exp.host/--/api/v2/push/send";
const PUSH_CHANNEL_ID = "laundry-updates";

type NotificationEventType = "pending_drop" | "washed_ready";

type ExpoPushTicket = {
  status?: "ok" | "error";
  id?: string;
  message?: string;
  details?: {
    error?: string;
  };
};

function getAppDateTimeParts(date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return {
    date: `${value("year")}-${value("month")}-${value("day")}`,
    hour: Number(value("hour") || "0"),
    minute: Number(value("minute") || "0"),
    second: Number(value("second") || "0"),
  };
}

function getRelativeAppDate(days: number) {
  const base = new Date(`${getAppDateTimeParts().date}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

function isExpoPushToken(token: string) {
  return token.startsWith("ExponentPushToken[") || token.startsWith("ExpoPushToken[");
}

async function deactivateTokens(tokens: string[]) {
  if (!tokens.length) {
    return;
  }

  await db
    .update(notificationDevice)
    .set({
      active: false,
      updatedAt: new Date(),
    })
    .where(inArray(notificationDevice.expoPushToken, tokens));
}

async function createQueuedDelivery(input: {
  userId: string;
  eventType: NotificationEventType;
  dedupeKey: string;
  title: string;
  body: string;
  serviceDate?: string;
  orderId?: string;
}) {
  const [queued] = await db
    .insert(notificationDelivery)
    .values({
      id: crypto.randomUUID(),
      userId: input.userId,
      orderId: input.orderId ?? null,
      serviceDate: input.serviceDate ?? null,
      eventType: input.eventType,
      dedupeKey: input.dedupeKey,
      title: input.title,
      body: input.body,
      providerStatus: "queued",
    })
    .onConflictDoNothing()
    .returning({
      id: notificationDelivery.id,
    });

  return queued?.id ?? null;
}

async function finalizeDelivery(input: {
  deliveryId: string;
  providerStatus: string;
  providerTicketId?: string;
  errorMessage?: string;
}) {
  await db
    .update(notificationDelivery)
    .set({
      providerStatus: input.providerStatus,
      providerTicketId: input.providerTicketId ?? null,
      errorMessage: input.errorMessage ?? null,
      sentAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(notificationDelivery.id, input.deliveryId));
}

async function deleteQueuedDelivery(deliveryId: string) {
  await db
    .delete(notificationDelivery)
    .where(eq(notificationDelivery.id, deliveryId));
}

async function sendPushNotificationToUser(input: {
  userId: string;
  eventType: NotificationEventType;
  dedupeKey: string;
  title: string;
  body: string;
  data: Record<string, string>;
  serviceDate?: string;
  orderId?: string;
}) {
  const deviceRows = await db
    .select({
      token: notificationDevice.expoPushToken,
    })
    .from(notificationDevice)
    .where(
      and(
        eq(notificationDevice.userId, input.userId),
        eq(notificationDevice.active, true),
      ),
    );

  const tokens = [...new Set(deviceRows.map((item) => item.token).filter(isExpoPushToken))];
  if (!tokens.length) {
    return { sent: false, reason: "no_active_tokens" as const };
  }

  const deliveryId = await createQueuedDelivery(input);
  if (!deliveryId) {
    return { sent: false, reason: "duplicate" as const };
  }

  try {
    const response = await fetch(EXPO_PUSH_ENDPOINT, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Accept-Encoding": "gzip, deflate",
        "Content-Type": "application/json",
        ...(env.EXPO_ACCESS_TOKEN
          ? { Authorization: `Bearer ${env.EXPO_ACCESS_TOKEN}` }
          : {}),
      },
      body: JSON.stringify(
        tokens.map((token) => ({
          to: token,
          title: input.title,
          body: input.body,
          data: input.data,
          sound: "default",
          priority: "high",
          channelId: PUSH_CHANNEL_ID,
        })),
      ),
    });

    const payload = await response.json().catch(() => null) as { data?: ExpoPushTicket[] } | null;
    const tickets = Array.isArray(payload?.data) ? payload.data : [];
    const invalidTokens = tokens.filter((_, index) => tickets[index]?.details?.error === "DeviceNotRegistered");
    await deactivateTokens(invalidTokens);

    const acceptedTickets = tickets.filter((ticket) => ticket?.status === "ok");
    const acceptedCount = acceptedTickets.length;

    if (!response.ok || acceptedCount === 0) {
      await deleteQueuedDelivery(deliveryId);
      return {
        sent: false,
        reason: "provider_rejected" as const,
      };
    }

    const failedCount = Math.max(tokens.length - acceptedCount, 0);
    await finalizeDelivery({
      deliveryId,
      providerStatus: failedCount ? "partial" : "ok",
      providerTicketId: acceptedTickets[0]?.id,
      errorMessage: failedCount
        ? `${failedCount} token${failedCount === 1 ? "" : "s"} were not accepted by Expo.`
        : undefined,
    });

    return {
      sent: true,
      reason: failedCount ? "partial" as const : "ok" as const,
    };
  } catch (error) {
    await deleteQueuedDelivery(deliveryId);
    return {
      sent: false,
      reason: error instanceof Error ? error.message : "push_send_failed",
    };
  }
}

export async function registerPushTokenForUser(input: {
  userId: string;
  token: string;
}) {
  const now = new Date();

  const [existingDevice] = await db
    .select({
      id: notificationDevice.id,
    })
    .from(notificationDevice)
    .where(eq(notificationDevice.expoPushToken, input.token))
    .limit(1);

  if (existingDevice) {
    const [updated] = await db
      .update(notificationDevice)
      .set({
        userId: input.userId,
        active: true,
        lastRegisteredAt: now,
        updatedAt: now,
      })
      .where(eq(notificationDevice.id, existingDevice.id))
      .returning({
        id: notificationDevice.id,
        token: notificationDevice.expoPushToken,
        active: notificationDevice.active,
      });

    return updated;
  }

  const [created] = await db
    .insert(notificationDevice)
    .values({
      id: crypto.randomUUID(),
      userId: input.userId,
      expoPushToken: input.token,
      active: true,
      lastRegisteredAt: now,
    })
    .returning({
      id: notificationDevice.id,
      token: notificationDevice.expoPushToken,
      active: notificationDevice.active,
    });

  return created;
}

export async function unregisterPushTokenForUser(input: {
  userId: string;
  token: string;
}) {
  const disabled = await db
    .update(notificationDevice)
    .set({
      active: false,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(notificationDevice.userId, input.userId),
        eq(notificationDevice.expoPushToken, input.token),
      ),
    )
    .returning({
      id: notificationDevice.id,
    });

  return {
    disabledCount: disabled.length,
  };
}

export async function sendLaundryWashedNotification(input: {
  userId: string;
  orderId: string;
  tagCode?: string | null;
  rackLabel?: string | null;
}) {
  const destination = input.rackLabel ? ` on rack ${input.rackLabel}` : "";
  return sendPushNotificationToUser({
    userId: input.userId,
    eventType: "washed_ready",
    dedupeKey: `washed:${input.orderId}`,
    orderId: input.orderId,
    title: "Laundry ready to collect",
    body: `${input.tagCode ?? "Your laundry bag"} is washed and ready for collection${destination}.`,
    data: {
      href: "/(drawer)/(tabs)",
      type: "washed_ready",
      orderId: input.orderId,
    },
  });
}

async function sendPendingDropReminders() {
  const now = getAppDateTimeParts();
  if (now.hour < 13) {
    return { sent: 0, skipped: 0 };
  }

  const scheduledStudents = await db
    .select({
      userId: user.id,
      studentName: user.name,
      serviceDate: laundrySchedule.serviceDate,
    })
    .from(user)
    .innerJoin(
      laundrySchedule,
      and(
        eq(laundrySchedule.serviceDate, now.date),
        eq(laundrySchedule.block, user.block),
        eq(laundrySchedule.roomNumber, user.roomNumber),
      ),
    )
    .where(eq(user.role, "student"));

  const userIds = [...new Set(scheduledStudents.map((item) => item.userId))];
  if (!userIds.length) {
    return { sent: 0, skipped: 0 };
  }

  const orders = await db
    .select({
      userId: laundryOrder.userId,
      status: laundryOrder.status,
    })
    .from(laundryOrder)
    .where(
      and(
        eq(laundryOrder.serviceDate, now.date),
        inArray(laundryOrder.userId, userIds),
      ),
    );

  const ordersByUserId = new Map(orders.map((item) => [item.userId, item.status]));
  let sent = 0;
  let skipped = 0;

  for (const student of scheduledStudents) {
    const status = ordersByUserId.get(student.userId);
    if (status && status !== "scheduled") {
      skipped += 1;
      continue;
    }

    const result = await sendPushNotificationToUser({
      userId: student.userId,
      eventType: "pending_drop",
      dedupeKey: `pending:${student.userId}:${student.serviceDate}`,
      serviceDate: student.serviceDate,
      title: "Laundry is still pending today",
      body: "It is 1 PM and your bag still has not been submitted. Head to the dhobi desk if you still want today’s cycle.",
      data: {
        href: "/(drawer)/(tabs)",
        type: "pending_drop",
        serviceDate: student.serviceDate,
      },
    });

    if (result.sent) {
      sent += 1;
    } else {
      skipped += 1;
    }
  }

  return { sent, skipped };
}

async function sendWashedReadyBackfill() {
  const cutoffDate = getRelativeAppDate(-7);
  const washedOrders = await db
    .select({
      orderId: laundryOrder.id,
      userId: laundryOrder.userId,
      serviceDate: laundryOrder.serviceDate,
      tagCode: laundryTag.code,
    })
    .from(laundryOrder)
    .leftJoin(laundryTag, eq(laundryOrder.tagId, laundryTag.id))
    .where(
      and(
        eq(laundryOrder.status, "washed"),
        isNotNull(laundryOrder.rackId),
        isNull(laundryOrder.collectedAt),
        gte(laundryOrder.serviceDate, cutoffDate),
      ),
    )
    .orderBy(desc(laundryOrder.serviceDate));

  let sent = 0;
  let skipped = 0;

  for (const order of washedOrders) {
    const result = await sendLaundryWashedNotification({
      userId: order.userId,
      orderId: order.orderId,
      tagCode: order.tagCode,
    });

    if (result.sent) {
      sent += 1;
    } else {
      skipped += 1;
    }
  }

  return { sent, skipped };
}

export async function runNotificationSweep() {
  const pendingDrop = await sendPendingDropReminders();
  const washedReady = await sendWashedReadyBackfill();

  return {
    pendingDrop,
    washedReady,
  };
}

export function validateExpoPushToken(token: string) {
  return isExpoPushToken(token);
}
