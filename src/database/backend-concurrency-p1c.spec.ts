import 'dotenv/config';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ConflictException, GoneException } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';
import { OrdersRepository } from '../modules/orders/orders.repository';
import { PricingService } from '../modules/pricing/pricing.service';
import { AdminPricingController } from '../modules/pricing/pricing.module';
import { PreorderService } from '../modules/preorder/preorder.service';

function createRealTestContext() {
  const databaseUrl = process.env.DATABASE_URL;
  assert.ok(databaseUrl, 'DATABASE_URL wajib tersedia untuk uji P1-C');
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
  const preorderService = new PreorderService(db);
  return { pool, db, repo, pricingService, preorderService };
}

async function cleanupTestData(
  db: ReturnType<typeof drizzle<typeof schema>>,
  ids: {
    orderIds?: string[];
    idempotencyKeys?: string[];
    promoIds?: string[];
    productIds?: string[];
    poBatchIds?: string[];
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
  if (ids.poBatchIds && ids.poBatchIds.length > 0) {
    await db.delete(schema.poBatches).where(inArray(schema.poBatches.id, ids.poBatchIds));
  }
}

describe('Batch P1-C — Concurrency, Quota Restore, Legacy Pricing & PO Delete (Strict Red-First TDD)', () => {
  it('[BUG-02] 5 checkout paralel dengan nomor HP sama & max_uses_per_customer=1 hanya meloloskan TEPAT 1 order dan usage_count=1', async () => {
    const { pool, db, repo } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const promoCode = `P1CRACE_${tag}`.slice(0, 35).toUpperCase();
    const createdOrderIds: string[] = [];
    const idemKeys = [0, 1, 2, 3, 4].map((i) => `p1c-race-${tag}-${i}`);
    let productId = '';
    let promoId = '';

    try {
      const [prod] = await db
        .insert(schema.products)
        .values({
          name: `Kopi Uji Race ${tag}`,
          slug: `kopi-uji-race-${tag}`,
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
          name: `Promo 1x Uji ${tag}`,
          code: promoCode,
          promoType: 'voucher',
          discountType: 'fixed',
          discountValue: 5000n,
          minimumSubtotal: 10000n,
          usageLimit: 10,
          usageCount: 0,
          maxUsesPerCustomer: 1,
          applicableCourier: 'all',
          isActive: true,
        })
        .returning({ id: schema.promotions.id });
      promoId = promo.id;

      const results = await Promise.allSettled(
        idemKeys.map((key, idx) =>
          repo.createGuestOrder(
            {
              customerName: 'Pembeli Paralel',
              customerPhone: '081999111222',
              customerEmail: null,
              orderType: 'pickup',
              deliveryTimingType: 'asap',
              paymentMethodCode: 'gopay_qris',
              promoCode,
              items: [{ productId, quantity: 1, addons: [] }],
            },
            key,
            `hash-${tag}-${idx}`.padEnd(64, '0').slice(0, 64),
          ),
        ),
      );

      for (const r of results) {
        if (r.status === 'fulfilled') {
          createdOrderIds.push(r.value.order.id);
        }
      }

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');
      const [promoAfter] = await db
        .select({ usageCount: schema.promotions.usageCount })
        .from(schema.promotions)
        .where(eq(schema.promotions.id, promoId));

      assert.equal(
        fulfilled.length,
        1,
        `Dari 5 checkout paralel max_uses_per_customer=1, hanya boleh 1 yang sukses (aktual=${fulfilled.length})`,
      );
      assert.equal(rejected.length, 4, '4 checkout paralel lainnya wajib ditolak');
      assert.equal(promoAfter?.usageCount, 1, 'promotions.usage_count wajib tepat 1');
    } finally {
      await cleanupTestData(db, {
        orderIds: createdOrderIds,
        idempotencyKeys: idemKeys,
        promoIds: promoId ? [promoId] : [],
        productIds: productId ? [productId] : [],
      });
      await pool.end();
    }
  });

  it('[BUG-06] / [ADR-016 K3] expireOrderIfOverdueById mengembalikan promotions.usage_count saat payment_expired', async () => {
    const { pool, db, repo } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const promoCode = `P1CEXP_${tag}`.slice(0, 35).toUpperCase();
    const idemKey = `p1c-exp-${tag}`;
    let orderId = '';
    let promoId = '';
    let productId = '';

    try {
      const [prod] = await db
        .insert(schema.products)
        .values({
          name: `Kopi Uji Exp ${tag}`,
          slug: `kopi-uji-exp-${tag}`,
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
          name: `Promo Exp ${tag}`,
          code: promoCode,
          promoType: 'voucher',
          discountType: 'fixed',
          discountValue: 5000n,
          minimumSubtotal: 10000n,
          usageLimit: 1,
          usageCount: 0,
          applicableCourier: 'all',
          isActive: true,
        })
        .returning({ id: schema.promotions.id });
      promoId = promo.id;

      const created = await repo.createGuestOrder(
        {
          customerName: 'Pembeli Expire',
          customerPhone: '081999111333',
          customerEmail: null,
          orderType: 'pickup',
          deliveryTimingType: 'asap',
          paymentMethodCode: 'gopay_qris',
          promoCode,
          items: [{ productId, quantity: 1, addons: [] }],
        },
        idemKey,
        `hash-exp-${tag}`.padEnd(64, '0').slice(0, 64),
      );
      orderId = created.order.id;

      await db
        .update(schema.orders)
        .set({ paymentExpiresAt: new Date(Date.now() - 5 * 60_000) })
        .where(eq(schema.orders.id, orderId));

      const expiredOrder = await repo.expireOrderIfOverdueById(orderId);
      assert.equal(expiredOrder?.status, 'cancelled');

      const [promoAfter] = await db
        .select({ usageCount: schema.promotions.usageCount })
        .from(schema.promotions)
        .where(eq(schema.promotions.id, promoId));

      assert.equal(
        promoAfter?.usageCount,
        0,
        'Kuota promo wajib kembali ke 0 setelah order payment_expired',
      );
    } finally {
      await cleanupTestData(db, {
        orderIds: orderId ? [orderId] : [],
        idempotencyKeys: [idemKey],
        promoIds: promoId ? [promoId] : [],
        productIds: productId ? [productId] : [],
      });
      await pool.end();
    }
  });

  it('[BUG-06] / [ADR-016 K3] updateOrderStatus -> cancelled mengembalikan promotions.usage_count secara atomik', async () => {
    const { pool, db, repo } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const promoCode = `P1CCAN_${tag}`.slice(0, 35).toUpperCase();
    const idemKey = `p1c-can-${tag}`;
    let orderId = '';
    let promoId = '';
    let productId = '';

    try {
      const [prod] = await db
        .insert(schema.products)
        .values({
          name: `Kopi Uji Cancel ${tag}`,
          slug: `kopi-uji-cancel-${tag}`,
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
          name: `Promo Cancel ${tag}`,
          code: promoCode,
          promoType: 'voucher',
          discountType: 'fixed',
          discountValue: 5000n,
          minimumSubtotal: 10000n,
          usageLimit: 1,
          usageCount: 0,
          applicableCourier: 'all',
          isActive: true,
        })
        .returning({ id: schema.promotions.id });
      promoId = promo.id;

      const created = await repo.createGuestOrder(
        {
          customerName: 'Pembeli Batal',
          customerPhone: '081999111444',
          customerEmail: null,
          orderType: 'pickup',
          deliveryTimingType: 'asap',
          paymentMethodCode: 'gopay_qris',
          promoCode,
          items: [{ productId, quantity: 1, addons: [] }],
        },
        idemKey,
        `hash-can-${tag}`.padEnd(64, '0').slice(0, 64),
      );
      orderId = created.order.id;

      await repo.updateOrderStatus(
        orderId,
        { status: 'cancelled', cancellationReason: 'Uji batal P1-C' },
        { role: 'owner' },
      );

      const [promoAfter] = await db
        .select({ usageCount: schema.promotions.usageCount })
        .from(schema.promotions)
        .where(eq(schema.promotions.id, promoId));

      assert.equal(
        promoAfter?.usageCount,
        0,
        'Kuota promo wajib kembali ke 0 setelah order dibatalkan (cancelled)',
      );
    } finally {
      await cleanupTestData(db, {
        orderIds: orderId ? [orderId] : [],
        idempotencyKeys: [idemKey],
        promoIds: promoId ? [promoId] : [],
        productIds: productId ? [productId] : [],
      });
      await pool.end();
    }
  });

  it('[INS-05] / [ADR-016 K2] PricingService.onModuleInit tidak auto-seed legacy & mutasi /admin/pricing/* melempar 410 Gone', async () => {
    let insertCalled = false;
    const stubDb = {
      select() {
        return {
          from() {
            return Promise.resolve([{ totalRules: 0 }]);
          },
        };
      },
      insert() {
        insertCalled = true;
        return {
          values() {
            return Promise.resolve([]);
          },
        };
      },
    };

    const pricingService = new PricingService(stubDb as never);
    const prevDisable = process.env.DISABLE_AUTO_SEED;
    delete process.env.DISABLE_AUTO_SEED;
    try {
      await pricingService.onModuleInit();
    } finally {
      if (prevDisable !== undefined) {
        process.env.DISABLE_AUTO_SEED = prevDisable;
      }
    }

    assert.equal(insertCalled, false, 'PricingService.onModuleInit() dilarang auto-seed delivery_pricing_rules legacy');

    const controller = new AdminPricingController(pricingService);
    assert.throws(
      () =>
        controller.createRule({
          deliveryType: 'cafe_courier',
          baseFee: 5000n,
          includedDistanceM: 1000,
          pricePerKm: 2500n,
          distanceMultiplier: 1.2,
          minimumFee: 5000n,
          roundingIncrement: 1000,
          effectiveFrom: new Date(),
          isActive: true,
        }),
      (err: unknown) => err instanceof GoneException,
      'POST /admin/pricing/rules wajib melempar 410 Gone',
    );

    assert.throws(
      () =>
        controller.createZone({
          name: 'Zona Legacy',
          minDistanceM: 0,
          maxDistanceM: 1000,
          isActive: true,
        }),
      (err: unknown) => err instanceof GoneException,
      'POST /admin/pricing/zones wajib melempar 410 Gone',
    );
  });

  it('[BUG-03] / [ADR-016 K5] PreorderService.deleteBatch() menolak hapus saat dirujuk promo/order (409 Conflict) tanpa melepas products.po_batch_id', async () => {
    const { pool, db, preorderService } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    let batchId = '';
    let productId = '';
    let promoId = '';

    try {
      const [batch] = await db
        .insert(schema.poBatches)
        .values({
          name: `Batch Restrict ${tag}`,
          orderOpensAt: new Date(Date.now() - 3600_000),
          orderClosesAt: new Date(Date.now() + 86400_000),
          deliveryDate: '2026-12-20',
          maxQuota: 20,
          isActive: true,
        })
        .returning({ id: schema.poBatches.id });
      batchId = batch.id;

      const [prod] = await db
        .insert(schema.products)
        .values({
          name: `Produk PO ${tag}`,
          slug: `produk-po-${tag}`,
          price: 45000n,
          isAvailable: true,
          isActive: true,
          isPreorder: true,
          poBatchId: batchId,
        })
        .returning({ id: schema.products.id });
      productId = prod.id;

      const [promo] = await db
        .insert(schema.promotions)
        .values({
          name: `Promo PO ${tag}`,
          discountType: 'fixed',
          discountValue: 5000n,
          poBatchId: batchId,
          applicableCourier: 'all',
          isActive: true,
        })
        .returning({ id: schema.promotions.id });
      promoId = promo.id;

      await assert.rejects(
        () => preorderService.deleteBatch(batchId),
        (err: unknown) => err instanceof ConflictException,
        'deleteBatch() wajib melempar 409 Conflict bila masih dirujuk promo atau order',
      );

      const [prodAfter] = await db
        .select({ poBatchId: schema.products.poBatchId })
        .from(schema.products)
        .where(eq(schema.products.id, productId));
      assert.equal(
        prodAfter?.poBatchId,
        batchId,
        'products.po_batch_id TIDAK boleh terhapus jadi NULL saat deleteBatch() ditolak',
      );
    } finally {
      await cleanupTestData(db, {
        promoIds: promoId ? [promoId] : [],
        productIds: productId ? [productId] : [],
        poBatchIds: batchId ? [batchId] : [],
      });
      await pool.end();
    }
  });
});
