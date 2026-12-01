# Kontrak Skema Database (`cafe_ordering`)

_Sumber Kebenaran: `src/database/schema.ts` & migrasi `src/database/migrations/0000_initial.sql` s/d `0015_fix_p1d_auth_lockout_and_courier_fk.sql`_  
_Terakhir diverifikasi: 2026-11-30 (PostgreSQL + Drizzle ORM v0.44.x, Perbaikan P1-D Fase 1A: lockout `admin_users`, FK `couriers.admin_user_id`, & least-privilege DB)_

## 1. Aturan Umum Database
- **Primary Key:** Seluruh tabel entitas utama (31 tabel; kecuali 2 tabel pivot `banner_products` & `banner_promotions`) menggunakan `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`. Total **33 tabel**.
- **Tipe Moneter (Rupiah):** Seluruh kolom uang menggunakan `BIGINT` (`bigint('...', { mode: 'bigint' })` di Drizzle). Dilarang menggunakan float/number biasa.
- **Tipe Waktu:** Seluruh timestamp menggunakan `TIMESTAMPTZ` (`withTimezone: true`, UTC di DB, ditampilkan dalam `Asia/Jakarta`).
- **Ekstensi PostgreSQL Wajib:** `pgcrypto` dan `btree_gist`.

---

## 2. Daftar Tabel, Relasi & Constraints (31 Tabel)

### A. Domain Auth & Konfigurasi
1. **`admin_users`**
   - Kolom: `id`, `email` (varchar 254), `password_hash`, `full_name` (varchar 120), `role` (`'owner'|'manager'|'staff'|'courier'`), `is_active`, `token_version` (`integer NOT NULL DEFAULT 0`, revokasi sesi server-side), `failed_login_attempts` (`integer NOT NULL DEFAULT 0`), `locked_until` (`timestamptz`, nullable), `password_changed_at` (`timestamptz`, nullable), `last_login_at`, `created_at`, `updated_at`.
   - Index/Constraint: `admin_users_email_uq` (`UNIQUE lower(email)`), `admin_users_role_ck`, `admin_users_security_ck` (`token_version >= 0 AND failed_login_attempts >= 0 AND char_length(trim(password_hash)) > 0`).
2. **`app_settings`**
   - Kolom: `id`, `key` (varchar 100, UNIQUE), `value` (jsonb), `value_type` (varchar 30), `updated_at`.

### B. Domain Katalog & Pre-Order (`catalog` / `po_batches`)
3. **`categories`**
   - Kolom: `id`, `name` (100), `slug` (120, UNIQUE), `description`, `image_path`, `sort_order` (default 0), `is_active` (default true), `created_at`, `updated_at`.
4. **`po_batches`**
   - Kolom: `id`, `name` (150), `description`, `order_opens_at`, `order_closes_at`, `delivery_date` (date), `delivery_notes`, `max_quota`, `is_active` (default true), `created_at`, `updated_at`.
   - Index/Constraint: `po_batches_active_idx` (`is_active, order_closes_at`), `po_batches_period_ck` (`order_closes_at > order_opens_at`).
5. **`products`**
   - Kolom: `id`, `category_id` (FK → `categories.id` `ON DELETE SET NULL`), `po_batch_id` (FK → `po_batches.id` `ON DELETE SET NULL`), `name` (150), `slug` (180, UNIQUE), `description`, `image_path`, `price` (bigint >= 0), `original_price` (bigint >= 0, nullable), `badge` (varchar 60, nullable), `tag` (varchar 60, nullable), `prep_time` (varchar 40, nullable), `nutrition_note` (text, nullable), `is_available` (default true), `is_active` (default true), `is_preorder` (default false), `preorder_lead_days` (int >= 1, default 1), `preorder_note` (varchar 150, nullable), `sort_order` (default 0), `created_at`, `updated_at`.
   - Index: `products_slug_uq`, `products_category_active_idx` (`category_id, is_active`), `products_po_batch_idx` (`po_batch_id`).
6. **`product_variants`**
   - Kolom: `id`, `product_id` (FK → `products.id` `ON DELETE CASCADE`), `name` (100), `price_adjustment` (bigint, default 0), `icon` (varchar 60, nullable), `is_available` (default true), `created_at`, `updated_at`.
   - Index: `product_variants_product_name_uq` (`UNIQUE(product_id, name)`).
