import { ApiError, request } from '@/api/client';
import {
  safeLocalStorageSetItem,
  type SafeStorageWriteResult,
} from '@/utils/operationalStorage';

export const V2_PROMOS_STORAGE_KEY = 'sangray_v2_promos';
export const V2_HOME_BANNERS_STORAGE_KEY = 'sangray_v2_home_banners';
export const V2_SELECTED_VOUCHER_STORAGE_KEY = 'sangray_v2_selected_voucher_code';
export const V2_PROMOS_UPDATED_EVENT = 'sangray-v2-promos-updated';
export const USE_LOCAL_DEFAULT_PROMO_SEEDS = false;

export type V2PromoType = 'voucher' | 'payment_method' | 'delivery' | 'exit_intent';
export type V2DiscountType = 'fixed' | 'percentage';
export type V2TargetPaymentMethod = string;
export type V2TargetDeliveryType = string;
export type V2HomeBannerTheme = 'forest' | 'espresso' | 'sage';

export interface V2PromoRule {
  id: string;
  code: string;
  title: string;
  description: string;
  promoType: V2PromoType;
  discountType: V2DiscountType;
  backendDiscountType?: 'percentage' | 'fixed' | 'free_delivery';
  discountValue: number;
  maxDiscountAmount: number | null;
  minSubtotal: number;
  isStackable: boolean;
  targetPaymentMethod: V2TargetPaymentMethod | null;
  targetDeliveryType: V2TargetDeliveryType | null;
  countdownSeconds: number;
  isActive: boolean;
  createdAt: string;
  validUntil?: string | null;
  terms?: string;
  howToUse?: string;
}

export type V2PromoInput = Omit<V2PromoRule, 'id' | 'createdAt'> & {
  id?: string;
  createdAt?: string;
  sendNotification?: boolean;
};

export interface V2HomeBanner {
  id: string;
  slug: string;
  badge: string;
  title: string;
  subtitle: string;
  content?: string | null;
  imageUrl?: string | null;
  ctaText: string;
  targetPath: string;
  theme: V2HomeBannerTheme;
  isActive: boolean;
  sortOrder: number;
  promoCode?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  productIds?: string[];
  promotionIds?: string[];
}

export type V2HomeBannerInput = Omit<V2HomeBanner, 'id'> & {
  id?: string;
  sendNotification?: boolean;
};

export interface V2StorageMutationResult<T> extends SafeStorageWriteResult {
  data: T;
}

export interface EvaluateCheckoutPromosInput {
  subtotal: number | bigint | string;
  deliveryFee: number | bigint | string;
  orderType: 'delivery' | 'pickup';
  deliveryType: string;
  paymentMethodCode: string;
  voucherCode?: string | null;
  exitIntentClaimed?: boolean;
  poBatchId?: string | null;
  promos?: V2PromoRule[];
  now?: Date;
}

export interface AppliedPromoSummary {
  id: string;
  code: string;
  title: string;
  promoType: V2PromoType;
  discountAmount: number;
  isStackable: boolean;
}

export interface EvaluateCheckoutPromosResult {
  voucherDiscount: number;
  paymentMethodDiscount: number;
  deliveryDiscount: number;
  exitIntentDiscount: number;
  productDiscountTotal: number;
  totalDiscount: number;
  appliedPromos: AppliedPromoSummary[];
  appliedVoucher: V2PromoRule | null;
  voucherError: string | null;
}

export interface SimulatePromoMarginInput {
  promo: V2PromoRule;
  allPromos: V2PromoRule[];
  sampleSubtotal: number;
  sampleDeliveryFee: number;
  marginPercent: number;
  now?: Date;
}

export type PromoMarginStatus = 'aman' | 'tipis' | 'nombok';

export interface SimulatePromoMarginResult {
  grossProfit: number;
  promoOwnDiscount: number;
  stackedPartnerDiscount: number;
  worstCaseDiscount: number;
  netProfit: number;
  status: PromoMarginStatus;
  stackedPromoCodes: string[];
}

export const DEFAULT_V2_PROMOS: V2PromoRule[] = [
  {
    id: 'promo-seed-soreang5',
    code: 'SOREANG5',
    title: 'Diskon Warga Soreang Rp 5rb',
    description: 'Potongan langsung Rp 5.000 tanpa minimal belanja. Bisa digabung dengan promo otomatis.',
    promoType: 'voucher',
    discountType: 'fixed',
    discountValue: 5000,
    maxDiscountAmount: null,
    minSubtotal: 0,
    isStackable: true,
    targetPaymentMethod: null,
    targetDeliveryType: null,
    countdownSeconds: 300,
    isActive: true,
    createdAt: '2026-11-01T08:00:00.000Z',
    validUntil: null,
    terms: 'Berlaku untuk seluruh menu minuman dan makanan reguler Sangray Coffee.',
    howToUse: 'Pilih voucher ini di halaman Promo atau ketik kode SOREANG5 saat checkout.',
  },
  {
    id: 'promo-seed-ngopihemat',
    code: 'NGOPIHEMAT',
    title: 'Ngopi Hemat Rp 10rb',
    description: 'Potongan Rp 10.000 untuk minimal belanja Rp 50.000 (eksklusif, tidak dapat digabung).',
    promoType: 'voucher',
    discountType: 'fixed',
    discountValue: 10000,
    maxDiscountAmount: null,
    minSubtotal: 50000,
    isStackable: false,
    targetPaymentMethod: null,
    targetDeliveryType: null,
    countdownSeconds: 300,
    isActive: true,
    createdAt: '2026-11-01T08:05:00.000Z',
    validUntil: '2026-12-31',
    terms: 'Berlaku untuk pesanan antar maupun ambil sendiri. Tidak dapat digabung dengan promo lain.',
    howToUse: 'Tambahkan menu hingga minimal Rp 50.000, lalu pakai kode NGOPIHEMAT di halaman Checkout.',
  },
  {
    id: 'promo-seed-qris2rb',
    code: 'QRIS2RB',
    title: 'Otomatis Hemat QRIS Rp 2rb',
    description: 'Diskon otomatis Rp 2.000 saat bayar dengan GoPay / QRIS minimal belanja Rp 25.000.',
    promoType: 'payment_method',
    discountType: 'fixed',
    discountValue: 2000,
    maxDiscountAmount: null,
    minSubtotal: 25000,
    isStackable: true,
    targetPaymentMethod: 'gopay_qris',
    targetDeliveryType: null,
    countdownSeconds: 300,
    isActive: true,
    createdAt: '2026-11-01T08:10:00.000Z',
    validUntil: null,
    terms: 'Potongan diterapkan otomatis tanpa perlu memasukkan kode saat memilih pembayaran QRIS.',
    howToUse: 'Pilih metode pembayaran GoPay / QRIS di halaman Checkout dengan belanja minimal Rp 25.000.',
  },
  {
    id: 'promo-seed-ongkir5rb',
    code: 'ONGKIR5RB',
    title: 'Subsidi Ongkir Rp 5rb',
    description: 'Potongan ongkos kirim hingga Rp 5.000 untuk minimal belanja Rp 40.000.',
    promoType: 'delivery',
    discountType: 'fixed',
    discountValue: 5000,
    maxDiscountAmount: null,
    minSubtotal: 40000,
    isStackable: true,
    targetPaymentMethod: null,
    targetDeliveryType: null,
    countdownSeconds: 300,
    isActive: true,
    createdAt: '2026-11-01T08:15:00.000Z',
    validUntil: '2026-12-31',
    terms: 'Berlaku untuk pesanan antar (Kurir Kafe maupun Estimasi GoSend). Maksimal potongan sebesar ongkir.',
    howToUse: 'Pilih layanan Antar di Checkout dengan subtotal minimal Rp 40.000; potongan ongkir aktif otomatis.',
  },
  {
    id: 'promo-seed-jadibeli3rb',
    code: 'JADIBELI3RB',
    title: 'Jangan Pergi! Ekstra Rp 3rb',
    description: 'Promo penyelamat checkout Rp 3.000 berlaku 5 menit untuk minimal belanja Rp 20.000.',
    promoType: 'exit_intent',
    discountType: 'fixed',
    discountValue: 3000,
    maxDiscountAmount: null,
    minSubtotal: 20000,
    isStackable: true,
    targetPaymentMethod: null,
    targetDeliveryType: null,
    countdownSeconds: 300,
    isActive: true,
    createdAt: '2026-11-01T08:20:00.000Z',
    validUntil: null,
    terms: 'Hanya dapat diklaim saat penawaran khusus muncul di halaman Checkout (maksimal 1x per sesi).',
    howToUse: 'Klik tombol Klaim Diskon sebelum waktu hitung mundur berakhir untuk langsung memotong total belanja.',
  },
];

