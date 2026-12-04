import { computed, ref, watch, watchEffect, type ComputedRef, type Ref } from 'vue';
import { useRouter } from 'vue-router';
import { formatRupiah, request } from '@/api/client';
import { useCartStore } from '@/stores/cart';
import { useGuestProfileStore } from '@/stores/guestProfile';
import { useToastStore } from '@/stores/toast';
import {
  safeLocalStorageSetItem,
  type PaymentChannelSettings,
} from '@/utils/operationalStorage';
import { saveSelectedCheckoutVoucherCode } from '@/utils/promoStorage';
import { notifyV2OrdersUpdated } from '@/utils/orderReviewStorage';
import type { ServerDeliveryQuote } from './useCheckoutDeliveryAndSlots';
import type { ServerDeliverySlotItem } from '@/components/checkout/CheckoutScheduleSheet.vue';
import type { PaymentMethodItem } from '@/utils/shippingPaymentApi';
import { parseBigIntSafe } from './useCheckoutDeliveryAndSlots';

const MAX_COD_TOTAL = 50000n;

function generateCheckoutAttemptKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `SG-${crypto.randomUUID()}`.slice(0, 100);
  }
  const randomPart = Math.random().toString(36).slice(2, 12);
  return `SG-${Date.now()}-${randomPart}`.slice(0, 100);
}

function toSafePositiveInt(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return 1;
  return Math.floor(num);
}

interface UseCheckoutSubmitOptions {
  paymentMethodCode: Ref<string>;
  dynamicPaymentMethods?: Ref<PaymentMethodItem[]>;
  hasLoadedPaymentMethods?: Ref<boolean>;
  submitting: Ref<boolean>;
  hasSubmittedOrder: Ref<boolean>;
  paymentOps: Ref<PaymentChannelSettings>;
  isStoreOpenNow: ComputedRef<boolean>;
  storeClosedBannerText: ComputedRef<string>;
  orderType: Ref<'delivery' | 'pickup'>;
  selectedDeliveryType: Ref<string>;
  timingMode: Ref<'asap' | 'scheduled'>;
  selectedSlotId: Ref<string>;
  selectedServerSlot: ComputedRef<ServerDeliverySlotItem | null>;
  hasValidDeliveryPin: ComputedRef<boolean>;
  serverDeliveryQuote?: Ref<ServerDeliveryQuote | null>;
  deliveryQuoteError: Ref<string | null>;
  isDeliveryActive: ComputedRef<boolean>;
  isPickupActive: ComputedRef<boolean>;
  isCafeCourierActive: ComputedRef<boolean>;
  isGoSendActive: ComputedRef<boolean>;
  isInCafeCourierRange: ComputedRef<boolean>;
  isInGoSendRange: ComputedRef<boolean>;
  courierMaxDistanceKm: ComputedRef<number>;
  gosendMaxDistanceKm: ComputedRef<number>;
  deliveryFee: ComputedRef<bigint>;
  totalDiscount: ComputedRef<bigint>;
  appliedPromoCode: Ref<string | null>;
  exitIntentClaimed: Ref<boolean>;
  orderNote?: Ref<string>;
  isFetchingQuote?: Ref<boolean>;
  isEvaluatingPromos?: Ref<boolean>;
  onOpenReceiverSheet: () => void;
  onOpenMapSheet: () => void;
  onOpenScheduleSheet: () => void;
  onOpenPaymentSheet: () => void;
}

