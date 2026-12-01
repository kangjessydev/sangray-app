import { request } from '@/api/client';
import {
  V2_USER_ORDERS_STORAGE_KEY,
  V2_PAYMENT_PROOFS_STORAGE_KEY,
  V2_PENDING_PAYMENT_PREFIX,
  getStoredPaymentProofsMap,
  hasSubmittedPaymentProof,
  hydrateStoredV2Order,
  sortV2OrdersByNewest,
  type V2PaymentProofRecord,
} from './orderHelper';

export {
  V2_USER_ORDERS_STORAGE_KEY,
  V2_PAYMENT_PROOFS_STORAGE_KEY,
  hasSubmittedPaymentProof,
};

export const V2_ORDER_REVIEWS_STORAGE_KEY = 'sangray_v2_order_reviews';
export const V2_DISMISSED_REVIEW_PROMPTS_STORAGE_KEY = 'sangray_v2_dismissed_review_prompts';
export const V2_ORDERS_UPDATED_EVENT = 'sangray-v2-orders-updated';

export const ACTIVE_PAID_ORDER_STATUSES = [
  'placed',
  'confirmed',
  'preparing',
  'ready',
  'delivering',
  'awaiting_verification',
] as const;

export const QUICK_REVIEW_TAGS = [
  'Rasa Enak',
  'Sesuai Pesanan',
  'Pengemasan Rapi',
  'Pengiriman Cepat',
  'Porsi Pas',
  'Pelayanan Ramah',
] as const;

export interface V2StoredOrderItem {
  id?: string;
  productId?: string;
  productNameSnapshot?: string;
  variantNameSnapshot?: string;
  quantity?: number;
  imageUrl?: string;
}

export interface V2StoredOrder {
  id?: string;
  orderNumber: string;
  accessToken?: string;
  status: string;
  paymentStatus?: string;
  paymentSubmittedAt?: string;
  paymentProofUrl?: string | null;
  orderType?: 'delivery' | 'pickup' | string;
  totalAmount?: number | string;
  createdAt?: string;
  updatedAt?: string;
  items?: V2StoredOrderItem[];
}

export interface V2OrderReview {
  orderId: string;
  rating: number;
  tags: string[];
  comment: string;
  createdAt: string;
}

export interface SaveV2OrderReviewPayload {
  orderId: string;
  rating: number;
  tags?: string[];
  comment?: string;
}

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function safeParseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function notifyV2OrdersUpdated(): void {
  if (!isBrowser()) return;
  window.dispatchEvent(new CustomEvent(V2_ORDERS_UPDATED_EVENT));
}

export function getStoredUserOrders(): V2StoredOrder[] {
  if (!isBrowser()) return [];
  const parsed = safeParseJson<unknown>(
    window.localStorage.getItem(V2_USER_ORDERS_STORAGE_KEY),
    [],
  );
  if (!Array.isArray(parsed)) return [];

  const proofsMap = getStoredPaymentProofsMap();

  return parsed
    .filter((entry): entry is V2StoredOrder => {
      return Boolean(entry && typeof entry === 'object' && typeof (entry as V2StoredOrder).orderNumber === 'string');
    })
    .map((order) => hydrateStoredV2Order(order, proofsMap));
}

export function isActivePaidOrderStatus(status?: string): boolean {
  if (!status) return false;
  return (ACTIVE_PAID_ORDER_STATUSES as readonly string[]).includes(status);
}

export function isActivePaidOrder(
  order: V2StoredOrder,
  proofsMap?: Record<string, V2PaymentProofRecord>,
): boolean {
  if (isActivePaidOrderStatus(order.status)) {
    return true;
  }
  return (
    order.status === 'awaiting_payment' &&
    hasSubmittedPaymentProof(order, proofsMap)
  );
}

export function getActiveOrderEffectiveStatus(
  order: V2StoredOrder,
  proofsMap?: Record<string, V2PaymentProofRecord>,
): string {
  if (
    order.status === 'awaiting_payment' &&
    hasSubmittedPaymentProof(order, proofsMap)
  ) {
    return 'awaiting_verification';
  }
  return order.status;
}

export function getActivePaidOrders(): V2StoredOrder[] {
  const proofsMap = getStoredPaymentProofsMap();
  const active = getStoredUserOrders().filter((order) =>
    isActivePaidOrder(order, proofsMap),
  );
  return sortV2OrdersByNewest(active);
}

export function getAllOrderReviews(): Record<string, V2OrderReview> {
  if (!isBrowser()) return {};
  const parsed = safeParseJson<unknown>(
    window.localStorage.getItem(V2_ORDER_REVIEWS_STORAGE_KEY),
    {},
  );
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {};
  }
  return parsed as Record<string, V2OrderReview>;
}

export function getOrderReview(orderId: string): V2OrderReview | null {
  const cleanId = orderId.trim();
  if (!cleanId) return null;
  const reviews = getAllOrderReviews();
  return reviews[cleanId] ?? null;
}

