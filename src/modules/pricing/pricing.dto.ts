import { z } from 'zod';

export const MAX_PG_BIGINT = 9_223_372_036_854_775_807n;

function strictCoerceNumber(schema: z.ZodNumber) {
  return z.preprocess((v) => {
    if (v === undefined) return undefined;
    if (v === null || typeof v === 'boolean' || Array.isArray(v)) return Number.NaN;
    if (typeof v === 'string') {
      const trimmed = v.trim();
      return trimmed === '' ? Number.NaN : Number(trimmed);
    }
    return v;
  }, schema);
}

const nonNegativeBigInt = z
  .union([
    z.bigint(),
    z.number().int().finite(),
    z.string().trim().regex(/^\d{1,19}$/, 'Harus berupa angka bulat non-negatif maksimal 19 digit'),
  ])
  .transform((val) => BigInt(val))
  .refine((val) => val >= 0n && val <= MAX_PG_BIGINT, {
    message: 'Nilai rupiah harus antara 0 s/d 9223372036854775807',
  });

export const deliveryQuoteSchema = z
  .object({
    orderType: z.enum(['delivery', 'pickup']).default('delivery'),
    latitude: strictCoerceNumber(z.number().finite().min(-90).max(90)).optional(),
    longitude: strictCoerceNumber(z.number().finite().min(-180).max(180)).optional(),
    preferredDeliveryType: z
      .string()
      .trim()
      .min(1)
      .max(40, 'Kode metode pengiriman maksimal 40 karakter')
      .regex(/^[a-z0-9_]+$/, 'Kode metode pengiriman tidak valid')
      .optional(),
    scheduledSlotStart: z.string().datetime({ offset: true }).nullable().optional(),
    subtotal: nonNegativeBigInt.optional(),
  })
  .strict()
  .refine(
    (data) => {
      if (data.orderType === 'delivery') {
        return data.latitude !== undefined && data.longitude !== undefined;
      }
      return true;
    },
    { message: 'Latitude dan longitude wajib diisi untuk order pengiriman (delivery)', path: ['latitude'] },
  );

export const createDeliveryZoneSchema = z
  .object({
    name: z.string().trim().min(1).max(50),
    minDistanceM: z.number().int().min(0),
    maxDistanceM: z.number().int().min(1),
    isActive: z.boolean().default(true),
  })
  .strict()
  .refine((d) => d.maxDistanceM > d.minDistanceM, {
    message: 'maxDistanceM harus lebih besar dari minDistanceM',
    path: ['maxDistanceM'],
  });

export const createPricingRuleSchema = z
  .object({
    deliveryZoneId: z.string().uuid().nullable().optional(),
    deliveryType: z.string().trim().min(1).max(40),
    baseFee: nonNegativeBigInt,
    includedDistanceM: z.number().int().min(0).default(0),
    pricePerKm: nonNegativeBigInt,
    distanceMultiplier: z.coerce.number().positive().default(1.2),
    minimumFee: nonNegativeBigInt.default(0n),
    roundingIncrement: z.number().int().min(1).default(1000),
    maxDistanceM: z.number().int().positive().nullable().optional(),
    effectiveFrom: z.coerce.date().default(() => new Date()),
    effectiveUntil: z.coerce.date().nullable().optional(),
    isActive: z.boolean().default(true),
  })
  .strict();

export type DeliveryQuoteDto = Omit<z.infer<typeof deliveryQuoteSchema>, 'subtotal'> & {
  subtotal?: bigint | number | string;
};
export type CreateDeliveryZoneDto = z.infer<typeof createDeliveryZoneSchema>;
export type CreatePricingRuleDto = z.infer<typeof createPricingRuleSchema>;
