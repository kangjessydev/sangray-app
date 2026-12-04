import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ConflictException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  categories,
  orderItems,
  orders,
  poBatches,
  productAddonGroups,
  productAddonOptions,
  products,
  productVariants,
  promotions,
} from '../../database/schema';
import { ROLES_METADATA_KEY } from '../auth/auth.module';
import { PreorderController } from './preorder.controller';
import { createPoBatchSchema, updatePoBatchSchema } from './preorder.dto';
import { PreorderService } from './preorder.service';

interface FakePreorderDbInitial {
  poBatches?: Array<Record<string, any>>;
  products?: Array<Record<string, any>>;
  categories?: Array<Record<string, any>>;
  productVariants?: Array<Record<string, any>>;
  productAddonGroups?: Array<Record<string, any>>;
  productAddonOptions?: Array<Record<string, any>>;
  bookedCount?: number;
  orderCount?: number;
  promoCount?: number;
  productCount?: number;
  forceEmptyUpdateReturning?: boolean;
}

function createFakePreorderDb(initial: FakePreorderDbInitial = {}) {
  const state = {
    poBatches: (initial.poBatches ?? []).map((r) => ({ ...r })),
    products: (initial.products ?? []).map((r) => ({ ...r })),
    categories: (initial.categories ?? []).map((r) => ({ ...r })),
    productVariants: (initial.productVariants ?? []).map((r) => ({ ...r })),
    productAddonGroups: (initial.productAddonGroups ?? []).map((r) => ({ ...r })),
    productAddonOptions: (initial.productAddonOptions ?? []).map((r) => ({ ...r })),
    bookedCount: initial.bookedCount ?? 0,
    orderCount: initial.orderCount ?? 0,
    promoCount: initial.promoCount ?? 0,
    productCount:
      initial.productCount !== undefined
        ? initial.productCount
        : (initial.products ?? []).length,
    forceEmptyUpdateReturning: initial.forceEmptyUpdateReturning ?? false,
  };

  const telemetry = {
    transactionCount: 0,
    forCalls: [] as Array<{ table: string; mode: string; inTx: boolean }>,
    productUnlinkUpdateCalls: 0,
  };

  function getTableKey(table: unknown): string {
    if (table === poBatches) return 'poBatches';
    if (table === products) return 'products';
    if (table === categories) return 'categories';
    if (table === productVariants) return 'productVariants';
    if (table === productAddonGroups) return 'productAddonGroups';
    if (table === productAddonOptions) return 'productAddonOptions';
    if (table === orders) return 'orders';
    if (table === orderItems) return 'orderItems';
    if (table === promotions) return 'promotions';
    return 'unknown';
  }

  function makeExecutor(inTx: boolean) {
    const executor: any = {
      select: (projection?: Record<string, any>) => ({
        from: (table: unknown) => {
          const tableKey = getTableKey(table);
          let limitCount: number | null = null;

          const run = async () => {
            if (projection) {
              if ('bookedCount' in projection) {
                return [{ bookedCount: state.bookedCount }];
              }
              if ('orderCount' in projection) {
                return [{ orderCount: state.orderCount }];
              }
              if ('promoCount' in projection) {
                return [{ promoCount: state.promoCount }];
              }
              if ('productCount' in projection) {
                return [{ productCount: state.productCount }];
              }
              if ('count' in projection) {
                if (tableKey === 'orders') return [{ count: state.orderCount }];
                if (tableKey === 'promotions') return [{ count: state.promoCount }];
                if (tableKey === 'products') return [{ count: state.productCount }];
                return [{ count: 0 }];
              }
            }

            let rows: Array<Record<string, any>> = [];
            if (tableKey === 'poBatches') rows = state.poBatches.map((r) => ({ ...r }));
            else if (tableKey === 'products') {
              rows = state.products.map((p) => {
                const cat = state.categories.find((c) => c.id === p.categoryId);
                return { ...p, categoryName: cat?.name ?? p.categoryName ?? null };
              });
            } else if (tableKey === 'productVariants') {
              rows = state.productVariants.map((r) => ({ ...r }));
            } else if (tableKey === 'productAddonGroups') {
              rows = state.productAddonGroups.map((r) => ({ ...r }));
            } else if (tableKey === 'productAddonOptions') {
              rows = state.productAddonOptions.map((r) => ({ ...r }));
            }

            if (limitCount !== null) {
              rows = rows.slice(0, limitCount);
            }
            return rows;
          };

          const builder: any = {
            where: () => builder,
            innerJoin: () => builder,
            leftJoin: () => builder,
            orderBy: () => builder,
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
            if (tableKey === 'poBatches') {
              const now = new Date();
              const created = {
                id: '11111111-1111-4111-8111-111111111111',
                ...vals,
                createdAt: now,
                updatedAt: now,
              };
              state.poBatches.push(created);
              return [{ ...created }];
            }
            return [];
          },
        }),
      }),

      update: (table: unknown) => ({
        set: (patch: Record<string, any>) => ({
          where: () => {
            const tableKey = getTableKey(table);
            const execUpdate = async () => {
              if (tableKey === 'products' && patch.poBatchId === null) {
                telemetry.productUnlinkUpdateCalls += 1;
              }
              if (tableKey === 'poBatches') {
                if (state.forceEmptyUpdateReturning) return [];
                if (state.poBatches.length === 0) return [];
                Object.assign(state.poBatches[0], patch);
                return [{ ...state.poBatches[0] }];
              }
              return [];
            };
            return {
              returning: execUpdate,
              then: (resolve: (v: any) => any, reject?: (e: any) => any) =>
                execUpdate().then(resolve, reject),
            };
          },
        }),
      }),

      delete: (table: unknown) => ({
        where: () => ({
          returning: async () => {
            const tableKey = getTableKey(table);
            if (tableKey === 'poBatches') {
              const deleted = state.poBatches.splice(0, 1);
              return deleted;
            }
            return [];
          },
        }),
      }),

      transaction: async (cb: (tx: any) => Promise<any>) => {
        telemetry.transactionCount += 1;
        return cb(makeExecutor(true));
      },
    };
    return executor;
  }

  return { db: makeExecutor(false), state, telemetry };
}

