import { safeLocalStorageSetItem } from './operationalStorage';

export const V2_FAVORITES_STORAGE_KEY = 'sangray_v2_favorite_products';
export const V2_FAVORITES_UPDATED_EVENT = 'sangray-v2-favorites-updated';

export interface V2CatalogCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  imagePath?: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type V2OptionIcon = 'snowflake' | 'flame' | 'coffee' | 'sparkles';
export type V2AddonDisplayType = 'tab' | 'radio' | 'checkbox';

export interface V2ProductVariant {
  id: string;
  name: string;
  priceAdjustment: number;
  isAvailable: boolean;
  icon?: V2OptionIcon | null;
}

export interface V2ProductAddonOption {
  id: string;
  name: string;
  description?: string | null;
  badge?: string | null;
  icon?: V2OptionIcon | null;
  price: number;
  isAvailable: boolean;
  sortOrder: number;
}

export interface V2ProductAddonGroup {
  id: string;
  name: string;
  displayType?: V2AddonDisplayType;
  visibleVariantIds?: string[] | null;
  minSelections: number;
  maxSelections: number;
  sortOrder: number;
  isActive: boolean;
  options: V2ProductAddonOption[];
}

export interface V2CatalogProduct {
  id: string;
  categoryId: string | null;
  poBatchId?: string | null;
  name: string;
  slug: string;
  description: string;
  imagePath: string;
  price: number;
  originalPrice: number | null;
  isAvailable: boolean;
  isActive: boolean;
  isPreorder: boolean;
  preorderLeadDays: number;
  preorderNote: string | null;
  sortOrder: number;
  badge?: string | null;
  tag?: string | null;
  /** @deprecated Legacy optional fields masih dibaca oleh ProductHeroInfoSection / CheckoutCartUpsellSection */
  categorySubtitle?: string | null;
  prepTime?: string | null;
  nutritionNote?: string | null;
  /** @deprecated Legacy optional fields */
  rating?: string | null;
  /** @deprecated Legacy optional fields */
  reviewCount?: string | null;
  isBestSeller?: boolean;
  variants: V2ProductVariant[];
  addonGroups: V2ProductAddonGroup[];
  createdAt: string;
  updatedAt: string;
}

