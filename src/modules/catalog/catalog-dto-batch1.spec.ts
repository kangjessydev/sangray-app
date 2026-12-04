import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  atomicAddonGroupItemSchema,
  atomicUpdateProductSchema,
  catalogQuerySchema,
  createAddonGroupSchema,
  createAddonOptionSchema,
  createCategorySchema,
  createProductSchema,
  createVariantSchema,
  reorderProductsSchema,
  updateProductSchema,
} from './catalog.dto';

const PG_BIGINT_MAX = '9223372036854775807';
const PG_BIGINT_OVER_MAX = '9223372036854775808';
const PG_BIGINT_MIN = '-9223372036854775808';
const PG_BIGINT_UNDER_MIN = '-9223372036854775809';

const PG_INT4_MAX = 2_147_483_647;
const PG_INT4_OVER_MAX = 2_147_483_648;
const PG_INT4_MIN = -2_147_483_648;
const PG_INT4_UNDER_MIN = -2_147_483_649;

const UUID_1 = '11111111-1111-4111-8111-111111111111';
const UUID_2 = '22222222-2222-4222-8222-222222222222';
const UUID_3 = '33333333-3333-4333-8333-333333333333';
const UUID_4 = '44444444-4444-4444-8444-444444444444';

function makeValidProductPayload(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Kopi Sangray',
    slug: 'kopi-sangray',
    price: '25000',
    ...overrides,
  };
}

