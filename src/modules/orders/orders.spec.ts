import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { eq, inArray } from 'drizzle-orm';
import { AppModule } from '../../app.module';
import { CAFE_LOCATION } from '../../common/cafe-location.constant';
import { BigIntSerializerInterceptor, GlobalExceptionFilter } from '../../common/http.common';
import { DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import {
  appSettings,
  categories,
  deliveries,
  deliveryStatusHistories,
  idempotencyKeys,
  orderDiscounts,
  orderItemAddons,
  orderItems,
  orderReviews,
  orders,
  orderStatusHistories,
  payments,
  products,
  shippingMethods,
} from '../../database/schema';
import {
  DEFAULT_DELIVERY_OPERATIONS,
  DEFAULT_PAYMENT_CHANNELS,
  DEFAULT_STORE_OPERATIONS,
} from '../operations/operations.dto';
import { checkoutSchema } from './orders.dto';

const IN_RANGE_COURIER_COORDS = {
  latitude: Number((CAFE_LOCATION.latitude + 0.002).toFixed(6)),
  longitude: Number((CAFE_LOCATION.longitude + 0.002).toFixed(6)),
};

describe('Orders Module — Checkout, Idempotency, COD Limit, & Tracking Tests', () => {
  describe('DTO Validation Rules (Zod)', () => {
    it('memvalidasi format nomor telepon pelanggan Indonesia', () => {
      const valid1 = checkoutSchema.safeParse({
        customerName: 'Budi Santoso',
        customerPhone: '081234567890',
        orderType: 'pickup',
        paymentMethodCode: 'cash',
        items: [{ productId: randomUUID(), quantity: 1, addons: [] }],
      });
      assert.equal(valid1.success, true);

      const valid2 = checkoutSchema.safeParse({
        customerName: 'Budi Santoso',
        customerPhone: '+6281234567890',
        orderType: 'pickup',
        paymentMethodCode: 'cash',
        items: [{ productId: randomUUID(), quantity: 1, addons: [] }],
      });
      assert.equal(valid2.success, true);

      const invalidPhone = checkoutSchema.safeParse({
        customerName: 'Budi',
        customerPhone: '12345',
        orderType: 'pickup',
        paymentMethodCode: 'cash',
        items: [{ productId: randomUUID(), quantity: 1, addons: [] }],
      });
      assert.equal(invalidPhone.success, false);
    });

    it('menolak orderType delivery jika deliveryAddress atau koordinat tidak diisi', () => {
      const missingDeliveryFields = checkoutSchema.safeParse({
        customerName: 'Budi',
        customerPhone: '081234567890',
        orderType: 'delivery',
        paymentMethodCode: 'cash',
        items: [{ productId: randomUUID(), quantity: 1, addons: [] }],
      });
      assert.equal(missingDeliveryFields.success, false);
    });
  });

  describe('HTTP & End-to-End Checkout Flow', () => {
    let app: INestApplication;
    let db: DrizzleDb;
    let baseUrl: string;
    let adminToken = '';
    let testCategoryId = '';
    let testProductId = '';
    let testPoProductId = '';
    const createdOrderIds: string[] = [];
    const createdIdempotencyKeys: string[] = [];
    const settingsKeys = ['store_operations', 'delivery_operations', 'payment_settings'] as const;
    const originalSettingsSnapshot = new Map<string, Record<string, unknown> | null>();
    let originalShippingSnapshot: (typeof shippingMethods.$inferSelect)[] = [];

    before(async () => {
      app = await NestFactory.create(AppModule, { logger: false });
      app.setGlobalPrefix('api/v1');
      app.useGlobalInterceptors(new BigIntSerializerInterceptor());
      app.useGlobalFilters(new GlobalExceptionFilter());
      await app.listen(0);
      const server = app.getHttpServer();
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}/api/v1`;
      db = app.get<DrizzleDb>(DRIZZLE_DB);

      // Snapshot app_settings live DB sebelum suite berjalan agar deterministik & aman bagi DB dev
      const existingRows = await db
        .select()
        .from(appSettings)
        .where(inArray(appSettings.key, [...settingsKeys]));
      const existingMap = new Map(existingRows.map((r) => [r.key, r.value as Record<string, unknown>]));
      for (const key of settingsKeys) {
        originalSettingsSnapshot.set(key, existingMap.has(key) ? existingMap.get(key)! : null);
      }

      const testSettings: Record<(typeof settingsKeys)[number], Record<string, unknown>> = {
        store_operations: {
          ...DEFAULT_STORE_OPERATIONS,
          isOpen: true,
          closedNote: '',
          weeklySchedule: DEFAULT_STORE_OPERATIONS.weeklySchedule.map((d) => ({
            ...d,
            isOpen: true,
            openTime: '00:00',
            closeTime: '23:59',
          })),
        },
        delivery_operations: {
          ...DEFAULT_DELIVERY_OPERATIONS,
          isCafeCourierOnline: true,
          courierMaxDistanceKm: 1,
          cafeCourierStartTime: '00:00',
          cafeCourierEndTime: '23:59',
          cafeCourierFee: 5000,
          isGoSendEnabled: true,
          gosendStartTime: '00:00',
          gosendEndTime: '23:59',
          gosendMaxDistanceKm: 5,
          gosendFee: 12000,
          gosendPeakEnabled: false,
          isPickupEnabled: true,
        },
        payment_settings: {
          ...DEFAULT_PAYMENT_CHANNELS,
          codEnabled: true,
          bankTransferEnabled: true,
          qrisEnabled: true,
        },
      };

      const now = new Date();
      for (const key of settingsKeys) {
        await db
          .insert(appSettings)
          .values({ key, valueType: 'json', value: testSettings[key], updatedAt: now })
          .onConflictDoUpdate({
            target: appSettings.key,
            set: { value: testSettings[key], updatedAt: now },
          });
      }

      // Snapshot shipping_methods agar deterministik 24 jam untuk suite orders
      originalShippingSnapshot = await db.select().from(shippingMethods);
      await db
        .update(shippingMethods)
        .set({
          isActive: true,
          maxDistanceM: 1000,
          operatingHours: { startTime: '00:00', endTime: '23:59' },
          updatedAt: now,
        })
        .where(eq(shippingMethods.code, 'cafe_courier'));
      await db
        .update(shippingMethods)
        .set({
          isActive: true,
          maxDistanceM: 5000,
          operatingHours: { startTime: '00:00', endTime: '23:59' },
          updatedAt: now,
        })
        .where(eq(shippingMethods.code, 'gosend_estimate'));
      await db
        .update(shippingMethods)
        .set({ isActive: true, updatedAt: now })
        .where(eq(shippingMethods.code, 'pickup'));

      // 1. Login Admin
      const loginRes = await fetch(`${baseUrl}/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'owner@sangray.id',
          password: 'AdminSangray2026!',
        }),
      });
      assert.equal(loginRes.status, 200);
      const setCookie = loginRes.headers.getSetCookie().find((c) => c.startsWith('sangray_staff_session='));
      assert.ok(setCookie, 'Cookie sesi admin wajib ada');
      adminToken = setCookie.split(';')[0];

      // 2. Buat Kategori & Produk Test
      const catRes = await fetch(`${baseUrl}/admin/catalog/categories`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({
          name: 'Minuman Test',
          slug: `minuman-test-${Date.now()}`,
        }),
      });
      assert.equal(catRes.status, 201);
      const catData = await catRes.json();
      testCategoryId = catData.id;

      const prodRes = await fetch(`${baseUrl}/admin/catalog/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({
          categoryId: catData.id,
          name: 'Kopi Susu Sangray',
          slug: `kopi-susu-${Date.now()}`,
          price: 20000,
          isAvailable: true,
        }),
      });
      assert.equal(prodRes.status, 201);
      const prodData = await prodRes.json();
      testProductId = prodData.id;

      const poProdRes = await fetch(`${baseUrl}/admin/catalog/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({
          categoryId: catData.id,
          name: 'Kopi Literan PO',
          slug: `kopi-po-${Date.now()}`,
          price: 75000,
          isAvailable: true,
          isPreorder: true,
          preorderLeadDays: 1,
          preorderNote: 'Pre-Order H-1',
        }),
      });
      assert.equal(poProdRes.status, 201);
      const poProdData = await poProdRes.json();
      testPoProductId = poProdData.id;
    });

    after(async () => {
      try {
        if (db) {
          // 1. Bersihkan pesanan test & relasi child-nya serta fixture produk/kategori test (urutan FK ketat)
          try {
            const testProductIds = [testProductId, testPoProductId].filter(Boolean);
            const orderIdsSet = new Set<string>(createdOrderIds);

            if (testProductIds.length > 0) {
              const linkedItems = await db
                .select({ orderId: orderItems.orderId })
                .from(orderItems)
                .where(inArray(orderItems.productId, testProductIds));
              for (const row of linkedItems) {
                orderIdsSet.add(row.orderId);
              }
            }

            const orderIdsToDelete = Array.from(orderIdsSet);
            if (orderIdsToDelete.length > 0) {
              const itemsToDelete = await db
                .select({ id: orderItems.id })
                .from(orderItems)
                .where(inArray(orderItems.orderId, orderIdsToDelete));
              const itemIds = itemsToDelete.map((i) => i.id);

              if (itemIds.length > 0) {
                await db.delete(orderItemAddons).where(inArray(orderItemAddons.orderItemId, itemIds));
              }

              await db.delete(orderItems).where(inArray(orderItems.orderId, orderIdsToDelete));
              await db.delete(orderStatusHistories).where(inArray(orderStatusHistories.orderId, orderIdsToDelete));
              await db.delete(orderReviews).where(inArray(orderReviews.orderId, orderIdsToDelete));
              await db.delete(orderDiscounts).where(inArray(orderDiscounts.orderId, orderIdsToDelete));
              await db.delete(payments).where(inArray(payments.orderId, orderIdsToDelete));

              const deliveriesToDelete = await db
                .select({ id: deliveries.id })
                .from(deliveries)
                .where(inArray(deliveries.orderId, orderIdsToDelete));
              const deliveryIds = deliveriesToDelete.map((d) => d.id);
              if (deliveryIds.length > 0) {
                await db
                  .delete(deliveryStatusHistories)
                  .where(inArray(deliveryStatusHistories.deliveryId, deliveryIds));
              }
              await db.delete(deliveries).where(inArray(deliveries.orderId, orderIdsToDelete));

              await db.delete(idempotencyKeys).where(inArray(idempotencyKeys.responseOrderId, orderIdsToDelete));
              await db.delete(orders).where(inArray(orders.id, orderIdsToDelete));
            }

            if (createdIdempotencyKeys.length > 0) {
              await db.delete(idempotencyKeys).where(inArray(idempotencyKeys.key, createdIdempotencyKeys));
            }

            if (testProductIds.length > 0) {
              await db.delete(products).where(inArray(products.id, testProductIds));
            }

            if (testCategoryId) {
              await db.delete(categories).where(eq(categories.id, testCategoryId));
            }
          } finally {
            // 2. Pulihkan snapshot app_settings live DB
            for (const key of settingsKeys) {
              if (!originalSettingsSnapshot.has(key)) continue;
              const prevValue = originalSettingsSnapshot.get(key);
              if (prevValue !== null && prevValue !== undefined) {
                await db
                  .update(appSettings)
                  .set({ value: prevValue, updatedAt: new Date() })
                  .where(eq(appSettings.key, key));
              } else {
                await db.delete(appSettings).where(eq(appSettings.key, key));
              }
            }
            for (const row of originalShippingSnapshot) {
              await db
                .update(shippingMethods)
                .set({
                  isActive: row.isActive,
                  maxDistanceM: row.maxDistanceM,
                  operatingHours: row.operatingHours,
                  updatedAt: row.updatedAt,
                })
                .where(eq(shippingMethods.id, row.id));
            }
          }
        }
      } finally {
        if (app) {
          await app.close();
        }
      }
    });

    it('menolak checkout jika Header Idempotency-Key tidak disertakan (400)', async () => {
      const res = await fetch(`${baseUrl}/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: 'Asep',
          customerPhone: '081234567890',
          orderType: 'pickup',
          paymentMethodCode: 'cash',
          items: [{ productId: testProductId, quantity: 1, addons: [] }],
        }),
      });
      assert.equal(res.status, 400);
      const err = await res.json();
      assert.match(err.message, /Idempotency-Key/);
    });

    it('berhasil membuat guest order (Pickup, Cash <= 50rb) dan mengembalikan token pelacakan', async () => {
      const idempotencyKey = `idem-${Date.now()}-${Math.random()}`;
      createdIdempotencyKeys.push(idempotencyKey);
      const res = await fetch(`${baseUrl}/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          customerName: 'Asep Soreang',
          customerPhone: '081234567890',
          orderType: 'pickup',
          paymentMethodCode: 'cash_pickup',
          items: [{ productId: testProductId, quantity: 1, addons: [] }],
        }),
      });
      assert.equal(res.status, 201);
      const data = await res.json();
      createdOrderIds.push(data.order.id);
      assert.ok(data.order.orderNumber.startsWith('SG-'));
      assert.equal(data.order.subtotal, '20000');
      assert.equal(data.order.totalAmount, '20000');
      assert.ok(data.rawAccessToken, 'Wajib mengembalikan token akses pelacakan pesanan');
      assert.ok(data.trackingUrl.includes(data.order.orderNumber));
    });

    it('mengembalikan response pesanan lama jika Idempotency-Key dikirim ulang dengan payload sama', async () => {
      const idempotencyKey = `replay-${Date.now()}`;
      createdIdempotencyKeys.push(idempotencyKey);
      const payload = {
        customerName: 'Dewi Katapang',
        customerPhone: '081234567891',
        orderType: 'pickup',
        paymentMethodCode: 'cash_pickup',
        items: [{ productId: testProductId, quantity: 2, addons: [] }],
      };

      // Request pertama
      const res1 = await fetch(`${baseUrl}/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(payload),
      });
      assert.equal(res1.status, 201);
      const data1 = await res1.json();
      createdOrderIds.push(data1.order.id);

      // Request kedua (identik)
      const res2 = await fetch(`${baseUrl}/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(payload),
      });
      assert.equal(res2.status, 201);
      const data2 = await res2.json();

      assert.equal(data2.order.orderNumber, data1.order.orderNumber);
      assert.equal(data2.order.id, data1.order.id);
    });

    it('menolak pembayaran Cash (COD) jika total pesanan di atas Rp 50.000 (ADR-007)', async () => {
      const idempotencyKey = `cod-limit-${Date.now()}`;
      // 3 x 20.000 = 60.000 (> 50.000)
      const res = await fetch(`${baseUrl}/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          customerName: 'Jajang Cingcin',
          customerPhone: '081234567892',
          orderType: 'pickup',
          paymentMethodCode: 'cash',
          items: [{ productId: testProductId, quantity: 3, addons: [] }],
        }),
      });
      assert.equal(res.status, 400);
      const err = await res.json();
      assert.match(err.message, /50\.000/);
    });

    it('mengizinkan pembayaran Transfer Bank jika total pesanan di atas Rp 50.000', async () => {
      const idempotencyKey = `transfer-ok-${Date.now()}`;
      createdIdempotencyKeys.push(idempotencyKey);
      // 3 x 20.000 = 60.000 dengan bank_transfer
      const res = await fetch(`${baseUrl}/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          customerName: 'Jajang Cingcin',
          customerPhone: '081234567892',
          orderType: 'pickup',
          paymentMethodCode: 'bank_transfer',
          items: [{ productId: testProductId, quantity: 3, addons: [] }],
        }),
      });
      assert.equal(res.status, 201);
      const data = await res.json();
      createdOrderIds.push(data.order.id);
      assert.equal(data.order.totalAmount, '60000');
      assert.equal(data.order.paymentMethodCodeSnapshot, 'bank_transfer');
    });

    it('GET /api/v1/orders/:orderNumber melacak pesanan dengan verifikasi token hash', async () => {
      // 1. Buat pesanan untuk dites
      const idempotencyKey = `track-test-${Date.now()}`;
      createdIdempotencyKeys.push(idempotencyKey);
      const checkoutRes = await fetch(`${baseUrl}/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          customerName: 'Rina',
          customerPhone: '081234567899',
          orderType: 'pickup',
          paymentMethodCode: 'cash_pickup',
          items: [{ productId: testProductId, quantity: 1, addons: [] }],
        }),
      });
      assert.equal(checkoutRes.status, 201);
      const { order, rawAccessToken } = await checkoutRes.json();
      createdOrderIds.push(order.id);

      // 2. Akses tanpa token -> 401
      const noTokenRes = await fetch(`${baseUrl}/orders/${order.orderNumber}`);
      assert.equal(noTokenRes.status, 401);

      // 3. Akses dengan token salah -> 401
      const wrongTokenRes = await fetch(`${baseUrl}/orders/${order.orderNumber}?token=invalidtoken123`);
      assert.equal(wrongTokenRes.status, 401);

      // 4. Akses dengan token asli yang valid -> 200
      const validRes = await fetch(`${baseUrl}/orders/${order.orderNumber}?token=${rawAccessToken}`);
      assert.equal(validRes.status, 200);
      const trackedOrder = await validRes.json();
      assert.equal(trackedOrder.orderNumber, order.orderNumber);
      assert.equal(trackedOrder.customerName, 'Rina');
      assert.ok(Array.isArray(trackedOrder.items));
      assert.equal(trackedOrder.items.length, 1);
    });

    it('Admin dapat mengubah status pesanan dan mencatat riwayat perubahan', async () => {
      // 1. Buat pesanan
      const idempotencyKey = `admin-status-${Date.now()}`;
      createdIdempotencyKeys.push(idempotencyKey);
      const checkoutRes = await fetch(`${baseUrl}/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          customerName: 'Cecep',
          customerPhone: '081234567898',
          orderType: 'pickup',
          paymentMethodCode: 'cash_pickup',
          items: [{ productId: testProductId, quantity: 1, addons: [] }],
        }),
      });
      assert.equal(checkoutRes.status, 201);
      const { order } = await checkoutRes.json();
      createdOrderIds.push(order.id);

      // 2. Admin update status ke confirmed
      const patchRes = await fetch(`${baseUrl}/admin/orders/${order.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({
          status: 'confirmed',
          note: 'Pesanan telah diterima oleh barista kafe',
        }),
      });
      assert.equal(patchRes.status, 200);
      const updatedOrder = await patchRes.json();
      assert.equal(updatedOrder.status, 'confirmed');
      assert.ok(updatedOrder.confirmedAt, 'confirmedAt harus terisi');
      assert.ok(updatedOrder.statusHistories.length >= 2, 'Riwayat status minimal 2 entri');
    });

    it('berhasil membuat pesanan delivery terjadwal (scheduled) dengan slot waktu valid', async () => {
      const idempotencyKey = `scheduled-${Date.now()}`;
      createdIdempotencyKeys.push(idempotencyKey);
      const slotStart = new Date(Date.now() + 3600000 * 3).toISOString();
      const slotEnd = new Date(Date.now() + 3600000 * 4).toISOString();

      const checkoutRes = await fetch(`${baseUrl}/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          customerName: 'Budi Santoso',
          customerPhone: '081234567899',
          orderType: 'delivery',
          deliveryTimingType: 'scheduled',
          deliverySlotStart: slotStart,
          deliverySlotEnd: slotEnd,
          deliveryAddress: 'Jl. Raya Soreang No. 12',
          latitude: IN_RANGE_COURIER_COORDS.latitude,
          longitude: IN_RANGE_COURIER_COORDS.longitude,
          deliveryType: 'cafe_courier',
          paymentMethodCode: 'bank_transfer',
          items: [{ productId: testProductId, quantity: 1, addons: [] }],
        }),
      });
      assert.equal(checkoutRes.status, 201);
      const { order } = await checkoutRes.json();
      createdOrderIds.push(order.id);
      assert.equal(order.deliveryTimingType, 'scheduled');
      assert.ok(order.scheduledAt);
    });

    it('menolak checkout produk Pre-Order jika memilih delivery timing asap (400)', async () => {
      const idempotencyKey = `po-asap-${Date.now()}`;
      const checkoutRes = await fetch(`${baseUrl}/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          customerName: 'Siti PO',
          customerPhone: '081234567811',
          orderType: 'delivery',
          deliveryTimingType: 'asap',
          deliveryAddress: 'Jl. Raya Soreang No. 12',
          latitude: IN_RANGE_COURIER_COORDS.latitude,
          longitude: IN_RANGE_COURIER_COORDS.longitude,
          deliveryType: 'cafe_courier',
          paymentMethodCode: 'bank_transfer',
          items: [{ productId: testPoProductId, quantity: 1, addons: [] }],
        }),
      });
      assert.equal(checkoutRes.status, 400);
      const err = await checkoutRes.json();
      assert.match(err.message, /Pre-Order/);
    });

    it('menolak checkout produk Pre-Order jika memilih slot hari ini (butuh H-1) (400)', async () => {
      const idempotencyKey = `po-today-${Date.now()}`;
      // Slot hari ini (di hari kalender yang sama dengan today, namun masih di masa depan)
      const now = new Date();
      const slotStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 0, 0).toISOString();
      const slotEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 50, 0).toISOString();

      const checkoutRes = await fetch(`${baseUrl}/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          customerName: 'Siti PO Today',
          customerPhone: '081234567812',
          orderType: 'delivery',
          deliveryTimingType: 'scheduled',
          deliverySlotStart: slotStart,
          deliverySlotEnd: slotEnd,
          deliveryAddress: 'Jl. Raya Soreang No. 12',
          latitude: IN_RANGE_COURIER_COORDS.latitude,
          longitude: IN_RANGE_COURIER_COORDS.longitude,
          deliveryType: 'cafe_courier',
          paymentMethodCode: 'bank_transfer',
          items: [{ productId: testPoProductId, quantity: 1, addons: [] }],
        }),
      });
      assert.equal(checkoutRes.status, 400);
      const err = await checkoutRes.json();
      assert.match(err.message, /Pre-Order membutuhkan waktu persiapan minimal H-1/);
    });

    it('berhasil checkout produk Pre-Order dengan jadwal besok H-1 (201)', async () => {
      const idempotencyKey = `po-tomorrow-${Date.now()}`;
      createdIdempotencyKeys.push(idempotencyKey);
      // Slot besok (28 jam ke depan)
      const tomorrow = new Date(Date.now() + 28 * 3600000);
      const slotStart = tomorrow.toISOString();
      const slotEnd = new Date(tomorrow.getTime() + 3600000).toISOString();

      const checkoutRes = await fetch(`${baseUrl}/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          customerName: 'Siti PO Tomorrow',
          customerPhone: '081234567813',
          orderType: 'delivery',
          deliveryTimingType: 'scheduled',
          deliverySlotStart: slotStart,
          deliverySlotEnd: slotEnd,
          deliveryAddress: 'Jl. Raya Soreang No. 12',
          latitude: IN_RANGE_COURIER_COORDS.latitude,
          longitude: IN_RANGE_COURIER_COORDS.longitude,
          deliveryType: 'cafe_courier',
          paymentMethodCode: 'bank_transfer',
          items: [{ productId: testPoProductId, quantity: 1, addons: [] }],
        }),
      });
      assert.equal(checkoutRes.status, 201);
      const { order } = await checkoutRes.json();
      createdOrderIds.push(order.id);
      assert.equal(order.deliveryTimingType, 'scheduled');
      assert.equal(order.hasPreorder, true);
      assert.equal(order.items[0].isPreorder, true);
    });
  });
});
