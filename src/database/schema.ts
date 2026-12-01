import {
  pgTable, uuid, varchar, text, boolean, integer, bigint, numeric, timestamp,
  date, time, smallint, char, jsonb, index, uniqueIndex, check, primaryKey,
} from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';

const id = () => uuid('id').defaultRandom().primaryKey();
const createdAt = () => timestamp('created_at', { withTimezone: true }).defaultNow().notNull();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).defaultNow().notNull();

export const adminUsers = pgTable('admin_users', {
  id: id(), email: varchar('email', { length: 254 }).notNull(), passwordHash: text('password_hash').notNull(),
  fullName: varchar('full_name', { length: 120 }).notNull(), role: varchar('role', { length: 30 }).notNull().default('staff'),
  isActive: boolean('is_active').notNull().default(true), tokenVersion: integer('token_version').notNull().default(0),
  failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
  passwordChangedAt: timestamp('password_changed_at', { withTimezone: true }),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex('admin_users_email_uq').on(sql`lower(${t.email})`),
  check('admin_users_role_ck', sql`${t.role} in ('owner','manager','staff','courier')`),
  check('admin_users_security_ck', sql`${t.tokenVersion} >= 0 and ${t.failedLoginAttempts} >= 0 and char_length(trim(${t.passwordHash})) > 0`),
]);

export const categories = pgTable('categories', {
  id: id(), name: varchar('name', { length: 100 }).notNull(), slug: varchar('slug', { length: 120 }).notNull(),
  description: text('description'), imagePath: text('image_path'), sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true), createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [uniqueIndex('categories_slug_uq').on(t.slug)]);

