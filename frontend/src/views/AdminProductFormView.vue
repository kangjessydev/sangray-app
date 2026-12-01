<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { AlertCircle, Check, Coffee, Info, Loader2, RefreshCw, Trash2, X } from 'lucide-vue-next';
import { ApiError, formatRupiah, request } from '@/api/client';
import BottomSheet from '@/components/BottomSheet.vue';
import StaffPageHeader from '@/components/StaffPageHeader.vue';
import ProductAddonGroupSheet from '@/components/admin/product-form/ProductAddonGroupSheet.vue';
import ProductCustomizationsSection from '@/components/admin/product-form/ProductCustomizationsSection.vue';
import ProductIdentitySection from '@/components/admin/product-form/ProductIdentitySection.vue';
import ProductPresetPickerSheet from '@/components/admin/product-form/ProductPresetPickerSheet.vue';
import ProductPricingScheduleSection from '@/components/admin/product-form/ProductPricingScheduleSection.vue';
import ProductVariantEditorSheet from '@/components/admin/product-form/ProductVariantEditorSheet.vue';
import {
  BADGE_PRESETS,
  PREP_TIME_PRESETS,
  TAG_PRESETS,
  formatThousands,
  makeTempId,
  parseDigits,
} from '@/components/admin/product-form/productFormHelpers';
import { useToastStore } from '@/stores/toast';
import {
  deleteAdminProduct,
  fetchAdminCategories,
  fetchAdminProductById,
  fetchAdminProducts,
  isUuid,
  saveAdminProductFull,
  type V2AddonDisplayType,
  type V2CatalogCategory,
  type V2CatalogProduct,
  type V2ProductAddonGroup,
  type V2ProductAddonOption,
  type V2ProductVariant,
} from '@/utils/catalogApi';
import {
  createDefaultDrinkAddonGroups,
  createDefaultDrinkVariants,
  slugifyV2,
} from '@/utils/catalogStorage';

const route = useRoute();
const router = useRouter();
const toastStore = useToastStore();

const productId = computed(() => {
  const raw = route.params.id;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
});

const isEditMode = computed(() => Boolean(productId.value));
const isLoading = ref(true);
const loadError = ref<string | null>(null);
const notFound = ref(false);
const isSaving = ref(false);
const isDeleting = ref(false);
const existingProduct = ref<V2CatalogProduct | null>(null);

const categories = ref<V2CatalogCategory[]>([]);
const poBatches = ref<Array<{ id: string; name: string }>>([]);
const isSlugManual = ref(false);
const validationError = ref<string | null>(null);

// Form State (100% cermin skema products PostgreSQL)
const name = ref('');
const slug = ref('');
const categoryId = ref<string | null>(null);
const poBatchId = ref<string | null>(null);
const description = ref('');
const imagePath = ref('');
const sortOrder = ref<number>(0);

// Identitas, sorotan, waktu saji, nutrisi
const badge = ref('');
const tag = ref('');
const prepTime = ref('');
const nutritionNote = ref('');

// Harga, ketersediaan, dan pre-order
const priceInput = ref<string>('0');
const hasDiscountPrice = ref<boolean>(false);
const originalPriceInput = ref<string>('');
const isAvailable = ref(true);
const isActive = ref(true);
const isPreorder = ref(false);
const preorderLeadDays = ref<number>(1);
const preorderNote = ref('');

// Varian & Grup Addon
const variants = ref<V2ProductVariant[]>([]);
const addonGroups = ref<V2ProductAddonGroup[]>([]);

// State BottomSheet
const isDeleteSheetOpen = ref(false);
const isCategorySheetOpen = ref(false);
const isBadgeSheetOpen = ref(false);
const isTagSheetOpen = ref(false);
const isPrepTimeSheetOpen = ref(false);

const isVariantSheetOpen = ref(false);
const editingVariantIndex = ref<number | null>(null);

const isGroupSheetOpen = ref(false);
const editingGroupIndex = ref<number | null>(null);

const editingVariant = computed(() =>
  editingVariantIndex.value !== null ? variants.value[editingVariantIndex.value] ?? null : null,
);

const editingGroup = computed(() =>
  editingGroupIndex.value !== null ? addonGroups.value[editingGroupIndex.value] ?? null : null,
);

