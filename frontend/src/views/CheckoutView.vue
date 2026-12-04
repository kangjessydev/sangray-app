<script lang="ts">
import { evaluateStoreLiveStatus, type StoreOperationsSettings } from '@/utils/operationalStorage';

export function computeSecondsUntilOpenFromTimeWib(
  openTime: string | undefined,
  nowMs = Date.now(),
): number | null {
  if (!openTime || !/^\d{2}:\d{2}$/.test(openTime)) return null;
  const [oh, om] = openTime.split(':').map(Number);
  const openSec = oh * 3600 + om * 60;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(new Date(nowMs));
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? NaN);
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? NaN);
    const s = Number(parts.find((p) => p.type === 'second')?.value ?? NaN);
    if (!Number.isFinite(h) || !Number.isFinite(m) || !Number.isFinite(s)) return null;
    const diffSec = openSec - (h * 3600 + m * 60 + s);
    return diffSec > 0 ? diffSec : null;
  } catch {
    return null;
  }
}

export function computeSecondsUntilOpenTodayWib(
  storeOps: StoreOperationsSettings,
  nowMs = Date.now(),
): number | null {
  const live = evaluateStoreLiveStatus(storeOps, new Date(nowMs));
  if (live.isOpenNow || live.reason !== 'outside_hours') return null;
  return computeSecondsUntilOpenFromTimeWib(live.todaySchedule?.openTime, nowMs);
}
</script>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Loader2,
  ShieldAlert,
} from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import { useCartStore } from '@/stores/cart';
import { useCartUndo } from '@/composables/useCartUndo';
import { useGuestProfileStore } from '@/stores/guestProfile';
import { useToastStore } from '@/stores/toast';
import { useCheckoutDeliveryAndSlots } from '@/composables/useCheckoutDeliveryAndSlots';
import { useCheckoutPromosAndExitIntent } from '@/composables/useCheckoutPromosAndExitIntent';
import { useCheckoutSubmit } from '@/composables/useCheckoutSubmit';
import { fetchOperationalSettingsFromApi } from '@/utils/operationalStorage';
import { fetchPublicPaymentMethods, type PaymentMethodItem } from '@/utils/shippingPaymentApi';
import { V2_PROMOS_UPDATED_EVENT } from '@/utils/promoStorage';
import {
  hasDevCheckoutPreviewQuery,
  useCheckoutDevPreview,
} from '@/composables/useCheckoutDevPreview';
import AddressMapSheet from '@/components/AddressMapSheet.vue';
import CheckoutFulfillmentSection from '@/components/checkout/CheckoutFulfillmentSection.vue';
import CheckoutCartUpsellSection, {
  type CheckoutUpsellProduct,
} from '@/components/checkout/CheckoutCartUpsellSection.vue';
import CheckoutPaymentSummarySection from '@/components/checkout/CheckoutPaymentSummarySection.vue';
import CheckoutReceiverSheet from '@/components/checkout/CheckoutReceiverSheet.vue';
import CheckoutScheduleSheet from '@/components/checkout/CheckoutScheduleSheet.vue';
import CheckoutPromoSheet from '@/components/checkout/CheckoutPromoSheet.vue';
import CheckoutPaymentSheet from '@/components/checkout/CheckoutPaymentSheet.vue';
import PaymentMethodLogo from '@/components/payment/PaymentMethodLogo.vue';
import CheckoutExitIntentSheet from '@/components/checkout/CheckoutExitIntentSheet.vue';
import CheckoutStoreStatusSheet, {
  type StoreStatusSheetMode,
} from '@/components/checkout/CheckoutStoreStatusSheet.vue';
import type { CartItem } from '@/types';

const route = useRoute();
const router = useRouter();
const cartStore = useCartStore();
const { removeItemWithUndo, decrementItemWithUndo } = useCartUndo();
const guestStore = useGuestProfileStore();
const toastStore = useToastStore();

// Shared state refs across composables
const paymentMethodCode = ref<string>('');
const dynamicPaymentMethods = ref<PaymentMethodItem[]>([]);
const hasLoadedPaymentMethods = ref(false);
let paymentMethodsFetchSeq = 0;
const submitting = ref(false);
const hasSubmittedOrder = ref(false);

// Bottom sheet open flags
const isScheduleSheetOpen = ref(false);
const isReceiverSheetOpen = ref(false);
const isMapSheetOpen = ref(false);
const isPaymentSheetOpen = ref(false);
const isStoreStatusSheetOpen = ref(false);
const storeStatusSheetMode = ref<StoreStatusSheetMode>('closed_initial');
const hasShownInitialClosedSheet = ref(false);
const orderNote = ref('');

