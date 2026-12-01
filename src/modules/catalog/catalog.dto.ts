import { z } from 'zod';
import { isValidSafeImageUrl } from '../operations/operations.dto';

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_IMAGE_PATH_LENGTH = 2_900_000; // Selaras Keputusan #1 Opsi A: Base64 raster <= 2 MB (~2.8 MB teks)

const nonNegativeBigInt = z
  .union([z.bigint(), z.number().int(), z.string().regex(/^\d+$/)])
  .transform((val) => BigInt(val))
  .refine((val) => val >= 0n, { message: 'Nilai rupiah tidak boleh negatif' });

const signedBigInt = z
  .union([z.bigint(), z.number().int(), z.string().regex(/^-?\d+$/)])
  .transform((val) => BigInt(val));

export const safeImagePathSchema = z
  .string()
  .trim()
  .max(MAX_IMAGE_PATH_LENGTH, 'Ukuran data gambar melebihi batas maksimal (2 MB)')
  .refine((val) => isValidSafeImageUrl(val), {
    message:
      'URL/data gambar tidak valid. Gunakan path relatif (/...), URL https://, atau data:image/(png|jpeg|webp);base64 <= 2 MB',
  })
  .nullable()
  .optional();

export function validateOriginalPriceRule(
  price: bigint,
  originalPrice: bigint | null | undefined,
): string | null {
  if (originalPrice !== undefined && originalPrice !== null && originalPrice <= price) {
    return 'Harga coret (originalPrice) harus lebih besar dari harga jual (price)';
  }
  return null;
}

export function validateVariantEffectivePrice(
  productPrice: bigint,
  variantName: string,
  priceAdjustment: bigint,
): string | null {
  if (productPrice + priceAdjustment < 0n) {
    return `Harga efektif varian '${variantName}' (${(productPrice + priceAdjustment).toString()}) tidak boleh negatif`;
  }
  return null;
}

export const uuidParamSchema = z.object({
  id: z.string().uuid('Format UUID tidak valid'),
});

export const slugParamSchema = z.object({
  slug: z.string().min(1).max(180).regex(slugRegex, 'Format slug tidak valid'),
});

export const catalogQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).max(100).optional(),
  categoryId: z.string().uuid().optional(),
  availableOnly: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  includeInactive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export const createCategorySchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    slug: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .regex(slugRegex, 'Slug hanya boleh huruf kecil, angka, dan tanda hubung'),
    description: z.string().trim().max(1000).nullable().optional(),
    imagePath: safeImagePathSchema,
    sortOrder: z.number().int().default(0),
    isActive: z.boolean().default(true),
  })
  .strict();

export const updateCategorySchema = createCategorySchema.partial().strict();

export const createVariantSchema = z
  .object({
    clientKey: z.string().trim().min(1).max(120).optional(),
    name: z.string().trim().min(1).max(100),
    priceAdjustment: signedBigInt.default(0n),
    icon: z.string().trim().max(60).nullable().optional(),
    isAvailable: z.boolean().default(true),
  })
  .strict();

export const updateVariantSchema = createVariantSchema.omit({ clientKey: true }).partial().strict();

export const atomicVariantItemSchema = z
  .object({
    id: z.string().uuid('Format UUID varian tidak valid').optional(),
    clientKey: z.string().trim().min(1).max(120).optional(),
    name: z.string().trim().min(1).max(100),
    priceAdjustment: signedBigInt.default(0n),
    icon: z.string().trim().max(60).nullable().optional(),
    isAvailable: z.boolean().default(true),
  })
  .strict();

export const createAddonOptionSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    price: nonNegativeBigInt.default(0n),
    description: z.string().trim().max(500).nullable().optional(),
    badge: z.string().trim().max(60).nullable().optional(),
    icon: z.string().trim().max(60).nullable().optional(),
    isAvailable: z.boolean().default(true),
    sortOrder: z.number().int().default(0),
  })
  .strict();

export const updateAddonOptionSchema = createAddonOptionSchema.partial().strict();

export const atomicAddonOptionItemSchema = z
  .object({
    id: z.string().uuid('Format UUID opsi addon tidak valid').optional(),
    name: z.string().trim().min(1).max(100),
    price: nonNegativeBigInt.default(0n),
    description: z.string().trim().max(500).nullable().optional(),
    badge: z.string().trim().max(60).nullable().optional(),
    icon: z.string().trim().max(60).nullable().optional(),
    isAvailable: z.boolean().default(true),
    sortOrder: z.number().int().default(0),
  })
  .strict();

