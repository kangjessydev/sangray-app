import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module';
import { BigIntSerializerInterceptor, GlobalExceptionFilter } from '../../common/http.common';

describe('Operations Module — Store Hours, Status & Emergency Toggle Tests', () => {
  let app: INestApplication;
  let baseUrl: string;
  let adminToken = '';

  before(async () => {
    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.useGlobalInterceptors(new BigIntSerializerInterceptor());
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.listen(0);
    const server = app.getHttpServer();
    const port = server.address().port;
    baseUrl = `http://127.0.0.1:${port}/api/v1`;

    // Login Admin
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
    await app?.close();
  });

  it('GET /api/v1/operations/status mengembalikan status operasional kafe', async () => {
    const res = await fetch(`${baseUrl}/operations/status`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(typeof data.isOpen === 'boolean');
    assert.ok(typeof data.message === 'string');
    assert.equal(data.timezone, 'Asia/Jakarta');
  });

  it('POST /api/v1/admin/operations/toggle-emergency menolak akses tanpa token (401)', async () => {
    const res = await fetch(`${baseUrl}/admin/operations/toggle-emergency`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isClosed: true }),
    });
    assert.equal(res.status, 401);
  });

  it('Admin dapat melakukan toggle tutup darurat (isClosed: true) dan membuka kembali (isClosed: false)', async () => {
    // 1. Tutup darurat
    const closeRes = await fetch(`${baseUrl}/admin/operations/toggle-emergency`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminToken,
      },
      body: JSON.stringify({
        isClosed: true,
        reason: 'Uji Coba Tutup Darurat Otomatis',
      }),
    });
    assert.equal(closeRes.status, 201);
    const closeData = await closeRes.json();
    assert.equal(closeData.isOpen, false);
    assert.ok(closeData.message.includes('Uji Coba Tutup Darurat Otomatis'));

    // Verifikasi juga lewat endpoint publik
    const publicStatus = await fetch(`${baseUrl}/operations/status`).then((r) => r.json());
    assert.equal(publicStatus.isOpen, false);

    // 2. Buka kembali
    const openRes = await fetch(`${baseUrl}/admin/operations/toggle-emergency`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminToken,
      },
      body: JSON.stringify({
        isClosed: false,
      }),
    });
    assert.equal(openRes.status, 201);
    const openData = await openRes.json();
    // Setelah dihapus exception-nya, status kembali ke regular hours
    assert.ok(typeof openData.isOpen === 'boolean');
  });

  it('GET /api/v1/operations/delivery-slots mengembalikan slot waktu pengantaran Alfagift-style', async () => {
    const res = await fetch(`${baseUrl}/operations/delivery-slots`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(Array.isArray(data.days));
    assert.ok(data.days.length >= 2); // Minimal Hari Ini & Besok (termasuk Lusa & opsi PO)
    assert.equal(data.operatingHours.deliveryStart, '09:00 WIB');
    assert.equal(data.operatingHours.deliveryEnd, '21:00 WIB');
    assert.ok(typeof data.allowAsap === 'boolean');

    // Cek struktur slot hari ini dan besok
    const today = data.days[0];
    assert.equal(today.label, 'Hari Ini');
    assert.ok(today.slots.length > 0);
    assert.ok(today.slots[0].timeWindowLabel.includes('WIB'));
  });
});
