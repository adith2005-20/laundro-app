import { relations } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { user } from "./auth";

export const laundryTagStatusEnum = pgEnum("laundry_tag_status", [
  "unassigned",
  "assigned",
  "lost",
]);

export const laundryOrderStatusEnum = pgEnum("laundry_order_status", [
  "scheduled",
  "submitted",
  "washed",
  "collected",
]);

export const laundryOrderSourceEnum = pgEnum("laundry_order_source", [
  "scheduled",
  "open_slot",
]);

export const laundryOpenSlotBookingStatusEnum = pgEnum("laundry_open_slot_booking_status", [
  "booked",
  "used",
  "cancelled",
]);

export const grievanceCategoryEnum = pgEnum("grievance_category", [
  "general",
  "missing_clothes",
]);

export const grievanceStatusEnum = pgEnum("grievance_status", [
  "open",
  "in_progress",
  "resolved",
]);

export const notificationEventTypeEnum = pgEnum("notification_event_type", [
  "pending_drop",
  "washed_ready",
]);

export const laundryTag = pgTable(
  "laundry_tag",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull().unique(),
    status: laundryTagStatusEnum("status").notNull().default("unassigned"),
    academicYear: text("academic_year").notNull(),
    assignedUserId: text("assigned_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    assignedByUserId: text("assigned_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    assignedAt: timestamp("assigned_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("laundry_tag_assigned_user_idx").on(table.assignedUserId),
    index("laundry_tag_status_idx").on(table.status),
  ],
);

export const laundrySchedule = pgTable(
  "laundry_schedule",
  {
    id: text("id").primaryKey(),
    academicYear: text("academic_year").notNull(),
    serviceDate: date("service_date").notNull(),
    block: text("block").notNull(),
    roomNumber: text("room_number").notNull(),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("laundry_schedule_service_date_idx").on(table.serviceDate),
    uniqueIndex("laundry_schedule_unique_room_day_idx").on(
      table.academicYear,
      table.serviceDate,
      table.block,
      table.roomNumber,
    ),
  ],
);

export const laundryRack = pgTable(
  "laundry_rack",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    block: text("block").notNull(),
    qrCode: text("qr_code").notNull().unique(),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("laundry_rack_block_idx").on(table.block),
    uniqueIndex("laundry_rack_name_block_idx").on(table.name, table.block),
  ],
);

export const laundryOrder = pgTable(
  "laundry_order",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    tagId: text("tag_id").references(() => laundryTag.id, { onDelete: "set null" }),
    serviceDate: date("service_date").notNull(),
    clothesCount: integer("clothes_count").notNull().default(0),
    note: text("note"),
    source: laundryOrderSourceEnum("source").notNull().default("scheduled"),
    status: laundryOrderStatusEnum("status").notNull().default("scheduled"),
    submittedAt: timestamp("submitted_at"),
    washedAt: timestamp("washed_at"),
    rackId: text("rack_id").references(() => laundryRack.id, { onDelete: "set null" }),
    rackPlacedAt: timestamp("rack_placed_at"),
    collectedAt: timestamp("collected_at"),
    collectedByUserId: text("collected_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("laundry_order_user_idx").on(table.userId),
    index("laundry_order_status_idx").on(table.status),
    index("laundry_order_rack_idx").on(table.rackId),
    uniqueIndex("laundry_order_user_service_date_idx").on(table.userId, table.serviceDate),
  ],
);

export const laundryOpenSlot = pgTable(
  "laundry_open_slot",
  {
    id: text("id").primaryKey(),
    academicYear: text("academic_year").notNull(),
    serviceDate: date("service_date").notNull(),
    capacity: integer("capacity").notNull().default(0),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("laundry_open_slot_service_date_idx").on(table.serviceDate),
    uniqueIndex("laundry_open_slot_unique_day_idx").on(table.academicYear, table.serviceDate),
  ],
);

