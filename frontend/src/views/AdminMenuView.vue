<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import StaffPageHeader from '@/components/StaffPageHeader.vue';
import {
  AlertCircle,
  Check,
  Coffee,
  FolderKanban,
  GripVertical,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-vue-next';
import { VueDraggable } from 'vue-draggable-plus';
import BottomSheet from '@/components/BottomSheet.vue';
import { formatRupiah } from '@/api/client';
import { useToastStore } from '@/stores/toast';
import { compressImageToWebpDataUrl, isAllowedRasterImageFile } from '@/utils/imageWebp';
import {
  createAdminCategory,
  deleteAdminCategory,
  deleteAdminProduct,
  fetchAdminCategories,
  fetchAdminProducts,
  reorderAdminProducts,
  toggleAdminProductAvailability,
  updateAdminCategory,
  type V2CatalogCategory,
  type V2CatalogProduct,
} from '@/utils/catalogApi';
import { slugifyV2 } from '@/utils/catalogStorage';

const router = useRouter();
const toastStore = useToastStore();

// Katalog Admin terhubung 100% ke PostgreSQL API via v2CatalogApi.ts
const categories = ref<V2CatalogCategory[]>([]);
const products = ref<V2CatalogProduct[]>([]);
const isLoading = ref(true);
const loadError = ref<string | null>(null);

const stockFilter = ref<'all' | 'available' | 'soldout'>('all');
const categoryFilter = ref<string>('all');
const searchQuery = ref('');

// BottomSheet Kelola Kategori (Schema Mirroring: name, slug, description, imagePath, sortOrder, isActive)
const isCategorySheetOpen = ref(false);
const editingCategoryId = ref<string | null>(null);
const categoryFormName = ref('');
const categoryFormSlug = ref('');
const categoryFormDescription = ref('');
const categoryFormImagePath = ref('');
const categoryFormSortOrder = ref<number>(0);
const categoryFormIsActive = ref(true);
const categoryImageInputRef = ref<HTMLInputElement | null>(null);
const isCompressingCategoryImage = ref(false);
const confirmingDeleteCategoryId = ref<string | null>(null);
const isCategoryMutating = ref(false);

// BottomSheet Konfirmasi Hapus Produk
const isDeleteProductSheetOpen = ref(false);
const productToDelete = ref<V2CatalogProduct | null>(null);
const isDeletingProduct = ref(false);

// Toggle ketersediaan & Direct Drag Auto-Save
const togglingProductIds = ref<Set<string>>(new Set());
const isSavingReorder = ref(false);
const reorderContainerRef = ref<HTMLElement | null>(null);
let dragPrevSnapshot: V2CatalogProduct[] | null = null;

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) {
    return err.message.trim();
  }
  return fallback;
}

async function refreshCatalog(showLoadingSpinner = false) {
  if (showLoadingSpinner) {
    isLoading.value = true;
  }
  loadError.value = null;

  try {
    const [cats, prods] = await Promise.all([
      fetchAdminCategories(),
      fetchAdminProducts(),
    ]);
    categories.value = cats;
    products.value = [...prods].sort(
      (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name),
    );
  } catch (err) {
    const message = extractErrorMessage(err, 'Gagal memuat katalog menu dari server.');
    loadError.value = message;
    toastStore.error(message);
  } finally {
    isLoading.value = false;
  }
}

const hasActiveFilter = computed(
  () =>
    stockFilter.value !== 'all' ||
    categoryFilter.value !== 'all' ||
    searchQuery.value.trim().length > 0,
);

const canDirectReorder = computed(
  () => !isLoading.value && !loadError.value && !hasActiveFilter.value && products.value.length >= 2,
);

function handleDragStart() {
  if (!canDirectReorder.value || isSavingReorder.value || togglingProductIds.value.size > 0 || isDeletingProduct.value) return;
  dragPrevSnapshot = [...products.value];
}

async function commitDirectReorder(
  prevList: V2CatalogProduct[],
  nextList: V2CatalogProduct[],
) {
  const isUnchangedOrder =
    prevList.length === nextList.length &&
    prevList.every((prod, idx) => nextList[idx]?.id === prod.id);
  if (isUnchangedOrder) return;

  const changes = nextList
    .map((prod, idx) => ({ id: prod.id, nextOrder: idx + 1, prevOrder: prod.sortOrder }))
    .filter((item) => item.nextOrder !== item.prevOrder);

  if (changes.length === 0) {
    isSavingReorder.value = false;
    return;
  }

  isSavingReorder.value = true;
  try {
    await reorderAdminProducts(
      changes.map((item) => ({ id: item.id, sortOrder: item.nextOrder })),
    );
    products.value = nextList.map((prod, idx) => ({ ...prod, sortOrder: idx + 1 }));
    toastStore.success('Urutan menu tersimpan');
  } catch (err) {
    products.value = prevList;
    toastStore.error(extractErrorMessage(err, 'Gagal menyimpan urutan menu ke server.'));
  } finally {
    isSavingReorder.value = false;
  }
}

async function handleDragEnd() {
  const prev = dragPrevSnapshot;
  dragPrevSnapshot = null;
  if (!prev || !canDirectReorder.value) return;
  await commitDirectReorder(prev, products.value);
}

