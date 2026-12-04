import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { formatRupiah } from '@/api/client';
import { useCartStore } from '@/stores/cart';
import { useGuestProfileStore } from '@/stores/guestProfile';
import { useToastStore } from '@/stores/toast';
import {
  loadV2FavoriteProductSlugs,
  V2_FAVORITES_STORAGE_KEY,
  V2_FAVORITES_UPDATED_EVENT,
} from '@/utils/catalogStorage';
import {
  fetchPublicCatalog,
  type V2CatalogCategory,
  type V2CatalogProduct,
} from '@/utils/catalogApi';
import {
  fetchPublicPromosFromApi,
  getSelectedCheckoutVoucherCode,
  isPromoCurrentlyUsable,
  saveSelectedCheckoutVoucherCode,
  V2_PROMOS_UPDATED_EVENT,
  V2_SELECTED_VOUCHER_STORAGE_KEY,
  type V2PromoRule,
} from '@/utils/promoStorage';
import type { FilterState } from '@/components/MenuFilterDrawer.vue';

export interface TaxonomyChip {
  key: string;
  label: string;
  icon?: 'snowflake' | 'flame' | 'coffee' | 'sparkles';
  matchProduct: (product: V2CatalogProduct) => boolean;
}

export interface MenuSectionView {
  id: string;
  slug: string;
  title: string;
  indicatorClass: string;
  items: V2CatalogProduct[];
}

const toSafeBigInt = (val: unknown): bigint => BigInt(Math.max(0, Math.round(Number(val) || 0)));

export function getCategoryIndicatorClass(slug: string): string {
  if (slug.includes('signature')) return 'bg-amber-600';
  if (slug.includes('espresso')) return 'bg-[#0F3822]';
  if (slug.includes('non-coffee') || slug.includes('noncoffee')) return 'bg-emerald-600';
  if (slug.includes('pastry')) return 'bg-amber-500';
  if (slug.includes('paket')) return 'bg-[#8C6D1F]';
  return 'bg-[#0F3822]';
}

export function getBadgeBgClass(badgeText: string): string {
  const lower = badgeText.toLowerCase();
  if (lower.includes('pilihan') || lower.includes('baru') || lower.includes('new') || lower.includes('signature')) {
    return 'bg-[#0F3822]';
  }
  return 'bg-[#8C6D1F]';
}

function productHasAvailableVariantOrOption(
  product: V2CatalogProduct,
  matcher: (name: string) => boolean,
): boolean {
  if (product.isAvailable === false) return false;
  const variants = product.variants || [];
  const hasVariant = variants.some(
    (v) => v.isAvailable !== false && matcher((v.name || '').trim().toLowerCase()),
  );
  if (hasVariant) return true;

  return (product.addonGroups || []).some((g) => {
    if (g.isActive === false) return false;
    if (g.visibleVariantIds && g.visibleVariantIds.length > 0 && variants.length > 0) {
      const hasAvailableVisibleVariant = variants.some(
        (v) => v.isAvailable !== false && g.visibleVariantIds!.includes(v.id),
      );
      if (!hasAvailableVisibleVariant) return false;
    }
    return (g.options || []).some(
      (o) => o.isAvailable !== false && matcher((o.name || '').trim().toLowerCase()),
    );
  });
}

function matchesDrawerCategorySlug(catSlug: string, drawerCat: string): boolean {
  if (catSlug === drawerCat) return true;
  if (drawerCat === 'espresso' && catSlug.includes('espresso')) return true;
  if (drawerCat === 'noncoffee' && (catSlug.includes('non-coffee') || catSlug.includes('noncoffee')))
    return true;
  if (drawerCat === 'pastry' && catSlug.includes('pastry')) return true;
  if (drawerCat === 'signature' && catSlug.includes('signature')) return true;
  return false;
}

