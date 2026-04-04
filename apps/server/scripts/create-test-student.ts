import { hashPassword } from "better-auth/crypto";
import { and, eq } from "drizzle-orm";

import { db } from "@laundro/db";
import { account, user } from "@laundro/db/schema/auth";
import { laundryTag } from "@laundro/db/schema/laundry";

type CliOptions = {
  email: string;
  password: string;
  name: string;
  registrationNumber: string;
  block: string;
  roomNumber: string;
};

const defaultOptions: CliOptions = {
  email: "student.assign@laundro.app",
  password: "laundro123",
  name: "Assignment Test Student",
  registrationNumber: "22BCE1199",
  block: "B",
  roomNumber: "212",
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

async function main() {
  const options = {
    ...defaultOptions,
    ...parseArgs(process.argv.slice(2)),
  };

  const now = new Date();
  const passwordHash = await hashPassword(options.password);

  const [existingUser] = await db
    .select({
      id: user.id,
      email: user.email,
    })
    .from(user)
    .where(eq(user.email, options.email))
    .limit(1);

  const userId = existingUser?.id ?? crypto.randomUUID();

  if (existingUser) {
    await db
      .update(user)
      .set({
        name: options.name,
        role: "student",
        registrationNumber: options.registrationNumber,
        block: options.block,
        roomNumber: options.roomNumber,
        emailVerified: true,
        updatedAt: now,
      })
      .where(eq(user.id, userId));
  } else {
    await db.insert(user).values({
      id: userId,
      name: options.name,
      email: options.email,
      role: "student",
      registrationNumber: options.registrationNumber,
      block: options.block,
      roomNumber: options.roomNumber,
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  const [credentialAccount] = await db
    .select({
      id: account.id,
    })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, "credential")))
    .limit(1);

  if (credentialAccount) {
    await db
      .update(account)
      .set({
        accountId: userId,
        password: passwordHash,
        updatedAt: now,
      })
      .where(eq(account.id, credentialAccount.id));
  } else {
    await db.insert(account).values({
      id: crypto.randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: passwordHash,
      createdAt: now,
      updatedAt: now,
    });
  }

  await db
    .update(laundryTag)
    .set({
      status: "unassigned",
      assignedUserId: null,
      assignedByUserId: null,
      assignedAt: null,
      updatedAt: now,
    })
    .where(eq(laundryTag.assignedUserId, userId));

  console.log(JSON.stringify({
    email: options.email,
    password: options.password,
    name: options.name,
    registrationNumber: options.registrationNumber,
    block: options.block,
    roomNumber: options.roomNumber,
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