async function handleKeyboardReorder(fromIdx: number, delta: -1 | 1) {
  if (!canDirectReorder.value || isSavingReorder.value || togglingProductIds.value.size > 0 || isDeletingProduct.value) return;
  const toIdx = fromIdx + delta;
  if (toIdx < 0 || toIdx >= products.value.length) return;

  isSavingReorder.value = true;
  const container = reorderContainerRef.value;
  const beforeTops = new Map<string, number>();
  if (container) {
    container.querySelectorAll<HTMLElement>('[data-product-id]').forEach((el) => {
      const id = el.dataset.productId;
      if (id) beforeTops.set(id, el.getBoundingClientRect().top);
    });
  }

  const prev = [...products.value];
  const next = [...products.value];
  const [moved] = next.splice(fromIdx, 1);
  if (!moved) {
    isSavingReorder.value = false;
    return;
  }
  next.splice(toIdx, 0, moved);
  products.value = next;

  await nextTick();

  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  if (container && !reducedMotion) {
    const animatedEls: HTMLElement[] = [];
    container.querySelectorAll<HTMLElement>('[data-product-id]').forEach((el) => {
      const id = el.dataset.productId;
      if (!id) return;
      const prevTop = beforeTops.get(id);
      if (prevTop === undefined) return;
      const deltaY = prevTop - el.getBoundingClientRect().top;
      if (Math.abs(deltaY) < 1) return;
      el.style.transition = 'none';
      el.style.transform = `translate3d(0, ${deltaY}px, 0)`;
      animatedEls.push(el);
    });

    if (animatedEls.length > 0) {
      void container.offsetHeight;
      window.requestAnimationFrame(() => {
        for (const el of animatedEls) {
          el.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
          el.style.transform = 'translate3d(0, 0, 0)';
        }
        window.setTimeout(() => {
          for (const el of animatedEls) {
            el.style.transition = '';
            el.style.transform = '';
          }
        }, 250);
      });
    }
  }

  const handleBtn = container?.querySelector<HTMLElement>(
    `[data-drag-handle-id="${moved.id}"]`,
  );
  handleBtn?.focus();

  await commitDirectReorder(prev, products.value);
}

onMounted(() => {
  void refreshCatalog(true);
});

const categoryNameMap = computed(() => {
  const map = new Map<string, string>();
  for (const cat of categories.value) {
    map.set(cat.id, cat.name);
  }
  return map;
});

function getCategoryName(categoryId: string | null): string {
  if (!categoryId) return 'Tanpa Kategori';
  return categoryNameMap.value.get(categoryId) || 'Tanpa Kategori';
}

function getCategoryProductCount(categoryId: string): number {
  return products.value.filter((p) => p.categoryId === categoryId).length;
}

const availableCount = computed(() => products.value.filter((p) => p.isAvailable).length);
const soldoutCount = computed(() => products.value.filter((p) => !p.isAvailable).length);

const filteredProducts = computed(() => {
  let list = products.value;

  if (stockFilter.value === 'available') {
    list = list.filter((p) => p.isAvailable);
  } else if (stockFilter.value === 'soldout') {
    list = list.filter((p) => !p.isAvailable);
  }

  if (categoryFilter.value !== 'all') {
    list = list.filter((p) => p.categoryId === categoryFilter.value);
  }

  const q = searchQuery.value.trim().toLowerCase();
  if (q) {
    list = list.filter((p) => {
      const name = p.name.toLowerCase();
      const desc = (p.description || '').toLowerCase();
      const catName = getCategoryName(p.categoryId).toLowerCase();
      return name.includes(q) || desc.includes(q) || catName.includes(q);
    });
  }

  return list;
});

const draggableProducts = computed<V2CatalogProduct[]>({
  get: () => filteredProducts.value,
  set: (next) => {
    if (!canDirectReorder.value) return;
    products.value = next;
  },
});

function getCustomizationSummary(prod: V2CatalogProduct): string {
  const variantCount = prod.variants?.length || 0;
  const addonCount = prod.addonGroups?.length || 0;
  if (variantCount === 0 && addonCount === 0) return 'Tanpa Varian';
  const parts: string[] = [];
  if (variantCount > 0) parts.push(`${variantCount} Varian`);
  if (addonCount > 0) parts.push(`${addonCount} Grup Opsi`);
  return parts.join(' • ');
}

async function handleToggleAvailability(prod: V2CatalogProduct) {
  if (togglingProductIds.value.has(prod.id) || isSavingReorder.value || isDeletingProduct.value) return;
  const nextStatus = !prod.isAvailable;
  const nextSet = new Set(togglingProductIds.value);
  nextSet.add(prod.id);
  togglingProductIds.value = nextSet;

  try {
    await toggleAdminProductAvailability(prod.id, nextStatus);
    products.value = products.value.map((p) =>
      p.id === prod.id ? { ...p, isAvailable: nextStatus } : p,
    );
    toastStore.success(`${prod.name} ditandai ${nextStatus ? 'Tersedia' : 'Habis'}`);
  } catch (err) {
    toastStore.error(extractErrorMessage(err, `Gagal mengubah ketersediaan ${prod.name}.`));
  } finally {
    const afterSet = new Set(togglingProductIds.value);
    afterSet.delete(prod.id);
    togglingProductIds.value = afterSet;
  }
}

function resetFilters() {
  stockFilter.value = 'all';
  categoryFilter.value = 'all';
  searchQuery.value = '';
}

// --- Aksi CRUD Kategori (Schema Mirroring + WebP Upload) ---
function resetCategoryForm() {
  editingCategoryId.value = null;
  categoryFormName.value = '';
  categoryFormSlug.value = '';
  categoryFormDescription.value = '';
  categoryFormImagePath.value = '';
  const maxOrder = categories.value.reduce((acc, c) => Math.max(acc, c.sortOrder || 0), 0);
  categoryFormSortOrder.value = maxOrder + 1;
  categoryFormIsActive.value = true;
}

