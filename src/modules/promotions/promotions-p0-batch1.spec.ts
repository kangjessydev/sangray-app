import 'dotenv/config';
import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { eq, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../../database/schema';
import { ROLES_METADATA_KEY } from '../auth/auth.module';
import { AdminPromotionsController } from './promotions.controller';
import { evaluatePromotionsStacking, type EvaluablePromotion } from './promotions.helper';
import { PromotionsService } from './promotions.service';

function createRealTestContext() {
  const databaseUrl = process.env.DATABASE_URL;
  assert.ok(databaseUrl, 'DATABASE_URL wajib tersedia untuk uji Fase 1C Batch 1');
  const pool = new Pool({ connectionString: databaseUrl, max: 10 });
  const db = drizzle(pool, { schema });
  const service = new PromotionsService(db);
  return { pool, db, service };
}

describe('Fase 1C Batch 1 — Promotions P0 & P1 Security/Integrity (Strict Red-First TDD)', () => {
  it('[BUG-1C-01] free_delivery pada payment_method & exit_intent memotong deliveryFee, bukan subtotal produk', () => {
    const paymentFreeDelivery: EvaluablePromotion = {
      id: 'promo-pm-free-deliv',
      name: 'QRIS Free Ongkir',
      code: null,
      promoType: 'payment_method',
      discountType: 'free_delivery',
      discountValue: 0n,
      minimumSubtotal: 0n,
      maximumDeliverySubsidy: null,
      targetPaymentMethod: 'gopay_qris',
      isAutoApply: true,
      isStackable: true,
      isActive: true,
    };

    const resDelivery = evaluatePromotionsStacking(
      {
        subtotal: 250000n,
        deliveryFee: 10000n,
        orderType: 'delivery',
        deliveryType: 'kurir_kafe',
        paymentMethodCode: 'gopay_qris',
      },
      [paymentFreeDelivery],
    );

    assert.equal(
      resDelivery.productDiscountTotal,
      0n,
      'free_delivery pada payment_method dilarang memotong subtotal produk',
    );
    assert.equal(resDelivery.deliveryDiscount, 10000n);
    assert.equal(resDelivery.totalDiscount, 10000n);

    const resPickup = evaluatePromotionsStacking(
      {
        subtotal: 250000n,
        deliveryFee: 0n,
        orderType: 'pickup',
        deliveryType: 'pickup',
        paymentMethodCode: 'gopay_qris',
      },
      [paymentFreeDelivery],
    );
    assert.equal(resPickup.totalDiscount, 0n);
    assert.equal(resPickup.appliedPromos.length, 0);

    const exitFreeDelivery: EvaluablePromotion = {
      id: 'promo-exit-free-deliv',
      name: 'Exit Free Ongkir',
      code: null,
      promoType: 'exit_intent',
      discountType: 'free_delivery',
      discountValue: 0n,
      minimumSubtotal: 0n,
      maximumDeliverySubsidy: null,
      isAutoApply: false,
      isStackable: true,
      isActive: true,
    };

    const resExit = evaluatePromotionsStacking(
      {
        subtotal: 120000n,
        deliveryFee: 10000n,
        orderType: 'delivery',
        deliveryType: 'kurir_kafe',
        paymentMethodCode: 'gopay_qris',
        exitIntentClaimed: true,
      },
      [exitFreeDelivery],
    );
    assert.equal(resExit.productDiscountTotal, 0n);
    assert.equal(resExit.deliveryDiscount, 10000n);
    assert.equal(resExit.totalDiscount, 10000n);
  });

  it('[SEC-1C-01] AdminPromotionsController membatasi create/update/delete ke owner & manager saja', () => {
    const reflector = new Reflector();
    const listRoles = reflector.getAllAndOverride<string[]>(ROLES_METADATA_KEY, [
      AdminPromotionsController.prototype.listAll,
      AdminPromotionsController,
    ]);
    assert.ok(listRoles.includes('staff'), 'staff tetap boleh membaca daftar promo');

    for (const methodName of ['create', 'update', 'delete'] as const) {
      const roles = reflector.getAllAndOverride<string[]>(ROLES_METADATA_KEY, [
        AdminPromotionsController.prototype[methodName],
        AdminPromotionsController,
      ]);
      assert.deepEqual(
        roles,
        ['owner', 'manager'],
        `${methodName} wajib dibatasi ke ['owner', 'manager']`,
      );
    }
  });

  it('[BUG-1C-02] deletePromotion mengarsipkan promo yang sudah dirujuk order_discounts dan hard-delete promo yang belum dipakai', async () => {
    const { pool, db, service } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const promoIds: string[] = [];
    const orderIds: string[] = [];

    try {
      const [usedPromo] = await db
        .insert(schema.promotions)
        .values({
          name: `Used Promo ${tag}`,
          code: `USED_${tag}`.slice(0, 35).toUpperCase(),
          promoType: 'voucher',
          discountType: 'fixed',
          discountValue: 5000n,
          minimumSubtotal: 10000n,
          isActive: true,
        })
        .returning();

      const [unusedPromo] = await db
        .insert(schema.promotions)
        .values({
          name: `Unused Promo ${tag}`,
          code: `UNUSED_${tag}`.slice(0, 35).toUpperCase(),
          promoType: 'voucher',
          discountType: 'fixed',
          discountValue: 5000n,
          minimumSubtotal: 10000n,
          isActive: true,
        })
        .returning();
      promoIds.push(usedPromo.id, unusedPromo.id);

      const [pm] = await db.select({ id: schema.paymentMethods.id }).from(schema.paymentMethods).limit(1);
      assert.ok(pm);

      const [order] = await db
        .insert(schema.orders)
        .values({
          orderNumber: `PRDEL-${tag}`.slice(0, 28),
          accessTokenHash: `tok-prdel-${tag}`,
          customerName: 'Uji Archive Promo',
          customerPhone: '081234530001',
          orderType: 'pickup',
          status: 'confirmed',
          paymentStatus: 'paid',
          paymentMethodId: pm.id,
          paymentMethodCodeSnapshot: 'gopay_qris',
          paymentMethodSnapshot: { code: 'gopay_qris', archetype: 'qr_image' },
          subtotal: 30000n,
          productDiscountTotal: 5000n,
          totalAmount: 25000n,
        })
        .returning();
      orderIds.push(order.id);

      await db.insert(schema.orderDiscounts).values({
        orderId: order.id,
        promotionId: usedPromo.id,
        discountType: 'fixed',
        description: 'Uji relasi RESTRICT',
        discountAmount: 5000n,
      });

      const archivedResult = (await service.deletePromotion(usedPromo.id)) as Record<string, unknown>;
      assert.equal(archivedResult.archived, true);
      assert.equal(archivedResult.deleted, false);

      const [reloadedUsed] = await db
        .select()
        .from(schema.promotions)
        .where(eq(schema.promotions.id, usedPromo.id));
      assert.equal(reloadedUsed.isActive, false);

      const deletedResult = (await service.deletePromotion(unusedPromo.id)) as Record<string, unknown>;
      assert.equal(deletedResult.deleted, true);
      assert.equal(deletedResult.archived, false);
    } finally {
      if (orderIds.length > 0) {
        await db.delete(schema.orders).where(inArray(schema.orders.id, orderIds));
      }
      if (promoIds.length > 0) {
        await db.delete(schema.promotions).where(inArray(schema.promotions.id, promoIds));
      }
      await pool.end();
    }
  });

  it('[BUG-1C-05][BUG-1C-07] updatePromotion menolak usageLimit < usageCount dan tidak self-conflict saat ubah casing kode', async () => {
    const { pool, db, service } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const lowerCode = `hemat_${tag}`.slice(0, 35).toLowerCase();
    let promoId = '';

    try {
      const [promo] = await db
        .insert(schema.promotions)
        .values({
          name: `Casing & Limit ${tag}`,
          code: lowerCode,
          promoType: 'voucher',
          discountType: 'fixed',
          discountValue: 5000n,
          minimumSubtotal: 10000n,
          usageLimit: 50,
          usageCount: 10,
          isActive: true,
        })
        .returning();
      promoId = promo.id;

      await assert.rejects(
        () => service.updatePromotion(promo.id, { usageLimit: 5 }),
        BadRequestException,
      );

      const updated = await service.updatePromotion(promo.id, {
        code: lowerCode.toUpperCase(),
      });
      assert.equal(updated.code, lowerCode.toUpperCase());
    } finally {
      if (promoId) {
        await db.delete(schema.promotions).where(eq(schema.promotions.id, promoId));
      }
      await pool.end();
    }
  });

  it('[SEC-1C-02] getActivePromotions tidak membocorkan metrik internal (usageCount, usageLimit, maxUsesPerCustomer)', async () => {
    const { pool, db, service } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    let promoId = '';

    try {
      const [promo] = await db
        .insert(schema.promotions)
        .values({
          name: `Public Safe ${tag}`,
          code: `PUB_${tag}`.slice(0, 35).toUpperCase(),
          promoType: 'voucher',
          discountType: 'fixed',
          discountValue: 5000n,
          minimumSubtotal: 10000n,
          usageLimit: 100,
          usageCount: 7,
          maxUsesPerCustomer: 2,
          isActive: true,
        })
        .returning();
      promoId = promo.id;

      const list = (await service.getActivePromotions()) as Array<Record<string, unknown>>;
      const found = list.find((item) => item.id === promo.id);
      assert.ok(found, 'Promo aktif harus ditemukan');
      assert.equal(found.usageCount, undefined, 'usageCount wajib disembunyikan');
      assert.equal(found.usageLimit, undefined, 'usageLimit wajib disembunyikan');
      assert.equal(found.maxUsesPerCustomer, undefined, 'maxUsesPerCustomer wajib disembunyikan');
    } finally {
      if (promoId) {
        await db.delete(schema.promotions).where(eq(schema.promotions.id, promoId));
      }
      await pool.end();
    }
  });
});