export const DEFAULT_V2_HOME_BANNERS: V2HomeBanner[] = [
  {
    id: 'banner-seed-promo-spesial',
    slug: 'ngopi-pagi-lebih-hemat',
    badge: 'Promo Hari Ini',
    title: 'Ngopi Pagi Lebih Hemat',
    subtitle: 'Cek voucher diskon produk & gratis ongkir.',
    ctaText: 'Lihat Promo',
    targetPath: '/promo',
    theme: 'forest',
    isActive: true,
    sortOrder: 1,
    promoCode: 'SOREANG5',
  },
  {
    id: 'banner-seed-signature-menu',
    slug: 'racikan-khas-soreang',
    badge: 'Signature Sangray',
    title: 'Racikan Khas Soreang',
    subtitle: 'Espresso, Aren Latte, hingga manual brew segar.',
    ctaText: 'Jelajahi Menu',
    targetPath: '/menu',
    theme: 'espresso',
    isActive: true,
    sortOrder: 2,
    promoCode: null,
  },
  {
    id: 'banner-seed-preorder-jadwal',
    slug: 'jadwalkan-pesananmu',
    badge: 'Tanpa Antre',
    title: 'Jadwalkan Pesananmu',
    subtitle: 'Pesan lebih awal untuk jam santai atau acara.',
    ctaText: 'Atur Jadwal',
    targetPath: '/menu',
    theme: 'sage',
    isActive: true,
    sortOrder: 3,
    promoCode: null,
  },
];

export function notifyV2PromosUpdated(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(V2_PROMOS_UPDATED_EVENT));
  } catch {
    // Abaikan jika environment tidak mendukung CustomEvent
  }
}

