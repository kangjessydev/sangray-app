CREATE TABLE "po_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(150) NOT NULL,
	"description" text,
	"order_opens_at" timestamp with time zone NOT NULL,
	"order_closes_at" timestamp with time zone NOT NULL,
	"delivery_date" date NOT NULL,
	"delivery_notes" text,
	"max_quota" integer,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "po_batches_period_ck" CHECK ("po_batches"."order_closes_at" > "po_batches"."order_opens_at")
);
--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "po_batch_id" uuid;--> statement-breakpoint
CREATE INDEX "po_batches_active_idx" ON "po_batches" USING btree ("is_active","order_closes_at");--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_po_batch_id_po_batches_id_fk" FOREIGN KEY ("po_batch_id") REFERENCES "public"."po_batches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "products_po_batch_idx" ON "products" USING btree ("po_batch_id");