export const poBatches = pgTable('po_batches', {
  id: id(),
  name: varchar('name', { length: 150 }).notNull(),
  description: text('description'),
  orderOpensAt: timestamp('order_opens_at', { withTimezone: true }).notNull(),
  orderClosesAt: timestamp('order_closes_at', { withTimezone: true }).notNull(),
  deliveryDate: date('delivery_date').notNull(),
  deliveryNotes: text('delivery_notes'),
  maxQuota: integer('max_quota'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index('po_batches_active_idx').on(t.isActive, t.orderClosesAt),
  check('po_batches_period_ck', sql`${t.orderClosesAt} > ${t.orderOpensAt}`),
  check('po_batches_max_quota_ck', sql`${t.maxQuota} is null or ${t.maxQuota} > 0`),
]);

export const products = pgTable('products', {
  id: id(), categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
  poBatchId: uuid('po_batch_id').references(() => poBatches.id, { onDelete: 'set null' }),
  name: varchar('name', { length: 150 }).notNull(), slug: varchar('slug', { length: 180 }).notNull(),
  description: text('description'), imagePath: text('image_path'), price: bigint('price', { mode: 'bigint' }).notNull(),
  originalPrice: bigint('original_price', { mode: 'bigint' }),
  badge: varchar('badge', { length: 60 }),
  tag: varchar('tag', { length: 60 }),
  prepTime: varchar('prep_time', { length: 40 }),
  nutritionNote: text('nutrition_note'),
  isAvailable: boolean('is_available').notNull().default(true), isActive: boolean('is_active').notNull().default(true),
  isPreorder: boolean('is_preorder').notNull().default(false),
  preorderLeadDays: integer('preorder_lead_days').notNull().default(1),
  preorderNote: varchar('preorder_note', { length: 150 }),
  sortOrder: integer('sort_order').notNull().default(0), createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex('products_slug_uq').on(t.slug),
  index('products_category_active_idx').on(t.categoryId, t.isActive),
  index('products_po_batch_idx').on(t.poBatchId),
  check('products_price_ck', sql`${t.price} >= 0`),
  check('products_original_price_ck', sql`${t.originalPrice} is null or ${t.originalPrice} >= 0`),
  check('products_preorder_ck', sql`${t.preorderLeadDays} >= 1`),
]);

export const productVariants = pgTable('product_variants', {
  id: id(), productId: uuid('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }).notNull(), priceAdjustment: bigint('price_adjustment', { mode: 'bigint' }).notNull().default(sql`0`),
  icon: varchar('icon', { length: 60 }),
  isAvailable: boolean('is_available').notNull().default(true), createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex('product_variants_product_name_uq').on(t.productId, t.name),
  uniqueIndex('product_variants_product_lower_name_uq').on(t.productId, sql`lower(${t.name})`),
  index('product_variants_product_idx').on(t.productId),
]);

export const productAddonGroups = pgTable('product_addon_groups', {
  id: id(), productId: uuid('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }).notNull(), minSelections: integer('min_selections').notNull().default(0),
  maxSelections: integer('max_selections').notNull().default(1),
  displayType: varchar('display_type', { length: 20 }).notNull().default('radio'),
  visibleVariantIds: jsonb('visible_variant_ids').$type<string[]>(),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true), createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [
  index('product_addon_groups_product_idx').on(t.productId),
  check('product_addon_groups_selection_ck', sql`${t.minSelections} >= 0 and ${t.maxSelections} >= ${t.minSelections}`),
  check('product_addon_groups_display_type_ck', sql`${t.displayType} in ('tab','radio','checkbox')`),
]);

export const productAddonOptions = pgTable('product_addon_options', {
  id: id(), groupId: uuid('group_id').notNull().references(() => productAddonGroups.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }).notNull(), price: bigint('price', { mode: 'bigint' }).notNull().default(sql`0`),
  description: text('description'),
  badge: varchar('badge', { length: 60 }),
  icon: varchar('icon', { length: 60 }),
  isAvailable: boolean('is_available').notNull().default(true), sortOrder: integer('sort_order').notNull().default(0),
  createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [index('product_addon_options_group_idx').on(t.groupId), check('product_addon_options_price_ck', sql`${t.price} >= 0`)]);

export const shippingMethods = pgTable('shipping_methods', {
  id: id(),
  code: varchar('code', { length: 40 }).notNull(),
  name: varchar('name', { length: 100 }).notNull(),
  description: text('description'),
  fulfillmentKind: varchar('fulfillment_kind', { length: 30 }).notNull(),
  pricingMode: varchar('pricing_mode', { length: 30 }).notNull().default('flat'),
  pricingConfig: jsonb('pricing_config').notNull().default(sql`'{}'::jsonb`),
  operatingHours: jsonb('operating_hours'),
  maxDistanceM: integer('max_distance_m'),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex('shipping_methods_code_uq').on(t.code),
  index('shipping_methods_active_sort_idx').on(t.isActive, t.sortOrder),
  check('shipping_methods_code_format_ck', sql`${t.code} ~ '^[a-z0-9_]+$'`),
  check('shipping_methods_fulfillment_kind_ck', sql`${t.fulfillmentKind} in ('pickup','internal_courier','external_courier')`),
  check('shipping_methods_pricing_mode_ck', sql`${t.pricingMode} in ('free','flat','distance_base_per_km','tiered_zones')`),
  check('shipping_methods_max_distance_ck', sql`${t.maxDistanceM} is null or ${t.maxDistanceM} > 0`),
]);

export const paymentMethods = pgTable('payment_methods', {
  id: id(),
  code: varchar('code', { length: 40 }).notNull(),
  name: varchar('name', { length: 100 }).notNull(),
  type: varchar('type', { length: 30 }).notNull(),
  provider: varchar('provider', { length: 50 }),
  archetype: varchar('archetype', { length: 30 }).notNull().default('account_transfer'),
  description: text('description'),
  config: jsonb('config').notNull().default(sql`'{}'::jsonb`),
  allowedOrderTypes: jsonb('allowed_order_types').$type<string[]>().notNull().default(sql`'["delivery","pickup"]'::jsonb`),
  allowedShippingCodes: jsonb('allowed_shipping_codes').$type<string[]>(),
  minOrderAmount: bigint('min_order_amount', { mode: 'bigint' }),
  maxOrderAmount: bigint('max_order_amount', { mode: 'bigint' }),
  requiresProof: boolean('requires_proof').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex('payment_methods_code_uq').on(t.code),
  index('payment_methods_active_sort_idx').on(t.isActive, t.sortOrder),
  check('payment_methods_type_ck', sql`${t.type} in ('cash','online')`),
  check('payment_methods_archetype_ck', sql`${t.archetype} in ('qr_image','account_transfer','pay_on_fulfillment')`),
  check('payment_methods_amount_range_ck', sql`(${t.minOrderAmount} is null or ${t.minOrderAmount} >= 0) and (${t.maxOrderAmount} is null or ${t.maxOrderAmount} >= 0) and (${t.minOrderAmount} is null or ${t.maxOrderAmount} is null or ${t.maxOrderAmount} >= ${t.minOrderAmount})`),
]);

export const orders = pgTable('orders', {
  id: id(), orderNumber: varchar('order_number', { length: 40 }).notNull(), accessTokenHash: varchar('access_token_hash', { length: 255 }).notNull(),
  customerName: varchar('customer_name', { length: 120 }).notNull(), customerPhone: varchar('customer_phone', { length: 25 }).notNull(),
  customerEmail: varchar('customer_email', { length: 160 }),
  customerNote: text('customer_note'), orderType: varchar('order_type', { length: 20 }).notNull(),
  deliveryTimingType: varchar('delivery_timing_type', { length: 20 }).notNull().default('asap'),
  deliverySlotStart: timestamp('delivery_slot_start', { withTimezone: true }),
  deliverySlotEnd: timestamp('delivery_slot_end', { withTimezone: true }),
  prepEstimateMinutes: integer('prep_estimate_minutes'),
  paymentProofUrl: text('payment_proof_url'),
  paymentSubmittedAt: timestamp('payment_submitted_at', { withTimezone: true }),
  paymentExpiresAt: timestamp('payment_expires_at', { withTimezone: true }),
  poBatchId: uuid('po_batch_id').references(() => poBatches.id, { onDelete: 'restrict' }),
  completionNotes: text('completion_notes'),
  status: varchar('status', { length: 30 }).notNull().default('placed'), paymentStatus: varchar('payment_status', { length: 30 }).notNull().default('unpaid'),
  paymentMethodId: uuid('payment_method_id').references(() => paymentMethods.id, { onDelete: 'restrict' }),
  paymentMethodCodeSnapshot: varchar('payment_method_code_snapshot', { length: 40 }).notNull(),
  paymentMethodSnapshot: jsonb('payment_method_snapshot'),
  subtotal: bigint('subtotal', { mode: 'bigint' }).notNull(), productDiscountTotal: bigint('product_discount_total', { mode: 'bigint' }).notNull().default(sql`0`),
  deliveryFee: bigint('delivery_fee', { mode: 'bigint' }).notNull().default(sql`0`), deliveryDiscount: bigint('delivery_discount', { mode: 'bigint' }).notNull().default(sql`0`),
  totalAmount: bigint('total_amount', { mode: 'bigint' }).notNull(), currency: char('currency', { length: 3 }).notNull().default('IDR'),
  deliveryAddress: text('delivery_address'), deliveryLatitude: numeric('delivery_latitude', { precision: 10, scale: 7 }),
  deliveryLongitude: numeric('delivery_longitude', { precision: 10, scale: 7 }), straightLineDistanceM: integer('straight_line_distance_m'),
  estimatedRoadDistanceM: integer('estimated_road_distance_m'), scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }), completedAt: timestamp('completed_at', { withTimezone: true }),
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }), cancellationReason: text('cancellation_reason'),
  createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex('orders_order_number_uq').on(t.orderNumber),
  index('orders_created_status_idx').on(t.createdAt, t.status),
  index('orders_status_created_desc_idx').on(t.status, sql`${t.createdAt} desc`),
  index('orders_phone_created_idx').on(t.customerPhone, t.createdAt),
  index('orders_scheduled_at_idx').on(t.scheduledAt),
  index('orders_po_batch_idx').on(t.poBatchId),
  index('orders_payment_method_idx').on(t.paymentMethodId),
  index('orders_payment_expires_idx').on(t.paymentExpiresAt).where(sql`${t.status} = 'awaiting_payment' and ${t.paymentExpiresAt} is not null`),
  check('orders_order_type_ck', sql`${t.orderType} in ('delivery','pickup')`),
  check('orders_delivery_timing_ck', sql`${t.deliveryTimingType} in ('asap','scheduled','preorder')`),
  check('orders_status_ck', sql`${t.status} in ('awaiting_payment','placed','confirmed','preparing','ready','delivering','completed','cancelled')`),
  check('orders_payment_status_ck', sql`${t.paymentStatus} in ('unpaid','pending','paid','partially_refunded','refunded')`),
  check('orders_amounts_ck', sql`${t.subtotal} >= 0 and ${t.productDiscountTotal} >= 0 and ${t.deliveryFee} >= 0 and ${t.deliveryDiscount} >= 0 and ${t.totalAmount} >= 0`),
  check('orders_monetary_consistency_ck', sql`${t.productDiscountTotal} <= ${t.subtotal} and ${t.deliveryDiscount} <= ${t.deliveryFee} and ${t.totalAmount} = (${t.subtotal} - ${t.productDiscountTotal}) + (${t.deliveryFee} - ${t.deliveryDiscount})`),
  check('orders_distances_ck', sql`(${t.straightLineDistanceM} is null or ${t.straightLineDistanceM} >= 0) and (${t.estimatedRoadDistanceM} is null or ${t.estimatedRoadDistanceM} >= 0)`),
  check('orders_prep_estimate_ck', sql`${t.prepEstimateMinutes} is null or ${t.prepEstimateMinutes} > 0`),
  check('orders_fulfillment_ck', sql`((${t.orderType} = 'pickup' and ${t.deliveryAddress} is null and ${t.deliveryLatitude} is null and ${t.deliveryLongitude} is null and ${t.deliveryFee} = 0) or (${t.orderType} = 'delivery' and ${t.deliveryAddress} is not null and ${t.deliveryLatitude} is not null and ${t.deliveryLongitude} is not null and (${t.deliveryTimingType} in ('asap','preorder') or (${t.deliveryTimingType} = 'scheduled' and ${t.scheduledAt} is not null))))`),
  check('orders_latitude_ck', sql`${t.deliveryLatitude} is null or ${t.deliveryLatitude} between -90 and 90`),
  check('orders_longitude_ck', sql`${t.deliveryLongitude} is null or ${t.deliveryLongitude} between -180 and 180`),
]);