const {
  deliveryOps,
  paymentOps,
  businessProfile,
  nowTick,
  serverDeliveryQuote,
  deliveryQuoteError,
  isFetchingQuote,
  hasLoadedShippingMethods,
  isStoreOpenNow,
  localStoreLiveStatus,
  minutesUntilOpenToday,
  openTimeSummaryLabel,
  storeClosedBannerText,
  isCafeCourierActive,
  isGoSendActive,
  activeGoSendPricing,
  isPickupActive,
  isDeliveryActive,
  courierMaxDistanceKm,
  gosendMaxDistanceKm,
  orderType,
  selectedDeliveryType,
  selectDeliveryType,
  timingMode,
  selectedDateKey,
  selectedSlotId,
  deliverySlotDays,
  allowAsap,
  allowScheduled,
  pickupPrepMinutes,
  asapUnavailableReason,
  selectedServerSlot,
  scheduledSummaryLabel,
  hasValidDeliveryPin,
  distanceKmLabel,
  isInCafeCourierRange,
  isInGoSendRange,
  deliveryFee,
  cafeCourierDisplayFee,
  gosendDisplayFee,
  refreshOperationalSettings,
  isOperationalSyncKey,
  startClockTimer,
  stopClockTimer,
  clearQuoteDebounce,
  fetchDeliverySlotsFromApi,
  fetchPublicShippingMethodsFromApi,
  scheduleServerDeliveryQuote,
} = useCheckoutDeliveryAndSlots();

const {
  v2Promos,
  isEvaluatingPromos,
  isPromoSheetOpen,
  promoInput,
  appliedPromoCode,
  promoError,
  exitIntentClaimed,
  isExitIntentModalOpen,
  exitIntentRemainingSeconds,
  activeExitIntentPromo,
  activeVoucherList,
  promoEvaluation,
  voucherDiscount,
  paymentMethodDiscount,
  exitIntentDiscount,
  deliveryDiscount,
  totalDiscount,
  exitIntentPreviewAmount,
  refreshV2PromosFromApi,
  syncSelectedCheckoutVoucher,
  handlePromosUpdated,
  scheduleServerPromoEvaluation,
  clearPromoEvalDebounce,
  formatPromoBenefit,
  getPaymentPromoBadge,
  getDeliveryPromoBadge,
  applyPromo,
  removeAppliedPromo,
  formatCountdownMmSs,
  stopExitIntentTimer,
  claimExitIntentPromo,
  confirmExitCheckout,
  dismissExitIntentModal,
  bypassExitIntentOnce,
  handleBackClick,
} = useCheckoutPromosAndExitIntent({
  deliveryFee,
  orderType,
  selectedDeliveryType,
  paymentMethodCode,
  deliveryOps,
  activeGoSendPricing,
  serverDeliveryQuote,
  nowTick,
  submitting,
  hasSubmittedOrder,
});

const paymentMethodsLoadError = ref(false);

function refreshDynamicPaymentMethods() {
  if (orderType.value === 'delivery' && !selectedDeliveryType.value && !hasLoadedShippingMethods.value) {
    return;
  }
  const reqId = ++paymentMethodsFetchSeq;
  const currentOrderType = orderType.value;
  const shippingCode = currentOrderType === 'pickup' ? 'pickup' : selectedDeliveryType.value;
  paymentMethodsLoadError.value = false;
  void fetchPublicPaymentMethods({
    orderType: currentOrderType,
    ...(shippingCode ? { shippingCode } : {}),
  })
    .then((rows) => {
      if (reqId === paymentMethodsFetchSeq && Array.isArray(rows)) {
        dynamicPaymentMethods.value = rows;
        hasLoadedPaymentMethods.value = true;
      }
    })
    .catch(() => {
      if (reqId === paymentMethodsFetchSeq) {
        paymentMethodsLoadError.value = true;
      }
    });
}

watch([orderType, selectedDeliveryType, hasLoadedShippingMethods], () => {
  if (hasDevCheckoutPreviewQuery(route)) return;
  refreshDynamicPaymentMethods();
}, { immediate: true });

function openReceiverSheet() {
  isReceiverSheetOpen.value = true;
}

const {
  codCashPreset,
  codCustomAmount,
  codCashAmount,
  grandTotal,
  isCodAllowed,
  isPayOnFulfillmentSelected,
  codBlockedReason,
  paymentLabel,
  codValidationError,
  checkoutError,
  handleSubmitCheckout,
} = useCheckoutSubmit({
  paymentMethodCode,
  dynamicPaymentMethods,
  hasLoadedPaymentMethods,
  submitting,
  hasSubmittedOrder,
  paymentOps,
  isStoreOpenNow,
  storeClosedBannerText,
  orderType,
  selectedDeliveryType,
  timingMode,
  selectedSlotId,
  selectedServerSlot,
  hasValidDeliveryPin,
  serverDeliveryQuote,
  deliveryQuoteError,
  isDeliveryActive,
  isPickupActive,
  isCafeCourierActive,
  isGoSendActive,
  isInCafeCourierRange,
  isInGoSendRange,
  courierMaxDistanceKm,
  gosendMaxDistanceKm,
  deliveryFee,
  totalDiscount,
  appliedPromoCode,
  exitIntentClaimed,
  orderNote,
  isFetchingQuote,
  isEvaluatingPromos,
  onOpenReceiverSheet: openReceiverSheet,
  onOpenMapSheet: () => {
    isMapSheetOpen.value = true;
  },
  onOpenScheduleSheet: () => {
    isScheduleSheetOpen.value = true;
  },
  onOpenPaymentSheet: () => {
    isPaymentSheetOpen.value = true;
  },
});

const selectedDeliveryMethod = computed(
  () => serverDeliveryQuote.value?.availableMethods?.find((m) => m.code === selectedDeliveryType.value) ?? null,
);

const selectedDeliveryName = computed(
  () =>
    selectedDeliveryMethod.value?.name ||
    (selectedDeliveryType.value === 'gosend_estimate' ? 'Estimasi GoSend' : 'Kurir Kafe'),
);

