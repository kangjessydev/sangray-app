import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module';
import { BigIntSerializerInterceptor, GlobalExceptionFilter } from '../../common/http.common';
import { DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import { poBatches, products } from '../../database/schema';
import { eq } from 'drizzle-orm';

describe('Preorder Module & Cart Segregation Tests', () => {
  let app: INestApplication;
  let baseUrl: string;
  let adminToken: string;
  let db: DrizzleDb;
  let fixtureActiveBatchId: string | null = null;
  let createdBatchId: string;
  let poProductId: string;
  let regularProductId: string;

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

    // Dapatkan token admin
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

    // Ambil 1 produk PO dan 1 produk reguler
    const [poProd] = await db
      .select()
      .from(products)
      .where(eq(products.isPreorder, true))
      .limit(1);
    poProductId = poProd.id;

    const [regProd] = await db
      .select()
      .from(products)
      .where(eq(products.isPreorder, false))
      .limit(1);
    regularProductId = regProd.id;

    // Seed batch PO aktif sementara agar tes GET /preorder/active-batch deterministik tanpa bergantung data live
    const nowMs = Date.now();
    const deliveryDateStr = new Date(nowMs + 4 * 86400 * 1000 + 7 * 3600 * 1000)
      .toISOString()
      .slice(0, 10);
    const fixtureRes = await fetch(`${baseUrl}/admin/preorder/batches`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminToken,
      },
      body: JSON.stringify({
        name: `Batch Aktif Fixture ${nowMs}`,
        description: 'Fixture sementara untuk verifikasi endpoint active-batch',
        orderOpensAt: new Date(nowMs - 3600 * 1000).toISOString(),
        orderClosesAt: new Date(nowMs + 3 * 86400 * 1000).toISOString(),
        deliveryDate: deliveryDateStr,
        deliveryNotes: 'Diantar sesuai jadwal batch',
        maxQuota: 25,
        isActive: true,
      }),
    });
    assert.equal(fixtureRes.status, 201);
    const fixtureBatch = await fixtureRes.json();
    fixtureActiveBatchId = fixtureBatch.id;
  });

  after(async () => {
    try {
      if (db && fixtureActiveBatchId) {
        await db.delete(poBatches).where(eq(poBatches.id, fixtureActiveBatchId));
      }
    } finally {
      if (app) {
        await app.close();
      }
    }
  });

  describe('Public Preorder Endpoints', () => {
    it('GET /api/v1/preorder/active-batch mengembalikan batch yang sedang aktif dan produknya', async () => {
      const res = await fetch(`${baseUrl}/preorder/active-batch`);
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.batch);
      assert.equal(typeof data.batch.name, 'string');
      assert.ok(Array.isArray(data.products));
      assert.equal(data.isOpen, true);
    });
  });

  describe('Admin Preorder Batches CRUD', () => {
    it('membuat batch PO baru via admin endpoint (201)', async () => {
      const res = await fetch(`${baseUrl}/admin/preorder/batches`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({
          name: 'Batch Uji Coba Desember',
          description: 'Batch khusus akhir tahun',
          orderOpensAt: new Date(Date.now() - 3600 * 1000).toISOString(),
          orderClosesAt: new Date(Date.now() + 10 * 86400 * 1000).toISOString(),
          deliveryDate: '2026-12-25',
          deliveryNotes: 'Diantar serentak hari Natal',
          maxQuota: 30,
          isActive: true,
        }),
      });
      assert.equal(res.status, 201);
      const data = await res.json();
      assert.equal(data.name, 'Batch Uji Coba Desember');
      assert.equal(data.deliveryDate, '2026-12-25');
      createdBatchId = data.id;
    });

    it('menolak akses admin preorder tanpa token (401)', async () => {
      const res = await fetch(`${baseUrl}/admin/preorder/batches`);
      assert.equal(res.status, 401);
    });

    it('mengubah batch PO via PATCH (200)', async () => {
      const res = await fetch(`${baseUrl}/admin/preorder/batches/${createdBatchId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({
          maxQuota: 45,
          deliveryNotes: 'Diantar mulai jam 09:00 WIB',
        }),
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.maxQuota, 45);
    });

    it('menghapus batch PO via DELETE (200)', async () => {
      const res = await fetch(`${baseUrl}/admin/preorder/batches/${createdBatchId}`, {
        method: 'DELETE',
        headers: {
          Cookie: adminToken,
        },
      });
      assert.equal(res.status, 200);
    });
  });

  describe('Cart Segregation & Checkout PO Guards', () => {
    it('menolak checkout jika pesanan mencampur produk PO dan produk reguler siap saji (400)', async () => {
      const res = await fetch(`${baseUrl}/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `IDEM-MIX-${Date.now()}`,
        },
        body: JSON.stringify({
          customerName: 'Budi Pelanggan',
          customerPhone: '081234567890',
          orderType: 'pickup',
          paymentMethodCode: 'cash_pickup',
          items: [
            { productId: poProductId, quantity: 1 },
            { productId: regularProductId, quantity: 1 },
          ],
        }),
      });
      assert.equal(res.status, 400);
      const data = await res.json();
      assert.match(data.message, /tidak dapat digabungkan dengan menu siap saji/i);
    });
  });
});