function openCategorySheet() {
  resetCategoryForm();
  confirmingDeleteCategoryId.value = null;
  isCategorySheetOpen.value = true;
}

function onCategoryNameInput(event: Event) {
  const val = (event.target as HTMLInputElement).value;
  categoryFormName.value = val;
  if (!editingCategoryId.value) {
    categoryFormSlug.value = slugifyV2(val);
  }
}

function triggerCategoryImageUpload() {
  if (isCompressingCategoryImage.value) return;
  categoryImageInputRef.value?.click();
}

async function handleCategoryImageChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  if (!isAllowedRasterImageFile(file)) {
    toastStore.error('Format file tidak didukung. Gunakan gambar JPG, PNG, atau WEBP (bukan SVG).');
    input.value = '';
    return;
  }

  if (file.size > 10 * 1024 * 1024) {
    toastStore.error('Ukuran file asli maksimal 10 MB');
    input.value = '';
    return;
  }

  isCompressingCategoryImage.value = true;
  try {
    const result = await compressImageToWebpDataUrl(file, {
      maxWidth: 800,
      quality: 0.82,
      maxSizeKb: 450,
    });
    categoryFormImagePath.value = result.dataUrl;
    toastStore.success(`Foto kategori dikonversi ke WebP (${result.sizeKb} KB)`);
  } catch (err) {
    toastStore.error(err instanceof Error ? err.message : 'Gagal memproses gambar kategori');
  } finally {
    isCompressingCategoryImage.value = false;
    input.value = '';
  }
}

function startEditCategory(cat: V2CatalogCategory) {
  editingCategoryId.value = cat.id;
  categoryFormName.value = cat.name;
  categoryFormSlug.value = cat.slug;
  categoryFormDescription.value = cat.description ?? '';
  categoryFormImagePath.value = cat.imagePath ?? '';
  categoryFormSortOrder.value = Number(cat.sortOrder ?? 0);
  categoryFormIsActive.value = cat.isActive !== false;
  confirmingDeleteCategoryId.value = null;
}

function cancelEditCategory() {
  resetCategoryForm();
}

async function handleSubmitCategoryForm() {
  if (isCategoryMutating.value || isCompressingCategoryImage.value) return;
  const name = categoryFormName.value.trim();
  if (!name) {
    toastStore.error('Nama kategori tidak boleh kosong');
    return;
  }
  const duplicate = categories.value.some(
    (c) => c.id !== editingCategoryId.value && c.name.toLowerCase() === name.toLowerCase(),
  );
  if (duplicate) {
    toastStore.error('Nama kategori sudah digunakan');
    return;
  }

  const sortOrder = Math.max(0, Math.floor(Number(categoryFormSortOrder.value) || 0));
  const description = categoryFormDescription.value.trim() || null;
  const imagePath = categoryFormImagePath.value.trim() || null;

  isCategoryMutating.value = true;
  try {
    if (editingCategoryId.value) {
      await updateAdminCategory(editingCategoryId.value, {
        name,
        description,
        imagePath,
        sortOrder,
        isActive: categoryFormIsActive.value,
      });
      toastStore.success(`Kategori "${name}" diperbarui`);
    } else {
      const resolvedSlug = slugifyV2(categoryFormSlug.value.trim() || name);
      if (!resolvedSlug) {
        toastStore.error('Slug kategori tidak valid (gunakan huruf kecil, angka, tanda hubung)');
        return;
      }
      await createAdminCategory({
        name,
        slug: resolvedSlug,
        description,
        imagePath,
        sortOrder,
        isActive: categoryFormIsActive.value,
      });
      toastStore.success(`Kategori "${name}" ditambahkan`);
    }
    resetCategoryForm();
    await refreshCatalog(false);
  } catch (err) {
    toastStore.error(
      extractErrorMessage(
        err,
        editingCategoryId.value
          ? 'Gagal memperbarui kategori di server.'
          : 'Gagal menambahkan kategori ke server.',
      ),
    );
  } finally {
    isCategoryMutating.value = false;
  }
}

function requestDeleteCategory(catId: string) {
  resetCategoryForm();
  confirmingDeleteCategoryId.value = catId;
}

async function handleConfirmDeleteCategory(cat: V2CatalogCategory) {
  if (isCategoryMutating.value) return;
  isCategoryMutating.value = true;
  try {
    await deleteAdminCategory(cat.id);
    if (categoryFilter.value === cat.id) {
      categoryFilter.value = 'all';
    }
    confirmingDeleteCategoryId.value = null;
    await refreshCatalog(false);
    toastStore.success(`Kategori "${cat.name}" dihapus`);
  } catch (err) {
    toastStore.error(extractErrorMessage(err, `Gagal menghapus kategori "${cat.name}".`));
  } finally {
    isCategoryMutating.value = false;
  }
}

// --- Aksi Hapus Produk ---
function openDeleteProductSheet(prod: V2CatalogProduct) {
  productToDelete.value = prod;
  isDeleteProductSheetOpen.value = true;
}