export const orderItems = pgTable('order_items', {
  id: id(), orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  productId: uuid('product_id').references(() => products.id, { onDelete: 'restrict' }),
  variantId: uuid('variant_id').references(() => productVariants.id, { onDelete: 'restrict' }),
  productNameSnapshot: varchar('product_name_snapshot', { length: 150 }).notNull(), variantNameSnapshot: varchar('variant_name_snapshot', { length: 100 }),
  basePriceSnapshot: bigint('base_price_snapshot', { mode: 'bigint' }).notNull(), variantAdjustmentSnapshot: bigint('variant_adjustment_snapshot', { mode: 'bigint' }).notNull().default(sql`0`),
  unitPriceSnapshot: bigint('unit_price_snapshot', { mode: 'bigint' }).notNull(), quantity: integer('quantity').notNull(), subtotal: bigint('subtotal', { mode: 'bigint' }).notNull(),
  note: text('note'), createdAt: createdAt(),
}, (t) => [
  index('order_items_order_idx').on(t.orderId),
  index('order_items_product_idx').on(t.productId),
  index('order_items_variant_idx').on(t.variantId),
  check('order_items_values_ck', sql`${t.basePriceSnapshot} >= 0 and ${t.unitPriceSnapshot} >= 0 and ${t.quantity} > 0 and ${t.subtotal} >= 0`),
]);

