import 'dotenv/config';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ConflictException } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../../database/schema';
import {
  updatePaymentMethodSchema,
  validatePaymentConfigForArchetype,
} from './payment-methods.dto';
import { PaymentMethodsService } from './payment-methods.service';
import { PaymentsService } from './payments.module';
import { OrdersRepository } from '../orders/orders.repository';
import { PricingService } from '../pricing/pricing.service';

function createRealTestContext() {
  const databaseUrl = process.env.DATABASE_URL;
  assert.ok(databaseUrl, 'DATABASE_URL wajib tersedia untuk uji Fase 1C Batch 2');
  const pool = new Pool({ connectionString: databaseUrl, max: 10 });
  const db = drizzle(pool, { schema });
  const pricingService = new PricingService(db);
  const operationsStub = {
    getStoreStatus: async () => ({
      isOpen: true,
      reason: 'open',
      message: 'Kafe buka',
    }),
  };
  const ordersRepo = new OrdersRepository(db, pricingService, operationsStub as never);
  const paymentsService = new PaymentsService(db, ordersRepo);
  const paymentMethodsService = new PaymentMethodsService(db);
  return { pool, db, paymentsService, paymentMethodsService };
}

describe('Fase 1C Batch 2 — Payments State Machine, Concurrency & Security (Strict Red-First TDD)', () => {
  it('[BUG-1C-04] confirmPayment menolak order refunded, menangani totalAmount=0n tanpa row payments=0, dan memperbarui row processing in-place', async () => {
    const { pool, db, paymentsService } = createRealTestContext();
    const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const orderIds: string[] = [];

    try {
      const [pm] = await db.select({ id: schema.paymentMethods.id }).from(schema.paymentMethods).limit(1);
      assert.ok(pm);

      const [refundedOrder] = await db
        .insert(schema.orders)
        .values({
          orderNumber: `PAYREF-${tag}`.slice(0, 28),
          accessTokenHash: `tok-ref-${tag}`,
          customerName: 'Uji Refunded',
          customerPhone: '081234540001',
          orderType: 'pickup',
          status: 'confirmed',
          paymentStatus: 'refunded',
          paymentMethodId: pm.id,
          paymentMethodCodeSnapshot: 'gopay_qris',
          paymentMethodSnapshot: { code: 'gopay_qris', archetype: 'qr_image' },
          subtotal: 25000n,
          totalAmount: 25000n,
        })
        .returning();

      const [zeroOrder] = await db
        .insert(schema.orders)
        .values({
          orderNumber: `PAYZERO-${tag}`.slice(0, 28),
          accessTokenHash: `tok-zero-${tag}`,
          customerName: 'Uji Total Zero',
          customerPhone: '081234540002',
          orderType: 'pickup',
          status: 'placed',
          paymentStatus: 'unpaid',
          paymentMethodId: pm.id,
          paymentMethodCodeSnapshot: 'cash_pickup',
          paymentMethodSnapshot: { code: 'cash_pickup', archetype: 'pay_on_fulfillment' },
          subtotal: 25000n,
          productDiscountTotal: 25000n,
          totalAmount: 0n,
        })
        .returning();

      const [procOrder] = await db
        .insert(schema.orders)
        .values({
          orderNumber: `PAYPROC-${tag}`.slice(0, 28),
          accessTokenHash: `tok-proc-${tag}`,
          customerName: 'Uji Processing Row',
          customerPhone: '081234540003',
          orderType: 'pickup',
          status: 'awaiting_payment',
          paymentStatus: 'pending',
          paymentMethodId: pm.id,
          paymentMethodCodeSnapshot: 'gopay_qris',
          paymentMethodSnapshot: { code: 'gopay_qris', archetype: 'qr_image' },
          subtotal: 30000n,
          totalAmount: 30000n,
        })
        .returning();

      orderIds.push(refundedOrder.id, zeroOrder.id, procOrder.id);

      await db.insert(schema.payments).values({
        orderId: procOrder.id,
        paymentMethodId: pm.id,
        amount: 30000n,
        status: 'processing',
      });

      await assert.rejects(
        () => paymentsService.confirmPayment(refundedOrder.id, {}),
        ConflictException,
      );

      const zeroConfirmed = await paymentsService.confirmPayment(zeroOrder.id, {});
      assert.ok(zeroConfirmed);
      assert.equal(zeroConfirmed.paymentStatus, 'paid');
      assert.equal(zeroConfirmed.status, 'confirmed');
      const zeroPayments = await db
        .select()
        .from(schema.payments)
        .where(eq(schema.payments.orderId, zeroOrder.id));
      assert.equal(zeroPayments.length, 0, 'Order Rp 0 tidak boleh menyisipkan baris payments=0');

      const procConfirmed = await paymentsService.confirmPayment(procOrder.id, {});
      assert.ok(procConfirmed);
      assert.equal(procConfirmed.paymentStatus, 'paid');
      const procPayments = await db
        .select()
        .from(schema.payments)
        .where(eq(schema.payments.orderId, procOrder.id));
      assert.equal(procPayments.length, 1, 'Row processing wajib diupdate in-place, bukan diduplikasi');
      assert.equal(procPayments[0].status, 'paid');
    } finally {
      if (orderIds.length > 0) {
        await db.delete(schema.payments).where(inArray(schema.payments.orderId, orderIds));
        await db.delete(schema.orders).where(inArray(schema.orders.id, orderIds));
      }
      await pool.end();
    }
  });

  it('[SEC-1C-05] listPublic menyembunyikan requireCashConfirmationOnComplete dan getPaymentChannels menyembunyikan details channel nonaktif', async () => {
    const { pool, db, paymentsService, paymentMethodsService } = createRealTestContext();
    const prevSettingsRow = await db
      .select()
      .from(schema.appSettings)
      .where(eq(schema.appSettings.key, 'payment_settings'));

    try {
      const publicMethods = (await paymentMethodsService.listPublic()) as Array<{
        archetype: string;
        config: Record<string, unknown>;
      }>;
      const payOnFulfillmentMethods = publicMethods.filter(
        (m) => m.archetype === 'pay_on_fulfillment',
      );
      for (const m of payOnFulfillmentMethods) {
        assert.equal(
          m.config.requireCashConfirmationOnComplete,
          undefined,
          'Flag internal requireCashConfirmationOnComplete wajib disembunyikan dari publik',
        );
      }

      if (prevSettingsRow[0]) {
        const val = { ...(prevSettingsRow[0].value as Record<string, unknown>) };
        await db
          .update(schema.appSettings)
          .set({
            value: {
              ...val,
              qrisEnabled: false,
              qrisImageUrl: 'https://example.com/secret-qris.png',
              bankTransferEnabled: false,
              bankName: 'BCA',
              bankAccountNumber: '1234567890',
              bankAccountHolder: 'Owner Rahasia',
            },
          })
          .where(eq(schema.appSettings.key, 'payment_settings'));

        const channels = await paymentsService.getPaymentChannels();
        const qrisCh = channels.channels.find((c) => c.code === 'gopay_qris');
        const bankCh = channels.channels.find((c) => c.code === 'bank_transfer');
        assert.equal(qrisCh?.details, null, 'details QRIS nonaktif wajib null');
        assert.equal(bankCh?.details, null, 'details Bank nonaktif wajib null');
        assert.equal(channels.qrisImageUrl, '');
        assert.equal(channels.bankAccountNumber, '');
      }
    } finally {
      if (prevSettingsRow[0]) {
        await db
          .update(schema.appSettings)
          .set({ value: prevSettingsRow[0].value })
          .where(eq(schema.appSettings.key, 'payment_settings'));
      }
      await pool.end();
    }
  });

  it('[SEC-1C-06][BUG-1C-09] payment-methods DTO menolak nominal melebihi PG BIGINT max & qrImageUrl melebihi batas panjang', () => {
    const hugeBigInt = updatePaymentMethodSchema.safeParse({
      maxOrderAmount: '99999999999999999999999',
    });
    assert.equal(hugeBigInt.success, false, 'Nominal > PG BIGINT max wajib ditolak');

    const oversizedQr = validatePaymentConfigForArchetype('qr_image', {
      qrImageUrl: `data:image/png;base64,${'A'.repeat(2_900_100)}`,
      merchantName: 'Sangray',
    });
    assert.equal(oversizedQr.success, false, 'qrImageUrl > 2.9M karakter wajib ditolak');
  });
});