export function hasOrderReview(orderId: string): boolean {
  return getOrderReview(orderId) !== null;
}

export function saveOrderReview(payload: SaveV2OrderReviewPayload): V2OrderReview {
  const cleanId = payload.orderId.trim();
  if (!cleanId) {
    throw new Error('orderId wajib diisi untuk menyimpan ulasan');
  }

  const existing = getOrderReview(cleanId);
  if (existing) {
    return existing;
  }

  const clampedRating = Math.min(5, Math.max(1, Math.round(payload.rating)));
  const uniqueTags = Array.from(
    new Set(
      (payload.tags ?? [])
        .map((tag) => tag.trim())
        .filter((tag) => tag.length > 0),
    ),
  );
  const cleanComment = (payload.comment ?? '').trim().slice(0, 300);

  const review: V2OrderReview = {
    orderId: cleanId,
    rating: clampedRating,
    tags: uniqueTags,
    comment: cleanComment,
    createdAt: new Date().toISOString(),
  };

  if (isBrowser()) {
    const allReviews = getAllOrderReviews();
    allReviews[cleanId] = review;
    window.localStorage.setItem(V2_ORDER_REVIEWS_STORAGE_KEY, JSON.stringify(allReviews));
    notifyV2OrdersUpdated();
  }

  return review;
}

export function getDismissedReviewPrompts(): string[] {
  if (!isBrowser()) return [];
  const parsed = safeParseJson<unknown>(
    window.localStorage.getItem(V2_DISMISSED_REVIEW_PROMPTS_STORAGE_KEY),
    [],
  );
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
}

export function isReviewPromptDismissed(orderId: string): boolean {
  const cleanId = orderId.trim();
  if (!cleanId) return false;
  return getDismissedReviewPrompts().includes(cleanId);
}

export function dismissReviewPrompt(orderId: string): void {
  const cleanId = orderId.trim();
  if (!cleanId || !isBrowser()) return;
  const dismissed = getDismissedReviewPrompts();
  if (!dismissed.includes(cleanId)) {
    dismissed.push(cleanId);
    window.localStorage.setItem(
      V2_DISMISSED_REVIEW_PROMPTS_STORAGE_KEY,
      JSON.stringify(dismissed.slice(-50)),
    );
    notifyV2OrdersUpdated();
  }
}

export function getUnreviewedCompletedOrder(): V2StoredOrder | null {
  const orders = getStoredUserOrders();
  for (const order of orders) {
    if (order.status !== 'completed') continue;
    if (hasOrderReview(order.orderNumber)) continue;
    if (isReviewPromptDismissed(order.orderNumber)) continue;
    return order;
  }
  return null;
}

export function subscribeV2OrdersUpdated(callback: () => void): () => void {
  if (!isBrowser()) return () => {};

  const handleStorage = (event: StorageEvent) => {
    if (
      !event.key ||
      event.key === V2_USER_ORDERS_STORAGE_KEY ||
      event.key === V2_PAYMENT_PROOFS_STORAGE_KEY ||
      event.key === V2_ORDER_REVIEWS_STORAGE_KEY ||
      event.key === V2_DISMISSED_REVIEW_PROMPTS_STORAGE_KEY ||
      event.key.startsWith(V2_PENDING_PAYMENT_PREFIX)
    ) {
      callback();
    }
  };

  window.addEventListener(V2_ORDERS_UPDATED_EVENT, callback);
  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener(V2_ORDERS_UPDATED_EVENT, callback);
    window.removeEventListener('storage', handleStorage);
  };
}

// ============================================================================
// Rating Summary (Cold-Start Bayesian Blend) & Adapter API Backend
// ============================================================================

export const MIN_REAL_REVIEWS = 5;
export const BASELINE_RATING = 4.8;

export interface V2RatingSummary {
  displayRating: number;
  realAverage: number;
  realReviewCount: number;
  minRealReviews: number;
  baselineRating: number;
  isUsingRealOnly: boolean;
}

export interface SubmitOrderReviewApiPayload {
  rating: number;
  tags?: string[];
  comment?: string;
  accessToken?: string;
}

export interface SubmitOrderReviewApiResult {
  review: V2OrderReview | null;
  synced: boolean;
  error?: string;
}