describe('Catalog DTO Hardening — Batch 3B-1 (Adversarial Tests)', () => {
  describe('[SEC-3B-04] / [BUG-3B-06] PG bigint, integer, & page Upper-Bounds', () => {
    it('createProductSchema menolak price di luar PG bigint dan menerima PG_BIGINT_MAX', () => {
      assert.equal(
        createProductSchema.safeParse(makeValidProductPayload({ price: PG_BIGINT_OVER_MAX })).success,
        false,
        'Seharusnya menolak price string 9223372036854775808 (> PG bigint max)',
      );
      assert.equal(
        createProductSchema.safeParse(makeValidProductPayload({ price: '9'.repeat(30) })).success,
        false,
        'Seharusnya menolak price string 30 digit',
      );
      assert.equal(
        createProductSchema.safeParse(makeValidProductPayload({ price: 9223372036854775808n })).success,
        false,
        'Seharusnya menolak price bigint 9223372036854775808n',
      );
      assert.equal(
        createProductSchema.safeParse(makeValidProductPayload({ price: PG_BIGINT_MAX })).success,
        true,
        'Seharusnya tetap menerima price tepat di batas PG bigint max (9223372036854775807)',
      );
    });

    it('createVariantSchema menolak priceAdjustment di luar PG signed bigint dan menerima batas valid', () => {
      assert.equal(
        createVariantSchema.safeParse({ name: 'Minus Overflow', priceAdjustment: PG_BIGINT_UNDER_MIN }).success,
        false,
        'Seharusnya menolak priceAdjustment < PG signed bigint min',
      );
      assert.equal(
        createVariantSchema.safeParse({ name: 'Plus Overflow', priceAdjustment: PG_BIGINT_OVER_MAX }).success,
        false,
        'Seharusnya menolak priceAdjustment > PG signed bigint max',
      );
      assert.equal(
        createVariantSchema.safeParse({ name: 'Batas Min', priceAdjustment: PG_BIGINT_MIN }).success,
        true,
        'Seharusnya menerima PG signed bigint min',
      );
      assert.equal(
        createVariantSchema.safeParse({ name: 'Batas Max', priceAdjustment: PG_BIGINT_MAX }).success,
        true,
        'Seharusnya menerima PG signed bigint max',
      );
    });

    it('menolak sortOrder, minSelections, maxSelections di luar PG int4 dan preorderLeadDays > 365', () => {
      // createCategorySchema
      assert.equal(
        createCategorySchema.safeParse({ name: 'Kat', slug: 'kat', sortOrder: PG_INT4_OVER_MAX }).success,
        false,
        'createCategorySchema seharusnya menolak sortOrder > PG int4 max',
      );
      assert.equal(
        createCategorySchema.safeParse({ name: 'Kat', slug: 'kat', sortOrder: PG_INT4_UNDER_MIN }).success,
        false,
        'createCategorySchema seharusnya menolak sortOrder < PG int4 min',
      );
      assert.equal(
        createCategorySchema.safeParse({ name: 'Kat', slug: 'kat', sortOrder: PG_INT4_MAX }).success,
        true,
      );
      assert.equal(
        createCategorySchema.safeParse({ name: 'Kat', slug: 'kat', sortOrder: PG_INT4_MIN }).success,
        true,
      );

      // createAddonOptionSchema
      assert.equal(
        createAddonOptionSchema.safeParse({ name: 'Opsi', sortOrder: PG_INT4_OVER_MAX }).success,
        false,
        'createAddonOptionSchema seharusnya menolak sortOrder > PG int4 max',
      );
      assert.equal(
        createAddonOptionSchema.safeParse({ name: 'Opsi', sortOrder: PG_INT4_UNDER_MIN }).success,
        false,
        'createAddonOptionSchema seharusnya menolak sortOrder < PG int4 min',
      );

      // createAddonGroupSchema
      assert.equal(
        createAddonGroupSchema.safeParse({ name: 'Grup', sortOrder: PG_INT4_OVER_MAX }).success,
        false,
        'createAddonGroupSchema seharusnya menolak sortOrder > PG int4 max',
      );
      assert.equal(
        createAddonGroupSchema.safeParse({ name: 'Grup', sortOrder: PG_INT4_UNDER_MIN }).success,
        false,
        'createAddonGroupSchema seharusnya menolak sortOrder < PG int4 min',
      );
      assert.equal(
        createAddonGroupSchema.safeParse({
          name: 'Grup',
          displayType: 'checkbox',
          minSelections: PG_INT4_OVER_MAX,
          maxSelections: PG_INT4_OVER_MAX,
        }).success,
        false,
        'createAddonGroupSchema seharusnya menolak minSelections/maxSelections > PG int4 max',
      );
      assert.equal(
        createAddonGroupSchema.safeParse({
          name: 'Grup',
          displayType: 'checkbox',
          minSelections: 0,
          maxSelections: PG_INT4_OVER_MAX,
        }).success,
        false,
        'createAddonGroupSchema seharusnya menolak maxSelections > PG int4 max',
      );

      // createProductSchema
      assert.equal(
        createProductSchema.safeParse(makeValidProductPayload({ sortOrder: PG_INT4_OVER_MAX })).success,
        false,
        'createProductSchema seharusnya menolak sortOrder > PG int4 max',
      );
      assert.equal(
        createProductSchema.safeParse(makeValidProductPayload({ sortOrder: PG_INT4_UNDER_MIN })).success,
        false,
        'createProductSchema seharusnya menolak sortOrder < PG int4 min',
      );
      assert.equal(
        createProductSchema.safeParse(makeValidProductPayload({ preorderLeadDays: 366 })).success,
        false,
        'createProductSchema seharusnya menolak preorderLeadDays > 365',
      );
      assert.equal(
        createProductSchema.safeParse(makeValidProductPayload({ preorderLeadDays: 365 })).success,
        true,
        'createProductSchema seharusnya menerima preorderLeadDays = 365',
      );

      // reorderProductsSchema
      assert.equal(
        reorderProductsSchema.safeParse({
          items: [{ id: UUID_1, sortOrder: PG_INT4_OVER_MAX }],
        }).success,
        false,
        'reorderProductsSchema seharusnya menolak sortOrder > PG int4 max',
      );
      assert.equal(
        reorderProductsSchema.safeParse({
          items: [{ id: UUID_1, sortOrder: PG_INT4_MAX }],
        }).success,
        true,
      );
    });

    it('catalogQuerySchema menolak page > 10000 dan menerima page = 10000', () => {
      assert.equal(
        catalogQuerySchema.safeParse({ page: '10001' }).success,
        false,
        'Seharusnya menolak page = 10001',
      );
      assert.equal(
        catalogQuerySchema.safeParse({ page: '9999999999' }).success,
        false,
        'Seharusnya menolak page = 9999999999',
      );
      assert.equal(
        catalogQuerySchema.safeParse({ page: '10000' }).success,
        true,
        'Seharusnya tetap menerima page = 10000',
      );
    });
  });

  describe('[SEC-3B-05] Array Input Upper-Bounds', () => {
    it('createProductSchema & atomicUpdateProductSchema menolak variants > 50 dan addonGroups > 30', () => {
      const variants51 = Array.from({ length: 51 }, (_, i) => ({
        name: `Varian ${i + 1}`,
        priceAdjustment: '0',
      }));
      const variants50 = variants51.slice(0, 50);

      assert.equal(
        createProductSchema.safeParse(makeValidProductPayload({ variants: variants51 })).success,
        false,
        'createProductSchema seharusnya menolak 51 variants',
      );
      assert.equal(
        atomicUpdateProductSchema.safeParse({ variants: variants51 }).success,
        false,
        'atomicUpdateProductSchema seharusnya menolak 51 variants',
      );
      assert.equal(
        createProductSchema.safeParse(makeValidProductPayload({ variants: variants50 })).success,
        true,
        'createProductSchema seharusnya menerima 50 variants',
      );

      const addonGroups31 = Array.from({ length: 31 }, (_, i) => ({
        name: `Grup ${i + 1}`,
      }));
      const addonGroups30 = addonGroups31.slice(0, 30);

      assert.equal(
        createProductSchema.safeParse(makeValidProductPayload({ addonGroups: addonGroups31 })).success,
        false,
        'createProductSchema seharusnya menolak 31 addonGroups',
      );
      assert.equal(
        atomicUpdateProductSchema.safeParse({ addonGroups: addonGroups31 }).success,
        false,
        'atomicUpdateProductSchema seharusnya menolak 31 addonGroups',
      );
      assert.equal(
        createProductSchema.safeParse(makeValidProductPayload({ addonGroups: addonGroups30 })).success,
        true,
        'createProductSchema seharusnya menerima 30 addonGroups',
      );
    });

    it('createAddonGroupSchema & atomicAddonGroupItemSchema menolak options > 50, visibleVariantIds > 50, dan elemen > 120 char', () => {
      const options51 = Array.from({ length: 51 }, (_, i) => ({
        name: `Opsi ${i + 1}`,
      }));
      const options50 = options51.slice(0, 50);

      assert.equal(
        createAddonGroupSchema.safeParse({ name: 'Topping', options: options51 }).success,
        false,
        'createAddonGroupSchema seharusnya menolak 51 options',
      );
      assert.equal(
        atomicAddonGroupItemSchema.safeParse({ name: 'Topping', options: options51 }).success,
        false,
        'atomicAddonGroupItemSchema seharusnya menolak 51 options',
      );
      assert.equal(
        createAddonGroupSchema.safeParse({ name: 'Topping', options: options50 }).success,
        true,
        'createAddonGroupSchema seharusnya menerima 50 options',
      );

      const visible51 = Array.from({ length: 51 }, (_, i) => `var-${i + 1}`);
      const visible50 = visible51.slice(0, 50);

      assert.equal(
        createAddonGroupSchema.safeParse({ name: 'Topping', visibleVariantIds: visible51 }).success,
        false,
        'createAddonGroupSchema seharusnya menolak 51 visibleVariantIds',
      );
      assert.equal(
        atomicAddonGroupItemSchema.safeParse({ name: 'Topping', visibleVariantIds: visible51 }).success,
        false,
        'atomicAddonGroupItemSchema seharusnya menolak 51 visibleVariantIds',
      );
      assert.equal(
        createAddonGroupSchema.safeParse({ name: 'Topping', visibleVariantIds: visible50 }).success,
        true,
        'createAddonGroupSchema seharusnya menerima 50 visibleVariantIds',
      );

      const longId121 = 'a'.repeat(121);
      const okId120 = 'a'.repeat(120);

      assert.equal(
        createAddonGroupSchema.safeParse({ name: 'Topping', visibleVariantIds: [longId121] }).success,
        false,
        'createAddonGroupSchema seharusnya menolak elemen visibleVariantIds 121 karakter',
      );
      assert.equal(
        atomicAddonGroupItemSchema.safeParse({ name: 'Topping', visibleVariantIds: [longId121] }).success,
        false,
        'atomicAddonGroupItemSchema seharusnya menolak elemen visibleVariantIds 121 karakter',
      );
      assert.equal(
        createAddonGroupSchema.safeParse({ name: 'Topping', visibleVariantIds: [okId120] }).success,
        true,
        'createAddonGroupSchema seharusnya menerima elemen visibleVariantIds 120 karakter',
      );
    });
  });

  describe('[BUG-3B-05] Duplikasi id pada addonGroups & options di atomicUpdateProductSchema', () => {
    it('menolak addonGroups yang memiliki dua grup dengan id UUID sama', () => {
      const res = atomicUpdateProductSchema.safeParse({
        addonGroups: [
          { id: UUID_1, name: 'Grup A', options: [] },
          { id: UUID_1, name: 'Grup B', options: [] },
        ],
      });
      assert.equal(res.success, false, 'Seharusnya menolak duplikasi id pada addonGroups');
    });

    it('menolak options dengan id UUID sama di dalam satu grup maupun lintas grup', () => {
      const dupInSameGroup = atomicUpdateProductSchema.safeParse({
        addonGroups: [
          {
            id: UUID_1,
            name: 'Grup A',
            options: [
              { id: UUID_3, name: 'Opsi 1' },
              { id: UUID_3, name: 'Opsi 2' },
            ],
          },
        ],
      });
      assert.equal(dupInSameGroup.success, false, 'Seharusnya menolak duplikasi id opsi di dalam satu grup');

      const dupAcrossGroups = atomicUpdateProductSchema.safeParse({
        addonGroups: [
          {
            id: UUID_1,
            name: 'Grup A',
            options: [{ id: UUID_3, name: 'Opsi 1' }],
          },
          {
            id: UUID_2,
            name: 'Grup B',
            options: [{ id: UUID_3, name: 'Opsi 2' }],
          },
        ],
      });
      assert.equal(dupAcrossGroups.success, false, 'Seharusnya menolak duplikasi id opsi lintas grup');

      const distinctIds = atomicUpdateProductSchema.safeParse({
        addonGroups: [
          {
            id: UUID_1,
            name: 'Grup A',
            options: [{ id: UUID_3, name: 'Opsi 1' }],
          },
          {
            id: UUID_2,
            name: 'Grup B',
            options: [{ id: UUID_4, name: 'Opsi 2' }, { name: 'Opsi Baru Tanpa ID' }],
          },
        ],
      });
      assert.equal(distinctIds.success, true, 'Seharusnya menerima id addonGroups & options yang unik');
    });
  });

  describe('[BUG-3B-04] Konsistensi isPreorder & poBatchId', () => {
    it('createProductSchema, updateProductSchema, dan atomicUpdateProductSchema menolak isPreorder: false dengan poBatchId UUID', () => {
      assert.equal(
        createProductSchema.safeParse(
          makeValidProductPayload({ isPreorder: false, poBatchId: UUID_1 }),
        ).success,
        false,
        'createProductSchema seharusnya menolak isPreorder: false dengan poBatchId',
      );
      assert.equal(
        updateProductSchema.safeParse({ isPreorder: false, poBatchId: UUID_1 }).success,
        false,
        'updateProductSchema seharusnya menolak isPreorder: false dengan poBatchId',
      );
      assert.equal(
        atomicUpdateProductSchema.safeParse({ isPreorder: false, poBatchId: UUID_1 }).success,
        false,
        'atomicUpdateProductSchema seharusnya menolak isPreorder: false dengan poBatchId',
      );
    });

    it('tetap menerima isPreorder: true dengan poBatchId UUID serta isPreorder: false dengan poBatchId null/undefined', () => {
      assert.equal(
        createProductSchema.safeParse(
          makeValidProductPayload({ isPreorder: true, poBatchId: UUID_1 }),
        ).success,
        true,
      );
      assert.equal(
        updateProductSchema.safeParse({ isPreorder: true, poBatchId: UUID_1 }).success,
        true,
      );
      assert.equal(
        atomicUpdateProductSchema.safeParse({ isPreorder: true, poBatchId: UUID_1 }).success,
        true,
      );

      assert.equal(
        createProductSchema.safeParse(
          makeValidProductPayload({ isPreorder: false, poBatchId: null }),
        ).success,
        true,
      );
      assert.equal(
        createProductSchema.safeParse(
          makeValidProductPayload({ isPreorder: false, poBatchId: undefined }),
        ).success,
        true,
      );
      assert.equal(
        updateProductSchema.safeParse({ isPreorder: false, poBatchId: null }).success,
        true,
      );
      assert.equal(
        atomicUpdateProductSchema.safeParse({ isPreorder: false, poBatchId: undefined }).success,
        true,
      );
    });
  });
});
