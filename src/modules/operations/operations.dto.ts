import { isIP } from 'node:net';
import { z } from 'zod';
import { CAFE_LOCATION } from '../../common/cafe-location.constant';

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export function isStartBeforeEndTime(startTime: string, endTime: string): boolean {
  const s = startTime.slice(0, 5);
  const e = endTime.slice(0, 5);
  return s < e;
}

/**
 * Validasi urutan jam buka & tutup:
 * - Same-day (!closesNextDay): openTime < closeTime
 * - Overnight (closesNextDay): closeTime < openTime
 */
export function isValidScheduleTimeOrder(
  openTime: string,
  closeTime: string,
  closesNextDay: boolean,
): boolean {
  const open = openTime.slice(0, 5);
  const close = closeTime.slice(0, 5);
  return closesNextDay ? close < open : open < close;
}

export function isValidCalendarDate(dateStr: string): boolean {
  if (!dateRegex.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export const MAX_IMAGE_URL_LENGTH = 2048;
export const MAX_IMAGE_DECODED_BYTES = 2 * 1024 * 1024; // 2 MB
const DATA_IMAGE_BASE64_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/]+={0,2})$/i;

function isPrivateOrInternalHostname(rawHostname: string): boolean {
  const host = rawHostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host) return true;

  if (
    host === 'localhost' ||
    host === 'metadata' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localdomain')
  ) {
    return true;
  }

  const ipVersion = isIP(host);
  if (ipVersion === 4) {
    const octets = host.split('.').map(Number);
    if (octets.length !== 4 || octets.some((o) => Number.isNaN(o))) return true;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 169 && b === 254) return true; // Link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }

  if (ipVersion === 6) {
    if (host === '::' || host === '::1') return true;
    if (host.startsWith('::ffff:')) return true; // IPv4-mapped IPv6
    if (/^(fc|fd)/i.test(host)) return true; // Unique local fc00::/7
    if (/^fe[89ab]/i.test(host)) return true; // Link-local fe80::/10
    if (host.startsWith('ff')) return true; // Multicast ff00::/8
    return false;
  }

  return false;
}

function hasPathTraversal(pathname: string): boolean {
  const checkSegment = (p: string): boolean => /(^|\/)\.\.(\/|$)/.test(p);
  if (checkSegment(pathname)) return true;
  try {
    const decoded = decodeURIComponent(pathname);
    if (decoded.includes('\\') || checkSegment(decoded)) return true;
  } catch {
    return true;
  }
  return false;
}

const ALLOWED_MAPS_HOSTS = new Set([
  'maps.google.com',
  'maps.app.goo.gl',
  'g.page',
  'www.openstreetmap.org',
  'openstreetmap.org',
]);

