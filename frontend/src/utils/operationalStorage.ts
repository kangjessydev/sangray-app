import { request } from '@/api/client';

export const STORE_OPEN_STORAGE_KEY = 'sangray_store_is_open';
export const STORE_WEEKLY_SCHEDULE_STORAGE_KEY = 'sangray_store_weekly_schedule';
export const STORE_CLOSED_NOTE_STORAGE_KEY = 'sangray_store_closed_note';
export const STORE_SCHEDULING_STORAGE_KEY = 'sangray_store_scheduling';

export const COURIER_ONLINE_STORAGE_KEY = 'sangray_courier_online';
export const COURIER_MAX_DISTANCE_STORAGE_KEY = 'sangray_courier_max_distance_km';
export const COURIER_ACTIVE_SLOTS_STORAGE_KEY = 'sangray_courier_active_slots';
export const V2_DELIVERY_SETTINGS_STORAGE_KEY = 'sangray_v2_delivery_settings';

export const V2_BUSINESS_PROFILE_STORAGE_KEY = 'sangray_v2_business_profile';
export const V2_PAYMENT_SETTINGS_STORAGE_KEY = 'sangray_v2_payment_settings';

export const COURIER_SOUND_ENABLED_STORAGE_KEY = 'sangray_courier_sound_enabled';
export const V2_NOTIFICATION_SETTINGS_STORAGE_KEY = 'sangray_v2_notification_settings';

export interface StoreDaySchedule {
  day: number; // 0 = Minggu .. 6 = Sabtu (sesuai Date.getDay())
  label: string;
  isOpen: boolean;
  closesNextDay?: boolean;
  openTime: string;
  closeTime: string;
}

export function isValidScheduleTimeOrder(
  openTime: string,
  closeTime: string,
  closesNextDay = false,
): boolean {
  const open = openTime.slice(0, 5);
  const close = closeTime.slice(0, 5);
  return closesNextDay ? close < open : open < close;
}

export interface ScheduledTimeSlot {
  startTime: string;
  endTime: string;
}

export interface StoreOperationsSettings {
  isOpen: boolean;
  closedNote: string;
  weeklySchedule: StoreDaySchedule[];
  allowScheduledOrders?: boolean;
  scheduledMaxDaysAhead?: number;
  slotIntervalMinutes?: 30 | 60;
  scheduledDayOffsets?: number[];
  scheduledTimeSlots?: ScheduledTimeSlot[];
}

export interface DeliveryOperationsSettings {
  isCafeCourierOnline: boolean;
  cafeCourierOfflineReason?: string;
  courierMaxDistanceKm: number;
  courierActiveSlots: string[];
  cafeCourierStartTime: string;
  cafeCourierEndTime: string;
  cafeCourierFee: number;
  isGoSendEnabled: boolean;
  gosendStartTime: string;
  gosendEndTime: string;
  gosendMaxDistanceKm: number;
  gosendFee: number;
  gosendPeakEnabled: boolean;
  gosendPeakStartTime: string;
  gosendPeakEndTime: string;
  gosendPeakFee: number;
  isPickupEnabled: boolean;
  pickupPrepMinutes: number;
}

export interface BusinessProfileSettings {
  storeName: string;
  branchName: string;
  outletAddress: string;
  mapsUrl: string;
  cashierWhatsapp: string;
  tagline: string;
}

export const OPERATIONAL_SETTINGS_UPDATED_EVENT = 'sangray:operational-settings-updated';

export function notifyOperationalSettingsUpdated(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(OPERATIONAL_SETTINGS_UPDATED_EVENT));
  } catch {
    // Abaikan di lingkungan non-browser
  }
}

export function subscribeOperationalSettingsUpdated(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const watchedKeys = new Set([
    STORE_OPEN_STORAGE_KEY,
    STORE_WEEKLY_SCHEDULE_STORAGE_KEY,
    STORE_CLOSED_NOTE_STORAGE_KEY,
    V2_DELIVERY_SETTINGS_STORAGE_KEY,
    V2_BUSINESS_PROFILE_STORAGE_KEY,
    V2_PAYMENT_SETTINGS_STORAGE_KEY,
  ]);
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || watchedKeys.has(event.key)) {
      listener();
    }
  };
  window.addEventListener(OPERATIONAL_SETTINGS_UPDATED_EVENT, listener);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(OPERATIONAL_SETTINGS_UPDATED_EVENT, listener);
    window.removeEventListener('storage', handleStorage);
  };
}

export interface PaymentChannelSettings {
  qrisEnabled: boolean;
  qrisImageUrl: string | null;
  bankTransferEnabled: boolean;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  codEnabled: boolean;
}

export interface NotificationSettings {
  adminSoundEnabled: boolean;
  courierSoundEnabled: boolean;
  pushEnabled: boolean;
  persistentRingEnabled?: boolean;
  keepScreenAwake?: boolean;
}

export const DEFAULT_WEEKLY_SCHEDULE: StoreDaySchedule[] = [
  { day: 1, label: 'Senin', isOpen: true, openTime: '09:00', closeTime: '22:00' },
  { day: 2, label: 'Selasa', isOpen: true, openTime: '09:00', closeTime: '22:00' },
  { day: 3, label: 'Rabu', isOpen: true, openTime: '09:00', closeTime: '22:00' },
  { day: 4, label: 'Kamis', isOpen: true, openTime: '09:00', closeTime: '22:00' },
  { day: 5, label: 'Jumat', isOpen: true, openTime: '09:00', closeTime: '22:00' },
  { day: 6, label: 'Sabtu', isOpen: true, openTime: '09:00', closeTime: '23:00' },
  { day: 0, label: 'Minggu', isOpen: false, openTime: '10:00', closeTime: '21:00' },
];

export const DEFAULT_COURIER_ACTIVE_SLOTS = ['instant', '13:00 - 15:00', '15:00 - 17:00'];

export const DEFAULT_STORE_OPERATIONS: StoreOperationsSettings = {
  isOpen: true,
  closedNote: '',
  allowScheduledOrders: false,
  weeklySchedule: DEFAULT_WEEKLY_SCHEDULE.map((item) => ({ ...item })),
};

export const DEFAULT_DELIVERY_OPERATIONS: DeliveryOperationsSettings = {
  isCafeCourierOnline: true,
  cafeCourierOfflineReason: '',
  courierMaxDistanceKm: 1,
  courierActiveSlots: [...DEFAULT_COURIER_ACTIVE_SLOTS],
  cafeCourierStartTime: '09:00',
  cafeCourierEndTime: '19:00',
  cafeCourierFee: 5000,
  isGoSendEnabled: true,
  gosendStartTime: '08:00',
  gosendEndTime: '21:00',
  gosendMaxDistanceKm: 5,
  gosendFee: 12000,
  gosendPeakEnabled: false,
  gosendPeakStartTime: '16:00',
  gosendPeakEndTime: '19:00',
  gosendPeakFee: 18000,
  isPickupEnabled: true,
  pickupPrepMinutes: 15,
};

