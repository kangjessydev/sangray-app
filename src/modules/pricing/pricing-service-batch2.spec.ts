import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BadRequestException,
  ConflictException,
  GoneException,
  Logger,
} from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import {
  appSettings,
  deliveries,
  deliveryPricingRules,
  deliveryZones,
  shippingMethods,
} from '../../database/schema';
import {
  AdminPricingController,
  AdminShippingMethodsController,
  PublicPricingController,
  PublicShippingMethodsController,
} from './pricing.module';
import {
  calculateHaversineDistance,
  CAFE_LOCATION,
  PricingService,
} from './pricing.service';
import { ShippingMethodsService } from './shipping-methods.service';

interface FakeDbHooks {
  onInsertShippingMethod?: (values: Record<string, any>) => void;
  onDeleteShippingMethod?: (id: string) => void;
}

interface FakeDbInitial {
  shippingMethods?: Array<Record<string, any>>;
  deliveriesUsageCount?: number;
  onRoadCount?: number;
  inCafeBatchCount?: number;
  hooks?: FakeDbHooks;
}

function createFakeDb(initial: FakeDbInitial = {}) {
  let seq = 1;
  const state = {
    shippingMethods: (initial.shippingMethods ?? []).map((r) => ({ ...r })),
    deliveriesUsageCount: initial.deliveriesUsageCount ?? 0,
    onRoadCount: initial.onRoadCount ?? 0,
    inCafeBatchCount: initial.inCafeBatchCount ?? 0,
  };
  const hooks = initial.hooks ?? {};
  const telemetry = {
    transactionCount: 0,
    forCalls: [] as Array<{ table: string; mode: string; inTx: boolean }>,
    executeCalls: 0,
  };

  function getTableKey(table: unknown): string {
    if (table === shippingMethods) return 'shippingMethods';
    if (table === deliveries) return 'deliveries';
    if (table === appSettings) return 'appSettings';
    if (table === deliveryPricingRules) return 'deliveryPricingRules';
    if (table === deliveryZones) return 'deliveryZones';
    return 'unknown';
  }

  function extractParams(expr: any): { cols: string[]; values: any[] } {
    const cols: string[] = [];
    const values: any[] = [];
    const walk = (node: any) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        for (const item of node) walk(item);
        return;
      }
      if (node.name && typeof node.name === 'string' && node.table) {
        cols.push(node.name);
        return;
      }
      if ('value' in node && node.encoder) {
        values.push(node.value);
        return;
      }
      if (Array.isArray(node.queryChunks)) {
        for (const chunk of node.queryChunks) walk(chunk);
      }
    };
    if (expr) walk(expr);
    return { cols, values };
  }

  function toCamel(s: string) {
    return s.replace(/_([a-z])/g, (_, ch: string) => ch.toUpperCase());
  }

  function filterShippingMethods(rows: Array<Record<string, any>>, whereExpr: any) {
    if (!whereExpr) return [...rows];
    const { cols, values } = extractParams(whereExpr);

    // Handle `is_active = true and id <> excludeId`
    if (cols.includes('is_active') && cols.includes('id') && values.length === 1) {
      const excludeId = values[0];
      return rows.filter((r) => r.isActive === true && r.id !== excludeId);
    }

    if (cols.length === 1 && values.length >= 1) {
      const prop = toCamel(cols[0]);
      if (values.length === 1 && Array.isArray(values[0])) {
        const set = new Set(values[0]);
        return rows.filter((r) => set.has(r[prop]));
      }
      if (values.length === 1) {
        return rows.filter((r) => r[prop] === values[0]);
      }
      const set = new Set(values);
      return rows.filter((r) => set.has(r[prop]));
    }

    return [...rows];
  }

  function projectRow(row: Record<string, any>, projection?: Record<string, any>) {
    if (!projection) return { ...row };
    const out: Record<string, any> = {};
    for (const key of Object.keys(projection)) {
      out[key] = row[key];
    }
    return out;
  }

  function makeExecutor(inTx: boolean) {
    const executor: any = {
      select: (projection?: Record<string, any>) => ({
        from: (table: unknown) => {
          const tableKey = getTableKey(table);
          let whereExpr: any = null;
          let limitCount: number | null = null;
          let hasOrderBy = false;

          const run = async () => {
            if (projection) {
              if ('onRoadCount' in projection) {
                return [{ onRoadCount: state.onRoadCount }];
              }
              if ('inCafeBatchCount' in projection) {
                return [{ inCafeBatchCount: state.inCafeBatchCount }];
              }
              if ('maxSort' in projection) {
                const maxSort = state.shippingMethods.reduce(
                  (max, r) => Math.max(max, Number(r.sortOrder ?? 0)),
                  0,
                );
                return [{ maxSort }];
              }
              if ('count' in projection) {
                if (tableKey === 'deliveries') {
                  return [{ count: state.deliveriesUsageCount }];
                }
                const matched = filterShippingMethods(state.shippingMethods, whereExpr);
                return [{ count: matched.length }];
              }
            }

            if (tableKey === 'shippingMethods') {
              let rows = filterShippingMethods(state.shippingMethods, whereExpr);
              if (hasOrderBy) {
                rows = [...rows].sort((a, b) => {
                  const sDiff = Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0);
                  if (sDiff !== 0) return sDiff;
                  return (
                    new Date(a.createdAt ?? 0).getTime() -
                    new Date(b.createdAt ?? 0).getTime()
                  );
                });
              }
              if (limitCount !== null) {
                rows = rows.slice(0, limitCount);
              }
              return rows.map((r) => projectRow(r, projection));
            }

            return [];
          };

          const builder: any = {
            where: (expr: any) => {
              whereExpr = expr;
              return builder;
            },
            orderBy: () => {
              hasOrderBy = true;
              return builder;
            },
            limit: (n: number) => {
              limitCount = n;
              return builder;
            },
            for: (mode: string) => {
              telemetry.forCalls.push({ table: tableKey, mode, inTx });
              return builder;
            },
            then: (resolve: (v: any) => any, reject?: (e: any) => any) =>
              run().then(resolve, reject),
          };
          return builder;
        },
      }),

      insert: (table: unknown) => ({
        values: (vals: Record<string, any>) => ({
          returning: async () => {
            const tableKey = getTableKey(table);
            if (tableKey === 'shippingMethods') {
              hooks.onInsertShippingMethod?.(vals);
              const now = new Date();
              const row = {
                id: `sm-created-${seq++}`,
                ...vals,
                createdAt: now,
                updatedAt: now,
              };
              state.shippingMethods.push(row);
              return [{ ...row }];
            }
            return [];
          },
        }),
      }),

      update: (table: unknown) => ({
        set: (patch: Record<string, any>) => ({
          where: (whereExpr: any) => ({
            returning: async () => {
              const tableKey = getTableKey(table);
              if (tableKey !== 'shippingMethods') return [];
              const matched = filterShippingMethods(state.shippingMethods, whereExpr);
              const updated: Array<Record<string, any>> = [];
              for (const target of matched) {
                Object.assign(target, patch);
                updated.push({ ...target });
              }
              return updated;
            },
          }),
        }),
      }),

      delete: (table: unknown) => ({
        where: async (whereExpr: any) => {
          const tableKey = getTableKey(table);
          if (tableKey !== 'shippingMethods') return [];
          const matched = filterShippingMethods(state.shippingMethods, whereExpr);
          for (const m of matched) {
            hooks.onDeleteShippingMethod?.(m.id);
          }
          const ids = new Set(matched.map((m) => m.id));
          state.shippingMethods = state.shippingMethods.filter((r) => !ids.has(r.id));
          return matched;
        },
      }),

      execute: async () => {
        telemetry.executeCalls += 1;
        return { rows: [] };
      },

      transaction: async (cb: (tx: any) => Promise<any>) => {
        telemetry.transactionCount += 1;
        const tx = makeExecutor(true);
        return cb(tx);
      },
    };
    return executor;
  }

  return { db: makeExecutor(false), state, telemetry };
}

