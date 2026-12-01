import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { checkoutSchema } from './orders.dto';

const VALID_PRODUCT_ID = '11111111-1111-4111-8111-111111111111';
const VALID_ADDON_ID = '22222222-2222-4222-8222-222222222222';

function makeBasePickupPayload() {
  return {
    customerName: 'Budi Santoso',
    customerPhone: '081234567890',
    orderType: 'pickup' as const,
    paymentMethodCode: 'cash' as const,
    items: [
      {
        productId: VALID_PRODUCT_ID,
        quantity: 1,
        addons: [],
      },
    ],
  };
}

describe('Checkout DTO Hardening (Fix-5)', () => {
  it('menerima payload pickup valid tanpa field tambahan', () => {
    const parsed = checkoutSchema.safeParse(makeBasePickupPayload());
    assert.equal(parsed.success, true);
  });

  it('[F-H04] menolak unknown field di root, item, dan addon (.strict())', () => {
    const rootUnknown = checkoutSchema.safeParse({
      ...makeBasePickupPayload(),
      injectedField: 'evil',
    });
    assert.equal(rootUnknown.success, false);

    const itemUnknown = checkoutSchema.safeParse({
      ...makeBasePickupPayload(),
      items: [
        {
          productId: VALID_PRODUCT_ID,
          quantity: 1,
          addons: [],
          fakePrice: 1,
        },
      ],
    });
    assert.equal(itemUnknown.success, false);

    const addonUnknown = checkoutSchema.safeParse({
      ...makeBasePickupPayload(),
      items: [
        {
          productId: VALID_PRODUCT_ID,
          quantity: 1,
          addons: [{ addonOptionId: VALID_ADDON_ID, extra: true }],
        },
      ],
    });
    assert.equal(addonUnknown.success, false);
  });

  it('[F-H04] menolak items > 50 dan addons > 20 per item', () => {
    const tooManyItems = Array.from({ length: 51 }, () => ({
      productId: VALID_PRODUCT_ID,
      quantity: 1,
      addons: [],
    }));
    const resItems = checkoutSchema.safeParse({
      ...makeBasePickupPayload(),
      items: tooManyItems,
    });
    assert.equal(resItems.success, false);

    const tooManyAddons = Array.from({ length: 21 }, () => ({
      addonOptionId: VALID_ADDON_ID,
    }));
    const resAddons = checkoutSchema.safeParse({
      ...makeBasePickupPayload(),
      items: [
        {
          productId: VALID_PRODUCT_ID,
          quantity: 1,
          addons: tooManyAddons,
        },
      ],
    });
    assert.equal(resAddons.success, false);
  });

  it('[F-C08] menolak koordinat (0, 0) untuk order delivery', () => {
    const res = checkoutSchema.safeParse({
      ...makeBasePickupPayload(),
      orderType: 'delivery',
      deliveryAddress: 'Jl. Sukaramai No. 10, Soreang',
      deliveryType: 'cafe_courier',
      latitude: 0,
      longitude: 0,
    });
    assert.equal(res.success, false);
  });

  it('[F-H10] menolak deliverySlotStart di masa lalu, end <= start, atau slot tidak berpasangan', () => {
    const pastStart = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const futureEnd = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const resPast = checkoutSchema.safeParse({
      ...makeBasePickupPayload(),
      deliverySlotStart: pastStart,
      deliverySlotEnd: futureEnd,
    });
    assert.equal(resPast.success, false);

    const futureStart = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const earlierEnd = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const resOrder = checkoutSchema.safeParse({
      ...makeBasePickupPayload(),
      deliverySlotStart: futureStart,
      deliverySlotEnd: earlierEnd,
    });
    assert.equal(resOrder.success, false);

    const resUnpaired = checkoutSchema.safeParse({
      ...makeBasePickupPayload(),
      deliverySlotStart: futureStart,
    });
    assert.equal(resUnpaired.success, false);

    const validEnd = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
    const resValid = checkoutSchema.safeParse({
      ...makeBasePickupPayload(),
      deliverySlotStart: futureStart,
      deliverySlotEnd: validEnd,
    });
    assert.equal(resValid.success, true);
  });
});