export const DEFAULT_BUSINESS_PROFILE: BusinessProfileSettings = {
  storeName: 'Sangray',
  branchName: 'Outlet Soreang',
  outletAddress: 'Jl. Sukaramai No. 111, Cingcin, Soreang, Kab. Bandung, Jawa Barat 40914',
  mapsUrl: 'https://maps.google.com/?q=-7.0252,107.5454',
  cashierWhatsapp: '',
  tagline: 'Specialty Coffee & Roastery',
};

export function formatOperationalWhatsappNumber(raw?: string | null): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length < 8) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
}

export const DEFAULT_PAYMENT_SETTINGS: PaymentChannelSettings = {
  qrisEnabled: true,
  qrisImageUrl: null,
  bankTransferEnabled: true,
  bankName: 'Bank BCA',
  bankAccountNumber: '',
  bankAccountHolder: '',
  codEnabled: false,
};

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  adminSoundEnabled: true,
  courierSoundEnabled: true,
  pushEnabled: false,
  persistentRingEnabled: true,
  keepScreenAwake: false,
};

export interface SafeStorageWriteResult {
  ok: boolean;
  isQuotaExceeded: boolean;
  error?: unknown;
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const domErr = err as { name?: string; code?: number };
  return (
    domErr.name === 'QuotaExceededError' ||
    domErr.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    domErr.code === 22 ||
    domErr.code === 1014
  );
}

export function safeLocalStorageSetItem(key: string, value: string): SafeStorageWriteResult {
  try {
    localStorage.setItem(key, value);
    return { ok: true, isQuotaExceeded: false };
  } catch (err: unknown) {
    const quotaExceeded = isQuotaExceededError(err);
    console.warn(
      quotaExceeded
        ? `[v2OperationalStorage] QuotaExceededError saat menyimpan "${key}".`
        : `[v2OperationalStorage] Gagal menyimpan "${key}" ke localStorage.`,
      err,
    );
    return { ok: false, isQuotaExceeded: quotaExceeded, error: err };
  }
}

function readRawItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeRawItem(key: string, value: string): boolean {
  return safeLocalStorageSetItem(key, value).ok;
}

function readJsonItem<T>(key: string): Partial<T> | null {
  const raw = readRawItem(key);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Partial<T>;
    }
  } catch {
    // Abaikan JSON tidak valid
  }
  return null;
}

function clampDistanceKm(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_DELIVERY_OPERATIONS.courierMaxDistanceKm;
  return Math.min(20, Math.max(1, Math.round(num)));
}

function clampGosendDistanceKm(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_DELIVERY_OPERATIONS.gosendMaxDistanceKm;
  return Math.min(25, Math.max(1, Math.round(num)));
}

function normalizeTimeString(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(trimmed) ? trimmed : fallback;
}

function clampFee(value: unknown, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.round(num);
}

function normalizePickupPrepMinutes(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_DELIVERY_OPERATIONS.pickupPrepMinutes;
  return Math.min(180, Math.max(5, Math.round(num)));
}

export function parseTimeToMinutes(timeStr: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeStr.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function isStartBeforeEndTime(startTime: string, endTime: string): boolean {
  const startMinutes = parseTimeToMinutes(startTime);
  const endMinutes = parseTimeToMinutes(endTime);
  if (startMinutes === null || endMinutes === null) return false;
  return startMinutes < endMinutes;
}

export interface JakartaTimeParts {
  dateStr: string;
  dayOfWeek: number; // 0 = Minggu .. 6 = Sabtu (sesuai Date.getDay() di WIB)
  hour: number;
  minute: number;
  totalMinutes: number;
}

export function getJakartaTimeParts(now: Date = new Date()): JakartaTimeParts {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(now);
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }

  const year = map.year ?? '1970';
  const month = map.month ?? '01';
  const day = map.day ?? '01';
  const rawHour = Number(map.hour ?? '0');
  const hour = Number.isFinite(rawHour) ? rawHour % 24 : 0;
  const rawMinute = Number(map.minute ?? '0');
  const minute = Number.isFinite(rawMinute) ? Math.max(0, Math.min(59, rawMinute)) : 0;
  const dateStr = `${year}-${month}-${day}`;
  const dayOfWeek = new Date(`${dateStr}T12:00:00Z`).getUTCDay();

  return {
    dateStr,
    dayOfWeek,
    hour,
    minute,
    totalMinutes: hour * 60 + minute,
  };
}

export function isTimeWithinOperationalWindow(
  startTime: string,
  endTime: string,
  now: Date = new Date(),
): boolean {
  const startMinutes = parseTimeToMinutes(startTime);
  const endMinutes = parseTimeToMinutes(endTime);
  if (startMinutes === null || endMinutes === null) return true;
  if (startMinutes === endMinutes) return true;

  const { totalMinutes: currentMinutes } = getJakartaTimeParts(now);
  if (startMinutes < endMinutes) {
    return currentMinutes >= startMinutes && currentMinutes < endMinutes;
  }
  return currentMinutes >= startMinutes || currentMinutes < endMinutes;
}

export function formatTimeDot(hhmm: string): string {
  return hhmm.trim().replace(':', '.');
}

export interface StoreLiveStatus {
  isOpenNow: boolean;
  reason: 'open' | 'temporary_closed' | 'day_off' | 'outside_hours';
  todayDay: number;
  todaySchedule: StoreDaySchedule | null;
  todayHoursDot: string;
  headerStatusText: string;
  badgeLabel: 'Buka' | 'Tutup';
  detailText: string;
  closedNote: string;
  nextOpenInfo: string | null;
}

function findNextOpenDayInfo(
  weeklySchedule: StoreDaySchedule[],
  todayDay: number,
): string | null {
  for (let offset = 1; offset <= 7; offset += 1) {
    const targetDay = (todayDay + offset) % 7;
    const match = weeklySchedule.find((item) => item.day === targetDay);
    if (match && match.isOpen) {
      const timeLabel = formatTimeDot(match.openTime);
      if (offset === 1) return `Buka besok ${timeLabel}`;
      return `Buka ${match.label} ${timeLabel}`;
    }
  }
  return null;
}

