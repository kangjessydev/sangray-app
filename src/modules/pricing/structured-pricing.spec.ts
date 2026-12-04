import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calculateStructuredFee,
  simulateStructuredPricing,
} from './structured-pricing.helper';

describe('Structured Pricing Engine (ADR-013)', () => {
  it('mode free selalu mengembalikan 0n tanpa peak surcharge', () => {
    const res = calculateStructuredFee({
      pricingMode: 'free',
      pricingConfig: {},
      distanceM: 0,
      forcePeakHour: true,
    });
    assert.equal(res.available, true);
    assert.equal(res.finalFee, 0n);
    assert.equal(res.peakSurcharge, 0n);
    assert.equal(res.isPeakHour, false);
  });

  it('mode flat menghitung tarif dasar + peakHour saat jam sibuk WIB', () => {
    const config = {
      flatFee: 5000,
      peakHour: { enabled: true, startTime: '16:00', endTime: '19:00', surcharge: 3000 },
    };

    const normal = calculateStructuredFee({
      pricingMode: 'flat',
      pricingConfig: config,
      distanceM: 1800,
      maxDistanceM: 3000,
      currentTimeHHmm: '14:00',
    });
    assert.equal(normal.available, true);
    assert.equal(normal.finalFee, 5000n);
    assert.equal(normal.isPeakHour, false);

    const peak = calculateStructuredFee({
      pricingMode: 'flat',
      pricingConfig: config,
      distanceM: 1800,
      maxDistanceM: 3000,
      currentTimeHHmm: '17:30',
    });
    assert.equal(peak.available, true);
    assert.equal(peak.finalFee, 8000n);
    assert.equal(peak.peakSurcharge, 3000n);
    assert.equal(peak.isPeakHour, true);
  });

  it('mode distance_base_per_km menghitung proporsional + bulat atas kelipatan Rp 1.000 (ADR-013)', () => {
    const config = {
      baseFee: 5000,
      includedDistanceM: 1000,
      pricePerKm: 3000,
      roundingIncrement: 1000,
      peakHour: { enabled: true, startTime: '16:00', endTime: '19:00', surcharge: 3000 },
    };

    // 0.4 km -> dalam free base 1 km -> Rp 5.000
    const d400 = calculateStructuredFee({
      pricingMode: 'distance_base_per_km',
      pricingConfig: config,
      distanceM: 400,
      forcePeakHour: false,
    });
    assert.equal(d400.finalFee, 5000n);

    // 1.8 km -> 5000 + (0.8 * 3000 = 2400) = 7400 -> bulat atas Rp 1.000 = Rp 8.000
    const d1800 = calculateStructuredFee({
      pricingMode: 'distance_base_per_km',
      pricingConfig: config,
      distanceM: 1800,
      forcePeakHour: false,
    });
    assert.equal(d1800.finalFee, 8000n);

    // 4.2 km -> 5000 + (3.2 * 3000 = 9600) = 14600 -> bulat atas Rp 1.000 = Rp 15.000
    const d4200 = calculateStructuredFee({
      pricingMode: 'distance_base_per_km',
      pricingConfig: config,
      distanceM: 4200,
      forcePeakHour: false,
    });
    assert.equal(d4200.finalFee, 15000n);

    // 4.2 km saat jam sibuk -> 15.000 + 3.000 = Rp 18.000
    const d4200Peak = calculateStructuredFee({
      pricingMode: 'distance_base_per_km',
      pricingConfig: config,
      distanceM: 4200,
      forcePeakHour: true,
    });
    assert.equal(d4200Peak.finalFee, 18000n);
  });

  it('mode tiered_zones mencocokkan zona dan menolak jarak di luar zona/maxDistanceM', () => {
    const config = {
      tiers: [
        { label: 'Zona 1', minDistanceM: 0, maxDistanceM: 1000, fee: 3000 },
        { label: 'Zona 2', minDistanceM: 1001, maxDistanceM: 3000, fee: 7000 },
      ],
    };

    const z1 = calculateStructuredFee({
      pricingMode: 'tiered_zones',
      pricingConfig: config,
      distanceM: 400,
      maxDistanceM: 3000,
    });
    assert.equal(z1.available, true);
    assert.equal(z1.finalFee, 3000n);
    assert.equal(z1.matchedTierLabel, 'Zona 1');

    const z2 = calculateStructuredFee({
      pricingMode: 'tiered_zones',
      pricingConfig: config,
      distanceM: 1800,
      maxDistanceM: 3000,
    });
    assert.equal(z2.available, true);
    assert.equal(z2.finalFee, 7000n);

    const out = calculateStructuredFee({
      pricingMode: 'tiered_zones',
      pricingConfig: config,
      distanceM: 4200,
      maxDistanceM: 3000,
    });
    assert.equal(out.available, false);
    assert.equal(out.outOfRange, true);
  });

  it('simulateStructuredPricing menghasilkan daftar titik simulasi normal vs jam sibuk', () => {
    const points = simulateStructuredPricing({
      pricingMode: 'distance_base_per_km',
      pricingConfig: {
        baseFee: 5000,
        includedDistanceM: 1000,
        pricePerKm: 3000,
        roundingIncrement: 1000,
        peakHour: { enabled: true, startTime: '16:00', endTime: '19:00', surcharge: 3000 },
      },
      maxDistanceM: 3000,
      sampleDistancesM: [400, 1800, 4200],
    });

    assert.equal(points.length, 3);
    assert.equal(points[0].normalFee, 5000n);
    assert.equal(points[0].peakFee, 8000n);
    assert.equal(points[1].normalFee, 8000n);
    assert.equal(points[1].peakFee, 11000n);
    assert.equal(points[2].outOfRange, true);
    assert.equal(points[2].normalFee, null);
  });

  it('[BUG-2B-08] calculateStructuredFee fail-closed ({ available: false, outOfRange: true }) untuk distanceM NaN, Infinity, atau negatif', () => {
    for (const badDistance of [Number.NaN, Number.POSITIVE_INFINITY, -100]) {
      const flatRes = calculateStructuredFee({
        pricingMode: 'flat',
        pricingConfig: { flatFee: 5000 },
        distanceM: badDistance,
        maxDistanceM: 3000,
      });
      assert.equal(
        flatRes.available,
        false,
        `flat mode harus available: false untuk distanceM=${String(badDistance)}`,
      );
      assert.equal(
        flatRes.outOfRange,
        true,
        `flat mode harus outOfRange: true untuk distanceM=${String(badDistance)}`,
      );

      const perKmRes = calculateStructuredFee({
        pricingMode: 'distance_base_per_km',
        pricingConfig: {
          baseFee: 5000,
          includedDistanceM: 1000,
          pricePerKm: 3000,
          roundingIncrement: 1000,
        },
        distanceM: badDistance,
        maxDistanceM: 3000,
      });
      assert.equal(
        perKmRes.available,
        false,
        `distance_base_per_km harus available: false untuk distanceM=${String(badDistance)}`,
      );
      assert.equal(
        perKmRes.outOfRange,
        true,
        `distance_base_per_km harus outOfRange: true untuk distanceM=${String(badDistance)}`,
      );
    }
  });
});
