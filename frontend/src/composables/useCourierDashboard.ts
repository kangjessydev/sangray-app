import { computed, onMounted, onUnmounted, ref } from 'vue';
import { ApiError, formatRupiah, request } from '@/api/client';
import {
  isAdminStreamConnected,
  stopAdminOrderStream,
  subscribeAdminOrderStream,
} from '@/composables/useAdminOrderStream';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { classifyApiError, type ClassifiedError } from '@/utils/apiErrorClassifier';
import {
  getOrderDeliveryType,
  isPayOnFulfillmentOrder,
  parseDeliveryAddress,
  syncOrderPatchToCustomerStorage,
} from '@/utils/adminOrderHelpers';
import { safeParseDate } from '@/utils/orderHelper';
import {
  fetchOperationalSettingsFromApi,
  loadDeliveryOperations,
  loadNotificationSettings,
  playNotificationBeep,
  subscribeOperationalSettingsUpdated,
} from '@/utils/operationalStorage';

export const QUICK_RECEIVER_CHIPS = [
  'Diterima pemesan langsung',
  'Titip di pos satpam depan',
  'Titip di meja resepsionis',
  'Titip ke rekan kerja/keluarga',
];

const STATUS_PRIORITY: Record<string, number> = {
  delivering: 1,
  ready: 2,
};

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

function toSafeNumber(val: unknown): number {
  const num = Number(val);
  return Number.isFinite(num) ? num : 0;
}

export function needsCodCollection(order: any): boolean {
  return (
    isPayOnFulfillmentOrder(order) &&
    order?.paymentStatus !== 'paid' &&
    toSafeNumber(order?.totalAmount) > 0
  );
}

export function formatDistanceKm(meters: unknown): string | null {
  const num = Number(meters);
  if (!Number.isFinite(num) || num <= 0) return null;
  return `${(num / 1000).toFixed(1)} km`;
}

function sortByOldest(a: any, b: any) {
  const tA = safeParseDate(a?.createdAt)?.getTime() ?? 0;
  const tB = safeParseDate(b?.createdAt)?.getTime() ?? 0;
  return tA - tB;
}

export function getCourierStatusBadge(status: string) {
  switch (status) {
    case 'delivering':
      return {
        label: 'Sedang Diantar',
        badge: 'bg-amber-100 text-amber-900 border border-amber-200',
        border: 'border-l-4 border-l-amber-500',
      };
    case 'ready':
      return {
        label: 'Siap Diantar',
        badge: 'bg-emerald-100 text-[#0F3822] border border-emerald-200',
        border: 'border-l-4 border-l-emerald-600',
      };
    case 'preparing':
      return {
        label: 'Sedang Disiapkan',
        badge: 'bg-gray-100 text-gray-600 border border-gray-200',
        border: 'border-l-4 border-l-gray-300',
      };
    case 'completed':
      return {
        label: 'Selesai',
        badge: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
        border: 'border-l-4 border-l-emerald-400',
      };
    default:
      return { label: status, badge: 'bg-gray-100 text-gray-600', border: '' };
  }
}