export function isValidSafeMapsUrl(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed === '') return true;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_MAPS_HOSTS.has(host)) return true;
    if (
      (host === 'google.com' || host === 'www.google.com' || host === 'goo.gl') &&
      parsed.pathname.startsWith('/maps')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Validasi URL gambar aman sesuai Keputusan Terkunci #1 (Opsi A):
 * - String kosong ("") diperbolehkan
 * - Path relatif aman (/...) — menolak protocol-relative (//...), backslash, dan path traversal (..)
 * - URL https://... yang valid — menolak credentials, SSRF host internal/loopback/private IP, & panjang > 2048
 * - Data URL Base64 raster (png/jpeg/jpg/webp) tanpa whitespace dengan validasi magic bytes & ukuran decoded <= maxDecodedBytes
 * Menolak keras javascript:, data:text/html, data:image/svg+xml, http://, //evil.com, dll.
 */
export function isValidSafeImageUrl(
  value: string,
  maxDecodedBytes = MAX_IMAGE_DECODED_BYTES,
): boolean {
  const trimmed = value.trim();
  if (trimmed === '') return true;

  // Reject control characters
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return false;

  // 1. Safe relative path (/... but NOT //..., no backslash, no path traversal)
  if (trimmed.startsWith('/')) {
    if (trimmed.length > MAX_IMAGE_URL_LENGTH) return false;
    if (trimmed.startsWith('//') || trimmed.includes('\\')) return false;
    if (hasPathTraversal(trimmed)) return false;
    return true;
  }

  // 2. HTTPS URL only (no credentials, no private/internal/SSRF host, max length 2048)
  if (/^https:\/\//i.test(trimmed)) {
    if (trimmed.length > MAX_IMAGE_URL_LENGTH) return false;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' || parsed.hostname.length === 0) return false;
      if (parsed.username || parsed.password) return false;
      if (isPrivateOrInternalHostname(parsed.hostname)) return false;
      return true;
    } catch {
      return false;
    }
  }

  // 3. Base64 raster image with pre-regex length cap & magic bytes verification
  const maxDataUrlLength = Math.ceil((maxDecodedBytes * 4) / 3) + 128;
  if (trimmed.length > maxDataUrlLength) return false;

  const match = DATA_IMAGE_BASE64_REGEX.exec(trimmed);
  if (!match) return false;

  const subtype = match[1].toLowerCase();
  const base64Payload = match[2];
  if (base64Payload.length === 0 || base64Payload.length % 4 !== 0) return false;

  // Quick upper-bound check before decoding
  const estimatedBytes = Math.floor((base64Payload.length * 3) / 4);
  if (estimatedBytes > maxDecodedBytes + 4) return false;

  const buf = Buffer.from(base64Payload, 'base64');
  if (buf.length === 0 || buf.length > maxDecodedBytes) return false;

  if (subtype === 'png') {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }

  if (subtype === 'jpeg' || subtype === 'jpg') {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }

  if (subtype === 'webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }

  return false;
}

export const businessHoursSchema = z
  .object({
    dayOfWeek: z.number().int().min(1, 'Hari harus antara 1 (Senin) s/d 7 (Minggu)').max(7),
    openTime: z.string().regex(timeRegex, 'Format jam buka harus HH:mm atau HH:mm:ss').nullable().optional(),
    closeTime: z.string().regex(timeRegex, 'Format jam tutup harus HH:mm atau HH:mm:ss').nullable().optional(),
    closesNextDay: z.boolean().default(false),
    isClosed: z.boolean().default(false),
  })
  .strict()
  .refine(
    (data) => {
      if (data.isClosed) {
        return !data.openTime && !data.closeTime;
      }
      return Boolean(data.openTime && data.closeTime);
    },
    { message: 'Jika libur, jam buka & tutup harus kosong. Jika buka, jam buka & tutup wajib diisi.' },
  )
  .refine(
    (data) =>
      data.isClosed ||
      !data.openTime ||
      !data.closeTime ||
      isValidScheduleTimeOrder(data.openTime, data.closeTime, data.closesNextDay),
    {
      message:
        'Urutan jam buka & tutup tidak valid (gunakan closesNextDay: true jika tutup lewat tengah malam)',
      path: ['closeTime'],
    },
  );

export const businessExceptionSchema = z
  .object({
    exceptionDate: z
      .string()
      .regex(dateRegex, 'Format tanggal harus YYYY-MM-DD')
      .refine(isValidCalendarDate, { message: 'Tanggal pengecualian tidak valid pada kalender' }),
    isClosed: z.boolean().default(true),
    openTime: z.string().regex(timeRegex, 'Format jam buka harus HH:mm atau HH:mm:ss').nullable().optional(),
    closeTime: z.string().regex(timeRegex, 'Format jam tutup harus HH:mm atau HH:mm:ss').nullable().optional(),
    closesNextDay: z.boolean().default(false),
    reason: z.string().trim().max(200).nullable().optional(),
  })
  .strict()
  .refine(
    (data) => {
      if (data.isClosed) {
        return !data.openTime && !data.closeTime;
      }
      return Boolean(data.openTime && data.closeTime);
    },
    { message: 'Jika libur pengecualian, jam buka/tutup harus kosong. Jika jam khusus, jam buka/tutup wajib diisi.' },
  )
  .refine(
    (data) =>
      data.isClosed ||
      !data.openTime ||
      !data.closeTime ||
      isValidScheduleTimeOrder(data.openTime, data.closeTime, data.closesNextDay),
    {
      message:
        'Urutan jam buka & tutup pengecualian tidak valid (gunakan closesNextDay: true jika tutup lewat tengah malam)',
      path: ['closeTime'],
    },
  );

export const pickupSlotRulesSchema = z
  .object({
    intervalMinutes: z.number().int().min(1, 'Interval minimal 1 menit').max(240, 'Interval maksimal 240 menit'),
    preparationBufferMinutes: z
      .number()
      .int()
      .min(0, 'Buffer persiapan tidak boleh negatif')
      .max(480, 'Buffer persiapan maksimal 480 menit'),
    advanceBookingDays: z
      .number()
      .int()
      .min(0, 'Maksimal booking di muka tidak boleh negatif')
      .max(30, 'Maksimal booking di muka 30 hari'),
    isActive: z.boolean().default(true),
  })
  .strict();

export const updatePickupSlotRulesSchema = pickupSlotRulesSchema.partial().strict();

export const toggleEmergencySchema = z
  .object({
    isClosed: z.boolean(),
    reason: z.string().trim().max(200).nullable().optional(),
  })
  .strict();

export const storeDayScheduleSchema = z
  .object({
    day: z.number().int().min(0).max(6),
    label: z.string().trim().min(1).max(30),
    isOpen: z.boolean(),
    closesNextDay: z.boolean().optional().default(false),
    openTime: z.string().regex(hhmmRegex, 'Format jam buka harus HH:mm'),
    closeTime: z.string().regex(hhmmRegex, 'Format jam tutup harus HH:mm'),
  })
  .strict()
  .refine((d) => !d.isOpen || isValidScheduleTimeOrder(d.openTime, d.closeTime, d.closesNextDay), {
    message: 'Urutan jam buka & tutup tidak valid (aktifkan closesNextDay jika tutup lewat tengah malam)',
    path: ['closeTime'],
  });

export const scheduledTimeSlotSchema = z
  .object({
    startTime: z.string().regex(hhmmRegex, 'Format jam mulai slot harus HH:mm'),
    endTime: z.string().regex(hhmmRegex, 'Format jam selesai slot harus HH:mm'),
  })
  .strict()
  .refine((d) => isStartBeforeEndTime(d.startTime, d.endTime), {
    message: 'Jam selesai slot harus lebih besar dari jam mulai',
    path: ['endTime'],
  });

export const storeOperationsSettingsSchema = z
  .object({
    isOpen: z.boolean(),
    closedNote: z.string().trim().max(250).default(''),
    weeklySchedule: z.array(storeDayScheduleSchema).min(1).max(7),
    allowScheduledOrders: z.boolean().optional().default(true),
    scheduledMaxDaysAhead: z.number().int().min(0).max(7).optional().default(1),
    slotIntervalMinutes: z.union([z.literal(30), z.literal(60)]).optional().default(60),
    scheduledDayOffsets: z.array(z.number().int().min(0).max(7)).max(8).optional(),
    scheduledTimeSlots: z.array(scheduledTimeSlotSchema).max(24).optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    const seen = new Set<number>();
    for (let i = 0; i < d.weeklySchedule.length; i++) {
      const day = d.weeklySchedule[i].day;
      if (seen.has(day)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Jadwal hari ke-${day} terduplikasi di weeklySchedule`,
          path: ['weeklySchedule', i, 'day'],
        });
      }
      seen.add(day);
    }
  });

export const deliveryOperationsSettingsSchema = z
  .object({
    isCafeCourierOnline: z.boolean().default(true),
    cafeCourierOfflineReason: z.string().trim().max(250).default(''),
    courierMaxDistanceKm: z.number().positive('Batas jarak kurir kafe harus > 0 km').max(50).default(1),
    courierActiveSlots: z
      .array(z.string().trim().min(1).max(50))
      .max(24, 'Maksimal 24 slot aktif kurir')
      .default(['instant', '13:00 - 15:00', '15:00 - 17:00']),
    cafeCourierStartTime: z.string().regex(hhmmRegex, 'Format jam mulai Kurir Kafe harus HH:mm').default('09:00'),
    cafeCourierEndTime: z.string().regex(hhmmRegex, 'Format jam selesai Kurir Kafe harus HH:mm').default('19:00'),
    cafeCourierFee: z.number().int().min(0).default(5000),
    isGoSendEnabled: z.boolean().default(true),
    gosendStartTime: z.string().regex(hhmmRegex, 'Format jam mulai GoSend harus HH:mm').default('08:00'),
    gosendEndTime: z.string().regex(hhmmRegex, 'Format jam selesai GoSend harus HH:mm').default('21:00'),
    gosendMaxDistanceKm: z.number().positive('Batas jarak GoSend harus > 0 km').max(100).default(5),
    gosendFee: z.number().int().min(0).default(12000),
    gosendPeakEnabled: z.boolean().default(false),
    gosendPeakStartTime: z.string().regex(hhmmRegex, 'Format jam mulai Peak Hour harus HH:mm').default('16:00'),
    gosendPeakEndTime: z.string().regex(hhmmRegex, 'Format jam selesai Peak Hour harus HH:mm').default('19:00'),
    gosendPeakFee: z.number().int().min(0).default(18000),
    isPickupEnabled: z.boolean().default(true),
    pickupPrepMinutes: z.number().int().min(1).max(240).default(15),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (!d.isCafeCourierOnline && !d.isGoSendEnabled && !d.isPickupEnabled) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Minimal 1 metode pengiriman/pengambilan harus aktif',
        path: ['isCafeCourierOnline'],
      });
    }
    if (d.isCafeCourierOnline && !isStartBeforeEndTime(d.cafeCourierStartTime, d.cafeCourierEndTime)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Jam mulai Kurir Kafe harus lebih awal dari jam selesai',
        path: ['cafeCourierEndTime'],
      });
    }
    if (d.isGoSendEnabled && !isStartBeforeEndTime(d.gosendStartTime, d.gosendEndTime)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Jam mulai Estimasi GoSend harus lebih awal dari jam selesai',
        path: ['gosendEndTime'],
      });
    }
    if (d.isGoSendEnabled && d.gosendPeakEnabled && !isStartBeforeEndTime(d.gosendPeakStartTime, d.gosendPeakEndTime)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Jam mulai Peak Hour GoSend harus lebih awal dari jam selesai',
        path: ['gosendPeakEndTime'],
      });
    }
  });

export const businessProfileSettingsSchema = z
  .object({
    storeName: z.string().trim().min(1).max(120),
    branchName: z.string().trim().max(80).optional(),
    outletAddress: z.string().trim().min(1).max(300),
    cashierWhatsapp: z.string().trim().min(6).max(30),
    tagline: z.string().trim().max(150).default(''),
    mapsUrl: z
      .string()
      .trim()
      .max(500)
      .refine((val) => isValidSafeMapsUrl(val), {
        message: 'URL Maps harus menggunakan https:// dan berasal dari domain peta resmi (Google Maps / OpenStreetMap)',
      })
      .optional(),
  })
  .strict();

export const DEFAULT_BANK_NAME = 'BCA (Bank Central Asia)';
export const DEFAULT_BANK_ACCOUNT_NUMBER = '139-082-1111';
export const DEFAULT_BANK_ACCOUNT_HOLDER = 'Sangray Cafe Soreang';
export const DEFAULT_QRIS_MERCHANT_NAME = 'Sangray Cafe Soreang';
export const DEFAULT_BANK_TRANSFER_INSTRUCTION =
  'Silakan transfer tepat sesuai total nominal pesanan. Cantumkan nomor pesanan pada berita transfer atau simpan bukti transfer Anda.';
export const DEFAULT_QRIS_INSTRUCTION =
  'Buka aplikasi GoPay atau m-Banking (BCA, Mandiri, BRI, BNI, OVO, Dana). Pindai kode QRIS di atas lalu selesaikan pembayaran.';

export const paymentChannelSettingsSchema = z
  .object({
    qrisEnabled: z.boolean().default(true),
    qrisImageUrl: z
      .string()
      .trim()
      .max(2_800_000, 'Ukuran gambar QRIS terlalu besar (maksimal 2 MB)')
      .refine((val) => isValidSafeImageUrl(val), {
        message:
          'URL gambar QRIS harus berupa path relatif aman (/...), https://..., atau Base64 PNG/JPEG/WebP yang valid (maks 2 MB)',
      })
      .nullable()
      .optional()
      .default(null),
    bankTransferEnabled: z.boolean().default(true),
    bankName: z.string().trim().max(80).default(DEFAULT_BANK_NAME),
    bankAccountNumber: z.string().trim().max(60).default(DEFAULT_BANK_ACCOUNT_NUMBER),
    bankAccountHolder: z.string().trim().max(120).default(DEFAULT_BANK_ACCOUNT_HOLDER),
    codEnabled: z.boolean().default(true),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (!d.qrisEnabled && !d.bankTransferEnabled && !d.codEnabled) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Minimal 1 metode pembayaran harus aktif',
        path: ['qrisEnabled'],
      });
    }
    if (d.bankTransferEnabled) {
      if (!d.bankName.trim() || !d.bankAccountNumber.trim() || !d.bankAccountHolder.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Nama bank, nomor rekening, dan atas nama wajib diisi saat Transfer Bank aktif',
          path: ['bankAccountNumber'],
        });
      }
    }
  });

export const updateOperationsSettingsSchema = z
  .object({
    storeOperations: storeOperationsSettingsSchema.optional(),
    deliveryOperations: deliveryOperationsSettingsSchema.optional(),
    businessProfile: businessProfileSettingsSchema.optional(),
    paymentSettings: paymentChannelSettingsSchema.optional(),
  })
  .strict()
  .refine(
    (d) =>
      d.storeOperations !== undefined ||
      d.deliveryOperations !== undefined ||
      d.businessProfile !== undefined ||
      d.paymentSettings !== undefined,
    { message: 'Minimal 1 bagian pengaturan harus disertakan untuk disimpan' },
  );

export type BusinessHoursDto = z.infer<typeof businessHoursSchema>;
export type BusinessExceptionDto = z.infer<typeof businessExceptionSchema>;
export type PickupSlotRulesDto = z.infer<typeof pickupSlotRulesSchema>;
export type UpdatePickupSlotRulesDto = z.infer<typeof updatePickupSlotRulesSchema>;
export type ToggleEmergencyDto = z.infer<typeof toggleEmergencySchema>;
export type StoreDayScheduleDto = z.infer<typeof storeDayScheduleSchema>;
export type StoreOperationsSettingsDto = z.infer<typeof storeOperationsSettingsSchema>;
export type DeliveryOperationsSettingsDto = z.infer<typeof deliveryOperationsSettingsSchema>;
export type BusinessProfileSettingsDto = z.infer<typeof businessProfileSettingsSchema>;
export type PaymentChannelSettingsDto = z.infer<typeof paymentChannelSettingsSchema>;
export type UpdateOperationsSettingsDto = z.infer<typeof updateOperationsSettingsSchema>;

export const DEFAULT_STORE_OPERATIONS: StoreOperationsSettingsDto = {
  isOpen: true,
  closedNote: '',
  allowScheduledOrders: true,
  scheduledMaxDaysAhead: 1,
  slotIntervalMinutes: 60,
  scheduledDayOffsets: [0, 1],
  scheduledTimeSlots: [],
  weeklySchedule: [
    { day: 1, label: 'Senin', isOpen: true, closesNextDay: false, openTime: '09:00', closeTime: '22:00' },
    { day: 2, label: 'Selasa', isOpen: true, closesNextDay: false, openTime: '09:00', closeTime: '22:00' },
    { day: 3, label: 'Rabu', isOpen: true, closesNextDay: false, openTime: '09:00', closeTime: '22:00' },
    { day: 4, label: 'Kamis', isOpen: true, closesNextDay: false, openTime: '09:00', closeTime: '22:00' },
    { day: 5, label: 'Jumat', isOpen: true, closesNextDay: false, openTime: '09:00', closeTime: '22:00' },
    { day: 6, label: 'Sabtu', isOpen: true, closesNextDay: false, openTime: '09:00', closeTime: '23:00' },
    { day: 0, label: 'Minggu', isOpen: false, closesNextDay: false, openTime: '10:00', closeTime: '21:00' },
  ],
};

export const DEFAULT_DELIVERY_OPERATIONS: DeliveryOperationsSettingsDto = {
  isCafeCourierOnline: true,
  cafeCourierOfflineReason: '',
  courierMaxDistanceKm: 1,
  courierActiveSlots: ['instant', '13:00 - 15:00', '15:00 - 17:00'],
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

export const DEFAULT_BUSINESS_PROFILE: BusinessProfileSettingsDto = {
  storeName: 'Sangray',
  branchName: 'Outlet Soreang',
  outletAddress: 'Jl. Sukaramai no.111 Cingcin, Soreang, Bandung, Jawa Barat 40914 (kmp. cingcin kolot)',
  cashierWhatsapp: '6281234567890',
  tagline: 'Specialty Coffee & Roastery',
  mapsUrl: CAFE_LOCATION.mapsUrl,
};

export const DEFAULT_PAYMENT_CHANNELS: PaymentChannelSettingsDto = {
  qrisEnabled: true,
  qrisImageUrl: null,
  bankTransferEnabled: true,
  bankName: DEFAULT_BANK_NAME,
  bankAccountNumber: DEFAULT_BANK_ACCOUNT_NUMBER,
  bankAccountHolder: DEFAULT_BANK_ACCOUNT_HOLDER,
  codEnabled: true,
};

/**
 * Fungsi normalisasi kanonis tunggal untuk app_settings (key = 'payment_settings').
 * Mendukung pembacaan backwards-compatible baik skema flat (OperationsModule)
 * maupun skema nested lama (PaymentsModule: bankTransfer/gopayQris).
 */
export function normalizePaymentChannelSettings(
  raw?: Record<string, unknown> | null,
): PaymentChannelSettingsDto {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PAYMENT_CHANNELS };
  }

  const bankTransferObj = raw.bankTransfer as Record<string, unknown> | undefined;
  const gopayQrisObj = raw.gopayQris as Record<string, unknown> | undefined;

  const rawQrisUrl =
    typeof raw.qrisImageUrl === 'string'
      ? raw.qrisImageUrl.trim()
      : raw.qrisImageUrl === null
        ? null
        : typeof gopayQrisObj?.qrisImageUrl === 'string'
          ? gopayQrisObj.qrisImageUrl.trim()
          : DEFAULT_PAYMENT_CHANNELS.qrisImageUrl;

  const normalizedQrisImageUrl =
    rawQrisUrl === null || rawQrisUrl === '' || !isValidSafeImageUrl(rawQrisUrl)
      ? null
      : rawQrisUrl;

  const bankName =
    typeof raw.bankName === 'string' && raw.bankName.trim().length > 0
      ? raw.bankName.trim()
      : typeof bankTransferObj?.bankName === 'string' && bankTransferObj.bankName.trim().length > 0
        ? bankTransferObj.bankName.trim()
        : DEFAULT_PAYMENT_CHANNELS.bankName;

  const bankAccountNumber =
    typeof raw.bankAccountNumber === 'string' && raw.bankAccountNumber.trim().length > 0
      ? raw.bankAccountNumber.trim()
      : typeof bankTransferObj?.accountNumber === 'string' && bankTransferObj.accountNumber.trim().length > 0
        ? bankTransferObj.accountNumber.trim()
        : DEFAULT_PAYMENT_CHANNELS.bankAccountNumber;

  const bankAccountHolder =
    typeof raw.bankAccountHolder === 'string' && raw.bankAccountHolder.trim().length > 0
      ? raw.bankAccountHolder.trim()
      : typeof bankTransferObj?.accountHolder === 'string' && bankTransferObj.accountHolder.trim().length > 0
        ? bankTransferObj.accountHolder.trim()
        : DEFAULT_PAYMENT_CHANNELS.bankAccountHolder;

  return {
    qrisEnabled:
      typeof raw.qrisEnabled === 'boolean'
        ? raw.qrisEnabled
        : typeof gopayQrisObj?.enabled === 'boolean'
          ? gopayQrisObj.enabled
          : DEFAULT_PAYMENT_CHANNELS.qrisEnabled,
    qrisImageUrl: normalizedQrisImageUrl,
    bankTransferEnabled:
      typeof raw.bankTransferEnabled === 'boolean'
        ? raw.bankTransferEnabled
        : typeof bankTransferObj?.enabled === 'boolean'
          ? bankTransferObj.enabled
          : DEFAULT_PAYMENT_CHANNELS.bankTransferEnabled,
    bankName,
    bankAccountNumber,
    bankAccountHolder,
    codEnabled:
      typeof raw.codEnabled === 'boolean' ? raw.codEnabled : DEFAULT_PAYMENT_CHANNELS.codEnabled,
  };
}

export const updateCourierStatusSchema = z
  .object({
    isCafeCourierOnline: z.boolean(),
    offlineReason: z.string().trim().max(250).optional(),
  })
  .strict();

export type UpdateCourierStatusDto = z.infer<typeof updateCourierStatusSchema>;
