ALTER TABLE "products" ADD COLUMN "is_preorder" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "preorder_lead_days" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "preorder_note" varchar(150);--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_preorder_ck" CHECK ("products"."preorder_lead_days" >= 1);