function validateAddonGroupIntegrity(
  data: {
    minSelections: number;
    maxSelections: number;
    displayType: 'tab' | 'radio' | 'checkbox';
    options?: unknown[];
  },
  ctx: z.RefinementCtx,
) {
  if (data.maxSelections < data.minSelections) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'maxSelections harus >= minSelections',
      path: ['maxSelections'],
    });
  }
  if ((data.displayType === 'radio' || data.displayType === 'tab') && data.maxSelections > 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Grup addon dengan tampilan '${data.displayType}' hanya boleh memiliki maxSelections = 1`,
      path: ['maxSelections'],
    });
  }
  if (data.options !== undefined && data.options.length < data.minSelections) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Jumlah opsi (${data.options.length}) tidak boleh kurang dari minSelections (${data.minSelections})`,
      path: ['options'],
    });
  }
}

const addonGroupBaseSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    minSelections: z.number().int().min(0).default(0),
    maxSelections: z.number().int().min(1).default(1),
    displayType: z.enum(['tab', 'radio', 'checkbox']).optional(),
    visibleVariantIds: z.array(z.string().trim().min(1)).nullable().optional(),
    sortOrder: z.number().int().default(0),
    isActive: z.boolean().default(true),
    options: z.array(createAddonOptionSchema).optional(),
  })
  .strict();

export const createAddonGroupSchema = addonGroupBaseSchema
  .transform((d) => ({
    ...d,
    displayType: d.displayType ?? (d.maxSelections > 1 ? ('checkbox' as const) : ('radio' as const)),
  }))
  .superRefine((d, ctx) => {
    validateAddonGroupIntegrity(d, ctx);
  });

export const updateAddonGroupSchema = addonGroupBaseSchema
  .omit({ options: true })
  .partial()
  .strict()
  .superRefine((d, ctx) => {
    if (d.minSelections !== undefined && d.maxSelections !== undefined && d.maxSelections < d.minSelections) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'maxSelections harus >= minSelections',
        path: ['maxSelections'],
      });
    }
    if (
      (d.displayType === 'radio' || d.displayType === 'tab') &&
      d.maxSelections !== undefined &&
      d.maxSelections > 1
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Grup addon dengan tampilan '${d.displayType}' hanya boleh memiliki maxSelections = 1`,
        path: ['maxSelections'],
      });
    }
  });

export const atomicAddonGroupItemSchema = z
  .object({
    id: z.string().uuid('Format UUID grup addon tidak valid').optional(),
    name: z.string().trim().min(1).max(100),
    minSelections: z.number().int().min(0).default(0),
    maxSelections: z.number().int().min(1).default(1),
    displayType: z.enum(['tab', 'radio', 'checkbox']).optional(),
    visibleVariantIds: z.array(z.string().trim().min(1)).nullable().optional(),
    sortOrder: z.number().int().default(0),
    isActive: z.boolean().default(true),
    options: z.array(atomicAddonOptionItemSchema).default([]),
  })
  .strict()
  .transform((d) => ({
    ...d,
    displayType: d.displayType ?? (d.maxSelections > 1 ? ('checkbox' as const) : ('radio' as const)),
  }))
  .superRefine((d, ctx) => {
    validateAddonGroupIntegrity(d, ctx);
  });

const productFieldsShape = {
  categoryId: z.string().uuid().nullable().optional(),
  poBatchId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1).max(150),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(180)
    .regex(slugRegex, 'Slug hanya boleh huruf kecil, angka, dan tanda hubung'),
  description: z.string().trim().max(2000).nullable().optional(),
  imagePath: safeImagePathSchema,
  price: nonNegativeBigInt,
  originalPrice: nonNegativeBigInt.nullable().optional(),
  badge: z.string().trim().max(60).nullable().optional(),
  tag: z.string().trim().max(60).nullable().optional(),
  prepTime: z.string().trim().max(40).nullable().optional(),
  nutritionNote: z.string().trim().max(1000).nullable().optional(),
  isAvailable: z.boolean().default(true),
  isActive: z.boolean().default(true),
  isPreorder: z.boolean().default(false),
  preorderLeadDays: z.number().int().min(1).default(1),
  preorderNote: z.string().trim().max(150).nullable().optional(),
  sortOrder: z.number().int().default(0),
};

function validateVariantsPayload(
  productPrice: bigint | undefined,
  variants: Array<{ name: string; priceAdjustment: bigint; id?: string }> | undefined,
  ctx: z.RefinementCtx,
) {
  if (!variants || variants.length === 0) return;

  const seenNames = new Set<string>();
  const seenIds = new Set<string>();

  variants.forEach((v, idx) => {
    const lowerName = v.name.trim().toLowerCase();
    if (seenNames.has(lowerName)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Nama varian duplikat dalam satu produk (case-insensitive): '${v.name}'`,
        path: ['variants', idx, 'name'],
      });
    }
    seenNames.add(lowerName);

    if (v.id) {
      if (seenIds.has(v.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `ID varian duplikat dalam payload: '${v.id}'`,
          path: ['variants', idx, 'id'],
        });
      }
      seenIds.add(v.id);
    }

    if (productPrice !== undefined) {
      const priceErr = validateVariantEffectivePrice(productPrice, v.name, v.priceAdjustment);
      if (priceErr) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: priceErr,
          path: ['variants', idx, 'priceAdjustment'],
        });
      }
    }
  });
}

