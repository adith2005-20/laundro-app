import { db } from "@laundro/db";
import { USER_ROLES } from "@laundro/db/roles";
import { user } from "@laundro/db/schema/auth";
import {
  forumPost,
  forumReply,
  grievance,
  laundryOrder,
  laundryOpenSlot,
  laundryOpenSlotBooking,
  laundryProxy,
  laundryRack,
  laundrySchedule,
  laundryTag,
} from "@laundro/db/schema/laundry";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gte, inArray, isNotNull, lt, lte, or, sql } from "drizzle-orm";
import { z } from "zod";

import {
  adminProcedure,
  protectedProcedure,
  publicProcedure,
  router,
  studentProcedure,
  workerProcedure,
} from "../index";
import {
  registerPushTokenForUser,
  sendLaundryWashedNotification,
  unregisterPushTokenForUser,
  validateExpoPushToken,
} from "../notifications";

const grievanceCategorySchema = z.enum(["general", "missing_clothes"]);
const grievanceStatusSchema = z.enum(["open", "in_progress", "resolved"]);
const workerScanModeSchema = z.enum(["submission", "washing"]);

const laundryOrderWithRackSelect = {
  id: laundryOrder.id,
  serviceDate: laundryOrder.serviceDate,
  clothesCount: laundryOrder.clothesCount,
  note: laundryOrder.note,
  source: laundryOrder.source,
  status: laundryOrder.status,
  submittedAt: laundryOrder.submittedAt,
  washedAt: laundryOrder.washedAt,
  rackPlacedAt: laundryOrder.rackPlacedAt,
  collectedAt: laundryOrder.collectedAt,
  rackId: laundryRack.id,
  rackName: laundryRack.name,
  rackBlock: laundryRack.block,
  rackQrCode: laundryRack.qrCode,
};

function getTodayDate() {
  return new Date().toISOString().slice(0, 10);
}

function getMonthRange(month?: string) {
  const base = month ? new Date(`${month}-01T00:00:00.000Z`) : new Date();
  const year = base.getUTCFullYear();
  const monthIndex = base.getUTCMonth();

  const start = new Date(Date.UTC(year, monthIndex, 1));
  const end = new Date(Date.UTC(year, monthIndex + 1, 0));

  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

function getUtcDayStart(date = new Date()) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function getUtcWeekStart(date = new Date()) {
  const dayStart = getUtcDayStart(date);
  const dayOfWeek = dayStart.getUTCDay();
  const diff = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  dayStart.setUTCDate(dayStart.getUTCDate() + diff);
  return dayStart;
}

function normalizeRackBlock(value: string) {
  return value.trim().toUpperCase();
}

function normalizeRackName(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function buildRackQrCode(block: string, name: string) {
  const normalizedBlock = normalizeRackBlock(block);
  const normalizedName = normalizeRackName(name)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (!normalizedName) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Rack name must include letters or numbers",
    });
  }

  return `RACK:${normalizedBlock}:${normalizedName}`;
}

function formatRackLabel(rack: {
  block?: string | null;
  name?: string | null;
  rackBlock?: string | null;
  rackName?: string | null;
}) {
  const block = rack.block ?? rack.rackBlock;
  const name = rack.name ?? rack.rackName;

  if (!name) {
    return "Rack pending";
  }

  if (!block) {
    return name;
  }

  return `${block}-${name}`;
}

async function getUserProfile(userId: string) {
  const [profile] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      registrationNumber: user.registrationNumber,
      block: user.block,
      roomNumber: user.roomNumber,
    })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);

  if (!profile) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "User profile not found",
    });
  }

  return profile;
}

async function getAssignedTagForUser(userId: string) {
  const [tag] = await db
    .select({
      id: laundryTag.id,
      code: laundryTag.code,
      academicYear: laundryTag.academicYear,
      status: laundryTag.status,
      assignedAt: laundryTag.assignedAt,
    })
    .from(laundryTag)
    .where(and(eq(laundryTag.assignedUserId, userId), eq(laundryTag.status, "assigned")))
    .orderBy(desc(laundryTag.assignedAt))
    .limit(1);

  return tag ?? null;
}

async function getNextScheduleForUser(profile: Awaited<ReturnType<typeof getUserProfile>>) {
  if (!profile.block || !profile.roomNumber) {
    return null;
  }

  const [schedule] = await db
    .select({
      id: laundrySchedule.id,
      academicYear: laundrySchedule.academicYear,
      serviceDate: laundrySchedule.serviceDate,
      block: laundrySchedule.block,
      roomNumber: laundrySchedule.roomNumber,
    })
    .from(laundrySchedule)
    .where(
      and(
        eq(laundrySchedule.block, profile.block),
        eq(laundrySchedule.roomNumber, profile.roomNumber),
        gte(laundrySchedule.serviceDate, getTodayDate()),
      ),
    )
    .orderBy(asc(laundrySchedule.serviceDate))
    .limit(1);

  return schedule ?? null;
}

async function getLatestOrderForUser(userId: string) {
  const [activeOrder] = await db
    .select(laundryOrderWithRackSelect)
    .from(laundryOrder)
    .leftJoin(laundryRack, eq(laundryOrder.rackId, laundryRack.id))
    .where(
      and(
        eq(laundryOrder.userId, userId),
        inArray(laundryOrder.status, ["submitted", "washed"]),
      ),
    )
    .orderBy(desc(laundryOrder.serviceDate))
    .limit(1);

  if (activeOrder) {
    return activeOrder;
  }

  const [scheduledOrder] = await db
    .select(laundryOrderWithRackSelect)
    .from(laundryOrder)
    .leftJoin(laundryRack, eq(laundryOrder.rackId, laundryRack.id))
    .where(and(eq(laundryOrder.userId, userId), eq(laundryOrder.status, "scheduled")))
    .orderBy(desc(laundryOrder.serviceDate))
    .limit(1);

  if (scheduledOrder) {
    return scheduledOrder;
  }

  const [latestOrder] = await db
    .select(laundryOrderWithRackSelect)
    .from(laundryOrder)
    .leftJoin(laundryRack, eq(laundryOrder.rackId, laundryRack.id))
    .where(eq(laundryOrder.userId, userId))
    .orderBy(desc(laundryOrder.serviceDate))
    .limit(1);

  return latestOrder ?? null;
}

async function getAssignedTagRecordByCode(tagCode: string) {
  const [tagRecord] = await db
    .select({
      id: laundryTag.id,
      code: laundryTag.code,
      status: laundryTag.status,
      assignedUserId: laundryTag.assignedUserId,
    })
    .from(laundryTag)
    .where(eq(laundryTag.code, tagCode))
    .limit(1);

  if (!tagRecord?.assignedUserId || tagRecord.status !== "assigned") {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "This tag is not assigned to any student",
    });
  }

  return {
    ...tagRecord,
    assignedUserId: tagRecord.assignedUserId,
  };
}

async function getLatestProcessingOrderForUser(userId: string) {
  const [order] = await db
    .select(laundryOrderWithRackSelect)
    .from(laundryOrder)
    .leftJoin(laundryRack, eq(laundryOrder.rackId, laundryRack.id))
    .where(
      and(
        eq(laundryOrder.userId, userId),
        inArray(laundryOrder.status, ["submitted", "washed"]),
      ),
    )
    .orderBy(desc(laundryOrder.serviceDate), desc(laundryOrder.updatedAt))
    .limit(1);

  return order ?? null;
}

async function getActiveOpenSlotBookingForUser(userId: string) {
  const [booking] = await db
    .select({
      id: laundryOpenSlotBooking.id,
      slotId: laundryOpenSlotBooking.slotId,
      serviceDate: laundryOpenSlotBooking.serviceDate,
      status: laundryOpenSlotBooking.status,
      academicYear: laundryOpenSlot.academicYear,
      capacity: laundryOpenSlot.capacity,
    })
    .from(laundryOpenSlotBooking)
    .innerJoin(laundryOpenSlot, eq(laundryOpenSlotBooking.slotId, laundryOpenSlot.id))
    .where(
      and(
        eq(laundryOpenSlotBooking.userId, userId),
        eq(laundryOpenSlotBooking.status, "booked"),
        gte(laundryOpenSlotBooking.serviceDate, getTodayDate()),
      ),
    )
    .orderBy(asc(laundryOpenSlotBooking.serviceDate))
    .limit(1);

  return booking ?? null;
}

