CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE admin_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email varchar(254) NOT NULL,
  password_hash text NOT NULL, full_name varchar(120) NOT NULL,
  role varchar(30) NOT NULL DEFAULT 'staff' CHECK (role IN ('owner','manager','staff')),
  is_active boolean NOT NULL DEFAULT true, last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX admin_users_email_uq ON admin_users (lower(email));

CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name varchar(100) NOT NULL, slug varchar(120) NOT NULL UNIQUE,
  description text, image_path text, sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), category_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  name varchar(150) NOT NULL, slug varchar(180) NOT NULL UNIQUE, description text, image_path text,
  price bigint NOT NULL CHECK (price >= 0), is_available boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true, sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_category_active_idx ON products(category_id, is_active);

CREATE TABLE product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  name varchar(100) NOT NULL, price_adjustment bigint NOT NULL DEFAULT 0,
  is_available boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(product_id, name)
);

CREATE TABLE product_addon_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  name varchar(100) NOT NULL, min_selections integer NOT NULL DEFAULT 0 CHECK (min_selections >= 0),
  max_selections integer NOT NULL DEFAULT 1 CHECK (max_selections >= min_selections),
  sort_order integer NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE product_addon_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_id uuid NOT NULL REFERENCES product_addon_groups(id) ON DELETE CASCADE,
  name varchar(100) NOT NULL, price bigint NOT NULL DEFAULT 0 CHECK (price >= 0),
  is_available boolean NOT NULL DEFAULT true, sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE payment_methods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code varchar(40) NOT NULL UNIQUE, name varchar(100) NOT NULL,
  type varchar(30) NOT NULL CHECK (type IN ('cash','online')), provider varchar(50),
  is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_number varchar(40) NOT NULL UNIQUE,
  access_token_hash varchar(255) NOT NULL, customer_name varchar(120) NOT NULL, customer_phone varchar(25) NOT NULL,
  customer_note text, order_type varchar(20) NOT NULL CHECK (order_type IN ('delivery','pickup')),
  status varchar(30) NOT NULL DEFAULT 'placed' CHECK (status IN ('awaiting_payment','placed','confirmed','preparing','ready','delivering','completed','cancelled')),
  payment_status varchar(30) NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','pending','paid','partially_refunded','refunded')),
  payment_method_id uuid REFERENCES payment_methods(id) ON DELETE SET NULL,
  payment_method_code_snapshot varchar(40) NOT NULL,
  subtotal bigint NOT NULL CHECK (subtotal >= 0), product_discount_total bigint NOT NULL DEFAULT 0 CHECK (product_discount_total >= 0),
  delivery_fee bigint NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0), delivery_discount bigint NOT NULL DEFAULT 0 CHECK (delivery_discount >= 0),
  total_amount bigint NOT NULL CHECK (total_amount >= 0), currency char(3) NOT NULL DEFAULT 'IDR',
  delivery_address text, delivery_latitude numeric(10,7), delivery_longitude numeric(10,7),
  straight_line_distance_m integer CHECK (straight_line_distance_m IS NULL OR straight_line_distance_m >= 0),
  estimated_road_distance_m integer CHECK (estimated_road_distance_m IS NULL OR estimated_road_distance_m >= 0),
  scheduled_at timestamptz, confirmed_at timestamptz, completed_at timestamptz, cancelled_at timestamptz, cancellation_reason text,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (order_type = 'pickup' AND delivery_address IS NULL AND delivery_latitude IS NULL AND delivery_longitude IS NULL AND delivery_fee = 0)
    OR
    (order_type = 'delivery' AND delivery_address IS NOT NULL AND delivery_latitude IS NOT NULL AND delivery_longitude IS NOT NULL AND scheduled_at IS NULL)
  ),
  CHECK (delivery_latitude IS NULL OR delivery_latitude BETWEEN -90 AND 90),
  CHECK (delivery_longitude IS NULL OR delivery_longitude BETWEEN -180 AND 180)
);
CREATE INDEX orders_created_status_idx ON orders(created_at, status);
CREATE INDEX orders_phone_created_idx ON orders(customer_phone, created_at);

CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES products(id) ON DELETE SET NULL, variant_id uuid REFERENCES product_variants(id) ON DELETE SET NULL,
  product_name_snapshot varchar(150) NOT NULL, variant_name_snapshot varchar(100),
  base_price_snapshot bigint NOT NULL CHECK (base_price_snapshot >= 0),
  variant_adjustment_snapshot bigint NOT NULL DEFAULT 0,
  unit_price_snapshot bigint NOT NULL CHECK (unit_price_snapshot >= 0), quantity integer NOT NULL CHECK (quantity > 0),
  subtotal bigint NOT NULL CHECK (subtotal >= 0), note text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_items_order_idx ON order_items(order_id);

CREATE TABLE order_item_addons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_item_id uuid NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
  addon_option_id uuid REFERENCES product_addon_options(id) ON DELETE SET NULL,
  addon_group_name_snapshot varchar(100) NOT NULL, addon_name_snapshot varchar(100) NOT NULL,
  addon_price_snapshot bigint NOT NULL CHECK (addon_price_snapshot >= 0), quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  payment_method_id uuid REFERENCES payment_methods(id) ON DELETE SET NULL, transaction_reference varchar(150),
  amount bigint NOT NULL CHECK (amount >= 0),
  status varchar(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','paid','failed','expired','partially_refunded','refunded')),
  gateway_response jsonb, paid_at timestamptz, expired_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payments_order_created_idx ON payments(order_id, created_at);
CREATE UNIQUE INDEX payments_transaction_reference_uq ON payments(transaction_reference) WHERE transaction_reference IS NOT NULL;

CREATE TABLE delivery_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name varchar(50) NOT NULL,
  min_distance_m integer NOT NULL CHECK (min_distance_m >= 0), max_distance_m integer NOT NULL CHECK (max_distance_m > min_distance_m),
  is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE delivery_zones ADD CONSTRAINT delivery_zones_no_overlap EXCLUDE USING gist
  (int4range(min_distance_m, max_distance_m, '[)') WITH &&) WHERE (is_active);

CREATE TABLE delivery_pricing_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), delivery_zone_id uuid REFERENCES delivery_zones(id) ON DELETE RESTRICT,
  delivery_type varchar(30) NOT NULL CHECK (delivery_type IN ('cafe_courier','gosend_estimate')),
  base_fee bigint NOT NULL CHECK (base_fee >= 0), included_distance_m integer NOT NULL DEFAULT 0 CHECK (included_distance_m >= 0),
  price_per_km bigint NOT NULL CHECK (price_per_km >= 0), distance_multiplier numeric(6,3) NOT NULL DEFAULT 1.000 CHECK (distance_multiplier > 0),
  minimum_fee bigint NOT NULL DEFAULT 0 CHECK (minimum_fee >= 0), rounding_increment integer NOT NULL DEFAULT 1000 CHECK (rounding_increment > 0),
  max_distance_m integer CHECK (max_distance_m IS NULL OR max_distance_m > 0),
  effective_from timestamptz NOT NULL, effective_until timestamptz,
  is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (effective_until IS NULL OR effective_until > effective_from)
);
CREATE INDEX delivery_pricing_rules_lookup_idx ON delivery_pricing_rules(delivery_type, delivery_zone_id, is_active);
ALTER TABLE delivery_pricing_rules ADD CONSTRAINT delivery_pricing_rules_no_period_overlap EXCLUDE USING gist
  (delivery_type WITH =,
   (COALESCE(delivery_zone_id, '00000000-0000-0000-0000-000000000000'::uuid)) WITH =,
   tstzrange(effective_from, effective_until, '[)') WITH &&) WHERE (is_active);

CREATE TABLE couriers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name varchar(120) NOT NULL, phone varchar(25) NOT NULL,
  is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
  courier_id uuid REFERENCES couriers(id) ON DELETE SET NULL,
  delivery_type varchar(30) NOT NULL CHECK (delivery_type IN ('cafe_courier','gosend_estimate')),
  status varchar(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','assigned','ready_for_pickup','picked_up','delivering','delivered','failed','cancelled')),
  estimated_fee bigint NOT NULL CHECK (estimated_fee >= 0), actual_fee bigint CHECK (actual_fee IS NULL OR actual_fee >= 0),
  distance_m integer NOT NULL CHECK (distance_m >= 0), pricing_rule_snapshot jsonb NOT NULL,
  tracking_url text, delivery_note text, assigned_at timestamptz, picked_up_at timestamptz, delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX deliveries_status_created_idx ON deliveries(status, created_at);

CREATE TABLE promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name varchar(120) NOT NULL, code varchar(50),
  discount_type varchar(30) NOT NULL CHECK (discount_type IN ('fixed','percentage','free_delivery')),
  discount_value bigint NOT NULL CHECK (discount_value >= 0), minimum_subtotal bigint NOT NULL DEFAULT 0 CHECK (minimum_subtotal >= 0),
  maximum_discount bigint CHECK (maximum_discount IS NULL OR maximum_discount >= 0),
  maximum_delivery_subsidy bigint CHECK (maximum_delivery_subsidy IS NULL OR maximum_delivery_subsidy >= 0),
  delivery_scope varchar(30), starts_at timestamptz, ends_at timestamptz,
  is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);
