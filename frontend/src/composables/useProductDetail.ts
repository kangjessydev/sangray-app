import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ApiError } from '@/api/client';
import { useCartStore, type CartSegregationReason } from '@/stores/cart';
import { useToastStore } from '@/stores/toast';
import {
  isV2ProductFavorite,
  toggleV2ProductFavorite,
  V2_FAVORITES_STORAGE_KEY,
  V2_FAVORITES_UPDATED_EVENT,
} from '@/utils/catalogStorage';
import {
  fetchPublicCatalog,
  fetchPublicProductBySlug,
  isUuid,
  type V2CatalogCategory,
  type V2CatalogProduct,
  type V2ProductAddonGroup,
  type V2ProductAddonOption,
  type V2ProductVariant,
} from '@/utils/catalogApi';
import type { CartItem } from '@/types';

const toSafeBigInt = (val: unknown): bigint => BigInt(Math.round(Number(val) || 0));

export function getSortedAddonOptions(group: V2ProductAddonGroup): V2ProductAddonOption[] {
  return [...(group.options || [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

export function getGroupDisplayType(group: V2ProductAddonGroup): 'tab' | 'radio' | 'checkbox' {
  if (group.displayType === 'tab' || group.displayType === 'radio' || group.displayType === 'checkbox') {
    return group.displayType;
  }
  return group.maxSelections > 1 ? 'checkbox' : 'radio';
}

export function useProductDetail() {
  const route = useRoute();
  const router = useRouter();
  const cartStore = useCartStore();
  const toastStore = useToastStore();

  const editCartItemId = computed(() => (route.query.editCartItemId as string) || '');
  const editingCartItem = computed(() => {
    if (!editCartItemId.value) return undefined;
    const found = cartStore.items.find((i) => i.cartItemId === editCartItemId.value);
    if (!found) return undefined;
    if (
      currentProduct.value &&
      found.productId !== currentProduct.value.id &&
      found.productSlug !== currentProduct.value.slug
    ) {
      return undefined;
    }
    return found;
  });

  const currentProduct = ref<V2CatalogProduct | undefined>(undefined);
  const currentCategory = ref<V2CatalogCategory | undefined>(undefined);
  const productLoading = ref(true);
  const productError = ref<string | null>(null);

  const isFavorite = ref(false);
  const selectedVariantId = ref<string | null>(null);
  const selectedAddonIds = ref<Record<string, string[]>>({});
  const kitchenNotes = ref('');
  const quantity = ref(1);

  const isCartSegregationSheetOpen = ref(false);
  const pendingCartItem = ref<CartItem | null>(null);
  const segregationReason = ref<CartSegregationReason | null>(null);

  const isShareDrawerOpen = ref(false);
  const isProfileDrawerOpen = ref(false);

  function syncFavoriteFromStorage() {
    const slug = currentProduct.value?.slug;
    isFavorite.value = slug ? isV2ProductFavorite(slug) : false;
  }

  function handleStorageSync(event: StorageEvent) {
    if (event.key === null || event.key === V2_FAVORITES_STORAGE_KEY) {
      syncFavoriteFromStorage();
    }
  }

  async function loadProductBySlug() {
    const rawSlug = String(route.params.slug || '').trim();
    if (!rawSlug) {
      currentProduct.value = undefined;
      currentCategory.value = undefined;
      productError.value = null;
      productLoading.value = false;
      return;
    }

    productLoading.value = true;
    productError.value = null;
    try {
      if (isUuid(rawSlug)) {
        const catalog = await fetchPublicCatalog();
        const matched = catalog.products.find(
          (p) => (p.id === rawSlug || p.slug === rawSlug) && p.isActive !== false,
        );
        currentProduct.value = matched;
        currentCategory.value = matched?.categoryId
          ? catalog.categories.find((c) => c.id === matched.categoryId && c.isActive !== false)
          : undefined;
      } else {
        const product = await fetchPublicProductBySlug(rawSlug);
        currentProduct.value = product.isActive !== false ? product : undefined;
        if (product.category !== undefined) {
          currentCategory.value = product.category
            ? {
                id: product.category.id,
                name: product.category.name,
                slug: product.category.slug,
                description: '',
                imagePath: '',
                sortOrder: 0,
                isActive: true,
                createdAt: '',
                updatedAt: '',
              }
            : undefined;
        } else if (currentProduct.value?.categoryId) {
          try {
            const catalog = await fetchPublicCatalog();
            currentCategory.value = catalog.categories.find(
              (c) => c.id === currentProduct.value?.categoryId && c.isActive !== false,
            );
          } catch {
            currentCategory.value = undefined;
          }
        } else {
          currentCategory.value = undefined;
        }
      }
      syncFavoriteFromStorage();
    } catch (err) {
      const status =
        err instanceof ApiError
          ? err.statusCode
          : (err as { statusCode?: number; status?: number })?.statusCode ??
            (err as { status?: number })?.status;
      const msg = err instanceof Error ? err.message : '';
      if (status === 404 || /not found|tidak ditemukan/i.test(msg)) {
        currentProduct.value = undefined;
        productError.value = null;
      } else {
        currentProduct.value = undefined;
        productError.value =
          msg || 'Gagal memuat detail menu dari server. Periksa koneksi internet Anda.';
      }
    } finally {
      productLoading.value = false;
    }
  }

  const activeAddonGroups = computed<V2ProductAddonGroup[]>(() => {
    if (!currentProduct.value) return [];
    const hasVariants = (currentProduct.value.variants || []).length > 0;
    return [...(currentProduct.value.addonGroups || [])]
      .filter((g) => {
        if (g.isActive === false) return false;
        if (hasVariants && g.visibleVariantIds && g.visibleVariantIds.length > 0) {
          return Boolean(selectedVariantId.value && g.visibleVariantIds.includes(selectedVariantId.value));
        }
        return true;
      })
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  });

  function handleBack() {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/menu');
    }
  }

  function handleToggleFavorite() {
    const prod = currentProduct.value;
    if (!prod) return;
    const result = toggleV2ProductFavorite(prod.slug);
    if (!result.ok) {
      toastStore.error('Gagal menyimpan favorit', 'Penyimpanan browser sedang tidak tersedia.');
      return;
    }
    isFavorite.value = result.isFavorite;
    if (result.isFavorite) {
      toastStore.success('Disimpan ke Favorit', `${prod.name} dapat difilter di halaman Menu.`);
    } else {
      toastStore.success('Dihapus dari Favorit', prod.name);
    }
  }

  function initializeSelections(product: V2CatalogProduct | undefined) {
    if (!product) {
      selectedVariantId.value = null;
      selectedAddonIds.value = {};
      quantity.value = 1;
      kitchenNotes.value = '';
      isFavorite.value = false;
      return;
    }

    isFavorite.value = isV2ProductFavorite(product.slug);

    const editItem = editingCartItem.value;
    if (editItem) {
      quantity.value = Math.min(50, Math.max(1, editItem.quantity));
      kitchenNotes.value = editItem.note || '';

      const matchedVariant = (product.variants || []).find(
        (v) => v.id === editItem.variantId && v.isAvailable !== false,
      );
      selectedVariantId.value =
        matchedVariant?.id ??
        (product.variants || []).find((v) => v.isAvailable !== false)?.id ??
        null;

      const addonMap: Record<string, string[]> = {};
      const editOptionIds = new Set(editItem.selectedAddons.map((a) => a.optionId));
      for (const group of activeAddonGroups.value) {
        const sortedOpts = getSortedAddonOptions(group);
        const matched = sortedOpts
          .filter((o) => o.isAvailable !== false && editOptionIds.has(o.id))
          .map((o) => o.id);
        if (matched.length > 0) {
          addonMap[group.id] = matched.slice(0, Math.max(1, group.maxSelections));
        } else if (group.minSelections >= 1) {
          const defaults = sortedOpts
            .filter((o) => o.isAvailable !== false)
            .slice(0, group.minSelections)
            .map((o) => o.id);
          addonMap[group.id] = defaults;
        } else {
          addonMap[group.id] = [];
        }
      }
      selectedAddonIds.value = addonMap;
      return;
    }

    quantity.value = 1;
    kitchenNotes.value = '';

    const firstAvailVariant = (product.variants || []).find((v) => v.isAvailable !== false);
    selectedVariantId.value = firstAvailVariant?.id ?? null;

    const addonMap: Record<string, string[]> = {};
    for (const group of activeAddonGroups.value) {
      const sortedOpts = getSortedAddonOptions(group);
      if (group.minSelections >= 1) {
        addonMap[group.id] = sortedOpts
          .filter((o) => o.isAvailable !== false)
          .slice(0, group.minSelections)
          .map((o) => o.id);
      } else {
        addonMap[group.id] = [];
      }
    }
    selectedAddonIds.value = addonMap;
  }

  watch(
    () => [currentProduct.value?.id, editCartItemId.value],
    () => {
      initializeSelections(currentProduct.value);
    },
    { immediate: true },
  );

  watch(selectedVariantId, () => {
    if (!currentProduct.value) return;
    let updated = false;
    const nextMap = { ...selectedAddonIds.value };
    for (const group of activeAddonGroups.value) {
      const availOptions = getSortedAddonOptions(group).filter((o) => o.isAvailable !== false);
      const availOptionIds = new Set(availOptions.map((o) => o.id));
      const rawSelected = nextMap[group.id] || [];
      const filteredSelected = rawSelected.filter((id) => availOptionIds.has(id));
      if (filteredSelected.length !== rawSelected.length) {
        nextMap[group.id] = filteredSelected;
        updated = true;
      }
      if (group.minSelections >= 1 && availOptions.length > 0 && filteredSelected.length < group.minSelections) {
        const needed = group.minSelections - filteredSelected.length;
        const extras = availOptions
          .map((o) => o.id)
          .filter((id) => !filteredSelected.includes(id))
          .slice(0, needed);
        nextMap[group.id] = [...filteredSelected, ...extras];
        updated = true;
      }
    }
    if (updated) {
      selectedAddonIds.value = nextMap;
    }
  });

  watch(
    () => route.params.slug,
    () => {
      window.scrollTo({ top: 0, behavior: 'instant' });
      void loadProductBySlug();
    },
  );

  onMounted(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    void loadProductBySlug();
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', handleStorageSync);
      window.addEventListener(V2_FAVORITES_UPDATED_EVENT, syncFavoriteFromStorage);
    }
  });

  onUnmounted(() => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorageSync);
      window.removeEventListener(V2_FAVORITES_UPDATED_EVENT, syncFavoriteFromStorage);
    }
  });

  const selectedVariant = computed<V2ProductVariant | undefined>(() => {
    if (!currentProduct.value || !selectedVariantId.value) return undefined;
    return (currentProduct.value.variants || []).find((v) => v.id === selectedVariantId.value);
  });

  function selectVariant(variant: V2ProductVariant) {
    if (variant.isAvailable === false) return;
    selectedVariantId.value = variant.id;
  }

  function isOptionSelected(groupId: string, optionId: string): boolean {
    return (selectedAddonIds.value[groupId] || []).includes(optionId);
  }

  function selectSingleOption(group: V2ProductAddonGroup, option: V2ProductAddonOption) {
    if (option.isAvailable === false) return;
    const alreadySelected = isOptionSelected(group.id, option.id);
    if (alreadySelected && group.minSelections === 0 && group.maxSelections === 1) {
      selectedAddonIds.value = {
        ...selectedAddonIds.value,
        [group.id]: [],
      };
      return;
    }
    selectedAddonIds.value = {
      ...selectedAddonIds.value,
      [group.id]: [option.id],
    };
  }

  function toggleCheckboxOption(group: V2ProductAddonGroup, option: V2ProductAddonOption) {
    if (option.isAvailable === false) return;
    const current = [...(selectedAddonIds.value[group.id] || [])];
    const idx = current.indexOf(option.id);
    if (idx > -1) {
      if (current.length <= group.minSelections) return;
      current.splice(idx, 1);
    } else {
      if (group.maxSelections > 0 && current.length >= group.maxSelections) return;
      current.push(option.id);
    }
    selectedAddonIds.value = {
      ...selectedAddonIds.value,
      [group.id]: current,
    };
  }

  const missingRequiredGroups = computed(() => {
    return activeAddonGroups.value.filter((group) => {
      if (group.minSelections < 1) return false;
      const availCount = getSortedAddonOptions(group).filter((o) => o.isAvailable !== false).length;
      if (availCount < group.minSelections) return true;
      const selectedCount = (selectedAddonIds.value[group.id] || []).length;
      return selectedCount < group.minSelections;
    });
  });

  const hasOutOfStockRequiredGroup = computed(() => {
    return missingRequiredGroups.value.some((group) => {
      const availCount = getSortedAddonOptions(group).filter((o) => o.isAvailable !== false).length;
      return availCount < group.minSelections;
    });
  });

  const isSelectionValid = computed(() => {
    const prod = currentProduct.value;
    if (!prod || !prod.isAvailable) return false;
    if ((prod.variants || []).length > 0) {
      if (!selectedVariant.value || selectedVariant.value.isAvailable === false) return false;
    }
    return missingRequiredGroups.value.length === 0;
  });

  const variantAdjustmentNumber = computed(() => selectedVariant.value?.priceAdjustment ?? 0);

  const addonsTotalNumber = computed(() => {
    let sum = 0;
    for (const group of activeAddonGroups.value) {
      const selectedIds = selectedAddonIds.value[group.id] || [];
      for (const opt of group.options || []) {
        if (opt.isAvailable !== false && selectedIds.includes(opt.id)) {
          sum += opt.price || 0;
        }
      }
    }
    return sum;
  });

  const unitPrice = computed(() => {
    if (!currentProduct.value) return 0;
    return currentProduct.value.price + variantAdjustmentNumber.value + addonsTotalNumber.value;
  });

  const totalPrice = computed(() => unitPrice.value * quantity.value);
  const totalPriceFormatted = computed(() => totalPrice.value.toLocaleString('id-ID'));

  const discountPercent = computed(() => {
    const prod = currentProduct.value;
    if (!prod || !prod.originalPrice || prod.originalPrice <= prod.price) return 0;
    return Math.round(((prod.originalPrice - prod.price) / prod.originalPrice) * 100);
  });

  const shareProductData = computed(() => ({
    name: currentProduct.value?.name || 'Menu Sangray',
    price: currentProduct.value?.price || 0,
    originalPrice: currentProduct.value?.originalPrice ?? undefined,
    image: currentProduct.value?.imagePath || '',
    slug: currentProduct.value?.slug || (route.params.slug as string) || '',
    isBestSeller: currentProduct.value?.isBestSeller,
  }));

  function handleShare() {
    isShareDrawerOpen.value = true;
  }

  function handleAddToCart() {
    const prod = currentProduct.value;
    if (!prod) return;

    if (!prod.isAvailable) {
      toastStore.error('Menu sedang habis', `${prod.name} tidak tersedia saat ini.`);
      return;
    }

    if (missingRequiredGroups.value.length > 0) {
      const firstMissing = missingRequiredGroups.value[0];
      const availCount = getSortedAddonOptions(firstMissing).filter((o) => o.isAvailable !== false).length;
      if (availCount < firstMissing.minSelections) {
        toastStore.error('Opsi wajib sedang habis', `Opsi untuk "${firstMissing.name}" tidak mencukupi.`);
      } else {
        toastStore.error('Pilihan belum lengkap', `Silakan lengkapi pilihan "${firstMissing.name}".`);
      }
      return;
    }

    const selectedAddons: Array<{
      optionId: string;
      groupName?: string;
      name: string;
      price: bigint;
    }> = [];

    for (const group of activeAddonGroups.value) {
      const chosenIds = selectedAddonIds.value[group.id] || [];
      for (const opt of getSortedAddonOptions(group)) {
        if (opt.isAvailable !== false && chosenIds.includes(opt.id)) {
          selectedAddons.push({
            optionId: opt.id,
            groupName: group.name,
            name: opt.name,
            price: toSafeBigInt(opt.price),
          });
        }
      }
    }

    const payload = {
      productId: prod.id,
      productSlug: prod.slug,
      productName: prod.name,
      basePrice: toSafeBigInt(prod.price),
      variantId: selectedVariant.value?.id,
      variantName: selectedVariant.value?.name,
      variantAdjustment: toSafeBigInt(variantAdjustmentNumber.value),
      selectedAddons,
      unitPrice: toSafeBigInt(unitPrice.value),
      quantity: quantity.value,
      note: kitchenNotes.value.trim() || undefined,
      isPreorder: prod.isPreorder,
      preorderLeadDays: prod.preorderLeadDays,
      preorderNote: prod.preorderNote,
      poBatchId: prod.poBatchId ?? null,
    };

    if (editingCartItem.value) {
      cartStore.updateItem(editingCartItem.value.cartItemId, payload);
      toastStore.success('Pesanan diperbarui', prod.name);
      handleBack();
      return;
    }

    const newItem: CartItem = {
      cartItemId: `${prod.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...payload,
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
      toastStore.success('Ditambahkan ke keranjang', prod.name);
    }
    handleBack();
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
    handleBack();
  }

  function cancelReplaceCart() {
    pendingCartItem.value = null;
    segregationReason.value = null;
    isCartSegregationSheetOpen.value = false;
  }

  return {
    router,
    editingCartItem,
    currentProduct,
    currentCategory,
    productLoading,
    productError,
    isFavorite,
    selectedVariantId,
    selectedAddonIds,
    kitchenNotes,
    quantity,
    isCartSegregationSheetOpen,
    segregationReason,
    isShareDrawerOpen,
    isProfileDrawerOpen,
    activeAddonGroups,
    missingRequiredGroups,
    hasOutOfStockRequiredGroup,
    isSelectionValid,
    totalPriceFormatted,
    discountPercent,
    shareProductData,
    loadProductBySlug,
    handleBack,
    handleToggleFavorite,
    selectVariant,
    selectSingleOption,
    toggleCheckboxOption,
    handleShare,
    handleAddToCart,
    confirmReplaceCart,
    cancelReplaceCart,
  };
}
