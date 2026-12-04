import { computed, ref, watch, watchEffect } from 'vue';
import { request } from '@/api/client';
import { useCartStore } from '@/stores/cart';
import { useGuestProfileStore } from '@/stores/guestProfile';
import {
  SANGRAY_CAFE_COORDS,
  calculateHaversineDistanceM,
  isValidDeliveryCoordinate,
  useLocationStore,
} from '@/stores/location';
import {
  COURIER_ACTIVE_SLOTS_STORAGE_KEY,
  COURIER_MAX_DISTANCE_STORAGE_KEY,
  COURIER_ONLINE_STORAGE_KEY,
  STORE_CLOSED_NOTE_STORAGE_KEY,
  STORE_OPEN_STORAGE_KEY,
  STORE_WEEKLY_SCHEDULE_STORAGE_KEY,
  V2_DELIVERY_SETTINGS_STORAGE_KEY,
  V2_PAYMENT_SETTINGS_STORAGE_KEY,
  evaluateStoreLiveStatus,
  getActiveGoSendFee,
  isTimeWithinOperationalWindow,
  loadBusinessProfile,
  loadDeliveryOperations,
  loadPaymentSettings,
  loadStoreOperations,
} from '@/utils/operationalStorage';
import { V2_SELECTED_VOUCHER_STORAGE_KEY } from '@/utils/promoStorage';
import {
  fetchPublicShippingMethods,
  type ShippingMethodItem,
} from '@/utils/shippingPaymentApi';
import type {
  ServerDeliverySlotDay,
  ServerDeliverySlotItem,
} from '@/components/checkout/CheckoutScheduleSheet.vue';

export interface AvailableQuoteShippingMethod {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  fulfillmentKind: 'pickup' | 'internal_courier' | 'external_courier';
  pricingMode: 'free' | 'flat' | 'distance_base_per_km' | 'tiered_zones';
  maxDistanceM: number | null;
  badge?: 'hemat' | 'instan' | null;
  available: boolean;
  outOfRange: boolean;
  isPeakHour: boolean;
  deliveryFee: bigint;
  standardDeliveryFee: bigint;
  matchedTierLabel?: string;
  reason?: string;
}

export interface ServerDeliveryQueueInfo {
  activeCourierDeliveries: number;
  onRoadCount?: number;
  inCafeBatchCount?: number;
  queueBufferMinutes: number;
  note: string;
}

export interface ServerDeliveryQuote {
  orderType: 'delivery' | 'pickup';
  hasAvailableDelivery?: boolean;
  deliveryType: string;
  shippingMethodId?: string | null;
  fulfillmentKind?: 'pickup' | 'internal_courier' | 'external_courier' | null;
  pricingMode?: 'free' | 'flat' | 'distance_base_per_km' | 'tiered_zones' | null;
  straightLineDistanceM: number;
  estimatedRoadDistanceM: number;
  deliveryFee: bigint;
  standardDeliveryFee: bigint;
  isWithinCourierRange: boolean;
  isPeakHour: boolean;
  courierMaxDistanceM: number;
  gosendMaxDistanceM: number;
  estimatedDurationMinutes: number;
  queueInfo?: ServerDeliveryQueueInfo;
  availableMethods?: AvailableQuoteShippingMethod[];
}

function pickCheapestAvailableMethod(
  methods: AvailableQuoteShippingMethod[],
): AvailableQuoteShippingMethod | undefined {
  let best: AvailableQuoteShippingMethod | undefined;
  for (const m of methods) {
    if (!m.available) continue;
    // Strict '<' menjaga urutan sort_order Admin bila ongkir sama
    if (!best || m.deliveryFee < best.deliveryFee) {
      best = m;
    }
  }
  return best;
}

export interface ServerDeliverySlotsResponse {
  storeStatus?: {
    isOpen: boolean;
    message?: string;
  };
  allowAsap?: boolean;
  allowScheduled?: boolean;
  asapUnavailableReason?: string | null;
  days?: ServerDeliverySlotDay[];
}