CREATE UNIQUE INDEX promotions_code_uq ON promotions(code) WHERE code IS NOT NULL;

CREATE TABLE order_discounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  promotion_id uuid REFERENCES promotions(id) ON DELETE SET NULL, discount_type varchar(30) NOT NULL,
  description varchar(150) NOT NULL, discount_amount bigint NOT NULL CHECK (discount_amount >= 0), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_discounts_order_idx ON order_discounts(order_id);

CREATE TABLE business_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), day_of_week smallint NOT NULL UNIQUE CHECK (day_of_week BETWEEN 1 AND 7),
  open_time time, close_time time, closes_next_day boolean NOT NULL DEFAULT false, is_closed boolean NOT NULL DEFAULT false,
  CHECK (
    (is_closed = true AND open_time IS NULL AND close_time IS NULL)
    OR
    (is_closed = false AND open_time IS NOT NULL AND close_time IS NOT NULL AND
      ((closes_next_day = false AND close_time > open_time) OR (closes_next_day = true AND close_time <= open_time)))
  )
);

CREATE TABLE business_exceptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), exception_date date NOT NULL UNIQUE,
  is_closed boolean NOT NULL DEFAULT true, open_time time, close_time time, closes_next_day boolean NOT NULL DEFAULT false, reason varchar(200),
  CHECK (
    (is_closed = true AND open_time IS NULL AND close_time IS NULL)
    OR
    (is_closed = false AND open_time IS NOT NULL AND close_time IS NOT NULL AND
      ((closes_next_day = false AND close_time > open_time) OR (closes_next_day = true AND close_time <= open_time)))
  )
);

CREATE TABLE pickup_slot_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), interval_minutes integer NOT NULL CHECK (interval_minutes > 0),
  preparation_buffer_minutes integer NOT NULL CHECK (preparation_buffer_minutes >= 0),
  advance_booking_days integer NOT NULL CHECK (advance_booking_days >= 0),
  is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX pickup_slot_rules_one_active_uq ON pickup_slot_rules(is_active) WHERE is_active;

CREATE TABLE app_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), key varchar(100) NOT NULL UNIQUE, value jsonb,
  value_type varchar(30) NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE order_status_histories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  admin_user_id uuid REFERENCES admin_users(id) ON DELETE SET NULL, actor_type varchar(20) NOT NULL,
  old_status varchar(30), new_status varchar(30) NOT NULL, note text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_status_histories_order_created_idx ON order_status_histories(order_id, created_at);

CREATE TABLE delivery_status_histories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), delivery_id uuid NOT NULL REFERENCES deliveries(id) ON DELETE CASCADE,
  actor_type varchar(20) NOT NULL, old_status varchar(30), new_status varchar(30) NOT NULL, note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX delivery_status_histories_delivery_created_idx ON delivery_status_histories(delivery_id, created_at);

CREATE TABLE idempotency_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), scope varchar(50) NOT NULL, key varchar(100) NOT NULL,
  request_hash varchar(64) NOT NULL, response_order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(scope, key)
);
CREATE INDEX idempotency_keys_expires_idx ON idempotency_keys(expires_at);

CREATE TABLE payment_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider varchar(50) NOT NULL, provider_event_id varchar(150) NOT NULL,
  event_type varchar(100) NOT NULL, payload jsonb NOT NULL,
  processing_status varchar(20) NOT NULL DEFAULT 'received' CHECK (processing_status IN ('received','processing','processed','failed')),
  processed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(provider, provider_event_id)
);