export function getLocalIsoDateString(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(now);
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.year ?? '1970'}-${map.month ?? '01'}-${map.day ?? '01'}`;
}

export function normalizeValidUntil(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  return trimmed;
}

export function isPromoExpired(
  promo: Pick<V2PromoRule, 'validUntil'>,
  now: Date = new Date(),
): boolean {
  const validUntil = normalizeValidUntil(promo.validUntil);
  if (!validUntil) return false;
  return validUntil < getLocalIsoDateString(now);
}

export function isPromoCurrentlyUsable(
  promo: Pick<V2PromoRule, 'isActive' | 'validUntil'>,
  now: Date = new Date(),
): boolean {
  return Boolean(promo.isActive) && !isPromoExpired(promo, now);
}

export function slugifyBannerText(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function cloneDefaultPromos(): V2PromoRule[] {
  return DEFAULT_V2_PROMOS.map((item) => ({ ...item }));
}

function cloneDefaultHomeBanners(): V2HomeBanner[] {
  return DEFAULT_V2_HOME_BANNERS.map((item) => ({ ...item }));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizePromoType(value: unknown): V2PromoType {
  if (
    value === 'voucher' ||
    value === 'payment_method' ||
    value === 'delivery' ||
    value === 'exit_intent'
  ) {
    return value;
  }
  return 'voucher';
}

function normalizeDiscountType(value: unknown): V2DiscountType {
  return value === 'percentage' ? 'percentage' : 'fixed';
}

function normalizeTargetPaymentMethod(value: unknown): V2TargetPaymentMethod | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim().toLowerCase();
  if (!clean || clean === 'all') return null;
  return /^[a-z0-9_]{2,40}$/.test(clean) ? clean : null;
}

function normalizeTargetDeliveryType(value: unknown): V2TargetDeliveryType | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim().toLowerCase();
  if (!clean || clean === 'all') return null;
  return /^[a-z0-9_]{2,40}$/.test(clean) ? clean : null;
}

function normalizeBannerTheme(value: unknown): V2HomeBannerTheme {
  if (value === 'forest' || value === 'espresso' || value === 'sage') {
    return value;
  }
  return 'forest';
}

function normalizeBannerTargetPath(value: unknown): string {
  if (typeof value !== 'string') return '/promo';
  const trimmed = value.trim();
  if (!trimmed) return '/promo';
  if (trimmed.startsWith('/v2/')) {
    return trimmed.slice(3) || '/promo';
  }
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function normalizeNumber(value: unknown, fallback: number, min = 0): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.round(num));
}

function normalizePromoRule(raw: unknown, index = 0): V2PromoRule | null {
  if (!isRecord(raw)) return null;

  const codeRaw = typeof raw.code === 'string' ? raw.code.trim().toUpperCase() : '';
  const titleRaw = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!codeRaw || !titleRaw) return null;

  const promoType = normalizePromoType(raw.promoType);
  const discountType = normalizeDiscountType(raw.discountType);
  const discountValue =
    discountType === 'percentage'
      ? Math.min(100, normalizeNumber(raw.discountValue, 10, 1))
      : normalizeNumber(raw.discountValue, 0, 0);

  const maxDiscountAmount =
    raw.maxDiscountAmount === null || raw.maxDiscountAmount === undefined || raw.maxDiscountAmount === ''
      ? null
      : normalizeNumber(raw.maxDiscountAmount, 0, 0);

  const terms = typeof raw.terms === 'string' ? raw.terms.trim() : '';
  const howToUse = typeof raw.howToUse === 'string' ? raw.howToUse.trim() : '';

  return {
    id:
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim()
        : `promo-${Date.now()}-${index}`,
    code: codeRaw,
    title: titleRaw,
    description: typeof raw.description === 'string' ? raw.description.trim() : '',
    promoType,
    discountType,
    ...(raw.backendDiscountType === 'free_delivery' ? { backendDiscountType: 'free_delivery' as const } : {}),
    discountValue,
    maxDiscountAmount,
    minSubtotal: normalizeNumber(raw.minSubtotal, 0, 0),
    isStackable: typeof raw.isStackable === 'boolean' ? raw.isStackable : true,
    targetPaymentMethod:
      promoType === 'payment_method' ? normalizeTargetPaymentMethod(raw.targetPaymentMethod) : null,
    targetDeliveryType:
      promoType === 'delivery' ? normalizeTargetDeliveryType(raw.targetDeliveryType) : null,
    countdownSeconds: normalizeNumber(raw.countdownSeconds, 300, 30),
    isActive: typeof raw.isActive === 'boolean' ? raw.isActive : true,
    createdAt:
      typeof raw.createdAt === 'string' && raw.createdAt.trim()
        ? raw.createdAt
        : new Date().toISOString(),
    validUntil: normalizeValidUntil(raw.validUntil),
    terms,
    howToUse,
  };
}

function normalizeStringIdList(rawIds: unknown, fallbackItems?: unknown): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  if (Array.isArray(rawIds)) {
    for (const item of rawIds) {
      if (typeof item === 'string') {
        const trimmed = item.trim();
        if (trimmed && !seen.has(trimmed)) {
          seen.add(trimmed);
          result.push(trimmed);
        }
      }
    }
    return result;
  }

  if (Array.isArray(fallbackItems)) {
    for (const item of fallbackItems) {
      if (isRecord(item) && typeof item.id === 'string') {
        const trimmed = item.id.trim();
        if (trimmed && !seen.has(trimmed)) {
          seen.add(trimmed);
          result.push(trimmed);
        }
      }
    }
  }

  return result;
}

function normalizeIsoDateString(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function normalizeHomeBanner(raw: unknown, index = 0): V2HomeBanner | null {
  if (!isRecord(raw)) return null;

  const titleRaw = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!titleRaw) return null;

  const rawSlug = typeof raw.slug === 'string' ? slugifyBannerText(raw.slug) : '';
  const fallbackSlug = slugifyBannerText(titleRaw) || `banner-${index + 1}`;
  const promoCodeRaw = typeof raw.promoCode === 'string' ? raw.promoCode.trim().toUpperCase() : '';
  const contentRaw = typeof raw.content === 'string' ? raw.content.trim() : '';
  const imageUrlRaw = typeof raw.imageUrl === 'string' ? raw.imageUrl.trim() : '';

  return {
    id:
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim()
        : `banner-${Date.now()}-${index}`,
    slug: rawSlug || fallbackSlug,
    badge: typeof raw.badge === 'string' && raw.badge.trim() ? raw.badge.trim() : 'Promo Sangray',
    title: titleRaw,
    subtitle: typeof raw.subtitle === 'string' ? raw.subtitle.trim() : '',
    content: contentRaw || null,
    imageUrl: imageUrlRaw || null,
    ctaText:
      typeof raw.ctaText === 'string' && raw.ctaText.trim()
        ? raw.ctaText.trim()
        : 'Lihat Selengkapnya',
    targetPath: normalizeBannerTargetPath(raw.targetPath),
    theme: normalizeBannerTheme(raw.theme),
    isActive: typeof raw.isActive === 'boolean' ? raw.isActive : true,
    sortOrder: normalizeNumber(raw.sortOrder, index + 1, 1),
    promoCode: promoCodeRaw || null,
    startsAt: normalizeIsoDateString(raw.startsAt),
    endsAt: normalizeIsoDateString(raw.endsAt),
    productIds: normalizeStringIdList(raw.productIds, raw.products),
    promotionIds: normalizeStringIdList(raw.promotionIds, raw.promotions),
  };
}

function sortHomeBanners(banners: V2HomeBanner[]): V2HomeBanner[] {
  return [...banners].sort((a, b) => a.sortOrder - b.sortOrder);
}

function formatRupiahSimple(amount: number): string {
  return `Rp ${Math.max(0, Math.round(amount)).toLocaleString('id-ID')}`;
}

function computeRawDiscount(promo: V2PromoRule, baseAmount: number): number {
  const safeBase = Math.max(0, Math.round(baseAmount));
  if (safeBase <= 0) return 0;

  if (promo.discountType === 'fixed') {
    return Math.max(0, Math.round(promo.discountValue));
  }

  const pct = Math.min(100, Math.max(0, promo.discountValue));
  const raw = Math.round((safeBase * pct) / 100);
  if (promo.maxDiscountAmount !== null && promo.maxDiscountAmount > 0) {
    return Math.min(raw, Math.round(promo.maxDiscountAmount));
  }
  return raw;
}

// ============================================================================
// 1. CRUD Promo Rules (V2PromoRule)
// ============================================================================

export function loadV2Promos(): V2PromoRule[] {
  if (typeof window === 'undefined') {
    return USE_LOCAL_DEFAULT_PROMO_SEEDS ? cloneDefaultPromos() : [];
  }

  try {
    const raw = window.localStorage.getItem(V2_PROMOS_STORAGE_KEY);
    if (raw === null || raw.trim() === '') {
      if (!USE_LOCAL_DEFAULT_PROMO_SEEDS) {
        return [];
      }
      const defaults = cloneDefaultPromos();
      safeLocalStorageSetItem(V2_PROMOS_STORAGE_KEY, JSON.stringify(defaults));
      return defaults;
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return USE_LOCAL_DEFAULT_PROMO_SEEDS ? cloneDefaultPromos() : [];
    }

    return parsed
      .map((item, idx) => normalizePromoRule(item, idx))
      .filter((item): item is V2PromoRule => item !== null);
  } catch {
    return USE_LOCAL_DEFAULT_PROMO_SEEDS ? cloneDefaultPromos() : [];
  }
}

export function saveV2Promos(promos: V2PromoRule[]): V2StorageMutationResult<V2PromoRule[]> {
  const normalized = promos
    .map((item, idx) => normalizePromoRule(item, idx))
    .filter((item): item is V2PromoRule => item !== null);

  if (typeof window === 'undefined') {
    return { ok: true, isQuotaExceeded: false, data: normalized };
  }

  const writeResult = safeLocalStorageSetItem(V2_PROMOS_STORAGE_KEY, JSON.stringify(normalized));
  if (writeResult.ok) {
    notifyV2PromosUpdated();
  }

  return {
    ...writeResult,
    data: writeResult.ok ? normalized : loadV2Promos(),
  };
}

export function upsertV2Promo(promoInput: V2PromoInput): V2StorageMutationResult<V2PromoRule[]> {
  const current = loadV2Promos();
  const normalizedCode = promoInput.code.trim().toUpperCase();
  const existingIndex = promoInput.id
    ? current.findIndex((item) => item.id === promoInput.id)
    : -1;

  const candidate = normalizePromoRule({
    ...promoInput,
    code: normalizedCode,
    id:
      promoInput.id && promoInput.id.trim()
        ? promoInput.id.trim()
        : `promo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt:
      existingIndex >= 0
        ? current[existingIndex].createdAt
        : promoInput.createdAt || new Date().toISOString(),
  });

  if (!candidate) {
    return { ok: false, isQuotaExceeded: false, data: current };
  }

  const next = [...current];
  if (existingIndex >= 0) {
    next[existingIndex] = candidate;
  } else {
    next.unshift(candidate);
  }

  return saveV2Promos(next);
}

export function deleteV2Promo(id: string): V2StorageMutationResult<V2PromoRule[]> {
  const current = loadV2Promos();
  const next = current.filter((item) => item.id !== id);
  return saveV2Promos(next);
}

export function toggleV2PromoActive(id: string): V2StorageMutationResult<V2PromoRule[]> {
  const current = loadV2Promos();
  const next = current.map((item) =>
    item.id === id ? { ...item, isActive: !item.isActive } : item,
  );
  return saveV2Promos(next);
}

// ============================================================================
// 2. Selected Checkout Voucher Bridge (Promo/Beranda -> Checkout)
// ============================================================================

