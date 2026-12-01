import 'dotenv/config';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { BadRequestException } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../../database/schema';
import { OperationsService } from '../operations/operations.module';
import { PaymentMethodsService } from '../payments/payment-methods.service';
import { PaymentsService } from '../payments/payments.module';
import { PricingService } from '../pricing/pricing.service';
import { validateOrderStatusTransition } from './orders.dto';
import { OrdersRepository } from './orders.repository';

describe('ADR-013 Fase 1B-2 — Dynamic Checkout, RBAC Kurir & Snapshot Instructions', () => {
  it('RBAC Kurir memakai fulfillmentKind=internal_courier untuk kode kurir kustom', () => {
    const allowed = validateOrderStatusTransition({
      currentStatus: 'ready',
      targetStatus: 'delivering',
      orderType: 'delivery',
      paymentMethodCode: 'cash',
      paymentStatus: 'unpaid',
      deliveryType: 'kurir_malam',
      fulfillmentKind: 'internal_courier',
      isPayOnFulfillment: true,
      actorRole: 'courier',
    });
    assert.equal(allowed.ok, true);

    const forbidden = validateOrderStatusTransition({
      currentStatus: 'ready',
      targetStatus: 'delivering',
      orderType: 'delivery',
      paymentMethodCode: 'bank_transfer',
      paymentStatus: 'paid',
      deliveryType: 'grabexpress_estimate',
      fulfillmentKind: 'external_courier',
      isPayOnFulfillment: false,
      actorRole: 'courier',
    });
    assert.equal(forbidden.ok, false);
    if (!forbidden.ok) {
      assert.equal(forbidden.httpStatus, 403);
    }
  });

  it('pay_on_fulfillment (cash_pickup) boleh transisi confirmed -> preparing meski paymentStatus unpaid', () => {
    const res = validateOrderStatusTransition({
      currentStatus: 'confirmed',
      targetStatus: 'preparing',
      orderType: 'pickup',
      paymentMethodCode: 'cash_pickup',
      paymentStatus: 'unpaid',
      isPayOnFulfillment: true,
      actorRole: 'staff',
    });
    assert.equal(res.ok, true);
  });

  describe('Integration: Checkout cash_pickup (> Rp 50.000) & Dynamic Payment Snapshot', () => {
    let pool: Pool;
    let db: ReturnType<typeof drizzle<typeof schema>>;
    let ordersRepo: OrdersRepository;
    let paymentsService: PaymentsService;
    let paymentMethodsService: PaymentMethodsService;

    let origStoreOps: typeof schema.appSettings.$inferSelect | undefined;
    let testCategoryId: string;
    let testProductId: string;
    const createdOrderIds: string[] = [];
    const createdPaymentMethodIds: string[] = [];
    const createdIdemKeys: string[] = [];

    before(async () => {
      pool = new Pool({ connectionString: process.env.DATABASE_URL });
      db = drizzle(pool, { schema });

      const opsService = new OperationsService(db);
      const pricingService = new PricingService(db);
      ordersRepo = new OrdersRepository(db, pricingService, opsService);
      paymentsService = new PaymentsService(db, ordersRepo);
      paymentMethodsService = new PaymentMethodsService(db);

      // Pastikan toko buka sementara untuk pengujian deterministik
      const [existingStore] = await db
        .select()
        .from(schema.appSettings)
        .where(eq(schema.appSettings.key, 'store_operations'));
      origStoreOps = existingStore;

      const open24h = {
        isTemporaryClosed: false,
        temporaryClosedReason: '',
        weeklySchedule: [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({
          dayOfWeek,
          isOpen: true,
          openTime: '00:00',
          closeTime: '23:59',
        })),
      };
      await db
        .insert(schema.appSettings)
        .values({ key: 'store_operations', valueType: 'json', value: open24h, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: schema.appSettings.key,
          set: { value: open24h, updatedAt: new Date() },
        });

      const suffix = Date.now().toString().slice(-6);
      const [cat] = await db
        .insert(schema.categories)
        .values({
          name: `Test ADR013 Cat ${suffix}`,
          slug: `test-adr013-cat-${suffix}`,
          isActive: true,
        })
        .returning();
      testCategoryId = cat.id;

      const [prod] = await db
        .insert(schema.products)
        .values({
          categoryId: testCategoryId,
          name: `Test ADR013 Coffee ${suffix}`,
          slug: `test-adr013-coffee-${suffix}`,
          price: 35000n,
          isActive: true,
          isAvailable: true,
        })
        .returning();
      testProductId = prod.id;
    });

    after(async () => {
      try {
        if (createdIdemKeys.length > 0) {
          await db
            .delete(schema.idempotencyKeys)
            .where(inArray(schema.idempotencyKeys.key, createdIdemKeys));
        }
        if (createdOrderIds.length > 0) {
          await db.delete(schema.payments).where(inArray(schema.payments.orderId, createdOrderIds));
          await db.delete(schema.deliveries).where(inArray(schema.deliveries.orderId, createdOrderIds));
          await db.delete(schema.orders).where(inArray(schema.orders.id, createdOrderIds));
        }
        if (createdPaymentMethodIds.length > 0) {
          await db
            .delete(schema.paymentMethods)
            .where(inArray(schema.paymentMethods.id, createdPaymentMethodIds));
        }
        if (testProductId) {
          await db.delete(schema.products).where(eq(schema.products.id, testProductId));
        }
        if (testCategoryId) {
          await db.delete(schema.categories).where(eq(schema.categories.id, testCategoryId));
        }
        if (origStoreOps) {
          await db
            .update(schema.appSettings)
            .set({ value: origStoreOps.value, updatedAt: origStoreOps.updatedAt })
            .where(eq(schema.appSettings.key, 'store_operations'));
        }
      } finally {
        await pool.end();
      }
    });

    it('checkout pickup dengan cash_pickup senilai Rp 70.000 (> 50rb) berhasil, sedangkan cash (COD kurir) ditolak', async () => {
      const idemKey1 = `adr013-pickup-ok-${Date.now()}`;
      createdIdemKeys.push(idemKey1);

      const res = await ordersRepo.createGuestOrder(
        {
          customerName: 'Budi Pickup',
          customerPhone: '081299990001',
          customerEmail: null,
          orderType: 'pickup',
          deliveryTimingType: 'asap',
          paymentMethodCode: 'cash_pickup',
          items: [{ productId: testProductId, quantity: 2, addons: [] }],
        },
        idemKey1,
        'hash-pickup-ok',
      );
      createdOrderIds.push(res.order.id);

      assert.equal(res.order.status, 'placed');
      assert.equal(res.order.paymentStatus, 'unpaid');
      assert.equal(res.order.totalAmount, 70000n);
      assert.equal(res.order.paymentMethodCodeSnapshot, 'cash_pickup');
      const snap = res.order.paymentMethodSnapshot as { archetype?: string } | null;
      assert.equal(snap?.archetype, 'pay_on_fulfillment');

      // cash (COD kurir) harus ditolak untuk pickup
      const idemKey2 = `adr013-pickup-cod-reject-${Date.now()}`;
      createdIdemKeys.push(idemKey2);
      await assert.rejects(
        () =>
          ordersRepo.createGuestOrder(
            {
              customerName: 'Budi COD Reject',
              customerPhone: '081299990002',
              customerEmail: null,
          orderType: 'pickup',
              deliveryTimingType: 'asap',
              paymentMethodCode: 'cash',
              items: [{ productId: testProductId, quantity: 1, addons: [] }],
            },
            idemKey2,
            'hash-pickup-reject',
          ),
        BadRequestException,
      );
    });

    it('checkout dengan metode pembayaran dinamis baru menyimpan snapshot & dibaca oleh getInstructions()', async () => {
      const dynCode = `mandiri_uji_${Date.now().toString().slice(-5)}`;
      const pm = await paymentMethodsService.create({
        code: dynCode,
        name: 'Transfer Mandiri Uji',
        archetype: 'account_transfer',
        config: {
          providerName: 'Bank Mandiri',
          accountNumber: '1300099887766',
          accountHolder: 'Sangray Official',
          instruction: 'Transfer ke Mandiri lalu unggah bukti.',
        },
        allowedOrderTypes: ['pickup', 'delivery'],
        sortOrder: 88,
        isActive: true,
      });
      createdPaymentMethodIds.push(pm.id);

      const idemKey = `adr013-dyn-pm-${Date.now()}`;
      createdIdemKeys.push(idemKey);

      const res = await ordersRepo.createGuestOrder(
        {
          customerName: 'Siti Dinamis',
          customerPhone: '081299990003',
          customerEmail: null,
          orderType: 'pickup',
          deliveryTimingType: 'asap',
          paymentMethodCode: dynCode,
          items: [{ productId: testProductId, quantity: 1, addons: [] }],
        },
        idemKey,
        'hash-dyn-pm',
      );
      createdOrderIds.push(res.order.id);

      assert.equal(res.order.status, 'awaiting_payment');
      assert.equal(res.order.paymentStatus, 'pending');
      assert.ok(res.rawAccessToken);

      const instructions = await paymentsService.getInstructions(
        res.order.orderNumber,
        res.rawAccessToken!,
      );
      assert.equal(instructions.paymentMethodCode, dynCode);
      assert.equal(instructions.instructions.archetype, 'account_transfer');
      assert.equal(instructions.instructions.bankName, 'Bank Mandiri');
      assert.equal(instructions.instructions.accountNumber, '1300099887766');
    });
  });
});
