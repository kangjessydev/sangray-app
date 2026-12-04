<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  CircleHelp,
  Coffee,
  Copy,
  CreditCard,
  Plus,
  Search,
  Sparkles,
  Ticket,
  Truck,
  Utensils,
} from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import { useCartStore } from '@/stores/cart';
import { useToastStore } from '@/stores/toast';
import {
  V2_PROMOS_UPDATED_EVENT,
  V2_SELECTED_VOUCHER_STORAGE_KEY,
  fetchPublicBannersFromApi,
  fetchPublicPromosFromApi,
  getSelectedCheckoutVoucherCode,
  isPromoCurrentlyUsable,
  saveSelectedCheckoutVoucherCode,
  type V2HomeBanner,
  type V2PromoRule,
} from '@/utils/promoStorage';
import {
  fetchPublicCatalog,
  type V2CatalogCategory,
  type V2CatalogProduct,
} from '@/utils/catalogApi';
import AppHeader from '@/components/AppHeader.vue';
import FloatingCartBar from '@/components/FloatingCartBar.vue';
import VoucherDetailSheet from '@/components/VoucherDetailSheet.vue';
import BottomSheet from '@/components/BottomSheet.vue';
import type { CartItem } from '@/types';

const router = useRouter();
const cartStore = useCartStore();
const toastStore = useToastStore();

type PromoFilter = 'all' | 'voucher' | 'payment_method' | 'delivery' | 'combos';

const promoSearchQuery = ref('');
const activeCategory = ref<PromoFilter>('all');

const promoCategories: Array<{ id: PromoFilter; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'voucher', label: 'Voucher' },
  { id: 'payment_method', label: 'Diskon Bayar' },
  { id: 'delivery', label: 'Diskon Ongkir' },
  { id: 'combos', label: 'Paket Kombo' },
];

// Data dinamis dari PostgreSQL API (promo, banner, katalog) & preferensi voucher guest
const allPromos = ref<V2PromoRule[]>([]);
const homeBanners = ref<V2HomeBanner[]>([]);
const isLoadingPromos = ref(true);
const selectedVoucherCode = ref<string | null>(getSelectedCheckoutVoucherCode());
const catalogProducts = ref<V2CatalogProduct[]>([]);
const catalogCategories = ref<V2CatalogCategory[]>([]);

// Detail Voucher Sheet
const activeDetailPromo = ref<V2PromoRule | null>(null);
const isDetailSheetOpen = computed({
  get: () => Boolean(activeDetailPromo.value),
  set: (val: boolean) => {
    if (!val) activeDetailPromo.value = null;
  },
});

// Copy code & Add combo feedback
const copiedVoucherCode = ref<string | null>(null);
const addedComboId = ref<string | null>(null);
let copyTimerId: ReturnType<typeof setTimeout> | null = null;
let comboTimerId: ReturnType<typeof setTimeout> | null = null;

// Segregasi Keranjang (PO vs Reguler)
const isCartSegregationSheetOpen = ref(false);
const pendingCartItem = ref<CartItem | null>(null);

// Accordion Syarat & Ketentuan Umum
const isTermsOpen = ref(false);

const SYNC_KEYS = new Set<string>([
  V2_SELECTED_VOUCHER_STORAGE_KEY,
]);

async function loadCatalogFromApi() {
  try {
    const res = await fetchPublicCatalog({ availableOnly: true });
    catalogProducts.value = res.products;
    catalogCategories.value = res.categories;
  } catch {
    // Sembunyi rapi jika katalog kombo gagal dimuat
    catalogProducts.value = [];
    catalogCategories.value = [];
  }
}

async function refreshAllPromoData() {
  selectedVoucherCode.value = getSelectedCheckoutVoucherCode();
  try {
    const [promosRes, bannersRes] = await Promise.allSettled([
      fetchPublicPromosFromApi(),
      fetchPublicBannersFromApi(),
    ]);
    if (promosRes.status === 'fulfilled') {
      allPromos.value = promosRes.value;
    }
    if (bannersRes.status === 'fulfilled') {
      homeBanners.value = bannersRes.value.filter((b) => b.isActive);
    }
  } finally {
    isLoadingPromos.value = false;
  }
}

function handleStorageSync(event: StorageEvent) {
  if (event.key === null || SYNC_KEYS.has(event.key)) {
    selectedVoucherCode.value = getSelectedCheckoutVoucherCode();
  }
}

onMounted(() => {
  void refreshAllPromoData();
  void loadCatalogFromApi();
  window.addEventListener(V2_PROMOS_UPDATED_EVENT, refreshAllPromoData);
  window.addEventListener('storage', handleStorageSync);
  window.addEventListener('focus', refreshAllPromoData);
});