export function saveSelectedCheckoutVoucherCode(code: string | null): SafeStorageWriteResult {
  if (typeof window === 'undefined') {
    return { ok: true, isQuotaExceeded: false };
  }

  const normalized = typeof code === 'string' ? code.trim().toUpperCase() : '';
  if (!normalized) {
    try {
      window.localStorage.removeItem(V2_SELECTED_VOUCHER_STORAGE_KEY);
      notifyV2PromosUpdated();
      return { ok: true, isQuotaExceeded: false };
    } catch (err: unknown) {
      return { ok: false, isQuotaExceeded: false, error: err };
    }
  }

  const writeResult = safeLocalStorageSetItem(V2_SELECTED_VOUCHER_STORAGE_KEY, normalized);
  if (writeResult.ok) {
    notifyV2PromosUpdated();
  }
  return writeResult;
}

export function getSelectedCheckoutVoucherCode(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(V2_SELECTED_VOUCHER_STORAGE_KEY);
    if (!raw) return null;
    const normalized = raw.trim().toUpperCase();
    return normalized || null;
  } catch {
    return null;
  }
}

// ============================================================================
// 3. CRUD Banner Beranda (V2HomeBanner)
// ============================================================================

export function loadV2HomeBanners(): V2HomeBanner[] {
  if (typeof window === 'undefined') {
    return USE_LOCAL_DEFAULT_PROMO_SEEDS ? sortHomeBanners(cloneDefaultHomeBanners()) : [];
  }

  try {
    const raw = window.localStorage.getItem(V2_HOME_BANNERS_STORAGE_KEY);
    if (raw === null || raw.trim() === '') {
      if (!USE_LOCAL_DEFAULT_PROMO_SEEDS) {
        return [];
      }
      const defaults = sortHomeBanners(cloneDefaultHomeBanners());
      safeLocalStorageSetItem(V2_HOME_BANNERS_STORAGE_KEY, JSON.stringify(defaults));
      return defaults;
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return USE_LOCAL_DEFAULT_PROMO_SEEDS ? sortHomeBanners(cloneDefaultHomeBanners()) : [];
    }

    const normalized = parsed
      .map((item, idx) => normalizeHomeBanner(item, idx))
      .filter((item): item is V2HomeBanner => item !== null);
    return sortHomeBanners(normalized);
  } catch {
    return USE_LOCAL_DEFAULT_PROMO_SEEDS ? sortHomeBanners(cloneDefaultHomeBanners()) : [];
  }
}

export function saveV2HomeBanners(
  banners: V2HomeBanner[],
): V2StorageMutationResult<V2HomeBanner[]> {
  const normalized = sortHomeBanners(
    banners
      .map((item, idx) => normalizeHomeBanner(item, idx))
      .filter((item): item is V2HomeBanner => item !== null),
  );

  if (typeof window === 'undefined') {
    return { ok: true, isQuotaExceeded: false, data: normalized };
  }

  const writeResult = safeLocalStorageSetItem(
    V2_HOME_BANNERS_STORAGE_KEY,
    JSON.stringify(normalized),
  );
  if (writeResult.ok) {
    notifyV2PromosUpdated();
  }

  return {
    ...writeResult,
    data: writeResult.ok ? normalized : loadV2HomeBanners(),
  };
}

export function getActiveV2HomeBanners(): V2HomeBanner[] {
  return loadV2HomeBanners().filter((banner) => banner.isActive);
}

export function findV2HomeBannerBySlug(slug: string): V2HomeBanner | null {
  const target = slugifyBannerText(slug);
  if (!target) return null;
  return loadV2HomeBanners().find((banner) => banner.slug.toLowerCase() === target) ?? null;
}