const parsedOriginalPrice = computed<number | null>(() => parseDigits(originalPriceInput.value));

const selectedCategory = computed(() =>
  categories.value.find((c) => c.id === categoryId.value) || null,
);

const isPastryCategory = computed(() => {
  const cat = selectedCategory.value;
  if (!cat) return false;
  const combined = `${cat.slug} ${cat.name}`.toLowerCase();
  return (
    combined.includes('pastry') ||
    combined.includes('bake') ||
    combined.includes('roti') ||
    combined.includes('kue')
  );
});

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) {
    return err.message.trim();
  }
  return fallback;
}

function hydrateFormFromProduct(existing: V2CatalogProduct) {
  name.value = existing.name;
  slug.value = existing.slug;
  isSlugManual.value = true;
  categoryId.value = existing.categoryId;
  poBatchId.value = existing.poBatchId ?? null;
  description.value = existing.description || '';
  imagePath.value = existing.imagePath || '';
  sortOrder.value = existing.sortOrder ?? 0;

  badge.value = existing.badge || '';
  tag.value = existing.tag || '';
  prepTime.value = existing.prepTime || '';
  nutritionNote.value = existing.nutritionNote || '';

  priceInput.value = formatThousands(existing.price);
  hasDiscountPrice.value = Boolean(existing.originalPrice && existing.originalPrice > 0);
  originalPriceInput.value =
    existing.originalPrice !== null && existing.originalPrice !== undefined && existing.originalPrice > 0
      ? formatThousands(existing.originalPrice)
      : '';
  isAvailable.value = existing.isAvailable;
  isActive.value = existing.isActive;
  isPreorder.value = existing.isPreorder;
  preorderLeadDays.value = existing.preorderLeadDays || 1;
  preorderNote.value = existing.preorderNote || '';

  variants.value = (existing.variants || []).map((v) => ({
    ...v,
    icon: v.icon ?? null,
  }));
  addonGroups.value = (existing.addonGroups || []).map((g) => ({
    ...g,
    displayType: g.displayType || (g.maxSelections > 1 ? 'checkbox' : 'radio'),
    visibleVariantIds:
      Array.isArray(g.visibleVariantIds) && g.visibleVariantIds.length > 0
        ? [...g.visibleVariantIds]
        : null,
    options: (g.options || []).map((o) => ({
      ...o,
      description: o.description || '',
      badge: o.badge || '',
      icon: o.icon ?? null,
    })),
  }));
}

async function loadFormData() {
  isLoading.value = true;
  loadError.value = null;
  notFound.value = false;

  try {
    const fetchPoBatchesSafe = () =>
      request<Array<{ id: string; name: string }>>('/admin/preorder/batches')
        .then((rows) => (Array.isArray(rows) ? rows.map((b) => ({ id: b.id, name: b.name })) : []))
        .catch(() => []);

    if (productId.value) {
      if (!isUuid(productId.value)) {
        notFound.value = true;
        return;
      }

      const [cats, existing, batches] = await Promise.all([
        fetchAdminCategories(),
        fetchAdminProductById(productId.value),
        fetchPoBatchesSafe(),
      ]);
      categories.value = cats;
      poBatches.value = batches;
      existingProduct.value = existing;
      hydrateFormFromProduct(existing);
    } else {
      const [cats, allProducts, batches] = await Promise.all([
        fetchAdminCategories(),
        fetchAdminProducts(),
        fetchPoBatchesSafe(),
      ]);
      categories.value = cats;
      poBatches.value = batches;
      existingProduct.value = null;

      if (cats.length > 0 && !categoryId.value) {
        categoryId.value = cats[0].id;
      }
      const maxOrder = allProducts.reduce((acc, p) => Math.max(acc, p.sortOrder || 0), 0);
      sortOrder.value = maxOrder + 1;
    }
  } catch (err) {
    if (err instanceof ApiError && err.statusCode === 404) {
      notFound.value = true;
      return;
    }
    const message = extractErrorMessage(err, 'Gagal memuat data menu dari server.');
    loadError.value = message;
    toastStore.error(message);
  } finally {
    isLoading.value = false;
  }
}

