import 'reflect-metadata';
import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { analyticsOverviewQuerySchema } from './analytics.dto';
import {
  AnalyticsService,
  buildAnalyticsPeriodWindow,
  computeGrowthPct,
  resolvePaymentLabel,
} from './analytics.service';
import type { DrizzleDb } from '../../database/database.module';

describe('Analytics Module — ADR-015 Overview & Laporan Bisnis (Fase 1)', () => {
  it('DTO menerima range today/7d/30d, default 7d, dan menolak field tak dikenal (.strict())', () => {
    const def = analyticsOverviewQuerySchema.parse({});
    assert.equal(def.range, '7d');

    const ok = analyticsOverviewQuerySchema.parse({ range: '30d' });
    assert.equal(ok.range, '30d');

    const badRange = analyticsOverviewQuerySchema.safeParse({ range: '90d' });
    assert.equal(badRange.success, false);

    const extraField = analyticsOverviewQuerySchema.safeParse({
      range: 'today',
      injected: 'x',
    });
    assert.equal(extraField.success, false);
  });

  it('buildAnalyticsPeriodWindow menghasilkan jumlah bucket WIB yang tepat untuk today (24), 7d (7), & 30d (30)', () => {
    const ref = new Date('2026-11-26T03:00:00.000Z'); // 10:00 WIB
    const wToday = buildAnalyticsPeriodWindow('today', ref);
    assert.equal(wToday.buckets.length, 24);
    assert.equal(wToday.buckets[0].key, '00');
    assert.equal(wToday.buckets[23].key, '23');

    const w7 = buildAnalyticsPeriodWindow('7d', ref);
    assert.equal(w7.buckets.length, 7);
    assert.equal(w7.buckets[0].key, '2026-11-20');
    assert.equal(w7.buckets[6].key, '2026-11-26');

    const w30 = buildAnalyticsPeriodWindow('30d', ref);
    assert.equal(w30.buckets.length, 30);
    assert.equal(w30.buckets[29].key, '2026-11-26');
  });

  it('computeGrowthPct menghitung pertumbuhan BIGINT akurat & aman saat previous = 0n', () => {
    assert.equal(computeGrowthPct(0n, 0n), 0);
    assert.equal(computeGrowthPct(50_000n, 0n), null);
    assert.equal(computeGrowthPct(150_000n, 100_000n), 50);
    assert.equal(computeGrowthPct(75_000n, 100_000n), -25);
  });

  it('resolvePaymentLabel memprioritaskan snapshot.name dan fallback aman untuk kode legacy', () => {
    assert.equal(resolvePaymentLabel('transfer_bri', { name: 'Transfer BRI' }), 'Transfer BRI');
    assert.equal(resolvePaymentLabel('cash_pickup', null), 'Bayar di Kasir');
    assert.equal(resolvePaymentLabel('gopay_qris', null), 'QRIS / GoPay');
  });

  it('AnalyticsService.getOverview aman pada DB kosong 0 baris (tanpa NaN / division by zero)', async () => {
    let callIdx = 0;
    const mockResults = [
      [{ totalRevenue: '0', totalOrders: 0, completedOrders: 0, activeOrders: 0, cancelledOrders: 0 }], // kpiRows
      [], // seriesRows
      [], // paymentRows
      [], // fulfillmentRows
      [], // topProductsRows
      [{ total: '0' }], // prevRevenueRow
      [{ count: 0 }], // availableMenuRow
      [{ count: 0 }], // activePromoRow
      [], // recentOrdersRaw
    ];
    const chain = {
      from() {
        return this;
      },
      innerJoin() {
        return this;
      },
      where() {
        return this;
      },
      groupBy() {
        return this;
      },
      orderBy() {
        return this;
      },
      limit() {
        return this;
      },
      then(onFulfilled?: (value: unknown[]) => unknown, onRejected?: (reason: unknown) => unknown) {
        return Promise.resolve(mockResults[callIdx++] ?? []).then(onFulfilled, onRejected);
      },
    };
    const mockDb = {
      select() {
        return chain;
      },
    } as unknown as DrizzleDb;

    const svc = new AnalyticsService(mockDb);
    const res = await svc.getOverview('7d', new Date('2026-11-26T03:00:00.000Z'));

    assert.equal(res.range, '7d');
    assert.equal(res.kpi.totalRevenue, 0n);
    assert.equal(res.kpi.previousRevenue, 0n);
    assert.equal(res.kpi.revenueGrowthPct, 0);
    assert.equal(res.kpi.totalOrders, 0);
    assert.equal(res.kpi.averageOrderValue, 0n);
    assert.equal(res.revenueSeries.length, 7);
    assert.equal(res.revenueSeries.every((p) => p.revenue === 0n && p.orders === 0), true);
    assert.equal(res.fulfillmentBreakdown.length, 2);
    assert.equal(res.topProducts.length, 0);
    assert.equal(res.recentOrders.length, 0);
  });
});
