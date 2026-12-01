CREATE INDEX IF NOT EXISTS "order_item_addons_order_item_idx" ON "order_item_addons" USING btree ("order_item_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "product_addon_groups_product_idx" ON "product_addon_groups" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "product_addon_options_group_idx" ON "product_addon_options" USING btree ("group_id");
