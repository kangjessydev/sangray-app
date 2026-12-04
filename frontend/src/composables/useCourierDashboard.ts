import { computed, onMounted, onUnmounted, ref } from 'vue';
import { ApiError, formatRupiah, request } from '@/api/client';
import {
  isAdminStreamConnected,
  stopAdminOrderStream,
  subscribeAdminOrderStream,
} from '@/composables/useAdminOrderStream';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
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
        label: 'Di Jalan',
        badge: 'bg-amber-100 text-amber-900 border border-amber-200',
        border: 'border-l-4 border-l-amber-500',
      };
    case 'ready':
      return {
        label: 'Siap Antar',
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
  const fetchError = ref<string | null>(null);
  const actionLoading = ref<string | null>(null);
  const showPreparingOrders = ref(false);
  const expandedItemsMap = ref<Record<string, boolean>>({});
  let autoRefreshTimer: number | null = null;
  let streamDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let unsubscribeAdminStream: (() => void) | null = null;
  let courierAbortController: AbortController | null = null;
  let pollingStoppedDueToAuth = false;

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
  const activeDeliverySlots = ref<string[]>(initialDeliveryOps.courierActiveSlots);
  const courierMaxDistanceKm = ref<number>(initialDeliveryOps.courierMaxDistanceKm);
  const soundEnabled = ref(initialNotifSettings.courierSoundEnabled);

  function syncOperationalSettings() {
    const deliveryOps = loadDeliveryOperations();
    const notifSettings = loadNotificationSettings();
    isCourierOnline.value = deliveryOps.isCafeCourierOnline;
    courierOfflineReason.value = deliveryOps.cafeCourierOfflineReason?.trim() || '';
    activeDeliverySlots.value = deliveryOps.courierActiveSlots;
    courierMaxDistanceKm.value = deliveryOps.courierMaxDistanceKm;
    soundEnabled.value = notifSettings.courierSoundEnabled;
  }

  let unsubscribeOperationalSettings: (() => void) | null = null;

  const activeSlotSummaryLabel = computed(() => {
    if (activeDeliverySlots.value.length === 0) return 'Belum ada slot aktif';
    const hasInstant = activeDeliverySlots.value.includes('instant');
    const otherCount = activeDeliverySlots.value.filter((s) => s !== 'instant').length;
    if (hasInstant && otherCount === 0) return 'Instan (15–25 mnt)';
    if (hasInstant) return `Instan + ${otherCount} Slot`;
    if (otherCount === 1) return `${activeDeliverySlots.value[0]} WIB`;
    return `${otherCount} Slot Aktif`;
  });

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
      toastStore.success(title, `${first.customerName} • Segera ambil di meja pick-up.`);
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(title, {
            body: `${first.customerName} — ${first.deliveryAddress || 'Cek detail di Mode Kurir'}`,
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

    if (silent && (isFetching.value || pollingStoppedDueToAuth)) {
      return;
    }

    if (!silent) {
      pollingStoppedDueToAuth = false;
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
      notifyNewReadyOrders(deliveryOrders);
    } catch (err: unknown) {
      if (isAbortError(err)) return;
      if (err instanceof ApiError && err.statusCode === 401) {
        pollingStoppedDueToAuth = true;
        stopPolling();
        return;
      }
      const errMsg =
        err instanceof Error ? err.message : 'Gagal memuat daftar tugas kurir dari server.';
      if (!silent) {
        fetchError.value = errMsg;
        allCourierOrders.value = [];
        toastStore.error('Gagal memuat tugas kurir', errMsg);
      }
    } finally {
      if (courierAbortController === controller) {
        courierAbortController = null;
        isFetching.value = false;
        if (!silent) loading.value = false;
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
  const codSummary = computed(() => {
    const codOrders = readyAndDeliveringOrders.value.filter((o) => needsCodCollection(o));
    const total = codOrders.reduce((sum, o) => sum + toSafeNumber(o.totalAmount), 0);
    return { count: codOrders.length, total };
  });

  function formatCompactRupiah(amount: number): string {
    const safeAmount = toSafeNumber(amount);
    if (safeAmount <= 0) return 'Rp 0';
    if (safeAmount >= 1_000_000) {
      const jt = (safeAmount / 1_000_000).toFixed(1).replace(/\.0$/, '');
      return `Rp ${jt}jt`;
    }
    if (safeAmount >= 1_000) {
      return `Rp ${Math.round(safeAmount / 1_000)}k`;
    }
    return formatRupiah(safeAmount);
  }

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
        'Silakan login kembali untuk memperbarui status pengantaran.',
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
      await fetchCourierOrders();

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
        toastStore.success('Pengantaran dimulai', 'Status diperbarui ke Di Jalan.');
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
      toastStore.error(
        'Gagal memperbarui status',
        err instanceof Error ? err.message : 'Silakan coba lagi.',
      );
    } finally {
      actionLoading.value = null;
    }
  }

  function openGoogleMaps(o: any) {
    if (o.deliveryLatitude && o.deliveryLongitude) {
      window.open(
        `https://www.google.com/maps/dir/?api=1&destination=${o.deliveryLatitude},${o.deliveryLongitude}`,
        '_blank',
        'noopener,noreferrer',
      );
    } else {
      const { address } = parseDeliveryAddress(o.deliveryAddress);
      window.open(
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`,
        '_blank',
        'noopener,noreferrer',
      );
    }
  }

  function callCustomer(phone?: string) {
    const clean = (phone || '').replace(/[^0-9+]/g, '');
    if (!clean) {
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
    selectedOrderForWa.value = order;
    isWaSheetOpen.value = true;
  }

  function sendWhatsApp(templateText: string) {
    if (!selectedOrderForWa.value) return;
    let clean = (selectedOrderForWa.value.customerPhone || '').replace(/[^0-9]/g, '');
    if (!clean) {
      toastStore.error('Nomor WhatsApp tidak tersedia');
      return;
    }
    if (clean.startsWith('0')) clean = '62' + clean.slice(1);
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
    courierMaxDistanceKm,
    activeSlotSummaryLabel,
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
    codSummary,
    formatCompactRupiah,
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
