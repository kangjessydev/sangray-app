import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ApiError, formatRupiah, request } from '@/api/client';
import { useCartStore } from '@/stores/cart';
import { useToastStore } from '@/stores/toast';
import { fetchPublicCatalog, isUuid, type V2CatalogProduct } from '@/utils/catalogApi';
import {
  formatOperationalWhatsappNumber,
  loadBusinessProfile,
  safeLocalStorageSetItem,
} from '@/utils/operationalStorage';
import {
  getStoredPaymentProofsMap,
  getV2OrderEtaText,
  getV2OrderStatusMeta,
  hydrateStoredV2Order,
  safeFormatTimeWib,
  sortV2OrdersByNewest,
} from '@/utils/orderHelper';
import {
  getAllOrderReviews,
  notifyV2OrdersUpdated,
  subscribeV2OrdersUpdated,
  type V2OrderReview,
  type V2StoredOrder,
} from '@/utils/orderReviewStorage';
import {
  getDevOrdersPreviewOrders,
  getDevOrdersPreviewReviews,
  isValidDevOrdersPreviewMode,
} from '@/utils/devPreviewFixtures';

export type OrderTab = 'ongoing' | 'history';
export type OngoingFilter = 'all' | 'scheduled';

export interface OrderAddonSnapshot {
  id?: string;
  addonOptionId?: string;
  optionId?: string;
  addonGroupNameSnapshot: string;
  addonNameSnapshot: string;
  addonPriceSnapshot?: number | string;
}

export interface OrderItemSnapshot {
  id: string;
  productId: string;
  productNameSnapshot: string;
  variantId?: string;
  variantNameSnapshot?: string;
  quantity: number;
  unitPriceSnapshot: number | string;
  subtotal: number | string;
  note?: string;
  imageUrl?: string;
  isPreorder?: boolean;
  addons?: OrderAddonSnapshot[];
}

export interface V2OrderRecord {
  id: string;
  orderNumber: string;
  accessToken?: string;
  status: string;
  paymentStatus: string;
  paymentMethodCodeSnapshot: 'cash' | 'bank_transfer' | 'gopay_qris' | string;
  paymentMethodSnapshot?: {
    code?: string;
    name?: string;
  } | null;
  paymentExpiresAt?: string | null;
  paymentSubmittedAt?: string;
  paymentProofUrl?: string | null;
  orderType: 'delivery' | 'pickup';
  delivery?: {
    deliveryType: 'cafe_courier' | 'gosend_estimate';
    deliveryTimingType?: 'asap' | 'scheduled' | 'preorder';
    deliverySlotStart?: string;
    deliverySlotEnd?: string;
  };
  deliveryTimingType?: 'asap' | 'scheduled' | 'preorder';
  deliverySlotStart?: string;
  deliverySlotEnd?: string;
  scheduledAt?: string;
  isPreorder?: boolean;
  deliveryAddress?: string;
  subtotal: number;
  deliveryFee: number;
  productDiscountTotal?: number;
  deliveryDiscount?: number;
  promoCode?: string;
  totalAmount: number;
  customerName?: string;
  customerPhone?: string;
  customerNote?: string;
  cancellationReason?: string;
  createdAt: string;
  items: OrderItemSnapshot[];
}

export const DEFAULT_ORDER_ITEM_IMAGE =
  'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?w=300&auto=format&fit=crop&q=80';

const TERMINAL_ORDER_STATUSES = new Set(['completed', 'cancelled', 'payment_expired']);
const ONGOING_STATUSES = ['awaiting_payment', 'placed', 'confirmed', 'preparing', 'ready', 'delivering'];
const SYNC_BATCH_CONCURRENCY = 3;
const MAX_LIVE_STREAMS = 3;
const FALLBACK_POLL_MS = 20_000;

