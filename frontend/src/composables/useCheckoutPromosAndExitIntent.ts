import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import { onBeforeRouteLeave, useRouter, type RouteLocationRaw } from 'vue-router';
import { formatRupiah } from '@/api/client';
import { useCartStore } from '@/stores/cart';
import { useToastStore } from '@/stores/toast';
import type { DeliveryOperationsSettings } from '@/utils/operationalStorage';
import type { ServerDeliveryQuote } from './useCheckoutDeliveryAndSlots';
import {
  evaluateCheckoutPromos,
  evaluateCheckoutPromosViaApi,
  fetchPublicPromosFromApi,
  getSelectedCheckoutVoucherCode,
  isPromoCurrentlyUsable,
  saveSelectedCheckoutVoucherCode,
  type EvaluateCheckoutPromosResult,
  type V2PromoRule,
  type V2TargetDeliveryType,
  type V2TargetPaymentMethod,
} from '@/utils/promoStorage';

interface UseCheckoutPromosOptions {
  deliveryFee: ComputedRef<bigint>;
  orderType: Ref<'delivery' | 'pickup'>;
  selectedDeliveryType: Ref<string>;
  paymentMethodCode: Ref<string>;
  deliveryOps: Ref<DeliveryOperationsSettings>;
  activeGoSendPricing: ComputedRef<{ fee: number; isPeak: boolean }>;
  serverDeliveryQuote?: Ref<ServerDeliveryQuote | null>;
  nowTick: Ref<Date>;
  submitting: Ref<boolean>;
  hasSubmittedOrder: Ref<boolean>;
}

const EXIT_INTENT_SESSION_KEY = 'sangray_v2_exit_intent_shown';

