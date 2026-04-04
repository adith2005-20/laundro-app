import {
  getCurrentMonthKey,
  getScheduleCopy,
  getTodayDate,
  type LaundryStatus,
} from "@/lib/app-runtime";

type DemoRole = "student" | "worker" | "admin";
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
  note?: string | null;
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
  note?: string | null;
  rackLabel?: string | null;
  createdAt: string;
};

export type DemoSnapshot = {
  currentUser: DemoUser;
  users: DemoUser[];
  tags: DemoTag[];
  schedules: DemoSchedule[];
  racks: DemoRack[];
  orders: DemoOrder[];
  proxies: DemoProxy[];
  grievances: DemoGrievance[];
  notifications: DemoNotification[];
  recentScans: DemoScanEvent[];
};

type FallbackOrder = DemoOrder & {
  rackName: string | null;
  rackBlock: string | null;
  rackQrCode: string | null;
};

export type FallbackStudentSummary = {
  profile: DemoUser;
  tag: DemoTag | null;
  nextSchedule: DemoSchedule | null;
  latestOrder: FallbackOrder | null;
  proxy: {
    id: string;
    proxyUserId: string;
    proxyName: string;
    proxyRegistrationNumber: string | null;
  } | null;
  openGrievanceCount: number;
  statusCard: {
    headline: string;
    subheadline: string;
    status: LaundryStatus;
  };
};

export type FallbackWorkerBoard = {
  today: string;
  queue: Array<{
    studentId: string;
    studentName: string;
    registrationNumber: string | null;
    block: string;
    roomNumber: string;
    serviceDate: string;
    tagCode: string | null;
    orderId: string | null;
    orderStatus: LaundryStatus;
    clothesCount: number;
    submittedAt: string | null;
    washedAt: string | null;
    rackId: string | null;
    rackName: string | null;
    rackBlock: string | null;
    rackQrCode: string | null;
    rackPlacedAt: string | null;
    collectedAt: string | null;
  }>;
  recentActivity: Array<{
    orderId: string;
    studentName: string;
    registrationNumber: string | null;
    tagCode: string;
    status: "submitted" | "washed" | "collected";
    clothesCount: number;
    serviceDate: string;
    submittedAt: string | null;
    washedAt: string | null;
    rackPlacedAt: string | null;
    rackName: string | null;
    rackBlock: string | null;
    collectedAt: string | null;
    updatedAt: string;
    eventLabel: string;
  }>;
};

export type FallbackAdminTagRow = DemoTag & {
  studentName: string | null;
  registrationNumber: string | null;
  block: string | null;
  roomNumber: string | null;
};

export type FallbackAdminGrievance = DemoGrievance & {
  studentName: string;
  registrationNumber: string | null;
};

export type FallbackAdminStats = {
  users: number;
  students: number;
  workers: number;
  admins: number;
  tags: number;
  assignedTags: number;
  unassignedTags: number;
  lostTags: number;
  orders: number;
  scheduledOrders: number;
  submittedOrders: number;
  washedOrders: number;
  collectedOrders: number;
  openGrievances: number;
  missingClothesOpen: number;
  todaySchedules: number;
  todaySubmitted: number;
  todayWashed: number;
  todayCollected: number;
  activeProxies: number;
};

function compareDate(left: string, right: string) {
  return new Date(`${left}T00:00:00.000Z`).getTime() - new Date(`${right}T00:00:00.000Z`).getTime();
}

function pickStudent(snapshot: DemoSnapshot, preferredRegistrationNumber?: string | null) {
  return snapshot.users.find(
    (item) =>
      item.role === "student" &&
      item.registrationNumber &&
      preferredRegistrationNumber &&
      item.registrationNumber === preferredRegistrationNumber,
  ) ?? snapshot.users.find((item) => item.role === "student") ?? snapshot.currentUser;
}

