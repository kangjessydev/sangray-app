import { request } from '@/api/client';

export type FulfillmentKind = 'pickup' | 'internal_courier' | 'external_courier';
export type PricingMode = 'free' | 'flat' | 'distance_base_per_km' | 'tiered_zones';
export type ShippingBadgeType = 'hemat' | 'instan';
export type PaymentMethodArchetype = 'qr_image' | 'account_transfer' | 'pay_on_fulfillment';

export interface PeakHourConfig {
  enabled: boolean;
  startTime: string;
  endTime: string;
  surcharge: number;
}

export interface TieredZoneItem {
  label?: string;
  minDistanceM: number;
  maxDistanceM: number;
  fee: number;
}

export interface ShippingPricingConfig {
  flatFee?: number;
  baseFee?: number;
  includedDistanceM?: number;
  pricePerKm?: number;
  roundingIncrement?: number;
  tiers?: TieredZoneItem[];
  peakHour?: PeakHourConfig;
}

export interface ShippingOperatingHours {
  startTime?: string;
  endTime?: string;
  prepMinutes?: number;
  activeSlots?: string[];
  badge?: ShippingBadgeType | null;
}

export interface ShippingMethodItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  fulfillmentKind: FulfillmentKind;
  pricingMode: PricingMode;
  pricingConfig: ShippingPricingConfig;
  operatingHours: ShippingOperatingHours | null;
  maxDistanceM: number | null;
  sortOrder: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ShippingMethodPayload {
  code?: string;
  name: string;
  description?: string | null;
  fulfillmentKind: FulfillmentKind;
  pricingMode: PricingMode;
  pricingConfig: ShippingPricingConfig;
  operatingHours?: ShippingOperatingHours | null;
  maxDistanceM?: number | null;
  sortOrder?: number;
  isActive: boolean;
}

export interface SimulationPoint {
  distanceM: number;
  distanceKm: number;
  available: boolean;
  outOfRange: boolean;
  normalFee: string | null;
  peakFee: string | null;
  matchedTierLabel?: string;
  reason?: string;
}

export interface SimulatePricingResponse {
  pricingMode: PricingMode;
  maxDistanceM: number | null;
  points: SimulationPoint[];
}

export interface PaymentMethodConfig {
  qrImageUrl?: string;
  logoUrl?: string;
  merchantName?: string;
  providerName?: string;
  accountNumber?: string;
  accountHolder?: string;
  instruction?: string;
  requireCashConfirmationOnComplete?: boolean;
}

export interface PaymentMethodItem {
  id: string;
  code: string;
  name: string;
  type: 'cash' | 'online';
  provider: string | null;
  archetype: PaymentMethodArchetype;
  description: string | null;
  config: PaymentMethodConfig;
  allowedOrderTypes: ('delivery' | 'pickup')[];
  allowedShippingCodes: string[] | null;
  minOrderAmount: string | null;
  maxOrderAmount: string | null;
  requiresProof: boolean;
  sortOrder: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface PaymentMethodPayload {
  code?: string;
  name: string;
  provider?: string | null;
  archetype: PaymentMethodArchetype;
  description?: string | null;
  config: PaymentMethodConfig;
  allowedOrderTypes: ('delivery' | 'pickup')[];
  allowedShippingCodes?: string[] | null;
  minOrderAmount?: string | null;
  maxOrderAmount?: string | null;
  requiresProof?: boolean;
  sortOrder?: number;
  isActive: boolean;
}

export interface RemoveOrArchiveResult<T> {
  deleted: boolean;
  archived: boolean;
  message?: string;
  id?: string;
  item?: T;
}

// --- Shipping Methods API ---

export function fetchPublicShippingMethods(): Promise<ShippingMethodItem[]> {
  return request<ShippingMethodItem[]>('/shipping-methods', { skipAuthRedirect: true });
}

export function fetchAdminShippingMethods(): Promise<ShippingMethodItem[]> {
  return request<ShippingMethodItem[]>('/admin/shipping-methods');
}

export function createAdminShippingMethod(
  payload: ShippingMethodPayload & { code: string },
): Promise<ShippingMethodItem> {
  return request<ShippingMethodItem>('/admin/shipping-methods', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAdminShippingMethod(
  id: string,
  payload: Partial<ShippingMethodPayload>,
): Promise<ShippingMethodItem> {
  return request<ShippingMethodItem>(`/admin/shipping-methods/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function reorderAdminShippingMethods(
  items: Array<{ id: string; sortOrder: number }>,
): Promise<{ updated: number; items: Array<{ id: string; sortOrder: number }> }> {
  return request<{ updated: number; items: Array<{ id: string; sortOrder: number }> }>(
    '/admin/shipping-methods/reorder',
    {
      method: 'PATCH',
      body: JSON.stringify({
        items: items.map((item) => ({
          id: item.id,
          sortOrder: Math.max(0, Math.floor(Number(item.sortOrder) || 0)),
        })),
      }),
    },
  );
}

export function deleteAdminShippingMethod(
  id: string,
): Promise<RemoveOrArchiveResult<ShippingMethodItem>> {
  return request<RemoveOrArchiveResult<ShippingMethodItem>>(`/admin/shipping-methods/${id}`, {
    method: 'DELETE',
  });
}

export function simulateAdminShippingPricing(payload: {
  pricingMode: PricingMode;
  pricingConfig: ShippingPricingConfig;
  maxDistanceM?: number | null;
  sampleDistancesM?: number[];
}): Promise<SimulatePricingResponse> {
  return request<SimulatePricingResponse>('/admin/shipping-methods/simulate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// --- Payment Methods API ---

export function fetchPublicPaymentMethods(params?: {
  orderType?: 'delivery' | 'pickup';
  shippingCode?: string;
}): Promise<PaymentMethodItem[]> {
  const qs = new URLSearchParams();
  if (params?.orderType) qs.set('orderType', params.orderType);
  if (params?.shippingCode) qs.set('shippingCode', params.shippingCode);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return request<PaymentMethodItem[]>(`/payment-methods${suffix}`, { skipAuthRedirect: true });
}

export function fetchAdminPaymentMethods(): Promise<PaymentMethodItem[]> {
  return request<PaymentMethodItem[]>('/admin/payment-methods');
}

export function createAdminPaymentMethod(
  payload: PaymentMethodPayload & { code: string },
): Promise<PaymentMethodItem> {
  return request<PaymentMethodItem>('/admin/payment-methods', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAdminPaymentMethod(
  id: string,
  payload: Partial<PaymentMethodPayload>,
): Promise<PaymentMethodItem> {
  return request<PaymentMethodItem>(`/admin/payment-methods/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function reorderAdminPaymentMethods(
  items: Array<{ id: string; sortOrder: number }>,
): Promise<{ updated: number; items: Array<{ id: string; sortOrder: number }> }> {
  return request<{ updated: number; items: Array<{ id: string; sortOrder: number }> }>(
    '/admin/payment-methods/reorder',
    {
      method: 'PATCH',
      body: JSON.stringify({
        items: items.map((item) => ({
          id: item.id,
          sortOrder: Math.max(0, Math.floor(Number(item.sortOrder) || 0)),
        })),
      }),
    },
  );
}

export function deleteAdminPaymentMethod(
  id: string,
): Promise<RemoveOrArchiveResult<PaymentMethodItem>> {
  return request<RemoveOrArchiveResult<PaymentMethodItem>>(`/admin/payment-methods/${id}`, {
    method: 'DELETE',
  });
}