function buildShippingMethod(overrides: Record<string, any> = {}) {
  const now = new Date('2026-12-01T00:00:00.000Z');
  return {
    id: '11111111-1111-4111-8111-111111111111',
    code: 'cafe_courier',
    name: 'Kurir Kafe',
    description: 'Diantar langsung oleh kurir kafe',
    fulfillmentKind: 'internal_courier',
    pricingMode: 'flat',
    pricingConfig: { flatFee: 5000 },
    operatingHours: null,
    maxDistanceM: 3000,
    sortOrder: 1,
    isActive: true,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('Batch 2B-2 Adversarial & Hardening — Pricing & ShippingMethods', () => {
  describe('1. ShippingMethodsService PG 23505, transaction+FOR UPDATE, & PG 23503 ([BUG-2B-01], [BUG-2B-02])', () => {
    it('create() menangkap PG error 23505 saat insert dan melempar ConflictException (bukan raw PG error)', async () => {
      const { db } = createFakeDb({
        hooks: {
          onInsertShippingMethod: () => {
            const pgErr = Object.assign(
              new Error('duplicate key value violates unique constraint "shipping_methods_code_unique"'),
              { code: '23505' },
            );
            throw pgErr;
          },
        },
      });
      const service = new ShippingMethodsService(db);

      await assert.rejects(
        () =>
          service.create({
            code: 'race_courier',
            name: 'Race Courier',
            fulfillmentKind: 'internal_courier',
            pricingMode: 'flat',
            pricingConfig: { flatFee: 5000 },
            isActive: true,
          }),
        (err: unknown) => err instanceof ConflictException,
        'PG 23505 saat concurrent insert harus dipetakan ke ConflictException',
      );
    });

    it('update(id, { isActive: false }) berjalan di dalam db.transaction dan memanggil .for("update") saat cek metode aktif', async () => {
      const m1 = buildShippingMethod({ id: 'sm-1', code: 'kurir_1', isActive: true, sortOrder: 1 });
      const m2 = buildShippingMethod({ id: 'sm-2', code: 'kurir_2', isActive: true, sortOrder: 2 });
      const { db, telemetry } = createFakeDb({ shippingMethods: [m1, m2] });
      const service = new ShippingMethodsService(db);

      const updated = await service.update('sm-1', { isActive: false });
      assert.equal(updated.isActive, false);
      assert.ok(
        telemetry.transactionCount >= 1,
        'update({ isActive: false }) wajib berjalan di dalam db.transaction',
      );
      assert.ok(
        telemetry.forCalls.some((c) => c.mode === 'update' && c.inTx),
        'pengecekan minimal 1 metode aktif pada update() wajib memakai .for("update") di dalam transaksi',
      );
    });

    it('removeOrArchive(id) memakai db.transaction + .for("update"), dan menangkap PG 23503 saat delete lalu fallback ke arsip aman', async () => {
      const m1 = buildShippingMethod({ id: 'sm-1', code: 'kurir_1', isActive: true, sortOrder: 1 });
      const m2 = buildShippingMethod({ id: 'sm-2', code: 'kurir_2', isActive: true, sortOrder: 2 });
      const { db, telemetry } = createFakeDb({
        shippingMethods: [m1, m2],
        deliveriesUsageCount: 0,
        hooks: {
          onDeleteShippingMethod: () => {
            throw Object.assign(
              new Error('update or delete on table "shipping_methods" violates foreign key constraint'),
              { code: '23503' },
            );
          },
        },
      });
      const service = new ShippingMethodsService(db);

      const res = await service.removeOrArchive('sm-1');
      assert.ok(
        telemetry.transactionCount >= 1,
        'removeOrArchive() wajib berjalan di dalam db.transaction',
      );
      assert.ok(
        telemetry.forCalls.some((c) => c.mode === 'update' && c.inTx),
        'removeOrArchive() wajib memakai .for("update") di dalam transaksi',
      );
      assert.equal(res.deleted, false);
      assert.equal(res.archived, true);
      assert.ok(res.item);
      assert.equal(res.item.isActive, false);
    });
  });

  describe('2. Redaksi DTO Publik ([SEC-2B-03])', () => {
    it('ShippingMethodsService.listPublic() mengembalikan DTO publik terproyeksi tanpa pricingConfig, createdAt, atau updatedAt', async () => {
      const m1 = buildShippingMethod({
        pricingConfig: { flatFee: 7000, secretFormulaNote: 'internal' },
      });
      const { db } = createFakeDb({ shippingMethods: [m1] });
      const service = new ShippingMethodsService(db);

      const result = await service.listPublic();
      assert.equal(result.length, 1);
      const item = result[0] as Record<string, unknown>;
      assert.equal(item.code, 'cafe_courier');
      assert.equal('pricingConfig' in item, false, 'pricingConfig tidak boleh bocor ke publik');
      assert.equal('createdAt' in item, false, 'createdAt tidak boleh bocor ke publik');
      assert.equal('updatedAt' in item, false, 'updatedAt tidak boleh bocor ke publik');
    });

    it('PublicPricingController.getDeliveryQuote() menyaring pricingRuleSnapshot dan detail internal queueInfo, sedangkan PricingService.calculateQuote() tetap mengembalikan pricingRuleSnapshot', async () => {
      const m1 = buildShippingMethod({
        id: 'sm-1',
        code: 'cafe_courier',
        fulfillmentKind: 'internal_courier',
        pricingMode: 'flat',
        pricingConfig: { flatFee: 5000 },
        maxDistanceM: 5000,
      });
      const { db } = createFakeDb({
        shippingMethods: [m1],
        onRoadCount: 2,
        inCafeBatchCount: 3,
      });
      const pricingService = new PricingService(db);
      const publicController = new PublicPricingController(pricingService);

      const dto = {
        orderType: 'delivery' as const,
        latitude: CAFE_LOCATION.latitude,
        longitude: CAFE_LOCATION.longitude,
      };

      const internalQuote = await pricingService.calculateQuote(dto, new Date('2026-12-01T05:00:00.000Z'), {
        strict: true,
      });
      assert.ok(
        internalQuote.pricingRuleSnapshot !== null && internalQuote.pricingRuleSnapshot !== undefined,
        'PricingService.calculateQuote() harus tetap mengembalikan pricingRuleSnapshot untuk OrdersRepository',
      );

      const publicQuote = (await publicController.getDeliveryQuote(dto)) as Record<string, any>;
      assert.equal(
        'pricingRuleSnapshot' in publicQuote,
        false,
        'PublicPricingController.getDeliveryQuote() wajib menyaring pricingRuleSnapshot',
      );
      assert.equal(typeof publicQuote.deliveryFee, 'bigint');
      assert.ok(Array.isArray(publicQuote.availableMethods));
      assert.ok(publicQuote.queueInfo);
      assert.equal(typeof publicQuote.queueInfo.queueBufferMinutes, 'number');
      assert.equal(typeof publicQuote.queueInfo.note, 'string');
      assert.equal(
        'onRoadCount' in publicQuote.queueInfo,
        false,
        'queueInfo.onRoadCount tidak boleh bocor ke publik',
      );
      assert.equal(
        'inCafeBatchCount' in publicQuote.queueInfo,
        false,
        'queueInfo.inCafeBatchCount tidak boleh bocor ke publik',
      );
      assert.equal(
        'activeCourierDeliveries' in publicQuote.queueInfo,
        false,
        'queueInfo.activeCourierDeliveries tidak boleh bocor ke publik',
      );
    });
  });

  describe('3. PricingService.calculateQuote strict fail-closed ([BUG-2B-03])', () => {
    it('melempar BadRequestException saat strict: true dan preferredDeliveryType tidak ditemukan atau berjenis pickup pada orderType delivery', async () => {
      const deliveryMethod = buildShippingMethod({
        id: 'sm-del',
        code: 'cafe_courier',
        fulfillmentKind: 'internal_courier',
        pricingMode: 'flat',
        pricingConfig: { flatFee: 5000 },
        maxDistanceM: 5000,
      });
      const pickupMethod = buildShippingMethod({
        id: 'sm-pick',
        code: 'pickup',
        fulfillmentKind: 'pickup',
        pricingMode: 'flat',
        pricingConfig: { flatFee: 0 },
        maxDistanceM: null,
      });
      const { db } = createFakeDb({ shippingMethods: [deliveryMethod, pickupMethod] });
      const service = new PricingService(db);

      await assert.rejects(
        () =>
          service.calculateQuote(
            {
              orderType: 'delivery',
              latitude: CAFE_LOCATION.latitude,
              longitude: CAFE_LOCATION.longitude,
              preferredDeliveryType: 'kode_tidak_ada',
            },
            new Date('2026-12-01T05:00:00.000Z'),
            { strict: true },
          ),
        (err: unknown) => err instanceof BadRequestException,
        'strict: true wajib melempar BadRequestException untuk preferredDeliveryType yang tidak ada',
      );

      await assert.rejects(
        () =>
          service.calculateQuote(
            {
              orderType: 'delivery',
              latitude: CAFE_LOCATION.latitude,
              longitude: CAFE_LOCATION.longitude,
              preferredDeliveryType: 'pickup',
            },
            new Date('2026-12-01T05:00:00.000Z'),
            { strict: true },
          ),
        (err: unknown) => err instanceof BadRequestException,
        'strict: true wajib melempar BadRequestException bila preferredDeliveryType=pickup pada orderType=delivery',
      );
    });
  });

  describe('4. Pickup operatingHours, scheduledSlotStart, strict:false & preferredDeliveryType ([BUG-2B-06])', () => {
    it('menolak pickup di luar operatingHours pada strict: true (memakai scheduledSlotStart ?? now) dan mengembalikan hasAvailableDelivery: false pada strict: false', async () => {
      const pickupMethod = buildShippingMethod({
        id: 'sm-pick',
        code: 'pickup',
        name: 'Ambil Sendiri',
        fulfillmentKind: 'pickup',
        pricingMode: 'flat',
        pricingConfig: { flatFee: 0 },
        operatingHours: { startTime: '08:00', endTime: '20:00', prepMinutes: 15 },
        maxDistanceM: null,
        isActive: true,
      });
      const { db } = createFakeDb({ shippingMethods: [pickupMethod] });
      const service = new PricingService(db);

      // 22:00 WIB = 15:00 UTC (di luar 08:00-20:00 WIB)
      const outsideHoursSlot = '2026-12-01T15:00:00.000Z';
      // now masih di dalam jam operasional (10:00 WIB = 03:00 UTC), tapi scheduledSlotStart di luar jam
      const insideNow = new Date('2026-12-01T03:00:00.000Z');

      await assert.rejects(
        () =>
          service.calculateQuote(
            { orderType: 'pickup', scheduledSlotStart: outsideHoursSlot },
            insideNow,
            { strict: true },
          ),
        (err: unknown) => err instanceof BadRequestException,
        'strict: true wajib menolak pickup saat scheduledSlotStart di luar operatingHours',
      );

      const nonStrictRes = await service.calculateQuote(
        { orderType: 'pickup', scheduledSlotStart: outsideHoursSlot },
        insideNow,
        { strict: false },
      );
      assert.equal(
        nonStrictRes.hasAvailableDelivery,
        false,
        'strict: false wajib mengembalikan hasAvailableDelivery: false saat pickup di luar operatingHours',
      );

      // Tidak ada metode pickup aktif pada strict: false -> hasAvailableDelivery: false (tidak throw)
      const { db: emptyDb } = createFakeDb({ shippingMethods: [] });
      const emptyService = new PricingService(emptyDb);
      const noPickupRes = await emptyService.calculateQuote(
        { orderType: 'pickup' },
        insideNow,
        { strict: false },
      );
      assert.equal(noPickupRes.hasAvailableDelivery, false);
    });

    it('menghormati preferredDeliveryType ketika ada >1 metode pickup aktif', async () => {
      const pickup1 = buildShippingMethod({
        id: 'sm-pick-1',
        code: 'pickup_counter',
        name: 'Ambil di Kasir',
        fulfillmentKind: 'pickup',
        pricingMode: 'flat',
        pricingConfig: { flatFee: 0 },
        sortOrder: 1,
        isActive: true,
      });
      const pickup2 = buildShippingMethod({
        id: 'sm-pick-2',
        code: 'pickup_drivethru',
        name: 'Ambil Drive Thru',
        fulfillmentKind: 'pickup',
        pricingMode: 'flat',
        pricingConfig: { flatFee: 0 },
        sortOrder: 2,
        isActive: true,
      });
      const { db } = createFakeDb({ shippingMethods: [pickup1, pickup2] });
      const service = new PricingService(db);

      const quote = await service.calculateQuote(
        { orderType: 'pickup', preferredDeliveryType: 'pickup_drivethru' },
        new Date('2026-12-01T05:00:00.000Z'),
        { strict: true },
      );
      assert.equal(quote.deliveryType, 'pickup_drivethru');
      assert.equal(quote.shippingMethodId, 'sm-pick-2');
    });
  });

  describe('5. Filter isActive untuk courierMaxDistanceM & gosendMaxDistanceM ([BUG-2B-07])', () => {
    it('mengabaikan internal_courier/external_courier nonaktif saat menentukan courierMaxDistanceM dan gosendMaxDistanceM', async () => {
      const inactiveInternal = buildShippingMethod({
        id: 'sm-int-off',
        code: 'kurir_lama',
        fulfillmentKind: 'internal_courier',
        maxDistanceM: 1000,
        sortOrder: 1,
        isActive: false,
      });
      const activeInternal = buildShippingMethod({
        id: 'sm-int-on',
        code: 'kurir_aktif',
        fulfillmentKind: 'internal_courier',
        maxDistanceM: 5000,
        sortOrder: 2,
        isActive: true,
      });
      const inactiveExternal = buildShippingMethod({
        id: 'sm-ext-off',
        code: 'gosend_lama',
        fulfillmentKind: 'external_courier',
        maxDistanceM: 2000,
        sortOrder: 3,
        isActive: false,
      });
      const activeExternal = buildShippingMethod({
        id: 'sm-ext-on',
        code: 'gosend_aktif',
        fulfillmentKind: 'external_courier',
        maxDistanceM: 12000,
        sortOrder: 4,
        isActive: true,
      });

      const { db } = createFakeDb({
        shippingMethods: [inactiveInternal, activeInternal, inactiveExternal, activeExternal],
      });
      const service = new PricingService(db);

      const quote = await service.calculateQuote(
        {
          orderType: 'delivery',
          latitude: CAFE_LOCATION.latitude,
          longitude: CAFE_LOCATION.longitude,
        },
        new Date('2026-12-01T05:00:00.000Z'),
        { strict: true },
      );

      assert.equal(quote.courierMaxDistanceM, 5000);
      assert.equal(quote.gosendMaxDistanceM, 12000);
    });
  });

  describe('6. Clamping calculateHaversineDistance ([BUG-2B-08])', () => {
    it('menghasilkan angka finite (tidak NaN) untuk koordinat antipodal', () => {
      const d1 = calculateHaversineDistance(0, 0, 0, 180);
      assert.equal(Number.isFinite(d1), true);
      assert.ok(d1 > 0);

      // Koordinat antipodal dengan nilai floating-point non-trivial
      const d2 = calculateHaversineDistance(12.3456789, 10.1111111, -12.3456789, -169.8888889);
      assert.equal(Number.isFinite(d2), true);
      assert.ok(d2 > 0);

      // Simulasi nilai antipodal eksak lain
      const d3 = calculateHaversineDistance(90, 0, -90, 0);
      assert.equal(Number.isFinite(d3), true);
      assert.ok(d3 > 0);
    });
  });

  describe('7. @Throttle, GoneException tanpa ZodValidationPipe, dead code removal, & audit log ([SEC-2B-04], [SEC-2B-02], [INS-2B-05])', () => {
    it('PublicPricingController dan PublicShippingMethodsController memiliki metadata @Throttle', () => {
      const reflector = new Reflector();
      const pubPricingKeys = Reflect.getMetadataKeys(PublicPricingController);
      const pubShippingKeys = Reflect.getMetadataKeys(PublicShippingMethodsController);
      const pubPricingThrottle = pubPricingKeys.find((k) => String(k).includes('THROTTLER'));
      const pubShippingThrottle = pubShippingKeys.find((k) => String(k).includes('THROTTLER'));

      assert.ok(
        pubPricingThrottle && reflector.get(pubPricingThrottle, PublicPricingController) !== undefined,
        'PublicPricingController harus memiliki dekorator @Throttle',
      );
      assert.ok(
        pubShippingThrottle &&
          reflector.get(pubShippingThrottle, PublicShippingMethodsController) !== undefined,
        'PublicShippingMethodsController harus memiliki dekorator @Throttle',
      );
    });

    it('AdminPricingController.createRule dan createZone langsung melempar GoneException (410) tanpa ZodValidationPipe', () => {
      const controller = new AdminPricingController({} as PricingService);

      assert.throws(() => (controller as any).createRule({}), GoneException);
      assert.throws(() => (controller as any).createZone({}), GoneException);

      const ruleArgsMeta = Reflect.getMetadata(
        ROUTE_ARGS_METADATA,
        AdminPricingController,
        'createRule',
      ) as Record<string, { pipes?: unknown[] }> | undefined;
      const zoneArgsMeta = Reflect.getMetadata(
        ROUTE_ARGS_METADATA,
        AdminPricingController,
        'createZone',
      ) as Record<string, { pipes?: unknown[] }> | undefined;

      const ruleHasPipes = Object.values(ruleArgsMeta ?? {}).some(
        (arg) => Array.isArray(arg?.pipes) && arg.pipes.length > 0,
      );
      const zoneHasPipes = Object.values(zoneArgsMeta ?? {}).some(
        (arg) => Array.isArray(arg?.pipes) && arg.pipes.length > 0,
      );

      assert.equal(
        ruleHasPipes,
        false,
        'createRule tidak boleh memiliki ZodValidationPipe yang memblokir payload kosong dengan 400 sebelum GoneException 410',
      );
      assert.equal(
        zoneHasPipes,
        false,
        'createZone tidak boleh memiliki ZodValidationPipe yang memblokir payload kosong dengan 400 sebelum GoneException 410',
      );
    });

    it('PricingService tidak lagi memiliki method mati createPricingRule / createDeliveryZone', () => {
      assert.equal(
        'createPricingRule' in PricingService.prototype,
        false,
        'PricingService.createPricingRule harus dihapus',
      );
      assert.equal(
        'createDeliveryZone' in PricingService.prototype,
        false,
        'PricingService.createDeliveryZone harus dihapus',
      );
    });

    it('AdminShippingMethodsController mencatat structured audit log berisi adminUserId dan role pada create, reorder, update, dan remove', async () => {
      const m1 = buildShippingMethod({ id: 'sm-1', code: 'k1', sortOrder: 1, isActive: true });
      const m2 = buildShippingMethod({ id: 'sm-2', code: 'k2', sortOrder: 2, isActive: true });
      const { db } = createFakeDb({ shippingMethods: [m1, m2] });
      const service = new ShippingMethodsService(db);
      const controller = new AdminShippingMethodsController(service);

      const logs: string[] = [];
      const origLog = Logger.prototype.log;
      Logger.prototype.log = function (message: any, ..._rest: any[]) {
        logs.push(typeof message === 'string' ? message : JSON.stringify(message));
      };

      const actor = {
        id: 'admin-audit-001',
        email: 'owner@sangray.id',
        role: 'owner',
        uiRole: 'admin',
      };

      try {
        await (controller as any).create(
          {
            code: 'k3',
            name: 'Kurir 3',
            fulfillmentKind: 'internal_courier',
            pricingMode: 'flat',
            pricingConfig: { flatFee: 4000 },
            isActive: true,
          },
          actor,
        );
        await (controller as any).reorder(
          {
            items: [
              { id: 'sm-1', sortOrder: 2 },
              { id: 'sm-2', sortOrder: 1 },
            ],
          },
          actor,
        );
        await (controller as any).update('sm-1', { name: 'Kurir 1 Baru' }, actor);
        await (controller as any).remove('sm-2', actor);
      } finally {
        Logger.prototype.log = origLog;
      }

      assert.ok(
        logs.length >= 4,
        `Diharapkan minimal 4 audit log untuk create/reorder/update/remove, aktual: ${logs.length}`,
      );
      for (const entry of logs) {
        assert.ok(
          entry.includes('admin-audit-001') && entry.includes('owner'),
          `Audit log harus memuat adminUserId dan role, aktual: ${entry}`,
        );
      }
    });
  });
});
