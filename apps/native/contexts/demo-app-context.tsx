import { createContext, useContext, useMemo, useState, type PropsWithChildren } from "react";

type DemoRole = "student" | "worker" | "admin";
type LaundryStatus = "scheduled" | "submitted" | "washed" | "collected";
type GrievanceStatus = "open" | "in_progress" | "resolved";
type GrievanceCategory = "general" | "missing_clothes";

type DemoUser = {
  id: string;
  name: string;
  email: string;
  role: DemoRole;
  registrationNumber: string | null;
  block: string | null;
  roomNumber: string | null;
};

type DemoTag = {
  id: string;
  code: string;
  academicYear: string;
  status: "assigned" | "unassigned" | "lost";
  assignedUserId: string | null;
  assignedAt: string | null;
};

type DemoSchedule = {
  id: string;
  academicYear: string;
  serviceDate: string;
  block: string;
  roomNumber: string;
};

type DemoRack = {
  id: string;
  name: string;
  block: string;
  qrCode: string;
  createdAt: string;
};

type DemoOrder = {
  id: string;
  userId: string;
  tagId: string | null;
  serviceDate: string;
  clothesCount: number;
  note: string | null;
  status: LaundryStatus;
  submittedAt: string | null;
  washedAt: string | null;
  rackId: string | null;
  rackPlacedAt: string | null;
  collectedAt: string | null;
  collectedByUserId: string | null;
};

type DemoProxy = {
  id: string;
  ownerUserId: string;
  proxyUserId: string;
  active: boolean;
};

type DemoGrievance = {
  id: string;
  userId: string;
  category: GrievanceCategory;
  title: string;
  description: string;
  status: GrievanceStatus;
  adminNotes: string | null;
  createdAt: string;
};

type DemoNotification = {
  id: string;
  userId: string;
  title: string;
  body: string;
  createdAt: string;
};

type DemoScanEvent = {
  id: string;
  stage: "submitted" | "washing" | "rack" | "collected";
  message: string;
  studentName: string;
  tagCode: string;
  note: string | null;
  rackLabel?: string | null;
  createdAt: string;
};

type DemoForumReply = {
  id: string;
  postId: string;
  userId: string;
  body: string;
  createdAt: string;
};

type DemoForumPost = {
  id: string;
  userId: string;
  title: string;
  description: string;
  proofImageUrl: string | null;
  createdAt: string;
};

type DemoSeed = {
  users: DemoUser[];
  tags: DemoTag[];
  schedules: DemoSchedule[];
  racks: DemoRack[];
  orders: DemoOrder[];
  proxies: DemoProxy[];
  grievances: DemoGrievance[];
  forumPosts: DemoForumPost[];
  forumReplies: DemoForumReply[];
  notifications: DemoNotification[];
  recentScans: DemoScanEvent[];
  currentUserId: string;
};

type DemoAppContextValue = {
  currentUser: DemoUser;
  users: DemoUser[];
  tags: DemoTag[];
  schedules: DemoSchedule[];
  racks: DemoRack[];
  orders: DemoOrder[];
  proxies: DemoProxy[];
  grievances: DemoGrievance[];
  forumPosts: DemoForumPost[];
  forumReplies: DemoForumReply[];
  notifications: DemoNotification[];
  recentScans: DemoScanEvent[];
  switchPersona: (userId: string) => void;
  resetDemo: () => void;
  adminAssignTag: (input: {
    tagCode: string;
    registrationNumber: string;
    academicYear: string;
  }) => { message: string };
  adminReplaceLostTag: (input: {
    newTagCode: string;
    registrationNumber: string;
    academicYear: string;
    lostTagCode?: string;
  }) => { message: string };
  adminPublishSchedule: (input: {
    academicYear: string;
    block: string;
    roomNumber: string;
    serviceDate?: string;
  }) => {
    message: string;
  };
  adminSaveMonthlySchedule: (input: {
    academicYear: string;
    month: string;
    entries: Array<{
      serviceDate: string;
      block: string;
      roomNumber: string;
    }>;
  }) => {
    message: string;
    entryCount: number;
  };
  adminUpdateGrievanceStatus: (input: {
    grievanceId: string;
    status: GrievanceStatus;
    adminNotes?: string;
  }) => { message: string };
  adminCreateRack: (input: {
    name: string;
    block: string;
  }) => { message: string; rack: DemoRack };
  studentSetClothesCount: (input: { clothesCount: number; note?: string }) => { message: string };
  studentSetProxy: (input: { registrationNumber?: string }) => { message: string };
  studentCreateGrievance: (input: {
    category: GrievanceCategory;
    title: string;
    description: string;
  }) => { message: string };
  createForumPost: (input: {
    title: string;
    description: string;
    proofImageUrl?: string | null;
  }) => { message: string };
  replyToForumPost: (input: {
    postId: string;
    body: string;
  }) => { message: string };
  workerProcessLaundry: (input: { mode: "submission" | "washing"; tagCode: string }) => {
    message: string;
    stage: "submitted" | "washing";
    studentName: string;
    note: string | null;
  };
  workerPlaceLaundryOnRack: (input: {
    tagCode: string;
    rackQrCode: string;
  }) => {
    message: string;
    stage: "rack";
    studentName: string;
    rackLabel: string;
    note: string | null;
  };
  studentCollectLaundry: (input: { tagCode: string }) => { message: string; collectedBy: "owner" | "proxy" };
};

