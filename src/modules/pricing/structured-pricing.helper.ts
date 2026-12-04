import { isTimeInOperatingRange } from './pricing.helper';

export type FulfillmentKind = 'pickup' | 'internal_courier' | 'external_courier';
export type PricingMode = 'free' | 'flat' | 'distance_base_per_km' | 'tiered_zones';

export interface PeakHourConfig {
  enabled: boolean;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  surcharge: number; // integer rupiah >= 0
}

export interface TieredZoneItem {
  label?: string;
  minDistanceM: number;
  maxDistanceM: number;
  fee: number; // integer rupiah >= 0
}

export interface StructuredPricingConfig {
  flatFee?: number;
  baseFee?: number;
  includedDistanceM?: number;
  pricePerKm?: number;
  roundingIncrement?: number;
  tiers?: TieredZoneItem[];
  peakHour?: PeakHourConfig;
}

export interface CalculateStructuredFeeInput {
  pricingMode: PricingMode;
  pricingConfig: StructuredPricingConfig;
  distanceM: number;
  maxDistanceM?: number | null;
  currentTimeHHmm?: string;
  forcePeakHour?: boolean;
}

export interface CalculateStructuredFeeResult {
  available: boolean;
  outOfRange: boolean;
  baseCalculatedFee: bigint;
  peakSurcharge: bigint;
  finalFee: bigint;
  isPeakHour: boolean;
  matchedTierLabel?: string;
  reason?: string;
}

export function isPeakHourActive(
  peakHour: PeakHourConfig | undefined,
  currentTimeHHmm?: string,
  forcePeakHour?: boolean,
): boolean {
  if (typeof forcePeakHour === 'boolean') {
    return forcePeakHour && Boolean(peakHour?.enabled);
  }
  if (!peakHour?.enabled || !currentTimeHHmm) {
    return false;
  }
  const start = peakHour.startTime.slice(0, 5);
  const end = peakHour.endTime.slice(0, 5);
  const cur = currentTimeHHmm.slice(0, 5);
  if (start <= end) {
    return isTimeInOperatingRange(cur, start, end);
  }
  // Lintas tengah malam (mis. 21:00 - 02:00)
  return cur >= start || cur < end;
}

function toSafeNonNegativeBigInt(value: unknown, fallback = 0n): bigint {
  if (typeof value === 'bigint') {
    return value >= 0n ? value : 0n;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const floored = Math.trunc(value);
    return floored >= 0 ? BigInt(floored) : 0n;
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    return BigInt(value.trim());
  }
  return fallback;
}

