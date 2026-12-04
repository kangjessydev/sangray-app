import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  deliveries,
  orders,
  orderStatusHistories,
  payments,
} from '../../database/schema';
import { OrdersRepository } from './orders.repository';

function extractStringsFromExpr(expr: any): string[] {
  const found: string[] = [];
  const visit = (node: any) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (Array.isArray(node.value)) {
      for (const v of node.value) {
        if (typeof v === 'string') found.push(v);
      }
    } else if (typeof node.value === 'string') {
      found.push(node.value);
    }
    if (node.queryChunks) visit(node.queryChunks);
  };
  visit(expr);
  return found;
}

function createFakeOrdersDb(state: {
  orders: Array<Record<string, any>>;
  deliveries: Array<Record<string, any>>;
  payments: Array<Record<string, any>>;
}) {
  function makeSelectBuilder(table: unknown) {
    const getRows = () =>
      (table === orders
        ? state.orders
        : table === deliveries
          ? state.deliveries
          : table === payments
            ? state.payments
            : []
      ).map((r) => ({ ...r }));
    const builder: any = {
      from(targetTable: unknown) {
        return makeSelectBuilder(targetTable);
      },
      where() {
        return builder;
      },
      limit() {
        return Promise.resolve(getRows().slice(0, 1));
      },
      for() {
        return Promise.resolve(getRows());
      },
      then(resolve: (value: any) => any, reject?: (reason: any) => any) {
        return Promise.resolve(getRows()).then(resolve, reject);
      },
    };
    return builder;
  }

  const tx: any = {
    select() {
      return makeSelectBuilder(null);
    },
    update(table: unknown) {
      return {
        set(payload: Record<string, any>) {
          return {
            where(whereExpr: any) {
              if (table === orders && state.orders[0]) {
                Object.assign(state.orders[0], payload);
              }
              if (table === deliveries && state.deliveries[0]) {
                Object.assign(state.deliveries[0], payload);
              }
              if (table === payments) {
                const filterStatuses = extractStringsFromExpr(whereExpr).filter((s) =>
                  ['pending', 'processing', 'paid', 'failed', 'expired', 'refunded'].includes(s),
                );
                for (const payment of state.payments) {
                  if (filterStatuses.length === 0 || filterStatuses.includes(payment.status)) {
                    Object.assign(payment, payload);
                  }
                }
              }
              return Promise.resolve([]);
            },
          };
        },
      };
    },
    insert(table: unknown) {
      return {
        values(payload: Record<string, any>) {
          if (table === orderStatusHistories) {
            return Promise.resolve([payload]);
          }
          return Promise.resolve([payload]);
        },
      };
    },
  };

  const db: any = {
    select() {
      return makeSelectBuilder(null);
    },
    transaction: async <T>(fn: (innerTx: any) => Promise<T>) => fn(tx),
  };

  return { db };
}

