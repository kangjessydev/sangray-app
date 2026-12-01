import { z } from 'zod';

const nonNegativeBigInt = z
  .union([
    z.bigint(),
    z.number().int().finite(),
    z.string().trim().regex(/^\d+$/, 'Harus berupa angka bulat non-negatif'),
  ])
  .transform((val) => BigInt(val))
  .refine((val) => val >= 0n, { message: 'Nilai rupiah tidak boleh negatif' });

export const deliveryQuoteSchema = z
  .object({
    orderType: z.enum(['delivery', 'pickup']).default('delivery'),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    preferredDeliveryType: z
      .string()
      .trim()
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