onUnmounted(() => {
  window.removeEventListener(V2_PROMOS_UPDATED_EVENT, refreshAllPromoData);
  window.removeEventListener('storage', handleStorageSync);
  window.removeEventListener('focus', refreshAllPromoData);
  if (copyTimerId !== null) clearTimeout(copyTimerId);
  if (comboTimerId !== null) clearTimeout(comboTimerId);
});

const normalizedPromoQuery = computed(() => promoSearchQuery.value.trim().toLowerCase());

// Promo aktif & belum kedaluwarsa (kecualikan exit_intent & promo legacy tunai/COD sesuai ADR-017)
const usablePromos = computed<V2PromoRule[]>(() =>
  allPromos.value.filter(
    (p) =>
      p.promoType !== 'exit_intent' &&
      p.targetPaymentMethod !== 'cash' &&
      p.targetPaymentMethod !== 'cash_pickup' &&
      isPromoCurrentlyUsable(p),
  ),
);

const filteredPromos = computed<V2PromoRule[]>(() => {
  if (activeCategory.value === 'combos') return [];
  return usablePromos.value.filter((p) => {
    if (activeCategory.value !== 'all' && p.promoType !== activeCategory.value) {
      return false;
    }
    if (!normalizedPromoQuery.value) return true;
    const text = `${p.title} ${p.description} ${p.code} ${formatPromoBenefit(p)}`.toLowerCase();
    return text.includes(normalizedPromoQuery.value);
  });
});

const filteredCampaignBanners = computed<V2HomeBanner[]>(() => {
  if (activeCategory.value !== 'all' && !normalizedPromoQuery.value) return [];
  if (!normalizedPromoQuery.value) return homeBanners.value;
  return homeBanners.value.filter((b) =>
    `${b.badge} ${b.title} ${b.subtitle} ${b.ctaText} ${b.promoCode || ''}`
      .toLowerCase()
      .includes(normalizedPromoQuery.value),
  );
});

// Paket Kombo dinamis dari katalog
const comboProducts = computed<V2CatalogProduct[]>(() => {
  const comboCategoryIds = new Set(
    catalogCategories.value
      .filter((c) => /paket|kombo|combo/i.test(`${c.slug} ${c.name}`))
      .map((c) => c.id),
  );

  return catalogProducts.value.filter((p) => {
    if (!p.isActive || !p.isAvailable) return false;
    if (p.categoryId && comboCategoryIds.has(p.categoryId)) return true;
    return /kombo|paket|combo/i.test(`${p.name} ${p.tag || ''}`);
  });
});

const filteredCombos = computed<V2CatalogProduct[]>(() => {
  if (activeCategory.value !== 'all' && activeCategory.value !== 'combos') return [];
  if (!normalizedPromoQuery.value) return comboProducts.value;
  return comboProducts.value.filter((c) =>
    `${c.name} ${c.description} ${c.tag || ''}`.toLowerCase().includes(normalizedPromoQuery.value),
  );
});

const isEmptyResult = computed(
  () =>
    !isLoadingPromos.value &&
    filteredCampaignBanners.value.length === 0 &&
    filteredPromos.value.length === 0 &&
    filteredCombos.value.length === 0,
);

function handleSearchPromo() {
  promoSearchQuery.value = promoSearchQuery.value.trim();
}

function resetPromoFilter() {
  promoSearchQuery.value = '';
  activeCategory.value = 'all';
}

function formatPromoBenefit(promo: V2PromoRule): string {
  if (promo.discountType === 'percentage') {
    const cap =
      promo.maxDiscountAmount !== null && promo.maxDiscountAmount > 0
        ? ` (maks. ${formatRupiah(BigInt(promo.maxDiscountAmount))})`
        : '';
    return `Diskon ${promo.discountValue}%${cap}`;
  }
  return `Potongan ${formatRupiah(BigInt(promo.discountValue))}`;
}

function formatValidUntil(validUntil?: string | null): string {
  if (!validUntil || !/^\d{4}-\d{2}-\d{2}$/.test(validUntil.trim())) {
    return 'Berlaku setiap hari';
  }
  const [y, m, d] = validUntil.trim().split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (Number.isNaN(date.getTime())) return 'Berlaku setiap hari';
  const formatted = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
  return `Berlaku hingga ${formatted}`;
}

