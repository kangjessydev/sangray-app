import { getLocalJakartaTime } from '../operations/operations.module';

export type PromoTypeV2 = 'voucher' | 'payment_method' | 'delivery' | 'exit_intent';
export type DiscountTypeV2 = 'fixed' | 'percentage' | 'free_delivery';
export type TargetPaymentMethodV2 = 'cash' | 'bank_transfer' | 'gopay_qris';
export type ApplicableCourierV2 = 'all' | 'cafe_courier' | 'gosend_estimate';

export interface EvaluablePromotion {
  id: string;
  name: string;
  code: string | null;
  description?: string | null;
  promoType: string;
  discountType: string;
  discountValue: bigint;
  minimumSubtotal: bigint;
  maximumDiscount?: bigint | null;
  maximumDeliverySubsidy?: bigint | null;
  poBatchId?: string | null;
  applicableCourier?: string | null;
  isAutoApply?: boolean;
  isStackable: boolean;
  targetPaymentMethod?: string | null;
  countdownSeconds?: number | null;
  validUntil?: string | null;
  terms?: string | null;
  howToUse?: string | null;
  usageLimit?: number | null;
  usageCount?: number | null;
  maxUsesPerCustomer?: number | null;
  startsAt?: Date | null;
  endsAt?: Date | null;
  isActive: boolean;
}

export interface EvaluatePromotionsInput {
  subtotal: bigint;
  deliveryFee: bigint;
  orderType: 'delivery' | 'pickup';
  deliveryType: string;
  paymentMethodCode: string;
  voucherCode?: string | null;
  poBatchId?: string | null;
  exitIntentClaimed?: boolean;
  customerUsageByPromoId?: ReadonlyMap<string, number>;
}

export interface AppliedPromoItem {
  id: string;
  code: string | null;
  name: string;
  promoType: string;
  discountAmount: bigint;
  isStackable: boolean;
}

export interface EvaluatePromotionsResult {
  voucherDiscount: bigint;
  paymentMethodDiscount: bigint;
  deliveryDiscount: bigint;
  exitIntentDiscount: bigint;
  productDiscountTotal: bigint;
  totalDiscount: bigint;
  appliedPromos: AppliedPromoItem[];
  appliedVoucher: EvaluablePromotion | null;
  voucherError: string | null;
}

export function normalizePromoCode(code: string | null | undefined): string {
  return (code ?? '').trim().toUpperCase();
}

export function isPromoQuotaAvailable(
  promo: Pick<EvaluablePromotion, 'usageLimit' | 'usageCount'>,
): boolean {
  if (promo.usageLimit === null || promo.usageLimit === undefined) {
    return true;
  }
  const used = promo.usageCount ?? 0;
  return used < promo.usageLimit;
}

export function isPromoExpiredByDate(
  validUntil: string | null | undefined,
  now = new Date(),
): boolean {
  if (!validUntil) return false;
  const trimmed = validUntil.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const { dateStr: todayStr } = getLocalJakartaTime(now);
  return trimmed < todayStr;
}

export function isPromoCurrentlyUsable(
  promo: EvaluablePromotion,
  now = new Date(),
): boolean {
  if (!promo.isActive) return false;
  if (promo.startsAt && promo.startsAt > now) return false;
  if (promo.endsAt && promo.endsAt <= now) return false;
  if (isPromoExpiredByDate(promo.validUntil, now)) return false;
  if (!isPromoQuotaAvailable(promo)) return false;
  return true;
}

export function computePromoRawDiscount(
  promo: EvaluablePromotion,
  baseAmount: bigint,
): bigint {
  if (baseAmount <= 0n) return 0n;

  if (promo.discountType === 'free_delivery') {
    const subsidy = promo.maximumDeliverySubsidy ?? baseAmount;
    return baseAmount < subsidy ? baseAmount : subsidy;
  }

  if (promo.discountType === 'fixed') {
    const val = promo.discountValue < 0n ? 0n : promo.discountValue;
    return val < baseAmount ? val : baseAmount;
  }

  if (promo.discountType === 'percentage') {
    const pct = promo.discountValue < 0n ? 0n : promo.discountValue > 100n ? 100n : promo.discountValue;
    let calculated = (baseAmount * pct) / 100n;
    if (
      promo.maximumDiscount !== null &&
      promo.maximumDiscount !== undefined &&
      calculated > promo.maximumDiscount
    ) {
      calculated = promo.maximumDiscount;
    }
    return calculated < baseAmount ? calculated : baseAmount;
  }

  return 0n;
}