const DemoAppContext = createContext<DemoAppContextValue | null>(null);

function addDays(date: Date, amount: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function toIsoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function nowIso() {
  return new Date().toISOString();
}

function normalizeRackBlock(value: string) {
  return value.trim().toUpperCase();
}

function normalizeRackName(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function buildRackQrCode(block: string, name: string) {
  const normalizedName = normalizeRackName(name)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (!normalizedName) {
    throw new Error("Rack name must include letters or numbers");
  }

  return `RACK:${normalizeRackBlock(block)}:${normalizedName}`;
}

function formatRackLabel(rack: { block: string; name: string }) {
  return `${rack.block}-${rack.name}`;
}

function buildSeed(): DemoSeed {
  const today = new Date();
  const academicYear = `${today.getFullYear()}-${String((today.getFullYear() + 1) % 100).padStart(2, "0")}`;

  const ownerId = "student-owner";
  const proxyId = "student-proxy";
  const secondStudentId = "student-second";
  const thirdStudentId = "student-third";
  const workerId = "worker-1";
  const adminId = "admin-1";
  const todayServiceDate = toIsoDate(today);
  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();
  const mondayThisWeek = addDays(today, today.getDay() === 0 ? -6 : 1 - today.getDay());
  const thursdayThisWeek = addDays(mondayThisWeek, 3);
  const nextMonday = addDays(mondayThisWeek, 7);
  const nextThursday = addDays(thursdayThisWeek, 7);
  const secondWeekMonday = addDays(nextMonday, 7);
  const secondWeekThursday = addDays(nextThursday, 7);
  const previousSubmissionDate = toIsoDate(
    new Date(Date.UTC(currentYear, currentMonth, Math.max(1, today.getDate() - 4))),
  );

  return {
    users: [
      {
        id: ownerId,
        name: "Aarya Menon",
        email: "aarya@laundro.demo",
        role: "student",
        registrationNumber: "22BCE1001",
        block: "A",
        roomNumber: "101",
      },
      {
        id: proxyId,
        name: "Rohan Shah",
        email: "rohan@laundro.demo",
        role: "student",
        registrationNumber: "22BCE1099",
        block: "A",
        roomNumber: "118",
      },
      {
        id: secondStudentId,
        name: "Ishaan Batra",
        email: "ishaan@laundro.demo",
        role: "student",
        registrationNumber: "22BCE1012",
        block: "A",
        roomNumber: "102",
      },
      {
        id: thirdStudentId,
        name: "Nisha Kapoor",
        email: "nisha@laundro.demo",
        role: "student",
        registrationNumber: "22BCE1108",
        block: "B",
        roomNumber: "203",
      },
      {
        id: workerId,
        name: "Ravi Worker",
        email: "ravi.worker@laundro.demo",
        role: "worker",
        registrationNumber: null,
        block: null,
        roomNumber: null,
      },
      {
        id: adminId,
        name: "Meera Admin",
        email: "meera.admin@laundro.demo",
        role: "admin",
        registrationNumber: null,
        block: null,
        roomNumber: null,
      },
    ],
    tags: [
      {
        id: "tag-1",
        code: "LDR-2026-001",
        academicYear,
        status: "assigned",
        assignedUserId: ownerId,
        assignedAt: nowIso(),
      },
      {
        id: "tag-2",
        code: "LDR-2026-002",
        academicYear,
        status: "unassigned",
        assignedUserId: null,
        assignedAt: null,
      },
      {
        id: "tag-3",
        code: "LDR-2026-003",
        academicYear,
        status: "unassigned",
        assignedUserId: null,
        assignedAt: null,
      },
      {
        id: "tag-4",
        code: "LDR-2026-004",
        academicYear,
        status: "assigned",
        assignedUserId: secondStudentId,
        assignedAt: nowIso(),
      },
      {
        id: "tag-5",
        code: "LDR-2026-005",
        academicYear,
        status: "lost",
        assignedUserId: thirdStudentId,
        assignedAt: nowIso(),
      },
    ],
    schedules: [
      {
        id: "schedule-today",
        academicYear,
        serviceDate: todayServiceDate,
        block: "A",
        roomNumber: "101",
      },
      {
        id: "schedule-next-owner",
        academicYear,
        serviceDate: toIsoDate(nextMonday),
        block: "A",
        roomNumber: "101",
      },
      {
        id: "schedule-proxy-1",
        academicYear,
        serviceDate: toIsoDate(thursdayThisWeek),
        block: "A",
        roomNumber: "118",
      },
      {
        id: "schedule-proxy-2",
        academicYear,
        serviceDate: toIsoDate(nextThursday),
        block: "A",
        roomNumber: "118",
      },
      {
        id: "schedule-room-102-1",
        academicYear,
        serviceDate: toIsoDate(mondayThisWeek),
        block: "A",
        roomNumber: "102",
      },
      {
        id: "schedule-room-102-2",
        academicYear,
        serviceDate: toIsoDate(nextMonday),
        block: "A",
        roomNumber: "102",
      },
      {
        id: "schedule-room-203-1",
        academicYear,
        serviceDate: toIsoDate(thursdayThisWeek),
        block: "B",
        roomNumber: "203",
      },
      {
        id: "schedule-room-101-3",
        academicYear,
        serviceDate: toIsoDate(secondWeekMonday),
        block: "A",
        roomNumber: "101",
      },
      {
        id: "schedule-room-118-3",
        academicYear,
        serviceDate: toIsoDate(secondWeekThursday),
        block: "A",
        roomNumber: "118",
      },
      {
        id: "schedule-room-203-2",
        academicYear,
        serviceDate: toIsoDate(secondWeekThursday),
        block: "B",
        roomNumber: "203",
      },
    ],
    racks: [],
    orders: [
      {
        id: "order-1",
        userId: ownerId,
        tagId: "tag-1",
        serviceDate: todayServiceDate,
        clothesCount: 6,
        note: "Use Ezzey detergent for woolen clothes. Handle silk kurta separately.",
        status: "scheduled",
        submittedAt: null,
        washedAt: null,
        rackId: null,
        rackPlacedAt: null,
        collectedAt: null,
        collectedByUserId: null,
      },
      {
        id: "order-2",
        userId: secondStudentId,
        tagId: "tag-4",
        serviceDate: previousSubmissionDate,
        clothesCount: 8,
        note: null,
        status: "submitted",
        submittedAt: nowIso(),
        washedAt: null,
        rackId: null,
        rackPlacedAt: null,
        collectedAt: null,
        collectedByUserId: null,
      },
      {
        id: "order-3",
        userId: proxyId,
        tagId: null,
        serviceDate: toIsoDate(thursdayThisWeek),
        clothesCount: 5,
        note: "No fabric softener please.",
        status: "submitted",
        submittedAt: nowIso(),
        washedAt: nowIso(),
        rackId: null,
        rackPlacedAt: null,
        collectedAt: null,
        collectedByUserId: null,
      },
    ],
    proxies: [
      {
        id: "proxy-1",
        ownerUserId: ownerId,
        proxyUserId: proxyId,
        active: true,
      },
    ],
    grievances: [
      {
        id: "grievance-1",
        userId: ownerId,
        category: "missing_clothes",
        title: "One sock missing from last cycle",
        description: "Blue Nike sock missing from the March 31 batch.",
        status: "in_progress",
        adminNotes: "Worker checking rack inventory.",
        createdAt: nowIso(),
      },
      {
        id: "grievance-2",
        userId: secondStudentId,
        category: "general",
        title: "Pickup delayed",
        description: "The room 102 pickup happened late during the previous cycle.",
        status: "open",
        adminNotes: null,
        createdAt: nowIso(),
      },
      {
        id: "grievance-3",
        userId: thirdStudentId,
        category: "missing_clothes",
        title: "Towel missing",
        description: "Grey towel has not been returned after the March batch.",
        status: "open",
        adminNotes: null,
        createdAt: nowIso(),
      },
      {
        id: "grievance-4",
        userId: proxyId,
        category: "general",
        title: "Proxy scan issue",
        description: "Collection scanner did not accept the proxy the first time.",
        status: "resolved",
        adminNotes: "Resolved after proxy table sync.",
        createdAt: nowIso(),
      },
    ],
    forumPosts: [],
    forumReplies: [],
    notifications: [],
    recentScans: [],
    currentUserId: ownerId,
  };
}

function compareDate(left: string, right: string) {
  return new Date(`${left}T00:00:00.000Z`).getTime() - new Date(`${right}T00:00:00.000Z`).getTime();
}

export function DemoAppProvider({ children }: PropsWithChildren) {
  const [seed, setSeed] = useState<DemoSeed>(() => buildSeed());

  const value = useMemo<DemoAppContextValue>(() => {
    const currentUser = seed.users.find((item) => item.id === seed.currentUserId) ?? seed.users[0]!;

    return {
      currentUser,
      users: seed.users,
      tags: seed.tags,
      schedules: seed.schedules,
      racks: seed.racks,
      orders: seed.orders,
      proxies: seed.proxies,
      grievances: seed.grievances,
      forumPosts: seed.forumPosts,
      forumReplies: seed.forumReplies,
      notifications: seed.notifications,
      recentScans: seed.recentScans,
      switchPersona(userId) {
        setSeed((current) => ({
          ...current,
          currentUserId: userId,
        }));
      },
      resetDemo() {
        setSeed(buildSeed());
      },
      adminAssignTag(input) {
        const registrationNumber = input.registrationNumber.trim().toUpperCase();
        const tagCode = input.tagCode.trim().toUpperCase();
        let message = "Tag assigned";

        setSeed((current) => {
          const student = current.users.find(
            (item) => item.registrationNumber === registrationNumber && item.role === "student",
          );
          if (!student) {
            throw new Error("Student not found for that registration number");
          }

          const existingTag = current.tags.find((item) => item.code === tagCode);
          if (
            existingTag?.status === "assigned" &&
            existingTag.assignedUserId &&
            existingTag.assignedUserId !== student.id
          ) {
            throw new Error("This tag is already mapped to another student");
          }

          const currentActiveTag = current.tags.find(
            (item) =>
              item.assignedUserId === student.id &&
              item.academicYear === input.academicYear &&
              item.status === "assigned" &&
              item.code !== tagCode,
          );

          message = `${tagCode} assigned to ${student.name}`;
          if (currentActiveTag) {
            message = `${tagCode} assigned to ${student.name}. Previous tag ${currentActiveTag.code} archived as lost.`;
          }

          const baseTags = current.tags.map((item) => {
            if (currentActiveTag && item.id === currentActiveTag.id) {
              return {
                ...item,
                status: "lost" as const,
              };
            }

            if (existingTag && item.id === existingTag.id) {
              return {
                ...item,
                assignedUserId: student.id,
                status: "assigned" as const,
                academicYear: input.academicYear,
                assignedAt: nowIso(),
              };
            }

            return item;
          });

          return {
            ...current,
            tags: existingTag
              ? baseTags
              : baseTags.concat({
                  id: `tag-${current.tags.length + 1}`,
                  code: tagCode,
                  academicYear: input.academicYear,
                  status: "assigned",
                  assignedUserId: student.id,
                  assignedAt: nowIso(),
                }),
          };
        });

        return { message };
      },
      adminReplaceLostTag(input) {
        const registrationNumber = input.registrationNumber.trim().toUpperCase();
        const newTagCode = input.newTagCode.trim().toUpperCase();
        const student = seed.users.find(
          (item) => item.registrationNumber === registrationNumber && item.role === "student",
        );

        if (!student) {
          throw new Error("Student not found for that registration number");
        }

        const activeStudentTags = seed.tags.filter(
          (item) => item.assignedUserId === student.id && item.status === "assigned",
        );
        const tagsToMarkLost = input.lostTagCode?.trim()
          ? activeStudentTags.filter((item) => item.code === input.lostTagCode?.trim().toUpperCase())
          : activeStudentTags;

        if (input.lostTagCode?.trim() && !tagsToMarkLost.length) {
          throw new Error("The selected active tag was not found for this student");
        }

        const replacementTag = seed.tags.find((item) => item.code === newTagCode);

        if (
          replacementTag?.assignedUserId &&
          replacementTag.assignedUserId !== student.id &&
          replacementTag.status === "assigned"
        ) {
          throw new Error("The replacement tag is already assigned to another student");
        }

        setSeed((current) => {
          const nextTags = current.tags
            .map((item) =>
              tagsToMarkLost.some((tag) => tag.id === item.id)
                ? {
                    ...item,
                    status: "lost" as const,
                  }
                : item,
            )
            .map((item) =>
              replacementTag && item.id === replacementTag.id
                ? {
                    ...item,
                    assignedUserId: student.id,
                    status: "assigned" as const,
                    academicYear: input.academicYear,
                    assignedAt: nowIso(),
                  }
                : item,
            );

          return replacementTag
            ? {
                ...current,
                tags: nextTags,
              }
            : {
                ...current,
                tags: nextTags.concat({
                  id: `tag-${current.tags.length + 1}`,
                  code: newTagCode,
                  academicYear: input.academicYear,
                  status: "assigned",
                  assignedUserId: student.id,
                  assignedAt: nowIso(),
                }),
              };
        });

        return {
          message: tagsToMarkLost.length
            ? `${tagsToMarkLost.map((tag) => tag.code).join(", ")} replaced with ${newTagCode}`
            : `${newTagCode} assigned to ${student.name}`,
        };
      },
      adminPublishSchedule(input) {
        let message = "Schedule published";
        setSeed((current) => {
          const roomEntries = input.serviceDate
            ? [
                {
                  id: `schedule-generated-${current.schedules.length + 1}`,
                  academicYear: input.academicYear,
                  serviceDate: input.serviceDate,
                  block: input.block.trim().toUpperCase(),
                  roomNumber: input.roomNumber.trim(),
                },
              ]
            : [0, 7, 14, 21].map((offset, index) => ({
                id: `schedule-generated-${current.schedules.length + index + 1}`,
                academicYear: input.academicYear,
                serviceDate: toIsoDate(addDays(new Date(), offset)),
                block: input.block.trim().toUpperCase(),
                roomNumber: input.roomNumber.trim(),
              }));

          message = `Published ${roomEntries.length} floor slot${roomEntries.length === 1 ? "" : "s"} for ${input.block}-${input.roomNumber}`;
          return {
            ...current,
            schedules: current.schedules.concat(
              roomEntries.filter(
                (entry) =>
                  !current.schedules.some(
                    (item) =>
                      item.serviceDate === entry.serviceDate &&
                      item.block === entry.block &&
                      item.roomNumber === entry.roomNumber,
                  ),
              ),
            ),
          };
        });

        return { message };
      },
      adminSaveMonthlySchedule(input) {
        const normalizedMonth = input.month.trim();
        const normalizedEntries = Array.from(
          new Map(
            input.entries.map((entry) => [
              `${entry.serviceDate}:${entry.block.trim().toUpperCase()}:${entry.roomNumber.trim()}`,
              {
                id: `schedule-generated-${entry.serviceDate}-${entry.block.trim().toUpperCase()}-${entry.roomNumber.trim()}`,
                academicYear: input.academicYear,
                serviceDate: entry.serviceDate,
                block: entry.block.trim().toUpperCase(),
                roomNumber: entry.roomNumber.trim(),
              },
            ]),
          ).values(),
        );

        setSeed((current) => ({
          ...current,
          schedules: current.schedules
            .filter(
              (item) =>
                item.academicYear !== input.academicYear || !item.serviceDate.startsWith(normalizedMonth),
            )
            .concat(normalizedEntries),
        }));

        return {
          message: `Saved ${normalizedEntries.length} schedule entries for ${normalizedMonth}`,
          entryCount: normalizedEntries.length,
        };
      },
      adminUpdateGrievanceStatus(input) {
        let message = "Ticket updated";
        setSeed((current) => ({
          ...current,
          grievances: current.grievances.map((item) =>
            item.id === input.grievanceId
              ? {
                  ...item,
                  status: input.status,
                  adminNotes: input.adminNotes?.trim() || item.adminNotes,
                }
              : item,
          ),
        }));
        if (input.status === "resolved") {
          message = "Ticket marked resolved";
        }
        return { message };
      },
      adminCreateRack(input) {
        const block = normalizeRackBlock(input.block);
        const name = normalizeRackName(input.name);

        if (!block || !name) {
          throw new Error("Rack block and rack name are both required");
        }

        const existingRack = seed.racks.find(
          (item) => item.block === block && item.name.toLowerCase() === name.toLowerCase(),
        );

        if (existingRack) {
          throw new Error("A rack with this name already exists in that block");
        }

        const rack = {
          id: `rack-${seed.racks.length + 1}`,
          name,
          block,
          qrCode: buildRackQrCode(block, name),
          createdAt: nowIso(),
        };

        setSeed((current) => ({
          ...current,
          racks: current.racks.concat(rack),
        }));

        return {
          message: `Rack ${formatRackLabel(rack)} created`,
          rack,
        };
      },
      studentSetClothesCount(input) {
        const count = Math.max(0, Math.min(100, input.clothesCount));
        const noteValue = input.note?.trim() || null;
        let message = "Count synced";

        setSeed((current) => {
          const student = current.users.find((item) => item.id === current.currentUserId);
          if (!student || student.role !== "student") {
            throw new Error("Only student demo personas can update clothes count");
          }

          const nextSchedule = current.schedules
            .filter(
              (item) =>
                item.block === student.block &&
                item.roomNumber === student.roomNumber &&
                compareDate(item.serviceDate, toIsoDate(new Date())) >= 0,
            )
            .sort((left, right) => compareDate(left.serviceDate, right.serviceDate))[0];

          if (!nextSchedule) {
            throw new Error("No schedule found for this student");
          }

          const assignedTag = current.tags.find(
            (item) => item.assignedUserId === student.id && item.status === "assigned",
          );
          const existingOrder = current.orders.find(
            (item) => item.userId === student.id && item.serviceDate === nextSchedule.serviceDate,
          );

          if (existingOrder) {
            return {
              ...current,
              orders: current.orders.map((item) =>
                item.id === existingOrder.id ? { ...item, clothesCount: count, note: noteValue } : item,
              ),
            };
          }

          return {
            ...current,
            orders: current.orders.concat({
              id: `order-${current.orders.length + 1}`,
              userId: student.id,
              tagId: assignedTag?.id ?? null,
              serviceDate: nextSchedule.serviceDate,
              clothesCount: count,
              note: noteValue,
              status: "scheduled",
              submittedAt: null,
              washedAt: null,
              rackId: null,
              rackPlacedAt: null,
              collectedAt: null,
              collectedByUserId: null,
            }),
          };
        });

        return { message };
      },
      studentSetProxy(input) {
        let message = "Proxy updated";
        setSeed((current) => {
          const student = current.users.find((item) => item.id === current.currentUserId);
          if (!student || student.role !== "student") {
            throw new Error("Only student demo personas can manage proxies");
          }

          const nextProxies = current.proxies.map((item) =>
            item.ownerUserId === student.id ? { ...item, active: false } : item,
          );

          if (!input.registrationNumber?.trim()) {
            message = "Proxy removed";
            return {
              ...current,
              proxies: nextProxies,
            };
          }

          const proxyUser = current.users.find(
            (item) =>
              item.registrationNumber === input.registrationNumber?.trim().toUpperCase() &&
              item.role === "student",
          );

          if (!proxyUser) {
            throw new Error("Proxy student not found");
          }

          if (proxyUser.id === student.id) {
            throw new Error("You cannot assign yourself as proxy");
          }

          return {
            ...current,
            proxies: nextProxies.concat({
              id: `proxy-${current.proxies.length + 1}`,
              ownerUserId: student.id,
              proxyUserId: proxyUser.id,
              active: true,
            }),
          };
        });

        return { message };
      },
      studentCreateGrievance(input) {
        setSeed((current) => ({
          ...current,
          grievances: [
            {
              id: `grievance-${current.grievances.length + 1}`,
              userId: current.currentUserId,
              category: input.category,
              title: input.title.trim(),
              description: input.description.trim(),
              status: "open",
              adminNotes: null,
              createdAt: nowIso(),
            },
            ...current.grievances,
          ],
        }));

        return { message: "Issue submitted" };
      },
      createForumPost(input) {
        setSeed((current) => ({
          ...current,
          forumPosts: [
            {
              id: `forum-post-${current.forumPosts.length + 1}`,
              userId: current.currentUserId,
              title: input.title.trim(),
              description: input.description.trim(),
              proofImageUrl: input.proofImageUrl?.trim() || null,
              createdAt: nowIso(),
            },
            ...current.forumPosts,
          ],
        }));

        return { message: "Forum post published" };
      },
      replyToForumPost(input) {
        setSeed((current) => {
          const post = current.forumPosts.find((item) => item.id === input.postId);
          if (!post) {
            throw new Error("Forum post not found");
          }

          return {
            ...current,
            forumReplies: current.forumReplies.concat({
              id: `forum-reply-${current.forumReplies.length + 1}`,
              postId: input.postId,
              userId: current.currentUserId,
              body: input.body.trim(),
              createdAt: nowIso(),
            }),
          };
        });

        return { message: "Reply added" };
      },
      workerProcessLaundry(input) {
        const tagCode = input.tagCode.trim().toUpperCase();
        const tag = seed.tags.find((item) => item.code === tagCode);
        if (!tag?.assignedUserId || tag.status !== "assigned") {
          throw new Error("This tag is not assigned");
        }

        const owner = seed.users.find((item) => item.id === tag.assignedUserId);
        if (!owner) {
          throw new Error("Student profile is missing");
        }

        const processingOrder = [...seed.orders]
          .filter(
            (item) =>
              item.userId === owner.id && (item.status === "submitted" || item.status === "washed"),
          )
          .sort((left, right) => compareDate(right.serviceDate, left.serviceDate))[0];

        if (input.mode === "submission") {
          if (!owner.block || !owner.roomNumber) {
            throw new Error("Student profile is incomplete");
          }

          const today = toIsoDate(new Date());
          const schedule = seed.schedules.find(
            (item) =>
              item.serviceDate === today &&
              item.block === owner.block &&
              item.roomNumber === owner.roomNumber,
          );

          if (!schedule) {
            throw new Error("Today is not this student's laundry day");
          }

          const existingOrder = seed.orders.find(
            (item) => item.userId === owner.id && item.serviceDate === today,
          );
          const scannedAt = nowIso();
          let nextSeed = seed;
          let result: DemoAppContextValue["workerProcessLaundry"] extends (...args: any[]) => infer T ? T : never = {
            message: "Laundry submitted successfully",
            stage: "submitted",
            studentName: owner.name,
            note: existingOrder?.note ?? null,
          };

          if (!existingOrder || existingOrder.status === "scheduled") {
            const orderId = existingOrder?.id ?? `order-${seed.orders.length + 1}`;
            nextSeed = {
              ...seed,
              orders: existingOrder
                ? seed.orders.map((item) =>
                    item.id === existingOrder.id
                      ? {
                          ...item,
                          tagId: tag.id,
                          status: "submitted",
                          submittedAt: scannedAt,
                          washedAt: null,
                          rackId: null,
                          rackPlacedAt: null,
                        }
                      : item,
                  )
                : seed.orders.concat({
                    id: orderId,
                    userId: owner.id,
                    tagId: tag.id,
                    serviceDate: today,
                    clothesCount: 0,
                    note: null,
                    status: "submitted",
                    submittedAt: scannedAt,
                    washedAt: null,
                    rackId: null,
                    rackPlacedAt: null,
                    collectedAt: null,
                    collectedByUserId: null,
                  }),
              recentScans: [
                {
                  id: `scan-${seed.recentScans.length + 1}`,
                  stage: "submitted" as const,
                  message: "Laundry submitted successfully",
                  studentName: owner.name,
                  tagCode,
                  note: existingOrder?.note ?? null,
                  createdAt: scannedAt,
                },
                ...seed.recentScans,
              ].slice(0, 8),
            };
          } else if (existingOrder.status === "submitted") {
            throw new Error(
              existingOrder.washedAt
                ? "Laundry is already marked washed. Switch to keep in rack mode next."
                : "Laundry has already been submitted",
            );
          } else if (existingOrder.status === "washed") {
            throw new Error(
              existingOrder.rackId
                ? `Laundry is already on rack ${formatRackLabel(
                  seed.racks.find((item) => item.id === existingOrder.rackId) ?? {
                    block: owner.block ?? "",
                    name: "assigned",
                  },
                )}`
                : "Laundry is already washed. Scan the rack next.",
            );
          } else {
            throw new Error("This cycle has already been collected");
          }

          if (nextSeed !== seed) {
            setSeed(nextSeed);
          }

          return result;
        }

        if (!processingOrder) {
          throw new Error("No submitted laundry bag is waiting for washing");
        }

        if (processingOrder.status === "washed" || processingOrder.washedAt) {
          throw new Error(
            processingOrder.rackId
              ? `Laundry is already on rack ${formatRackLabel(
                seed.racks.find((item) => item.id === processingOrder.rackId) ?? {
                  block: owner.block ?? "",
                  name: "assigned",
                },
              )}`
              : "Laundry is already marked washed. Switch to keep in rack mode next.",
          );
        }

        const washedAt = nowIso();
        setSeed((current) => ({
          ...current,
          orders: current.orders.map((item) =>
            item.id === processingOrder.id
              ? {
                  ...item,
                  tagId: tag.id,
                  washedAt,
                }
              : item,
          ),
          recentScans: [
            {
              id: `scan-${current.recentScans.length + 1}`,
              stage: "washing" as const,
              message: "Laundry marked washed",
              studentName: owner.name,
              tagCode,
              note: processingOrder.note ?? null,
              createdAt: washedAt,
            },
            ...current.recentScans,
          ].slice(0, 8),
        }));

        return {
          message: "Laundry marked washed. Scan the rack next.",
          stage: "washing",
          studentName: owner.name,
          note: processingOrder.note ?? null,
        };
      },
      workerPlaceLaundryOnRack(input) {
        const tagCode = input.tagCode.trim().toUpperCase();
        const rackQrCode = input.rackQrCode.trim().toUpperCase();
        const tag = seed.tags.find((item) => item.code === tagCode);
        if (!tag?.assignedUserId || tag.status !== "assigned") {
          throw new Error("This tag is not assigned");
        }

        const owner = seed.users.find((item) => item.id === tag.assignedUserId);
        if (!owner) {
          throw new Error("Student profile is missing");
        }

        const rack = seed.racks.find((item) => item.qrCode === rackQrCode);
        if (!rack) {
          throw new Error("Rack QR is not mapped to any rack");
        }

        const processingOrder = [...seed.orders]
          .filter(
            (item) =>
              item.userId === owner.id && (item.status === "submitted" || item.status === "washed"),
          )
          .sort((left, right) => compareDate(right.serviceDate, left.serviceDate))[0];

        if (!processingOrder) {
          throw new Error("No washed laundry bag is waiting for rack placement");
        }

        if (!processingOrder.washedAt && processingOrder.status !== "washed") {
          throw new Error("Use washing mode before keeping this bag on a rack");
        }

        if (processingOrder.rackId) {
          const existingRack = seed.racks.find((item) => item.id === processingOrder.rackId);
          throw new Error(
            `Laundry is already on rack ${formatRackLabel(existingRack ?? rack)}`,
          );
        }

        const rackPlacedAt = nowIso();
        const rackLabel = formatRackLabel(rack);
        setSeed((current) => ({
          ...current,
          orders: current.orders.map((item) =>
            item.id === processingOrder.id
              ? {
                  ...item,
                  tagId: tag.id,
                  status: "washed",
                  washedAt: item.washedAt ?? rackPlacedAt,
                  rackId: rack.id,
                  rackPlacedAt,
                }
              : item,
          ),
          recentScans: [
            {
              id: `scan-${current.recentScans.length + 1}`,
              stage: "rack" as const,
              message: `Laundry kept on rack ${rackLabel}`,
              studentName: owner.name,
              tagCode,
              note: processingOrder.note ?? null,
              rackLabel,
              createdAt: rackPlacedAt,
            },
            ...current.recentScans,
          ].slice(0, 8),
          notifications: [
            {
              id: `notification-${current.notifications.length + 1}`,
              userId: owner.id,
              title: "Laundry ready to collect",
              body: `Your bag ${tagCode} is ready for collection on rack ${rackLabel}.`,
              createdAt: rackPlacedAt,
            },
            ...current.notifications,
          ],
        }));

        return {
          message: `Laundry kept on rack ${rackLabel}`,
          stage: "rack",
          studentName: owner.name,
          rackLabel,
          note: processingOrder.note ?? null,
        };
      },
      studentCollectLaundry(input) {
        const tagCode = input.tagCode.trim().toUpperCase();
        const tag = seed.tags.find((item) => item.code === tagCode);
        if (!tag?.assignedUserId) {
          throw new Error("This tag is not assigned");
        }

        const isOwner = tag.assignedUserId === seed.currentUserId;
        const proxy = seed.proxies.find(
          (item) =>
            item.ownerUserId === tag.assignedUserId &&
            item.proxyUserId === seed.currentUserId &&
            item.active,
        );

        if (!isOwner && !proxy) {
          throw new Error("Not your bag");
        }

        let collectedBy: "owner" | "proxy" = "owner";
        collectedBy = isOwner ? "owner" : "proxy";

        const washedOrder = seed.orders
          .filter(
            (item) => item.userId === tag.assignedUserId && item.status === "washed" && !!item.rackId,
          )
          .sort((left, right) => compareDate(right.serviceDate, left.serviceDate))[0];

        if (!washedOrder) {
          throw new Error("No rack-ready laundry is available for collection");
        }

        setSeed({
          ...seed,
          orders: seed.orders.map((item) =>
            item.id === washedOrder.id
              ? {
                  ...item,
                  status: "collected",
                  collectedAt: nowIso(),
                  collectedByUserId: seed.currentUserId,
                }
              : item,
          ),
          recentScans: [
            {
              id: `scan-${seed.recentScans.length + 1}`,
              stage: "collected" as const,
              message: "Laundry collected successfully",
              studentName: seed.users.find((item) => item.id === tag.assignedUserId)?.name ?? "Student",
              tagCode,
              note: washedOrder.note ?? null,
              createdAt: nowIso(),
            },
            ...seed.recentScans,
          ].slice(0, 8),
        });

        return {
          message: "Laundry collected successfully",
          collectedBy,
        };
      },
    };
  }, [seed]);

  return <DemoAppContext.Provider value={value}>{children}</DemoAppContext.Provider>;
}

export function useDemoApp() {
  const value = useContext(DemoAppContext);
  if (!value) {
    throw new Error("useDemoApp must be used within DemoAppProvider");
  }
  return value;
}
