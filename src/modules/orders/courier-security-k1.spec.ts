import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import {
  appSettings,
  deliveries,
  orders,
  orderStatusHistories,
} from '../../database/schema';
import { OrdersRepository } from './orders.repository';
import { validateOrderStatusTransition } from './orders.dto';
import { OperationsService } from '../operations/operations.module';

function createFakeOrdersDb(state: {
  orders: Array<Record<string, any>>;
  deliveries: Array<Record<string, any>>;
}) {
  const historyRows: Array<Record<string, any>> = [];

  function makeSelectBuilder(table: unknown) {
    const resultRows =
      table === orders
        ? state.orders
        : table === deliveries
          ? state.deliveries
          : [];
    const builder: any = {
      from(targetTable: unknown) {
        return makeSelectBuilder(targetTable);
      },
      where() {
        return builder;
      },
      for() {
        return Promise.resolve(resultRows);
      },
      then(resolve: (value: any) => any, reject?: (reason: any) => any) {
        return Promise.resolve(resultRows).then(resolve, reject);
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
            where() {
              if (table === orders && state.orders[0]) {
                Object.assign(state.orders[0], payload);
              }
              if (table === deliveries && state.deliveries[0]) {
                Object.assign(state.deliveries[0], payload);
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
            historyRows.push(payload);
          }
          return Promise.resolve([payload]);
        },
      };
    },
  };

  const db: any = {
    transaction: async <T>(fn: (innerTx: any) => Promise<T>) => fn(tx),
  };

  return { db, historyRows };
}

function createFakeOperationsDb(initialAppSettings: Array<{ key: string; value: unknown }>) {
  const rows = initialAppSettings.map((item) => ({
    key: item.key,
    value: item.value,
    valueType: 'json',
    updatedAt: new Date(),
  }));

  function extractKeysFromInArray(whereExpr: any): string[] | null {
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
    visit(whereExpr);
    return found.length > 0 ? found : null;
  }

  function makeSelectBuilder(whereKeys: string[] | null = null) {
    const filtered = () =>
      whereKeys ? rows.filter((r) => whereKeys.includes(r.key)) : [...rows];
    const builder: any = {
      from(table: unknown) {
        assert.equal(table, appSettings);
        return makeSelectBuilder(whereKeys);
      },
      where(expr: any) {
        return makeSelectBuilder(extractKeysFromInArray(expr));
      },
      for() {
        return Promise.resolve(filtered());
      },
      then(resolve: (v: any) => any, reject?: (e: any) => any) {
        return Promise.resolve(filtered()).then(resolve, reject);
      },
    };
    return builder;
  }

  const db: any = {
    select() {
      return makeSelectBuilder(null);
    },
    insert(table: unknown) {
      assert.equal(table, appSettings);
      return {
        values(payload: Record<string, any>) {
          return {
            onConflictDoUpdate(conflict: { set: Record<string, any> }) {
              const idx = rows.findIndex((r) => r.key === payload.key);
              if (idx >= 0) {
                rows[idx] = { ...rows[idx], ...conflict.set };
              } else {
                rows.push({
                  key: payload.key,
                  value: payload.value,
                  valueType: payload.valueType ?? 'json',
                  updatedAt: payload.updatedAt ?? new Date(),
                });
              }
              return Promise.resolve([rows[idx >= 0 ? idx : rows.length - 1]]);
            },
          };
        },
      };
    },
    transaction: async <T>(fn: (tx: any) => Promise<T>) => fn(db),
  };

  return { db, rows };
}

