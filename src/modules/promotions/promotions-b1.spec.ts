import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePromotionsStacking, EvaluablePromotion } from './promotions.helper';

function makePromo(overrides: Partial<EvaluablePromotion> & { id: string; name: string }): EvaluablePromotion {
  return {
    code: null,
    description: null,
    promoType: 'delivery',
    discountType: 'percentage',
    discountValue: 20n,
    minimumSubtotal: 0n,
    maximumDiscount: null,
    maximumDeliverySubsidy: null,
    poBatchId: null,
    applicableCourier: 'all',
    isAutoApply: true,
    isStackable: true,
    targetPaymentMethod: null,
    countdownSeconds: null,
    validUntil: null,
    terms: null,
    howToUse: null,
    usageLimit: null,
    usageCount: 0,
    maxUsesPerCustomer: null,
    startsAt: null,
    endsAt: null,
    isActive: true,
    ...overrides,
  };
}

describe('Fase B-1: Promo Financial Integrity ([RED-2B-01])', () => {
  it('[RED-2B-01a] promo ongkir persentase (promoType=delivery, discountType=percentage) dihitung dari deliveryFee, bukan subtotal', () => {
    const promo = makePromo({
      id: 'promo-deliv-pct-20',
      name: 'Diskon Ongkir 20%',
      promoType: 'delivery',
      discountType: 'percentage',
      discountValue: 20n,
    });

    const result = evaluatePromotionsStacking(
      {
        subtotal: 100_000n,
        deliveryFee: 10_000n,
        orderType: 'delivery',
        deliveryType: 'cafe_courier',
        paymentMethodCode: 'bank_transfer',
      },
      [promo],
    );

    assert.equal(result.deliveryDiscount, 2_000n);
    assert.equal(result.productDiscountTotal, 0n);
  });

  it('[RED-2B-01b] promo ongkir fixed 5.000 mengalahkan promo ongkir persentase 20% (2.000) pada ongkir 10.000 & subtotal 100.000', () => {
    const pctPromo = makePromo({
      id: 'promo-deliv-pct-20',
      name: 'Diskon Ongkir 20%',
      promoType: 'delivery',
      discountType: 'percentage',
      discountValue: 20n,
    });
    const fixedPromo = makePromo({
      id: 'promo-deliv-fixed-5k',
      name: 'Potongan Ongkir 5rb',
      promoType: 'delivery',
      discountType: 'fixed',
      discountValue: 5_000n,
    });

    const result = evaluatePromotionsStacking(
      {
        subtotal: 100_000n,
        deliveryFee: 10_000n,
        orderType: 'delivery',
        deliveryType: 'cafe_courier',
        paymentMethodCode: 'bank_transfer',
      },
      [pctPromo, fixedPromo],
    );

    assert.equal(result.deliveryDiscount, 5_000n);
    assert.equal(result.appliedPromos[0]?.id, 'promo-deliv-fixed-5k');
  });
});