const isSelectedDeliveryPeak = computed(() =>
  Boolean(
    selectedDeliveryMethod.value?.isPeakHour ??
      (selectedDeliveryType.value === 'gosend_estimate' && activeGoSendPricing.value.isPeak),
  ),
);

const selectedPaymentMethod = computed(
  () => dynamicPaymentMethods.value.find((m) => m.code === paymentMethodCode.value) ?? null,
);

const selectedPaymentArchetype = computed<'qr_image' | 'account_transfer' | 'pay_on_fulfillment'>(
  () =>
    selectedPaymentMethod.value?.archetype ??
    (paymentMethodCode.value === 'gopay_qris'
      ? 'qr_image'
      : paymentMethodCode.value === 'bank_transfer'
        ? 'account_transfer'
        : 'pay_on_fulfillment'),
);

const originalCheckoutTotal = computed(
  () => cartStore.subtotal + (orderType.value === 'delivery' ? deliveryFee.value : 0n),
);

const isScheduledReady = computed(
  () => timingMode.value === 'scheduled' && Boolean(selectedServerSlot.value),
);

const canCheckoutNow = computed(() => isStoreOpenNow.value || isScheduledReady.value);

const {
  devPreviewPreset,
  isDevPreview,
  previewUpsells,
  viewOrderType,
  viewSelectedDeliveryType,
  viewTimingMode,
  viewSelectedDateKey,
  viewSelectedSlotId,
  viewOrderNote,
  viewCodCashPreset,
  viewCodCustomAmount,
  viewDeliveryOps,
  viewAvailableShippingMethods,
  viewHasLoadedShippingMethods,
  viewIsFetchingQuote,
  viewIsDeliveryActive,
  viewIsPickupActive,
  viewHasBasicInfo,
  viewGuestName,
  viewGuestPhone,
  viewGuestAddress,
  viewGuestAddressNote,
  viewHasDeliveryPin,
  viewDistanceKmLabel,
  viewEstimatedDurationMinutes,
  viewQueueInfo,
  viewDeliverySlots,
  viewAllowAsap,
  viewAllowScheduled,
  viewAsapUnavailableReason,
  viewScheduledSummaryLabel,
  viewIsScheduledReady,
  viewCanCheckoutNow,
  viewItems,
  viewTotalItemsCount,
  viewSubtotal,
  viewDeliveryFee,
  viewVoucherDiscount,
  viewPaymentMethodDiscount,
  viewExitIntentDiscount,
  viewDeliveryDiscount,
  viewTotalDiscount,
  viewGrandTotal,
  viewOriginalTotal,
  viewAppliedVoucherCode,
  viewPromoError,
  viewVoucherError,
  viewActiveVoucherList,
  viewAutoPromos,
  viewAppliedPromoIds,
  viewDynamicPaymentMethods,
  viewPaymentMethodCode,
  viewSelectedPaymentMethod,
  viewPaymentLabel,
  viewSelectedPaymentArchetype,
  viewCodCashAmount,
  viewCodValidationError,
  viewIsCodAllowed,
  viewIsPayOnFulfillmentSelected,
  viewSelectedDeliveryName,
  viewMinutesUntilOpen,
  viewOpenTimeLabel,
  viewHasScheduledSlot,
  resolveDeliveryPromoBadge,
  resolvePaymentPromoBadge,
  handleSelectDeliveryType,
  handleSelectPaymentMethod,
  handleApplyPromo,
  handleRemovePromo,
  trySaveReceiver,
  tryAddressMapConfirm,
  tryUpdateAddressNote,
  tryIncrementCartItem,
  tryDecrementCartItem,
  tryRemoveCartItem,
  tryQuickUpsell,
  tryUpdateCartItemNote,
  tryStoreSheetUseScheduled,
  tryStoreSheetSwitchAsap,
} = useCheckoutDevPreview({
  route,
  cartStore,
  guestStore,
  orderType,
  selectedDeliveryType,
  selectDeliveryType,
  timingMode,
  selectedDateKey,
  selectedSlotId,
  orderNote,
  codCashPreset,
  codCustomAmount,
  deliveryOps,
  serverDeliveryQuote,
  hasLoadedShippingMethods,
  isFetchingQuote,
  isDeliveryActive,
  isPickupActive,
  hasValidDeliveryPin,
  distanceKmLabel,
  deliverySlotDays,
  allowAsap,
  allowScheduled,
  asapUnavailableReason,
  scheduledSummaryLabel,
  isScheduledReady,
  canCheckoutNow,
  deliveryFee,
  voucherDiscount,
  paymentMethodDiscount,
  exitIntentDiscount,
  deliveryDiscount,
  totalDiscount,
  grandTotal,
  originalCheckoutTotal,
  promoEvaluation,
  promoError,
  activeVoucherList,
  v2Promos,
  dynamicPaymentMethods,
  paymentMethodCode,
  paymentLabel,
  selectedPaymentArchetype,
  codCashAmount,
  codValidationError,
  isCodAllowed,
  isPayOnFulfillmentSelected,
  selectedDeliveryName,
  minutesUntilOpenToday,
  openTimeSummaryLabel,
  selectedServerSlot,
  isPromoSheetOpen,
  isStoreStatusSheetOpen,
  storeStatusSheetMode,
  getDeliveryPromoBadge,
  getPaymentPromoBadge,
  applyPromo,
  removeAppliedPromo,
});

