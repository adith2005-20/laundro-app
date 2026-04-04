import { hashPassword } from "better-auth/crypto";
import { and, eq, gt, ne, notInArray } from "drizzle-orm";

import { db } from "@laundro/db";
import { account, user } from "@laundro/db/schema/auth";
import { laundryOrder, laundrySchedule, laundryTag } from "@laundro/db/schema/laundry";

type CliOptions = {
  studentEmail: string;
  registrationNumber: string;
  block: string;
  roomNumber: string;
  tagCode: string;
  workerEmail: string;
  workerName: string;
  workerPassword: string;
};

function parseArgs(argv: string[]): Partial<CliOptions> {
  const parsed: Partial<CliOptions> = {};

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const value = argv[index + 1];
    if (!arg?.startsWith("--") || !value) {
      continue;
    }

    const key = arg.slice(2) as keyof CliOptions;
    if (key in defaultOptions) {
      parsed[key] = value as never;
      index += 1;
    }
  }

  return parsed;
}

function toIsoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function getAcademicYear(date: Date) {
  const startYear = date.getUTCMonth() >= 5 ? date.getUTCFullYear() : date.getUTCFullYear() - 1;
  const endYear = String((startYear + 1) % 100).padStart(2, "0");
  return `${startYear}-${endYear}`;
}

const defaultOptions: CliOptions = {
  studentEmail: "adith.kkb2005@gmail.com",
  registrationNumber: "22BCE1098",
  block: "A",
  roomNumber: "101",
  tagCode: "2021837001",
  workerEmail: "worker.demo@laundro.app",
  workerName: "Dhobi Worker",
  workerPassword: "laundro123",
};