7. **`product_addon_groups`**
   - Kolom: `id`, `product_id` (FK → `products.id` `ON DELETE CASCADE`), `name` (100), `min_selections` (int >= 0, default 0), `max_selections` (int >= `min_selections`, default 1), `display_type` (varchar 20, `'tab'|'radio'|'checkbox'`, default `'radio'`), `visible_variant_ids` (jsonb `string[]`, nullable), `sort_order`, `is_active`, `created_at`, `updated_at`.
   - Index/Constraint: `product_addon_groups_product_idx` (`product_id`), `product_addon_groups_selection_ck`, `product_addon_groups_display_type_ck`.
8. **`product_addon_options`**
   - Kolom: `id`, `group_id` (FK → `product_addon_groups.id` `ON DELETE CASCADE`), `name` (100), `price` (bigint >= 0, default 0), `description` (text, nullable), `badge` (varchar 60, nullable), `icon` (varchar 60, nullable), `is_available`, `sort_order`, `created_at`, `updated_at`.
   - Index: `product_addon_options_group_idx` (`group_id`).

### C. Domain Jam Operasional & Aturan Pickup (`operations`)
9. **`business_hours`**
   - Kolom: `id`, `day_of_week` (smallint 1..7, UNIQUE), `open_time` (time), `close_time` (time), `closes_next_day` (bool), `is_closed` (bool).
   - Constraint: `business_hours_window_ck` (validasi jam buka/tutup termasuk lintas tengah malam).
10. **`business_exceptions`**
    - Kolom: `id`, `exception_date` (date, UNIQUE), `is_closed`, `open_time`, `close_time`, `closes_next_day`, `reason` (200).
    - Constraint: `business_exceptions_window_ck`.
11. **`pickup_slot_rules`**
    - Kolom: `id`, `interval_minutes` (> 0), `preparation_buffer_minutes` (>= 0), `advance_booking_days` (>= 0), `is_active`, `created_at`, `updated_at`.
    - Index Parsial Unik: `pickup_slot_rules_one_active_uq` (`UNIQUE (is_active) WHERE is_active`).

### D. Domain Pengiriman & Kurir (`pricing` / `deliveries`)
12. **`shipping_methods`** *(ADR-013 — Master Metode Pengiriman & Mesin Tarif Terstruktur)*
    - Kolom: `id`, `code` (varchar 40, UNIQUE, `^[a-z0-9_]+$`), `name` (100), `description` (text, nullable), `fulfillment_kind` (`'pickup'|'internal_courier'|'external_courier'`), `pricing_mode` (`'free'|'flat'|'distance_base_per_km'|'tiered_zones'`, default `'flat'`), `pricing_config` (jsonb, default `'{}'::jsonb`), `operating_hours` (jsonb, nullable), `max_distance_m` (int > 0, nullable), `sort_order` (default 0), `is_active` (default true), `created_at`, `updated_at`.
    - Index/Constraint: `shipping_methods_code_uq`, `shipping_methods_active_sort_idx` (`is_active, sort_order`), `shipping_methods_code_format_ck`, `shipping_methods_fulfillment_kind_ck`, `shipping_methods_pricing_mode_ck`, `shipping_methods_max_distance_ck`.
13. **`delivery_zones`**
    - Kolom: `id`, `name` (50), `min_distance_m` (>= 0), `max_distance_m` (> `min_distance_m`), `is_active`, `created_at`, `updated_at`.
    - **Exclusion Constraint (SQL):** `delivery_zones_no_overlap` (`EXCLUDE USING gist (int4range(min_distance_m, max_distance_m, '[)') WITH &&) WHERE (is_active)`).
14. **`delivery_pricing_rules`**
    - Kolom: `id`, `delivery_zone_id` (FK → `delivery_zones.id` `ON DELETE RESTRICT`), `delivery_type` (`'cafe_courier'|'gosend_estimate'`), `base_fee` (bigint >= 0), `included_distance_m` (>= 0), `price_per_km` (bigint >= 0), `distance_multiplier` (numeric(6,3) > 0), `minimum_fee` (bigint >= 0), `rounding_increment` (> 0), `max_distance_m` (> 0), `effective_from`, `effective_until`, `is_active`, `created_at`, `updated_at`.
    - **Exclusion Constraint (SQL):** `delivery_pricing_rules_no_period_overlap` (mencegah tumpang tindih periode aturan aktif pada tipe & zona yang sama).
15. **`couriers`**
    - Kolom: `id`, `name` (120), `phone` (25), `admin_user_id` (FK → `admin_users.id` `ON DELETE SET NULL`, nullable), `is_active`, `created_at`, `updated_at`.
    - Index: `couriers_admin_user_uq` (`UNIQUE(admin_user_id) WHERE admin_user_id IS NOT NULL`).