function getPromoStubStyle(promo: V2PromoRule) {
  if (promo.promoType === 'delivery') {
    return {
      label: 'ONGKIR',
      stubBg: 'bg-[#EAF2EC]',
      iconBg: 'bg-[#D6E6DB] text-[#0F3822]',
      textColor: 'text-[#0F3822]',
    };
  }
  if (promo.promoType === 'payment_method') {
    return {
      label: 'BAYAR',
      stubBg: 'bg-[#EAF1F8]',
      iconBg: 'bg-[#D6E6F5] text-[#174A7E]',
      textColor: 'text-[#174A7E]',
    };
  }
  return {
    label: 'VOUCHER',
    stubBg: 'bg-[#FDF2E9]',
    iconBg: 'bg-[#FBE3D0] text-[#B86B1B]',
    textColor: 'text-[#B86B1B]',
  };
}

function getBannerThemeClass(theme: V2HomeBanner['theme']): string {
  switch (theme) {
    case 'espresso':
      return 'bg-gradient-to-br from-[#2A2018] via-[#382A1F] to-[#1D150F]';
    case 'sage':
      return 'bg-gradient-to-br from-[#1A4B31] via-[#1E5739] to-[#103320]';
    default:
      return 'bg-gradient-to-br from-[#0F3822] via-[#134329] to-[#092416]';
  }
}

function getComboDiscountBadge(product: V2CatalogProduct): string | null {
  if (!product.originalPrice || product.originalPrice <= product.price) return null;
  const diff = product.originalPrice - product.price;
  const pct = Math.round((diff / product.originalPrice) * 100);
  if (pct >= 10) return `HEMAT ${pct}%`;
  return `HEMAT ${Math.round(diff / 1000)}rb`;
}

function isVoucherSelected(code: string): boolean {
  if (!selectedVoucherCode.value) return false;
  return selectedVoucherCode.value.trim().toUpperCase() === code.trim().toUpperCase();
}

function openPromoDetail(promo: V2PromoRule) {
  activeDetailPromo.value = promo;
}

function handleToggleSelectVoucher(promo: V2PromoRule) {
  if (promo.promoType !== 'voucher') {
    openPromoDetail(promo);
    return;
  }

  if (isVoucherSelected(promo.code)) {
    const res = saveSelectedCheckoutVoucherCode(null);
    if (!res.ok) {
      toastStore.error('Gagal melepas voucher', 'Penyimpanan perangkat tidak tersedia.');
      return;
    }
    selectedVoucherCode.value = null;
    toastStore.success('Voucher dilepas', `Kode ${promo.code} tidak lagi dipasang.`);
    return;
  }

  const res = saveSelectedCheckoutVoucherCode(promo.code);
  if (!res.ok) {
    toastStore.error('Gagal memasang voucher', 'Penyimpanan perangkat penuh.');
    return;
  }
  selectedVoucherCode.value = promo.code.trim().toUpperCase();
  toastStore.success(
    `Voucher ${promo.code} dipakai`,
    cartStore.totalItemsCount > 0
      ? 'Otomatis diterapkan saat kamu lanjut ke Checkout.'
      : 'Siap otomatis terpasang saat kamu masuk Checkout.',
  );
}

async function handleCopyVoucherCode(code: string) {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(code);
    }
  } catch {
    // Fallback silent
  }
  copiedVoucherCode.value = code;
  toastStore.copied(`Kode ${code} tersalin`);
  if (copyTimerId !== null) clearTimeout(copyTimerId);
  copyTimerId = setTimeout(() => {
    if (copiedVoucherCode.value === code) {
      copiedVoucherCode.value = null;
    }
    copyTimerId = null;
  }, 2000);
}

function handleVoucherSelectedFromSheet(code: string | null) {
  selectedVoucherCode.value = code ? code.trim().toUpperCase() : null;
}

function handleOrderCombo(product: V2CatalogProduct) {
  const defaultVariant = (product.variants || []).find((v) => v.isAvailable);
  const variantAdjustment = defaultVariant ? BigInt(defaultVariant.priceAdjustment) : 0n;
  const basePrice = BigInt(product.price);

  const defaultAddons: CartItem['selectedAddons'] = [];
  for (const grp of product.addonGroups || []) {
    if (!grp.isActive || grp.minSelections <= 0) continue;
    if (
      defaultVariant &&
      Array.isArray(grp.visibleVariantIds) &&
      grp.visibleVariantIds.length > 0 &&
      !grp.visibleVariantIds.includes(defaultVariant.id)
    ) {
      continue;
    }
    const availOpts = (grp.options || []).filter((o) => o.isAvailable);
    for (let i = 0; i < Math.min(grp.minSelections, availOpts.length); i++) {
      const opt = availOpts[i];
      defaultAddons.push({
        optionId: opt.id,
        groupName: grp.name,
        name: opt.name,
        price: BigInt(opt.price),
      });
    }
  }

  const addonsTotal = defaultAddons.reduce((sum, a) => sum + a.price, 0n);

  const newItem: CartItem = {
    cartItemId: `combo-${product.id}-${Date.now()}`,
    productId: product.id,
    productSlug: product.slug,
    productName: product.name,
    basePrice,
    variantId: defaultVariant?.id,
    variantName: defaultVariant?.name,
    variantAdjustment,
    selectedAddons: defaultAddons,
    unitPrice: basePrice + variantAdjustment + addonsTotal,
    quantity: 1,
    isPreorder: product.isPreorder,
    preorderLeadDays: product.preorderLeadDays,
    preorderNote: product.preorderNote ?? undefined,
    poBatchId: product.poBatchId ?? null,
  };

  const check = cartStore.canAddItem(newItem);
  if (!check.allowed) {
    pendingCartItem.value = newItem;
    isCartSegregationSheetOpen.value = true;
    return;
  }

  cartStore.addItem(newItem);
  addedComboId.value = product.id;
  toastStore.success('Ditambahkan ke keranjang', product.name);
  if (comboTimerId !== null) clearTimeout(comboTimerId);
  comboTimerId = setTimeout(() => {
    if (addedComboId.value === product.id) {
      addedComboId.value = null;
    }
    comboTimerId = null;
  }, 1800);
}

