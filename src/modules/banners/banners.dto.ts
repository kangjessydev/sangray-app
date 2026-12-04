import { z } from 'zod';
import { isValidSafeImageUrl } from '../operations/operations.dto';

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_PG_INT = 2_147_483_647;
export const MIN_PG_INT = -2_147_483_648;
export const MAX_BANNER_IMAGE_URL_LENGTH = 3_000_000;
export const MAX_BANNER_CONTENT_LENGTH = 20_000;

export const bannerSlugParamSchema = z
  .string()
  .trim()
  .min(2, { message: 'Slug minimal 2 karakter' })
  .max(160, { message: 'Slug maksimal 160 karakter' })
  .regex(slugRegex, {
    message: 'Slug harus berupa huruf kecil, angka, dan tanda hubung (-) tanpa spasi',
  });

/**
 * Validasi path internal yang aman untuk targetPath banner:
 * - String kosong ("") diperbolehkan (akan dinormalisasi menjadi null)
 * - Wajib diawali '/' tunggal (BUKAN '//' — menolak protocol-relative //evil.com)
 * - Menolak backslash dan karakter kontrol
 * - Menolak javascript:, http://, https://, data:, dll.
 */
export function isValidInternalTargetPath(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed === '') return true;
  if (/[\u0000-\u001f\u007f\\]/.test(trimmed)) return false;
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return false;
  return true;
}

const safeImageUrlMessage =
  'imageUrl harus berupa path lokal (/...), URL https://, atau gambar Base64 PNG/JPEG/WebP valid (maks 2 MB)';
const safeTargetPathMessage =
  'targetPath harus berupa path internal aman yang diawali "/" tunggal (bukan "//" atau URL eksternal)';

export const createBannerSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, { message: 'Judul banner minimal 2 karakter' })
      .max(150, { message: 'Judul banner maksimal 150 karakter' }),
    slug: z
      .string()
      .trim()
      .min(2, { message: 'Slug minimal 2 karakter' })
      .max(160, { message: 'Slug maksimal 160 karakter' })
      .regex(slugRegex, {
        message: 'Slug harus berupa huruf kecil, angka, dan tanda hubung (-) tanpa spasi',
      }),
    subtitle: z.string().trim().max(250).optional().nullable(),
    content: z
      .string()
      .trim()
      .max(MAX_BANNER_CONTENT_LENGTH, {
        message: `Konten banner maksimal ${MAX_BANNER_CONTENT_LENGTH} karakter`,
      })
      .optional()
      .nullable(),
    imageUrl: z
      .string()
      .trim()
      .max(MAX_BANNER_IMAGE_URL_LENGTH, {
        message: 'imageUrl melebihi batas ukuran maksimum',
      })
      .refine((v) => isValidSafeImageUrl(v), { message: safeImageUrlMessage })
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    badge: z.string().trim().max(60).optional().nullable(),
    theme: z.enum(['forest', 'espresso', 'sage']).default('forest'),
    targetPath: z
      .string()
      .trim()
      .max(200)
      .refine((v) => isValidInternalTargetPath(v), { message: safeTargetPathMessage })
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    promoCode: z.string().trim().max(60).optional().nullable(),
    ctaText: z.string().trim().max(50).default('Lihat Promo'),
    sortOrder: z.coerce.number().int().min(MIN_PG_INT).max(MAX_PG_INT).default(0),
    isActive: z.boolean().default(true),
    startsAt: z.string().datetime({ offset: true }).optional().nullable(),
    endsAt: z.string().datetime({ offset: true }).optional().nullable(),
    productIds: z.array(z.string().uuid()).max(100).default([]),
    promotionIds: z.array(z.string().uuid()).max(100).default([]),
    sendNotification: z.boolean().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.startsAt && data.endsAt) {
      if (new Date(data.endsAt).getTime() <= new Date(data.startsAt).getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['endsAt'],
          message: 'Tanggal berakhir (endsAt) harus lebih akhir dari tanggal mulai (startsAt)',
        });
      }
    }
  });

export const updateBannerSchema = z
  .object({
    title: z.string().trim().min(2).max(150).optional(),
    slug: z.string().trim().min(2).max(160).regex(slugRegex).optional(),
    subtitle: z.string().trim().max(250).optional().nullable(),
    content: z
      .string()
      .trim()
      .max(MAX_BANNER_CONTENT_LENGTH, {
        message: `Konten banner maksimal ${MAX_BANNER_CONTENT_LENGTH} karakter`,
      })
      .optional()
      .nullable(),
    imageUrl: z
      .string()
      .trim()
      .max(MAX_BANNER_IMAGE_URL_LENGTH, {
        message: 'imageUrl melebihi batas ukuran maksimum',
      })
      .refine((v) => isValidSafeImageUrl(v), { message: safeImageUrlMessage })
      .optional()
      .nullable()
      .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null)),
    badge: z.string().trim().max(60).optional().nullable(),
    theme: z.enum(['forest', 'espresso', 'sage']).optional(),
    targetPath: z
      .string()
      .trim()
      .max(200)
      .refine((v) => isValidInternalTargetPath(v), { message: safeTargetPathMessage })
      .optional()
      .nullable()
      .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null)),
    promoCode: z.string().trim().max(60).optional().nullable(),
    ctaText: z.string().trim().max(50).optional(),
    sortOrder: z.coerce.number().int().min(MIN_PG_INT).max(MAX_PG_INT).optional(),
    isActive: z.boolean().optional(),
    startsAt: z.string().datetime({ offset: true }).optional().nullable(),
    endsAt: z.string().datetime({ offset: true }).optional().nullable(),
    productIds: z.array(z.string().uuid()).max(100).optional(),
    promotionIds: z.array(z.string().uuid()).max(100).optional(),
    sendNotification: z.boolean().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.startsAt && data.endsAt) {
      if (new Date(data.endsAt).getTime() <= new Date(data.startsAt).getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['endsAt'],
          message: 'Tanggal berakhir (endsAt) harus lebih akhir dari tanggal mulai (startsAt)',
        });
      }
    }
  });

export type CreateBannerDto = z.infer<typeof createBannerSchema>;
export type UpdateBannerDto = z.infer<typeof updateBannerSchema>;