async function getLaundryAccessForDate(
  profile: Awaited<ReturnType<typeof getUserProfile>>,
  userId: string,
  serviceDate: string,
) {
  let regularSchedule: {
    id: string;
    serviceDate: string;
    academicYear: string;
  } | null = null;

  if (profile.block && profile.roomNumber) {
    const [todaySchedule] = await db
      .select({
        id: laundrySchedule.id,
        serviceDate: laundrySchedule.serviceDate,
        academicYear: laundrySchedule.academicYear,
      })
      .from(laundrySchedule)
      .where(
        and(
          eq(laundrySchedule.serviceDate, serviceDate),
          eq(laundrySchedule.block, profile.block),
          eq(laundrySchedule.roomNumber, profile.roomNumber),
        ),
      )
      .limit(1);

    regularSchedule = todaySchedule ?? null;
  }

  if (regularSchedule) {
    return {
      source: "scheduled" as const,
      serviceDate: regularSchedule.serviceDate,
      academicYear: regularSchedule.academicYear,
      regularScheduleId: regularSchedule.id,
      openSlotBookingId: null,
    };
  }

  const [openBooking] = await db
    .select({
      id: laundryOpenSlotBooking.id,
      slotId: laundryOpenSlotBooking.slotId,
      serviceDate: laundryOpenSlotBooking.serviceDate,
      status: laundryOpenSlotBooking.status,
      academicYear: laundryOpenSlot.academicYear,
    })
    .from(laundryOpenSlotBooking)
    .innerJoin(laundryOpenSlot, eq(laundryOpenSlotBooking.slotId, laundryOpenSlot.id))
    .where(
      and(
        eq(laundryOpenSlotBooking.userId, userId),
        eq(laundryOpenSlotBooking.serviceDate, serviceDate),
        inArray(laundryOpenSlotBooking.status, ["booked", "used"]),
      ),
    )
    .limit(1);

  if (!openBooking) {
    return null;
  }

  return {
    source: "open_slot" as const,
    serviceDate: openBooking.serviceDate,
    academicYear: openBooking.academicYear,
    regularScheduleId: null,
    openSlotBookingId: openBooking.id,
  };
}

async function getNextLaundryTargetForUser(
  profile: Awaited<ReturnType<typeof getUserProfile>>,
  userId: string,
) {
  const openSlotBooking = await getActiveOpenSlotBookingForUser(userId);
  if (openSlotBooking) {
    return {
      serviceDate: openSlotBooking.serviceDate,
      source: "open_slot" as const,
      openSlotBookingId: openSlotBooking.id,
      academicYear: openSlotBooking.academicYear,
    };
  }

  const nextSchedule = await getNextScheduleForUser(profile);
  if (!nextSchedule) {
    return null;
  }

  return {
    serviceDate: nextSchedule.serviceDate,
    source: "scheduled" as const,
    openSlotBookingId: null,
    academicYear: nextSchedule.academicYear,
  };
}

function getScheduleCopy(serviceDate: string | null) {
  if (!serviceDate) {
    return {
      headline: "Schedule not set yet",
      subheadline: "Your block admin needs to publish the monthly laundry calendar.",
    };
  }

  const today = getTodayDate();
  const millisDiff = new Date(`${serviceDate}T00:00:00.000Z`).getTime()
    - new Date(`${today}T00:00:00.000Z`).getTime();
  const dayDiff = Math.round(millisDiff / (1000 * 60 * 60 * 24));

  if (dayDiff <= 0) {
    return {
      headline: "Laundry is today",
      subheadline: "Pack your bag and head to the dhobi counter when ready.",
    };
  }

  if (dayDiff === 1) {
    return {
      headline: "Laundry is tomorrow",
      subheadline: "Keep your bag ready so submission is quick.",
    };
  }

  return {
    headline: `Your laundry is in ${dayDiff} days`,
    subheadline: "Use the counter below to track how many clothes are going in.",
  };
}

function getStudentStatusCard({
  nextSchedule,
  latestOrder,
  openSlotBooking,
}: {
  nextSchedule: Awaited<ReturnType<typeof getNextScheduleForUser>>;
  latestOrder: Awaited<ReturnType<typeof getLatestOrderForUser>>;
  openSlotBooking: Awaited<ReturnType<typeof getActiveOpenSlotBookingForUser>>;
}) {
  if (latestOrder?.status === "submitted") {
    if (latestOrder.washedAt && !latestOrder.rackId) {
      return {
        headline: "Laundry is washed",
        subheadline: "The worker is placing it on a rack before collection opens.",
        status: "submitted" as const,
      };
    }

    return {
      headline: "Laundry submitted",
      subheadline: "Your bag is with the dhobi. The next scan will mark it washed.",
      status: latestOrder.status,
    };
  }

  if (latestOrder?.status === "washed") {
    const rackLabel = latestOrder.rackId ? formatRackLabel(latestOrder) : null;

    return {
      headline: rackLabel ? "Laundry is ready" : "Laundry is washed",
      subheadline: rackLabel
        ? `Your clothes are ready on rack ${rackLabel}. Scan the tag once at collection.`
        : "Your clothes are washed. The worker is placing them on a rack now.",
      status: rackLabel ? latestOrder.status : ("submitted" as const),
    };
  }

  if (openSlotBooking) {
    const isToday = openSlotBooking.serviceDate === getTodayDate();
    return {
      headline: isToday ? "Open bag booked for today" : "Open bag booked",
      subheadline: isToday
        ? "Your catch-up slot is reserved. Head to the dhobi and get the tag scanned."
        : `Your extra slot is reserved for ${openSlotBooking.serviceDate}.`,
      status: latestOrder?.status ?? "scheduled",
    };
  }

  const scheduleCopy = getScheduleCopy(nextSchedule?.serviceDate ?? null);

  return {
    ...scheduleCopy,
    status: latestOrder?.status ?? "scheduled",
  };
}

