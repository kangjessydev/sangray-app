import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DrizzleDb } from '../../database/database.module';
import {
  bannerProducts,
  bannerPromotions,
  banners,
  products,
  promotions,
} from '../../database/schema';
import { BannersController } from './banners.controller';
import * as bannersDto from './banners.dto';
import { createBannerSchema, updateBannerSchema } from './banners.dto';
import { BannersService } from './banners.service';

const PROD_A = '11111111-1111-4111-8111-111111111111';
const PROD_B = '22222222-2222-4222-8222-222222222222';
const PROMO_A = '33333333-3333-4333-8333-333333333333';
const PROMO_B = '44444444-4444-4444-8444-444444444444';
const BANNER_ID = '55555555-5555-4555-8555-555555555555';

interface MockDbOptions {
  selectQueue?: any[][];
  txSelectQueue?: any[][];
  insertReturningQueue?: any[][];
  updateReturningQueue?: any[][];
  onForUpdate?: (mode: string) => void;
  onTxUpdate?: () => void;
}

function createMockDb(opts: MockDbOptions = {}): DrizzleDb {
  const selectQueue = [...(opts.selectQueue ?? [])];
  const txSelectQueue = [...(opts.txSelectQueue ?? [])];
  const insertReturningQueue = [...(opts.insertReturningQueue ?? [])];
  const updateReturningQueue = [...(opts.updateReturningQueue ?? [])];

  const makeSelectBuilder = (queue: any[][], isTx: boolean) => {
    const nextResult = () => (queue.length > 0 ? queue.shift()! : []);
    let cached: any[] | null = null;
    const resolveData = () => {
      if (cached === null) cached = nextResult();
      return cached;
    };

    const builder: any = {
      from: () => builder,
      leftJoin: () => builder,
      where: () => builder,
      orderBy: () => builder,
      limit: () => builder,
      for: (mode: string) => {
        if (isTx && opts.onForUpdate) {
          opts.onForUpdate(mode);
        }
        return builder;
      },
      then: (onFulfilled: (v: any) => any, onRejected?: (e: any) => any) =>
        Promise.resolve(resolveData()).then(onFulfilled, onRejected),
    };
    return builder;
  };

  const makeInsertBuilder = () => {
    const builder: any = {
      values: () => builder,
      returning: async () => (insertReturningQueue.length > 0 ? insertReturningQueue.shift()! : []),
      then: (onFulfilled: (v: any) => any, onRejected?: (e: any) => any) =>
        Promise.resolve([]).then(onFulfilled, onRejected),
    };
    return builder;
  };

  const makeUpdateBuilder = (isTx: boolean) => {
    const builder: any = {
      set: () => builder,
      where: () => builder,
      returning: async () => {
        if (isTx && opts.onTxUpdate) opts.onTxUpdate();
        return updateReturningQueue.length > 0 ? updateReturningQueue.shift()! : [];
      },
      then: (onFulfilled: (v: any) => any, onRejected?: (e: any) => any) => {
        if (isTx && opts.onTxUpdate) opts.onTxUpdate();
        return Promise.resolve([]).then(onFulfilled, onRejected);
      },
    };
    return builder;
  };

  const makeDeleteBuilder = () => {
    const builder: any = {
      where: () => builder,
      returning: async () => [],
      then: (onFulfilled: (v: any) => any, onRejected?: (e: any) => any) =>
        Promise.resolve([]).then(onFulfilled, onRejected),
    };
    return builder;
  };

  const txMock: any = {
    select: () => makeSelectBuilder(txSelectQueue, true),
    insert: () => makeInsertBuilder(),
    update: () => makeUpdateBuilder(true),
    delete: () => makeDeleteBuilder(),
  };

  const dbMock: any = {
    select: () => makeSelectBuilder(selectQueue, false),
    insert: () => makeInsertBuilder(),
    update: () => makeUpdateBuilder(false),
    delete: () => makeDeleteBuilder(),
    transaction: async (cb: (tx: any) => Promise<any>) => cb(txMock),
  };

  return dbMock as DrizzleDb;
}

