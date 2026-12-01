import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { deliveryQuoteSchema } from '../pricing/pricing.dto';
import {
  autoApplicablePromotionSchema,
  createPromotionSchema,
  evaluatePromotionsSchema,
  updatePromotionSchema,
} from './promotions.dto';
import {
  EvaluablePromotion,
  evaluatePromotionsStacking,
  isPromoExpiredByDate,
  isPromoQuotaAvailable,
} from './promotions.helper';

const BASE_NOW = new Date('2026-11-21T05:00:00.000Z'); // 2026-11-21 12:00 WIB

const SAMPLE_PROMOS: EvaluablePromotion[] = [
  {
    id: 'p-soreang5',
    name: 'Diskon Warga Soreang Rp 5rb',
    code: 'SOREANG5',
    promoType: 'voucher',
    discountType: 'fixed',
    discountValue: 5000n,
    minimumSubtotal: 0n,
    isStackable: true,
    applicableCourier: 'all',
    validUntil: null,
    isActive: true,
  },
  {
    id: 'p-ngopihemat',
    name: 'Ngopi Hemat Rp 10rb (Eksklusif)',
    code: 'NGOPIHEMAT',
    promoType: 'voucher',
    discountType: 'fixed',
    discountValue: 10000n,
    minimumSubtotal: 50000n,
    isStackable: false,
    applicableCourier: 'all',
    validUntil: '2026-12-31',
    isActive: true,
  },
  {
    id: 'p-expired',
    name: 'Promo Kedaluwarsa',
    code: 'EXPIRED2026',
    promoType: 'voucher',
    discountType: 'fixed',
    discountValue: 15000n,
    minimumSubtotal: 0n,
    isStackable: true,
    applicableCourier: 'all',
    validUntil: '2026-11-20',
    isActive: true,
  },
  {
    id: 'p-qris2rb',
    name: 'Otomatis Hemat QRIS Rp 2rb',
    code: 'QRIS2RB',
    promoType: 'payment_method',
    discountType: 'fixed',
    discountValue: 2000n,
    minimumSubtotal: 25000n,
    isStackable: true,
    targetPaymentMethod: 'gopay_qris',
    applicableCourier: 'all',
    validUntil: null,
    isActive: true,
  },
  {
    id: 'p-ongkir5rb',
    name: 'Subsidi Ongkir Rp 5rb',
    code: 'ONGKIR5RB',
    promoType: 'delivery',
    discountType: 'fixed',
    discountValue: 5000n,
    minimumSubtotal: 40000n,
    isStackable: true,
    applicableCourier: 'all',
    validUntil: '2026-12-31',
    isActive: true,
  },
  {
    id: 'p-exit3rb',
    name: 'Jangan Pergi! Ekstra Rp 3rb',
    code: 'JADIBELI3RB',
    promoType: 'exit_intent',
    discountType: 'fixed',
    discountValue: 3000n,
    minimumSubtotal: 20000n,
    isStackable: true,
    applicableCourier: 'all',
    validUntil: null,
    isActive: true,
  },
];

