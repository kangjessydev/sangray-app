<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { formatRupiah } from '../api/client';
import { useCartStore, type CartSegregationReason } from '../stores/cart';
import { useToastStore } from '../stores/toast';
import { SANGRAY_CAFE_COORDS, useLocationStore } from '../stores/location';
import { useGuestProfileStore } from '../stores/guestProfile';
import type { CartItem } from '../types';
import {
  fetchOperationalSettingsFromApi,
  loadBusinessProfile,
  loadDeliveryOperations,
} from '../utils/operationalStorage';
import {
  loadV2FavoriteProductSlugs,
  V2_FAVORITES_STORAGE_KEY,
  V2_FAVORITES_UPDATED_EVENT,
} from '../utils/catalogStorage';
import {
  fetchPublicCatalog,
  type V2CatalogCategory,
  type V2CatalogProduct,
} from '../utils/catalogApi';
import {
  fetchPublicPromosFromApi,
  getSelectedCheckoutVoucherCode,
  isPromoCurrentlyUsable,
  saveSelectedCheckoutVoucherCode,
  V2_PROMOS_UPDATED_EVENT,
  V2_SELECTED_VOUCHER_STORAGE_KEY,
  type V2PromoRule,
} from '../utils/promoStorage';
import {
  AlertCircle,
  Check,
  CreditCard,
  Heart,
  MapPin,
  Plus,
  Search,
  Star,
  Store,
  Tag,
  Ticket,
  Truck,
  UserRound,
} from 'lucide-vue-next';
import AppHeader from '../components/AppHeader.vue';
import FulfillmentSwitcher from '../components/FulfillmentSwitcher.vue';
import HomeBannerCarousel from '../components/HomeBannerCarousel.vue';
import FloatingCartBar from '../components/FloatingCartBar.vue';
import BottomSheet from '../components/BottomSheet.vue';
import VoucherDetailSheet from '../components/VoucherDetailSheet.vue';

const AddressMapSheet = defineAsyncComponent(
  () => import('../components/AddressMapSheet.vue'),
);

const router = useRouter();
const cartStore = useCartStore();
const toastStore = useToastStore();
const locationStore = useLocationStore();
const guestProfileStore = useGuestProfileStore();

const toSafeBigInt = (val: unknown): bigint => BigInt(Math.max(0, Math.round(Number(val) || 0)));

// State Switcher: Pesan Antar vs Ambil Sendiri (tersinkron ke guestProfileStore)
const orderType = computed<'delivery' | 'pickup'>({
  get: () => guestProfileStore.preferredOrderType,
  set: (val) => guestProfileStore.setPreferredOrderType(val),
});

// State Search Bar Cepat
const quickSearch = ref('');

function handleQuickSearchSubmit() {
  const q = quickSearch.value.trim();
  if (q) {
    router.push({ path: '/menu', query: { q } });
  } else {
    router.push({ path: '/menu', query: { search: '1' } });
  }
}

// State Lokasi Guest & Sheet Peta
const isAddressSheetOpen = ref(false);

const displayGuestAddress = computed(() => {
  const fromLoc = (locationStore.userAddress || '').trim();
  if (fromLoc) return fromLoc;
  const fromProfile = (guestProfileStore.profile.address || '').trim();
  if (fromProfile) return fromProfile;
  return '';
});

const deliveryDistanceLabel = computed(() => {
  const distM = locationStore.straightLineDistanceM;
  if (typeof distM !== 'number' || !Number.isFinite(distM)) return '';
  if (distM < 1000) return `${distM} m dari outlet`;
  return `${(distM / 1000).toFixed(1)} km dari outlet`;
});

const greetingLabel = computed(() => {
  const name = (guestProfileStore.profile.name || '').trim();
  return name ? `Halo, ${name}` : 'Pesan tanpa login';
});

function handleConfirmAddress(payload: { address: string; latitude: number; longitude: number }) {
  locationStore.setLocation(payload.latitude, payload.longitude, payload.address);
  guestProfileStore.updateProfile({
    address: payload.address,
    latitude: payload.latitude,
    longitude: payload.longitude,
  });
  toastStore.success('Lokasi pengantaran disimpan', payload.address);
}

// Sumber Data Dinamis (Katalog PostgreSQL API, Favorit & Promo)
const rawCategories = ref<V2CatalogCategory[]>([]);
const rawProducts = ref<V2CatalogProduct[]>([]);
const catalogLoading = ref(true);
const catalogError = ref<string | null>(null);
const favoriteSlugs = ref<string[]>(loadV2FavoriteProductSlugs());
const rawPromos = ref<V2PromoRule[]>([]);
const selectedVoucherCode = ref<string | null>(getSelectedCheckoutVoucherCode());
const businessProfile = ref(loadBusinessProfile());
const deliveryOps = ref(loadDeliveryOperations());

