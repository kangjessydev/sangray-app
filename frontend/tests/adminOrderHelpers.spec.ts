import { describe, expect, it } from 'vitest';
import {
  getAdminPaymentMethodText,
  getOrderDeliveryType,
  isPayOnFulfillmentOrder,
} from '@/utils/adminOrderHelpers';

describe('Fase 1B Batch 4 — ADR-013 adminOrderHelpers [INS-1B-04]', () => {
  it('isPayOnFulfillmentOrder membaca archetype snapshot lebih dulu lalu fallback ke kode legacy', () => {
    expect(
      isPayOnFulfillmentOrder({
        paymentMethodCodeSnapshot: 'cod_outlet',
        paymentMethodSnapshot: { archetype: 'pay_on_fulfillment' },
      }),
    ).toBe(true);

    expect(
      isPayOnFulfillmentOrder({
        paymentMethodCodeSnapshot: 'cash',
        paymentMethodSnapshot: { archetype: 'qr_image' },
      }),
    ).toBe(false);

    expect(
      isPayOnFulfillmentOrder({
        paymentMethodCodeSnapshot: 'bank_custom',
        paymentMethodSnapshot: { archetype: 'account_transfer' },
      }),
    ).toBe(false);

    expect(isPayOnFulfillmentOrder({ paymentMethodCodeSnapshot: 'cash' })).toBe(true);
    expect(isPayOnFulfillmentOrder({ paymentMethodCodeSnapshot: 'cash_pickup' })).toBe(true);
    expect(isPayOnFulfillmentOrder({ paymentMethodCodeSnapshot: 'gopay_qris' })).toBe(false);
  });

  it('getOrderDeliveryType membaca pricingRuleSnapshot.fulfillmentKind sesuai ADR-013', () => {
    expect(
      getOrderDeliveryType({
        orderType: 'delivery',
        delivery: {
          deliveryType: 'kurir_kafe',
          pricingRuleSnapshot: { fulfillmentKind: 'internal_courier' },
        },
      }),
    ).toBe('cafe_courier');

    expect(
      getOrderDeliveryType({
        orderType: 'delivery',
        delivery: {
          deliveryType: 'lalamove_instant',
          pricingRuleSnapshot: { fulfillmentKind: 'external_courier' },
        },
      }),
    ).toBe('gosend_estimate');

    expect(
      getOrderDeliveryType({
        orderType: 'delivery',
        delivery: {
          deliveryType: 'pickup_custom',
          pricingRuleSnapshot: { fulfillmentKind: 'pickup' },
        },
      }),
    ).toBeNull();

    // Legacy fallback tanpa fulfillmentKind
    expect(
      getOrderDeliveryType({
        orderType: 'delivery',
        delivery: { deliveryType: 'gosend_instant' },
      }),
    ).toBe('gosend_estimate');

    expect(
      getOrderDeliveryType({
        orderType: 'delivery',
        delivery: { deliveryType: 'kurir_kafe' },
      }),
    ).toBe('cafe_courier');
  });

  it('getAdminPaymentMethodText mengenali cash_pickup', () => {
    expect(getAdminPaymentMethodText('cash_pickup')).toBe('Bayar di Kasir (Pickup)');
  });
});
