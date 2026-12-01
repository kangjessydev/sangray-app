import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import type { RouteLocationNormalizedLoaded } from 'vue-router';
import type { CartItem } from '@/types';
import type { useCartStore } from '@/stores/cart';
import type { useGuestProfileStore } from '@/stores/guestProfile';
import type { DeliveryOperationsSettings } from '@/utils/operationalStorage';
import type { PaymentMethodItem } from '@/utils/shippingPaymentApi';
import {
  isPromoCurrentlyUsable,
  type EvaluateCheckoutPromosResult,
  type V2PromoRule,
} from '@/utils/promoStorage';
import type { ServerDeliveryQuote } from '@/composables/useCheckoutDeliveryAndSlots';
import type { CheckoutUpsellProduct } from '@/components/checkout/CheckoutCartUpsellSection.vue';
import type {
  ServerDeliverySlotDay,
  ServerDeliverySlotItem,
} from '@/components/checkout/CheckoutScheduleSheet.vue';
import type { StoreStatusSheetMode } from '@/components/checkout/CheckoutStoreStatusSheet.vue';
import {
  DEV_CHECKOUT_DELIVERY_OPS,
  DEV_CHECKOUT_SLOTS,
  DEV_CHECKOUT_UPSELLS,
  computeDevCheckoutPricing,
  createDevCheckoutMutableState,
  getDevCheckoutPreset,
  type DevCheckoutMutableState,
} from '@/utils/devCheckoutFixtures';

export function hasDevCheckoutPreviewQuery(route: RouteLocationNormalizedLoaded): boolean {
  if (!import.meta.env.DEV) return false;
  const raw = Array.isArray(route.query.devPreview)
    ? route.query.devPreview[0]
    : route.query.devPreview;
  return typeof raw === 'string' && Boolean(getDevCheckoutPreset(raw));
}

export interface UseCheckoutDevPreviewOptions {
  route: RouteLocationNormalizedLoaded;
  cartStore: ReturnType<typeof useCartStore>;
  guestStore: ReturnType<typeof useGuestProfileStore>;
  orderType: Ref<'delivery' | 'pickup'>;
  selectedDeliveryType: Ref<string>;
  selectDeliveryType: (code: string) => void;
  timingMode: Ref<'asap' | 'scheduled'>;
  selectedDateKey: Ref<string>;
  selectedSlotId: Ref<string>;
  orderNote: Ref<string>;
  codCashPreset: Ref<'exact' | '50000' | '100000' | 'custom'>;
  codCustomAmount: Ref<string>;
  deliveryOps: Ref<DeliveryOperationsSettings>;
  serverDeliveryQuote: Ref<ServerDeliveryQuote | null>;
  hasLoadedShippingMethods: Ref<boolean>;
  isFetchingQuote: Ref<boolean>;
  isDeliveryActive: ComputedRef<boolean>;
  isPickupActive: ComputedRef<boolean>;
  hasValidDeliveryPin: ComputedRef<boolean>;
  distanceKmLabel: ComputedRef<string | null>;
  deliverySlotDays: Ref<ServerDeliverySlotDay[]>;
  allowAsap: ComputedRef<boolean>;
  allowScheduled: ComputedRef<boolean>;
  asapUnavailableReason: ComputedRef<string | null>;
  scheduledSummaryLabel: ComputedRef<string>;
  isScheduledReady: ComputedRef<boolean>;
  canCheckoutNow: ComputedRef<boolean>;
  deliveryFee: ComputedRef<bigint>;
  voucherDiscount: ComputedRef<bigint>;
  paymentMethodDiscount: ComputedRef<bigint>;
  exitIntentDiscount: ComputedRef<bigint>;
  deliveryDiscount: ComputedRef<bigint>;
  totalDiscount: ComputedRef<bigint>;
  grandTotal: ComputedRef<bigint>;
  originalCheckoutTotal: ComputedRef<bigint>;
  promoEvaluation: ComputedRef<EvaluateCheckoutPromosResult>;
  promoError: Ref<string | null>;
  activeVoucherList: ComputedRef<V2PromoRule[]>;
  v2Promos?: Ref<V2PromoRule[]>;
  dynamicPaymentMethods: Ref<PaymentMethodItem[]>;
  paymentMethodCode: Ref<string>;
  paymentLabel: ComputedRef<string>;
  selectedPaymentArchetype: ComputedRef<'qr_image' | 'account_transfer' | 'pay_on_fulfillment'>;
  codCashAmount: ComputedRef<number | null>;
  codValidationError: ComputedRef<string | null>;
  isCodAllowed: ComputedRef<boolean>;
  isPayOnFulfillmentSelected: ComputedRef<boolean>;
  selectedDeliveryName: ComputedRef<string>;
  minutesUntilOpenToday: ComputedRef<number | null>;
  openTimeSummaryLabel: ComputedRef<string>;
  selectedServerSlot: ComputedRef<ServerDeliverySlotItem | null>;
  isPromoSheetOpen: Ref<boolean>;
  isStoreStatusSheetOpen: Ref<boolean>;
  storeStatusSheetMode: Ref<StoreStatusSheetMode>;
  getDeliveryPromoBadge: (code: string) => string | null;
  getPaymentPromoBadge: (code: string) => string | null;
  applyPromo: (code: string) => void;
  removeAppliedPromo: () => void;
}

