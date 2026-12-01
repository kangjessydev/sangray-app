import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module';
import { BigIntSerializerInterceptor, GlobalExceptionFilter } from '../../common/http.common';

describe('Payments Module — Payment Instructions & Admin Confirmation Tests', () => {
  let app: INestApplication;
  let baseUrl: string;
  let adminToken = '';
  let testProductId = '';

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

    // 2. Buat Kategori & Produk Test
    const catRes = await fetch(`${baseUrl}/admin/catalog/categories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminToken,
      },
      body: JSON.stringify({
        name: 'Kategori Bayar',
        slug: `kat-bayar-${Date.now()}`,
      }),
    });
    assert.equal(catRes.status, 201);
    const catData = await catRes.json();

    const prodRes = await fetch(`${baseUrl}/admin/catalog/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminToken,
      },
      body: JSON.stringify({
        categoryId: catData.id,
        name: 'Cold Brew Sangray',
        slug: `cold-brew-${Date.now()}`,
        price: 25000,
        isAvailable: true,
      }),
    });
    assert.equal(prodRes.status, 201);
    const prodData = await prodRes.json();
    testProductId = prodData.id;
  });

  after(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('Instruksi Pembayaran Publik (/api/v1/payments/instructions/:orderNumber)', () => {
    it('mengembalikan instruksi Transfer Bank lengkap untuk pesanan online bank_transfer', async () => {
      // 1. Buat pesanan dengan bank_transfer
      const checkoutRes = await fetch(`${baseUrl}/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `pay-tf-${Date.now()}`,
        },
        body: JSON.stringify({
          customerName: 'Ahmad Transfer',
          customerPhone: '081234567888',
          orderType: 'pickup',
          paymentMethodCode: 'bank_transfer',
          items: [{ productId: testProductId, quantity: 1, addons: [] }],
        }),
      });
      if (checkoutRes.status !== 201) {
        const errJson = await checkoutRes.json();
        console.error('Checkout failed with error:', errJson);
      }
      assert.equal(checkoutRes.status, 201);
      const { order, rawAccessToken } = await checkoutRes.json();

      // 2. Akses instruksi pembayaran tanpa token -> 401
      const noTokenRes = await fetch(`${baseUrl}/payments/instructions/${order.orderNumber}`);
      assert.equal(noTokenRes.status, 401);

      // 3. Akses dengan token valid -> 200
      const validRes = await fetch(
        `${baseUrl}/payments/instructions/${order.orderNumber}?token=${rawAccessToken}`,
      );
      assert.equal(validRes.status, 200);
      const data = await validRes.json();
      assert.equal(data.orderNumber, order.orderNumber);
      assert.equal(data.paymentMethodCode, 'bank_transfer');
      assert.equal(data.instructions.type, 'bank_transfer');
      assert.ok(data.instructions.accountNumber, 'Wajib memuat nomor rekening');
      assert.ok(data.instructions.bankName, 'Wajib memuat nama bank');
      assert.ok(data.instructions.accountHolder, 'Wajib memuat nama penerima');
    });

    it('mengembalikan instruksi GoPay QRIS untuk pesanan online gopay_qris', async () => {
      const checkoutRes = await fetch(`${baseUrl}/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `pay-qris-${Date.now()}`,
        },
        body: JSON.stringify({
          customerName: 'Siti QRIS',
          customerPhone: '081234567887',
          orderType: 'pickup',
          paymentMethodCode: 'gopay_qris',
          items: [{ productId: testProductId, quantity: 1, addons: [] }],
        }),
      });
      if (checkoutRes.status !== 201) {
        const errJson = await checkoutRes.json();
        console.error('Checkout failed with error:', errJson);
      }
      assert.equal(checkoutRes.status, 201);
      const { order, rawAccessToken } = await checkoutRes.json();

      const validRes = await fetch(
        `${baseUrl}/payments/instructions/${order.orderNumber}?token=${rawAccessToken}`,
      );
      assert.equal(validRes.status, 200);
      const data = await validRes.json();
      assert.equal(data.paymentMethodCode, 'gopay_qris');
      assert.equal(data.instructions.type, 'gopay_qris');
      assert.ok(data.instructions.merchantName, 'Wajib memuat nama merchant QRIS');
    });
  });

  describe('Admin Payment Management & Manual Confirmation', () => {
    it('GET & PUT /api/v1/admin/payments/settings mengelola konfigurasi rekening/QRIS', async () => {
      // 1. Cek unauthenticated -> 401
      const unauthRes = await fetch(`${baseUrl}/admin/payments/settings`);
      assert.equal(unauthRes.status, 401);

      // 2. Ambil settings dengan token -> 200
      const getRes = await fetch(`${baseUrl}/admin/payments/settings`, {
        headers: { Cookie: adminToken },
      });
      assert.equal(getRes.status, 200);
      const settings = await getRes.json();
      assert.ok(settings.bankTransfer);
      assert.ok(settings.gopayQris);

      // 3. Update settings
      const updateRes = await fetch(`${baseUrl}/admin/payments/settings`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({
          bankTransfer: {
            bankName: 'BCA Syariah',
            accountNumber: '9988776655',
            accountHolder: 'Sangray Cafe Official',
            instruction: 'Harap transfer dalam waktu 1 jam.',
          },
          gopayQris: {
            merchantName: 'Sangray Soreang Store',
            qrisImageUrl: 'https://example.com/qris.png',
            instruction: 'Scan QRIS via GoPay atau bank apa saja.',
          },
        }),
      });
      assert.equal(updateRes.status, 200);
    });

    it('POST /api/v1/admin/payments/:orderId/confirm memvalidasi pembayaran dan mengubah status menjadi paid', async () => {
      // 1. Buat pesanan baru
      const checkoutRes = await fetch(`${baseUrl}/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `confirm-test-${Date.now()}`,
        },
        body: JSON.stringify({
          customerName: 'Doni',
          customerPhone: '081234567886',
          orderType: 'pickup',
          paymentMethodCode: 'bank_transfer',
          items: [{ productId: testProductId, quantity: 1, addons: [] }],
        }),
      });
      if (checkoutRes.status !== 201) {
        const errJson = await checkoutRes.json();
        console.error('Checkout failed with error:', errJson);
      }
      assert.equal(checkoutRes.status, 201);
      const { order } = await checkoutRes.json();
      assert.equal(order.paymentStatus, 'pending');

      // 2. Konfirmasi pembayaran oleh admin
      const confirmRes = await fetch(`${baseUrl}/admin/payments/${order.id}/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({
          transactionReference: `BCA-MUTASI-${Date.now()}`,
          note: 'Dana masuk sesuai mutasi BCA',
        }),
      });
      assert.equal(confirmRes.status, 200);
      const confirmedOrder = await confirmRes.json();
      assert.equal(confirmedOrder.paymentStatus, 'paid');
      assert.equal(confirmedOrder.status, 'confirmed');

      // 3. Konfirmasi ulang pesanan yang sama -> 409 Conflict (Fix-6: F-C11)
      const reConfirmRes = await fetch(`${baseUrl}/admin/payments/${order.id}/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({}),
      });
      assert.equal(reConfirmRes.status, 409);
    });
  });
});