export function evaluateStoreLiveStatus(
  storeOps: StoreOperationsSettings,
  now: Date = new Date(),
): StoreLiveStatus {
  const { dayOfWeek: todayDay, totalMinutes: nowMinutes } = getJakartaTimeParts(now);
  const schedule = normalizeWeeklySchedule(storeOps.weeklySchedule);
  const todaySchedule = schedule.find((item) => item.day === todayDay) ?? null;
  const yesterdayDay = (todayDay + 6) % 7;
  const yesterdaySchedule = schedule.find((item) => item.day === yesterdayDay) ?? null;
  const closedNote = String(storeOps.closedNote ?? '').trim();
  const todayHoursDot =
    todaySchedule && todaySchedule.isOpen
      ? `${formatTimeDot(todaySchedule.openTime)} – ${formatTimeDot(todaySchedule.closeTime)}`
      : 'Libur';
  const nextOpenInfo = findNextOpenDayInfo(schedule, todayDay);

  if (!storeOps.isOpen) {
    const shortNote = closedNote && closedNote.length <= 24 ? closedNote : 'Sementara';
    return {
      isOpenNow: false,
      reason: 'temporary_closed',
      todayDay,
      todaySchedule,
      todayHoursDot,
      headerStatusText: `Tutup • ${shortNote}`,
      badgeLabel: 'Tutup',
      detailText: closedNote || 'Toko sedang tutup sementara.',
      closedNote,
      nextOpenInfo,
    };
  }

  // Cek carry-over cross-midnight dari jadwal kemarin (mis. 20:00 - 02:00 saat dini hari berikutnya)
  if (yesterdaySchedule && yesterdaySchedule.isOpen) {
    const prevOpenMin = parseTimeToMinutes(yesterdaySchedule.openTime);
    const prevCloseMin = parseTimeToMinutes(yesterdaySchedule.closeTime);
    if (
      prevOpenMin !== null &&
      prevCloseMin !== null &&
      prevCloseMin < prevOpenMin &&
      nowMinutes < prevCloseMin
    ) {
      const overnightHoursDot = `${formatTimeDot(yesterdaySchedule.openTime)} – ${formatTimeDot(yesterdaySchedule.closeTime)}`;
      return {
        isOpenNow: true,
        reason: 'open',
        todayDay,
        todaySchedule,
        todayHoursDot: overnightHoursDot,
        headerStatusText: `Buka • ${overnightHoursDot}`,
        badgeLabel: 'Buka',
        detailText: `Buka (lanjutan jam operasional kemarin hingga ${formatTimeDot(yesterdaySchedule.closeTime)} WIB)`,
        closedNote: '',
        nextOpenInfo,
      };
    }
  }

  if (!todaySchedule || !todaySchedule.isOpen) {
    return {
      isOpenNow: false,
      reason: 'day_off',
      todayDay,
      todaySchedule,
      todayHoursDot: 'Libur',
      headerStatusText: nextOpenInfo ? `Tutup • ${nextOpenInfo}` : 'Tutup • Libur Hari Ini',
      badgeLabel: 'Tutup',
      detailText: nextOpenInfo
        ? `Outlet libur hari ini. ${nextOpenInfo} WIB.`
        : 'Outlet sedang libur hari ini.',
      closedNote: '',
      nextOpenInfo,
    };
  }

  const openMinutes = parseTimeToMinutes(todaySchedule.openTime);
  const closeMinutes = parseTimeToMinutes(todaySchedule.closeTime);
  const isCrossMidnight =
    openMinutes !== null && closeMinutes !== null && closeMinutes < openMinutes;
  const isWithinHours = isCrossMidnight
    ? nowMinutes >= (openMinutes ?? 0)
    : isTimeWithinOperationalWindow(todaySchedule.openTime, todaySchedule.closeTime, now);

  if (isWithinHours) {
    return {
      isOpenNow: true,
      reason: 'open',
      todayDay,
      todaySchedule,
      todayHoursDot,
      headerStatusText: `Buka • ${todayHoursDot}`,
      badgeLabel: 'Buka',
      detailText: `Buka hari ini ${todayHoursDot} WIB`,
      closedNote: '',
      nextOpenInfo,
    };
  }

  const opensLaterToday = openMinutes !== null && nowMinutes < openMinutes;
  const upcomingText = opensLaterToday
    ? `Buka ${formatTimeDot(todaySchedule.openTime)}`
    : nextOpenInfo ?? `Buka ${todayHoursDot}`;

  return {
    isOpenNow: false,
    reason: 'outside_hours',
    todayDay,
    todaySchedule,
    todayHoursDot,
    headerStatusText: `Tutup • ${upcomingText}`,
    badgeLabel: 'Tutup',
    detailText: opensLaterToday
      ? `Belum buka. Hari ini buka pukul ${formatTimeDot(todaySchedule.openTime)} – ${formatTimeDot(todaySchedule.closeTime)} WIB.`
      : nextOpenInfo
        ? `Jam operasional hari ini selesai. ${nextOpenInfo} WIB.`
        : `Di luar jam operasional (${todayHoursDot} WIB).`,
    closedNote: '',
    nextOpenInfo: opensLaterToday ? `Buka hari ini ${formatTimeDot(todaySchedule.openTime)}` : nextOpenInfo,
  };
}

export function normalizeMapsUrl(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.slice(0, 500);
  }
  return fallback;
}

export function getActiveGoSendFee(
  settings: DeliveryOperationsSettings,
  now: Date = new Date(),
): { fee: number; isPeak: boolean } {
  const isPeak = Boolean(
    settings.gosendPeakEnabled
    && isTimeWithinOperationalWindow(settings.gosendPeakStartTime, settings.gosendPeakEndTime, now),
  );
  return {
    fee: isPeak ? settings.gosendPeakFee : settings.gosendFee,
    isPeak,
  };
}

function normalizeWeeklySchedule(rawList: unknown): StoreDaySchedule[] {
  if (!Array.isArray(rawList) || rawList.length !== 7) {
    return DEFAULT_WEEKLY_SCHEDULE.map((item) => ({ ...item }));
  }

  return rawList.map((entry, idx) => {
    const fallback = DEFAULT_WEEKLY_SCHEDULE[idx] ?? DEFAULT_WEEKLY_SCHEDULE[0];
    const obj = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const rawDay = obj.day ?? obj.key;
    const dayNum = typeof rawDay === 'number' && Number.isInteger(rawDay) && rawDay >= 0 && rawDay <= 6
      ? rawDay
      : fallback.day;

    return {
      day: dayNum,
      label: typeof obj.label === 'string' && obj.label.trim() ? obj.label : fallback.label,
      isOpen: typeof obj.isOpen === 'boolean' ? obj.isOpen : fallback.isOpen,
      closesNextDay: Boolean(obj.closesNextDay),
      openTime: typeof obj.openTime === 'string' && obj.openTime.trim() ? obj.openTime : fallback.openTime,
      closeTime: typeof obj.closeTime === 'string' && obj.closeTime.trim() ? obj.closeTime : fallback.closeTime,
    };
  });
}