16. **`deliveries`**
    - Kolom: `id`, `order_id` (FK → `orders.id` `ON DELETE RESTRICT`, UNIQUE), `courier_id` (FK → `couriers.id` `ON DELETE SET NULL`), `shipping_method_id` (FK → `shipping_methods.id` `ON DELETE RESTRICT`, nullable), `delivery_type` (varchar 40, non-empty — kode metode pengiriman snapshot), `status` (`'pending'|'assigned'|'ready_for_pickup'|'picked_up'|'delivering'|'delivered'|'failed'|'cancelled'`), `estimated_fee`, `actual_fee`, `distance_m`, `pricing_rule_snapshot` (jsonb), `tracking_url`, `delivery_note`, `gosend_driver_note` (text, nullable), `assigned_at`, `picked_up_at`, `delivered_at`, `created_at`, `updated_at`.
    - Index/Constraint: `deliveries_shipping_method_idx` (`shipping_method_id`), `deliveries_type_ck` (`char_length(trim(delivery_type)) > 0`).
17. **`delivery_status_histories`**
    - Kolom: `id`, `delivery_id` (FK → `deliveries.id` `ON DELETE CASCADE`), `actor_type` (20), `old_status` (30), `new_status` (30), `note`, `created_at`.

### E. Domain Promosi & Banner (`promotions` / `banners`)
17. **`promotions`**
    - Kolom: `id`, `name` (120), `code` (50, partial UNIQUE `lower(code)` where not null), `description` (text, nullable), `promo_type` (varchar 30, `'voucher'|'payment_method'|'delivery'|'exit_intent'`, default `'voucher'`), `discount_type` (`'fixed'|'percentage'|'free_delivery'`), `discount_value` (bigint >= 0; <= 100 bila `'percentage'`), `minimum_subtotal` (bigint >= 0), `maximum_discount` (bigint >= 0), `maximum_delivery_subsidy` (bigint >= 0), `delivery_scope` (30), `po_batch_id` (FK → `po_batches.id` `ON DELETE RESTRICT`), `applicable_courier` (varchar 40, non-empty — `'all'` atau kode `shipping_methods.code`, default `'all'`), `is_auto_apply` (default false), `is_stackable` (default false), `target_payment_method` (varchar 40, nullable), `countdown_seconds` (int > 0, nullable), `valid_until` (varchar 10 `YYYY-MM-DD`, nullable), `terms` (text, nullable), `how_to_use` (text, nullable), `usage_limit` (int > 0, nullable), `usage_count` (int >= 0, default 0), `max_uses_per_customer` (int > 0, nullable), `starts_at`, `ends_at`, `is_active`, `created_at`, `updated_at`.
    - Index/Constraint: `promotions_code_lower_uq` (`UNIQUE lower(code) WHERE code IS NOT NULL`), `promotions_po_batch_idx`, `promotions_active_window_idx`, `promotions_type_ck`, `promotions_promo_type_ck`, `promotions_courier_ck`, `promotions_countdown_ck`, `promotions_usage_ck` (`usage_limit IS NULL OR usage_count <= usage_limit`), `promotions_percentage_max_ck`, `promotions_values_ck`, `promotions_period_ck`.
18. **`banners`**
    - Kolom: `id`, `title` (150), `slug` (160, UNIQUE), `subtitle` (250, nullable), `content` (text, nullable), `image_url` (text, nullable), `badge` (varchar 60, nullable), `theme` (varchar 24, `'forest'|'espresso'|'sage'`, default `'forest'`), `target_path` (varchar 200, nullable), `promo_code` (varchar 60, nullable), `cta_text` (varchar 50, default `'Lihat Promo'`), `sort_order` (default 0), `is_active` (default true), `starts_at`, `ends_at`, `created_at`, `updated_at`.
    - Index/Constraint: `banners_slug_uq`, `banners_active_sort_idx` (`is_active, sort_order`), `banners_theme_ck`.
19. **`banner_products`**
    - Kolom: `banner_id` (FK → `banners.id` `ON DELETE CASCADE`), `product_id` (FK → `products.id` `ON DELETE CASCADE`), `sort_order`, `created_at`.
    - Index: `banner_products_banner_idx`, `banner_products_product_idx`.
20. **`banner_promotions`**
    - Kolom: `banner_id` (FK → `banners.id` `ON DELETE CASCADE`), `promotion_id` (FK → `promotions.id` `ON DELETE CASCADE`), `sort_order`, `created_at`.
    - Index: `banner_promotions_banner_idx`, `banner_promotions_promo_idx`.