onMounted(() => {
  void loadFormData();
});

watch(name, (newName) => {
  if (!isSlugManual.value) {
    slug.value = slugifyV2(newName);
  }
});

function toggleSlugLock() {
  isSlugManual.value = !isSlugManual.value;
  if (!isSlugManual.value) {
    slug.value = slugifyV2(name.value);
  }
}

function selectCategory(id: string | null) {
  categoryId.value = id;
  isCategorySheetOpen.value = false;
}

// --- Preset Minuman Sangray & Kosongkan ---
function applySangrayDrinkPreset() {
  const prefix = makeTempId('preset');
  variants.value = createDefaultDrinkVariants(prefix);
  addonGroups.value = createDefaultDrinkAddonGroups(prefix);
  toastStore.success('Preset Minuman Sangray diterapkan');
}

function clearCustomizations() {
  variants.value = [];
  addonGroups.value = [];
  toastStore.success('Varian & grup addon dikosongkan');
}

// --- Editor Varian ---
function openNewVariantSheet() {
  editingVariantIndex.value = null;
  isVariantSheetOpen.value = true;
}

function openEditVariantSheet(index: number) {
  if (!variants.value[index]) return;
  editingVariantIndex.value = index;
  isVariantSheetOpen.value = true;
}

function handleSaveVariant(nextItem: V2ProductVariant) {
  if (editingVariantIndex.value === null) {
    variants.value.push(nextItem);
  } else {
    variants.value.splice(editingVariantIndex.value, 1, nextItem);
  }
}

function handleDeleteVariant() {
  if (editingVariantIndex.value === null) return;
  const removed = variants.value[editingVariantIndex.value];
  variants.value.splice(editingVariantIndex.value, 1);

  if (removed?.id) {
    let resetToAllCount = 0;
    addonGroups.value.forEach((g) => {
      if (Array.isArray(g.visibleVariantIds)) {
        const nextIds = g.visibleVariantIds.filter((id) => id !== removed.id);
        if (nextIds.length === 0 && g.visibleVariantIds.length > 0) {
          g.visibleVariantIds = null;
          resetToAllCount++;
        } else {
          g.visibleVariantIds = nextIds.length > 0 ? nextIds : null;
        }
      }
    });
    if (resetToAllCount > 0) {
      toastStore.success('Relasi varian pada grup addon direset ke Semua Varian');
    }
  }
}

// --- Editor Grup & Opsi Addon ---
function openNewGroupSheet() {
  editingGroupIndex.value = null;
  isGroupSheetOpen.value = true;
}

function openEditGroupSheet(index: number) {
  if (!addonGroups.value[index]) return;
  editingGroupIndex.value = index;
  isGroupSheetOpen.value = true;
}

function handleSaveGroup(nextGroup: V2ProductAddonGroup) {
  if (editingGroupIndex.value === null) {
    addonGroups.value.push(nextGroup);
  } else {
    addonGroups.value.splice(editingGroupIndex.value, 1, nextGroup);
  }
}

function handleDeleteGroup() {
  if (editingGroupIndex.value !== null) {
    addonGroups.value.splice(editingGroupIndex.value, 1);
  }
}