export function parseBigIntSafe(value: unknown, fallback = 0n): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? BigInt(Math.trunc(value)) : fallback;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^-?\d+$/.test(trimmed)) {
      try {
        return BigInt(trimmed);
      } catch {
        return fallback;
      }
    }
  }
  return fallback;
}

const OPERATIONAL_SYNC_KEYS = new Set<string>([
  V2_SELECTED_VOUCHER_STORAGE_KEY,
  STORE_OPEN_STORAGE_KEY,
  STORE_WEEKLY_SCHEDULE_STORAGE_KEY,
  STORE_CLOSED_NOTE_STORAGE_KEY,
  V2_DELIVERY_SETTINGS_STORAGE_KEY,
  COURIER_ONLINE_STORAGE_KEY,
  COURIER_MAX_DISTANCE_STORAGE_KEY,
  COURIER_ACTIVE_SLOTS_STORAGE_KEY,
  V2_PAYMENT_SETTINGS_STORAGE_KEY,
]);

export function useCheckoutDeliveryAndSlots() {
  const cartStore = useCartStore();
  const guestStore = useGuestProfileStore();
  const locationStore = useLocationStore();

  const storeOps = ref(loadStoreOperations());
  const deliveryOps = ref(loadDeliveryOperations());
  const paymentOps = ref(loadPaymentSettings());
  const businessProfile = ref(loadBusinessProfile());
  const nowTick = ref<Date>(new Date());
  let clockTimerId: number | null = null;

  const serverDeliverySlots = ref<ServerDeliverySlotsResponse | null>(null);
  const publicShippingMethods = ref<ShippingMethodItem[]>([]);
  const hasLoadedShippingMethods = ref(false);
  const serverDeliveryQuote = ref<ServerDeliveryQuote | null>(null);
  const deliveryQuoteError = ref<string | null>(null);
  const isFetchingQuote = ref(false);
  let quoteSeq = 0;
  let quoteDebounceId: ReturnType<typeof setTimeout> | null = null;

  function refreshOperationalSettings() {
    storeOps.value = loadStoreOperations();
    deliveryOps.value = loadDeliveryOperations();
    paymentOps.value = loadPaymentSettings();
    businessProfile.value = loadBusinessProfile();
    nowTick.value = new Date();
  }

  function isOperationalSyncKey(key: string | null): boolean {
    return key === null || OPERATIONAL_SYNC_KEYS.has(key);
  }

  function startClockTimer() {
    stopClockTimer();
    clockTimerId = window.setInterval(() => {
      nowTick.value = new Date();
    }, 60_000);
  }

  function stopClockTimer() {
    if (clockTimerId !== null) {
      window.clearInterval(clockTimerId);
      clockTimerId = null;
    }
  }

  function clearQuoteDebounce() {
    if (quoteDebounceId !== null) {
      clearTimeout(quoteDebounceId);
      quoteDebounceId = null;
    }
  }

  // 1. Status Toko (WIB) & Fulfillment
  const localStoreLiveStatus = computed(() =>
    evaluateStoreLiveStatus(storeOps.value, nowTick.value),
  );

  const isStoreOpenNow = computed<boolean>(() => {
    if (serverDeliverySlots.value?.storeStatus) {
      return Boolean(serverDeliverySlots.value.storeStatus.isOpen);
    }
    return localStoreLiveStatus.value.isOpenNow;
  });

  const storeClosedBannerText = computed<string>(() => {
    const serverMsg = serverDeliverySlots.value?.storeStatus?.message?.trim();
    const nextInfo = localStoreLiveStatus.value.nextOpenInfo;
    const rawBase =
      serverMsg || localStoreLiveStatus.value.detailText || 'Kafe sedang tutup saat ini.';
    const baseMsg = rawBase.endsWith('.') ? rawBase : `${rawBase}.`;
    if (nextInfo && !baseMsg.includes(nextInfo) && !/\d{2}\.\d{2}/.test(baseMsg)) {
      return `${baseMsg} ${nextInfo} WIB.`;
    }
    return baseMsg;
  });

  const minutesUntilOpenToday = computed<number | null>(() => {
    const live = localStoreLiveStatus.value;
    if (live.isOpenNow || live.reason !== 'outside_hours') return null;
    const openTime = live.todaySchedule?.openTime;
    if (!openTime || !/^\d{2}:\d{2}$/.test(openTime)) return null;
    const [oh, om] = openTime.split(':').map(Number);
    const openMin = oh * 60 + om;
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(nowTick.value);
      const h = Number(parts.find((p) => p.type === 'hour')?.value ?? NaN);
      const m = Number(parts.find((p) => p.type === 'minute')?.value ?? NaN);
      if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
      const diff = openMin - (h * 60 + m);
      return diff > 0 ? diff : null;
    } catch {
      return null;
    }
  });

  const openTimeSummaryLabel = computed<string>(() => {
    const info = localStoreLiveStatus.value.nextOpenInfo;
    return info ? `${info} WIB` : '';
  });

  const isCafeCourierInWindow = computed(() =>
    isTimeWithinOperationalWindow(
      deliveryOps.value.cafeCourierStartTime,
      deliveryOps.value.cafeCourierEndTime,
      nowTick.value,
    ),
  );
  const isCafeCourierActive = computed(
    () => deliveryOps.value.isCafeCourierOnline && isCafeCourierInWindow.value,
  );

  const isGoSendInWindow = computed(() =>
    isTimeWithinOperationalWindow(
      deliveryOps.value.gosendStartTime,
      deliveryOps.value.gosendEndTime,
      nowTick.value,
    ),
  );
  const isGoSendActive = computed(
    () => deliveryOps.value.isGoSendEnabled && isGoSendInWindow.value,
  );
  const activeGoSendPricing = computed(() => getActiveGoSendFee(deliveryOps.value, nowTick.value));

  const isPickupActive = computed(() => {
    if (hasLoadedShippingMethods.value) {
      return publicShippingMethods.value.some(
        (m) => m.isActive && m.fulfillmentKind === 'pickup',
      );
    }
    return false;
  });
  const isDeliveryActive = computed(() => {
    if (hasLoadedShippingMethods.value) {
      return publicShippingMethods.value.some(
        (m) => m.isActive && m.fulfillmentKind !== 'pickup',
      );
    }
    return false;
  });
  const courierMaxDistanceKm = computed(() => {
    if (serverDeliveryQuote.value?.courierMaxDistanceM) {
      return Number((serverDeliveryQuote.value.courierMaxDistanceM / 1000).toFixed(1));
    }
    return deliveryOps.value.courierMaxDistanceKm;
  });
  const gosendMaxDistanceKm = computed(() => {
    if (serverDeliveryQuote.value?.gosendMaxDistanceM) {
      return Number((serverDeliveryQuote.value.gosendMaxDistanceM / 1000).toFixed(1));
    }
    return deliveryOps.value.gosendMaxDistanceKm;
  });

  const orderType = ref<'delivery' | 'pickup'>(guestStore.preferredOrderType);
  watch(orderType, (val) => {
    guestStore.setPreferredOrderType(val);
  });
  const selectedDeliveryType = ref<string>('');
  const hasManualDeliverySelection = ref(false);

  function selectDeliveryType(code: string) {
    hasManualDeliverySelection.value = true;
    selectedDeliveryType.value = code;
  }

  async function fetchPublicShippingMethodsFromApi(): Promise<void> {
    try {
      const rows = await fetchPublicShippingMethods();
      publicShippingMethods.value = Array.isArray(rows) ? rows : [];
      hasLoadedShippingMethods.value = true;

      const activeDeliveryMethods = publicShippingMethods.value.filter(
        (m) => m.isActive && m.fulfillmentKind !== 'pickup',
      );
      const hasPickup = publicShippingMethods.value.some(
        (m) => m.isActive && m.fulfillmentKind === 'pickup',
      );

      if (activeDeliveryMethods.length > 0) {
        const stillValid = activeDeliveryMethods.some(
          (m) => m.code === selectedDeliveryType.value,
        );
        if (!stillValid) {
          selectedDeliveryType.value = '';
          hasManualDeliverySelection.value = false;
        }
      } else {
        selectedDeliveryType.value = '';
        hasManualDeliverySelection.value = false;
        if (hasPickup) {
          orderType.value = 'pickup';
        }
      }
    } catch {
      // Pertahankan state sebelumnya bila jaringan gagal agar tidak memicu false empty-state
    }
  }

  // 2. Jadwal Pemenuhan (Sinkron dengan GET /operations/delivery-slots)
  const timingMode = ref<'asap' | 'scheduled'>('asap');
  const selectedDateKey = ref<string>('');
  const selectedSlotId = ref<string>('');

  const deliverySlotDays = computed<ServerDeliverySlotDay[]>(
    () => serverDeliverySlots.value?.days ?? [],
  );
  const allowAsap = computed<boolean>(() => serverDeliverySlots.value?.allowAsap !== false);
  const allowScheduled = computed<boolean>(
    () => serverDeliverySlots.value?.allowScheduled !== false,
  );
  const pickupPrepMinutes = computed<number>(() => {
    const pickupMethod = publicShippingMethods.value.find(
      (m) => m.isActive && m.fulfillmentKind === 'pickup',
    );
    const dynamicPrep = pickupMethod?.operatingHours?.prepMinutes;
    if (typeof dynamicPrep === 'number' && dynamicPrep > 0) {
      return dynamicPrep;
    }
    return deliveryOps.value.pickupPrepMinutes;
  });
  const asapUnavailableReason = computed<string | null>(
    () => serverDeliverySlots.value?.asapUnavailableReason ?? null,
  );

  const selectedServerDay = computed<ServerDeliverySlotDay | null>(
    () => deliverySlotDays.value.find((d) => d.dateKey === selectedDateKey.value) ?? null,
  );
  const selectedServerSlot = computed<ServerDeliverySlotItem | null>(() => {
    if (!selectedServerDay.value) return null;
    return (
      selectedServerDay.value.slots.find((s) => s.id === selectedSlotId.value && s.isAvailable) ??
      null
    );
  });

  const scheduledSummaryLabel = computed<string>(() => {
    if (selectedServerDay.value && selectedServerSlot.value) {
      return `Jadwal: ${selectedServerDay.value.label}, ${selectedServerSlot.value.timeWindowLabel}`;
    }
    return 'Pilih slot jadwal pengantaran';
  });

  async function fetchDeliverySlotsFromApi() {
    try {
      const res = await request<ServerDeliverySlotsResponse>('/operations/delivery-slots', {
        skipAuthRedirect: true,
      });
      if (res && typeof res === 'object') {
        serverDeliverySlots.value = res;
        const days = Array.isArray(res.days) ? res.days : [];
        if (days.length > 0) {
          const hasAvailableSlot = (day: ServerDeliverySlotDay | undefined): boolean =>
            Boolean(day && !day.isClosed && day.slots.some((s) => s.isAvailable));
          const currentDay = days.find((d) => d.dateKey === selectedDateKey.value);
          const firstOpenDay = days.find((d) => hasAvailableSlot(d)) ?? null;
          if (!hasAvailableSlot(currentDay)) {
            if (firstOpenDay) {
              selectedDateKey.value = firstOpenDay.dateKey;
              const firstSlot = firstOpenDay.slots.find((s) => s.isAvailable);
              selectedSlotId.value = firstSlot?.id ?? '';
            } else {
              selectedDateKey.value = '';
              selectedSlotId.value = '';
            }
          } else if (currentDay) {
            const validCurrentSlot = currentDay.slots.find(
              (s) => s.id === selectedSlotId.value && s.isAvailable,
            );
            if (!validCurrentSlot) {
              selectedSlotId.value = currentDay.slots.find((s) => s.isAvailable)?.id ?? '';
            }
          }
        }
        if (res.allowScheduled === false && timingMode.value === 'scheduled') {
          timingMode.value = 'asap';
        } else if (res.allowAsap === false && res.allowScheduled !== false && timingMode.value === 'asap') {
          timingMode.value = 'scheduled';
        }
      }
    } catch {
      // Pertahankan data terakhir bila jaringan sementara gagal
    }
  }

  // 3. Pin Peta & Server Delivery Quote
  const hasValidDeliveryPin = computed<boolean>(() =>
    isValidDeliveryCoordinate(guestStore.profile.latitude, guestStore.profile.longitude),
  );

  const distanceM = computed(() => {
    if (serverDeliveryQuote.value && hasValidDeliveryPin.value) {
      return serverDeliveryQuote.value.straightLineDistanceM;
    }
    const { latitude, longitude } = guestStore.profile;
    if (!isValidDeliveryCoordinate(latitude, longitude)) return null;
    return calculateHaversineDistanceM(
      SANGRAY_CAFE_COORDS.lat,
      SANGRAY_CAFE_COORDS.lng,
      latitude as number,
      longitude as number,
    );
  });

  const distanceKmLabel = computed(() => {
    if (distanceM.value === null) return null;
    return (distanceM.value / 1000).toFixed(1);
  });

  const isInCafeCourierRange = computed(() => {
    if (serverDeliveryQuote.value) {
      return serverDeliveryQuote.value.isWithinCourierRange;
    }
    if (distanceM.value === null) return true;
    return distanceM.value <= courierMaxDistanceKm.value * 1000;
  });

  const isInGoSendRange = computed(() => {
    if (distanceM.value === null) return true;
    const maxM =
      serverDeliveryQuote.value?.gosendMaxDistanceM ?? gosendMaxDistanceKm.value * 1000;
    return distanceM.value <= maxM;
  });

  async function runServerDeliveryQuote(): Promise<void> {
    if (orderType.value !== 'delivery') {
      serverDeliveryQuote.value = null;
      deliveryQuoteError.value = null;
      return;
    }
    if (!hasLoadedShippingMethods.value || !isDeliveryActive.value) {
      serverDeliveryQuote.value = null;
      deliveryQuoteError.value = null;
      return;
    }
    const lat = guestStore.profile.latitude;
    const lng = guestStore.profile.longitude;
    if (!isValidDeliveryCoordinate(lat, lng)) {
      serverDeliveryQuote.value = null;
      deliveryQuoteError.value = null;
      return;
    }

    const reqId = ++quoteSeq;
    isFetchingQuote.value = true;
    deliveryQuoteError.value = null;
    try {
      const payload: Record<string, unknown> = {
        orderType: 'delivery',
        latitude: lat,
        longitude: lng,
        subtotal: cartStore.subtotal.toString(),
      };
      if (hasManualDeliverySelection.value && selectedDeliveryType.value) {
        payload.preferredDeliveryType = selectedDeliveryType.value;
      }
      if (timingMode.value === 'scheduled' && selectedServerSlot.value?.startTime) {
        payload.scheduledSlotStart = selectedServerSlot.value.startTime;
      }
      type DeliveryQuoteRawResponse = Record<string, unknown>;
      const res = await request<DeliveryQuoteRawResponse>('/pricing/delivery-quote', {
        method: 'POST',
        body: JSON.stringify(payload),
        skipAuthRedirect: true,
      });
      if (reqId !== quoteSeq) return;
      if (res && typeof res === 'object') {
        const courierMaxM = Number(
          res.courierMaxDistanceM ?? deliveryOps.value.courierMaxDistanceKm * 1000,
        );
        const gosendMaxM = Number(
          res.gosendMaxDistanceM ?? deliveryOps.value.gosendMaxDistanceKm * 1000,
        );
        if (Number.isFinite(courierMaxM) && courierMaxM > 0) {
          locationStore.setServerCourierMaxDistanceM(courierMaxM);
        }
        const rawAvailable = Array.isArray((res as Record<string, unknown>).availableMethods)
          ? ((res as Record<string, unknown>).availableMethods as Array<Record<string, unknown>>)
          : [];
        const availableMethods: AvailableQuoteShippingMethod[] = rawAvailable.map((m) => ({
          id: String(m.id ?? ''),
          code: String(m.code ?? ''),
          name: String(m.name ?? ''),
          description: typeof m.description === 'string' ? m.description : null,
          fulfillmentKind:
            m.fulfillmentKind === 'internal_courier' || m.fulfillmentKind === 'pickup'
              ? m.fulfillmentKind
              : 'external_courier',
          pricingMode:
            m.pricingMode === 'free' ||
            m.pricingMode === 'distance_base_per_km' ||
            m.pricingMode === 'tiered_zones'
              ? m.pricingMode
              : 'flat',
          maxDistanceM: typeof m.maxDistanceM === 'number' ? m.maxDistanceM : null,
          badge: m.badge === 'hemat' || m.badge === 'instan' ? m.badge : null,
          available: Boolean(m.available),
          outOfRange: Boolean(m.outOfRange),
          isPeakHour: Boolean(m.isPeakHour),
          deliveryFee: parseBigIntSafe(m.deliveryFee, 0n),
          standardDeliveryFee: parseBigIntSafe(m.standardDeliveryFee, parseBigIntSafe(m.deliveryFee, 0n)),
          ...(typeof m.matchedTierLabel === 'string' ? { matchedTierLabel: m.matchedTierLabel } : {}),
          ...(typeof m.reason === 'string' ? { reason: m.reason } : {}),
        }));

        const hasAvailableDelivery =
          res.hasAvailableDelivery !== false &&
          (availableMethods.length > 0
            ? availableMethods.some((m) => m.available)
            : Boolean(res.deliveryType));
        const resolvedDeliveryType =
          hasAvailableDelivery && typeof res.deliveryType === 'string' ? res.deliveryType : '';

        serverDeliveryQuote.value = {
          orderType: 'delivery',
          hasAvailableDelivery,
          deliveryType: resolvedDeliveryType,
          shippingMethodId: typeof (res as Record<string, unknown>).shippingMethodId === 'string'
            ? String((res as Record<string, unknown>).shippingMethodId)
            : null,
          fulfillmentKind:
            res.fulfillmentKind === 'pickup' ||
            res.fulfillmentKind === 'internal_courier' ||
            res.fulfillmentKind === 'external_courier'
              ? res.fulfillmentKind
              : null,
          pricingMode:
            res.pricingMode === 'free' ||
            res.pricingMode === 'flat' ||
            res.pricingMode === 'distance_base_per_km' ||
            res.pricingMode === 'tiered_zones'
              ? res.pricingMode
              : null,
          straightLineDistanceM: Number(res.straightLineDistanceM ?? 0),
          estimatedRoadDistanceM: Number(res.estimatedRoadDistanceM ?? 0),
          deliveryFee: parseBigIntSafe(res.deliveryFee, 0n),
          standardDeliveryFee: parseBigIntSafe(
            res.standardDeliveryFee,
            parseBigIntSafe(res.deliveryFee, 0n),
          ),
          isWithinCourierRange: Boolean(res.isWithinCourierRange),
          isPeakHour: Boolean(res.isPeakHour),
          courierMaxDistanceM: Number.isFinite(courierMaxM)
            ? courierMaxM
            : deliveryOps.value.courierMaxDistanceKm * 1000,
          gosendMaxDistanceM: Number.isFinite(gosendMaxM)
            ? gosendMaxM
            : deliveryOps.value.gosendMaxDistanceKm * 1000,
          estimatedDurationMinutes: Number(res.estimatedDurationMinutes ?? 30),
          ...(res.queueInfo && typeof res.queueInfo === 'object'
            ? {
                queueInfo: {
                  activeCourierDeliveries: Number((res.queueInfo as Record<string, unknown>).activeCourierDeliveries ?? 0),
                  onRoadCount: Number((res.queueInfo as Record<string, unknown>).onRoadCount ?? 0),
                  inCafeBatchCount: Number((res.queueInfo as Record<string, unknown>).inCafeBatchCount ?? 0),
                  queueBufferMinutes: Number((res.queueInfo as Record<string, unknown>).queueBufferMinutes ?? 0),
                  note: String((res.queueInfo as Record<string, unknown>).note ?? ''),
                },
              }
            : {}),
          ...(availableMethods.length > 0 ? { availableMethods } : {}),
        };

        if (hasAvailableDelivery && resolvedDeliveryType) {
          if (selectedDeliveryType.value !== resolvedDeliveryType) {
            selectedDeliveryType.value = resolvedDeliveryType;
          }
        } else {
          selectedDeliveryType.value = '';
          hasManualDeliverySelection.value = false;
        }
      }
    } catch (err: unknown) {
      if (reqId !== quoteSeq) return;
      serverDeliveryQuote.value = null;
      deliveryQuoteError.value =
        err instanceof Error && err.message
          ? err.message
          : 'Gagal menghitung ongkos kirim dari server.';
    } finally {
      if (reqId === quoteSeq) {
        isFetchingQuote.value = false;
      }
    }
  }

  function scheduleServerDeliveryQuote(immediate = false): void {
    clearQuoteDebounce();
    if (immediate) {
      void runServerDeliveryQuote();
      return;
    }
    quoteDebounceId = setTimeout(() => {
      quoteDebounceId = null;
      void runServerDeliveryQuote();
    }, 250);
  }

  watch(
    () => localStoreLiveStatus.value.isOpenNow,
    (nextOpen, prevOpen) => {
      if (nextOpen !== prevOpen) {
        void fetchDeliverySlotsFromApi().then(() => {
          scheduleServerDeliveryQuote(true);
        });
      }
    },
  );

  watch(
    [
      orderType,
      selectedDeliveryType,
      timingMode,
      () => selectedServerSlot.value?.startTime,
      () => guestStore.profile.latitude,
      () => guestStore.profile.longitude,
      () => cartStore.subtotal.toString(),
    ],
    (
      [nextOrderType, nextSelectedType, nextTiming, nextSlotStart, nextLat, nextLng],
      [prevOrderType, prevSelectedType, prevTiming, prevSlotStart, prevLat, prevLng],
    ) => {
      if (
        nextLat !== prevLat ||
        nextLng !== prevLng ||
        nextTiming !== prevTiming ||
        nextSlotStart !== prevSlotStart
      ) {
        hasManualDeliverySelection.value = false;
      }
      const onlyAutoSyncedFromQuote =
        nextOrderType === prevOrderType &&
        nextTiming === prevTiming &&
        nextSlotStart === prevSlotStart &&
        nextLat === prevLat &&
        nextLng === prevLng &&
        nextSelectedType !== prevSelectedType &&
        !hasManualDeliverySelection.value &&
        serverDeliveryQuote.value?.deliveryType === nextSelectedType;
      if (onlyAutoSyncedFromQuote) {
        return;
      }
      scheduleServerDeliveryQuote();
    },
  );

  watchEffect(() => {
    if (!hasLoadedShippingMethods.value) return;

    if (orderType.value === 'delivery' && !isDeliveryActive.value && isPickupActive.value) {
      orderType.value = 'pickup';
    } else if (orderType.value === 'pickup' && !isPickupActive.value && isDeliveryActive.value) {
      orderType.value = 'delivery';
    }

    const quotedMethods = serverDeliveryQuote.value?.availableMethods;
    if (quotedMethods && quotedMethods.length > 0) {
      const currentQuoted = quotedMethods.find((m) => m.code === selectedDeliveryType.value);
      if (!currentQuoted || !currentQuoted.available) {
        const cheapest = pickCheapestAvailableMethod(quotedMethods);
        selectedDeliveryType.value = cheapest?.code ?? '';
        hasManualDeliverySelection.value = false;
      }
      return;
    }

    const activeDeliveryMethods = publicShippingMethods.value.filter(
      (m) => m.isActive && m.fulfillmentKind !== 'pickup',
    );
    if (activeDeliveryMethods.length === 0 && selectedDeliveryType.value !== '') {
      selectedDeliveryType.value = '';
      hasManualDeliverySelection.value = false;
    }
  });

  // Kalkulasi Ongkir (Prioritas Server Delivery Quote F-H07 — tanpa angka fiktif saat DB kosong)
  const deliveryFee = computed<bigint>(() => {
    if (orderType.value === 'pickup') return 0n;
    if (serverDeliveryQuote.value) {
      return serverDeliveryQuote.value.deliveryFee;
    }
    return 0n;
  });

  const cafeCourierDisplayFee = computed<bigint>(() => {
    const internalFromQuote = serverDeliveryQuote.value?.availableMethods?.find(
      (m) => m.fulfillmentKind === 'internal_courier' && m.available,
    );
    if (internalFromQuote) {
      return internalFromQuote.deliveryFee;
    }
    if (
      serverDeliveryQuote.value?.fulfillmentKind === 'internal_courier' ||
      serverDeliveryQuote.value?.deliveryType === 'cafe_courier'
    ) {
      return serverDeliveryQuote.value.deliveryFee;
    }
    return BigInt(deliveryOps.value.cafeCourierFee);
  });

  const gosendDisplayFee = computed<bigint>(() => {
    const externalFromQuote = serverDeliveryQuote.value?.availableMethods?.find(
      (m) => m.fulfillmentKind === 'external_courier' && m.available,
    );
    if (externalFromQuote) {
      return externalFromQuote.deliveryFee;
    }
    if (
      serverDeliveryQuote.value?.fulfillmentKind === 'external_courier' ||
      serverDeliveryQuote.value?.deliveryType === 'gosend_estimate'
    ) {
      return serverDeliveryQuote.value.deliveryFee;
    }
    return BigInt(activeGoSendPricing.value.fee);
  });

  return {
    storeOps,
    deliveryOps,
    paymentOps,
    businessProfile,
    nowTick,
    serverDeliverySlots,
    publicShippingMethods,
    hasLoadedShippingMethods,
    serverDeliveryQuote,
    deliveryQuoteError,
    isFetchingQuote,
    isStoreOpenNow,
    localStoreLiveStatus,
    minutesUntilOpenToday,
    openTimeSummaryLabel,
    storeClosedBannerText,
    isCafeCourierActive,
    isGoSendActive,
    activeGoSendPricing,
    isPickupActive,
    isDeliveryActive,
    courierMaxDistanceKm,
    gosendMaxDistanceKm,
    orderType,
    selectedDeliveryType,
    selectDeliveryType,
    timingMode,
    selectedDateKey,
    selectedSlotId,
    deliverySlotDays,
    allowAsap,
    allowScheduled,
    pickupPrepMinutes,
    asapUnavailableReason,
    selectedServerDay,
    selectedServerSlot,
    scheduledSummaryLabel,
    hasValidDeliveryPin,
    distanceKmLabel,
    isInCafeCourierRange,
    isInGoSendRange,
    deliveryFee,
    cafeCourierDisplayFee,
    gosendDisplayFee,
    refreshOperationalSettings,
    isOperationalSyncKey,
    startClockTimer,
    stopClockTimer,
    clearQuoteDebounce,
    fetchDeliverySlotsFromApi,
    fetchPublicShippingMethodsFromApi,
    scheduleServerDeliveryQuote,
  };
}