function minBigInt(a: bigint, b: bigint): bigint {
  return a < b ? a : b;
}

function pickBestPromo(
  candidates: EvaluablePromotion[],
  subtotal: bigint,
  deliveryFee: bigint = subtotal,
): { promo: EvaluablePromotion; amount: bigint } | null {
  let best: { promo: EvaluablePromotion; amount: bigint } | null = null;
  for (const promo of candidates) {
    const baseAmount =
      promo.discountType === 'free_delivery' || promo.promoType === 'delivery'
        ? deliveryFee
        : subtotal;
    const amount = minBigInt(baseAmount, computePromoRawDiscount(promo, baseAmount));
    if (amount <= 0n) continue;
    if (!best || amount > best.amount) {
      best = { promo, amount };
    }
  }
  return best;
}

function matchesBatchRequirement(
  promo: EvaluablePromotion,
  poBatchId: string | null | undefined,
): boolean {
  if (!promo.poBatchId) return true;
  return Boolean(poBatchId && promo.poBatchId === poBatchId);
}

function matchesCourierRequirement(
  promo: EvaluablePromotion,
  orderType: 'delivery' | 'pickup',
  deliveryType: string,
): boolean {
  if (!promo.applicableCourier || promo.applicableCourier === 'all') {
    return true;
  }
  return orderType === 'delivery' && promo.applicableCourier === deliveryType;
}