describe('Fase K-1: Courier Security & Ownership Hardening', () => {
  it('[RED-K1-01] menolak kurir yang tidak memiliki profil aktif pada tabel couriers', async () => {
    const { db } = createFakeOrdersDb({
      orders: [
        {
          id: 'order-k1-01',
          status: 'ready',
          orderType: 'delivery',
          paymentMethodCodeSnapshot: 'bank_transfer',
          paymentStatus: 'paid',
          totalAmount: 50000n,
          paymentExpiresAt: null,
        },
      ],
      deliveries: [
        {
          id: 'del-k1-01',
          orderId: 'order-k1-01',
          deliveryType: 'cafe_courier',
          courierId: null,
          pricingRuleSnapshot: { fulfillmentKind: 'internal_courier' },
        },
      ],
    });

    const repo = new OrdersRepository(db, {} as never, {} as never);
    (repo as any).resolveCourierIdForActor = async () => null;
    (repo as any).findOrderById = async () => ({ id: 'order-k1-01' });

    await assert.rejects(
      () =>
        repo.updateOrderStatus(
          'order-k1-01',
          { status: 'delivering' } as never,
          { id: 'user-no-courier', role: 'courier' },
        ),
      (err: unknown) => err instanceof ForbiddenException,
    );
  });

  it('[RED-K1-02] menolak kurir menyelesaikan pesanan (completed) jika delivery.courierId masih kosong', async () => {
    const { db } = createFakeOrdersDb({
      orders: [
        {
          id: 'order-k1-02',
          status: 'delivering',
          orderType: 'delivery',
          paymentMethodCodeSnapshot: 'bank_transfer',
          paymentStatus: 'paid',
          totalAmount: 50000n,
          paymentExpiresAt: null,
        },
      ],
      deliveries: [
        {
          id: 'del-k1-02',
          orderId: 'order-k1-02',
          deliveryType: 'cafe_courier',
          courierId: null,
          pricingRuleSnapshot: { fulfillmentKind: 'internal_courier' },
        },
      ],
    });

    const repo = new OrdersRepository(db, {} as never, {} as never);
    (repo as any).resolveCourierIdForActor = async () => 'courier-1';
    (repo as any).findOrderById = async () => ({ id: 'order-k1-02' });

    await assert.rejects(
      () =>
        repo.updateOrderStatus(
          'order-k1-02',
          { status: 'completed' } as never,
          { id: 'user-courier-1', role: 'courier' },
        ),
      (err: unknown) => err instanceof ForbiddenException,
    );
  });

  it('[RED-K1-03] meneruskan actor ke this.findOrderById(id, actor) setelah updateOrderStatus', async () => {
    const { db } = createFakeOrdersDb({
      orders: [
        {
          id: 'order-k1-03',
          status: 'delivering',
          orderType: 'delivery',
          paymentMethodCodeSnapshot: 'bank_transfer',
          paymentStatus: 'paid',
          totalAmount: 50000n,
          paymentExpiresAt: null,
        },
      ],
      deliveries: [
        {
          id: 'del-k1-03',
          orderId: 'order-k1-03',
          deliveryType: 'cafe_courier',
          courierId: 'courier-1',
          pricingRuleSnapshot: { fulfillmentKind: 'internal_courier' },
        },
      ],
    });

    const repo = new OrdersRepository(db, {} as never, {} as never);
    const actor = { id: 'user-courier-1', role: 'courier' };
    let capturedActor: { id?: string; role?: string } | undefined;

    (repo as any).resolveCourierIdForActor = async () => 'courier-1';
    (repo as any).findOrderById = async (
      orderId: string,
      passedActor?: { id?: string; role?: string },
    ) => {
      capturedActor = passedActor;
      return { id: orderId };
    };

    await repo.updateOrderStatus('order-k1-03', { status: 'completed' } as never, actor);
    assert.deepEqual(capturedActor, actor);
  });

  it('[RED-K1-04] updateCourierOnlineStatus hanya mengembalikan status kurir & deliveryOperations tanpa membocorkan setting sensitif', async () => {
    const { db } = createFakeOperationsDb([
      {
        key: 'delivery_operations',
        value: { isCafeCourierOnline: true, courierMaxDistanceKm: 7 },
      },
      {
        key: 'payment_settings',
        value: { qrisImageUrl: 'https://secret.example/qris.png', bankAccountNumber: '1234567890' },
      },
      {
        key: 'store_operations',
        value: { isOpen: true },
      },
      {
        key: 'business_profile',
        value: { cafeName: 'Sangray' },
      },
    ]);

    const service = new OperationsService(db);
    const result = (await service.updateCourierOnlineStatus({
      isCafeCourierOnline: false,
    })) as Record<string, any>;

    assert.equal(result.isCafeCourierOnline, false);
    assert.equal(result.deliveryOperations?.isCafeCourierOnline, false);
    assert.equal(result.deliveryOperations?.courierMaxDistanceKm, 7);
    assert.equal('paymentSettings' in result, false);
    assert.equal('storeOperations' in result, false);
    assert.equal('businessProfile' in result, false);
  });

  it('[RED-K1-05] canCourierAccessOrder mengizinkan kurir mengakses pesanan cancelled miliknya dan menolak cancelled milik kurir lain', () => {
    const repo = new OrdersRepository({} as never, {} as never, {} as never);
    const canAccess = (repo as any).canCourierAccessOrder.bind(repo);

    assert.equal(
      canAccess(
        { status: 'cancelled', orderType: 'delivery' },
        { deliveryType: 'cafe_courier', courierId: 'courier-1', pricingRuleSnapshot: { fulfillmentKind: 'internal_courier' } },
        'courier-1',
      ),
      true,
    );
    assert.equal(
      canAccess(
        { status: 'cancelled', orderType: 'delivery' },
        { deliveryType: 'cafe_courier', courierId: 'courier-2', pricingRuleSnapshot: { fulfillmentKind: 'internal_courier' } },
        'courier-1',
      ),
      false,
    );
  });

  it('[RED-K1-06] validateOrderStatusTransition mengembalikan 409 saat kurir menyentuh pesanan internal_courier yang sudah cancelled/completed', () => {
    const resCancelled = validateOrderStatusTransition({
      currentStatus: 'cancelled',
      targetStatus: 'completed',
      orderType: 'delivery',
      paymentMethodCode: 'bank_transfer',
      paymentStatus: 'paid',
      deliveryType: 'cafe_courier',
      fulfillmentKind: 'internal_courier',
      isPayOnFulfillment: false,
      actorRole: 'courier',
    });
    assert.equal(resCancelled.ok, false);
    if (!resCancelled.ok) {
      assert.equal(resCancelled.httpStatus, 409);
    }
  });

  it('[RED-K1-07] updateOrderStatus oleh kurir ke completed menyimpan catatan penerima (dto.note) ke orders.completionNotes', async () => {
    const state = {
      orders: [
        {
          id: 'order-k1-07',
          status: 'delivering',
          orderType: 'delivery',
          paymentMethodCodeSnapshot: 'bank_transfer',
          paymentStatus: 'paid',
          totalAmount: 42000n,
          paymentExpiresAt: null,
          completionNotes: null,
        },
      ],
      deliveries: [
        {
          id: 'del-k1-07',
          orderId: 'order-k1-07',
          deliveryType: 'cafe_courier',
          courierId: 'courier-1',
          pricingRuleSnapshot: { fulfillmentKind: 'internal_courier' },
        },
      ],
    };
    const { db } = createFakeOrdersDb(state);
    const repo = new OrdersRepository(db, {} as never, {} as never);
    (repo as any).resolveCourierIdForActor = async () => 'courier-1';
    (repo as any).findOrderById = async (id: string) => ({ id, completionNotes: state.orders[0].completionNotes });

    await repo.updateOrderStatus(
      'order-k1-07',
      { status: 'completed', note: 'Pesanan selesai diantar (Titip di pos satpam)' } as never,
      { id: 'user-courier-1', role: 'courier' },
    );

    assert.equal(state.orders[0].completionNotes, 'Pesanan selesai diantar (Titip di pos satpam)');
  });
});
