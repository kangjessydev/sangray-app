<script setup lang="ts">
import {
  AlertTriangle,
  Image as ImageIcon,
  Plus,
  RefreshCw,
} from 'lucide-vue-next';
import AdminBannerCard from '@/components/admin/promos/AdminBannerCard.vue';
import AdminBannerDeleteSheet from '@/components/admin/promos/AdminBannerDeleteSheet.vue';
import AdminBannerFormSheet from '@/components/admin/promos/AdminBannerFormSheet.vue';
import { useAdminBanners } from '@/composables/useAdminBanners';
import type { V2PromoRule } from '@/utils/promoStorage';

defineProps<{
  promos: V2PromoRule[];
}>();

const emit = defineEmits<{
  (e: 'update:stats', payload: { total: number; active: number }): void;
}>();

const {
  banners,
  isLoadingBanners,
  loadError,
  isSavingBanner,
  togglingBannerId,
  isDeletingBanner,
  isFormSheetOpen,
  editingBannerId,
  draft,
  isCompressingImage,
  isLoadingCatalogProducts,
  productSearchQuery,
  filteredCatalogProducts,
  isDeleteSheetOpen,
  bannerToDelete,
  refreshBanners,
  openCreateSheet,
  openEditSheet,
  selectTargetPreset,
  toggleDraftProductId,
  toggleDraftPromotionId,
  handleBannerImageFile,
  handleToggleActive,
  submitBannerForm,
  openDeleteSheet,
  confirmDeleteBanner,
} = useAdminBanners({
  onStatsChange: (payload) => emit('update:stats', payload),
});

defineExpose({
  openCreateSheet,
});
</script>

<template>
  <section class="space-y-3" aria-label="Daftar banner beranda">
    <!-- Loading State -->
    <template v-if="isLoadingBanners && banners.length === 0">
      <div
        v-for="n in 2"
        :key="n"
        class="bg-white rounded-3xl border border-gray-100 shadow-sm p-4 space-y-3 animate-pulse"
      >
        <div class="h-28 rounded-2xl bg-gray-200/80" />
        <div class="flex items-center justify-between gap-2">
          <div class="h-5 w-32 rounded-full bg-gray-200/80" />
          <div class="h-6 w-11 rounded-full bg-gray-200/80" />
        </div>
      </div>
    </template>

    <!-- Error State -->
    <div
      v-else-if="loadError && banners.length === 0"
      class="bg-white rounded-3xl border border-rose-200/80 shadow-sm p-6 text-center space-y-3"
    >
      <div class="w-12 h-12 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto">
        <AlertTriangle class="w-5 h-5" />
      </div>
      <div class="space-y-1">
        <p class="text-sm font-extrabold text-gray-900">Gagal memuat banner beranda</p>
        <p class="text-xs text-gray-500 leading-relaxed">{{ loadError }}</p>
      </div>
      <button
        type="button"
        @click="refreshBanners()"
        class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#0b2a19] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-2"
      >
        <RefreshCw class="w-3.5 h-3.5" />
        <span>Coba Lagi</span>
      </button>
    </div>

    <!-- Banner Cards -->
    <template v-else-if="banners.length > 0">
      <AdminBannerCard
        v-for="banner in banners"
        :key="banner.id"
        :banner="banner"
        :is-toggling="togglingBannerId === banner.id"
        @toggle-active="handleToggleActive"
        @edit="openEditSheet"
        @delete="openDeleteSheet"
      />
    </template>

    <!-- Empty State -->
    <div
      v-else
      class="bg-white rounded-3xl border border-gray-100 shadow-sm p-8 text-center space-y-3"
    >
      <div class="w-12 h-12 rounded-2xl bg-[#F7FAF8] text-[#0F3822] flex items-center justify-center mx-auto">
        <ImageIcon class="w-5 h-5" />
      </div>
      <div class="space-y-1">
        <p class="text-sm font-extrabold text-gray-900">Belum ada banner beranda</p>
        <p class="text-xs text-gray-500">
          Tambahkan banner sorotan promo atau menu unggulan untuk tampil di Beranda pelanggan.
        </p>
      </div>
      <button
        type="button"
        @click="openCreateSheet"
        class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#0b2a19] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-2"
      >
        <Plus class="w-3.5 h-3.5" />
        <span>Buat Banner</span>
      </button>
    </div>

    <!-- BottomSheet Tambah / Edit Banner -->
    <AdminBannerFormSheet
      v-model:open="isFormSheetOpen"
      v-model:draft="draft"
      v-model:product-search-query="productSearchQuery"
      :editing-banner-id="editingBannerId"
      :is-saving="isSavingBanner"
      :is-compressing-image="isCompressingImage"
      :promos="promos"
      :filtered-catalog-products="filteredCatalogProducts"
      :is-loading-catalog-products="isLoadingCatalogProducts"
      @select-target-preset="selectTargetPreset"
      @toggle-product="toggleDraftProductId"
      @toggle-promotion="toggleDraftPromotionId"
      @upload-image="handleBannerImageFile"
      @submit="submitBannerForm"
    />

    <!-- BottomSheet Konfirmasi Hapus Banner -->
    <AdminBannerDeleteSheet
      v-model:open="isDeleteSheetOpen"
      :banner="bannerToDelete"
      :is-deleting="isDeletingBanner"
      @confirm="confirmDeleteBanner"
    />
  </section>
</template>
