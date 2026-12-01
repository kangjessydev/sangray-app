import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidSafeImageUrl,
  businessProfileSettingsSchema,
  storeDayScheduleSchema,
  businessHoursSchema,
  businessExceptionSchema,
  pickupSlotRulesSchema,
  deliveryOperationsSettingsSchema,
  normalizePaymentChannelSettings,
} from './operations.dto';

const VALID_PNG_BASE64 =
  'data:image/png;base64,' +
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]).toString('base64');

describe('Batch 2A-1 Adversarial & Hardening — operations.dto.ts', () => {
  describe('1. isValidSafeImageUrl ([SEC-2A-01], [SEC-2A-02])', () => {
    it('menolak SSRF/private/loopback/metadata hosts (IPv4, IPv6, hostname internal)', () => {
      const maliciousUrls = [
        'https://127.0.0.1/a.png',
        'https://169.254.169.254/latest/meta-data/',
        'https://10.0.0.1/a.png',
        'https://172.16.0.1/a.png',
        'https://192.168.1.1/a.png',
        'https://0.0.0.0/a.png',
        'https://localhost/a.png',
        'https://api.internal/a.png',
        'https://printer.local/a.png',
        'https://[::1]/a.png',
        'https://[::ffff:127.0.0.1]/a.png',
        'https://[fc00::1]/a.png',
        'https://[fe80::1]/a.png',
      ];

      for (const url of maliciousUrls) {
        assert.equal(isValidSafeImageUrl(url), false, `Seharusnya menolak SSRF URL: ${url}`);
      }
    });

    it('menolak URL dengan credentials (user:pass@ atau user@)', () => {
      assert.equal(isValidSafeImageUrl('https://user:pass@cdn.example.com/a.png'), false);
      assert.equal(isValidSafeImageUrl('https://admin@cdn.example.com/a.png'), false);
    });

    it('menolak path traversal, protocol-relative, dan backslash', () => {
      const badPaths = [
        '/uploads/../secret.png',
        '/uploads/%2e%2e/secret.png',
        '/uploads/a/../../etc/passwd',
        '//evil.com/a.png',
        '/uploads\\a.png',
      ];

      for (const p of badPaths) {
        assert.equal(isValidSafeImageUrl(p), false, `Seharusnya menolak path berbahaya: ${p}`);
      }
    });

    it('menolak URL oversized, Base64 dengan spasi/newline, Base64 oversized, skema berbahaya & SVG', () => {
      assert.equal(
        isValidSafeImageUrl(`https://cdn.example.com/${'a'.repeat(2100)}`),
        false,
        'URL > 2048 karakter harus ditolak',
      );

      const spacedBase64 = VALID_PNG_BASE64.slice(0, 30) + ' ' + VALID_PNG_BASE64.slice(30);
      assert.equal(isValidSafeImageUrl(spacedBase64), false, 'Base64 dengan spasi harus ditolak');

      const newlineBase64 = VALID_PNG_BASE64.slice(0, 30) + '\n' + VALID_PNG_BASE64.slice(30);
      assert.equal(isValidSafeImageUrl(newlineBase64), false, 'Base64 dengan newline harus ditolak');

      const oversizedPayload = Buffer.alloc(1024, 0x41);
      oversizedPayload[0] = 0x89;
      oversizedPayload[1] = 0x50;
      oversizedPayload[2] = 0x4e;
      oversizedPayload[3] = 0x47;
      oversizedPayload[4] = 0x0d;
      oversizedPayload[5] = 0x0a;
      oversizedPayload[6] = 0x1a;
      oversizedPayload[7] = 0x0a;
      const oversizedDataUrl = `data:image/png;base64,${oversizedPayload.toString('base64')}`;
      assert.equal(
        isValidSafeImageUrl(oversizedDataUrl, 512),
        false,
        'Base64 melebihi maxDecodedBytes harus ditolak',
      );

      assert.equal(isValidSafeImageUrl('javascript:alert(1)'), false);
      assert.equal(isValidSafeImageUrl('http://cdn.example.com/a.png'), false);
      assert.equal(
        isValidSafeImageUrl(`data:image/svg+xml;base64,${Buffer.from('<svg/>').toString('base64')}`),
        false,
      );
    });

    it('menerima input gambar yang valid ("", /uploads/..., https://..., dan Base64 PNG valid)', () => {
      assert.equal(isValidSafeImageUrl(''), true);
      assert.equal(isValidSafeImageUrl('/uploads/qris-1.png'), true);
      assert.equal(isValidSafeImageUrl('https://cdn.example.com/img.png'), true);
      assert.equal(isValidSafeImageUrl(VALID_PNG_BASE64), true);
    });
  });

  describe('2. businessProfileSettingsSchema.mapsUrl ([SEC-2A-03])', () => {
    const baseProfile = {
      storeName: 'Sangray',
      outletAddress: 'Jl. Sukaramai no.111',
      cashierWhatsapp: '6281234567890',
    };

    it('menolak http://, domain phishing, credentials, dan javascript:', () => {
      const badMaps = [
        'http://maps.google.com/?q=-7,107',
        'https://evil.example.com/phish',
        'https://user:pass@maps.google.com/?q=1,2',
        'javascript:alert(1)',
      ];
      for (const mapsUrl of badMaps) {
        const res = businessProfileSettingsSchema.safeParse({ ...baseProfile, mapsUrl });
        assert.equal(res.success, false, `Seharusnya menolak mapsUrl: ${mapsUrl}`);
      }
    });

    it('menerima mapsUrl kosong dan domain peta yang diizinkan via HTTPS', () => {
      const goodMaps = [
        '',
        'https://maps.google.com/?q=-7.02,107.54',
        'https://maps.app.goo.gl/abc123',
        'https://www.google.com/maps/place/Sangray',
        'https://www.openstreetmap.org/?mlat=-7.02&mlon=107.54',
      ];
      for (const mapsUrl of goodMaps) {
        const res = businessProfileSettingsSchema.safeParse({ ...baseProfile, mapsUrl });
        assert.equal(res.success, true, `Seharusnya menerima mapsUrl: ${mapsUrl}`);
      }
    });
  });

  describe('3. Validasi Jadwal, Kalender & Upper-Bound ([BUG-2A-02], [BUG-2A-07], [SEC-2A-08])', () => {
    it('storeDayScheduleSchema mendukung closesNextDay secara konsisten', () => {
      const validOvernight = storeDayScheduleSchema.safeParse({
        day: 5,
        label: 'Jumat',
        isOpen: true,
        closesNextDay: true,
        openTime: '18:00',
        closeTime: '02:00',
      });
      assert.equal(validOvernight.success, true);

      const invalidSameDay = storeDayScheduleSchema.safeParse({
        day: 5,
        label: 'Jumat',
        isOpen: true,
        closesNextDay: false,
        openTime: '18:00',
        closeTime: '02:00',
      });
      assert.equal(invalidSameDay.success, false);

      const invalidOvernightSameDay = storeDayScheduleSchema.safeParse({
        day: 5,
        label: 'Jumat',
        isOpen: true,
        closesNextDay: true,
        openTime: '09:00',
        closeTime: '22:00',
      });
      assert.equal(invalidOvernightSameDay.success, false);

      const invalidOvernightEqual = storeDayScheduleSchema.safeParse({
        day: 5,
        label: 'Jumat',
        isOpen: true,
        closesNextDay: true,
        openTime: '18:00',
        closeTime: '18:00',
      });
      assert.equal(invalidOvernightEqual.success, false);
    });

    it('businessHoursSchema memvalidasi urutan jam buka/tutup sesuai closesNextDay', () => {
      assert.equal(
        businessHoursSchema.safeParse({
          dayOfWeek: 1,
          isClosed: false,
          closesNextDay: false,
          openTime: '22:00',
          closeTime: '09:00',
        }).success,
        false,
      );

      assert.equal(
        businessHoursSchema.safeParse({
          dayOfWeek: 5,
          isClosed: false,
          closesNextDay: true,
          openTime: '18:00',
          closeTime: '02:00',
        }).success,
        true,
      );

      assert.equal(
        businessHoursSchema.safeParse({
          dayOfWeek: 5,
          isClosed: false,
          closesNextDay: true,
          openTime: '09:00',
          closeTime: '22:00',
        }).success,
        false,
      );
    });

    it('businessExceptionSchema menolak tanggal kalender palsu & jam terbalik saat !closesNextDay', () => {
      for (const badDate of ['2026-02-31', '2026-02-29', '2026-04-31', '2026-13-01']) {
        const res = businessExceptionSchema.safeParse({
          exceptionDate: badDate,
          isClosed: true,
        });
        assert.equal(res.success, false, `Seharusnya menolak tanggal palsu: ${badDate}`);
      }

      assert.equal(
        businessExceptionSchema.safeParse({
          exceptionDate: '2024-02-29',
          isClosed: true,
        }).success,
        true,
        'Tahun kabisat 2024-02-29 harus diterima',
      );

      assert.equal(
        businessExceptionSchema.safeParse({
          exceptionDate: '2026-05-01',
          isClosed: false,
          closesNextDay: false,
          openTime: '20:00',
          closeTime: '10:00',
        }).success,
        false,
      );
    });

    it('pickupSlotRulesSchema menolak nilai di atas batas (N+1) dan menerima batas (N)', () => {
      assert.equal(
        pickupSlotRulesSchema.safeParse({
          intervalMinutes: 241,
          preparationBufferMinutes: 15,
          advanceBookingDays: 7,
        }).success,
        false,
      );
      assert.equal(
        pickupSlotRulesSchema.safeParse({
          intervalMinutes: 30,
          preparationBufferMinutes: 481,
          advanceBookingDays: 7,
        }).success,
        false,
      );
      assert.equal(
        pickupSlotRulesSchema.safeParse({
          intervalMinutes: 30,
          preparationBufferMinutes: 15,
          advanceBookingDays: 31,
        }).success,
        false,
      );
      assert.equal(
        pickupSlotRulesSchema.safeParse({
          intervalMinutes: 30,
          preparationBufferMinutes: 15,
          advanceBookingDays: 1000,
        }).success,
        false,
      );

      assert.equal(
        pickupSlotRulesSchema.safeParse({
          intervalMinutes: 240,
          preparationBufferMinutes: 480,
          advanceBookingDays: 30,
        }).success,
        true,
      );
    });

    it('deliveryOperationsSettingsSchema membatasi courierActiveSlots maksimal 24 item', () => {
      const tooMany = Array.from({ length: 25 }, (_, i) => `slot-${i + 1}`);
      assert.equal(
        deliveryOperationsSettingsSchema.safeParse({ courierActiveSlots: tooMany }).success,
        false,
      );

      const exactMax = Array.from({ length: 24 }, (_, i) => `slot-${i + 1}`);
      assert.equal(
        deliveryOperationsSettingsSchema.safeParse({ courierActiveSlots: exactMax }).success,
        true,
      );
    });
  });

  describe('4. normalizePaymentChannelSettings ([SEC-2A-09], [BUG-2A-11])', () => {
    it('membuang qrisImageUrl berbahaya / SSRF menjadi null dan mempertahankan URL valid', () => {
      assert.equal(
        normalizePaymentChannelSettings({ qrisImageUrl: 'javascript:alert(1)' }).qrisImageUrl,
        null,
      );
      assert.equal(
        normalizePaymentChannelSettings({ qrisImageUrl: 'https://127.0.0.1/qris.png' }).qrisImageUrl,
        null,
      );
      assert.equal(
        normalizePaymentChannelSettings({ qrisImageUrl: 'https://cdn.example.com/qris.png' }).qrisImageUrl,
        'https://cdn.example.com/qris.png',
      );
      assert.equal(
        normalizePaymentChannelSettings({ qrisImageUrl: '/uploads/qris.png' }).qrisImageUrl,
        '/uploads/qris.png',
      );
    });

    it('membaca flag enabled dari skema nested legacy bankTransfer / gopayQris', () => {
      const normalized = normalizePaymentChannelSettings({
        bankTransfer: { enabled: false },
        gopayQris: { enabled: false },
      });
      assert.equal(normalized.bankTransferEnabled, false);
      assert.equal(normalized.qrisEnabled, false);
    });
  });
});
