import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ApiError, request } from '@/api/client';
import { subscribeAdminOrderStream } from '@/composables/useAdminOrderStream';
import {
  stopCashierRinging,
  suppressCashierAlertForOrder,
} from '@/composables/useAdminCashierAlert';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import {
  getAdminOrderStatusText,
  getCompletionNote,
  getOrderDeliveryType,
  getOrderPaymentProofUrl,
  isPayOnFulfillmentOrder,
  parseDeliveryAddress,
  parseOrderNoteAndCod,
  syncOrderPatchToCustomerStorage,
} from '@/utils/adminOrderHelpers';
import { safeFormatDateWib } from '@/utils/orderHelper';

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

export function getChecklistItemKey(item: any, idx: number): string {
  return String(item?.id ?? idx);
}

export function getKitchenOptionRows(item: any): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = [];
  const variant = String(item?.variantNameSnapshot || '').trim();
  if (variant) {
    const isTemp = /^(es|dingin|panas|hot|iced)$/i.test(variant);
    rows.push({ label: isTemp ? 'Suhu' : 'Varian', value: variant });
  }
  if (Array.isArray(item?.addons)) {
    for (const addon of item.addons) {
      const value = String(addon?.addonNameSnapshot ?? addon?.optionNameSnapshot ?? '').trim();
      if (!value) continue;
      const label = String(addon?.addonGroupNameSnapshot ?? addon?.groupNameSnapshot ?? '').trim() || 'Opsi';
      rows.push({ label, value });
    }
  }
  return rows;
}