export const orderItemAddons = pgTable('order_item_addons', {
  id: id(), orderItemId: uuid('order_item_id').notNull().references(() => orderItems.id, { onDelete: 'cascade' }),
  addonOptionId: uuid('addon_option_id').references(() => productAddonOptions.id, { onDelete: 'set null' }),
  addonGroupNameSnapshot: varchar('addon_group_name_snapshot', { length: 100 }).notNull(), addonNameSnapshot: varchar('addon_name_snapshot', { length: 100 }).notNull(),
  addonPriceSnapshot: bigint('addon_price_snapshot', { mode: 'bigint' }).notNull(), quantity: integer('quantity').notNull().default(1), createdAt: createdAt(),
}, (t) => [
  index('order_item_addons_order_item_idx').on(t.orderItemId),
  index('order_item_addons_addon_option_idx').on(t.addonOptionId),
  check('order_item_addons_values_ck', sql`${t.addonPriceSnapshot} >= 0 and ${t.quantity} > 0`),
]);

export const payments = pgTable('payments', {
  id: id(), orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'restrict' }),
  paymentMethodId: uuid('payment_method_id').references(() => paymentMethods.id, { onDelete: 'restrict' }),
  transactionReference: varchar('transaction_reference', { length: 150 }), amount: bigint('amount', { mode: 'bigint' }).notNull(),
  status: varchar('status', { length: 30 }).notNull().default('pending'), gatewayResponse: jsonb('gateway_response'),
  paidAt: timestamp('paid_at', { withTimezone: true }), expiredAt: timestamp('expired_at', { withTimezone: true }), createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [
  index('payments_order_idx').on(t.orderId),
  index('payments_order_created_idx').on(t.orderId, t.createdAt),
  uniqueIndex('payments_order_paid_uq').on(t.orderId).where(sql`${t.status} in ('paid','partially_refunded','refunded')`),
  uniqueIndex('payments_order_active_pending_uq').on(t.orderId).where(sql`${t.status} in ('pending','processing')`),
  uniqueIndex('payments_transaction_reference_uq').on(t.transactionReference).where(sql`${t.transactionReference} is not null`),
  check('payments_status_ck', sql`${t.status} in ('pending','processing','paid','failed','expired','partially_refunded','refunded')`),
  check('payments_amount_ck', sql`${t.amount} >= 0`),
  check('payments_paid_amount_positive_ck', sql`${t.status} <> 'paid' or ${t.amount} > 0`),
]);

