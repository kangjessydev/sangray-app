import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { eq } from 'drizzle-orm';
import { AppModule } from '../../app.module';
import { BigIntSerializerInterceptor, GlobalExceptionFilter } from '../../common/http.common';
import { DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import { appSettings, shippingMethods } from '../../database/schema';
import { DEFAULT_DELIVERY_OPERATIONS } from '../operations/operations.dto';
import { deliveryQuoteSchema } from './pricing.dto';
import { CAFE_LOCATION, calculateHaversineDistance } from './pricing.service';

describe('Pricing Module — Delivery Engine & Single Courier Logistics Tests', () => {
  describe('DTO Validation Rules (Zod)', () => {
    it('mengizinkan orderType pickup tanpa koordinat latitude/longitude', () => {
      const res = deliveryQuoteSchema.safeParse({
        orderType: 'pickup',
      });
      assert.equal(res.success, true);
    });

    it('menolak orderType delivery jika koordinat latitude/longitude tidak diisi', () => {
      const res = deliveryQuoteSchema.safeParse({
        orderType: 'delivery',
      });
      assert.equal(res.success, false);
    });

    it('memvalidasi rentang koordinat latitude (-90 s/d 90) dan longitude (-180 s/d 180)', () => {
      const valid = deliveryQuoteSchema.safeParse({
        orderType: 'delivery',
        latitude: -7.0278,
        longitude: 107.5453,
      });
      assert.equal(valid.success, true);

      const invalidLat = deliveryQuoteSchema.safeParse({
        orderType: 'delivery',
        latitude: 100,
        longitude: 107.5453,
      });
      assert.equal(invalidLat.success, false);
    });
  });

  describe('Geographic Distance & Single Courier Cutoff', () => {
    it('menghitung jarak Soreang Cingcin ke Katapang (~2.95 km) dalam jangkauan kurir kafe (<= 3 km)', () => {
      const katapangLat = -7.0141;
      const katapangLng = 107.5682;
      const distance = calculateHaversineDistance(
        CAFE_LOCATION.latitude,
        CAFE_LOCATION.longitude,
        katapangLat,
        katapangLng,
      );
      assert.ok(distance < 3000, `Jarak ke Katapang (${distance}m) harus < 3000m`);
    });

    it('menghitung jarak Soreang Cingcin ke Alun-alun Bandung (> 10 km) di luar kurir kafe', () => {
      const alunAlunBandungLat = -6.9218;
      const alunAlunBandungLng = 107.6074;
      const distance = calculateHaversineDistance(
        CAFE_LOCATION.latitude,
        CAFE_LOCATION.longitude,
        alunAlunBandungLat,
        alunAlunBandungLng,
      );
      assert.ok(distance > 3000, `Jarak ke Alun-alun Bandung (${distance}m) harus > 3000m`);
    });
  });

  describe('HTTP & API Integration (Public & Admin Pricing Endpoints)', () => {
    let app: INestApplication;
    let db: DrizzleDb;
    let baseUrl: string;
    let adminToken = '';
    let hadDeliveryOpsSetting = false;
    let originalDeliveryOpsSetting: Record<string, unknown> | null = null;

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

      // Snapshot app_settings.delivery_operations agar suite deterministik & tidak merusak config DB dev live
      const [existing] = await db
        .select()
        .from(appSettings)
        .where(eq(appSettings.key, 'delivery_operations'));
      if (existing) {
        hadDeliveryOpsSetting = true;
        originalDeliveryOpsSetting = existing.value as Record<string, unknown>;
      }

      const deterministicDeliveryOps = {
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
        gosendPeakFee: 18000,
        isPickupEnabled: true,
        pickupPrepMinutes: 15,
      };

      let originalShippingRows: (typeof shippingMethods.$inferSelect)[] = [];
      originalShippingRows = await db.select().from(shippingMethods);

      const now = new Date();
      await db
        .insert(appSettings)
        .values({ key: 'delivery_operations', valueType: 'json', value: deterministicDeliveryOps, updatedAt: now })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: { value: deterministicDeliveryOps, updatedAt: now },
        });

      await db
        .update(shippingMethods)
        .set({
          isActive: true,
          maxDistanceM: 1000,
          pricingMode: 'flat',
          pricingConfig: { flatFee: 5000, peakHour: { enabled: false, startTime: '16:00', endTime: '19:00', surcharge: 0 } },
          operatingHours: { startTime: '00:00', endTime: '23:59' },
          updatedAt: now,
        })
        .where(eq(shippingMethods.code, 'cafe_courier'));

      await db
        .update(shippingMethods)
        .set({
          isActive: true,
          maxDistanceM: 5000,
          pricingMode: 'flat',
          pricingConfig: { flatFee: 12000, peakHour: { enabled: false, startTime: '16:00', endTime: '19:00', surcharge: 6000 } },
          operatingHours: { startTime: '00:00', endTime: '23:59' },
          updatedAt: now,
        })
        .where(eq(shippingMethods.code, 'gosend_estimate'));

      await db
        .update(shippingMethods)
        .set({ isActive: true, operatingHours: { prepMinutes: 15 }, updatedAt: now })
        .where(eq(shippingMethods.code, 'pickup'));

      (globalThis as Record<string, unknown>).__pricingSpecOrigShipping = originalShippingRows;

      // Login admin untuk dapat token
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
    });

    after(async () => {
      try {
        if (db) {
          if (hadDeliveryOpsSetting && originalDeliveryOpsSetting !== null) {
            await db
              .update(appSettings)
              .set({ value: originalDeliveryOpsSetting, updatedAt: new Date() })
              .where(eq(appSettings.key, 'delivery_operations'));
          } else {
            await db.delete(appSettings).where(eq(appSettings.key, 'delivery_operations'));
          }
          const origShipping = (globalThis as Record<string, unknown>).__pricingSpecOrigShipping as
            | (typeof shippingMethods.$inferSelect)[]
            | undefined;
          if (origShipping) {
            for (const row of origShipping) {
              await db
                .update(shippingMethods)
                .set({
                  isActive: row.isActive,
                  maxDistanceM: row.maxDistanceM,
                  pricingMode: row.pricingMode,
                  pricingConfig: row.pricingConfig,
                  operatingHours: row.operatingHours,
                  updatedAt: row.updatedAt,
                })
                .where(eq(shippingMethods.id, row.id));
            }
            delete (globalThis as Record<string, unknown>).__pricingSpecOrigShipping;
          }
        }
      } finally {
        if (app) {
          await app.close();
        }
      }
    });

    it('GET /api/v1/pricing/cafe-location mengembalikan informasi lokasi kafe Sangray', async () => {
      const res = await fetch(`${baseUrl}/pricing/cafe-location`);
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.name, 'Sangray');
      assert.equal(data.latitude, CAFE_LOCATION.latitude);
      assert.equal(data.longitude, CAFE_LOCATION.longitude);
      assert.equal(data.ownDeliveryRadiusM, CAFE_LOCATION.ownDeliveryRadiusM);
    });

    it('POST /api/v1/pricing/delivery-quote untuk pickup mengembalikan ongkir 0 dan estimasi 15 menit', async () => {
      const res = await fetch(`${baseUrl}/pricing/delivery-quote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderType: 'pickup',
        }),
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.orderType, 'pickup');
      assert.equal(data.deliveryFee, '0');
      assert.equal(data.estimatedDurationMinutes, 15);
    });

    it('POST /api/v1/pricing/delivery-quote untuk alamat dalam radius kurir kafe (<= 1 km) mengembalikan tipe cafe_courier', async () => {
      // Titik Cingcin Kolot (~313 m dari kafe, di dalam radius default 1 km)
      const res = await fetch(`${baseUrl}/pricing/delivery-quote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderType: 'delivery',
          latitude: Number((CAFE_LOCATION.latitude + 0.002).toFixed(6)),
          longitude: Number((CAFE_LOCATION.longitude + 0.002).toFixed(6)),
        }),
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.deliveryType, 'cafe_courier');
      assert.equal(data.isWithinCourierRange, true);
      assert.equal(data.deliveryFee, '5000');
      assert.ok(data.queueInfo, 'Wajib memuat queueInfo kurir');
      assert.equal(typeof data.queueInfo.onRoadCount, 'number');
      assert.equal(typeof data.queueInfo.inCafeBatchCount, 'number');
    });

    it('POST /api/v1/pricing/delivery-quote untuk alamat di luar kurir kafe (> 1 km s/d <= 5 km) mengembalikan tipe gosend_estimate dan menolak > 5 km', async () => {
      // Titik Katapang (~2.95 km, > 1 km kurir kafe namun <= 5 km GoSend)
      const res = await fetch(`${baseUrl}/pricing/delivery-quote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderType: 'delivery',
          latitude: -7.0141,
          longitude: 107.5682,
        }),
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.deliveryType, 'gosend_estimate');
      assert.equal(data.isWithinCourierRange, false);
      assert.equal(data.deliveryFee, '12000');

      // Titik Margahayu (~6.55 km, di luar batas maksimal GoSend 5 km) -> wajib ditolak 400
      const outOfRangeRes = await fetch(`${baseUrl}/pricing/delivery-quote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderType: 'delivery',
          latitude: -6.9800,
          longitude: 107.5800,
        }),
      });
      assert.equal(outOfRangeRes.status, 400);
    });

    it('menerapkan tarif flat dinamis Kurir Kafe (Rp 5.000) untuk alamat <= 1 km sesuai kebijakan Pricing V2', async () => {
      // Titik tetangga Cingcin Kolot (~157 m dari kafe)
      const neighborLat = CAFE_LOCATION.latitude + 0.001;
      const neighborLng = CAFE_LOCATION.longitude + 0.001;

      const resHighSubtotal = await fetch(`${baseUrl}/pricing/delivery-quote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderType: 'delivery',
          latitude: neighborLat,
          longitude: neighborLng,
          subtotal: '35000',
        }),
      });
      assert.equal(resHighSubtotal.status, 200);
      const dataHigh = await resHighSubtotal.json();
      assert.equal(dataHigh.deliveryType, 'cafe_courier');
      assert.equal(dataHigh.deliveryFee, '5000');
      assert.equal(dataHigh.standardDeliveryFee, '5000');
      assert.equal(dataHigh.autoDeliveryDiscount, '0');

      const resLowSubtotal = await fetch(`${baseUrl}/pricing/delivery-quote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderType: 'delivery',
          latitude: neighborLat,
          longitude: neighborLng,
          subtotal: '15000',
        }),
      });
      assert.equal(resLowSubtotal.status, 200);
      const dataLow = await resLowSubtotal.json();
      assert.equal(dataLow.deliveryType, 'cafe_courier');
      assert.equal(dataLow.deliveryFee, '5000');
      assert.equal(dataLow.autoDeliveryDiscount, '0');
    });

    it('mengalihkan alamat > 1 km s/d <= 5 km ke tarif flat Estimasi GoSend (Rp 12.000) dan menolak preferredDeliveryType cafe_courier', async () => {
      // Titik Katapang Kulon (~1.1 km dari kafe, di luar batas 1 km Kurir Kafe)
      const resAuto = await fetch(`${baseUrl}/pricing/delivery-quote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderType: 'delivery',
          latitude: -7.0180,
          longitude: 107.5450,
          subtotal: '30000',
        }),
      });
      assert.equal(resAuto.status, 200);
      const dataAuto = await resAuto.json();
      assert.equal(dataAuto.deliveryType, 'gosend_estimate');
      assert.equal(dataAuto.isWithinCourierRange, false);
      assert.equal(dataAuto.deliveryFee, '12000');
      assert.equal(dataAuto.standardDeliveryFee, '12000');

      const resForcedCourier = await fetch(`${baseUrl}/pricing/delivery-quote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderType: 'delivery',
          latitude: -7.0180,
          longitude: 107.5450,
          preferredDeliveryType: 'cafe_courier',
          subtotal: '18000',
        }),
      });
      assert.equal(resForcedCourier.status, 400);
    });

    it('GET /api/v1/admin/pricing/rules dilindungi guard (401 tanpa token, 200 dengan token)', async () => {
      const unauthorizedRes = await fetch(`${baseUrl}/admin/pricing/rules`);
      assert.equal(unauthorizedRes.status, 401);

      const authorizedRes = await fetch(`${baseUrl}/admin/pricing/rules`, {
        headers: { Cookie: adminToken },
      });
      assert.equal(authorizedRes.status, 200);
      const rules = await authorizedRes.json();
      assert.ok(Array.isArray(rules));
      assert.ok(rules.length >= 2, 'Default seed rules minimal 2 (cafe_courier & gosend_estimate)');
    });
  });
});