### F. Domain Pesanan, Ulasan, Pembayaran & Idempotensi (`orders` / `checkout` / `payments`)
22. **`payment_methods`** *(diperluas ADR-013 berbasis Archetype)*
    - Kolom: `id`, `code` (40, UNIQUE), `name` (100), `type` (`'cash'|'online'`), `provider` (50), `archetype` (`'qr_image'|'account_transfer'|'pay_on_fulfillment'`, default `'account_transfer'`), `description` (text, nullable), `config` (jsonb, default `'{}'::jsonb`), `allowed_order_types` (jsonb `string[]`, default `'["delivery","pickup"]'`), `allowed_shipping_codes` (jsonb `string[]`, nullable), `min_order_amount` (bigint >= 0, nullable), `max_order_amount` (bigint >= 0, nullable), `requires_proof` (boolean, default true), `sort_order` (int, default 0), `is_active`, `created_at`, `updated_at`.
    - Index/Constraint: `payment_methods_code_uq`, `payment_methods_active_sort_idx` (`is_active, sort_order`), `payment_methods_type_ck`, `payment_methods_archetype_ck`, `payment_methods_amount_range_ck`.
23. **`orders`**
    - Kolom: `id`, `order_number` (40, UNIQUE), `access_token_hash` (255), `customer_name` (120), `customer_phone` (25), `customer_email` (varchar 160, nullable), `customer_note`, `order_type` (`'delivery'|'pickup'`), `delivery_timing_type` (`'asap'|'scheduled'|'preorder'`, default `'asap'`), `delivery_slot_start`, `delivery_slot_end`, `prep_estimate_minutes` (int > 0, nullable), `payment_proof_url` (text, nullable), `payment_submitted_at` (TIMESTAMPTZ, nullable), `payment_expires_at` (TIMESTAMPTZ, nullable), `po_batch_id` (FK → `po_batches.id` `ON DELETE RESTRICT`), `completion_notes` (text, nullable), `status` (`'awaiting_payment'|'placed'|'confirmed'|'preparing'|'ready'|'delivering'|'completed'|'cancelled'`), `payment_status` (`'unpaid'|'pending'|'paid'|'partially_refunded'|'refunded'`), `payment_method_id` (FK → `payment_methods.id` `ON DELETE RESTRICT`), `payment_method_code_snapshot` (40), `payment_method_snapshot` (jsonb, nullable — ADR-013), `subtotal`, `product_discount_total`, `delivery_fee`, `delivery_discount`, `total_amount`, `currency` (`'IDR'`), `delivery_address`, `delivery_latitude` (numeric 10,7), `delivery_longitude` (numeric 10,7), `straight_line_distance_m`, `estimated_road_distance_m`, `scheduled_at`, `confirmed_at`, `completed_at`, `cancelled_at`, `cancellation_reason`, `created_at`, `updated_at`.
    - Constraint Penting: `orders_monetary_consistency_ck` (`product_discount_total <= subtotal`, `delivery_discount <= delivery_fee`, `total_amount = (subtotal - product_discount_total) + (delivery_fee - delivery_discount)`), `orders_delivery_timing_ck` (`'asap'|'scheduled'|'preorder'`), `orders_prep_estimate_ck`, `orders_fulfillment_ck` (pickup wajib tanpa alamat/ongkir; delivery wajib ada alamat & koordinat, dan jika `delivery_timing_type = 'scheduled'` wajib `scheduled_at IS NOT NULL`, sedangkan `'asap'` dan `'preorder'` diizinkan dengan/tanpa `scheduled_at`).
23. **`order_items`**
    - Kolom: `id`, `order_id` (FK → `orders.id` `ON DELETE CASCADE`), `product_id` (`ON DELETE RESTRICT`), `variant_id` (`ON DELETE RESTRICT`), `product_name_snapshot` (150), `variant_name_snapshot` (100), `base_price_snapshot`, `variant_adjustment_snapshot`, `unit_price_snapshot`, `quantity` (> 0), `subtotal`, `note`, `created_at`.
24. **`order_item_addons`**
    - Kolom: `id`, `order_item_id` (FK → `order_items.id` `ON DELETE CASCADE`), `addon_option_id` (`ON DELETE SET NULL`), `addon_group_name_snapshot` (100), `addon_name_snapshot` (100), `addon_price_snapshot`, `quantity` (> 0), `created_at`.
    - Index: `order_item_addons_order_item_idx` (`order_item_id`).
25. **`order_discounts`**
    - Kolom: `id`, `order_id` (FK → `orders.id` `ON DELETE CASCADE`), `promotion_id` (`ON DELETE RESTRICT`), `discount_type` (30), `description` (150), `discount_amount` (bigint >= 0), `created_at`.