const closedCountdownSeconds = ref<number | null>(null);
let closedCountdownTimer: ReturnType<typeof setInterval> | null = null;

function stopClosedCountdown() {
  if (closedCountdownTimer !== null) {
    clearInterval(closedCountdownTimer);
    closedCountdownTimer = null;
  }
}

function formatClosedCountdown(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

watch(
  () =>
    [
      viewCanCheckoutNow.value,
      viewAllowScheduled.value,
      localStoreLiveStatus.value.reason,
      localStoreLiveStatus.value.todaySchedule?.openTime ?? null,
    ] as const,
  ([canNow, allowSched, reason, openTime]) => {
    stopClosedCountdown();
    if (canNow || allowSched || reason !== 'outside_hours' || !openTime) {
      closedCountdownSeconds.value = null;
      return;
    }
    const initialSec = computeSecondsUntilOpenFromTimeWib(openTime, Date.now());
    if (initialSec === null || initialSec <= 0 || initialSec > 3600) {
      closedCountdownSeconds.value = null;
      return;
    }
    const targetOpenMs = Date.now() + initialSec * 1000;
    closedCountdownSeconds.value = initialSec;
    closedCountdownTimer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((targetOpenMs - Date.now()) / 1000));
      if (remaining <= 0) {
        closedCountdownSeconds.value = 0;
        stopClosedCountdown();
        void Promise.all([
          fetchOperationalSettingsFromApi(),
          fetchDeliverySlotsFromApi(),
        ]).then(() => {
          refreshAllCheckoutSettings();
          scheduleServerDeliveryQuote(true);
        });
        return;
      }
      closedCountdownSeconds.value = remaining;
    }, 1000);
  },
  { immediate: true },
);

const ctaLabel = computed(() => {
  if (!viewCanCheckoutNow.value) {
    if (viewAllowScheduled.value) return 'Pilih Jadwal Pesan';
    if (closedCountdownSeconds.value !== null && closedCountdownSeconds.value > 0) {
      return `Kafe buka dalam ${formatClosedCountdown(closedCountdownSeconds.value)}`;
    }
    return 'Kafe Tutup';
  }
  if (submitting.value) return 'Memproses...';
  if (viewIsScheduledReady.value) {
    return viewOrderType.value === 'pickup' ? 'Jadwalkan Ambil Sendiri' : 'Jadwalkan Pesan Antar';
  }
  return viewOrderType.value === 'pickup' ? 'Pesan Ambil Sendiri' : 'Pesan Antar Sekarang';
});

function refreshAllCheckoutSettings() {
  refreshOperationalSettings();
  syncSelectedCheckoutVoucher();
}

function handleStorageSync(event: StorageEvent) {
  if (isOperationalSyncKey(event.key)) {
    refreshAllCheckoutSettings();
  }
}

onMounted(() => {
  window.scrollTo({ top: 0, behavior: 'instant' });
  if (isDevPreview.value) {
    return;
  }
  if (!submitting.value && !hasSubmittedOrder.value && cartStore.items.length === 0) {
    router.replace('/menu');
    return;
  }
  refreshAllCheckoutSettings();
  void Promise.all([
    fetchOperationalSettingsFromApi(),
    refreshV2PromosFromApi(),
    fetchDeliverySlotsFromApi(),
    fetchPublicShippingMethodsFromApi(),
  ]).then(() => {
    refreshAllCheckoutSettings();
    scheduleServerDeliveryQuote(true);
    scheduleServerPromoEvaluation(true);
    if (!isStoreOpenNow.value && !hasShownInitialClosedSheet.value && !hasOtherModalOpen()) {
      hasShownInitialClosedSheet.value = true;
      storeStatusSheetMode.value = 'closed_initial';
      isStoreStatusSheetOpen.value = true;
    }
  });
  startClockTimer();
  window.addEventListener('focus', refreshAllCheckoutSettings);
  window.addEventListener('storage', handleStorageSync);
  window.addEventListener(V2_PROMOS_UPDATED_EVENT, handlePromosUpdated);
});

onUnmounted(() => {
  stopClosedCountdown();
  stopClockTimer();
  clearPromoEvalDebounce();
  clearQuoteDebounce();
  window.removeEventListener('focus', refreshAllCheckoutSettings);
  window.removeEventListener('storage', handleStorageSync);
  window.removeEventListener(V2_PROMOS_UPDATED_EVENT, handlePromosUpdated);
  stopExitIntentTimer();
});

watch(
  () => cartStore.items.length,
  (newLength) => {
    if (isDevPreview.value) return;
    if (newLength === 0 && !submitting.value && !hasSubmittedOrder.value) {
      router.replace('/menu');
    }
  },
);

function handleSaveReceiver(payload: {
  name: string;
  phone: string;
  address: string;
  addressNote: string;
}) {
  if (trySaveReceiver(payload)) return;
  guestStore.updateProfile({
    name: payload.name,
    phone: payload.phone,
    address: payload.address,
    addressNote: payload.addressNote,
  });
}

function handleAddressMapConfirm(payload: { address: string; latitude: number; longitude: number }) {
  if (tryAddressMapConfirm(payload)) return;
  guestStore.updateProfile({
    address: payload.address,
    latitude: payload.latitude,
    longitude: payload.longitude,
  });
}

