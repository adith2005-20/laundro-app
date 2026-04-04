CREATE TABLE "laundry_rack" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"block" text NOT NULL,
	"qr_code" text NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "laundry_rack_qr_code_unique" UNIQUE("qr_code")
);
--> statement-breakpoint
ALTER TABLE "laundry_order" ADD COLUMN "rack_id" text;--> statement-breakpoint
ALTER TABLE "laundry_order" ADD COLUMN "rack_placed_at" timestamp;--> statement-breakpoint
ALTER TABLE "laundry_rack" ADD CONSTRAINT "laundry_rack_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "laundry_order" ADD CONSTRAINT "laundry_order_rack_id_laundry_rack_id_fk" FOREIGN KEY ("rack_id") REFERENCES "public"."laundry_rack"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "laundry_rack_block_idx" ON "laundry_rack" USING btree ("block");--> statement-breakpoint
CREATE UNIQUE INDEX "laundry_rack_name_block_idx" ON "laundry_rack" USING btree ("name","block");--> statement-breakpoint
CREATE INDEX "laundry_order_rack_idx" ON "laundry_order" USING btree ("rack_id");