describe('Banners Module — Batch 3C-1 Hardening (Adversarial Tests)', () => {
  describe('1. [BUG-3C-04] WIB Offset (+07:00) pada startsAt & endsAt', () => {
    it('createBannerSchema menerima ISO-8601 dengan offset WIB (+07:00)', () => {
      const res = createBannerSchema.safeParse({
        title: 'Promo Kopi Pagi',
        slug: 'promo-kopi-pagi',
        startsAt: '2026-12-02T10:00:00+07:00',
        endsAt: '2026-12-03T18:00:00+07:00',
      });
      assert.equal(
        res.success,
        true,
        `createBannerSchema harus menerima datetime dengan offset +07:00. Errors: ${
          res.success ? '' : JSON.stringify(res.error.issues)
        }`,
      );
    });

    it('updateBannerSchema menerima ISO-8601 dengan offset WIB (+07:00)', () => {
      const res = updateBannerSchema.safeParse({
        startsAt: '2026-12-02T10:00:00+07:00',
        endsAt: '2026-12-03T18:00:00+07:00',
      });
      assert.equal(
        res.success,
        true,
        `updateBannerSchema harus menerima datetime dengan offset +07:00. Errors: ${
          res.success ? '' : JSON.stringify(res.error.issues)
        }`,
      );
    });
  });

  describe('2. [SEC-3C-04] / [BUG-3C-09] sortOrder PG int4 & endsAt <= startsAt', () => {
    it('createBannerSchema menolak sortOrder di luar rentang PG int4 (2_147_483_648 & -2_147_483_649)', () => {
      const overMax = createBannerSchema.safeParse({
        title: 'Banner Over',
        slug: 'banner-over',
        sortOrder: 2_147_483_648,
      });
      assert.equal(overMax.success, false, 'sortOrder 2_147_483_648 harus ditolak');

      const underMin = createBannerSchema.safeParse({
        title: 'Banner Under',
        slug: 'banner-under',
        sortOrder: -2_147_483_649,
      });
      assert.equal(underMin.success, false, 'sortOrder -2_147_483_649 harus ditolak');

      const validMax = createBannerSchema.safeParse({
        title: 'Banner Valid Max',
        slug: 'banner-valid-max',
        sortOrder: 2_147_483_647,
      });
      assert.equal(validMax.success, true, 'sortOrder 2_147_483_647 harus diterima');
    });

    it('updateBannerSchema menolak sortOrder di luar rentang PG int4 (2_147_483_648 & -2_147_483_649)', () => {
      const overMax = updateBannerSchema.safeParse({ sortOrder: 2_147_483_648 });
      assert.equal(overMax.success, false, 'update sortOrder 2_147_483_648 harus ditolak');

      const underMin = updateBannerSchema.safeParse({ sortOrder: -2_147_483_649 });
      assert.equal(underMin.success, false, 'update sortOrder -2_147_483_649 harus ditolak');
    });

    it('createBannerSchema & updateBannerSchema menolak endsAt === startsAt (jendela 0 ms)', () => {
      const createZero = createBannerSchema.safeParse({
        title: 'Banner 0ms',
        slug: 'banner-0ms',
        startsAt: '2026-12-02T10:00:00Z',
        endsAt: '2026-12-02T10:00:00Z',
      });
      assert.equal(createZero.success, false, 'createBannerSchema harus menolak endsAt === startsAt');

      const updateZero = updateBannerSchema.safeParse({
        startsAt: '2026-12-02T10:00:00Z',
        endsAt: '2026-12-02T10:00:00Z',
      });
      assert.equal(updateZero.success, false, 'updateBannerSchema harus menolak endsAt === startsAt');
    });
  });

  describe('3. [SEC-3C-07] Validasi slug Param (bannerSlugParamSchema)', () => {
    it('bannerSlugParamSchema menolak slug tidak valid dan menerima slug valid', () => {
      const schema = (bannersDto as any).bannerSlugParamSchema;
      assert.ok(schema, 'bannerSlugParamSchema harus diekspor dari banners.dto');

      const invalidUpper = schema.safeParse('UPPER CASE!');
      assert.equal(invalidUpper.success, false, 'Slug huruf besar/spasi/tanda seru harus ditolak');

      const invalidTooLong = schema.safeParse('a'.repeat(161));
      assert.equal(invalidTooLong.success, false, 'Slug panjang 161 karakter harus ditolak');

      const invalidShort = schema.safeParse('a');
      assert.equal(invalidShort.success, false, 'Slug kurang dari 2 karakter harus ditolak');

      const valid = schema.safeParse('promo-kopi-2026');
      assert.equal(valid.success, true, 'Slug promo-kopi-2026 harus diterima');
    });
  });

  describe('4. [SEC-3C-02] @Throttle Publik pada BannersController', () => {
    it('listPublicBanners & getBannerBySlug memiliki metadata throttler (limit=30, ttl=60000)', () => {
      const reflector = new Reflector();

      const listLimit = reflector.get<number>(
        'THROTTLER:LIMITdefault',
        BannersController.prototype.listPublicBanners,
      );
      const listTtl = reflector.get<number>(
        'THROTTLER:TTLdefault',
        BannersController.prototype.listPublicBanners,
      );
      assert.equal(listLimit, 30, 'listPublicBanners harus memiliki THROTTLER:LIMITdefault = 30');
      assert.equal(listTtl, 60000, 'listPublicBanners harus memiliki THROTTLER:TTLdefault = 60000');

      const detailLimit = reflector.get<number>(
        'THROTTLER:LIMITdefault',
        BannersController.prototype.getBannerBySlug,
      );
      const detailTtl = reflector.get<number>(
        'THROTTLER:TTLdefault',
        BannersController.prototype.getBannerBySlug,
      );
      assert.equal(detailLimit, 30, 'getBannerBySlug harus memiliki THROTTLER:LIMITdefault = 30');
      assert.equal(detailTtl, 60000, 'getBannerBySlug harus memiliki THROTTLER:TTLdefault = 60000');
    });
  });

  describe('5. [SEC-3C-03] Structured [AUDIT] Logging pada Mutasi BannersController', () => {
    it('mencetak log [AUDIT] memuat adminUserId=owner-1 dan role=owner pada create, update, delete', async () => {
      const logged: string[] = [];
      const origLog = Logger.prototype.log;
      Logger.prototype.log = function (message: unknown) {
        logged.push(String(message));
      };

      try {
        const fakeService = {
          createBanner: async () => ({ id: BANNER_ID, slug: 'promo-kopi-2026' }),
          updateBanner: async () => ({ id: BANNER_ID, slug: 'promo-kopi-2026' }),
          deleteBanner: async () => ({ message: `Banner '${BANNER_ID}' berhasil dihapus` }),
        } as unknown as BannersService;

        const controller = new BannersController(fakeService);
        const actorOrReq = {
          id: 'owner-1',
          role: 'owner',
          adminUser: { id: 'owner-1', role: 'owner' },
        };

        await (controller as any).createBanner(
          {
            title: 'Promo Kopi',
            slug: 'promo-kopi-2026',
            theme: 'forest',
            ctaText: 'Lihat Promo',
            sortOrder: 0,
            isActive: true,
            productIds: [],
            promotionIds: [],
          },
          actorOrReq,
        );
        await (controller as any).updateBanner(BANNER_ID, { title: 'Promo Baru' }, actorOrReq);
        await (controller as any).deleteBanner(BANNER_ID, actorOrReq);

        const auditLogs = logged.filter((msg) => msg.includes('[AUDIT]'));
        assert.equal(
          auditLogs.length,
          3,
          'Setiap mutasi (createBanner, updateBanner, deleteBanner) harus mencetak log [AUDIT]',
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

  describe('6. [INS-3C-01] Return productIds & promotionIds pada createBanner & updateBanner', () => {
    it('createBanner mengembalikan productIds dan promotionIds pada responsnya', async () => {
      const newBannerRow = {
        id: BANNER_ID,
        title: 'Promo Kopi',
        slug: 'promo-kopi',
        subtitle: null,
        content: null,
        imageUrl: null,
        badge: null,
        theme: 'forest',
        targetPath: null,
        promoCode: null,
        ctaText: 'Lihat Promo',
        sortOrder: 0,
        isActive: true,
        startsAt: null,
        endsAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const db = createMockDb({
        selectQueue: [
          [], // existingSlug check
          [{ id: PROD_A }, { id: PROD_B }], // assertRelationsExist products
          [{ id: PROMO_A }], // assertRelationsExist promotions
        ],
        insertReturningQueue: [[newBannerRow]],
      });

      const service = new BannersService(db);
      const result: any = await service.createBanner({
        title: 'Promo Kopi',
        slug: 'promo-kopi',
        imageUrl: null,
        targetPath: null,
        theme: 'forest',
        ctaText: 'Lihat Promo',
        sortOrder: 0,
        isActive: true,
        productIds: [PROD_A, PROD_B],
        promotionIds: [PROMO_A],
      });

      assert.deepEqual(
        result.productIds,
        [PROD_A, PROD_B],
        'createBanner harus mengembalikan array productIds',
      );
      assert.deepEqual(
        result.promotionIds,
        [PROMO_A],
        'createBanner harus mengembalikan array promotionIds',
      );
    });

    it('updateBanner mengembalikan productIds dan promotionIds pada responsnya', async () => {
      const existingBanner = {
        id: BANNER_ID,
        title: 'Promo Lama',
        slug: 'promo-lama',
        subtitle: null,
        content: null,
        imageUrl: null,
        badge: null,
        theme: 'forest',
        targetPath: null,
        promoCode: null,
        ctaText: 'Lihat Promo',
        sortOrder: 0,
        isActive: true,
        startsAt: null,
        endsAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const updatedBannerRow = { ...existingBanner, title: 'Promo Baru' };

      const db = createMockDb({
        selectQueue: [
          [{ id: PROD_B }], // assertRelationsExist products
          [{ id: PROMO_B }], // assertRelationsExist promotions
        ],
        txSelectQueue: [
          [existingBanner], // tx select ... for('update')
          [{ productId: PROD_B }], // fallback if service re-reads bannerProducts
          [{ promotionId: PROMO_B }], // fallback if service re-reads bannerPromotions
        ],
        updateReturningQueue: [[updatedBannerRow]],
      });

      const service = new BannersService(db);
      const result: any = await service.updateBanner(BANNER_ID, {
        title: 'Promo Baru',
        imageUrl: undefined,
        targetPath: undefined,
        productIds: [PROD_B],
        promotionIds: [PROMO_B],
      });

      assert.deepEqual(
        result.productIds,
        [PROD_B],
        'updateBanner harus mengembalikan array productIds',
      );
      assert.deepEqual(
        result.promotionIds,
        [PROMO_B],
        'updateBanner harus mengembalikan array promotionIds',
      );
    });
  });

  describe('7. [BUG-3C-06] Transactional .for("update") & validasi effectiveEndsAt di updateBanner', () => {
    it('updateBanner memanggil .for("update") di dalam db.transaction dan menolak endsAt <= existing.startsAt', async () => {
      let forUpdateCalled = false;
      let txUpdateCalled = false;

      const existingBanner = {
        id: BANNER_ID,
        title: 'Promo Jadwal',
        slug: 'promo-jadwal',
        subtitle: null,
        content: null,
        imageUrl: null,
        badge: null,
        theme: 'forest',
        targetPath: null,
        promoCode: null,
        ctaText: 'Lihat Promo',
        sortOrder: 0,
        isActive: true,
        startsAt: new Date('2026-12-10T10:00:00Z'),
        endsAt: new Date('2026-12-20T10:00:00Z'),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      // Kasus A: Sukses update -> wajib memanggil .for('update') di dalam transaksi
      const dbOk = createMockDb({
        selectQueue: [[existingBanner]],
        txSelectQueue: [
          [existingBanner],
          [], // bannerProducts
          [], // bannerPromotions
        ],
        updateReturningQueue: [[{ ...existingBanner, title: 'Promo Jadwal Updated' }]],
        onForUpdate: (mode) => {
          if (mode === 'update') forUpdateCalled = true;
        },
      });

      const serviceOk = new BannersService(dbOk);
      await serviceOk.updateBanner(BANNER_ID, {
        title: 'Promo Jadwal Updated',
        imageUrl: undefined,
        targetPath: undefined,
      });
      assert.equal(
        forUpdateCalled,
        true,
        'updateBanner wajib mengunci baris banner dengan .for("update") di dalam db.transaction',
      );

      // Kasus B: dto.endsAt lebih awal dari existing.startsAt -> ditolak di dalam transaksi dengan BadRequestException sebelum tx.update
      let txForUpdateOnReject = false;
      const dbReject = createMockDb({
        selectQueue: [[existingBanner]],
        txSelectQueue: [[existingBanner]],
        onForUpdate: (mode) => {
          if (mode === 'update') txForUpdateOnReject = true;
        },
        onTxUpdate: () => {
          txUpdateCalled = true;
        },
      });

      const serviceReject = new BannersService(dbReject);
      await assert.rejects(
        () =>
          serviceReject.updateBanner(BANNER_ID, {
            endsAt: '2026-12-09T10:00:00Z',
            imageUrl: undefined,
            targetPath: undefined,
          }),
        (err: unknown) => err instanceof BadRequestException,
        'updateBanner harus melempar BadRequestException jika endsAt baru < existing.startsAt',
      );
      assert.equal(
        txForUpdateOnReject,
        true,
        'Validasi effectiveEndsAt <= effectiveStartsAt harus terjadi setelah .for("update") di dalam transaksi',
      );
      assert.equal(txUpdateCalled, false, 'tx.update tidak boleh dijalankan jika rentang tanggal tidak valid');
    });
  });

  describe('8. [BUG-3C-05] & [SEC-3C-06] Urutan sortOrder & Redaksi Publik di getBannerBySlug', () => {
    it('mempertahankan urutan sortOrder relasi dan menyaring field internal promosi pada mode publik', async () => {
      const bannerRow = {
        id: BANNER_ID,
        title: 'Promo Spesial',
        slug: 'promo-spesial',
        subtitle: null,
        content: null,
        imageUrl: null,
        badge: null,
        theme: 'forest',
        targetPath: null,
        promoCode: null,
        ctaText: 'Lihat Promo',
        sortOrder: 0,
        isActive: true,
        startsAt: null,
        endsAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      // Urutan relasi yang diharapkan: [PROD_B, PROD_A] dan [PROMO_B, PROMO_A]
      const relProductsRows = [
        { bannerId: BANNER_ID, productId: PROD_B, sortOrder: 0 },
        { bannerId: BANNER_ID, productId: PROD_A, sortOrder: 1 },
      ];
      const relPromosRows = [
        { bannerId: BANNER_ID, promotionId: PROMO_B, sortOrder: 0 },
        { bannerId: BANNER_ID, promotionId: PROMO_A, sortOrder: 1 },
      ];

      // Simulasi Postgres inArray mengembalikan urutan terbalik: [PROD_A, PROD_B] & [PROMO_A, PROMO_B]
      const prodRowsReversed = [
        {
          id: PROD_A,
          name: 'Produk A',
          slug: 'produk-a',
          description: null,
          imagePath: null,
          price: 20000n,
          originalPrice: null,
          badge: null,
          tag: null,
          prepTime: null,
          nutritionNote: null,
          isAvailable: true,
          isActive: true,
          isPreorder: false,
          preorderLeadDays: null,
          preorderNote: null,
          categoryName: 'Kopi',
        },
        {
          id: PROD_B,
          name: 'Produk B',
          slug: 'produk-b',
          description: null,
          imagePath: null,
          price: 25000n,
          originalPrice: null,
          badge: null,
          tag: null,
          prepTime: null,
          nutritionNote: null,
          isAvailable: true,
          isActive: true,
          isPreorder: false,
          preorderLeadDays: null,
          preorderNote: null,
          categoryName: 'Kopi',
        },
      ];

      const promoRowsReversed = [
        {
          id: PROMO_A,
          name: 'Promo A',
          code: 'PROMOA',
          description: 'Diskon A',
          discountType: 'percentage',
          discountValue: 10n,
          minimumSubtotal: 0n,
          maximumDiscount: 15000n,
          maximumDeliverySubsidy: null,
          isActive: true,
          startsAt: null,
          endsAt: null,
          usageCount: 42,
          usageLimit: 100,
          maxUsesPerCustomer: 1,
        },
        {
          id: PROMO_B,
          name: 'Promo B',
          code: 'PROMOB',
          description: 'Diskon B',
          discountType: 'fixed',
          discountValue: 5000n,
          minimumSubtotal: 20000n,
          maximumDiscount: null,
          maximumDeliverySubsidy: null,
          isActive: true,
          startsAt: null,
          endsAt: null,
          usageCount: 7,
          usageLimit: 50,
          maxUsesPerCustomer: 2,
        },
      ];

      const db = createMockDb({
        selectQueue: [
          [bannerRow], // 1. banners
          relProductsRows, // 2. bannerProducts
          prodRowsReversed, // 3. products
          [], // 4. productVariants
          [], // 5. productAddonGroups (empty -> skips options query)
          relPromosRows, // 6. bannerPromotions
          promoRowsReversed, // 7. promotions
        ],
      });

      const service = new BannersService(db);
      const detail: any = await service.getBannerBySlug('promo-spesial', true);

      assert.deepEqual(
        detail.products.map((p: any) => p.id),
        [PROD_B, PROD_A],
        'Urutan detail.products harus mengikuti sortOrder bannerProducts [PROD_B, PROD_A]',
      );
      assert.deepEqual(
        detail.promotions.map((pr: any) => pr.id),
        [PROMO_B, PROMO_A],
        'Urutan detail.promotions harus mengikuti sortOrder bannerPromotions [PROMO_B, PROMO_A]',
      );

      for (const pr of detail.promotions) {
        assert.equal(
          'usageCount' in pr,
          false,
          'Field internal usageCount tidak boleh bocor ke publik',
        );
        assert.equal(
          'usageLimit' in pr,
          false,
          'Field internal usageLimit tidak boleh bocor ke publik',
        );
        assert.equal(
          'maxUsesPerCustomer' in pr,
          false,
          'Field internal maxUsesPerCustomer tidak boleh bocor ke publik',
        );
      }
    });
  });
});