export function useCheckoutPromosAndExitIntent(options: UseCheckoutPromosOptions) {
  const router = useRouter();
  const cartStore = useCartStore();
  const toastStore = useToastStore();

  const {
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
  } = options;

  const v2Promos = ref<V2PromoRule[]>([]);
  const serverPromoEvaluation = ref<EvaluateCheckoutPromosResult | null>(null);
  const isEvaluatingPromos = ref(false);
  let promoEvalSeq = 0;
  let promoEvalDebounceId: ReturnType<typeof setTimeout> | null = null;

  const isPromoSheetOpen = ref(false);
  const promoInput = ref('');
  const appliedPromoCode = ref<string | null>(null);
  const promoError = ref<string | null>(null);

  const exitIntentClaimed = ref(false);
  const isExitIntentModalOpen = ref(false);
  const exitIntentRemainingSeconds = ref(0);
  const pendingExitTarget = ref<RouteLocationRaw | 'BACK' | null>(null);
  const allowBypassExitGuard = ref(false);
  let exitIntentTimerId: number | null = null;

  function clearPromoEvalDebounce() {
    if (promoEvalDebounceId !== null) {
      clearTimeout(promoEvalDebounceId);
      promoEvalDebounceId = null;
    }
  }

  async function refreshV2PromosFromApi() {
    try {
      v2Promos.value = await fetchPublicPromosFromApi();
    } catch {
      // Tetap pertahankan daftar promo terakhir yang dimuat bila jaringan sementara gagal
    }
  }

  function syncSelectedCheckoutVoucher() {
    const selectedCode = getSelectedCheckoutVoucherCode();
    if (selectedCode && !appliedPromoCode.value) {
      void applyPromo(selectedCode, true);
    }
  }

  function handlePromosUpdated() {
    void refreshV2PromosFromApi().then(() => {
      syncSelectedCheckoutVoucher();
      scheduleServerPromoEvaluation();
    });
  }

  const activeExitIntentPromo = computed<V2PromoRule | null>(
    () =>
      v2Promos.value.find(
        (p) => p.promoType === 'exit_intent' && isPromoCurrentlyUsable(p, nowTick.value),
      ) ?? null,
  );

  const activeVoucherList = computed<V2PromoRule[]>(() =>
    v2Promos.value.filter(
      (p) => p.promoType === 'voucher' && isPromoCurrentlyUsable(p, nowTick.value),
    ),
  );

  const localPromoEvaluation = computed(() =>
    evaluateCheckoutPromos({
      subtotal: Number(cartStore.subtotal),
      deliveryFee: Number(deliveryFee.value),
      orderType: orderType.value,
      deliveryType: selectedDeliveryType.value,
      paymentMethodCode: paymentMethodCode.value,
      voucherCode: appliedPromoCode.value,
      exitIntentClaimed: exitIntentClaimed.value,
      promos: v2Promos.value,
    }),
  );

  const promoEvaluation = computed<EvaluateCheckoutPromosResult>(
    () => serverPromoEvaluation.value ?? localPromoEvaluation.value,
  );

  async function runServerPromoEvaluation(): Promise<void> {
    if (cartStore.items.length === 0) {
      serverPromoEvaluation.value = null;
      return;
    }

    const getCartPoBatchId = (): string | null =>
      cartStore.items.find((item) => item.isPreorder && item.poBatchId)?.poBatchId ?? null;

    const reqId = ++promoEvalSeq;
    isEvaluatingPromos.value = true;
    try {
      const result = await evaluateCheckoutPromosViaApi({
        subtotal: cartStore.subtotal,
        deliveryFee: deliveryFee.value,
        orderType: orderType.value,
        deliveryType: selectedDeliveryType.value,
        paymentMethodCode: paymentMethodCode.value,
        voucherCode: appliedPromoCode.value,
        exitIntentClaimed: exitIntentClaimed.value,
        poBatchId: getCartPoBatchId(),
      });
      if (reqId !== promoEvalSeq) return;
      serverPromoEvaluation.value = result;
      if (appliedPromoCode.value && result.voucherError) {
        promoError.value = result.voucherError;
        appliedPromoCode.value = null;
        saveSelectedCheckoutVoucherCode(null);
        toastStore.error('Voucher Dilepas', result.voucherError);
      }
    } catch {
      // Jika evaluasi server gagal sementara, reset agar fallback lokal aktif sesuai state terbaru
      if (reqId === promoEvalSeq) {
        serverPromoEvaluation.value = null;
      }
    } finally {
      if (reqId === promoEvalSeq) {
        isEvaluatingPromos.value = false;
      }
    }
  }

  function scheduleServerPromoEvaluation(immediate = false): void {
    clearPromoEvalDebounce();
    if (immediate) {
      void runServerPromoEvaluation();
      return;
    }
    promoEvalDebounceId = setTimeout(() => {
      promoEvalDebounceId = null;
      void runServerPromoEvaluation();
    }, 200);
  }

  watch(
    [
      () => cartStore.subtotal.toString(),
      () => deliveryFee.value.toString(),
      orderType,
      selectedDeliveryType,
      paymentMethodCode,
      appliedPromoCode,
      exitIntentClaimed,
    ],
    () => {
      scheduleServerPromoEvaluation();
    },
  );

  const voucherDiscount = computed<bigint>(() => BigInt(promoEvaluation.value.voucherDiscount));
  const paymentMethodDiscount = computed<bigint>(() =>
    BigInt(promoEvaluation.value.paymentMethodDiscount),
  );
  const exitIntentDiscount = computed<bigint>(() =>
    BigInt(promoEvaluation.value.exitIntentDiscount),
  );
  const deliveryDiscount = computed<bigint>(() => BigInt(promoEvaluation.value.deliveryDiscount));
  const totalDiscount = computed<bigint>(() => BigInt(promoEvaluation.value.totalDiscount));

  const exitIntentPreviewAmount = computed<bigint>(() => {
    const promo = activeExitIntentPromo.value;
    if (!promo) return 0n;
    const res = evaluateCheckoutPromos({
      subtotal: Number(cartStore.subtotal),
      deliveryFee: Number(deliveryFee.value),
      orderType: orderType.value,
      deliveryType: selectedDeliveryType.value,
      paymentMethodCode: paymentMethodCode.value,
      voucherCode: appliedPromoCode.value,
      exitIntentClaimed: true,
      promos: v2Promos.value,
    });
    return BigInt(res.exitIntentDiscount);
  });

  function formatPromoBenefit(promo: V2PromoRule): string {
    if (promo.discountType === 'percentage') {
      const capText =
        promo.maxDiscountAmount !== null && promo.maxDiscountAmount > 0
          ? ` (maks. ${formatRupiah(BigInt(promo.maxDiscountAmount))})`
          : '';
      return `Diskon ${promo.discountValue}%${capText}`;
    }
    return `Potongan ${formatRupiah(BigInt(promo.discountValue))}`;
  }

  function getPaymentPromoBadge(method: V2TargetPaymentMethod): string | null {
    const res = evaluateCheckoutPromos({
      subtotal: Number(cartStore.subtotal),
      deliveryFee: Number(deliveryFee.value),
      orderType: orderType.value,
      deliveryType: selectedDeliveryType.value,
      paymentMethodCode: method,
      voucherCode: appliedPromoCode.value,
      exitIntentClaimed: exitIntentClaimed.value,
      promos: v2Promos.value,
    });
    return res.paymentMethodDiscount > 0
      ? `Hemat ${formatRupiah(BigInt(res.paymentMethodDiscount))}`
      : null;
  }

  function getDeliveryPromoBadge(type: V2TargetDeliveryType): string | null {
    const quotedMethod = serverDeliveryQuote?.value?.availableMethods?.find((m) => m.code === type);
    const fee = quotedMethod
      ? Number(quotedMethod.deliveryFee)
      : type === 'gosend_estimate'
        ? activeGoSendPricing.value.fee
        : deliveryOps.value.cafeCourierFee;
    const res = evaluateCheckoutPromos({
      subtotal: Number(cartStore.subtotal),
      deliveryFee: fee,
      orderType: 'delivery',
      deliveryType: type,
      paymentMethodCode: paymentMethodCode.value,
      voucherCode: appliedPromoCode.value,
      exitIntentClaimed: exitIntentClaimed.value,
      promos: v2Promos.value,
    });
    return res.deliveryDiscount > 0
      ? `Hemat ${formatRupiah(BigInt(res.deliveryDiscount))}`
      : null;
  }

  async function applyPromo(code: string, silent = false) {
    const clean = code.trim().toUpperCase();
    promoError.value = null;
    if (!clean) {
      promoError.value = 'Masukkan kode promo terlebih dahulu.';
      return;
    }

    const reqId = ++promoEvalSeq;
    isEvaluatingPromos.value = true;
    try {
      const result = await evaluateCheckoutPromosViaApi({
        subtotal: cartStore.subtotal,
        deliveryFee: deliveryFee.value,
        orderType: orderType.value,
        deliveryType: selectedDeliveryType.value,
        paymentMethodCode: paymentMethodCode.value,
        voucherCode: clean,
        exitIntentClaimed: exitIntentClaimed.value,
        poBatchId:
          cartStore.items.find((item) => item.isPreorder && item.poBatchId)?.poBatchId ?? null,
      });
      if (reqId !== promoEvalSeq) return;

      if (result.voucherError) {
        if (!silent) {
          promoError.value = result.voucherError;
        }
        return;
      }

      serverPromoEvaluation.value = result;
      const confirmedCode = result.appliedVoucher?.code ?? clean;
      appliedPromoCode.value = confirmedCode;
      promoInput.value = confirmedCode;
      if (getSelectedCheckoutVoucherCode() !== confirmedCode) {
        saveSelectedCheckoutVoucherCode(confirmedCode);
      }
      if (!silent) {
        isPromoSheetOpen.value = false;
      }
    } catch (err) {
      if (!silent) {
        const rawMsg = err instanceof Error && err.message ? err.message : '';
        const isTechnicalValidation =
          rawMsg.includes('Validasi input gagal') ||
          rawMsg.includes('Invalid option') ||
          rawMsg.includes('expected one of');
        promoError.value = isTechnicalValidation
          ? 'Kode promo tidak dapat digunakan untuk pesanan ini. Coba lagi.'
          : rawMsg || 'Gagal memvalidasi kode promo ke server. Coba lagi.';
      }
    } finally {
      if (reqId === promoEvalSeq) {
        isEvaluatingPromos.value = false;
      }
    }
  }

  function removeAppliedPromo() {
    appliedPromoCode.value = null;
    promoInput.value = '';
    promoError.value = null;
    saveSelectedCheckoutVoucherCode(null);
    scheduleServerPromoEvaluation(true);
  }

  function formatCountdownMmSs(totalSeconds: number): string {
    const safe = Math.max(0, Math.floor(totalSeconds));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function stopExitIntentTimer() {
    if (exitIntentTimerId !== null) {
      window.clearInterval(exitIntentTimerId);
      exitIntentTimerId = null;
    }
  }

  function startExitIntentTimer(initialSeconds: number) {
    stopExitIntentTimer();
    exitIntentRemainingSeconds.value = Math.max(1, Math.floor(initialSeconds));
    exitIntentTimerId = window.setInterval(() => {
      if (exitIntentRemainingSeconds.value <= 1) {
        exitIntentRemainingSeconds.value = 0;
        stopExitIntentTimer();
        const wasClaimed = exitIntentClaimed.value;
        const wasModalOpen = isExitIntentModalOpen.value;
        if (wasClaimed) {
          exitIntentClaimed.value = false;
        }
        if (wasModalOpen) {
          isExitIntentModalOpen.value = false;
          pendingExitTarget.value = null;
        }
        if (wasClaimed || wasModalOpen) {
          toastStore.show({
            variant: 'error',
            title: 'Waktu diskon ekstra habis',
            description: 'Promo ekstra telah berakhir dan otomatis dilepas.',
          });
        }
        return;
      }
      exitIntentRemainingSeconds.value -= 1;
    }, 1000);
  }

  function shouldTriggerExitIntent(): boolean {
    if (allowBypassExitGuard.value) return false;
    if (submitting.value || hasSubmittedOrder.value) return false;
    if (cartStore.items.length === 0) return false;
    if (exitIntentClaimed.value) return false;
    const promo = activeExitIntentPromo.value;
    if (!promo || cartStore.subtotal < BigInt(promo.minSubtotal)) return false;
    if (exitIntentPreviewAmount.value <= 0n) return false;
    try {
      if (sessionStorage.getItem(EXIT_INTENT_SESSION_KEY) === '1') return false;
    } catch {
      // Abaikan jika sessionStorage tidak tersedia
    }
    return true;
  }

  function openExitIntentModal(target: RouteLocationRaw | 'BACK') {
    const promo = activeExitIntentPromo.value;
    if (!promo) return;
    try {
      sessionStorage.setItem(EXIT_INTENT_SESSION_KEY, '1');
    } catch {
      // Abaikan jika sessionStorage tidak tersedia
    }
    pendingExitTarget.value = target;
    isExitIntentModalOpen.value = true;
    startExitIntentTimer(promo.countdownSeconds || 300);
  }

  function claimExitIntentPromo() {
    if (exitIntentRemainingSeconds.value <= 0) {
      isExitIntentModalOpen.value = false;
      pendingExitTarget.value = null;
      return;
    }
    exitIntentClaimed.value = true;
    isExitIntentModalOpen.value = false;
    pendingExitTarget.value = null;
    toastStore.success(
      'Diskon ekstra aktif!',
      'Potongan ekstra langsung diterapkan ke pesananmu.',
    );
  }

  function confirmExitCheckout() {
    stopExitIntentTimer();
    isExitIntentModalOpen.value = false;
    allowBypassExitGuard.value = true;
    const target = pendingExitTarget.value;
    pendingExitTarget.value = null;
    if (target && target !== 'BACK') {
      router.push(target);
    } else {
      router.back();
    }
  }

  function dismissExitIntentModal() {
    stopExitIntentTimer();
    isExitIntentModalOpen.value = false;
    pendingExitTarget.value = null;
  }

  function bypassExitIntentOnce() {
    allowBypassExitGuard.value = true;
  }

  function handleBackClick() {
    if (shouldTriggerExitIntent()) {
      openExitIntentModal('BACK');
      return;
    }
    router.back();
  }

  onBeforeRouteLeave((to) => {
    if (shouldTriggerExitIntent()) {
      openExitIntentModal(to.fullPath);
      return false;
    }
    return true;
  });

  return {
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
  };
}
