<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Coffee,
  Copy,
  Minus,
  Plus,
  Sparkles,
  Tag,
  Ticket,
} from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import { useCartStore } from '@/stores/cart';
import { useToastStore } from '@/stores/toast';
import {
  V2_PROMOS_UPDATED_EVENT,
  V2_SELECTED_VOUCHER_STORAGE_KEY,
  fetchPublicBannerBySlugFromApi,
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
import FloatingCartBar from '@/components/FloatingCartBar.vue';
import BottomSheet from '@/components/BottomSheet.vue';
import VoucherDetailSheet from '@/components/VoucherDetailSheet.vue';
import type { CartItem } from '@/types';

const route = useRoute();
const router = useRouter();
const cartStore = useCartStore();
const toastStore = useToastStore();

const slug = computed(() => String(route.params.slug || ''));
const banner = ref<V2HomeBanner | null>(null);
const isLoadingBanner = ref(true);
const bannerLoadError = ref<string | null>(null);
const allPromos = ref<V2PromoRule[]>([]);
const allProducts = ref<V2CatalogProduct[]>([]);
const allCategories = ref<V2CatalogCategory[]>([]);
const selectedVoucherCode = ref<string | null>(getSelectedCheckoutVoucherCode());

const copiedCode = ref<string | null>(null);
let copyResetTimer: ReturnType<typeof setTimeout> | null = null;

// Detail Voucher Sheet
const isVoucherDetailOpen = ref(false);

// State BottomSheet Kustomisasi Produk Promo
const activeModalProduct = ref<V2CatalogProduct | null>(null);
const activeCartItemId = ref<string | null>(null);
const modalSelectedVariantId = ref<string | null>(null);
const modalSelectedAddonOptionIds = ref<string[]>([]);
const modalQuantity = ref(1);
const modalNote = ref('');

const isCustomizeSheetOpen = computed({
  get: () => Boolean(activeModalProduct.value),
  set: (val: boolean) => {
    if (!val) closeCustomizeModal();
  },
});

// State BottomSheet Segregasi Keranjang
const isCartSegregationSheetOpen = ref(false);
const pendingCartItem = ref<CartItem | null>(null);

const SYNC_KEYS = new Set<string>([
  V2_SELECTED_VOUCHER_STORAGE_KEY,
]);

async function loadCatalogFromApi() {
  try {
    const res = await fetchPublicCatalog({ availableOnly: true });
    allProducts.value = res.products;
    allCategories.value = res.categories;
  } catch {
    allProducts.value = [];
    allCategories.value = [];
  }
}

let detailFetchSeq = 0;

async function loadBannerDetail(silent = false) {
  const reqId = ++detailFetchSeq;
  if (!silent || !banner.value) {
    isLoadingBanner.value = true;
  }
  bannerLoadError.value = null;
  selectedVoucherCode.value = getSelectedCheckoutVoucherCode();

  const [bannerRes, promosRes] = await Promise.allSettled([
    fetchPublicBannerBySlugFromApi(slug.value),
    fetchPublicPromosFromApi(),
  ]);

  if (reqId !== detailFetchSeq) return;

  if (bannerRes.status === 'fulfilled') {
    banner.value = bannerRes.value;
  } else {
    banner.value = null;
    bannerLoadError.value =
      bannerRes.reason instanceof Error && bannerRes.reason.message
        ? bannerRes.reason.message
        : 'Gagal memuat detail promo dari server. Periksa koneksi internet Anda.';
  }

  if (promosRes.status === 'fulfilled') {
    allPromos.value = promosRes.value;
  }

  isLoadingBanner.value = false;
}

function handleStorageSync(event: StorageEvent) {
  if (event.key === null || SYNC_KEYS.has(event.key)) {
    selectedVoucherCode.value = getSelectedCheckoutVoucherCode();
  }
}

function handleFocusRefresh() {
  void loadBannerDetail(true);
}

watch(slug, () => {
  window.scrollTo({ top: 0, behavior: 'instant' });
  void loadBannerDetail();
});

onMounted(() => {
  window.scrollTo({ top: 0, behavior: 'instant' });
  void loadBannerDetail();
  void loadCatalogFromApi();
  window.addEventListener(V2_PROMOS_UPDATED_EVENT, handleFocusRefresh);
  window.addEventListener('storage', handleStorageSync);
  window.addEventListener('focus', handleFocusRefresh);
});

onUnmounted(() => {
  window.removeEventListener(V2_PROMOS_UPDATED_EVENT, handleFocusRefresh);
  window.removeEventListener('storage', handleStorageSync);
  window.removeEventListener('focus', handleFocusRefresh);
  if (copyResetTimer !== null) {
    clearTimeout(copyResetTimer);
    copyResetTimer = null;
  }
});

const linkedPromoRule = computed<V2PromoRule | null>(() => {
  const code = banner.value?.promoCode?.trim().toUpperCase();
  if (code) {
    const byCode = allPromos.value.find(
      (p) => p.code.trim().toUpperCase() === code && isPromoCurrentlyUsable(p),
    );
    if (byCode) return byCode;
  }
  const promotionIds = banner.value?.promotionIds;
  if (Array.isArray(promotionIds) && promotionIds.length > 0) {
    return (
      allPromos.value.find(
        (p) => promotionIds.includes(p.id) && isPromoCurrentlyUsable(p),
      ) ?? null
    );
  }
  return null;
});

const isLinkedVoucherSelected = computed(() => {
  const code = (linkedPromoRule.value?.code || banner.value?.promoCode || '').trim().toUpperCase();
  if (!code || !selectedVoucherCode.value) return false;
  return selectedVoucherCode.value.trim().toUpperCase() === code;
});

const promoProducts = computed<V2CatalogProduct[]>(() => {
  const activeAvail = allProducts.value.filter((p) => p.isActive && p.isAvailable);
  const linkedProductIds = banner.value?.productIds;
  if (Array.isArray(linkedProductIds) && linkedProductIds.length > 0) {
    const byRelation = activeAvail.filter((p) => linkedProductIds.includes(p.id));
    if (byRelation.length > 0) return byRelation;
  }
  const comboCategoryIds = new Set(
    allCategories.value
      .filter((c) => /paket|kombo|combo/i.test(`${c.slug} ${c.name}`))
      .map((c) => c.id),
  );
  const discountedOrCombo = activeAvail.filter(
    (p) =>
      (p.originalPrice !== null && p.originalPrice > p.price) ||
      (p.categoryId !== null && comboCategoryIds.has(p.categoryId)) ||
      /kombo|paket|combo/i.test(`${p.name} ${p.tag || ''}`),
  );
  if (discountedOrCombo.length > 0) return discountedOrCombo;
  return activeAvail.filter((p) => p.isBestSeller).slice(0, 6);
});

const heroThemeClass = computed(() => {
  switch (banner.value?.theme) {
    case 'espresso':
      return 'bg-gradient-to-br from-[#2A2018] via-[#382A1F] to-[#1D150F]';
    case 'sage':
      return 'bg-gradient-to-br from-[#1A4B31] via-[#1E5739] to-[#103320]';
    default:
      return 'bg-gradient-to-br from-[#0F3822] via-[#134329] to-[#092416]';
  }
});

const showTargetPathCta = computed(() => {
  if (!banner.value) return false;
  const target = banner.value.targetPath;
  return Boolean(target && target !== `/promo/${banner.value.slug}` && target !== '/promo');
});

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

async function copyVoucherCode(code: string) {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(code);
    } else {
      throw new Error('Clipboard API unavailable');
    }
  } catch {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = code;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    } catch {
      // Abaikan
    }
  }
  copiedCode.value = code;
  toastStore.copied(`Kode ${code} tersalin`);
  if (copyResetTimer !== null) clearTimeout(copyResetTimer);
  copyResetTimer = setTimeout(() => {
    if (copiedCode.value === code) copiedCode.value = null;
    copyResetTimer = null;
  }, 2500);
}

