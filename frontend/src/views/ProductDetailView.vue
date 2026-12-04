<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import {
  AlertCircle,
  ArrowLeft,
  Heart,
  Minus,
  Plus,
  Share2,
  User,
} from 'lucide-vue-next';
import BottomSheet from '../components/BottomSheet.vue';
import ShareMenuDrawer from '../components/ShareMenuDrawer.vue';
import ProfileQuickDrawer from '../components/ProfileQuickDrawer.vue';
import ProductHeroInfoSection from '../components/product/ProductHeroInfoSection.vue';
import ProductCustomizationSection from '../components/product/ProductCustomizationSection.vue';
import { useProductDetail } from '@/composables/useProductDetail';
import {
  evaluateStoreLiveStatus,
  fetchOperationalSettingsFromApi,
  loadStoreOperations,
  subscribeOperationalSettingsUpdated,
} from '@/utils/operationalStorage';

const {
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
} = useProductDetail();

const storeOps = ref(loadStoreOperations());
const storeLiveStatus = computed(() => evaluateStoreLiveStatus(storeOps.value));

function syncStoreOps() {
  storeOps.value = loadStoreOperations();
}

let unsubStoreOps: (() => void) | null = null;
onMounted(() => {
  syncStoreOps();
  void fetchOperationalSettingsFromApi().then(syncStoreOps);
  unsubStoreOps = subscribeOperationalSettingsUpdated(syncStoreOps);
});
onUnmounted(() => {
  if (unsubStoreOps) {
    unsubStoreOps();
    unsubStoreOps = null;
  }
});
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 font-sans pb-28 max-w-md mx-auto relative select-none">
    <!-- 1. DEDICATED SUB-NAVIGATION TOP BAR -->
    <header class="sticky top-0 z-40 bg-white/95 backdrop-blur-md px-4 py-3 flex items-center justify-between border-b border-gray-100 shadow-2xs">
      <div class="flex items-center gap-2.5">
        <button
          type="button"
          @click="handleBack"
          class="h-9 w-9 rounded-full bg-white shadow-2xs border border-gray-100/90 flex items-center justify-center text-gray-700 hover:bg-gray-50 active:scale-90 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          aria-label="Kembali ke Menu"
        >
          <ArrowLeft class="h-4 w-4 stroke-[2.5]" />
        </button>
        <h1 class="text-sm font-black text-gray-900 tracking-tight">Detail Menu</h1>
      </div>

      <div class="flex items-center gap-2">
        <button
          type="button"
          @click="handleShare"
          class="h-9 w-9 rounded-full bg-white shadow-2xs border border-gray-100/90 flex items-center justify-center text-gray-700 hover:bg-gray-50 active:scale-90 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          aria-label="Bagikan Menu"
        >
          <Share2 class="h-4 w-4" />
        </button>
        <button
          type="button"
          @click="handleToggleFavorite"
          :aria-pressed="isFavorite"
          class="h-9 w-9 rounded-full bg-white shadow-2xs border border-gray-100/90 flex items-center justify-center text-gray-700 hover:bg-gray-50 active:scale-90 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          :aria-label="isFavorite ? 'Hapus dari Favorit' : 'Simpan ke Favorit'"
        >
          <Heart class="h-4 w-4" :class="isFavorite ? 'fill-red-500 text-red-500' : ''" />
        </button>
        <button
          type="button"
          @click="isProfileDrawerOpen = true"
          class="h-9 w-9 rounded-full bg-[#0F3822] text-white flex items-center justify-center shadow-xs hover:bg-[#18492E] active:scale-90 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          aria-label="Profil Akun"
        >
          <User class="h-4 w-4" />
        </button>
      </div>
    </header>

    <!-- BANNER STATUS TOKO TUTUP -->
    <div
      v-if="!storeLiveStatus.isOpenNow"
      role="status"
      class="mx-4 mt-3 rounded-2xl bg-amber-50 border border-amber-200/80 px-3.5 py-2.5 flex items-start gap-2.5 text-amber-900"
    >
      <AlertCircle class="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
      <div class="text-xs leading-snug">
        <p class="font-extrabold">Kafe Sedang Tutup</p>
        <p class="text-[11px] text-amber-800/90 mt-0.5">
          {{ storeLiveStatus.closedNote || storeLiveStatus.detailText || storeLiveStatus.nextOpenInfo || 'Pesanan baru dapat dikirim saat kafe buka.' }}
        </p>
      </div>
    </div>

    <!-- LOADING SKELETON -->
    <div v-if="productLoading" class="space-y-4 animate-pulse">
      <div class="w-full aspect-[16/11] bg-gray-200/80" />
      <div class="px-4 space-y-3">
        <div class="rounded-3xl bg-white border border-gray-200/80 p-4 space-y-2.5">
          <div class="h-5 w-2/3 rounded-md bg-gray-200/80" />
          <div class="h-3.5 w-full rounded-md bg-gray-200/70" />
          <div class="h-6 w-1/3 rounded-md bg-gray-200/80 pt-1" />
        </div>
        <div class="rounded-3xl bg-white border border-gray-200/80 p-4 space-y-2.5">
          <div class="h-4 w-1/3 rounded-md bg-gray-200/80" />
          <div class="h-11 w-full rounded-xl bg-gray-200/70" />
          <div class="h-11 w-full rounded-xl bg-gray-200/70" />
        </div>
      </div>
    </div>

    <!-- ERROR STATE -->
    <div v-else-if="productError" class="px-4 py-16 text-center space-y-3">
      <div class="rounded-3xl bg-white border border-red-200/80 p-6 shadow-xs space-y-2.5">
        <AlertCircle class="h-7 w-7 text-red-500 mx-auto" />
        <p class="text-sm font-black text-gray-900">Gagal memuat detail menu</p>
        <p class="text-xs text-gray-500">{{ productError }}</p>
        <button
          type="button"
          @click="loadProductBySlug()"
          class="mt-2 px-5 py-2.5 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#18492E] active:scale-95 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          Coba Lagi
        </button>
      </div>
    </div>

    <!-- NOT FOUND STATE -->
    <div v-else-if="!currentProduct" class="px-4 py-16 text-center space-y-3">
      <div class="rounded-3xl bg-white border border-gray-200/80 p-6 shadow-xs space-y-2.5">
        <p class="text-sm font-black text-gray-900">Menu tidak ditemukan</p>
        <p class="text-xs text-gray-500">Produk ini mungkin sudah dinonaktifkan atau tidak tersedia.</p>
        <button
          type="button"
          @click="router.push('/menu')"
          class="mt-2 px-5 py-2.5 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#18492E] active:scale-95 transition-transform cursor-pointer"
        >
          Kembali ke Daftar Menu
        </button>
      </div>
    </div>

    <template v-else>
      <ProductHeroInfoSection
        :product="currentProduct"
        :category="currentCategory"
        :discount-percent="discountPercent"
      />

      <ProductCustomizationSection
        :variants="currentProduct.variants || []"
        :selected-variant-id="selectedVariantId"
        :active-addon-groups="activeAddonGroups"
        :selected-addon-ids="selectedAddonIds"
        v-model:kitchen-notes="kitchenNotes"
        @select-variant="selectVariant"
        @select-single-option="selectSingleOption"
        @toggle-checkbox-option="toggleCheckboxOption"
      />

      <!-- 5. STICKY BOTTOM ACTION BAR -->
      <div class="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-gray-100 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] max-w-md mx-auto flex items-center justify-between gap-3 shadow-lg">
        <!-- Quantity Stepper -->
        <div class="h-11 px-2.5 rounded-full border border-gray-200/90 bg-white flex items-center gap-3 shadow-2xs shrink-0">
          <button
            type="button"
            :disabled="quantity <= 1"
            @click="quantity = Math.max(1, quantity - 1)"
            class="h-7 w-7 rounded-full bg-gray-100 text-gray-700 flex items-center justify-center hover:bg-gray-200 active:scale-90 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
            aria-label="Kurangi jumlah pesanan"
          >
            <Minus class="h-3.5 w-3.5" />
          </button>
          <span class="tabular-nums font-black text-sm text-gray-900 w-4 text-center">{{ quantity }}</span>
          <button
            type="button"
            :disabled="quantity >= 50"
            @click="quantity = Math.min(50, quantity + 1)"
            class="h-7 w-7 rounded-full bg-[#0F3822] text-white flex items-center justify-center hover:bg-[#18492E] active:scale-90 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer shadow-xs"
            aria-label="Tambah jumlah pesanan"
          >
            <Plus class="h-3.5 w-3.5" />
          </button>
        </div>

        <!-- Add to Cart CTA Button -->
        <button
          type="button"
          :disabled="!isSelectionValid"
          @click="handleAddToCart"
          class="flex-1 min-w-0 px-3 h-11 rounded-full text-xs font-black shadow-md transition flex items-center justify-center gap-1.5 tabular-nums"
          :class="
            isSelectionValid
              ? 'bg-[#0F3822] text-white hover:bg-[#18492E] active:scale-95 cursor-pointer'
              : 'bg-gray-200 text-gray-400 cursor-not-allowed shadow-none'
          "
        >
          <template v-if="!currentProduct.isAvailable">
            <span>Stok Habis</span>
          </template>
          <template v-else-if="currentProduct.variants.length > 0 && !selectedVariantId">
            <span>Varian Sedang Habis</span>
          </template>
          <template v-else-if="hasOutOfStockRequiredGroup">
            <span>Opsi Wajib Sedang Habis</span>
          </template>
          <template v-else-if="missingRequiredGroups.length > 0">
            <span>Lengkapi Pilihan Wajib</span>
          </template>
          <template v-else>
            <span>{{ editingCartItem ? 'Simpan Perubahan' : '+ Tambah Pesanan' }}</span>
            <span>Rp {{ totalPriceFormatted }}</span>
          </template>
        </button>
      </div>
    </template>

    <!-- Quick Modal Bagikan Menu -->
    <ShareMenuDrawer
      v-model:open="isShareDrawerOpen"
      :product="shareProductData"
    />

    <!-- Quick Modal Profil & Akun Cepat -->
    <ProfileQuickDrawer
      v-model:open="isProfileDrawerOpen"
    />

    <!-- Bottom Sheet Konfirmasi Segregasi Keranjang (PO vs Reguler) -->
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
