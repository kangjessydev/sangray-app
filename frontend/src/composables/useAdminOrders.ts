import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ApiError, formatRupiah, request } from '@/api/client';
import { useToastStore } from '@/stores/toast';
import {
  getOrderDeliveryType,
  getOrderPaymentProofUrl,
  isPayOnFulfillmentOrder,
  syncOrderPatchToCustomerStorage,
} from '@/utils/adminOrderHelpers';
import {
  isAdminStreamConnected,
  stopAdminOrderStream,
  subscribeAdminOrderStream,
} from '@/composables/useAdminOrderStream';
import {
  stopCashierRinging,
  suppressCashierAlertForOrder,
} from '@/composables/useAdminCashierAlert';
import {
  fetchOperationalSettingsFromApi,
  loadNotificationSettings,
  loadStoreOperations,
  type StoreDaySchedule,
} from '@/utils/operationalStorage';

const POLL_INTERVAL_MS = 12_000;
const NEW_ORDER_HIGHLIGHT_MS = 20_000;
const INCOMING_ALERT_STATUSES = new Set(['awaiting_payment', 'placed', 'confirmed']);
const OPENED_ORDERS_SESSION_KEY = 'sangray_admin_v2_opened_orders';

export const ADMIN_ORDER_FILTER_CHIPS = [
  { id: 'all', label: 'Semua' },
  { id: 'placed', label: 'Pesanan Baru' },
  { id: 'awaiting_payment', label: 'Belum Bayar' },
  { id: 'preparing', label: 'Disiapkan' },
  { id: 'ready', label: 'Siap' },
];

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

function loadOpenedOrderIds(): Set<string> {
  try {
    const raw = sessionStorage.getItem(OPENED_ORDERS_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return new Set(parsed.map(String));
    }
  } catch {
    // ignore invalid JSON
  }
  return new Set();
}

function normalizeAdminOrder(row: any): any {
  if (!row || typeof row !== 'object') return row;
  const gosendDriverNote = row.delivery?.gosendDriverNote ?? row.gosendDriverNote ?? null;
  const hasPreorder =
    typeof row.hasPreorder === 'boolean'
      ? row.hasPreorder
      : Array.isArray(row.items) && row.items.some((item: any) => Boolean(item?.isPreorder));
  return {
    ...row,
    hasPreorder,
    gosendDriverNote,
  };
}

