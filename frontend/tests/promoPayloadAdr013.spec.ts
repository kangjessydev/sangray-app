import { describe, expect, it } from 'vitest';
import {
  buildAdminPromoPatchPayload,
  buildAdminPromoPayload,
  type V2PromoRule,
} from '@/utils/promoStorage';
import { formatTargetSummary } from '@/composables/useAdminPromos';

function makePromoRule(overrides: Partial<V2PromoRule>): V2PromoRule {
  return {
    id: 'p-1',
    code: 'PROMO1',
    title: 'Promo Uji',
    description: '',
    promoType: 'delivery',
    discountType: 'fixed',
    discountValue: 5000,
    maxDiscountAmount: null,
    minSubtotal: 0,
    isStackable: true,
    targetPaymentMethod: null,
    targetDeliveryType: null,
    countdownSeconds: 300,
    isActive: true,
    createdAt: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

describe('Fase 1C Batch 3 — Frontend ADR-013 Promo & Payment Sync [INS-1C-01][INS-1C-06]', () => {
  it('[INS-1C-01] buildAdminPromoPayload & buildAdminPromoPatchPayload mempertahankan kode kurir dinamis ADR-013', () => {
    const baseInput = {
      code: 'ONGKIRGRAB',
      title: 'Diskon Grab Express',
      description: 'Potongan ongkir',
      promoType: 'delivery' as const,
      discountType: 'fixed' as const,
      discountValue: 5000,
      maxDiscountAmount: null,
      minSubtotal: 20000,
      isStackable: true,
      targetPaymentMethod: null,
      targetDeliveryType: 'grab_express',
      countdownSeconds: 300,
      isActive: true,
    };

    const grabPayload = buildAdminPromoPayload(baseInput);
    expect(grabPayload.applicableCourier).toBe('grab_express');

    const kurirKafePayload = buildAdminPromoPayload({
      ...baseInput,
      targetDeliveryType: 'kurir_kafe',
    });
    expect(kurirKafePayload.applicableCourier).toBe('kurir_kafe');

    const patchDynamic = buildAdminPromoPatchPayload({ targetDeliveryType: 'lalamove_instant' });
    expect(patchDynamic.applicableCourier).toBe('lalamove_instant');

    const patchAll = buildAdminPromoPatchPayload({ targetDeliveryType: null });
    expect(patchAll.applicableCourier).toBe('all');
  });

  it('[INS-1C-06] formatTargetSummary menampilkan kode pengiriman & pembayaran dinamis ADR-013 secara informatif', () => {
    expect(
      formatTargetSummary(
        makePromoRule({ promoType: 'delivery', targetDeliveryType: 'grab_express' }),
      ),
    ).toBe('Target: GRAB EXPRESS');

    expect(
      formatTargetSummary(
        makePromoRule({ promoType: 'payment_method', targetPaymentMethod: 'ovo_merchant' }),
      ),
    ).toBe('Target: OVO MERCHANT');

    expect(
      formatTargetSummary(
        makePromoRule({ promoType: 'payment_method', targetPaymentMethod: 'cash_pickup' }),
      ),
    ).toBe('Target: Bayar di Kasir');
  });
});