export function upsertV2HomeBanner(
  bannerInput: V2HomeBannerInput,
): V2StorageMutationResult<V2HomeBanner[]> {
  const current = loadV2HomeBanners();
  const existingIndex = bannerInput.id
    ? current.findIndex((item) => item.id === bannerInput.id)
    : -1;

  const candidate = normalizeHomeBanner(
    {
      ...bannerInput,
      id:
        bannerInput.id && bannerInput.id.trim()
          ? bannerInput.id.trim()
          : `banner-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    },
    current.length,
  );

  if (!candidate) {
    return { ok: false, isQuotaExceeded: false, data: current };
  }

  const next = [...current];
  if (existingIndex >= 0) {
    next[existingIndex] = candidate;
  } else {
    next.push(candidate);
  }

  return saveV2HomeBanners(next);
}

export function deleteV2HomeBanner(id: string): V2StorageMutationResult<V2HomeBanner[]> {
  const current = loadV2HomeBanners();
  const next = current.filter((item) => item.id !== id);
  return saveV2HomeBanners(next);
}

export function toggleV2HomeBannerActive(id: string): V2StorageMutationResult<V2HomeBanner[]> {
  const current = loadV2HomeBanners();
  const next = current.map((item) =>
    item.id === id ? { ...item, isActive: !item.isActive } : item,
  );
  return saveV2HomeBanners(next);
}

// ============================================================================
// 4. Evaluasi Promo Checkout & Simulasi Margin
// ============================================================================

function pickBestPromoForBase(
  candidates: V2PromoRule[],
  baseAmount: number,
): { promo: V2PromoRule; amount: number } | null {
  let best: { promo: V2PromoRule; amount: number } | null = null;
  for (const promo of candidates) {
    const amount = Math.min(baseAmount, computeRawDiscount(promo, baseAmount));
    if (amount <= 0) continue;
    if (!best || amount > best.amount) {
      best = { promo, amount };
    }
  }
  return best;
}

function toNonNegativeNumeric(value: number | bigint | string): number {
  if (typeof value === 'bigint') {
    return value <= 0n ? 0 : Number(value);
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num);
}

function toNonNegativeBigIntString(value: number | bigint | string): string {
  if (typeof value === 'bigint') {
    return (value < 0n ? 0n : value).toString();
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) return trimmed;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed > 0 ? BigInt(Math.round(parsed)).toString() : '0';
  }
  if (!Number.isFinite(value) || value <= 0) return '0';
  return BigInt(Math.round(value)).toString();
}

export function evaluateCheckoutPromos(
  input: EvaluateCheckoutPromosInput,
): EvaluateCheckoutPromosResult {
  const now = input.now ?? new Date();
  const subtotal = toNonNegativeNumeric(input.subtotal);
  const deliveryFee =
    input.orderType === 'delivery' ? toNonNegativeNumeric(input.deliveryFee) : 0;
  const sourcePromos = input.promos ?? loadV2Promos();
  const allPromos = sourcePromos.filter((p) => isPromoCurrentlyUsable(p, now));

  let voucherError: string | null = null;
  let eligibleVoucher: V2PromoRule | null = null;
  let rawVoucherAmount = 0;

  const trimmedCode = (input.voucherCode ?? '').trim().toUpperCase();
  if (trimmedCode) {
    const matchedRaw = sourcePromos.find(
      (p) => p.promoType === 'voucher' && p.code.toUpperCase() === trimmedCode,
    );

    if (!matchedRaw || !matchedRaw.isActive) {
      voucherError = 'Kode promo tidak ditemukan atau sedang nonaktif.';
    } else if (isPromoExpired(matchedRaw, now)) {
      voucherError = `Kode promo ${matchedRaw.code} sudah berakhir masa berlakunya.`;
    } else if (subtotal < matchedRaw.minSubtotal) {
      voucherError = `Minimal belanja ${formatRupiahSimple(matchedRaw.minSubtotal)} untuk kode ${matchedRaw.code}.`;
    } else {
      eligibleVoucher = matchedRaw;
      rawVoucherAmount = Math.min(subtotal, computeRawDiscount(matchedRaw, subtotal));
    }
  }

  const eligiblePaymentPromos = allPromos.filter(
    (p) =>
      p.promoType === 'payment_method' &&
      p.targetPaymentMethod === input.paymentMethodCode &&
      subtotal >= p.minSubtotal,
  );

  const eligibleDeliveryPromos =
    input.orderType === 'delivery' && deliveryFee > 0
      ? allPromos.filter(
          (p) =>
            p.promoType === 'delivery' &&
            (p.targetDeliveryType === null || p.targetDeliveryType === input.deliveryType) &&
            subtotal >= p.minSubtotal,
        )
      : [];

  const eligibleExitPromos = input.exitIntentClaimed
    ? allPromos.filter(
        (p) =>
          p.promoType === 'exit_intent' &&
          (!p.targetPaymentMethod || p.targetPaymentMethod === input.paymentMethodCode) &&
          (p.targetDeliveryType === null ||
            (input.orderType === 'delivery' && p.targetDeliveryType === input.deliveryType)) &&
          subtotal >= p.minSubtotal,
      )
    : [];

  let chosenPayment: { promo: V2PromoRule; amount: number } | null = null;
  let chosenDelivery: { promo: V2PromoRule; amount: number } | null = null;
  let chosenExitIntent: { promo: V2PromoRule; amount: number } | null = null;

  if (eligibleVoucher) {
    if (eligibleVoucher.isStackable) {
      chosenPayment = pickBestPromoForBase(
        eligiblePaymentPromos.filter((p) => p.isStackable),
        subtotal,
      );
      chosenDelivery = pickBestPromoForBase(
        eligibleDeliveryPromos.filter((p) => p.isStackable),
        deliveryFee,
      );
      chosenExitIntent = pickBestPromoForBase(
        eligibleExitPromos.filter((p) => p.isStackable),
        subtotal,
      );
    } else {
      // Non-stackable voucher excludes all other promos (including exit_intent) — sinkron promotions.helper.ts
      chosenPayment = null;
      chosenDelivery = null;
      chosenExitIntent = null;
    }
  } else {
    // No voucher: bandingkan total kombinasi stackable vs promo eksklusif (isStackable: false) terbaik
    const stackablePayment = pickBestPromoForBase(
      eligiblePaymentPromos.filter((p) => p.isStackable),
      subtotal,
    );
    const stackableDelivery = pickBestPromoForBase(
      eligibleDeliveryPromos.filter((p) => p.isStackable),
      deliveryFee,
    );
    const stackableExit = pickBestPromoForBase(
      eligibleExitPromos.filter((p) => p.isStackable),
      subtotal,
    );
    const stackableProductTotal = Math.min(
      subtotal,
      (stackablePayment?.amount ?? 0) + (stackableExit?.amount ?? 0),
    );
    const stackableTotal = stackableProductTotal + (stackableDelivery?.amount ?? 0);

    const bestExclusivePayment = pickBestPromoForBase(
      eligiblePaymentPromos.filter((p) => !p.isStackable),
      subtotal,
    );
    const bestExclusiveDelivery = pickBestPromoForBase(
      eligibleDeliveryPromos.filter((p) => !p.isStackable),
      deliveryFee,
    );
    const bestExclusiveExit = pickBestPromoForBase(
      eligibleExitPromos.filter((p) => !p.isStackable),
      subtotal,
    );

    const exclusiveCandidates: Array<{
      kind: 'payment' | 'delivery' | 'exit';
      pick: { promo: V2PromoRule; amount: number };
    }> = [];
    if (bestExclusivePayment) {
      exclusiveCandidates.push({ kind: 'payment', pick: bestExclusivePayment });
    }
    if (bestExclusiveDelivery) {
      exclusiveCandidates.push({ kind: 'delivery', pick: bestExclusiveDelivery });
    }
    if (bestExclusiveExit) {
      exclusiveCandidates.push({ kind: 'exit', pick: bestExclusiveExit });
    }

    let bestExclusive: (typeof exclusiveCandidates)[number] | null = null;
    for (const candidate of exclusiveCandidates) {
      if (!bestExclusive || candidate.pick.amount > bestExclusive.pick.amount) {
        bestExclusive = candidate;
      }
    }

    if (bestExclusive && bestExclusive.pick.amount > stackableTotal) {
      chosenPayment = bestExclusive.kind === 'payment' ? bestExclusive.pick : null;
      chosenDelivery = bestExclusive.kind === 'delivery' ? bestExclusive.pick : null;
      chosenExitIntent = bestExclusive.kind === 'exit' ? bestExclusive.pick : null;
    } else {
      chosenPayment = stackablePayment;
      chosenDelivery = stackableDelivery;
      chosenExitIntent = stackableExit;
    }
  }

  // Cap product discounts sequentially so total never exceeds subtotal
  let remainingSubtotal = subtotal;

  const voucherDiscount = eligibleVoucher
    ? Math.min(remainingSubtotal, rawVoucherAmount)
    : 0;
  remainingSubtotal = Math.max(0, remainingSubtotal - voucherDiscount);

  const paymentMethodDiscount = chosenPayment
    ? Math.min(remainingSubtotal, chosenPayment.amount)
    : 0;
  remainingSubtotal = Math.max(0, remainingSubtotal - paymentMethodDiscount);

  const exitIntentDiscount = chosenExitIntent
    ? Math.min(remainingSubtotal, chosenExitIntent.amount)
    : 0;

  const deliveryDiscount = chosenDelivery
    ? Math.min(deliveryFee, chosenDelivery.amount)
    : 0;

  const productDiscountTotal = voucherDiscount + paymentMethodDiscount + exitIntentDiscount;
  const totalDiscount = productDiscountTotal + deliveryDiscount;

  const appliedPromos: AppliedPromoSummary[] = [];
  if (eligibleVoucher && voucherDiscount > 0) {
    appliedPromos.push({
      id: eligibleVoucher.id,
      code: eligibleVoucher.code,
      title: eligibleVoucher.title,
      promoType: eligibleVoucher.promoType,
      discountAmount: voucherDiscount,
      isStackable: eligibleVoucher.isStackable,
    });
  }
  if (chosenPayment && paymentMethodDiscount > 0) {
    appliedPromos.push({
      id: chosenPayment.promo.id,
      code: chosenPayment.promo.code,
      title: chosenPayment.promo.title,
      promoType: chosenPayment.promo.promoType,
      discountAmount: paymentMethodDiscount,
      isStackable: chosenPayment.promo.isStackable,
    });
  }
  if (chosenDelivery && deliveryDiscount > 0) {
    appliedPromos.push({
      id: chosenDelivery.promo.id,
      code: chosenDelivery.promo.code,
      title: chosenDelivery.promo.title,
      promoType: chosenDelivery.promo.promoType,
      discountAmount: deliveryDiscount,
      isStackable: chosenDelivery.promo.isStackable,
    });
  }
  if (chosenExitIntent && exitIntentDiscount > 0) {
    appliedPromos.push({
      id: chosenExitIntent.promo.id,
      code: chosenExitIntent.promo.code,
      title: chosenExitIntent.promo.title,
      promoType: chosenExitIntent.promo.promoType,
      discountAmount: exitIntentDiscount,
      isStackable: chosenExitIntent.promo.isStackable,
    });
  }

  return {
    voucherDiscount,
    paymentMethodDiscount,
    deliveryDiscount,
    exitIntentDiscount,
    productDiscountTotal,
    totalDiscount,
    appliedPromos,
    appliedVoucher: eligibleVoucher,
    voucherError,
  };
}

export function simulatePromoMargin(
  input: SimulatePromoMarginInput,
): SimulatePromoMarginResult {
  const now = input.now ?? new Date();
  const subtotal = Math.max(0, Math.round(input.sampleSubtotal));
  const deliveryFee = Math.max(0, Math.round(input.sampleDeliveryFee));
  const marginPercent = Math.min(100, Math.max(0, input.marginPercent));
  const grossProfit = Math.round((subtotal * marginPercent) / 100);

  const target = input.promo;
  const targetBase = target.promoType === 'delivery' ? deliveryFee : subtotal;
  const promoOwnDiscount =
    subtotal >= target.minSubtotal
      ? Math.min(targetBase, computeRawDiscount(target, targetBase))
      : 0;

  let stackedProductDiscount = target.promoType === 'delivery' ? 0 : promoOwnDiscount;
  let stackedDeliveryDiscount = target.promoType === 'delivery' ? promoOwnDiscount : 0;
  let stackedPartnerDiscount = 0;
  const stackedPromoCodes: string[] = [];

  if (target.isStackable) {
    const partnerTypes: V2PromoType[] = ['voucher', 'payment_method', 'delivery', 'exit_intent'].filter(
      (type): type is V2PromoType => type !== target.promoType,
    );

    for (const partnerType of partnerTypes) {
      const candidates = input.allPromos.filter(
        (p) =>
          p.id !== target.id &&
          isPromoCurrentlyUsable(p, now) &&
          p.isStackable &&
          p.promoType === partnerType &&
          subtotal >= p.minSubtotal,
      );

      const base = partnerType === 'delivery' ? deliveryFee : subtotal;
      const bestPartner = pickBestPromoForBase(candidates, base);
      if (!bestPartner) continue;

      if (partnerType === 'delivery') {
        const applied = Math.min(
          Math.max(0, deliveryFee - stackedDeliveryDiscount),
          bestPartner.amount,
        );
        if (applied > 0) {
          stackedDeliveryDiscount += applied;
          stackedPartnerDiscount += applied;
          stackedPromoCodes.push(bestPartner.promo.code);
        }
      } else {
        const applied = Math.min(
          Math.max(0, subtotal - stackedProductDiscount),
          bestPartner.amount,
        );
        if (applied > 0) {
          stackedProductDiscount += applied;
          stackedPartnerDiscount += applied;
          stackedPromoCodes.push(bestPartner.promo.code);
        }
      }
    }
  }

  const worstCaseDiscount = stackedProductDiscount + stackedDeliveryDiscount;
  const netProfit = grossProfit - worstCaseDiscount;

  let status: PromoMarginStatus;
  if (netProfit <= 0) {
    status = 'nombok';
  } else if (netProfit >= grossProfit * 0.35) {
    status = 'aman';
  } else {
    status = 'tipis';
  }

  return {
    grossProfit,
    promoOwnDiscount,
    stackedPartnerDiscount,
    worstCaseDiscount,
    netProfit,
    status,
    stackedPromoCodes,
  };
}

// ============================================================================
// 5. Adapter API Backend (100% Live PostgreSQL — 0 Silent localStorage Fallback)
// ============================================================================

function mapApiPromoToV2Rule(raw: unknown, index = 0): V2PromoRule | null {
  if (!isRecord(raw)) return null;

  const isFreeDelivery = raw.discountType === 'free_delivery';
  const mappedDeliveryType =
    raw.targetDeliveryType !== undefined
      ? raw.targetDeliveryType
      : typeof raw.applicableCourier === 'string' &&
          raw.applicableCourier.trim() &&
          raw.applicableCourier.trim().toLowerCase() !== 'all'
        ? raw.applicableCourier.trim().toLowerCase()
        : null;

  return normalizePromoRule(
    {
      ...raw,
      title: raw.title ?? raw.name,
      minSubtotal: raw.minSubtotal ?? raw.minimumSubtotal ?? 0,
      discountType: isFreeDelivery ? 'fixed' : raw.discountType,
      backendDiscountType: isFreeDelivery ? 'free_delivery' : undefined,
      discountValue: isFreeDelivery
        ? (raw.maximumDeliverySubsidy ?? raw.discountValue ?? 100000)
        : raw.discountValue,
      maxDiscountAmount:
        raw.maxDiscountAmount ?? raw.maximumDiscount ?? raw.maximumDeliverySubsidy ?? null,
      targetDeliveryType: mappedDeliveryType,
    },
    index,
  );
}

function mapApiBannerToV2HomeBanner(raw: unknown, index = 0): V2HomeBanner | null {
  if (!isRecord(raw)) return null;

  const promotionsArr = Array.isArray(raw.promotions) ? raw.promotions : [];
  const firstPromo = promotionsArr.find((p) => isRecord(p) && typeof p.code === 'string') as
    | Record<string, unknown>
    | undefined;

  return normalizeHomeBanner(
    {
      ...raw,
      badge: raw.badge ?? raw.badgeText ?? 'Promo Sangray',
      ctaText: raw.ctaText ?? raw.ctaLabel ?? 'Lihat Selengkapnya',
      promoCode: raw.promoCode ?? firstPromo?.code ?? null,
    },
    index,
  );
}

function toNullableTrimmedString(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function buildAdminPromoPayload(input: V2PromoInput): Record<string, unknown> {
  const promoType = normalizePromoType(input.promoType);
  const discountType = normalizeDiscountType(input.discountType);
  const discountValue =
    discountType === 'percentage'
      ? Math.min(100, Math.max(1, Math.round(Number(input.discountValue) || 0)))
      : Math.max(0, Math.round(Number(input.discountValue) || 0));
  const minimumSubtotal = Math.max(0, Math.round(Number(input.minSubtotal) || 0));
  const maximumDiscount =
    discountType === 'percentage' &&
    input.maxDiscountAmount !== null &&
    input.maxDiscountAmount !== undefined &&
    Number(input.maxDiscountAmount) > 0
      ? Math.max(0, Math.round(Number(input.maxDiscountAmount)))
      : null;

  const applicableCourier: string =
    promoType === 'delivery'
      ? (normalizeTargetDeliveryType(input.targetDeliveryType) ?? 'all')
      : 'all';

  const targetPaymentMethod: V2TargetPaymentMethod | null =
    promoType === 'payment_method' ? normalizeTargetPaymentMethod(input.targetPaymentMethod) : null;

  const countdownSeconds =
    promoType === 'exit_intent'
      ? Math.max(30, Math.round(Number(input.countdownSeconds) || 300))
      : null;

  return {
    name: input.title.trim(),
    code: input.code.trim().toUpperCase().replace(/\s+/g, ''),
    description: toNullableTrimmedString(input.description),
    promoType,
    discountType,
    discountValue,
    minimumSubtotal,
    maximumDiscount,
    applicableCourier,
    isAutoApply: promoType === 'payment_method' || promoType === 'delivery',
    isStackable: Boolean(input.isStackable),
    targetPaymentMethod,
    countdownSeconds,
    validUntil: normalizeValidUntil(input.validUntil),
    terms: toNullableTrimmedString(input.terms),
    howToUse: toNullableTrimmedString(input.howToUse),
    isActive: Boolean(input.isActive),
    ...(input.sendNotification ? { sendNotification: true } : {}),
  };
}

export function buildAdminPromoPatchPayload(input: Partial<V2PromoInput>): Record<string, unknown> {
  const payload: Record<string, unknown> = {};

  if (input.title !== undefined) payload.name = input.title.trim();
  if (input.code !== undefined) payload.code = input.code.trim().toUpperCase().replace(/\s+/g, '');
  if (input.description !== undefined) payload.description = toNullableTrimmedString(input.description);
  if (input.promoType !== undefined) {
    const promoType = normalizePromoType(input.promoType);
    payload.promoType = promoType;
    payload.isAutoApply = promoType === 'payment_method' || promoType === 'delivery';
  }
  const preserveFreeDelivery =
    input.backendDiscountType === 'free_delivery' &&
    (input.discountType === undefined || normalizeDiscountType(input.discountType) === 'fixed');

  if (input.discountType !== undefined) {
    payload.discountType = preserveFreeDelivery
      ? 'free_delivery'
      : normalizeDiscountType(input.discountType);
  }
  if (input.discountValue !== undefined) {
    const cleanVal = Math.max(0, Math.round(Number(input.discountValue) || 0));
    if (preserveFreeDelivery) {
      payload.maximumDeliverySubsidy = cleanVal;
      payload.discountValue = 0;
    } else {
      payload.discountValue = cleanVal;
    }
  }
  if (input.minSubtotal !== undefined) {
    payload.minimumSubtotal = Math.max(0, Math.round(Number(input.minSubtotal) || 0));
  }
  if (input.maxDiscountAmount !== undefined) {
    payload.maximumDiscount =
      input.maxDiscountAmount !== null && Number(input.maxDiscountAmount) > 0
        ? Math.max(0, Math.round(Number(input.maxDiscountAmount)))
        : null;
  }
  if (input.targetDeliveryType !== undefined) {
    payload.applicableCourier = normalizeTargetDeliveryType(input.targetDeliveryType) ?? 'all';
  }
  if (input.isStackable !== undefined) payload.isStackable = Boolean(input.isStackable);
  if (input.targetPaymentMethod !== undefined) {
    payload.targetPaymentMethod = normalizeTargetPaymentMethod(input.targetPaymentMethod);
  }
  if (input.countdownSeconds !== undefined) {
    payload.countdownSeconds =
      input.promoType === 'exit_intent'
        ? Math.max(30, Math.round(Number(input.countdownSeconds) || 300))
        : null;
  }
  if (input.validUntil !== undefined) payload.validUntil = normalizeValidUntil(input.validUntil);
  if (input.terms !== undefined) payload.terms = toNullableTrimmedString(input.terms);
  if (input.howToUse !== undefined) payload.howToUse = toNullableTrimmedString(input.howToUse);
  if (input.isActive !== undefined) payload.isActive = Boolean(input.isActive);
  if (input.sendNotification) payload.sendNotification = true;

  return payload;
}

function buildAdminBannerPayload(input: V2HomeBannerInput): Record<string, unknown> {
  const cleanTitle = input.title.trim();
  const cleanSlug = slugifyBannerText(input.slug || cleanTitle);
  const cleanPromoCode = toNullableTrimmedString(input.promoCode)?.toUpperCase() ?? null;

  return {
    title: cleanTitle,
    slug: cleanSlug,
    subtitle: toNullableTrimmedString(input.subtitle),
    content: toNullableTrimmedString(input.content),
    imageUrl: toNullableTrimmedString(input.imageUrl),
    badge: toNullableTrimmedString(input.badge),
    theme: normalizeBannerTheme(input.theme),
    targetPath: normalizeBannerTargetPath(input.targetPath),
    promoCode: cleanPromoCode,
    ctaText: input.ctaText.trim() || 'Lihat Promo',
    sortOrder: Math.max(0, Math.round(Number(input.sortOrder) || 0)),
    isActive: Boolean(input.isActive),
    startsAt: normalizeIsoDateString(input.startsAt),
    endsAt: normalizeIsoDateString(input.endsAt),
    productIds: normalizeStringIdList(input.productIds),
    promotionIds: normalizeStringIdList(input.promotionIds),
    ...(input.sendNotification ? { sendNotification: true } : {}),
  };
}

function buildAdminBannerPatchPayload(input: Partial<V2HomeBannerInput>): Record<string, unknown> {
  const payload: Record<string, unknown> = {};

  if (input.title !== undefined) payload.title = input.title.trim();
  if (input.slug !== undefined) payload.slug = slugifyBannerText(input.slug);
  if (input.subtitle !== undefined) payload.subtitle = toNullableTrimmedString(input.subtitle);
  if (input.content !== undefined) payload.content = toNullableTrimmedString(input.content);
  if (input.imageUrl !== undefined) payload.imageUrl = toNullableTrimmedString(input.imageUrl);
  if (input.badge !== undefined) payload.badge = toNullableTrimmedString(input.badge);
  if (input.theme !== undefined) payload.theme = normalizeBannerTheme(input.theme);
  if (input.targetPath !== undefined) payload.targetPath = normalizeBannerTargetPath(input.targetPath);
  if (input.promoCode !== undefined) {
    payload.promoCode = toNullableTrimmedString(input.promoCode)?.toUpperCase() ?? null;
  }
  if (input.ctaText !== undefined) payload.ctaText = input.ctaText.trim() || 'Lihat Promo';
  if (input.sortOrder !== undefined) {
    payload.sortOrder = Math.max(0, Math.round(Number(input.sortOrder) || 0));
  }
  if (input.isActive !== undefined) payload.isActive = Boolean(input.isActive);
  if (input.startsAt !== undefined) payload.startsAt = normalizeIsoDateString(input.startsAt);
  if (input.endsAt !== undefined) payload.endsAt = normalizeIsoDateString(input.endsAt);
  if (input.productIds !== undefined) payload.productIds = normalizeStringIdList(input.productIds);
  if (input.promotionIds !== undefined) {
    payload.promotionIds = normalizeStringIdList(input.promotionIds);
  }
  if (input.sendNotification) payload.sendNotification = true;

  return payload;
}

// --- Admin Promo CRUD (PostgreSQL) ---

export async function fetchAdminPromosFromApi(): Promise<V2PromoRule[]> {
  const rows = await request<unknown[]>('/admin/promotions');
  if (!Array.isArray(rows)) return [];
  return rows
    .map((item, idx) => mapApiPromoToV2Rule(item, idx))
    .filter((item): item is V2PromoRule => item !== null);
}

export async function createAdminPromoApi(input: V2PromoInput): Promise<V2PromoRule> {
  const created = await request<unknown>('/admin/promotions', {
    method: 'POST',
    body: JSON.stringify(buildAdminPromoPayload(input)),
  });
  const mapped = mapApiPromoToV2Rule(created, 0);
  if (!mapped) {
    throw new Error('Respons server promo baru tidak valid.');
  }
  notifyV2PromosUpdated();
  return mapped;
}

export async function updateAdminPromoApi(
  id: string,
  input: Partial<V2PromoInput>,
): Promise<V2PromoRule> {
  const updated = await request<unknown>(`/admin/promotions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(buildAdminPromoPatchPayload(input)),
  });
  const mapped = mapApiPromoToV2Rule(updated, 0);
  if (!mapped) {
    throw new Error('Respons pembaruan promo dari server tidak valid.');
  }
  notifyV2PromosUpdated();
  return mapped;
}

