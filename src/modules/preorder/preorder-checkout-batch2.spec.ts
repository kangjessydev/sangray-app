import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException } from '@nestjs/common';
import { mapPostgresError } from '../../common/http.common';
import {
  paymentMethods,
  poBatches,
  productAddonGroups,
  productAddonOptions,
  products,
  productVariants,
} from '../../database/schema';
import { OrdersRepository } from '../orders/orders.repository';

function createFakeOrdersDb(initial: {
  paymentMethods: Array<Record<string, any>>;
  products: Array<Record<string, any>>;
  poBatches: Array<Record<string, any>>;
}) {
  function getTableKey(table: unknown): string {
    if (table === paymentMethods) return 'paymentMethods';
    if (table === products) return 'products';
    if (table === poBatches) return 'poBatches';
    if (table === productVariants) return 'productVariants';
    if (table === productAddonGroups) return 'productAddonGroups';
    if (table === productAddonOptions) return 'productAddonOptions';
    return 'unknown';
  }

  const db: any = {
    select: () => ({
      from: (table: unknown) => {
        const key = getTableKey(table);
        const run = async () => {
          if (key === 'paymentMethods') return initial.paymentMethods.map((r) => ({ ...r }));
          if (key === 'products') return initial.products.map((r) => ({ ...r }));
          if (key === 'poBatches') return initial.poBatches.map((r) => ({ ...r }));
          return [];
        };
        const builder: any = {
          where: () => builder,
          innerJoin: () => builder,
          leftJoin: () => builder,
          orderBy: () => builder,
          limit: () => builder,
          for: () => builder,
          then: (resolveFn: (v: any) => any, rejectFn?: (e: any) => any) =>
            run().then(resolveFn, rejectFn),
        };
        return builder;
      },
    }),
  };

  return db;
}

class PassedPreorderValidationSentinel extends Error {
  constructor() {
    super('PASSED_PREORDER_VALIDATION');
  }
}

function buildRepository(initial: {
  products: Array<Record<string, any>>;
  poBatches: Array<Record<string, any>>;
}) {
  const db = createFakeOrdersDb({
    paymentMethods: [
      {
        id: 'pm-1',
        code: 'qris',
        name: 'QRIS',
        archetype: 'qris',
        isActive: true,
        allowedOrderTypes: ['delivery', 'pickup'],
        allowedShippingCodes: null,
      },
    ],
    products: initial.products,
    poBatches: initial.poBatches,
  });

  const pricingService = {
    calculateQuote: async () => {
      throw new PassedPreorderValidationSentinel();
    },
  } as any;

  const operationsService = {
    getStoreStatus: async () => ({ isOpen: true, message: 'Buka' }),
  } as any;

  return new OrdersRepository(db, pricingService, operationsService);
}

function buildBaseDto(overrides: Record<string, any> = {}) {
  return {
    customerName: 'Budi Santoso',
    customerPhone: '081234567890',
    orderType: 'delivery' as const,
    deliveryType: 'cafe_courier',
    deliveryTimingType: 'preorder' as const,
    deliverySlotStart: '2026-12-20T10:00:00+07:00',
    paymentMethodCode: 'qris',
    latitude: -6.2,
    longitude: 106.8,
    deliveryAddress: 'Jl. Sudirman No. 1',
    items: [
      {
        productId: 'prod-1',
        quantity: 1,
        addonOptionIds: [],
      },
    ],
    ...overrides,
  } as any;
}