export function useCourierDashboard() {
  const authStore = useAuthStore();
  const toastStore = useToastStore();

  // Tab Navigasi: 'active' (Berjalan) vs 'completed' (Selesai Hari Ini)
  const activeTab = ref<'active' | 'completed'>('active');

  const allCourierOrders = ref<any[]>([]);
  const loading = ref(false);
  const isFetching = ref(false);
  const fetchError = ref<ClassifiedError | null>(null);
  const actionLoading = ref<string | null>(null);
  const showPreparingOrders = ref(false);
  const expandedItemsMap = ref<Record<string, boolean>>({});
  let autoRefreshTimer: number | null = null;
  let streamDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let unsubscribeAdminStream: (() => void) | null = null;
  let courierAbortController: AbortController | null = null;
  let pollingStoppedDueToAuth = false;
  let pendingSilentRefetch = false;

  function stopPolling() {
    if (autoRefreshTimer !== null) {
      window.clearInterval(autoRefreshTimer);
      autoRefreshTimer = null;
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
    courierAbortController?.abort();
    courierAbortController = null;
  }

  // Status operasional & preferensi suara kurir (disinkronkan dari Halaman Akun)
  const initialDeliveryOps = loadDeliveryOperations();
  const initialNotifSettings = loadNotificationSettings();

  const isCourierOnline = ref(initialDeliveryOps.isCafeCourierOnline);
  const courierOfflineReason = ref(initialDeliveryOps.cafeCourierOfflineReason?.trim() || '');
  const soundEnabled = ref(initialNotifSettings.courierSoundEnabled);

  function syncOperationalSettings() {
    const deliveryOps = loadDeliveryOperations();
    const notifSettings = loadNotificationSettings();
    isCourierOnline.value = deliveryOps.isCafeCourierOnline;
    courierOfflineReason.value = deliveryOps.cafeCourierOfflineReason?.trim() || '';
    soundEnabled.value = notifSettings.courierSoundEnabled;
  }

  let unsubscribeOperationalSettings: (() => void) | null = null;

  let hasInitializedReadyIds = false;
  const knownReadyOrderIds = new Set<string>();

  function playCourierChime() {
    if (!soundEnabled.value) return;
    playNotificationBeep();
  }

  function notifyNewReadyOrders(orders: any[]) {
    const readyList = orders.filter((o) => o.status === 'ready');
    if (!hasInitializedReadyIds) {
      readyList.forEach((o) => knownReadyOrderIds.add(o.id));
      hasInitializedReadyIds = true;
      return;
    }

    const newlyReady = readyList.filter((o) => !knownReadyOrderIds.has(o.id));
    readyList.forEach((o) => knownReadyOrderIds.add(o.id));

    if (newlyReady.length > 0) {
      playCourierChime();
      if ('vibrate' in navigator) {
        navigator.vibrate([200, 100, 200]);
      }
      const first = newlyReady[0];
      const title = newlyReady.length === 1
        ? `Pesanan ${first.orderNumber} Siap Diantar!`
        : `${newlyReady.length} Pesanan Baru Siap Diantar!`;
      toastStore.success(title, `${first.customerName} • Segera ambil di dapur.`);
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(title, {
            body: `${first.customerName} — ${first.deliveryAddress || 'Cek detail di halaman Kurir Kafe'}`,
          });
        } catch {
          // Fallback jika environment tidak mendukung constructor Notification langsung
        }
      }
    }
  }

  // BottomSheet WhatsApp Template
  const isWaSheetOpen = ref(false);
  const selectedOrderForWa = ref<any | null>(null);

  // BottomSheet Konfirmasi Selesai Diantar
  const isCompleteSheetOpen = ref(false);
  const selectedOrderForComplete = ref<any | null>(null);
  const receiverNote = ref('Diterima pemesan langsung');
  const isCodCashReceived = ref(false);

  function isValidCafeCourierOrder(o: any): boolean {
    return (
      o?.orderType === 'delivery' &&
      getOrderDeliveryType(o) === 'cafe_courier' &&
      o?.status !== 'awaiting_payment'
    );
  }

  async function fetchCourierOrders(silent = false) {
    if (!authStore.isAuthenticated) {
      allCourierOrders.value = [];
      fetchError.value = null;
      return;
    }

    if (silent && pollingStoppedDueToAuth) {
      return;
    }
    if (silent && isFetching.value) {
      pendingSilentRefetch = true;
      return;
    }

    if (!silent) {
      pollingStoppedDueToAuth = false;
      pendingSilentRefetch = false;
      courierAbortController?.abort();
      loading.value = true;
      fetchError.value = null;
    }

    const controller = new AbortController();
    courierAbortController = controller;
    isFetching.value = true;

    try {
      const allOrders = await request<any[]>('/admin/orders', {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      const deliveryOrders = (allOrders || []).filter(isValidCafeCourierOrder);
      allCourierOrders.value = deliveryOrders;
      fetchError.value = null;

      if (isCompleteSheetOpen.value && selectedOrderForComplete.value) {
        const latest = deliveryOrders.find((o) => o.id === selectedOrderForComplete.value.id);
        if (!latest || latest.status !== 'delivering') {
          isCompleteSheetOpen.value = false;
          selectedOrderForComplete.value = null;
          toastStore.error(
            'Status pesanan berubah',
            'Pesanan ini sudah tidak dalam status Sedang Diantar.',
          );
        }
      }

      notifyNewReadyOrders(deliveryOrders);
    } catch (err: unknown) {
      if (isAbortError(err)) return;
      if (err instanceof ApiError && err.statusCode === 401) {
        pollingStoppedDueToAuth = true;
        stopPolling();
        return;
      }
      fetchError.value = classifyApiError(err);
    } finally {
      if (courierAbortController === controller) {
        courierAbortController = null;
        isFetching.value = false;
        if (!silent) loading.value = false;
        if (pendingSilentRefetch && !pollingStoppedDueToAuth && authStore.isAuthenticated) {
          pendingSilentRefetch = false;
          void fetchCourierOrders(true);
        }
      }
    }
  }

  const readyAndDeliveringOrders = computed(() =>
    allCourierOrders.value
      .filter((o) => o.status === 'ready' || o.status === 'delivering')
      .slice()
      .sort((a, b) => {
        const pDiff = (STATUS_PRIORITY[a.status] ?? 9) - (STATUS_PRIORITY[b.status] ?? 9);
        return pDiff !== 0 ? pDiff : sortByOldest(a, b);
      }),
  );

  const preparingOrders = computed(() =>
    allCourierOrders.value
      .filter((o) => o.status === 'preparing')
      .slice()
      .sort(sortByOldest),
  );

  const activeOrdersCount = computed(() => readyAndDeliveringOrders.value.length);

  const completedOrders = computed(() =>
    allCourierOrders.value.filter((o) => o.status === 'completed'),
  );

  const historyOrders = computed(() =>
    allCourierOrders.value.filter((o) => o.status === 'completed' || o.status === 'cancelled'),
  );

  const completedCodSummary = computed(() => {
    const codOrders = completedOrders.value.filter((o) => isPayOnFulfillmentOrder(o));
    const total = codOrders.reduce((sum, o) => sum + toSafeNumber(o.totalAmount), 0);
    return { count: codOrders.length, total };
  });

  // Ringkasan Metrik Atas
  const readyCount = computed(
    () => readyAndDeliveringOrders.value.filter((o) => o.status === 'ready').length,
  );
  const deliveringCount = computed(
    () => readyAndDeliveringOrders.value.filter((o) => o.status === 'delivering').length,
  );

  function toggleExpandItems(orderId: string) {
    expandedItemsMap.value[orderId] = !expandedItemsMap.value[orderId];
  }

  async function updateDeliveryStatus(
    orderId: string,
    newStatus: string,
    note?: string,
    options?: { codCashConfirmed?: boolean },
  ) {
    if (actionLoading.value) return;
    if (!authStore.isAuthenticated) {
      toastStore.error(
        'Sesi berakhir',
        'Silakan masuk kembali untuk memperbarui status pengantaran.',
      );
      return;
    }

    actionLoading.value = `order-${orderId}`;
    try {
      const targetSnapshot = allCourierOrders.value.find((o) => o.id === orderId);
      const payload: Record<string, unknown> = { status: newStatus, note };
      if (options?.codCashConfirmed) {
        payload.codCashConfirmed = true;
      }
      const serverUpdated = await request<any>(
        `/admin/orders/${encodeURIComponent(orderId)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      );
      await fetchCourierOrders(true);

      const updatedOrder = allCourierOrders.value.find((o) => o.id === orderId) ?? targetSnapshot;
      const resolvedStatus = serverUpdated?.status ?? updatedOrder?.status ?? newStatus;
      const resolvedPaymentStatus = serverUpdated?.paymentStatus ?? updatedOrder?.paymentStatus;
      if (updatedOrder) {
        syncOrderPatchToCustomerStorage({
          id: serverUpdated?.id ?? updatedOrder.id,
          orderNumber: serverUpdated?.orderNumber ?? updatedOrder.orderNumber,
          status: resolvedStatus,
          paymentStatus: resolvedPaymentStatus,
          updatedAt: serverUpdated?.updatedAt ?? new Date().toISOString(),
        });
      }

      if (newStatus === 'delivering') {
        toastStore.success('Pengantaran dimulai', 'Status pesanan kini Sedang Diantar.');
      } else if (newStatus === 'completed') {
        isCompleteSheetOpen.value = false;
        selectedOrderForComplete.value = null;
        toastStore.success('Pesanan selesai diantar', 'Terima kasih atas kerja kerasnya!');
      }
    } catch (err: unknown) {
      if (err instanceof ApiError && err.statusCode === 401) {
        pollingStoppedDueToAuth = true;
        stopPolling();
        return;
      }
      if (err instanceof ApiError && (err.statusCode === 409 || err.statusCode === 403)) {
        isCompleteSheetOpen.value = false;
        selectedOrderForComplete.value = null;
      }
      void fetchCourierOrders(true);
      toastStore.error('Gagal memperbarui status', classifyApiError(err).message);
    } finally {
      actionLoading.value = null;
    }
  }

  function openGoogleMaps(o: any) {
    const lat = Number(o.deliveryLatitude);
    const lng = Number(o.deliveryLongitude);
    const hasValidCoords =
      o.deliveryLatitude != null &&
      o.deliveryLongitude != null &&
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      !(lat === 0 && lng === 0);

    if (hasValidCoords) {
      window.open(
        `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
        '_blank',
        'noopener,noreferrer',
      );
    } else {
      const { address } = parseDeliveryAddress(o.deliveryAddress);
      if (!address.trim()) {
        toastStore.error('Alamat tujuan tidak tersedia');
        return;
      }
      window.open(
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`,
        '_blank',
        'noopener,noreferrer',
      );
    }
  }

  function callCustomer(phone?: string) {
    const clean = (phone || '').replace(/[^0-9+]/g, '');
    const digits = clean.replace(/[^0-9]/g, '');
    if (digits.length < 6) {
      toastStore.error('Nomor telepon tidak tersedia');
      return;
    }
    window.location.href = `tel:${clean}`;
  }

  async function copyText(text: string | undefined, label: string) {
    if (!text) return;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API tidak tersedia');
      }
      await navigator.clipboard.writeText(text);
      toastStore.copied(`${label} tersalin`);
    } catch {
      toastStore.error('Gagal menyalin', `Tidak dapat menyalin ${label.toLowerCase()}.`);
    }
  }

  function triggerWaModal(order: any) {
    const digits = (order?.customerPhone || '').replace(/[^0-9]/g, '');
    if (digits.length < 6) {
      toastStore.error('Nomor WhatsApp tidak tersedia');
      return;
    }
    selectedOrderForWa.value = order;
    isWaSheetOpen.value = true;
  }

  function sendWhatsApp(templateText: string) {
    if (!selectedOrderForWa.value) return;
    let clean = (selectedOrderForWa.value.customerPhone || '').replace(/[^0-9]/g, '');
    if (clean.length < 6) {
      toastStore.error('Nomor WhatsApp tidak tersedia');
      return;
    }
    if (clean.startsWith('0062')) clean = clean.slice(2);
    else if (clean.startsWith('0')) clean = '62' + clean.slice(1);
    else if (clean.startsWith('8')) clean = '62' + clean;
    window.open(
      `https://wa.me/${clean}?text=${encodeURIComponent(templateText)}`,
      '_blank',
      'noopener,noreferrer',
    );
    isWaSheetOpen.value = false;
  }

  function triggerCompleteModal(order: any) {
    selectedOrderForComplete.value = order;
    receiverNote.value = 'Diterima pemesan langsung';
    isCodCashReceived.value = false;
    isCompleteSheetOpen.value = true;
  }

  function confirmCompleteOrder() {
    if (!selectedOrderForComplete.value || actionLoading.value) return;
    const requiresCodCash = needsCodCollection(selectedOrderForComplete.value);
    if (requiresCodCash && !isCodCashReceived.value) {
      toastStore.error(
        'Konfirmasi COD wajib dicentang',
        'Pastikan uang tunai COD sudah diterima lunas.',
      );
      return;
    }
    const codNote = requiresCodCash
      ? ` [Uang tunai COD ${formatRupiah(selectedOrderForComplete.value.totalAmount)} diterima lunas]`
      : '';
    const cleanReceiverNote = receiverNote.value.trim().slice(0, 150) || 'Diterima pemesan langsung';
    const fullNote = `Pesanan selesai diantar (${cleanReceiverNote})${codNote}`.slice(0, 255);
    return updateDeliveryStatus(
      selectedOrderForComplete.value.id,
      'completed',
      fullNote,
      requiresCodCash && isCodCashReceived.value ? { codCashConfirmed: true } : undefined,
    );
  }

  function handleVisibilityChange() {
    if (pollingStoppedDueToAuth) return;
    if (
      typeof document !== 'undefined' &&
      document.visibilityState === 'visible' &&
      authStore.isAuthenticated
    ) {
      void fetchCourierOrders(true);
    }
  }

  onMounted(() => {
    syncOperationalSettings();
    void fetchOperationalSettingsFromApi().then(() => {
      syncOperationalSettings();
    });
    unsubscribeOperationalSettings = subscribeOperationalSettingsUpdated(syncOperationalSettings);
    void fetchCourierOrders();
    unsubscribeAdminStream = subscribeAdminOrderStream(() => {
      if (pollingStoppedDueToAuth || !authStore.isAuthenticated) return;
      if (streamDebounceTimer !== null) {
        clearTimeout(streamDebounceTimer);
      }
      streamDebounceTimer = setTimeout(() => {
        streamDebounceTimer = null;
        if (!pollingStoppedDueToAuth && authStore.isAuthenticated) {
          void fetchCourierOrders(true);
        }
      }, 250);
    });
    window.addEventListener('focus', syncOperationalSettings);
    window.addEventListener('storage', syncOperationalSettings);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    autoRefreshTimer = window.setInterval(() => {
      if (pollingStoppedDueToAuth) {
        stopPolling();
        return;
      }
      if (isAdminStreamConnected.value) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (authStore.isAuthenticated) {
        void fetchCourierOrders(true);
      }
    }, 30000);
  });

  onUnmounted(() => {
    if (unsubscribeOperationalSettings) {
      unsubscribeOperationalSettings();
      unsubscribeOperationalSettings = null;
    }
    window.removeEventListener('focus', syncOperationalSettings);
    window.removeEventListener('storage', syncOperationalSettings);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    stopPolling();
  });

  return {
    activeTab,
    allCourierOrders,
    loading,
    fetchError,
    actionLoading,
    showPreparingOrders,
    expandedItemsMap,
    isCourierOnline,
    courierOfflineReason,
    isWaSheetOpen,
    selectedOrderForWa,
    isCompleteSheetOpen,
    selectedOrderForComplete,
    receiverNote,
    isCodCashReceived,
    readyAndDeliveringOrders,
    preparingOrders,
    activeOrdersCount,
    completedOrders,
    historyOrders,
    completedCodSummary,
    readyCount,
    deliveringCount,
    fetchCourierOrders,
    toggleExpandItems,
    updateDeliveryStatus,
    openGoogleMaps,
    callCustomer,
    copyText,
    triggerWaModal,
    sendWhatsApp,
    triggerCompleteModal,
    confirmCompleteOrder,
  };
}