export function formatCompactRupiah(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return 'Rp 0';
  if (amount >= 1_000_000) {
    const jt = (amount / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `Rp ${jt}jt`;
  }
  if (amount >= 1_000) {
    return `Rp ${Math.round(amount / 1_000)}k`;
  }
  return formatRupiah(amount);
}

export function isGoSendOrder(order: any): boolean {
  return getOrderDeliveryType(order) === 'gosend_estimate';
}

export function useAdminOrders() {
  const router = useRouter();
  const toastStore = useToastStore();

  const initialStoreOps = loadStoreOperations();
  const isStoreOpen = ref(initialStoreOps.isOpen);
  const weeklySchedule = ref<StoreDaySchedule[]>(initialStoreOps.weeklySchedule);

  async function syncStoreOperations() {
    const localOps = loadStoreOperations();
    isStoreOpen.value = localOps.isOpen;
    weeklySchedule.value = localOps.weeklySchedule;

    const res = await fetchOperationalSettingsFromApi();
    if (res.synced) {
      isStoreOpen.value = res.data.storeOperations.isOpen;
      weeklySchedule.value = res.data.storeOperations.weeklySchedule;
    }
  }

  const storeHoursText = computed(() => {
    const todayKey = new Date().getDay();
    const today = weeklySchedule.value.find((d) => d.day === todayKey);
    if (!today || !today.isOpen) return `${today?.label || 'Hari ini'} Libur`;
    return `${today.label} ${today.openTime}–${today.closeTime}`;
  });

  const orders = ref<any[]>([]);
  const isLoadingOrders = ref(false);
  const isFetchingOrders = ref(false);
  const hasLoadedOrdersOnce = ref(false);
  const fetchError = ref<string | null>(null);
  const isMutating = ref(false);
  const mutatingOrderId = ref<string | null>(null);
  let mutationEpoch = 0;

  const activeTab = ref<'active' | 'history'>('active');
  const statusFilter = ref<string>('all');
  const searchQuery = ref('');
  const expandedItemsMap = ref<Record<string, boolean>>({});

  const openedOrderIds = ref<Set<string>>(loadOpenedOrderIds());
  const newlyArrivedOrderIds = ref<Set<string>>(new Set());
  const knownOrderIds = new Set<string>();
  let hasSeededKnownOrders = false;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let streamDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let unsubscribeAdminStream: (() => void) | null = null;
  let fetchOrdersController: AbortController | null = null;
  let paymentDetailController: AbortController | null = null;
  let pollingStoppedDueToAuth = false;
  const highlightTimers = new Map<string, ReturnType<typeof setTimeout>>();

  function stopPolling() {
    if (pollTimer !== null) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (streamDebounceTimer !== null) {
      clearTimeout(streamDebounceTimer);
      streamDebounceTimer = null;
    }
    unsubscribeAdminStream?.();
    unsubscribeAdminStream = null;
    if (pollingStoppedDueToAuth) {
      stopAdminOrderStream();
    }
    fetchOrdersController?.abort();
    fetchOrdersController = null;
  }

  function replaceOrderInList(updatedRaw: any) {
    mutationEpoch += 1;
    const updated = normalizeAdminOrder(updatedRaw);
    const idx = orders.value.findIndex((o) => String(o.id) === String(updated.id));
    if (idx >= 0) {
      const next = [...orders.value];
      next[idx] = updated;
      orders.value = next;
    } else {
      orders.value = [updated, ...orders.value];
    }
    knownOrderIds.add(String(updated.id));
  }

  function markOrderTemporarilyHighlighted(orderId: string) {
    const existingTimer = highlightTimers.get(orderId);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }
    const next = new Set(newlyArrivedOrderIds.value);
    next.add(orderId);
    newlyArrivedOrderIds.value = next;

    const timer = setTimeout(() => {
      const updated = new Set(newlyArrivedOrderIds.value);
      updated.delete(orderId);
      newlyArrivedOrderIds.value = updated;
      highlightTimers.delete(orderId);
    }, NEW_ORDER_HIGHLIGHT_MS);
    highlightTimers.set(orderId, timer);
  }

  function triggerIncomingOrderAlerts(incomingOrders: any[]) {
    if (incomingOrders.length === 0) return;

    for (const order of incomingOrders) {
      markOrderTemporarilyHighlighted(String(order.id));
    }

    const notifSettings = loadNotificationSettings();

    const first = incomingOrders[0];
    const summaryText =
      incomingOrders.length === 1
        ? `#${first.orderNumber} • ${first.customerName || 'Pelanggan'}`
        : `${incomingOrders.length} pesanan baru masuk (#${first.orderNumber} dkk.)`;

    toastStore.success(`Pesanan baru masuk: ${summaryText}`);

    if (
      notifSettings.pushEnabled &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification('Pesanan Baru Masuk', {
          body: summaryText,
          tag: `sangray-new-order-${first.id}`,
        });
      } catch {
        // Abaikan jika browser membatasi constructor Notification
      }
    }
  }

  async function fetchOrders(options: { silent?: boolean } = {}) {
    const isSilent = Boolean(options.silent);
    if (isSilent && (isFetchingOrders.value || isMutating.value || pollingStoppedDueToAuth)) return;

    if (!isSilent) {
      pollingStoppedDueToAuth = false;
      fetchOrdersController?.abort();
      isLoadingOrders.value = true;
      fetchError.value = null;
    }

    const controller = new AbortController();
    fetchOrdersController = controller;
    isFetchingOrders.value = true;
    const requestEpoch = mutationEpoch;

    try {
      const rows = await request<any[]>('/admin/orders', {
        signal: controller.signal,
      });
      if (
        controller.signal.aborted ||
        (isSilent && (isMutating.value || requestEpoch !== mutationEpoch))
      ) {
        return;
      }
      const normalized = Array.isArray(rows) ? rows.map(normalizeAdminOrder) : [];

      if (!hasSeededKnownOrders) {
        for (const order of normalized) {
          knownOrderIds.add(String(order.id));
        }
        hasSeededKnownOrders = true;
      } else {
        const incomingActiveOrders = normalized.filter(
          (o) =>
            !knownOrderIds.has(String(o.id)) &&
            INCOMING_ALERT_STATUSES.has(String(o.status || '').toLowerCase()),
        );
        for (const order of normalized) {
          knownOrderIds.add(String(order.id));
        }
        if (incomingActiveOrders.length > 0) {
          triggerIncomingOrderAlerts(incomingActiveOrders);
        }
      }

      orders.value = normalized;
      fetchError.value = null;
    } catch (err: unknown) {
      if (isAbortError(err)) return;
      if (err instanceof ApiError && err.statusCode === 401) {
        pollingStoppedDueToAuth = true;
        stopPolling();
        return;
      }
      const msg =
        err instanceof Error ? err.message : 'Gagal memuat daftar pesanan dari server.';
      if (!isSilent || !hasLoadedOrdersOnce.value) {
        fetchError.value = msg;
      }
    } finally {
      if (fetchOrdersController === controller) {
        fetchOrdersController = null;
        isFetchingOrders.value = false;
        hasLoadedOrdersOnce.value = true;
        if (!isSilent) {
          isLoadingOrders.value = false;
        }
      }
    }
  }

  function isUnopenedNewOrder(order: any): boolean {
    const id = String(order.id);
    if (newlyArrivedOrderIds.value.has(id)) return true;
    return order.status === 'placed' && !openedOrderIds.value.has(id);
  }

  function openOrderDetail(order: any) {
    const id = String(order.id);
    if (!openedOrderIds.value.has(id)) {
      const next = new Set(openedOrderIds.value);
      next.add(id);
      openedOrderIds.value = next;
      try {
        sessionStorage.setItem(OPENED_ORDERS_SESSION_KEY, JSON.stringify([...next]));
      } catch {
        // ignore storage quota errors
      }
    }
    router.push(`/admin/orders/${order.id}`);
  }

  // BottomSheet states
  const isPrintSheetOpen = ref(false);
  const selectedOrderForPrint = ref<any | null>(null);

  const isPaymentVerifySheetOpen = ref(false);
  const selectedOrderForPayment = ref<any | null>(null);
  const isProofZoomOpen = ref(false);

  const isAcceptOrderSheetOpen = ref(false);
  const selectedOrderForAccept = ref<any | null>(null);

  const isPickupHandoverSheetOpen = ref(false);
  const selectedOrderForPickup = ref<any | null>(null);

  const isGoSendSheetOpen = ref(false);
  const selectedOrderForGoSend = ref<any | null>(null);
  const goSendSheetMode = ref<'handover' | 'complete'>('handover');

  const activePaymentProofUrl = computed(() =>
    getOrderPaymentProofUrl(selectedOrderForPayment.value),
  );

  watch(activeTab, () => {
    statusFilter.value = 'all';
  });

  const activeOrdersCount = computed(
    () => orders.value.filter((o) => !['completed', 'cancelled'].includes(o.status)).length,
  );

  const historyOrdersCount = computed(
    () => orders.value.filter((o) => ['completed', 'cancelled'].includes(o.status)).length,
  );

  const summaryMetrics = computed(() => {
    let newCount = 0;
    let awaitingPaymentCount = 0;
    let preparingCount = 0;
    let readyCount = 0;
    let completedCount = 0;
    let completedRevenue = 0;

    for (const o of orders.value) {
      if (o.status === 'placed' || o.status === 'confirmed') newCount += 1;
      else if (o.status === 'awaiting_payment') awaitingPaymentCount += 1;
      else if (o.status === 'preparing') preparingCount += 1;
      else if (o.status === 'ready' || o.status === 'delivering') readyCount += 1;
      else if (o.status === 'completed') {
        completedCount += 1;
        const amt = Number(o.totalAmount || 0);
        if (Number.isFinite(amt)) {
          completedRevenue += amt;
        }
      }
    }

    return {
      newCount,
      awaitingPaymentCount,
      preparingCount,
      readyCount,
      completedCount,
      completedRevenue,
    };
  });

  const filteredOrders = computed(() => {
    let list = orders.value.filter((o) => {
      const isHistory = o.status === 'completed' || o.status === 'cancelled';
      return activeTab.value === 'active' ? !isHistory : isHistory;
    });

    if (statusFilter.value !== 'all') {
      if (statusFilter.value === 'placed') {
        list = list.filter((o) => o.status === 'placed' || o.status === 'confirmed');
      } else if (statusFilter.value === 'preparing') {
        list = list.filter((o) => o.status === 'preparing');
      } else if (statusFilter.value === 'ready') {
        list = list.filter((o) => o.status === 'ready' || o.status === 'delivering');
      } else {
        list = list.filter((o) => o.status === statusFilter.value);
      }
    }

    const q = searchQuery.value.trim().toLowerCase();
    if (q) {
      list = list.filter((o) => {
        const num = (o.orderNumber || '').toLowerCase();
        const name = (o.customerName || '').toLowerCase();
        const phone = (o.customerPhone || '').toLowerCase();
        return num.includes(q) || name.includes(q) || phone.includes(q);
      });
    }

    return list;
  });

  function toggleExpandItems(orderId: string) {
    expandedItemsMap.value[orderId] = !expandedItemsMap.value[orderId];
  }

  function copyText(text: string, label: string) {
    navigator.clipboard?.writeText(text);
    toastStore.success(`${label} disalin`);
  }

  function handleWindowFocus() {
    void syncStoreOperations();
    if (pollingStoppedDueToAuth) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    void fetchOrders({ silent: true });
  }

  function handleVisibilityChange() {
    if (pollingStoppedDueToAuth) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      void fetchOrders({ silent: true });
    }
  }

  onMounted(() => {
    void syncStoreOperations();
    void fetchOrders();

    unsubscribeAdminStream = subscribeAdminOrderStream(() => {
      if (pollingStoppedDueToAuth) return;
      if (streamDebounceTimer !== null) {
        clearTimeout(streamDebounceTimer);
      }
      streamDebounceTimer = setTimeout(() => {
        streamDebounceTimer = null;
        if (!pollingStoppedDueToAuth) {
          void fetchOrders({ silent: true });
        }
      }, 250);
    });

    pollTimer = setInterval(() => {
      if (pollingStoppedDueToAuth) {
        stopPolling();
        return;
      }
      if (isAdminStreamConnected.value) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void fetchOrders({ silent: true });
    }, POLL_INTERVAL_MS);

    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('storage', syncStoreOperations);
    document.addEventListener('visibilitychange', handleVisibilityChange);
  });

  onUnmounted(() => {
    stopPolling();
    paymentDetailController?.abort();
    paymentDetailController = null;
    for (const timer of highlightTimers.values()) {
      clearTimeout(timer);
    }
    highlightTimers.clear();
    window.removeEventListener('focus', handleWindowFocus);
    window.removeEventListener('storage', syncStoreOperations);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  });

  async function patchOrderStatus(
    orderId: string,
    payload: {
      status: string;
      note?: string;
      cancellationReason?: string;
      prepEstimateMinutes?: number | null;
      completionNotes?: string | null;
      gosendDriverNote?: string | null;
    },
  ) {
    return request<any>(`/admin/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  function openPaymentVerifySheet(order: any) {
    selectedOrderForPayment.value = order;
    isProofZoomOpen.value = false;
    isPaymentVerifySheetOpen.value = true;

    if (order?.hasPaymentProof && !getOrderPaymentProofUrl(order)) {
      paymentDetailController?.abort();
      const controller = new AbortController();
      paymentDetailController = controller;
      const targetOrderId = String(order.id);
      void request<any>(`/admin/orders/${encodeURIComponent(targetOrderId)}`, {
        signal: controller.signal,
      })
        .then((detail) => {
          if (controller.signal.aborted) return;
          if (detail && String(selectedOrderForPayment.value?.id) === targetOrderId) {
            selectedOrderForPayment.value = {
              ...selectedOrderForPayment.value,
              paymentProofUrl: detail.paymentProofUrl ?? null,
              hasPaymentProof: Boolean(detail.paymentProofUrl || detail.hasPaymentProof),
            };
          }
        })
        .catch((err: unknown) => {
          if (isAbortError(err)) return;
          if (err instanceof ApiError && err.statusCode === 401) {
            pollingStoppedDueToAuth = true;
            stopPolling();
          }
        })
        .finally(() => {
          if (paymentDetailController === controller) {
            paymentDetailController = null;
          }
        });
    }
  }

  async function confirmPaymentReceived() {
    const order = selectedOrderForPayment.value;
    if (!order || isMutating.value) return;

    suppressCashierAlertForOrder(order.orderNumber);
    stopCashierRinging();
    isMutating.value = true;
    mutatingOrderId.value = String(order.id);
    try {
      const updated = await request<any>(
        `/admin/payments/${encodeURIComponent(order.id)}/confirm`,
        {
          method: 'POST',
          body: JSON.stringify({
            note: 'Pembayaran dikonfirmasi lunas oleh admin',
          }),
        },
      );
      replaceOrderInList(updated);
      syncOrderPatchToCustomerStorage(updated);
      isPaymentVerifySheetOpen.value = false;
      toastStore.success(`Pembayaran #${order.orderNumber} lunas & siap disiapkan`);
    } catch (err: unknown) {
      toastStore.error(
        err instanceof Error ? err.message : 'Gagal mengonfirmasi pembayaran ke server',
      );
    } finally {
      isMutating.value = false;
      mutatingOrderId.value = null;
    }
  }

  async function rejectPaymentOrder(reason?: string) {
    const order = selectedOrderForPayment.value;
    const cleanReason = String(reason || '').trim();
    if (!order || !cleanReason || isMutating.value) return;

    isMutating.value = true;
    mutatingOrderId.value = String(order.id);
    try {
      const updated = await patchOrderStatus(order.id, {
        status: 'cancelled',
        cancellationReason: cleanReason,
        note: cleanReason,
      });
      replaceOrderInList(updated);
      syncOrderPatchToCustomerStorage(updated);
      isPaymentVerifySheetOpen.value = false;
      toastStore.error(`Pesanan #${order.orderNumber} ditolak & dibatalkan`);
    } catch (err: unknown) {
      toastStore.error(
        err instanceof Error ? err.message : 'Gagal membatalkan pesanan ke server',
      );
    } finally {
      isMutating.value = false;
      mutatingOrderId.value = null;
    }
  }

  function openAcceptOrderSheet(order: any) {
    selectedOrderForAccept.value = order;
    isAcceptOrderSheetOpen.value = true;
  }

  async function confirmAcceptAndPrepare(prepMinutes: number) {
    const order = selectedOrderForAccept.value;
    if (!order || isMutating.value) return;

    isMutating.value = true;
    mutatingOrderId.value = String(order.id);
    try {
      const updated = await patchOrderStatus(order.id, {
        status: 'preparing',
        prepEstimateMinutes: prepMinutes,
        note: `Pesanan diterima & mulai disiapkan dapur (estimasi ${prepMinutes} menit)`,
      });
      replaceOrderInList(updated);
      syncOrderPatchToCustomerStorage(updated);
      isAcceptOrderSheetOpen.value = false;
      toastStore.success(`Pesanan #${order.orderNumber} diterima (estimasi ${prepMinutes} mnt)`);
    } catch (err: unknown) {
      toastStore.error(
        err instanceof Error ? err.message : 'Gagal menerima pesanan ke server',
      );
    } finally {
      isMutating.value = false;
      mutatingOrderId.value = null;
    }
  }

  async function rejectPlacedOrder(reason: string) {
    const order = selectedOrderForAccept.value;
    const cleanReason = reason.trim();
    if (!order || !cleanReason || isMutating.value) return;

    isMutating.value = true;
    mutatingOrderId.value = String(order.id);
    try {
      const updated = await patchOrderStatus(order.id, {
        status: 'cancelled',
        cancellationReason: cleanReason,
        note: cleanReason,
      });
      replaceOrderInList(updated);
      syncOrderPatchToCustomerStorage(updated);
      isAcceptOrderSheetOpen.value = false;
      toastStore.error(`Pesanan #${order.orderNumber} dibatalkan`);
    } catch (err: unknown) {
      toastStore.error(
        err instanceof Error ? err.message : 'Gagal membatalkan pesanan ke server',
      );
    } finally {
      isMutating.value = false;
      mutatingOrderId.value = null;
    }
  }

  function openPickupHandoverSheet(order: any) {
    selectedOrderForPickup.value = order;
    isPickupHandoverSheetOpen.value = true;
  }

  async function confirmPickupHandover() {
    const order = selectedOrderForPickup.value;
    if (!order || isMutating.value) return;

    const note = 'Diserahkan langsung ke pelanggan';
    isMutating.value = true;
    mutatingOrderId.value = String(order.id);
    const needsCodConfirm =
      isPayOnFulfillmentOrder(order) &&
      order.paymentStatus !== 'paid' &&
      Number(order.totalAmount ?? 0) > 0;
    try {
      const updated = await patchOrderStatus(order.id, {
        status: 'completed',
        completionNotes: note,
        note,
        ...(needsCodConfirm ? { codCashConfirmed: true } : {}),
      });
      replaceOrderInList(updated);
      syncOrderPatchToCustomerStorage(updated);
      isPickupHandoverSheetOpen.value = false;
      toastStore.success(`Pesanan #${order.orderNumber} selesai diserahkan`);
    } catch (err: unknown) {
      toastStore.error(
        err instanceof Error ? err.message : 'Gagal menyelesaikan pesanan pickup',
      );
    } finally {
      isMutating.value = false;
      mutatingOrderId.value = null;
    }
  }

  function openGoSendSheet(order: any, mode: 'handover' | 'complete') {
    selectedOrderForGoSend.value = order;
    goSendSheetMode.value = mode;
    isGoSendSheetOpen.value = true;
  }

  async function confirmGoSendAction(driverNoteInput: string) {
    const order = selectedOrderForGoSend.value;
    if (!order || isMutating.value) return;

    isMutating.value = true;
    mutatingOrderId.value = String(order.id);
    try {
      if (goSendSheetMode.value === 'handover') {
        const driverNote = driverNoteInput.trim();
        const note = driverNote
          ? `Pesanan diserahkan ke driver GoSend (${driverNote})`
          : 'Pesanan diserahkan ke driver GoSend';
        const updated = await patchOrderStatus(order.id, {
          status: 'delivering',
          gosendDriverNote: driverNote || null,
          note,
        });
        replaceOrderInList(updated);
        syncOrderPatchToCustomerStorage(updated);
        isGoSendSheetOpen.value = false;
        toastStore.success(`Pesanan #${order.orderNumber} diserahkan ke driver GoSend`);
        return;
      }

      const savedDriverNote = String(
        driverNoteInput.trim() || order.gosendDriverNote || order.delivery?.gosendDriverNote || '',
      ).trim();
      const completionNote = savedDriverNote
        ? `Diserahkan via GoSend (${savedDriverNote})`
        : 'Diserahkan via GoSend & diterima pelanggan';
      const updated = await patchOrderStatus(order.id, {
        status: 'completed',
        completionNotes: completionNote,
        ...(savedDriverNote ? { gosendDriverNote: savedDriverNote } : {}),
        note: completionNote,
      });
      replaceOrderInList(updated);
      syncOrderPatchToCustomerStorage(updated);
      isGoSendSheetOpen.value = false;
      toastStore.success(`Pesanan #${order.orderNumber} selesai`);
    } catch (err: unknown) {
      toastStore.error(
        err instanceof Error ? err.message : 'Gagal memperbarui status pengiriman GoSend',
      );
    } finally {
      isMutating.value = false;
      mutatingOrderId.value = null;
    }
  }

  async function handlePrimaryOrderAction(order: any) {
    if (isMutating.value) return;

    switch (order.status) {
      case 'awaiting_payment':
        openPaymentVerifySheet(order);
        break;
      case 'placed':
        openAcceptOrderSheet(order);
        break;
      case 'confirmed': {
        isMutating.value = true;
        mutatingOrderId.value = String(order.id);
        try {
          const updated = await patchOrderStatus(order.id, {
            status: 'preparing',
            note: 'Dapur mulai menyiapkan pesanan',
          });
          replaceOrderInList(updated);
          syncOrderPatchToCustomerStorage(updated);
          toastStore.success(`Pesanan #${order.orderNumber} mulai disiapkan`);
        } catch (err: unknown) {
          toastStore.error(
            err instanceof Error ? err.message : 'Gagal mengubah status pesanan',
          );
        } finally {
          isMutating.value = false;
          mutatingOrderId.value = null;
        }
        break;
      }
      case 'preparing': {
        isMutating.value = true;
        mutatingOrderId.value = String(order.id);
        try {
          const updated = await patchOrderStatus(order.id, {
            status: 'ready',
            note:
              order.orderType === 'delivery'
                ? 'Pesanan siap diserahkan ke kurir'
                : 'Pesanan siap diambil pelanggan',
          });
          replaceOrderInList(updated);
          syncOrderPatchToCustomerStorage(updated);
          toastStore.success(`Pesanan #${order.orderNumber} siap disajikan`);
        } catch (err: unknown) {
          toastStore.error(
            err instanceof Error ? err.message : 'Gagal mengubah status pesanan',
          );
        } finally {
          isMutating.value = false;
          mutatingOrderId.value = null;
        }
        break;
      }
      case 'ready':
        if (order.orderType !== 'delivery') {
          openPickupHandoverSheet(order);
        } else if (isGoSendOrder(order)) {
          openGoSendSheet(order, 'handover');
        }
        break;
      case 'delivering':
        if (isGoSendOrder(order)) {
          openGoSendSheet(order, 'complete');
        }
        break;
    }
  }

  function openPrintSheet(order: any) {
    selectedOrderForPrint.value = order;
    isPrintSheetOpen.value = true;
  }

  return {
    isStoreOpen,
    storeHoursText,
    orders,
    isLoadingOrders,
    hasLoadedOrdersOnce,
    fetchError,
    isMutating,
    mutatingOrderId,
    activeTab,
    statusFilter,
    searchQuery,
    expandedItemsMap,
    activeOrdersCount,
    historyOrdersCount,
    summaryMetrics,
    filteredOrders,
    isPrintSheetOpen,
    selectedOrderForPrint,
    isPaymentVerifySheetOpen,
    selectedOrderForPayment,
    isProofZoomOpen,
    activePaymentProofUrl,
    isAcceptOrderSheetOpen,
    selectedOrderForAccept,
    isPickupHandoverSheetOpen,
    selectedOrderForPickup,
    isGoSendSheetOpen,
    selectedOrderForGoSend,
    goSendSheetMode,
    fetchOrders,
    isUnopenedNewOrder,
    openOrderDetail,
    toggleExpandItems,
    copyText,
    confirmPaymentReceived,
    rejectPaymentOrder,
    confirmAcceptAndPrepare,
    rejectPlacedOrder,
    confirmPickupHandover,
    confirmGoSendAction,
    handlePrimaryOrderAction,
    openPrintSheet,
  };
}
