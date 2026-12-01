import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException } from '@nestjs/common';
import {
  atomicUpdateProductSchema,
  createAddonGroupSchema,
  createCategorySchema,
  createProductSchema,
  reorderProductsSchema,
  updateAddonGroupSchema,
  updateProductSchema,
  validateOriginalPriceRule,
  validateVariantEffectivePrice,
} from './catalog.dto';
import { escapeIlikePattern, resolveVisibleVariantIds } from './catalog.repository';

// 1x1 PNG valid (magic bytes 89 50 4E 47 0D 0A 1A 0A)
const VALID_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('Catalog Integrity — Fix-7 Unit Tests', () => {
  describe('F-C12: Validasi imagePath (Safe URL & Base64 Raster Magic Bytes)', () => {
    it('menerima path relatif aman, URL https://, dan Base64 PNG valid', () => {
      for (const imagePath of [
        '/assets/kopi.webp',
        'https://cdn.sangray.id/menu/kopi.jpg',
        VALID_PNG_DATA_URL,
        null,
      ]) {
        const res = createProductSchema.safeParse({
          name: 'Kopi Aren',
          slug: 'kopi-aren',
          price: '20000',
          imagePath,
        });
        assert.equal(res.success, true, `Seharusnya menerima imagePath: ${String(imagePath)}`);
      }
    });

    it('menolak javascript:, data:text/html, data:image/svg+xml, //evil.com, http://, dan PNG palsu', () => {
      const badValues = [
        'javascript:alert(1)',
        'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
        'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
        '//evil.com/xss.png',
        'http://insecure.example.com/kopi.jpg',
        'data:image/png;base64,Tm90QVJlYWxQTkc=',
      ];

      for (const bad of badValues) {
        const prodRes = createProductSchema.safeParse({
          name: 'Kopi',
          slug: 'kopi',
          price: '20000',
          imagePath: bad,
        });
        assert.equal(prodRes.success, false, `Produk seharusnya menolak imagePath: ${bad}`);

        const catRes = createCategorySchema.safeParse({
          name: 'Kategori',
          slug: 'kategori',
          imagePath: bad,
        });
        assert.equal(catRes.success, false, `Kategori seharusnya menolak imagePath: ${bad}`);
      }
    });
  });

  describe('F-M16 & F-H15: poBatchId, originalPrice > price, Harga Varian & Case-Insensitive Uniqueness', () => {
    it('menerima poBatchId UUID valid dan menolak non-UUID pada create/update/atomic product', () => {
      const validUuid = '11111111-1111-4111-8111-111111111111';
      assert.equal(
        createProductSchema.safeParse({
          name: 'PO Kopi',
          slug: 'po-kopi',
          price: '50000',
          poBatchId: validUuid,
        }).success,
        true,
      );
      assert.equal(
        createProductSchema.safeParse({
          name: 'PO Kopi',
          slug: 'po-kopi',
          price: '50000',
          poBatchId: 'not-a-uuid',
        }).success,
        false,
      );
      assert.equal(
        updateProductSchema.safeParse({ poBatchId: validUuid }).success,
        true,
      );
      assert.equal(
        atomicUpdateProductSchema.safeParse({ poBatchId: null }).success,
        true,
      );
    });

    it('menolak originalPrice <= price dan menerima originalPrice > price', () => {
      assert.equal(
        createProductSchema.safeParse({
          name: 'Latte',
          slug: 'latte',
          price: '25000',
          originalPrice: '25000',
        }).success,
        false,
      );
      assert.equal(
        createProductSchema.safeParse({
          name: 'Latte',
          slug: 'latte',
          price: '25000',
          originalPrice: '20000',
        }).success,
        false,
      );
      assert.equal(
        createProductSchema.safeParse({
          name: 'Latte',
          slug: 'latte',
          price: '25000',
          originalPrice: '30000',
        }).success,
        true,
      );
      assert.notEqual(validateOriginalPriceRule(20000n, 20000n), null);
      assert.equal(validateOriginalPriceRule(20000n, 25000n), null);
    });

    it('menolak varian dengan harga efektif negatif dan duplikat nama case-insensitive', () => {
      const negVariant = createProductSchema.safeParse({
        name: 'Americano',
        slug: 'americano',
        price: '15000',
        variants: [{ name: 'Mini', priceAdjustment: '-20000' }],
      });
      assert.equal(negVariant.success, false);

      const zeroEffective = createProductSchema.safeParse({
        name: 'Americano',
        slug: 'americano',
        price: '15000',
        variants: [{ name: 'Promo Gratis', priceAdjustment: '-15000' }],
      });
      assert.equal(zeroEffective.success, true);

      const dupCase = createProductSchema.safeParse({
        name: 'Americano',
        slug: 'americano',
        price: '15000',
        variants: [
          { name: 'Iced', priceAdjustment: '0' },
          { name: 'iced', priceAdjustment: '2000' },
        ],
      });
      assert.equal(dupCase.success, false);

      assert.notEqual(validateVariantEffectivePrice(15000n, 'Mini', -16000n), null);
      assert.equal(validateVariantEffectivePrice(15000n, 'Mini', -15000n), null);
    });
  });

  describe('F-H17: Integritas Add-on Group & resolveVisibleVariantIds', () => {
    it('menolak radio/tab dengan maxSelections > 1 dan menerima checkbox dengan maxSelections > 1', () => {
      assert.equal(
        createAddonGroupSchema.safeParse({
          name: 'Gula',
          displayType: 'radio',
          minSelections: 1,
          maxSelections: 2,
          options: [
            { name: 'Less', price: '0' },
            { name: 'Normal', price: '0' },
          ],
        }).success,
        false,
      );

      assert.equal(
        createAddonGroupSchema.safeParse({
          name: 'Es',
          displayType: 'tab',
          minSelections: 0,
          maxSelections: 2,
        }).success,
        false,
      );

      assert.equal(
        updateAddonGroupSchema.safeParse({
          displayType: 'radio',
          maxSelections: 3,
        }).success,
        false,
      );

      const checkboxValid = createAddonGroupSchema.safeParse({
        name: 'Topping',
        displayType: 'checkbox',
        minSelections: 1,
        maxSelections: 3,
        options: [{ name: 'Jelly', price: '4000' }],
      });
      assert.equal(checkboxValid.success, true);
    });

    it('menolak grup addon jika jumlah opsi < minSelections', () => {
      const insufficient = createAddonGroupSchema.safeParse({
        name: 'Pilih 2 Topping',
        displayType: 'checkbox',
        minSelections: 2,
        maxSelections: 3,
        options: [{ name: 'Satu Saja', price: '3000' }],
      });
      assert.equal(insufficient.success, false);
    });

    it('meresolusi visibleVariantIds via UUID, clientKey, atau nama varian dan menolak referensi asing', () => {
      const idIced = '11111111-1111-4111-8111-111111111111';
      const lookup = new Map<string, string>([
        [idIced, idIced],
        ['var-iced', idIced],
        ['iced', idIced],
      ]);

      assert.deepEqual(resolveVisibleVariantIds(['var-iced', 'Iced'], lookup, 'Es Batu'), [idIced]);
      assert.equal(resolveVisibleVariantIds([], lookup, 'Es Batu'), null);
      assert.equal(resolveVisibleVariantIds(null, lookup, 'Es Batu'), null);

      assert.throws(
        () => resolveVisibleVariantIds(['var-unknown'], lookup, 'Es Batu'),
        BadRequestException,
      );
    });
  });

  describe('F-C16, F-M17, F-L11: Strictness, Reorder Schema & Escape ILIKE', () => {
    it('reorderProductsSchema menolak duplikat id, sortOrder negatif, dan field asing', () => {
      const id1 = '11111111-1111-4111-8111-111111111111';
      const id2 = '22222222-2222-4222-8222-222222222222';

      assert.equal(
        reorderProductsSchema.safeParse({
          items: [
            { id: id1, sortOrder: 0 },
            { id: id2, sortOrder: 1 },
          ],
        }).success,
        true,
      );

      assert.equal(
        reorderProductsSchema.safeParse({
          items: [
            { id: id1, sortOrder: 0 },
            { id: id1, sortOrder: 1 },
          ],
        }).success,
        false,
      );

      assert.equal(
        reorderProductsSchema.safeParse({
          items: [{ id: id1, sortOrder: -1 }],
        }).success,
        false,
      );

      assert.equal(
        reorderProductsSchema.safeParse({
          items: [{ id: id1, sortOrder: 1 }],
          extraField: true,
        }).success,
        false,
      );
    });

    it('atomicUpdateProductSchema menolak field tidak dikenal (.strict())', () => {
      const res = atomicUpdateProductSchema.safeParse({
        name: 'Updated',
        unknownProp: 'hack',
      });
      assert.equal(res.success, false);
    });

    it('escapeIlikePattern meng-escape karakter %, _, dan \\', () => {
      assert.equal(escapeIlikePattern('100% kopi_aren\\baru'), '100\\% kopi\\_aren\\\\baru');
      assert.equal(escapeIlikePattern('%'), '\\%');
      assert.equal(escapeIlikePattern('_'), '\\_');
    });
  });
});