// 1. Operasional Toko
export function loadStoreOperations(): StoreOperationsSettings {
  const rawOpen = readRawItem(STORE_OPEN_STORAGE_KEY);
  const rawClosedNote = readRawItem(STORE_CLOSED_NOTE_STORAGE_KEY);
  const storedScheduling = readJsonItem<{
    allowScheduledOrders?: boolean;
    scheduledMaxDaysAhead?: number;
    slotIntervalMinutes?: 30 | 60;
    scheduledDayOffsets?: number[];
    scheduledTimeSlots?: ScheduledTimeSlot[];
  }>(STORE_SCHEDULING_STORAGE_KEY);
  let parsedSchedule: unknown = null;

  const rawSchedule = readRawItem(STORE_WEEKLY_SCHEDULE_STORAGE_KEY);
  if (rawSchedule) {
    try {
      parsedSchedule = JSON.parse(rawSchedule);
    } catch {
      parsedSchedule = null;
    }
  }

  const maxDays = Number(storedScheduling?.scheduledMaxDaysAhead);
  const normalizedMaxDays = Number.isFinite(maxDays) ? Math.min(7, Math.max(0, Math.round(maxDays))) : 1;
  const normalizedOffsets = Array.isArray(storedScheduling?.scheduledDayOffsets)
    ? Array.from(
        new Set(
          storedScheduling.scheduledDayOffsets
            .map((n) => Math.trunc(Number(n)))
            .filter((n) => Number.isFinite(n) && n >= 0 && n <= 7),
        ),
      ).sort((a, b) => a - b)
    : [0, 1];
  const normalizedSlots = Array.isArray(storedScheduling?.scheduledTimeSlots)
    ? storedScheduling.scheduledTimeSlots.filter(
        (s) =>
          s &&
          typeof s.startTime === 'string' &&
          typeof s.endTime === 'string' &&
          /^\d{2}:\d{2}$/.test(s.startTime) &&
          /^\d{2}:\d{2}$/.test(s.endTime) &&
          s.startTime < s.endTime,
      )
    : [];

  return {
    isOpen: rawOpen !== null ? rawOpen !== 'false' : DEFAULT_STORE_OPERATIONS.isOpen,
    closedNote: rawClosedNote ?? DEFAULT_STORE_OPERATIONS.closedNote,
    weeklySchedule: normalizeWeeklySchedule(parsedSchedule),
    allowScheduledOrders: storedScheduling?.allowScheduledOrders === true,
    scheduledMaxDaysAhead: normalizedMaxDays,
    slotIntervalMinutes: storedScheduling?.slotIntervalMinutes === 30 ? 30 : 60,
    scheduledDayOffsets: normalizedOffsets,
    scheduledTimeSlots: normalizedSlots,
  };
}

export interface OperationalSaveResult<T> extends SafeStorageWriteResult {
  data: T;
}

export function trySaveStoreOperations(
  settings: StoreOperationsSettings,
): OperationalSaveResult<StoreOperationsSettings> {
  const rawMaxDays = Number(settings.scheduledMaxDaysAhead ?? 1);
  const normalizedOffsets = Array.isArray(settings.scheduledDayOffsets)
    ? Array.from(
        new Set(
          settings.scheduledDayOffsets
            .map((n) => Math.trunc(Number(n)))
            .filter((n) => Number.isFinite(n) && n >= 0 && n <= 7),
        ),
      ).sort((a, b) => a - b)
    : [0, 1];
  const normalizedSlots = Array.isArray(settings.scheduledTimeSlots)
    ? settings.scheduledTimeSlots
        .filter(
          (s) =>
            s &&
            typeof s.startTime === 'string' &&
            typeof s.endTime === 'string' &&
            /^\d{2}:\d{2}$/.test(s.startTime) &&
            /^\d{2}:\d{2}$/.test(s.endTime) &&
            s.startTime < s.endTime,
        )
        .sort((a, b) => a.startTime.localeCompare(b.startTime))
    : [];

  const normalized: StoreOperationsSettings = {
    isOpen: Boolean(settings.isOpen),
    closedNote: String(settings.closedNote ?? '').trim(),
    weeklySchedule: normalizeWeeklySchedule(settings.weeklySchedule),
    allowScheduledOrders: settings.allowScheduledOrders !== false,
    scheduledMaxDaysAhead: Number.isFinite(rawMaxDays)
      ? Math.min(7, Math.max(0, Math.round(rawMaxDays)))
      : 1,
    slotIntervalMinutes: settings.slotIntervalMinutes === 30 ? 30 : 60,
    scheduledDayOffsets: normalizedOffsets,
    scheduledTimeSlots: normalizedSlots,
  };

  const r1 = safeLocalStorageSetItem(STORE_OPEN_STORAGE_KEY, String(normalized.isOpen));
  const r2 = safeLocalStorageSetItem(STORE_CLOSED_NOTE_STORAGE_KEY, normalized.closedNote);
  const r3 = safeLocalStorageSetItem(
    STORE_WEEKLY_SCHEDULE_STORAGE_KEY,
    JSON.stringify(normalized.weeklySchedule),
  );
  const r4 = safeLocalStorageSetItem(
    STORE_SCHEDULING_STORAGE_KEY,
    JSON.stringify({
      allowScheduledOrders: normalized.allowScheduledOrders,
      scheduledMaxDaysAhead: normalized.scheduledMaxDaysAhead,
      slotIntervalMinutes: normalized.slotIntervalMinutes,
      scheduledDayOffsets: normalized.scheduledDayOffsets,
      scheduledTimeSlots: normalized.scheduledTimeSlots,
    }),
  );

  const ok = r1.ok && r2.ok && r3.ok && r4.ok;
  if (ok) {
    notifyOperationalSettingsUpdated();
  }
  return {
    ok,
    isQuotaExceeded: r1.isQuotaExceeded || r2.isQuotaExceeded || r3.isQuotaExceeded || r4.isQuotaExceeded,
    error: r1.error ?? r2.error ?? r3.error ?? r4.error,
    data: normalized,
  };
}

export function saveStoreOperations(settings: StoreOperationsSettings): StoreOperationsSettings {
  return trySaveStoreOperations(settings).data;
}