const pickupOutletLabel = computed(() => {
  const store = businessProfile.value.storeName.trim();
  const branch = businessProfile.value.branchName.trim();
  if (store && branch) return `${store} • ${branch}`;
  return store || branch || 'Sangray Soreang';
});

const pickupOutletAddress = computed(
  () => businessProfile.value.outletAddress.trim() || SANGRAY_CAFE_COORDS.address,
);

async function loadCatalogFromApi(silent = false) {
  if (!silent || rawProducts.value.length === 0) {
    catalogLoading.value = true;
  }
  if (!silent) {
    catalogError.value = null;
  }
  try {
    const res = await fetchPublicCatalog();
    rawCategories.value = res.categories;
    rawProducts.value = res.products;
    catalogError.value = null;
  } catch (err) {
    if (!silent || rawProducts.value.length === 0) {
      catalogError.value =
        err instanceof Error && err.message
          ? err.message
          : 'Gagal memuat katalog menu dari server. Periksa koneksi internet Anda.';
    }
  } finally {
    catalogLoading.value = false;
  }
}

async function loadPromosFromApi() {
  try {
    rawPromos.value = await fetchPublicPromosFromApi();
  } catch {
    // Sembunyi rapi jika promo gagal dimuat dari server
  }
}

function refreshLocalPrefs() {
  favoriteSlugs.value = loadV2FavoriteProductSlugs();
  selectedVoucherCode.value = getSelectedCheckoutVoucherCode();
}

function handlePromosRefresh() {
  refreshLocalPrefs();
  void loadPromosFromApi();
}

let lastForegroundSyncAt = 0;

function handleForegroundRevalidate() {
  refreshLocalPrefs();
  const now = Date.now();
  if (now - lastForegroundSyncAt < 15_000) return;
  lastForegroundSyncAt = now;
  void loadCatalogFromApi(true);
  void loadPromosFromApi();
  void fetchOperationalSettingsFromApi().then((res) => {
    if (res.data?.businessProfile) {
      businessProfile.value = res.data.businessProfile;
    }
    if (res.data?.deliveryOperations) {
      deliveryOps.value = res.data.deliveryOperations;
    }
  });
}

function handleVisibilityChange() {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
    handleForegroundRevalidate();
  }
}

function handleStorageSync(event: StorageEvent) {
  if (
    event.key === null ||
    event.key === V2_FAVORITES_STORAGE_KEY ||
    event.key === V2_SELECTED_VOUCHER_STORAGE_KEY
  ) {
    refreshLocalPrefs();
  }
}

onMounted(() => {
  lastForegroundSyncAt = Date.now();
  refreshLocalPrefs();
  void loadCatalogFromApi();
  void loadPromosFromApi();
  void fetchOperationalSettingsFromApi().then((res) => {
    if (res.data?.businessProfile) {
      businessProfile.value = res.data.businessProfile;
    }
    if (res.data?.deliveryOperations) {
      deliveryOps.value = res.data.deliveryOperations;
    }
  });
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorageSync);
    window.addEventListener(V2_PROMOS_UPDATED_EVENT, handlePromosRefresh);
    window.addEventListener(V2_FAVORITES_UPDATED_EVENT, refreshLocalPrefs);
    window.addEventListener('focus', handleForegroundRevalidate);
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }
});

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('storage', handleStorageSync);
    window.removeEventListener(V2_PROMOS_UPDATED_EVENT, handlePromosRefresh);
    window.removeEventListener(V2_FAVORITES_UPDATED_EVENT, refreshLocalPrefs);
    window.removeEventListener('focus', handleForegroundRevalidate);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  }
});

// Promo / Voucher Tersedia Dinamis
const availablePromos = computed<V2PromoRule[]>(() =>
  rawPromos.value.filter((p) => p.promoType !== 'exit_intent' && isPromoCurrentlyUsable(p)),
);

const isVoucherDetailOpen = ref(false);
const selectedDetailPromo = ref<V2PromoRule | null>(null);

function openPromoDetail(promo: V2PromoRule) {
  selectedDetailPromo.value = promo;
  isVoucherDetailOpen.value = true;
}

function isPromoVoucherSelected(promo: V2PromoRule): boolean {
  if (promo.promoType !== 'voucher' || !selectedVoucherCode.value) return false;
  return selectedVoucherCode.value.trim().toUpperCase() === promo.code.trim().toUpperCase();
}

