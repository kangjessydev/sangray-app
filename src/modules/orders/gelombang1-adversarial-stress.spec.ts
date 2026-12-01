import 'dotenv/config';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../../database/schema';
import { OrdersRepository } from './orders.repository';
import { PricingService } from '../pricing/pricing.service';
import { PaymentsService } from '../payments/payments.module';
import { evaluatePromotionsStacking, type EvaluablePromotion } from '../promotions/promotions.helper';

function createRealTestContext(options?: {
  storeOpenNow?: boolean;
  storeOpenAtSlot?: (targetDate?: Date) => boolean;
}) {
  const databaseUrl = process.env.DATABASE_URL;
  assert.ok(databaseUrl, 'DATABASE_URL wajib tersedia untuk uji adversarial Gelombang 1');
  const pool = new Pool({ connectionString: databaseUrl, max: 10 });
  const db = drizzle(pool, { schema });
  const pricingService = new PricingService(db);
  const operationsStub = {
    getStoreStatus: async (targetDate?: Date) => {
      const open = targetDate && options?.storeOpenAtSlot
        ? options.storeOpenAtSlot(targetDate)
        : (options?.storeOpenNow ?? true);
      return {
        isOpen: open,
        reason: open ? 'open' : 'closed',
        message: open ? 'Kafe buka' : 'Kafe sedang tutup',
      };
    },
  };
  const repo = new OrdersRepository(db, pricingService, operationsStub as never);
  const paymentsService = new PaymentsService(db, repo);
  return { pool, db, repo, paymentsService };
}

async function cleanupTestData(
  db: ReturnType<typeof drizzle<typeof schema>>,
  ids: {
    orderIds?: string[];
    idempotencyKeys?: string[];
    promoIds?: string[];
    productIds?: string[];
    paymentMethodIds?: string[];
  },
) {
  if (ids.orderIds && ids.orderIds.length > 0) {
    await db.delete(schema.payments).where(inArray(schema.payments.orderId, ids.orderIds));
    await db.delete(schema.deliveries).where(inArray(schema.deliveries.orderId, ids.orderIds));
    await db.delete(schema.orders).where(inArray(schema.orders.id, ids.orderIds));
  }
  if (ids.idempotencyKeys && ids.idempotencyKeys.length > 0) {
    await db
      .delete(schema.idempotencyKeys)
      .where(inArray(schema.idempotencyKeys.key, ids.idempotencyKeys));
  }
  if (ids.promoIds && ids.promoIds.length > 0) {
    await db.delete(schema.promotions).where(inArray(schema.promotions.id, ids.promoIds));
  }
  if (ids.productIds && ids.productIds.length > 0) {
    await db.delete(schema.products).where(inArray(schema.products.id, ids.productIds));
  }
  if (ids.paymentMethodIds && ids.paymentMethodIds.length > 0) {
    await db.delete(schema.paymentMethods).where(inArray(schema.paymentMethods.id, ids.paymentMethodIds));
  }
}