function handleUpdateAddressNote(note: string) {
  if (tryUpdateAddressNote(note)) return;
  guestStore.updateProfile({ addressNote: note });
}

function handleIncrementCartItem(cartItemId: string) {
  if (tryIncrementCartItem(cartItemId)) return;
  const res = cartStore.updateQuantity(cartItemId, 1);
  if (res.clamped && res.reason === 'max_quantity') {
    toastStore.error('Batas kuantitas tercapai', 'Maksimal 50 item per baris pesanan.');
  }
}

function handleDecrementCartItem(item: CartItem) {
  if (tryDecrementCartItem(item)) return;
  decrementItemWithUndo(item);
}

function handleRemoveCartItem(item: CartItem) {
  if (tryRemoveCartItem(item)) return;
  removeItemWithUndo(item);
}

function handleQuickUpsell(item: CheckoutUpsellProduct) {
  if (tryQuickUpsell(item)) return;
  if (item.hasOptions) {
    bypassExitIntentOnce();
    router.push(`/menu/${item.slug}`);
    return;
  }
  const basePrice = BigInt(Math.max(0, Math.round(Number(item.price) || 0)));
  const variantAdjustment = BigInt(Math.round(Number(item.defaultVariantAdjustment) || 0));
  const nextCartItem = {
    cartItemId: `${item.id}-${Date.now()}`,
    productId: item.id,
    productSlug: item.slug,
    productName: item.name,
    basePrice,
    variantId: item.defaultVariantId,
    variantName: item.defaultVariantName,
    variantAdjustment,
    unitPrice: basePrice + variantAdjustment,
    quantity: 1,
    selectedAddons: [],
    isPreorder: item.isPreorder,
    poBatchId: item.poBatchId ?? null,
  };
  const eligibility = cartStore.canAddItem(nextCartItem);
  if (!eligibility.allowed) {
    toastStore.error('Keranjang tidak bisa dicampur', 'Menu berbeda batch Pre-Order atau reguler.');
    return;
  }
  const res = cartStore.addItem(nextCartItem);
  if (!res.ok && res.reason === 'max_items') {
    toastStore.error('Keranjang penuh', 'Maksimal 50 jenis item per pesanan.');
  } else if (res.clamped && res.reason === 'max_quantity') {
    toastStore.error('Batas kuantitas tercapai', 'Maksimal 50 item per baris pesanan.');
  }
}

function handleAddMenuClick() {
  if (isDevPreview.value) {
    router.push('/dev/preview');
    return;
  }
  bypassExitIntentOnce();
  router.push('/menu');
}

function handleEditCartItem(item: CartItem) {
  if (isDevPreview.value) {
    toastStore.success('Mode Preview DEV', 'Edit racikan menu tersedia di alur Checkout asli.');
    return;
  }
  bypassExitIntentOnce();
  router.push({
    path: `/menu/${item.productSlug || item.productId}`,
    query: { editCartItemId: item.cartItemId },
  });
}

function hasOtherModalOpen(): boolean {
  return (
    submitting.value ||
    isScheduleSheetOpen.value ||
    isReceiverSheetOpen.value ||
    isMapSheetOpen.value ||
    isPaymentSheetOpen.value ||
    isPromoSheetOpen.value ||
    isExitIntentModalOpen.value
  );
}

watch(isStoreOpenNow, (nextOpen, prevOpen) => {
  if (!hasLoadedShippingMethods.value || hasOtherModalOpen()) return;
  if (prevOpen === false && nextOpen === true) {
    storeStatusSheetMode.value = 'just_opened';
    isStoreStatusSheetOpen.value = true;
  } else if (prevOpen === true && nextOpen === false && timingMode.value === 'asap') {
    if (allowScheduled.value && selectedServerSlot.value) {
      timingMode.value = 'scheduled';
    }
    storeStatusSheetMode.value = 'just_closed';
    isStoreStatusSheetOpen.value = true;
  }
});

function handleStoreSheetUseScheduled() {
  if (tryStoreSheetUseScheduled()) return;
  if (selectedServerSlot.value) {
    timingMode.value = 'scheduled';
  }
  isStoreStatusSheetOpen.value = false;
  scheduleServerDeliveryQuote(true);
}

function handleStoreSheetChooseOtherSlot() {
  isStoreStatusSheetOpen.value = false;
  isScheduleSheetOpen.value = true;
}

function handleStoreSheetSwitchAsap() {
  if (tryStoreSheetSwitchAsap()) return;
  timingMode.value = 'asap';
  isStoreStatusSheetOpen.value = false;
  scheduleServerDeliveryQuote(true);
}

function handleStoreSheetBackToMenu() {
  isStoreStatusSheetOpen.value = false;
  if (isDevPreview.value) {
    router.push('/dev/preview');
    return;
  }
  bypassExitIntentOnce();
  router.push('/menu');
}

function handlePrimaryCtaClick() {
  if (!viewCanCheckoutNow.value && viewAllowScheduled.value) {
    isScheduleSheetOpen.value = true;
    return;
  }
  if (isDevPreview.value) {
    toastStore.success(
      'Simulasi Checkout DEV',
      'Di mode nyata, pesanan dibuat dan diarahkan ke halaman Pembayaran.',
    );
    return;
  }
  void handleSubmitCheckout();
}

