import 'dotenv/config';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { eq, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../../database/schema';
import { OrdersRepository } from './orders.repository';
import { validateOrderStatusTransition } from './orders.dto';
import { evaluatePromotionsStacking, type EvaluablePromotion } from '../promotions/promotions.helper';
import { PricingService } from '../pricing/pricing.service';

function createRealTestContext() {
  const databaseUrl = process.env.DATABASE_URL;
  assert.ok(databaseUrl, 'DATABASE_URL wajib tersedia untuk uji Fase 1B Batch 1');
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
  return { pool, db, repo };
}

async function cleanupTestData(
  db: ReturnType<typeof drizzle<typeof schema>>,
  ids: {
    orderIds?: string[];
    idempotencyKeys?: string[];
    promoIds?: string[];
    productIds?: string[];
  },
) {
  if (ids.orderIds && ids.orderIds.length > 0) {
    await db.delete(schema.payments).where(inArray(schema.payments.orderId, ids.orderIds));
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
}

describe('Fase 1B Batch 1 — P0 Core (K1, K2, K3) & Sweeper [BUG-1B-03] (Strict Red-First TDD)', () => {
  it('[K1][INS-1B-03] Unit: validateOrderStatusTransition mengizinkan placed -> preparing untuk cash & cash_pickup', () => {
    const cashRes = validateOrderStatusTransition({
      currentStatus: 'placed',
      targetStatus: 'preparing',
      orderType: 'delivery',
      paymentMethodCode: 'cash',
      paymentStatus: 'unpaid',
      deliveryType: 'kurir_kafe',
      fulfillmentKind: 'internal_courier',
      isPayOnFulfillment: true,
      actorRole: 'admin',
    });
    assert.equal(cashRes.ok, true);

    const pickupRes = validateOrderStatusTransition({
      currentStatus: 'placed',
      targetStatus: 'preparing',
      orderType: 'pickup',
      paymentMethodCode: 'cash_pickup',
      paymentStatus: 'unpaid',
      isPayOnFulfillment: true,
      actorRole: 'admin',
    });
    assert.equal(pickupRes.ok, true);
  });

  it('[K1][INS-1B-03] Integrasi: updateOrderStatus dari placed -> preparing sukses dan mengisi confirmedAt', async () => {
    const { pool, db, repo } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const idemKey = `fb1-k1-${tag}`;
    const createdOrderIds: string[] = [];
    let productId = '';

    try {
      const [prod] = await db
        .insert(schema.products)
        .values({
          name: `Kopi K1 ${tag}`,
          slug: `kopi-k1-${tag}`,
          price: 25000n,
          isAvailable: true,
          isActive: true,
          isPreorder: false,
        })
        .returning({ id: schema.products.id });
      productId = prod.id;

      const created = await repo.createGuestOrder(
        {
          customerName: 'Uji K1',
          customerPhone: '081234500001',
          customerEmail: null,
          deliveryTimingType: 'asap',
          orderType: 'pickup',
          paymentMethodCode: 'cash_pickup',
          items: [{ productId, quantity: 1, addons: [] }],
        },
        idemKey,
        `hash-${idemKey}`,
      );
      createdOrderIds.push(created.order.id);
      assert.equal(created.order.status, 'placed');

      const updated = await repo.updateOrderStatus(
        created.order.id,
        { status: 'preparing' },
        { role: 'admin' },
      );
      assert.ok(updated, 'updated order wajib dikembalikan');
      assert.equal(updated.status, 'preparing');
      assert.ok(updated.confirmedAt, 'confirmedAt wajib terisi saat langsung masuk preparing');
    } finally {
      await cleanupTestData(db, {
        orderIds: createdOrderIds,
        idempotencyKeys: [idemKey],
        productIds: productId ? [productId] : [],
      });
      await pool.end();
    }
  });

  it('[K2][BUG-1B-02] Integrasi: order diskon 100% (totalAmount = 0n) langsung confirmed+paid tanpa row payments bernilai 0 dan bisa sampai completed', async () => {
    const { pool, db, repo } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const promoCode = `FREE100_${tag}`.slice(0, 35).toUpperCase();
    const idemKey = `fb1-k2-${tag}`;
    const createdOrderIds: string[] = [];
    let productId = '';
    let promoId = '';

    try {
      const [prod] = await db
        .insert(schema.products)
        .values({
          name: `Kopi K2 Free ${tag}`,
          slug: `kopi-k2-free-${tag}`,
          price: 20000n,
          isAvailable: true,
          isActive: true,
          isPreorder: false,
        })
        .returning({ id: schema.products.id });
      productId = prod.id;

      const [promo] = await db
        .insert(schema.promotions)
        .values({
          name: `Diskon 100% ${tag}`,
          code: promoCode,
          promoType: 'voucher',
          discountType: 'percentage',
          discountValue: 100n,
          minimumSubtotal: 10000n,
          usageLimit: 10,
          usageCount: 0,
          applicableCourier: 'all',
          isActive: true,
        })
        .returning({ id: schema.promotions.id });
      promoId = promo.id;

      const created = await repo.createGuestOrder(
        {
          customerName: 'Uji K2 Free',
          customerPhone: '081234500002',
          customerEmail: null,
          deliveryTimingType: 'asap',
          orderType: 'pickup',
          paymentMethodCode: 'gopay_qris',
          promoCode,
          items: [{ productId, quantity: 1, addons: [] }],
        },
        idemKey,
        `hash-${idemKey}`,
      );
      createdOrderIds.push(created.order.id);

      assert.equal(Number(created.order.totalAmount), 0);
      assert.equal(created.order.status, 'confirmed');
      assert.equal(created.order.paymentStatus, 'paid');
      assert.ok(created.order.confirmedAt, 'confirmedAt wajib terisi untuk order total Rp 0');
      assert.equal(created.order.paymentExpiresAt, null);

      const paymentRows = await db
        .select()
        .from(schema.payments)
        .where(eq(schema.payments.orderId, created.order.id));
      assert.equal(
        paymentRows.length,
        0,
        'Order total Rp 0 tidak boleh menyisipkan baris payments bernilai 0',
      );

      await repo.updateOrderStatus(created.order.id, { status: 'preparing' }, { role: 'admin' });
      await repo.updateOrderStatus(created.order.id, { status: 'ready' }, { role: 'admin' });
      const completed = await repo.updateOrderStatus(
        created.order.id,
        { status: 'completed' },
        { role: 'admin' },
      );
      assert.ok(completed);
      assert.equal(completed.status, 'completed');
      assert.equal(completed.paymentStatus, 'paid');
    } finally {
      await cleanupTestData(db, {
        orderIds: createdOrderIds,
        idempotencyKeys: [idemKey],
        promoIds: promoId ? [promoId] : [],
        productIds: productId ? [productId] : [],
      });
      await pool.end();
    }
  });

  it('[K3][BUG-1B-01] Unit: evaluatePromotionsStacking melewati auto-apply promo yang sudah mencapai maxUsesPerCustomer dan menolak voucher eksplisit', () => {
    const autoPromo: EvaluablePromotion = {
      id: 'promo-auto-1',
      name: 'Auto Diskon Cash Pickup',
      code: null,
      promoType: 'payment_method',
      discountType: 'fixed',
      discountValue: 5000n,
      minimumSubtotal: 10000n,
      targetPaymentMethod: 'cash_pickup',
      isAutoApply: true,
      isStackable: true,
      maxUsesPerCustomer: 1,
      isActive: true,
    };

    const voucherPromo: EvaluablePromotion = {
      id: 'promo-voucher-1',
      name: 'Voucher Sekali Pakai',
      code: 'ONCE1',
      promoType: 'voucher',
      discountType: 'fixed',
      discountValue: 5000n,
      minimumSubtotal: 10000n,
      isStackable: true,
      maxUsesPerCustomer: 1,
      isActive: true,
    };

    const autoSkipped = evaluatePromotionsStacking(
      {
        subtotal: 30000n,
        deliveryFee: 0n,
        orderType: 'pickup',
        deliveryType: 'pickup',
        paymentMethodCode: 'cash_pickup',
        customerUsageByPromoId: new Map([[autoPromo.id, 1]]),
      } as unknown as Parameters<typeof evaluatePromotionsStacking>[0],
      [autoPromo],
    );
    assert.equal(autoSkipped.appliedPromos.length, 0);
    assert.equal(autoSkipped.productDiscountTotal, 0n);

    const voucherRejected = evaluatePromotionsStacking(
      {
        subtotal: 30000n,
        deliveryFee: 0n,
        orderType: 'pickup',
        deliveryType: 'pickup',
        paymentMethodCode: 'cash_pickup',
        voucherCode: 'ONCE1',
        customerUsageByPromoId: new Map([[voucherPromo.id, 1]]),
      } as unknown as Parameters<typeof evaluatePromotionsStacking>[0],
      [voucherPromo],
    );
    assert.ok(
      voucherRejected.voucherError &&
        voucherRejected.voucherError.toLowerCase().includes('batas penggunaan'),
      `voucherError harus menyebut batas penggunaan, actual: ${voucherRejected.voucherError}`,
    );
  });

  it('[K3][BUG-1B-01] Integrasi: pelanggan berulang tetap sukses checkout saat promo auto-apply mencapai maxUsesPerCustomer=1', async () => {
    const { pool, db, repo } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const idem1 = `fb1-k3-1-${tag}`;
    const idem2 = `fb1-k3-2-${tag}`;
    const customerPhone = `081999${String(Date.now()).slice(-6)}`;
    const createdOrderIds: string[] = [];
    let productId = '';
    let promoId = '';

    try {
      const [prod] = await db
        .insert(schema.products)
        .values({
          name: `Kopi K3 Auto ${tag}`,
          slug: `kopi-k3-auto-${tag}`,
          price: 30000n,
          isAvailable: true,
          isActive: true,
          isPreorder: false,
        })
        .returning({ id: schema.products.id });
      productId = prod.id;

      const [promo] = await db
        .insert(schema.promotions)
        .values({
          name: `Auto Once ${tag}`,
          code: null,
          promoType: 'payment_method',
          discountType: 'fixed',
          discountValue: 5000n,
          minimumSubtotal: 10000n,
          targetPaymentMethod: 'cash_pickup',
          isAutoApply: true,
          isStackable: true,
          usageLimit: 100,
          usageCount: 0,
          maxUsesPerCustomer: 1,
          applicableCourier: 'all',
          isActive: true,
        })
        .returning({ id: schema.promotions.id });
      promoId = promo.id;

      const first = await repo.createGuestOrder(
        {
          customerName: 'Uji K3 First',
          customerPhone,
          customerEmail: null,
          deliveryTimingType: 'asap',
          orderType: 'pickup',
          paymentMethodCode: 'cash_pickup',
          items: [{ productId, quantity: 1, addons: [] }],
        },
        idem1,
        `hash-${idem1}`,
      );
      createdOrderIds.push(first.order.id);
      assert.equal(Number(first.order.productDiscountTotal), 5000);

      const second = await repo.createGuestOrder(
        {
          customerName: 'Uji K3 Second',
          customerPhone,
          customerEmail: null,
          deliveryTimingType: 'asap',
          orderType: 'pickup',
          paymentMethodCode: 'cash_pickup',
          items: [{ productId, quantity: 1, addons: [] }],
        },
        idem2,
        `hash-${idem2}`,
      );
      createdOrderIds.push(second.order.id);
      assert.equal(
        Number(second.order.productDiscountTotal),
        0,
        'Checkout ke-2 harus lolos tanpa promo auto-apply yang sudah habis kuota per pelanggan',
      );
      assert.equal(Number(second.order.totalAmount), 30000);
    } finally {
      await cleanupTestData(db, {
        orderIds: createdOrderIds,
        idempotencyKeys: [idem1, idem2],
        promoIds: promoId ? [promoId] : [],
        productIds: productId ? [productId] : [],
      });
      await pool.end();
    }
  });

  it('[BUG-1B-03] onModuleInit tetap menyalakan expirySweeperTimer meski DISABLE_AUTO_SEED=true dan membersihkannya saat onModuleDestroy', async () => {
    const { pool, repo } = createRealTestContext();
    const prevAutoSeed = process.env.DISABLE_AUTO_SEED;
    process.env.DISABLE_AUTO_SEED = 'true';

    try {
      await repo.onModuleInit();
      const timer = (repo as unknown as { expirySweeperTimer: unknown }).expirySweeperTimer;
      assert.ok(timer, 'expirySweeperTimer wajib aktif meski DISABLE_AUTO_SEED=true');
      repo.onModuleDestroy();
      const afterDestroy = (repo as unknown as { expirySweeperTimer: unknown }).expirySweeperTimer;
      assert.equal(afterDestroy, null, 'expirySweeperTimer wajib dibersihkan saat onModuleDestroy');
    } finally {
      if (prevAutoSeed === undefined) {
        delete process.env.DISABLE_AUTO_SEED;
      } else {
        process.env.DISABLE_AUTO_SEED = prevAutoSeed;
      }
      await pool.end();
    }
  });
});
