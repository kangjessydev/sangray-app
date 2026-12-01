import 'dotenv/config';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException } from '@nestjs/common';
import { inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../../database/schema';
import { OrdersRepository } from './orders.repository';
import { checkoutSchema, phoneRegex } from './orders.dto';
import { PricingService } from '../pricing/pricing.service';

function createRealTestContext() {
  const databaseUrl = process.env.DATABASE_URL;
  assert.ok(databaseUrl, 'DATABASE_URL wajib tersedia untuk uji Fase 1B Batch 5');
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
  return { pool, db, repo, pricingService };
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

describe('Fase 1B Batch 5 — Validasi Order, Varian Habis & Pre-Order Quote (Strict Red-First TDD)', () => {
  it('[BUG-1B-15] phoneRegex menolak 6208... / 008... dan menerima nomor Indonesia valid', () => {
    assert.equal(phoneRegex.test('6208123456789'), false, '6208... wajib ditolak');
    assert.equal(phoneRegex.test('008123456789'), false, '008... wajib ditolak');

    assert.equal(phoneRegex.test('08123456789'), true);
    assert.equal(phoneRegex.test('628123456789'), true);
    assert.equal(phoneRegex.test('+628123456789'), true);
    assert.equal(phoneRegex.test('02155512345'), true);
  });

  it('[SEC-1B-06] checkoutSchema menolak slot jadwal > 30 hari (mis. tahun 2099) dan menerima 2 hari ke depan', () => {
    const basePayload = {
      customerName: 'Uji Slot',
      customerPhone: '08123456789',
      orderType: 'pickup' as const,
      deliveryTimingType: 'scheduled' as const,
      paymentMethodCode: 'cash_pickup',
      items: [{ productId: '11111111-1111-4111-8111-111111111111', quantity: 1, addons: [] }],
    };

    const farFuture = checkoutSchema.safeParse({
      ...basePayload,
      deliverySlotStart: '2099-01-01T10:00:00+07:00',
      deliverySlotEnd: '2099-01-01T11:00:00+07:00',
    });
    assert.equal(farFuture.success, false, 'Slot tahun 2099 wajib ditolak');
    if (!farFuture.success) {
      assert.ok(
        farFuture.error.issues.some((i) => i.path.includes('deliverySlotStart')),
        'Error wajib menunjuk path deliverySlotStart',
      );
    }

    const twoDaysLater = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    const twoDaysLaterEnd = new Date(twoDaysLater.getTime() + 60 * 60 * 1000);
    const validNear = checkoutSchema.safeParse({
      ...basePayload,
      deliverySlotStart: twoDaysLater.toISOString(),
      deliverySlotEnd: twoDaysLaterEnd.toISOString(),
    });
    assert.equal(validNear.success, true, 'Slot 2 hari ke depan wajib diterima');
  });

  it('[BUG-1B-12] Produk dengan semua varian isAvailable=false wajib ditolak saat checkout tanpa variantId', async () => {
    const { pool, db, repo } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const idemKey = `fb1-b5-var-${tag}`;
    const orderIds: string[] = [];
    let productId = '';

    try {
      const [prod] = await db
        .insert(schema.products)
        .values({
          name: `Kopi Varian Habis ${tag}`,
          slug: `kopi-varian-habis-${tag}`,
          price: 25000n,
          isAvailable: true,
          isActive: true,
          isPreorder: false,
        })
        .returning({ id: schema.products.id });
      productId = prod.id;

      await db.insert(schema.productVariants).values({
        productId,
        name: 'Reguler (Habis)',
        priceAdjustment: 0n,
        isAvailable: false,
      });

      await assert.rejects(
        () =>
          repo.createGuestOrder(
            {
              customerName: 'Uji Varian Habis',
              customerPhone: '081234520001',
              customerEmail: null,
              deliveryTimingType: 'asap',
              orderType: 'pickup',
              paymentMethodCode: 'cash_pickup',
              items: [{ productId, quantity: 1, addons: [] }],
            },
            idemKey,
            `hash-${idemKey}`,
          ),
        BadRequestException,
      );
    } finally {
      await cleanupTestData(db, {
        orderIds,
        idempotencyKeys: [idemKey],
        productIds: productId ? [productId] : [],
      });
      await pool.end();
    }
  });

  it('[BUG-1B-07] Pre-order delivery meneruskan scheduledSlotStart ke PricingService.calculateQuote', async () => {
    const { pool, db, repo, pricingService } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const idemKey = `fb1-b5-po-${tag}`;
    const orderIds: string[] = [];
    let productId = '';
    let capturedSlotStart: string | null | undefined = '__NOT_CALLED__';

    pricingService.calculateQuote = (async (input) => {
      capturedSlotStart = input.scheduledSlotStart;
      return {
        deliveryFee: 8000n,
        straightLineDistanceM: 1000,
        estimatedRoadDistanceM: 1200,
        pricingRuleSnapshot: { fulfillmentKind: 'internal_courier', baseFee: 8000 },
        shippingMethodId: null,
        deliveryType: 'kurir_kafe',
      } as unknown as Awaited<ReturnType<PricingService['calculateQuote']>>;
    }) as PricingService['calculateQuote'];

    try {
      const [prod] = await db
        .insert(schema.products)
        .values({
          name: `Kopi PO B5 ${tag}`,
          slug: `kopi-po-b5-${tag}`,
          price: 30000n,
          isAvailable: true,
          isActive: true,
          isPreorder: true,
          preorderLeadDays: 1,
        })
        .returning({ id: schema.products.id });
      productId = prod.id;

      const slotStart = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
      const slotEnd = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000 + 3600_000).toISOString();

      const created = await repo.createGuestOrder(
        {
          customerName: 'Uji PO Slot',
          customerPhone: '081234520002',
          customerEmail: null,
          orderType: 'delivery',
          deliveryTimingType: 'preorder',
          deliverySlotStart: slotStart,
          deliverySlotEnd: slotEnd,
          deliveryAddress: 'Jl. PO Uji No. 1',
          latitude: -6.2,
          longitude: 106.8,
          deliveryType: 'kurir_kafe',
          paymentMethodCode: 'gopay_qris',
          items: [{ productId, quantity: 1, addons: [] }],
        },
        idemKey,
        `hash-${idemKey}`,
      );
      orderIds.push(created.order.id);

      assert.equal(
        capturedSlotStart,
        slotStart,
        'Pre-order delivery wajib meneruskan deliverySlotStart ke calculateQuote',
      );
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
