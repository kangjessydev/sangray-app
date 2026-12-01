import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module';
import { BigIntSerializerInterceptor, GlobalExceptionFilter } from '../../common/http.common';
import { DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import { products, promotions } from '../../database/schema';

describe('Banners Module — CMS Relasional & Public Banner Tests', () => {
  let app: INestApplication;
  let baseUrl: string;
  let adminToken: string;
  let db: DrizzleDb;
  let createdBannerId: string;
  let sampleProductId: string;
  let samplePromotionId: string;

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

    // Ambil token admin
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

    // Ambil sampel product dan promotion
    const [p] = await db.select().from(products).limit(1);
    if (p) sampleProductId = p.id;

    const [pr] = await db.select().from(promotions).limit(1);
    if (pr) samplePromotionId = pr.id;
  });

  after(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('Admin Banners Management (CRUD)', () => {
    it('menolak akses admin banners tanpa token (401)', async () => {
      const res = await fetch(`${baseUrl}/admin/banners`);
      assert.equal(res.status, 401);
    });

    it('membuat banner promosi baru via admin endpoint (201)', async () => {
      const payload = {
        title: 'Spesial Akhir Pekan Ceria',
        slug: 'spesial-akhir-pekan-ceria',
        imageUrl: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=800',
        subtitle: 'Nikmati diskon kopi dan camilan favorit',
        content: '# Promo Spesial Akhir Pekan\n\nDapatkan diskon eksklusif dan menu lezat akhir pekan ini!',
        ctaText: 'Paling Hemat',
        sortOrder: 1,
        isActive: true,
        productIds: sampleProductId ? [sampleProductId] : [],
        promotionIds: samplePromotionId ? [samplePromotionId] : [],
      };

      const res = await fetch(`${baseUrl}/admin/banners`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify(payload),
      });

      assert.equal(res.status, 201);
      const data = await res.json();
      assert.ok(data.id);
      assert.equal(data.slug, 'spesial-akhir-pekan-ceria');
      assert.equal(data.title, 'Spesial Akhir Pekan Ceria');
      createdBannerId = data.id;
    });

    it('menampilkan daftar seluruh banner untuk admin (200)', async () => {
      const res = await fetch(`${baseUrl}/admin/banners`, {
        headers: { Cookie: adminToken },
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(Array.isArray(data));
      const found = data.find((b: any) => b.id === createdBannerId);
      assert.ok(found);
    });

    it('mengubah status atau konten banner via PATCH (200)', async () => {
      const updatePayload = {
        title: 'Spesial Akhir Pekan Ceria (Updated)',
        ctaText: 'Terbatas',
      };

      const res = await fetch(`${baseUrl}/admin/banners/${createdBannerId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify(updatePayload),
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.title, 'Spesial Akhir Pekan Ceria (Updated)');
      assert.equal(data.ctaText, 'Terbatas');
    });
  });

  describe('Public Banners Endpoints & Relational Detail', () => {
    it('GET /api/v1/banners mengembalikan banner yang sedang aktif', async () => {
      const res = await fetch(`${baseUrl}/banners`);
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(Array.isArray(data));
      const found = data.find((b: any) => b.id === createdBannerId);
      assert.ok(found);
      assert.equal(found.title, 'Spesial Akhir Pekan Ceria (Updated)');
    });

    it('GET /api/v1/banners/:slug mengembalikan detail banner dan relasi produk/voucher', async () => {
      const res = await fetch(`${baseUrl}/banners/spesial-akhir-pekan-ceria`);
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.slug, 'spesial-akhir-pekan-ceria');
      assert.ok(Array.isArray(data.products));
      assert.ok(Array.isArray(data.promotions));
      if (sampleProductId) {
        assert.ok(data.products.some((p: any) => p.id === sampleProductId));
      }
      if (samplePromotionId) {
        assert.ok(data.promotions.some((pr: any) => pr.id === samplePromotionId));
      }
    });

    it('GET /api/v1/banners/:slug mengembalikan 404 jika slug tidak ditemukan', async () => {
      const res = await fetch(`${baseUrl}/banners/slug-yang-tidak-ada-pasti-404`);
      assert.equal(res.status, 404);
    });
  });

  describe('Admin Banners Deletion', () => {
    it('menghapus banner via DELETE (200)', async () => {
      const res = await fetch(`${baseUrl}/admin/banners/${createdBannerId}`, {
        method: 'DELETE',
        headers: { Cookie: adminToken },
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.message.includes('berhasil dihapus'));

      // Verifikasi bahwa banner sudah tidak ada di public list
      const checkRes = await fetch(`${baseUrl}/banners`);
      const checkData = await checkRes.json();
      assert.equal(checkData.some((b: any) => b.id === createdBannerId), false);
    });
  });
});
