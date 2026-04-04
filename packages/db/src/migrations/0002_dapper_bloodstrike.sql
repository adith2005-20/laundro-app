CREATE TYPE "public"."notification_event_type" AS ENUM('pending_drop', 'washed_ready');--> statement-breakpoint
CREATE TABLE "notification_delivery" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"order_id" text,
	"service_date" date,
	"event_type" "notification_event_type" NOT NULL,
	"dedupe_key" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"provider_status" text,
	"provider_ticket_id" text,
	"error_message" text,
	"sent_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "notification_delivery_dedupe_key_unique" UNIQUE("dedupe_key")
);
--> statement-breakpoint
CREATE TABLE "notification_device" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"expo_push_token" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"last_registered_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "notification_device_expo_push_token_unique" UNIQUE("expo_push_token")
);
--> statement-breakpoint
ALTER TABLE "notification_delivery" ADD CONSTRAINT "notification_delivery_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_delivery" ADD CONSTRAINT "notification_delivery_order_id_laundry_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."laundry_order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_device" ADD CONSTRAINT "notification_device_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notification_delivery_user_idx" ON "notification_delivery" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "notification_delivery_event_idx" ON "notification_delivery" USING btree ("event_type");--> statement-breakpoint
CREATE INDEX "notification_delivery_service_date_idx" ON "notification_delivery" USING btree ("service_date");--> statement-breakpoint
CREATE INDEX "notification_device_user_idx" ON "notification_device" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "notification_device_active_idx" ON "notification_device" USING btree ("active");