function handleHeaderBackClick() {
  if (isDevPreview.value) {
    router.push('/dev/preview');
    return;
  }
  handleBackClick();
}

function handleUpdateCartItemNote(payload: { cartItemId: string; note: string }) {
  if (tryUpdateCartItemNote(payload)) return;
  cartStore.updateItem(payload.cartItemId, { note: payload.note || undefined });
}
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 pb-40 max-w-md mx-auto relative">
    <!-- 1. HEADER STICKY (Opsi 1A: Tanpa Sticky Ribbon Hemat di Atas) -->
    <div class="sticky top-0 z-40">
      <header
        class="px-4 py-2.5 bg-[#F3F7F4]/95 backdrop-blur-md border-b border-[#DFE7E1] flex items-center justify-between gap-3"
      >
        <button
          type="button"
          @click="handleHeaderBackClick"
          class="relative h-9 px-3 rounded-full bg-white border border-gray-200/90 text-xs font-bold text-gray-700 flex items-center gap-1.5 hover:bg-gray-50 active:scale-95 transition-[background-color,transform] duration-150 cursor-pointer shadow-2xs shrink-0 after:content-[''] after:absolute after:-inset-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" />
          <span>Kembali</span>
        </button>

        <div class="text-center min-w-0">
          <h1 class="text-sm font-black tracking-tight text-gray-900 truncate">Checkout</h1>
          <p class="text-[11px] font-semibold text-gray-500 truncate">{{ businessProfile.branchName || 'Outlet Soreang' }}</p>
        </div>

        <div class="w-[82px] shrink-0" aria-hidden="true" />
      </header>
    </div>

    <main class="px-4 pt-3.5 space-y-3.5">
      <!-- Banner DEV UI Preview -->
      <div
        v-if="devPreviewPreset"
        class="rounded-2xl bg-[#EAF1EC] border border-[#D5E3D8] px-3.5 py-2.5 flex items-center justify-between gap-2.5"
      >
        <div class="flex items-center gap-2 min-w-0">
          <ShieldAlert class="h-4 w-4 text-[#0F3822] shrink-0" aria-hidden="true" />
          <p class="text-[11px] font-bold text-[#0F3822] truncate">
            DEV Preview: {{ devPreviewPreset.title }}
          </p>
        </div>
        <RouterLink
          to="/dev/preview"
          class="min-h-[36px] px-3 rounded-full bg-white border border-[#D5E3D8] text-[11px] font-bold text-[#0F3822] inline-flex items-center shrink-0 hover:bg-[#F7FAF8]"
        >
          Hub DEV
        </RouterLink>
      </div>

      <!-- Feedback Validasi / Error Submit -->
      <div
        v-if="checkoutError"
        role="alert"
        class="rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 flex items-start gap-2 text-xs font-semibold text-red-700"
      >
        <AlertCircle class="h-4 w-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{{ checkoutError }}</span>
      </div>

      <!-- 2 & 3. FULFILLMENT, PENERIMA, ALAMAT, LAYANAN ANTAR, & WAKTU PEMENUHAN -->
      <CheckoutFulfillmentSection
        v-model:order-type="viewOrderType"
        :selected-delivery-type="viewSelectedDeliveryType"
        @update:selected-delivery-type="handleSelectDeliveryType"
        :available-shipping-methods="viewAvailableShippingMethods"
        :has-loaded-shipping-methods="viewHasLoadedShippingMethods"
        :is-fetching-quote="viewIsFetchingQuote"
        :is-delivery-active="viewIsDeliveryActive"
        :is-pickup-active="viewIsPickupActive"
        :is-cafe-courier-active="isCafeCourierActive"
        :is-go-send-active="isGoSendActive"
        :is-in-cafe-courier-range="isInCafeCourierRange"
        :is-in-go-send-range="isInGoSendRange"
        :courier-max-distance-km="courierMaxDistanceKm"
        :gosend-max-distance-km="gosendMaxDistanceKm"
        :distance-km-label="viewDistanceKmLabel"
        :has-delivery-pin="viewHasDeliveryPin"
        :delivery-ops="viewDeliveryOps"
        :active-go-send-pricing="activeGoSendPricing"
        :cafe-courier-display-fee="cafeCourierDisplayFee"
        :gosend-display-fee="gosendDisplayFee"
        :cafe-courier-promo-badge="resolveDeliveryPromoBadge('cafe_courier')"
        :go-send-promo-badge="resolveDeliveryPromoBadge('gosend_estimate')"
        :get-delivery-promo-badge="resolveDeliveryPromoBadge"
        :estimated-duration-minutes="viewEstimatedDurationMinutes"
        :queue-info="viewQueueInfo"
        :has-basic-info="viewHasBasicInfo"
        :guest-name="viewGuestName"
        :guest-phone="viewGuestPhone"
        :guest-address="viewGuestAddress"
        :guest-address-note="viewGuestAddressNote"
        :timing-mode="viewTimingMode"
        :scheduled-summary-label="viewScheduledSummaryLabel"
        :pickup-prep-minutes="pickupPrepMinutes"
        :outlet-branch-name="businessProfile.branchName"
        :outlet-address="businessProfile.outletAddress"
        @open-receiver="openReceiverSheet"
        @open-map="isMapSheetOpen = true"
        @open-schedule="isScheduleSheetOpen = true"
        @update:guest-address-note="handleUpdateAddressNote"
      />

      <!-- 4 & 5. RINGKASAN PESANAN & SMART CROSS-SELL UPSELL -->
      <CheckoutCartUpsellSection
        :items="viewItems"
        :total-items-count="viewTotalItemsCount"
        :preview-upsells="previewUpsells"
        v-model:order-note="viewOrderNote"
        @add-menu="handleAddMenuClick"
        @edit-item="handleEditCartItem"
        @update-item-note="handleUpdateCartItemNote"
        @remove-item="handleRemoveCartItem"
        @decrement-item="handleDecrementCartItem"
        @increment-item="handleIncrementCartItem"
        @quick-upsell="handleQuickUpsell"
      />

      <!-- 6 & 7. PROMO, COD PECAHAN, & RINCIAN PEMBAYARAN -->
      <CheckoutPaymentSummarySection
        :order-type="viewOrderType"
        :selected-delivery-type="viewSelectedDeliveryType"
        :selected-delivery-name="viewSelectedDeliveryName"
        :is-go-send-peak="isSelectedDeliveryPeak"
        :total-items-count="viewTotalItemsCount"
        :subtotal="viewSubtotal"
        :delivery-fee="viewDeliveryFee"
        :grand-total="viewGrandTotal"
        :applied-voucher-code="viewAppliedVoucherCode"
        :voucher-error="viewVoucherError"
        :voucher-discount="viewVoucherDiscount"
        :payment-method-discount="viewPaymentMethodDiscount"
        :exit-intent-discount="viewExitIntentDiscount"
        :delivery-discount="viewDeliveryDiscount"
        :total-discount="viewTotalDiscount"
        :exit-intent-claimed="isDevPreview ? false : exitIntentClaimed"
        :exit-intent-remaining-seconds="isDevPreview ? 0 : exitIntentRemainingSeconds"
        :formatted-exit-countdown="formatCountdownMmSs(exitIntentRemainingSeconds)"
        :payment-method-code="viewPaymentMethodCode"
        :is-cod-allowed="viewIsCodAllowed"
        :is-pay-on-fulfillment-selected="viewIsPayOnFulfillmentSelected"
        v-model:cod-cash-preset="viewCodCashPreset"
        v-model:cod-custom-amount="viewCodCustomAmount"
        :cod-cash-amount="viewCodCashAmount"
        :cod-validation-error="viewCodValidationError"
        :active-voucher-list="viewActiveVoucherList"
        :format-promo-benefit="formatPromoBenefit"
        @open-promo="isPromoSheetOpen = true"
        @apply-promo="handleApplyPromo"
        @remove-promo="handleRemovePromo"
      />
    </main>

    <!-- 8. STICKY BOTTOM BAR 2-BARIS (Opsi 1A: Hemat di Titik Keputusan + Signifier Ganti) -->
    <div class="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-gray-200/80 px-4 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] max-w-md mx-auto shadow-[0_-6px_24px_rgba(15,56,34,0.08)] space-y-2.5">
      <button
        type="button"
        @click="isPaymentSheetOpen = true"
        aria-label="Ganti metode pembayaran"
        class="w-full min-h-[44px] flex items-center justify-between gap-3 text-left rounded-2xl py-0.5 active:opacity-80 transition-opacity cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <PaymentMethodLogo
            :logo-url="viewSelectedPaymentMethod?.config?.logoUrl"
            :archetype="viewSelectedPaymentArchetype"
            :alt="viewPaymentLabel"
            size="sm"
          />

          <div class="min-w-0">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="text-[11px] font-semibold text-gray-500 truncate">{{ viewPaymentLabel }}</span>
              <span
                v-if="viewTotalDiscount > 0n"
                class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[10px] font-bold tabular-nums shrink-0"
              >
                Hemat {{ formatRupiah(viewTotalDiscount) }}
              </span>
            </div>
            <div class="flex items-baseline gap-1.5 tabular-nums">
              <span class="text-base font-black text-gray-900">{{ formatRupiah(viewGrandTotal) }}</span>
              <span
                v-if="viewTotalDiscount > 0n"
                class="text-xs font-semibold text-gray-400 line-through"
              >
                {{ formatRupiah(viewOriginalTotal) }}
              </span>
            </div>
          </div>
        </div>

        <span
          class="inline-flex items-center gap-0.5 text-xs font-bold text-[#0F3822] shrink-0"
          aria-hidden="true"
        >
          <span>Ganti</span>
          <ChevronRight class="h-4 w-4" />
        </span>
      </button>

      <button
        type="button"
        :disabled="
          submitting ||
          (!viewCanCheckoutNow && !viewAllowScheduled) ||
          (!isDevPreview && (
            viewIsFetchingQuote ||
            isEvaluatingPromos ||
            (viewCanCheckoutNow && viewOrderType === 'delivery' && serverDeliveryQuote && !serverDeliveryQuote.hasAvailableDelivery) ||
            (viewHasLoadedShippingMethods && !viewIsDeliveryActive && !viewIsPickupActive) ||
            (hasLoadedPaymentMethods && viewDynamicPaymentMethods.length === 0)
          ))
        "
        @click="handlePrimaryCtaClick"
        class="w-full h-12 rounded-full bg-[#0F3822] text-white text-sm font-extrabold flex items-center justify-center gap-2 hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer shadow-md disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
      >
        <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" aria-hidden="true" />
        <span>{{ ctaLabel }}</span>
        <ArrowRight v-if="!submitting && (viewCanCheckoutNow || viewAllowScheduled)" class="h-4 w-4" aria-hidden="true" />
      </button>
    </div>

    <!-- BOTTOM SHEET: DATA PENERIMA & ALAMAT -->
    <CheckoutReceiverSheet
      v-model:open="isReceiverSheetOpen"
      :order-type="viewOrderType"
      :initial-name="viewGuestName"
      :initial-phone="viewGuestPhone"
      :initial-address="viewGuestAddress"
      :initial-address-note="viewGuestAddressNote"
      @save="handleSaveReceiver"
    />

    <!-- BOTTOM SHEET: JADWAL PEMENUHAN -->
    <CheckoutScheduleSheet
      v-model:open="isScheduleSheetOpen"
      v-model:timing-mode="viewTimingMode"
      v-model:selected-date-key="viewSelectedDateKey"
      v-model:selected-slot-id="viewSelectedSlotId"
      :allow-asap="viewAllowAsap"
      :allow-scheduled="viewAllowScheduled"
      :asap-unavailable-reason="viewAsapUnavailableReason"
      :delivery-days="viewDeliverySlots"
    />

    <!-- BOTTOM SHEET: KUPON PROMO -->
    <CheckoutPromoSheet
      v-model:open="isPromoSheetOpen"
      v-model:promo-input="promoInput"
      :applied-promo-code="viewAppliedVoucherCode"
      :promo-error="viewPromoError"
      :voucher-error="viewVoucherError"
      :active-voucher-list="viewActiveVoucherList"
      :auto-promos="viewAutoPromos"
      :applied-promo-ids="viewAppliedPromoIds"
      :order-type="viewOrderType"
      :selected-delivery-type="viewSelectedDeliveryType"
      :payment-method-code="viewPaymentMethodCode"
      :subtotal="viewSubtotal"
      :format-promo-benefit="formatPromoBenefit"
      @apply="handleApplyPromo"
      @remove="handleRemovePromo"
    />

    <!-- BOTTOM SHEET: METODE PEMBAYARAN -->
    <CheckoutPaymentSheet
      v-model:open="isPaymentSheetOpen"
      :payment-method-code="viewPaymentMethodCode"
      :dynamic-payment-methods="viewDynamicPaymentMethods"
      :grand-total="viewGrandTotal"
      :qris-enabled="paymentOps.qrisEnabled"
      :bank-transfer-enabled="paymentOps.bankTransferEnabled"
      :cod-enabled="paymentOps.codEnabled"
      :is-cod-allowed="viewIsCodAllowed"
      :cod-blocked-reason="codBlockedReason"
      :qris-promo-badge="resolvePaymentPromoBadge('gopay_qris')"
      :bank-promo-badge="resolvePaymentPromoBadge('bank_transfer')"
      :cash-promo-badge="resolvePaymentPromoBadge('cash')"
      :get-promo-badge="resolvePaymentPromoBadge"
      :load-error="paymentMethodsLoadError"
      @select="handleSelectPaymentMethod"
      @retry="refreshDynamicPaymentMethods"
    />

    <!-- BOTTOM SHEET: PIN PETA ALAMAT -->
    <AddressMapSheet
      v-model:open="isMapSheetOpen"
      :initial-lat="guestStore.profile.latitude"
      :initial-lng="guestStore.profile.longitude"
      :initial-address="viewGuestAddress"
      :courier-max-distance-m="serverDeliveryQuote?.courierMaxDistanceM ?? Math.round(courierMaxDistanceKm * 1000)"
      @confirm="handleAddressMapConfirm"
    />

    <!-- BOTTOM SHEET: STATUS BUKA / TUTUP TOKO -->
    <CheckoutStoreStatusSheet
      v-model:open="isStoreStatusSheetOpen"
      :mode="storeStatusSheetMode"
      :minutes-until-open="viewMinutesUntilOpen"
      :open-time-label="viewOpenTimeLabel"
      :scheduled-slot-label="viewScheduledSummaryLabel.replace(/^Jadwal:\s*/i, '')"
      :has-scheduled-slot="viewHasScheduledSlot"
      :order-type="viewOrderType"
      @use-scheduled="handleStoreSheetUseScheduled"
      @choose-other-slot="handleStoreSheetChooseOtherSlot"
      @switch-asap="handleStoreSheetSwitchAsap"
      @back-to-menu="handleStoreSheetBackToMenu"
    />

    <!-- BOTTOM SHEET: EXIT-INTENT COUNTDOWN -->
    <CheckoutExitIntentSheet
      :open="isExitIntentModalOpen"
      :promo="activeExitIntentPromo"
      :preview-amount="exitIntentPreviewAmount"
      :formatted-countdown="formatCountdownMmSs(exitIntentRemainingSeconds)"
      :formatted-benefit="activeExitIntentPromo ? formatPromoBenefit(activeExitIntentPromo) : ''"
      @dismiss="dismissExitIntentModal"
      @claim="claimExitIntentPromo"
      @confirm-exit="confirmExitCheckout"
    />
  </div>
</template>