// 2. Metode Pengiriman & Kurir
export function loadDeliveryOperations(): DeliveryOperationsSettings {
  const storedV2 = readJsonItem<DeliveryOperationsSettings>(V2_DELIVERY_SETTINGS_STORAGE_KEY);

  const rawOnline = readRawItem(COURIER_ONLINE_STORAGE_KEY);
  const isCafeCourierOnline = rawOnline !== null
    ? rawOnline !== 'false'
    : (typeof storedV2?.isCafeCourierOnline === 'boolean'
        ? storedV2.isCafeCourierOnline
        : DEFAULT_DELIVERY_OPERATIONS.isCafeCourierOnline);

  const rawMaxDist = readRawItem(COURIER_MAX_DISTANCE_STORAGE_KEY);
  const courierMaxDistanceKm = rawMaxDist !== null
    ? clampDistanceKm(rawMaxDist)
    : clampDistanceKm(storedV2?.courierMaxDistanceKm);

  let courierActiveSlots = [...DEFAULT_COURIER_ACTIVE_SLOTS];
  const rawSlots = readRawItem(COURIER_ACTIVE_SLOTS_STORAGE_KEY);
  if (rawSlots) {
    try {
      const parsed = JSON.parse(rawSlots);
      if (Array.isArray(parsed) && parsed.length > 0) {
        courierActiveSlots = parsed.map(String);
      }
    } catch {
      // Gunakan default jika JSON rusak
    }
  } else if (Array.isArray(storedV2?.courierActiveSlots) && storedV2.courierActiveSlots.length > 0) {
    courierActiveSlots = storedV2.courierActiveSlots.map(String);
  }

  return {
    isCafeCourierOnline,
    cafeCourierOfflineReason:
      typeof storedV2?.cafeCourierOfflineReason === 'string'
        ? storedV2.cafeCourierOfflineReason.trim()
        : (DEFAULT_DELIVERY_OPERATIONS.cafeCourierOfflineReason ?? ''),
    courierMaxDistanceKm,
    courierActiveSlots,
    cafeCourierStartTime: normalizeTimeString(
      storedV2?.cafeCourierStartTime,
      DEFAULT_DELIVERY_OPERATIONS.cafeCourierStartTime,
    ),
    cafeCourierEndTime: normalizeTimeString(
      storedV2?.cafeCourierEndTime,
      DEFAULT_DELIVERY_OPERATIONS.cafeCourierEndTime,
    ),
    cafeCourierFee: clampFee(storedV2?.cafeCourierFee, DEFAULT_DELIVERY_OPERATIONS.cafeCourierFee),
    isGoSendEnabled: typeof storedV2?.isGoSendEnabled === 'boolean'
      ? storedV2.isGoSendEnabled
      : DEFAULT_DELIVERY_OPERATIONS.isGoSendEnabled,
    gosendStartTime: normalizeTimeString(
      storedV2?.gosendStartTime,
      DEFAULT_DELIVERY_OPERATIONS.gosendStartTime,
    ),
    gosendEndTime: normalizeTimeString(
      storedV2?.gosendEndTime,
      DEFAULT_DELIVERY_OPERATIONS.gosendEndTime,
    ),
    gosendMaxDistanceKm: clampGosendDistanceKm(storedV2?.gosendMaxDistanceKm),
    gosendFee: clampFee(storedV2?.gosendFee, DEFAULT_DELIVERY_OPERATIONS.gosendFee),
    gosendPeakEnabled: typeof storedV2?.gosendPeakEnabled === 'boolean'
      ? storedV2.gosendPeakEnabled
      : DEFAULT_DELIVERY_OPERATIONS.gosendPeakEnabled,
    gosendPeakStartTime: normalizeTimeString(
      storedV2?.gosendPeakStartTime,
      DEFAULT_DELIVERY_OPERATIONS.gosendPeakStartTime,
    ),
    gosendPeakEndTime: normalizeTimeString(
      storedV2?.gosendPeakEndTime,
      DEFAULT_DELIVERY_OPERATIONS.gosendPeakEndTime,
    ),
    gosendPeakFee: clampFee(storedV2?.gosendPeakFee, DEFAULT_DELIVERY_OPERATIONS.gosendPeakFee),
    isPickupEnabled: typeof storedV2?.isPickupEnabled === 'boolean'
      ? storedV2.isPickupEnabled
      : DEFAULT_DELIVERY_OPERATIONS.isPickupEnabled,
    pickupPrepMinutes: normalizePickupPrepMinutes(storedV2?.pickupPrepMinutes),
  };
}

export function trySaveDeliveryOperations(
  settings: DeliveryOperationsSettings,
): OperationalSaveResult<DeliveryOperationsSettings> {
  const normalizedSlots = Array.isArray(settings.courierActiveSlots) && settings.courierActiveSlots.length > 0
    ? Array.from(new Set(settings.courierActiveSlots.map(String)))
    : [...DEFAULT_COURIER_ACTIVE_SLOTS];

  const normalized: DeliveryOperationsSettings = {
    isCafeCourierOnline: Boolean(settings.isCafeCourierOnline),
    cafeCourierOfflineReason:
      typeof settings.cafeCourierOfflineReason === 'string'
        ? settings.cafeCourierOfflineReason.trim()
        : '',
    courierMaxDistanceKm: clampDistanceKm(settings.courierMaxDistanceKm),
    courierActiveSlots: normalizedSlots,
    cafeCourierStartTime: normalizeTimeString(
      settings.cafeCourierStartTime,
      DEFAULT_DELIVERY_OPERATIONS.cafeCourierStartTime,
    ),
    cafeCourierEndTime: normalizeTimeString(
      settings.cafeCourierEndTime,
      DEFAULT_DELIVERY_OPERATIONS.cafeCourierEndTime,
    ),
    cafeCourierFee: clampFee(settings.cafeCourierFee, DEFAULT_DELIVERY_OPERATIONS.cafeCourierFee),
    isGoSendEnabled: Boolean(settings.isGoSendEnabled),
    gosendStartTime: normalizeTimeString(
      settings.gosendStartTime,
      DEFAULT_DELIVERY_OPERATIONS.gosendStartTime,
    ),
    gosendEndTime: normalizeTimeString(
      settings.gosendEndTime,
      DEFAULT_DELIVERY_OPERATIONS.gosendEndTime,
    ),
    gosendMaxDistanceKm: clampGosendDistanceKm(settings.gosendMaxDistanceKm),
    gosendFee: clampFee(settings.gosendFee, DEFAULT_DELIVERY_OPERATIONS.gosendFee),
    gosendPeakEnabled: Boolean(settings.gosendPeakEnabled),
    gosendPeakStartTime: normalizeTimeString(
      settings.gosendPeakStartTime,
      DEFAULT_DELIVERY_OPERATIONS.gosendPeakStartTime,
    ),
    gosendPeakEndTime: normalizeTimeString(
      settings.gosendPeakEndTime,
      DEFAULT_DELIVERY_OPERATIONS.gosendPeakEndTime,
    ),
    gosendPeakFee: clampFee(settings.gosendPeakFee, DEFAULT_DELIVERY_OPERATIONS.gosendPeakFee),
    isPickupEnabled: Boolean(settings.isPickupEnabled),
    pickupPrepMinutes: normalizePickupPrepMinutes(settings.pickupPrepMinutes),
  };

  // Sinkronkan key lama agar kompatibel dengan CheckoutV2View.vue & CourierV2View.vue
  const r1 = safeLocalStorageSetItem(COURIER_ONLINE_STORAGE_KEY, String(normalized.isCafeCourierOnline));
  const r2 = safeLocalStorageSetItem(COURIER_MAX_DISTANCE_STORAGE_KEY, String(normalized.courierMaxDistanceKm));
  const r3 = safeLocalStorageSetItem(COURIER_ACTIVE_SLOTS_STORAGE_KEY, JSON.stringify(normalized.courierActiveSlots));
  const r4 = safeLocalStorageSetItem(V2_DELIVERY_SETTINGS_STORAGE_KEY, JSON.stringify(normalized));

  const ok = r1.ok && r2.ok && r3.ok && r4.ok;
  if (ok) {
    notifyOperationalSettingsUpdated();
  }
  return {
    ok,
    isQuotaExceeded: r1.isQuotaExceeded || r2.isQuotaExceeded || r3.isQuotaExceeded || r4.isQuotaExceeded,
    error: r1.error ?? r2.error ?? r3.error ?? r4.error,
    data: normalized,
  };
}

export function saveDeliveryOperations(settings: DeliveryOperationsSettings): DeliveryOperationsSettings {
  return trySaveDeliveryOperations(settings).data;
}

