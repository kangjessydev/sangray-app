import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, ConflictException, Logger } from '@nestjs/common';
import { ROLES_METADATA_KEY } from '../auth/auth.module';
import {
  categories,
  orderItems,
  poBatches,
  productAddonGroups,
  productAddonOptions,
  products,
  productVariants,
} from '../../database/schema';
import {
  AdminCatalogController,
  CatalogService,
  PublicCatalogController,
} from './catalog.module';
import { CatalogRepository } from './catalog.repository';
import type {
  AtomicUpdateProductDto,
  CatalogQueryDto,
  CreateProductDto,
  UpdateProductDto,
} from './catalog.dto';

const UUID_CAT = '11111111-1111-4111-8111-111111111111';
const UUID_PROD = '22222222-2222-4222-8222-222222222222';
const UUID_VAR_1 = '33333333-3333-4333-8333-333333333333';
const UUID_VAR_2 = '44444444-4444-4444-8444-444444444444';
const UUID_GRP = '55555555-5555-4555-8555-555555555555';
const UUID_OPT = '66666666-6666-4666-8666-666666666666';
const UUID_BATCH = '77777777-7777-4777-8777-777777777777';

interface MockDbState {
  categories: Array<Record<string, any>>;
  products: Array<Record<string, any>>;
  productVariants: Array<Record<string, any>>;
  productAddonGroups: Array<Record<string, any>>;
  productAddonOptions: Array<Record<string, any>>;
  poBatches: Array<Record<string, any>>;
  orderItems: Array<Record<string, any>>;
  orderItemRefCount?: number;
  categoryProductCount?: number;
  addonOptionCount?: number;
}

interface RecordedCalls {
  transactions: number;
  forUpdateLocks: Array<{ table: unknown; mode: string }>;
  deletes: Array<{ table: unknown }>;
  updates: Array<{ table: unknown; payload: Record<string, any> }>;
  inserts: Array<{ table: unknown; payload: unknown }>;
}