export function slugifyV2(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function createDefaultDrinkVariants(prefix: string): V2ProductVariant[] {
  return [
    { id: `${prefix}-var-iced`, name: 'Iced', priceAdjustment: 0, isAvailable: true, icon: 'snowflake' },
    { id: `${prefix}-var-hot`, name: 'Hot', priceAdjustment: 0, isAvailable: true, icon: 'flame' },
  ];
}

export function createDefaultDrinkAddonGroups(prefix: string): V2ProductAddonGroup[] {
  return [
    {
      id: `${prefix}-grp-sugar`,
      name: 'Takaran Gula Aren',
      displayType: 'radio',
      visibleVariantIds: null,
      minSelections: 1,
      maxSelections: 1,
      sortOrder: 1,
      isActive: true,
      options: [
        {
          id: `${prefix}-opt-sugar-50`,
          name: 'Less Sweet (50%)',
          description: 'Keseimbangan rasa espresso dan legit aren pas',
          badge: 'Favorit',
          price: 0,
          isAvailable: true,
          sortOrder: 1,
        },
        {
          id: `${prefix}-opt-sugar-100`,
          name: 'Normal Sweet (100%)',
          description: 'Manis karamel gula aren standar resep Sangray',
          price: 0,
          isAvailable: true,
          sortOrder: 2,
        },
        {
          id: `${prefix}-opt-sugar-25`,
          name: 'Slightly Sweet (25%)',
          description: 'Manis tipis, menonjolkan aroma biji kopi',
          price: 0,
          isAvailable: true,
          sortOrder: 3,
        },
        {
          id: `${prefix}-opt-sugar-0`,
          name: 'Tanpa Gula (0%)',
          description: 'Espresso & susu murni, tanpa pemanis',
          price: 0,
          isAvailable: true,
          sortOrder: 4,
        },
      ],
    },
    {
      id: `${prefix}-grp-ice`,
      name: 'Tingkat Es Batu',
      displayType: 'radio',
      visibleVariantIds: [`${prefix}-var-iced`],
      minSelections: 1,
      maxSelections: 1,
      sortOrder: 2,
      isActive: true,
      options: [
        {
          id: `${prefix}-opt-ice-normal`,
          name: 'Normal Ice',
          description: 'Standar dingin pas',
          price: 0,
          isAvailable: true,
          sortOrder: 1,
        },
        {
          id: `${prefix}-opt-ice-less`,
          name: 'Less Ice',
          description: 'Es batu sedikit',
          price: 0,
          isAvailable: true,
          sortOrder: 2,
        },
        {
          id: `${prefix}-opt-ice-none`,
          name: 'No Ice',
          description: 'Takaran susu segar ditambah penuh',
          price: 2000,
          isAvailable: true,
          sortOrder: 3,
        },
      ],
    },
    {
      id: `${prefix}-grp-milk`,
      name: 'Pilihan Susu',
      displayType: 'radio',
      visibleVariantIds: null,
      minSelections: 1,
      maxSelections: 1,
      sortOrder: 3,
      isActive: true,
      options: [
        {
          id: `${prefix}-opt-milk-fresh`,
          name: 'Fresh Milk',
          description: 'Susu pasteurisasi Lembang',
          price: 0,
          isAvailable: true,
          sortOrder: 1,
        },
        {
          id: `${prefix}-opt-milk-oat`,
          name: 'Oatmilk',
          description: 'Plant-based oatmilk creamy',
          badge: 'Rekomendasi',
          price: 6000,
          isAvailable: true,
          sortOrder: 2,
        },
        {
          id: `${prefix}-opt-milk-almond`,
          name: 'Almond Milk',
          description: 'Susu almond rendah kalori',
          price: 7000,
          isAvailable: true,
          sortOrder: 3,
        },
        {
          id: `${prefix}-opt-milk-lowfat`,
          name: 'Low Fat Milk',
          description: 'Susu rendah lemak ringan',
          price: 3000,
          isAvailable: true,
          sortOrder: 4,
        },
      ],
    },
    {
      id: `${prefix}-grp-topping`,
      name: 'Tambahan Topping',
      displayType: 'checkbox',
      visibleVariantIds: null,
      minSelections: 0,
      maxSelections: 3,
      sortOrder: 4,
      isActive: true,
      options: [
        {
          id: `${prefix}-opt-top-shot`,
          name: 'Extra Espresso Shot',
          description: '+1 shot Ciwidey-Gayo blend',
          badge: 'Favorit',
          price: 5000,
          isAvailable: true,
          sortOrder: 1,
        },
        {
          id: `${prefix}-opt-top-jelly`,
          name: 'Coffee Jelly Kenyal',
          description: 'Topping jelly sari kopi murni',
          price: 4000,
          isAvailable: true,
          sortOrder: 2,
        },
        {
          id: `${prefix}-opt-top-seasalt`,
          name: 'Sea Salt Cream Cloud',
          description: 'Krim lembut gurih di atas kopi',
          price: 6000,
          isAvailable: true,
          sortOrder: 3,
        },
      ],
    },
  ];
}

// ============================================================================
// Favorit Produk Lokal (Single Source of Truth: ProductDetail <-> Menu <-> Home)
// ============================================================================

function notifyV2FavoritesUpdated(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(V2_FAVORITES_UPDATED_EVENT));
  } catch {
    // Abaikan bila environment tidak mendukung CustomEvent
  }
}

export function loadV2FavoriteProductSlugs(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(V2_FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const unique = new Set<string>();
    for (const item of parsed) {
      if (typeof item === 'string' && item.trim()) {
        unique.add(item.trim());
      }
    }
    return Array.from(unique);
  } catch {
    return [];
  }
}

export function saveV2FavoriteProductSlugs(slugs: string[]): boolean {
  if (typeof window === 'undefined') return true;
  const cleaned = Array.from(
    new Set(slugs.map((s) => (typeof s === 'string' ? s.trim() : '')).filter(Boolean)),
  );
  const res = safeLocalStorageSetItem(V2_FAVORITES_STORAGE_KEY, JSON.stringify(cleaned));
  if (res.ok) {
    notifyV2FavoritesUpdated();
  }
  return res.ok;
}

export function isV2ProductFavorite(slug: string): boolean {
  const trimmed = slug.trim();
  if (!trimmed) return false;
  return loadV2FavoriteProductSlugs().includes(trimmed);
}

export function toggleV2ProductFavorite(slug: string): {
  isFavorite: boolean;
  slugs: string[];
  ok: boolean;
} {
  const trimmed = slug.trim();
  const current = loadV2FavoriteProductSlugs();
  if (!trimmed) {
    return { isFavorite: false, slugs: current, ok: false };
  }

  const exists = current.includes(trimmed);
  const next = exists ? current.filter((item) => item !== trimmed) : [...current, trimmed];
  const ok = saveV2FavoriteProductSlugs(next);
  return {
    isFavorite: ok ? !exists : exists,
    slugs: ok ? next : current,
    ok,
  };
}
