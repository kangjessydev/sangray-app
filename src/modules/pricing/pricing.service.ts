import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { CAFE_LOCATION } from '../../common/cafe-location.constant';
import { DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import {
  appSettings,
  deliveries,
  deliveryPricingRules,
  deliveryZones,
  shippingMethods,
} from '../../database/schema';
import { DeliveryOperationsSettingsDto } from '../operations/operations.dto';
import { getLocalJakartaTime } from '../operations/operations.module';
import { DeliveryQuoteDto } from './pricing.dto';
import { isTimeInOperatingRange, normalizeDeliverySettings } from './pricing.helper';
import {
  calculateStructuredFee,
  FulfillmentKind,
  PricingMode,
  StructuredPricingConfig,
} from './structured-pricing.helper';

export { CAFE_LOCATION };

const ROAD_DISTANCE_MULTIPLIER = {
  cafe_courier: 1.2,
  gosend_estimate: 1.25,
} as const;

export function calculateHaversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000; // Radius bumi dalam meter
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const clampedA = Math.min(1, Math.max(0, a));
  const c = 2 * Math.atan2(Math.sqrt(clampedA), Math.sqrt(1 - clampedA));
  return Math.round(R * c);
}

function pickCheapestAvailable<T extends { available: boolean; deliveryFee: bigint }>(
  list: T[],
): T | undefined {
  let best: T | undefined;
  for (const item of list) {
    if (!item.available) continue;
    // Strict '<' menjaga urutan sort_order Admin bila ongkir sama
    if (!best || item.deliveryFee < best.deliveryFee) {
      best = item;
    }
  }
  return best;
}

@Injectable()
export class PricingService implements OnModuleInit {
  private readonly logger = new Logger(PricingService.name);

  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  async onModuleInit(): Promise<void> {
    // ADR-013 & ADR-016 K2: tabel legacy delivery_pricing_rules tidak lagi di-auto-seed
    // karena seluruh kalkulasi ongkir memakai shipping_methods.
  }