export function useAdminOrderDetail() {
  const route = useRoute();
  const router = useRouter();
  const authStore = useAuthStore();
  const toastStore = useToastStore();

  const orderId = computed(() => route.params.id as string);
  const order = ref<any | null>(null);
  const loading = ref(true);
  const errorMsg = ref<string | null>(null);
  const actionLoading = ref<string | null>(null);

  // BottomSheet states
  const isCancelSheetOpen = ref(false);
  const isPaymentConfirmSheetOpen = ref(false);
  const isProofZoomOpen = ref(false);
  const isPickupHandoverSheetOpen = ref(false);
  const isGoSendSheetOpen = ref(false);
  const goSendSheetMode = ref<'handover' | 'complete'>('handover');
  const isPrepareSheetOpen = ref(false);
  const isPrintSheetOpen = ref(false);

  // Kitchen Checklist state (tap-to-toggle per item)
  const checkedItemIds = ref<Record<string, boolean>>({});

  function isChecklistItemDone(item: any, idx: number): boolean {
    return Boolean(checkedItemIds.value[getChecklistItemKey(item, idx)]);
  }

  function toggleChecklistItem(item: any, idx: number) {
    const key = getChecklistItemKey(item, idx);
    checkedItemIds.value[key] = !checkedItemIds.value[key];
  }

  const totalChecklistItems = computed(() => (order.value?.items || []).length);
  const checkedChecklistCount = computed(
    () =>
      (order.value?.items || []).filter((item: any, idx: number) =>
        isChecklistItemDone(item, idx),
      ).length,
  );

  const parsedAddress = computed(() => parseDeliveryAddress(order.value?.deliveryAddress));
  const parsedNoteAndCod = computed(() =>
    parseOrderNoteAndCod(order.value?.customerNote, order.value?.totalAmount),
  );
  const googleMapsUrl = computed(() => {
    const o = order.value;
    if (!o) return '';
    const lat = o.deliveryLatitude ?? o.latitude;
    const lng = o.deliveryLongitude ?? o.longitude;
    if (lat != null && lng != null && String(lat).trim() !== '' && String(lng).trim() !== '') {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
    }
    const addr = parsedAddress.value.address;
    if (addr) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}`;
    }
    return '';
  });
  const totalDiscount = computed(() => {
    const productDisc = Number(order.value?.productDiscountTotal ?? order.value?.discountAmount ?? 0);
    const deliveryDisc = Number(order.value?.deliveryDiscount ?? 0);
    return (Number.isFinite(productDisc) ? productDisc : 0) + (Number.isFinite(deliveryDisc) ? deliveryDisc : 0);
  });
  const isGoSendOrder = computed(
    () => getOrderDeliveryType(order.value) === 'gosend_estimate',
  );
  const isCafeCourierOrder = computed(
    () => getOrderDeliveryType(order.value) === 'cafe_courier',
  );
  const completionNoteText = computed(() => getCompletionNote(order.value));
  const paymentProofUrl = computed(() => getOrderPaymentProofUrl(order.value));

  let detailAbortController: AbortController | null = null;
  let lastLoadedOrderId = '';
  let unsubscribeAdminStream: (() => void) | null = null;
  let sseRefreshDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let lastForegroundSyncAt = 0;

  async function loadOrderDetail(options?: { silent?: boolean }) {
    const isSilent = Boolean(options?.silent && order.value);
    if (isSilent && (Boolean(detailAbortController) || actionLoading.value !== null)) {
      return;
    }
    if (lastLoadedOrderId !== orderId.value) {
      checkedItemIds.value = {};
      lastLoadedOrderId = orderId.value;
    }

    if (!authStore.isAuthenticated) {
      router.replace({ name: 'staff-login', query: { redirect: route.fullPath } });
      return;
    }

    detailAbortController?.abort();
    const controller = new AbortController();
    detailAbortController = controller;

    if (!isSilent) {
      loading.value = true;
      errorMsg.value = null;
    }
    try {
      const data = await request<any>(`/admin/orders/${encodeURIComponent(orderId.value)}`, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      order.value = {
        ...data,
        gosendDriverNote: data?.gosendDriverNote ?? data?.delivery?.gosendDriverNote ?? null,
      };
      errorMsg.value = null;
    } catch (err: unknown) {
      if (isAbortError(err)) return;
      if (err instanceof ApiError && err.statusCode === 401) {
        authStore.clearSession(true);
        toastStore.error('Sesi berakhir, silakan masuk kembali');
        router.replace({ name: 'staff-login', query: { redirect: route.fullPath } });
        return;
      }
      if (!isSilent) {
        errorMsg.value = err instanceof Error ? err.message : 'Gagal memuat detail pesanan';
      }
    } finally {
      if (detailAbortController === controller) {
        detailAbortController = null;
        loading.value = false;
      }
    }
  }

  function fetchOrderDetail() {
    return loadOrderDetail();
  }

  async function updateStatus(
    nextStatus: string,
    defaultNote: string,
    extraPayload?: {
      prepEstimateMinutes?: number;
      gosendDriverNote?: string;
      codCashConfirmed?: boolean;
      completionNotes?: string;
    },
  ): Promise<boolean> {
    if (!order.value || actionLoading.value) return false;
    if (!authStore.isAuthenticated) return false;
    actionLoading.value = 'status';
    try {
      const bodyPayload: Record<string, unknown> = {
        status: nextStatus,
        note: defaultNote.slice(0, 255),
      };
      if (extraPayload?.prepEstimateMinutes !== undefined) {
        bodyPayload.prepEstimateMinutes = extraPayload.prepEstimateMinutes;
      }
      if (extraPayload?.gosendDriverNote) {
        bodyPayload.gosendDriverNote = extraPayload.gosendDriverNote;
      }
      if (extraPayload?.codCashConfirmed === true) {
        bodyPayload.codCashConfirmed = true;
      }
      if (extraPayload?.completionNotes) {
        bodyPayload.completionNotes = extraPayload.completionNotes.slice(0, 255);
      }
      const updated = await request<any>(`/admin/orders/${encodeURIComponent(order.value.id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify(bodyPayload),
      });
      const resolvedStatus = updated?.status ?? nextStatus;
      const resolvedPaymentStatus = updated?.paymentStatus ?? order.value.paymentStatus;
      const resolvedPrepMinutes =
        updated?.prepEstimateMinutes ?? extraPayload?.prepEstimateMinutes ?? order.value.prepEstimateMinutes;
      if (updated && typeof updated === 'object') {
        order.value = {
          ...order.value,
          ...updated,
          gosendDriverNote:
            updated?.gosendDriverNote ??
            updated?.delivery?.gosendDriverNote ??
            order.value.gosendDriverNote ??
            null,
        };
      }
      syncOrderPatchToCustomerStorage({
        id: updated?.id ?? order.value.id,
        orderNumber: updated?.orderNumber ?? order.value.orderNumber,
        status: resolvedStatus,
        paymentStatus: resolvedPaymentStatus,
        prepEstimateMinutes: resolvedPrepMinutes,
        updatedAt: updated?.updatedAt,
      });
      toastStore.success(`Status diperbarui ke ${getAdminOrderStatusText(resolvedStatus)}`);
      await fetchOrderDetail();
      return true;
    } catch (err: unknown) {
      if (err instanceof ApiError && err.statusCode === 401) {
        authStore.clearSession(true);
        return false;
      }
      toastStore.error(err instanceof Error ? err.message : 'Gagal mengubah status pesanan');
      return false;
    } finally {
      actionLoading.value = null;
    }
  }

  function openPrepareSheet() {
    if (!order.value) return;
    isPrepareSheetOpen.value = true;
  }

  async function confirmStartPreparing(minutes: number) {
    if (!order.value) return;
    const note =
      order.value.status === 'placed'
        ? `Pesanan diterima & mulai disiapkan dapur (estimasi ${minutes} menit)`
        : `Dapur mulai menyiapkan pesanan (estimasi ${minutes} menit)`;
    const ok = await updateStatus('preparing', note, { prepEstimateMinutes: minutes });
    if (ok) {
      isPrepareSheetOpen.value = false;
    }
  }

  async function handleConfirmCancel(reasonInput: string) {
    if (!order.value || actionLoading.value) return;
    const note = reasonInput.trim() || 'Dibatalkan oleh kasir/admin kafe';
    if (!authStore.isAuthenticated) return;
    actionLoading.value = 'cancel';
    try {
      const updated = await request<any>(`/admin/orders/${encodeURIComponent(order.value.id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'cancelled',
          cancellationReason: note,
          note,
        }),
      });
      if (updated && typeof updated === 'object') {
        order.value = { ...order.value, ...updated };
      }
      syncOrderPatchToCustomerStorage({
        id: updated?.id ?? order.value.id,
        orderNumber: updated?.orderNumber ?? order.value.orderNumber,
        status: updated?.status ?? 'cancelled',
        paymentStatus: updated?.paymentStatus ?? order.value.paymentStatus,
        updatedAt: updated?.updatedAt,
      });
      isCancelSheetOpen.value = false;
      toastStore.success('Pesanan dibatalkan');
      await fetchOrderDetail();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.statusCode === 401) {
        authStore.clearSession(true);
        return;
      }
      toastStore.error(err instanceof Error ? err.message : 'Gagal membatalkan pesanan');
    } finally {
      actionLoading.value = null;
    }
  }

  async function confirmPayment() {
    if (!order.value || actionLoading.value) return;
    if (!authStore.isAuthenticated) return;
    suppressCashierAlertForOrder(order.value.orderNumber);
    stopCashierRinging();
    actionLoading.value = 'payment';
    try {
      const updated = await request<any>(`/admin/payments/${encodeURIComponent(order.value.id)}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ note: 'Pembayaran dikonfirmasi lunas oleh admin' }),
      });
      if (updated && typeof updated === 'object') {
        order.value = { ...order.value, ...updated };
      }
      syncOrderPatchToCustomerStorage({
        id: updated?.id ?? order.value.id,
        orderNumber: updated?.orderNumber ?? order.value.orderNumber,
        status: updated?.status ?? order.value.status,
        paymentStatus: updated?.paymentStatus ?? order.value.paymentStatus,
        updatedAt: updated?.updatedAt,
      });
      isPaymentConfirmSheetOpen.value = false;
      toastStore.success('Pembayaran dikonfirmasi lunas');
      await fetchOrderDetail();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.statusCode === 401) {
        authStore.clearSession(true);
        return;
      }
      toastStore.error(err instanceof Error ? err.message : 'Gagal konfirmasi pembayaran');
    } finally {
      actionLoading.value = null;
    }
  }

  function openCancelFromPaymentSheet() {
    isPaymentConfirmSheetOpen.value = false;
    isProofZoomOpen.value = false;
    isCancelSheetOpen.value = true;
  }

  function openPickupHandoverSheet() {
    if (!order.value) return;
    isPickupHandoverSheetOpen.value = true;
  }

  async function confirmPickupHandover() {
    if (!order.value || actionLoading.value) return;
    const note = 'Diserahkan langsung ke pelanggan';
    const needsCodConfirm =
      isPayOnFulfillmentOrder(order.value) &&
      order.value.paymentStatus !== 'paid' &&
      Number(order.value.totalAmount ?? 0) > 0;
    const ok = await updateStatus('completed', note, {
      ...(needsCodConfirm ? { codCashConfirmed: true } : {}),
      completionNotes: note,
    });
    if (ok) {
      isPickupHandoverSheetOpen.value = false;
    }
  }

  function openGoSendSheet(mode: 'handover' | 'complete') {
    if (!order.value) return;
    goSendSheetMode.value = mode;
    isGoSendSheetOpen.value = true;
  }

  async function confirmGoSendAction(driverNoteInput: string) {
    if (!order.value || actionLoading.value) return;
    if (goSendSheetMode.value === 'handover') {
      const driverNote = driverNoteInput.trim();
      const note = driverNote
        ? `Pesanan diserahkan ke driver GoSend (${driverNote})`
        : 'Pesanan diserahkan ke driver GoSend';
      const ok = await updateStatus('delivering', note, driverNote ? { gosendDriverNote: driverNote } : undefined);
      if (ok) {
        if (order.value && driverNote) {
          order.value.gosendDriverNote = driverNote;
        }
        isGoSendSheetOpen.value = false;
      }
      return;
    }

    const savedDriverNote = String(
      order.value.gosendDriverNote || order.value.delivery?.gosendDriverNote || '',
    ).trim();
    const completionNote = savedDriverNote
      ? `Diserahkan via GoSend (${savedDriverNote})`.slice(0, 255)
      : 'Diserahkan via GoSend & diterima pelanggan';
    const ok = await updateStatus('completed', completionNote, { completionNotes: completionNote });
    if (ok) {
      isGoSendSheetOpen.value = false;
    }
  }

  function copyPhone(phone?: string) {
    if (!phone) return;
    navigator.clipboard?.writeText(phone);
    toastStore.success('Nomor HP disalin');
  }

  const copiedOrderNumber = ref(false);
  let copyOrderTimeout: ReturnType<typeof setTimeout> | null = null;

  async function copyOrderNumber() {
    const num = order.value?.orderNumber;
    if (!num) return;
    try {
      await navigator.clipboard.writeText(String(num));
      copiedOrderNumber.value = true;
      toastStore.copied('Nomor pesanan disalin');
      if (copyOrderTimeout) clearTimeout(copyOrderTimeout);
      copyOrderTimeout = setTimeout(() => {
        copiedOrderNumber.value = false;
      }, 1800);
    } catch {
      toastStore.error('Gagal menyalin nomor pesanan');
    }
  }

  function openWhatsApp() {
    if (!order.value) return;
    let clean = (order.value.customerPhone || '').replace(/[^0-9]/g, '');
    if (clean.startsWith('0')) clean = '62' + clean.slice(1);
    const text = encodeURIComponent(
      `Halo kak ${order.value.customerName || ''}, mengenai pesanan #${order.value.orderNumber} di Sangray Cafe...`,
    );
    window.open(`https://wa.me/${clean}?text=${text}`, '_blank', 'noopener,noreferrer');
  }

  function openPrintSheet() {
    if (!order.value) return;
    isPrintSheetOpen.value = true;
  }

  function formatDate(isoString?: string) {
    return safeFormatDateWib(isoString);
  }

  function goBack() {
    if (window.history.length > 1) {
      router.back();
    } else {
      router.push('/admin/orders');
    }
  }

  function handleForegroundSync() {
    const now = Date.now();
    if (now - lastForegroundSyncAt < 1500) return;
    lastForegroundSyncAt = now;
    if (order.value) {
      void loadOrderDetail({ silent: true });
    }
  }

  function handleVisibilityChange() {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      handleForegroundSync();
    }
  }

  onMounted(() => {
    void loadOrderDetail();
    unsubscribeAdminStream = subscribeAdminOrderStream((ev) => {
      if (actionLoading.value !== null) return;
      const currentNum = String(order.value?.orderNumber ?? '').trim().toUpperCase();
      const targetNum = String(ev.orderNumber ?? '').trim().toUpperCase();
      if (!currentNum || !targetNum || currentNum === targetNum) {
        if (sseRefreshDebounceTimer !== null) {
          clearTimeout(sseRefreshDebounceTimer);
        }
        sseRefreshDebounceTimer = setTimeout(() => {
          sseRefreshDebounceTimer = null;
          void loadOrderDetail({ silent: true });
        }, 250);
      }
    });
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleForegroundSync);
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
  });

  onUnmounted(() => {
    if (sseRefreshDebounceTimer !== null) {
      clearTimeout(sseRefreshDebounceTimer);
      sseRefreshDebounceTimer = null;
    }
    unsubscribeAdminStream?.();
    unsubscribeAdminStream = null;
    detailAbortController?.abort();
    detailAbortController = null;
    if (copyOrderTimeout) clearTimeout(copyOrderTimeout);
    if (typeof window !== 'undefined') {
      window.removeEventListener('focus', handleForegroundSync);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
  });

  return {
    order,
    loading,
    errorMsg,
    actionLoading,
    isCancelSheetOpen,
    isPaymentConfirmSheetOpen,
    isProofZoomOpen,
    isPickupHandoverSheetOpen,
    isGoSendSheetOpen,
    goSendSheetMode,
    isPrepareSheetOpen,
    isPrintSheetOpen,
    checkedItemIds,
    totalChecklistItems,
    checkedChecklistCount,
    parsedAddress,
    parsedNoteAndCod,
    googleMapsUrl,
    totalDiscount,
    isGoSendOrder,
    isCafeCourierOrder,
    completionNoteText,
    paymentProofUrl,
    copiedOrderNumber,
    isChecklistItemDone,
    toggleChecklistItem,
    fetchOrderDetail,
    updateStatus,
    openPrepareSheet,
    confirmStartPreparing,
    handleConfirmCancel,
    confirmPayment,
    openCancelFromPaymentSheet,
    openPickupHandoverSheet,
    confirmPickupHandover,
    openGoSendSheet,
    confirmGoSendAction,
    copyPhone,
    copyOrderNumber,
    openWhatsApp,
    openPrintSheet,
    formatDate,
    goBack,
  };
}
