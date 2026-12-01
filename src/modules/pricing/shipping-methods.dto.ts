import { z } from 'zod';

const timeHHmmSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Format jam harus HH:mm (00:00 - 23:59)');

const nonNegativeIntRupiah = z
  .coerce.number()
  .int('Nominal harus berupa bilangan bulat rupiah')
  .min(0, 'Nominal tidak boleh negatif')
  .max(10_000_000, 'Nominal melebihi batas wajar');

export const peakHourConfigSchema = z
  .object({
    enabled: z.boolean().default(false),
    startTime: timeHHmmSchema.default('16:00'),
    endTime: timeHHmmSchema.default('19:00'),
    surcharge: nonNegativeIntRupiah.default(0),
  })
  .strict();

export const tieredZoneItemSchema = z
  .object({
    label: z.string().trim().max(60).optional(),
    minDistanceM: z.coerce.number().int().min(0),
    maxDistanceM: z.coerce.number().int().min(1),
    fee: nonNegativeIntRupiah,
  })
  .strict()
  .refine((t) => t.maxDistanceM > t.minDistanceM, {
    message: 'maxDistanceM harus lebih besar dari minDistanceM',
    path: ['maxDistanceM'],
  });

export const operatingHoursSchema = z
  .object({
    startTime: timeHHmmSchema.optional(),
    endTime: timeHHmmSchema.optional(),
    prepMinutes: z.coerce.number().int().min(1).max(240).optional(),
    activeSlots: z.array(z.string().trim().min(1).max(40)).max(24).optional(),
    badge: z.enum(['hemat', 'instan']).nullable().optional(),
  })
  .strict()
  .nullable()
  .optional();

const freePricingConfigSchema = z.object({}).strict().default({});

const flatPricingConfigSchema = z
  .object({
    flatFee: nonNegativeIntRupiah,
    peakHour: peakHourConfigSchema.optional(),
  })
  .strict();

const distanceBasePerKmConfigSchema = z
  .object({
    baseFee: nonNegativeIntRupiah,
    includedDistanceM: z.coerce.number().int().min(0).max(100_000).default(0),
    pricePerKm: nonNegativeIntRupiah,
    roundingIncrement: z.coerce.number().int().min(100).max(50_000).default(1000),
    peakHour: peakHourConfigSchema.optional(),
  })
  .strict();

const tieredZonesConfigSchema = z
  .object({
    tiers: z.array(tieredZoneItemSchema).min(1, 'Minimal 1 zona tarif wajib diisi').max(20),
    peakHour: peakHourConfigSchema.optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    const sorted = [...val.tiers].sort((a, b) => a.minDistanceM - b.minDistanceM);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].minDistanceM < sorted[i - 1].maxDistanceM) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Rentang zona tarif saling tumpang tindih (${sorted[i - 1].minDistanceM}-${sorted[i - 1].maxDistanceM}m dan ${sorted[i].minDistanceM}-${sorted[i].maxDistanceM}m)`,
          path: ['tiers', i],
        });
      }
    }
  });

export function validatePricingConfigForMode(
  pricingMode: 'free' | 'flat' | 'distance_base_per_km' | 'tiered_zones',
  rawConfig: unknown,
) {
  switch (pricingMode) {
    case 'free':
      return freePricingConfigSchema.safeParse(rawConfig ?? {});
    case 'flat':
      return flatPricingConfigSchema.safeParse(rawConfig);
    case 'distance_base_per_km':
      return distanceBasePerKmConfigSchema.safeParse(rawConfig);
    case 'tiered_zones':
      return tieredZonesConfigSchema.safeParse(rawConfig);
  }
}

const shippingMethodBaseFields = {
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(400).nullable().optional(),
  fulfillmentKind: z.enum(['pickup', 'internal_courier', 'external_courier']),
  pricingMode: z.enum(['free', 'flat', 'distance_base_per_km', 'tiered_zones']),
  pricingConfig: z.record(z.string(), z.unknown()).default({}),
  operatingHours: operatingHoursSchema,
  maxDistanceM: z.coerce.number().int().positive().max(200_000).nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().default(true),
};

export const createShippingMethodSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2)
      .max(40)
      .regex(/^[a-z0-9_]+$/, 'Kode hanya boleh huruf kecil, angka, dan garis bawah (_)'),
    ...shippingMethodBaseFields,
  })
  .strict()
  .superRefine((data, ctx) => {
    const check = validatePricingConfigForMode(data.pricingMode, data.pricingConfig);
    if (!check.success) {
      for (const issue of check.error.issues) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: issue.message,
          path: ['pricingConfig', ...issue.path],
        });
      }
    }
  });

export const updateShippingMethodSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().max(400).nullable().optional(),
    fulfillmentKind: z.enum(['pickup', 'internal_courier', 'external_courier']).optional(),
    pricingMode: z.enum(['free', 'flat', 'distance_base_per_km', 'tiered_zones']).optional(),
    pricingConfig: z.record(z.string(), z.unknown()).optional(),
    operatingHours: operatingHoursSchema,
    maxDistanceM: z.coerce.number().int().positive().max(200_000).nullable().optional(),
    sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const simulateShippingPricingSchema = z
  .object({
    pricingMode: z.enum(['free', 'flat', 'distance_base_per_km', 'tiered_zones']),
    pricingConfig: z.record(z.string(), z.unknown()).default({}),
    maxDistanceM: z.coerce.number().int().positive().max(200_000).nullable().optional(),
    sampleDistancesM: z
      .array(z.coerce.number().int().min(0).max(200_000))
      .min(1)
      .max(20)
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const check = validatePricingConfigForMode(data.pricingMode, data.pricingConfig);
    if (!check.success) {
      for (const issue of check.error.issues) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: issue.message,
          path: ['pricingConfig', ...issue.path],
        });
      }
    }
  });

export const reorderShippingMethodsSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            id: z.string().uuid('Format UUID metode pengiriman tidak valid'),
            sortOrder: z.number().int().min(0, 'sortOrder minimal 0').max(9999),
          })
          .strict(),
      )
      .min(1, 'Minimal 1 metode pengiriman untuk diurutkan')
      .max(100, 'Maksimal 100 metode pengiriman per permintaan')
      .refine((items) => new Set(items.map((i) => i.id)).size === items.length, {
        message: 'ID metode pengiriman pada reorder tidak boleh duplikat',
      }),
  })
  .strict();

export type CreateShippingMethodDto = z.infer<typeof createShippingMethodSchema>;
export type UpdateShippingMethodDto = z.infer<typeof updateShippingMethodSchema>;
export type SimulateShippingPricingDto = z.infer<typeof simulateShippingPricingSchema>;
export type ReorderShippingMethodsDto = z.infer<typeof reorderShippingMethodsSchema>;