function handleToggleUseVoucher(code: string) {
  const normalized = code.trim().toUpperCase();
  if (isLinkedVoucherSelected.value) {
    const res = saveSelectedCheckoutVoucherCode(null);
    if (!res.ok) {
      toastStore.error('Gagal melepas voucher', 'Penyimpanan perangkat tidak tersedia.');
      return;
    }
    selectedVoucherCode.value = null;
    toastStore.success('Voucher dilepas', `Kode ${normalized} tidak lagi dipasang.`);
    return;
  }

  if (!linkedPromoRule.value || !isPromoCurrentlyUsable(linkedPromoRule.value)) {
    toastStore.error('Voucher tidak berlaku', 'Promo ini sudah berakhir atau tidak aktif.');
    return;
  }

  const res = saveSelectedCheckoutVoucherCode(normalized);
  if (!res.ok) {
    toastStore.error('Gagal memasang voucher', 'Penyimpanan perangkat penuh.');
    return;
  }
  selectedVoucherCode.value = normalized;
  toastStore.success(
    `Voucher ${normalized} dipakai`,
    cartStore.totalItemsCount > 0
      ? 'Otomatis diterapkan saat lanjut ke Checkout.'
      : 'Siap otomatis diterapkan di halaman Checkout.',
  );
}

function getProductCartCount(productId: string): number {
  return cartStore.items
    .filter((i) => i.productId === productId)
    .reduce((sum, i) => sum + i.quantity, 0);
}