function handleQuickToggleVoucher(promo: V2PromoRule) {
  if (promo.promoType !== 'voucher') {
    openPromoDetail(promo);
    return;
  }

  if (isPromoVoucherSelected(promo)) {
    const res = saveSelectedCheckoutVoucherCode(null);
    if (!res.ok) {
      toastStore.error('Gagal melepas voucher', 'Penyimpanan browser tidak tersedia.');
      return;
    }
    selectedVoucherCode.value = null;
    toastStore.success('Voucher dilepas', `Kode ${promo.code} tidak lagi dipasang.`);
    return;
  }

  const res = saveSelectedCheckoutVoucherCode(promo.code);
  if (!res.ok) {
    toastStore.error('Gagal menyimpan voucher', 'Ruang penyimpanan browser penuh.');
    return;
  }
  selectedVoucherCode.value = promo.code;
  toastStore.success(`Voucher ${promo.code} dipilih`, 'Otomatis diterapkan saat checkout.');
}

function handleVoucherSelectedFromSheet(code: string | null) {
  selectedVoucherCode.value = code;
}

function formatPromoSubtitle(promo: V2PromoRule): string {
  if (promo.minSubtotal > 0) {
    return `Min. belanja ${formatRupiah(promo.minSubtotal)}`;
  }
  if (promo.discountType === 'percentage') {
    return `Diskon ${promo.discountValue}%`;
  }
  return `Potongan ${formatRupiah(promo.discountValue)}`;
}

// Katalog & Kategori Dinamis
const activeCategories = computed(() =>
  rawCategories.value
    .filter((c) => c.isActive !== false)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
);

const activeProducts = computed(() =>
  rawProducts.value
    .filter((p) => p.isActive !== false)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
);

const discountedProducts = computed(() =>
  activeProducts.value.filter(
    (p) => typeof p.originalPrice === 'number' && p.originalPrice > p.price,
  ),
);

// Filter Kategori di Beranda: 'all' | 'hemat' | 'favorite' | category.slug
const activeCategory = ref<string>('all');

const filteredHomeProducts = computed<V2CatalogProduct[]>(() => {
  const list = activeProducts.value;

  if (activeCategory.value === 'hemat') {
    return discountedProducts.value;
  }

  if (activeCategory.value === 'favorite') {
    const favSet = new Set(favoriteSlugs.value);
    return list.filter((p) => favSet.has(p.slug));
  }

  if (activeCategory.value !== 'all') {
    const matchedCat = activeCategories.value.find((c) => c.slug === activeCategory.value);
    if (!matchedCat) return [];
    return list.filter((p) => p.categoryId === matchedCat.id);
  }

  // Default 'all': utamakan produk terlaris & berdiskon
  return [...list].sort((a, b) => {
    const aScore = (a.isBestSeller ? 2 : 0) + (a.originalPrice && a.originalPrice > a.price ? 1 : 0);
    const bScore = (b.isBestSeller ? 2 : 0) + (b.originalPrice && b.originalPrice > b.price ? 1 : 0);
    if (bScore !== aScore) return bScore - aScore;
    return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
  });
});

const displayedHomeProducts = computed(() => filteredHomeProducts.value.slice(0, 6));

const sectionMeta = computed(() => {
  if (activeCategory.value === 'hemat') {
    return {
      title: 'Menu Hemat',
      subtitle: 'Pilihan menu dengan harga promo spesial hari ini',
    };
  }
  if (activeCategory.value === 'favorite') {
    return {
      title: 'Menu Favoritmu',
      subtitle: 'Daftar menu yang kamu tandai hati di halaman detail',
    };
  }
  if (activeCategory.value !== 'all') {
    const cat = activeCategories.value.find((c) => c.slug === activeCategory.value);
    return {
      title: cat?.name || 'Pilihan Menu',
      subtitle: cat?.description || 'Disiapkan segar dari dapur Sangray Soreang',
    };
  }
  return {
    title: 'Pilihan Terlaris',
    subtitle: 'Disiapkan segar dari dapur Sangray Soreang',
  };
});

function hasProductOptions(product: V2CatalogProduct): boolean {
  const hasVariants = (product.variants || []).length > 0;
  const hasActiveAddonGroups = (product.addonGroups || []).some((g) => g.isActive !== false);
  return hasVariants || hasActiveAddonGroups;
}

// Segregasi Keranjang (PO vs Reguler)
const isCartSegregationSheetOpen = ref(false);
const pendingCartItem = ref<CartItem | null>(null);
const segregationReason = ref<CartSegregationReason | null>(null);