export function evaluatePromotionsStacking(
  input: EvaluatePromotionsInput,
  sourcePromos: EvaluablePromotion[],
  now = new Date(),
): EvaluatePromotionsResult {
  const subtotal = input.subtotal < 0n ? 0n : input.subtotal;
  const deliveryFee =
    input.orderType === 'delivery' && input.deliveryFee > 0n ? input.deliveryFee : 0n;

  const isCustomerLimitReached = (promo: EvaluablePromotion): boolean =>
    promo.maxUsesPerCustomer !== null &&
    promo.maxUsesPerCustomer !== undefined &&
    (input.customerUsageByPromoId?.get(promo.id) ?? 0) >= promo.maxUsesPerCustomer;

  const usablePromos = sourcePromos.filter(
    (p) => isPromoCurrentlyUsable(p, now) && (p.promoType === 'voucher' || !isCustomerLimitReached(p)),
  );

  let voucherError: string | null = null;
  let eligibleVoucher: EvaluablePromotion | null = null;
  let rawVoucherAmount = 0n;

  const trimmedCode = normalizePromoCode(input.voucherCode);
  if (trimmedCode) {
    const matchedRaw = sourcePromos.find(
      (p) =>
        p.promoType === 'voucher' &&
        typeof p.code === 'string' &&
        normalizePromoCode(p.code) === trimmedCode,
    );

    if (!matchedRaw || !matchedRaw.isActive) {
      voucherError = 'Kode promo tidak ditemukan atau sedang nonaktif.';
    } else if (
      isPromoExpiredByDate(matchedRaw.validUntil, now) ||
      (matchedRaw.endsAt && matchedRaw.endsAt <= now) ||
      (matchedRaw.startsAt && matchedRaw.startsAt > now)
    ) {
      voucherError = `Kode promo ${matchedRaw.code} sudah berakhir masa berlakunya.`;
    } else if (!isPromoQuotaAvailable(matchedRaw)) {
      voucherError = `Kuota penggunaan kode promo ${matchedRaw.code} sudah habis.`;
    } else if (isCustomerLimitReached(matchedRaw)) {
      voucherError = `Batas penggunaan kode promo ${matchedRaw.code} per pelanggan (${matchedRaw.maxUsesPerCustomer}x) telah tercapai.`;
    } else if (!matchesBatchRequirement(matchedRaw, input.poBatchId)) {
      voucherError = `Kode promo ${matchedRaw.code} khusus untuk pesanan Pre-Order batch tertentu.`;
    } else if (matchedRaw.discountType === 'free_delivery' && input.orderType === 'pickup') {
      voucherError = `Kode promo ${matchedRaw.code} hanya berlaku untuk pesanan pengantaran (delivery).`;
    } else if (!matchesCourierRequirement(matchedRaw, input.orderType, input.deliveryType)) {
      const courierLabel =
        matchedRaw.applicableCourier === 'cafe_courier'
          ? 'Kurir Kafe'
          : matchedRaw.applicableCourier || 'metode pengiriman tertentu';
      voucherError = `Kode promo ${matchedRaw.code} hanya berlaku untuk pengantaran via ${courierLabel}.`;
    } else if (
      matchedRaw.targetPaymentMethod &&
      matchedRaw.targetPaymentMethod !== input.paymentMethodCode
    ) {
      voucherError = `Kode promo ${matchedRaw.code} tidak berlaku untuk metode pembayaran yang dipilih.`;
    } else if (subtotal < matchedRaw.minimumSubtotal) {
      voucherError = `Minimal belanja Rp ${matchedRaw.minimumSubtotal.toLocaleString('id-ID')} untuk kode ${matchedRaw.code}.`;
    } else {
      eligibleVoucher = matchedRaw;
      const baseForVoucher =
        matchedRaw.discountType === 'free_delivery' ? deliveryFee : subtotal;
      rawVoucherAmount = minBigInt(
        baseForVoucher,
        computePromoRawDiscount(matchedRaw, baseForVoucher),
      );
    }
  }

  const eligiblePaymentPromos = usablePromos.filter(
    (p) =>
      p.promoType === 'payment_method' &&
      p.targetPaymentMethod === input.paymentMethodCode &&
      matchesBatchRequirement(p, input.poBatchId) &&
      matchesCourierRequirement(p, input.orderType, input.deliveryType) &&
      (p.discountType !== 'free_delivery' || (input.orderType === 'delivery' && deliveryFee > 0n)) &&
      subtotal >= p.minimumSubtotal,
  );

  const eligibleDeliveryPromos =
    input.orderType === 'delivery' && deliveryFee > 0n
      ? usablePromos.filter(
          (p) =>
            p.promoType === 'delivery' &&
            matchesBatchRequirement(p, input.poBatchId) &&
            matchesCourierRequirement(p, input.orderType, input.deliveryType) &&
            (!p.targetPaymentMethod || p.targetPaymentMethod === input.paymentMethodCode) &&
            subtotal >= p.minimumSubtotal,
        )
      : [];

  const eligibleExitPromos = input.exitIntentClaimed
    ? usablePromos.filter(
        (p) =>
          p.promoType === 'exit_intent' &&
          matchesBatchRequirement(p, input.poBatchId) &&
          matchesCourierRequirement(p, input.orderType, input.deliveryType) &&
          (!p.targetPaymentMethod || p.targetPaymentMethod === input.paymentMethodCode) &&
          (p.discountType !== 'free_delivery' ||
            (input.orderType === 'delivery' && deliveryFee > 0n)) &&
          subtotal >= p.minimumSubtotal,
      )
    : [];

  let chosenPayment: { promo: EvaluablePromotion; amount: bigint } | null = null;
  let chosenDelivery: { promo: EvaluablePromotion; amount: bigint } | null = null;
  let chosenExitIntent: { promo: EvaluablePromotion; amount: bigint } | null = null;

  if (eligibleVoucher) {
    if (eligibleVoucher.isStackable) {
      chosenPayment = pickBestPromo(
        eligiblePaymentPromos.filter((p) => p.isStackable),
        subtotal,
        deliveryFee,
      );
      chosenDelivery = pickBestPromo(
        eligibleDeliveryPromos.filter((p) => p.isStackable),
        subtotal,
        deliveryFee,
      );
      chosenExitIntent = pickBestPromo(
        eligibleExitPromos.filter((p) => p.isStackable),
        subtotal,
        deliveryFee,
      );
    } else {
      // Non-stackable voucher excludes all other promos (including exit_intent)
      chosenPayment = null;
      chosenDelivery = null;
      chosenExitIntent = null;
    }
  } else {
    const stackablePayment = pickBestPromo(
      eligiblePaymentPromos.filter((p) => p.isStackable),
      subtotal,
      deliveryFee,
    );
    const stackableDelivery = pickBestPromo(
      eligibleDeliveryPromos.filter((p) => p.isStackable),
      subtotal,
      deliveryFee,
    );
    const stackableExit = pickBestPromo(
      eligibleExitPromos.filter((p) => p.isStackable),
      subtotal,
      deliveryFee,
    );
    const isPaymentFreeDeliv = stackablePayment?.promo.discountType === 'free_delivery';
    const isExitFreeDeliv = stackableExit?.promo.discountType === 'free_delivery';
    const stackableProductTotal = minBigInt(
      subtotal,
      (isPaymentFreeDeliv ? 0n : (stackablePayment?.amount ?? 0n)) +
        (isExitFreeDeliv ? 0n : (stackableExit?.amount ?? 0n)),
    );
    const stackableDeliveryTotal = minBigInt(
      deliveryFee,
      (stackableDelivery?.amount ?? 0n) +
        (isPaymentFreeDeliv ? (stackablePayment?.amount ?? 0n) : 0n) +
        (isExitFreeDeliv ? (stackableExit?.amount ?? 0n) : 0n),
    );
    const stackableTotal = stackableProductTotal + stackableDeliveryTotal;

    const bestExclusivePayment = pickBestPromo(
      eligiblePaymentPromos.filter((p) => !p.isStackable),
      subtotal,
      deliveryFee,
    );
    const bestExclusiveDelivery = pickBestPromo(
      eligibleDeliveryPromos.filter((p) => !p.isStackable),
      subtotal,
      deliveryFee,
    );
    const bestExclusiveExit = pickBestPromo(
      eligibleExitPromos.filter((p) => !p.isStackable),
      subtotal,
      deliveryFee,
    );

    const exclusiveCandidates: Array<{
      kind: 'payment' | 'delivery' | 'exit';
      pick: { promo: EvaluablePromotion; amount: bigint };
    }> = [];
    if (bestExclusivePayment) {
      exclusiveCandidates.push({ kind: 'payment', pick: bestExclusivePayment });
    }
    if (bestExclusiveDelivery) {
      exclusiveCandidates.push({ kind: 'delivery', pick: bestExclusiveDelivery });
    }
    if (bestExclusiveExit) {
      exclusiveCandidates.push({ kind: 'exit', pick: bestExclusiveExit });
    }

    let bestExclusive: (typeof exclusiveCandidates)[number] | null = null;
    for (const candidate of exclusiveCandidates) {
      if (!bestExclusive || candidate.pick.amount > bestExclusive.pick.amount) {
        bestExclusive = candidate;
      }
    }

    if (bestExclusive && bestExclusive.pick.amount > stackableTotal) {
      chosenPayment = bestExclusive.kind === 'payment' ? bestExclusive.pick : null;
      chosenDelivery = bestExclusive.kind === 'delivery' ? bestExclusive.pick : null;
      chosenExitIntent = bestExclusive.kind === 'exit' ? bestExclusive.pick : null;
    } else {
      chosenPayment = stackablePayment;
      chosenDelivery = stackableDelivery;
      chosenExitIntent = stackableExit;
    }
  }

  // Cap product discounts sequentially so total never exceeds subtotal
  let remainingSubtotal = subtotal;
  let remainingDeliveryFee = deliveryFee;

  let voucherDiscount = 0n;
  let voucherDeliveryDiscount = 0n;
  if (eligibleVoucher) {
    if (eligibleVoucher.discountType === 'free_delivery') {
      voucherDeliveryDiscount = minBigInt(remainingDeliveryFee, rawVoucherAmount);
      remainingDeliveryFee -= voucherDeliveryDiscount;
    } else {
      voucherDiscount = minBigInt(remainingSubtotal, rawVoucherAmount);
      remainingSubtotal -= voucherDiscount;
    }
  }

  let paymentMethodDiscount = 0n;
  let paymentDeliveryDiscount = 0n;
  if (chosenPayment) {
    if (chosenPayment.promo.discountType === 'free_delivery') {
      paymentDeliveryDiscount = minBigInt(remainingDeliveryFee, chosenPayment.amount);
      remainingDeliveryFee -= paymentDeliveryDiscount;
    } else {
      paymentMethodDiscount = minBigInt(remainingSubtotal, chosenPayment.amount);
      remainingSubtotal -= paymentMethodDiscount;
    }
  }

  let exitIntentDiscount = 0n;
  let exitDeliveryDiscount = 0n;
  if (chosenExitIntent) {
    if (chosenExitIntent.promo.discountType === 'free_delivery') {
      exitDeliveryDiscount = minBigInt(remainingDeliveryFee, chosenExitIntent.amount);
      remainingDeliveryFee -= exitDeliveryDiscount;
    } else {
      exitIntentDiscount = minBigInt(remainingSubtotal, chosenExitIntent.amount);
      remainingSubtotal -= exitIntentDiscount;
    }
  }

  const deliveryPromoDiscount = chosenDelivery
    ? minBigInt(remainingDeliveryFee, chosenDelivery.amount)
    : 0n;

  const deliveryDiscount =
    voucherDeliveryDiscount + paymentDeliveryDiscount + exitDeliveryDiscount + deliveryPromoDiscount;
  const productDiscountTotal = voucherDiscount + paymentMethodDiscount + exitIntentDiscount;
  const totalDiscount = productDiscountTotal + deliveryDiscount;

  const appliedPromos: AppliedPromoItem[] = [];
  if (eligibleVoucher && (voucherDiscount > 0n || voucherDeliveryDiscount > 0n)) {
    appliedPromos.push({
      id: eligibleVoucher.id,
      code: eligibleVoucher.code,
      name: eligibleVoucher.name,
      promoType: eligibleVoucher.promoType,
      discountAmount: voucherDiscount + voucherDeliveryDiscount,
      isStackable: eligibleVoucher.isStackable,
    });
  }
  if (chosenPayment && (paymentMethodDiscount > 0n || paymentDeliveryDiscount > 0n)) {
    appliedPromos.push({
      id: chosenPayment.promo.id,
      code: chosenPayment.promo.code,
      name: chosenPayment.promo.name,
      promoType: chosenPayment.promo.promoType,
      discountAmount: paymentMethodDiscount + paymentDeliveryDiscount,
      isStackable: chosenPayment.promo.isStackable,
    });
  }
  if (chosenDelivery && deliveryPromoDiscount > 0n) {
    appliedPromos.push({
      id: chosenDelivery.promo.id,
      code: chosenDelivery.promo.code,
      name: chosenDelivery.promo.name,
      promoType: chosenDelivery.promo.promoType,
      discountAmount: deliveryPromoDiscount,
      isStackable: chosenDelivery.promo.isStackable,
    });
  }
  if (chosenExitIntent && (exitIntentDiscount > 0n || exitDeliveryDiscount > 0n)) {
    appliedPromos.push({
      id: chosenExitIntent.promo.id,
      code: chosenExitIntent.promo.code,
      name: chosenExitIntent.promo.name,
      promoType: chosenExitIntent.promo.promoType,
      discountAmount: exitIntentDiscount + exitDeliveryDiscount,
      isStackable: chosenExitIntent.promo.isStackable,
    });
  }

  return {
    voucherDiscount,
    paymentMethodDiscount,
    deliveryDiscount,
    exitIntentDiscount,
    productDiscountTotal,
    totalDiscount,
    appliedPromos,
    appliedVoucher: eligibleVoucher,
    voucherError,
  };
}