export const createProductSchema = z
  .object({
    ...productFieldsShape,
    variants: z.array(createVariantSchema).optional(),
    addonGroups: z.array(createAddonGroupSchema).optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    const origErr = validateOriginalPriceRule(d.price, d.originalPrice);
    if (origErr) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: origErr,
        path: ['originalPrice'],
      });
    }
    validateVariantsPayload(d.price, d.variants, ctx);
  });

export const updateProductSchema = z
  .object(productFieldsShape)
  .partial()
  .strict()
  .superRefine((d, ctx) => {
    if (d.price !== undefined && d.originalPrice !== undefined && d.originalPrice !== null) {
      const origErr = validateOriginalPriceRule(d.price, d.originalPrice);
      if (origErr) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: origErr,
          path: ['originalPrice'],
        });
      }
    }
  });

export const atomicUpdateProductSchema = z
  .object(productFieldsShape)
  .partial()
  .extend({
    variants: z.array(atomicVariantItemSchema).optional(),
    addonGroups: z.array(atomicAddonGroupItemSchema).optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (d.price !== undefined && d.originalPrice !== undefined && d.originalPrice !== null) {
      const origErr = validateOriginalPriceRule(d.price, d.originalPrice);
      if (origErr) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: origErr,
          path: ['originalPrice'],
        });
      }
    }
    validateVariantsPayload(d.price, d.variants, ctx);
  });

export const reorderProductsSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            id: z.string().uuid('Format UUID produk tidak valid'),
            sortOrder: z.number().int().min(0, 'sortOrder minimal 0'),
          })
          .strict(),
      )
      .min(1, 'Minimal 1 produk untuk diurutkan')
      .max(500, 'Maksimal 500 produk per permintaan')
      .refine((items) => new Set(items.map((i) => i.id)).size === items.length, {
        message: 'ID produk pada reorder tidak boleh duplikat',
      }),
  })
  .strict();

export const availabilitySchema = z
  .object({
    isAvailable: z.boolean(),
  })
  .strict();

export type CatalogQueryDto = z.infer<typeof catalogQuerySchema>;
export type CreateCategoryDto = z.infer<typeof createCategorySchema>;
export type UpdateCategoryDto = z.infer<typeof updateCategorySchema>;
export type CreateProductDto = z.infer<typeof createProductSchema>;
export type UpdateProductDto = z.infer<typeof updateProductSchema>;
export type AtomicUpdateProductDto = z.infer<typeof atomicUpdateProductSchema>;
export type ReorderProductsDto = z.infer<typeof reorderProductsSchema>;
export type CreateVariantDto = z.infer<typeof createVariantSchema>;
export type UpdateVariantDto = z.infer<typeof updateVariantSchema>;
export type CreateAddonGroupDto = z.infer<typeof createAddonGroupSchema>;
export type UpdateAddonGroupDto = z.infer<typeof updateAddonGroupSchema>;
export type CreateAddonOptionDto = z.infer<typeof createAddonOptionSchema>;
export type UpdateAddonOptionDto = z.infer<typeof updateAddonOptionSchema>;
export type AvailabilityDto = z.infer<typeof availabilitySchema>;