export function buildStudentFallback(
  snapshot: DemoSnapshot,
  preferredRegistrationNumber?: string | null,
) {
  const student = pickStudent(snapshot, preferredRegistrationNumber);
  const tag = snapshot.tags.find(
    (item) => item.assignedUserId === student.id && item.status === "assigned",
  ) ?? null;
  const nextSchedule = snapshot.schedules
    .filter(
      (item) =>
        item.block === student.block &&
        item.roomNumber === student.roomNumber &&
        compareDate(item.serviceDate, getTodayDate()) >= 0,
    )
    .sort((left, right) => compareDate(left.serviceDate, right.serviceDate))[0] ?? null;
  const latestOrderBase = snapshot.orders
    .filter((item) => item.userId === student.id)
    .sort((left, right) => {
      const priority = (status: LaundryStatus) =>
        status === "washed" ? 0 : status === "submitted" ? 1 : status === "scheduled" ? 2 : 3;

      return priority(left.status) - priority(right.status)
        || compareDate(right.serviceDate, left.serviceDate);
    })[0] ?? null;
  const latestOrder = latestOrderBase
    ? {
        ...latestOrderBase,
        rackName: snapshot.racks.find((item) => item.id === latestOrderBase.rackId)?.name ?? null,
        rackBlock: snapshot.racks.find((item) => item.id === latestOrderBase.rackId)?.block ?? null,
        rackQrCode: snapshot.racks.find((item) => item.id === latestOrderBase.rackId)?.qrCode ?? null,
      }
    : null;
  const activeProxy = snapshot.proxies.find(
    (item) => item.ownerUserId === student.id && item.active,
  );
  const proxyUser = snapshot.users.find((item) => item.id === activeProxy?.proxyUserId);
  const grievances = snapshot.grievances.filter((item) => item.userId === student.id);
  const statusCard = getScheduleCopy(nextSchedule?.serviceDate ?? null);

  return {
    summary: {
      profile: student,
      tag,
      nextSchedule,
      latestOrder,
      proxy: activeProxy && proxyUser
        ? {
            id: activeProxy.id,
            proxyUserId: proxyUser.id,
            proxyName: proxyUser.name,
            proxyRegistrationNumber: proxyUser.registrationNumber,
          }
        : null,
      openGrievanceCount: grievances.filter((item) => item.status !== "resolved").length,
      statusCard: {
        ...statusCard,
        status:
          latestOrder?.status === "washed" && !latestOrder.rackId
            ? "submitted"
            : latestOrder?.status ?? "scheduled",
      },
    } satisfies FallbackStudentSummary,
    grievances,
    schedule: snapshot.schedules
      .filter(
        (item) => item.block === student.block && item.roomNumber === student.roomNumber,
      )
      .sort((left, right) => compareDate(left.serviceDate, right.serviceDate)),
    notifications: snapshot.notifications.filter((item) => item.userId === student.id),
    proxyUser,
  };
}

export function buildWorkerFallback(snapshot: DemoSnapshot): FallbackWorkerBoard {
  const today = getTodayDate();
  const queue = snapshot.schedules
    .filter((item) => item.serviceDate === today)
    .flatMap((schedule) =>
      snapshot.users
        .filter(
          (user) =>
            user.role === "student" &&
            user.block === schedule.block &&
            user.roomNumber === schedule.roomNumber,
        )
        .map((student) => {
          const order = snapshot.orders.find(
            (item) => item.userId === student.id && item.serviceDate === schedule.serviceDate,
          );
          const tag = snapshot.tags.find(
            (item) => item.assignedUserId === student.id && item.status === "assigned",
          );
          const rack = snapshot.racks.find((item) => item.id === order?.rackId);

          return {
            studentId: student.id,
            studentName: student.name,
            registrationNumber: student.registrationNumber,
            block: schedule.block,
            roomNumber: schedule.roomNumber,
            serviceDate: schedule.serviceDate,
            tagCode: tag?.code ?? null,
            orderId: order?.id ?? null,
            orderStatus: (order?.status ?? "scheduled") as LaundryStatus,
            clothesCount: order?.clothesCount ?? 0,
            submittedAt: order?.submittedAt ?? null,
            washedAt: order?.washedAt ?? null,
            rackId: order?.rackId ?? null,
            rackName: rack?.name ?? null,
            rackBlock: rack?.block ?? null,
            rackQrCode: rack?.qrCode ?? null,
            rackPlacedAt: order?.rackPlacedAt ?? null,
            collectedAt: order?.collectedAt ?? null,
          };
        }),
    );

  return {
    today,
    queue,
    recentActivity: snapshot.recentScans.map((scan) => ({
      orderId: scan.id,
      studentName: scan.studentName,
      registrationNumber: null,
      tagCode: scan.tagCode,
      status:
        scan.stage === "collected"
          ? "collected"
          : scan.stage === "rack"
            ? "washed"
            : "submitted",
      clothesCount: 0,
      serviceDate: today,
      submittedAt: scan.createdAt,
      washedAt: scan.createdAt,
      rackPlacedAt: scan.stage === "rack" ? scan.createdAt : null,
      rackName: scan.rackLabel ?? null,
      rackBlock: null,
      collectedAt: scan.createdAt,
      updatedAt: scan.createdAt,
      eventLabel: scan.message,
    })),
  };
}