function confirmSwitchCart() {
  if (pendingCartItem.value) {
    const prodName = pendingCartItem.value.productName;
    const prodId = pendingCartItem.value.productId;
    cartStore.replaceCartWith(pendingCartItem.value);
    pendingCartItem.value = null;
    addedComboId.value = prodId;
    toastStore.success('Keranjang diganti', `${prodName} masuk ke keranjang.`);
    if (comboTimerId !== null) clearTimeout(comboTimerId);
    comboTimerId = setTimeout(() => {
      if (addedComboId.value === prodId) addedComboId.value = null;
      comboTimerId = null;
    }, 1800);
  }
  isCartSegregationSheetOpen.value = false;
}

// Floating Cart Bar state
const cartCount = computed(() => cartStore.totalItemsCount);
const isCartBarVisible = computed(() => cartStore.totalItemsCount > 0);
const activeCartItemName = computed(() => {
  const items = cartStore.items;
  if (items.length === 0) return '';
  const latest = items[items.length - 1];
  return items.length > 1
    ? `${cartStore.totalItemsCount} Item • ${latest.productName}`
    : latest.productName;
});
const activeCartItemDetail = computed(() => {
  if (cartStore.items.length === 0) return '';
  return `${formatRupiah(cartStore.subtotal)} • Siap Checkout`;
});

