import {
  DEFAULT_DELIVERY_OPERATIONS,
  DeliveryOperationsSettingsDto,
} from '../operations/operations.dto';

export function isTimeInOperatingRange(
  currentTimeHHmm: string,
  startTime: string,
  endTime: string,
): boolean {
  const cur = currentTimeHHmm.slice(0, 5);
  const start = startTime.slice(0, 5);
  const end = endTime.slice(0, 5);
  if (start === end) return false;
  if (start < end) {
    return cur >= start && cur < end;
  }
  return cur >= start || cur < end;
}

export function normalizeDeliverySettings(
  raw?: Partial<DeliveryOperationsSettingsDto> | null,
): DeliveryOperationsSettingsDto {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_DELIVERY_OPERATIONS };
  }
  return {
    ...DEFAULT_DELIVERY_OPERATIONS,
    ...raw,
    courierMaxDistanceKm:
      typeof raw.courierMaxDistanceKm === 'number' && raw.courierMaxDistanceKm > 0
        ? raw.courierMaxDistanceKm
        : DEFAULT_DELIVERY_OPERATIONS.courierMaxDistanceKm,
    gosendMaxDistanceKm:
      typeof raw.gosendMaxDistanceKm === 'number' && raw.gosendMaxDistanceKm > 0
        ? raw.gosendMaxDistanceKm
        : DEFAULT_DELIVERY_OPERATIONS.gosendMaxDistanceKm,
  };
}

export interface EvaluateDeliveryPolicyInput {
  straightLineDistanceM: number;
  preferredDeliveryType?: 'cafe_courier' | 'gosend_estimate';
  subtotal?: bigint;
  deliverySettings: DeliveryOperationsSettingsDto;
  currentTimeHHmm: string;
}

export interface EvaluateDeliveryPolicyResult {
  deliveryType: 'cafe_courier' | 'gosend_estimate';
  isWithinCourierRange: boolean;
  courierMaxDistanceM: number;
  gosendMaxDistanceM: number;
  isCafeCourierActiveNow: boolean;
  isGoSendActiveNow: boolean;
  isGoSendPeakHour: boolean;
  deliveryFee: bigint;
  standardDeliveryFee: bigint;
  autoDeliveryDiscount: bigint;
  error?: string;
}

export function evaluateDeliveryPolicy(
  input: EvaluateDeliveryPolicyInput,
): EvaluateDeliveryPolicyResult {
  const settings = normalizeDeliverySettings(input.deliverySettings);
  const courierMaxDistanceM = Math.round(settings.courierMaxDistanceKm * 1000);
  const gosendMaxDistanceM = Math.round(settings.gosendMaxDistanceKm * 1000);

  const isWithinCourierRange = input.straightLineDistanceM <= courierMaxDistanceM;
  const isWithinGoSendRange = input.straightLineDistanceM <= gosendMaxDistanceM;

  const isCafeCourierActiveNow =
    settings.isCafeCourierOnline &&
    isTimeInOperatingRange(
      input.currentTimeHHmm,
      settings.cafeCourierStartTime,
      settings.cafeCourierEndTime,
    );

  const isGoSendActiveNow =
    settings.isGoSendEnabled &&
    isTimeInOperatingRange(
      input.currentTimeHHmm,
      settings.gosendStartTime,
      settings.gosendEndTime,
    );

  const isGoSendPeakHour =
    settings.gosendPeakEnabled &&
    isTimeInOperatingRange(
      input.currentTimeHHmm,
      settings.gosendPeakStartTime,
      settings.gosendPeakEndTime,
    );

  let deliveryType: 'cafe_courier' | 'gosend_estimate';
  let error: string | undefined;

  if (input.preferredDeliveryType === 'cafe_courier') {
    deliveryType = 'cafe_courier';
    if (!settings.isCafeCourierOnline) {
      error = 'Kurir Kafe sedang nonaktif sementara';
    } else if (!isCafeCourierActiveNow) {
      error = `Kurir Kafe hanya melayani pukul ${settings.cafeCourierStartTime} - ${settings.cafeCourierEndTime} WIB`;
    } else if (!isWithinCourierRange) {
      error = `Jarak pengantaran (${(input.straightLineDistanceM / 1000).toFixed(2)} km) melebihi batas jangkauan Kurir Kafe (${settings.courierMaxDistanceKm} km)`;
    }
  } else if (input.preferredDeliveryType === 'gosend_estimate') {
    deliveryType = 'gosend_estimate';
    if (!settings.isGoSendEnabled) {
      error = 'Layanan Estimasi GoSend sedang tidak aktif';
    } else if (!isGoSendActiveNow) {
      error = `Estimasi GoSend hanya tersedia pukul ${settings.gosendStartTime} - ${settings.gosendEndTime} WIB`;
    } else if (!isWithinGoSendRange) {
      error = `Jarak pengantaran (${(input.straightLineDistanceM / 1000).toFixed(2)} km) melebihi batas jangkauan Estimasi GoSend (${settings.gosendMaxDistanceKm} km)`;
    }
  } else {
    if (isWithinCourierRange && isCafeCourierActiveNow) {
      deliveryType = 'cafe_courier';
    } else if (isWithinGoSendRange && isGoSendActiveNow) {
      deliveryType = 'gosend_estimate';
    } else if (isWithinCourierRange && !isCafeCourierActiveNow) {
      deliveryType = 'cafe_courier';
      error = !settings.isCafeCourierOnline
        ? 'Kurir Kafe sedang nonaktif sementara'
        : `Kurir Kafe hanya melayani pukul ${settings.cafeCourierStartTime} - ${settings.cafeCourierEndTime} WIB`;
    } else {
      deliveryType = 'gosend_estimate';
      if (!settings.isGoSendEnabled) {
        error = 'Layanan pengantaran tidak tersedia untuk jarak ini';
      } else if (!isWithinGoSendRange) {
        error = `Jarak pengantaran (${(input.straightLineDistanceM / 1000).toFixed(2)} km) melebihi batas jangkauan maksimal (${settings.gosendMaxDistanceKm} km)`;
      } else {
        error = `Estimasi GoSend hanya tersedia pukul ${settings.gosendStartTime} - ${settings.gosendEndTime} WIB`;
      }
    }
  }

  let standardDeliveryFee: bigint;
  let deliveryFee: bigint;
  let autoDeliveryDiscount = 0n;

  if (deliveryType === 'cafe_courier') {
    standardDeliveryFee = BigInt(settings.cafeCourierFee);
    deliveryFee = standardDeliveryFee;
  } else {
    standardDeliveryFee = BigInt(settings.gosendFee);
    deliveryFee = isGoSendPeakHour ? BigInt(settings.gosendPeakFee) : standardDeliveryFee;
  }

  return {
    deliveryType,
    isWithinCourierRange,
    courierMaxDistanceM,
    gosendMaxDistanceM,
    isCafeCourierActiveNow,
    isGoSendActiveNow,
    isGoSendPeakHour,
    deliveryFee,
    standardDeliveryFee,
    autoDeliveryDiscount,
    error,
  };
}