function openCustomizeModal(product: V2CatalogProduct) {
  activeModalProduct.value = product;
  const existingItem = cartStore.items.find((i) => i.productId === product.id);
  const availableVariants = (product.variants || []).filter((v) => v.isAvailable);

  if (existingItem) {
    activeCartItemId.value = existingItem.cartItemId;
    modalSelectedVariantId.value =
      existingItem.variantId ?? (availableVariants.length > 0 ? availableVariants[0].id : null);
    modalSelectedAddonOptionIds.value = existingItem.selectedAddons.map((a) => a.optionId);
    modalQuantity.value = existingItem.quantity;
    modalNote.value = existingItem.note || '';
  } else {
    activeCartItemId.value = null;
    modalSelectedVariantId.value = availableVariants.length > 0 ? availableVariants[0].id : null;
    const defaultAddonIds: string[] = [];
    for (const grp of product.addonGroups || []) {
      if (grp.isActive && grp.minSelections > 0) {
        const avail = (grp.options || []).filter((o) => o.isAvailable);
        for (let i = 0; i < Math.min(grp.minSelections, avail.length); i++) {
          defaultAddonIds.push(avail[i].id);
        }
      }
    }
    modalSelectedAddonOptionIds.value = defaultAddonIds;
    modalQuantity.value = 1;
    modalNote.value = '';
  }
}

function closeCustomizeModal() {
  activeModalProduct.value = null;
  activeCartItemId.value = null;
}

function handleProductAction(product: V2CatalogProduct) {
  const hasVariants = (product.variants || []).some((v) => v.isAvailable);
  const hasAddons = (product.addonGroups || []).some(
    (g) => g.isActive && (g.options || []).some((o) => o.isAvailable),
  );
  if (hasVariants || hasAddons) {
    openCustomizeModal(product);
    return;
  }

  const newItem: CartItem = {
    cartItemId: `promo-${product.id}-${Date.now()}`,
    productId: product.id,
    productSlug: product.slug,
    productName: product.name,
    basePrice: BigInt(product.price),
    variantAdjustment: 0n,
    selectedAddons: [],
    unitPrice: BigInt(product.price),
    quantity: 1,
    isPreorder: product.isPreorder,
    preorderLeadDays: product.preorderLeadDays,
    preorderNote: product.preorderNote ?? undefined,
  };

  const check = cartStore.canAddItem(newItem);
  if (!check.allowed) {
    pendingCartItem.value = newItem;
    isCartSegregationSheetOpen.value = true;
    return;
  }
  const addRes = cartStore.addItem(newItem);
  if (!addRes.ok) {
    toastStore.error('Keranjang penuh', 'Maksimal 50 baris item dalam satu pesanan.');
    return;
  }
  if (addRes.clamped) {
    toastStore.success('Batas jumlah tercapai', 'Maksimal 50 pcs per item di keranjang.');
  } else {
    toastStore.success('Ditambahkan ke keranjang', product.name);
  }
}

const activeModalAddonGroups = computed(() => {
  const prod = activeModalProduct.value;
  if (!prod) return [];
  const hasVariants = (prod.variants || []).length > 0;
  return [...(prod.addonGroups || [])].filter((g) => {
    if (g.isActive === false) return false;
    if (hasVariants && g.visibleVariantIds && g.visibleVariantIds.length > 0) {
      return Boolean(modalSelectedVariantId.value && g.visibleVariantIds.includes(modalSelectedVariantId.value));
    }
    return true;
  });
});