export async function deleteAdminPromoApi(
  id: string,
): Promise<{ deleted: boolean; archived: boolean }> {
  const res = await request<{ deleted?: boolean; archived?: boolean }>(
    `/admin/promotions/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
  );
  notifyV2PromosUpdated();
  const archived = Boolean(res && typeof res === 'object' && res.archived === true);
  const deleted =
    res && typeof res === 'object' && typeof res.deleted === 'boolean'
      ? res.deleted
      : !archived;
  return { deleted, archived };
}

// --- Admin Banner CRUD (PostgreSQL) ---

export async function fetchAdminBannersFromApi(): Promise<V2HomeBanner[]> {
  const rows = await request<unknown[]>('/admin/banners');
  if (!Array.isArray(rows)) return [];
  const mapped = rows
    .map((item, idx) => mapApiBannerToV2HomeBanner(item, idx))
    .filter((item): item is V2HomeBanner => item !== null);
  return sortHomeBanners(mapped);
}

export async function createAdminBannerApi(input: V2HomeBannerInput): Promise<V2HomeBanner> {
  const created = await request<unknown>('/admin/banners', {
    method: 'POST',
    body: JSON.stringify(buildAdminBannerPayload(input)),
  });
  const mapped = mapApiBannerToV2HomeBanner(created, 0);
  if (!mapped) {
    throw new Error('Respons server banner baru tidak valid.');
  }
  notifyV2PromosUpdated();
  return mapped;
}

export async function updateAdminBannerApi(
  id: string,
  input: Partial<V2HomeBannerInput>,
): Promise<V2HomeBanner> {
  const updated = await request<unknown>(`/admin/banners/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(buildAdminBannerPatchPayload(input)),
  });
  const mapped = mapApiBannerToV2HomeBanner(updated, 0);
  if (!mapped) {
    throw new Error('Respons pembaruan banner dari server tidak valid.');
  }
  notifyV2PromosUpdated();
  return mapped;
}