describe('Promotions Stacking V2 (Pure Logic)', () => {
  it('menggabungkan voucher stackable + payment_method + delivery + exit_intent', () => {
    const res = evaluatePromotionsStacking(
      {
        subtotal: 60000n,
        deliveryFee: 8000n,
        orderType: 'delivery',
        deliveryType: 'cafe_courier',
        paymentMethodCode: 'gopay_qris',
        voucherCode: 'soreang5',
        exitIntentClaimed: true,
      },
      SAMPLE_PROMOS,
      BASE_NOW,
    );

    assert.equal(res.voucherError, null);
    assert.equal(res.voucherDiscount, 5000n);
    assert.equal(res.paymentMethodDiscount, 2000n);
    assert.equal(res.deliveryDiscount, 5000n);
    assert.equal(res.exitIntentDiscount, 3000n);
    assert.equal(res.productDiscountTotal, 10000n);
    assert.equal(res.totalDiscount, 15000n);
    assert.equal(res.appliedPromos.length, 4);
  });

  it('voucher non-stackable (eksklusif) memblokir promo otomatis payment_method & delivery', () => {
    const res = evaluatePromotionsStacking(
      {
        subtotal: 60000n,
        deliveryFee: 8000n,
        orderType: 'delivery',
        deliveryType: 'cafe_courier',
        paymentMethodCode: 'gopay_qris',
        voucherCode: 'NGOPIHEMAT',
        exitIntentClaimed: false,
      },
      SAMPLE_PROMOS,
      BASE_NOW,
    );

    assert.equal(res.voucherError, null);
    assert.equal(res.voucherDiscount, 10000n);
    assert.equal(res.paymentMethodDiscount, 0n);
    assert.equal(res.deliveryDiscount, 0n);
    assert.equal(res.totalDiscount, 10000n);
    assert.equal(res.appliedPromos.length, 1);
  });

  it('menolak promo kedaluwarsa (validUntil < today WIB)', () => {
    assert.equal(isPromoExpiredByDate('2026-11-20', BASE_NOW), true);
    assert.equal(isPromoExpiredByDate('2026-11-21', BASE_NOW), false);
    assert.equal(isPromoExpiredByDate(null, BASE_NOW), false);

    const res = evaluatePromotionsStacking(
      {
        subtotal: 60000n,
        deliveryFee: 5000n,
        orderType: 'delivery',
        deliveryType: 'cafe_courier',
        paymentMethodCode: 'cash',
        voucherCode: 'EXPIRED2026',
        exitIntentClaimed: false,
      },
      SAMPLE_PROMOS,
      BASE_NOW,
    );

    assert.equal(res.voucherDiscount, 0n);
    assert.equal(res.appliedVoucher, null);
    assert.ok(res.voucherError?.includes('berakhir'));
  });

  it('memastikan total diskon produk tidak melebihi subtotal dan diskon ongkir tidak melebihi ongkir', () => {
    const bigPromos: EvaluablePromotion[] = [
      {
        id: 'p-big-voucher',
        name: 'Voucher Jumbo',
        code: 'JUMBO',
        promoType: 'voucher',
        discountType: 'fixed',
        discountValue: 18000n,
        minimumSubtotal: 0n,
        isStackable: true,
        applicableCourier: 'all',
        isActive: true,
      },
      {
        id: 'p-big-qris',
        name: 'QRIS Jumbo',
        code: 'QRISJUMBO',
        promoType: 'payment_method',
        discountType: 'fixed',
        discountValue: 10000n,
        minimumSubtotal: 0n,
        isStackable: true,
        targetPaymentMethod: 'gopay_qris',
        applicableCourier: 'all',
        isActive: true,
      },
      {
        id: 'p-big-del',
        name: 'Ongkir Jumbo',
        code: 'ONGKIRJUMBO',
        promoType: 'delivery',
        discountType: 'fixed',
        discountValue: 15000n,
        minimumSubtotal: 0n,
        isStackable: true,
        applicableCourier: 'all',
        isActive: true,
      },
    ];

    const res = evaluatePromotionsStacking(
      {
        subtotal: 20000n,
        deliveryFee: 5000n,
        orderType: 'delivery',
        deliveryType: 'cafe_courier',
        paymentMethodCode: 'gopay_qris',
        voucherCode: 'JUMBO',
        exitIntentClaimed: false,
      },
      bigPromos,
      BASE_NOW,
    );

    assert.equal(res.voucherDiscount, 18000n);
    assert.equal(res.paymentMethodDiscount, 2000n);
    assert.equal(res.productDiscountTotal, 20000n);
    assert.equal(res.deliveryDiscount, 5000n);
    assert.equal(res.totalDiscount, 25000n);
  });

  it('memvalidasi DTO V2 createPromotionSchema dan evaluatePromotionsSchema', () => {
    const validCreate = createPromotionSchema.safeParse({
      name: 'Hemat QRIS',
      code: 'qris2rb',
      description: 'Diskon QRIS',
      promoType: 'payment_method',
      discountType: 'fixed',
      discountValue: '2000',
      minimumSubtotal: '25000',
      isStackable: true,
      targetPaymentMethod: 'gopay_qris',
      countdownSeconds: 300,
      validUntil: '2026-12-31',
      terms: 'Minimal belanja 25rb',
      howToUse: 'Pilih QRIS saat checkout',
    });
    assert.equal(validCreate.success, true);

    const invalidDate = createPromotionSchema.safeParse({
      name: 'Invalid Date',
      code: 'BADDATE',
      discountType: 'fixed',
      discountValue: 1000,
      validUntil: '31-12-2026',
    });
    assert.equal(invalidDate.success, false);

    const validEval = evaluatePromotionsSchema.safeParse({
      subtotal: '50000',
      deliveryFee: '5000',
      orderType: 'delivery',
      deliveryType: 'cafe_courier',
      paymentMethodCode: 'gopay_qris',
      voucherCode: 'SOREANG5',
      exitIntentClaimed: true,
    });
    assert.equal(validEval.success, true);
  });

  it('[Fix-4 / F-H08] exit_intent tidak boleh menembus voucher non-stackable (isStackable: false)', () => {
    const res = evaluatePromotionsStacking(
      {
        subtotal: 60000n,
        deliveryFee: 8000n,
        orderType: 'delivery',
        deliveryType: 'cafe_courier',
        paymentMethodCode: 'gopay_qris',
        voucherCode: 'NGOPIHEMAT',
        exitIntentClaimed: true,
      },
      SAMPLE_PROMOS,
      BASE_NOW,
    );

    assert.equal(res.voucherError, null);
    assert.equal(res.voucherDiscount, 10000n);
    assert.equal(res.paymentMethodDiscount, 0n);
    assert.equal(res.deliveryDiscount, 0n);
    assert.equal(res.exitIntentDiscount, 0n);
    assert.equal(res.totalDiscount, 10000n);
    assert.equal(res.appliedPromos.length, 1);
  });

  it('[Fix-4 / F-H08] exit_intent non-stackable tidak di-stack dengan voucher stackable & berkompetisi adil tanpa voucher', () => {
    const exclusiveExitPromo: EvaluablePromotion = {
      id: 'p-exit-exclusive',
      name: 'Exit Intent Eksklusif Rp 15rb',
      code: 'EXIT15RB',
      promoType: 'exit_intent',
      discountType: 'fixed',
      discountValue: 15000n,
      minimumSubtotal: 20000n,
      isStackable: false,
      applicableCourier: 'all',
      isActive: true,
    };
    const promosWithExclusiveExit = [
      ...SAMPLE_PROMOS.filter((p) => p.promoType !== 'exit_intent'),
      exclusiveExitPromo,
    ];

    // 1. Bersama voucher stackable -> exit_intent non-stackable tidak boleh ikut di-stack
    const withVoucher = evaluatePromotionsStacking(
      {
        subtotal: 60000n,
        deliveryFee: 8000n,
        orderType: 'delivery',
        deliveryType: 'cafe_courier',
        paymentMethodCode: 'gopay_qris',
        voucherCode: '  soreang5  ',
        exitIntentClaimed: true,
      },
      promosWithExclusiveExit,
      BASE_NOW,
    );
    assert.equal(withVoucher.voucherDiscount, 5000n);
    assert.equal(withVoucher.paymentMethodDiscount, 2000n);
    assert.equal(withVoucher.deliveryDiscount, 5000n);
    assert.equal(withVoucher.exitIntentDiscount, 0n);
    assert.ok(withVoucher.appliedPromos.every((p) => p.isStackable));

    // 2. Tanpa voucher -> exit_intent eksklusif (15rb) mengalahkan kombinasi stackable (2rb + 5rb = 7rb) tanpa di-stack
    const withoutVoucher = evaluatePromotionsStacking(
      {
        subtotal: 60000n,
        deliveryFee: 8000n,
        orderType: 'delivery',
        deliveryType: 'cafe_courier',
        paymentMethodCode: 'gopay_qris',
        exitIntentClaimed: true,
      },
      promosWithExclusiveExit,
      BASE_NOW,
    );
    assert.equal(withoutVoucher.exitIntentDiscount, 15000n);
    assert.equal(withoutVoucher.paymentMethodDiscount, 0n);
    assert.equal(withoutVoucher.deliveryDiscount, 0n);
    assert.equal(withoutVoucher.totalDiscount, 15000n);
    assert.equal(withoutVoucher.appliedPromos.length, 1);
  });

  it('[Fix-4 / F-C05] menolak free_delivery pada pickup, validasi poBatchId, targetPaymentMethod, dan kuota habis', () => {
    const batchId = '11111111-1111-4111-8111-111111111111';
    const specialPromos: EvaluablePromotion[] = [
      {
        id: 'p-freedel',
        name: 'Gratis Ongkir',
        code: 'FREEONGKIR',
        promoType: 'voucher',
        discountType: 'free_delivery',
        discountValue: 0n,
        minimumSubtotal: 0n,
        maximumDeliverySubsidy: 10000n,
        isStackable: true,
        applicableCourier: 'all',
        isActive: true,
      },
      {
        id: 'p-pobatch',
        name: 'Diskon PO Batch',
        code: 'POBATCH5',
        promoType: 'voucher',
        discountType: 'fixed',
        discountValue: 5000n,
        minimumSubtotal: 0n,
        poBatchId: batchId,
        isStackable: true,
        applicableCourier: 'all',
        isActive: true,
      },
      {
        id: 'p-quota-full',
        name: 'Kuota Habis',
        code: 'HABIS10',
        promoType: 'voucher',
        discountType: 'fixed',
        discountValue: 10000n,
        minimumSubtotal: 0n,
        usageLimit: 10,
        usageCount: 10,
        isStackable: true,
        applicableCourier: 'all',
        isActive: true,
      },
      {
        id: 'p-pay-only',
        name: 'Khusus Transfer Bank',
        code: 'BANKONLY',
        promoType: 'voucher',
        discountType: 'fixed',
        discountValue: 7000n,
        minimumSubtotal: 0n,
        targetPaymentMethod: 'bank_transfer',
        isStackable: true,
        applicableCourier: 'all',
        isActive: true,
      },
    ];

    assert.equal(isPromoQuotaAvailable({ usageLimit: 10, usageCount: 10 }), false);
    assert.equal(isPromoQuotaAvailable({ usageLimit: 10, usageCount: 9 }), true);
    assert.equal(isPromoQuotaAvailable({ usageLimit: null, usageCount: 99 }), true);

    // free_delivery ditolak di pickup
    const freeDelPickup = evaluatePromotionsStacking(
      {
        subtotal: 50000n,
        deliveryFee: 0n,
        orderType: 'pickup',
        deliveryType: 'cafe_courier',
        paymentMethodCode: 'gopay_qris',
        voucherCode: 'freeongkir',
      },
      specialPromos,
      BASE_NOW,
    );
    assert.equal(freeDelPickup.appliedVoucher, null);
    assert.ok(freeDelPickup.voucherError?.includes('pengantaran'));

    // poBatchId tidak cocok ditolak, cocok diterima
    const wrongBatch = evaluatePromotionsStacking(
      {
        subtotal: 50000n,
        deliveryFee: 5000n,
        orderType: 'delivery',
        deliveryType: 'cafe_courier',
        paymentMethodCode: 'gopay_qris',
        voucherCode: 'pobatch5',
      },
      specialPromos,
      BASE_NOW,
    );
    assert.equal(wrongBatch.appliedVoucher, null);
    assert.ok(wrongBatch.voucherError?.includes('Pre-Order'));

    const rightBatch = evaluatePromotionsStacking(
      {
        subtotal: 50000n,
        deliveryFee: 5000n,
        orderType: 'delivery',
        deliveryType: 'cafe_courier',
        paymentMethodCode: 'gopay_qris',
        voucherCode: 'pobatch5',
        poBatchId: batchId,
      },
      specialPromos,
      BASE_NOW,
    );
    assert.equal(rightBatch.voucherError, null);
    assert.equal(rightBatch.voucherDiscount, 5000n);

    // Kuota habis ditolak
    const quotaFull = evaluatePromotionsStacking(
      {
        subtotal: 50000n,
        deliveryFee: 5000n,
        orderType: 'delivery',
        deliveryType: 'cafe_courier',
        paymentMethodCode: 'gopay_qris',
        voucherCode: 'HABIS10',
      },
      specialPromos,
      BASE_NOW,
    );
    assert.equal(quotaFull.appliedVoucher, null);
    assert.ok(quotaFull.voucherError?.includes('Kuota'));

    // targetPaymentMethod tidak cocok ditolak
    const wrongPay = evaluatePromotionsStacking(
      {
        subtotal: 50000n,
        deliveryFee: 5000n,
        orderType: 'delivery',
        deliveryType: 'cafe_courier',
        paymentMethodCode: 'cash',
        voucherCode: 'BANKONLY',
      },
      specialPromos,
      BASE_NOW,
    );
    assert.equal(wrongPay.appliedVoucher, null);
    assert.ok(wrongPay.voucherError?.includes('metode pembayaran'));
  });

  it('[Fix-4 / F-M06] menolak percentage > 100 atau <= 0, validUntil < startsAt, dan usageLimit <= 0', () => {
    const pctOver100 = createPromotionSchema.safeParse({
      name: 'Diskon 150%',
      code: 'OVER150',
      discountType: 'percentage',
      discountValue: 150,
    });
    assert.equal(pctOver100.success, false);

    const pctZero = createPromotionSchema.safeParse({
      name: 'Diskon 0%',
      code: 'ZERO0',
      discountType: 'percentage',
      discountValue: 0,
    });
    assert.equal(pctZero.success, false);

    const pctValid = createPromotionSchema.safeParse({
      name: 'Diskon 25%',
      code: 'DISC25',
      discountType: 'percentage',
      discountValue: 25,
      usageLimit: 100,
      maxUsesPerCustomer: 2,
    });
    assert.equal(pctValid.success, true);

    const updatePctOver100 = updatePromotionSchema.safeParse({
      discountType: 'percentage',
      discountValue: 101,
    });
    assert.equal(updatePctOver100.success, false);

    const invalidValidUntil = createPromotionSchema.safeParse({
      name: 'Tanggal Terbalik',
      code: 'BACKDATE',
      discountType: 'fixed',
      discountValue: 5000,
      startsAt: '2026-12-10T00:00:00.000Z',
      validUntil: '2026-12-01',
    });
    assert.equal(invalidValidUntil.success, false);

    const invalidQuota = createPromotionSchema.safeParse({
      name: 'Kuota Nol',
      code: 'QUOTA0',
      discountType: 'fixed',
      discountValue: 5000,
      usageLimit: 0,
    });
    assert.equal(invalidQuota.success, false);
  });

  it('[Fix-4 / F-M03] menolak subtotal BigInt invalid pada deliveryQuoteSchema & autoApplicablePromotionSchema', () => {
    for (const badVal of ['abc', '-100', '12.5', -500, 12.5, Number.NaN]) {
      const q = deliveryQuoteSchema.safeParse({
        orderType: 'pickup',
        subtotal: badVal,
      });
      assert.equal(q.success, false, `deliveryQuoteSchema harus menolak subtotal=${String(badVal)}`);

      const a = autoApplicablePromotionSchema.safeParse({
        subtotal: badVal,
      });
      assert.equal(
        a.success,
        false,
        `autoApplicablePromotionSchema harus menolak subtotal=${String(badVal)}`,
      );
    }

    const validQuote = deliveryQuoteSchema.safeParse({
      orderType: 'pickup',
      subtotal: '50000',
    });
    assert.equal(validQuote.success, true);

    const validAuto = autoApplicablePromotionSchema.safeParse({
      subtotal: '50000',
      deliveryFee: '5000',
      deliveryType: 'cafe_courier',
    });
    assert.equal(validAuto.success, true);
  });
});