export function toSafeNumber(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function isTerminalOrderStatus(status?: string): boolean {
  return TERMINAL_ORDER_STATUSES.has(String(status || '').trim().toLowerCase());
}

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

export function isScheduledOrder(order: V2OrderRecord): boolean {
  const timingType = (
    order.delivery?.deliveryTimingType ??
    order.deliveryTimingType ??
    ''
  ).toLowerCase();
  const slotStart =
    order.delivery?.deliverySlotStart ??
    order.deliverySlotStart ??
    order.scheduledAt;
  return (
    timingType === 'scheduled' ||
    timingType === 'preorder' ||
    Boolean(order.isPreorder) ||
    Boolean(order.items?.some((item) => Boolean(item.isPreorder))) ||
    Boolean(slotStart)
  );
}

export function getOrderSlotRangeText(order: V2OrderRecord): string | null {
  const slotStart =
    order.delivery?.deliverySlotStart ??
    order.deliverySlotStart ??
    order.scheduledAt;
  if (!slotStart) return null;
  const startText = safeFormatTimeWib(slotStart);
  if (startText === '-') return null;
  const slotEnd = order.delivery?.deliverySlotEnd ?? order.deliverySlotEnd;
  const endText = slotEnd ? safeFormatTimeWib(slotEnd) : '-';
  return endText !== '-'
    ? `${startText}–${endText} WIB`
    : `${startText} WIB`;
}

export function getOrderEstimateText(order: V2OrderRecord): string {
  const meta = getV2OrderStatusMeta(order);
  if (meta.code === 'awaiting_payment') {
    const expiryTime = order.paymentExpiresAt ? safeFormatTimeWib(order.paymentExpiresAt) : '-';
    return expiryTime !== '-'
      ? `Selesaikan pembayaran sebelum ${expiryTime} WIB`
      : 'Selesaikan pembayaran agar pesanan diproses';
  }
  if (meta.code === 'awaiting_verification') {
    return 'Bukti terkirim, sedang dicek kasir (1–5 menit)';
  }
  if (isScheduledOrder(order)) {
    const slotRange = getOrderSlotRangeText(order);
    if (slotRange) {
      return `Jadwal ${slotRange}`;
    }
  }
  return getV2OrderEtaText(order);
}

function getOngoingOrderPriority(order: V2OrderRecord): number {
  const meta = getV2OrderStatusMeta(order);
  if (meta.code === 'awaiting_payment') return 0;
  if (order.status === 'ready' && order.orderType === 'pickup') return 1;
  if (order.status === 'delivering') return 2;
  return 3;
}

export function getCompactOrderItemsText(order: V2OrderRecord): string {
  const items = order.items || [];
  if (items.length === 0) return 'Pesanan menu';
  const head = items
    .slice(0, 2)
    .map((it) => `${it.quantity}× ${it.productNameSnapshot}`)
    .join(', ');
  return items.length > 2 ? `${head} +${items.length - 2} lainnya` : head;
}

export function getHistorySummaryTitle(order: V2OrderRecord): string {
  return (order.items || [])
    .map((it) => `${it.quantity}x ${it.productNameSnapshot}`)
    .join(', ');
}

export function getHistoryTotalItems(order: V2OrderRecord): number {
  return (order.items || []).reduce(
    (sum, it) => sum + Math.max(0, Number(it.quantity ?? 0) || 0),
    0,
  );
}

export function getOrderSavingsTotal(order: V2OrderRecord): number {
  const productDiscount = Math.max(0, toSafeNumber(order.productDiscountTotal));
  const deliveryDiscount = Math.max(0, toSafeNumber(order.deliveryDiscount));
  return productDiscount + deliveryDiscount;
}

export function useOrdersHistory() {
  const route = useRoute();
  const router = useRouter();
  const toastStore = useToastStore();
  const cartStore = useCartStore();

  const devPreviewMode = computed(() => {
    if (!import.meta.env.DEV) return null;
    const raw = String(route.query.devPreview || '').trim().toLowerCase();
    return isValidDevOrdersPreviewMode(raw) ? raw : null;
  });

  const activeTab = ref<OrderTab>('ongoing');
  const ongoingFilter = ref<OngoingFilter>('all');

  const userOrders = ref<V2OrderRecord[]>([]);
  const businessProfile = ref(loadBusinessProfile());
  const isSyncingOrders = ref(false);
  const syncErrorMessage = ref<string | null>(null);
  let lastServerSyncAt = 0;
  let refreshAbortController: AbortController | null = null;

  const orderReviewsMap = ref<Record<string, V2OrderReview>>({});
  const isReviewModalOpen = ref(false);
  const selectedOrderForReview = ref<V2StoredOrder | null>(null);
  const initialReviewRating = ref<number | undefined>(undefined);

  const reorderedId = ref<string | null>(null);
  let unsubscribeOrdersUpdated: (() => void) | null = null;
  let reorderTimer: number | null = null;
  const liveStreams = new Map<string, { streamKey: string; es: EventSource }>();
  const streamErrors = new Set<string>();
  let fallbackPollTimer: number | null = null;

  function clearFallbackPoll() {
    if (fallbackPollTimer !== null) {
      window.clearInterval(fallbackPollTimer);
      fallbackPollTimer = null;
    }
  }

  function closeAllLiveStreams() {
    for (const entry of liveStreams.values()) {
      entry.es.close();
    }
    liveStreams.clear();
    streamErrors.clear();
    clearFallbackPoll();
  }

  function startFallbackPolling() {
    if (typeof window === 'undefined' || devPreviewMode.value) return;
    if (fallbackPollTimer !== null) return;
    fallbackPollTimer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (devPreviewMode.value) {
        clearFallbackPoll();
        return;
      }
      void refreshOrdersFromServer(false);
    }, FALLBACK_POLL_MS);
  }

  const unrecoverableOrderNumbers = new Set<string>();

  function syncLiveStreams() {
    if (typeof window === 'undefined') return;
    if (devPreviewMode.value) {
      closeAllLiveStreams();
      return;
    }

    const activeTargets = ongoingOrders.value.filter(
      (o) =>
        Boolean(o.orderNumber && o.accessToken?.trim()) &&
        !isTerminalOrderStatus(o.status) &&
        !unrecoverableOrderNumbers.has(o.orderNumber),
    );

    if (activeTargets.length === 0) {
      closeAllLiveStreams();
      return;
    }

    if (typeof EventSource === 'undefined') {
      startFallbackPolling();
      return;
    }

    const streamTargets = activeTargets.slice(0, MAX_LIVE_STREAMS);
    const targetKeyByOrder = new Map<string, string>(
      streamTargets.map((o) => [o.orderNumber, `${o.orderNumber}::${o.accessToken!.trim()}`]),
    );

    for (const [orderNumber, existing] of liveStreams.entries()) {
      if (targetKeyByOrder.get(orderNumber) !== existing.streamKey) {
        existing.es.close();
        liveStreams.delete(orderNumber);
        streamErrors.delete(orderNumber);
      }
    }

    for (const order of streamTargets) {
      const orderNumber = order.orderNumber;
      const token = order.accessToken!.trim();
      const streamKey = targetKeyByOrder.get(orderNumber)!;
      if (liveStreams.has(orderNumber)) continue;

      const url = `/api/v1/orders/${encodeURIComponent(orderNumber)}/stream?token=${encodeURIComponent(token)}`;
      const es = new EventSource(url);
      liveStreams.set(orderNumber, { streamKey, es });

      es.onopen = () => {
        if (liveStreams.get(orderNumber)?.es !== es) return;
        streamErrors.delete(orderNumber);
        if (streamErrors.size === 0 && activeTargets.length <= MAX_LIVE_STREAMS) {
          clearFallbackPoll();
        }
      };

      es.addEventListener('order_update', () => {
        if (liveStreams.get(orderNumber)?.es !== es) return;
        void refreshOrdersFromServer(true);
      });

      es.onerror = () => {
        if (liveStreams.get(orderNumber)?.es !== es) return;
        streamErrors.add(orderNumber);
        startFallbackPolling();
      };
    }

    if (activeTargets.length > MAX_LIVE_STREAMS || streamErrors.size > 0) {
      startFallbackPolling();
    } else {
      clearFallbackPoll();
    }
  }

  function applyDevPreviewTabDefaults() {
    if (!devPreviewMode.value) return;
    if (devPreviewMode.value === 'history') {
      activeTab.value = 'history';
      ongoingFilter.value = 'all';
      return;
    }
    if (devPreviewMode.value === 'scheduled') {
      activeTab.value = 'ongoing';
      ongoingFilter.value = 'scheduled';
      return;
    }
    activeTab.value = 'ongoing';
    ongoingFilter.value = 'all';
  }

  function loadUserOrders() {
    if (devPreviewMode.value) {
      userOrders.value =
        devPreviewMode.value === 'empty'
          ? []
          : sortV2OrdersByNewest(getDevOrdersPreviewOrders());
      syncErrorMessage.value = null;
      return;
    }

    try {
      const raw = localStorage.getItem('sangray_v2_user_orders');
      const parsed = raw ? JSON.parse(raw) : [];
      const list: V2OrderRecord[] = Array.isArray(parsed) ? parsed : [];
      const proofsMap = getStoredPaymentProofsMap();

      userOrders.value = sortV2OrdersByNewest(
        list.map((o) => hydrateStoredV2Order(o, proofsMap)),
      );
    } catch {
      userOrders.value = [];
    }
  }

  async function refreshOrdersFromServer(force = false) {
    if (devPreviewMode.value) {
      if (force) {
        toastStore.success('Mode preview dev', 'Daftar pesanan memakai data simulasi lokal.');
      }
      return;
    }
    if (isSyncingOrders.value) return;
    if (!force && typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (!force && Date.now() - lastServerSyncAt < 5000) return;

    let rawList: V2OrderRecord[] = [];
    try {
      const raw = localStorage.getItem('sangray_v2_user_orders');
      const parsed = raw ? JSON.parse(raw) : [];
      rawList = Array.isArray(parsed) ? parsed : [];
    } catch {
      return;
    }

    const syncTargets = rawList
      .filter(
        (o) =>
          Boolean(o?.orderNumber && o?.accessToken?.trim()) &&
          !isTerminalOrderStatus(o.status) &&
          !unrecoverableOrderNumbers.has(o.orderNumber),
      )
      .slice(0, 25);

    if (syncTargets.length === 0) {
      syncErrorMessage.value = null;
      return;
    }

    refreshAbortController?.abort();
    const controller = new AbortController();
    refreshAbortController = controller;

    isSyncingOrders.value = true;
    if (force) {
      syncErrorMessage.value = null;
    }
    lastServerSyncAt = Date.now();

    try {
      const updatedByOrderNumber = new Map<string, V2OrderRecord>();
      let failedCount = 0;

      for (let i = 0; i < syncTargets.length; i += SYNC_BATCH_CONCURRENCY) {
        if (controller.signal.aborted) return;
        const batch = syncTargets.slice(i, i + SYNC_BATCH_CONCURRENCY);
        const batchResults = await Promise.allSettled(
          batch.map(async (entry) => {
            const token = entry.accessToken!.trim();
            const serverOrder = await request<V2OrderRecord & { paymentProofUrl?: string | null }>(
              `/orders/${encodeURIComponent(entry.orderNumber)}?token=${encodeURIComponent(token)}`,
              { signal: controller.signal },
            );
            return { orderNumber: entry.orderNumber, token, serverOrder };
          }),
        );

        if (controller.signal.aborted) return;

        for (let resIdx = 0; resIdx < batchResults.length; resIdx += 1) {
          const res = batchResults[resIdx];
          if (res.status === 'rejected') {
            if (isAbortError(res.reason)) return;
            if (
              res.reason instanceof ApiError &&
              (res.reason.statusCode === 401 || res.reason.statusCode === 404)
            ) {
              const failedOrderNum = batch[resIdx]?.orderNumber;
              if (failedOrderNum) {
                unrecoverableOrderNumbers.add(failedOrderNum);
                const existingStream = liveStreams.get(failedOrderNum);
                if (existingStream) {
                  existingStream.es.close();
                  liveStreams.delete(failedOrderNum);
                }
                streamErrors.delete(failedOrderNum);
              }
            }
            failedCount += 1;
            continue;
          }
          if (!res.value?.serverOrder?.orderNumber) {
            failedCount += 1;
            continue;
          }
          const { orderNumber, token, serverOrder } = res.value;
          const isBase64Proof =
            typeof serverOrder.paymentProofUrl === 'string' &&
            serverOrder.paymentProofUrl.startsWith('data:image');
          const sanitized: V2OrderRecord = {
            ...serverOrder,
            accessToken: token,
            ...(isBase64Proof ? { paymentProofUrl: undefined } : {}),
          };
          updatedByOrderNumber.set(orderNumber, sanitized);
        }
      }

      if (controller.signal.aborted) return;

      if (updatedByOrderNumber.size > 0) {
        let latestRawList = rawList;
        try {
          const latestRaw = localStorage.getItem('sangray_v2_user_orders');
          const latestParsed = latestRaw ? JSON.parse(latestRaw) : null;
          if (Array.isArray(latestParsed)) {
            latestRawList = latestParsed;
          }
        } catch {
          // Gunakan snapshot awal jika JSON storage sementara tidak valid
        }
        const nextList = latestRawList.map((entry) => {
          const fresh = updatedByOrderNumber.get(entry.orderNumber);
          return fresh ? { ...entry, ...fresh } : entry;
        });
        safeLocalStorageSetItem('sangray_v2_user_orders', JSON.stringify(nextList.slice(0, 50)));
        userOrders.value = sortV2OrdersByNewest(nextList);
        notifyV2OrdersUpdated();
      }

      if (failedCount === syncTargets.length) {
        syncErrorMessage.value =
          'Gagal menyegarkan status pesanan dari server. Periksa koneksi Anda lalu coba lagi.';
      } else if (failedCount > 0) {
        syncErrorMessage.value = `Sebagian status pesanan (${failedCount} dari ${syncTargets.length}) gagal disegarkan.`;
      } else {
        syncErrorMessage.value = null;
      }
    } finally {
      if (refreshAbortController === controller) {
        refreshAbortController = null;
        isSyncingOrders.value = false;
      }
    }
  }

  function handleWindowFocus() {
    void refreshOrdersFromServer(false);
  }

  function handleVisibilityChange() {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      void refreshOrdersFromServer(false);
    }
  }

  function refreshReviews() {
    if (devPreviewMode.value) {
      orderReviewsMap.value =
        devPreviewMode.value === 'empty' ? {} : getDevOrdersPreviewReviews();
      return;
    }
    orderReviewsMap.value = getAllOrderReviews();
  }

  function getReviewForOrder(orderNumber: string): V2OrderReview | null {
    return orderReviewsMap.value[orderNumber] ?? null;
  }

  function openReviewModal(order: V2OrderRecord, initialRating?: number) {
    initialReviewRating.value = initialRating;
    selectedOrderForReview.value = {
      id: order.id,
      orderNumber: order.orderNumber,
      accessToken: order.accessToken,
      status: order.status,
      paymentStatus: order.paymentStatus,
      orderType: order.orderType,
      totalAmount: order.totalAmount,
      createdAt: order.createdAt,
      items: order.items,
    };
    isReviewModalOpen.value = true;
  }

  watch(devPreviewMode, () => {
    applyDevPreviewTabDefaults();
    loadUserOrders();
    refreshReviews();
    syncLiveStreams();
    if (!devPreviewMode.value) {
      void refreshOrdersFromServer(true);
    }
  });

  onMounted(() => {
    applyDevPreviewTabDefaults();
    loadUserOrders();
    refreshReviews();
    syncLiveStreams();
    if (!devPreviewMode.value) {
      void refreshOrdersFromServer(true);
    }
    unsubscribeOrdersUpdated = subscribeV2OrdersUpdated(() => {
      if (devPreviewMode.value) return;
      loadUserOrders();
      refreshReviews();
      syncLiveStreams();
    });
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);
  });

  onUnmounted(() => {
    closeAllLiveStreams();
    refreshAbortController?.abort();
    refreshAbortController = null;
    unsubscribeOrdersUpdated?.();
    window.removeEventListener('focus', handleWindowFocus);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    if (reorderTimer !== null) {
      window.clearTimeout(reorderTimer);
      reorderTimer = null;
    }
  });

  const ongoingOrders = computed<V2OrderRecord[]>(() => {
    if (userOrders.value.length === 0) return [];
    const sortedByDate = sortV2OrdersByNewest(
      userOrders.value.filter((o) => ONGOING_STATUSES.includes(o.status)),
    );
    return sortedByDate.sort(
      (a, b) => getOngoingOrderPriority(a) - getOngoingOrderPriority(b),
    );
  });

  const historyOrders = computed<V2OrderRecord[]>(() => {
    return sortV2OrdersByNewest(
      userOrders.value.filter((o) => !ONGOING_STATUSES.includes(o.status)),
    );
  });

  const ongoingCount = computed(() => ongoingOrders.value.length);

  const scheduledOngoingCount = computed(
    () => ongoingOrders.value.filter((order) => isScheduledOrder(order)).length,
  );

  const filteredOngoingOrders = computed<V2OrderRecord[]>(() => {
    if (ongoingFilter.value === 'scheduled') {
      return ongoingOrders.value.filter((order) => isScheduledOrder(order));
    }
    return ongoingOrders.value;
  });

  watch(ongoingOrders, () => {
    syncLiveStreams();
  });

  const unpaidOngoingOrders = computed<V2OrderRecord[]>(() =>
    filteredOngoingOrders.value.filter(
      (o) => getV2OrderStatusMeta(o).code === 'awaiting_payment',
    ),
  );

  const inProgressOngoingOrders = computed<V2OrderRecord[]>(() =>
    filteredOngoingOrders.value.filter(
      (o) => getV2OrderStatusMeta(o).code !== 'awaiting_payment',
    ),
  );

  const shouldShowOngoingGroups = computed(
    () =>
      ongoingFilter.value === 'all' &&
      unpaidOngoingOrders.value.length > 0 &&
      inProgressOngoingOrders.value.length > 0,
  );

  const outletLabel = computed(() => {
    const store = businessProfile.value.storeName.trim();
    const branch = businessProfile.value.branchName.trim();
    if (store && branch) return `${store} • ${branch}`;
    return store || branch || 'Sangray • Soreang';
  });

  const outletSupportLabel = computed(() => {
    const store = businessProfile.value.storeName.trim();
    const branch = businessProfile.value.branchName.trim();
    if (branch) {
      return /^outlet\b/i.test(branch) ? branch : `Outlet ${branch}`;
    }
    return store || 'Outlet Soreang';
  });

  function goToOrderAction(order: V2OrderRecord) {
    const query = order.accessToken ? { t: order.accessToken } : undefined;
    const meta = getV2OrderStatusMeta(order);
    if (meta.code === 'awaiting_payment') {
      router.push({
        path: `/pembayaran/${encodeURIComponent(order.orderNumber)}`,
        query,
      });
      return;
    }
    router.push({
      path: `/tracking/${encodeURIComponent(order.orderNumber)}`,
      query,
    });
  }

  function goToOrderDetail(order: V2OrderRecord) {
    router.push({
      path: `/tracking/${encodeURIComponent(order.orderNumber)}`,
      query: order.accessToken ? { t: order.accessToken } : undefined,
    });
  }

  function goToInvoice(order: V2OrderRecord) {
    router.push({
      path: `/invoice/${encodeURIComponent(order.orderNumber)}`,
      query: order.accessToken ? { t: order.accessToken } : undefined,
    });
  }

  function handleContactKitchen(orderNumber?: string) {
    const waNumber = formatOperationalWhatsappNumber(loadBusinessProfile().cashierWhatsapp);
    if (!waNumber) {
      toastStore.error('Nomor WhatsApp outlet belum dikonfigurasi oleh admin.');
      return;
    }
    const refNum = orderNumber || ongoingOrders.value[0]?.orderNumber || 'SANGRAY';
    const msg = encodeURIComponent(`Halo ${outletSupportLabel.value}, saya ingin menanyakan status pesanan #${refNum}.`);
    window.open(`https://wa.me/${waNumber}?text=${msg}`, '_blank', 'noopener,noreferrer');
  }

  const cartCount = computed(() => cartStore.totalItemsCount);
  const isCartBarVisible = computed(() => cartStore.totalItemsCount > 0);
  const activeCartItemName = computed(() => {
    const items = cartStore.items;
    if (items.length === 0) return '';
    const latest = items[items.length - 1];
    return items.length > 1 ? `${cartStore.totalItemsCount} Item • ${latest.productName}` : latest.productName;
  });
  const activeCartItemDetail = computed(() => {
    if (cartStore.items.length === 0) return '';
    return `${formatRupiah(cartStore.subtotal)} • Siap Checkout`;
  });

  const isReordering = ref(false);

  async function handleReorder(order: V2OrderRecord) {
    if (isReordering.value) return;
    const orderItems = Array.isArray(order.items) ? order.items : [];
    if (orderItems.length === 0) {
      toastStore.error('Pesanan ini tidak memiliki item untuk dipesan ulang.');
      return;
    }

    isReordering.value = true;
    try {
      let catalogProducts: V2CatalogProduct[] = [];
      try {
        const catalog = await fetchPublicCatalog({ availableOnly: true });
        catalogProducts = catalog.products;
      } catch (err) {
        toastStore.error(
          'Gagal memuat katalog menu',
          err instanceof Error && err.message
            ? err.message
            : 'Periksa koneksi internet Anda lalu coba lagi.',
        );
        return;
      }

      let addedCount = 0;
      let unavailableCount = 0;
      let blockedReason: string | null = null;

      for (const item of orderItems) {
        const product = catalogProducts.find(
          (p) => p.id === item.productId || p.slug === item.productId,
        );
        if (!product || !product.isActive || !product.isAvailable) {
          unavailableCount += 1;
          continue;
        }

        const availableVariants = (product.variants || []).filter((v) => v.isAvailable !== false);
        const matchedVariant =
          availableVariants.find((v) => v.id === item.variantId) ??
          availableVariants.find(
            (v) =>
              item.variantNameSnapshot &&
              v.name.trim().toLowerCase() === item.variantNameSnapshot.trim().toLowerCase(),
          ) ??
          availableVariants[0];

        const allOptions = (product.addonGroups || [])
          .filter((g) => g.isActive !== false)
          .flatMap((g) =>
            (g.options || [])
              .filter((o) => o.isAvailable !== false)
              .map((o) => ({ groupName: g.name, option: o })),
          );

        const selectedAddons: Array<{ optionId: string; groupName?: string; name: string; price: bigint }> = [];
        const seenOptionIds = new Set<string>();
        if (Array.isArray(item.addons)) {
          for (const a of item.addons) {
            const rawAddon = a as {
              addonOptionId?: string | null;
              optionId?: string | null;
              id?: string | null;
              addonGroupNameSnapshot?: string | null;
              addonNameSnapshot?: string | null;
            };
            const rawId = String(rawAddon.addonOptionId || rawAddon.optionId || rawAddon.id || '');
            const rawGroup = String(rawAddon.addonGroupNameSnapshot || '').trim().toLowerCase();
            const rawName = String(rawAddon.addonNameSnapshot || '').trim().toLowerCase();
            const matched =
              (isUuid(rawId) ? allOptions.find((x) => x.option.id === rawId) : undefined) ??
              (rawGroup && rawName
                ? allOptions.find(
                    (x) =>
                      x.groupName.trim().toLowerCase() === rawGroup &&
                      x.option.name.trim().toLowerCase() === rawName,
                  )
                : undefined) ??
              (rawName
                ? allOptions.find((x) => x.option.name.trim().toLowerCase() === rawName)
                : undefined);
            if (matched && !seenOptionIds.has(matched.option.id)) {
              seenOptionIds.add(matched.option.id);
              selectedAddons.push({
                optionId: matched.option.id,
                groupName: matched.groupName,
                name: matched.option.name,
                price: BigInt(Math.max(0, Math.round(Number(matched.option.price) || 0))),
              });
            }
          }
        }

        const basePrice = BigInt(Math.max(0, Math.round(Number(product.price) || 0)));
        const variantAdjustment = matchedVariant
          ? BigInt(Math.round(Number(matchedVariant.priceAdjustment) || 0))
          : 0n;
        const addonsTotal = selectedAddons.reduce((sum, a) => sum + a.price, 0n);

        const newItem = {
          cartItemId: `${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productId: product.id,
          productSlug: product.slug,
          productName: product.name,
          imageUrl: product.imagePath || item.imageUrl,
          basePrice,
          variantId: matchedVariant?.id,
          variantName: matchedVariant?.name,
          variantAdjustment,
          selectedAddons,
          unitPrice: basePrice + variantAdjustment + addonsTotal,
          quantity: Math.max(1, Math.round(toSafeNumber(item.quantity) || 1)),
          note: item.note || undefined,
          isPreorder: Boolean(product.isPreorder ?? item.isPreorder),
        };

        const check = cartStore.canAddItem(newItem);
        if (!check.allowed) {
          blockedReason =
            check.reason === 'mixing_po_with_regular'
              ? 'Keranjang berisi menu reguler. Kosongkan keranjang dahulu untuk memesan menu Pre-Order.'
              : 'Keranjang berisi menu Pre-Order. Kosongkan keranjang dahulu untuk memesan menu reguler.';
          break;
        }

        cartStore.addItem(newItem);
        addedCount += 1;
      }

      if (blockedReason) {
        toastStore.error(blockedReason);
        return;
      }

      if (addedCount === 0) {
        toastStore.error('Menu pada pesanan ini sedang tidak tersedia di katalog.');
        return;
      }

      toastStore.success(
        unavailableCount > 0
          ? `${addedCount} item ditambahkan ke keranjang (${unavailableCount} menu sudah tidak tersedia).`
          : `${addedCount} item ditambahkan ke keranjang.`,
      );

      reorderedId.value = order.orderNumber;
      if (reorderTimer !== null) {
        window.clearTimeout(reorderTimer);
      }
      reorderTimer = window.setTimeout(() => {
        reorderTimer = null;
        if (reorderedId.value === order.orderNumber) {
          reorderedId.value = null;
        }
      }, 1800);
    } finally {
      isReordering.value = false;
    }
  }

  function handleCheckout() {
    router.push('/checkout');
  }

  return {
    router,
    activeTab,
    ongoingFilter,
    isSyncingOrders,
    syncErrorMessage,
    isReviewModalOpen,
    selectedOrderForReview,
    initialReviewRating,
    reorderedId,
    ongoingOrders,
    historyOrders,
    ongoingCount,
    scheduledOngoingCount,
    filteredOngoingOrders,
    unpaidOngoingOrders,
    inProgressOngoingOrders,
    shouldShowOngoingGroups,
    outletLabel,
    outletSupportLabel,
    cartCount,
    isCartBarVisible,
    activeCartItemName,
    activeCartItemDetail,
    refreshOrdersFromServer,
    refreshReviews,
    getReviewForOrder,
    openReviewModal,
    goToOrderAction,
    goToOrderDetail,
    goToInvoice,
    handleContactKitchen,
    handleReorder,
    handleCheckout,
  };
}
