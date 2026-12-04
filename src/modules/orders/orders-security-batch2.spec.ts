import 'dotenv/config';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../../database/schema';
import { OrdersRepository } from './orders.repository';
import { PricingService } from '../pricing/pricing.service';
import { resolveTrustProxySetting } from '../../main';

function createRealTestContext() {
  const databaseUrl = process.env.DATABASE_URL;
  assert.ok(databaseUrl, 'DATABASE_URL wajib tersedia untuk uji Fase 1B Batch 2');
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
    courierIds?: string[];
    adminUserIds?: string[];
    productIds?: string[];
    idempotencyKeys?: string[];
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
  if (ids.courierIds && ids.courierIds.length > 0) {
    await db.delete(schema.couriers).where(inArray(schema.couriers.id, ids.courierIds));
  }
  if (ids.adminUserIds && ids.adminUserIds.length > 0) {
    await db.delete(schema.adminUsers).where(inArray(schema.adminUsers.id, ids.adminUserIds));
  }
  if (ids.productIds && ids.productIds.length > 0) {
    await db.delete(schema.products).where(inArray(schema.products.id, ids.productIds));
  }
}

describe('Fase 1B Batch 2 — Security (Courier BOLA/IDOR, Fail-Closed COD, Staff Cancel Paid, Trust Proxy)', () => {
  it('[SEC-1B-01] Courier listAdminOrders & findOrderById membatasi akses hanya order internal_courier sesuai kepemilikan dan menyembunyikan PII/proof', async () => {
    const { pool, db, repo } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const orderIds: string[] = [];
    const courierIds: string[] = [];
    const adminUserIds: string[] = [];

    try {
      const [courier1User] = await db
        .insert(schema.adminUsers)
        .values({
          email: `kurir1-${tag}@test.local`,
          passwordHash: 'hash-test-1',
          fullName: 'Kurir 1',
          role: 'courier',
        })
        .returning({ id: schema.adminUsers.id });
      const [courier2User] = await db
        .insert(schema.adminUsers)
        .values({
          email: `kurir2-${tag}@test.local`,
          passwordHash: 'hash-test-2',
          fullName: 'Kurir 2',
          role: 'courier',
        })
        .returning({ id: schema.adminUsers.id });
      adminUserIds.push(courier1User.id, courier2User.id);

      const [c1] = await db
        .insert(schema.couriers)
        .values({ name: 'Kurir 1', phone: '08110000001', adminUserId: courier1User.id })
        .returning({ id: schema.couriers.id });
      const [c2] = await db
        .insert(schema.couriers)
        .values({ name: 'Kurir 2', phone: '08110000002', adminUserId: courier2User.id })
        .returning({ id: schema.couriers.id });
      courierIds.push(c1.id, c2.id);

      const [pm] = await db.select({ id: schema.paymentMethods.id }).from(schema.paymentMethods).limit(1);
      assert.ok(pm, 'Minimal 1 payment method harus ada di DB');

      // Order A: pickup (bukan untuk kurir)
      const [orderA] = await db
        .insert(schema.orders)
        .values({
          orderNumber: `SEC2A-${tag}`.slice(0, 28),
          accessTokenHash: `tok-a-${tag}`,
          customerName: 'Pelanggan A',
          customerPhone: '08120000001',
          customerEmail: 'rahasia-a@test.local',
          orderType: 'pickup',
          status: 'placed',
          paymentStatus: 'unpaid',
          paymentMethodId: pm.id,
          paymentMethodCodeSnapshot: 'cash_pickup',
          paymentMethodSnapshot: { code: 'cash_pickup', archetype: 'pay_on_fulfillment' },
          paymentProofUrl: 'https://example.com/proof-a.png',
          subtotal: 25000n,
          totalAmount: 25000n,
        })
        .returning({ id: schema.orders.id });

      // Order B: delivery internal_courier ready unassigned
      const [orderB] = await db
        .insert(schema.orders)
        .values({
          orderNumber: `SEC2B-${tag}`.slice(0, 28),
          accessTokenHash: `tok-b-${tag}`,
          customerName: 'Pelanggan B',
          customerPhone: '08120000002',
          customerEmail: 'rahasia-b@test.local',
          orderType: 'delivery',
          deliveryAddress: 'Jl. Uji B No. 2',
          deliveryLatitude: '-6.2000000',
          deliveryLongitude: '106.8000000',
          status: 'ready',
          paymentStatus: 'paid',
          paymentMethodId: pm.id,
          paymentMethodCodeSnapshot: 'gopay_qris',
          paymentMethodSnapshot: { code: 'gopay_qris', archetype: 'qr_image' },
          paymentProofUrl: 'https://example.com/proof-b.png',
          subtotal: 30000n,
          deliveryFee: 5000n,
          totalAmount: 35000n,
        })
        .returning({ id: schema.orders.id });

      // Order C: delivery internal_courier delivering milik Kurir 2
      const [orderC] = await db
        .insert(schema.orders)
        .values({
          orderNumber: `SEC2C-${tag}`.slice(0, 28),
          accessTokenHash: `tok-c-${tag}`,
          customerName: 'Pelanggan C',
          customerPhone: '08120000003',
          customerEmail: 'rahasia-c@test.local',
          orderType: 'delivery',
          deliveryAddress: 'Jl. Uji C No. 3',
          deliveryLatitude: '-6.2000000',
          deliveryLongitude: '106.8000000',
          status: 'delivering',
          paymentStatus: 'paid',
          paymentMethodId: pm.id,
          paymentMethodCodeSnapshot: 'gopay_qris',
          paymentMethodSnapshot: { code: 'gopay_qris', archetype: 'qr_image' },
          paymentProofUrl: 'https://example.com/proof-c.png',
          subtotal: 30000n,
          deliveryFee: 5000n,
          totalAmount: 35000n,
        })
        .returning({ id: schema.orders.id });

      orderIds.push(orderA.id, orderB.id, orderC.id);

      await db.insert(schema.deliveries).values([
        {
          orderId: orderB.id,
          deliveryType: 'kurir_kafe',
          status: 'pending',
          estimatedFee: 5000n,
          distanceM: 1000,
          pricingRuleSnapshot: { fulfillmentKind: 'internal_courier' },
        },
        {
          orderId: orderC.id,
          courierId: c2.id,
          deliveryType: 'kurir_kafe',
          status: 'delivering',
          estimatedFee: 5000n,
          distanceM: 1000,
          pricingRuleSnapshot: { fulfillmentKind: 'internal_courier' },
        },
      ]);

      const listed = await repo.listAdminOrders(undefined, { id: courier1User.id, role: 'courier' });
      const listedIds = new Set(listed.map((o) => o.id));
      assert.equal(listedIds.has(orderA.id), false, 'Kurir tidak boleh melihat order pickup');
      assert.equal(listedIds.has(orderC.id), false, 'Kurir 1 tidak boleh melihat order milik Kurir 2');
      assert.equal(listedIds.has(orderB.id), true, 'Kurir 1 boleh melihat order ready unassigned');

      const foundBInList = listed.find((o) => o.id === orderB.id);
      assert.ok(foundBInList);
      assert.equal(foundBInList.paymentProofUrl, null, 'paymentProofUrl wajib disensor untuk kurir');
      assert.equal(foundBInList.customerEmail, null, 'customerEmail wajib disensor untuk kurir');

      await assert.rejects(
        () => repo.findOrderById(orderA.id, { id: courier1User.id, role: 'courier' }),
        ForbiddenException,
      );
      await assert.rejects(
        () => repo.findOrderById(orderC.id, { id: courier1User.id, role: 'courier' }),
        ForbiddenException,
      );
    } finally {
      await cleanupTestData(db, { orderIds, courierIds, adminUserIds });
      await pool.end();
    }
  });

  it('[SEC-1B-01] Kurir mengikat kepemilikan courierId saat ready->delivering dan dilarang mutasi field admin atau order kurir lain', async () => {
    const { pool, db, repo } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const orderIds: string[] = [];
    const courierIds: string[] = [];
    const adminUserIds: string[] = [];

    try {
      const [courier1User] = await db
        .insert(schema.adminUsers)
        .values({
          email: `kurir-own1-${tag}@test.local`,
          passwordHash: 'hash-test-1',
          fullName: 'Kurir Own 1',
          role: 'courier',
        })
        .returning({ id: schema.adminUsers.id });
      const [courier2User] = await db
        .insert(schema.adminUsers)
        .values({
          email: `kurir-own2-${tag}@test.local`,
          passwordHash: 'hash-test-2',
          fullName: 'Kurir Own 2',
          role: 'courier',
        })
        .returning({ id: schema.adminUsers.id });
      adminUserIds.push(courier1User.id, courier2User.id);

      const [c1] = await db
        .insert(schema.couriers)
        .values({ name: 'Kurir Own 1', phone: '08110000011', adminUserId: courier1User.id })
        .returning({ id: schema.couriers.id });
      const [c2] = await db
        .insert(schema.couriers)
        .values({ name: 'Kurir Own 2', phone: '08110000012', adminUserId: courier2User.id })
        .returning({ id: schema.couriers.id });
      courierIds.push(c1.id, c2.id);

      const [pm] = await db.select({ id: schema.paymentMethods.id }).from(schema.paymentMethods).limit(1);
      assert.ok(pm);

      const [orderB] = await db
        .insert(schema.orders)
        .values({
          orderNumber: `SEC2OWN-${tag}`.slice(0, 28),
          accessTokenHash: `tok-own-${tag}`,
          customerName: 'Pelanggan Own',
          customerPhone: '08120000011',
          orderType: 'delivery',
          deliveryAddress: 'Jl. Own No. 1',
          deliveryLatitude: '-6.2000000',
          deliveryLongitude: '106.8000000',
          status: 'ready',
          paymentStatus: 'unpaid',
          paymentMethodId: pm.id,
          paymentMethodCodeSnapshot: 'cash',
          paymentMethodSnapshot: { code: 'cash', archetype: 'pay_on_fulfillment' },
          subtotal: 25000n,
          deliveryFee: 5000n,
          totalAmount: 30000n,
        })
        .returning({ id: schema.orders.id });
      orderIds.push(orderB.id);

      await db.insert(schema.deliveries).values({
        orderId: orderB.id,
        deliveryType: 'kurir_kafe',
        status: 'pending',
        estimatedFee: 5000n,
        distanceM: 1000,
        pricingRuleSnapshot: { fulfillmentKind: 'internal_courier' },
      });

      await assert.rejects(
        () =>
          repo.updateOrderStatus(
            orderB.id,
            { status: 'delivering', prepEstimateMinutes: 15 },
            { id: courier1User.id, role: 'courier' },
          ),
        ForbiddenException,
      );
      await assert.rejects(
        () =>
          repo.updateOrderStatus(
            orderB.id,
            { status: 'delivering', completionNotes: 'hack' },
            { id: courier1User.id, role: 'courier' },
          ),
        ForbiddenException,
      );

      const delivering = await repo.updateOrderStatus(
        orderB.id,
        { status: 'delivering' },
        { id: courier1User.id, role: 'courier' },
      );
      assert.ok(delivering);
      assert.equal(delivering.delivery?.courierId, c1.id, 'courierId wajib terikat ke Kurir 1');

      await assert.rejects(
        () =>
          repo.updateOrderStatus(
            orderB.id,
            { status: 'completed', codCashConfirmed: true },
            { id: courier2User.id, role: 'courier' },
          ),
        ForbiddenException,
      );
    } finally {
      await cleanupTestData(db, { orderIds, courierIds, adminUserIds });
      await pool.end();
    }
  });

  it('[SEC-1B-02][BUG-1B-13] Fail-closed codCashConfirmed, missing actor.role ditolak, dan staff dilarang cancel order paid', async () => {
    const { pool, db, repo } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const orderIds: string[] = [];

    try {
      const [pm] = await db.select({ id: schema.paymentMethods.id }).from(schema.paymentMethods).limit(1);
      assert.ok(pm);

      const [paidOrder] = await db
        .insert(schema.orders)
        .values({
          orderNumber: `SEC2PAID-${tag}`.slice(0, 28),
          accessTokenHash: `tok-paid-${tag}`,
          customerName: 'Pelanggan Paid',
          customerPhone: '08120000021',
          orderType: 'pickup',
          status: 'confirmed',
          paymentStatus: 'paid',
          paymentMethodId: pm.id,
          paymentMethodCodeSnapshot: 'gopay_qris',
          paymentMethodSnapshot: { code: 'gopay_qris', archetype: 'qr_image' },
          subtotal: 25000n,
          totalAmount: 25000n,
        })
        .returning({ id: schema.orders.id });

      const [codOrder] = await db
        .insert(schema.orders)
        .values({
          orderNumber: `SEC2COD-${tag}`.slice(0, 28),
          accessTokenHash: `tok-cod-${tag}`,
          customerName: 'Pelanggan COD',
          customerPhone: '08120000022',
          orderType: 'pickup',
          status: 'ready',
          paymentStatus: 'unpaid',
          paymentMethodId: pm.id,
          paymentMethodCodeSnapshot: 'cash_pickup',
          paymentMethodSnapshot: { code: 'cash_pickup', archetype: 'pay_on_fulfillment' },
          subtotal: 25000n,
          totalAmount: 25000n,
        })
        .returning({ id: schema.orders.id });

      orderIds.push(paidOrder.id, codOrder.id);

      await assert.rejects(
        () => repo.updateOrderStatus(paidOrder.id, { status: 'preparing' }, undefined),
        ForbiddenException,
      );

      await assert.rejects(
        () =>
          repo.updateOrderStatus(
            paidOrder.id,
            { status: 'cancelled' },
            { role: 'staff' },
          ),
        ForbiddenException,
      );

      await assert.rejects(
        () =>
          repo.updateOrderStatus(
            codOrder.id,
            { status: 'completed' },
            { role: 'owner' },
          ),
        BadRequestException,
      );

      await assert.rejects(
        () =>
          repo.updateOrderStatus(
            paidOrder.id,
            { status: 'cancelled' },
            { role: 'manager' },
          ),
        ForbiddenException,
      );

      const cancelledByOwner = await repo.updateOrderStatus(
        paidOrder.id,
        { status: 'cancelled', note: 'Disetujui owner' },
        { role: 'owner' },
      );
      assert.ok(cancelledByOwner);
      assert.equal(cancelledByOwner.status, 'cancelled');
    } finally {
      await cleanupTestData(db, { orderIds });
      await pool.end();
    }
  });

  it('[SEC-1B-04] resolveTrustProxySetting mengembalikan setting proxy yang aman sesuai environment', () => {
    assert.equal(resolveTrustProxySetting(undefined, true), 1);
    assert.equal(resolveTrustProxySetting(undefined, false), false);
    assert.equal(resolveTrustProxySetting('2', true), 2);
    assert.equal(resolveTrustProxySetting('false', true), false);
  });
});
