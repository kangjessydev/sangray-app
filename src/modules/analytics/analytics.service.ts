import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import { orderItems, orders, products, promotions } from '../../database/schema';
import { AnalyticsRange } from './analytics.dto';

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export interface RevenueSeriesPoint {
  bucket: string;
  label: string;
  revenue: bigint;
  orders: number;
}

export interface BreakdownItem {
  code: string;
  label: string;
  orders: number;
  revenue: bigint;
}

export interface TopProductItem {
  productName: string;
  qtySold: number;
  revenue: bigint;
}

export interface AnalyticsPeriodWindow {
  range: AnalyticsRange;
  periodStart: Date;
  periodEnd: Date;
  previousStart: Date;
  previousEnd: Date;
  buckets: Array<{ key: string; label: string }>;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatWibDateKey(date: Date): string {
  const shifted = new Date(date.getTime() + WIB_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = pad2(shifted.getUTCMonth() + 1);
  const d = pad2(shifted.getUTCDate());
  return `${y}-${m}-${d}`;
}

export function formatWibHourKey(date: Date): string {
  const shifted = new Date(date.getTime() + WIB_OFFSET_MS);
  return pad2(shifted.getUTCHours());
}

export function buildAnalyticsPeriodWindow(
  range: AnalyticsRange,
  now = new Date(),
): AnalyticsPeriodWindow {
  const shifted = new Date(now.getTime() + WIB_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = shifted.getUTCMonth();
  const d = shifted.getUTCDate();

  const todayStartMs = Date.UTC(y, m, d, 0, 0, 0, 0) - WIB_OFFSET_MS;
  const todayEndMs = Date.UTC(y, m, d, 23, 59, 59, 999) - WIB_OFFSET_MS;

  if (range === 'today') {
    const buckets = Array.from({ length: 24 }, (_, hour) => ({
      key: pad2(hour),
      label: `${pad2(hour)}:00`,
    }));
    return {
      range,
      periodStart: new Date(todayStartMs),
      periodEnd: new Date(todayEndMs),
      previousStart: new Date(todayStartMs - DAY_MS),
      previousEnd: new Date(todayEndMs - DAY_MS),
      buckets,
    };
  }

  const days = range === '30d' ? 30 : 7;
  const periodStartMs = todayStartMs - (days - 1) * DAY_MS;
  const previousEndMs = periodStartMs - 1;
  const previousStartMs = periodStartMs - days * DAY_MS;

  const buckets: Array<{ key: string; label: string }> = [];
  for (let i = 0; i < days; i += 1) {
    const dayDate = new Date(periodStartMs + i * DAY_MS);
    const s = new Date(dayDate.getTime() + WIB_OFFSET_MS);
    const key = formatWibDateKey(dayDate);
    const label = `${s.getUTCDate()} ${MONTH_SHORT_ID[s.getUTCMonth()]}`;
    buckets.push({ key, label });
  }

  return {
    range,
    periodStart: new Date(periodStartMs),
    periodEnd: new Date(todayEndMs),
    previousStart: new Date(previousStartMs),
    previousEnd: new Date(previousEndMs),
    buckets,
  };
}

export function computeGrowthPct(current: bigint, previous: bigint): number | null {
  if (previous === 0n) {
    return current === 0n ? 0 : null;
  }
  const scaled = ((current - previous) * 1000n) / previous;
  return Number(scaled) / 10;
}

export function resolvePaymentLabel(code: string, snapshot: unknown): string {
  const snap = snapshot as { name?: string } | null | undefined;
  if (snap && typeof snap.name === 'string' && snap.name.trim().length > 0) {
    return snap.name.trim();
  }
  switch (code) {
    case 'gopay_qris':
      return 'QRIS / GoPay';
    case 'bank_transfer':
      return 'Transfer Bank';
    case 'cash_pickup':
      return 'Bayar di Kasir';
    case 'cash':
      return 'COD Kurir';
    default:
      return code;
  }
}

@Injectable()
export class AnalyticsService {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  async getOverview(range: AnalyticsRange, now = new Date()) {
    const window = buildAnalyticsPeriodWindow(range, now);
    const periodWhere = and(
      gte(orders.createdAt, window.periodStart),
      lte(orders.createdAt, window.periodEnd),
    );
    const nonCancelledPeriodWhere = and(
      periodWhere,
      sql`lower(${orders.status}) <> 'cancelled'`,
    );

    const bucketExpr =
      range === 'today'
        ? sql<string>`to_char(${orders.createdAt} AT TIME ZONE 'Asia/Jakarta', 'HH24')`
        : sql<string>`to_char(${orders.createdAt} AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')`;
    const paymentCodeExpr = sql<string>`coalesce(nullif(trim(${orders.paymentMethodCodeSnapshot}), ''), 'other')`;
    const fulfillmentExpr = sql<string>`case when ${orders.orderType} = 'pickup' then 'pickup' else 'delivery' end`;
    const productNameExpr = sql<string>`coalesce(nullif(trim(${orderItems.productNameSnapshot}), ''), 'Menu')`;

    const [
      kpiRows,
      seriesRows,
      paymentRows,
      fulfillmentRows,
      topProductsRows,
      prevRevenueRow,
      availableMenuRow,
      activePromoRow,
      recentOrdersRaw,
    ] = await Promise.all([
      this.db
        .select({
          totalRevenue: sql<string>`coalesce(sum(${orders.totalAmount}) filter (where lower(${orders.status}) = 'completed'), 0)::text`,
          totalOrders: sql<number>`count(*)::int`,
          completedOrders: sql<number>`count(*) filter (where lower(${orders.status}) = 'completed')::int`,
          activeOrders: sql<number>`count(*) filter (where lower(${orders.status}) not in ('completed', 'cancelled'))::int`,
          cancelledOrders: sql<number>`count(*) filter (where lower(${orders.status}) = 'cancelled')::int`,
        })
        .from(orders)
        .where(periodWhere),
      this.db
        .select({
          bucket: bucketExpr,
          orders: sql<number>`count(*)::int`,
          revenue: sql<string>`coalesce(sum(${orders.totalAmount}) filter (where lower(${orders.status}) = 'completed'), 0)::text`,
        })
        .from(orders)
        .where(nonCancelledPeriodWhere)
        .groupBy(bucketExpr),
      this.db
        .select({
          code: paymentCodeExpr,
          snapshotName: sql<string | null>`max(${orders.paymentMethodSnapshot}->>'name')`,
          orders: sql<number>`count(*)::int`,
          revenue: sql<string>`coalesce(sum(${orders.totalAmount}) filter (where lower(${orders.status}) = 'completed'), 0)::text`,
        })
        .from(orders)
        .where(nonCancelledPeriodWhere)
        .groupBy(paymentCodeExpr)
        .orderBy(desc(sql`count(*)`)),
      this.db
        .select({
          orderType: fulfillmentExpr,
          orders: sql<number>`count(*)::int`,
          revenue: sql<string>`coalesce(sum(${orders.totalAmount}) filter (where lower(${orders.status}) = 'completed'), 0)::text`,
        })
        .from(orders)
        .where(nonCancelledPeriodWhere)
        .groupBy(fulfillmentExpr),
      this.db
        .select({
          productName: productNameExpr,
          qtySold: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int`,
          revenue: sql<string>`coalesce(sum(${orderItems.subtotal}), 0)::text`,
        })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .where(and(periodWhere, eq(orders.status, 'completed')))
        .groupBy(productNameExpr)
        .orderBy(
          desc(sql`coalesce(sum(${orderItems.quantity}), 0)`),
          desc(sql`coalesce(sum(${orderItems.subtotal}), 0)`),
        )
        .limit(5),
      this.db
        .select({
          total: sql<string>`coalesce(sum(${orders.totalAmount}), 0)::text`,
        })
        .from(orders)
        .where(
          and(
            eq(orders.status, 'completed'),
            gte(orders.createdAt, window.previousStart),
            lte(orders.createdAt, window.previousEnd),
          ),
        ),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(products)
        .where(and(eq(products.isActive, true), eq(products.isAvailable, true))),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(promotions)
        .where(eq(promotions.isActive, true)),
      this.db
        .select({
          id: orders.id,
          orderNumber: orders.orderNumber,
          customerName: orders.customerName,
          orderType: orders.orderType,
          status: orders.status,
          paymentMethodCode: orders.paymentMethodCodeSnapshot,
          totalAmount: orders.totalAmount,
          createdAt: orders.createdAt,
        })
        .from(orders)
        .orderBy(desc(orders.createdAt))
        .limit(8),
    ]);

    const kpiRow = kpiRows[0];
    const totalRevenue = BigInt(kpiRow?.totalRevenue ?? '0');
    const totalOrders = kpiRow?.totalOrders ?? 0;
    const completedOrders = kpiRow?.completedOrders ?? 0;
    const activeOrders = kpiRow?.activeOrders ?? 0;
    const cancelledOrders = kpiRow?.cancelledOrders ?? 0;

    const seriesMap = new Map<string, { revenue: bigint; orders: number }>();
    for (const row of seriesRows) {
      seriesMap.set(row.bucket, {
        orders: row.orders,
        revenue: BigInt(row.revenue ?? '0'),
      });
    }

    const revenueSeries: RevenueSeriesPoint[] = window.buckets.map((b) => {
      const entry = seriesMap.get(b.key) ?? { revenue: 0n, orders: 0 };
      return {
        bucket: b.key,
        label: b.label,
        revenue: entry.revenue,
        orders: entry.orders,
      };
    });

    const paymentBreakdown: BreakdownItem[] = paymentRows
      .map((row) => ({
        code: row.code,
        label: resolvePaymentLabel(
          row.code,
          row.snapshotName ? { name: row.snapshotName } : null,
        ),
        orders: row.orders,
        revenue: BigInt(row.revenue ?? '0'),
      }))
      .sort((a, b) => b.orders - a.orders);

    const fulfillmentMap = new Map<string, BreakdownItem>([
      ['delivery', { code: 'delivery', label: 'Delivery', orders: 0, revenue: 0n }],
      ['pickup', { code: 'pickup', label: 'Pickup', orders: 0, revenue: 0n }],
    ]);
    for (const row of fulfillmentRows) {
      const key = row.orderType === 'pickup' ? 'pickup' : 'delivery';
      const entry = fulfillmentMap.get(key);
      if (entry) {
        entry.orders += row.orders;
        entry.revenue += BigInt(row.revenue ?? '0');
      }
    }

    const topProducts: TopProductItem[] = topProductsRows.slice(0, 5).map((row) => ({
      productName: row.productName,
      qtySold: row.qtySold,
      revenue: BigInt(row.revenue ?? '0'),
    }));

    const previousRevenue = BigInt(prevRevenueRow[0]?.total ?? '0');
    const averageOrderValue =
      completedOrders > 0 ? totalRevenue / BigInt(completedOrders) : 0n;

    return {
      range,
      periodStart: window.periodStart.toISOString(),
      periodEnd: window.periodEnd.toISOString(),
      kpi: {
        totalRevenue,
        previousRevenue,
        revenueGrowthPct: computeGrowthPct(totalRevenue, previousRevenue),
        totalOrders,
        completedOrders,
        activeOrders,
        cancelledOrders,
        averageOrderValue,
        availableMenuCount: availableMenuRow[0]?.count ?? 0,
        activePromoCount: activePromoRow[0]?.count ?? 0,
      },
      revenueSeries,
      paymentBreakdown,
      fulfillmentBreakdown: Array.from(fulfillmentMap.values()),
      topProducts,
      recentOrders: recentOrdersRaw,
    };
  }
}