/**
 * Isolates DEV UI Preview state & view-model bridges from `CheckoutView.vue`.
 */
export function useCheckoutDevPreview(options: UseCheckoutDevPreviewOptions) {
  const devPreviewPreset = computed(() => {
    if (!import.meta.env.DEV) return null;
    const raw = Array.isArray(options.route.query.devPreview)
      ? options.route.query.devPreview[0]
      : options.route.query.devPreview;
    return typeof raw === 'string' ? getDevCheckoutPreset(raw) : null;
  });

  const isDevPreview = computed(() => Boolean(devPreviewPreset.value));
  const devState = ref<DevCheckoutMutableState | null>(null);

  watch(
    devPreviewPreset,
    (preset) => {
      devState.value = preset ? createDevCheckoutMutableState(preset) : null;
      if (preset?.openStoreStatusSheet) {
        options.storeStatusSheetMode.value = preset.storeStatusSheetMode;
        options.isStoreStatusSheetOpen.value = true;
      } else {
        options.isStoreStatusSheetOpen.value = false;
      }
    },
    { immediate: true },
  );

  const devPricing = computed(() =>
    devState.value ? computeDevCheckoutPricing(devState.value) : null,
  );

  const viewOrderType = computed<'delivery' | 'pickup'>({
    get: () => (devState.value ? devState.value.orderType : options.orderType.value),
    set: (val) => {
      if (devState.value) {
        devState.value.orderType = val;
        if (val === 'pickup') {
          devState.value.paymentMethodCode =
            devState.value.preset.paymentMethods.find((m) => m.code === 'cash_pickup')?.code ??
            'gopay_qris';
        }
        return;
      }
      options.orderType.value = val;
    },
  });

  const viewSelectedDeliveryType = computed(() =>
    devState.value ? devState.value.selectedDeliveryType : options.selectedDeliveryType.value,
  );

  function handleSelectDeliveryType(code: string) {
    if (devState.value) {
      devState.value.selectedDeliveryType = code;
      return;
    }
    options.selectDeliveryType(code);
  }

  const viewTimingMode = computed<'asap' | 'scheduled'>({
    get: () => (devState.value ? devState.value.timingMode : options.timingMode.value),
    set: (val) => {
      if (devState.value) {
        devState.value.timingMode = val;
        return;
      }
      options.timingMode.value = val;
    },
  });

  const viewSelectedDateKey = computed({
    get: () => (devState.value ? devState.value.selectedDateKey : options.selectedDateKey.value),
    set: (val: string) => {
      if (devState.value) {
        devState.value.selectedDateKey = val;
        return;
      }
      options.selectedDateKey.value = val;
    },
  });

  const viewSelectedSlotId = computed({
    get: () => (devState.value ? devState.value.selectedSlotId : options.selectedSlotId.value),
    set: (val: string) => {
      if (devState.value) {
        devState.value.selectedSlotId = val;
        return;
      }
      options.selectedSlotId.value = val;
    },
  });

  const viewOrderNote = computed({
    get: () => (devState.value ? devState.value.orderNote : options.orderNote.value),
    set: (val: string) => {
      if (devState.value) {
        devState.value.orderNote = val;
        return;
      }
      options.orderNote.value = val;
    },
  });

  const viewCodCashPreset = computed({
    get: () => (devState.value ? devState.value.codCashPreset : options.codCashPreset.value),
    set: (val: 'exact' | '50000' | '100000' | 'custom') => {
      if (devState.value) {
        devState.value.codCashPreset = val;
        return;
      }
      options.codCashPreset.value = val;
    },
  });

  const viewCodCustomAmount = computed({
    get: () => (devState.value ? devState.value.codCustomAmount : options.codCustomAmount.value),
    set: (val: string) => {
      if (devState.value) {
        devState.value.codCustomAmount = val;
        return;
      }
      options.codCustomAmount.value = val;
    },
  });

  const viewDeliveryOps = computed(() =>
    devState.value ? DEV_CHECKOUT_DELIVERY_OPS : options.deliveryOps.value,
  );
  const viewAvailableShippingMethods = computed(() =>
    devState.value
      ? devState.value.preset.availableShippingMethods
      : options.serverDeliveryQuote.value?.availableMethods,
  );
  const viewHasLoadedShippingMethods = computed(() =>
    devState.value ? true : options.hasLoadedShippingMethods.value,
  );
  const viewIsFetchingQuote = computed(() =>
    devState.value ? false : options.isFetchingQuote.value,
  );
  const viewIsDeliveryActive = computed(() =>
    devState.value ? true : options.isDeliveryActive.value,
  );
  const viewIsPickupActive = computed(() =>
    devState.value ? true : options.isPickupActive.value,
  );
  const viewHasBasicInfo = computed(() =>
    devState.value ? devState.value.hasBasicInfo : options.guestStore.hasBasicInfo,
  );
  const viewGuestName = computed(() =>
    devState.value ? devState.value.guestName : options.guestStore.profile.name,
  );
  const viewGuestPhone = computed(() =>
    devState.value ? devState.value.guestPhone : options.guestStore.profile.phone,
  );
  const viewGuestAddress = computed(() =>
    devState.value ? devState.value.guestAddress : options.guestStore.profile.address,
  );
  const viewGuestAddressNote = computed(() =>
    devState.value ? devState.value.guestAddressNote : options.guestStore.profile.addressNote,
  );
  const viewHasDeliveryPin = computed(() =>
    devState.value ? devState.value.hasDeliveryPin : options.hasValidDeliveryPin.value,
  );
  const viewDistanceKmLabel = computed(() =>
    devState.value ? devState.value.distanceKmLabel : options.distanceKmLabel.value,
  );
  const viewEstimatedDurationMinutes = computed(() =>
    devState.value
      ? devState.value.preset.estimatedDurationMinutes
      : options.serverDeliveryQuote.value?.estimatedDurationMinutes,
  );
  const viewQueueInfo = computed(() =>
    devState.value
      ? devState.value.preset.queueInfo
      : options.serverDeliveryQuote.value?.queueInfo,
  );
  const viewDeliverySlots = computed(() =>
    devState.value ? DEV_CHECKOUT_SLOTS : options.deliverySlotDays.value,
  );
  const viewAllowAsap = computed(() =>
    devState.value ? devState.value.preset.allowAsap : options.allowAsap.value,
  );
  const viewAllowScheduled = computed(() =>
    devState.value ? devState.value.preset.allowScheduled : options.allowScheduled.value,
  );
  const viewAsapUnavailableReason = computed(() =>
    devState.value
      ? devState.value.preset.asapUnavailableReason
      : options.asapUnavailableReason.value,
  );
  const viewScheduledSummaryLabel = computed(() => {
    if (!devState.value) return options.scheduledSummaryLabel.value;
    const day = DEV_CHECKOUT_SLOTS.find((d) => d.dateKey === devState.value?.selectedDateKey);
    const slot = day?.slots.find((s) => s.id === devState.value?.selectedSlotId);
    return slot
      ? `Jadwal: ${day?.label}, ${slot.timeWindowLabel}`
      : 'Jadwal: Besok, 10:00 - 11:00 WIB';
  });
  const viewIsScheduledReady = computed(() => {
    if (!devState.value) return options.isScheduledReady.value;
    return devState.value.timingMode === 'scheduled' && Boolean(devState.value.selectedSlotId);
  });
  const viewCanCheckoutNow = computed(() => {
    if (!devState.value) return options.canCheckoutNow.value;
    return devState.value.preset.isStoreOpenNow || viewIsScheduledReady.value;
  });

  const viewItems = computed(() =>
    devState.value ? devState.value.items : options.cartStore.items,
  );
  const viewTotalItemsCount = computed(() =>
    devPricing.value ? devPricing.value.totalItemsCount : options.cartStore.totalItemsCount,
  );
  const viewSubtotal = computed(() =>
    devPricing.value ? devPricing.value.subtotal : options.cartStore.subtotal,
  );
  const viewDeliveryFee = computed(() =>
    devPricing.value ? devPricing.value.deliveryFee : options.deliveryFee.value,
  );
  const viewVoucherDiscount = computed(() =>
    devPricing.value ? devPricing.value.voucherDiscount : options.voucherDiscount.value,
  );
  const viewPaymentMethodDiscount = computed(() =>
    devPricing.value
      ? devPricing.value.paymentMethodDiscount
      : options.paymentMethodDiscount.value,
  );
  const viewExitIntentDiscount = computed(() =>
    devPricing.value ? 0n : options.exitIntentDiscount.value,
  );
  const viewDeliveryDiscount = computed(() =>
    devPricing.value ? devPricing.value.deliveryDiscount : options.deliveryDiscount.value,
  );
  const viewTotalDiscount = computed(() =>
    devPricing.value ? devPricing.value.totalDiscount : options.totalDiscount.value,
  );
  const viewGrandTotal = computed(() =>
    devPricing.value ? devPricing.value.grandTotal : options.grandTotal.value,
  );
  const viewOriginalTotal = computed(() =>
    devPricing.value ? devPricing.value.originalTotal : options.originalCheckoutTotal.value,
  );
  const viewAppliedVoucherCode = computed(() =>
    devState.value
      ? devState.value.appliedVoucherCode
      : (options.promoEvaluation.value.appliedVoucher?.code ?? null),
  );
  const viewPromoError = computed(() =>
    devState.value ? devState.value.promoError : options.promoError.value,
  );
  const viewVoucherError = computed(() =>
    devPricing.value ? devPricing.value.voucherError : options.promoEvaluation.value.voucherError,
  );
  const viewActiveVoucherList = computed<V2PromoRule[]>(() =>
    devState.value ? devState.value.preset.activeVouchers : options.activeVoucherList.value,
  );
  const viewAutoPromos = computed<V2PromoRule[]>(() => {
    if (devState.value) {
      return devState.value.preset.autoPromos ?? [];
    }
    return (options.v2Promos?.value ?? []).filter(
      (p) =>
        (p.promoType === 'delivery' || p.promoType === 'payment_method') &&
        isPromoCurrentlyUsable(p),
    );
  });
  const viewAppliedPromoIds = computed<string[]>(() =>
    devPricing.value
      ? devPricing.value.appliedPromoIds
      : options.promoEvaluation.value.appliedPromos.map((p) => p.id),
  );
  const viewDynamicPaymentMethods = computed(() =>
    devState.value ? devState.value.preset.paymentMethods : options.dynamicPaymentMethods.value,
  );
  const viewPaymentMethodCode = computed(() =>
    devState.value ? devState.value.paymentMethodCode : options.paymentMethodCode.value,
  );
  const viewSelectedPaymentMethod = computed(
    () =>
      viewDynamicPaymentMethods.value.find((m) => m.code === viewPaymentMethodCode.value) ?? null,
  );
  const viewPaymentLabel = computed(() => {
    if (!devState.value) return options.paymentLabel.value;
    return viewSelectedPaymentMethod.value?.name || 'Pilih Pembayaran';
  });
  const viewSelectedPaymentArchetype = computed<
    'qr_image' | 'account_transfer' | 'pay_on_fulfillment'
  >(() => {
    if (!devState.value) return options.selectedPaymentArchetype.value;
    return viewSelectedPaymentMethod.value?.archetype ?? 'qr_image';
  });
  const viewCodCashAmount = computed(() =>
    devPricing.value ? devPricing.value.codCashAmount : options.codCashAmount.value,
  );
  const viewCodValidationError = computed(() =>
    devPricing.value ? devPricing.value.codValidationError : options.codValidationError.value,
  );
  const viewIsCodAllowed = computed(() =>
    devState.value ? true : options.isCodAllowed.value,
  );
  const viewIsPayOnFulfillmentSelected = computed(() =>
    devState.value
      ? viewSelectedPaymentArchetype.value === 'pay_on_fulfillment'
      : options.isPayOnFulfillmentSelected.value,
  );
  const viewSelectedDeliveryName = computed(() => {
    if (!devState.value) return options.selectedDeliveryName.value;
    const found = devState.value.preset.availableShippingMethods.find(
      (m) => m.code === devState.value?.selectedDeliveryType,
    );
    return found?.name || 'Kurir Kafe';
  });
  const viewMinutesUntilOpen = computed(() =>
    devState.value
      ? devState.value.preset.minutesUntilOpenToday
      : options.minutesUntilOpenToday.value,
  );
  const viewOpenTimeLabel = computed(() =>
    devState.value
      ? devState.value.preset.openTimeSummaryLabel
      : options.openTimeSummaryLabel.value,
  );
  const viewHasScheduledSlot = computed(() =>
    Boolean(
      viewAllowScheduled.value &&
        (devState.value ? devState.value.selectedSlotId : options.selectedServerSlot.value),
    ),
  );
  const previewUpsells = computed(() =>
    isDevPreview.value ? DEV_CHECKOUT_UPSELLS : undefined,
  );

  function resolveDeliveryPromoBadge(code: string): string | null {
    if (devState.value) return devState.value.preset.deliveryPromoBadges[code] ?? null;
    return options.getDeliveryPromoBadge(code);
  }
  function resolvePaymentPromoBadge(code: string): string | null {
    if (devState.value) return devState.value.preset.paymentPromoBadges[code] ?? null;
    return options.getPaymentPromoBadge(code);
  }
  function handleSelectPaymentMethod(code: string) {
    if (devState.value) {
      devState.value.paymentMethodCode = code;
      return;
    }
    options.paymentMethodCode.value = code;
  }
  function handleApplyPromo(code: string) {
    if (devState.value) {
      const clean = code.trim().toUpperCase();
      const matched = devState.value.preset.activeVouchers.find(
        (v) => v.code.toUpperCase() === clean,
      );
      if (!matched) {
        devState.value.promoError = 'Kode promo tidak ditemukan di mode preview.';
        return;
      }
      devState.value.promoError = null;
      devState.value.appliedVoucherCode = matched.code;
      options.isPromoSheetOpen.value = false;
      return;
    }
    options.applyPromo(code);
  }
  function handleRemovePromo() {
    if (devState.value) {
      devState.value.appliedVoucherCode = null;
      devState.value.promoError = null;
      return;
    }
    options.removeAppliedPromo();
  }

  function trySaveReceiver(payload: {
    name: string;
    phone: string;
    address: string;
    addressNote: string;
  }): boolean {
    if (!devState.value) return false;
    devState.value.guestName = payload.name;
    devState.value.guestPhone = payload.phone;
    devState.value.guestAddress = payload.address;
    devState.value.guestAddressNote = payload.addressNote;
    devState.value.hasBasicInfo = true;
    return true;
  }

  function tryAddressMapConfirm(payload: {
    address: string;
    latitude: number;
    longitude: number;
  }): boolean {
    if (!devState.value) return false;
    devState.value.guestAddress = payload.address;
    devState.value.hasDeliveryPin = true;
    devState.value.distanceKmLabel = devState.value.distanceKmLabel || '1.8';
    return true;
  }

  function tryUpdateAddressNote(note: string): boolean {
    if (!devState.value) return false;
    devState.value.guestAddressNote = note;
    return true;
  }

  function tryIncrementCartItem(cartItemId: string): boolean {
    if (!devState.value) return false;
    const target = devState.value.items.find((i) => i.cartItemId === cartItemId);
    if (target) target.quantity = Math.min(50, target.quantity + 1);
    return true;
  }

  function tryDecrementCartItem(item: CartItem): boolean {
    if (!devState.value) return false;
    const target = devState.value.items.find((i) => i.cartItemId === item.cartItemId);
    if (target && target.quantity > 1) target.quantity -= 1;
    return true;
  }

  function tryRemoveCartItem(item: CartItem): boolean {
    if (!devState.value) return false;
    devState.value.items = devState.value.items.filter((i) => i.cartItemId !== item.cartItemId);
    return true;
  }

  function tryQuickUpsell(item: CheckoutUpsellProduct): boolean {
    if (!devState.value) return false;
    const basePrice = BigInt(Math.max(0, Math.round(Number(item.price) || 0)));
    devState.value.items.push({
      cartItemId: `${item.id}-${Date.now()}`,
      productId: item.id,
      productSlug: item.slug,
      productName: item.name,
      basePrice,
      variantId: item.defaultVariantId,
      variantName: item.defaultVariantName,
      variantAdjustment: 0n,
      unitPrice: basePrice,
      quantity: 1,
      selectedAddons: [],
      isPreorder: item.isPreorder,
    });
    return true;
  }

  function tryUpdateCartItemNote(payload: { cartItemId: string; note: string }): boolean {
    if (!devState.value) return false;
    const target = devState.value.items.find((i) => i.cartItemId === payload.cartItemId);
    if (target) target.note = payload.note || undefined;
    return true;
  }

  function tryStoreSheetUseScheduled(): boolean {
    if (!devState.value) return false;
    devState.value.timingMode = 'scheduled';
    options.isStoreStatusSheetOpen.value = false;
    return true;
  }

  function tryStoreSheetSwitchAsap(): boolean {
    if (!devState.value) return false;
    devState.value.timingMode = 'asap';
    options.isStoreStatusSheetOpen.value = false;
    return true;
  }

  return {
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
  };
}
