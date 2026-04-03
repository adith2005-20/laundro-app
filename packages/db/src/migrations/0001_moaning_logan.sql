CREATE TYPE "public"."grievance_category" AS ENUM('general', 'missing_clothes');--> statement-breakpoint
CREATE TYPE "public"."grievance_status" AS ENUM('open', 'in_progress', 'resolved');--> statement-breakpoint
CREATE TYPE "public"."laundry_order_status" AS ENUM('scheduled', 'submitted', 'washed', 'collected');--> statement-breakpoint
CREATE TYPE "public"."laundry_tag_status" AS ENUM('unassigned', 'assigned', 'lost');--> statement-breakpoint
CREATE TABLE "grievance" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"category" "grievance_category" DEFAULT 'general' NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"status" "grievance_status" DEFAULT 'open' NOT NULL,
	"admin_notes" text,
	"resolved_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "laundry_order" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"tag_id" text,
	"service_date" date NOT NULL,
	"clothes_count" integer DEFAULT 0 NOT NULL,
	"status" "laundry_order_status" DEFAULT 'scheduled' NOT NULL,
	"submitted_at" timestamp,
	"washed_at" timestamp,
	"collected_at" timestamp,
	"collected_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "laundry_proxy" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_user_id" text NOT NULL,
	"proxy_user_id" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "laundry_schedule" (
	"id" text PRIMARY KEY NOT NULL,
	"academic_year" text NOT NULL,
	"service_date" date NOT NULL,
	"block" text NOT NULL,
	"room_number" text NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "laundry_tag" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"status" "laundry_tag_status" DEFAULT 'unassigned' NOT NULL,
	"academic_year" text NOT NULL,
	"assigned_user_id" text,
	"assigned_by_user_id" text,
	"assigned_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "laundry_tag_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "registration_number" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "block" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "room_number" text;--> statement-breakpoint
ALTER TABLE "grievance" ADD CONSTRAINT "grievance_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "laundry_order" ADD CONSTRAINT "laundry_order_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "laundry_order" ADD CONSTRAINT "laundry_order_tag_id_laundry_tag_id_fk" FOREIGN KEY ("tag_id") REFERENCES "public"."laundry_tag"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "laundry_order" ADD CONSTRAINT "laundry_order_collected_by_user_id_user_id_fk" FOREIGN KEY ("collected_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "laundry_proxy" ADD CONSTRAINT "laundry_proxy_owner_user_id_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "laundry_proxy" ADD CONSTRAINT "laundry_proxy_proxy_user_id_user_id_fk" FOREIGN KEY ("proxy_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "laundry_schedule" ADD CONSTRAINT "laundry_schedule_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "laundry_tag" ADD CONSTRAINT "laundry_tag_assigned_user_id_user_id_fk" FOREIGN KEY ("assigned_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "laundry_tag" ADD CONSTRAINT "laundry_tag_assigned_by_user_id_user_id_fk" FOREIGN KEY ("assigned_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "grievance_user_idx" ON "grievance" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "grievance_status_idx" ON "grievance" USING btree ("status");--> statement-breakpoint
CREATE INDEX "grievance_category_idx" ON "grievance" USING btree ("category");--> statement-breakpoint
CREATE INDEX "laundry_order_user_idx" ON "laundry_order" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "laundry_order_status_idx" ON "laundry_order" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "laundry_order_user_service_date_idx" ON "laundry_order" USING btree ("user_id","service_date");--> statement-breakpoint
CREATE INDEX "laundry_proxy_owner_idx" ON "laundry_proxy" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "laundry_proxy_proxy_idx" ON "laundry_proxy" USING btree ("proxy_user_id");--> statement-breakpoint
CREATE INDEX "laundry_schedule_service_date_idx" ON "laundry_schedule" USING btree ("service_date");--> statement-breakpoint
CREATE UNIQUE INDEX "laundry_schedule_unique_room_day_idx" ON "laundry_schedule" USING btree ("academic_year","service_date","block","room_number");--> statement-breakpoint
CREATE INDEX "laundry_tag_assigned_user_idx" ON "laundry_tag" USING btree ("assigned_user_id");--> statement-breakpoint
CREATE INDEX "laundry_tag_status_idx" ON "laundry_tag" USING btree ("status");--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_registration_number_unique" UNIQUE("registration_number");