// --- Simpan & Hapus Menu ---
async function handleSubmit() {
  if (isSaving.value) return;
  validationError.value = null;

  const trimmedName = name.value.trim();
  if (!trimmedName) {
    validationError.value = 'Nama menu wajib diisi.';
    toastStore.error(validationError.value);
    return;
  }

  const resolvedSlug = slugifyV2(slug.value || trimmedName);
  if (!resolvedSlug) {
    validationError.value = 'Slug menu hanya boleh berisi huruf kecil, angka, dan tanda hubung.';
    toastStore.error(validationError.value);
    return;
  }

  const parsedPrice = parseDigits(priceInput.value);
  if (parsedPrice === null || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
    validationError.value = 'Harga jual harus berupa angka 0 atau lebih.';
    toastStore.error(validationError.value);
    return;
  }
  const numericPrice = parsedPrice;

  let finalOriginalPrice: number | null = null;
  if (hasDiscountPrice.value) {
    const orig = parsedOriginalPrice.value;
    if (orig === null || !Number.isFinite(orig) || orig <= numericPrice) {
      validationError.value = 'Harga coret harus lebih besar dari harga jual.';
      toastStore.error(validationError.value);
      return;
    }
    finalOriginalPrice = orig;
  }

  if (isPreorder.value && (!Number.isFinite(Number(preorderLeadDays.value)) || Number(preorderLeadDays.value) < 1)) {
    validationError.value = 'Lead time pre-order minimal 1 hari.';
    toastStore.error(validationError.value);
    return;
  }

  const seenVariantNames = new Set<string>();
  for (let i = 0; i < variants.value.length; i++) {
    const v = variants.value[i];
    const vName = v.name.trim();
    if (!vName) {
      validationError.value = `Nama varian ke-${i + 1} belum diisi.`;
      toastStore.error(validationError.value);
      return;
    }
    const vKey = vName.toLowerCase();
    if (seenVariantNames.has(vKey)) {
      validationError.value = `Nama varian duplikat dalam satu menu: "${vName}".`;
      toastStore.error(validationError.value);
      return;
    }
    seenVariantNames.add(vKey);
    if (!Number.isFinite(Number(v.priceAdjustment))) {
      validationError.value = `Selisih harga varian "${vName}" tidak valid.`;
      toastStore.error(validationError.value);
      return;
    }
    if (numericPrice + Number(v.priceAdjustment) < 0) {
      validationError.value = `Harga efektif varian "${vName}" (${formatRupiah(numericPrice + Number(v.priceAdjustment))}) tidak boleh negatif.`;
      toastStore.error(validationError.value);
      return;
    }
  }

  for (let gIdx = 0; gIdx < addonGroups.value.length; gIdx++) {
    const grp = addonGroups.value[gIdx];
    if (!grp.name.trim()) {
      validationError.value = `Nama grup addon ke-${gIdx + 1} belum diisi.`;
      toastStore.error(validationError.value);
      return;
    }
    const grpMinSel = Math.max(0, Math.floor(Number(grp.minSelections) || 0));
    if (grpMinSel >= 1 && grp.options.length < grpMinSel) {
      validationError.value = `Grup addon "${grp.name}" membutuhkan minimal ${grpMinSel} opsi (saat ini ${grp.options.length}).`;
      toastStore.error(validationError.value);
      return;
    }
    for (let oIdx = 0; oIdx < grp.options.length; oIdx++) {
      const opt = grp.options[oIdx];
      if (!opt.name.trim()) {
        validationError.value = `Nama opsi ke-${oIdx + 1} pada grup "${grp.name}" belum diisi.`;
        toastStore.error(validationError.value);
        return;
      }
      if (!Number.isFinite(Number(opt.price)) || Number(opt.price) < 0) {
        validationError.value = `Harga opsi "${opt.name}" harus 0 atau lebih.`;
        toastStore.error(validationError.value);
        return;
      }
    }
  }

  const normalizedVariants: V2ProductVariant[] = variants.value.map((v) => ({
    id: v.id || makeTempId('var'),
    name: v.name.trim(),
    priceAdjustment: Number(v.priceAdjustment) || 0,
    isAvailable: Boolean(v.isAvailable),
    icon: v.icon || null,
  }));

  const validVariantIds = new Set(normalizedVariants.map((v) => v.id));

  const normalizedGroups: V2ProductAddonGroup[] = addonGroups.value.map((g, gIdx) => {
    const minSel = Math.max(0, Math.floor(Number(g.minSelections) || 0));
    const maxSel = Math.max(minSel || 1, Math.floor(Number(g.maxSelections) || 1));
    const displayType: V2AddonDisplayType = g.displayType || (maxSel > 1 ? 'checkbox' : 'radio');
    const sanitizedVisibleIds = Array.isArray(g.visibleVariantIds)
      ? g.visibleVariantIds.filter((id) => validVariantIds.has(id))
      : [];
    return {
      id: g.id || makeTempId('grp'),
      name: g.name.trim(),
      displayType,
      minSelections: minSel,
      maxSelections: maxSel,
      sortOrder: gIdx + 1,
      isActive: Boolean(g.isActive),
      visibleVariantIds: sanitizedVisibleIds.length > 0 ? sanitizedVisibleIds : null,
      options: g.options.map((o: V2ProductAddonOption, oIdx: number) => ({
        id: o.id || makeTempId('opt'),
        name: o.name.trim(),
        description: o.description?.trim() || null,
        badge: o.badge?.trim() || null,
        icon: displayType === 'tab' ? o.icon || null : null,
        price: Math.max(0, Number(o.price) || 0),
        isAvailable: Boolean(o.isAvailable),
        sortOrder: oIdx + 1,
      })),
    };
  });

  isSaving.value = true;
  try {
    await saveAdminProductFull(
      {
        categoryId: categoryId.value || null,
        poBatchId: isPreorder.value ? poBatchId.value || null : null,
        name: trimmedName,
        slug: resolvedSlug,
        description: description.value.trim(),
        imagePath: imagePath.value.trim(),
        price: numericPrice,
        originalPrice: finalOriginalPrice,
        isAvailable: isAvailable.value,
        isActive: isActive.value,
        isPreorder: isPreorder.value,
        preorderLeadDays: isPreorder.value ? Math.max(1, Math.floor(Number(preorderLeadDays.value) || 1)) : 1,
        preorderNote: isPreorder.value ? preorderNote.value.trim() || null : null,
        sortOrder: Math.max(0, Math.floor(Number(sortOrder.value) || 0)),
        badge: badge.value.trim() || null,
        tag: tag.value.trim() || null,
        prepTime: prepTime.value.trim() || null,
        nutritionNote: nutritionNote.value.trim() || null,
        variants: normalizedVariants,
        addonGroups: normalizedGroups,
      },
      existingProduct.value,
    );

    toastStore.success(isEditMode.value ? `Menu "${trimmedName}" diperbarui` : `Menu "${trimmedName}" ditambahkan`);
    router.push('/admin/menu');
  } catch (err) {
    const message = extractErrorMessage(err, 'Gagal menyimpan menu ke server.');
    validationError.value = message;
    toastStore.error(message);
  } finally {
    isSaving.value = false;
  }
}