const modalUnitPrice = computed<bigint>(() => {
  if (!activeModalProduct.value) return 0n;
  const base = BigInt(activeModalProduct.value.price);
  let variantAdj = 0n;
  if (modalSelectedVariantId.value) {
    const v = (activeModalProduct.value.variants || []).find(
      (x) => x.id === modalSelectedVariantId.value,
    );
    if (v) variantAdj = BigInt(v.priceAdjustment);
  }
  let addonsPrice = 0n;
  for (const grp of activeModalProduct.value.addonGroups || []) {
    for (const opt of grp.options || []) {
      if (modalSelectedAddonOptionIds.value.includes(opt.id)) {
        addonsPrice += BigInt(opt.price);
      }
    }
  }
  return base + variantAdj + addonsPrice;
});

function toggleAddonOption(groupId: string, optionId: string, maxSelections: number) {
  if (!activeModalProduct.value) return;
  const grp = (activeModalProduct.value.addonGroups || []).find((g) => g.id === groupId);
  if (!grp) return;

  const groupOptionIds = (grp.options || []).map((o) => o.id);
  const selectedInGroup = modalSelectedAddonOptionIds.value.filter((id) =>
    groupOptionIds.includes(id),
  );

  if (modalSelectedAddonOptionIds.value.includes(optionId)) {
    modalSelectedAddonOptionIds.value = modalSelectedAddonOptionIds.value.filter(
      (id) => id !== optionId,
    );
  } else if (maxSelections === 1) {
    modalSelectedAddonOptionIds.value = modalSelectedAddonOptionIds.value
      .filter((id) => !groupOptionIds.includes(id))
      .concat(optionId);
  } else if (selectedInGroup.length < maxSelections) {
    modalSelectedAddonOptionIds.value.push(optionId);
  }
}

function saveModalToCart() {
  if (!activeModalProduct.value) return;
  const prod = activeModalProduct.value;

  if (!(activeCartItemId.value && modalQuantity.value <= 0)) {
    for (const grp of activeModalAddonGroups.value) {
      if (grp.minSelections > 0) {
        const availIds = new Set((grp.options || []).filter((o) => o.isAvailable !== false).map((o) => o.id));
        const chosenCount = modalSelectedAddonOptionIds.value.filter((id) => availIds.has(id)).length;
        if (chosenCount < grp.minSelections) {
          toastStore.error('Pilihan belum lengkap', `Silakan lengkapi pilihan "${grp.name}".`);
          return;
        }
      }
    }
  }

  let variantName: string | undefined;
  let variantAdjustment = 0n;
  if (modalSelectedVariantId.value) {
    const v = (prod.variants || []).find((x) => x.id === modalSelectedVariantId.value);
    if (v) {
      variantName = v.name;
      variantAdjustment = BigInt(v.priceAdjustment);
    }
  }

  const selectedAddons: CartItem['selectedAddons'] = [];
  for (const grp of activeModalAddonGroups.value) {
    for (const opt of grp.options || []) {
      if (opt.isAvailable !== false && modalSelectedAddonOptionIds.value.includes(opt.id)) {
        selectedAddons.push({
          optionId: opt.id,
          groupName: grp.name,
          name: opt.name,
          price: BigInt(opt.price),
        });
      }
    }
  }

  if (activeCartItemId.value && modalQuantity.value <= 0) {
    cartStore.removeItem(activeCartItemId.value);
    closeCustomizeModal();
    return;
  }

  const item: CartItem = {
    cartItemId:
      activeCartItemId.value || `promo-${prod.id}-${Date.now()}`,
    productId: prod.id,
    productSlug: prod.slug,
    productName: prod.name,
    basePrice: BigInt(prod.price),
    variantId: modalSelectedVariantId.value || undefined,
    variantName,
    variantAdjustment,
    selectedAddons,
    unitPrice: modalUnitPrice.value,
    quantity: Math.min(50, Math.max(1, modalQuantity.value)),
    note: modalNote.value.trim().slice(0, 200) || undefined,
    isPreorder: prod.isPreorder,
    preorderLeadDays: prod.preorderLeadDays,
    preorderNote: prod.preorderNote ?? undefined,
  };

  const check = cartStore.canAddItem(item);
  if (!check.allowed) {
    pendingCartItem.value = item;
    isCartSegregationSheetOpen.value = true;
    closeCustomizeModal();
    return;
  }

  if (activeCartItemId.value) {
    cartStore.updateItem(activeCartItemId.value, item);
    toastStore.success('Keranjang diperbarui', prod.name);
  } else {
    const addRes = cartStore.addItem(item);
    if (!addRes.ok) {
      toastStore.error('Keranjang penuh', 'Maksimal 50 baris item dalam satu pesanan.');
      return;
    }
    if (addRes.clamped) {
      toastStore.success('Batas jumlah tercapai', 'Maksimal 50 pcs per item di keranjang.');
    } else {
      toastStore.success('Keranjang diperbarui', prod.name);
    }
  }
  closeCustomizeModal();
}