// 3. Profil Bisnis / Outlet
export function loadBusinessProfile(): BusinessProfileSettings {
  const stored = readJsonItem<BusinessProfileSettings>(V2_BUSINESS_PROFILE_STORAGE_KEY);
  return {
    storeName: typeof stored?.storeName === 'string' && stored.storeName.trim()
      ? stored.storeName.trim()
      : DEFAULT_BUSINESS_PROFILE.storeName,
    branchName: typeof stored?.branchName === 'string' && stored.branchName.trim()
      ? stored.branchName.trim().slice(0, 80)
      : DEFAULT_BUSINESS_PROFILE.branchName,
    outletAddress: typeof stored?.outletAddress === 'string'
      ? stored.outletAddress
      : DEFAULT_BUSINESS_PROFILE.outletAddress,
    mapsUrl: stored?.mapsUrl !== undefined
      ? normalizeMapsUrl(stored.mapsUrl, '')
      : DEFAULT_BUSINESS_PROFILE.mapsUrl,
    cashierWhatsapp: typeof stored?.cashierWhatsapp === 'string' && stored.cashierWhatsapp.trim()
      ? stored.cashierWhatsapp
      : DEFAULT_BUSINESS_PROFILE.cashierWhatsapp,
    tagline: typeof stored?.tagline === 'string'
      ? stored.tagline
      : DEFAULT_BUSINESS_PROFILE.tagline,
  };
}

export function trySaveBusinessProfile(
  settings: BusinessProfileSettings,
): OperationalSaveResult<BusinessProfileSettings> {
  const normalized: BusinessProfileSettings = {
    storeName: String(settings.storeName ?? '').trim() || DEFAULT_BUSINESS_PROFILE.storeName,
    branchName: String(settings.branchName ?? '').trim().slice(0, 80) || DEFAULT_BUSINESS_PROFILE.branchName,
    outletAddress: String(settings.outletAddress ?? '').trim(),
    mapsUrl: settings.mapsUrl !== undefined
      ? normalizeMapsUrl(settings.mapsUrl, '')
      : DEFAULT_BUSINESS_PROFILE.mapsUrl,
    cashierWhatsapp: String(settings.cashierWhatsapp ?? '').trim() || DEFAULT_BUSINESS_PROFILE.cashierWhatsapp,
    tagline: String(settings.tagline ?? '').trim(),
  };

  const res = safeLocalStorageSetItem(V2_BUSINESS_PROFILE_STORAGE_KEY, JSON.stringify(normalized));
  if (res.ok) {
    notifyOperationalSettingsUpdated();
  }
  return {
    ...res,
    data: normalized,
  };
}

export function saveBusinessProfile(settings: BusinessProfileSettings): BusinessProfileSettings {
  return trySaveBusinessProfile(settings).data;
}

// 4. Metode Pembayaran
export function loadPaymentSettings(): PaymentChannelSettings {
  const stored = readJsonItem<PaymentChannelSettings>(V2_PAYMENT_SETTINGS_STORAGE_KEY);
  return {
    qrisEnabled: typeof stored?.qrisEnabled === 'boolean'
      ? stored.qrisEnabled
      : DEFAULT_PAYMENT_SETTINGS.qrisEnabled,
    qrisImageUrl: typeof stored?.qrisImageUrl === 'string' && stored.qrisImageUrl.trim()
      ? stored.qrisImageUrl
      : null,
    bankTransferEnabled: typeof stored?.bankTransferEnabled === 'boolean'
      ? stored.bankTransferEnabled
      : DEFAULT_PAYMENT_SETTINGS.bankTransferEnabled,
    bankName: typeof stored?.bankName === 'string' && stored.bankName.trim()
      ? stored.bankName
      : DEFAULT_PAYMENT_SETTINGS.bankName,
    bankAccountNumber: typeof stored?.bankAccountNumber === 'string' && stored.bankAccountNumber.trim()
      ? stored.bankAccountNumber
      : DEFAULT_PAYMENT_SETTINGS.bankAccountNumber,
    bankAccountHolder: typeof stored?.bankAccountHolder === 'string' && stored.bankAccountHolder.trim()
      ? stored.bankAccountHolder
      : DEFAULT_PAYMENT_SETTINGS.bankAccountHolder,
    codEnabled: typeof stored?.codEnabled === 'boolean'
      ? stored.codEnabled
      : DEFAULT_PAYMENT_SETTINGS.codEnabled,
  };
}

export function trySavePaymentSettings(
  settings: PaymentChannelSettings,
): OperationalSaveResult<PaymentChannelSettings> {
  const normalized: PaymentChannelSettings = {
    qrisEnabled: Boolean(settings.qrisEnabled),
    qrisImageUrl: typeof settings.qrisImageUrl === 'string' && settings.qrisImageUrl.trim()
      ? settings.qrisImageUrl.trim()
      : null,
    bankTransferEnabled: Boolean(settings.bankTransferEnabled),
    bankName: String(settings.bankName ?? '').trim() || DEFAULT_PAYMENT_SETTINGS.bankName,
    bankAccountNumber: String(settings.bankAccountNumber ?? '').trim() || DEFAULT_PAYMENT_SETTINGS.bankAccountNumber,
    bankAccountHolder: String(settings.bankAccountHolder ?? '').trim() || DEFAULT_PAYMENT_SETTINGS.bankAccountHolder,
    codEnabled: Boolean(settings.codEnabled),
  };

  const res = safeLocalStorageSetItem(V2_PAYMENT_SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
  if (res.ok) {
    notifyOperationalSettingsUpdated();
  }
  return {
    ...res,
    data: normalized,
  };
}

export function savePaymentSettings(settings: PaymentChannelSettings): PaymentChannelSettings {
  return trySavePaymentSettings(settings).data;
}

// 5. Notifikasi Perangkat
export function loadNotificationSettings(): NotificationSettings {
  const stored = readJsonItem<NotificationSettings>(V2_NOTIFICATION_SETTINGS_STORAGE_KEY);
  const rawCourierSound = readRawItem(COURIER_SOUND_ENABLED_STORAGE_KEY);

  const courierSoundEnabled = rawCourierSound !== null
    ? rawCourierSound !== 'false'
    : (typeof stored?.courierSoundEnabled === 'boolean'
        ? stored.courierSoundEnabled
        : DEFAULT_NOTIFICATION_SETTINGS.courierSoundEnabled);

  return {
    adminSoundEnabled: typeof stored?.adminSoundEnabled === 'boolean'
      ? stored.adminSoundEnabled
      : DEFAULT_NOTIFICATION_SETTINGS.adminSoundEnabled,
    courierSoundEnabled,
    pushEnabled: typeof stored?.pushEnabled === 'boolean'
      ? stored.pushEnabled
      : DEFAULT_NOTIFICATION_SETTINGS.pushEnabled,
    persistentRingEnabled: typeof stored?.persistentRingEnabled === 'boolean'
      ? stored.persistentRingEnabled
      : DEFAULT_NOTIFICATION_SETTINGS.persistentRingEnabled,
    keepScreenAwake: typeof stored?.keepScreenAwake === 'boolean'
      ? stored.keepScreenAwake
      : DEFAULT_NOTIFICATION_SETTINGS.keepScreenAwake,
  };
}

export function saveNotificationSettings(settings: NotificationSettings): NotificationSettings {
  const normalized: NotificationSettings = {
    adminSoundEnabled: Boolean(settings.adminSoundEnabled),
    courierSoundEnabled: Boolean(settings.courierSoundEnabled),
    pushEnabled: Boolean(settings.pushEnabled),
    persistentRingEnabled: settings.persistentRingEnabled !== false,
    keepScreenAwake: Boolean(settings.keepScreenAwake),
  };

  writeRawItem(COURIER_SOUND_ENABLED_STORAGE_KEY, String(normalized.courierSoundEnabled));
  writeRawItem(V2_NOTIFICATION_SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sangray:notification-settings-updated'));
  }
  return normalized;
}

let sharedAudioCtx: AudioContext | null = null;

export function playNotificationBeep(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioContextClass = window.AudioContext
      || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;

    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioContextClass();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }

    const now = sharedAudioCtx.currentTime;
    const notes = [880, 1174.66]; // A5 -> D6 chime lembut
    notes.forEach((freq, idx) => {
      if (!sharedAudioCtx) return;
      const osc = sharedAudioCtx.createOscillator();
      const gain = sharedAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(sharedAudioCtx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.36);
    });
  } catch {
    // Abaikan jika browser memblokir audio sebelum interaksi user
  }
}