export const deliveryZones = pgTable('delivery_zones', {
  id: id(), name: varchar('name', { length: 50 }).notNull(), minDistanceM: integer('min_distance_m').notNull(), maxDistanceM: integer('max_distance_m').notNull(),
  isActive: boolean('is_active').notNull().default(true), createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [check('delivery_zones_range_ck', sql`${t.minDistanceM} >= 0 and ${t.maxDistanceM} > ${t.minDistanceM}`)]);

export const deliveryPricingRules = pgTable('delivery_pricing_rules', {
  id: id(), deliveryZoneId: uuid('delivery_zone_id').references(() => deliveryZones.id, { onDelete: 'restrict' }),
  deliveryType: varchar('delivery_type', { length: 30 }).notNull(), baseFee: bigint('base_fee', { mode: 'bigint' }).notNull(),
  includedDistanceM: integer('included_distance_m').notNull().default(0), pricePerKm: bigint('price_per_km', { mode: 'bigint' }).notNull(),
  distanceMultiplier: numeric('distance_multiplier', { precision: 6, scale: 3 }).notNull().default('1.000'),
  minimumFee: bigint('minimum_fee', { mode: 'bigint' }).notNull().default(sql`0`), roundingIncrement: integer('rounding_increment').notNull().default(1000),
  maxDistanceM: integer('max_distance_m'), effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull(),
  effectiveUntil: timestamp('effective_until', { withTimezone: true }), isActive: boolean('is_active').notNull().default(true), createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [index('delivery_pricing_rules_lookup_idx').on(t.deliveryType, t.deliveryZoneId, t.isActive), check('delivery_pricing_rules_type_ck', sql`${t.deliveryType} in ('cafe_courier','gosend_estimate')`), check('delivery_pricing_rules_values_ck', sql`${t.baseFee} >= 0 and ${t.includedDistanceM} >= 0 and ${t.pricePerKm} >= 0 and ${t.distanceMultiplier} > 0 and ${t.minimumFee} >= 0 and ${t.roundingIncrement} > 0 and (${t.maxDistanceM} is null or ${t.maxDistanceM} > 0)`), check('delivery_pricing_rules_period_ck', sql`${t.effectiveUntil} is null or ${t.effectiveUntil} > ${t.effectiveFrom}`)]);

export const couriers = pgTable('couriers', {
  id: id(), name: varchar('name', { length: 120 }).notNull(), phone: varchar('phone', { length: 25 }).notNull(),
  adminUserId: uuid('admin_user_id').references(() => adminUsers.id, { onDelete: 'set null' }),
  isActive: boolean('is_active').notNull().default(true), createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex('couriers_admin_user_uq').on(t.adminUserId).where(sql`${t.adminUserId} is not null`),
]);

export const deliveries = pgTable('deliveries', {
  id: id(), orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'restrict' }),
  courierId: uuid('courier_id').references(() => couriers.id, { onDelete: 'set null' }),
  shippingMethodId: uuid('shipping_method_id').references(() => shippingMethods.id, { onDelete: 'restrict' }),
  deliveryType: varchar('delivery_type', { length: 40 }).notNull(),
  status: varchar('status', { length: 30 }).notNull().default('pending'), estimatedFee: bigint('estimated_fee', { mode: 'bigint' }).notNull(),
  actualFee: bigint('actual_fee', { mode: 'bigint' }), distanceM: integer('distance_m').notNull(), pricingRuleSnapshot: jsonb('pricing_rule_snapshot').notNull(),
  trackingUrl: text('tracking_url'), deliveryNote: text('delivery_note'), gosendDriverNote: text('gosend_driver_note'), assignedAt: timestamp('assigned_at', { withTimezone: true }),
  pickedUpAt: timestamp('picked_up_at', { withTimezone: true }), deliveredAt: timestamp('delivered_at', { withTimezone: true }), createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex('deliveries_order_uq').on(t.orderId),
  index('deliveries_courier_idx').on(t.courierId),
  index('deliveries_shipping_method_idx').on(t.shippingMethodId),
  index('deliveries_status_created_idx').on(t.status, t.createdAt),
  check('deliveries_type_ck', sql`char_length(trim(${t.deliveryType})) > 0`),
  check('deliveries_status_ck', sql`${t.status} in ('pending','assigned','ready_for_pickup','picked_up','delivering','delivered','failed','cancelled')`),
  check('deliveries_fees_ck', sql`${t.estimatedFee} >= 0 and (${t.actualFee} is null or ${t.actualFee} >= 0) and ${t.distanceM} >= 0`),
]);