export function useMenuCatalog(onFocusSearch?: () => void) {
  const route = useRoute();
  const router = useRouter();
  const cartStore = useCartStore();
  const guestProfileStore = useGuestProfileStore();
  const toastStore = useToastStore();

  const viewMode = ref<'list' | 'grid'>('list');

  const rawCategories = ref<V2CatalogCategory[]>([]);
  const rawProducts = ref<V2CatalogProduct[]>([]);
  const catalogLoading = ref(true);
  const catalogError = ref<string | null>(null);
  const favoriteSlugs = ref<string[]>(loadV2FavoriteProductSlugs());
  const rawPromos = ref<V2PromoRule[]>([]);
  const selectedVoucherCode = ref<string | null>(getSelectedCheckoutVoucherCode());

  const isVoucherDetailOpen = ref(false);
  const selectedDetailPromo = ref<V2PromoRule | null>(null);

  const isFilterDrawerOpen = ref(false);
  const activeMaxPrice = ref<number | null>(null);
  const activeCategorySlugs = ref<string[]>([]);
  const activeSortBy = ref<'popular' | 'rating' | 'cheapest' | 'newest'>('popular');
  const isBestSellerOnly = ref(false);
  const isFavoriteOnly = ref(false);
  const isPriceUnder30k = ref(false);
  const selectedTaxonomyKeys = ref<string[]>([]);
  const activeDietaryFilters = ref<string[]>([]);

  const orderType = computed<'delivery' | 'pickup'>({
    get: () => guestProfileStore.preferredOrderType,
    set: (val) => guestProfileStore.setPreferredOrderType(val),
  });
  const searchQuery = ref('');
  const activeCategory = ref<string>('all');

  const hasBestSellerProducts = computed(() =>
    rawProducts.value.some((p) => p.isActive && p.isBestSeller),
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
            : 'Gagal memuat daftar menu dari server. Periksa koneksi internet Anda.';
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

  function applyRouteSearchQuery() {
    const qParam = typeof route.query.q === 'string' ? route.query.q : '';
    if (qParam) {
      searchQuery.value = qParam;
    }
    if (route.query.search === '1') {
      nextTick(() => {
        onFocusSearch?.();
      });
    }
  }

  onMounted(() => {
    lastForegroundSyncAt = Date.now();
    refreshLocalPrefs();
    void loadCatalogFromApi();
    void loadPromosFromApi();
    applyRouteSearchQuery();
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', handleStorageSync);
      window.addEventListener(V2_FAVORITES_UPDATED_EVENT, refreshLocalPrefs);
      window.addEventListener(V2_PROMOS_UPDATED_EVENT, handlePromosRefresh);
      window.addEventListener('focus', handleForegroundRevalidate);
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
  });

  onUnmounted(() => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorageSync);
      window.removeEventListener(V2_FAVORITES_UPDATED_EVENT, refreshLocalPrefs);
      window.removeEventListener(V2_PROMOS_UPDATED_EVENT, handlePromosRefresh);
      window.removeEventListener('focus', handleForegroundRevalidate);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
  });

  watch(
    () => [route.query.q, route.query.search],
    () => {
      applyRouteSearchQuery();
    },
  );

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

  const activePromos = computed<V2PromoRule[]>(() =>
    rawPromos.value.filter((p) => p.promoType !== 'exit_intent' && isPromoCurrentlyUsable(p)),
  );

  const featuredPromo = computed<V2PromoRule | null>(() => {
    if (activePromos.value.length === 0) return null;
    const voucher = activePromos.value.find((p) => p.promoType === 'voucher');
    return voucher ?? activePromos.value[0];
  });

  const isFeaturedPromoSelected = computed(() => {
    const promo = featuredPromo.value;
    if (!promo || promo.promoType !== 'voucher' || !selectedVoucherCode.value) return false;
    return selectedVoucherCode.value.trim().toUpperCase() === promo.code.trim().toUpperCase();
  });

  function openFeaturedPromoDetail() {
    if (!featuredPromo.value) return;
    selectedDetailPromo.value = featuredPromo.value;
    isVoucherDetailOpen.value = true;
  }

  function handleFeaturedPromoAction() {
    const promo = featuredPromo.value;
    if (!promo) return;

    if (promo.promoType !== 'voucher') {
      openFeaturedPromoDetail();
      return;
    }

    if (isFeaturedPromoSelected.value) {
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

  const dynamicTaxonomyChips = computed<TaxonomyChip[]>(() => {
    const products = activeProducts.value;
    const chips: TaxonomyChip[] = [];

    const canonicalRules: Array<{
      key: string;
      label: string;
      icon?: 'snowflake' | 'flame' | 'coffee' | 'sparkles';
      matcher: (name: string) => boolean;
    }> = [
      {
        key: 'iced',
        label: 'Dingin / Iced',
        icon: 'snowflake',
        matcher: (n) => n.includes('iced') || n.includes('dingin') || n.includes('cold'),
      },
      {
        key: 'hot',
        label: 'Panas / Hot',
        icon: 'flame',
        matcher: (n) => n.includes('hot') || n.includes('panas') || n.includes('hangat'),
      },
      {
        key: 'oatmilk',
        label: 'Oatmilk',
        icon: 'sparkles',
        matcher: (n) => n.includes('oat'),
      },
      {
        key: 'less_sweet',
        label: 'Less Sweet',
        matcher: (n) => n.includes('less sweet') || n.includes('50%'),
      },
      {
        key: 'zero_sugar',
        label: 'Tanpa Gula',
        matcher: (n) => n.includes('tanpa gula') || n.includes('0%') || n.includes('no sugar'),
      },
      {
        key: 'extra_shot',
        label: 'Extra Shot',
        icon: 'coffee',
        matcher: (n) => n.includes('extra') && n.includes('shot'),
      },
    ];

    for (const rule of canonicalRules) {
      if (products.some((p) => productHasAvailableVariantOrOption(p, rule.matcher))) {
        chips.push({
          key: rule.key,
          label: rule.label,
          icon: rule.icon,
          matchProduct: (p) => productHasAvailableVariantOrOption(p, rule.matcher),
        });
      }
    }

    const seenVariantNames = new Set<string>();
    for (const p of products) {
      if (p.isAvailable === false) continue;
      for (const v of p.variants || []) {
        if (v.isAvailable === false) continue;
        const lower = (v.name || '').trim().toLowerCase();
        if (!lower) continue;
        const coveredByCanonical = canonicalRules.some((r) => r.matcher(lower));
        if (!coveredByCanonical && !seenVariantNames.has(lower)) {
          seenVariantNames.add(lower);
          const targetName = lower;
          chips.push({
            key: `var:${targetName}`,
            label: v.name.trim(),
            icon: v.icon ?? undefined,
            matchProduct: (prod) =>
              productHasAvailableVariantOrOption(prod, (n) => n === targetName),
          });
        }
      }
    }

    return chips;
  });

  function toggleTaxonomyChip(key: string) {
    const idx = selectedTaxonomyKeys.value.indexOf(key);
    if (idx > -1) {
      selectedTaxonomyKeys.value.splice(idx, 1);
    } else {
      selectedTaxonomyKeys.value.push(key);
    }
  }

  function handleApplyFilter(filters: FilterState) {
    activeMaxPrice.value = filters.maxPrice < 50000 ? filters.maxPrice : null;
    activeCategorySlugs.value = [...filters.categories];
    activeSortBy.value = filters.sortBy;

    const withoutTemp = selectedTaxonomyKeys.value.filter((k) => k !== 'iced' && k !== 'hot');
    if (filters.temperature === 'iced') {
      withoutTemp.push('iced');
    } else if (filters.temperature === 'hot') {
      withoutTemp.push('hot');
    }
    selectedTaxonomyKeys.value = withoutTemp;

    activeDietaryFilters.value = [...filters.dietary];

    if (filters.categories.length === 1) {
      const matched = activeCategories.value.find((c) =>
        matchesDrawerCategorySlug(c.slug, filters.categories[0]),
      );
      activeCategory.value = matched ? matched.slug : 'all';
    } else {
      activeCategory.value = 'all';
    }
  }

  function productMatchesFilters(product: V2CatalogProduct): boolean {
    const query = searchQuery.value.trim().toLowerCase();
    const maxPriceLimit = isPriceUnder30k.value ? 30000 : activeMaxPrice.value;

    if (query) {
      const matchText =
        product.name.toLowerCase().includes(query) ||
        (product.description || '').toLowerCase().includes(query) ||
        (product.tag || '').toLowerCase().includes(query) ||
        (product.badge || '').toLowerCase().includes(query);
      if (!matchText) return false;
    }

    if (isBestSellerOnly.value && !product.isBestSeller) {
      return false;
    }

    if (isFavoriteOnly.value && !favoriteSlugs.value.includes(product.slug)) {
      return false;
    }

    if (maxPriceLimit !== null) {
      if (isPriceUnder30k.value && product.price >= maxPriceLimit) return false;
      if (!isPriceUnder30k.value && product.price > maxPriceLimit) return false;
    }

    if (selectedTaxonomyKeys.value.length > 0) {
      const activeChips = dynamicTaxonomyChips.value;
      for (const key of selectedTaxonomyKeys.value) {
        const chip = activeChips.find((c) => c.key === key);
        if (chip && !chip.matchProduct(product)) {
          return false;
        }
      }
    }

    if (activeDietaryFilters.value.length > 0) {
      for (const diet of activeDietaryFilters.value) {
        const nut = (product.nutritionNote || '').toLowerCase();
        const tag = (product.tag || '').toLowerCase();
        if (diet === 'plant_based') {
          const hasOat = productHasAvailableVariantOrOption(
            product,
            (n) => n.includes('oat') || n.includes('almond'),
          );
          if (!hasOat && !tag.includes('plant-based') && !nut.includes('oat')) return false;
        } else if (diet === 'sugar_free') {
          const hasZero = productHasAvailableVariantOrOption(
            product,
            (n) => n.includes('tanpa gula') || n.includes('0%'),
          );
          if (!hasZero && !nut.includes('zero sugar') && !tag.includes('tanpa gula')) return false;
        } else if (diet === 'less_sweet') {
          const hasLess = productHasAvailableVariantOrOption(
            product,
            (n) => n.includes('less sweet') || n.includes('50%'),
          );
          if (!hasLess) return false;
        } else if (diet === 'low_cal') {
          const calMatch = nut.match(/(\d+)\s*(?:kkal|kcal|kal)\b/);
          const parsedCal = calMatch ? Number(calMatch[1]) : null;
          const hasLowCalOption = productHasAvailableVariantOrOption(
            product,
            (n) =>
              n.includes('rendah kalori') ||
              n.includes('low cal') ||
              n.includes('tanpa gula') ||
              n.includes('0%'),
          );
          const isLowCalTagged =
            (parsedCal !== null && parsedCal <= 150) ||
            nut.includes('rendah kalori') ||
            nut.includes('low cal') ||
            tag.includes('rendah kalori') ||
            tag.includes('low cal');
          if (!hasLowCalOption && !isLowCalTagged) return false;
        } else if (diet === 'non_dairy') {
          const hasNonDairyOption = productHasAvailableVariantOrOption(
            product,
            (n) =>
              n.includes('oat') ||
              n.includes('almond') ||
              n.includes('soy') ||
              n.includes('non-dairy') ||
              n.includes('non dairy'),
          );
          const isTaggedNonDairy =
            nut.includes('non-dairy') ||
            nut.includes('non dairy') ||
            nut.includes('bebas susu') ||
            nut.includes('oat') ||
            tag.includes('non-dairy') ||
            tag.includes('plant-based');
          const combinedText = `${product.name} ${product.description || ''} ${nut}`.toLowerCase();
          const containsDairy =
            /\b(susu|milk|dairy|latte|cappuccino|creamer|krimer|keju|cheese|butter|mentega)\b/.test(
              combinedText,
            );
          if (!hasNonDairyOption && !isTaggedNonDairy && containsDairy) return false;
        }
      }
    }

    return true;
  }

  function sortMenuProducts(items: V2CatalogProduct[]): V2CatalogProduct[] {
    if (activeSortBy.value === 'cheapest') {
      return [...items].sort((a, b) => a.price - b.price);
    }
    if (activeSortBy.value === 'newest') {
      return [...items].sort((a, b) => {
        const ta = Date.parse(a.createdAt || '') || 0;
        const tb = Date.parse(b.createdAt || '') || 0;
        return tb - ta;
      });
    }
    return items;
  }

  const displayedSections = computed<MenuSectionView[]>(() => {
    const sections: MenuSectionView[] = [];
    const activeCatIds = new Set(activeCategories.value.map((c) => c.id));

    for (const cat of activeCategories.value) {
      if (activeCategory.value !== 'all' && cat.slug !== activeCategory.value) continue;
      if (
        activeCategory.value === 'all' &&
        activeCategorySlugs.value.length > 0 &&
        !activeCategorySlugs.value.some((slug) => matchesDrawerCategorySlug(cat.slug, slug))
      ) {
        continue;
      }
      const items = sortMenuProducts(
        activeProducts.value.filter(
          (p) => p.categoryId === cat.id && productMatchesFilters(p),
        ),
      );
      if (items.length > 0) {
        sections.push({
          id: cat.id,
          slug: cat.slug,
          title: cat.name,
          indicatorClass: getCategoryIndicatorClass(cat.slug),
          items,
        });
      }
    }

    if (activeCategory.value === 'all' && activeCategorySlugs.value.length === 0) {
      const uncategorized = sortMenuProducts(
        activeProducts.value.filter(
          (p) => (!p.categoryId || !activeCatIds.has(p.categoryId)) && productMatchesFilters(p),
        ),
      );
      if (uncategorized.length > 0) {
        sections.push({
          id: 'uncategorized',
          slug: 'lainnya',
          title: 'Menu Lainnya',
          indicatorClass: 'bg-[#0F3822]',
          items: uncategorized,
        });
      }
    }

    return sections;
  });

  const totalDisplayedCount = computed(() =>
    displayedSections.value.reduce((acc, sec) => acc + sec.items.length, 0),
  );

  const hasAdvancedFilter = computed(
    () =>
      activeMaxPrice.value !== null ||
      activeCategorySlugs.value.length > 0 ||
      activeSortBy.value !== 'popular' ||
      selectedTaxonomyKeys.value.length > 0 ||
      activeDietaryFilters.value.length > 0,
  );

  function resetAllMenuFilters() {
    searchQuery.value = '';
    activeCategory.value = 'all';
    activeCategorySlugs.value = [];
    activeSortBy.value = 'popular';
    activeMaxPrice.value = null;
    isPriceUnder30k.value = false;
    isBestSellerOnly.value = false;
    isFavoriteOnly.value = false;
    selectedTaxonomyKeys.value = [];
    activeDietaryFilters.value = [];
  }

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

  function hasProductOptions(product: V2CatalogProduct): boolean {
    const hasVariants = (product.variants || []).length > 0;
    const hasActiveAddonGroups = (product.addonGroups || []).some((g) => g.isActive !== false);
    return hasVariants || hasActiveAddonGroups;
  }

  function openProductDetail(slug: string) {
    router.push(`/menu/${slug}`);
  }

  function handleAddProduct(product: V2CatalogProduct) {
    if (!product.isAvailable) {
      toastStore.error('Menu sedang habis', `${product.name} belum tersedia saat ini.`);
      return;
    }

    if (hasProductOptions(product)) {
      router.push(`/menu/${product.slug}`);
      return;
    }

    const defaultVariant = (product.variants || []).find((v) => v.isAvailable !== false);
    const basePrice = toSafeBigInt(product.price);
    const variantAdjustment = defaultVariant ? toSafeBigInt(defaultVariant.priceAdjustment) : 0n;

    const newItem = {
      cartItemId: `${product.id}-${Date.now()}`,
      productId: product.id,
      productSlug: product.slug,
      productName: product.name,
      basePrice,
      variantId: defaultVariant?.id,
      variantName: defaultVariant?.name,
      variantAdjustment,
      unitPrice: basePrice + variantAdjustment,
      quantity: 1,
      selectedAddons: [],
      isPreorder: product.isPreorder,
      preorderLeadDays: product.preorderLeadDays,
      preorderNote: product.preorderNote,
      poBatchId: product.poBatchId ?? null,
    };

    const check = cartStore.canAddItem(newItem);
    if (!check.allowed) {
      router.push(`/menu/${product.slug}`);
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

  function handleCheckout() {
    router.push('/checkout');
  }

  return {
    viewMode,
    rawProducts,
    catalogLoading,
    catalogError,
    favoriteSlugs,
    selectedVoucherCode,
    isVoucherDetailOpen,
    selectedDetailPromo,
    isFilterDrawerOpen,
    hasBestSellerProducts,
    isBestSellerOnly,
    isFavoriteOnly,
    isPriceUnder30k,
    selectedTaxonomyKeys,
    hasAdvancedFilter,
    orderType,
    searchQuery,
    activeCategory,
    activeCategories,
    featuredPromo,
    isFeaturedPromoSelected,
    dynamicTaxonomyChips,
    displayedSections,
    totalDisplayedCount,
    cartCount,
    isCartBarVisible,
    activeCartItemName,
    activeCartItemDetail,
    loadCatalogFromApi,
    openFeaturedPromoDetail,
    handleFeaturedPromoAction,
    toggleTaxonomyChip,
    handleApplyFilter,
    resetAllMenuFilters,
    openProductDetail,
    handleAddProduct,
    handleCheckout,
  };
}