describe('Batch 2C-2 Adversarial & Hardening — Preorder Checkout & mapPostgresError', () => {
  describe('1. mapPostgresError 22003 numeric value out of range ([SEC-2C-03], [BUG-2C-06])', () => {
    it('memetakan PG error code 22003 (direct & nested cause) ke HTTP 400', () => {
      const direct = mapPostgresError({ code: '22003' });
      assert.ok(direct, 'mapPostgresError({ code: "22003" }) tidak boleh mengembalikan null');
      assert.equal(direct.status, 400);
      assert.equal(direct.code, '22003');
      assert.ok(direct.message.length > 0);

      const nested = mapPostgresError({ cause: { code: '22003' } });
      assert.ok(nested, 'mapPostgresError({ cause: { code: "22003" } }) tidak boleh mengembalikan null');
      assert.equal(nested.status, 400);
      assert.equal(nested.code, '22003');
      assert.ok(nested.message.length > 0);
    });
  });

  describe('2. OrdersRepository.createGuestOrder — Inversi 2 Arah PO vs Reguler ([BUG-2C-04])', () => {
    const now = Date.now();
    const activeBatch = {
      id: 'batch-1',
      name: 'Batch PO Akhir Tahun',
      isActive: true,
      orderOpensAt: new Date(now - 60 * 60 * 1000),
      orderClosesAt: new Date(now + 24 * 60 * 60 * 1000),
      deliveryDate: '2026-12-20',
      maxQuota: 50,
    };

    it('Inversi A: produk reguler (isPreorder: false) dengan deliveryTimingType: "preorder" WAJIB melempar BadRequestException (400) meskipun toko buka', async () => {
      const repo = buildRepository({
        products: [
          {
            id: 'prod-1',
            name: 'Kopi Susu Reguler',
            price: 25000n,
            isActive: true,
            isAvailable: true,
            isPreorder: false,
            poBatchId: null,
            preorderLeadDays: 0,
          },
        ],
        poBatches: [],
      });

      await assert.rejects(
        () =>
          repo.createGuestOrder(
            buildBaseDto({
              deliveryTimingType: 'preorder',
              deliverySlotStart: '2026-12-20T10:00:00+07:00',
            }),
            'idem-inv-a',
            'hash-inv-a',
          ),
        (err: unknown) => err instanceof BadRequestException,
        'Produk reguler tidak boleh memakai deliveryTimingType="preorder"',
      );
    });

    it('Inversi B: produk PO ber-batch (isPreorder: true) dengan deliveryTimingType: "scheduled" WAJIB melempar BadRequestException (400)', async () => {
      const repo = buildRepository({
        products: [
          {
            id: 'prod-1',
            name: 'Croissant PO',
            price: 35000n,
            isActive: true,
            isAvailable: true,
            isPreorder: true,
            poBatchId: activeBatch.id,
            preorderLeadDays: 2,
          },
        ],
        poBatches: [activeBatch],
      });

      await assert.rejects(
        () =>
          repo.createGuestOrder(
            buildBaseDto({
              deliveryTimingType: 'scheduled',
              deliverySlotStart: '2026-12-20T10:00:00+07:00',
            }),
            'idem-inv-b',
            'hash-inv-b',
          ),
        (err: unknown) => err instanceof BadRequestException,
        'Produk PO ber-batch wajib memakai deliveryTimingType="preorder" (menolak "scheduled")',
      );
    });

    it('Inversi C: produk PO ber-batch (deliveryDate 2026-12-20) dengan deliverySlotStart tanggal tidak cocok (2026-12-15) WAJIB melempar BadRequestException (400)', async () => {
      const repo = buildRepository({
        products: [
          {
            id: 'prod-1',
            name: 'Croissant PO',
            price: 35000n,
            isActive: true,
            isAvailable: true,
            isPreorder: true,
            poBatchId: activeBatch.id,
            preorderLeadDays: 2,
          },
        ],
        poBatches: [activeBatch],
      });

      await assert.rejects(
        () =>
          repo.createGuestOrder(
            buildBaseDto({
              deliveryTimingType: 'preorder',
              deliverySlotStart: '2026-12-15T10:00:00+07:00',
            }),
            'idem-inv-c',
            'hash-inv-c',
          ),
        (err: unknown) => err instanceof BadRequestException,
        'deliverySlotStart yang tanggalnya tidak cocok dengan batch.deliveryDate wajib ditolak',
      );
    });

    it('Kontrol Positif: produk PO ber-batch (deliveryDate 2026-12-20) dengan deliveryTimingType="preorder" dan deliverySlotStart="2026-12-20T10:00:00+07:00" lolos validasi batch/slot', async () => {
      const repo = buildRepository({
        products: [
          {
            id: 'prod-1',
            name: 'Croissant PO',
            price: 35000n,
            isActive: true,
            isAvailable: true,
            isPreorder: true,
            poBatchId: activeBatch.id,
            preorderLeadDays: 2,
          },
        ],
        poBatches: [activeBatch],
      });

      await assert.rejects(
        () =>
          repo.createGuestOrder(
            buildBaseDto({
              deliveryTimingType: 'preorder',
              deliverySlotStart: '2026-12-20T10:00:00+07:00',
            }),
            'idem-pos',
            'hash-pos',
          ),
        (err: unknown) => err instanceof PassedPreorderValidationSentinel,
        'Kombinasi PO valid wajib lolos validasi batch/slot hingga tahap kalkulasi ongkir',
      );
    });
  });

  describe('3. OrdersRepository post-lock txNow pada poBatches FOR UPDATE ([BUG-2C-07])', () => {
    it('di dalam blok lock FOR UPDATE pada poBatches, pengecekan orderOpensAt/orderClosesAt memakai const txNow = new Date() bukan now sebelum lock', () => {
      const repoPath = resolve(__dirname, '../../../src/modules/orders/orders.repository.ts');
      const src = readFileSync(repoPath, 'utf8');

      const lockBlockMatch = src.match(
        /if\s*\(\s*matchedPoBatch\s*\)\s*\{[\s\S]*?\.for\('update'\)[\s\S]*?if\s*\([^)]*lockedBatch\.orderOpensAt[\s\S]*?lockedBatch\.orderClosesAt[^)]*\)/,
      );
      assert.ok(lockBlockMatch?.[0], 'Blok lock FOR UPDATE pada poBatches harus ditemukan');
      const block = lockBlockMatch![0];

      assert.match(
        block,
        /const\s+txNow\s*=\s*new\s+Date\(\)/,
        'Blok FOR UPDATE poBatches wajib mengambil timestamp segar const txNow = new Date()',
      );
      assert.match(
        block,
        /txNow\s*<\s*lockedBatch\.orderOpensAt\s*\|\|\s*txNow\s*>\s*lockedBatch\.orderClosesAt/,
        'Pengecekan jendela PO di dalam lock wajib memakai txNow (bukan now sebelum lock)',
      );
    });
  });
});