function createMockDrizzleDb(initial: Partial<MockDbState> = {}) {
  const state: MockDbState = {
    categories: initial.categories ?? [],
    products: initial.products ?? [],
    productVariants: initial.productVariants ?? [],
    productAddonGroups: initial.productAddonGroups ?? [],
    productAddonOptions: initial.productAddonOptions ?? [],
    poBatches: initial.poBatches ?? [],
    orderItems: initial.orderItems ?? [],
    orderItemRefCount: initial.orderItemRefCount,
    categoryProductCount: initial.categoryProductCount,
    addonOptionCount: initial.addonOptionCount,
  };

  const calls: RecordedCalls = {
    transactions: 0,
    forUpdateLocks: [],
    deletes: [],
    updates: [],
    inserts: [],
  };

  function getRowsForTable(table: unknown): Array<Record<string, any>> {
    if (table === categories) return state.categories;
    if (table === products) return state.products;
    if (table === productVariants) return state.productVariants;
    if (table === productAddonGroups) return state.productAddonGroups;
    if (table === productAddonOptions) return state.productAddonOptions;
    if (table === poBatches) return state.poBatches;
    if (table === orderItems) return state.orderItems;
    return [];
  }

  function makeExecutor() {
    const exec: any = {
      select(projection?: Record<string, any>) {
        let fromTable: unknown = null;
        const chain: any = {
          from(table: unknown) {
            fromTable = table;
            return chain;
          },
          leftJoin() {
            return chain;
          },
          where() {
            return chain;
          },
          orderBy() {
            return chain;
          },
          limit() {
            return chain;
          },
          offset() {
            return chain;
          },
          for(mode: string) {
            calls.forUpdateLocks.push({ table: fromTable, mode });
            return chain;
          },
          then(resolve: (val: any) => any, reject?: (err: any) => any) {
            try {
              const rows = getRowsForTable(fromTable);
              if (projection && typeof projection === 'object') {
                if ('refCount' in projection) {
                  const count =
                    state.orderItemRefCount !== undefined
                      ? state.orderItemRefCount
                      : state.orderItems.length;
                  return Promise.resolve([{ refCount: count }]).then(resolve, reject);
                }
                if ('productCount' in projection) {
                  const count =
                    state.categoryProductCount !== undefined
                      ? state.categoryProductCount
                      : state.products.length;
                  return Promise.resolve([{ productCount: count }]).then(resolve, reject);
                }
                if ('count' in projection) {
                  const count =
                    state.addonOptionCount !== undefined
                      ? state.addonOptionCount
                      : state.productAddonOptions.length;
                  return Promise.resolve([{ count }]).then(resolve, reject);
                }
                if ('total' in projection) {
                  return Promise.resolve([{ total: rows.length }]).then(resolve, reject);
                }
                if ('product' in projection) {
                  const mapped = rows.map((p) => {
                    const entry: Record<string, any> = { product: p };
                    if ('category' in projection) {
                      const cat = state.categories.find((c) => c.id === p.categoryId) ?? null;
                      entry.category = cat
                        ? { id: cat.id, name: cat.name, slug: cat.slug }
                        : null;
                    }
                    return entry;
                  });
                  return Promise.resolve(mapped).then(resolve, reject);
                }
                // Partial column select (e.g. orderItems.variantId or products.id)
                const projected = rows.map((r) => {
                  const obj: Record<string, any> = {};
                  for (const k of Object.keys(projection)) {
                    obj[k] = r[k];
                  }
                  return obj;
                });
                return Promise.resolve(projected).then(resolve, reject);
              }
              return Promise.resolve([...rows]).then(resolve, reject);
            } catch (err) {
              return reject ? Promise.resolve().then(() => reject(err)) : Promise.reject(err);
            }
          },
        };
        return chain;
      },

      insert(table: unknown) {
        return {
          values(payload: unknown) {
            calls.inserts.push({ table, payload });
            const arr = Array.isArray(payload) ? payload : [payload];
            const inserted = arr.map((item, idx) => ({
              id: (item as any).id ?? `00000000-0000-4000-8000-00000000000${idx + 1}`,
              ...(item as Record<string, any>),
            }));
            const chain: any = {
              returning() {
                return Promise.resolve(inserted);
              },
              then(resolve: (val: any) => any, reject?: (err: any) => any) {
                return Promise.resolve(inserted).then(resolve, reject);
              },
            };
            return chain;
          },
        };
      },

      update(table: unknown) {
        return {
          set(payload: Record<string, any>) {
            calls.updates.push({ table, payload });
            const rows = getRowsForTable(table);
            const updatedRow = rows[0] ? { ...rows[0], ...payload } : { id: UUID_PROD, ...payload };
            const chain: any = {
              where() {
                return chain;
              },
              returning() {
                return Promise.resolve([updatedRow]);
              },
              then(resolve: (val: any) => any, reject?: (err: any) => any) {
                return Promise.resolve([updatedRow]).then(resolve, reject);
              },
            };
            return chain;
          },
        };
      },

      delete(table: unknown) {
        return {
          where() {
            calls.deletes.push({ table });
            const rows = getRowsForTable(table);
            const deletedRow = rows[0] ?? { id: UUID_VAR_1, productId: UUID_PROD };
            const chain: any = {
              returning() {
                return Promise.resolve([deletedRow]);
              },
              then(resolve: (val: any) => any, reject?: (err: any) => any) {
                return Promise.resolve([deletedRow]).then(resolve, reject);
              },
            };
            return chain;
          },
        };
      },

      execute() {
        return Promise.resolve([]);
      },

      async transaction<T>(cb: (tx: any) => Promise<T>): Promise<T> {
        calls.transactions += 1;
        return cb(exec);
      },
    };
    return exec;
  }

  return { db: makeExecutor(), calls, state };
}