describe('Gelombang 1 — Adversarial Stress Suite (Boundary, Concurrency, Closed Hours, Expired, Rp 0)', () => {
  it('[ADV-01] Boundary minimumSubtotal (49999 vs 50000 vs 50001) & maxOrderAmount (50000 vs 50001)', async () => {
    const voucher50k: EvaluablePromotion = {
      id: 'adv-min50k',
      name: 'Min 50rb',
      code: 'MIN50K',
      promoType: 'voucher',
      discountType: 'fixed',
      discountValue: 5000n,
      minimumSubtotal: 50000n,
      isStackable: true,
      isActive: true,
    };

    const below = evaluatePromotionsStacking(
      {
        subtotal: 49999n,
        deliveryFee: 0n,
        orderType: 'pickup',
        deliveryType: 'pickup',
        paymentMethodCode: 'cash_pickup',
        voucherCode: 'MIN50K',
      },
      [voucher50k],
    );
    assert.ok(below.voucherError, '49999 wajib ditolak untuk minimumSubtotal=50000');
    assert.equal(below.productDiscountTotal, 0n);

    const exact = evaluatePromotionsStacking(
      {
        subtotal: 50000n,
        deliveryFee: 0n,
        orderType: 'pickup',
        deliveryType: 'pickup',
        paymentMethodCode: 'cash_pickup',
        voucherCode: 'MIN50K',
      },
      [voucher50k],
    );
    assert.equal(exact.voucherError, null);
    assert.equal(exact.productDiscountTotal, 5000n);

    const above = evaluatePromotionsStacking(
      {
        subtotal: 50001n,
        deliveryFee: 0n,
        orderType: 'pickup',
        deliveryType: 'pickup',
        paymentMethodCode: 'cash_pickup',
        voucherCode: 'MIN50K',
      },
      [voucher50k],
    );
    assert.equal(above.voucherError, null);
    assert.equal(above.productDiscountTotal, 5000n);

    // Uji boundary maxOrderAmount=50000n di DB
    const { pool, db, repo } = createRealTestContext({ storeOpenNow: true });
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const pmCode = `adv_cap_${tag}`.slice(0, 35);
    const idemExact = `adv-cap-ok-${tag}`;
    const idemOver = `adv-cap-over-${tag}`;
    const orderIds: string[] = [];
    let pmId = '';
    let prodExactId = '';
    let prodOverId = '';

    try {
      const [pm] = await db
        .insert(schema.paymentMethods)
        .values({
          code: pmCode,
          name: 'COD Cap 50k',
          type: 'cash',
          provider: 'cash_pickup',
          archetype: 'pay_on_fulfillment',
          config: { instruction: 'Bayar pas', requireCashConfirmationOnComplete: true },
          allowedOrderTypes: ['pickup'],
          maxOrderAmount: 50000n,
          requiresProof: false,
          sortOrder: 999,
          isActive: true,
        })
        .returning({ id: schema.paymentMethods.id });
      pmId = pm.id;

      const [p1] = await db
        .insert(schema.products)
        .values({
          name: `Exact 50k ${tag}`,
          slug: `exact-50k-${tag}`,
          price: 50000n,
          isAvailable: true,
          isActive: true,
        })
        .returning({ id: schema.products.id });
      const [p2] = await db
        .insert(schema.products)
        .values({
          name: `Over 50k ${tag}`,
          slug: `over-50k-${tag}`,
          price: 50001n,
          isAvailable: true,
          isActive: true,
        })
        .returning({ id: schema.products.id });
      prodExactId = p1.id;
      prodOverId = p2.id;

      const okOrder = await repo.createGuestOrder(
        {
          customerName: 'Boundary 50k',
          customerPhone: '081234560001',
          customerEmail: null,
          deliveryTimingType: 'asap',
          orderType: 'pickup',
          paymentMethodCode: pmCode,
          items: [{ productId: prodExactId, quantity: 1, addons: [] }],
        },
        idemExact,
        `hash-${idemExact}`,
      );
      orderIds.push(okOrder.order.id);
      assert.equal(Number(okOrder.order.totalAmount), 50000);

      await assert.rejects(
        () =>
          repo.createGuestOrder(
            {
              customerName: 'Boundary 50001',
              customerPhone: '081234560002',
              customerEmail: null,
              deliveryTimingType: 'asap',
              orderType: 'pickup',
              paymentMethodCode: pmCode,
              items: [{ productId: prodOverId, quantity: 1, addons: [] }],
            },
            idemOver,
            `hash-${idemOver}`,
          ),
        BadRequestException,
      );
    } finally {
      await cleanupTestData(db, {
        orderIds,
        idempotencyKeys: [idemExact, idemOver],
        productIds: [prodExactId, prodOverId].filter(Boolean),
        paymentMethodIds: pmId ? [pmId] : [],
      });
      await pool.end();
    }
  });

  it('[ADV-02] 5 user berbeda paralel memperebutkan voucher usageLimit=2 -> tepat 2 sukses, 3 ditolak ConflictException, usageCount=2', async () => {
    const { pool, db, repo } = createRealTestContext({ storeOpenNow: true });
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const promoCode = `ADV5RACE_${tag}`.slice(0, 35).toUpperCase();
    const idemKeys = [0, 1, 2, 3, 4].map((i) => `adv-5race-${tag}-${i}`);
    const orderIds: string[] = [];
    let productId = '';
    let promoId = '';

    try {
      const [prod] = await db
        .insert(schema.products)
        .values({
          name: `Kopi 5Race ${tag}`,
          slug: `kopi-5race-${tag}`,
          price: 30000n,
          isAvailable: true,
          isActive: true,
        })
        .returning({ id: schema.products.id });
      productId = prod.id;

      const [promo] = await db
        .insert(schema.promotions)
        .values({
          name: `Kuota 2 ${tag}`,
          code: promoCode,
          promoType: 'voucher',
          discountType: 'fixed',
          discountValue: 5000n,
          minimumSubtotal: 10000n,
          usageLimit: 2,
          usageCount: 0,
          applicableCourier: 'all',
          isActive: true,
        })
        .returning({ id: schema.promotions.id });
      promoId = promo.id;

      const results = await Promise.allSettled(
        idemKeys.map((key, idx) =>
          repo.createGuestOrder(
            {
              customerName: `User Race ${idx}`,
              customerPhone: `08123457000${idx}`,
              customerEmail: null,
              deliveryTimingType: 'asap',
              orderType: 'pickup',
              paymentMethodCode: 'cash_pickup',
              promoCode,
              items: [{ productId, quantity: 1, addons: [] }],
            },
            key,
            `hash-${key}`,
          ),
        ),
      );

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');
      for (const r of fulfilled) {
        orderIds.push(r.value.order.id);
      }

      assert.equal(fulfilled.length, 2, `Harus tepat 2 checkout sukses, actual: ${fulfilled.length}`);
      assert.equal(rejected.length, 3, `Harus tepat 3 checkout ditolak, actual: ${rejected.length}`);
      for (const rej of rejected) {
        assert.ok(rej.reason instanceof ConflictException);
      }

      const [reloadedPromo] = await db
        .select()
        .from(schema.promotions)
        .where(eq(schema.promotions.id, promoId));
      assert.equal(reloadedPromo.usageCount, 2);
    } finally {
      await cleanupTestData(db, {
        orderIds,
        idempotencyKeys: idemKeys,
        promoIds: promoId ? [promoId] : [],
        productIds: productId ? [productId] : [],
      });
      await pool.end();
    }
  });

  it('[ADV-03] Checkout saat jam tutup: ASAP ditolak, Scheduled slot jam tutup ditolak, Scheduled slot jam buka diterima', async () => {
    const openSlotMs = Date.now() + 24 * 60 * 60 * 1000;
    const closedSlotMs = Date.now() + 48 * 60 * 60 * 1000;
    const { pool, db, repo } = createRealTestContext({
      storeOpenNow: false,
      storeOpenAtSlot: (targetDate?: Date) => {
        if (!targetDate) return false;
        return Math.abs(targetDate.getTime() - openSlotMs) < 60_000;
      },
    });
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const idemAsap = `adv-closed-asap-${tag}`;
    const idemClosedSlot = `adv-closed-slot-${tag}`;
    const idemOpenSlot = `adv-open-slot-${tag}`;
    const orderIds: string[] = [];
    let productId = '';

    try {
      const [prod] = await db
        .insert(schema.products)
        .values({
          name: `Kopi Jam Tutup ${tag}`,
          slug: `kopi-jam-tutup-${tag}`,
          price: 25000n,
          isAvailable: true,
          isActive: true,
        })
        .returning({ id: schema.products.id });
      productId = prod.id;

      await assert.rejects(
        () =>
          repo.createGuestOrder(
            {
              customerName: 'Uji Tutup ASAP',
              customerPhone: '081234580001',
              customerEmail: null,
              deliveryTimingType: 'asap',
              orderType: 'pickup',
              paymentMethodCode: 'cash_pickup',
              items: [{ productId, quantity: 1, addons: [] }],
            },
            idemAsap,
            `hash-${idemAsap}`,
          ),
        ConflictException,
      );

      await assert.rejects(
        () =>
          repo.createGuestOrder(
            {
              customerName: 'Uji Slot Tutup',
              customerPhone: '081234580002',
              customerEmail: null,
              deliveryTimingType: 'scheduled',
              deliverySlotStart: new Date(closedSlotMs).toISOString(),
              deliverySlotEnd: new Date(closedSlotMs + 3600_000).toISOString(),
              orderType: 'pickup',
              paymentMethodCode: 'cash_pickup',
              items: [{ productId, quantity: 1, addons: [] }],
            },
            idemClosedSlot,
            `hash-${idemClosedSlot}`,
          ),
        BadRequestException,
      );

      const okScheduled = await repo.createGuestOrder(
        {
          customerName: 'Uji Slot Buka',
          customerPhone: '081234580003',
          customerEmail: null,
          deliveryTimingType: 'scheduled',
          deliverySlotStart: new Date(openSlotMs).toISOString(),
          deliverySlotEnd: new Date(openSlotMs + 3600_000).toISOString(),
          orderType: 'pickup',
          paymentMethodCode: 'cash_pickup',
          items: [{ productId, quantity: 1, addons: [] }],
        },
        idemOpenSlot,
        `hash-${idemOpenSlot}`,
      );
      orderIds.push(okScheduled.order.id);
      assert.equal(okScheduled.order.status, 'placed');
    } finally {
      await cleanupTestData(db, {
        orderIds,
        idempotencyKeys: [idemAsap, idemClosedSlot, idemOpenSlot],
        productIds: productId ? [productId] : [],
      });
      await pool.end();
    }
  });

  it('[ADV-04] Promo expired (endsAt 1s lalu) ditolak, serta submitPaymentProof & confirmPayment saat paymentExpiresAt lewat otomatis cancel + restore kuota', async () => {
    const { pool, db, repo, paymentsService } = createRealTestContext({ storeOpenNow: true });
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const expiredCode = `EXP1S_${tag}`.slice(0, 35).toUpperCase();
    const activeCode = `ACT1S_${tag}`.slice(0, 35).toUpperCase();
    const idemExpPromo = `adv-exp-promo-${tag}`;
    const idemOrd1 = `adv-exp-ord1-${tag}`;
    const idemOrd2 = `adv-exp-ord2-${tag}`;
    const orderIds: string[] = [];
    const promoIds: string[] = [];
    let productId = '';

    try {
      const [prod] = await db
        .insert(schema.products)
        .values({
          name: `Kopi Expired ${tag}`,
          slug: `kopi-expired-${tag}`,
          price: 30000n,
          isAvailable: true,
          isActive: true,
        })
        .returning({ id: schema.products.id });
      productId = prod.id;

      const [expiredPromo] = await db
        .insert(schema.promotions)
        .values({
          name: `Promo Expired 1s ${tag}`,
          code: expiredCode,
          promoType: 'voucher',
          discountType: 'fixed',
          discountValue: 5000n,
          minimumSubtotal: 10000n,
          endsAt: new Date(Date.now() - 1000),
          isActive: true,
        })
        .returning({ id: schema.promotions.id });

      const [activePromo] = await db
        .insert(schema.promotions)
        .values({
          name: `Promo Aktif Restore ${tag}`,
          code: activeCode,
          promoType: 'voucher',
          discountType: 'fixed',
          discountValue: 5000n,
          minimumSubtotal: 10000n,
          usageLimit: 10,
          usageCount: 0,
          isActive: true,
        })
        .returning({ id: schema.promotions.id });
      promoIds.push(expiredPromo.id, activePromo.id);

      await assert.rejects(
        () =>
          repo.createGuestOrder(
            {
              customerName: 'Uji Promo Expired',
              customerPhone: '081234590001',
              customerEmail: null,
              deliveryTimingType: 'asap',
              orderType: 'pickup',
              paymentMethodCode: 'cash_pickup',
              promoCode: expiredCode,
              items: [{ productId, quantity: 1, addons: [] }],
            },
            idemExpPromo,
            `hash-${idemExpPromo}`,
          ),
        BadRequestException,
      );

      // Order 1 expired saat submitPaymentProof
      const ord1 = await repo.createGuestOrder(
        {
          customerName: 'Uji Proof Expired',
          customerPhone: '081234590002',
          customerEmail: null,
          deliveryTimingType: 'asap',
          orderType: 'pickup',
          paymentMethodCode: 'gopay_qris',
          promoCode: activeCode,
          items: [{ productId, quantity: 1, addons: [] }],
        },
        idemOrd1,
        `hash-${idemOrd1}`,
      );
      orderIds.push(ord1.order.id);
      await db
        .update(schema.orders)
        .set({ paymentExpiresAt: new Date(Date.now() - 1000) })
        .where(eq(schema.orders.id, ord1.order.id));

      const validPng =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      await assert.rejects(
        () =>
          repo.submitPaymentProof(
            ord1.order.orderNumber,
            { paymentProofUrl: validPng },
            ord1.rawAccessToken ?? undefined,
          ),
        ConflictException,
      );

      // Order 2 expired saat confirmPayment
      const ord2 = await repo.createGuestOrder(
        {
          customerName: 'Uji Confirm Expired',
          customerPhone: '081234590003',
          customerEmail: null,
          deliveryTimingType: 'asap',
          orderType: 'pickup',
          paymentMethodCode: 'gopay_qris',
          promoCode: activeCode,
          items: [{ productId, quantity: 1, addons: [] }],
        },
        idemOrd2,
        `hash-${idemOrd2}`,
      );
      orderIds.push(ord2.order.id);
      await db
        .update(schema.orders)
        .set({ paymentExpiresAt: new Date(Date.now() - 1000) })
        .where(eq(schema.orders.id, ord2.order.id));

      await assert.rejects(() => paymentsService.confirmPayment(ord2.order.id, {}), ConflictException);

      const [reloadedPromo] = await db
        .select()
        .from(schema.promotions)
        .where(eq(schema.promotions.id, activePromo.id));
      assert.equal(reloadedPromo.usageCount, 0, 'Kuota promo wajib dikembalikan ke 0 setelah kedua order expired');
    } finally {
      await cleanupTestData(db, {
        orderIds,
        idempotencyKeys: [idemExpPromo, idemOrd1, idemOrd2],
        promoIds,
        productIds: productId ? [productId] : [],
      });
      await pool.end();
    }
  });

  it('[ADV-05] Produk gratis Rp 0 (totalAmount = 0n) pada cash_pickup selesai sampai completed tanpa codCashConfirmed', async () => {
    const { pool, db, repo } = createRealTestContext({ storeOpenNow: true });
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const idemKey = `adv-free-cod-${tag}`;
    const orderIds: string[] = [];
    let productId = '';

    try {
      const [prod] = await db
        .insert(schema.products)
        .values({
          name: `Produk Gratis ${tag}`,
          slug: `produk-gratis-${tag}`,
          price: 0n,
          isAvailable: true,
          isActive: true,
        })
        .returning({ id: schema.products.id });
      productId = prod.id;

      const created = await repo.createGuestOrder(
        {
          customerName: 'Uji Produk Gratis',
          customerPhone: '081234590099',
          customerEmail: null,
          deliveryTimingType: 'asap',
          orderType: 'pickup',
          paymentMethodCode: 'cash_pickup',
          items: [{ productId, quantity: 1, addons: [] }],
        },
        idemKey,
        `hash-${idemKey}`,
      );
      orderIds.push(created.order.id);

      assert.equal(Number(created.order.totalAmount), 0);
      assert.equal(created.order.status, 'confirmed');
      assert.equal(created.order.paymentStatus, 'paid');

      await repo.updateOrderStatus(created.order.id, { status: 'preparing' }, { role: 'staff' });
      await repo.updateOrderStatus(created.order.id, { status: 'ready' }, { role: 'staff' });
      const completed = await repo.updateOrderStatus(
        created.order.id,
        { status: 'completed' },
        { role: 'staff' },
      );
      assert.ok(completed);
      assert.equal(completed.status, 'completed');
      assert.equal(completed.paymentStatus, 'paid');
    } finally {
      await cleanupTestData(db, {
        orderIds,
        idempotencyKeys: [idemKey],
        productIds: productId ? [productId] : [],
      });
      await pool.end();
    }
  });
});