export const promotions = pgTable('promotions', {
  id: id(), name: varchar('name', { length: 120 }).notNull(), code: varchar('code', { length: 50 }),
  description: text('description'),
  promoType: varchar('promo_type', { length: 30 }).notNull().default('voucher'),
  discountType: varchar('discount_type', { length: 30 }).notNull(), discountValue: bigint('discount_value', { mode: 'bigint' }).notNull(),
  minimumSubtotal: bigint('minimum_subtotal', { mode: 'bigint' }).notNull().default(sql`0`), maximumDiscount: bigint('maximum_discount', { mode: 'bigint' }),
  maximumDeliverySubsidy: bigint('maximum_delivery_subsidy', { mode: 'bigint' }), deliveryScope: varchar('delivery_scope', { length: 30 }),
  poBatchId: uuid('po_batch_id').references(() => poBatches.id, { onDelete: 'restrict' }),
  applicableCourier: varchar('applicable_courier', { length: 40 }).notNull().default('all'),
  isAutoApply: boolean('is_auto_apply').notNull().default(false),
  isStackable: boolean('is_stackable').notNull().default(false),
  targetPaymentMethod: varchar('target_payment_method', { length: 40 }),
  countdownSeconds: integer('countdown_seconds'),
  validUntil: varchar('valid_until', { length: 10 }),
  terms: text('terms'),
  howToUse: text('how_to_use'),
  usageLimit: integer('usage_limit'),
  usageCount: integer('usage_count').notNull().default(0),
  maxUsesPerCustomer: integer('max_uses_per_customer'),
  startsAt: timestamp('starts_at', { withTimezone: true }), endsAt: timestamp('ends_at', { withTimezone: true }),
  isActive: boolean('is_active').notNull().default(true), createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex('promotions_code_lower_uq').on(sql`lower(${t.code})`).where(sql`${t.code} is not null`),
  index('promotions_po_batch_idx').on(t.poBatchId),
  index('promotions_active_window_idx').on(t.isActive, t.startsAt, t.endsAt),
  check('promotions_type_ck', sql`${t.discountType} in ('fixed','percentage','free_delivery')`),
  check('promotions_promo_type_ck', sql`${t.promoType} in ('voucher','payment_method','delivery','exit_intent')`),
  check('promotions_courier_ck', sql`char_length(trim(${t.applicableCourier})) > 0`),
  check('promotions_countdown_ck', sql`${t.countdownSeconds} is null or ${t.countdownSeconds} > 0`),
  check('promotions_usage_ck', sql`${t.usageCount} >= 0 and (${t.usageLimit} is null or ${t.usageLimit} > 0) and (${t.usageLimit} is null or ${t.usageCount} <= ${t.usageLimit}) and (${t.maxUsesPerCustomer} is null or ${t.maxUsesPerCustomer} > 0)`),
  check('promotions_percentage_max_ck', sql`${t.discountType} <> 'percentage' or ${t.discountValue} <= 100`),
  check('promotions_values_ck', sql`${t.discountValue} >= 0 and ${t.minimumSubtotal} >= 0 and (${t.maximumDiscount} is null or ${t.maximumDiscount} >= 0) and (${t.maximumDeliverySubsidy} is null or ${t.maximumDeliverySubsidy} >= 0)`),
  check('promotions_period_ck', sql`${t.endsAt} is null or ${t.startsAt} is null or ${t.endsAt} > ${t.startsAt}`),
]);

export const orderDiscounts = pgTable('order_discounts', {
  id: id(), orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  promotionId: uuid('promotion_id').references(() => promotions.id, { onDelete: 'restrict' }),
  discountType: varchar('discount_type', { length: 30 }).notNull(), description: varchar('description', { length: 150 }).notNull(),
  discountAmount: bigint('discount_amount', { mode: 'bigint' }).notNull(), createdAt: createdAt(),
}, (t) => [
  index('order_discounts_order_idx').on(t.orderId),
  index('order_discounts_promotion_idx').on(t.promotionId),
  check('order_discounts_amount_ck', sql`${t.discountAmount} >= 0`),
]);

export const businessHours = pgTable('business_hours', {
  id: id(), dayOfWeek: smallint('day_of_week').notNull(), openTime: time('open_time'), closeTime: time('close_time'),
  closesNextDay: boolean('closes_next_day').notNull().default(false), isClosed: boolean('is_closed').notNull().default(false),
}, (t) => [uniqueIndex('business_hours_day_uq').on(t.dayOfWeek), check('business_hours_day_ck', sql`${t.dayOfWeek} between 1 and 7`), check('business_hours_window_ck', sql`(${t.isClosed} = true and ${t.openTime} is null and ${t.closeTime} is null) or (${t.isClosed} = false and ${t.openTime} is not null and ${t.closeTime} is not null and ((${t.closesNextDay} = false and ${t.closeTime} > ${t.openTime}) or (${t.closesNextDay} = true and ${t.closeTime} <= ${t.openTime})))`)]);

export const businessExceptions = pgTable('business_exceptions', {
  id: id(), exceptionDate: date('exception_date').notNull(), isClosed: boolean('is_closed').notNull().default(true),
  openTime: time('open_time'), closeTime: time('close_time'), closesNextDay: boolean('closes_next_day').notNull().default(false), reason: varchar('reason', { length: 200 }),
}, (t) => [uniqueIndex('business_exceptions_date_uq').on(t.exceptionDate), check('business_exceptions_window_ck', sql`(${t.isClosed} = true and ${t.openTime} is null and ${t.closeTime} is null) or (${t.isClosed} = false and ${t.openTime} is not null and ${t.closeTime} is not null and ((${t.closesNextDay} = false and ${t.closeTime} > ${t.openTime}) or (${t.closesNextDay} = true and ${t.closeTime} <= ${t.openTime})))`)]);

