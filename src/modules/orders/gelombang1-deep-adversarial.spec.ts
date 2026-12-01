import 'dotenv/config';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { eq, inArray, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../../database/schema';
import {
  checkoutSchema,
  ORDER_ALLOWED_TRANSITIONS,
  validateOrderStatusTransition,
  type OrderStatus,
} from './orders.dto';
import { OrdersRepository } from './orders.repository';
import { PricingService } from '../pricing/pricing.service';
import { PaymentsService } from '../payments/payments.module';
import { PaymentMethodsService } from '../payments/payment-methods.service';
import { createPromotionSchema } from '../promotions/promotions.dto';
import { evaluatePromotionsStacking, type EvaluablePromotion } from '../promotions/promotions.helper';

function createRealTestContext() {
  const databaseUrl = process.env.DATABASE_URL;
  assert.ok(databaseUrl, 'DATABASE_URL wajib tersedia untuk uji deep adversarial Gelombang 1');
  const pool = new Pool({ connectionString: databaseUrl, max: 10 });
  const db = drizzle(pool, { schema });
  const pricingService = new PricingService(db);
  const operationsStub = {
    getStoreStatus: async () => ({
      isOpen: true,
      reason: 'open',
      message: 'Kafe buka',
    }),
  };
  const repo = new OrdersRepository(db, pricingService, operationsStub as never);
  const paymentsService = new PaymentsService(db, repo);
  return { pool, db, repo, paymentsService };
}

function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe('Gelombang 1 — Deep Adversarial Audit (8 Dimensi: PBT, BVA, State Matrix, Concurrency, Security)', () => {
  it('[R1-PBT] Property-Based Testing (300 kasus acak): invarian matematika promo tidak pernah dilanggar', () => {
    const rand = makeRng(20261201);
    const promoTypes = ['voucher', 'payment_method', 'delivery', 'exit_intent'] as const;
    const discountTypes = ['fixed', 'percentage', 'free_delivery'] as const;
    const paymentCodes = ['gopay_qris', 'bank_transfer', 'cash', 'cash_pickup'] as const;
    const courierCodes = ['kurir_kafe', 'gosend', 'grab_express'] as const;

    for (let run = 0; run < 300; run++) {
      const subtotal = BigInt(Math.floor(rand() * 500_000));
      const orderType = rand() < 0.7 ? 'delivery' : 'pickup';
      const deliveryFee = orderType === 'delivery' ? BigInt(Math.floor(rand() * 50_000)) : 0n;
      const paymentMethodCode = paymentCodes[Math.floor(rand() * paymentCodes.length)];
      const deliveryType =
        orderType === 'pickup' ? 'pickup' : courierCodes[Math.floor(rand() * courierCodes.length)];
      const exitIntentClaimed = rand() < 0.5;
      const useVoucher = rand() < 0.6;

      const promos: EvaluablePromotion[] = [];
      const count = 1 + Math.floor(rand() * 6);
      for (let i = 0; i < count; i++) {
        const promoType = promoTypes[Math.floor(rand() * promoTypes.length)];
        const discountType = discountTypes[Math.floor(rand() * discountTypes.length)];
        const discountValue =
          discountType === 'percentage'
            ? BigInt(1 + Math.floor(rand() * 100))
            : discountType === 'fixed'
              ? BigInt(Math.floor(rand() * 100_000))
              : 0n;

        promos.push({
          id: `pbt-${run}-${i}`,
          name: `PBT ${run}-${i}`,
          code: promoType === 'voucher' ? `V${i}` : null,
          promoType,
          discountType,
          discountValue,
          minimumSubtotal: BigInt(Math.floor(rand() * 60_000)),
          maximumDiscount: rand() < 0.5 ? BigInt(5_000 + Math.floor(rand() * 40_000)) : null,
          maximumDeliverySubsidy: rand() < 0.5 ? BigInt(3_000 + Math.floor(rand() * 20_000)) : null,
          targetPaymentMethod:
            promoType === 'payment_method'
              ? paymentMethodCode
              : rand() < 0.3
                ? paymentMethodCode
                : null,
          applicableCourier: rand() < 0.7 ? 'all' : deliveryType,
          isAutoApply: promoType === 'payment_method' || promoType === 'delivery',
          isStackable: rand() < 0.6,
          isActive: true,
        });
      }

      const voucherCode = useVoucher ? 'V0' : undefined;
      const res = evaluatePromotionsStacking(
        {
          subtotal,
          deliveryFee,
          orderType,
          deliveryType,
          paymentMethodCode,
          voucherCode,
          exitIntentClaimed,
        },
        promos,
      );

      assert.ok(res.productDiscountTotal >= 0n, `run=${run}: productDiscountTotal < 0`);
      assert.ok(
        res.productDiscountTotal <= subtotal,
        `run=${run}: productDiscountTotal (${res.productDiscountTotal}) > subtotal (${subtotal})`,
      );
      const effectiveFee = orderType === 'delivery' ? deliveryFee : 0n;
      assert.ok(res.deliveryDiscount >= 0n, `run=${run}: deliveryDiscount < 0`);
      assert.ok(
        res.deliveryDiscount <= effectiveFee,
        `run=${run}: deliveryDiscount (${res.deliveryDiscount}) > deliveryFee (${effectiveFee})`,
      );
      assert.equal(
        res.totalDiscount,
        res.productDiscountTotal + res.deliveryDiscount,
        `run=${run}: totalDiscount mismatch`,
      );
      assert.ok(
        subtotal + effectiveFee - res.totalDiscount >= 0n,
        `run=${run}: final total < 0`,
      );

      if (orderType === 'pickup') {
        assert.equal(res.deliveryDiscount, 0n, `run=${run}: pickup tidak boleh punya deliveryDiscount`);
      }
      if (!exitIntentClaimed) {
        assert.equal(
          res.appliedPromos.some((p) => p.promoType === 'exit_intent'),
          false,
          `run=${run}: exit_intent tidak boleh aktif jika exitIntentClaimed=false`,
        );
      }
      if (res.appliedVoucher && !res.appliedVoucher.isStackable) {
        assert.equal(
          res.appliedPromos.length,
          1,
          `run=${run}: voucher non-stackable harus eksklusif (1 promo)`,
        );
      }
    }
  });

  it('[R1-DTO] promotions.dto menolak BigInt overflow (> PG max), mass assignment (usageCount), & tanggal non-kalender (2026-02-31)', () => {
    const base = {
      name: 'Promo Uji DTO',
      code: 'DTO1',
      promoType: 'voucher',
      discountType: 'fixed',
      discountValue: 5000,
      minimumSubtotal: 10000,
    };

    const bigIntOverflow = createPromotionSchema.safeParse({
      ...base,
      discountValue: '99999999999999999999999',
    });
    assert.equal(
      bigIntOverflow.success,
      false,
      '[SEC-1C-06][BUG-1C-09] createPromotionSchema wajib menolak BigInt > PG int8 max',
    );

    const massAssign = createPromotionSchema.safeParse({
      ...base,
      usageCount: 999,
    });
    assert.equal(
      massAssign.success,
      false,
      '[SEC-1C-07] createPromotionSchema wajib menolak field tak dikenal (usageCount) via .strict()',
    );

    const invalidCalendar = createPromotionSchema.safeParse({
      ...base,
      validUntil: '2026-02-31',
    });
    assert.equal(
      invalidCalendar.success,
      false,
      '[BUG-1C-10] createPromotionSchema wajib menolak tanggal non-kalender 2026-02-31',
    );
  });

  it('[R2-FSM] Matriks state machine penuh 8x8 + RBAC kurir + unpaid non-COD + pickup delivering', () => {
    const allStatuses = Object.keys(ORDER_ALLOWED_TRANSITIONS) as OrderStatus[];
    assert.equal(allStatuses.length, 8);

    // 1. Admin + paid non-COD: cocokkan seluruh 64 pasangan terhadap ORDER_ALLOWED_TRANSITIONS
    for (const current of allStatuses) {
      const allowed = new Set(ORDER_ALLOWED_TRANSITIONS[current]);
      for (const target of allStatuses) {
        const res = validateOrderStatusTransition({
          currentStatus: current,
          targetStatus: target,
          orderType: 'delivery',
          paymentMethodCode: 'gopay_qris',
          paymentStatus: 'paid',
          deliveryType: 'kurir_kafe',
          fulfillmentKind: 'internal_courier',
          isPayOnFulfillment: false,
          actorRole: 'admin',
        });
        assert.equal(
          res.ok,
          allowed.has(target),
          `Mismatch transisi admin ${current} -> ${target}`,
        );
        if (current === 'completed' || current === 'cancelled') {
          assert.equal(res.ok, false);
          if (!res.ok) assert.equal(res.httpStatus, 409);
        }
      }
    }

    // 2. Unpaid non-COD dari awaiting_payment dilarang ke confirmed/preparing/ready/delivering/completed
    for (const target of ['confirmed', 'preparing', 'ready', 'delivering', 'completed'] as OrderStatus[]) {
      const res = validateOrderStatusTransition({
        currentStatus: 'awaiting_payment',
        targetStatus: target,
        orderType: 'delivery',
        paymentMethodCode: 'gopay_qris',
        paymentStatus: 'pending',
        isPayOnFulfillment: false,
        actorRole: 'admin',
      });
      assert.equal(res.ok, false, `Unpaid QRIS dilarang transisi ke ${target}`);
    }

    // 3. Pickup -> delivering selalu 400
    const pickupDelivering = validateOrderStatusTransition({
      currentStatus: 'ready',
      targetStatus: 'delivering',
      orderType: 'pickup',
      paymentMethodCode: 'cash_pickup',
      paymentStatus: 'unpaid',
      isPayOnFulfillment: true,
      actorRole: 'admin',
    });
    assert.equal(pickupDelivering.ok, false);
    if (!pickupDelivering.ok) assert.equal(pickupDelivering.httpStatus, 400);

    // 4. Courier hanya boleh ready->delivering & delivering->completed pada internal_courier
    for (const current of allStatuses) {
      for (const target of allStatuses) {
        const res = validateOrderStatusTransition({
          currentStatus: current,
          targetStatus: target,
          orderType: 'delivery',
          paymentMethodCode: 'cash',
          paymentStatus: 'unpaid',
          deliveryType: 'kurir_kafe',
          fulfillmentKind: 'internal_courier',
          isPayOnFulfillment: true,
          actorRole: 'courier',
        });
        const shouldAllow =
          (current === 'ready' && target === 'delivering') ||
          (current === 'delivering' && target === 'completed');
        assert.equal(res.ok, shouldAllow, `Courier ${current} -> ${target}`);
        if (!res.ok) assert.equal(res.httpStatus, 403);
      }
    }
  });

  it('[R2-BVA] checkoutSchema 3-Value BVA (quantity, latitude, deliverySlotStart) & Idempotency requestHash mismatch', async () => {
    const baseCheckout = {
      customerName: 'Uji BVA',
      customerPhone: '08123456789',
      orderType: 'pickup' as const,
      deliveryTimingType: 'asap' as const,
      paymentMethodCode: 'cash_pickup',
      items: [{ productId: '11111111-1111-4111-8111-111111111111', quantity: 1, addons: [] }],
    };

    // Quantity BVA: 0 (fail), 1 (pass), 50 (pass), 51 (fail)
    for (const [qty, expected] of [
      [0, false],
      [1, true],
      [50, true],
      [51, false],
    ] as const) {
      const parsed = checkoutSchema.safeParse({
        ...baseCheckout,
        items: [{ productId: '11111111-1111-4111-8111-111111111111', quantity: qty, addons: [] }],
      });
      assert.equal(parsed.success, expected, `quantity=${qty} expected=${expected}`);
    }

    // Latitude / (0,0) BVA
    const latCases = [
      [-90.01, 106.8, false],
      [0, 0, false],
      [-6.2, 106.8, true],
      [90.01, 106.8, false],
    ] as const;
    for (const [lat, lng, expected] of latCases) {
      const parsed = checkoutSchema.safeParse({
        ...baseCheckout,
        orderType: 'delivery',
        deliveryAddress: 'Jl. BVA',
        deliveryType: 'kurir_kafe',
        latitude: lat,
        longitude: lng,
      });
      assert.equal(parsed.success, expected, `lat=${lat},lng=${lng} expected=${expected}`);
    }

    // Slot BVA: past -6m (fail), +31d (fail), +2d (pass)
    const now = Date.now();
    for (const [offsetMs, expected] of [
      [-6 * 60 * 1000, false],
      [31 * 24 * 60 * 60 * 1000, false],
      [2 * 24 * 60 * 60 * 1000, true],
    ] as const) {
      const start = new Date(now + offsetMs).toISOString();
      const end = new Date(now + offsetMs + 3600_000).toISOString();
      const parsed = checkoutSchema.safeParse({
        ...baseCheckout,
        deliveryTimingType: 'scheduled',
        deliverySlotStart: start,
        deliverySlotEnd: end,
      });
      assert.equal(parsed.success, expected, `slot offset=${offsetMs} expected=${expected}`);
    }

    // Idempotency payload mismatch
    const { pool, db, repo } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const idemKey = `adv-r2-idem-${tag}`;
    const orderIds: string[] = [];
    let productId = '';

    try {
      const [prod] = await db
        .insert(schema.products)
        .values({
          name: `Kopi Idem Mismatch ${tag}`,
          slug: `kopi-idem-mis-${tag}`,
          price: 25000n,
          isAvailable: true,
          isActive: true,
        })
        .returning({ id: schema.products.id });
      productId = prod.id;

      const created = await repo.createGuestOrder(
        {
          customerName: 'Uji Idem A',
          customerPhone: '081234561111',
          customerEmail: null,
          deliveryTimingType: 'asap',
          orderType: 'pickup',
          paymentMethodCode: 'cash_pickup',
          items: [{ productId, quantity: 1, addons: [] }],
        },
        idemKey,
        `hash-A-${tag}`,
      );
      orderIds.push(created.order.id);

      await assert.rejects(
        () => repo.checkIdempotencyReplay(idemKey, `hash-B-${tag}`),
        ConflictException,
      );
    } finally {
      if (orderIds.length > 0) {
        await db.delete(schema.payments).where(inArray(schema.payments.orderId, orderIds));
        await db.delete(schema.orders).where(inArray(schema.orders.id, orderIds));
      }
      await db.delete(schema.idempotencyKeys).where(eq(schema.idempotencyKeys.key, idemKey));
      if (productId) await db.delete(schema.products).where(eq(schema.products.id, productId));
      await pool.end();
    }
  });

  it('[R3-RACE-PM] [BUG-1C-03] 2 mutasi paralel menonaktifkan 2 metode bayar terakhir di ephemeral DB hanya meloloskan TEPAT 1', async () => {
    const baseUrl = process.env.DATABASE_URL;
    assert.ok(baseUrl);
    const parsedUrl = new URL(baseUrl);
    const tempDbName = `sangray_adv_r3_${Date.now()}`;
    const adminUrl = new URL(baseUrl);
    adminUrl.pathname = '/postgres';
    const tempUrl = new URL(baseUrl);
    tempUrl.pathname = `/${tempDbName}`;

    const adminPool = new Pool({ connectionString: adminUrl.toString(), max: 2 });
    let tempPool: Pool | null = null;

    try {
      await adminPool.query(`CREATE DATABASE "${tempDbName}"`);
      tempPool = new Pool({ connectionString: tempUrl.toString(), max: 5 });
      await tempPool.query(`
        CREATE TABLE payment_methods (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          code varchar(40) NOT NULL UNIQUE,
          name varchar(120) NOT NULL,
          type varchar(20) NOT NULL,
          provider varchar(50) NOT NULL,
          archetype varchar(30) NOT NULL DEFAULT 'qr_image',
          description text,
          config jsonb NOT NULL DEFAULT '{}'::jsonb,
          allowed_order_types jsonb NOT NULL DEFAULT '["delivery","pickup"]'::jsonb,
          allowed_shipping_codes jsonb,
          min_order_amount bigint,
          max_order_amount bigint,
          requires_proof boolean NOT NULL DEFAULT true,
          sort_order integer NOT NULL DEFAULT 0,
          is_active boolean NOT NULL DEFAULT true,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );
      `);

      const tempDb = drizzle(tempPool, { schema });
      const [pmA, pmB] = await tempDb
        .insert(schema.paymentMethods)
        .values([
          {
            code: 'pm_a',
            name: 'Metode A',
            type: 'cash',
            provider: 'cash_pickup',
            archetype: 'pay_on_fulfillment',
            config: { instruction: 'Bayar A', requireCashConfirmationOnComplete: true },
            isActive: true,
          },
          {
            code: 'pm_b',
            name: 'Metode B',
            type: 'cash',
            provider: 'cash_pickup',
            archetype: 'pay_on_fulfillment',
            config: { instruction: 'Bayar B', requireCashConfirmationOnComplete: true },
            isActive: true,
          },
        ])
        .returning({ id: schema.paymentMethods.id });

      const svc = new PaymentMethodsService(tempDb);
      const settled = await Promise.allSettled([
        svc.update(pmA.id, { isActive: false }),
        svc.update(pmB.id, { isActive: false }),
      ]);

      const fulfilled = settled.filter((r) => r.status === 'fulfilled');
      const rejected = settled.filter((r) => r.status === 'rejected');
      assert.equal(fulfilled.length, 1, `Harus tepat 1 sukses, actual: ${fulfilled.length}`);
      assert.equal(rejected.length, 1, `Harus tepat 1 ditolak, actual: ${rejected.length}`);
      assert.ok(rejected[0].reason instanceof BadRequestException);

      const [{ activeCount }] = await tempDb
        .select({ activeCount: sql<number>`count(*)::int` })
        .from(schema.paymentMethods)
        .where(eq(schema.paymentMethods.isActive, true));
      assert.equal(activeCount, 1, 'Minimal 1 metode pembayaran wajib tetap aktif');
    } finally {
      if (tempPool) await tempPool.end();
      await adminPool.query(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
        [tempDbName],
      );
      await adminPool.query(`DROP DATABASE IF EXISTS "${tempDbName}"`);
      await adminPool.end();
      void parsedUrl;
    }
  });

  it('[R3-RACE-CONFIRM] 5-way parallel confirmPayment pada order yang sama hanya meloloskan TEPAT 1', async () => {
    const { pool, db, paymentsService } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const orderIds: string[] = [];

    try {
      const [pm] = await db.select({ id: schema.paymentMethods.id }).from(schema.paymentMethods).limit(1);
      assert.ok(pm);

      const [order] = await db
        .insert(schema.orders)
        .values({
          orderNumber: `ADV5C-${tag}`.slice(0, 28),
          accessTokenHash: `tok-5c-${tag}`,
          customerName: 'Uji 5x Confirm',
          customerPhone: '081234569999',
          orderType: 'pickup',
          status: 'awaiting_payment',
          paymentStatus: 'pending',
          paymentMethodId: pm.id,
          paymentMethodCodeSnapshot: 'gopay_qris',
          paymentMethodSnapshot: { code: 'gopay_qris', archetype: 'qr_image' },
          subtotal: 30000n,
          totalAmount: 30000n,
        })
        .returning();
      orderIds.push(order.id);

      const settled = await Promise.allSettled(
        [0, 1, 2, 3, 4].map(() => paymentsService.confirmPayment(order.id, {})),
      );
      const fulfilled = settled.filter((r) => r.status === 'fulfilled');
      const rejected = settled.filter((r) => r.status === 'rejected');
      assert.equal(fulfilled.length, 1, `Harus tepat 1 confirmPayment sukses, actual: ${fulfilled.length}`);
      assert.equal(rejected.length, 4);
      for (const r of rejected) {
        assert.ok(r.reason instanceof ConflictException);
      }

      const paidRows = await db
        .select()
        .from(schema.payments)
        .where(eq(schema.payments.orderId, order.id));
      assert.equal(paidRows.length, 1);
      assert.equal(paidRows[0].status, 'paid');
    } finally {
      if (orderIds.length > 0) {
        await db.delete(schema.payments).where(inArray(schema.payments.orderId, orderIds));
        await db.delete(schema.orders).where(inArray(schema.orders.id, orderIds));
      }
      await pool.end();
    }
  });
});
