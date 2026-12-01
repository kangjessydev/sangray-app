import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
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

    const [
      currentOrders,
      prevRevenueRow,
      availableMenuRow,
      activePromoRow,
      recentOrdersRaw,
    ] = await Promise.all([
      this.db
        .select({
          id: orders.id,
          status: orders.status,
          orderType: orders.orderType,
          paymentMethodCodeSnapshot: orders.paymentMethodCodeSnapshot,
          paymentMethodSnapshot: orders.paymentMethodSnapshot,
          totalAmount: orders.totalAmount,
          createdAt: orders.createdAt,
        })
        .from(orders)
        .where(
          and(
            gte(orders.createdAt, window.periodStart),
            lte(orders.createdAt, window.periodEnd),
          ),
        ),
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

    let totalRevenue = 0n;
    let completedOrders = 0;
    let activeOrders = 0;
    let cancelledOrders = 0;
    const completedOrderIds: string[] = [];

    const seriesMap = new Map<string, { revenue: bigint; orders: number }>();
    for (const b of window.buckets) {
      seriesMap.set(b.key, { revenue: 0n, orders: 0 });
    }

    const paymentMap = new Map<string, BreakdownItem>();
    const fulfillmentMap = new Map<string, BreakdownItem>([
      ['delivery', { code: 'delivery', label: 'Delivery', orders: 0, revenue: 0n }],
      ['pickup', { code: 'pickup', label: 'Pickup', orders: 0, revenue: 0n }],
    ]);

    for (const ord of currentOrders) {
      const status = (ord.status || '').toLowerCase();
      if (status === 'completed') {
        completedOrders += 1;
        totalRevenue += ord.totalAmount;
        completedOrderIds.push(ord.id);
      } else if (status === 'cancelled') {
        cancelledOrders += 1;
      } else {
        activeOrders += 1;
      }

      if (status !== 'cancelled') {
        const bucketKey =
          range === 'today'
            ? formatWibHourKey(ord.createdAt)
            : formatWibDateKey(ord.createdAt);
        const bucketEntry = seriesMap.get(bucketKey);
        if (bucketEntry) {
          bucketEntry.orders += 1;
          if (status === 'completed') {
            bucketEntry.revenue += ord.totalAmount;
          }
        }

        const payCode = ord.paymentMethodCodeSnapshot || 'other';
        const existingPay = paymentMap.get(payCode);
        if (existingPay) {
          existingPay.orders += 1;
          if (status === 'completed') existingPay.revenue += ord.totalAmount;
        } else {
          paymentMap.set(payCode, {
            code: payCode,
            label: resolvePaymentLabel(payCode, ord.paymentMethodSnapshot),
            orders: 1,
            revenue: status === 'completed' ? ord.totalAmount : 0n,
          });
        }

        const fulKey = ord.orderType === 'pickup' ? 'pickup' : 'delivery';
        const fulEntry = fulfillmentMap.get(fulKey);
        if (fulEntry) {
          fulEntry.orders += 1;
          if (status === 'completed') fulEntry.revenue += ord.totalAmount;
        }
      }
    }

    let topProducts: TopProductItem[] = [];
    if (completedOrderIds.length > 0) {
      const items = await this.db
        .select({
          productName: orderItems.productNameSnapshot,
          quantity: orderItems.quantity,
          subtotal: orderItems.subtotal,
        })
        .from(orderItems)
        .where(inArray(orderItems.orderId, completedOrderIds));

      const prodMap = new Map<string, TopProductItem>();
      for (const item of items) {
        const key = item.productName.trim() || 'Menu';
        const existing = prodMap.get(key);
        if (existing) {
          existing.qtySold += item.quantity;
          existing.revenue += item.subtotal;
        } else {
          prodMap.set(key, {
            productName: key,
            qtySold: item.quantity,
            revenue: item.subtotal,
          });
        }
      }

      topProducts = Array.from(prodMap.values())
        .sort((a, b) => {
          if (b.qtySold !== a.qtySold) return b.qtySold - a.qtySold;
          return b.revenue > a.revenue ? 1 : b.revenue < a.revenue ? -1 : 0;
        })
        .slice(0, 5);
    }

    const previousRevenue = BigInt(prevRevenueRow[0]?.total ?? '0');
    const averageOrderValue =
      completedOrders > 0 ? totalRevenue / BigInt(completedOrders) : 0n;

    const revenueSeries: RevenueSeriesPoint[] = window.buckets.map((b) => {
      const entry = seriesMap.get(b.key) ?? { revenue: 0n, orders: 0 };
      return {
        bucket: b.key,
        label: b.label,
        revenue: entry.revenue,
        orders: entry.orders,
      };
    });

    const paymentBreakdown = Array.from(paymentMap.values()).sort(
      (a, b) => b.orders - a.orders,
    );

    const fulfillmentBreakdown = Array.from(fulfillmentMap.values());

    return {
      range,
      periodStart: window.periodStart.toISOString(),
      periodEnd: window.periodEnd.toISOString(),
      kpi: {
        totalRevenue,
        previousRevenue,
        revenueGrowthPct: computeGrowthPct(totalRevenue, previousRevenue),
        totalOrders: currentOrders.length,
        completedOrders,
        activeOrders,
        cancelledOrders,
        averageOrderValue,
        availableMenuCount: availableMenuRow[0]?.count ?? 0,
        activePromoCount: activePromoRow[0]?.count ?? 0,
      },
      revenueSeries,
      paymentBreakdown,
      fulfillmentBreakdown,
      topProducts,
      recentOrders: recentOrdersRaw,
    };
  }
}