export function buildAdminFallback(
  snapshot: DemoSnapshot,
  monthKey = getCurrentMonthKey(),
) {
  const tags: FallbackAdminTagRow[] = snapshot.tags.map((tag) => {
    const owner = snapshot.users.find((user) => user.id === tag.assignedUserId);
    return {
      ...tag,
      studentName: owner?.name ?? null,
      registrationNumber: owner?.registrationNumber ?? null,
      block: owner?.block ?? null,
      roomNumber: owner?.roomNumber ?? null,
    };
  });

  const grievances: FallbackAdminGrievance[] = snapshot.grievances.map((item) => ({
    ...item,
    studentName: snapshot.users.find((user) => user.id === item.userId)?.name ?? "Student",
    registrationNumber:
      snapshot.users.find((user) => user.id === item.userId)?.registrationNumber ?? null,
  }));

  const monthEntries = snapshot.schedules
    .filter((entry) => entry.serviceDate.startsWith(monthKey))
    .sort((left, right) => compareDate(left.serviceDate, right.serviceDate));
  const today = getTodayDate();

  return {
    users: snapshot.users,
    tags,
    grievances,
    monthEntries,
    stats: {
      users: snapshot.users.length,
      students: snapshot.users.filter((item) => item.role === "student").length,
      workers: snapshot.users.filter((item) => item.role === "worker").length,
      admins: snapshot.users.filter((item) => item.role === "admin").length,
      tags: snapshot.tags.length,
      assignedTags: snapshot.tags.filter((item) => item.status === "assigned").length,
      unassignedTags: snapshot.tags.filter((item) => item.status === "unassigned").length,
      lostTags: snapshot.tags.filter((item) => item.status === "lost").length,
      orders: snapshot.orders.length,
      scheduledOrders: snapshot.orders.filter((item) => item.status === "scheduled").length,
      submittedOrders: snapshot.orders.filter((item) => item.status === "submitted").length,
      washedOrders: snapshot.orders.filter((item) => item.status === "washed").length,
      collectedOrders: snapshot.orders.filter((item) => item.status === "collected").length,
      openGrievances: grievances.filter((item) => item.status !== "resolved").length,
      missingClothesOpen: grievances.filter(
        (item) => item.category === "missing_clothes" && item.status !== "resolved",
      ).length,
      todaySchedules: snapshot.schedules.filter((item) => item.serviceDate === today).length,
      todaySubmitted: snapshot.orders.filter(
        (item) => item.serviceDate === today && item.status === "submitted",
      ).length,
      todayWashed: snapshot.orders.filter(
        (item) => item.serviceDate === today && item.status === "washed",
      ).length,
      todayCollected: snapshot.orders.filter(
        (item) => item.serviceDate === today && item.status === "collected",
      ).length,
      activeProxies: snapshot.proxies.filter((item) => item.active).length,
    } satisfies FallbackAdminStats,
  };
}