// ============================================================================
// 6. Sinkronisasi API Backend (/operations/settings & /admin/operations/settings)
// ============================================================================

export interface OperationalSettingsBundle {
  storeOperations: StoreOperationsSettings;
  deliveryOperations: DeliveryOperationsSettings;
  businessProfile: BusinessProfileSettings;
  paymentSettings: PaymentChannelSettings;
}

export interface FetchOperationalSettingsResult {
  synced: boolean;
  data: OperationalSettingsBundle;
}

export interface SyncOperationalSettingsResult {
  ok: boolean;
  synced: boolean;
  data?: OperationalSettingsBundle;
  error?: string;
}

function getLocalOperationalSettingsBundle(): OperationalSettingsBundle {
  return {
    storeOperations: loadStoreOperations(),
    deliveryOperations: loadDeliveryOperations(),
    businessProfile: loadBusinessProfile(),
    paymentSettings: loadPaymentSettings(),
  };
}

function persistOperationalBundleToLocal(
  raw: Partial<OperationalSettingsBundle>,
): OperationalSettingsBundle {
  const storeOperations = raw.storeOperations
    ? trySaveStoreOperations(raw.storeOperations).data
    : loadStoreOperations();
  const deliveryOperations = raw.deliveryOperations
    ? trySaveDeliveryOperations(raw.deliveryOperations).data
    : loadDeliveryOperations();
  const businessProfile = raw.businessProfile
    ? trySaveBusinessProfile(raw.businessProfile).data
    : loadBusinessProfile();
  const paymentSettings = raw.paymentSettings
    ? trySavePaymentSettings(raw.paymentSettings).data
    : loadPaymentSettings();

  return {
    storeOperations,
    deliveryOperations,
    businessProfile,
    paymentSettings,
  };
}

export async function fetchOperationalSettingsFromApi(): Promise<FetchOperationalSettingsResult> {
  try {
    const res = await request<Partial<OperationalSettingsBundle>>('/operations/settings');
    if (res && typeof res === 'object') {
      const merged = persistOperationalBundleToLocal(res);
      return { synced: true, data: merged };
    }
  } catch {
    // Fallback diam-diam ke cache lokal bila backend sedang offline
  }
  return {
    synced: false,
    data: getLocalOperationalSettingsBundle(),
  };
}

export async function fetchAdminOperationalSettingsFromApi(): Promise<FetchOperationalSettingsResult> {
  try {
    const res = await request<Partial<OperationalSettingsBundle>>('/admin/operations/settings');
    if (res && typeof res === 'object') {
      const merged = persistOperationalBundleToLocal(res);
      return { synced: true, data: merged };
    }
  } catch {
    // Jangan fallback ke endpoint publik agar kegagalan sesi admin (401/403) langsung terdeteksi
  }
  return {
    synced: false,
    data: getLocalOperationalSettingsBundle(),
  };
}

function normalizeStoreOperationsInput(
  settings: StoreOperationsSettings,
): StoreOperationsSettings {
  const rawMaxDays = Number(settings.scheduledMaxDaysAhead ?? 1);
  const normalizedOffsets = Array.isArray(settings.scheduledDayOffsets)
    ? Array.from(
        new Set(
          settings.scheduledDayOffsets
            .map((n) => Math.trunc(Number(n)))
            .filter((n) => Number.isFinite(n) && n >= 0 && n <= 7),
        ),
      ).sort((a, b) => a - b)
    : [0, 1];
  const normalizedSlots = Array.isArray(settings.scheduledTimeSlots)
    ? settings.scheduledTimeSlots
        .filter(
          (s) =>
            s &&
            typeof s.startTime === 'string' &&
            typeof s.endTime === 'string' &&
            /^\d{2}:\d{2}$/.test(s.startTime) &&
            /^\d{2}:\d{2}$/.test(s.endTime) &&
            s.startTime < s.endTime,
        )
        .sort((a, b) => a.startTime.localeCompare(b.startTime))
    : [];

  return {
    isOpen: Boolean(settings.isOpen),
    closedNote: String(settings.closedNote ?? '').trim(),
    weeklySchedule: normalizeWeeklySchedule(settings.weeklySchedule),
    allowScheduledOrders: settings.allowScheduledOrders !== false,
    scheduledMaxDaysAhead: Number.isFinite(rawMaxDays)
      ? Math.min(7, Math.max(0, Math.round(rawMaxDays)))
      : 1,
    slotIntervalMinutes: settings.slotIntervalMinutes === 30 ? 30 : 60,
    scheduledDayOffsets: normalizedOffsets,
    scheduledTimeSlots: normalizedSlots,
  };
}

function normalizeDeliveryOperationsInput(
  settings: DeliveryOperationsSettings,
): DeliveryOperationsSettings {
  const normalizedSlots = Array.isArray(settings.courierActiveSlots) && settings.courierActiveSlots.length > 0
    ? Array.from(new Set(settings.courierActiveSlots.map(String)))
    : [...DEFAULT_COURIER_ACTIVE_SLOTS];

  return {
    isCafeCourierOnline: Boolean(settings.isCafeCourierOnline),
    cafeCourierOfflineReason:
      typeof settings.cafeCourierOfflineReason === 'string'
        ? settings.cafeCourierOfflineReason.trim()
        : '',
    courierMaxDistanceKm: clampDistanceKm(settings.courierMaxDistanceKm),
    courierActiveSlots: normalizedSlots,
    cafeCourierStartTime: normalizeTimeString(
      settings.cafeCourierStartTime,
      DEFAULT_DELIVERY_OPERATIONS.cafeCourierStartTime,
    ),
    cafeCourierEndTime: normalizeTimeString(
      settings.cafeCourierEndTime,
      DEFAULT_DELIVERY_OPERATIONS.cafeCourierEndTime,
    ),
    cafeCourierFee: clampFee(settings.cafeCourierFee, DEFAULT_DELIVERY_OPERATIONS.cafeCourierFee),
    isGoSendEnabled: Boolean(settings.isGoSendEnabled),
    gosendStartTime: normalizeTimeString(
      settings.gosendStartTime,
      DEFAULT_DELIVERY_OPERATIONS.gosendStartTime,
    ),
    gosendEndTime: normalizeTimeString(
      settings.gosendEndTime,
      DEFAULT_DELIVERY_OPERATIONS.gosendEndTime,
    ),
    gosendMaxDistanceKm: clampGosendDistanceKm(settings.gosendMaxDistanceKm),
    gosendFee: clampFee(settings.gosendFee, DEFAULT_DELIVERY_OPERATIONS.gosendFee),
    gosendPeakEnabled: Boolean(settings.gosendPeakEnabled),
    gosendPeakStartTime: normalizeTimeString(
      settings.gosendPeakStartTime,
      DEFAULT_DELIVERY_OPERATIONS.gosendPeakStartTime,
    ),
    gosendPeakEndTime: normalizeTimeString(
      settings.gosendPeakEndTime,
      DEFAULT_DELIVERY_OPERATIONS.gosendPeakEndTime,
    ),
    gosendPeakFee: clampFee(settings.gosendPeakFee, DEFAULT_DELIVERY_OPERATIONS.gosendPeakFee),
    isPickupEnabled: Boolean(settings.isPickupEnabled),
    pickupPrepMinutes: normalizePickupPrepMinutes(settings.pickupPrepMinutes),
  };
}