export async function deleteAdminBannerApi(id: string): Promise<void> {
  await request<unknown>(`/admin/banners/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  notifyV2PromosUpdated();
}

// --- Public Promo & Banner Read (PostgreSQL) ---

export async function fetchPublicPromosFromApi(): Promise<V2PromoRule[]> {
  const rows = await request<unknown[]>('/promotions/active');
  if (!Array.isArray(rows)) return [];
  return rows
    .map((item, idx) => mapApiPromoToV2Rule(item, idx))
    .filter((item): item is V2PromoRule => item !== null);
}

export async function fetchPublicBannersFromApi(): Promise<V2HomeBanner[]> {
  const rows = await request<unknown[]>('/banners');
  if (!Array.isArray(rows)) return [];
  const mapped = rows
    .map((item, idx) => mapApiBannerToV2HomeBanner(item, idx))
    .filter((item): item is V2HomeBanner => item !== null);
  return sortHomeBanners(mapped);
}

export async function fetchPublicBannerBySlugFromApi(slug: string): Promise<V2HomeBanner | null> {
  const cleanSlug = slugifyBannerText(slug);
  if (!cleanSlug) return null;
  try {
    const row = await request<unknown>(`/banners/${encodeURIComponent(cleanSlug)}`);
    return mapApiBannerToV2HomeBanner(row, 0);
  } catch (err) {
    if (err instanceof ApiError && err.statusCode === 404) {
      return null;
    }
    throw err;
  }
}

export interface FetchPromosAndBannersApiResult {
  synced: boolean;
  promos: V2PromoRule[];
  banners: V2HomeBanner[];
}

export async function fetchPromosAndBannersFromApi(): Promise<FetchPromosAndBannersApiResult> {
  const [promosRes, bannersRes] = await Promise.allSettled([
    fetchPublicPromosFromApi(),
    fetchPublicBannersFromApi(),
  ]);

  const promos = promosRes.status === 'fulfilled' ? promosRes.value : [];
  const banners = bannersRes.status === 'fulfilled' ? bannersRes.value : [];

  return {
    synced: promosRes.status === 'fulfilled' || bannersRes.status === 'fulfilled',
    promos,
    banners,
  };
}

interface EvaluatePromotionsApiResponse {
  voucherDiscount?: string | number;
  paymentMethodDiscount?: string | number;
  deliveryDiscount?: string | number;
  exitIntentDiscount?: string | number;
  productDiscountTotal?: string | number;
  totalDiscount?: string | number;
  appliedPromos?: Array<{
    id?: string;
    code?: string | null;
    name?: string;
    title?: string;
    promoType?: string;
    discountAmount?: string | number;
    isStackable?: boolean;
  }>;
  appliedVoucher?: unknown;
  voucherError?: string | null;
}

export async function evaluateCheckoutPromosViaApi(
  input: EvaluateCheckoutPromosInput,
): Promise<EvaluateCheckoutPromosResult> {
  const payload = {
    subtotal: toNonNegativeBigIntString(input.subtotal),
    deliveryFee:
      input.orderType === 'delivery' ? toNonNegativeBigIntString(input.deliveryFee) : '0',
    orderType: input.orderType,
    deliveryType: input.deliveryType,
    paymentMethodCode: input.paymentMethodCode,
    voucherCode: input.voucherCode?.trim() ? input.voucherCode.trim().toUpperCase() : null,
    exitIntentClaimed: Boolean(input.exitIntentClaimed),
    poBatchId: input.poBatchId ?? null,
  };

  const res = await request<EvaluatePromotionsApiResponse>('/promotions/evaluate', {
    method: 'POST',
    body: JSON.stringify(payload),
    skipAuthRedirect: true,
  });

  if (!res || typeof res !== 'object') {
    throw new Error('Respons evaluasi promo dari server tidak valid.');
  }

  const appliedPromos: AppliedPromoSummary[] = Array.isArray(res.appliedPromos)
    ? res.appliedPromos.map((item, idx) => ({
        id: typeof item.id === 'string' && item.id.trim() ? item.id : `api-promo-${idx}`,
        code: typeof item.code === 'string' ? item.code : '',
        title:
          typeof item.title === 'string' && item.title.trim()
            ? item.title
            : typeof item.name === 'string'
              ? item.name
              : 'Promo',
        promoType: normalizePromoType(item.promoType),
        discountAmount: normalizeNumber(item.discountAmount, 0, 0),
        isStackable: Boolean(item.isStackable),
      }))
    : [];

  return {
    voucherDiscount: normalizeNumber(res.voucherDiscount, 0, 0),
    paymentMethodDiscount: normalizeNumber(res.paymentMethodDiscount, 0, 0),
    deliveryDiscount: normalizeNumber(res.deliveryDiscount, 0, 0),
    exitIntentDiscount: normalizeNumber(res.exitIntentDiscount, 0, 0),
    productDiscountTotal: normalizeNumber(res.productDiscountTotal, 0, 0),
    totalDiscount: normalizeNumber(res.totalDiscount, 0, 0),
    appliedPromos,
    appliedVoucher: res.appliedVoucher ? mapApiPromoToV2Rule(res.appliedVoucher, 0) : null,
    voucherError: typeof res.voucherError === 'string' ? res.voucherError : null,
  };
}