export function computeLocalRatingSummary(): V2RatingSummary {
  const reviews = Object.values(getAllOrderReviews()).filter(
    (r) => r && typeof r.rating === 'number' && Number.isFinite(r.rating) && r.rating >= 1 && r.rating <= 5,
  );
  const count = reviews.length;
  if (count <= 0) {
    return {
      displayRating: BASELINE_RATING,
      realAverage: 0,
      realReviewCount: 0,
      minRealReviews: MIN_REAL_REVIEWS,
      baselineRating: BASELINE_RATING,
      isUsingRealOnly: false,
    };
  }

  const sum = reviews.reduce((acc, item) => acc + item.rating, 0);
  const rawRealAverage = sum / count;
  const realAverage = Number(rawRealAverage.toFixed(2));

  if (count < MIN_REAL_REVIEWS) {
    const blended = ((MIN_REAL_REVIEWS - count) * BASELINE_RATING + sum) / MIN_REAL_REVIEWS;
    return {
      displayRating: Number(blended.toFixed(1)),
      realAverage,
      realReviewCount: count,
      minRealReviews: MIN_REAL_REVIEWS,
      baselineRating: BASELINE_RATING,
      isUsingRealOnly: false,
    };
  }

  return {
    displayRating: Number(rawRealAverage.toFixed(1)),
    realAverage,
    realReviewCount: count,
    minRealReviews: MIN_REAL_REVIEWS,
    baselineRating: BASELINE_RATING,
    isUsingRealOnly: true,
  };
}

function normalizeRatingSummaryResponse(raw: unknown): V2RatingSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const displayRating = Number(obj.displayRating);
  const realAverage = Number(obj.realAverage);
  const realReviewCount = Number(obj.realReviewCount);
  const minRealReviews = Number(obj.minRealReviews ?? MIN_REAL_REVIEWS);
  const baselineRating = Number(obj.baselineRating ?? BASELINE_RATING);

  if (
    !Number.isFinite(displayRating) ||
    !Number.isFinite(realAverage) ||
    !Number.isFinite(realReviewCount)
  ) {
    return null;
  }

  return {
    displayRating,
    realAverage,
    realReviewCount: Math.max(0, Math.floor(realReviewCount)),
    minRealReviews: Number.isFinite(minRealReviews) && minRealReviews > 0 ? Math.floor(minRealReviews) : MIN_REAL_REVIEWS,
    baselineRating: Number.isFinite(baselineRating) ? baselineRating : BASELINE_RATING,
    isUsingRealOnly:
      typeof obj.isUsingRealOnly === 'boolean'
        ? obj.isUsingRealOnly
        : realReviewCount >= MIN_REAL_REVIEWS,
  };
}

export async function submitOrderReviewToApi(
  orderNumber: string,
  payload: SubmitOrderReviewApiPayload,
): Promise<SubmitOrderReviewApiResult> {
  const cleanOrderNumber = orderNumber.trim();
  if (!cleanOrderNumber) {
    return {
      review: null,
      synced: false,
      error: 'Nomor pesanan tidak valid untuk mengirim ulasan.',
    };
  }

  const cleanToken = payload.accessToken?.trim() ?? '';
  if (!cleanToken) {
    return {
      review: null,
      synced: false,
      error: 'Token akses pesanan tidak ditemukan. Buka pesanan dari tautan pelacakan untuk memberi ulasan.',
    };
  }

  const clampedRating = Math.min(5, Math.max(1, Math.round(payload.rating)));
  const uniqueTags = Array.from(
    new Set(
      (payload.tags ?? [])
        .map((tag) => tag.trim())
        .filter((tag) => tag.length > 0),
    ),
  ).slice(0, 8);
  const cleanComment = (payload.comment ?? '').trim().slice(0, 300);

  // Server-First (F-H22): kirim ke backend terlebih dahulu; JANGAN simpan/kunci ke localStorage sebelum 2xx
  try {
    const tokenParam = `?token=${encodeURIComponent(cleanToken)}`;
    await request(`/orders/${encodeURIComponent(cleanOrderNumber)}/review${tokenParam}`, {
      method: 'POST',
      body: JSON.stringify({
        rating: clampedRating,
        tags: uniqueTags,
        comment: cleanComment || null,
        accessToken: cleanToken,
      }),
    });

    const saved = saveOrderReview({
      orderId: cleanOrderNumber,
      rating: clampedRating,
      tags: uniqueTags,
      comment: cleanComment,
    });
    return { review: saved, synced: true };
  } catch (err: unknown) {
    const message =
      err instanceof Error && err.message.trim()
        ? err.message.trim()
        : 'Gagal mengirim ulasan ke server. Periksa koneksi Anda dan coba lagi.';
    return { review: null, synced: false, error: message };
  }
}

export async function fetchPublicRatingSummaryFromApi(): Promise<V2RatingSummary> {
  try {
    const res = await request<unknown>('/orders/rating-summary');
    const normalized = normalizeRatingSummaryResponse(res);
    if (normalized) return normalized;
  } catch {
    // Fallback ke kalkulasi ulasan lokal
  }
  return computeLocalRatingSummary();
}

export async function fetchAdminRatingSummaryFromApi(): Promise<V2RatingSummary> {
  try {
    const res = await request<unknown>('/admin/orders/rating-summary');
    const normalized = normalizeRatingSummaryResponse(res);
    if (normalized) return normalized;
  } catch {
    // Fallback ke kalkulasi ulasan lokal
  }
  return computeLocalRatingSummary();
}
