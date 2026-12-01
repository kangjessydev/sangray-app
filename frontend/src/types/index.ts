export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  imagePath?: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface ProductVariant {
  id: string;
  productId: string;
  name: string;
  priceAdjustment: string; // BigInt serialized as string
  isAvailable: boolean;
}

export interface ProductAddonOption {
  id: string;
  groupId: string;
  name: string;
  price: string;
  isAvailable: boolean;
  sortOrder: number;
}

export interface ProductAddonGroup {
  id: string;
  productId: string;
  name: string;
  minSelections: number;
  maxSelections: number;
  sortOrder: number;
  isActive: boolean;
  options: ProductAddonOption[];
}

export interface Product {
  id: string;
  categoryId: string | null;
  name: string;
  slug: string;
  description?: string | null;
  imagePath?: string | null;
  price: string; // BigInt string
  originalPrice?: string | null;
  isAvailable: boolean;
  isActive: boolean;
  isPreorder?: boolean;
  preorderLeadDays?: number;
  preorderNote?: string | null;
  poBatchId?: string | null;
  sortOrder: number;
  variants: ProductVariant[];
  addonGroups: ProductAddonGroup[];
}

export interface PoBatch {
  id: string;
  name: string;
  description?: string | null;
  orderOpensAt: string;
  orderClosesAt: string;
  deliveryDate: string;
  deliveryNotes?: string | null;
  maxQuota?: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Promotion {
  id: string;
  name: string;
  code: string;
  discountType: 'fixed' | 'percentage' | 'free_delivery';
  discountValue: string;
  minimumSubtotal: string;
  maximumDiscount?: string | null;
  maximumDeliverySubsidy?: string | null;
  deliveryScope?: string | null;
  poBatchId?: string | null;
  applicableCourier?: 'all' | 'cafe_courier' | 'gosend_estimate';
  isAutoApply?: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OperationsStatus {
  isOpen: boolean;
  message: string;
  timezone: string;
  currentLocalTime: string;
  todaySchedule?: {
    type: 'regular' | 'exception';
    dayOfWeek: number;
    isClosed: boolean;
    openTime: string | null;
    closeTime: string | null;
    closesNextDay: boolean;
    reason?: string | null;
  };
}

export interface CartItem {
  cartItemId: string; // unique key in client
  productId: string; // UUID asli PostgreSQL
  productSlug?: string; // slug untuk navigasi ke /menu/:slug saat edit item
  productName: string;
  basePrice: bigint;
  variantId?: string;
  variantName?: string;
  variantAdjustment: bigint;
  selectedAddons: Array<{
    optionId: string;
    groupName?: string;
    name: string;
    price: bigint;
  }>;
  unitPrice: bigint;
  quantity: number;
  note?: string;
  isPreorder?: boolean;
  preorderLeadDays?: number;
  preorderNote?: string | null;
  poBatchId?: string | null;
}

export interface PromotionItem {
  id: string;
  name: string;
  code: string;
  discountType: 'fixed' | 'percentage' | 'free_delivery';
  discountValue: string;
  minimumSubtotal: string;
  maximumDiscount?: string | null;
  maximumDeliverySubsidy?: string | null;
  isActive: boolean;
}

export interface Banner {
  id: string;
  title: string;
  slug: string;
  subtitle: string | null;
  content: string | null;
  imageUrl: string;
  ctaText: string;
  sortOrder: number;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  productIds?: string[];
  promotionIds?: string[];
  products?: Product[];
  promotions?: PromotionItem[];
}