function buildPoBatch(overrides: Record<string, any> = {}) {
  const now = new Date('2026-12-01T10:00:00.000Z');
  return {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Batch PO Natal',
    description: 'Spesial akhir tahun',
    orderOpensAt: new Date('2026-12-01T01:00:00.000Z'),
    orderClosesAt: new Date('2026-12-15T11:00:00.000Z'),
    deliveryDate: '2026-12-16',
    deliveryNotes: 'Dikirim pagi',
    maxQuota: 50,
    isActive: true,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('Batch 2C-1 Adversarial & Hardening — Preorder Module', () => {
  describe('1. DTO Validation: WIB offset, int4 bounds, & non-empty update ([BUG-2C-02], [SEC-2C-03], [BUG-2C-06])', () => {
    it('createPoBatchSchema dan updatePoBatchSchema menerima timestamp ISO-8601 dengan offset WIB +07:00', () => {
      const createRes = createPoBatchSchema.safeParse({
        name: 'Batch PO WIB',
        orderOpensAt: '2026-12-10T09:00:00+07:00',
        orderClosesAt: '2026-12-12T18:00:00+07:00',
        deliveryDate: '2026-12-13',
        maxQuota: 50,
      });
      assert.equal(
        createRes.success,
        true,
        `createPoBatchSchema wajib menerima offset +07:00: ${createRes.success ? '' : createRes.error.message}`,
      );

      const updateRes = updatePoBatchSchema.safeParse({
        orderOpensAt: '2026-12-10T09:00:00+07:00',
        orderClosesAt: '2026-12-12T18:00:00+07:00',
      });
      assert.equal(
        updateRes.success,
        true,
        `updatePoBatchSchema wajib menerima offset +07:00: ${updateRes.success ? '' : updateRes.error.message}`,
      );
    });

    it('createPoBatchSchema dan updatePoBatchSchema menolak maxQuota > 100_000 (int4 overflow) dan menerima batas 1 & 100_000', () => {
      const base = {
        name: 'Batch PO Quota',
        orderOpensAt: '2026-12-10T09:00:00Z',
        orderClosesAt: '2026-12-12T18:00:00Z',
        deliveryDate: '2026-12-13',
      };

      for (const badQuota of [100_001, 3_000_000_000]) {
        assert.equal(
          createPoBatchSchema.safeParse({ ...base, maxQuota: badQuota }).success,
          false,
          `createPoBatchSchema harus menolak maxQuota=${badQuota}`,
        );
        assert.equal(
          updatePoBatchSchema.safeParse({ maxQuota: badQuota }).success,
          false,
          `updatePoBatchSchema harus menolak maxQuota=${badQuota}`,
        );
      }

      for (const validQuota of [1, 100_000]) {
        assert.equal(
          createPoBatchSchema.safeParse({ ...base, maxQuota: validQuota }).success,
          true,
          `createPoBatchSchema harus menerima maxQuota=${validQuota}`,
        );
        assert.equal(
          updatePoBatchSchema.safeParse({ maxQuota: validQuota }).success,
          true,
          `updatePoBatchSchema harus menerima maxQuota=${validQuota}`,
        );
      }
    });

    it('updatePoBatchSchema menolak payload kosong {}', () => {
      const res = updatePoBatchSchema.safeParse({});
      assert.equal(res.success, false, 'updatePoBatchSchema wajib menolak payload kosong {}');
    });
  });

  describe('2. PreorderService.updateBatch transaction + FOR UPDATE + quota guard ([BUG-2C-01])', () => {
    it('berjalan di dalam db.transaction dengan .for("update"), menolak maxQuota < bookedCount (ConflictException 409), menerima >= bookedCount, dan melempar NotFoundException jika returning kosong', async () => {
      const batch = buildPoBatch({ maxQuota: 50 });
      const { db, telemetry } = createFakePreorderDb({
        poBatches: [batch],
        bookedCount: 30,
      });
      const service = new PreorderService(db);

      // maxQuota (10) < bookedCount (30) -> ConflictException (409)
      await assert.rejects(
        () => service.updateBatch(batch.id, { maxQuota: 10 }),
        (err: unknown) => err instanceof ConflictException,
        'updateBatch harus melempar ConflictException saat maxQuota < bookedCount',
      );
      assert.ok(
        telemetry.transactionCount >= 1,
        'updateBatch wajib berjalan di dalam db.transaction',
      );
      assert.ok(
        telemetry.forCalls.some((c) => c.table === 'poBatches' && c.mode === 'update' && c.inTx),
        'updateBatch wajib memanggil .for("update") pada poBatches di dalam transaksi',
      );

      // maxQuota (30) >= bookedCount (30) -> berhasil
      const okUpdated = await service.updateBatch(batch.id, { maxQuota: 30 });
      assert.equal(okUpdated.maxQuota, 30);

      // returning() kosong (terhapus konkuren) -> NotFoundException (bukan undefined)
      const { db: raceDb } = createFakePreorderDb({
        poBatches: [buildPoBatch({ maxQuota: 50 })],
        bookedCount: 0,
        forceEmptyUpdateReturning: true,
      });
      const raceService = new PreorderService(raceDb);
      await assert.rejects(
        () => raceService.updateBatch(batch.id, { name: 'Batch Baru' }),
        (err: unknown) => err instanceof NotFoundException,
        'updateBatch wajib melempar NotFoundException bila tx.update().returning() kosong',
      );
    });
  });

  describe('3. PreorderService.deleteBatch productCount guard ([BUG-2C-03])', () => {
    it('melempar ConflictException (409) saat productCount > 0 dan TIDAK memutus poBatchId menjadi null', async () => {
      const batch = buildPoBatch();
      const { db, telemetry } = createFakePreorderDb({
        poBatches: [batch],
        orderCount: 0,
        promoCount: 0,
        productCount: 2,
      });
      const service = new PreorderService(db);

      await assert.rejects(
        () => service.deleteBatch(batch.id),
        (err: unknown) => err instanceof ConflictException,
        'deleteBatch wajib melempar ConflictException saat masih ada produk tertaut poBatchId',
      );
      assert.equal(
        telemetry.productUnlinkUpdateCalls,
        0,
        'deleteBatch dilarang memutus poBatchId menjadi null secara diam-diam',
      );
    });

    it('menghapus bersih dan mengembalikan { deleted: true, batch } saat orderCount === 0 && promoCount === 0 && productCount === 0', async () => {
      const batch = buildPoBatch();
      const { db } = createFakePreorderDb({
        poBatches: [batch],
        orderCount: 0,
        promoCount: 0,
        productCount: 0,
      });
      const service = new PreorderService(db);

      const res = await service.deleteBatch(batch.id);
      assert.equal(res.deleted, true);
      assert.equal(res.batch.id, batch.id);
    });
  });

  describe('4. PreorderService.getActiveBatch konsistensi shape & redaksi publik ([SEC-2C-04], [INS-2C-07])', () => {
    it('mengembalikan { batch: null, isOpen: false, remainingQuota: null, products: [] } saat tidak ada batch aktif (bukan null mentah)', async () => {
      const { db } = createFakePreorderDb({ poBatches: [] });
      const service = new PreorderService(db);

      const res = await service.getActiveBatch();
      assert.deepEqual(res, {
        batch: null,
        isOpen: false,
        remainingQuota: null,
        products: [],
      });
    });

    it('menyaring bookedCount, createdAt, updatedAt, dan field asing (__internalSecret) dari respons publik getActiveBatch', async () => {
      const batch = buildPoBatch({ __internalSecret: 'leak-batch' });
      const product = {
        id: 'prod-1',
        name: 'Croissant PO',
        slug: 'croissant-po',
        description: 'Butter croissant',
        imagePath: '/img/croissant.jpg',
        price: 35000n,
        originalPrice: 40000n,
        isAvailable: true,
        isActive: true,
        isPreorder: true,
        poBatchId: batch.id,
        preorderLeadDays: 2,
        preorderNote: 'PO 2 hari',
        categoryId: 'cat-1',
        categoryName: 'Pastry',
        createdAt: new Date(),
        updatedAt: new Date(),
        __internalSecret: 'leak-prod',
      };
      const variant = {
        id: 'var-1',
        productId: 'prod-1',
        name: 'Regular',
        priceAdjustment: 0n,
        isAvailable: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        __internalSecret: 'leak-var',
      };
      const addonGroup = {
        id: 'grp-1',
        productId: 'prod-1',
        name: 'Topping',
        isRequired: false,
        minSelect: 0,
        maxSelect: 2,
        sortOrder: 1,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        __internalSecret: 'leak-grp',
      };
      const addonOption = {
        id: 'opt-1',
        groupId: 'grp-1',
        name: 'Almond',
        price: 5000n,
        isAvailable: true,
        sortOrder: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
        __internalSecret: 'leak-opt',
      };

      const { db } = createFakePreorderDb({
        poBatches: [batch],
        products: [product],
        productVariants: [variant],
        productAddonGroups: [addonGroup],
        productAddonOptions: [addonOption],
        bookedCount: 12,
      });
      const service = new PreorderService(db);

      const res = (await service.getActiveBatch()) as Record<string, any>;
      assert.ok(res && res.batch, 'batch aktif harus dikembalikan');

      assert.equal('bookedCount' in res, false, 'top-level bookedCount tidak boleh bocor ke publik');
      assert.equal('bookedCount' in res.batch, false, 'batch.bookedCount tidak boleh bocor ke publik');
      assert.equal('createdAt' in res.batch, false, 'batch.createdAt tidak boleh bocor ke publik');
      assert.equal('updatedAt' in res.batch, false, 'batch.updatedAt tidak boleh bocor ke publik');
      assert.equal('__internalSecret' in res.batch, false, 'field asing batch tidak boleh bocor');

      assert.equal(res.products.length, 1);
      const p = res.products[0];
      assert.equal('createdAt' in p, false);
      assert.equal('updatedAt' in p, false);
      assert.equal('__internalSecret' in p, false);

      const v = p.variants[0];
      assert.equal('createdAt' in v, false, 'variant.createdAt tidak boleh bocor');
      assert.equal('updatedAt' in v, false, 'variant.updatedAt tidak boleh bocor');
      assert.equal('__internalSecret' in v, false, 'variant field asing tidak boleh bocor');

      const g = p.addonGroups[0];
      assert.equal('createdAt' in g, false, 'addonGroup.createdAt tidak boleh bocor');
      assert.equal('updatedAt' in g, false, 'addonGroup.updatedAt tidak boleh bocor');
      assert.equal('__internalSecret' in g, false, 'addonGroup field asing tidak boleh bocor');

      const o = g.options[0];
      assert.equal('createdAt' in o, false, 'addonOption.createdAt tidak boleh bocor');
      assert.equal('updatedAt' in o, false, 'addonOption.updatedAt tidak boleh bocor');
      assert.equal('__internalSecret' in o, false, 'addonOption field asing tidak boleh bocor');
    });
  });

  describe('5. PreorderController RBAC @Roles, @Throttle, & Audit Log ([SEC-2C-01], [SEC-2C-02], [SEC-2C-05])', () => {
    it('seluruh endpoint admin preorder hanya mengizinkan role owner (2-role architecture)', () => {
      const reflector = new Reflector();

      for (const method of ['listBatches', 'createBatch', 'updateBatch', 'deleteBatch'] as const) {
        const roles = reflector.get<string[]>(
          ROLES_METADATA_KEY,
          PreorderController.prototype[method],
        );
        assert.ok(Array.isArray(roles), `${method} harus memiliki metadata @Roles`);
        assert.deepEqual(
          roles,
          ['owner'],
          `${method} harus membatasi akses hanya ke owner`,
        );
      }
    });

    it('getActiveBatch memiliki metadata @Throttle', () => {
      const reflector = new Reflector();
      const handler = PreorderController.prototype.getActiveBatch;
      const keys = Reflect.getMetadataKeys(handler);
      const classKeys = Reflect.getMetadataKeys(PreorderController);
      const hasHandlerThrottle = keys.some(
        (k) => String(k).includes('THROTTLER') && reflector.get(k, handler) !== undefined,
      );
      const hasClassThrottle = classKeys.some(
        (k) => String(k).includes('THROTTLER') && reflector.get(k, PreorderController) !== undefined,
      );

      assert.ok(
        hasHandlerThrottle || hasClassThrottle,
        'getActiveBatch harus dilindungi dekorator @Throttle',
      );
    });

    it('createBatch, updateBatch, dan deleteBatch mencatat structured audit log berisi adminUserId dan role', async () => {
      const batch = buildPoBatch({ maxQuota: 50 });
      const { db } = createFakePreorderDb({
        poBatches: [batch],
        bookedCount: 0,
        orderCount: 0,
        promoCount: 0,
        productCount: 0,
      });
      const service = new PreorderService(db);
      const controller = new PreorderController(service);

      const logs: string[] = [];
      const origLog = Logger.prototype.log;
      Logger.prototype.log = function (message: any, ..._rest: any[]) {
        logs.push(typeof message === 'string' ? message : JSON.stringify(message));
      };

      const actor = {
        id: 'admin-po-001',
        email: 'owner@sangray.id',
        role: 'owner',
        uiRole: 'admin',
      };

      try {
        await (controller as any).createBatch(
          {
            name: 'Batch Audit',
            orderOpensAt: '2026-12-10T09:00:00+07:00',
            orderClosesAt: '2026-12-12T18:00:00+07:00',
            deliveryDate: '2026-12-13',
            maxQuota: 20,
            isActive: true,
          },
          actor,
        );
        await (controller as any).updateBatch(batch.id, { name: 'Batch Audit Edit' }, actor);
        await (controller as any).deleteBatch(batch.id, actor);
      } finally {
        Logger.prototype.log = origLog;
      }

      assert.ok(
        logs.length >= 3,
        `Diharapkan minimal 3 audit log untuk createBatch/updateBatch/deleteBatch, aktual: ${logs.length}`,
      );
      for (const entry of logs) {
        assert.ok(
          entry.includes('admin-po-001') && entry.includes('owner'),
          `Audit log harus memuat adminUserId dan role, aktual: ${entry}`,
        );
      }
    });
  });
});