  async getDeliveryOperationsSettings(): Promise<DeliveryOperationsSettingsDto> {
    const [row] = await this.db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, 'delivery_operations'));

    return normalizeDeliverySettings(
      (row?.value as Partial<DeliveryOperationsSettingsDto> | undefined) ?? null,
    );
  }

  async calculateQuote(
    dto: DeliveryQuoteDto,
    now = new Date(),
    options: { strict?: boolean } = {},
  ) {
    const strict = options.strict ?? true;
    const allMethods = await this.db
      .select()
      .from(shippingMethods)
      .orderBy(asc(shippingMethods.sortOrder), asc(shippingMethods.createdAt));

    const internalCourierMethod = allMethods.find(
      (m) => m.isActive && m.fulfillmentKind === 'internal_courier',
    );
    const externalCourierMethod = allMethods.find(
      (m) => m.isActive && m.fulfillmentKind === 'external_courier',
    );
    const courierMaxDistanceM = internalCourierMethod?.maxDistanceM ?? 3000;
    const gosendMaxDistanceM = externalCourierMethod?.maxDistanceM ?? 15000;

    const evaluationTime =
      dto.scheduledSlotStart && !Number.isNaN(Date.parse(dto.scheduledSlotStart))
        ? new Date(dto.scheduledSlotStart)
        : now;
    const { timeStr } = getLocalJakartaTime(evaluationTime);
    const currentTimeHHmm = timeStr.slice(0, 5);

    if (dto.orderType === 'pickup') {
      const activePickups = allMethods.filter(
        (m) => m.fulfillmentKind === 'pickup' && m.isActive,
      );

      let pickupMethod: (typeof activePickups)[number] | undefined;
      let pickupUnavailableReason: string | undefined;

      if (dto.preferredDeliveryType) {
        const matched = activePickups.find((m) => m.code === dto.preferredDeliveryType);
        if (matched) {
          pickupMethod = matched;
        } else if (strict) {
          throw new BadRequestException(
            `Metode pickup '${dto.preferredDeliveryType}' tidak ditemukan atau sedang tidak aktif`,
          );
        } else {
          pickupMethod = activePickups[0];
        }
      } else {
        pickupMethod = activePickups[0];
      }

      if (!pickupMethod) {
        pickupUnavailableReason = 'Layanan Ambil Sendiri (Pickup) sedang tidak aktif';
      } else {
        const opHours = (pickupMethod.operatingHours ?? {}) as {
          startTime?: string;
          endTime?: string;
          prepMinutes?: number;
        };
        const hasOperatingWindow = Boolean(opHours.startTime && opHours.endTime);
        if (
          hasOperatingWindow &&
          !isTimeInOperatingRange(currentTimeHHmm, opHours.startTime!, opHours.endTime!)
        ) {
          pickupUnavailableReason = `${pickupMethod.name} hanya melayani pukul ${opHours.startTime} - ${opHours.endTime} WIB`;
          pickupMethod = undefined;
        }
      }

      if (!pickupMethod) {
        const reason = pickupUnavailableReason ?? 'Layanan Ambil Sendiri (Pickup) sedang tidak aktif';
        if (strict) {
          throw new BadRequestException(reason);
        }
        return {
          orderType: 'pickup',
          hasAvailableDelivery: false,
          deliveryType: '',
          shippingMethodId: null,
          fulfillmentKind: 'pickup' as FulfillmentKind,
          pricingMode: null,
          straightLineDistanceM: 0,
          estimatedRoadDistanceM: 0,
          deliveryFee: 0n,
          estimatedDurationMinutes: 0,
          cafeLocation: {
            ...CAFE_LOCATION,
            ownDeliveryRadiusM: courierMaxDistanceM,
          },
          pricingRuleSnapshot: null,
          queueInfo: {
            activeCourierDeliveries: 0,
            queueBufferMinutes: 0,
            note: reason,
          },
        };
      }

      const opHours = (pickupMethod.operatingHours ?? {}) as { prepMinutes?: number };
      const pickupPrepMinutes =
        typeof opHours.prepMinutes === 'number' && opHours.prepMinutes > 0
          ? opHours.prepMinutes
          : 15;

      return {
        orderType: 'pickup',
        hasAvailableDelivery: true,
        deliveryType: pickupMethod.code,
        shippingMethodId: pickupMethod.id,
        fulfillmentKind: 'pickup' as FulfillmentKind,
        pricingMode: pickupMethod.pricingMode as PricingMode,
        straightLineDistanceM: 0,
        estimatedRoadDistanceM: 0,
        deliveryFee: 0n,
        estimatedDurationMinutes: pickupPrepMinutes,
        cafeLocation: {
          ...CAFE_LOCATION,
          ownDeliveryRadiusM: courierMaxDistanceM,
        },
        pricingRuleSnapshot: {
          source: 'shipping_methods',
          shippingMethodId: pickupMethod.id,
          deliveryType: pickupMethod.code,
          fulfillmentKind: pickupMethod.fulfillmentKind,
          pricingMode: pickupMethod.pricingMode,
        },
        queueInfo: {
          activeCourierDeliveries: 0,
          queueBufferMinutes: 0,
          note: `Pesanan diambil langsung di kafe (pickup). Estimasi waktu penyiapan ${pickupPrepMinutes} menit.`,
        },
      };
    }

    if (dto.latitude === undefined || dto.longitude === undefined) {
      throw new BadRequestException('Koordinat latitude dan longitude wajib diisi untuk delivery');
    }

    const straightLineDistanceM = calculateHaversineDistance(
      CAFE_LOCATION.latitude,
      CAFE_LOCATION.longitude,
      dto.latitude,
      dto.longitude,
    );

    const deliveryMethods = allMethods.filter((m) => m.fulfillmentKind !== 'pickup');

    if (deliveryMethods.length === 0) {
      if (strict) {
        throw new BadRequestException(
          'Layanan pesan antar belum tersedia saat ini. Silakan pilih Ambil Sendiri atau hubungi kasir kafe.',
        );
      }
      return {
        orderType: 'delivery',
        hasAvailableDelivery: false,
        deliveryType: '',
        shippingMethodId: null,
        fulfillmentKind: null,
        pricingMode: null,
        straightLineDistanceM,
        estimatedRoadDistanceM: Math.round(
          straightLineDistanceM * ROAD_DISTANCE_MULTIPLIER.cafe_courier,
        ),
        deliveryFee: 0n,
        standardDeliveryFee: 0n,
        autoDeliveryDiscount: 0n,
        isWithinCourierRange: straightLineDistanceM <= courierMaxDistanceM,
        isPeakHour: false,
        courierMaxDistanceM,
        gosendMaxDistanceM,
        estimatedDurationMinutes: 0,
        cafeLocation: {
          ...CAFE_LOCATION,
          ownDeliveryRadiusM: courierMaxDistanceM,
        },
        availableMethods: [],
        pricingRuleSnapshot: null,
        queueInfo: {
          activeCourierDeliveries: 0,
          onRoadCount: 0,
          inCafeBatchCount: 0,
          queueBufferMinutes: 0,
          note: 'Layanan pesan antar belum tersedia saat ini.',
        },
      };
    }

    const deliveryOps = await this.getDeliveryOperationsSettings();

    const evaluatedMethods = deliveryMethods.map((method) => {
      const opHours = (method.operatingHours ?? {}) as {
        startTime?: string;
        endTime?: string;
        badge?: 'hemat' | 'instan' | null;
      };
      const hasOperatingWindow = Boolean(opHours.startTime && opHours.endTime);
      const isWithinHours =
        !hasOperatingWindow ||
        isTimeInOperatingRange(currentTimeHHmm, opHours.startTime!, opHours.endTime!);

      const resolvedBadge: 'hemat' | 'instan' | null =
        opHours.badge === 'hemat' || opHours.badge === 'instan'
          ? opHours.badge
          : opHours.badge === null
            ? null
            : method.fulfillmentKind === 'internal_courier'
              ? 'hemat'
              : method.fulfillmentKind === 'external_courier'
                ? 'instan'
                : null;

      const feeResult = calculateStructuredFee({
        pricingMode: method.pricingMode as PricingMode,
        pricingConfig: (method.pricingConfig ?? {}) as StructuredPricingConfig,
        distanceM: straightLineDistanceM,
        maxDistanceM: method.maxDistanceM,
        currentTimeHHmm,
      });

      let available = true;
      let reason: string | undefined;

      if (!method.isActive) {
        available = false;
        reason = `${method.name} sedang nonaktif sementara`;
      } else if (method.fulfillmentKind === 'internal_courier' && !deliveryOps.isCafeCourierOnline) {
        available = false;
        reason =
          deliveryOps.cafeCourierOfflineReason?.trim() ||
          `${method.name} sedang offline sementara`;
      } else if (!isWithinHours) {
        available = false;
        reason = `${method.name} hanya melayani pukul ${opHours.startTime} - ${opHours.endTime} WIB`;
      } else if (!feeResult.available) {
        available = false;
        reason = feeResult.reason;
      }

      return {
        method,
        badge: resolvedBadge,
        available,
        outOfRange: feeResult.outOfRange,
        isPeakHour: feeResult.isPeakHour,
        deliveryFee: feeResult.finalFee,
        standardDeliveryFee: feeResult.baseCalculatedFee,
        peakSurcharge: feeResult.peakSurcharge,
        matchedTierLabel: feeResult.matchedTierLabel,
        reason,
      };
    });

    const visibleEvaluated = evaluatedMethods.filter((e) => e.method.isActive);
    const availableMethodsPayload = visibleEvaluated.map((e) => ({
      id: e.method.id,
      code: e.method.code,
      name: e.method.name,
      description: e.method.description,
      fulfillmentKind: e.method.fulfillmentKind,
      pricingMode: e.method.pricingMode,
      maxDistanceM: e.method.maxDistanceM,
      badge: e.badge,
      available: e.available,
      outOfRange: e.outOfRange,
      isPeakHour: e.isPeakHour,
      deliveryFee: e.deliveryFee,
      standardDeliveryFee: e.standardDeliveryFee,
      ...(e.matchedTierLabel ? { matchedTierLabel: e.matchedTierLabel } : {}),
      ...(e.reason ? { reason: e.reason } : {}),
    }));

    let chosen: (typeof evaluatedMethods)[number] | undefined;

    if (strict) {
      if (dto.preferredDeliveryType) {
        const preferred = evaluatedMethods.find(
          (e) => e.method.code === dto.preferredDeliveryType,
        );
        if (preferred) {
          if (!preferred.available) {
            throw new BadRequestException(
              preferred.reason ??
                `Layanan ${preferred.method.name} sedang tidak tersedia saat ini.`,
            );
          }
          chosen = preferred;
        } else {
          throw new BadRequestException(
            `Metode pengiriman '${dto.preferredDeliveryType}' tidak ditemukan atau tidak valid untuk pesan antar.`,
          );
        }
      } else {
        chosen = pickCheapestAvailable(evaluatedMethods);
      }

      if (!chosen) {
        const firstActiveReason =
          evaluatedMethods.find((e) => e.method.isActive && e.reason)?.reason ??
          evaluatedMethods[0]?.reason ??
          'Layanan pesan antar belum tersedia untuk alamat ini.';
        throw new BadRequestException(firstActiveReason);
      }
    } else {
      if (dto.preferredDeliveryType) {
        const preferred = visibleEvaluated.find(
          (e) => e.method.code === dto.preferredDeliveryType && e.available,
        );
        chosen = preferred ?? pickCheapestAvailable(visibleEvaluated);
      } else {
        chosen = pickCheapestAvailable(visibleEvaluated);
      }

      if (!chosen) {
        return {
          orderType: 'delivery',
          hasAvailableDelivery: false,
          deliveryType: '',
          shippingMethodId: null,
          fulfillmentKind: null,
          pricingMode: null,
          straightLineDistanceM,
          estimatedRoadDistanceM: Math.round(
            straightLineDistanceM * ROAD_DISTANCE_MULTIPLIER.cafe_courier,
          ),
          deliveryFee: 0n,
          standardDeliveryFee: 0n,
          autoDeliveryDiscount: 0n,
          isWithinCourierRange: straightLineDistanceM <= courierMaxDistanceM,
          isPeakHour: false,
          courierMaxDistanceM,
          gosendMaxDistanceM,
          estimatedDurationMinutes: 0,
          cafeLocation: {
            ...CAFE_LOCATION,
            ownDeliveryRadiusM: courierMaxDistanceM,
          },
          availableMethods: availableMethodsPayload,
          pricingRuleSnapshot: null,
          queueInfo: {
            activeCourierDeliveries: 0,
            onRoadCount: 0,
            inCafeBatchCount: 0,
            queueBufferMinutes: 0,
            note: 'Belum ada layanan pengantaran yang tersedia untuk alamat/jam ini.',
          },
        };
      }
    }

    const deliveryType = chosen.method.code;
    const fulfillmentKind = chosen.method.fulfillmentKind as FulfillmentKind;
    const isOwnCourier = fulfillmentKind === 'internal_courier';
    const isWithinCourierRange = straightLineDistanceM <= courierMaxDistanceM;

    const distanceMultiplier = isOwnCourier
      ? ROAD_DISTANCE_MULTIPLIER.cafe_courier
      : ROAD_DISTANCE_MULTIPLIER.gosend_estimate;
    const estimatedRoadDistanceM = Math.round(straightLineDistanceM * distanceMultiplier);

    const deliveryFee = chosen.deliveryFee;
    const standardFee = chosen.standardDeliveryFee;
    const autoDeliveryDiscount = 0n;

    const internalCodes = deliveryMethods
      .filter((m) => m.fulfillmentKind === 'internal_courier')
      .map((m) => m.code);
    const courierCodeFilter = internalCodes.length > 0 ? internalCodes : ['cafe_courier'];

    const [queueCounts] = await this.db
      .select({
        onRoadCount: sql<number>`count(*) FILTER (WHERE ${deliveries.status} IN ('picked_up', 'delivering'))::int`,
        inCafeBatchCount: sql<number>`count(*) FILTER (WHERE ${deliveries.status} IN ('assigned', 'ready_for_pickup'))::int`,
      })
      .from(deliveries)
      .where(
        and(
          inArray(deliveries.deliveryType, courierCodeFilter),
          inArray(deliveries.status, ['picked_up', 'delivering', 'assigned', 'ready_for_pickup']),
        ),
      );

    const onRoadCount = queueCounts?.onRoadCount ?? 0;
    const inCafeBatchCount = queueCounts?.inCafeBatchCount ?? 0;

    const prepBufferMinutes = 15;
    const travelTimeMinutes = Math.max(5, Math.round(estimatedRoadDistanceM / 400));

    let queueBufferMinutes = 0;
    let queueNote = `${chosen.method.name} siap di lokasi.`;

    if (isOwnCourier) {
      if (onRoadCount > 0) {
        queueBufferMinutes = onRoadCount * 20;
        queueNote = `Kurir kafe sedang dalam pengantaran (estimasi antrean +${queueBufferMinutes} mnt).`;
      } else if (inCafeBatchCount > 0) {
        queueBufferMinutes = inCafeBatchCount * 5;
        queueNote = `Pesanan masuk antrean batch pengantaran (+${queueBufferMinutes} mnt variasi rute).`;
      }
    } else {
      queueBufferMinutes = 10;
      queueNote = chosen.isPeakHour
        ? `Tarif Peak Hour ${chosen.method.name} sedang berlaku. Pengiriman menggunakan kurir instan pihak ketiga.`
        : `${chosen.method.name}. Pengiriman menggunakan kurir instan pihak ketiga.`;
    }

    const estimatedDurationMinutes = prepBufferMinutes + travelTimeMinutes + queueBufferMinutes;

    return {
      orderType: 'delivery',
      hasAvailableDelivery: true,
      deliveryType,
      shippingMethodId: chosen.method.id,
      fulfillmentKind,
      pricingMode: chosen.method.pricingMode as PricingMode,
      straightLineDistanceM,
      estimatedRoadDistanceM,
      deliveryFee,
      standardDeliveryFee: standardFee,
      autoDeliveryDiscount,
      isWithinCourierRange,
      isPeakHour: chosen.isPeakHour,
      courierMaxDistanceM,
      gosendMaxDistanceM,
      estimatedDurationMinutes,
      cafeLocation: {
        ...CAFE_LOCATION,
        ownDeliveryRadiusM: courierMaxDistanceM,
      },
      availableMethods: availableMethodsPayload,
      pricingRuleSnapshot: {
        source: 'shipping_methods',
        shippingMethodId: chosen.method.id,
        deliveryType,
        fulfillmentKind,
        pricingMode: chosen.method.pricingMode,
        baseFee: standardFee.toString(),
        peakSurcharge: chosen.peakSurcharge.toString(),
        finalFee: deliveryFee.toString(),
        isPeakHour: chosen.isPeakHour,
        maxDistanceM: chosen.method.maxDistanceM,
        distanceMultiplier,
        ...(chosen.matchedTierLabel ? { matchedTierLabel: chosen.matchedTierLabel } : {}),
      },
      queueInfo: {
        activeCourierDeliveries: onRoadCount + inCafeBatchCount,
        onRoadCount,
        inCafeBatchCount,
        queueBufferMinutes,
        note: queueNote,
      },
    };
  }

  listPricingRules() {
    return this.db.select().from(deliveryPricingRules).orderBy(desc(deliveryPricingRules.createdAt));
  }

  listDeliveryZones() {
    return this.db.select().from(deliveryZones).orderBy(deliveryZones.minDistanceM);
  }
}