export function calculateStructuredFee(
  input: CalculateStructuredFeeInput,
): CalculateStructuredFeeResult {
  if (!Number.isFinite(input.distanceM) || input.distanceM < 0) {
    return {
      available: false,
      outOfRange: true,
      baseCalculatedFee: 0n,
      peakSurcharge: 0n,
      finalFee: 0n,
      isPeakHour: false,
      reason: 'Jarak pengiriman tidak valid',
    };
  }

  const safeDistanceM = Math.round(input.distanceM);

  if (
    input.maxDistanceM !== null &&
    input.maxDistanceM !== undefined &&
    safeDistanceM > input.maxDistanceM
  ) {
    return {
      available: false,
      outOfRange: true,
      baseCalculatedFee: 0n,
      peakSurcharge: 0n,
      finalFee: 0n,
      isPeakHour: false,
      reason: `Jarak ${(safeDistanceM / 1000).toFixed(2)} km melebihi batas maksimal ${(input.maxDistanceM / 1000).toFixed(2)} km`,
    };
  }

  const cfg = input.pricingConfig ?? {};
  const peakActive =
    input.pricingMode !== 'free' &&
    isPeakHourActive(cfg.peakHour, input.currentTimeHHmm, input.forcePeakHour);
  const peakSurcharge = peakActive
    ? toSafeNonNegativeBigInt(cfg.peakHour?.surcharge, 0n)
    : 0n;

  if (input.pricingMode === 'free') {
    return {
      available: true,
      outOfRange: false,
      baseCalculatedFee: 0n,
      peakSurcharge: 0n,
      finalFee: 0n,
      isPeakHour: false,
    };
  }

  if (input.pricingMode === 'flat') {
    const flatFee = toSafeNonNegativeBigInt(cfg.flatFee, 0n);
    return {
      available: true,
      outOfRange: false,
      baseCalculatedFee: flatFee,
      peakSurcharge,
      finalFee: flatFee + peakSurcharge,
      isPeakHour: peakActive,
    };
  }

  if (input.pricingMode === 'distance_base_per_km') {
    const baseFee = toSafeNonNegativeBigInt(cfg.baseFee, 0n);
    const includedM =
      typeof cfg.includedDistanceM === 'number' &&
      Number.isFinite(cfg.includedDistanceM) &&
      cfg.includedDistanceM > 0
        ? Math.round(cfg.includedDistanceM)
        : 0;
    const pricePerKm = toSafeNonNegativeBigInt(cfg.pricePerKm, 0n);
    const roundingStep =
      typeof cfg.roundingIncrement === 'number' &&
      Number.isFinite(cfg.roundingIncrement) &&
      cfg.roundingIncrement >= 1
        ? BigInt(Math.round(cfg.roundingIncrement))
        : 1000n;

    const extraM = Math.max(0, safeDistanceM - includedM);
    const extraFee =
      extraM > 0 ? (BigInt(extraM) * pricePerKm + 999n) / 1000n : 0n;
    const rawFee = baseFee + extraFee;
    const roundedFee =
      rawFee > 0n
        ? ((rawFee + roundingStep - 1n) / roundingStep) * roundingStep
        : 0n;

    return {
      available: true,
      outOfRange: false,
      baseCalculatedFee: roundedFee,
      peakSurcharge,
      finalFee: roundedFee + peakSurcharge,
      isPeakHour: peakActive,
    };
  }

  // tiered_zones
  const tiers = Array.isArray(cfg.tiers) ? [...cfg.tiers] : [];
  tiers.sort((a, b) => a.minDistanceM - b.minDistanceM);

  const matched = tiers.find(
    (tier) =>
      safeDistanceM >= tier.minDistanceM && safeDistanceM <= tier.maxDistanceM,
  );

  if (!matched) {
    return {
      available: false,
      outOfRange: true,
      baseCalculatedFee: 0n,
      peakSurcharge: 0n,
      finalFee: 0n,
      isPeakHour: false,
      reason: `Jarak ${(safeDistanceM / 1000).toFixed(2)} km tidak masuk dalam rentang zona tarif yang dikonfigurasi`,
    };
  }

  const tierFee = toSafeNonNegativeBigInt(matched.fee, 0n);
  return {
    available: true,
    outOfRange: false,
    baseCalculatedFee: tierFee,
    peakSurcharge,
    finalFee: tierFee + peakSurcharge,
    isPeakHour: peakActive,
    matchedTierLabel:
      matched.label ||
      `${(matched.minDistanceM / 1000).toFixed(1)}-${(matched.maxDistanceM / 1000).toFixed(1)} km`,
  };
}

export interface SimulationPointResult {
  distanceM: number;
  distanceKm: number;
  available: boolean;
  outOfRange: boolean;
  normalFee: bigint | null;
  peakFee: bigint | null;
  matchedTierLabel?: string;
  reason?: string;
}

export function simulateStructuredPricing(params: {
  pricingMode: PricingMode;
  pricingConfig: StructuredPricingConfig;
  maxDistanceM?: number | null;
  sampleDistancesM?: number[];
}): SimulationPointResult[] {
  const distances =
    params.sampleDistancesM && params.sampleDistancesM.length > 0
      ? params.sampleDistancesM
      : [400, 1000, 1800, 3000, 4200, 5000];

  return distances.map((distanceM) => {
    const normal = calculateStructuredFee({
      pricingMode: params.pricingMode,
      pricingConfig: params.pricingConfig,
      distanceM,
      maxDistanceM: params.maxDistanceM,
      forcePeakHour: false,
    });

    const peak = calculateStructuredFee({
      pricingMode: params.pricingMode,
      pricingConfig: params.pricingConfig,
      distanceM,
      maxDistanceM: params.maxDistanceM,
      forcePeakHour: true,
    });

    return {
      distanceM,
      distanceKm: Number((distanceM / 1000).toFixed(2)),
      available: normal.available,
      outOfRange: normal.outOfRange,
      normalFee: normal.available ? normal.finalFee : null,
      peakFee: peak.available ? peak.finalFee : null,
      ...(normal.matchedTierLabel ? { matchedTierLabel: normal.matchedTierLabel } : {}),
      ...(normal.reason ? { reason: normal.reason } : {}),
    };
  });
}
