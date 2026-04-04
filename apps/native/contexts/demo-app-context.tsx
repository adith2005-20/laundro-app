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

type DemoOrder = {
  id: string;
  userId: string;
  tagId: string | null;
  serviceDate: string;
  clothesCount: number;
  status: LaundryStatus;
  submittedAt: string | null;
  washedAt: string | null;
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
  stage: "submitted" | "washed" | "collected";
  message: string;
  studentName: string;
  tagCode: string;
  createdAt: string;
};

type DemoSeed = {
  users: DemoUser[];
  tags: DemoTag[];
  schedules: DemoSchedule[];
  orders: DemoOrder[];
  proxies: DemoProxy[];
  grievances: DemoGrievance[];
  notifications: DemoNotification[];
  recentScans: DemoScanEvent[];
  currentUserId: string;
};

type DemoAppContextValue = {
  currentUser: DemoUser;
  users: DemoUser[];
  tags: DemoTag[];
  schedules: DemoSchedule[];
  orders: DemoOrder[];
  proxies: DemoProxy[];
  grievances: DemoGrievance[];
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
  adminUpdateGrievanceStatus: (input: {
    grievanceId: string;
    status: GrievanceStatus;
    adminNotes?: string;
  }) => { message: string };
  studentSetClothesCount: (input: { clothesCount: number }) => { message: string };
  studentSetProxy: (input: { registrationNumber?: string }) => { message: string };
  studentCreateGrievance: (input: {
    category: GrievanceCategory;
    title: string;
    description: string;
  }) => { message: string };
  workerScanLaundry: (input: { tagCode: string }) => {
    message: string;
    stage: "submitted" | "washed";
    shouldNotifyStudent: boolean;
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

function buildSeed(): DemoSeed {
  const today = new Date();
  const academicYear = `${today.getFullYear()}-${String((today.getFullYear() + 1) % 100).padStart(2, "0")}`;

  const ownerId = "student-owner";
  const proxyId = "student-proxy";
  const workerId = "worker-1";
  const adminId = "admin-1";
  const todayServiceDate = toIsoDate(today);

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
        id: "schedule-next",
        academicYear,
        serviceDate: toIsoDate(addDays(today, 7)),
        block: "A",
        roomNumber: "101",
      },
      {
        id: "schedule-proxy",
        academicYear,
        serviceDate: toIsoDate(addDays(today, 2)),
        block: "A",
        roomNumber: "118",
      },
    ],
    orders: [
      {
        id: "order-1",
        userId: ownerId,
        tagId: "tag-1",
        serviceDate: todayServiceDate,
        clothesCount: 6,
        status: "scheduled",
        submittedAt: null,
        washedAt: null,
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
    ],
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
      orders: seed.orders,
      proxies: seed.proxies,
      grievances: seed.grievances,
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
        const student = seed.users.find(
          (item) => item.registrationNumber === registrationNumber && item.role === "student",
        );
        if (!student) {
          throw new Error("Student not found for that registration number");
        }

        const existingTag = seed.tags.find((item) => item.code === tagCode);
        const nextTags = existingTag
          ? seed.tags.map((item) =>
              item.id === existingTag.id
                ? {
                    ...item,
                    assignedUserId: student.id,
                    status: "assigned" as const,
                    academicYear: input.academicYear,
                    assignedAt: nowIso(),
                  }
                : item,
            )
          : seed.tags.concat({
              id: `tag-${seed.tags.length + 1}`,
              code: tagCode,
              academicYear: input.academicYear,
              status: "assigned",
              assignedUserId: student.id,
              assignedAt: nowIso(),
            });

        setSeed((current) => ({
          ...current,
          tags: nextTags,
        }));

        return { message: `${tagCode} assigned to ${student.name}` };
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
      studentSetClothesCount(input) {
        const count = Math.max(0, Math.min(100, input.clothesCount));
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
                item.id === existingOrder.id ? { ...item, clothesCount: count } : item,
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
              status: "scheduled",
              submittedAt: null,
              washedAt: null,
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
      workerScanLaundry(input) {
        const tagCode = input.tagCode.trim().toUpperCase();
        const tag = seed.tags.find((item) => item.code === tagCode);
        if (!tag?.assignedUserId || tag.status !== "assigned") {
          throw new Error("This tag is not assigned");
        }

        const owner = seed.users.find((item) => item.id === tag.assignedUserId);
        if (!owner?.block || !owner.roomNumber) {
          throw new Error("Student profile is incomplete");
        }

        const today = toIsoDate(new Date());
        const schedule = seed.schedules.find(
          (item) => item.serviceDate === today && item.block === owner.block && item.roomNumber === owner.roomNumber,
        );
        if (!schedule) {
          throw new Error("Today is not this student's laundry day");
        }

        const existingOrder = seed.orders.find((item) => item.userId === owner.id && item.serviceDate === today);
        let nextSeed = seed;
        let result: DemoAppContextValue["workerScanLaundry"] extends (...args: any[]) => infer T ? T : never = {
          message: "Laundry submitted successfully",
          stage: "submitted",
          shouldNotifyStudent: false,
        };
        if (!existingOrder || existingOrder.status === "scheduled") {
          const orderId = existingOrder?.id ?? `order-${seed.orders.length + 1}`;
          result = {
            message: "Laundry submitted successfully",
            stage: "submitted",
            shouldNotifyStudent: false,
          };

          nextSeed = {
            ...seed,
            orders: existingOrder
              ? seed.orders.map((item) =>
                  item.id === existingOrder.id
                    ? {
                        ...item,
                        tagId: tag.id,
                        status: "submitted",
                        submittedAt: nowIso(),
                      }
                    : item,
                )
              : seed.orders.concat({
                  id: orderId,
                  userId: owner.id,
                  tagId: tag.id,
                  serviceDate: today,
                  clothesCount: 0,
                  status: "submitted",
                  submittedAt: nowIso(),
                  washedAt: null,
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
                createdAt: nowIso(),
              },
              ...seed.recentScans,
            ].slice(0, 8),
          };
        } else if (existingOrder.status === "submitted") {
          result = {
            message: "Laundry marked as washed",
            stage: "washed",
            shouldNotifyStudent: true,
          };

          nextSeed = {
            ...seed,
            orders: seed.orders.map((item) =>
              item.id === existingOrder.id
                ? {
                    ...item,
                    status: "washed",
                    washedAt: nowIso(),
                  }
                : item,
            ),
            recentScans: [
              {
                id: `scan-${seed.recentScans.length + 1}`,
                stage: "washed" as const,
                message: "Laundry marked as washed",
                studentName: owner.name,
                tagCode,
                createdAt: nowIso(),
              },
              ...seed.recentScans,
            ].slice(0, 8),
            notifications: [
              {
                id: `notification-${seed.notifications.length + 1}`,
                userId: owner.id,
                title: "Laundry washed",
                body: `Your bag ${tagCode} is washed and ready for collection.`,
                createdAt: nowIso(),
              },
              ...seed.notifications,
            ],
          };
        } else if (existingOrder.status === "washed") {
          result = {
            message: "Laundry is already marked as washed",
            stage: "washed",
            shouldNotifyStudent: false,
          };
        } else {
          throw new Error("This bag has already been collected");
        }

        if (nextSeed !== seed) {
          setSeed(nextSeed);
        }

        return result;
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
          .filter((item) => item.userId === tag.assignedUserId && item.status === "washed")
          .sort((left, right) => compareDate(right.serviceDate, left.serviceDate))[0];

        if (!washedOrder) {
          throw new Error("No washed laundry is ready for collection");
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
