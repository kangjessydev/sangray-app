import 'dotenv/config';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../../database/schema';
import { reorderPaymentMethodsSchema } from '../payments/payment-methods.dto';
import { PaymentMethodsService } from '../payments/payment-methods.service';
import { PricingService } from './pricing.service';
import { reorderShippingMethodsSchema } from './shipping-methods.dto';
import { ShippingMethodsService } from './shipping-methods.service';

describe('CRUD ShippingMethodsService & PaymentMethodsService (ADR-013 Fase 1B-1)', () => {
  let pool: Pool;
  let db: ReturnType<typeof drizzle<typeof schema>>;
  let shippingService: ShippingMethodsService;
  let paymentService: PaymentMethodsService;
  let pricingService: PricingService;

  const createdShippingIds: string[] = [];
  const createdPaymentIds: string[] = [];

  before(() => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    db = drizzle(pool, { schema });
    shippingService = new ShippingMethodsService(db);
    paymentService = new PaymentMethodsService(db);
    pricingService = new PricingService(db);
  });

  after(async () => {
    try {
      for (const id of createdShippingIds) {
        await db.delete(schema.shippingMethods).where(eq(schema.shippingMethods.id, id));
      }
      for (const id of createdPaymentIds) {
        await db.delete(schema.paymentMethods).where(eq(schema.paymentMethods.id, id));
      }
    } finally {
      await pool.end();
    }
  });

  it('ShippingMethodsService: CRUD lengkap + validasi duplikat 409 + Live Simulator', async () => {
    const publicList = await shippingService.listPublic();
    assert.ok(publicList.length >= 1, 'Minimal ada 1 metode pengiriman aktif hasil seed');

    const testCode = `test_kurir_${Date.now().toString().slice(-6)}`;
    const created = await shippingService.create({
      code: testCode,
      name: 'Kurir Uji Per-KM',
      description: 'Fixture uji otomatis',
      fulfillmentKind: 'external_courier',
      pricingMode: 'distance_base_per_km',
      pricingConfig: {
        baseFee: 6000,
        includedDistanceM: 1000,
        pricePerKm: 3000,
        roundingIncrement: 1000,
      },
      maxDistanceM: 5000,
      sortOrder: 99,
      isActive: true,
    });
    createdShippingIds.push(created.id);
    assert.equal(created.code, testCode);
    assert.equal(created.pricingMode, 'distance_base_per_km');

    await assert.rejects(
      () =>
        shippingService.create({
          code: testCode,
          name: 'Duplikat',
          fulfillmentKind: 'external_courier',
          pricingMode: 'flat',
          pricingConfig: { flatFee: 5000 },
          sortOrder: 100,
          isActive: true,
        }),
      ConflictException,
    );

    const updated = await shippingService.update(created.id, {
      name: 'Kurir Uji Flat',
      pricingMode: 'flat',
      pricingConfig: { flatFee: 9000 },
    });
    assert.equal(updated.name, 'Kurir Uji Flat');
    assert.equal(updated.pricingMode, 'flat');

    const sim = shippingService.simulate({
      pricingMode: 'distance_base_per_km',
      pricingConfig: {
        baseFee: 5000,
        includedDistanceM: 1000,
        pricePerKm: 3000,
        roundingIncrement: 1000,
      },
      maxDistanceM: 3000,
      sampleDistancesM: [1800, 4200],
    });
    assert.equal(sim.points[0].normalFee, 8000n);
    assert.equal(sim.points[1].outOfRange, true);

    const removed = await shippingService.removeOrArchive(created.id);
    assert.equal(removed.deleted, true);
    assert.equal(removed.archived, false);
  });

  it('PaymentMethodsService: filter pickup vs delivery + CRUD archetype account_transfer + duplikat 409', async () => {
    const pickupMethods = await paymentService.listPublic({
      orderType: 'pickup',
      shippingCode: 'pickup',
    });
    const pickupCodes = pickupMethods.map((m) => m.code);
    assert.ok(pickupCodes.includes('cash_pickup'), 'Pickup harus menyediakan cash_pickup');
    assert.ok(!pickupCodes.includes('cash'), 'Pickup tidak boleh memunculkan COD kurir (cash)');

    const courierMethods = await paymentService.listPublic({
      orderType: 'delivery',
      shippingCode: 'cafe_courier',
    });
    const courierCodes = courierMethods.map((m) => m.code);
    assert.ok(courierCodes.includes('cash'), 'Kurir kafe harus menyediakan COD (cash)');
    assert.ok(!courierCodes.includes('cash_pickup'), 'Delivery tidak boleh memunculkan cash_pickup');

    const testCode = `test_bri_${Date.now().toString().slice(-6)}`;
    const created = await paymentService.create({
      code: testCode,
      name: 'Transfer BRI Uji',
      archetype: 'account_transfer',
      config: {
        providerName: 'BRI',
        accountNumber: '1234567890',
        accountHolder: 'Sangray Cafe',
        instruction: 'Transfer ke BRI lalu unggah bukti.',
      },
      allowedOrderTypes: ['delivery', 'pickup'],
      minOrderAmount: 10000n,
      maxOrderAmount: 500000n,
      sortOrder: 99,
      isActive: true,
    });
    createdPaymentIds.push(created.id);
    assert.equal(created.code, testCode);
    assert.equal(created.type, 'online');
    assert.equal(created.requiresProof, true);

    await assert.rejects(
      () =>
        paymentService.create({
          code: testCode,
          name: 'Duplikat BRI',
          archetype: 'account_transfer',
          config: {
            providerName: 'BRI',
            accountNumber: '1234567890',
            accountHolder: 'Sangray Cafe',
          },
          allowedOrderTypes: ['delivery'],
          sortOrder: 100,
          isActive: true,
        }),
      ConflictException,
    );

    const updated = await paymentService.update(created.id, {
      name: 'Transfer BRI Updated',
      maxOrderAmount: 1000000n,
    });
    assert.equal(updated.name, 'Transfer BRI Updated');
    assert.equal(updated.maxOrderAmount, 1000000n);

    const removed = await paymentService.removeOrArchive(created.id);
    assert.equal(removed.deleted, true);
    assert.equal(removed.archived, false);
  });

  it('reorderShippingMethodsSchema & reorderPaymentMethodsSchema: validasi duplikat, negatif, dan field asing', () => {
    const validIdA = '11111111-1111-4111-8111-111111111111';
    const validIdB = '22222222-2222-4222-8222-222222222222';

    const okShip = reorderShippingMethodsSchema.safeParse({
      items: [
        { id: validIdA, sortOrder: 1 },
        { id: validIdB, sortOrder: 2 },
      ],
    });
    assert.equal(okShip.success, true);

    const dupPay = reorderPaymentMethodsSchema.safeParse({
      items: [
        { id: validIdA, sortOrder: 1 },
        { id: validIdA, sortOrder: 2 },
      ],
    });
    assert.equal(dupPay.success, false);

    const negShip = reorderShippingMethodsSchema.safeParse({
      items: [{ id: validIdA, sortOrder: -1 }],
    });
    assert.equal(negShip.success, false);

    const extraPay = reorderPaymentMethodsSchema.safeParse({
      items: [{ id: validIdA, sortOrder: 1, extra: true }],
    });
    assert.equal(extraPay.success, false);
  });

  it('ShippingMethodsService & PaymentMethodsService: auto-append sortOrder + reorder atomik', async () => {
    const suffix = Date.now().toString().slice(-6);
    const shipBefore = await shippingService.listAdmin();
    const maxShipBefore = shipBefore.reduce((m, s) => Math.max(m, s.sortOrder), 0);

    const shipA = await shippingService.create({
      code: `test_ship_a_${suffix}`,
      name: 'Uji Ship A',
      fulfillmentKind: 'external_courier',
      pricingMode: 'flat',
      pricingConfig: { flatFee: 5000 },
      isActive: true,
    });
    createdShippingIds.push(shipA.id);
    assert.equal(shipA.sortOrder, maxShipBefore + 1);

    const shipB = await shippingService.create({
      code: `test_ship_b_${suffix}`,
      name: 'Uji Ship B',
      fulfillmentKind: 'external_courier',
      pricingMode: 'flat',
      pricingConfig: { flatFee: 6000 },
      isActive: true,
    });
    createdShippingIds.push(shipB.id);
    assert.equal(shipB.sortOrder, maxShipBefore + 2);

    const shipReordered = await shippingService.reorder({
      items: [
        { id: shipB.id, sortOrder: maxShipBefore + 1 },
        { id: shipA.id, sortOrder: maxShipBefore + 2 },
      ],
    });
    assert.equal(shipReordered.updated, 2);

    const shipAfter = await shippingService.listAdmin();
    const idxA = shipAfter.findIndex((s) => s.id === shipA.id);
    const idxB = shipAfter.findIndex((s) => s.id === shipB.id);
    assert.ok(idxB !== -1 && idxA !== -1 && idxB < idxA, 'Urutan shipB harus mendahului shipA setelah reorder');

    const payBefore = await paymentService.listAdmin();
    const maxPayBefore = payBefore.reduce((m, p) => Math.max(m, p.sortOrder), 0);

    const payA = await paymentService.create({
      code: `test_pay_a_${suffix}`,
      name: 'Uji Pay A',
      archetype: 'pay_on_fulfillment',
      config: { instruction: 'Tunai', requireCashConfirmationOnComplete: true },
      allowedOrderTypes: ['pickup'],
      isActive: true,
    });
    createdPaymentIds.push(payA.id);
    assert.equal(payA.sortOrder, maxPayBefore + 1);

    const payB = await paymentService.create({
      code: `test_pay_b_${suffix}`,
      name: 'Uji Pay B',
      archetype: 'pay_on_fulfillment',
      config: { instruction: 'Tunai B', requireCashConfirmationOnComplete: true },
      allowedOrderTypes: ['pickup'],
      isActive: true,
    });
    createdPaymentIds.push(payB.id);
    assert.equal(payB.sortOrder, maxPayBefore + 2);

    const payReordered = await paymentService.reorder({
      items: [
        { id: payB.id, sortOrder: maxPayBefore + 1 },
        { id: payA.id, sortOrder: maxPayBefore + 2 },
      ],
    });
    assert.equal(payReordered.updated, 2);

    const payAfter = await paymentService.listAdmin();
    const pIdxA = payAfter.findIndex((p) => p.id === payA.id);
    const pIdxB = payAfter.findIndex((p) => p.id === payB.id);
    assert.ok(pIdxB !== -1 && pIdxA !== -1 && pIdxB < pIdxA, 'Urutan payB harus mendahului payA setelah reorder');
  });

  it('PricingService.calculateQuote: preview (strict:false) otomatis pilih layanan tersedia termurah & tampilkan semua status', async () => {
    const suffix = Date.now().toString().slice(-6);

    // Layanan 1: Tutup pukul 18:00 WIB
    const closedMethod = await shippingService.create({
      code: `test_closed_${suffix}`,
      name: 'Kurir Tutup Uji',
      fulfillmentKind: 'internal_courier',
      pricingMode: 'flat',
      pricingConfig: { flatFee: 3000 },
      operatingHours: { startTime: '08:00', endTime: '18:00' },
      maxDistanceM: 5000,
      sortOrder: 0,
      isActive: true,
    });
    createdShippingIds.push(closedMethod.id);

    // Layanan 2: Buka sampai 22:00 WIB, tarif flat Rp 4.000
    const cheapOpen = await shippingService.create({
      code: `test_open_cheap_${suffix}`,
      name: 'Kurir Buka Murah Uji',
      fulfillmentKind: 'external_courier',
      pricingMode: 'flat',
      pricingConfig: { flatFee: 4000 },
      operatingHours: { startTime: '08:00', endTime: '22:00', badge: 'hemat' },
      maxDistanceM: 5000,
      sortOrder: 1,
      isActive: true,
    });
    createdShippingIds.push(cheapOpen.id);

    // Waktu uji: 21:00 WIB (14:00 UTC)
    const testNow = new Date('2026-11-27T14:00:00Z');
    const preview = await pricingService.calculateQuote(
      {
        orderType: 'delivery',
        latitude: -7.028,
        longitude: 107.5455,
        preferredDeliveryType: closedMethod.code,
        subtotal: '25000',
      },
      testNow,
      { strict: false },
    );

    assert.equal(preview.hasAvailableDelivery, true);
    assert.equal(preview.deliveryType, cheapOpen.code);
    assert.equal(preview.deliveryFee, 4000n);
    const openEntry = preview.availableMethods?.find((m) => m.code === cheapOpen.code);
    assert.equal(openEntry?.badge, 'hemat');
    const closedEntry = preview.availableMethods?.find((m) => m.code === closedMethod.code);
    assert.ok(closedEntry, 'Metode yang tutup tetap dikembalikan di availableMethods');
    assert.equal(closedEntry.available, false);
    assert.equal(closedEntry.badge, 'hemat');
    assert.ok(closedEntry.reason?.includes('18:00'), 'Alasan jam tutup harus disertakan');

    // Mode strict (checkout submit) tetap wajib menolak metode yang sedang tutup
    await assert.rejects(
      () =>
        pricingService.calculateQuote(
          {
            orderType: 'delivery',
            latitude: -7.028,
            longitude: 107.5455,
            preferredDeliveryType: closedMethod.code,
            subtotal: '25000',
          },
          testNow,
          { strict: true },
        ),
      BadRequestException,
    );
  });
});
