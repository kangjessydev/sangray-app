import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module';
import { BigIntSerializerInterceptor, GlobalExceptionFilter } from '../../common/http.common';

describe('Promotions Module — Public & Admin Endpoints, Validation & Discount Calculations', () => {
  let app: INestApplication;
  let baseUrl: string;
  let adminToken = '';
  let createdPromoId = '';

  before(async () => {
    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.useGlobalInterceptors(new BigIntSerializerInterceptor());
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.listen(0);
    const server = app.getHttpServer();
    const port = server.address().port;
    baseUrl = `http://127.0.0.1:${port}/api/v1`;

    // 1. Login Admin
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
  });

  after(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('Admin Promotions Management (CRUD)', () => {
    it('membuat kupon promosi baru via admin endpoint (201)', async () => {
      const code = `TESTHEMAT${Date.now()}`;
      const res = await fetch(`${baseUrl}/admin/promotions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({
          name: 'Diskon Spesial 10rb',
          code,
          discountType: 'fixed',
          discountValue: '10000',
          minimumSubtotal: '40000',
          isActive: true,
        }),
      });
      assert.equal(res.status, 201);
      const data = await res.json();
      assert.equal(data.name, 'Diskon Spesial 10rb');
      assert.equal(data.code, code);
      assert.equal(data.discountValue, '10000');
      createdPromoId = data.id;
    });

    it('menolak pembuatan kupon dengan kode duplikat (409)', async () => {
      const dupCode = `DUP${Date.now()}`;
      const res = await fetch(`${baseUrl}/admin/promotions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({
          name: 'Diskon Duplikat',
          code: dupCode,
          discountType: 'fixed',
          discountValue: '5000',
        }),
      });
      assert.equal(res.status, 201);

      const dupRes = await fetch(`${baseUrl}/admin/promotions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({
          name: 'Diskon Duplikat 2',
          code: dupCode,
          discountType: 'fixed',
          discountValue: '5000',
        }),
      });
      assert.equal(dupRes.status, 409);
    });

    it('mengubah status atau nilai promosi via PATCH (200)', async () => {
      const res = await fetch(`${baseUrl}/admin/promotions/${createdPromoId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({
          name: 'Diskon Spesial Diperbarui',
          discountValue: '12000',
        }),
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.name, 'Diskon Spesial Diperbarui');
      assert.equal(data.discountValue, '12000');
    });

    it('menampilkan daftar seluruh promosi untuk admin (200)', async () => {
      const res = await fetch(`${baseUrl}/admin/promotions`, {
        headers: { Cookie: adminToken },
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(Array.isArray(data));
      assert.ok(data.length >= 1);
    });
  });

  describe('Public Promotions & Validation API', () => {
    it('GET /api/v1/promotions/active mengembalikan kupon yang aktif', async () => {
      const res = await fetch(`${baseUrl}/promotions/active`);
      assert.equal(res.status, 200);
      const list = await res.json();
      assert.ok(Array.isArray(list));
      assert.ok(list.every((p: any) => p.isActive === true));
    });

    it('menolak validasi jika kode kupon tidak ditemukan atau kadaluarsa (400)', async () => {
      const res = await fetch(`${baseUrl}/promotions/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: 'KODETIDAKADA999',
          subtotal: 50000,
        }),
      });
      assert.equal(res.status, 400);
      const err = await res.json();
      assert.match(err.message, /tidak valid/);
    });

    it('menolak validasi jika subtotal belanja di bawah syarat minimum (400)', async () => {
      // Buat kupon dengan min subtotal 50rb
      const code = `MIN50RB_${Date.now()}`;
      await fetch(`${baseUrl}/admin/promotions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({
          name: 'Min 50rb',
          code,
          discountType: 'fixed',
          discountValue: '5000',
          minimumSubtotal: '50000',
          isActive: true,
        }),
      });

      const res = await fetch(`${baseUrl}/promotions/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          subtotal: 30000, // < 50000
        }),
      });
      assert.equal(res.status, 400);
      const err = await res.json();
      assert.match(err.message, /minimal belanja/);
    });

    it('berhasil memvalidasi kupon diskon persentase dengan batas maksimal diskon (200)', async () => {
      const code = `DISKON20PERSEN_${Date.now()}`;
      await fetch(`${baseUrl}/admin/promotions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({
          name: 'Diskon 20% Maks 15rb',
          code,
          discountType: 'percentage',
          discountValue: '20',
          minimumSubtotal: '30000',
          maximumDiscount: '15000',
          isActive: true,
        }),
      });

      // Subtotal 100.000: 20% = 20.000, tapi kena batas max 15.000
      const res = await fetch(`${baseUrl}/promotions/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          subtotal: 100000,
          deliveryFee: 10000,
        }),
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.valid, true);
      assert.equal(data.discount.productDiscount, '15000');
      assert.equal(data.discount.totalDiscount, '15000');
    });

    it('berhasil memvalidasi kupon gratis ongkir dengan subsidi maksimal (200)', async () => {
      const code = `FREEONGKIR_${Date.now()}`;
      await fetch(`${baseUrl}/admin/promotions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({
          name: 'Gratis Ongkir Maks 10rb',
          code,
          discountType: 'free_delivery',
          discountValue: '0',
          minimumSubtotal: '30000',
          maximumDeliverySubsidy: '10000',
          isActive: true,
        }),
      });

      // Ongkir 12.000: subsidi 10.000 -> deliveryDiscount = 10.000
      const res = await fetch(`${baseUrl}/promotions/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          subtotal: 45000,
          deliveryFee: 12000,
        }),
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.valid, true);
      assert.equal(data.discount.deliveryDiscount, '10000');
      assert.equal(data.discount.totalDiscount, '10000');
    });
  });
});