function handleBack() {
  if (typeof window !== 'undefined' && window.history.length > 1) {
    router.back();
  } else {
    router.push('/promo');
  }
}

function confirmSwitchCart() {
  if (pendingCartItem.value) {
    const prodName = pendingCartItem.value.productName;
    cartStore.replaceCartWith(pendingCartItem.value);
    pendingCartItem.value = null;
    toastStore.success('Keranjang diganti', `${prodName} masuk ke keranjang.`);
  }
  isCartSegregationSheetOpen.value = false;
}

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
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 pb-36 max-w-md mx-auto relative select-none">
    <!-- 1. HEADER SUB-NAVIGASI -->
    <header class="sticky top-0 z-40 px-4 py-3 bg-[#F3F7F4]/95 backdrop-blur-md border-b border-[#DFE7E1] flex items-center justify-between gap-3">
      <button
        type="button"
        @click="handleBack"
        class="h-10 px-3.5 rounded-full bg-white border border-gray-200/90 text-xs font-bold text-gray-700 flex items-center gap-1.5 hover:bg-gray-50 active:scale-95 transition-transform duration-150 cursor-pointer shadow-2xs shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <ArrowLeft class="h-3.5 w-3.5" />
        <span>Kembali</span>
      </button>

      <h1 class="text-sm font-black tracking-tight text-gray-900 truncate">Detail Promo</h1>

      <div class="w-[88px] shrink-0" aria-hidden="true" />
    </header>

    <main class="px-4 pt-4 space-y-4">
      <!-- 2A. LOADING SKELETON -->
      <div v-if="isLoadingBanner" class="space-y-4 animate-pulse" aria-label="Memuat detail promo">
        <div class="h-44 rounded-3xl bg-gray-200/80" />
        <div class="h-28 rounded-3xl bg-white border border-gray-100" />
      </div>

      <!-- 2B. ERROR STATE -->
      <div
        v-else-if="bannerLoadError"
        class="rounded-3xl bg-white border border-rose-200/80 p-6 text-center space-y-3 shadow-2xs"
      >
        <div class="h-12 w-12 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto">
          <AlertCircle class="h-6 w-6" />
        </div>
        <div class="space-y-1">
          <p class="text-sm font-black text-gray-900">Gagal memuat detail promo</p>
          <p class="text-xs text-gray-500 leading-relaxed">{{ bannerLoadError }}</p>
        </div>
        <div class="flex items-center justify-center gap-2 pt-1">
          <button
            type="button"
            @click="loadBannerDetail()"
            class="h-10 px-4 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            Coba Lagi
          </button>
          <button
            type="button"
            @click="router.push('/promo')"
            class="h-10 px-4 rounded-full border border-gray-200 bg-white text-gray-700 text-xs font-bold hover:bg-gray-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            Semua Promo
          </button>
        </div>
      </div>

      <!-- 2C. NOT-FOUND STATE -->
      <div
        v-else-if="!banner"
        class="rounded-3xl bg-white border border-gray-200/80 p-6 text-center space-y-3 shadow-2xs"
      >
        <div class="h-12 w-12 rounded-2xl bg-[#EAF2EC] text-[#0F3822] flex items-center justify-center mx-auto">
          <AlertCircle class="h-6 w-6" />
        </div>
        <div class="space-y-1">
          <p class="text-sm font-black text-gray-900">Kampanye promo tidak ditemukan</p>
          <p class="text-xs text-gray-500 leading-relaxed">
            Promo yang kamu cari mungkin sudah berakhir atau tautannya berubah.
          </p>
        </div>
        <div class="flex items-center justify-center gap-2 pt-1">
          <button
            type="button"
            @click="router.push('/promo')"
            class="h-10 px-4 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            Lihat Semua Promo
          </button>
          <button
            type="button"
            @click="router.push('/')"
            class="h-10 px-4 rounded-full border border-gray-200 bg-white text-gray-700 text-xs font-bold hover:bg-gray-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            Beranda
          </button>
        </div>
      </div>

      <!-- 3. KONTEN DETAIL PROMO -->
      <template v-else>
        <!-- Hero Banner Promo -->
        <section
          class="relative rounded-3xl overflow-hidden text-white shadow-md min-h-44 flex flex-col justify-between p-5"
          :class="heroThemeClass"
        >
          <div
            aria-hidden="true"
            class="absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/[0.07] pointer-events-none"
          />
          <div
            aria-hidden="true"
            class="absolute right-10 -bottom-12 h-28 w-28 rounded-full border border-white/10 pointer-events-none"
          />

          <div class="relative z-10 flex items-center justify-between gap-2">
            <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-[#0F3822] text-[10px] font-black">
              <Sparkles class="h-3 w-3" />
              <span>{{ banner.badge }}</span>
            </span>
          </div>

          <div class="relative z-10 mt-4 space-y-1.5">
            <h2 class="text-lg font-black leading-snug">{{ banner.title }}</h2>
            <p v-if="banner.subtitle" class="text-xs text-white/85 leading-relaxed">
              {{ banner.subtitle }}
            </p>
            <div v-if="showTargetPathCta" class="pt-2">
              <button
                type="button"
                @click="router.push(banner.targetPath)"
                class="h-9 px-4 rounded-full bg-white text-[#0F3822] text-xs font-extrabold inline-flex items-center gap-1.5 hover:bg-emerald-50 active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                <span>{{ banner.ctaText }}</span>
                <ArrowRight class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>

        <!-- Kartu Kode Voucher Terkait (Jika banner.promoCode terisi) -->
        <section v-if="banner.promoCode" class="space-y-2.5">
          <div class="flex items-center justify-between px-0.5">
            <div class="flex items-center gap-1.5">
              <Tag class="h-3.5 w-3.5 text-amber-600" />
              <h3 class="text-xs font-black text-gray-900">Voucher Promo Terkait</h3>
            </div>
            <button
              v-if="linkedPromoRule"
              type="button"
              @click="isVoucherDetailOpen = true"
              class="text-[11px] font-extrabold text-[#0F3822] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] rounded"
            >
              Lihat S&amp;K
            </button>
          </div>

          <div class="rounded-3xl border border-dashed border-amber-300 bg-amber-50/70 p-4 space-y-3">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="px-2.5 py-0.5 rounded-md bg-amber-600 text-white font-mono text-xs font-black tracking-wider select-text">
                    {{ banner.promoCode }}
                  </span>
                  <span
                    v-if="linkedPromoRule"
                    class="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px] font-bold tabular-nums"
                  >
                    {{ formatPromoBenefit(linkedPromoRule) }}
                  </span>
                </div>
                <p class="text-xs font-black text-gray-900">
                  {{ linkedPromoRule ? linkedPromoRule.title : `Kode promo ${banner.promoCode}` }}
                </p>
                <p v-if="linkedPromoRule" class="text-[11px] text-gray-600 leading-relaxed">
                  {{ linkedPromoRule.description }}
                </p>
                <div v-if="linkedPromoRule" class="flex items-center gap-2 text-[10px] font-semibold text-gray-500 tabular-nums flex-wrap pt-0.5">
                  <span>
                    {{
                      linkedPromoRule.minSubtotal > 0
                        ? `Min. belanja ${formatRupiah(BigInt(linkedPromoRule.minSubtotal))}`
                        : 'Tanpa min. belanja'
                    }}
                  </span>
                  <span>•</span>
                  <span class="inline-flex items-center gap-1">
                    <Calendar class="h-3 w-3" />
                    <span>{{ formatValidUntil(linkedPromoRule.validUntil) }}</span>
                  </span>
                </div>
              </div>
            </div>

            <div class="flex items-center gap-2">
              <button
                type="button"
                @click="copyVoucherCode(banner.promoCode)"
                class="h-10 px-3.5 rounded-2xl bg-white border border-amber-300 text-amber-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-amber-50 active:scale-95 transition-transform duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              >
                <Check v-if="copiedCode === banner.promoCode" class="h-3.5 w-3.5 text-emerald-600" />
                <Copy v-else class="h-3.5 w-3.5" />
                <span>{{ copiedCode === banner.promoCode ? 'Tersalin' : 'Salin' }}</span>
              </button>

              <button
                type="button"
                @click="handleToggleUseVoucher(banner.promoCode)"
                class="flex-1 h-10 px-4 rounded-2xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
                :class="
                  isLinkedVoucherSelected
                    ? 'bg-emerald-100 text-[#0F3822] border border-emerald-300'
                    : 'bg-[#0F3822] text-white hover:bg-[#174E31]'
                "
              >
                <Check v-if="isLinkedVoucherSelected" class="h-4 w-4 stroke-[2.5]" />
                <Ticket v-else class="h-4 w-4" />
                <span>{{ isLinkedVoucherSelected ? 'Voucher Dipakai' : 'Pakai Voucher' }}</span>
              </button>
            </div>
          </div>
        </section>

        <!-- Daftar Menu Promo / Pilihan Katalog -->
        <section v-if="promoProducts.length > 0" class="space-y-3">
          <div class="flex items-center justify-between px-0.5">
            <h3 class="text-xs font-black text-gray-900">Menu Pilihan Promo</h3>
            <span class="text-[10px] font-semibold text-gray-400 tabular-nums">
              {{ promoProducts.length }} menu
            </span>
          </div>

          <div
            v-for="prod in promoProducts"
            :key="prod.id"
            class="rounded-3xl bg-white border border-gray-200/80 p-3.5 flex items-center gap-3 shadow-2xs"
          >
            <img
              v-if="prod.imagePath"
              :src="prod.imagePath"
              :alt="prod.name"
              width="72"
              height="72"
              class="h-18 w-18 rounded-2xl object-cover bg-gray-100 shrink-0"
            />
            <div
              v-else
              class="h-18 w-18 rounded-2xl bg-[#E5ECE7] text-[#0F3822] flex items-center justify-center shrink-0"
            >
              <Coffee class="h-6 w-6" />
            </div>

            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex items-center gap-1.5">
                <p class="text-xs font-black text-gray-900 truncate">{{ prod.name }}</p>
                <span
                  v-if="prod.isPreorder"
                  class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-extrabold shrink-0"
                >
                  PO
                </span>
              </div>
              <p v-if="prod.description" class="text-[11px] text-gray-500 line-clamp-2 leading-snug">
                {{ prod.description }}
              </p>
              <div class="flex items-center justify-between gap-2 pt-1">
                <div class="flex flex-col">
                  <span
                    v-if="prod.originalPrice && prod.originalPrice > prod.price"
                    class="text-[10px] text-gray-400 line-through tabular-nums"
                  >
                    {{ formatRupiah(BigInt(prod.originalPrice)) }}
                  </span>
                  <span class="text-xs font-black text-[#0F3822] tabular-nums">
                    {{ formatRupiah(BigInt(prod.price)) }}
                  </span>
                </div>
                <button
                  type="button"
                  @click="handleProductAction(prod)"
                  class="h-8 px-3 rounded-full text-[11px] font-bold inline-flex items-center gap-1 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
                  :class="
                    getProductCartCount(prod.id) > 0
                      ? 'bg-[#E5ECE7] text-[#0F3822]'
                      : 'bg-[#0F3822] text-white hover:bg-[#174E31] active:scale-95'
                  "
                >
                  <Plus class="h-3.5 w-3.5" />
                  <span>
                    {{
                      getProductCartCount(prod.id) > 0
                        ? `${getProductCartCount(prod.id)} di Keranjang`
                        : 'Tambah'
                    }}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </template>
    </main>

    <!-- Floating Cart Bar -->
    <FloatingCartBar
      :visible="cartStore.totalItemsCount > 0"
      :count="cartStore.totalItemsCount"
      :item-name="activeCartItemName"
      :item-detail="activeCartItemDetail"
      @checkout="router.push('/checkout')"
    />

    <!-- Bottom Sheet Detail Voucher Terkait -->
    <VoucherDetailSheet
      v-model:open="isVoucherDetailOpen"
      :promo="linkedPromoRule"
      :selected-voucher-code="selectedVoucherCode"
      @select-voucher="selectedVoucherCode = $event"
    />

    <!-- BOTTOM SHEET: KUSTOMISASI PRODUK PROMO (Standar BottomSheet) -->
    <BottomSheet
      v-model:open="isCustomizeSheetOpen"
      :title="activeModalProduct?.name || 'Kustomisasi Menu'"
      :description="formatRupiah(modalUnitPrice)"
      :show-close-button="true"
      close-label="Tutup kustomisasi"
      max-height-class="max-h-[85dvh]"
    >
      <div v-if="activeModalProduct" class="space-y-4 px-0.5 py-1">
        <div v-if="(activeModalProduct.variants || []).length > 0" class="space-y-2">
          <p class="text-[11px] font-bold text-gray-700">Pilih Varian</p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="v in activeModalProduct.variants"
              :key="v.id"
              type="button"
              :disabled="!v.isAvailable"
              @click="modalSelectedVariantId = v.id"
              class="min-h-10 px-3.5 py-2 rounded-2xl border text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              :class="
                modalSelectedVariantId === v.id
                  ? 'bg-[#0F3822] border-[#0F3822] text-white'
                  : 'bg-[#F7FAF8] border-gray-200 text-gray-700'
              "
            >
              {{ v.name }}
            </button>
          </div>
        </div>

        <div
          v-for="grp in activeModalAddonGroups"
          :key="grp.id"
          class="space-y-2"
        >
          <p class="text-[11px] font-bold text-gray-700">
            {{ grp.name }}
            <span class="text-gray-400 font-medium">(Maks. {{ grp.maxSelections }})</span>
          </p>
          <div class="space-y-1.5">
            <button
              v-for="opt in grp.options || []"
              :key="opt.id"
              type="button"
              :disabled="!opt.isAvailable"
              @click="toggleAddonOption(grp.id, opt.id, grp.maxSelections)"
              class="w-full min-h-11 px-3.5 py-2.5 rounded-2xl border flex items-center justify-between text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              :class="
                modalSelectedAddonOptionIds.includes(opt.id)
                  ? 'bg-[#F0F5F2] border-[#0F3822] text-[#0F3822]'
                  : 'bg-white border-gray-200 text-gray-700'
              "
            >
              <span>{{ opt.name }}</span>
              <span class="tabular-nums">+{{ formatRupiah(BigInt(opt.price)) }}</span>
            </button>
          </div>
        </div>

        <div>
          <label for="promo-note" class="block text-[11px] font-bold text-gray-700 mb-1">
            Catatan (Opsional)
          </label>
          <input
            id="promo-note"
            v-model="modalNote"
            type="text"
            maxlength="200"
            placeholder="Contoh: Less sugar / catatan dapur..."
            class="w-full h-11 px-3.5 rounded-2xl bg-[#F0F5F2] border border-[#E2ECE5] text-xs font-semibold focus:outline-none focus:bg-white focus:border-[#0F3822]/40 focus:ring-4 focus:ring-[#0F3822]/10"
          />
        </div>
      </div>

      <template #footer>
        <div
          v-if="activeModalProduct"
          class="pt-4 mt-3 border-t border-gray-100 flex items-center gap-3"
        >
          <div class="h-11 px-2.5 rounded-full border border-gray-200 flex items-center gap-3">
            <button
              type="button"
              aria-label="Kurangi jumlah"
              @click="modalQuantity = Math.max(activeCartItemId ? 0 : 1, modalQuantity - 1)"
              class="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            >
              <Minus class="h-3.5 w-3.5" />
            </button>
            <span class="text-xs font-black tabular-nums w-4 text-center">{{ modalQuantity }}</span>
            <button
              type="button"
              aria-label="Tambah jumlah"
              :disabled="modalQuantity >= 50"
              @click="modalQuantity = Math.min(50, modalQuantity + 1)"
              class="h-8 w-8 rounded-full bg-[#0F3822] text-white flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            >
              <Plus class="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            @click="saveModalToCart"
            class="flex-1 h-11 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-[0.98] transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            {{ activeCartItemId ? 'Simpan Perubahan' : 'Tambah ke Keranjang' }}
          </button>
        </div>
      </template>
    </BottomSheet>

    <!-- BOTTOM SHEET: SEGREGASI KERANJANG (Standar BottomSheet) -->
    <BottomSheet
      v-model:open="isCartSegregationSheetOpen"
      title="Ganti Isi Keranjang?"
      description="Menu Pre-Order dan menu Reguler tidak dapat digabung dalam satu pesanan. Ganti keranjang saat ini dengan menu yang baru dipilih?"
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
  </div>
</template>
