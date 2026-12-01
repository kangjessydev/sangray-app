import 'dotenv/config';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException, HttpException, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../../database/schema';
import { OrdersRepository } from './orders.repository';
import { OrderEventsService, type OrderStreamPayload } from './orders.events';
import { PricingService } from '../pricing/pricing.service';

function createRealTestContext() {
  const databaseUrl = process.env.DATABASE_URL;
  assert.ok(databaseUrl, 'DATABASE_URL wajib tersedia untuk uji Fase 1B Batch 3');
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
  const orderEvents = new OrderEventsService();
  const repo = new OrdersRepository(db, pricingService, operationsStub as never, undefined, orderEvents);
  return { pool, db, repo, orderEvents };
}

async function cleanupTestData(
  db: ReturnType<typeof drizzle<typeof schema>>,
  ids: {
    orderIds?: string[];
    idempotencyKeys?: string[];
    productIds?: string[];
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
  if (ids.productIds && ids.productIds.length > 0) {
    await db.delete(schema.products).where(inArray(schema.products.id, ids.productIds));
  }
}

describe('Fase 1B Batch 3 — Operational Hardening & SSE Safety (Strict Red-First TDD)', () => {
  it('[BUG-1B-04][INS-1B-05] Idempotent replay mengembalikan rawAccessToken + trackingUrl bertoken dan sweeper menghapus idempotency_keys kedaluwarsa', async () => {
    const { pool, db, repo, orderEvents } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const idemKey = `fb1-b3-idem-${tag}`;
    const expiredKey = `fb1-b3-exp-${tag}`;
    const reqHash = `hash-${idemKey}`;
    const orderIds: string[] = [];
    let productId = '';

    try {
      const [prod] = await db
        .insert(schema.products)
        .values({
          name: `Kopi B3 ${tag}`,
          slug: `kopi-b3-${tag}`,
          price: 25000n,
          isAvailable: true,
          isActive: true,
          isPreorder: false,
        })
        .returning({ id: schema.products.id });
      productId = prod.id;

      const created = await repo.createGuestOrder(
        {
          customerName: 'Uji Replay',
          customerPhone: '081234510001',
          customerEmail: null,
          deliveryTimingType: 'asap',
          orderType: 'pickup',
          paymentMethodCode: 'cash_pickup',
          items: [{ productId, quantity: 1, addons: [] }],
        },
        idemKey,
        reqHash,
      );
      orderIds.push(created.order.id);
      assert.ok(created.rawAccessToken, 'createGuestOrder wajib mengembalikan rawAccessToken');

      const replay = await repo.checkIdempotencyReplay(idemKey, reqHash);
      assert.ok(replay, 'checkIdempotencyReplay wajib menemukan order');
      assert.equal(replay.idempotentReplay, true);
      assert.equal(replay.rawAccessToken, created.rawAccessToken);
      assert.ok(
        replay.trackingUrl.includes(`?token=${created.rawAccessToken}`),
        `trackingUrl replay wajib menyertakan token, actual: ${replay.trackingUrl}`,
      );

      await db.insert(schema.idempotencyKeys).values({
        scope: 'checkout',
        key: expiredKey,
        requestHash: `hash-${expiredKey}`,
        expiresAt: new Date(Date.now() - 60_000),
      });

      await repo.sweepExpiredOrders();
      const remainingExpired = await db
        .select()
        .from(schema.idempotencyKeys)
        .where(eq(schema.idempotencyKeys.key, expiredKey));
      assert.equal(remainingExpired.length, 0, 'Sweeper wajib menghapus idempotency_keys kedaluwarsa');
    } finally {
      orderEvents.onModuleDestroy();
      await cleanupTestData(db, {
        orderIds,
        idempotencyKeys: [idemKey, expiredKey],
        productIds: productId ? [productId] : [],
      });
      await pool.end();
    }
  });

  it('[BUG-1B-05] submitPaymentProof menolak payload kosong atau null tanpa mengisi paymentSubmittedAt', async () => {
    const { pool, db, repo, orderEvents } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const orderIds: string[] = [];

    try {
      const [pm] = await db
        .select({ id: schema.paymentMethods.id })
        .from(schema.paymentMethods)
        .where(eq(schema.paymentMethods.code, 'gopay_qris'))
        .limit(1);
      assert.ok(pm);

      const [order] = await db
        .insert(schema.orders)
        .values({
          orderNumber: `B3PRF-${tag}`.slice(0, 28),
          accessTokenHash: tokenHash,
          customerName: 'Uji Proof Kosong',
          customerPhone: '081234510002',
          orderType: 'pickup',
          status: 'awaiting_payment',
          paymentStatus: 'pending',
          paymentMethodId: pm.id,
          paymentMethodCodeSnapshot: 'gopay_qris',
          paymentMethodSnapshot: { code: 'gopay_qris', archetype: 'qr_image' },
          paymentProofUrl: null,
          paymentExpiresAt: new Date(Date.now() + 15 * 60_000),
          subtotal: 25000n,
          totalAmount: 25000n,
        })
        .returning();
      orderIds.push(order.id);

      await assert.rejects(
        () => repo.submitPaymentProof(order.orderNumber, {}, rawToken),
        BadRequestException,
      );
      await assert.rejects(
        () => repo.submitPaymentProof(order.orderNumber, { paymentProofUrl: null }, rawToken),
        BadRequestException,
      );

      const [reloaded] = await db.select().from(schema.orders).where(eq(schema.orders.id, order.id));
      assert.equal(reloaded.paymentSubmittedAt, null, 'paymentSubmittedAt tidak boleh terisi jika bukti kosong');
    } finally {
      orderEvents.onModuleDestroy();
      await cleanupTestData(db, { orderIds });
      await pool.end();
    }
  });

  it('[BUG-1B-08] Pembatalan order awaiting_payment oleh admin mengubah payments.status menjadi failed', async () => {
    const { pool, db, repo, orderEvents } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const idemKey = `fb1-b3-can-${tag}`;
    const orderIds: string[] = [];
    let productId = '';

    try {
      const [prod] = await db
        .insert(schema.products)
        .values({
          name: `Kopi B3 Cancel ${tag}`,
          slug: `kopi-b3-cancel-${tag}`,
          price: 25000n,
          isAvailable: true,
          isActive: true,
          isPreorder: false,
        })
        .returning({ id: schema.products.id });
      productId = prod.id;

      const created = await repo.createGuestOrder(
        {
          customerName: 'Uji Cancel Pending',
          customerPhone: '081234510003',
          customerEmail: null,
          deliveryTimingType: 'asap',
          orderType: 'pickup',
          paymentMethodCode: 'gopay_qris',
          items: [{ productId, quantity: 1, addons: [] }],
        },
        idemKey,
        `hash-${idemKey}`,
      );
      orderIds.push(created.order.id);

      await repo.updateOrderStatus(created.order.id, { status: 'cancelled' }, { role: 'owner' });

      const paymentRows = await db
        .select()
        .from(schema.payments)
        .where(eq(schema.payments.orderId, created.order.id));
      assert.equal(paymentRows.length, 1);
      assert.equal(paymentRows[0].status, 'failed', 'payments.status wajib berubah dari pending menjadi failed');
    } finally {
      orderEvents.onModuleDestroy();
      await cleanupTestData(db, {
        orderIds,
        idempotencyKeys: [idemKey],
        productIds: productId ? [productId] : [],
      });
      await pool.end();
    }
  });

  it('[SEC-1B-03] Token tamu kedaluwarsa 7 hari pasca-terminal dan response tamu menyensor field sensitif admin/kurir/Base64', async () => {
    const { pool, db, repo, orderEvents } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const expiredToken = randomBytes(32).toString('hex');
    const activeToken = randomBytes(32).toString('hex');
    const orderIds: string[] = [];
    const adminUserIds: string[] = [];
    const courierIds: string[] = [];

    try {
      const [pm] = await db.select({ id: schema.paymentMethods.id }).from(schema.paymentMethods).limit(1);
      assert.ok(pm);

      const [adminUser] = await db
        .insert(schema.adminUsers)
        .values({
          email: `b3-adm-${tag}@test.local`,
          passwordHash: 'hash-test',
          fullName: 'Admin B3',
          role: 'courier',
        })
        .returning({ id: schema.adminUsers.id });
      adminUserIds.push(adminUser.id);

      const [courier] = await db
        .insert(schema.couriers)
        .values({ name: 'Kurir B3', phone: '08110000333', adminUserId: adminUser.id })
        .returning({ id: schema.couriers.id });
      courierIds.push(courier.id);

      const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
      const [expiredOrder] = await db
        .insert(schema.orders)
        .values({
          orderNumber: `B3OLD-${tag}`.slice(0, 28),
          accessTokenHash: createHash('sha256').update(expiredToken).digest('hex'),
          customerName: 'Uji Old',
          customerPhone: '081234510004',
          orderType: 'pickup',
          status: 'completed',
          paymentStatus: 'paid',
          paymentMethodId: pm.id,
          paymentMethodCodeSnapshot: 'cash_pickup',
          paymentMethodSnapshot: { code: 'cash_pickup', archetype: 'pay_on_fulfillment' },
          subtotal: 20000n,
          totalAmount: 20000n,
          completedAt: eightDaysAgo,
        })
        .returning();

      const [activeOrder] = await db
        .insert(schema.orders)
        .values({
          orderNumber: `B3ACT-${tag}`.slice(0, 28),
          accessTokenHash: createHash('sha256').update(activeToken).digest('hex'),
          customerName: 'Uji Active',
          customerPhone: '081234510005',
          orderType: 'delivery',
          deliveryAddress: 'Jl. Active No. 1',
          deliveryLatitude: '-6.2000000',
          deliveryLongitude: '106.8000000',
          status: 'delivering',
          paymentStatus: 'paid',
          paymentMethodId: pm.id,
          paymentMethodCodeSnapshot: 'gopay_qris',
          paymentMethodSnapshot: { code: 'gopay_qris', archetype: 'qr_image' },
          paymentProofUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
          subtotal: 20000n,
          deliveryFee: 5000n,
          totalAmount: 25000n,
        })
        .returning();

      orderIds.push(expiredOrder.id, activeOrder.id);

      await db.insert(schema.deliveries).values({
        orderId: activeOrder.id,
        courierId: courier.id,
        deliveryType: 'kurir_kafe',
        status: 'delivering',
        estimatedFee: 5000n,
        distanceM: 1200,
        gosendDriverNote: 'Rahasia driver internal',
        pricingRuleSnapshot: { fulfillmentKind: 'internal_courier', baseFee: 5000, secretMargin: 1000 },
      });

      await db.insert(schema.orderStatusHistories).values({
        orderId: activeOrder.id,
        adminUserId: adminUser.id,
        actorType: 'admin',
        oldStatus: 'ready',
        newStatus: 'delivering',
        note: 'Dikirim',
      });

      await assert.rejects(
        () => repo.findOrderByNumberWithToken(expiredOrder.orderNumber, expiredToken),
        UnauthorizedException,
      );

      const guestView = await repo.findOrderByNumberWithToken(activeOrder.orderNumber, activeToken);
      assert.equal(guestView.hasPaymentProof, true);
      assert.equal(guestView.paymentProofUrl, null, 'Base64 paymentProofUrl tidak boleh dikirim ulang ke DTO tamu');
      assert.equal((guestView.delivery as Record<string, unknown>)?.courierId, undefined);
      assert.equal((guestView.delivery as Record<string, unknown>)?.gosendDriverNote, undefined);
      assert.deepEqual(guestView.delivery?.pricingRuleSnapshot, { fulfillmentKind: 'internal_courier' });
      assert.equal((guestView.statusHistories[0] as Record<string, unknown>)?.adminUserId, undefined);
    } finally {
      orderEvents.onModuleDestroy();
      await cleanupTestData(db, { orderIds });
      if (courierIds.length > 0) await db.delete(schema.couriers).where(inArray(schema.couriers.id, courierIds));
      if (adminUserIds.length > 0) await db.delete(schema.adminUsers).where(inArray(schema.adminUsers.id, adminUserIds));
      await pool.end();
    }
  });

  it('[SEC-1B-05][BUG-1B-14] SSE cap 5 koneksi per order, auto-close saat status terminal, OnModuleDestroy, dan emit paymentStatus saat COD selesai', async () => {
    const events = new OrderEventsService();
    try {
      const subs = [];
      for (let i = 0; i < 5; i++) {
        subs.push(events.streamOrder('ORD-CAP-1').subscribe());
      }
      assert.equal(events.getActiveConnectionCount('ORD-CAP-1'), 5);

      assert.throws(() => {
        events.streamOrder('ORD-CAP-1').subscribe();
      }, (err: unknown) => err instanceof HttpException && err.getStatus() === 429);

      for (const s of subs) s.unsubscribe();
      assert.equal(events.getActiveConnectionCount('ORD-CAP-1'), 0);

      // Uji auto-close saat terminal status
      const received: string[] = [];
      let completed = false;
      events.streamOrder('ORD-TERM-1').subscribe({
        next: (ev) => {
          if (ev.type === 'order_update') {
            const payload = ev.data as OrderStreamPayload;
            received.push(`${payload.status}:${payload.paymentStatus ?? ''}`);
          }
        },
        complete: () => {
          completed = true;
        },
      });

      events.emitOrderUpdated('ORD-TERM-1', { status: 'completed', paymentStatus: 'paid' });
      assert.deepEqual(received, ['completed:paid']);
      assert.equal(completed, true, 'Stream SSE wajib auto-close setelah status terminal');
      assert.equal(events.getActiveConnectionCount('ORD-TERM-1'), 0);

      // Uji OnModuleDestroy
      let destroyedCompleted = false;
      events.streamOrder('ORD-DESTROY-1').subscribe({
        complete: () => {
          destroyedCompleted = true;
        },
      });
      events.onModuleDestroy();
      assert.equal(destroyedCompleted, true);
    } finally {
      events.onModuleDestroy();
    }
  });
});
