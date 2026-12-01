import { z } from 'zod';
import { getLocalJakartaTime } from '../operations/operations.module';

const MAX_PG_BIGINT = 9_223_372_036_854_775_807n;

function isValidCalendarDate(val: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() + 1 === month &&
    d.getUTCDate() === day
  );
}

export const nonNegativeBigInt = z
  .union([
    z.bigint(),
    z.number().int().finite(),
    z
      .string()
      .trim()
      .max(19, 'Nilai melebihi batas maksimal')
      .regex(/^\d+$/, 'Harus berupa angka bulat non-negatif'),
  ])
  .transform((val) => BigInt(val))
  .refine((val) => val >= 0n && val <= MAX_PG_BIGINT, {
    message: 'Nilai tidak boleh negatif atau melebihi batas BIGINT PostgreSQL',
  });

export const validatePromotionSchema = z
  .object({
    code: z.string().trim().min(1, 'Kode kupon wajib diisi').max(50),
    subtotal: nonNegativeBigInt,
    deliveryFee: nonNegativeBigInt.optional().default(0n),
    poBatchId: z.string().uuid().nullable().optional(),
    deliveryType: z.string().trim().max(40).optional(),
  })
  .strict();

export const evaluatePromotionsSchema = z
  .object({
    subtotal: nonNegativeBigInt,
    deliveryFee: nonNegativeBigInt.optional().default(0n),
    orderType: z.enum(['delivery', 'pickup']).default('delivery'),
    deliveryType: z.string().trim().max(40).optional().default(''),
    paymentMethodCode: z.string().trim().max(40).optional().default(''),
    voucherCode: z.string().trim().max(50).nullable().optional(),
    poBatchId: z.string().uuid().nullable().optional(),
    exitIntentClaimed: z.boolean().default(false),
  })
  .strict();

export const autoApplicablePromotionSchema = z
  .object({
    subtotal: nonNegativeBigInt.optional().default(0n),
    deliveryFee: nonNegativeBigInt.optional().default(0n),
    poBatchId: z.string().uuid().nullable().optional(),
    deliveryType: z.string().trim().max(40).nullable().optional(),
  })
  .strict();

export const basePromotionSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    code: z
      .string()
      .trim()
      .min(2)
      .max(50)
      .transform((c) => c.toUpperCase()),
    description: z.string().trim().max(1000).nullable().optional(),
    promoType: z.enum(['voucher', 'payment_method', 'delivery', 'exit_intent']).default('voucher'),
    discountType: z.enum(['fixed', 'percentage', 'free_delivery']),
    discountValue: nonNegativeBigInt,
    minimumSubtotal: nonNegativeBigInt.default(0n),
    maximumDiscount: nonNegativeBigInt.nullable().optional(),
    maximumDeliverySubsidy: nonNegativeBigInt.nullable().optional(),
    deliveryScope: z.string().max(30).nullable().optional(),
    poBatchId: z.string().uuid().nullable().optional(),
    applicableCourier: z.string().trim().min(1).max(40).default('all'),
    isAutoApply: z.boolean().default(false),
    isStackable: z.boolean().default(false),
    targetPaymentMethod: z.string().trim().min(1).max(40).nullable().optional(),
    countdownSeconds: z.number().int().positive('countdownSeconds harus > 0').nullable().optional(),
    validUntil: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format validUntil harus YYYY-MM-DD')
      .refine(isValidCalendarDate, 'Tanggal validUntil tidak valid pada kalender')
      .nullable()
      .optional(),
    terms: z.string().trim().max(2000).nullable().optional(),
    howToUse: z.string().trim().max(2000).nullable().optional(),
    usageLimit: z.number().int().positive('usageLimit harus > 0').nullable().optional(),
    maxUsesPerCustomer: z
      .number()
      .int()
      .positive('maxUsesPerCustomer harus > 0')
      .nullable()
      .optional(),
    startsAt: z.coerce.date().nullable().optional(),
    endsAt: z.coerce.date().nullable().optional(),
    isActive: z.boolean().default(true),
    sendNotification: z.boolean().optional(),
  })
  .strict();

function validatePromotionCrossFields(
  data: {
    discountType?: 'fixed' | 'percentage' | 'free_delivery';
    discountValue?: bigint;
    startsAt?: Date | null;
    endsAt?: Date | null;
    validUntil?: string | null;
  },
  ctx: z.RefinementCtx,
) {
  if (data.startsAt && data.endsAt && data.endsAt <= data.startsAt) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'endsAt harus lebih besar dari startsAt',
      path: ['endsAt'],
    });
  }

  if (data.startsAt && data.validUntil) {
    const { dateStr: startsDateStr } = getLocalJakartaTime(data.startsAt);
    if (data.validUntil < startsDateStr) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'validUntil harus sama dengan atau setelah tanggal startsAt',
        path: ['validUntil'],
      });
    }
  }

  if (
    data.discountType === 'percentage' &&
    data.discountValue !== undefined &&
    (data.discountValue < 1n || data.discountValue > 100n)
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Diskon persentase harus berada di rentang 1 sampai 100',
      path: ['discountValue'],
    });
  }
}

export const createPromotionSchema = basePromotionSchema.superRefine(
  validatePromotionCrossFields,
);

export const updatePromotionSchema = basePromotionSchema
  .partial()
  .strict()
  .superRefine(validatePromotionCrossFields);

export type ValidatePromotionDto = z.infer<typeof validatePromotionSchema>;
export type EvaluatePromotionsDto = z.infer<typeof evaluatePromotionsSchema>;
export type AutoApplicablePromotionDto = z.infer<typeof autoApplicablePromotionSchema>;
export type CreatePromotionDto = z.infer<typeof createPromotionSchema>;
export type UpdatePromotionDto = z.infer<typeof updatePromotionSchema>;
