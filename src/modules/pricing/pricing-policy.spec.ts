import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createBannerSchema } from '../banners/banners.dto';
import { createAddonGroupSchema, createProductSchema } from '../catalog/catalog.dto';
import {
  DEFAULT_DELIVERY_OPERATIONS,
  deliveryOperationsSettingsSchema,
  paymentChannelSettingsSchema,
  storeOperationsSettingsSchema,
} from '../operations/operations.dto';
import { evaluateDeliveryPolicy } from './pricing.helper';

describe('Pricing Policy (Radius 1 km + GoSend Peak Hour) & DTO V2 Validations', () => {
  it('menggunakan radius default Kurir Kafe 1 km (<= 1000m Kurir Kafe, > 1000m GoSend)', () => {
    const inside = evaluateDeliveryPolicy({
      straightLineDistanceM: 850,
      deliverySettings: DEFAULT_DELIVERY_OPERATIONS,
      currentTimeHHmm: '12:00',
    });
    assert.equal(inside.error, undefined);
    assert.equal(inside.deliveryType, 'cafe_courier');
    assert.equal(inside.isWithinCourierRange, true);
    assert.equal(inside.courierMaxDistanceM, 1000);
    assert.equal(inside.deliveryFee, 5000n);

    const outside = evaluateDeliveryPolicy({
      straightLineDistanceM: 1250,
      deliverySettings: DEFAULT_DELIVERY_OPERATIONS,
      currentTimeHHmm: '12:00',
    });
    assert.equal(outside.error, undefined);
    assert.equal(outside.deliveryType, 'gosend_estimate');
    assert.equal(outside.isWithinCourierRange, false);
    assert.equal(outside.isGoSendPeakHour, false);
    assert.equal(outside.deliveryFee, 12000n);
  });

  it('menerapkan tarif GoSend Peak Hour saat aktif dan berada di rentang jam sibuk', () => {
    const settingsWithPeak = {
      ...DEFAULT_DELIVERY_OPERATIONS,
      gosendPeakEnabled: true,
      gosendPeakStartTime: '16:00',
      gosendPeakEndTime: '19:00',
      gosendFee: 12000,
      gosendPeakFee: 18000,
    };

    const duringPeak = evaluateDeliveryPolicy({
      straightLineDistanceM: 2000,
      deliverySettings: settingsWithPeak,
      currentTimeHHmm: '17:30',
    });
    assert.equal(duringPeak.error, undefined);
    assert.equal(duringPeak.deliveryType, 'gosend_estimate');
    assert.equal(duringPeak.isGoSendPeakHour, true);
    assert.equal(duringPeak.deliveryFee, 18000n);
    assert.equal(duringPeak.standardDeliveryFee, 12000n);

    const outsidePeak = evaluateDeliveryPolicy({
      straightLineDistanceM: 2000,
      deliverySettings: settingsWithPeak,
      currentTimeHHmm: '14:00',
    });
    assert.equal(outsidePeak.error, undefined);
    assert.equal(outsidePeak.isGoSendPeakHour, false);
    assert.equal(outsidePeak.deliveryFee, 12000n);
  });

  it('menolak preferredDeliveryType cafe_courier di luar jam aktif atau di luar radius 1 km', () => {
    const outOfHours = evaluateDeliveryPolicy({
      straightLineDistanceM: 500,
      preferredDeliveryType: 'cafe_courier',
      deliverySettings: DEFAULT_DELIVERY_OPERATIONS,
      currentTimeHHmm: '20:00',
    });
    assert.ok(outOfHours.error?.includes('09:00 - 19:00'));

    const outOfRadius = evaluateDeliveryPolicy({
      straightLineDistanceM: 1500,
      preferredDeliveryType: 'cafe_courier',
      deliverySettings: DEFAULT_DELIVERY_OPERATIONS,
      currentTimeHHmm: '12:00',
    });
    assert.ok(outOfRadius.error?.includes('1 km'));
  });

  it('operations.dto menolak startTime >= endTime serta penonaktifan seluruh metode kirim/bayar', () => {
    const badSchedule = storeOperationsSettingsSchema.safeParse({
      isOpen: true,
      closedNote: '',
      weeklySchedule: [{ day: 1, label: 'Senin', isOpen: true, openTime: '22:00', closeTime: '09:00' }],
    });
    assert.equal(badSchedule.success, false);

    const badPeak = deliveryOperationsSettingsSchema.safeParse({
      ...DEFAULT_DELIVERY_OPERATIONS,
      gosendPeakEnabled: true,
      gosendPeakStartTime: '19:00',
      gosendPeakEndTime: '16:00',
    });
    assert.equal(badPeak.success, false);

    const allDeliveryOff = deliveryOperationsSettingsSchema.safeParse({
      ...DEFAULT_DELIVERY_OPERATIONS,
      isCafeCourierOnline: false,
      isGoSendEnabled: false,
      isPickupEnabled: false,
    });
    assert.equal(allDeliveryOff.success, false);

    const allPaymentOff = paymentChannelSettingsSchema.safeParse({
      qrisEnabled: false,
      bankTransferEnabled: false,
      codEnabled: false,
    });
    assert.equal(allPaymentOff.success, false);
  });

  it('banners.dto mengizinkan imageUrl null dan field tema V2', () => {
    const res = createBannerSchema.safeParse({
      title: 'Ngopi Pagi Lebih Hemat',
      slug: 'ngopi-pagi-lebih-hemat',
      subtitle: 'Cek voucher hari ini',
      imageUrl: null,
      badge: 'Promo Hari Ini',
      theme: 'espresso',
      targetPath: '/promo',
      promoCode: 'SOREANG5',
    });
    assert.equal(res.success, true);
    if (res.success) {
      assert.equal(res.data.imageUrl, null);
      assert.equal(res.data.theme, 'espresso');
      assert.equal(res.data.promoCode, 'SOREANG5');
    }
  });

  it('catalog.dto menerima field UX V2 dan menolak grup addon wajib dengan 0 opsi', () => {
    const validProduct = createProductSchema.safeParse({
      name: 'Kopi Susu Aren',
      slug: 'kopi-susu-aren',
      price: '22000',
      badge: 'FAVORIT DAPUR',
      tag: 'Best Seller',
      prepTime: '5-10 mnt',
      nutritionNote: 'Mengandung susu & gula aren organik',
      variants: [{ name: 'Dingin', priceAdjustment: '0', icon: 'snowflake' }],
      addonGroups: [
        {
          name: 'Level Gula',
          minSelections: 1,
          maxSelections: 1,
          displayType: 'tab',
          visibleVariantIds: ['var-cold'],
          options: [
            { name: 'Normal', price: '0', description: 'Manis pas', badge: 'Populer', icon: 'droplet' },
          ],
        },
      ],
    });
    assert.equal(validProduct.success, true);

    const invalidEmptyRequiredGroup = createAddonGroupSchema.safeParse({
      name: 'Level Es',
      minSelections: 1,
      maxSelections: 1,
      displayType: 'radio',
      options: [],
    });
    assert.equal(invalidEmptyRequiredGroup.success, false);
  });
});
