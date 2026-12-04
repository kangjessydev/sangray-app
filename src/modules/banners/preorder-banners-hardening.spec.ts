import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createPoBatchSchema,
  isDeliveryDateOnOrAfterClose,
  isValidCalendarDate,
  updatePoBatchSchema,
} from '../preorder/preorder.dto';
import {
  createBannerSchema,
  isValidInternalTargetPath,
  MAX_BANNER_CONTENT_LENGTH,
  updateBannerSchema,
} from './banners.dto';

const VALID_1X1_PNG_BASE64 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

describe('Fix-8 — Pre-Order & Banner Hardening Unit Tests', () => {
  describe('Preorder DTO & Calendar Date Validation (F-C15, F-H16)', () => {
    it('isValidCalendarDate menerima tanggal kalender riil dan menolak tanggal mustahil', () => {
      assert.equal(isValidCalendarDate('2026-02-28'), true);
      assert.equal(isValidCalendarDate('2028-02-29'), true); // tahun kabisat
      assert.equal(isValidCalendarDate('2026-12-31'), true);

      assert.equal(isValidCalendarDate('2026-02-29'), false); // bukan kabisat
      assert.equal(isValidCalendarDate('2026-02-31'), false);
      assert.equal(isValidCalendarDate('2026-04-31'), false);
      assert.equal(isValidCalendarDate('2026-13-01'), false);
      assert.equal(isValidCalendarDate('2026-00-10'), false);
      assert.equal(isValidCalendarDate('not-a-date'), false);
    });

    it('isDeliveryDateOnOrAfterClose memvalidasi tanggal pengiriman WIB terhadap orderClosesAt', () => {
      // Sama hari WIB (15:00 WIB <= 23:59:59.999 WIB)
      assert.equal(
        isDeliveryDateOnOrAfterClose('2026-12-25', '2026-12-25T15:00:00+07:00'),
        true,
      );
      // Hari berikutnya
      assert.equal(
        isDeliveryDateOnOrAfterClose('2026-12-26', '2026-12-25T15:00:00+07:00'),
        true,
      );
      // Hari sebelumnya ditolak
      assert.equal(
        isDeliveryDateOnOrAfterClose('2026-12-24', '2026-12-25T15:00:00+07:00'),
        false,
      );
      // 2026-12-25T18:00:00Z = 2026-12-26T01:00:00+07:00 (sudah tanggal 26 WIB) -> delivery 25 ditolak
      assert.equal(
        isDeliveryDateOnOrAfterClose('2026-12-25', '2026-12-25T18:00:00Z'),
        false,
      );
    });

    it('createPoBatchSchema menerima payload valid dan menolak unknown field (.strict())', () => {
      const valid = createPoBatchSchema.safeParse({
        name: 'Batch Natal 2026',
        orderOpensAt: '2026-12-01T00:00:00.000Z',
        orderClosesAt: '2026-12-20T10:00:00.000Z',
        deliveryDate: '2026-12-25',
        maxQuota: 50,
        isActive: true,
      });
      assert.equal(valid.success, true);

      const withExtra = createPoBatchSchema.safeParse({
        name: 'Batch Natal 2026',
        orderOpensAt: '2026-12-01T00:00:00.000Z',
        orderClosesAt: '2026-12-20T10:00:00.000Z',
        deliveryDate: '2026-12-25',
        unexpectedField: 'hack',
      });
      assert.equal(withExtra.success, false);
    });

    it('createPoBatchSchema menolak deliveryDate mustahil, orderClosesAt <= orderOpensAt, deliveryDate < orderClosesAt, dan maxQuota <= 0', () => {
      const badDate = createPoBatchSchema.safeParse({
        name: 'Batch Mustahil',
        orderOpensAt: '2026-02-01T00:00:00.000Z',
        orderClosesAt: '2026-02-20T00:00:00.000Z',
        deliveryDate: '2026-02-31',
      });
      assert.equal(badDate.success, false);

      const badWindow = createPoBatchSchema.safeParse({
        name: 'Batch Terbalik',
        orderOpensAt: '2026-12-20T10:00:00.000Z',
        orderClosesAt: '2026-12-20T10:00:00.000Z',
        deliveryDate: '2026-12-25',
      });
      assert.equal(badWindow.success, false);

      const earlyDelivery = createPoBatchSchema.safeParse({
        name: 'Batch Pengiriman Sebelum Tutup',
        orderOpensAt: '2026-12-01T00:00:00.000Z',
        orderClosesAt: '2026-12-20T10:00:00.000Z',
        deliveryDate: '2026-12-19',
      });
      assert.equal(earlyDelivery.success, false);

      const zeroQuota = createPoBatchSchema.safeParse({
        name: 'Batch Kuota Nol',
        orderOpensAt: '2026-12-01T00:00:00.000Z',
        orderClosesAt: '2026-12-20T10:00:00.000Z',
        deliveryDate: '2026-12-25',
        maxQuota: 0,
      });
      assert.equal(zeroQuota.success, false);
    });

    it('updatePoBatchSchema menerapkan .strict() dan validasi lintas-field', () => {
      const unknownField = updatePoBatchSchema.safeParse({
        name: 'Updated Name',
        extraProp: true,
      });
      assert.equal(unknownField.success, false);

      const invalidPair = updatePoBatchSchema.safeParse({
        orderOpensAt: '2026-12-20T10:00:00.000Z',
        orderClosesAt: '2026-12-19T10:00:00.000Z',
      });
      assert.equal(invalidPair.success, false);

      const invalidDate = updatePoBatchSchema.safeParse({
        deliveryDate: '2026-04-31',
      });
      assert.equal(invalidDate.success, false);
    });
  });

  describe('Banners DTO Hardening (F-C13, F-M19)', () => {
    it('isValidInternalTargetPath hanya mengizinkan path internal diawali "/" tunggal', () => {
      assert.equal(isValidInternalTargetPath('/menu'), true);
      assert.equal(isValidInternalTargetPath('/promo/ramadan?ref=home#top'), true);
      assert.equal(isValidInternalTargetPath(''), true);

      assert.equal(isValidInternalTargetPath('//evil.com'), false);
      assert.equal(isValidInternalTargetPath('///evil.com'), false);
      assert.equal(isValidInternalTargetPath('javascript:alert(1)'), false);
      assert.equal(isValidInternalTargetPath('https://evil.com/phish'), false);
      assert.equal(isValidInternalTargetPath('http://evil.com'), false);
      assert.equal(isValidInternalTargetPath('/\\evil.com'), false);
      assert.equal(isValidInternalTargetPath('menu'), false);
    });

    it('createBannerSchema menolak imageUrl berbahaya, targetPath open-redirect, konten berlebih, unknown field, dan endsAt < startsAt', () => {
      const base = {
        title: 'Promo Hemat',
        slug: 'promo-hemat',
      };

      assert.equal(
        createBannerSchema.safeParse({ ...base, imageUrl: 'https://cdn.sangray.id/hero.webp', targetPath: '/menu' }).success,
        true,
      );
      assert.equal(
        createBannerSchema.safeParse({ ...base, imageUrl: VALID_1X1_PNG_BASE64 }).success,
        true,
      );
      assert.equal(
        createBannerSchema.safeParse({ ...base, imageUrl: '/assets/hero.png' }).success,
        true,
      );

      // XSS / SSRF / SVG / protocol-relative imageUrl
      assert.equal(
        createBannerSchema.safeParse({ ...base, imageUrl: 'javascript:alert(1)' }).success,
        false,
      );
      assert.equal(
        createBannerSchema.safeParse({ ...base, imageUrl: 'data:text/html,<script>alert(1)</script>' }).success,
        false,
      );
      assert.equal(
        createBannerSchema.safeParse({ ...base, imageUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' }).success,
        false,
      );
      assert.equal(
        createBannerSchema.safeParse({ ...base, imageUrl: '//evil.com/x.png' }).success,
        false,
      );
      assert.equal(
        createBannerSchema.safeParse({ ...base, imageUrl: 'http://insecure.example.com/a.png' }).success,
        false,
      );

      // targetPath open-redirect / XSS
      assert.equal(
        createBannerSchema.safeParse({ ...base, targetPath: '//evil.com' }).success,
        false,
      );
      assert.equal(
        createBannerSchema.safeParse({ ...base, targetPath: 'javascript:alert(1)' }).success,
        false,
      );

      // content max length
      assert.equal(
        createBannerSchema.safeParse({ ...base, content: 'a'.repeat(MAX_BANNER_CONTENT_LENGTH + 1) }).success,
        false,
      );

      // strict unknown field
      assert.equal(
        createBannerSchema.safeParse({ ...base, injected: 123 }).success,
        false,
      );

      // schedule range endsAt < startsAt
      assert.equal(
        createBannerSchema.safeParse({
          ...base,
          startsAt: '2026-12-20T10:00:00.000Z',
          endsAt: '2026-12-19T10:00:00.000Z',
        }).success,
        false,
      );

      // endsAt == startsAt disallowed (jendela 0 ms)
      assert.equal(
        createBannerSchema.safeParse({
          ...base,
          startsAt: '2026-12-20T10:00:00.000Z',
          endsAt: '2026-12-20T10:00:00.000Z',
        }).success,
        false,
      );
    });

    it('updateBannerSchema menerapkan .strict(), validasi URL/targetPath, dan rentang tanggal', () => {
      assert.equal(
        updateBannerSchema.safeParse({ targetPath: '//evil.com' }).success,
        false,
      );
      assert.equal(
        updateBannerSchema.safeParse({ imageUrl: 'javascript:alert(1)' }).success,
        false,
      );
      assert.equal(
        updateBannerSchema.safeParse({ unknownKey: 'x' }).success,
        false,
      );
      assert.equal(
        updateBannerSchema.safeParse({
          startsAt: '2026-12-20T10:00:00.000Z',
          endsAt: '2026-12-19T10:00:00.000Z',
        }).success,
        false,
      );
      assert.equal(
        updateBannerSchema.safeParse({
          title: 'Banner Baru',
          targetPath: '/promo/baru',
          imageUrl: '/uploads/banner.webp',
        }).success,
        true,
      );
    });
  });
});