export const appRouter = router({
  healthCheck: publicProcedure.query(() => {
    return "OK";
  }),
  me: protectedProcedure.query(({ ctx }) => {
    return {
      user: ctx.session.user,
    };
  }),
  privateData: protectedProcedure.query(({ ctx }) => {
    return {
      message: "This is private",
      user: ctx.session.user,
    };
  }),
  registerPushToken: protectedProcedure
    .input(
      z.object({
        token: z
          .string()
          .trim()
          .min(1)
          .refine((value) => validateExpoPushToken(value), {
            message: "Invalid Expo push token",
          }),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const device = await registerPushTokenForUser({
        userId: ctx.session.user.id,
        token: input.token,
      });

      return {
        device,
      };
    }),
  unregisterPushToken: protectedProcedure
    .input(
      z.object({
        token: z
          .string()
          .trim()
          .min(1)
          .refine((value) => validateExpoPushToken(value), {
            message: "Invalid Expo push token",
          }),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return unregisterPushTokenForUser({
        userId: ctx.session.user.id,
        token: input.token,
      });
    }),
  studentDashboard: studentProcedure.query(({ ctx }) => {
    return {
      message: "Student access granted",
      role: ctx.session.user.role,
    };
  }),
  workerDashboard: workerProcedure.query(({ ctx }) => {
    return {
      message: "Worker access granted",
      role: ctx.session.user.role,
    };
  }),
  workerBoard: workerProcedure.query(async () => {
    const today = getTodayDate();

    const [scheduledQueue, openSlotQueue] = await Promise.all([
      db
        .select({
          studentId: user.id,
          studentName: user.name,
          registrationNumber: user.registrationNumber,
          block: laundrySchedule.block,
          roomNumber: laundrySchedule.roomNumber,
          serviceDate: laundrySchedule.serviceDate,
          tagCode: laundryTag.code,
          orderId: laundryOrder.id,
          orderStatus: laundryOrder.status,
          clothesCount: laundryOrder.clothesCount,
          submittedAt: laundryOrder.submittedAt,
          washedAt: laundryOrder.washedAt,
          rackId: laundryOrder.rackId,
          rackPlacedAt: laundryOrder.rackPlacedAt,
          collectedAt: laundryOrder.collectedAt,
          rackName: laundryRack.name,
          rackBlock: laundryRack.block,
          rackQrCode: laundryRack.qrCode,
        })
        .from(laundrySchedule)
        .innerJoin(
          user,
          and(
            eq(user.block, laundrySchedule.block),
            eq(user.roomNumber, laundrySchedule.roomNumber),
            eq(user.role, "student"),
          ),
        )
        .leftJoin(
          laundryOrder,
          and(
            eq(laundryOrder.userId, user.id),
            eq(laundryOrder.serviceDate, laundrySchedule.serviceDate),
          ),
        )
        .leftJoin(
          laundryTag,
          and(eq(laundryTag.assignedUserId, user.id), eq(laundryTag.status, "assigned")),
        )
        .leftJoin(laundryRack, eq(laundryOrder.rackId, laundryRack.id))
        .where(eq(laundrySchedule.serviceDate, today))
        .orderBy(asc(laundrySchedule.block), asc(laundrySchedule.roomNumber), asc(user.name)),
      db
        .select({
          studentId: user.id,
          studentName: user.name,
          registrationNumber: user.registrationNumber,
          block: user.block,
          roomNumber: user.roomNumber,
          serviceDate: laundryOpenSlotBooking.serviceDate,
          tagCode: laundryTag.code,
          orderId: laundryOrder.id,
          orderStatus: laundryOrder.status,
          clothesCount: laundryOrder.clothesCount,
          submittedAt: laundryOrder.submittedAt,
          washedAt: laundryOrder.washedAt,
          rackId: laundryOrder.rackId,
          rackPlacedAt: laundryOrder.rackPlacedAt,
          collectedAt: laundryOrder.collectedAt,
          rackName: laundryRack.name,
          rackBlock: laundryRack.block,
          rackQrCode: laundryRack.qrCode,
        })
        .from(laundryOpenSlotBooking)
        .innerJoin(user, eq(laundryOpenSlotBooking.userId, user.id))
        .innerJoin(laundryOpenSlot, eq(laundryOpenSlotBooking.slotId, laundryOpenSlot.id))
        .leftJoin(
          laundryOrder,
          and(
            eq(laundryOrder.userId, user.id),
            eq(laundryOrder.serviceDate, laundryOpenSlotBooking.serviceDate),
          ),
        )
        .leftJoin(
          laundryTag,
          and(eq(laundryTag.assignedUserId, user.id), eq(laundryTag.status, "assigned")),
        )
        .leftJoin(laundryRack, eq(laundryOrder.rackId, laundryRack.id))
        .where(
          and(
            eq(laundryOpenSlotBooking.serviceDate, today),
            inArray(laundryOpenSlotBooking.status, ["booked", "used"]),
          ),
        )
        .orderBy(asc(user.name)),
    ]);

    const queue: Array<{
      studentId: string;
      studentName: string;
      registrationNumber: string | null;
      block: string | null;
      roomNumber: string | null;
      serviceDate: string;
      tagCode: string | null;
      orderId: string | null;
      orderStatus: "scheduled" | "submitted" | "washed" | "collected";
      clothesCount: number;
      submittedAt: Date | null;
      washedAt: Date | null;
      rackId: string | null;
      rackPlacedAt: Date | null;
      collectedAt: Date | null;
      rackName: string | null;
      rackBlock: string | null;
      rackQrCode: string | null;
      accessType: "scheduled" | "open_slot";
      serviceLabel: string;
    }> = [
      ...scheduledQueue.map((entry) => ({
        ...entry,
        orderStatus: entry.orderStatus ?? "scheduled",
        clothesCount: entry.clothesCount ?? 0,
        accessType: "scheduled" as const,
        serviceLabel: `${entry.block} Block · Room ${entry.roomNumber}`,
      })),
      ...openSlotQueue.map((entry) => ({
        ...entry,
        orderStatus: entry.orderStatus ?? "scheduled",
        clothesCount: entry.clothesCount ?? 0,
        accessType: "open_slot" as const,
        serviceLabel: `Open bag · ${entry.block && entry.roomNumber ? `${entry.block} Block · Room ${entry.roomNumber}` : entry.registrationNumber ?? "No room mapped"}`,
      })),
    ];

    const recentActivity = await db
      .select({
        orderId: laundryOrder.id,
        studentName: user.name,
        registrationNumber: user.registrationNumber,
        tagCode: laundryTag.code,
        status: laundryOrder.status,
        clothesCount: laundryOrder.clothesCount,
        serviceDate: laundryOrder.serviceDate,
        submittedAt: laundryOrder.submittedAt,
        washedAt: laundryOrder.washedAt,
        rackPlacedAt: laundryOrder.rackPlacedAt,
        collectedAt: laundryOrder.collectedAt,
        updatedAt: laundryOrder.updatedAt,
        rackName: laundryRack.name,
        rackBlock: laundryRack.block,
        rackQrCode: laundryRack.qrCode,
      })
      .from(laundryOrder)
      .innerJoin(user, eq(laundryOrder.userId, user.id))
      .leftJoin(laundryTag, eq(laundryOrder.tagId, laundryTag.id))
      .leftJoin(laundryRack, eq(laundryOrder.rackId, laundryRack.id))
      .where(
        and(
          eq(laundryOrder.serviceDate, today),
          or(
            eq(laundryOrder.status, "submitted"),
            eq(laundryOrder.status, "washed"),
            eq(laundryOrder.status, "collected"),
          ),
        ),
      )
      .orderBy(desc(laundryOrder.updatedAt))
      .limit(12);

    return {
      today,
      queue,
      recentActivity,
    };
  }),
  adminDashboard: adminProcedure.query(({ ctx }) => {
    return {
      message: "Admin access granted",
      role: ctx.session.user.role,
    };
  }),
  adminListUsers: adminProcedure.query(async () => {
    return db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        registrationNumber: user.registrationNumber,
        block: user.block,
        roomNumber: user.roomNumber,
        createdAt: user.createdAt,
      })
      .from(user)
      .orderBy(asc(user.createdAt));
  }),
  adminUpdateUserRole: adminProcedure
    .input(
      z.object({
        userId: z.string().min(1),
        role: z.enum(USER_ROLES),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (input.userId === ctx.session.user.id && input.role !== "admin") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Admins cannot remove their own admin role",
        });
      }

      const [updatedUser] = await db
        .update(user)
        .set({
          role: input.role,
          updatedAt: new Date(),
        })
        .where(eq(user.id, input.userId))
        .returning({
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        });

      if (!updatedUser) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "User not found",
        });
      }

      return updatedUser;
    }),
  adminAssignTagToStudent: adminProcedure
    .input(
      z.object({
        tagCode: z.string().trim().min(1),
        registrationNumber: z.string().trim().min(1),
        academicYear: z.string().trim().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [student] = await db
        .select({
          id: user.id,
          name: user.name,
          registrationNumber: user.registrationNumber,
          role: user.role,
        })
        .from(user)
        .where(eq(user.registrationNumber, input.registrationNumber))
        .limit(1);

      if (!student) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Student not found for the given registration number",
        });
      }

      if (student.role !== "student") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Tags can only be assigned to student accounts",
        });
      }

      const now = new Date();
      const [existingTag] = await db
        .select({
          id: laundryTag.id,
          code: laundryTag.code,
          status: laundryTag.status,
          assignedUserId: laundryTag.assignedUserId,
          academicYear: laundryTag.academicYear,
        })
        .from(laundryTag)
        .where(eq(laundryTag.code, input.tagCode))
        .limit(1);

      if (
        existingTag?.status === "assigned" &&
        existingTag.assignedUserId &&
        existingTag.assignedUserId !== student.id
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This tag is already mapped to another student",
        });
      }

      const [currentStudentTag] = await db
        .select({
          id: laundryTag.id,
          code: laundryTag.code,
        })
        .from(laundryTag)
        .where(
          and(
            eq(laundryTag.assignedUserId, student.id),
            eq(laundryTag.academicYear, input.academicYear),
            eq(laundryTag.status, "assigned"),
          ),
        )
        .orderBy(desc(laundryTag.assignedAt))
        .limit(1);

      const demotePreviousTagQuery =
        currentStudentTag && currentStudentTag.id !== existingTag?.id
          ? db
              .update(laundryTag)
              .set({
                status: "lost",
                assignedByUserId: ctx.session.user.id,
                updatedAt: now,
              })
              .where(eq(laundryTag.id, currentStudentTag.id))
          : null;

      const assignExistingTagQuery = existingTag
        ? db
            .update(laundryTag)
            .set({
              status: "assigned",
              academicYear: input.academicYear,
              assignedUserId: student.id,
              assignedByUserId: ctx.session.user.id,
              assignedAt: now,
              updatedAt: now,
            })
            .where(eq(laundryTag.id, existingTag.id))
            .returning({
              id: laundryTag.id,
              code: laundryTag.code,
              academicYear: laundryTag.academicYear,
              assignedUserId: laundryTag.assignedUserId,
            })
        : null;

      const createTagQuery = db
        .insert(laundryTag)
        .values({
          id: crypto.randomUUID(),
          code: input.tagCode,
          status: "assigned",
          academicYear: input.academicYear,
          assignedUserId: student.id,
          assignedByUserId: ctx.session.user.id,
          assignedAt: now,
        })
        .returning({
          id: laundryTag.id,
          code: laundryTag.code,
          academicYear: laundryTag.academicYear,
          assignedUserId: laundryTag.assignedUserId,
        });

      let assignedTag;
      if (demotePreviousTagQuery && assignExistingTagQuery) {
        const [, updatedTags] = await db.batch([demotePreviousTagQuery, assignExistingTagQuery]);
        assignedTag = updatedTags[0] ?? null;
      } else if (demotePreviousTagQuery) {
        const [, createdTags] = await db.batch([demotePreviousTagQuery, createTagQuery]);
        assignedTag = createdTags[0] ?? null;
      } else if (assignExistingTagQuery) {
        const [updatedTags] = await db.batch([assignExistingTagQuery]);
        assignedTag = updatedTags[0] ?? null;
      } else {
        const [createdTags] = await db.batch([createTagQuery]);
        assignedTag = createdTags[0] ?? null;
      }

      return {
        tag: assignedTag,
        student,
        replacedTagCode:
          currentStudentTag && currentStudentTag.id !== assignedTag?.id ? currentStudentTag.code : null,
      };
    }),
  adminTagInventory: adminProcedure
    .input(
      z
        .object({
          academicYear: z.string().trim().min(1).optional(),
        })
        .optional(),
    )
    .query(async ({ input }) => {
      const academicYearFilter = input?.academicYear
        ? eq(laundryTag.academicYear, input.academicYear)
        : undefined;
      const tags = await db
        .select({
          id: laundryTag.id,
          code: laundryTag.code,
          status: laundryTag.status,
          academicYear: laundryTag.academicYear,
          assignedAt: laundryTag.assignedAt,
          assignedUserId: laundryTag.assignedUserId,
          assignedStudentName: user.name,
          registrationNumber: user.registrationNumber,
          block: user.block,
          roomNumber: user.roomNumber,
        })
        .from(laundryTag)
        .leftJoin(user, eq(laundryTag.assignedUserId, user.id))
        .where(academicYearFilter)
        .orderBy(asc(laundryTag.status), desc(laundryTag.createdAt));

      return {
        mappedCount: tags.filter((tag) => tag.status === "assigned").length,
        unmappedCount: tags.filter((tag) => tag.status === "unassigned").length,
        lostCount: tags.filter((tag) => tag.status === "lost").length,
        tags,
      };
    }),
  adminListRacks: adminProcedure.query(async () => {
    return db
      .select({
        id: laundryRack.id,
        name: laundryRack.name,
        block: laundryRack.block,
        qrCode: laundryRack.qrCode,
        createdAt: laundryRack.createdAt,
      })
      .from(laundryRack)
      .orderBy(asc(laundryRack.block), asc(laundryRack.name), desc(laundryRack.createdAt));
  }),
  adminCreateRack: adminProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(60),
        block: z.string().trim().min(1).max(20),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const block = normalizeRackBlock(input.block);
      const name = normalizeRackName(input.name);
      const qrCode = buildRackQrCode(block, name);

      const [existingRack] = await db
        .select({ id: laundryRack.id })
        .from(laundryRack)
        .where(and(eq(laundryRack.block, block), eq(laundryRack.name, name)))
        .limit(1);

      if (existingRack) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "A rack with this name already exists in that block",
        });
      }

      const [createdRack] = await db
        .insert(laundryRack)
        .values({
          id: crypto.randomUUID(),
          name,
          block,
          qrCode,
          createdByUserId: ctx.session.user.id,
        })
        .returning({
          id: laundryRack.id,
          name: laundryRack.name,
          block: laundryRack.block,
          qrCode: laundryRack.qrCode,
          createdAt: laundryRack.createdAt,
        });

      return createdRack;
    }),
  adminCreateMonthlySchedule: adminProcedure
    .input(
      z.object({
        academicYear: z.string().trim().min(1),
        entries: z
          .array(
            z.object({
              serviceDate: z.string().date(),
              block: z.string().trim().min(1),
              roomNumber: z.string().trim().min(1),
            }),
          )
          .min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const values = input.entries.map((entry) => ({
        id: crypto.randomUUID(),
        academicYear: input.academicYear,
        serviceDate: entry.serviceDate,
        block: entry.block,
        roomNumber: entry.roomNumber,
        createdByUserId: ctx.session.user.id,
      }));

      return db
        .insert(laundrySchedule)
        .values(values)
        .onConflictDoNothing()
        .returning({
          id: laundrySchedule.id,
          academicYear: laundrySchedule.academicYear,
          serviceDate: laundrySchedule.serviceDate,
          block: laundrySchedule.block,
          roomNumber: laundrySchedule.roomNumber,
        });
    }),
  adminMonthlySchedule: adminProcedure
    .input(
      z
        .object({
          academicYear: z.string().trim().min(1).optional(),
          month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
        })
        .optional(),
    )
    .query(async ({ input }) => {
      const range = getMonthRange(input?.month);
      const monthFilter = and(
        gte(laundrySchedule.serviceDate, range.start),
        lte(laundrySchedule.serviceDate, range.end),
      );
      const whereClause = input?.academicYear
        ? and(monthFilter, eq(laundrySchedule.academicYear, input.academicYear))
        : monthFilter;

      return db
        .select({
          id: laundrySchedule.id,
          academicYear: laundrySchedule.academicYear,
          serviceDate: laundrySchedule.serviceDate,
          block: laundrySchedule.block,
          roomNumber: laundrySchedule.roomNumber,
          createdAt: laundrySchedule.createdAt,
        })
        .from(laundrySchedule)
        .where(whereClause)
        .orderBy(asc(laundrySchedule.serviceDate), asc(laundrySchedule.block), asc(laundrySchedule.roomNumber));
    }),
  adminSaveMonthlySchedule: adminProcedure
    .input(
      z.object({
        academicYear: z.string().trim().min(1),
        month: z.string().regex(/^\d{4}-\d{2}$/),
        entries: z.array(
          z.object({
            serviceDate: z.string().date(),
            block: z.string().trim().min(1),
            roomNumber: z.string().trim().min(1),
          }),
        ),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const range = getMonthRange(input.month);
      const uniqueEntries = Array.from(
        new Map(
          input.entries.map((entry) => {
            if (!entry.serviceDate.startsWith(input.month)) {
              throw new TRPCError({
                code: "BAD_REQUEST",
                message: "Every schedule entry must belong to the selected month",
              });
            }

            return [
              `${entry.serviceDate}:${entry.block.trim().toUpperCase()}:${entry.roomNumber.trim()}`,
              {
                serviceDate: entry.serviceDate,
                block: entry.block.trim().toUpperCase(),
                roomNumber: entry.roomNumber.trim(),
              },
            ];
          }),
        ).values(),
      );

      const deleteMonthEntriesQuery = db
        .delete(laundrySchedule)
        .where(
          and(
            eq(laundrySchedule.academicYear, input.academicYear),
            gte(laundrySchedule.serviceDate, range.start),
            lte(laundrySchedule.serviceDate, range.end),
          ),
        );

      let entries: Array<{
        id: string;
        academicYear: string;
        serviceDate: string;
        block: string;
        roomNumber: string;
      }> = [];

      if (!uniqueEntries.length) {
        await db.batch([deleteMonthEntriesQuery]);
      } else {
        const [, insertedEntries] = await db.batch([
          deleteMonthEntriesQuery,
          db
            .insert(laundrySchedule)
            .values(
              uniqueEntries.map((entry) => ({
                id: crypto.randomUUID(),
                academicYear: input.academicYear,
                serviceDate: entry.serviceDate,
                block: entry.block,
                roomNumber: entry.roomNumber,
                createdByUserId: ctx.session.user.id,
              })),
            )
            .returning({
              id: laundrySchedule.id,
              academicYear: laundrySchedule.academicYear,
              serviceDate: laundrySchedule.serviceDate,
              block: laundrySchedule.block,
              roomNumber: laundrySchedule.roomNumber,
            }),
        ]);

        entries = insertedEntries;
      }

      return {
        month: input.month,
        entryCount: entries.length,
        entries,
      };
    }),
  adminDashboardStats: adminProcedure
    .input(
      z
        .object({
          month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
        })
        .optional(),
    )
    .query(async ({ input }) => {
      const range = getMonthRange(input?.month);
      const todayStart = getUtcDayStart();
      const tomorrowStart = new Date(todayStart);
      tomorrowStart.setUTCDate(tomorrowStart.getUTCDate() + 1);
      const weekStart = getUtcWeekStart();
      const nextWeekStart = new Date(weekStart);
      nextWeekStart.setUTCDate(nextWeekStart.getUTCDate() + 7);

      const [
        [studentCountResult],
        [assignedTagCountResult],
        [unassignedTagCountResult],
        [lostTagCountResult],
        [todaySubmissionCountResult],
        [weekSubmissionCountResult],
        [openGrievanceCountResult],
        [missingClothesCountResult],
        monthOrders,
        [monthOpenSlotCapacityResult],
        [monthOpenBookingCountResult],
      ] = await Promise.all([
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(user)
          .where(eq(user.role, "student")),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(laundryTag)
          .where(eq(laundryTag.status, "assigned")),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(laundryTag)
          .where(eq(laundryTag.status, "unassigned")),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(laundryTag)
          .where(eq(laundryTag.status, "lost")),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(laundryOrder)
          .where(
            and(
              gte(laundryOrder.submittedAt, todayStart),
              lt(laundryOrder.submittedAt, tomorrowStart),
            ),
          ),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(laundryOrder)
          .where(
            and(
              gte(laundryOrder.submittedAt, weekStart),
              lt(laundryOrder.submittedAt, nextWeekStart),
            ),
          ),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(grievance)
          .where(inArray(grievance.status, ["open", "in_progress"])),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(grievance)
          .where(
            and(
              eq(grievance.category, "missing_clothes"),
              inArray(grievance.status, ["open", "in_progress"]),
            ),
          ),
        db
          .select({
            serviceDate: laundryOrder.serviceDate,
            count: sql<number>`count(*)::int`,
          })
          .from(laundryOrder)
          .where(
            and(
              gte(laundryOrder.serviceDate, range.start),
              lte(laundryOrder.serviceDate, range.end),
            ),
          )
          .groupBy(laundryOrder.serviceDate)
          .orderBy(asc(laundryOrder.serviceDate)),
        db
          .select({
            capacity: sql<number>`coalesce(sum(${laundryOpenSlot.capacity}), 0)::int`,
          })
          .from(laundryOpenSlot)
          .where(
            and(
              gte(laundryOpenSlot.serviceDate, range.start),
              lte(laundryOpenSlot.serviceDate, range.end),
            ),
          ),
        db
          .select({
            count: sql<number>`count(*)::int`,
          })
          .from(laundryOpenSlotBooking)
          .where(
            and(
              gte(laundryOpenSlotBooking.serviceDate, range.start),
              lte(laundryOpenSlotBooking.serviceDate, range.end),
              inArray(laundryOpenSlotBooking.status, ["booked", "used"]),
            ),
          ),
      ]);

      const monthlyActivity: Array<{ serviceDate: string; count: number }> = [];
      const currentDate = new Date(`${range.start}T00:00:00.000Z`);
      const endDate = new Date(`${range.end}T00:00:00.000Z`);

      while (currentDate.getTime() <= endDate.getTime()) {
        const serviceDate = currentDate.toISOString().slice(0, 10);
        const match = monthOrders.find((entry) => entry.serviceDate === serviceDate);
        monthlyActivity.push({
          serviceDate,
          count: match?.count ?? 0,
        });
        currentDate.setUTCDate(currentDate.getUTCDate() + 1);
      }

      return {
        month: input?.month ?? range.start.slice(0, 7),
        totalStudents: studentCountResult?.count ?? 0,
        mappedTags: assignedTagCountResult?.count ?? 0,
        unmappedTags: unassignedTagCountResult?.count ?? 0,
        lostTags: lostTagCountResult?.count ?? 0,
        submissionsToday: todaySubmissionCountResult?.count ?? 0,
        submissionsThisWeek: weekSubmissionCountResult?.count ?? 0,
        openComplaints: openGrievanceCountResult?.count ?? 0,
        missingClothesOpen: missingClothesCountResult?.count ?? 0,
        openSlotCapacity: monthOpenSlotCapacityResult?.capacity ?? 0,
        openSlotBooked: monthOpenBookingCountResult?.count ?? 0,
        monthlyActivity,
      };
    }),
  adminOpenLaundrySlots: adminProcedure
    .input(
      z
        .object({
          academicYear: z.string().trim().min(1).optional(),
          month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
        })
        .optional(),
    )
    .query(async ({ input }) => {
      const range = getMonthRange(input?.month);
      const slots = await db
        .select({
          id: laundryOpenSlot.id,
          academicYear: laundryOpenSlot.academicYear,
          serviceDate: laundryOpenSlot.serviceDate,
          capacity: laundryOpenSlot.capacity,
        })
        .from(laundryOpenSlot)
        .where(
          and(
            input?.academicYear ? eq(laundryOpenSlot.academicYear, input.academicYear) : undefined,
            gte(laundryOpenSlot.serviceDate, range.start),
            lte(laundryOpenSlot.serviceDate, range.end),
          ),
        )
        .orderBy(asc(laundryOpenSlot.serviceDate));

      if (!slots.length) {
        return [];
      }

      const bookingCounts = await db
        .select({
          slotId: laundryOpenSlotBooking.slotId,
          activeCount: sql<number>`count(*)::int`,
          usedCount: sql<number>`count(*) filter (where ${laundryOpenSlotBooking.status} = 'used')::int`,
        })
        .from(laundryOpenSlotBooking)
        .where(
          and(
            inArray(laundryOpenSlotBooking.slotId, slots.map((slot) => slot.id)),
            inArray(laundryOpenSlotBooking.status, ["booked", "used"]),
          ),
        )
        .groupBy(laundryOpenSlotBooking.slotId);

      return slots.map((slot) => {
        const counts = bookingCounts.find((entry) => entry.slotId === slot.id);
        const bookedCount = counts?.activeCount ?? 0;
        return {
          ...slot,
          bookedCount,
          usedCount: counts?.usedCount ?? 0,
          availableCount: Math.max(0, slot.capacity - bookedCount),
        };
      });
    }),
  adminUpsertOpenLaundrySlot: adminProcedure
    .input(
      z.object({
        academicYear: z.string().trim().min(1),
        serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        capacity: z.number().int().min(0).max(250),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (input.serviceDate < getTodayDate()) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Open-slot capacity can only be configured for today or future dates",
        });
      }

      const [existingSlot] = await db
        .select({
          id: laundryOpenSlot.id,
          capacity: laundryOpenSlot.capacity,
        })
        .from(laundryOpenSlot)
        .where(
          and(
            eq(laundryOpenSlot.academicYear, input.academicYear),
            eq(laundryOpenSlot.serviceDate, input.serviceDate),
          ),
        )
        .limit(1);

      const activeBookings = existingSlot
        ? await db
            .select({ count: sql<number>`count(*)::int` })
            .from(laundryOpenSlotBooking)
            .where(
              and(
                eq(laundryOpenSlotBooking.slotId, existingSlot.id),
                inArray(laundryOpenSlotBooking.status, ["booked", "used"]),
              ),
            )
        : [];
      const bookedCount = activeBookings[0]?.count ?? 0;

      if (input.capacity < bookedCount) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Capacity cannot be reduced below ${bookedCount} already booked slot${bookedCount === 1 ? "" : "s"}`,
        });
      }

      const now = new Date();
      const [slot] = existingSlot
        ? await db
            .update(laundryOpenSlot)
            .set({
              capacity: input.capacity,
              updatedAt: now,
            })
            .where(eq(laundryOpenSlot.id, existingSlot.id))
            .returning({
              id: laundryOpenSlot.id,
              academicYear: laundryOpenSlot.academicYear,
              serviceDate: laundryOpenSlot.serviceDate,
              capacity: laundryOpenSlot.capacity,
            })
        : await db
            .insert(laundryOpenSlot)
            .values({
              id: crypto.randomUUID(),
              academicYear: input.academicYear,
              serviceDate: input.serviceDate,
              capacity: input.capacity,
              createdByUserId: ctx.session.user.id,
            })
            .returning({
              id: laundryOpenSlot.id,
              academicYear: laundryOpenSlot.academicYear,
              serviceDate: laundryOpenSlot.serviceDate,
              capacity: laundryOpenSlot.capacity,
            });

      if (!slot) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Could not save open-slot capacity",
        });
      }

      return {
        ...slot,
        bookedCount,
        availableCount: Math.max(0, slot.capacity - bookedCount),
      };
    }),
  adminListGrievances: adminProcedure.query(async () => {
    return db
      .select({
        id: grievance.id,
        category: grievance.category,
        title: grievance.title,
        description: grievance.description,
        status: grievance.status,
        adminNotes: grievance.adminNotes,
        createdAt: grievance.createdAt,
        studentId: user.id,
        studentName: user.name,
        registrationNumber: user.registrationNumber,
        block: user.block,
        roomNumber: user.roomNumber,
      })
      .from(grievance)
      .innerJoin(user, eq(grievance.userId, user.id))
      .orderBy(desc(grievance.createdAt));
  }),
  adminUpdateGrievanceStatus: adminProcedure
    .input(
      z.object({
        grievanceId: z.string().min(1),
        status: grievanceStatusSchema,
        adminNotes: z.string().trim().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const [updated] = await db
        .update(grievance)
        .set({
          status: input.status,
          adminNotes: input.adminNotes,
          resolvedAt: input.status === "resolved" ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(eq(grievance.id, input.grievanceId))
        .returning({
          id: grievance.id,
          status: grievance.status,
          adminNotes: grievance.adminNotes,
          resolvedAt: grievance.resolvedAt,
        });

      if (!updated) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Grievance not found",
        });
      }

      return updated;
    }),
  studentHomeSummary: studentProcedure.query(async ({ ctx }) => {
    const profile = await getUserProfile(ctx.session.user.id);
    const [tag, nextSchedule, latestOrder, openSlotBooking, [proxy], [openGrievanceCount]] = await Promise.all([
      getAssignedTagForUser(ctx.session.user.id),
      getNextScheduleForUser(profile),
      getLatestOrderForUser(ctx.session.user.id),
      getActiveOpenSlotBookingForUser(ctx.session.user.id),
      db
        .select({
          id: laundryProxy.id,
          proxyUserId: laundryProxy.proxyUserId,
          proxyName: user.name,
          proxyRegistrationNumber: user.registrationNumber,
        })
        .from(laundryProxy)
        .innerJoin(user, eq(laundryProxy.proxyUserId, user.id))
        .where(and(eq(laundryProxy.ownerUserId, ctx.session.user.id), eq(laundryProxy.active, true)))
        .orderBy(desc(laundryProxy.updatedAt))
        .limit(1),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(grievance)
        .where(and(eq(grievance.userId, ctx.session.user.id), neResolved(grievance.status))),
    ]);

    return {
      profile,
      tag,
      nextSchedule,
      latestOrder,
      openSlotBooking,
      proxy: proxy ?? null,
      openGrievanceCount: openGrievanceCount?.count ?? 0,
      statusCard: getStudentStatusCard({ nextSchedule, latestOrder, openSlotBooking }),
    };
  }),
  studentMonthlySchedule: studentProcedure
    .input(
      z
        .object({
          month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const profile = await getUserProfile(ctx.session.user.id);

      if (!profile.block || !profile.roomNumber) {
        return [];
      }

      const range = getMonthRange(input?.month);

      return db
        .select({
          id: laundrySchedule.id,
          academicYear: laundrySchedule.academicYear,
          serviceDate: laundrySchedule.serviceDate,
          block: laundrySchedule.block,
          roomNumber: laundrySchedule.roomNumber,
        })
        .from(laundrySchedule)
        .where(
          and(
            eq(laundrySchedule.block, profile.block),
            eq(laundrySchedule.roomNumber, profile.roomNumber),
            gte(laundrySchedule.serviceDate, range.start),
            lte(laundrySchedule.serviceDate, range.end),
          ),
        )
        .orderBy(asc(laundrySchedule.serviceDate));
    }),
  studentSetClothesCount: studentProcedure
    .input(
      z.object({
        clothesCount: z.number().int().min(0).max(100),
        note: z.string().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const profile = await getUserProfile(ctx.session.user.id);
      const nextTarget = await getNextLaundryTargetForUser(profile, ctx.session.user.id);

      if (!nextTarget) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No upcoming laundry slot found for this student",
        });
      }

      const assignedTag = await getAssignedTagForUser(ctx.session.user.id);
      const [existingOrder] = await db
        .select({ id: laundryOrder.id })
        .from(laundryOrder)
        .where(
          and(
            eq(laundryOrder.userId, ctx.session.user.id),
            eq(laundryOrder.serviceDate, nextTarget.serviceDate),
          ),
        )
        .limit(1);

      const noteValue = input.note?.trim() || null;

      const [order] = existingOrder
        ? await db
            .update(laundryOrder)
            .set({
              clothesCount: input.clothesCount,
              note: noteValue,
              source: nextTarget.source,
              updatedAt: new Date(),
            })
            .where(eq(laundryOrder.id, existingOrder.id))
            .returning({
              id: laundryOrder.id,
              serviceDate: laundryOrder.serviceDate,
              clothesCount: laundryOrder.clothesCount,
              note: laundryOrder.note,
              source: laundryOrder.source,
              status: laundryOrder.status,
            })
        : await db
            .insert(laundryOrder)
            .values({
              id: crypto.randomUUID(),
              userId: ctx.session.user.id,
              tagId: assignedTag?.id ?? null,
              serviceDate: nextTarget.serviceDate,
              clothesCount: input.clothesCount,
              note: noteValue,
              source: nextTarget.source,
              status: "scheduled",
            })
            .returning({
              id: laundryOrder.id,
              serviceDate: laundryOrder.serviceDate,
              clothesCount: laundryOrder.clothesCount,
              note: laundryOrder.note,
              source: laundryOrder.source,
              status: laundryOrder.status,
            });

      return order;
    }),
  studentListOpenLaundrySlots: studentProcedure
    .input(
      z
        .object({
          month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const range = getMonthRange(input?.month);
      const slots = await db
        .select({
          id: laundryOpenSlot.id,
          academicYear: laundryOpenSlot.academicYear,
          serviceDate: laundryOpenSlot.serviceDate,
          capacity: laundryOpenSlot.capacity,
        })
        .from(laundryOpenSlot)
        .where(
          and(
            gte(laundryOpenSlot.serviceDate, getTodayDate()),
            gte(laundryOpenSlot.serviceDate, range.start),
            lte(laundryOpenSlot.serviceDate, range.end),
          ),
        )
        .orderBy(asc(laundryOpenSlot.serviceDate));

      if (!slots.length) {
        return [];
      }

      const slotIds = slots.map((slot) => slot.id);
      const [bookingCounts, myBookings] = await Promise.all([
        db
          .select({
            slotId: laundryOpenSlotBooking.slotId,
            activeCount: sql<number>`count(*)::int`,
          })
          .from(laundryOpenSlotBooking)
          .where(
            and(
              inArray(laundryOpenSlotBooking.slotId, slotIds),
              inArray(laundryOpenSlotBooking.status, ["booked", "used"]),
            ),
          )
          .groupBy(laundryOpenSlotBooking.slotId),
        db
          .select({
            slotId: laundryOpenSlotBooking.slotId,
            id: laundryOpenSlotBooking.id,
            status: laundryOpenSlotBooking.status,
          })
          .from(laundryOpenSlotBooking)
          .where(
            and(
              eq(laundryOpenSlotBooking.userId, ctx.session.user.id),
              inArray(laundryOpenSlotBooking.slotId, slotIds),
              inArray(laundryOpenSlotBooking.status, ["booked", "used"]),
            ),
          ),
      ]);

      return slots.map((slot) => {
        const countEntry = bookingCounts.find((entry) => entry.slotId === slot.id);
        const myBooking = myBookings.find((entry) => entry.slotId === slot.id) ?? null;
        const bookedCount = countEntry?.activeCount ?? 0;
        return {
          ...slot,
          bookedCount,
          availableCount: Math.max(0, slot.capacity - bookedCount),
          myBooking,
        };
      });
    }),
  studentBookOpenLaundrySlot: studentProcedure
    .input(
      z.object({
        slotId: z.string().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const profile = await getUserProfile(ctx.session.user.id);
      const assignedTag = await getAssignedTagForUser(ctx.session.user.id);

      if (!assignedTag) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Get your laundry tag assigned before booking an open bag",
        });
      }

      const [slot] = await db
        .select({
          id: laundryOpenSlot.id,
          academicYear: laundryOpenSlot.academicYear,
          serviceDate: laundryOpenSlot.serviceDate,
          capacity: laundryOpenSlot.capacity,
        })
        .from(laundryOpenSlot)
        .where(eq(laundryOpenSlot.id, input.slotId))
        .limit(1);

      if (!slot) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Open laundry slot not found",
        });
      }

      if (slot.serviceDate < getTodayDate()) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This open bag slot is no longer available",
        });
      }

      if (profile.block && profile.roomNumber) {
        const [regularSchedule] = await db
          .select({ id: laundrySchedule.id })
          .from(laundrySchedule)
          .where(
            and(
              eq(laundrySchedule.serviceDate, slot.serviceDate),
              eq(laundrySchedule.block, profile.block),
              eq(laundrySchedule.roomNumber, profile.roomNumber),
            ),
          )
          .limit(1);

        if (regularSchedule) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "You already have a scheduled laundry slot on this date",
          });
        }
      }

      const [existingActiveBooking] = await db
        .select({
          id: laundryOpenSlotBooking.id,
          serviceDate: laundryOpenSlotBooking.serviceDate,
        })
        .from(laundryOpenSlotBooking)
        .where(
          and(
            eq(laundryOpenSlotBooking.userId, ctx.session.user.id),
            eq(laundryOpenSlotBooking.status, "booked"),
            gte(laundryOpenSlotBooking.serviceDate, getTodayDate()),
          ),
        )
        .orderBy(asc(laundryOpenSlotBooking.serviceDate))
        .limit(1);

      if (existingActiveBooking) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `You already have an open bag booked for ${existingActiveBooking.serviceDate}`,
        });
      }

      const [existingOrder] = await db
        .select({ id: laundryOrder.id, status: laundryOrder.status })
        .from(laundryOrder)
        .where(
          and(
            eq(laundryOrder.userId, ctx.session.user.id),
            eq(laundryOrder.serviceDate, slot.serviceDate),
          ),
        )
        .limit(1);

      if (existingOrder && existingOrder.status !== "collected") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "You already have a laundry order for this date",
        });
      }

      const [capacitySnapshot] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(laundryOpenSlotBooking)
        .where(
          and(
            eq(laundryOpenSlotBooking.slotId, slot.id),
            inArray(laundryOpenSlotBooking.status, ["booked", "used"]),
          ),
        );

      const bookedCount = capacitySnapshot?.count ?? 0;
      if (bookedCount >= slot.capacity) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No open bags are available for this date anymore",
        });
      }

      const [booking] = await db
        .insert(laundryOpenSlotBooking)
        .values({
          id: crypto.randomUUID(),
          slotId: slot.id,
          userId: ctx.session.user.id,
          serviceDate: slot.serviceDate,
          status: "booked",
        })
        .returning({
          id: laundryOpenSlotBooking.id,
          slotId: laundryOpenSlotBooking.slotId,
          serviceDate: laundryOpenSlotBooking.serviceDate,
          status: laundryOpenSlotBooking.status,
        });

      return {
        booking,
        slot: {
          ...slot,
          bookedCount: bookedCount + 1,
          availableCount: Math.max(0, slot.capacity - bookedCount - 1),
        },
      };
    }),
  studentSetProxy: studentProcedure
    .input(
      z.object({
        registrationNumber: z.string().trim().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const registrationNumber = input.registrationNumber?.trim().toUpperCase();

      await db
        .update(laundryProxy)
        .set({
          active: false,
          updatedAt: new Date(),
        })
        .where(eq(laundryProxy.ownerUserId, ctx.session.user.id));

      if (!registrationNumber) {
        return { proxy: null };
      }

      const [proxyStudent] = await db
        .select({
          id: user.id,
          name: user.name,
          registrationNumber: user.registrationNumber,
          role: user.role,
        })
        .from(user)
        .where(eq(user.registrationNumber, registrationNumber))
        .limit(1);

      if (!proxyStudent) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Proxy student not found",
        });
      }

      if (proxyStudent.id === ctx.session.user.id) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "You cannot assign yourself as proxy",
        });
      }

      if (proxyStudent.role !== "student") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Only students can be assigned as proxies",
        });
      }

      const [proxy] = await db
        .insert(laundryProxy)
        .values({
          id: crypto.randomUUID(),
          ownerUserId: ctx.session.user.id,
          proxyUserId: proxyStudent.id,
          active: true,
        })
        .returning({
          id: laundryProxy.id,
          ownerUserId: laundryProxy.ownerUserId,
          proxyUserId: laundryProxy.proxyUserId,
          active: laundryProxy.active,
        });

      return {
        proxy: {
          ...proxy,
          proxyName: proxyStudent.name,
          proxyRegistrationNumber: proxyStudent.registrationNumber,
        },
      };
    }),
  studentListGrievances: studentProcedure.query(async ({ ctx }) => {
    return db
      .select({
        id: grievance.id,
        category: grievance.category,
        title: grievance.title,
        description: grievance.description,
        status: grievance.status,
        adminNotes: grievance.adminNotes,
        createdAt: grievance.createdAt,
      })
      .from(grievance)
      .where(eq(grievance.userId, ctx.session.user.id))
      .orderBy(desc(grievance.createdAt));
  }),
  studentCreateGrievance: studentProcedure
    .input(
      z.object({
        category: grievanceCategorySchema,
        title: z.string().trim().min(3),
        description: z.string().trim().min(10),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [created] = await db
        .insert(grievance)
        .values({
          id: crypto.randomUUID(),
          userId: ctx.session.user.id,
          category: input.category,
          title: input.title,
          description: input.description,
        })
        .returning({
          id: grievance.id,
          category: grievance.category,
          title: grievance.title,
          description: grievance.description,
          status: grievance.status,
          createdAt: grievance.createdAt,
        });

      return created;
    }),
  forumList: protectedProcedure.query(async () => {
    const posts = await db
      .select({
        id: forumPost.id,
        title: forumPost.title,
        description: forumPost.description,
        proofImageUrl: forumPost.proofImageUrl,
        createdAt: forumPost.createdAt,
        updatedAt: forumPost.updatedAt,
        author: {
          id: user.id,
          name: user.name,
          role: user.role,
        },
      })
      .from(forumPost)
      .innerJoin(user, eq(forumPost.userId, user.id))
      .orderBy(desc(forumPost.createdAt));

    const replies = await db
      .select({
        id: forumReply.id,
        postId: forumReply.postId,
        body: forumReply.body,
        createdAt: forumReply.createdAt,
        updatedAt: forumReply.updatedAt,
        author: {
          id: user.id,
          name: user.name,
          role: user.role,
        },
      })
      .from(forumReply)
      .innerJoin(user, eq(forumReply.userId, user.id))
      .orderBy(asc(forumReply.createdAt));

    return posts.map((post) => ({
      ...post,
      replies: replies.filter((reply) => reply.postId === post.id),
    }));
  }),
  forumCreatePost: protectedProcedure
    .input(
      z.object({
        title: z.string().trim().min(3).max(120),
        description: z.string().trim().min(10).max(2000),
        proofImageUrl: z.string().trim().url().nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [created] = await db
        .insert(forumPost)
        .values({
          id: crypto.randomUUID(),
          userId: ctx.session.user.id,
          title: input.title,
          description: input.description,
          proofImageUrl: input.proofImageUrl ?? null,
        })
        .returning({
          id: forumPost.id,
          title: forumPost.title,
          description: forumPost.description,
          proofImageUrl: forumPost.proofImageUrl,
          createdAt: forumPost.createdAt,
          updatedAt: forumPost.updatedAt,
        });

      return {
        ...created,
        author: {
          id: ctx.session.user.id,
          name: ctx.session.user.name,
          role: ctx.session.user.role,
        },
        replies: [],
      };
    }),
  forumReplyToPost: protectedProcedure
    .input(
      z.object({
        postId: z.string().min(1),
        body: z.string().trim().min(2).max(1000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [post] = await db
        .select({ id: forumPost.id })
        .from(forumPost)
        .where(eq(forumPost.id, input.postId))
        .limit(1);

      if (!post) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Forum post not found",
        });
      }

      const [created] = await db
        .insert(forumReply)
        .values({
          id: crypto.randomUUID(),
          postId: input.postId,
          userId: ctx.session.user.id,
          body: input.body,
        })
        .returning({
          id: forumReply.id,
          postId: forumReply.postId,
          body: forumReply.body,
          createdAt: forumReply.createdAt,
          updatedAt: forumReply.updatedAt,
        });

      return {
        ...created,
        author: {
          id: ctx.session.user.id,
          name: ctx.session.user.name,
          role: ctx.session.user.role,
        },
      };
    }),
  workerProcessLaundry: workerProcedure
    .input(
      z.object({
        mode: workerScanModeSchema,
        tagCode: z.string().trim().min(1),
      }),
    )
    .mutation(async ({ input }) => {
      const tagCode = input.tagCode.trim().toUpperCase();
      const tagRecord = await getAssignedTagRecordByCode(tagCode);
      const owner = await getUserProfile(tagRecord.assignedUserId);
      const today = getTodayDate();
      const access = await getLaundryAccessForDate(owner, owner.id, today);

      if (!access) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Today is not this student's laundry day and no open bag is booked",
        });
      }

      const [existingOrder] = await db
        .select({
          id: laundryOrder.id,
          source: laundryOrder.source,
          status: laundryOrder.status,
          clothesCount: laundryOrder.clothesCount,
          note: laundryOrder.note,
        })
        .from(laundryOrder)
        .where(
          and(
            eq(laundryOrder.userId, owner.id),
            eq(laundryOrder.serviceDate, access.serviceDate),
          ),
        )
        .limit(1);
      const now = new Date();
      const successMessage = access.source === "open_slot"
        ? "Open bag accepted successfully"
        : "Laundry submitted successfully";
      const washedMessage = access.source === "open_slot"
        ? "Open bag marked as washed"
        : "Laundry marked as washed";

      if (input.mode === "submission") {
        if (!existingOrder) {
          const [createdOrder] = await db
            .insert(laundryOrder)
            .values({
              id: crypto.randomUUID(),
              userId: owner.id,
              tagId: tagRecord.id,
              serviceDate: access.serviceDate,
              source: access.source,
              status: "submitted",
              submittedAt: now,
            })
            .returning({
              id: laundryOrder.id,
              source: laundryOrder.source,
              status: laundryOrder.status,
              serviceDate: laundryOrder.serviceDate,
            });

          if (!createdOrder) {
            throw new TRPCError({
              code: "INTERNAL_SERVER_ERROR",
              message: "Could not create the laundry order",
            });
          }

          if (access.openSlotBookingId) {
            await db
              .update(laundryOpenSlotBooking)
              .set({
                status: "used",
                orderId: createdOrder.id,
                usedAt: now,
                updatedAt: now,
              })
              .where(eq(laundryOpenSlotBooking.id, access.openSlotBookingId));
          }

          return {
            stage: "submitted",
            message: successMessage,
            order: createdOrder,
            student: owner,
            note: null,
            shouldNotifyStudent: false,
            source: access.source,
          };
        }

        if (existingOrder.status === "scheduled") {
          const [submittedOrder] = await db
            .update(laundryOrder)
            .set({
              tagId: tagRecord.id,
              source: access.source,
              status: "submitted",
              submittedAt: now,
              washedAt: null,
              rackId: null,
              rackPlacedAt: null,
              updatedAt: now,
            })
            .where(eq(laundryOrder.id, existingOrder.id))
            .returning({
              id: laundryOrder.id,
              source: laundryOrder.source,
              status: laundryOrder.status,
              serviceDate: laundryOrder.serviceDate,
            });

          if (!submittedOrder) {
            throw new TRPCError({
              code: "INTERNAL_SERVER_ERROR",
              message: "Could not update the laundry order to submitted",
            });
          }

          if (access.openSlotBookingId) {
            await db
              .update(laundryOpenSlotBooking)
              .set({
                status: "used",
                orderId: submittedOrder.id,
                usedAt: now,
                updatedAt: now,
              })
              .where(eq(laundryOpenSlotBooking.id, access.openSlotBookingId));
          }

          return {
            stage: "submitted",
            message: successMessage,
            order: submittedOrder,
            student: owner,
            note: existingOrder.note ?? null,
            shouldNotifyStudent: false,
            source: access.source,
          };
        }

        if (existingOrder.status === "submitted") {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: existingOrder.washedAt
              ? "Laundry is already marked washed. Switch to keep in rack mode next."
              : "Laundry has already been submitted",
          });
        }

        if (existingOrder.status === "washed") {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: existingOrder.rackId
              ? `Laundry is already on rack ${formatRackLabel(existingOrder)}`
              : "Laundry is already washed. Scan the rack next.",
          });
        }

        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This cycle has already been collected",
        });
      }

      if (!existingOrder) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No submitted laundry bag is waiting for washing",
        });
      }

      if (existingOrder.status === "scheduled") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Use submission mode before washing this bag",
        });
      }

      if (existingOrder.status === "submitted" && existingOrder.washedAt) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: existingOrder.rackId
            ? `Laundry is already on rack ${formatRackLabel(existingOrder)}`
            : "Laundry is already marked washed. Switch to keep in rack mode next.",
        });
      }

      if (existingOrder.status === "washed") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: existingOrder.rackId
            ? `Laundry is already on rack ${formatRackLabel(existingOrder)}`
            : "Laundry is already marked washed. Switch to keep in rack mode next.",
        });
      }

      if (existingOrder.status === "collected") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This cycle has already been collected",
        });
      }

      const [washedOrder] = await db
        .update(laundryOrder)
        .set({
          tagId: tagRecord.id,
          washedAt: now,
          updatedAt: now,
        })
        .where(eq(laundryOrder.id, existingOrder.id))
        .returning({
          id: laundryOrder.id,
          source: laundryOrder.source,
          status: laundryOrder.status,
          serviceDate: laundryOrder.serviceDate,
          washedAt: laundryOrder.washedAt,
        });

      if (!washedOrder) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Could not update the laundry order to washed",
        });
      }

      return {
        stage: "washing",
        message: washedMessage,
        order: washedOrder,
        student: owner,
        note: existingOrder.note ?? null,
        shouldNotifyStudent: false,
        source: existingOrder.source,
      };
    }),
  workerPlaceLaundryOnRack: workerProcedure
    .input(
      z.object({
        tagCode: z.string().trim().min(1),
        rackQrCode: z.string().trim().min(1),
      }),
    )
    .mutation(async ({ input }) => {
      const tagCode = input.tagCode.trim().toUpperCase();
      const rackQrCode = input.rackQrCode.trim().toUpperCase();
      const tagRecord = await getAssignedTagRecordByCode(tagCode);
      const owner = await getUserProfile(tagRecord.assignedUserId);
      const [rack] = await db
        .select({
          id: laundryRack.id,
          name: laundryRack.name,
          block: laundryRack.block,
          qrCode: laundryRack.qrCode,
        })
        .from(laundryRack)
        .where(eq(laundryRack.qrCode, rackQrCode))
        .limit(1);

      if (!rack) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Rack QR is not mapped to any rack",
        });
      }

      const processingOrder = await getLatestProcessingOrderForUser(owner.id);
      if (!processingOrder) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No washed laundry bag is waiting for rack placement",
        });
      }

      if (!processingOrder.washedAt && processingOrder.status !== "washed") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Use washing mode before keeping this bag on a rack",
        });
      }

      if (processingOrder.rackId) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `Laundry is already on rack ${formatRackLabel(processingOrder)}`,
          });
        }

      const now = new Date();
      const [rackPlacedOrder] = await db
        .update(laundryOrder)
        .set({
          tagId: tagRecord.id,
          status: "washed",
          rackId: rack.id,
          rackPlacedAt: now,
          washedAt: processingOrder.washedAt ?? now,
          updatedAt: now,
        })
        .where(eq(laundryOrder.id, processingOrder.id))
        .returning({
          id: laundryOrder.id,
          status: laundryOrder.status,
          serviceDate: laundryOrder.serviceDate,
          washedAt: laundryOrder.washedAt,
          rackPlacedAt: laundryOrder.rackPlacedAt,
        });

      if (!rackPlacedOrder) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Could not place the laundry bag on the rack",
        });
      }

      void sendLaundryWashedNotification({
        userId: owner.id,
        orderId: rackPlacedOrder.id,
        tagCode: tagRecord.code,
        rackLabel: formatRackLabel(rack),
      }).catch((error) => {
        console.error("Could not send rack-ready push notification", error);
      });

      return {
        stage: "rack",
        message: `Laundry kept on rack ${formatRackLabel(rack)}`,
        order: rackPlacedOrder,
        student: owner,
        note: processingOrder.note ?? null,
        rack,
      };
    }),
  studentCollectLaundry: studentProcedure
    .input(
      z.object({
        tagCode: z.string().trim().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const tagRecord = await getAssignedTagRecordByCode(input.tagCode.trim().toUpperCase());

      const [proxyPermission] = await db
        .select({ id: laundryProxy.id })
        .from(laundryProxy)
        .where(
          and(
            eq(laundryProxy.ownerUserId, tagRecord.assignedUserId),
            eq(laundryProxy.proxyUserId, ctx.session.user.id),
            eq(laundryProxy.active, true),
          ),
        )
        .limit(1);

      const isOwner = tagRecord.assignedUserId === ctx.session.user.id;

      if (!isOwner && !proxyPermission) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Not your bag",
        });
      }

      const [washedOrder] = await db
        .select({
          id: laundryOrder.id,
          serviceDate: laundryOrder.serviceDate,
          status: laundryOrder.status,
        })
        .from(laundryOrder)
        .where(
          and(
            eq(laundryOrder.userId, tagRecord.assignedUserId),
            eq(laundryOrder.status, "washed"),
            isNotNull(laundryOrder.rackId),
          ),
        )
        .orderBy(desc(laundryOrder.serviceDate))
        .limit(1);

      if (!washedOrder) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No rack-ready laundry is available for collection",
        });
      }

      const [collectedOrder] = await db
        .update(laundryOrder)
        .set({
          status: "collected",
          collectedAt: new Date(),
          collectedByUserId: ctx.session.user.id,
          updatedAt: new Date(),
        })
        .where(eq(laundryOrder.id, washedOrder.id))
        .returning({
          id: laundryOrder.id,
          serviceDate: laundryOrder.serviceDate,
          status: laundryOrder.status,
          collectedAt: laundryOrder.collectedAt,
        });

      return {
        message: "Laundry collected successfully",
        order: collectedOrder,
        collectedBy: isOwner ? "owner" : "proxy",
      };
    }),
});

function neResolved(statusColumn: typeof grievance.status) {
  return or(eq(statusColumn, "open"), eq(statusColumn, "in_progress"));
}

export type AppRouter = typeof appRouter;
