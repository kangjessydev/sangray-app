import { z } from 'zod';

export const phoneRegex = /^(\+62|62|0)[1-9][0-9]{7,13}$/;

export const checkoutItemAddonSchema = z
  .object({
    addonOptionId: z.string().uuid({ message: 'addonOptionId harus berupa UUID yang valid' }),
  })
  .strict();

export const checkoutItemSchema = z
  .object({
    productId: z.string().uuid({ message: 'productId harus berupa UUID yang valid' }),
    variantId: z.string().uuid({ message: 'variantId harus berupa UUID yang valid' }).optional(),
    quantity: z
      .number()
      .int({ message: 'Quantity harus berupa bilangan bulat' })
      .min(1, { message: 'Quantity minimal 1' })
      .max(50, { message: 'Quantity maksimal 50 per baris' }),
    note: z.string().max(200, { message: 'Catatan item maksimal 200 karakter' }).optional(),
    addons: z
      .array(checkoutItemAddonSchema)
      .max(20, { message: 'Maksimal 20 add-on per item' })
      .default([]),
  })
  .strict();

const SLOT_PAST_TOLERANCE_MS = 5 * 60 * 1000;
const MAX_ADVANCE_BOOKING_DAYS = 30;

export const checkoutSchema = z
  .object({
    customerName: z
      .string()
      .trim()
      .min(2, { message: 'Nama pelanggan minimal 2 karakter' })
      .max(100, { message: 'Nama pelanggan maksimal 100 karakter' }),
    customerPhone: z
      .string()
      .trim()
      .regex(phoneRegex, { message: 'Format nomor telepon tidak valid (contoh: 08123456789 atau +628123456789)' }),
    customerEmail: z
      .union([
        z
          .string()
          .trim()
          .max(160, { message: 'Email pelanggan maksimal 160 karakter' })
          .email({ message: 'Format email pelanggan tidak valid' }),
        z.literal(''),
      ])
      .nullable()
      .optional()
      .transform((val) => (val && val.trim().length > 0 ? val.trim() : null)),
    customerNote: z.string().max(300, { message: 'Catatan pelanggan maksimal 300 karakter' }).optional(),
    orderType: z.enum(['pickup', 'delivery'], {
      message: "Tipe pemesanan harus 'pickup' atau 'delivery'",
    }),
    deliveryTimingType: z.enum(['asap', 'scheduled', 'preorder']).default('asap'),
    deliverySlotStart: z.string().datetime({ offset: true }).nullable().optional(),
    deliverySlotEnd: z.string().datetime({ offset: true }).nullable().optional(),
    deliveryAddress: z.string().trim().max(500).optional(),
    latitude: z.number().finite().min(-90).max(90).optional(),
    longitude: z.number().finite().min(-180).max(180).optional(),
    deliveryType: z
      .string()
      .trim()
      .max(40)
      .regex(/^[a-z0-9_]+$/, 'Kode metode pengantaran tidak valid')
      .optional(),
    paymentMethodCode: z
      .string()
      .trim()
      .min(2, { message: 'Metode pembayaran wajib dipilih' })
      .max(40)
      .regex(/^[a-z0-9_]+$/, { message: 'Format kode metode pembayaran tidak valid' }),
    promoCode: z.string().trim().max(50).optional(),
    exitIntentClaimed: z.boolean().optional(),
    items: z
      .array(checkoutItemSchema)
      .min(1, { message: 'Pesanan minimal berisi 1 item' })
      .max(50, { message: 'Maksimal 50 baris item per pesanan' }),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.orderType === 'delivery') {
      if (!data.deliveryAddress || data.deliveryAddress.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Alamat pengantaran wajib diisi untuk delivery',
          path: ['deliveryAddress'],
        });
      }
      if (data.latitude === undefined || data.longitude === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Koordinat latitude dan longitude wajib diisi untuk delivery',
          path: ['latitude'],
        });
      } else if (data.latitude === 0 && data.longitude === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Koordinat pengantaran (0, 0) tidak valid. Silakan pilih titik lokasi yang benar.',
          path: ['latitude'],
        });
      }
      if (!data.deliveryType) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Layanan pengantaran wajib dipilih untuk pesanan pesan antar',
          path: ['deliveryType'],
        });
      }
    }

    if (data.deliveryTimingType === 'scheduled') {
      if (!data.deliverySlotStart || !data.deliverySlotEnd) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Slot waktu pemenuhan (mulai dan selesai) wajib dipilih untuk pesanan terjadwal',
          path: ['deliverySlotStart'],
        });
      }
    }

    const hasSlotStart = Boolean(data.deliverySlotStart);
    const hasSlotEnd = Boolean(data.deliverySlotEnd);
    if (hasSlotStart !== hasSlotEnd) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Slot waktu pengantaran (mulai dan selesai) harus diisi berpasangan',
        path: [hasSlotStart ? 'deliverySlotEnd' : 'deliverySlotStart'],
      });
    } else if (data.deliverySlotStart && data.deliverySlotEnd) {
      const startMs = Date.parse(data.deliverySlotStart);
      const endMs = Date.parse(data.deliverySlotEnd);
      if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Format tanggal slot pengantaran tidak valid',
          path: ['deliverySlotStart'],
        });
      } else {
        if (startMs < Date.now() - SLOT_PAST_TOLERANCE_MS) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Slot waktu pengantaran tidak boleh berada di masa lalu',
            path: ['deliverySlotStart'],
          });
        } else if (startMs > Date.now() + MAX_ADVANCE_BOOKING_DAYS * 24 * 60 * 60 * 1000) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Slot waktu pengantaran maksimal ${MAX_ADVANCE_BOOKING_DAYS} hari ke depan`,
            path: ['deliverySlotStart'],
          });
        }
        if (endMs <= startMs) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Waktu selesai slot pengantaran harus lebih besar dari waktu mulai',
            path: ['deliverySlotEnd'],
          });
        }
      }
    }
  });

export type CheckoutDto = z.infer<typeof checkoutSchema>;

export const ORDER_STATUS_VALUES = [
  'awaiting_payment',
  'placed',
  'confirmed',
  'preparing',
  'ready',
  'delivering',
  'completed',
  'cancelled',
] as const;

export type OrderStatus = (typeof ORDER_STATUS_VALUES)[number];

export const TERMINAL_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set([
  'completed',
  'cancelled',
]);

export const ORDER_ALLOWED_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  awaiting_payment: ['confirmed', 'cancelled'],
  placed: ['confirmed', 'preparing', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['delivering', 'completed', 'cancelled'],
  delivering: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

const NON_COD_PAID_REQUIRED_TARGET_STATUSES: ReadonlySet<OrderStatus> = new Set([
  'confirmed',
  'preparing',
  'ready',
  'delivering',
  'completed',
]);

export interface OrderTransitionContext {
  currentStatus: OrderStatus;
  targetStatus: OrderStatus;
  orderType: string;
  paymentMethodCode: string;
  paymentStatus: string;
  deliveryType?: string | null;
  fulfillmentKind?: string | null;
  isPayOnFulfillment?: boolean;
  actorRole?: string | null;
}

export type OrderTransitionValidationResult =
  | { ok: true }
  | { ok: false; httpStatus: 400 | 403 | 409; message: string };

/**
 * Validasi state machine transisi status pesanan & RBAC kurir (F-C10, F-H02, ADR-013).
 * Fungsi murni tanpa dependensi DB agar mudah diuji unit test.
 */
export function validateOrderStatusTransition(
  ctx: OrderTransitionContext,
): OrderTransitionValidationResult {
  const {
    currentStatus,
    targetStatus,
    orderType,
    paymentMethodCode,
    paymentStatus,
    deliveryType,
    fulfillmentKind,
    isPayOnFulfillment,
    actorRole,
  } = ctx;

  // 1. RBAC Kurir: hanya boleh transisi ready->delivering & delivering->completed pada delivery internal_courier
  if (actorRole === 'courier') {
    const isInternalCourierDelivery =
      orderType === 'delivery' &&
      (fulfillmentKind ? fulfillmentKind === 'internal_courier' : deliveryType === 'cafe_courier');
    if (isInternalCourierDelivery && TERMINAL_ORDER_STATUSES.has(currentStatus)) {
      return {
        ok: false,
        httpStatus: 409,
        message: `Pesanan berstatus '${currentStatus}' sudah final dan tidak dapat diubah lagi`,
      };
    }
    const isAllowedCourierStep =
      (currentStatus === 'ready' && targetStatus === 'delivering') ||
      (currentStatus === 'delivering' && targetStatus === 'completed');

    if (!isInternalCourierDelivery || !isAllowedCourierStep) {
      return {
        ok: false,
        httpStatus: 403,
        message:
          'Kurir hanya diizinkan memindahkan pesanan delivery Kurir Kafe dari ready ke delivering atau delivering ke completed',
      };
    }
  }

  // 2. Blokir mutasi apa pun dari state terminal (completed / cancelled)
  if (TERMINAL_ORDER_STATUSES.has(currentStatus)) {
    return {
      ok: false,
      httpStatus: 409,
      message: `Pesanan berstatus '${currentStatus}' sudah final dan tidak dapat diubah lagi`,
    };
  }

  // 3. Larang status delivering untuk pesanan pickup
  if (targetStatus === 'delivering' && orderType === 'pickup') {
    return {
      ok: false,
      httpStatus: 400,
      message: "Pesanan dengan tipe 'pickup' tidak dapat menggunakan status 'delivering'",
    };
  }

  // 4. Cek peta transisi eksplisit
  const allowedTargets = ORDER_ALLOWED_TRANSITIONS[currentStatus] ?? [];
  if (!allowedTargets.includes(targetStatus)) {
    return {
      ok: false,
      httpStatus: 409,
      message: `Transisi status dari '${currentStatus}' ke '${targetStatus}' tidak diizinkan`,
    };
  }

  // 5. Larang memproses pesanan non-pay_on_fulfillment jika belum lunas (paid)
  const isCod =
    isPayOnFulfillment ??
    (paymentMethodCode === 'cash' || paymentMethodCode === 'cash_pickup');
  if (
    !isCod &&
    NON_COD_PAID_REQUIRED_TARGET_STATUSES.has(targetStatus) &&
    paymentStatus !== 'paid'
  ) {
    return {
      ok: false,
      httpStatus: 409,
      message: `Pesanan non-COD belum berstatus lunas (paymentStatus saat ini: '${paymentStatus}'). Konfirmasi pembayaran terlebih dahulu.`,
    };
  }

  return { ok: true };
}

export const updateOrderStatusSchema = z
  .object({
    status: z.enum(ORDER_STATUS_VALUES),
    note: z.string().max(255).optional(),
    cancellationReason: z.string().max(255).optional(),
    codCashConfirmed: z.boolean().optional(),
    prepEstimateMinutes: z
      .number()
      .int({ message: 'Estimasi persiapan harus berupa bilangan bulat' })
      .min(1, { message: 'Estimasi persiapan minimal 1 menit' })
      .max(180, { message: 'Estimasi persiapan maksimal 180 menit' })
      .nullable()
      .optional(),
    completionNotes: z
      .string()
      .trim()
      .max(500, { message: 'Catatan penyelesaian maksimal 500 karakter' })
      .nullable()
      .optional(),
    gosendDriverNote: z
      .string()
      .trim()
      .max(500, { message: 'Catatan driver GoSend maksimal 500 karakter' })
      .nullable()
      .optional(),
  })
  .strict();

export type UpdateOrderStatusDto = z.infer<typeof updateOrderStatusSchema>;

export const createOrderReviewSchema = z
  .object({
    rating: z
      .number()
      .int({ message: 'Rating harus berupa bilangan bulat antara 1 hingga 5' })
      .min(1, { message: 'Rating minimal 1' })
      .max(5, { message: 'Rating maksimal 5' }),
    tags: z
      .array(
        z
          .string()
          .trim()
          .min(1, { message: 'Tag ulasan tidak boleh kosong' })
          .max(40, { message: 'Setiap tag ulasan maksimal 40 karakter' }),
      )
      .max(8, { message: 'Maksimal 8 tag ulasan' })
      .default([]),
    comment: z
      .string()
      .trim()
      .max(300, { message: 'Komentar ulasan maksimal 300 karakter' })
      .nullable()
      .optional(),
    accessToken: z.string().trim().min(1).max(256).optional(),
  })
  .strict();

export type CreateOrderReviewDto = z.infer<typeof createOrderReviewSchema>;

export const MAX_PAYMENT_PROOF_DECODED_BYTES = 2 * 1024 * 1024; // 2 MB
const BASE64_RASTER_DATA_URI_REGEX =
  /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/i;

/**
 * Validasi ketat bukti pembayaran (F-C13):
 * Hanya mengizinkan Data URI Base64 raster (PNG/JPEG/WebP) dengan pemeriksaan magic bytes
 * hasil decode dan ukuran <= 2 MB. Menolak URL eksternal, relative path, SVG, HTML, & javascript:.
 */
export function isValidBase64RasterImage(
  value: string,
  maxDecodedBytes = MAX_PAYMENT_PROOF_DECODED_BYTES,
): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0) return false;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return false;

  const match = BASE64_RASTER_DATA_URI_REGEX.exec(trimmed);
  if (!match) return false;

  const subtype = match[1].toLowerCase();
  const base64Payload = match[2].replace(/\s+/g, '');
  if (base64Payload.length === 0) return false;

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

export const submitPaymentProofSchema = z
  .object({
    paymentProofUrl: z
      .string()
      .trim()
      .min(1, { message: 'Bukti pembayaran tidak boleh kosong' })
      .max(2_900_000, { message: 'Ukuran data bukti pembayaran melebihi batas maksimal 2 MB' })
      .refine((val) => isValidBase64RasterImage(val), {
        message:
          'Format bukti pembayaran harus berupa gambar Base64 PNG, JPEG, atau WebP yang valid (maksimal 2 MB)',
      })
      .nullable()
      .optional(),
    accessToken: z.string().trim().min(1).max(256).optional(),
  })
  .strict();

export type SubmitPaymentProofDto = z.infer<typeof submitPaymentProofSchema>;

export const listAdminReviewsQuerySchema = z
  .object({
    page: z.coerce
      .number()
      .int()
      .min(1, { message: 'Parameter page minimal 1' })
      .default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1, { message: 'Parameter limit minimal 1' })
      .max(100, { message: 'Parameter limit maksimal 100' })
      .default(20),
  })
  .strict();

export type ListAdminReviewsQueryDto = z.infer<typeof listAdminReviewsQuerySchema>;
