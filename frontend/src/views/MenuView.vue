<script setup lang="ts">
import { ref } from 'vue';
import { AlertCircle, Info, Tag } from 'lucide-vue-next';
import { formatRupiah } from '../api/client';
import AppHeader from '../components/AppHeader.vue';
import FulfillmentSwitcher from '../components/FulfillmentSwitcher.vue';
import FloatingCartBar from '../components/FloatingCartBar.vue';
import MenuFilterDrawer from '../components/MenuFilterDrawer.vue';
import VoucherDetailSheet from '../components/VoucherDetailSheet.vue';
import MenuFilterBar from '../components/menu/MenuFilterBar.vue';
import MenuProductSection from '../components/menu/MenuProductSection.vue';
import { useMenuCatalog } from '@/composables/useMenuCatalog';

const filterBarRef = ref<InstanceType<typeof MenuFilterBar> | null>(null);

const {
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
} = useMenuCatalog(() => {
  filterBarRef.value?.focusSearchInput();
});
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 font-sans pb-36 max-w-md mx-auto relative select-none">
    <!-- 1. TOP STORE BAR & HEADER (Reusable) -->
    <AppHeader />

    <!-- 2. FULFILLMENT PILL SWITCHER -->
    <FulfillmentSwitcher v-model="orderType" />

    <!-- 3 & 4. SMART SEARCH BAR, QUICK FILTERS & CATEGORY PILLS -->
    <MenuFilterBar
      ref="filterBarRef"
      v-model:search-query="searchQuery"
      v-model:active-category="activeCategory"
      :has-advanced-filter="hasAdvancedFilter"
      :has-best-seller-products="hasBestSellerProducts"
      :is-best-seller-only="isBestSellerOnly"
      :is-favorite-only="isFavoriteOnly"
      :favorite-count="favoriteSlugs.length"
      :is-price-under30k="isPriceUnder30k"
      :dynamic-taxonomy-chips="dynamicTaxonomyChips"
      :selected-taxonomy-keys="selectedTaxonomyKeys"
      :active-categories="activeCategories"
      @open-filter-drawer="isFilterDrawerOpen = true"
      @toggle-best-seller="isBestSellerOnly = !isBestSellerOnly"
      @toggle-favorite="isFavoriteOnly = !isFavoriteOnly"
      @toggle-under-30k="isPriceUnder30k = !isPriceUnder30k"
      @toggle-taxonomy="toggleTaxonomyChip"
    />

    <!-- 5. MINI STRIP BANNER PROMO AKTIF (100% Dinamis dari v2PromoStorage) -->
    <div v-if="featuredPromo" class="px-4 mt-2">
      <div
        role="button"
        tabindex="0"
        @click="openFeaturedPromoDetail"
        @keydown.enter="openFeaturedPromoDetail"
        @keydown.space.prevent="openFeaturedPromoDetail"
        class="rounded-2xl bg-[#0F3822] text-white p-3.5 flex items-center justify-between gap-2 shadow-xs border border-emerald-800/40 relative overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-2"
      >
        <div class="absolute -right-8 -bottom-14 w-44 h-44 rounded-full border border-emerald-400/15 bg-emerald-400/[0.04] pointer-events-none" />
        <div class="absolute -right-16 -bottom-24 w-60 h-60 rounded-full border border-emerald-400/10 pointer-events-none" />

        <div class="min-w-0 pr-2 relative z-10">
          <span class="inline-flex items-center gap-1 text-[9px] font-semibold text-[#F6D8A8] uppercase tracking-wider bg-white/10 px-2 py-0.5 rounded-full mb-1 border border-white/5 backdrop-blur-2xs">
            <Tag class="h-2.5 w-2.5 text-[#F6D8A8]" />
            {{ featuredPromo.promoType === 'voucher' ? 'Voucher Aktif' : 'Promo Otomatis' }}
          </span>
          <h3 class="text-xs font-bold text-white leading-tight truncate">{{ featuredPromo.title }}</h3>
          <p class="text-[10px] text-emerald-100/80 mt-1 truncate tabular-nums">
            <template v-if="featuredPromo.promoType === 'voucher'">
              Kode: <span class="font-bold tracking-wider text-[#F6D8A8]">{{ featuredPromo.code }}</span>
              <span v-if="featuredPromo.minSubtotal > 0"> • Min. {{ formatRupiah(featuredPromo.minSubtotal) }}</span>
            </template>
            <template v-else>
              {{ featuredPromo.description || 'Ketuk untuk melihat syarat & ketentuan promo' }}
            </template>
          </p>
        </div>

        <button
          type="button"
          @click.stop="handleFeaturedPromoAction"
          class="h-8 px-4 rounded-full text-xs font-semibold transition-transform duration-150 active:scale-95 shadow-xs cursor-pointer shrink-0 relative z-10 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          :class="
            isFeaturedPromoSelected
              ? 'bg-white text-[#0F3822] font-bold'
              : 'bg-[#FFB25A] hover:bg-[#ffa742] text-gray-900'
          "
        >
          {{
            featuredPromo.promoType === 'voucher'
              ? isFeaturedPromoSelected
                ? 'Terpasang'
                : 'Pakai'
              : 'Detail'
          }}
        </button>
      </div>
    </div>

    <!-- 6. VERTICAL MENU SECTIONS (Support Toggle: Horizontal List vs 2-Column Grid) -->
    <div class="px-4 mt-5 space-y-6">
      <!-- Loading Skeleton Katalog -->
      <div v-if="catalogLoading && rawProducts.length === 0" class="space-y-3">
        <div
          v-for="idx in 4"
          :key="idx"
          class="rounded-2xl border border-gray-200/80 bg-white p-3 shadow-2xs flex gap-3 animate-pulse"
        >
          <div class="w-24 h-24 rounded-xl bg-gray-200/80 shrink-0" />
          <div class="flex-1 py-1 space-y-2">
            <div class="h-3.5 w-2/3 rounded-md bg-gray-200/80" />
            <div class="h-3 w-full rounded-md bg-gray-200/70" />
            <div class="flex items-center justify-between pt-3">
              <div class="h-4 w-20 rounded-md bg-gray-200/80" />
              <div class="h-8 w-8 rounded-full bg-gray-200/80" />
            </div>
          </div>
        </div>
      </div>

      <!-- Error State Katalog -->
      <div
        v-else-if="catalogError && rawProducts.length === 0"
        class="rounded-2xl bg-white border border-red-200/80 p-6 text-center space-y-2.5 shadow-2xs"
      >
        <AlertCircle class="h-7 w-7 text-red-500 mx-auto" />
        <p class="text-xs font-bold text-gray-900">Daftar menu gagal dimuat</p>
        <p class="text-[11px] text-gray-500">{{ catalogError }}</p>
        <button
          type="button"
          @click="loadCatalogFromApi()"
          class="px-4 py-2 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#18492E] active:scale-95 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          Coba Lagi
        </button>
      </div>

      <template v-else>
        <MenuProductSection
          v-for="(section, sectionIndex) in displayedSections"
          :key="section.id"
          :section="section"
          :section-index="sectionIndex"
          v-model:view-mode="viewMode"
          @open-product="openProductDetail"
          @add-product="handleAddProduct"
        />

        <!-- Empty State Saat Pencarian/Filter Tidak Cocok -->
        <div
          v-if="displayedSections.length === 0"
          class="rounded-2xl bg-white border border-gray-200/80 p-6 text-center space-y-2.5 shadow-2xs"
        >
          <p class="text-xs font-bold text-gray-900">Menu tidak ditemukan</p>
          <p class="text-[11px] text-gray-500">Coba kata kunci lain atau atur ulang filter aktif.</p>
          <button
            type="button"
            @click="resetAllMenuFilters"
            class="px-4 py-2 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#18492E] active:scale-95 transition-transform cursor-pointer"
          >
            Reset Filter
          </button>
        </div>
      </template>

      <!-- SECTION 5: Brand Story Box (Tentang Biji Kopi Sangray) -->
      <div class="rounded-2xl bg-[#E8EFEA] border border-[#D5E0D8] p-3.5 flex items-start gap-3">
        <Info class="h-5 w-5 text-[#0F3822] shrink-0 mt-0.5" />
        <div>
          <h4 class="text-xs font-black text-[#0F3822]">Tentang Biji Kopi Sangray</h4>
          <p class="text-[11px] text-gray-700 mt-1 leading-relaxed">
            Seluruh varian espresso kami disangrai mingguan (weekly micro-roasting) di roastery Soreang menggunakan biji kopi arabika pilihan dari petani lokal Jawa Barat &amp; Aceh Gayo.
          </p>
        </div>
      </div>
    </div>

    <!-- 7. FLOATING CART BAR (Reusable Component) -->
    <FloatingCartBar
      :visible="isCartBarVisible"
      :count="cartCount"
      :item-name="activeCartItemName"
      :item-detail="activeCartItemDetail"
      button-text="Checkout"
      @checkout="handleCheckout"
    />

    <!-- 9. FILTER & PREFERENSI MENU DRAWER -->
    <MenuFilterDrawer
      v-model:open="isFilterDrawerOpen"
      :result-count="totalDisplayedCount"
      :categories="activeCategories"
      @apply="handleApplyFilter"
      @reset="resetAllMenuFilters"
    />

    <!-- 10. BOTTOM SHEET DETAIL VOUCHER / PROMO -->
    <VoucherDetailSheet
      v-model:open="isVoucherDetailOpen"
      :promo="selectedDetailPromo"
      :selected-voucher-code="selectedVoucherCode"
      @select-voucher="selectedVoucherCode = $event"
    />
  </div>
</template>