async function ensureWorker(options: CliOptions) {
  const now = new Date();
  const [existingWorker] = await db
    .select({
      id: user.id,
      email: user.email,
    })
    .from(user)
    .where(eq(user.email, options.workerEmail))
    .limit(1);

  const workerId = existingWorker?.id ?? crypto.randomUUID();

  if (existingWorker) {
    await db
      .update(user)
      .set({
        name: options.workerName,
        role: "worker",
        updatedAt: now,
      })
      .where(eq(user.id, workerId));
  } else {
    await db.insert(user).values({
      id: workerId,
      name: options.workerName,
      email: options.workerEmail,
      role: "worker",
      emailVerified: true,
      registrationNumber: null,
      block: null,
      roomNumber: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  const passwordHash = await hashPassword(options.workerPassword);
  const [credentialAccount] = await db
    .select({
      id: account.id,
    })
    .from(account)
    .where(and(eq(account.userId, workerId), eq(account.providerId, "credential")))
    .limit(1);

  if (credentialAccount) {
    await db
      .update(account)
      .set({
        accountId: workerId,
        password: passwordHash,
        updatedAt: now,
      })
      .where(eq(account.id, credentialAccount.id));
  } else {
    await db.insert(account).values({
      id: crypto.randomUUID(),
      accountId: workerId,
      providerId: "credential",
      userId: workerId,
      password: passwordHash,
      createdAt: now,
      updatedAt: now,
    });
  }

  return {
    id: workerId,
    email: options.workerEmail,
    password: options.workerPassword,
  };
}

async function main() {
  const options = {
    ...defaultOptions,
    ...parseArgs(process.argv.slice(2)),
  };

  const now = new Date();
  const today = toIsoDate(now);
  const academicYear = getAcademicYear(now);

  const [student] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
    })
    .from(user)
    .where(eq(user.email, options.studentEmail))
    .limit(1);

  if (!student) {
    throw new Error(`No user found for ${options.studentEmail}`);
  }

  await db
    .update(user)
    .set({
      role: "student",
      registrationNumber: options.registrationNumber,
      block: options.block,
      roomNumber: options.roomNumber,
      updatedAt: now,
    })
    .where(eq(user.id, student.id));

  await db
    .update(laundryTag)
    .set({
      status: "unassigned",
      assignedUserId: null,
      assignedByUserId: null,
      assignedAt: null,
      updatedAt: now,
    })
    .where(and(eq(laundryTag.assignedUserId, student.id), ne(laundryTag.code, options.tagCode)));

  const [existingTag] = await db
    .select({
      id: laundryTag.id,
    })
    .from(laundryTag)
    .where(eq(laundryTag.code, options.tagCode))
    .limit(1);

  const tagId = existingTag?.id ?? crypto.randomUUID();

  if (existingTag) {
    await db
      .update(laundryTag)
      .set({
        status: "assigned",
        academicYear,
        assignedUserId: student.id,
        assignedByUserId: null,
        assignedAt: now,
        updatedAt: now,
      })
      .where(eq(laundryTag.id, tagId));
  } else {
    await db.insert(laundryTag).values({
      id: tagId,
      code: options.tagCode,
      status: "assigned",
      academicYear,
      assignedUserId: student.id,
      assignedByUserId: null,
      assignedAt: now,
      createdAt: now,
      updatedAt: now,
    });
  }

  const scheduleOffsets = [0, 7, 14, 21];
  const scheduleValues = scheduleOffsets.map((offset) => {
    const serviceDate = new Date(now);
    serviceDate.setUTCDate(serviceDate.getUTCDate() + offset);

    return {
      id: crypto.randomUUID(),
      academicYear,
      serviceDate: toIsoDate(serviceDate),
      block: options.block,
      roomNumber: options.roomNumber,
      createdByUserId: student.id,
      createdAt: now,
      updatedAt: now,
    };
  });
  const activeScheduleDates = scheduleValues.map((entry) => entry.serviceDate);

  await db
    .delete(laundrySchedule)
    .where(
      and(
        eq(laundrySchedule.academicYear, academicYear),
        eq(laundrySchedule.block, options.block),
        eq(laundrySchedule.roomNumber, options.roomNumber),
        notInArray(laundrySchedule.serviceDate, activeScheduleDates),
      ),
    );

  const insertedSchedules = await db
    .insert(laundrySchedule)
    .values(scheduleValues)
    .onConflictDoNothing()
    .returning({
      id: laundrySchedule.id,
    });

  await db
    .delete(laundryOrder)
    .where(and(eq(laundryOrder.userId, student.id), gt(laundryOrder.serviceDate, today)));

  const [todayOrder] = await db
    .select({
      id: laundryOrder.id,
    })
    .from(laundryOrder)
    .where(and(eq(laundryOrder.userId, student.id), eq(laundryOrder.serviceDate, today)))
    .limit(1);

  if (todayOrder) {
    await db
      .update(laundryOrder)
      .set({
        tagId,
        clothesCount: 0,
        note: null,
        status: "scheduled",
        submittedAt: null,
        washedAt: null,
        collectedAt: null,
        collectedByUserId: null,
        updatedAt: now,
      })
      .where(eq(laundryOrder.id, todayOrder.id));
  } else {
    await db.insert(laundryOrder).values({
      id: crypto.randomUUID(),
      userId: student.id,
      tagId,
      serviceDate: today,
      clothesCount: 0,
      note: null,
      status: "scheduled",
      submittedAt: null,
      washedAt: null,
      collectedAt: null,
      collectedByUserId: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  const worker = await ensureWorker(options);

  console.log(
    JSON.stringify(
      {
        seeded: true,
        academicYear,
        student: {
          id: student.id,
          name: student.name,
          email: student.email,
          registrationNumber: options.registrationNumber,
          block: options.block,
          roomNumber: options.roomNumber,
          tagCode: options.tagCode,
          todayStatus: "scheduled",
        },
        worker,
        schedulesCreated: insertedSchedules.length,
        activeScheduleDates,
      },
      null,
      2,
    ),
  );
}

await main();