async function handleConfirmDelete() {
  if (!productId.value || isDeleting.value) return;
  isDeleting.value = true;
  try {
    const res = await deleteAdminProduct(productId.value);
    isDeleteSheetOpen.value = false;
    if (res.archived && !res.deleted) {
      toastStore.success(
        `Menu "${name.value || 'Produk'}" diarsipkan`,
        'Produk memiliki riwayat pesanan sehingga disembunyikan dari katalog, bukan dihapus permanen.',
      );
    } else {
      toastStore.success(`Menu "${name.value || 'Produk'}" dihapus dari katalog`);
    }
    router.push('/admin/menu');
  } catch (err) {
    toastStore.error(extractErrorMessage(err, 'Gagal menghapus menu dari server.'));
  } finally {
    isDeleting.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 pb-32 max-w-md mx-auto">
    <!-- STICKY TOP BAR SERAGAM -->
    <StaffPageHeader
      :title="isEditMode ? 'Edit Menu' : 'Tambah Menu'"
      subtitle="Katalog Database Sangray"
      show-back
      back-label="Kembali ke Kelola Menu"
      @back="router.push('/admin/menu')"
    >
      <template #actions>
        <button
          v-if="isEditMode && !notFound && !isLoading && !loadError"
          type="button"
          aria-label="Hapus menu ini"
          :disabled="isSaving || isDeleting"
          @click="isDeleteSheetOpen = true"
          class="h-9 w-9 rounded-full bg-rose-50 hover:bg-rose-100 active:scale-95 disabled:opacity-50 text-rose-600 border border-rose-200/70 flex items-center justify-center transition-[transform,background-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
        >
          <Trash2 class="w-4 h-4" aria-hidden="true" />
        </button>
      </template>
    </StaffPageHeader>

    <!-- STATE LOADING -->
    <main v-if="isLoading" class="p-4 space-y-4" aria-label="Memuat formulir menu">
      <div
        v-for="n in 3"
        :key="n"
        class="rounded-3xl bg-white border border-gray-200/70 p-4 shadow-sm animate-pulse space-y-3"
      >
        <div class="h-4 w-1/3 rounded-lg bg-gray-200/80" />
        <div class="h-10 w-full rounded-2xl bg-gray-100" />
        <div class="h-10 w-2/3 rounded-2xl bg-gray-100" />
      </div>
    </main>

    <!-- STATE ERROR -->
    <main v-else-if="loadError" class="p-4">
      <div
        role="alert"
        class="rounded-3xl bg-white border border-rose-200 p-8 text-center space-y-3 shadow-sm"
      >
        <div class="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <AlertCircle class="w-6 h-6" />
        </div>
        <h2 class="text-sm font-black text-gray-900">Gagal Memuat Data Menu</h2>
        <p class="text-xs text-rose-700 leading-relaxed">{{ loadError }}</p>
        <div class="flex items-center justify-center gap-2 pt-1">
          <button
            type="button"
            @click="router.push('/admin/menu')"
            class="h-10 px-4 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold inline-flex items-center justify-center cursor-pointer"
          >
            Kembali
          </button>
          <button
            type="button"
            @click="loadFormData"
            class="h-10 px-4 rounded-full bg-[#0F3822] hover:bg-[#18492E] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RefreshCw class="w-3.5 h-3.5" />
            <span>Coba Lagi</span>
          </button>
        </div>
      </div>
    </main>

    <!-- STATE NOT FOUND -->
    <main v-else-if="notFound" class="p-4">
      <div class="rounded-3xl bg-white border border-gray-200/70 p-8 text-center space-y-3 shadow-sm">
        <div class="w-12 h-12 rounded-2xl bg-[#F7FAF8] text-gray-400 flex items-center justify-center mx-auto">
          <Coffee class="w-6 h-6" />
        </div>
        <h2 class="text-sm font-black text-gray-900">Menu Tidak Ditemukan</h2>
        <p class="text-xs text-gray-500 leading-relaxed">
          Data menu tidak ditemukan atau sudah dihapus dari database katalog Sangray.
        </p>
        <button
          type="button"
          @click="router.push('/admin/menu')"
          class="h-11 px-5 rounded-full bg-[#0F3822] text-white text-xs font-bold inline-flex items-center justify-center cursor-pointer"
        >
          Kembali ke Kelola Menu
        </button>
      </div>
    </main>

    <!-- FORM UTAMA -->
    <main v-else class="p-4 space-y-4">
      <!-- Error Banner Inline -->
      <div
        v-if="validationError"
        role="alert"
        class="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-700"
      >
        <Info class="w-4 h-4 shrink-0 mt-0.5" />
        <span class="font-semibold">{{ validationError }}</span>
      </div>

      <!-- KARTU 1: FOTO & IDENTITAS MENU -->
      <ProductIdentitySection
        v-model:name="name"
        v-model:slug="slug"
        v-model:nutrition-note="nutritionNote"
        v-model:description="description"
        v-model:image-path="imagePath"
        :is-slug-manual="isSlugManual"
        :selected-category-name="selectedCategory?.name ?? null"
        :badge="badge"
        :tag="tag"
        @toggle-slug-lock="toggleSlugLock"
        @open-category="isCategorySheetOpen = true"
        @open-badge="isBadgeSheetOpen = true"
        @open-tag="isTagSheetOpen = true"
      />

      <!-- KARTU 2: HARGA, WAKTU SAJI & KETERSEDIAAN -->
      <ProductPricingScheduleSection
        v-model:price-input="priceInput"
        v-model:has-discount-price="hasDiscountPrice"
        v-model:original-price-input="originalPriceInput"
        v-model:is-available="isAvailable"
        v-model:is-active="isActive"
        v-model:is-preorder="isPreorder"
        v-model:preorder-lead-days="preorderLeadDays"
        v-model:preorder-note="preorderNote"
        v-model:po-batch-id="poBatchId"
        :po-batches="poBatches"
        :prep-time="prepTime"
        @open-prep-time="isPrepTimeSheetOpen = true"
      />

      <!-- KARTU 3: VARIAN & GRUP ADDON -->
      <ProductCustomizationsSection
        :variants="variants"
        :addon-groups="addonGroups"
        :is-pastry-category="isPastryCategory"
        :selected-category-name="selectedCategory?.name ?? null"
        @apply-drink-preset="applySangrayDrinkPreset"
        @clear-customizations="clearCustomizations"
        @add-variant="openNewVariantSheet"
        @edit-variant="openEditVariantSheet"
        @add-group="openNewGroupSheet"
        @edit-group="openEditGroupSheet"
      />
    </main>

    <!-- STICKY BOTTOM SAVE BAR -->
    <div
      v-if="!notFound && !isLoading && !loadError"
      class="fixed bottom-0 inset-x-0 z-20 mx-auto max-w-md bg-[#F3F7F4]/95 backdrop-blur-md border-t border-gray-200/70 px-4 py-3"
    >
      <div class="flex items-center justify-between gap-3 mb-2 text-[11px] text-gray-500 tabular-nums">
        <span class="truncate font-semibold text-gray-700">{{ name.trim() || 'Menu Baru' }}</span>
        <span class="font-black text-[#0F3822] shrink-0">{{ formatRupiah(parseDigits(priceInput) ?? 0) }}</span>
      </div>
      <button
        type="button"
        :disabled="isSaving"
        @click="handleSubmit"
        class="w-full h-11 rounded-full bg-[#0F3822] hover:bg-[#18492E] active:scale-[0.99] disabled:opacity-60 text-white text-xs font-bold shadow-sm transition-[transform,background-color] duration-150 inline-flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
      >
        <Loader2 v-if="isSaving" class="w-4 h-4 animate-spin" />
        <span>{{ isSaving ? 'Menyimpan ke Server...' : 'Simpan Menu' }}</span>
      </button>
    </div>

    <!-- BOTTOMSHEET EDITOR VARIAN -->
    <ProductVariantEditorSheet
      v-model:open="isVariantSheetOpen"
      :variant="editingVariant"
      :is-edit="editingVariantIndex !== null"
      :base-price="parseDigits(priceInput) ?? 0"
      @save="handleSaveVariant"
      @delete="handleDeleteVariant"
    />

    <!-- BOTTOMSHEET EDITOR GRUP & OPSI ADDON -->
    <ProductAddonGroupSheet
      v-model:open="isGroupSheetOpen"
      :group="editingGroup"
      :is-edit="editingGroupIndex !== null"
      :variants="variants"
      :default-sort-order="addonGroups.length + 1"
      @save="handleSaveGroup"
      @delete="handleDeleteGroup"
    />

    <!-- BOTTOMSHEET KONFIRMASI HAPUS PRODUK -->
    <BottomSheet
      v-model:open="isDeleteSheetOpen"
      title="Hapus Menu Ini?"
      :description="`Menu &quot;${name || 'ini'}&quot; akan dihapus permanen, atau diarsipkan bila sudah memiliki riwayat pesanan.`"
      content-class="p-5"
      :hide-handle="true"
    >
      <div class="space-y-4">
        <div class="mx-auto h-1.5 w-12 rounded-full bg-gray-200" aria-hidden="true" />
        <div class="space-y-1.5">
          <p class="text-base font-black text-gray-900">Hapus Menu Ini?</p>
          <p class="text-xs text-gray-500 leading-relaxed">
            Menu "{{ name || 'ini' }}" akan dihapus permanen dari katalog. Jika sudah memiliki riwayat pesanan, menu akan otomatis diarsipkan agar data transaksi tetap aman.
          </p>
        </div>

        <div class="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            :disabled="isDeleting"
            @click="isDeleteSheetOpen = false"
            class="h-11 rounded-full bg-gray-100 hover:bg-gray-200 disabled:opacity-50 text-xs font-bold text-gray-800 transition-colors duration-150 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            :disabled="isDeleting"
            @click="handleConfirmDelete"
            class="h-11 rounded-full bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold transition-colors duration-150 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Loader2 v-if="isDeleting" class="w-3.5 h-3.5 animate-spin" />
            <span>{{ isDeleting ? 'Menghapus...' : 'Ya, Hapus Menu' }}</span>
          </button>
        </div>
      </div>
    </BottomSheet>

    <!-- BOTTOMSHEET PILIH KATEGORI -->
    <BottomSheet
      v-model:open="isCategorySheetOpen"
      title="Pilih Kategori"
      description="Kelompokkan menu agar mudah ditemukan pelanggan"
      max-height-class="max-h-[82vh]"
      content-class="p-0"
      :hide-handle="true"
    >
      <template #header="{ close }">
        <div class="px-5 pt-3 pb-3 border-b border-gray-100 space-y-2.5">
          <div class="mx-auto h-1.5 w-12 rounded-full bg-gray-200" aria-hidden="true" />
          <div class="flex items-center justify-between gap-2">
            <div>
              <p class="text-base font-black text-gray-900">Pilih Kategori</p>
              <p class="text-[11px] text-gray-500">
                Kelompokkan menu agar mudah ditemukan pelanggan
              </p>
            </div>
            <button
              type="button"
              aria-label="Tutup pilihan kategori"
              @click="close"
              class="h-8 w-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer"
            >
              <X class="w-4 h-4" />
            </button>
          </div>
        </div>
      </template>

      <div class="p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div class="flex flex-wrap gap-2" role="group" aria-label="Kategori Menu">
          <button
            type="button"
            :aria-pressed="categoryId === null"
            @click="selectCategory(null)"
            class="h-9 px-3.5 rounded-full text-xs font-semibold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
            :class="
              categoryId === null
                ? 'bg-[#0F3822] text-white shadow-xs inline-flex items-center gap-1.5'
                : 'bg-[#E5ECE7] text-gray-800 hover:bg-[#DCE4DE]'
            "
          >
            <Check v-if="categoryId === null" class="h-3.5 w-3.5 shrink-0" />
            <span>Tanpa Kategori</span>
          </button>
          <button
            v-for="cat in categories"
            :key="cat.id"
            type="button"
            :aria-pressed="categoryId === cat.id"
            @click="selectCategory(cat.id)"
            class="h-9 px-3.5 rounded-full text-xs font-semibold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
            :class="
              categoryId === cat.id
                ? 'bg-[#0F3822] text-white shadow-xs inline-flex items-center gap-1.5'
                : 'bg-[#E5ECE7] text-gray-800 hover:bg-[#DCE4DE]'
            "
          >
            <Check v-if="categoryId === cat.id" class="h-3.5 w-3.5 shrink-0" />
            <span>{{ cat.name }}</span>
          </button>
        </div>
      </div>
    </BottomSheet>

    <!-- BOTTOMSHEET PILIH ESTIMASI WAKTU SAJI -->
    <ProductPresetPickerSheet
      v-model:open="isPrepTimeSheetOpen"
      v-model="prepTime"
      title="Estimasi Waktu Saji"
      description="Pilih perkiraan durasi penyiapan pesanan"
      :presets="PREP_TIME_PRESETS"
      custom-input-id="custom-preptime-input"
      custom-placeholder="Contoh: 25–35 mnt"
      custom-aria-label="Estimasi waktu saji custom"
      save-button-label="Simpan Waktu Saji"
      close-label="Tutup pilihan waktu saji"
    />

    <!-- BOTTOMSHEET PILIH BADGE SOROTAN -->
    <ProductPresetPickerSheet
      v-model:open="isBadgeSheetOpen"
      v-model="badge"
      title="Pilih Badge Sorotan"
      description="Label sorotan utama di atas foto produk"
      :presets="BADGE_PRESETS"
      custom-input-id="custom-badge-input"
      custom-placeholder="Contoh: EDISI TERBATAS"
      custom-aria-label="Badge sorotan custom"
      save-button-label="Simpan Badge"
      close-label="Tutup pilihan badge sorotan"
    />

    <!-- BOTTOMSHEET PILIH TAG SINGKAT -->
    <ProductPresetPickerSheet
      v-model:open="isTagSheetOpen"
      v-model="tag"
      title="Pilih Tag Singkat"
      description="Keterangan singkat ciri khas produk"
      :presets="TAG_PRESETS"
      custom-input-id="custom-tag-input"
      custom-placeholder="Contoh: 100% Arabika Lokal"
      custom-aria-label="Tag singkat custom"
      save-button-label="Simpan Tag"
      close-label="Tutup pilihan tag singkat"
    />
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: reduce) {
  * {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}
</style>