describe('Fase A-1: Backend Security & Financial Integrity Admin Pesanan', () => {
  it('[RED-2A-01a] membatalkan pesanan yang sudah paid menyelaraskan orders.paymentStatus & payments.status menjadi refunded', async () => {
    const state = {
      orders: [
        {
          id: 'ord-paid-1',
          orderNumber: 'ORD-2026-0001',
          status: 'confirmed',
          orderType: 'pickup',
          paymentMethodCodeSnapshot: 'bank_transfer',
          paymentStatus: 'paid',
          totalAmount: 55000n,
          paymentExpiresAt: null,
          cancelledAt: null,
          customerName: 'Budi',
        },
      ],
      deliveries: [],
      payments: [
        {
          id: 'pay-1',
          orderId: 'ord-paid-1',
          status: 'paid',
          amount: 55000n,
        },
      ],
    };
    const { db } = createFakeOrdersDb(state);
    const repo = new OrdersRepository(db, {} as never, {} as never);
    (repo as any).restoreOrderPromoQuotasInTx = async () => {};
    (repo as any).findOrderById = async () => state.orders[0];

    await repo.updateOrderStatus(
      'ord-paid-1',
      { status: 'cancelled', cancellationReason: 'Stok habis' } as never,
      { id: 'owner-1', role: 'owner' },
    );

    assert.equal(state.orders[0].status, 'cancelled');
    assert.equal(state.orders[0].paymentStatus, 'refunded');
    assert.equal(state.payments[0].status, 'refunded');
  });

  it('[RED-2A-01b] membatalkan pesanan dengan payments.status processing ikut mengubah payment menjadi failed dan order unpaid', async () => {
    const state = {
      orders: [
        {
          id: 'ord-proc-1',
          orderNumber: 'ORD-2026-0002',
          status: 'awaiting_payment',
          orderType: 'pickup',
          paymentMethodCodeSnapshot: 'bank_transfer',
          paymentStatus: 'pending',
          totalAmount: 40000n,
          paymentExpiresAt: null,
          cancelledAt: null,
          customerName: 'Siti',
        },
      ],
      deliveries: [],
      payments: [
        {
          id: 'pay-proc-1',
          orderId: 'ord-proc-1',
          status: 'processing',
          amount: 40000n,
        },
      ],
    };
    const { db } = createFakeOrdersDb(state);
    const repo = new OrdersRepository(db, {} as never, {} as never);
    (repo as any).restoreOrderPromoQuotasInTx = async () => {};
    (repo as any).findOrderById = async () => state.orders[0];

    await repo.updateOrderStatus(
      'ord-proc-1',
      { status: 'cancelled', cancellationReason: 'Batal oleh owner' } as never,
      { id: 'owner-1', role: 'owner' },
    );

    assert.equal(state.orders[0].status, 'cancelled');
    assert.equal(state.orders[0].paymentStatus, 'unpaid');
    assert.equal(state.payments[0].status, 'failed');
  });

  it('[RED-2A-02a] createDeliveryPassLink menolak cafe_courier & awaiting_payment, dan mengizinkan external_courier yang ready', async () => {
    // 1. Tolak cafe_courier
    const internalState = {
      orders: [{ id: 'ord-int-1', orderType: 'delivery', status: 'ready' }],
      deliveries: [
        {
          orderId: 'ord-int-1',
          deliveryType: 'cafe_courier',
          pricingRuleSnapshot: { fulfillmentKind: 'internal_courier' },
        },
      ],
      payments: [],
    };
    const repoInternal = new OrdersRepository(
      createFakeOrdersDb(internalState).db,
      {} as never,
      {} as never,
    );
    await assert.rejects(
      () => repoInternal.createDeliveryPassLink('ord-int-1'),
      (err: unknown) => err instanceof BadRequestException,
    );

    // 2. Tolak gosend_estimate yang masih awaiting_payment
    const unpaidGoSendState = {
      orders: [{ id: 'ord-ext-unpaid', orderType: 'delivery', status: 'awaiting_payment' }],
      deliveries: [
        {
          orderId: 'ord-ext-unpaid',
          deliveryType: 'gosend_estimate',
          pricingRuleSnapshot: { fulfillmentKind: 'external_courier' },
        },
      ],
      payments: [],
    };
    const repoUnpaidGoSend = new OrdersRepository(
      createFakeOrdersDb(unpaidGoSendState).db,
      {} as never,
      {} as never,
    );
    await assert.rejects(
      () => repoUnpaidGoSend.createDeliveryPassLink('ord-ext-unpaid'),
      (err: unknown) => err instanceof ConflictException,
    );

    // 3. Izinkan gosend_estimate yang sudah ready
    const readyGoSendState = {
      orders: [{ id: 'ord-ext-ready', orderType: 'delivery', status: 'ready' }],
      deliveries: [
        {
          orderId: 'ord-ext-ready',
          deliveryType: 'gosend_estimate',
          pricingRuleSnapshot: { fulfillmentKind: 'external_courier' },
        },
      ],
      payments: [],
    };
    const repoReadyGoSend = new OrdersRepository(
      createFakeOrdersDb(readyGoSendState).db,
      {} as never,
      {} as never,
    );
    const link = await repoReadyGoSend.createDeliveryPassLink('ord-ext-ready');
    assert.ok(link.token);
    assert.ok(link.path.startsWith('/antar/'));
  });

  it('[RED-2A-02b] getDeliveryPassSecret fail-fast di production saat AUTH_SECRET kosong', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevSecret = process.env.AUTH_SECRET;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.AUTH_SECRET;

      const state = {
        orders: [{ id: 'ord-ext-prod', orderType: 'delivery', status: 'ready' }],
        deliveries: [
          {
            orderId: 'ord-ext-prod',
            deliveryType: 'gosend_estimate',
            pricingRuleSnapshot: { fulfillmentKind: 'external_courier' },
          },
        ],
        payments: [],
      };
      const repo = new OrdersRepository(createFakeOrdersDb(state).db, {} as never, {} as never);
      await assert.rejects(() => repo.createDeliveryPassLink('ord-ext-prod'), Error);
    } finally {
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
      if (prevSecret === undefined) delete process.env.AUTH_SECRET;
      else process.env.AUTH_SECRET = prevSecret;
    }
  });

  it('[RED-2A-08] lazy-expire SSE di updateOrderStatus mengirim order.orderNumber (bukan UUID id)', async () => {
    const state = {
      orders: [
        {
          id: 'ord-uuid-99',
          orderNumber: 'ORD-2026-0099',
          status: 'awaiting_payment',
          orderType: 'pickup',
          paymentMethodCodeSnapshot: 'bank_transfer',
          paymentStatus: 'unpaid',
          paymentSubmittedAt: null,
          paymentProofUrl: null,
          totalAmount: 30000n,
          paymentExpiresAt: new Date(Date.now() - 60_000),
          customerName: 'Rina',
        },
      ],
      deliveries: [],
      payments: [],
    };
    const { db } = createFakeOrdersDb(state);
    const emitted: Array<{ orderNumber: string; payload: unknown }> = [];
    const orderEventsStub = {
      emitOrderUpdated(orderNumber: string, payload: unknown) {
        emitted.push({ orderNumber, payload });
      },
    };
    const repo = new OrdersRepository(
      db,
      {} as never,
      {} as never,
      undefined,
      orderEventsStub as never,
    );
    (repo as any).expireOrderInTx = async () => {};

    await assert.rejects(
      () =>
        repo.updateOrderStatus(
          'ord-uuid-99',
          { status: 'confirmed' } as never,
          { id: 'owner-1', role: 'owner' },
        ),
      (err: unknown) => err instanceof ConflictException,
    );

    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].orderNumber, 'ORD-2026-0099');
  });
});