export const pickupSlotRules = pgTable('pickup_slot_rules', {
  id: id(), intervalMinutes: integer('interval_minutes').notNull(), preparationBufferMinutes: integer('preparation_buffer_minutes').notNull(),
  advanceBookingDays: integer('advance_booking_days').notNull(), isActive: boolean('is_active').notNull().default(true), createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [uniqueIndex('pickup_slot_rules_one_active_uq').on(t.isActive).where(sql`${t.isActive}`), check('pickup_slot_rules_values_ck', sql`${t.intervalMinutes} > 0 and ${t.preparationBufferMinutes} >= 0 and ${t.advanceBookingDays} >= 0`)]);

export const appSettings = pgTable('app_settings', {
  id: id(), key: varchar('key', { length: 100 }).notNull(), value: jsonb('value'), valueType: varchar('value_type', { length: 30 }).notNull(), updatedAt: updatedAt(),
}, (t) => [uniqueIndex('app_settings_key_uq').on(t.key)]);

export const orderStatusHistories = pgTable('order_status_histories', {
  id: id(), orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  adminUserId: uuid('admin_user_id').references(() => adminUsers.id, { onDelete: 'set null' }), actorType: varchar('actor_type', { length: 20 }).notNull(),
  oldStatus: varchar('old_status', { length: 30 }), newStatus: varchar('new_status', { length: 30 }).notNull(), note: text('note'), createdAt: createdAt(),
}, (t) => [index('order_status_histories_order_created_idx').on(t.orderId, t.createdAt)]);

export const deliveryStatusHistories = pgTable('delivery_status_histories', {
  id: id(), deliveryId: uuid('delivery_id').notNull().references(() => deliveries.id, { onDelete: 'cascade' }),
  actorType: varchar('actor_type', { length: 20 }).notNull(), oldStatus: varchar('old_status', { length: 30 }),
  newStatus: varchar('new_status', { length: 30 }).notNull(), note: text('note'), createdAt: createdAt(),
}, (t) => [index('delivery_status_histories_delivery_created_idx').on(t.deliveryId, t.createdAt)]);

export const idempotencyKeys = pgTable('idempotency_keys', {
  id: id(), scope: varchar('scope', { length: 50 }).notNull(), key: varchar('key', { length: 100 }).notNull(),
  requestHash: varchar('request_hash', { length: 64 }).notNull(), responseOrderId: uuid('response_order_id').references(() => orders.id, { onDelete: 'set null' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(), createdAt: createdAt(),
}, (t) => [uniqueIndex('idempotency_keys_scope_key_uq').on(t.scope, t.key), index('idempotency_keys_expires_idx').on(t.expiresAt)]);

export const paymentWebhookEvents = pgTable('payment_webhook_events', {
  id: id(), provider: varchar('provider', { length: 50 }).notNull(), providerEventId: varchar('provider_event_id', { length: 150 }).notNull(),
  eventType: varchar('event_type', { length: 100 }).notNull(), payload: jsonb('payload').notNull(),
  processingStatus: varchar('processing_status', { length: 20 }).notNull().default('received'),
  processedAt: timestamp('processed_at', { withTimezone: true }), createdAt: createdAt(),
}, (t) => [uniqueIndex('payment_webhook_events_provider_event_uq').on(t.provider, t.providerEventId), check('payment_webhook_events_status_ck', sql`${t.processingStatus} in ('received','processing','processed','failed')`)]);

export const banners = pgTable('banners', {
  id: id(),
  title: varchar('title', { length: 150 }).notNull(),
  slug: varchar('slug', { length: 160 }).notNull(),
  subtitle: varchar('subtitle', { length: 250 }),
  content: text('content'),
  imageUrl: text('image_url'),
  badge: varchar('badge', { length: 60 }),
  theme: varchar('theme', { length: 24 }).notNull().default('forest'),
  targetPath: varchar('target_path', { length: 200 }),
  promoCode: varchar('promo_code', { length: 60 }),
  ctaText: varchar('cta_text', { length: 50 }).notNull().default('Lihat Promo'),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  startsAt: timestamp('starts_at', { withTimezone: true }),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex('banners_slug_uq').on(t.slug),
  index('banners_active_sort_idx').on(t.isActive, t.sortOrder),
  check('banners_theme_ck', sql`${t.theme} in ('forest','espresso','sage')`),
]);

export const bannerProducts = pgTable('banner_products', {
  bannerId: uuid('banner_id').notNull().references(() => banners.id, { onDelete: 'cascade' }),
  productId: uuid('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: createdAt(),
}, (t) => [
  primaryKey({ name: 'banner_products_pkey', columns: [t.bannerId, t.productId] }),
  index('banner_products_banner_idx').on(t.bannerId),
  index('banner_products_product_idx').on(t.productId),
]);

export const bannerPromotions = pgTable('banner_promotions', {
  bannerId: uuid('banner_id').notNull().references(() => banners.id, { onDelete: 'cascade' }),
  promotionId: uuid('promotion_id').notNull().references(() => promotions.id, { onDelete: 'cascade' }),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: createdAt(),
}, (t) => [
  primaryKey({ name: 'banner_promotions_pkey', columns: [t.bannerId, t.promotionId] }),
  index('banner_promotions_banner_idx').on(t.bannerId),
  index('banner_promotions_promo_idx').on(t.promotionId),
]);

export const orderReviews = pgTable('order_reviews', {
  id: id(),
  orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  rating: integer('rating').notNull(),
  tags: jsonb('tags').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  comment: text('comment'),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex('order_reviews_order_uq').on(t.orderId),
  check('order_reviews_rating_ck', sql`${t.rating} between 1 and 5`),
]);

export const ordersRelations = relations(orders, ({ one }) => ({
  review: one(orderReviews, {
    fields: [orders.id],
    references: [orderReviews.orderId],
  }),
}));

export const orderReviewsRelations = relations(orderReviews, ({ one }) => ({
  order: one(orders, {
    fields: [orderReviews.orderId],
    references: [orders.id],
  }),
}));

export const shippingMethodsRelations = relations(shippingMethods, ({ many }) => ({
  deliveries: many(deliveries),
}));

export const deliveriesRelations = relations(deliveries, ({ one }) => ({
  shippingMethod: one(shippingMethods, {
    fields: [deliveries.shippingMethodId],
    references: [shippingMethods.id],
  }),
}));

export const notifications = pgTable('notifications', {
  id: id(),
  audience: varchar('audience', { length: 30 }).notNull(),
  category: varchar('category', { length: 20 }).notNull().default('info'),
  title: varchar('title', { length: 140 }).notNull(),
  body: text('body').notNull(),
  imageUrl: text('image_url'),
  targetPath: varchar('target_path', { length: 255 }),
  isPinned: boolean('is_pinned').notNull().default(false),
  orderId: uuid('order_id').references(() => orders.id, { onDelete: 'cascade' }),
  promotionId: uuid('promotion_id').references(() => promotions.id, { onDelete: 'set null' }),
  bannerId: uuid('banner_id').references(() => banners.id, { onDelete: 'set null' }),
  createdByAdminId: uuid('created_by_admin_id').references(() => adminUsers.id, { onDelete: 'set null' }),
  isRead: boolean('is_read').notNull().default(false),
  readAt: timestamp('read_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index('notifications_audience_cat_created_idx').on(t.audience, t.category, sql`${t.createdAt} desc`),
  index('notifications_pinned_created_idx').on(t.isPinned, sql`${t.createdAt} desc`).where(sql`${t.audience} = 'guest_broadcast'`),
  index('notifications_order_idx').on(t.orderId),
  index('notifications_promotion_idx').on(t.promotionId),
  index('notifications_banner_idx').on(t.bannerId),
  index('notifications_created_by_idx').on(t.createdByAdminId),
  check('notifications_audience_ck', sql`${t.audience} in ('guest_broadcast','guest_order','admin','courier')`),
  check('notifications_category_ck', sql`${t.category} in ('promo','info')`),
  check('notifications_guest_order_ck', sql`${t.audience} <> 'guest_order' or ${t.orderId} is not null`),
]);

export const pushSubscriptions = pgTable('push_subscriptions', {
  id: id(),
  subscriberType: varchar('subscriber_type', { length: 20 }).notNull(),
  adminUserId: uuid('admin_user_id').references(() => adminUsers.id, { onDelete: 'cascade' }),
  guestDeviceId: varchar('guest_device_id', { length: 100 }),
  endpoint: text('endpoint').notNull(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  userAgent: text('user_agent'),
  isActive: boolean('is_active').notNull().default(true),
  lastPushedAt: timestamp('last_pushed_at', { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex('push_subscriptions_endpoint_uq').on(t.endpoint),
  index('push_subscriptions_type_active_idx').on(t.subscriberType, t.isActive),
  index('push_subscriptions_admin_user_idx').on(t.adminUserId),
  index('push_subscriptions_guest_device_idx').on(t.guestDeviceId),
  check('push_subscriptions_type_ck', sql`${t.subscriberType} in ('guest','admin','courier')`),
  check('push_subscriptions_actor_ck', sql`(${t.subscriberType} = 'guest' and ${t.adminUserId} is null) or (${t.subscriberType} in ('admin','courier') and ${t.adminUserId} is not null)`),
]);


