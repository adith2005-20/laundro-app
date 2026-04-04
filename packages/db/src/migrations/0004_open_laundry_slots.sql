CREATE TYPE "public"."laundry_order_source" AS ENUM('scheduled', 'open_slot');--> statement-breakpoint
CREATE TYPE "public"."laundry_open_slot_booking_status" AS ENUM('booked', 'used', 'cancelled');--> statement-breakpoint
ALTER TABLE "laundry_order" ADD COLUMN "source" "laundry_order_source" DEFAULT 'scheduled' NOT NULL;--> statement-breakpoint
CREATE TABLE "laundry_open_slot" (
	"id" text PRIMARY KEY NOT NULL,
	"academic_year" text NOT NULL,
	"service_date" date NOT NULL,
	"capacity" integer DEFAULT 0 NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "laundry_open_slot_booking" (
	"id" text PRIMARY KEY NOT NULL,
	"slot_id" text NOT NULL,
	"user_id" text NOT NULL,
	"service_date" date NOT NULL,
	"status" "laundry_open_slot_booking_status" DEFAULT 'booked' NOT NULL,
	"order_id" text,
	"used_at" timestamp,
	"cancelled_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "laundry_open_slot" ADD CONSTRAINT "laundry_open_slot_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "laundry_open_slot_booking" ADD CONSTRAINT "laundry_open_slot_booking_slot_id_laundry_open_slot_id_fk" FOREIGN KEY ("slot_id") REFERENCES "public"."laundry_open_slot"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "laundry_open_slot_booking" ADD CONSTRAINT "laundry_open_slot_booking_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "laundry_open_slot_booking" ADD CONSTRAINT "laundry_open_slot_booking_order_id_laundry_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."laundry_order"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "laundry_open_slot_service_date_idx" ON "laundry_open_slot" USING btree ("service_date");--> statement-breakpoint
CREATE UNIQUE INDEX "laundry_open_slot_unique_day_idx" ON "laundry_open_slot" USING btree ("academic_year","service_date");--> statement-breakpoint
CREATE INDEX "laundry_open_slot_booking_user_idx" ON "laundry_open_slot_booking" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "laundry_open_slot_booking_slot_idx" ON "laundry_open_slot_booking" USING btree ("slot_id");--> statement-breakpoint
CREATE INDEX "laundry_open_slot_booking_service_date_idx" ON "laundry_open_slot_booking" USING btree ("service_date");--> statement-breakpoint
CREATE INDEX "laundry_open_slot_booking_status_idx" ON "laundry_open_slot_booking" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "laundry_open_slot_booking_user_day_idx" ON "laundry_open_slot_booking" USING btree ("user_id","service_date");
