import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module';
import { BigIntSerializerInterceptor, GlobalExceptionFilter } from '../../common/http.common';
import { createAddonGroupSchema, createProductSchema } from './catalog.dto';

describe('Catalog Module — Unit & End-to-End Tests', () => {
  describe('DTO Validation Rules (Zod)', () => {
    it('mengonversi harga integer/string menjadi bigint dan menolak float/negatif', () => {
      const valid = createProductSchema.safeParse({
        name: 'Es Kopi Sangray',
        slug: 'es-kopi-sangray',
        price: '22000',
      });
      assert.equal(valid.success, true);
      if (valid.success) {
        assert.equal(valid.data.price, 22000n);
      }

      const negative = createProductSchema.safeParse({
        name: 'Es Kopi',
        slug: 'es-kopi',
        price: -1000,
      });
      assert.equal(negative.success, false);

      const floatVal = createProductSchema.safeParse({
        name: 'Es Kopi',
        slug: 'es-kopi',
        price: 18500.5,
      });
      assert.equal(floatVal.success, false);
    });

    it('menolak addon group jika maxSelections < minSelections', () => {
      const invalid = createAddonGroupSchema.safeParse({
        name: 'Topping',
        minSelections: 2,
        maxSelections: 1,
      });
      assert.equal(invalid.success, false);
    });
  });

  describe('HTTP & Database Integration (Catalog CRUD, Auth Guard & Availability)', () => {
    let app: INestApplication;
    let baseUrl: string;
    let adminToken = '';
    let categoryId = '';
    let productId = '';
    let addonGroupId = '';
    const uniqueSuffix = Date.now().toString();
    const categorySlug = `kopi-test-${uniqueSuffix}`;
    const productSlug = `americano-test-${uniqueSuffix}`;

    before(async () => {
      app = await NestFactory.create(AppModule, { logger: false });
      app.setGlobalPrefix('api/v1');
      app.useGlobalFilters(new GlobalExceptionFilter());
      app.useGlobalInterceptors(new BigIntSerializerInterceptor());
      await app.listen(0);
      const addr = app.getHttpServer().address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      baseUrl = `http://127.0.0.1:${port}/api/v1`;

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
      assert.ok(adminToken);
    });

    after(async () => {
      if (productId) {
        await fetch(`${baseUrl}/admin/catalog/products/${productId}`, {
          method: 'DELETE',
          headers: { Cookie: adminToken },
        });
      }
      if (categoryId) {
        await fetch(`${baseUrl}/admin/catalog/categories/${categoryId}`, {
          method: 'DELETE',
          headers: { Cookie: adminToken },
        });
      }
      await app.close();
    });

    it('menolak akses ke endpoint admin catalog tanpa token (401 Unauthorized)', async () => {
      const unauthRes = await fetch(`${baseUrl}/admin/catalog/categories`);
      assert.equal(unauthRes.status, 401);
    });

    it('membuat kategori baru dengan admin auth token dan menolak duplikasi slug (409 Conflict)', async () => {
      const res = await fetch(`${baseUrl}/admin/catalog/categories`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({
          name: 'Signature Coffee Test',
          slug: categorySlug,
          sortOrder: 1,
        }),
      });
      assert.equal(res.status, 201);
      const body = (await res.json()) as { id: string; slug: string };
      assert.equal(body.slug, categorySlug);
      categoryId = body.id;

      const dupRes = await fetch(`${baseUrl}/admin/catalog/categories`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({
          name: 'Duplikat',
          slug: categorySlug,
        }),
      });
      assert.equal(dupRes.status, 409);
    });

    it('membuat produk beserta variants & addon groups dalam satu transaksi dan menserialisasi BigInt sebagai string', async () => {
      const res = await fetch(`${baseUrl}/admin/catalog/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({
          categoryId,
          name: 'Iced Americano Test',
          slug: productSlug,
          price: '24000',
          variants: [
            { name: 'Regular', priceAdjustment: '0' },
            { name: 'Large', priceAdjustment: '5000' },
          ],
          addonGroups: [
            {
              name: 'Extra Shot',
              minSelections: 1,
              maxSelections: 2,
              options: [{ name: 'Single Espresso Shot', price: '6000' }],
            },
          ],
        }),
      });
      assert.equal(res.status, 201);
      const body = (await res.json()) as {
        id: string;
        price: string;
        variants: Array<{ name: string; priceAdjustment: string }>;
        addonGroups: Array<{ id: string; minSelections: number; options: Array<{ price: string }> }>;
      };
      productId = body.id;
      addonGroupId = body.addonGroups[0].id;

      assert.equal(typeof body.price, 'string');
      assert.equal(body.price, '24000');
      assert.equal(body.variants.length, 2);
      assert.equal(body.addonGroups.length, 1);
      assert.equal(body.addonGroups[0].options[0].price, '6000');
    });

    it('menolak update parsial addon group jika maxSelections < minSelections eksisting di DB (400)', async () => {
      const res = await fetch(`${baseUrl}/admin/catalog/addon-groups/${addonGroupId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({ minSelections: 3 }),
      });
      assert.equal(res.status, 400);
    });

    it('mengelola ketersediaan produk (availability) dan memfilter di endpoint publik /api/v1/catalog', async () => {
      const unavailRes = await fetch(`${baseUrl}/admin/catalog/products/${productId}/availability`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminToken,
        },
        body: JSON.stringify({ isAvailable: false }),
      });
      assert.equal(unavailRes.status, 200);
      const unavailBody = (await unavailRes.json()) as { isAvailable: boolean };
      assert.equal(unavailBody.isAvailable, false);

      const pubFiltered = await fetch(
        `${baseUrl}/catalog?categoryId=${categoryId}&availableOnly=true`,
      );
      assert.equal(pubFiltered.status, 200);
      const pubFilteredBody = (await pubFiltered.json()) as { items: Array<{ id: string }> };
      assert.equal(pubFilteredBody.items.some((p) => p.id === productId), false);

      const slugRes = await fetch(`${baseUrl}/catalog/${productSlug}`);
      assert.equal(slugRes.status, 200);
      const slugBody = (await slugRes.json()) as { slug: string; isAvailable: boolean };
      assert.equal(slugBody.slug, productSlug);
      assert.equal(slugBody.isAvailable, false);
    });
  });
});