export const laundryOpenSlotBooking = pgTable(
  "laundry_open_slot_booking",
  {
    id: text("id").primaryKey(),
    slotId: text("slot_id")
      .notNull()
      .references(() => laundryOpenSlot.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    serviceDate: date("service_date").notNull(),
    status: laundryOpenSlotBookingStatusEnum("status").notNull().default("booked"),
    orderId: text("order_id").references(() => laundryOrder.id, { onDelete: "set null" }),
    usedAt: timestamp("used_at"),
    cancelledAt: timestamp("cancelled_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("laundry_open_slot_booking_user_idx").on(table.userId),
    index("laundry_open_slot_booking_slot_idx").on(table.slotId),
    index("laundry_open_slot_booking_service_date_idx").on(table.serviceDate),
    index("laundry_open_slot_booking_status_idx").on(table.status),
    uniqueIndex("laundry_open_slot_booking_user_day_idx").on(table.userId, table.serviceDate),
  ],
);

export const laundryProxy = pgTable(
  "laundry_proxy",
  {
    id: text("id").primaryKey(),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    proxyUserId: text("proxy_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("laundry_proxy_owner_idx").on(table.ownerUserId),
    index("laundry_proxy_proxy_idx").on(table.proxyUserId),
  ],
);

export const grievance = pgTable(
  "grievance",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    category: grievanceCategoryEnum("category").notNull().default("general"),
    title: text("title").notNull(),
    description: text("description").notNull(),
    status: grievanceStatusEnum("status").notNull().default("open"),
    adminNotes: text("admin_notes"),
    resolvedAt: timestamp("resolved_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("grievance_user_idx").on(table.userId),
    index("grievance_status_idx").on(table.status),
    index("grievance_category_idx").on(table.category),
  ],
);

export const notificationDevice = pgTable(
  "notification_device",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    expoPushToken: text("expo_push_token").notNull().unique(),
    active: boolean("active").notNull().default(true),
    lastRegisteredAt: timestamp("last_registered_at").defaultNow().notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("notification_device_user_idx").on(table.userId),
    index("notification_device_active_idx").on(table.active),
  ],
);

export const notificationDelivery = pgTable(
  "notification_delivery",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    orderId: text("order_id").references(() => laundryOrder.id, {
      onDelete: "cascade",
    }),
    serviceDate: date("service_date"),
    eventType: notificationEventTypeEnum("event_type").notNull(),
    dedupeKey: text("dedupe_key").notNull().unique(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    providerStatus: text("provider_status"),
    providerTicketId: text("provider_ticket_id"),
    errorMessage: text("error_message"),
    sentAt: timestamp("sent_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("notification_delivery_user_idx").on(table.userId),
    index("notification_delivery_event_idx").on(table.eventType),
    index("notification_delivery_service_date_idx").on(table.serviceDate),
  ],
);

export const forumPost = pgTable(
  "forum_post",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull(),
    proofImageUrl: text("proof_image_url"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("forum_post_user_idx").on(table.userId),
    index("forum_post_created_at_idx").on(table.createdAt),
  ],
);

export const forumReply = pgTable(
  "forum_reply",
  {
    id: text("id").primaryKey(),
    postId: text("post_id")
      .notNull()
      .references(() => forumPost.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("forum_reply_post_idx").on(table.postId),
    index("forum_reply_user_idx").on(table.userId),
    index("forum_reply_created_at_idx").on(table.createdAt),
  ],
);

export const laundryTagRelations = relations(laundryTag, ({ one, many }) => ({
  assignedUser: one(user, {
    fields: [laundryTag.assignedUserId],
    references: [user.id],
  }),
  assignedByUser: one(user, {
    fields: [laundryTag.assignedByUserId],
    references: [user.id],
  }),
  orders: many(laundryOrder),
}));

export const laundryScheduleRelations = relations(laundrySchedule, ({ one }) => ({
  createdByUser: one(user, {
    fields: [laundrySchedule.createdByUserId],
    references: [user.id],
  }),
}));

export const laundryRackRelations = relations(laundryRack, ({ one, many }) => ({
  createdByUser: one(user, {
    fields: [laundryRack.createdByUserId],
    references: [user.id],
  }),
  orders: many(laundryOrder),
}));

export const laundryOrderRelations = relations(laundryOrder, ({ one }) => ({
  user: one(user, {
    fields: [laundryOrder.userId],
    references: [user.id],
  }),
  tag: one(laundryTag, {
    fields: [laundryOrder.tagId],
    references: [laundryTag.id],
  }),
  rack: one(laundryRack, {
    fields: [laundryOrder.rackId],
    references: [laundryRack.id],
  }),
  collectedByUser: one(user, {
    fields: [laundryOrder.collectedByUserId],
    references: [user.id],
  }),
}));

export const laundryProxyRelations = relations(laundryProxy, ({ one }) => ({
  ownerUser: one(user, {
    fields: [laundryProxy.ownerUserId],
    references: [user.id],
  }),
  proxyUser: one(user, {
    fields: [laundryProxy.proxyUserId],
    references: [user.id],
  }),
}));

export const grievanceRelations = relations(grievance, ({ one }) => ({
  user: one(user, {
    fields: [grievance.userId],
    references: [user.id],
  }),
}));

export const forumPostRelations = relations(forumPost, ({ one, many }) => ({
  user: one(user, {
    fields: [forumPost.userId],
    references: [user.id],
  }),
  replies: many(forumReply),
}));

export const forumReplyRelations = relations(forumReply, ({ one }) => ({
  post: one(forumPost, {
    fields: [forumReply.postId],
    references: [forumPost.id],
  }),
  user: one(user, {
    fields: [forumReply.userId],
    references: [user.id],
  }),
}));
