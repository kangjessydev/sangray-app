import 'reflect-metadata';
import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DrizzleDb } from '../../database/database.module';
import { orderItems, orders, products, promotions } from '../../database/schema';
import { AnalyticsService } from './analytics.service';

interface RecordedQuery {
  fields: Record<string, unknown>;
  table: unknown;
  hasInnerJoin: boolean;
  hasGroupBy: boolean;
  hasOrderBy: boolean;
  limitValue: number | null;
  whereArg: unknown;
}

interface MockSpy {
  queries: RecordedQuery[];
  groupByCount: number;
  innerJoinCount: number;
  limitCalls: number[];
  orderItemsWithoutJoinCount: number;
  inArrayDetected: boolean;
}

function containsInArrayOrIdList(node: unknown, depth = 0): boolean {
  if (!node || typeof node !== 'object' || depth > 8) {
    return false;
  }
  const record = node as Record<string, unknown>;
  if (Array.isArray(record.queryChunks)) {
    for (const chunk of record.queryChunks) {
      if (chunk && typeof chunk === 'object') {
        const chunkRec = chunk as Record<string, unknown>;
        if (Array.isArray(chunkRec.value) && chunkRec.value.some((v) => typeof v === 'string' && v.includes(' in ('))) {
          return true;
        }
      }
      if (containsInArrayOrIdList(chunk, depth + 1)) {
        return true;
      }
    }
  }
  if (Array.isArray(node)) {
    return node.some((item) => containsInArrayOrIdList(item, depth + 1));
  }
  for (const val of Object.values(record)) {
    if (val && typeof val === 'object' && containsInArrayOrIdList(val, depth + 1)) {
      return true;
    }
  }
  return false;
}

function createThenableDrizzleMock(
  resolver: (query: RecordedQuery) => unknown[],
): { db: DrizzleDb; spy: MockSpy } {
  const spy: MockSpy = {
    queries: [],
    groupByCount: 0,
    innerJoinCount: 0,
    limitCalls: [],
    orderItemsWithoutJoinCount: 0,
    inArrayDetected: false,
  };

  const db = {
    select(fields: Record<string, unknown> = {}) {
      const state: RecordedQuery = {
        fields,
        table: null,
        hasInnerJoin: false,
        hasGroupBy: false,
        hasOrderBy: false,
        limitValue: null,
        whereArg: null,
      };
      let finalized = false;

      const finalize = () => {
        if (!finalized) {
          finalized = true;
          spy.queries.push(state);
          if (state.table === orderItems && !state.hasInnerJoin) {
            spy.orderItemsWithoutJoinCount += 1;
          }
        }
        return resolver(state);
      };

      const builder: Record<string, unknown> = {
        from(table: unknown) {
          state.table = table;
          return builder;
        },
        innerJoin() {
          state.hasInnerJoin = true;
          spy.innerJoinCount += 1;
          return builder;
        },
        leftJoin() {
          return builder;
        },
        where(condition: unknown) {
          state.whereArg = condition;
          if (containsInArrayOrIdList(condition)) {
            spy.inArrayDetected = true;
          }
          return builder;
        },
        groupBy() {
          state.hasGroupBy = true;
          spy.groupByCount += 1;
          return builder;
        },
        orderBy() {
          state.hasOrderBy = true;
          return builder;
        },
        limit(n: number) {
          state.limitValue = n;
          spy.limitCalls.push(n);
          return builder;
        },
        then(
          onFulfilled?: (value: unknown[]) => unknown,
          onRejected?: (reason: unknown) => unknown,
        ) {
          return Promise.resolve(finalize()).then(onFulfilled, onRejected);
        },
      };

      return builder;
    },
  } as unknown as DrizzleDb;

  return { db, spy };
}