26. **`order_status_histories`**
    - Kolom: `id`, `order_id` (FK → `orders.id` `ON DELETE CASCADE`), `admin_user_id` (`ON DELETE SET NULL`), `actor_type` (20), `old_status` (30), `new_status` (30), `note`, `created_at`.
27. **`order_reviews`**
    - Kolom: `id`, `order_id` (FK → `orders.id` `ON DELETE CASCADE`, UNIQUE), `rating` (int `1..5`), `tags` (jsonb `string[]`, default `'[]'::jsonb`), `comment` (text, nullable), `created_at`.
    - Index/Constraint: `order_reviews_order_uq` (`UNIQUE(order_id)`), `order_reviews_rating_ck` (`rating BETWEEN 1 AND 5`).
    - Relasi Drizzle: 1:1 `ordersRelations.review` ↔ `orderReviewsRelations.order`.
28. **`payments`**
    - Kolom: `id`, `order_id` (FK → `orders.id` `ON DELETE RESTRICT`), `payment_method_id` (`ON DELETE RESTRICT`), `transaction_reference` (150, partial UNIQUE where not null), `amount` (bigint >= 0), `status` (`'pending'|'processing'|'paid'|'failed'|'expired'|'partially_refunded'|'refunded'`), `gateway_response` (jsonb), `paid_at`, `expired_at`, `created_at`, `updated_at`.
    - Index/Constraint: `payments_order_paid_uq` (`WHERE status IN ('paid','partially_refunded','refunded')`), `payments_order_active_pending_uq` (`WHERE status IN ('pending','processing')`), `payments_paid_amount_positive_ck` (`status <> 'paid' OR amount > 0`).
29. **`idempotency_keys`**
    - Kolom: `id`, `scope` (50), `key` (100), `request_hash` (64), `response_order_id` (FK → `orders.id` `ON DELETE SET NULL`), `expires_at`, `created_at`.
    - Index: `idempotency_keys_scope_key_uq` (`UNIQUE(scope, key)`), `idempotency_keys_expires_idx` (`expires_at`).
30. **`payment_webhook_events`**
    - Kolom: `id`, `provider` (50), `provider_event_id` (150), `event_type` (100), `payload` (jsonb), `processing_status` (`'received'|'processing'|'processed'|'failed'`), `processed_at`, `created_at`.
    - Index: `payment_webhook_events_provider_event_uq` (`UNIQUE(provider, provider_event_id)`).

### G. Domain Notifikasi In-App & Web Push PWA (`notifications` — ADR-014)
32. **`notifications`**
    - Kolom: `id`, `audience` (`'guest_broadcast'|'guest_order'|'admin'|'courier'`), `category` (`'promo'|'info'`, default `'info'`), `title` (140), `body` (text), `image_url` (text, nullable), `target_path` (255, nullable), `is_pinned` (boolean, default false), `order_id` (FK → `orders.id` `ON DELETE CASCADE`), `promotion_id` (FK → `promotions.id` `ON DELETE SET NULL`), `banner_id` (FK → `banners.id` `ON DELETE SET NULL`), `created_by_admin_id` (FK → `admin_users.id` `ON DELETE SET NULL`), `is_read` (boolean, default false), `read_at` (timestamptz), `expires_at` (timestamptz), `created_at`, `updated_at`.
    - Index/Constraint: `notifications_audience_cat_created_idx`, `notifications_pinned_created_idx` (partial `WHERE audience = 'guest_broadcast'`), `notifications_order_idx`, `notifications_promotion_idx`, `notifications_banner_idx`, `notifications_created_by_idx`, `notifications_audience_ck`, `notifications_category_ck`, `notifications_guest_order_ck`.
33. **`push_subscriptions`**
    - Kolom: `id`, `subscriber_type` (`'guest'|'admin'|'courier'`), `admin_user_id` (FK → `admin_users.id` `ON DELETE CASCADE`), `guest_device_id` (100, nullable), `endpoint` (text, UNIQUE), `p256dh` (text), `auth` (text), `user_agent` (text, nullable), `is_active` (boolean, default true), `last_pushed_at` (timestamptz), `created_at`, `updated_at`.
    - Index/Constraint: `push_subscriptions_endpoint_uq`, `push_subscriptions_type_active_idx`, `push_subscriptions_admin_user_idx`, `push_subscriptions_guest_device_idx`, `push_subscriptions_type_ck`, `push_subscriptions_actor_ck`.