function handleCheckout() {
  router.push('/checkout');
}
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 font-sans pb-36 max-w-md mx-auto relative select-none">
    <!-- 1. TOP BAR -->
    <AppHeader sticky />

    <div class="p-4 space-y-4">
      <!-- 2. JUDUL HALAMAN & BADGE PROMO AKTIF DINAMIS -->
      <div class="flex items-center justify-between gap-2">
        <h1 class="text-xl font-black text-gray-900 tracking-tight">
          Promo &amp; Voucher
        </h1>
        <div class="flex items-center gap-1.5 bg-[#FFE7D9] text-[#C75A1F] px-3 py-1 rounded-full text-xs font-bold shadow-2xs tabular-nums shrink-0">
          <Ticket class="h-3.5 w-3.5 stroke-[2.5]" />
          <span>{{ usablePromos.length }} Promo Aktif</span>
        </div>
      </div>

      <!-- 3. SEARCH BAR -->
      <div class="relative flex items-center rounded-2xl bg-white border border-gray-200/90 shadow-2xs focus-within:border-[#0F3822]/40 focus-within:ring-4 focus-within:ring-[#0F3822]/10 transition-colors duration-150 group">
        <Search class="absolute left-3.5 h-4 w-4 text-gray-400 group-focus-within:text-[#0F3822] transition-colors" />
        <input
          v-model="promoSearchQuery"
          type="text"
          placeholder="Cari voucher, diskon bayar, atau kode promo..."
          aria-label="Cari promo atau kode voucher"
          @keydown.enter="handleSearchPromo"
          class="w-full h-11 pl-10 pr-20 rounded-2xl bg-transparent text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none"
        />
        <button
          type="button"
          @click="handleSearchPromo"
          class="absolute right-1.5 h-8 px-3.5 rounded-xl bg-[#0F3822] text-white text-xs font-bold shadow-2xs hover:bg-[#18492E] active:scale-95 transition-transform duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          Cari
        </button>
      </div>

      <!-- 4. HORIZONTAL FILTER PILLS -->
      <div class="flex gap-2 overflow-x-auto no-scrollbar py-1" role="tablist" aria-label="Filter jenis promo">
        <button
          v-for="cat in promoCategories"
          :key="cat.id"
          type="button"
          role="tab"
          :aria-selected="activeCategory === cat.id"
          @click="activeCategory = cat.id"
          class="min-h-9 px-4 py-2 rounded-full text-xs transition-colors duration-150 cursor-pointer whitespace-nowrap shadow-2xs select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          :class="
            activeCategory === cat.id
              ? 'bg-[#0F3822] text-white font-bold shadow-xs'
              : 'bg-white border border-gray-200/90 text-gray-700 font-medium hover:bg-gray-50 active:scale-95'
          "
        >
          {{ cat.label }}
        </button>
      </div>

      <!-- 5. KAMPANYE BANNER SPESIAL (Dinamis dari getActiveV2HomeBanners -> /promo/:slug) -->
      <section v-if="filteredCampaignBanners.length > 0" class="space-y-2.5">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-1.5">
            <Sparkles class="h-4 w-4 text-[#0F3822]" />
            <h2 class="text-xs font-black text-gray-900 tracking-tight">Kampanye Spesial</h2>
          </div>
          <span class="text-[11px] font-semibold text-gray-400">Ketuk untuk detail</span>
        </div>

        <div class="flex gap-3 overflow-x-auto no-scrollbar pb-1">
          <button
            v-for="banner in filteredCampaignBanners"
            :key="banner.id"
            type="button"
            @click="router.push(`/promo/${banner.slug}`)"
            class="w-[268px] shrink-0 rounded-2xl border border-gray-200/90 bg-white overflow-hidden shadow-2xs hover:border-[#0F3822]/40 transition-colors duration-150 cursor-pointer group text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            <div
              class="relative p-3.5 text-white overflow-hidden min-h-[96px] flex flex-col justify-between"
              :class="getBannerThemeClass(banner.theme)"
            >
              <img
                v-if="banner.imageUrl"
                :src="banner.imageUrl"
                :alt="banner.title"
                class="absolute inset-0 w-full h-full object-cover"
              />
              <div
                v-if="banner.imageUrl"
                aria-hidden="true"
                class="absolute inset-0 bg-black/45"
              />
              <div
                aria-hidden="true"
                class="absolute -right-6 -top-8 h-24 w-24 rounded-full bg-white/[0.07] pointer-events-none"
              />
              <div class="relative z-10 flex items-center justify-between gap-2">
                <span class="inline-flex items-center gap-1 rounded-full bg-white/15 border border-white/20 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-200">
                  {{ banner.badge }}
                </span>
                <span
                  v-if="banner.promoCode"
                  class="font-mono text-[10px] font-black text-amber-300 bg-black/30 px-2 py-0.5 rounded-md"
                >
                  {{ banner.promoCode }}
                </span>
              </div>
              <h3 class="relative z-10 mt-2 text-sm font-black leading-snug line-clamp-1">
                {{ banner.title }}
              </h3>
            </div>

            <div class="p-3 flex items-center justify-between gap-2 bg-white">
              <div class="min-w-0">
                <p class="text-[11px] text-gray-600 line-clamp-1">
                  {{ banner.subtitle || banner.content || 'Lihat detail promo dan menu pilihan.' }}
                </p>
                <span class="text-[10px] font-extrabold text-[#0F3822]">
                  {{ banner.ctaText }}
                </span>
              </div>
              <span class="h-7 w-7 rounded-full bg-[#F3F7F4] text-[#0F3822] flex items-center justify-center shrink-0 group-hover:bg-[#0F3822] group-hover:text-white transition-colors duration-150">
                <ArrowRight class="h-3.5 w-3.5" />
              </span>
            </div>
          </button>
        </div>
      </section>

      <!-- 6. DAFTAR PROMO & VOUCHER DINAMIS (Dari v2PromoStorage.ts) -->
      <section v-if="filteredPromos.length > 0" class="space-y-3 pt-1">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <Ticket class="h-4 w-4 text-[#C75A1F] stroke-[2.2]" />
            <h2 class="text-sm font-black text-gray-900 tracking-tight">
              Voucher &amp; Promo Tersedia
            </h2>
          </div>
          <span class="text-xs font-bold text-gray-500 tabular-nums">
            {{ filteredPromos.length }} Tersedia
          </span>
        </div>

        <div class="space-y-3">
          <div
            v-for="promo in filteredPromos"
            :key="promo.id"
            role="button"
            tabindex="0"
            :aria-label="`Lihat detail promo ${promo.title}`"
            @click="openPromoDetail(promo)"
            @keydown.enter="openPromoDetail(promo)"
            @keydown.space.prevent="openPromoDetail(promo)"
            class="relative bg-white rounded-2xl shadow-2xs border flex overflow-hidden group transition-colors duration-150 hover:border-[#0F3822]/40 hover:shadow-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] select-none"
            :class="
              promo.promoType === 'voucher' && isVoucherSelected(promo.code)
                ? 'border-[#0F3822] ring-1 ring-[#0F3822]/20'
                : 'border-gray-200/80'
            "
          >
            <!-- Notch Perforasi Atas & Bawah -->
            <span
              aria-hidden="true"
              class="absolute -top-2 left-[84px] -translate-x-1/2 w-4 h-4 bg-[#F3F7F4] rounded-full border-b border-gray-200/80 z-10 pointer-events-none"
            />
            <span
              aria-hidden="true"
              class="absolute -bottom-2 left-[84px] -translate-x-1/2 w-4 h-4 bg-[#F3F7F4] rounded-full border-t border-gray-200/80 z-10 pointer-events-none"
            />

            <!-- Bagian Kiri: Stub Kategori -->
            <div
              class="w-[84px] shrink-0 flex flex-col items-center justify-center p-3 relative border-r-2 border-dashed border-gray-200"
              :class="getPromoStubStyle(promo).stubBg"
            >
              <div
                class="h-10 w-10 rounded-full flex items-center justify-center shadow-2xs mb-1"
                :class="getPromoStubStyle(promo).iconBg"
              >
                <Truck v-if="promo.promoType === 'delivery'" class="h-5 w-5 stroke-[2]" />
                <CreditCard v-else-if="promo.promoType === 'payment_method'" class="h-5 w-5 stroke-[2]" />
                <Ticket v-else class="h-5 w-5 stroke-[2]" />
              </div>
              <span
                class="text-[9px] font-black tracking-wider uppercase text-center"
                :class="getPromoStubStyle(promo).textColor"
              >
                {{ getPromoStubStyle(promo).label }}
              </span>
            </div>

            <!-- Bagian Kanan: Info Promo & Aksi -->
            <div class="flex-1 p-3.5 flex flex-col justify-between min-w-0 bg-white">
              <div>
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <p class="text-[11px] font-extrabold text-[#0F3822] tabular-nums leading-tight">
                      {{ formatPromoBenefit(promo) }}
                    </p>
                    <h3 class="text-xs font-black text-gray-900 leading-snug mt-0.5">
                      {{ promo.title }}
                    </h3>
                  </div>

                  <span
                    class="px-2 py-0.5 rounded-full text-[9px] font-bold shrink-0 tracking-tight"
                    :class="
                      promo.isStackable
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                        : 'bg-amber-50 text-amber-800 border border-amber-200/80'
                    "
                  >
                    {{ promo.isStackable ? 'Bisa Digabung' : 'Eksklusif' }}
                  </span>
                </div>

                <!-- Deskripsi singkat & kode voucher -->
                <p class="text-[11px] text-gray-500 mt-1 leading-relaxed line-clamp-2">
                  {{ promo.description }}
                </p>

                <div class="mt-2 flex items-center gap-1.5 flex-wrap">
                  <button
                    v-if="promo.promoType === 'voucher'"
                    type="button"
                    @click.stop="handleCopyVoucherCode(promo.code)"
                    class="inline-flex items-center gap-1 font-mono font-bold text-[#0F3822] bg-[#EAF2EC] hover:bg-[#D6E6DB] px-2 py-0.5 rounded-md text-[10px] transition-colors duration-150 cursor-pointer select-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
                    :aria-label="`Salin kode ${promo.code}`"
                  >
                    <span>{{ promo.code }}</span>
                    <Check
                      v-if="copiedVoucherCode === promo.code"
                      class="h-2.5 w-2.5 text-emerald-700 stroke-[3]"
                    />
                    <Copy v-else class="h-2.5 w-2.5 text-gray-500" />
                  </button>

                  <span
                    v-if="promo.minSubtotal > 0"
                    class="text-[10px] font-semibold text-gray-500 tabular-nums"
                  >
                    Min. {{ formatRupiah(BigInt(promo.minSubtotal)) }}
                  </span>
                  <span v-else class="text-[10px] font-semibold text-gray-500">
                    Tanpa min. belanja
                  </span>
                </div>
              </div>

              <!-- Baris Bawah: Masa Berlaku & Tombol Aksi -->
              <div class="flex items-center justify-between gap-2 pt-2.5 mt-2.5 border-t border-gray-100">
                <div class="flex items-center gap-1 text-[10px] font-medium text-gray-500 min-w-0 tabular-nums">
                  <Calendar class="h-3 w-3 stroke-[2] shrink-0 text-gray-400" />
                  <span class="truncate">{{ formatValidUntil(promo.validUntil) }}</span>
                </div>

                <button
                  v-if="promo.promoType === 'voucher'"
                  type="button"
                  @click.stop="handleToggleSelectVoucher(promo)"
                  class="h-8 px-3.5 rounded-full text-xs font-bold transition-transform duration-150 cursor-pointer active:scale-95 shadow-2xs inline-flex items-center justify-center gap-1 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
                  :class="
                    isVoucherSelected(promo.code)
                      ? 'bg-emerald-100 text-[#0F3822] border border-emerald-300'
                      : 'bg-[#0F3822] text-white hover:bg-[#18492E]'
                  "
                  :aria-label="
                    isVoucherSelected(promo.code)
                      ? `Lepas voucher ${promo.code}`
                      : `Pakai voucher ${promo.code}`
                  "
                >
                  <Check v-if="isVoucherSelected(promo.code)" class="h-3.5 w-3.5 stroke-[2.75]" />
                  <span>{{ isVoucherSelected(promo.code) ? 'Dipakai' : 'Pakai' }}</span>
                </button>

                <span
                  v-else
                  class="h-7 px-2.5 rounded-full bg-[#EAF2EC] text-[#0F3822] text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0"
                >
                  <span>Detail</span>
                  <ArrowRight class="h-3 w-3" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 7. PAKET KOMBO HEMAT NGOPI (Dinamis dari v2CatalogStorage.ts) -->
      <section v-if="filteredCombos.length > 0" class="space-y-3 pt-1">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-sm font-black text-gray-900 tracking-tight">
              Paket Kombo Hemat
            </h2>
            <p class="text-[11px] text-gray-500">
              Pilihan paket hemat dari katalog Sangray hari ini
            </p>
          </div>
          <div class="h-8 w-8 rounded-full bg-[#E5ECE7] text-[#0F3822] flex items-center justify-center shrink-0">
            <Utensils class="h-4 w-4 stroke-[2]" />
          </div>
        </div>

        <div class="space-y-2.5">
          <div
            v-for="combo in filteredCombos"
            :key="combo.id"
            tabindex="0"
            role="link"
            :aria-label="`Lihat detail menu ${combo.name}`"
            @click="router.push(`/menu/${combo.slug}`)"
            @keydown.enter="router.push(`/menu/${combo.slug}`)"
            class="bg-white rounded-2xl p-3 border border-gray-200/80 shadow-2xs flex items-center gap-3 transition-colors duration-150 hover:shadow-xs hover:border-[#0F3822]/40 group cursor-pointer focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:outline-none select-none"
          >
            <!-- Image with Discount Badge -->
            <div class="relative h-20 w-20 rounded-xl overflow-hidden shrink-0 bg-stone-100">
              <img
                v-if="combo.imagePath"
                :src="combo.imagePath"
                :alt="combo.name"
                width="80"
                height="80"
                class="h-full w-full object-cover group-hover:scale-105 transition-transform duration-200 ease-out"
              />
              <div
                v-else
                class="h-full w-full bg-[#E5ECE7] text-[#0F3822] flex items-center justify-center"
              >
                <Coffee class="h-6 w-6" />
              </div>
              <span
                v-if="getComboDiscountBadge(combo)"
                class="absolute top-1.5 left-1.5 bg-[#8C531B] text-white text-[9px] font-black px-1.5 py-0.5 rounded shadow-xs tracking-tight tabular-nums"
              >
                {{ getComboDiscountBadge(combo) }}
              </span>
            </div>

            <!-- Combo Details -->
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-1.5">
                <h3 class="text-xs font-black text-gray-900 leading-snug truncate group-hover:text-[#0F3822] transition-colors">
                  {{ combo.name }}
                </h3>
                <span
                  v-if="combo.isPreorder"
                  class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-extrabold shrink-0"
                >
                  PO
                </span>
              </div>
              <p class="text-[11px] text-gray-500 line-clamp-1 mt-0.5">
                {{ combo.description }}
              </p>
              <div class="flex items-center justify-between mt-2.5 gap-2">
                <div class="flex flex-col">
                  <span
                    v-if="combo.originalPrice && combo.originalPrice > combo.price"
                    class="text-[10px] text-gray-400 line-through tabular-nums"
                  >
                    {{ formatRupiah(BigInt(combo.originalPrice)) }}
                  </span>
                  <span class="text-sm font-black text-gray-900 tabular-nums leading-none">
                    {{ formatRupiah(BigInt(combo.price)) }}
                  </span>
                </div>

                <button
                  type="button"
                  @click.stop="handleOrderCombo(combo)"
                  class="h-8 px-3.5 rounded-full text-xs font-bold transition-transform duration-150 cursor-pointer active:scale-95 shadow-2xs flex items-center gap-1 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
                  :class="
                    addedComboId === combo.id
                      ? 'bg-emerald-700 text-white'
                      : 'bg-[#0F3822] text-white hover:bg-[#18492E]'
                  "
                  :aria-label="`Pesan ${combo.name}`"
                >
                  <Check v-if="addedComboId === combo.id" class="h-3 w-3 stroke-[2.5]" />
                  <Plus v-else class="h-3 w-3 stroke-[2.5]" />
                  <span>{{ addedComboId === combo.id ? 'Ditambah' : 'Pesan' }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 8. EMPTY STATE -->
      <div
        v-if="isEmptyResult"
        class="rounded-2xl bg-white border border-gray-200/80 p-6 text-center space-y-2.5 shadow-2xs"
      >
        <p class="text-xs font-bold text-gray-900">Promo atau voucher tidak ditemukan</p>
        <p class="text-[11px] text-gray-500">
          Coba kata kunci lain atau tampilkan semua promo yang tersedia.
        </p>
        <button
          type="button"
          @click="resetPromoFilter"
          class="h-10 px-4 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#18492E] active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          Lihat Semua Promo
        </button>
      </div>

      <!-- 9. SYARAT & KETENTUAN UMUM ACCORDION -->
      <div class="bg-white rounded-2xl border border-gray-200/80 overflow-hidden shadow-2xs select-none">
        <button
          type="button"
          @click="isTermsOpen = !isTermsOpen"
          :aria-expanded="isTermsOpen"
          class="w-full min-h-11 px-4 py-3.5 flex items-center justify-between text-left hover:bg-gray-50/60 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F3822]"
        >
          <div class="flex items-center gap-2">
            <CircleHelp class="h-4 w-4 text-gray-500 stroke-[2]" />
            <span class="text-xs font-bold text-gray-900">Syarat &amp; Ketentuan Promo</span>
          </div>
          <ChevronDown
            class="h-4 w-4 text-gray-400 transition-transform duration-200"
            :class="isTermsOpen ? 'rotate-180' : ''"
          />
        </button>

        <div
          v-show="isTermsOpen"
          class="px-4 pb-4 pt-1 text-[11px] text-gray-600 leading-relaxed space-y-2 border-t border-gray-100"
        >
          <div class="flex items-start gap-2 pt-1">
            <span class="h-1.5 w-1.5 rounded-full bg-gray-400 mt-1.5 shrink-0" />
            <span>Voucher potongan harga dapat digunakan 1 kode per pesanan selama masa berlaku masih aktif.</span>
          </div>
          <div class="flex items-start gap-2">
            <span class="h-1.5 w-1.5 rounded-full bg-gray-400 mt-1.5 shrink-0" />
            <span>Promo bertanda "Bisa Digabung" dapat dikombinasikan dengan diskon metode bayar atau subsidi ongkir otomatis di Checkout.</span>
          </div>
          <div class="flex items-start gap-2">
            <span class="h-1.5 w-1.5 rounded-full bg-gray-400 mt-1.5 shrink-0" />
            <span>Promo paket kombo berlaku untuk layanan Pesan Antar maupun Ambil Sendiri di Sangray Coffee Soreang.</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 10. BOTTOM SHEET DETAIL VOUCHER / PROMO -->
    <VoucherDetailSheet
      v-model:open="isDetailSheetOpen"
      :promo="activeDetailPromo"
      :selected-voucher-code="selectedVoucherCode"
      @select-voucher="handleVoucherSelectedFromSheet"
    />

    <!-- 11. BOTTOM SHEET SEGREGASI KERANJANG (PO vs REGULER) -->
    <BottomSheet
      v-model:open="isCartSegregationSheetOpen"
      title="Ganti Isi Keranjang?"
      description="Menu Pre-Order dan menu Reguler tidak dapat digabung dalam satu pesanan. Ganti keranjang saat ini dengan paket yang baru dipilih?"
      :show-close-button="true"
    >
      <div class="grid grid-cols-2 gap-2.5 pt-2">
        <button
          type="button"
          @click="isCartSegregationSheetOpen = false; pendingCartItem = null"
          class="h-11 rounded-full border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          Batal
        </button>
        <button
          type="button"
          @click="confirmSwitchCart"
          class="h-11 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          Ya, Ganti Keranjang
        </button>
      </div>
    </BottomSheet>

    <!-- 12. FLOATING CART BAR -->
    <FloatingCartBar
      :visible="isCartBarVisible"
      :count="cartCount"
      :item-name="activeCartItemName"
      :item-detail="activeCartItemDetail"
      button-text="Checkout"
      @checkout="handleCheckout"
    />
  </div>
</template>