describe('Analytics SQL Aggregation Hardening [BUG-3C-03 / SEC-3C-05]', () => {
  const refDate = new Date('2026-11-26T03:00:00.000Z'); // 2026-11-26 10:00 WIB

  it('menggunakan SQL GROUP BY, INNER JOIN, dan LIMIT tanpa query inArray/orderItems berbasis list ID', async () => {
    const { db, spy } = createThenableDrizzleMock((q) => {
      if (q.table === orders && !q.hasGroupBy && !q.hasOrderBy && q.limitValue === null) {
        // Mengembalikan 1 order completed jika kode lama masih menarik raw orders,
        // agar jalur orderItems(inArray) juga terdeteksi bila masih ada.
        const fieldKeys = Object.keys(q.fields);
        if (fieldKeys.includes('id') && fieldKeys.includes('status')) {
          return [
            {
              id: 'ord-legacy-1',
              status: 'completed',
              orderType: 'pickup',
              paymentMethodCodeSnapshot: 'cash_pickup',
              paymentMethodSnapshot: null,
              totalAmount: 50_000n,
              createdAt: refDate,
            },
          ];
        }
      }
      return [];
    });

    const svc = new AnalyticsService(db);
    await svc.getOverview('30d', refDate);

    assert.ok(
      spy.groupByCount >= 4,
      `Harus memanggil .groupBy() minimal 4 kali (series, payment, fulfillment, topProducts), aktual: ${spy.groupByCount}`,
    );
    assert.ok(
      spy.innerJoinCount >= 1,
      `Harus memanggil .innerJoin() minimal 1 kali untuk topProducts join orders, aktual: ${spy.innerJoinCount}`,
    );
    assert.ok(
      spy.limitCalls.length >= 2,
      `Harus memanggil .limit() minimal 2 kali (topProducts & recentOrders), aktual: ${spy.limitCalls.length}`,
    );
    assert.ok(
      spy.limitCalls.includes(5),
      `Harus memanggil .limit(5) untuk topProducts, aktual: [${spy.limitCalls.join(', ')}]`,
    );
    assert.equal(
      spy.orderItemsWithoutJoinCount,
      0,
      'Dilarang query orderItems tanpa innerJoin orders',
    );
    assert.equal(
      spy.inArrayDetected,
      false,
      'Dilarang menggunakan inArray(...) pada daftar orderId (risiko batas 65.535 bind-param PostgreSQL)',
    );
  });

  it('memetakan hasil baris SQL aggregation ke KPI, 30 bucket WIB, paymentBreakdown, fulfillmentBreakdown, dan topProducts (BigInt aman)', async () => {
    const { db, spy } = createThenableDrizzleMock((q) => {
      const keys = Object.keys(q.fields);

      if (q.table === products) {
        return [{ count: 14 }];
      }
      if (q.table === promotions) {
        return [{ count: 3 }];
      }

      // topProducts: query pada orderItems dengan innerJoin + groupBy + limit(5)
      if (q.table === orderItems || q.hasInnerJoin) {
        return [
          { productName: 'Kopi Susu Sangray', qtySold: 42, revenue: '9007199254740993' },
          { productName: 'Americano Dingin', qtySold: 25, revenue: '625000' },
          { productName: 'Matcha Latte', qtySold: 18, revenue: '540000' },
          { productName: 'Croissant Butter', qtySold: 12, revenue: '360000' },
          { productName: 'Brownies Panggang', qtySold: 9, revenue: '270000' },
        ];
      }

      // recentOrders: limit(8) pada orders
      if (q.table === orders && q.limitValue !== null && !q.hasGroupBy) {
        return [
          {
            id: 'ord-1',
            orderNumber: 'SGR-1001',
            customerName: 'Budi',
            orderType: 'delivery',
            status: 'completed',
            paymentMethodCode: 'transfer_bri',
            totalAmount: 150_000n,
            createdAt: refDate,
          },
        ];
      }

      // Queries dengan groupBy pada orders
      if (q.table === orders && q.hasGroupBy) {
        if (keys.some((k) => /bucket|date|day|hour/i.test(k))) {
          return [
            { bucket: '2026-10-28', orders: 3, revenue: '1000000' },
            { bucket: '2026-11-26', orders: 4, revenue: '1500000' },
          ];
        }
        if (keys.some((k) => /payment|code/i.test(k))) {
          return [
            {
              code: 'transfer_bri',
              snapshotName: 'Transfer BRI',
              orders: 4,
              revenue: '1800000',
            },
            {
              code: 'gopay_qris',
              snapshotName: null,
              orders: 3,
              revenue: '700000',
            },
          ];
        }
        if (keys.some((k) => /orderType|fulfillment/i.test(k))) {
          return [
            { orderType: 'pickup', orders: 3, revenue: '900000' },
            { orderType: 'delivery', orders: 4, revenue: '1600000' },
          ];
        }
        if (keys.some((k) => /status/i.test(k))) {
          return [
            { status: 'completed', orders: 5, revenue: '2500000' },
            { status: 'pending', orders: 2, revenue: '0' },
            { status: 'cancelled', orders: 1, revenue: '0' },
          ];
        }
      }

      // Queries non-groupBy pada orders: prevRevenueRow vs KPI aggregate row
      if (q.table === orders && !q.hasGroupBy) {
        if (keys.length === 1 && keys[0] === 'total') {
          return [{ total: '2000000' }];
        }
        return [
          {
            totalRevenue: '2500000',
            totalOrders: 8,
            completedOrders: 5,
            activeOrders: 2,
            cancelledOrders: 1,
          },
        ];
      }

      return [];
    });

    const svc = new AnalyticsService(db);
    const res = await svc.getOverview('30d', refDate);

    assert.ok(spy.groupByCount >= 4, 'Harus menggunakan SQL groupBy');
    assert.ok(spy.innerJoinCount >= 1, 'Harus menggunakan SQL innerJoin');

    // KPI
    assert.equal(res.kpi.totalRevenue, 2_500_000n);
    assert.equal(res.kpi.previousRevenue, 2_000_000n);
    assert.equal(res.kpi.revenueGrowthPct, 25);
    assert.equal(res.kpi.totalOrders, 8);
    assert.equal(res.kpi.completedOrders, 5);
    assert.equal(res.kpi.activeOrders, 2);
    assert.equal(res.kpi.cancelledOrders, 1);
    assert.equal(res.kpi.averageOrderValue, 500_000n);
    assert.equal(res.kpi.availableMenuCount, 14);
    assert.equal(res.kpi.activePromoCount, 3);

    // 30 bucket harian WIB
    assert.equal(res.revenueSeries.length, 30);
    assert.equal(res.revenueSeries[0].bucket, '2026-10-28');
    assert.equal(res.revenueSeries[0].orders, 3);
    assert.equal(res.revenueSeries[0].revenue, 1_000_000n);
    assert.equal(res.revenueSeries[1].bucket, '2026-10-29');
    assert.equal(res.revenueSeries[1].orders, 0);
    assert.equal(res.revenueSeries[1].revenue, 0n);
    assert.equal(res.revenueSeries[29].bucket, '2026-11-26');
    assert.equal(res.revenueSeries[29].orders, 4);
    assert.equal(res.revenueSeries[29].revenue, 1_500_000n);

    // paymentBreakdown
    assert.equal(res.paymentBreakdown.length, 2);
    const bri = res.paymentBreakdown.find((p) => p.code === 'transfer_bri');
    const qris = res.paymentBreakdown.find((p) => p.code === 'gopay_qris');
    assert.ok(bri);
    assert.equal(bri.label, 'Transfer BRI');
    assert.equal(bri.orders, 4);
    assert.equal(bri.revenue, 1_800_000n);
    assert.ok(qris);
    assert.equal(qris.label, 'QRIS / GoPay');
    assert.equal(qris.orders, 3);
    assert.equal(qris.revenue, 700_000n);

    // fulfillmentBreakdown
    const pickup = res.fulfillmentBreakdown.find((f) => f.code === 'pickup');
    const delivery = res.fulfillmentBreakdown.find((f) => f.code === 'delivery');
    assert.ok(pickup);
    assert.equal(pickup.orders, 3);
    assert.equal(pickup.revenue, 900_000n);
    assert.ok(delivery);
    assert.equal(delivery.orders, 4);
    assert.equal(delivery.revenue, 1_600_000n);

    // topProducts (maks 5, BigInt aman)
    assert.equal(res.topProducts.length, 5);
    assert.equal(res.topProducts[0].productName, 'Kopi Susu Sangray');
    assert.equal(res.topProducts[0].qtySold, 42);
    assert.equal(res.topProducts[0].revenue, 9007199254740993n);
  });

  it('aman pada edge case DB kosong 0 baris (tanpa NaN atau division by zero)', async () => {
    const { db, spy } = createThenableDrizzleMock((q) => {
      if (q.table === products || q.table === promotions) {
        return [{ count: 0 }];
      }
      if (q.table === orders && !q.hasGroupBy && q.limitValue === null) {
        const keys = Object.keys(q.fields);
        if (keys.length === 1 && keys[0] === 'total') {
          return [{ total: '0' }];
        }
      }
      return [];
    });

    const svc = new AnalyticsService(db);
    const res = await svc.getOverview('30d', refDate);

    assert.ok(spy.groupByCount >= 4, 'Tetap menjalankan query SQL groupBy pada DB kosong');
    assert.ok(spy.innerJoinCount >= 1, 'Tetap menjalankan query SQL innerJoin pada DB kosong');
    assert.equal(res.kpi.totalRevenue, 0n);
    assert.equal(res.kpi.previousRevenue, 0n);
    assert.equal(res.kpi.revenueGrowthPct, 0);
    assert.equal(Number.isNaN(res.kpi.revenueGrowthPct), false);
    assert.equal(res.kpi.totalOrders, 0);
    assert.equal(res.kpi.completedOrders, 0);
    assert.equal(res.kpi.activeOrders, 0);
    assert.equal(res.kpi.cancelledOrders, 0);
    assert.equal(res.kpi.averageOrderValue, 0n);
    assert.equal(res.kpi.availableMenuCount, 0);
    assert.equal(res.kpi.activePromoCount, 0);
    assert.equal(res.revenueSeries.length, 30);
    assert.equal(
      res.revenueSeries.every((p) => p.revenue === 0n && p.orders === 0),
      true,
    );
    assert.equal(res.paymentBreakdown.length, 0);
    assert.equal(res.fulfillmentBreakdown.length, 2);
    assert.equal(
      res.fulfillmentBreakdown.every((f) => f.orders === 0 && f.revenue === 0n),
      true,
    );
    assert.equal(res.topProducts.length, 0);
    assert.equal(res.recentOrders.length, 0);
  });
});
