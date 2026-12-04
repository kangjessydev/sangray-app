import { z } from 'zod';

const DATE_YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validasi bahwa string YYYY-MM-DD adalah tanggal kalender riil
 * (menolak tanggal mustahil seperti 2026-02-31 atau 2026-04-31).
 */
export function isValidCalendarDate(dateStr: string): boolean {
  if (!DATE_YYYY_MM_DD_REGEX.test(dateStr)) return false;
  const [year, month, day] = dateStr.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/**
 * Validasi bahwa deliveryDate (kalender WIB / UTC+7) >= tanggal orderClosesAt.
 * Menggunakan batas akhir hari WIB (23:59:59.999+07:00) agar pengiriman di hari yang sama
 * dengan penutupan order diperbolehkan, namun hari sebelumnya ditolak.
 */
export function isDeliveryDateOnOrAfterClose(
  deliveryDate: string,
  orderClosesAt: Date | string,
): boolean {
  if (!isValidCalendarDate(deliveryDate)) return false;
  const closeDate = orderClosesAt instanceof Date ? orderClosesAt : new Date(orderClosesAt);
  if (Number.isNaN(closeDate.getTime())) return false;
  const deliveryEndWib = new Date(`${deliveryDate}T23:59:59.999+07:00`);
  return deliveryEndWib.getTime() >= closeDate.getTime();
}

const calendarDateSchema = z
  .string()
  .regex(DATE_YYYY_MM_DD_REGEX, 'deliveryDate harus berupa format YYYY-MM-DD')
  .refine((val) => isValidCalendarDate(val), {
    message: 'deliveryDate bukan tanggal kalender yang valid',
  });

export const MAX_PO_BATCH_QUOTA = 100_000;

export const createPoBatchSchema = z
  .object({
    name: z.string().trim().min(3, 'Nama batch minimal 3 karakter').max(150),
    description: z.string().trim().max(1000).optional(),
    orderOpensAt: z
      .string()
      .datetime({ offset: true, message: 'orderOpensAt harus berupa format ISO-8601 (WIB/UTC)' }),
    orderClosesAt: z
      .string()
      .datetime({ offset: true, message: 'orderClosesAt harus berupa format ISO-8601 (WIB/UTC)' }),
    deliveryDate: calendarDateSchema,
    deliveryNotes: z.string().trim().max(500).optional(),
    maxQuota: z
      .number()
      .int()
      .min(1, 'maxQuota harus berupa bilangan bulat minimal 1')
      .max(MAX_PO_BATCH_QUOTA, `maxQuota maksimal ${MAX_PO_BATCH_QUOTA}`)
      .optional()
      .nullable(),
    isActive: z.boolean().default(true),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (new Date(data.orderClosesAt).getTime() <= new Date(data.orderOpensAt).getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['orderClosesAt'],
        message: 'Tanggal tutup pemesanan (orderClosesAt) harus setelah tanggal buka (orderOpensAt)',
      });
    }
    if (!isDeliveryDateOnOrAfterClose(data.deliveryDate, data.orderClosesAt)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['deliveryDate'],
        message: 'Tanggal pengiriman (deliveryDate) tidak boleh lebih awal dari tanggal tutup pemesanan (orderClosesAt)',
      });
    }
  });

export type CreatePoBatchDto = z.infer<typeof createPoBatchSchema>;

const baseUpdatePoBatchSchema = z.object({
  name: z.string().trim().min(3).max(150),
  description: z.string().trim().max(1000).nullable().optional(),
  orderOpensAt: z.string().datetime({ offset: true, message: 'orderOpensAt harus berupa format ISO-8601 (WIB/UTC)' }),
  orderClosesAt: z.string().datetime({ offset: true, message: 'orderClosesAt harus berupa format ISO-8601 (WIB/UTC)' }),
  deliveryDate: calendarDateSchema,
  deliveryNotes: z.string().trim().max(500).nullable().optional(),
  maxQuota: z
    .number()
    .int()
    .min(1, 'maxQuota harus berupa bilangan bulat minimal 1')
    .max(MAX_PO_BATCH_QUOTA, `maxQuota maksimal ${MAX_PO_BATCH_QUOTA}`)
    .nullable()
    .optional(),
  isActive: z.boolean(),
});

export const updatePoBatchSchema = baseUpdatePoBatchSchema
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal 1 field harus diisi untuk memperbarui batch Pre-Order',
  })
  .superRefine((data, ctx) => {
    if (data.orderOpensAt && data.orderClosesAt) {
      if (new Date(data.orderClosesAt).getTime() <= new Date(data.orderOpensAt).getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['orderClosesAt'],
          message: 'Tanggal tutup pemesanan (orderClosesAt) harus setelah tanggal buka (orderOpensAt)',
        });
      }
    }
    if (data.deliveryDate && data.orderClosesAt) {
      if (!isDeliveryDateOnOrAfterClose(data.deliveryDate, data.orderClosesAt)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['deliveryDate'],
          message: 'Tanggal pengiriman (deliveryDate) tidak boleh lebih awal dari tanggal tutup pemesanan (orderClosesAt)',
        });
      }
    }
  });

export type UpdatePoBatchDto = z.infer<typeof updatePoBatchSchema>;