function makeProductRow(overrides: Record<string, any> = {}) {
  const now = new Date('2026-12-01T00:00:00Z');
  return {
    id: UUID_PROD,
    categoryId: UUID_CAT,
    name: 'Kopi Sangray Signature',
    slug: 'kopi-sangray-signature',
    description: 'Kopi tubruk sangrai',
    price: 25000n,
    originalPrice: null,
    imageUrl: null,
    badge: null,
    isAvailable: true,
    isPreorder: false,
    poBatchId: null,
    sortOrder: 0,
    isActive: true,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('Catalog Service & Repository Hardening — Batch 3B-2 (Adversarial Tests)', () => {
  describe('1. [SEC-3B-01] RBAC 2 Role (@Roles("owner"))', () => {
    it('AdminCatalogController hanya mengizinkan role owner (bukan manager/staff)', () => {
      const classRoles = Reflect.getMetadata(ROLES_METADATA_KEY, AdminCatalogController);
      assert.deepEqual(
        classRoles,
        ['owner'],
        'AdminCatalogController harus dibatasi hanya untuk @Roles("owner")',
      );
    });
  });

  describe('2. [SEC-3B-03] @Throttle Publik pada PublicCatalogController', () => {
    it('PublicCatalogController memiliki metadata throttler (limit=60, ttl=60000)', () => {
      const limit = Reflect.getMetadata('THROTTLER:LIMITdefault', PublicCatalogController);
      const ttl = Reflect.getMetadata('THROTTLER:TTLdefault', PublicCatalogController);

      assert.equal(limit, 60, 'PublicCatalogController harus memiliki @Throttle limit 60');
      assert.equal(ttl, 60000, 'PublicCatalogController harus memiliki @Throttle ttl 60000');
    });
  });

  describe('3. [SEC-3B-02] Structured [AUDIT] Logging pada AdminCatalogController', () => {
    it('mencetak log [AUDIT] dengan adminUserId dan role pada mutasi admin', async () => {
      const logged: string[] = [];
      const origLog = Logger.prototype.log;
      Logger.prototype.log = function (message: unknown) {
        logged.push(String(message));
      };

      try {
        const fakeService = {
          createCategory: async () => ({ id: UUID_CAT }),
          updateProduct: async () => ({ id: UUID_PROD }),
          deleteProduct: async () => ({ deleted: true, id: UUID_PROD }),
          deleteVariant: async () => ({ deleted: true, id: UUID_VAR_1 }),
        } as unknown as CatalogService;

        const controller = new AdminCatalogController(fakeService);
        const req = { adminUser: { id: 'owner-1', role: 'owner' } };

        await (controller as any).createCategory(
          { name: 'Kopi', slug: 'kopi', sortOrder: 0, isActive: true },
          req,
        );
        await (controller as any).updateProduct({ id: UUID_PROD }, { name: 'Kopi Baru' }, req);
        await (controller as any).deleteProduct({ id: UUID_PROD }, req);
        await (controller as any).deleteVariant({ id: UUID_VAR_1 }, req);

        const auditLogs = logged.filter((msg) => msg.includes('[AUDIT]'));
        assert.equal(
          auditLogs.length,
          4,
          'Setiap mutasi (createCategory, updateProduct, deleteProduct, deleteVariant) harus mencetak log [AUDIT]',
        );
        for (const msg of auditLogs) {
          assert.ok(
            msg.includes('adminUserId=owner-1') && msg.includes('role=owner'),
            `Log [AUDIT] harus memuat adminUserId=owner-1 dan role=owner. Diterima: ${msg}`,
          );
        }
      } finally {
        Logger.prototype.log = origLog;
      }
    });
  });

  describe('4. [BUG-3B-01] Guard Hapus Varian Terpakai Order (409 Conflict)', () => {
    it('CatalogRepository.deleteVariant melempar ConflictException (409) bila order_items masih mereferensikan variantId', async () => {
      const { db, calls } = createMockDrizzleDb({
        productVariants: [
          { id: UUID_VAR_1, productId: UUID_PROD, name: 'Regular', priceAdjustment: 0n },
        ],
        orderItemRefCount: 2,
      });
      const repo = new CatalogRepository(db as any);

      await assert.rejects(
        () => repo.deleteVariant(UUID_VAR_1),
        ConflictException,
        'deleteVariant harus melempar ConflictException (409) jika order_items masih memakai varian',
      );

      const deletedVariantTable = calls.deletes.some((d) => d.table === productVariants);
      assert.equal(
        deletedVariantTable,
        false,
        'deleteVariant TIDAK boleh mengeksekusi DELETE pada productVariants saat masih direferensikan order_items',
      );
    });

    it('CatalogRepository.atomicUpdateProduct melempar ConflictException (409) bila varian yang dibuang masih direferensikan order_items', async () => {
      const { db, calls } = createMockDrizzleDb({
        products: [makeProductRow()],
        productVariants: [
          {
            id: UUID_VAR_1,
            productId: UUID_PROD,
            name: 'Regular',
            priceAdjustment: 0n,
            isAvailable: true,
          },
          {
            id: UUID_VAR_2,
            productId: UUID_PROD,
            name: 'Large',
            priceAdjustment: 5000n,
            isAvailable: true,
          },
        ],
        orderItems: [{ variantId: UUID_VAR_2 }],
        orderItemRefCount: 1,
      });
      const repo = new CatalogRepository(db as any);

      const dto: AtomicUpdateProductDto = {
        variants: [
          {
            id: UUID_VAR_1,
            name: 'Regular',
            priceAdjustment: 0n,
            isAvailable: true,
          },
        ],
      };

      await assert.rejects(
        () => repo.atomicUpdateProduct(UUID_PROD, dto),
        ConflictException,
        'atomicUpdateProduct harus melempar ConflictException (409) jika varian yang dibuang masih direferensikan order_items',
      );

      const deletedVariantTable = calls.deletes.some((d) => d.table === productVariants);
      assert.equal(
        deletedVariantTable,
        false,
        'atomicUpdateProduct TIDAK boleh menghapus productVariants yang masih direferensikan order_items',
      );
    });
  });

  describe('5. [BUG-3B-02] Row Lock .for("update") pada Hapus & Atomic Update', () => {
    it('deleteCategory, deleteOrArchiveProduct, deleteAddonOption, dan atomicUpdateProduct memanggil .for("update") di dalam db.transaction', async () => {
      // 1. deleteCategory
      {
        const { db, calls } = createMockDrizzleDb({
          categories: [{ id: UUID_CAT, name: 'Kopi', slug: 'kopi' }],
          categoryProductCount: 0,
        });
        const repo = new CatalogRepository(db as any);
        await repo.deleteCategory(UUID_CAT);
        assert.ok(calls.transactions >= 1, 'deleteCategory harus memakai db.transaction');
        assert.ok(
          calls.forUpdateLocks.some((l) => l.table === categories && l.mode === 'update'),
          'deleteCategory harus memanggil .for("update") pada categories',
        );
      }

      // 2. deleteOrArchiveProduct
      {
        const { db, calls } = createMockDrizzleDb({
          products: [makeProductRow()],
          orderItemRefCount: 0,
        });
        const repo = new CatalogRepository(db as any);
        await repo.deleteOrArchiveProduct(UUID_PROD);
        assert.ok(calls.transactions >= 1, 'deleteOrArchiveProduct harus memakai db.transaction');
        assert.ok(
          calls.forUpdateLocks.some((l) => l.table === products && l.mode === 'update'),
          'deleteOrArchiveProduct harus memanggil .for("update") pada products',
        );
      }

      // 3. deleteAddonOption
      {
        const { db, calls } = createMockDrizzleDb({
          productAddonOptions: [{ id: UUID_OPT, groupId: UUID_GRP, name: 'Gula Aren' }],
          productAddonGroups: [{ id: UUID_GRP, name: 'Topping', minSelections: 0 }],
        });
        const repo = new CatalogRepository(db as any);
        await repo.deleteAddonOption(UUID_OPT);
        assert.ok(calls.transactions >= 1, 'deleteAddonOption harus memakai db.transaction');
        assert.ok(
          calls.forUpdateLocks.some(
            (l) => l.table === productAddonOptions && l.mode === 'update',
          ),
          'deleteAddonOption harus memanggil .for("update") pada productAddonOptions',
        );
      }

      // 4. atomicUpdateProduct
      {
        const { db, calls } = createMockDrizzleDb({
          products: [makeProductRow()],
          productVariants: [],
          productAddonGroups: [],
        });
        const repo = new CatalogRepository(db as any);
        await repo.atomicUpdateProduct(UUID_PROD, { name: 'Updated' });
        assert.ok(calls.transactions >= 1, 'atomicUpdateProduct harus memakai db.transaction');
        assert.ok(
          calls.forUpdateLocks.some((l) => l.table === products && l.mode === 'update'),
          'atomicUpdateProduct harus memanggil .for("update") pada products',
        );
      }
    });
  });

  describe('6. [BUG-3B-03] Transactional TOCTOU Validation di CatalogRepository', () => {
    it('updateProduct berjalan di dalam db.transaction dengan .for("update") dan menolak harga efektif varian < 0', async () => {
      const { db, calls } = createMockDrizzleDb({
        products: [makeProductRow({ price: 25000n })],
        productVariants: [
          {
            id: UUID_VAR_1,
            productId: UUID_PROD,
            name: 'Small',
            priceAdjustment: -10000n,
          },
        ],
      });
      const repo = new CatalogRepository(db as any);

      await assert.rejects(
        () => repo.updateProduct(UUID_PROD, { price: 5000n } as UpdateProductDto),
        BadRequestException,
        'updateProduct harus menolak harga produk baru yang membuat harga efektif varian < 0',
      );
      assert.ok(calls.transactions >= 1, 'updateProduct harus berjalan di dalam db.transaction');
      assert.ok(
        calls.forUpdateLocks.some((l) => l.table === products && l.mode === 'update'),
        'updateProduct harus mengunci baris products dengan .for("update")',
      );
    });

    it('createVariant berjalan di dalam db.transaction dengan .for("update") dan menolak harga efektif < 0', async () => {
      const { db, calls } = createMockDrizzleDb({
        products: [makeProductRow({ price: 20000n })],
      });
      const repo = new CatalogRepository(db as any);

      await assert.rejects(
        () =>
          repo.createVariant(UUID_PROD, {
            name: 'Mini',
            priceAdjustment: -25000n,
            isAvailable: true,
          }),
        BadRequestException,
        'createVariant di repository harus menolak priceAdjustment yang membuat harga efektif < 0',
      );
      assert.ok(calls.transactions >= 1, 'createVariant harus berjalan di dalam db.transaction');
      assert.ok(
        calls.forUpdateLocks.some((l) => l.table === products && l.mode === 'update'),
        'createVariant harus mengunci baris products dengan .for("update")',
      );
    });

    it('updateVariant berjalan di dalam db.transaction dengan .for("update") dan menolak harga efektif < 0', async () => {
      const { db, calls } = createMockDrizzleDb({
        products: [makeProductRow({ price: 20000n })],
        productVariants: [
          {
            id: UUID_VAR_1,
            productId: UUID_PROD,
            name: 'Regular',
            priceAdjustment: 0n,
          },
        ],
      });
      const repo = new CatalogRepository(db as any);

      await assert.rejects(
        () => repo.updateVariant(UUID_VAR_1, { priceAdjustment: -30000n }),
        BadRequestException,
        'updateVariant di repository harus menolak priceAdjustment yang membuat harga efektif < 0',
      );
      assert.ok(calls.transactions >= 1, 'updateVariant harus berjalan di dalam db.transaction');
      assert.ok(
        calls.forUpdateLocks.some((l) => l.mode === 'update'),
        'updateVariant harus menggunakan .for("update") di dalam transaksi',
      );
    });

    it('updateAddonGroup berjalan di dalam db.transaction dengan .for("update") dan menolak minSelections > optionCount', async () => {
      const { db, calls } = createMockDrizzleDb({
        productAddonGroups: [
          {
            id: UUID_GRP,
            productId: UUID_PROD,
            name: 'Topping',
            displayType: 'checkbox',
            minSelections: 0,
            maxSelections: 5,
          },
        ],
        addonOptionCount: 1,
      });
      const repo = new CatalogRepository(db as any);

      await assert.rejects(
        () => repo.updateAddonGroup(UUID_GRP, { minSelections: 3 }),
        BadRequestException,
        'updateAddonGroup di repository harus menolak minSelections > optionCount',
      );
      assert.ok(calls.transactions >= 1, 'updateAddonGroup harus berjalan di dalam db.transaction');
      assert.ok(
        calls.forUpdateLocks.some(
          (l) => l.table === productAddonGroups && l.mode === 'update',
        ),
        'updateAddonGroup harus mengunci baris productAddonGroups dengan .for("update")',
      );
    });
  });

  describe('7. [BUG-3B-04] Validasi poBatchId Aktif & Sync isPreorder', () => {
    it('CatalogService menolak poBatchId bila batch.isActive === false atau orderClosesAt <= now', async () => {
      const inactiveBatch = {
        id: UUID_BATCH,
        isActive: false,
        orderClosesAt: new Date(Date.now() + 3600_000),
      };
      const expiredBatch = {
        id: UUID_BATCH,
        isActive: true,
        orderClosesAt: new Date(Date.now() - 60_000),
      };

      for (const badBatch of [inactiveBatch, expiredBatch]) {
        const fakeRepo = {
          findCategoryById: async () => ({ id: UUID_CAT }),
          findPoBatchById: async () => badBatch,
          findProductById: async () => ({ ...makeProductRow(), variants: [], addonGroups: [] }),
          createProductWithRelations: async () => makeProductRow(),
          updateProduct: async () => makeProductRow(),
          atomicUpdateProduct: async () => makeProductRow(),
        } as unknown as CatalogRepository;

        const service = new CatalogService(fakeRepo);

        await assert.rejects(
          () =>
            service.createProduct({
              name: 'PO Kopi',
              slug: 'po-kopi',
              price: 30000n,
              isAvailable: true,
              isActive: true,
              isPreorder: true,
              poBatchId: UUID_BATCH,
              sortOrder: 0,
            } as CreateProductDto),
          BadRequestException,
          'createProduct harus menolak poBatchId yang non-aktif atau sudah lewat orderClosesAt',
        );

        await assert.rejects(
          () => service.updateProduct(UUID_PROD, { poBatchId: UUID_BATCH }),
          BadRequestException,
          'updateProduct harus menolak poBatchId yang non-aktif atau sudah lewat orderClosesAt',
        );

        await assert.rejects(
          () => service.atomicUpdateProduct(UUID_PROD, { poBatchId: UUID_BATCH }),
          BadRequestException,
          'atomicUpdateProduct harus menolak poBatchId yang non-aktif atau sudah lewat orderClosesAt',
        );
      }
    });

    it('CatalogRepository.updateProduct dan atomicUpdateProduct otomatis set poBatchId: null saat isPreorder: false tanpa poBatchId', async () => {
      // updateProduct
      {
        const { db, calls } = createMockDrizzleDb({
          products: [makeProductRow({ isPreorder: true, poBatchId: UUID_BATCH })],
        });
        const repo = new CatalogRepository(db as any);
        await repo.updateProduct(UUID_PROD, { isPreorder: false });

        const prodUpdate = calls.updates.find((u) => u.table === products);
        assert.ok(prodUpdate, 'updateProduct harus melakukan UPDATE pada products');
        assert.equal(
          prodUpdate.payload.poBatchId,
          null,
          'updateProduct harus meng-set poBatchId: null ketika isPreorder: false tanpa poBatchId',
        );
      }

      // atomicUpdateProduct
      {
        const { db, calls } = createMockDrizzleDb({
          products: [makeProductRow({ isPreorder: true, poBatchId: UUID_BATCH })],
        });
        const repo = new CatalogRepository(db as any);
        await repo.atomicUpdateProduct(UUID_PROD, { isPreorder: false });

        const prodUpdate = calls.updates.find((u) => u.table === products);
        assert.ok(prodUpdate, 'atomicUpdateProduct harus melakukan UPDATE pada products');
        assert.equal(
          prodUpdate.payload.poBatchId,
          null,
          'atomicUpdateProduct harus meng-set poBatchId: null ketika isPreorder: false tanpa poBatchId',
        );
      }
    });
  });

  describe('8. [INS-3B-02], [SEC-3B-06], & [INS-3B-03] Derived isBestSeller, Public Projection, & category pada findProductBySlug', () => {
    it('menurunkan isBestSeller: true untuk badge "Best Seller"/"Menu Terlaris" dan false untuk "Baru"/null', async () => {
      const { db } = createMockDrizzleDb({
        categories: [{ id: UUID_CAT, name: 'Kopi', slug: 'kopi', isActive: true }],
        products: [
          makeProductRow({ id: 'p-1', slug: 'p-1', badge: 'Best Seller' }),
          makeProductRow({ id: 'p-2', slug: 'p-2', badge: 'Menu Terlaris' }),
          makeProductRow({ id: 'p-3', slug: 'p-3', badge: 'Baru' }),
          makeProductRow({ id: 'p-4', slug: 'p-4', badge: null }),
        ],
      });
      const repo = new CatalogRepository(db as any);

      const res = await repo.listProducts(
        { page: 1, limit: 20, includeInactive: false, availableOnly: false } as CatalogQueryDto,
        true,
      );

      assert.equal((res.items[0] as any).isBestSeller, true, 'badge "Best Seller" -> isBestSeller: true');
      assert.equal((res.items[1] as any).isBestSeller, true, 'badge "Menu Terlaris" -> isBestSeller: true');
      assert.equal((res.items[2] as any).isBestSeller, false, 'badge "Baru" -> isBestSeller: false');
      assert.equal((res.items[3] as any).isBestSeller, false, 'badge null -> isBestSeller: false');
    });

    it('publicMode = true tidak membocorkan properti asing/internal pada listProducts maupun findProductBySlug', async () => {
      const { db } = createMockDrizzleDb({
        categories: [{ id: UUID_CAT, name: 'Kopi', slug: 'kopi', isActive: true }],
        products: [
          makeProductRow({
            costPrice: 5000n,
            internalCost: 999,
            secretMarginNote: 'rahasia-dapur',
          }),
        ],
      });
      const repo = new CatalogRepository(db as any);

      const listRes = await repo.listProducts(
        { page: 1, limit: 20, includeInactive: false, availableOnly: false } as CatalogQueryDto,
        true,
      );
      const listItem = listRes.items[0] as Record<string, any>;
      assert.equal('costPrice' in listItem, false, 'listProducts(publicMode=true) tidak boleh membocorkan costPrice');
      assert.equal('internalCost' in listItem, false, 'listProducts(publicMode=true) tidak boleh membocorkan internalCost');
      assert.equal('secretMarginNote' in listItem, false, 'listProducts(publicMode=true) tidak boleh membocorkan secretMarginNote');

      const slugItem = (await repo.findProductBySlug('kopi-sangray-signature', true)) as Record<string, any>;
      assert.ok(slugItem, 'findProductBySlug harus mengembalikan produk');
      assert.equal('costPrice' in slugItem, false, 'findProductBySlug(publicMode=true) tidak boleh membocorkan costPrice');
      assert.equal('internalCost' in slugItem, false, 'findProductBySlug(publicMode=true) tidak boleh membocorkan internalCost');
      assert.equal('secretMarginNote' in slugItem, false, 'findProductBySlug(publicMode=true) tidak boleh membocorkan secretMarginNote');
    });

    it('findProductBySlug(slug, true) menyertakan category: { id, name, slug } atau null', async () => {
      // Dengan category
      {
        const { db } = createMockDrizzleDb({
          categories: [{ id: UUID_CAT, name: 'Kopi Tubruk', slug: 'kopi-tubruk', isActive: true }],
          products: [makeProductRow({ categoryId: UUID_CAT })],
        });
        const repo = new CatalogRepository(db as any);
        const item = (await repo.findProductBySlug('kopi-sangray-signature', true)) as Record<string, any>;
        assert.deepEqual(
          item?.category,
          { id: UUID_CAT, name: 'Kopi Tubruk', slug: 'kopi-tubruk' },
          'findProductBySlug(slug, true) harus menyertakan category: { id, name, slug }',
        );
      }

      // Tanpa category (categoryId: null)
      {
        const { db } = createMockDrizzleDb({
          categories: [],
          products: [makeProductRow({ categoryId: null })],
        });
        const repo = new CatalogRepository(db as any);
        const item = (await repo.findProductBySlug('kopi-sangray-signature', true)) as Record<string, any>;
        assert.equal(
          item?.category,
          null,
          'findProductBySlug(slug, true) harus menyertakan category: null bila categoryId null',
        );
      }
    });
  });
});