async function handleConfirmDeleteProduct() {
  if (!productToDelete.value || isDeletingProduct.value) return;
  const target = productToDelete.value;
  isDeletingProduct.value = true;
  try {
    const res = await deleteAdminProduct(target.id);
    isDeleteProductSheetOpen.value = false;
    productToDelete.value = null;
    await refreshCatalog(false);
    if (res.archived && !res.deleted) {
      toastStore.success(
        `"${target.name}" diarsipkan`,
        'Produk memiliki riwayat pesanan sehingga disembunyikan & ditandai tidak tersedia, bukan dihapus permanen.',
      );
    } else {
      toastStore.success(`"${target.name}" dihapus dari katalog`);
    }
  } catch (err) {
    toastStore.error(extractErrorMessage(err, `Gagal menghapus "${target.name}".`));
  } finally {
    isDeletingProduct.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 pb-24 max-w-md mx-auto">
    <!-- 1. STICKY HEADER SERAGAM -->
    <StaffPageHeader
      title="Kelola Menu"
      :subtitle="`${availableCount} tersedia • ${soldoutCount} habis`"
    >
      <template #icon>
        <Coffee class="h-5 w-5" aria-hidden="true" />
      </template>
      <template #actions>
        <button
          type="button"
          @click="openCategorySheet"
          class="h-9 px-3 rounded-full bg-white border border-[#DFE7E1] hover:bg-[#E5ECE7] active:scale-95 text-xs font-bold text-gray-800 inline-flex items-center gap-1.5 shadow-2xs transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <FolderKanban class="w-3.5 h-3.5 text-[#0F3822]" aria-hidden="true" />
          <span>Kategori</span>
        </button>

        <button
          type="button"
          @click="router.push('/admin/products/new')"
          class="h-9 px-3.5 rounded-full bg-[#0F3822] hover:bg-[#18492E] active:scale-95 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <Plus class="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
          <span>Tambah</span>
        </button>
      </template>
    </StaffPageHeader>

    <main class="p-4 space-y-3.5">
      <!-- 2. KARTU AKSI MENU HABIS ALA GOBIZ -->
      <section aria-label="Ringkasan stok menu">
        <button
          v-if="soldoutCount > 0"
          type="button"
          @click="stockFilter = 'soldout'"
          class="w-full rounded-2xl bg-rose-50/90 border border-rose-200 px-4 py-3 shadow-xs flex items-center justify-between gap-3 text-left hover:bg-rose-100/80 transition cursor-pointer"
        >
          <div class="min-w-0">
            <p class="text-xs font-black text-rose-800">Daftar menu habis</p>
            <p class="text-[11px] font-medium text-rose-700 mt-0.5 tabular-nums">
              {{ soldoutCount }} menu sedang habis dan perlu restock ({{ availableCount }} tersedia dari {{ products.length }} menu)
            </p>
          </div>
          <span class="shrink-0 px-2.5 py-1 rounded-full bg-rose-600 text-white text-[11px] font-bold tabular-nums">
            Lihat ({{ soldoutCount }})
          </span>
        </button>

        <div
          v-else
          class="w-full rounded-2xl bg-white border border-gray-200/70 px-4 py-3 shadow-sm flex items-center justify-between gap-3"
        >
          <div class="min-w-0">
            <p class="text-xs font-black text-gray-900">Semua menu tersedia</p>
            <p class="text-[11px] font-medium text-gray-600 mt-0.5 tabular-nums">
              {{ availableCount }} menu siap jual di {{ categories.length }} kategori
            </p>
          </div>
          <span class="shrink-0 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold tabular-nums">
            0 Habis
          </span>
        </div>
      </section>

      <!-- 3. FILTER 2-LAPIS + SEARCH -->
      <section aria-label="Filter dan pencarian menu" class="space-y-2.5">
        <!-- Baris 1: Segmented Pill Status Stok (Neutral Elevated + ARIA) -->
        <div
          role="tablist"
          aria-label="Filter status stok menu"
          class="bg-[#E8ECE9] rounded-full p-1 grid grid-cols-3 gap-1"
        >
          <button
            type="button"
            role="tab"
            :aria-selected="stockFilter === 'all'"
            @click="stockFilter = 'all'"
            class="h-9 rounded-full text-xs font-bold transition cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            :class="
              stockFilter === 'all'
                ? 'bg-white text-gray-900 shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
            "
          >
            Semua ({{ products.length }})
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="stockFilter === 'available'"
            @click="stockFilter = 'available'"
            class="h-9 rounded-full text-xs font-bold transition cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            :class="
              stockFilter === 'available'
                ? 'bg-white text-gray-900 shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
            "
          >
            Tersedia ({{ availableCount }})
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="stockFilter === 'soldout'"
            @click="stockFilter = 'soldout'"
            class="h-9 rounded-full text-xs font-bold transition cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            :class="
              stockFilter === 'soldout'
                ? 'bg-white text-gray-900 shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
            "
          >
            Habis ({{ soldoutCount }})
          </button>
        </div>

        <!-- Baris 2: Horizontal Scrollable Category Pills -->
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          <button
            type="button"
            @click="categoryFilter = 'all'"
            class="h-8 px-3.5 rounded-full text-[11px] font-bold whitespace-nowrap transition cursor-pointer shrink-0"
            :class="
              categoryFilter === 'all'
                ? 'bg-[#0F3822] text-white shadow-2xs'
                : 'bg-white border border-gray-200/80 text-gray-700 hover:bg-gray-50'
            "
          >
            Semua
          </button>
          <button
            v-for="cat in categories"
            :key="cat.id"
            type="button"
            @click="categoryFilter = cat.id"
            class="h-8 px-3.5 rounded-full text-[11px] font-bold whitespace-nowrap transition cursor-pointer shrink-0 tabular-nums"
            :class="
              categoryFilter === cat.id
                ? 'bg-[#0F3822] text-white shadow-2xs'
                : 'bg-white border border-gray-200/80 text-gray-700 hover:bg-gray-50'
            "
          >
            {{ cat.name }} ({{ getCategoryProductCount(cat.id) }})
          </button>
        </div>

        <!-- Baris 3: Search Bar -->
        <div class="relative">
          <Search
            class="h-4 w-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            v-model="searchQuery"
            type="search"
            placeholder="Cari nama, deskripsi, atau kategori..."
            class="w-full h-10 pl-9 pr-9 rounded-2xl border border-gray-200/90 bg-white text-xs text-gray-900 placeholder:text-gray-400 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#0F3822]/15 focus:border-[#0F3822]"
          />
          <button
            v-if="searchQuery"
            type="button"
            aria-label="Hapus pencarian"
            @click="searchQuery = ''"
            class="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 cursor-pointer"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      <!-- 4. LOADING / ERROR / EMPTY STATE -->
      <div
        v-if="isLoading"
        aria-label="Memuat katalog menu"
        class="space-y-3"
      >
        <div
          v-for="n in 3"
          :key="n"
          class="rounded-3xl bg-white border border-gray-200/70 p-3.5 shadow-2xs animate-pulse space-y-3"
        >
          <div class="flex items-start gap-3">
            <div class="w-16 h-16 rounded-2xl bg-gray-200/80 shrink-0" />
            <div class="flex-1 space-y-2 py-0.5">
              <div class="h-4 w-2/3 rounded-lg bg-gray-200/80" />
              <div class="h-3 w-1/2 rounded-lg bg-gray-100" />
              <div class="h-4 w-1/3 rounded-lg bg-gray-200/80" />
            </div>
          </div>
          <div class="pt-2.5 border-t border-gray-100 flex items-center justify-between">
            <div class="h-5 w-24 rounded-full bg-gray-100" />
            <div class="h-8 w-24 rounded-full bg-gray-100" />
          </div>
        </div>
      </div>

      <div
        v-else-if="loadError"
        role="alert"
        class="rounded-3xl bg-white border border-rose-200 p-6 text-center space-y-3 shadow-2xs"
      >
        <div class="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <AlertCircle class="w-5 h-5" />
        </div>
        <div class="space-y-1">
          <p class="text-sm font-black text-gray-900">Gagal Memuat Katalog</p>
          <p class="text-xs text-rose-700 leading-relaxed">{{ loadError }}</p>
        </div>
        <button
          type="button"
          @click="refreshCatalog(true)"
          class="h-10 px-4 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#18492E] active:scale-95 transition inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw class="w-3.5 h-3.5" />
          <span>Coba Lagi</span>
        </button>
      </div>

      <div
        v-else-if="filteredProducts.length === 0"
        class="rounded-3xl bg-white border border-gray-200/80 p-8 text-center space-y-2.5 shadow-2xs"
      >
        <p class="text-sm font-black text-gray-900">
          {{ products.length === 0 ? 'Belum ada menu di database' : 'Menu tidak ditemukan' }}
        </p>
        <p class="text-xs text-gray-500">
          {{
            products.length === 0
              ? 'Tambahkan menu pertama Anda untuk mulai tampil di katalog pelanggan.'
              : 'Coba ubah filter status, kategori, atau kata kunci pencarian.'
          }}
        </p>
        <button
          v-if="products.length === 0"
          type="button"
          @click="router.push('/admin/products/new')"
          class="px-4 py-2 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#18492E] active:scale-95 transition cursor-pointer inline-flex items-center gap-1.5"
        >
          <Plus class="w-3.5 h-3.5" />
          <span>Tambah Menu Pertama</span>
        </button>
        <button
          v-else
          type="button"
          @click="resetFilters"
          class="px-4 py-2 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#18492E] active:scale-95 transition cursor-pointer"
        >
          Reset Filter
        </button>
      </div>

      <!-- 5. DAFTAR KARTU PRODUK V2 (Direct Drag + Auto-Save) -->
      <div v-else ref="reorderContainerRef">
        <VueDraggable
          v-model="draggableProducts"
          :disabled="!canDirectReorder || isSavingReorder || togglingProductIds.size > 0 || isDeletingProduct"
          handle=".sangray-drag-handle"
          :animation="220"
          easing="cubic-bezier(0.22, 1, 0.36, 1)"
          :swap-threshold="0.65"
          :force-fallback="true"
          :fallback-on-body="true"
          :fallback-tolerance="4"
          :scroll="true"
          :scroll-sensitivity="64"
          :scroll-speed="14"
          chosen-class="sangray-drag-chosen"
          fallback-class="sangray-drag-fallback"
          ghost-class="sangray-drag-ghost"
          class="space-y-3"
          @start="handleDragStart"
          @end="handleDragEnd"
        >
          <article
            v-for="(prod, idx) in draggableProducts"
            :key="prod.id"
            :data-product-id="prod.id"
            class="rounded-3xl bg-white border p-3.5 shadow-2xs transition-[border-color,background-color,box-shadow] duration-150"
            :class="prod.isAvailable ? 'border-gray-200/80' : 'border-rose-200/90 bg-rose-50/15'"
          >
            <div class="flex items-start gap-3">
              <!-- Thumbnail 1:1 dengan dimensi eksplisit -->
              <div
                class="relative w-16 h-16 rounded-2xl bg-gray-100 border border-gray-100 overflow-hidden shrink-0 flex items-center justify-center"
              >
                <img
                  v-if="prod.imagePath"
                  :src="prod.imagePath"
                  :alt="prod.name"
                  width="64"
                  height="64"
                  draggable="false"
                  class="w-full h-full object-cover"
                />
                <Coffee v-else class="w-6 h-6 text-gray-400" />

                <span
                  v-if="!prod.isAvailable"
                  class="absolute inset-0 bg-rose-950/65 flex items-center justify-center text-[10px] font-bold uppercase tracking-wide text-white"
                >
                  Habis
                </span>
              </div>

              <!-- Metadata Produk -->
              <div class="flex-1 min-w-0">
                <div class="flex items-start justify-between gap-2">
                  <h2 class="text-sm font-black text-gray-900 leading-snug truncate">
                    {{ prod.name }}
                  </h2>
                  <div class="flex items-center gap-1 shrink-0">
                    <span
                      v-if="prod.isActive === false"
                      class="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[10px] font-bold shrink-0"
                    >
                      Sembunyi
                    </span>
                    <button
                      v-if="canDirectReorder"
                      type="button"
                      :disabled="isSavingReorder"
                      :data-drag-handle-id="prod.id"
                      :aria-label="`Seret atau tekan panah atas/bawah untuk ubah urutan ${prod.name}`"
                      @keydown.up.prevent="handleKeyboardReorder(idx, -1)"
                      @keydown.down.prevent="handleKeyboardReorder(idx, 1)"
                      class="h-9 w-9 -mr-1 -mt-1 rounded-2xl text-gray-400 hover:bg-[#F3F7F4] hover:text-[#0F3822] flex items-center justify-center shrink-0 cursor-grab active:cursor-grabbing sangray-drag-handle transition-colors duration-150 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
                    >
                      <GripVertical class="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div class="flex items-center flex-wrap gap-1.5 mt-1">
                  <span
                    class="px-2 py-0.5 rounded-full bg-[#EAF2EC] text-[#0F3822] text-[10px] font-bold"
                  >
                    {{ getCategoryName(prod.categoryId) }}
                  </span>
                  <span class="text-[11px] text-gray-500 font-medium tabular-nums">
                    {{ getCustomizationSummary(prod) }}
                  </span>
                </div>

                <div class="flex items-baseline gap-2 mt-1.5">
                  <span class="text-sm font-black text-[#0F3822] tabular-nums">
                    {{ formatRupiah(prod.price) }}
                  </span>
                  <span
                    v-if="prod.originalPrice && prod.originalPrice > prod.price"
                    class="text-[11px] text-gray-400 line-through tabular-nums"
                  >
                    {{ formatRupiah(prod.originalPrice) }}
                  </span>
                </div>
              </div>
            </div>

            <!-- Baris Aksi Kartu -->
            <div class="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between gap-2">
              <!-- Switch Cepat Tersedia / Habis -->
              <button
                type="button"
                role="switch"
                :aria-checked="prod.isAvailable"
                :aria-label="`Ubah ketersediaan ${prod.name}`"
                :disabled="togglingProductIds.has(prod.id) || isSavingReorder || isDeletingProduct"
                @click="handleToggleAvailability(prod)"
                class="inline-flex items-center gap-2 py-1 pr-2 rounded-full cursor-pointer disabled:opacity-50 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              >
                <span
                  class="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150"
                  :class="prod.isAvailable ? 'bg-[#0F3822]' : 'bg-gray-300'"
                >
                  <span
                    class="inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform duration-150"
                    :class="prod.isAvailable ? 'translate-x-[18px]' : 'translate-x-1'"
                  />
                </span>
                <span
                  class="text-xs font-bold transition-colors"
                  :class="prod.isAvailable ? 'text-[#0F3822]' : 'text-rose-600'"
                >
                  {{ togglingProductIds.has(prod.id) ? 'Menyimpan...' : prod.isAvailable ? 'Tersedia' : 'Habis' }}
                </span>
              </button>

              <!-- Tombol Edit & Hapus -->
              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  :disabled="isSavingReorder || isDeletingProduct || togglingProductIds.has(prod.id)"
                  @click="router.push(`/admin/products/${prod.id}/edit`)"
                  :aria-label="`Edit ${prod.name}`"
                  class="h-8 px-3 rounded-full bg-[#F3F7F4] hover:bg-[#E5ECE7] text-[#0F3822] text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
                >
                  <Pencil class="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>

                <button
                  type="button"
                  :disabled="isSavingReorder || isDeletingProduct || togglingProductIds.has(prod.id)"
                  @click="openDeleteProductSheet(prod)"
                  :aria-label="`Hapus ${prod.name}`"
                  class="h-8 w-8 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center transition disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </article>
        </VueDraggable>
      </div>
    </main>

    <!-- BOTTOMSHEET 1: KELOLA KATEGORI (CRUD + SCHEMA MIRRORING) -->
    <BottomSheet
      v-model:open="isCategorySheetOpen"
      :title="editingCategoryId ? 'Edit Kategori' : 'Kelola Kategori'"
      description="Tambah, ubah detail, atau hapus kategori katalog menu."
      :show-close-button="true"
      max-height-class="max-h-[90dvh]"
      content-class="p-0"
    >
      <div class="overflow-y-auto flex-1 divide-y divide-gray-100">
            <!-- Form Tambah / Edit Kategori (100% Schema Mirroring) -->
            <form @submit.prevent="handleSubmitCategoryForm" class="px-5 py-4 space-y-3 bg-[#F7FAF8]/60">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-black text-gray-900">
                  {{ editingCategoryId ? 'Ubah Detail Kategori' : 'Tambah Kategori Baru' }}
                </span>
                <button
                  v-if="editingCategoryId"
                  type="button"
                  @click="cancelEditCategory"
                  class="text-[11px] font-bold text-gray-600 hover:text-gray-900 underline cursor-pointer"
                >
                  Batal Edit
                </button>
              </div>

              <!-- Nama & Slug -->
              <div class="grid grid-cols-1 gap-2.5">
                <div class="space-y-1">
                  <label for="cat-form-name" class="text-[11px] font-bold text-gray-700 block">
                    Nama Kategori <span class="text-rose-500">*</span>
                  </label>
                  <input
                    id="cat-form-name"
                    :value="categoryFormName"
                    @input="onCategoryNameInput"
                    type="text"
                    required
                    maxlength="100"
                    placeholder="Contoh: Manual Brew, Beans..."
                    class="w-full h-10 px-3.5 rounded-2xl border border-gray-200 bg-white text-xs font-semibold text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
                  />
                </div>

                <div class="space-y-1">
                  <div class="flex items-center justify-between gap-2">
                    <label for="cat-form-slug" class="text-[11px] font-bold text-gray-700 block">
                      Slug URL
                    </label>
                    <span
                      v-if="editingCategoryId"
                      class="text-[10px] font-semibold text-gray-400"
                    >
                      Terkunci saat edit
                    </span>
                  </div>
                  <input
                    id="cat-form-slug"
                    v-model="categoryFormSlug"
                    type="text"
                    maxlength="120"
                    :readonly="Boolean(editingCategoryId)"
                    placeholder="manual-brew"
                    class="w-full h-10 px-3.5 rounded-2xl border border-gray-200 text-xs font-mono font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
                    :class="
                      editingCategoryId
                        ? 'bg-gray-100 text-gray-500 cursor-not-allowed'
                        : 'bg-white text-gray-900 focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15'
                    "
                  />
                </div>
              </div>

              <!-- Deskripsi -->
              <div class="space-y-1">
                <label for="cat-form-desc" class="text-[11px] font-bold text-gray-700 block">
                  Deskripsi <span class="text-gray-400 font-normal">(Opsional)</span>
                </label>
                <textarea
                  id="cat-form-desc"
                  v-model="categoryFormDescription"
                  rows="2"
                  maxlength="1000"
                  placeholder="Ringkasan singkat kategori ini..."
                  class="w-full p-3 rounded-2xl border border-gray-200 bg-white text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
                />
              </div>

              <!-- Foto Kategori (WebP Upload via imageWebp.ts) -->
              <div class="space-y-1.5">
                <span class="text-[11px] font-bold text-gray-700 block">
                  Foto Kategori <span class="text-gray-400 font-normal">(Opsional, WebP)</span>
                </span>
                <input
                  ref="categoryImageInputRef"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  class="hidden"
                  @change="handleCategoryImageChange"
                />
                <div class="flex items-center gap-2.5">
                  <div
                    class="w-12 h-12 rounded-2xl bg-white border border-gray-200 overflow-hidden shrink-0 flex items-center justify-center"
                  >
                    <img
                      v-if="categoryFormImagePath"
                      :src="categoryFormImagePath"
                      alt="Preview kategori"
                      width="48"
                      height="48"
                      class="w-full h-full object-cover"
                    />
                    <ImageIcon v-else class="w-5 h-5 text-gray-300" />
                  </div>
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      :disabled="isCompressingCategoryImage"
                      @click="triggerCategoryImageUpload"
                      class="h-9 px-3 rounded-full bg-white border border-gray-200 hover:bg-gray-50 text-[11px] font-bold text-[#0F3822] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Loader2 v-if="isCompressingCategoryImage" class="w-3.5 h-3.5 animate-spin" />
                      <Upload v-else class="w-3.5 h-3.5" />
                      <span>{{ categoryFormImagePath ? 'Ganti Foto' : 'Unggah Foto' }}</span>
                    </button>
                    <button
                      v-if="categoryFormImagePath"
                      type="button"
                      @click="categoryFormImagePath = ''"
                      class="h-9 px-3 rounded-full bg-rose-50 hover:bg-rose-100 text-[11px] font-bold text-rose-600 cursor-pointer"
                    >
                      Hapus Foto
                    </button>
                  </div>
                </div>
              </div>

              <!-- Status Aktif Kategori -->
              <div
                class="px-3.5 py-2.5 rounded-2xl border border-gray-200 bg-white flex items-center justify-between gap-3"
              >
                <div>
                  <p class="text-xs font-bold text-gray-900">Aktifkan Kategori</p>
                  <p class="text-[10px] text-gray-500">Tampilkan kategori ini di katalog pelanggan.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  :aria-checked="categoryFormIsActive"
                  aria-label="Status aktif kategori"
                  @click="categoryFormIsActive = !categoryFormIsActive"
                  class="relative inline-flex h-6 w-11 p-0.5 shrink-0 items-center rounded-full transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
                  :class="categoryFormIsActive ? 'bg-[#0F3822]' : 'bg-gray-300'"
                >
                  <span
                    class="inline-block w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-150"
                    :class="categoryFormIsActive ? 'translate-x-5' : 'translate-x-0'"
                  />
                </button>
              </div>

              <button
                type="submit"
                :disabled="isCategoryMutating || isCompressingCategoryImage"
                class="w-full h-10 rounded-full bg-[#0F3822] hover:bg-[#18492E] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Loader2 v-if="isCategoryMutating" class="w-3.5 h-3.5 animate-spin" />
                <Check v-else-if="editingCategoryId" class="w-3.5 h-3.5" />
                <Plus v-else class="w-3.5 h-3.5" />
                <span>{{ editingCategoryId ? 'Simpan Perubahan Kategori' : 'Tambah Kategori' }}</span>
              </button>
            </form>

            <!-- Daftar Kategori -->
            <div class="p-5 space-y-2.5">
              <div
                v-if="categories.length === 0"
                class="rounded-2xl bg-gray-50 p-6 text-center text-xs text-gray-500"
              >
                Belum ada kategori. Tambahkan kategori baru di atas.
              </div>

              <div
                v-for="cat in categories"
                :key="cat.id"
                class="rounded-2xl border bg-white p-3 space-y-2"
                :class="editingCategoryId === cat.id ? 'border-2 border-[#0F3822]' : 'border-gray-200/80'"
              >
                <div class="flex items-center justify-between gap-2.5">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <div
                      class="w-10 h-10 rounded-xl bg-[#F3F7F4] border border-gray-100 overflow-hidden shrink-0 flex items-center justify-center"
                    >
                      <img
                        v-if="cat.imagePath"
                        :src="cat.imagePath"
                        :alt="cat.name"
                        width="40"
                        height="40"
                        class="w-full h-full object-cover"
                      />
                      <FolderKanban v-else class="w-4 h-4 text-[#0F3822]/60" />
                    </div>
                    <div class="min-w-0">
                      <div class="flex items-center gap-1.5">
                        <p class="text-xs font-black text-gray-900 truncate">{{ cat.name }}</p>
                        <span
                          v-if="cat.isActive === false"
                          class="px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[9px] font-bold shrink-0"
                        >
                          Nonaktif
                        </span>
                      </div>
                      <p class="text-[10px] text-gray-500 tabular-nums mt-0.5 truncate">
                        /{{ cat.slug }} • {{ getCategoryProductCount(cat.id) }} menu
                      </p>
                    </div>
                  </div>

                  <div class="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      @click="startEditCategory(cat)"
                      :aria-label="`Edit kategori ${cat.name}`"
                      class="h-8 w-8 rounded-full bg-[#F3F7F4] hover:bg-[#E5ECE7] text-[#0F3822] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Pencil class="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      @click="requestDeleteCategory(cat.id)"
                      :aria-label="`Hapus kategori ${cat.name}`"
                      class="h-8 w-8 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Trash2 class="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <!-- Konfirmasi & Perlindungan Hapus Kategori -->
                <div
                  v-if="confirmingDeleteCategoryId === cat.id"
                  class="rounded-xl bg-rose-50 border border-rose-200 p-2.5 space-y-2"
                >
                  <p class="text-[11px] text-rose-800 leading-relaxed">
                    <template v-if="getCategoryProductCount(cat.id) > 0">
                      Kategori <strong>{{ cat.name }}</strong> masih dipakai oleh
                      <strong class="tabular-nums">{{ getCategoryProductCount(cat.id) }}</strong> menu.
                      Pindahkan menu ke kategori lain terlebih dahulu sebelum menghapus kategori ini.
                    </template>
                    <template v-else>
                      Hapus kategori <strong>{{ cat.name }}</strong>? Tindakan ini tidak dapat dibatalkan.
                    </template>
                  </p>
                  <div class="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      @click="confirmingDeleteCategoryId = null"
                      class="h-7 px-3 rounded-full bg-white border border-gray-200 text-[11px] font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      v-if="getCategoryProductCount(cat.id) === 0"
                      type="button"
                      :disabled="isCategoryMutating"
                      @click="handleConfirmDeleteCategory(cat)"
                      class="h-7 px-3 rounded-full bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Ya, Hapus
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
    </BottomSheet>

    <!-- BOTTOMSHEET 2: KONFIRMASI HAPUS PRODUK -->
    <BottomSheet
      v-model:open="isDeleteProductSheetOpen"
      title="Hapus Menu?"
      description="Menu akan dihapus permanen dari katalog. Jika sudah memiliki riwayat pesanan, menu akan otomatis diarsipkan agar data transaksi tetap aman."
      max-height-class="max-h-[90dvh]"
      content-class="p-5"
    >
      <div
        v-if="productToDelete"
        class="rounded-2xl bg-[#F3F7F4] border border-gray-200/70 p-3 flex items-center gap-3"
      >
        <div class="w-12 h-12 rounded-xl bg-white overflow-hidden shrink-0 flex items-center justify-center">
          <img
            v-if="productToDelete.imagePath"
            :src="productToDelete.imagePath"
            :alt="productToDelete.name"
            width="48"
            height="48"
            class="w-full h-full object-cover"
          />
          <Coffee v-else class="w-5 h-5 text-gray-400" />
        </div>
        <div class="min-w-0">
          <p class="text-xs font-black text-gray-900 truncate">{{ productToDelete.name }}</p>
          <p class="text-[11px] font-bold text-[#0F3822] tabular-nums mt-0.5">
            {{ formatRupiah(productToDelete.price) }}
          </p>
        </div>
      </div>

      <template #footer>
        <div class="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] grid grid-cols-2 gap-2.5">
          <button
            type="button"
            :disabled="isDeletingProduct"
            @click="isDeleteProductSheetOpen = false"
            class="h-11 rounded-full bg-gray-100 hover:bg-gray-200 disabled:opacity-50 text-xs font-bold text-gray-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            Batal
          </button>
          <button
            type="button"
            :disabled="isDeletingProduct"
            @click="handleConfirmDeleteProduct"
            class="h-11 rounded-full bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <Loader2 v-if="isDeletingProduct" class="w-3.5 h-3.5 animate-spin" />
            <span>{{ isDeletingProduct ? 'Menghapus...' : 'Ya, Hapus Menu' }}</span>
          </button>
        </div>
      </template>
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
