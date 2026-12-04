import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deliveryQuoteSchema } from './pricing.dto';
import {
  createShippingMethodSchema,
  operatingHoursSchema,
  peakHourConfigSchema,
  validatePricingConfigForMode,
} from './shipping-methods.dto';
import { isTimeInOperatingRange } from './pricing.helper';

describe('Batch 2B-1 Adversarial & Hardening — pricing DTO & helper', () => {
  describe('1. Anti Silent-Zeroing z.coerce.number() ([SEC-2B-01], [BUG-2B-05])', () => {
    it('createShippingMethodSchema (flat) menolak "", "   ", null, false, true, [] pada flatFee dan menerima angka/string numerik valid', () => {
      const base = {
        code: 'kurir_flat',
        name: 'Kurir Flat',
        fulfillmentKind: 'internal_courier',
        pricingMode: 'flat',
      } as const;

      for (const badFee of ['', '   ', null, false, true, []]) {
        const res = createShippingMethodSchema.safeParse({
          ...base,
          pricingConfig: { flatFee: badFee },
        });
        assert.equal(res.success, false, `Seharusnya menolak flatFee=${JSON.stringify(badFee)}`);
      }

      assert.equal(
        createShippingMethodSchema.safeParse({ ...base, pricingConfig: { flatFee: '5000' } }).success,
        true,
      );
      assert.equal(
        createShippingMethodSchema.safeParse({ ...base, pricingConfig: { flatFee: 0 } }).success,
        true,
      );
    });

    it('createShippingMethodSchema (distance_base_per_km) menolak "", null, false pada baseFee, pricePerKm, includedDistanceM, roundingIncrement', () => {
      const base = {
        code: 'kurir_jarak',
        name: 'Kurir Jarak',
        fulfillmentKind: 'internal_courier',
        pricingMode: 'distance_base_per_km',
      } as const;

      assert.equal(
        createShippingMethodSchema.safeParse({
          ...base,
          pricingConfig: { baseFee: '', pricePerKm: 3000 },
        }).success,
        false,
      );
      assert.equal(
        createShippingMethodSchema.safeParse({
          ...base,
          pricingConfig: { baseFee: 5000, pricePerKm: null },
        }).success,
        false,
      );
      assert.equal(
        createShippingMethodSchema.safeParse({
          ...base,
          pricingConfig: { baseFee: 5000, pricePerKm: 3000, includedDistanceM: false },
        }).success,
        false,
      );
      assert.equal(
        createShippingMethodSchema.safeParse({
          ...base,
          pricingConfig: { baseFee: 5000, pricePerKm: 3000, roundingIncrement: '' },
        }).success,
        false,
      );
    });

    it('deliveryQuoteSchema menolak latitude/longitude "", null, false dan menerima string numerik/number valid', () => {
      for (const bad of [
        { orderType: 'delivery', latitude: '', longitude: '' },
        { orderType: 'delivery', latitude: null, longitude: null },
        { orderType: 'delivery', latitude: false, longitude: 107.5 },
      ]) {
        const res = deliveryQuoteSchema.safeParse(bad);
        assert.equal(res.success, false, `Seharusnya menolak koordinat: ${JSON.stringify(bad)}`);
      }

      assert.equal(
        deliveryQuoteSchema.safeParse({ orderType: 'delivery', latitude: '-7.02', longitude: '107.54' }).success,
        true,
      );
      assert.equal(
        deliveryQuoteSchema.safeParse({ orderType: 'delivery', latitude: -7.02, longitude: 107.54 }).success,
        true,
      );
    });
  });

  describe('2. Upper-Bound & BigInt DoS Protection ([SEC-2B-01])', () => {
    it('deliveryQuoteSchema.subtotal menolak 500 digit & MAX_PG_BIGINT+1, menerima MAX_PG_BIGINT & 0', () => {
      assert.equal(
        deliveryQuoteSchema.safeParse({ orderType: 'pickup', subtotal: '9'.repeat(500) }).success,
        false,
      );
      assert.equal(
        deliveryQuoteSchema.safeParse({ orderType: 'pickup', subtotal: '9223372036854775808' }).success,
        false,
      );
      assert.equal(
        deliveryQuoteSchema.safeParse({ orderType: 'pickup', subtotal: '9223372036854775807' }).success,
        true,
      );
      assert.equal(
        deliveryQuoteSchema.safeParse({ orderType: 'pickup', subtotal: 0 }).success,
        true,
      );
    });

    it('deliveryQuoteSchema.preferredDeliveryType menolak panjang 41 dan menerima panjang 40', () => {
      assert.equal(
        deliveryQuoteSchema.safeParse({ orderType: 'pickup', preferredDeliveryType: 'a'.repeat(41) }).success,
        false,
      );
      assert.equal(
        deliveryQuoteSchema.safeParse({ orderType: 'pickup', preferredDeliveryType: 'a'.repeat(40) }).success,
        true,
      );
    });

    it('tieredZoneItemSchema membatasi minDistanceM & maxDistanceM <= 200_000', () => {
      assert.equal(
        validatePricingConfigForMode('tiered_zones', {
          tiers: [{ minDistanceM: 0, maxDistanceM: 200_001, fee: 10000 }],
        }).success,
        false,
      );
      assert.equal(
        validatePricingConfigForMode('tiered_zones', {
          tiers: [{ minDistanceM: 200_001, maxDistanceM: 200_002, fee: 10000 }],
        }).success,
        false,
      );
      assert.equal(
        validatePricingConfigForMode('tiered_zones', {
          tiers: [{ minDistanceM: 0, maxDistanceM: 200_000, fee: 10000 }],
        }).success,
        true,
      );
    });
  });

  describe('3. Overnight Operating Range & Paired/Non-Identical Time Windows ([BUG-2B-04])', () => {
    it('isTimeInOperatingRange mendukung rentang lintas tengah malam dan menolak rentang identik', () => {
      assert.equal(isTimeInOperatingRange('21:00', '18:00', '02:00'), true);
      assert.equal(isTimeInOperatingRange('01:30', '18:00', '02:00'), true);
      assert.equal(isTimeInOperatingRange('02:00', '18:00', '02:00'), false);
      assert.equal(isTimeInOperatingRange('12:00', '18:00', '02:00'), false);
      assert.equal(isTimeInOperatingRange('10:00', '10:00', '10:00'), false);
    });

    it('operatingHoursSchema menolak input jam parsial & identik, menerima overnight & prep-only', () => {
      assert.equal(operatingHoursSchema.safeParse({ startTime: '09:00' }).success, false);
      assert.equal(operatingHoursSchema.safeParse({ endTime: '21:00' }).success, false);
      assert.equal(operatingHoursSchema.safeParse({ startTime: '09:00', endTime: '09:00' }).success, false);
      assert.equal(operatingHoursSchema.safeParse({ startTime: '18:00', endTime: '02:00' }).success, true);
      assert.equal(operatingHoursSchema.safeParse({ prepMinutes: 15 }).success, true);
    });

    it('peakHourConfigSchema menolak startTime === endTime dan menerima overnight', () => {
      assert.equal(
        peakHourConfigSchema.safeParse({
          enabled: true,
          startTime: '16:00',
          endTime: '16:00',
          surcharge: 5000,
        }).success,
        false,
      );
      assert.equal(
        peakHourConfigSchema.safeParse({
          enabled: true,
          startTime: '22:00',
          endTime: '02:00',
          surcharge: 5000,
        }).success,
        true,
      );
    });
  });

  describe('4. Tiered Zones Overlap Boundary N & Original Path Index ([BUG-2B-08])', () => {
    it('menolak overlap inklusif pada batas N (0-1000 & 1000-2000), menerima disjoint (0-1000 & 1001-2000), & menunjuk index asli saat tidak terurut', () => {
      assert.equal(
        validatePricingConfigForMode('tiered_zones', {
          tiers: [
            { minDistanceM: 0, maxDistanceM: 1000, fee: 5000 },
            { minDistanceM: 1000, maxDistanceM: 2000, fee: 8000 },
          ],
        }).success,
        false,
      );

      assert.equal(
        validatePricingConfigForMode('tiered_zones', {
          tiers: [
            { minDistanceM: 0, maxDistanceM: 1000, fee: 5000 },
            { minDistanceM: 1001, maxDistanceM: 2000, fee: 8000 },
          ],
        }).success,
        true,
      );

      const unsortedOverlap = validatePricingConfigForMode('tiered_zones', {
        tiers: [
          { minDistanceM: 1000, maxDistanceM: 2000, fee: 8000 },
          { minDistanceM: 0, maxDistanceM: 1000, fee: 5000 },
        ],
      });
      assert.equal(unsortedOverlap.success, false);
      if (!unsortedOverlap.success) {
        assert.deepEqual(unsortedOverlap.error.issues[0].path, ['tiers', 0]);
      }
    });
  });
});