function handleAddProduct(product: V2CatalogProduct) {
  if (!product.isAvailable) {
    toastStore.error('Menu sedang habis', `${product.name} belum tersedia saat ini.`);
    return;
  }

  if (hasProductOptions(product)) {
    router.push(`/menu/${product.slug}`);
    return;
  }

  const newItem: CartItem = {
    cartItemId: `${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productId: product.id,
    productSlug: product.slug,
    productName: product.name,
    basePrice: toSafeBigInt(product.price),
    variantAdjustment: 0n,
    unitPrice: toSafeBigInt(product.price),
    quantity: 1,
    selectedAddons: [],
    isPreorder: product.isPreorder,
    preorderLeadDays: product.preorderLeadDays,
    preorderNote: product.preorderNote,
  };

  const check = cartStore.canAddItem(newItem);
  if (!check.allowed) {
    pendingCartItem.value = newItem;
    segregationReason.value = check.reason ?? null;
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

function confirmReplaceCart() {
  if (pendingCartItem.value) {
    const addedName = pendingCartItem.value.productName;
    cartStore.replaceCartWith(pendingCartItem.value);
    toastStore.success('Keranjang diganti', `${addedName} masuk ke keranjang.`);
  }
  pendingCartItem.value = null;
  segregationReason.value = null;
  isCartSegregationSheetOpen.value = false;
}

function cancelReplaceCart() {
  pendingCartItem.value = null;
  segregationReason.value = null;
  isCartSegregationSheetOpen.value = false;
}

// State Keranjang Terpadu (Pinia useCartStore)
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
  const suffix = cartStore.cartType === 'preorder' ? 'Pre-Order' : 'Siap Checkout';
  return `${formatRupiah(cartStore.subtotal)} • ${suffix}`;
});

function handleCheckout() {
  router.push('/checkout');
}
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 font-sans pb-36 max-w-md mx-auto relative select-none">
    <!-- 1. TOP STORE BAR & HEADER -->
    <AppHeader />

    <!-- 2. FULFILLMENT PILL SWITCHER -->
    <FulfillmentSwitcher v-model="orderType" />

    <!-- 2B. SEARCH BAR CEPAT -->
    <div class="px-4 pt-1 pb-2">
      <form @submit.prevent="handleQuickSearchSubmit" class="relative flex items-center gap-2">
        <div class="relative flex-1 group">
          <Search
            class="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 group-focus-within:text-[#0F3822] transition-colors duration-150 pointer-events-none"
          />
          <input
            v-model="quickSearch"
            type="search"
            placeholder="Mau pesan kopi, pastry, atau paket apa?"
            aria-label="Cari menu di Sangray"
            class="w-full h-11 pl-10 pr-4 rounded-2xl bg-white border border-gray-200/90 text-xs text-gray-900 placeholder:text-gray-400 shadow-2xs focus:outline-none focus:border-[#0F3822]/45 focus:ring-4 focus:ring-[#0F3822]/10 transition-colors duration-150"
          />
        </div>
        <button
          type="submit"
          class="h-11 px-4 rounded-2xl bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-95 transition-transform duration-150 shadow-2xs cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-2"
        >
          Cari
        </button>
      </form>
    </div>

    <!-- 3. KARTU LOKASI & PENGANTARAN GUEST (Aktif, Bebas Mock Member) -->
    <div class="px-4 py-1">
      <div class="rounded-3xl bg-gradient-to-br from-[#0F3822] via-[#0D311E] to-[#082215] text-white p-4 shadow-md relative overflow-hidden border border-emerald-900/30">
        <div class="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-emerald-500/10 blur-2xl pointer-events-none" />

        <!-- Header Baris Ringkas -->
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <span class="text-[10px] font-semibold text-emerald-200/85 block leading-none">
              {{ greetingLabel }}
            </span>
            <h2 class="text-sm font-black text-white leading-tight mt-1 truncate">
              {{ orderType === 'delivery' ? 'Lokasi Pengantaran' : 'Ambil Sendiri di Outlet' }}
            </h2>
          </div>

          <button
            type="button"
            @click="router.push('/akun')"
            class="h-9 px-3 rounded-full bg-[#18492E]/90 border border-emerald-500/25 text-[11px] font-bold text-emerald-100 hover:bg-[#1F5C3B] active:scale-95 transition-transform duration-150 inline-flex items-center gap-1.5 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <UserRound class="h-3.5 w-3.5 text-amber-300" />
            <span>Akun</span>
          </button>
        </div>

        <!-- Baris Alamat Aktif -->
        <div class="mt-3 rounded-2xl bg-[#092416]/90 border border-emerald-600/20 p-2.5 flex items-center justify-between gap-2.5 shadow-inner">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="h-8 w-8 rounded-full bg-[#143E27] flex items-center justify-center text-emerald-300 shrink-0">
              <MapPin v-if="orderType === 'delivery'" class="h-4 w-4" />
              <Store v-else class="h-4 w-4" />
            </div>
            <div class="min-w-0">
              <template v-if="orderType === 'delivery'">
                <div class="text-[10px] font-bold text-emerald-200/90 tracking-wide truncate tabular-nums">
                  <template v-if="deliveryDistanceLabel">
                    Titik Antar • <span class="text-white">{{ deliveryDistanceLabel }}</span>
                  </template>
                  <template v-else>
                    Antar ke Alamatmu • <span class="text-amber-300">Belum diatur</span>
                  </template>
                </div>
                <p class="text-[11px] font-semibold text-white truncate mt-0.5">
                  {{ displayGuestAddress || 'Atur titik peta agar ongkir otomatis terhitung' }}
                </p>
              </template>
              <template v-else>
                <div class="text-[10px] font-bold text-emerald-200/90 tracking-wide truncate tabular-nums">
                  {{ pickupOutletLabel }} • <span class="text-white">Siap ±{{ deliveryOps.pickupPrepMinutes }} mnt</span>
                </div>
                <p class="text-[11px] font-semibold text-white truncate mt-0.5">
                  {{ pickupOutletAddress }}
                </p>
              </template>
            </div>
          </div>

          <button
            v-if="orderType === 'delivery'"
            type="button"
            @click="isAddressSheetOpen = true"
            class="min-h-9 px-3.5 rounded-xl bg-[#1A4B31] text-[11px] font-bold text-white hover:bg-[#205A3B] active:scale-95 transition-transform duration-150 cursor-pointer shadow-2xs shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            {{ displayGuestAddress ? 'Ubah' : 'Atur' }}
          </button>
          <button
            v-else
            type="button"
            @click="router.push('/menu')"
            class="min-h-9 px-3.5 rounded-xl bg-[#1A4B31] text-[11px] font-bold text-white hover:bg-[#205A3B] active:scale-95 transition-transform duration-150 cursor-pointer shadow-2xs shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            Pesan
          </button>
        </div>
      </div>
    </div>

    <!-- 4. BANNER CAROUSEL BERANDA (Dinamis dari Admin Promo) -->
    <HomeBannerCarousel class="mt-3 px-4" />

    <!-- 5. VOUCHER & PROMO TERSEDIA (100% Dinamis dari v2PromoStorage) -->
    <div v-if="availablePromos.length > 0" class="mt-4 px-4">
      <div class="flex items-center justify-between mb-2">
        <div class="flex items-center gap-1.5">
          <Ticket class="h-4 w-4 text-[#0F3822]" />
          <h2 class="text-xs font-black text-gray-900 tracking-tight">Promo &amp; Voucher</h2>
        </div>
        <button
          type="button"
          @click="router.push('/promo')"
          class="text-[11px] font-bold text-gray-500 hover:text-[#0F3822] cursor-pointer tabular-nums focus-visible:outline-none focus-visible:underline"
        >
          Lihat Semua ({{ availablePromos.length }})
        </button>
      </div>

      <div class="flex gap-2.5 overflow-x-auto no-scrollbar py-0.5 pr-1">
        <div
          v-for="promo in availablePromos"
          :key="promo.id"
          role="button"
          tabindex="0"
          @click="openPromoDetail(promo)"
          @keydown.enter="openPromoDetail(promo)"
          @keydown.space.prevent="openPromoDetail(promo)"
          class="rounded-2xl border border-gray-200/90 bg-white p-2.5 flex items-center gap-2 shrink-0 shadow-2xs w-[228px] hover:border-gray-300 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <div
            class="rounded-xl border h-8 w-8 flex items-center justify-center shrink-0"
            :class="
              promo.promoType === 'delivery'
                ? 'bg-emerald-50 border-emerald-200/60 text-emerald-700'
                : promo.promoType === 'payment_method'
                  ? 'bg-sky-50 border-sky-200/60 text-sky-700'
                  : 'bg-orange-50 border-orange-200/60 text-orange-600'
            "
          >
            <Truck v-if="promo.promoType === 'delivery'" class="h-4 w-4" />
            <CreditCard v-else-if="promo.promoType === 'payment_method'" class="h-4 w-4" />
            <Ticket v-else class="h-4 w-4" />
          </div>

          <div class="min-w-0 flex-1">
            <h3 class="text-xs font-bold text-gray-900 leading-tight truncate">
              {{ promo.title }}
            </h3>
            <p class="text-[10px] text-gray-500 mt-0.5 truncate tabular-nums">
              {{ formatPromoSubtitle(promo) }}
            </p>
          </div>

          <button
            v-if="promo.promoType === 'voucher'"
            type="button"
            @click.stop="handleQuickToggleVoucher(promo)"
            class="h-8 rounded-full bg-[#0F3822] text-white flex items-center justify-center transition-transform duration-150 hover:bg-[#18492E] active:scale-95 shadow-xs shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
            :class="isPromoVoucherSelected(promo) ? 'w-8 px-0' : 'px-3'"
            :aria-label="
              isPromoVoucherSelected(promo)
                ? `Lepas voucher ${promo.code}`
                : `Pakai voucher ${promo.code}`
            "
          >
            <Check v-if="isPromoVoucherSelected(promo)" class="h-3.5 w-3.5 stroke-[3] text-white" />
            <span v-else class="text-[11px] font-bold leading-none">Pakai</span>
          </button>

          <span
            v-else
            class="px-2 py-1 rounded-full bg-[#EAF2EC] text-[#0F3822] text-[10px] font-extrabold shrink-0"
          >
            Otomatis
          </span>
        </div>
      </div>
    </div>

    <!-- 6. KATALOG MENU FILTER PILLS (Dinamis dari v2CatalogStorage) -->
    <div class="mt-5 px-4">
      <div class="flex items-center justify-between mb-2">
        <h2 class="text-xs font-black text-gray-900 tracking-tight">Katalog Menu</h2>
        <span class="text-[11px] font-semibold text-gray-400 tabular-nums">
          {{ filteredHomeProducts.length }} Menu
        </span>
      </div>

      <div class="flex gap-2 overflow-x-auto no-scrollbar py-1">
        <button
          type="button"
          @click="activeCategory = 'all'"
          class="min-h-8 rounded-full px-4 py-1.5 text-xs font-bold transition-colors duration-150 cursor-pointer shadow-2xs shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          :class="
            activeCategory === 'all'
              ? 'bg-[#0F3822] text-white shadow-xs'
              : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
          "
        >
          Semua
        </button>

        <button
          v-if="discountedProducts.length > 0"
          type="button"
          @click="activeCategory = 'hemat'"
          class="min-h-8 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors duration-150 cursor-pointer shadow-2xs shrink-0 flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          :class="
            activeCategory === 'hemat'
              ? 'bg-[#0F3822] text-white shadow-xs'
              : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
          "
        >
          <Tag
            class="h-3.5 w-3.5"
            :class="activeCategory === 'hemat' ? 'text-amber-300' : 'text-[#C75A1F]'"
          />
          <span>Menu Hemat</span>
        </button>

        <button
          type="button"
          @click="activeCategory = 'favorite'"
          class="min-h-8 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors duration-150 cursor-pointer shadow-2xs shrink-0 flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          :class="
            activeCategory === 'favorite'
              ? 'bg-[#0F3822] text-white shadow-xs'
              : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
          "
        >
          <Heart
            class="h-3.5 w-3.5"
            :class="
              activeCategory === 'favorite'
                ? 'fill-rose-300 text-rose-300'
                : 'fill-rose-500 text-rose-500'
            "
          />
          <span>Favorit</span>
          <span
            v-if="favoriteSlugs.length > 0"
            class="text-[10px] font-black tabular-nums opacity-85"
          >
            ({{ favoriteSlugs.length }})
          </span>
        </button>

        <button
          v-for="cat in activeCategories"
          :key="cat.id"
          type="button"
          @click="activeCategory = cat.slug"
          class="min-h-8 rounded-full px-4 py-1.5 text-xs font-bold transition-colors duration-150 cursor-pointer shadow-2xs shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          :class="
            activeCategory === cat.slug
              ? 'bg-[#0F3822] text-white shadow-xs'
              : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
          "
        >
          {{ cat.name }}
        </button>
      </div>
    </div>

    <!-- 7. PILIHAN TERLARIS / MENU HEMAT (Dinamis 2-Column Grid) -->
    <div class="mt-4 px-4">
      <div class="flex items-center justify-between mb-2.5">
        <div class="min-w-0 pr-2">
          <h2 class="text-xs font-black text-gray-900 tracking-tight truncate">
            {{ sectionMeta.title }}
          </h2>
          <p class="text-[11px] text-gray-500 mt-0.5 truncate">
            {{ sectionMeta.subtitle }}
          </p>
        </div>
        <button
          type="button"
          @click="router.push('/menu')"
          class="text-xs font-bold text-[#0F3822] hover:underline cursor-pointer shrink-0 focus-visible:outline-none focus-visible:underline"
        >
          Lihat Menu
        </button>
      </div>

      <!-- Loading Skeleton Katalog -->
      <div v-if="catalogLoading && rawProducts.length === 0" class="grid grid-cols-2 gap-3">
        <div
          v-for="idx in 4"
          :key="idx"
          class="rounded-2xl border border-gray-200/80 bg-white p-2.5 shadow-2xs space-y-2.5 animate-pulse"
        >
          <div class="aspect-square w-full rounded-xl bg-gray-200/80" />
          <div class="h-3.5 w-3/4 rounded-md bg-gray-200/80" />
          <div class="flex items-center justify-between pt-1">
            <div class="h-4 w-1/2 rounded-md bg-gray-200/80" />
            <div class="h-8 w-8 rounded-full bg-gray-200/80" />
          </div>
        </div>
      </div>

      <!-- Error State Katalog -->
      <div
        v-else-if="catalogError && rawProducts.length === 0"
        class="rounded-2xl border border-red-200/80 bg-white p-5 text-center space-y-2.5 shadow-2xs"
      >
        <AlertCircle class="h-7 w-7 text-red-500 mx-auto" />
        <p class="text-xs font-bold text-gray-900">Katalog menu belum berhasil dimuat</p>
        <p class="text-[11px] text-gray-500">{{ catalogError }}</p>
        <button
          type="button"
          @click="loadCatalogFromApi()"
          class="mt-1 px-4 py-2 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          Coba Lagi
        </button>
      </div>

      <!-- Empty State Kategori / Favorit -->
      <div
        v-else-if="displayedHomeProducts.length === 0"
        class="rounded-2xl border border-gray-200/80 bg-white p-5 text-center space-y-2 shadow-2xs"
      >
        <p class="text-xs font-bold text-gray-900">
          {{
            activeCategory === 'favorite'
              ? 'Belum ada menu favorit'
              : 'Belum ada menu pada kategori ini'
          }}
        </p>
        <p class="text-[11px] text-gray-500">
          {{
            activeCategory === 'favorite'
              ? 'Ketuk ikon hati di halaman detail menu untuk menyimpannya ke daftar favorit.'
              : 'Coba pilih kategori lain atau jelajahi seluruh daftar menu.'
          }}
        </p>
        <button
          type="button"
          @click="activeCategory = 'all'"
          class="mt-1 px-4 py-2 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-95 transition-transform duration-150 cursor-pointer"
        >
          Lihat Semua Menu
        </button>
      </div>

      <!-- 2-Column Product Grid -->
      <div v-else class="grid grid-cols-2 gap-3">
        <div
          v-for="item in displayedHomeProducts"
          :key="item.id"
          tabindex="0"
          role="link"
          :aria-label="`Lihat detail ${item.name}`"
          @click="router.push(`/menu/${item.slug}`)"
          @keydown.enter="router.push(`/menu/${item.slug}`)"
          class="rounded-2xl border border-gray-200 bg-white p-2.5 shadow-2xs flex flex-col justify-between hover:border-gray-300 transition-colors duration-150 group cursor-pointer focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:outline-none"
          :class="!item.isAvailable ? 'opacity-75' : ''"
        >
          <div>
            <div class="relative aspect-square w-full rounded-xl overflow-hidden bg-gray-100">
              <img
                :src="item.imagePath"
                :alt="item.name"
                loading="lazy"
                class="h-full w-full object-cover object-center transition-transform duration-300 ease-out group-hover:scale-105"
                :class="!item.isAvailable ? 'grayscale' : ''"
              />
              <span
                v-if="!item.isAvailable"
                class="absolute inset-0 bg-black/45 flex items-center justify-center text-[11px] font-black text-white uppercase tracking-wider"
              >
                Habis
              </span>
              <template v-else>
                <span
                  v-if="item.isBestSeller"
                  class="absolute top-1.5 left-1.5 rounded-full bg-black/65 backdrop-blur-xs h-6 w-6 flex items-center justify-center shadow-xs border border-white/20"
                  aria-label="Produk Terlaris"
                >
                  <Star class="h-3 w-3 fill-amber-400 text-amber-400" />
                </span>
                <span
                  v-else-if="item.badge"
                  class="absolute top-1.5 left-1.5 rounded-full bg-[#0F3822] px-2 py-0.5 text-[9px] font-bold text-white shadow-xs"
                >
                  {{ item.badge }}
                </span>
                <span
                  v-if="item.isPreorder"
                  class="absolute bottom-1.5 left-1.5 rounded-md bg-amber-400 px-1.5 py-0.5 text-[8px] font-black text-[#0F3822] shadow-xs"
                >
                  PO H-{{ item.preorderLeadDays || 1 }}
                </span>
              </template>
            </div>
            <h3 class="text-xs font-black text-gray-900 mt-2 truncate group-hover:text-[#0F3822] transition-colors">
              {{ item.name }}
            </h3>
            <p v-if="item.description" class="text-[10px] text-gray-500 line-clamp-2 mt-0.5 leading-snug">
              {{ item.description }}
            </p>
          </div>

          <div class="mt-2.5 pt-2 border-t border-gray-100 flex items-center justify-between gap-1">
            <div class="min-w-0">
              <span
                v-if="item.originalPrice && item.originalPrice > item.price"
                class="text-[10px] text-gray-400 line-through tabular-nums block leading-none"
              >
                {{ formatRupiah(item.originalPrice) }}
              </span>
              <span class="tabular-nums font-black text-xs text-gray-900 mt-0.5 block">
                {{ formatRupiah(item.price) }}
              </span>
            </div>
            <button
              type="button"
              :disabled="!item.isAvailable"
              @click.stop="handleAddProduct(item)"
              class="h-8 w-8 rounded-full flex items-center justify-center transition-transform duration-150 shadow-xs shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
              :class="
                item.isAvailable
                  ? 'bg-[#0F3822] text-white hover:bg-[#18492E] active:scale-90 cursor-pointer'
                  : 'bg-gray-200 text-gray-400 cursor-not-allowed'
              "
              :aria-label="item.isAvailable ? `Tambah ${item.name}` : `${item.name} sedang habis`"
            >
              <Plus class="h-4 w-4 stroke-[2.5]" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 8. FLOATING CART BAR (Pre-Order Batch sementara disembunyikan sesuai Keputusan #3 Opsi A) -->
    <FloatingCartBar
      :visible="isCartBarVisible"
      :count="cartCount"
      :item-name="activeCartItemName"
      :item-detail="activeCartItemDetail"
      button-text="Checkout"
      @checkout="handleCheckout"
    />

    <!-- 10. SHEET PETA LOKASI PENGANTARAN (Lazy-loaded agar Leaflet tidak masuk bundle Beranda) -->
    <AddressMapSheet
      v-if="isAddressSheetOpen"
      v-model:open="isAddressSheetOpen"
      :initial-lat="locationStore.userLat ?? guestProfileStore.profile.latitude"
      :initial-lng="locationStore.userLng ?? guestProfileStore.profile.longitude"
      :initial-address="displayGuestAddress"
      @confirm="handleConfirmAddress"
    />

    <!-- 11. BOTTOM SHEET DETAIL VOUCHER / PROMO -->
    <VoucherDetailSheet
      v-model:open="isVoucherDetailOpen"
      :promo="selectedDetailPromo"
      :selected-voucher-code="selectedVoucherCode"
      @select-voucher="handleVoucherSelectedFromSheet"
    />

    <!-- 12. BOTTOM SHEET KONFIRMASI SEGREGASI KERANJANG (PO vs Reguler) -->
    <BottomSheet
      v-model:open="isCartSegregationSheetOpen"
      :title="
        segregationReason === 'mixing_po_with_regular'
          ? 'Ganti Keranjang Reguler?'
          : 'Ganti Keranjang Pre-Order?'
      "
      :description="
        segregationReason === 'mixing_po_with_regular'
          ? 'Keranjang saat ini berisi menu reguler. Menambahkan menu Pre-Order akan mengganti isi keranjang yang ada.'
          : 'Keranjang saat ini berisi menu Pre-Order. Menambahkan menu reguler akan mengganti isi keranjang yang ada.'
      "
      show-close-button
    >
      <div class="grid grid-cols-2 gap-2.5 pt-2">
        <button
          type="button"
          @click="cancelReplaceCart"
          class="h-11 rounded-full border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 active:scale-[0.98] transition-transform duration-150 cursor-pointer"
        >
          Batal
        </button>
        <button
          type="button"
          @click="confirmReplaceCart"
          class="h-11 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-[0.98] transition-transform duration-150 cursor-pointer"
        >
          Ya, Ganti Keranjang
        </button>
      </div>
    </BottomSheet>
  </div>
</template>

<style scoped>
.no-scrollbar::-webkit-scrollbar {
  display: none;
}
.no-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
</style>