function normalizeBusinessProfileInput(
  settings: BusinessProfileSettings,
): BusinessProfileSettings {
  return {
    storeName: String(settings.storeName ?? '').trim() || DEFAULT_BUSINESS_PROFILE.storeName,
    branchName: String(settings.branchName ?? '').trim().slice(0, 80) || DEFAULT_BUSINESS_PROFILE.branchName,
    outletAddress: String(settings.outletAddress ?? '').trim(),
    mapsUrl: settings.mapsUrl !== undefined
      ? normalizeMapsUrl(settings.mapsUrl, '')
      : DEFAULT_BUSINESS_PROFILE.mapsUrl,
    cashierWhatsapp: String(settings.cashierWhatsapp ?? '').trim() || DEFAULT_BUSINESS_PROFILE.cashierWhatsapp,
    tagline: String(settings.tagline ?? '').trim(),
  };
}

function normalizePaymentSettingsInput(
  settings: PaymentChannelSettings,
): PaymentChannelSettings {
  return {
    qrisEnabled: Boolean(settings.qrisEnabled),
    qrisImageUrl: typeof settings.qrisImageUrl === 'string' && settings.qrisImageUrl.trim()
      ? settings.qrisImageUrl.trim()
      : null,
    bankTransferEnabled: Boolean(settings.bankTransferEnabled),
    bankName: String(settings.bankName ?? '').trim() || DEFAULT_PAYMENT_SETTINGS.bankName,
    bankAccountNumber: String(settings.bankAccountNumber ?? '').trim() || DEFAULT_PAYMENT_SETTINGS.bankAccountNumber,
    bankAccountHolder: String(settings.bankAccountHolder ?? '').trim() || DEFAULT_PAYMENT_SETTINGS.bankAccountHolder,
    codEnabled: Boolean(settings.codEnabled),
  };
}

export async function syncOperationalSettingsToApi(
  payload: Partial<OperationalSettingsBundle>,
): Promise<SyncOperationalSettingsResult> {
  // Normalisasi murni di memori — DILARANG menulis ke localStorage sebelum API sukses (Write-After-Success)
  const normalizedPayload: Partial<OperationalSettingsBundle> = {};
  if (payload.storeOperations) {
    normalizedPayload.storeOperations = normalizeStoreOperationsInput(payload.storeOperations);
  }
  if (payload.deliveryOperations) {
    normalizedPayload.deliveryOperations = normalizeDeliveryOperationsInput(payload.deliveryOperations);
  }
  if (payload.businessProfile) {
    normalizedPayload.businessProfile = normalizeBusinessProfileInput(payload.businessProfile);
  }
  if (payload.paymentSettings) {
    normalizedPayload.paymentSettings = normalizePaymentSettingsInput(payload.paymentSettings);
  }

  try {
    const res = await request<Partial<OperationalSettingsBundle>>('/admin/operations/settings', {
      method: 'PUT',
      body: JSON.stringify(normalizedPayload),
    });
    const toPersist =
      res && typeof res === 'object' ? res : normalizedPayload;
    const merged = persistOperationalBundleToLocal(toPersist);
    return { ok: true, synced: true, data: merged };
  } catch (err: unknown) {
    return {
      ok: false,
      synced: false,
      data: getLocalOperationalSettingsBundle(),
      error: err instanceof Error ? err.message : 'Gagal menyinkronkan pengaturan ke server',
    };
  }
}

export async function syncStoreEmergencyCloseToApi(
  isClosed: boolean,
  reason?: string,
): Promise<{
  ok: boolean;
  synced: boolean;
  data?: OperationalSettingsBundle;
  error?: string;
}> {
  try {
    const payload: { isClosed: boolean; reason?: string } = { isClosed };
    if (reason !== undefined) {
      payload.reason = reason.trim();
    }
    await request('/admin/operations/toggle-emergency', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const currentStore = getLocalOperationalSettingsBundle().storeOperations;
    const updatedStoreOps: StoreOperationsSettings = {
      ...currentStore,
      isOpen: !isClosed,
      closedNote: isClosed ? (reason !== undefined ? reason.trim() : currentStore.closedNote) : '',
    };
    const merged = persistOperationalBundleToLocal({ storeOperations: updatedStoreOps });
    return { ok: true, synced: true, data: merged };
  } catch (err: unknown) {
    return {
      ok: false,
      synced: false,
      data: getLocalOperationalSettingsBundle(),
      error: err instanceof Error ? err.message : 'Gagal menyinkronkan status toko ke server',
    };
  }
}

export async function syncCourierOnlineStatusToApi(
  isCafeCourierOnline: boolean,
  offlineReason?: string,
): Promise<{
  ok: boolean;
  synced: boolean;
  data?: OperationalSettingsBundle;
  error?: string;
}> {
  try {
    const payload: { isCafeCourierOnline: boolean; offlineReason?: string } = {
      isCafeCourierOnline,
    };
    if (offlineReason !== undefined) {
      payload.offlineReason = offlineReason.trim();
    }
    const res = await request<Partial<OperationalSettingsBundle>>('/admin/operations/courier-status', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    const currentDelivery = getLocalOperationalSettingsBundle().deliveryOperations;
    const toPersist =
      res && typeof res === 'object'
        ? res
        : {
            deliveryOperations: {
              ...currentDelivery,
              isCafeCourierOnline,
              cafeCourierOfflineReason: isCafeCourierOnline
                ? ''
                : offlineReason !== undefined
                  ? offlineReason.trim()
                  : (currentDelivery.cafeCourierOfflineReason ?? ''),
            },
          };
    const merged = persistOperationalBundleToLocal(toPersist);
    return { ok: true, synced: true, data: merged };
  } catch (err: unknown) {
    return {
      ok: false,
      synced: false,
      data: getLocalOperationalSettingsBundle(),
      error: err instanceof Error ? err.message : 'Gagal menyinkronkan status kurir ke server',
    };
  }
}
