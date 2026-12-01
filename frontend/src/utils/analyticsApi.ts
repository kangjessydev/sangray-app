import { request } from '@/api/client';

export type AnalyticsRange = 'today' | '7d' | '30d';

export interface AnalyticsKpi {
  totalRevenue: string;
  previousRevenue: string;
  revenueGrowthPct: number | null;
  totalOrders: number;
  completedOrders: number;
  activeOrders: number;
  cancelledOrders: number;
  averageOrderValue: string;
  availableMenuCount: number;
  activePromoCount: number;
}

export interface AnalyticsRevenuePoint {
  bucket: string;
  label: string;
  revenue: string;
  orders: number;
}

export interface AnalyticsBreakdownItem {
  code: string;
  label: string;
  orders: number;
  revenue: string;
}

export interface AnalyticsTopProduct {
  productName: string;
  qtySold: number;
  revenue: string;
}

export interface AnalyticsRecentOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  orderType: string;
  status: string;
  paymentMethodCode: string;
  totalAmount: string;
  createdAt: string;
}

export interface AdminAnalyticsOverview {
  range: AnalyticsRange;
  periodStart: string;
  periodEnd: string;
  kpi: AnalyticsKpi;
  revenueSeries: AnalyticsRevenuePoint[];
  paymentBreakdown: AnalyticsBreakdownItem[];
  fulfillmentBreakdown: AnalyticsBreakdownItem[];
  topProducts: AnalyticsTopProduct[];
  recentOrders: AnalyticsRecentOrder[];
}

export function fetchAdminAnalyticsOverview(
  range: AnalyticsRange = '7d',
): Promise<AdminAnalyticsOverview> {
  return request<AdminAnalyticsOverview>(
    `/admin/analytics/overview?range=${encodeURIComponent(range)}`,
  );
}