export function useCheckoutSubmit(options: UseCheckoutSubmitOptions) {
  const router = useRouter();
  const cartStore = useCartStore();
  const guestStore = useGuestProfileStore();
  const toastStore = useToastStore();

  const {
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
    onOpenReceiverSheet,
    onOpenMapSheet,
    onOpenScheduleSheet,
    onOpenPaymentSheet,
  } = options;

  const codCashPreset = ref<'exact' | '50000' | '100000' | 'custom'>('exact');
  const codCustomAmount = ref('');

  const selectedPaymentMethod = computed<PaymentMethodItem | null>(() => {
    const list = dynamicPaymentMethods?.value ?? [];
    return list.find((m) => m.code === paymentMethodCode.value) ?? null;
  });

  const isPayOnFulfillmentSelected = computed<boolean>(() => {
    if (selectedPaymentMethod.value) {
      return selectedPaymentMethod.value.archetype === 'pay_on_fulfillment';
    }
    return paymentMethodCode.value === 'cash' || paymentMethodCode.value === 'cash_pickup';
  });

  const codCashAmount = computed<number | null>(() => {
    if (!isPayOnFulfillmentSelected.value) return null;
    if (codCashPreset.value === 'exact') return null;
    if (codCashPreset.value === '50000') return 50000;
    if (codCashPreset.value === '100000') return 100000;
    const parsed = Number(codCustomAmount.value.replace(/[^0-9]/g, ''));
    return parsed > 0 ? parsed : null;
  });

  const grandTotal = computed<bigint>(() => {
    const sum = cartStore.subtotal + deliveryFee.value - totalDiscount.value;
    return sum > 0n ? sum : 0n;
  });

  function isDynamicMethodWithinLimit(m: PaymentMethodItem): boolean {
    if (m.minOrderAmount && /^\d+$/.test(m.minOrderAmount) && grandTotal.value < BigInt(m.minOrderAmount)) {
      return false;
    }
    if (m.maxOrderAmount && /^\d+$/.test(m.maxOrderAmount) && grandTotal.value > BigInt(m.maxOrderAmount)) {
      return false;
    }
    return true;
  }

  const isCodMethodTypeAllowed = computed(() => {
    const list = dynamicPaymentMethods?.value ?? [];
    if (list.length > 0) {
      return list.some((m) => m.archetype === 'pay_on_fulfillment');
    }
    return (
      paymentOps.value.codEnabled &&
      (orderType.value === 'pickup' || selectedDeliveryType.value === 'cafe_courier')
    );
  });
  const isCodWithinLimit = computed(() => {
    const list = dynamicPaymentMethods?.value ?? [];
    if (list.length > 0) {
      return list.some(
        (m) => m.archetype === 'pay_on_fulfillment' && isDynamicMethodWithinLimit(m),
      );
    }
    return grandTotal.value <= MAX_COD_TOTAL;
  });
  const isCodAllowed = computed(
    () => isCodMethodTypeAllowed.value && isCodWithinLimit.value,
  );
  const codBlockedReason = computed<string | null>(() => {
    if (!isCodMethodTypeAllowed.value) {
      return orderType.value === 'delivery' && selectedDeliveryType.value === 'gosend_estimate'
        ? 'Tidak tersedia untuk Estimasi GoSend'
        : 'Pembayaran tunai / COD sedang dinonaktifkan';
    }
    if (!isCodWithinLimit.value) {
      const list = dynamicPaymentMethods?.value ?? [];
      const firstCodWithMax = list.find(
        (m) => m.archetype === 'pay_on_fulfillment' && m.maxOrderAmount && /^\d+$/.test(m.maxOrderAmount),
      );
      const maxLabel = firstCodWithMax?.maxOrderAmount
        ? formatRupiah(BigInt(firstCodWithMax.maxOrderAmount))
        : formatRupiah(MAX_COD_TOTAL);
      return `Maksimal total pesanan COD ${maxLabel}. Pilih metode non-tunai lainnya.`;
    }
    return null;
  });

  watchEffect(() => {
    const list = dynamicPaymentMethods?.value ?? [];
    if (list.length > 0) {
      const current = list.find((m) => m.code === paymentMethodCode.value);
      if (current && isDynamicMethodWithinLimit(current)) {
        return;
      }
      const firstEligible = list.find((m) => isDynamicMethodWithinLimit(m));
      if (firstEligible) {
        paymentMethodCode.value = firstEligible.code;
      }
      return;
    }

    const isCurrentValid =
      (paymentMethodCode.value === 'gopay_qris' && paymentOps.value.qrisEnabled) ||
      (paymentMethodCode.value === 'bank_transfer' && paymentOps.value.bankTransferEnabled);

    if (!isCurrentValid) {
      if (paymentOps.value.qrisEnabled) {
        paymentMethodCode.value = 'gopay_qris';
      } else if (paymentOps.value.bankTransferEnabled) {
        paymentMethodCode.value = 'bank_transfer';
      } else {
        paymentMethodCode.value = '';
      }
    }
  });

  const paymentLabel = computed(() => {
    if (selectedPaymentMethod.value) return selectedPaymentMethod.value.name;
    if (hasLoadedPaymentMethods?.value && (dynamicPaymentMethods?.value?.length ?? 0) === 0) {
      return 'Belum tersedia';
    }
    if (paymentMethodCode.value === 'bank_transfer') return 'Transfer Bank (BCA / Mandiri)';
    if (paymentMethodCode.value === 'cash_pickup') return 'Bayar di Kasir (Pickup)';
    if (paymentMethodCode.value === 'cash' && isCodAllowed.value) return 'Tunai / COD';
    return 'QRIS / GoPay / E-Wallet';
  });

  const codValidationError = computed<string | null>(() => {
    if (!isPayOnFulfillmentSelected.value || !isCodAllowed.value) return null;
    if (codCashPreset.value === 'exact') return null;

    if (codCashPreset.value === 'custom') {
      if (!codCustomAmount.value.trim() || codCashAmount.value === null) {
        return 'Masukkan nominal uang tunai COD terlebih dahulu.';
      }
      if (BigInt(codCashAmount.value) < grandTotal.value) {
        return `Nominal uang tunai minimal ${formatRupiah(grandTotal.value)}.`;
      }
      return null;
    }

    if (codCashAmount.value !== null && BigInt(codCashAmount.value) < grandTotal.value) {
      return `Pecahan yang dipilih lebih kecil dari total tagihan (${formatRupiah(grandTotal.value)}). Pilih pecahan lebih besar atau Uang Pas.`;
    }
    return null;
  });

  // Persistent Idempotency Key (F-C09)
  const checkoutError = ref<string | null>(null);
  const checkoutAttemptKey = ref<string>(generateCheckoutAttemptKey());

  const checkoutFingerprint = computed(() =>
    JSON.stringify({
      items: cartStore.items.map((i) => ({
        p: i.productId,
        v: i.variantId ?? '',
        q: i.quantity,
        n: i.note ?? '',
        a: i.selectedAddons.map((a) => a.optionId).sort(),
      })),
      orderType: orderType.value,
      deliveryType: selectedDeliveryType.value,
      timingMode: timingMode.value,
      slotId: selectedSlotId.value,
      paymentMethod: paymentMethodCode.value,
      promo: appliedPromoCode.value ?? '',
      exitIntent: exitIntentClaimed.value,
      address: guestStore.profile.address.trim(),
      addressNote: guestStore.profile.addressNote.trim(),
      lat: guestStore.profile.latitude,
      lng: guestStore.profile.longitude,
      name: guestStore.profile.name.trim(),
      phone: guestStore.profile.phone.trim(),
      orderNote: (orderNote?.value ?? '').trim().slice(0, 200),
      codCashPreset: codCashPreset.value,
      codCustomAmount: codCustomAmount.value.trim(),
    }),
  );

  watch(checkoutFingerprint, () => {
    // Reset kunci idempotency hanya jika isi pesanan/metode/alamat berubah
    checkoutAttemptKey.value = generateCheckoutAttemptKey();
  });

  function toIsoUtc(raw?: string): string | undefined {
    if (!raw) return undefined;
    const ms = Date.parse(raw);
    return Number.isNaN(ms) ? raw : new Date(ms).toISOString();
  }

  function buildScheduledSlotIso(): { start?: string; end?: string } {
    if (timingMode.value !== 'scheduled') return {};
    if (selectedServerSlot.value) {
      return {
        start: toIsoUtc(selectedServerSlot.value.startTime),
        end: toIsoUtc(selectedServerSlot.value.endTime),
      };
    }
    return {};
  }

  async function handleSubmitCheckout() {
    if (
      submitting.value ||
      hasSubmittedOrder.value ||
      isFetchingQuote?.value ||
      isEvaluatingPromos?.value
    ) {
      return;
    }
    checkoutError.value = null;

    // Blokir submit saat toko sedang tutup HANYA jika bukan pesanan terjadwal/pre-order yang valid (F-C17)
    const isScheduledReady = timingMode.value === 'scheduled' && Boolean(selectedServerSlot.value);
    const hasPreorderItem = cartStore.items.some((i) => Boolean(i.isPreorder));
    if (!isStoreOpenNow.value && !isScheduledReady && !hasPreorderItem) {
      checkoutError.value = storeClosedBannerText.value;
      toastStore.error('Kafe Sedang Tutup', storeClosedBannerText.value);
      return;
    }

    if (cartStore.items.length === 0) {
      checkoutError.value = 'Keranjang masih kosong. Yuk pilih menu terlebih dahulu.';
      return;
    }
    if (!guestStore.hasBasicInfo) {
      checkoutError.value = 'Lengkapi nama dan nomor WhatsApp penerima terlebih dahulu.';
      onOpenReceiverSheet();
      return;
    }

    const cleanPhone = guestStore.profile.phone.replace(/[^0-9+]/g, '');
    if (cleanPhone.length < 9) {
      checkoutError.value = 'Format nomor WhatsApp tidak valid (minimal 9 digit).';
      onOpenReceiverSheet();
      return;
    }

    if (orderType.value === 'delivery') {
      if (!guestStore.profile.address.trim()) {
        checkoutError.value = 'Alamat antar wajib diisi untuk pesanan antar.';
        onOpenMapSheet();
        return;
      }
      // Wajib pin peta valid untuk delivery (F-C08) — dilarang fallback ke koordinat kafe
      if (!hasValidDeliveryPin.value) {
        checkoutError.value = 'Tentukan titik lokasi pengantaran di peta terlebih dahulu.';
        onOpenMapSheet();
        return;
      }
      if (deliveryQuoteError.value) {
        checkoutError.value = deliveryQuoteError.value;
        return;
      }
      if (!isDeliveryActive.value) {
        checkoutError.value = 'Layanan pengantaran sedang tidak tersedia saat ini.';
        return;
      }
      const quotedMethods = serverDeliveryQuote?.value?.availableMethods;
      if (quotedMethods && quotedMethods.length > 0) {
        if (!quotedMethods.some((m) => m.available)) {
          checkoutError.value =
            'Belum ada layanan pengantaran yang tersedia untuk alamat/jam ini. Silakan pilih Ambil Sendiri.';
          return;
        }
        if (!selectedDeliveryType.value) {
          checkoutError.value = 'Pilih layanan pengantaran yang tersedia terlebih dahulu.';
          return;
        }
        const selectedQuoted = quotedMethods.find((m) => m.code === selectedDeliveryType.value);
        if (selectedQuoted && !selectedQuoted.available) {
          checkoutError.value =
            selectedQuoted.reason || 'Layanan pengantaran yang dipilih sedang tidak tersedia.';
          return;
        }
      } else {
        if (!selectedDeliveryType.value) {
          checkoutError.value = 'Pilih layanan pengantaran yang tersedia terlebih dahulu.';
          return;
        }
        if (selectedDeliveryType.value === 'cafe_courier') {
          if (!isCafeCourierActive.value) {
            checkoutError.value = 'Layanan Kurir Kafe sedang tidak aktif saat ini.';
            return;
          }
          if (!isInCafeCourierRange.value) {
            checkoutError.value = `Lokasi pengantaran melebihi batas radius Kurir Kafe (maks ${courierMaxDistanceKm.value} km).`;
            return;
          }
        } else if (selectedDeliveryType.value === 'gosend_estimate') {
          if (!isGoSendActive.value) {
            checkoutError.value = 'Layanan Estimasi GoSend sedang tidak aktif saat ini.';
            return;
          }
          if (!isInGoSendRange.value) {
            checkoutError.value = `Lokasi pengantaran melebihi batas radius Estimasi GoSend (maks ${gosendMaxDistanceKm.value} km).`;
            return;
          }
        }
      }
    } else if (!isPickupActive.value) {
      checkoutError.value = 'Layanan Ambil Sendiri sedang tidak tersedia saat ini.';
      return;
    }

    if (timingMode.value === 'scheduled' && !selectedServerSlot.value) {
      checkoutError.value = 'Pilih slot waktu yang tersedia terlebih dahulu.';
      onOpenScheduleSheet();
      return;
    }

    if (hasLoadedPaymentMethods?.value) {
      const list = dynamicPaymentMethods?.value ?? [];
      if (list.length === 0) {
        checkoutError.value = 'Metode pembayaran belum diatur oleh kafe. Silakan hubungi kasir.';
        return;
      }
      if (!selectedPaymentMethod.value || !isDynamicMethodWithinLimit(selectedPaymentMethod.value)) {
        checkoutError.value =
          'Metode pembayaran yang dipilih sedang tidak tersedia. Silakan pilih metode lain.';
        onOpenPaymentSheet();
        return;
      }
    } else {
      const isPaymentMethodActive =
        (paymentMethodCode.value === 'gopay_qris' && paymentOps.value.qrisEnabled) ||
        (paymentMethodCode.value === 'bank_transfer' && paymentOps.value.bankTransferEnabled) ||
        (paymentMethodCode.value === 'cash' && isCodAllowed.value);

      if (!isPaymentMethodActive) {
        checkoutError.value =
          paymentMethodCode.value === 'cash' && codBlockedReason.value
            ? codBlockedReason.value
            : 'Metode pembayaran yang dipilih sedang tidak tersedia. Silakan pilih metode lain.';
        onOpenPaymentSheet();
        return;
      }
    }

    if (codValidationError.value) {
      checkoutError.value = codValidationError.value;
      return;
    }

    submitting.value = true;
    try {
      // Gunakan persistent checkoutAttemptKey agar retry jaringan bersifat idempoten (F-C09)
      const idempotencyKey = checkoutAttemptKey.value;
      const patokan = guestStore.profile.addressNote.trim();
      const rawAddress = guestStore.profile.address.trim();
      const finalDeliveryAddress =
        orderType.value === 'delivery'
          ? patokan
            ? `${rawAddress} (Patokan: ${patokan})`
            : rawAddress
          : undefined;

      const slotIso = buildScheduledSlotIso();

      let codNoteTag: string | undefined;
      if (isPayOnFulfillmentSelected.value && isCodAllowed.value) {
        if (codCashPreset.value === 'exact') {
          codNoteTag = '[COD: Uang Pas]';
        } else if (codCashAmount.value !== null && BigInt(codCashAmount.value) >= grandTotal.value) {
          codNoteTag = `[COD Bayar: ${codCashAmount.value}]`;
        }
      }

      const resolvedTimingType: 'asap' | 'scheduled' | 'preorder' =
        hasPreorderItem
          ? 'preorder'
          : timingMode.value === 'scheduled'
            ? 'scheduled'
            : 'asap';

      const deliveryLat =
        orderType.value === 'delivery' ? (guestStore.profile.latitude as number) : undefined;
      const deliveryLng =
        orderType.value === 'delivery' ? (guestStore.profile.longitude as number) : undefined;

      const cleanOrderNote = (orderNote?.value ?? '').trim().slice(0, 200);
      const combinedCustomerNote =
        [cleanOrderNote, codNoteTag].filter(Boolean).join('\n') || undefined;

      const payload = {
        customerName: guestStore.profile.name.trim(),
        customerPhone: cleanPhone,
        customerNote: combinedCustomerNote,
        orderType: orderType.value,
        deliveryTimingType: resolvedTimingType,
        deliverySlotStart: resolvedTimingType === 'scheduled' ? slotIso.start : undefined,
        deliverySlotEnd: resolvedTimingType === 'scheduled' ? slotIso.end : undefined,
        deliveryAddress: finalDeliveryAddress,
        latitude: deliveryLat,
        longitude: deliveryLng,
        deliveryType: orderType.value === 'delivery' ? selectedDeliveryType.value : undefined,
        paymentMethodCode: paymentMethodCode.value,
        promoCode: appliedPromoCode.value?.trim() || undefined,
        exitIntentClaimed: exitIntentClaimed.value || undefined,
        items: cartStore.items.map((i) => ({
          productId: i.productId,
          variantId: i.variantId || undefined,
          quantity: Math.min(50, toSafePositiveInt(i.quantity)),
          note: i.note?.trim() || undefined,
          addons: i.selectedAddons
            .filter((a) => Boolean(a.optionId))
            .map((a) => ({ addonOptionId: a.optionId })),
        })),
      };

      const apiRes = await request<{
        order?: Record<string, unknown> & {
          id?: string;
          orderNumber?: string;
          status?: string;
          paymentStatus?: string;
          paymentMethodCodeSnapshot?: string;
          totalAmount?: string | number;
        };
        rawAccessToken?: string;
      }>('/checkout', {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(payload),
      });

      const serverOrder = apiRes?.order;
      const orderId = serverOrder?.orderNumber?.trim();
      const rawAccessToken = apiRes?.rawAccessToken?.trim();

      if (!serverOrder || !orderId || !rawAccessToken) {
        throw new Error('Respons server tidak lengkap saat membuat pesanan. Silakan coba lagi.');
      }

      // Bandingkan total server vs estimasi lokal (F-L06)
      if (serverOrder.totalAmount !== undefined && serverOrder.totalAmount !== null) {
        const serverTotal = parseBigIntSafe(serverOrder.totalAmount, grandTotal.value);
        if (serverTotal !== grandTotal.value) {
          toastStore.show({
            variant: 'success',
            title: 'Total Pesanan Disesuaikan Server',
            description: `Total akhir pesanan Anda adalah ${formatRupiah(serverTotal)} (estimasi sebelumnya ${formatRupiah(grandTotal.value)}).`,
            duration: 4500,
          });
        }
      }

      const snapshotArchetype = (
        serverOrder.paymentMethodSnapshot as { archetype?: string } | null | undefined
      )?.archetype;
      const resolvedCode = serverOrder.paymentMethodCodeSnapshot || paymentMethodCode.value;
      const isCod =
        snapshotArchetype === 'pay_on_fulfillment' ||
        isPayOnFulfillmentSelected.value ||
        resolvedCode === 'cash' ||
        resolvedCode === 'cash_pickup';

      // Simpan indeks bookmark guest browser dari respons aktual PostgreSQL
      const guestOrderIndexEntry = {
        ...serverOrder,
        orderNumber: orderId,
        accessToken: rawAccessToken,
        paymentMethodCode: serverOrder.paymentMethodCodeSnapshot || paymentMethodCode.value,
        promoCode: appliedPromoCode.value?.trim() || undefined,
      };

      try {
        const rawUserOrders = localStorage.getItem('sangray_v2_user_orders');
        const userOrders: unknown = rawUserOrders ? JSON.parse(rawUserOrders) : [];
        const filteredOrders = Array.isArray(userOrders)
          ? userOrders.filter((o: any) => o?.orderNumber !== orderId)
          : [];
        filteredOrders.unshift(guestOrderIndexEntry);
        const saveIndexResult = safeLocalStorageSetItem(
          'sangray_v2_user_orders',
          JSON.stringify(filteredOrders.slice(0, 50)),
        );
        if (!saveIndexResult.ok && saveIndexResult.isQuotaExceeded) {
          toastStore.error(
            'Penyimpanan perangkat hampir penuh',
            'Indeks pesanan browser tidak tersimpan penuh. Simpan tautan pesanan Anda.',
          );
        }
        notifyV2OrdersUpdated();
      } catch {
        // Abaikan jika JSON indeks guest lama korup; pesanan sudah sah tersimpan di PostgreSQL
      }

      hasSubmittedOrder.value = true;
      checkoutAttemptKey.value = generateCheckoutAttemptKey();
      cartStore.clearCart();
      saveSelectedCheckoutVoucherCode(null);

      const isAlreadyPaid =
        serverOrder.paymentStatus === 'paid' ||
        parseBigIntSafe(serverOrder.totalAmount, 1n) === 0n;

      if (isCod || isAlreadyPaid) {
        await router.push({
          path: `/tracking/${encodeURIComponent(orderId)}`,
          query: { t: rawAccessToken },
        });
      } else {
        await router.push({
          path: `/pembayaran/${encodeURIComponent(orderId)}`,
          query: { t: rawAccessToken },
        });
      }
    } catch (err: unknown) {
      const errMsg =
        err instanceof Error && err.message
          ? err.message
          : 'Gagal membuat pesanan ke server. Silakan coba lagi.';
      checkoutError.value = errMsg;
      toastStore.error('Gagal membuat pesanan', errMsg);
    } finally {
      submitting.value = false;
    }
  }

  return {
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
  };
}
