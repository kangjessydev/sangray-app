import { z } from 'zod';
import { isValidSafeImageUrl } from '../operations/operations.dto';

export type PaymentMethodArchetype = 'qr_image' | 'account_transfer' | 'pay_on_fulfillment';

const MAX_PG_BIGINT = 9_223_372_036_854_775_807n;

const nullableNonNegativeBigInt = z
  .union([
    z.null(),
    z.bigint(),
    z.number().int().finite(),
    z.string().trim().max(19, 'Nominal melebihi batas maksimal').regex(/^\d+$/, 'Nominal harus berupa angka bulat non-negatif'),
  ])
  .transform((val) => (val === null ? null : BigInt(val)))
  .refine((val) => val === null || (val >= 0n && val <= MAX_PG_BIGINT), {
    message: 'Nominal tidak boleh negatif atau melebihi batas BIGINT PostgreSQL',
  });

const optionalLogoUrlSchema = z
  .string()
  .trim()
  .max(350_000, 'Ukuran data gambar logo melebihi batas maksimal')
  .default('')
  .refine((v) => v === '' || isValidSafeImageUrl(v), {
    message: 'URL atau data gambar logo tidak valid (hanya HTTPS atau gambar raster PNG/JPEG/WebP maks 2 MB)',
  });

const qrImageConfigSchema = z
  .object({
    qrImageUrl: z
      .string()
      .trim()
      .max(2_900_000, 'Ukuran data gambar QRIS melebihi batas maksimal 2 MB')
      .default('')
      .refine((v) => v === '' || isValidSafeImageUrl(v), {
        message: 'URL atau data gambar QRIS tidak valid (hanya HTTPS atau gambar raster PNG/JPEG/WebP maks 2 MB)',
      }),
    logoUrl: optionalLogoUrlSchema,
    merchantName: z.string().trim().min(1).max(120).default('Sangray Kopi & Culture'),
    instruction: z.string().trim().max(500).default('Scan kode QRIS lalu unggah bukti pembayaran.'),
  })
  .strict();

const accountTransferConfigSchema = z
  .object({
    providerName: z.string().trim().min(1, 'Nama bank/e-wallet wajib diisi').max(80),
    accountNumber: z.string().trim().min(3, 'Nomor rekening/HP wajib diisi').max(60),
    accountHolder: z.string().trim().min(1, 'Nama pemilik rekening wajib diisi').max(120),
    logoUrl: optionalLogoUrlSchema,
    instruction: z.string().trim().max(500).default('Transfer sesuai total tagihan lalu unggah bukti transfer.'),
  })
  .strict();

const payOnFulfillmentConfigSchema = z
  .object({
    logoUrl: optionalLogoUrlSchema,
    instruction: z.string().trim().max(500).default('Bayar tunai langsung saat serah terima pesanan.'),
    requireCashConfirmationOnComplete: z.boolean().default(true),
  })
  .strict();

export function validatePaymentConfigForArchetype(
  archetype: PaymentMethodArchetype,
  rawConfig: unknown,
) {
  switch (archetype) {
    case 'qr_image':
      return qrImageConfigSchema.safeParse(rawConfig ?? {});
    case 'account_transfer':
      return accountTransferConfigSchema.safeParse(rawConfig ?? {});
    case 'pay_on_fulfillment':
      return payOnFulfillmentConfigSchema.safeParse(rawConfig ?? {});
  }
}

export const createPaymentMethodSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2)
      .max(40)
      .regex(/^[a-z0-9_]+$/, 'Kode hanya boleh huruf kecil, angka, dan garis bawah (_)'),
    name: z.string().trim().min(2).max(100),
    provider: z.string().trim().max(50).nullable().optional(),
    archetype: z.enum(['qr_image', 'account_transfer', 'pay_on_fulfillment']),
    description: z.string().trim().max(400).nullable().optional(),
    config: z.record(z.string(), z.unknown()).default({}),
    allowedOrderTypes: z
      .array(z.enum(['delivery', 'pickup']))
      .min(1, 'Pilih minimal 1 jenis pemenuhan (delivery/pickup)')
      .default(['delivery', 'pickup']),
    allowedShippingCodes: z
      .array(z.string().trim().regex(/^[a-z0-9_]+$/))
      .nullable()
      .optional(),
    minOrderAmount: nullableNonNegativeBigInt.optional(),
    maxOrderAmount: nullableNonNegativeBigInt.optional(),
    requiresProof: z.boolean().optional(),
    sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
    isActive: z.boolean().default(true),
  })
  .strict()
  .superRefine((data, ctx) => {
    const check = validatePaymentConfigForArchetype(data.archetype, data.config);
    if (!check.success) {
      for (const issue of check.error.issues) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: issue.message,
          path: ['config', ...issue.path],
        });
      }
    }
    if (
      data.minOrderAmount !== null &&
      data.minOrderAmount !== undefined &&
      data.maxOrderAmount !== null &&
      data.maxOrderAmount !== undefined &&
      data.maxOrderAmount < data.minOrderAmount
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'maxOrderAmount tidak boleh lebih kecil dari minOrderAmount',
        path: ['maxOrderAmount'],
      });
    }
  });

export const updatePaymentMethodSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    provider: z.string().trim().max(50).nullable().optional(),
    archetype: z.enum(['qr_image', 'account_transfer', 'pay_on_fulfillment']).optional(),
    description: z.string().trim().max(400).nullable().optional(),
    config: z.record(z.string(), z.unknown()).optional(),
    allowedOrderTypes: z
      .array(z.enum(['delivery', 'pickup']))
      .min(1, 'Pilih minimal 1 jenis pemenuhan (delivery/pickup)')
      .optional(),
    allowedShippingCodes: z
      .array(z.string().trim().regex(/^[a-z0-9_]+$/))
      .nullable()
      .optional(),
    minOrderAmount: nullableNonNegativeBigInt.optional(),
    maxOrderAmount: nullableNonNegativeBigInt.optional(),
    requiresProof: z.boolean().optional(),
    sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const reorderPaymentMethodsSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            id: z.string().uuid('Format UUID metode pembayaran tidak valid'),
            sortOrder: z.number().int().min(0, 'sortOrder minimal 0').max(9999),
          })
          .strict(),
      )
      .min(1, 'Minimal 1 metode pembayaran untuk diurutkan')
      .max(100, 'Maksimal 100 metode pembayaran per permintaan')
      .refine((items) => new Set(items.map((i) => i.id)).size === items.length, {
        message: 'ID metode pembayaran pada reorder tidak boleh duplikat',
      }),
  })
  .strict();

export type CreatePaymentMethodDto = z.infer<typeof createPaymentMethodSchema>;
export type UpdatePaymentMethodDto = z.infer<typeof updatePaymentMethodSchema>;
export type ReorderPaymentMethodsDto = z.infer<typeof reorderPaymentMethodsSchema>;
