<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import StaffPageHeader from '@/components/StaffPageHeader.vue';
import {
  AlertTriangle,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  Search,
  Tag,
  X,
} from 'lucide-vue-next';
import AdminBannerManagerSection from '@/components/admin/promos/AdminBannerManagerSection.vue';
import AdminPromoCard from '@/components/admin/promos/AdminPromoCard.vue';
import AdminPromoFormSheet from '@/components/admin/promos/AdminPromoFormSheet.vue';
import AdminPromoDeleteSheet from '@/components/admin/promos/AdminPromoDeleteSheet.vue';
import { PROMO_TYPE_OPTIONS, useAdminPromos } from '@/composables/useAdminPromos';
import type { V2PromoInput, V2PromoRule } from '@/utils/promoStorage';

type AdminPromoTab = 'promos' | 'banners';

const router = useRouter();
const activeTab = ref<AdminPromoTab>('promos');
const bannerManagerRef = ref<InstanceType<typeof AdminBannerManagerSection> | null>(null);

const {
  bannerStats,
  promos,
  isLoadingPromos,
  loadError,
  isSavingPromo,
  togglingPromoId,
  isDeletingPromo,
  activeFilter,
  searchQuery,
  sampleDeliveryFee,
  activePromoCount,
  filteredPromos,
  refreshPromos,
  refreshSampleDeliveryFee,
  getTypeCount,
  handleToggleActive,
  savePromo,
  deletePromo,
} = useAdminPromos();

const isFormSheetOpen = ref(false);
const editingPromo = ref<V2PromoRule | null>(null);

const isDeleteSheetOpen = ref(false);
const promoToDelete = ref<V2PromoRule | null>(null);

function handleBack(): void {
  if (window.history.length > 1) {
    router.back();
  } else {
    router.push('/admin/account');
  }
}

function openCreateSheet(): void {
  refreshSampleDeliveryFee();
  editingPromo.value = null;
  isFormSheetOpen.value = true;
}

function openEditSheet(promo: V2PromoRule): void {
  refreshSampleDeliveryFee();
  editingPromo.value = promo;
  isFormSheetOpen.value = true;
}

function handleHeaderCreate(): void {
  if (activeTab.value === 'banners') {
    bannerManagerRef.value?.openCreateSheet();
    return;
  }
  openCreateSheet();
}

async function handleSubmitPromo(input: V2PromoInput): Promise<void> {
  const ok = await savePromo(input);
  if (ok) {
    isFormSheetOpen.value = false;
  }
}

function openDeleteSheet(promo: V2PromoRule): void {
  promoToDelete.value = promo;
  isDeleteSheetOpen.value = true;
}

async function handleConfirmDelete(): Promise<void> {
  if (!promoToDelete.value) return;
  const ok = await deletePromo(promoToDelete.value);
  if (ok) {
    isDeleteSheetOpen.value = false;
    promoToDelete.value = null;
  }
}
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] pb-10">
    <!-- Sticky Header Seragam -->
    <StaffPageHeader
      title="Promo & Banner"
      :subtitle="
        activeTab === 'promos'
          ? `${activePromoCount} aktif • ${promos.length} total aturan`
          : `${bannerStats.active} tampil • ${bannerStats.total} total banner`
      "
      show-back
      @back="handleBack"
    >
      <template #actions>
        <button
          type="button"
          @click="handleHeaderCreate"
          class="h-9 bg-[#0F3822] text-white rounded-full px-3.5 text-xs font-bold flex items-center gap-1.5 shadow-sm hover:bg-[#0b2a19] active:scale-95 transition-[background-color,transform] duration-150 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-2"
        >
          <Plus class="w-3.5 h-3.5" aria-hidden="true" />
          <span>{{ activeTab === 'banners' ? 'Banner' : 'Tambah' }}</span>
        </button>
      </template>
    </StaffPageHeader>

    <main class="max-w-md mx-auto px-4 pt-4 space-y-4">
      <!-- Switcher Tab: Aturan Promo vs Banner Beranda (Neutral Elevated) -->
      <div
        class="grid grid-cols-2 p-1 rounded-2xl bg-[#E8ECE9] gap-1"
        role="tablist"
        aria-label="Bagian manajemen promo dan banner"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'promos'"
          @click="activeTab = 'promos'"
          :class="[
            'h-10 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]',
            activeTab === 'promos'
              ? 'bg-white text-gray-900 shadow-xs'
              : 'text-gray-600 hover:text-gray-900',
          ]"
        >
          <Tag class="w-3.5 h-3.5" :class="activeTab === 'promos' ? 'text-[#0F3822]' : 'text-gray-500'" aria-hidden="true" />
          <span>Aturan Promo</span>
          <span
            :class="[
              'text-[10px] px-1.5 py-0.5 rounded-full tabular-nums',
              activeTab === 'promos' ? 'bg-[#EAF2EC] text-[#0F3822]' : 'bg-white/70 text-gray-600',
            ]"
          >
            {{ promos.length }}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'banners'"
          @click="activeTab = 'banners'"
          :class="[
            'h-10 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]',
            activeTab === 'banners'
              ? 'bg-white text-gray-900 shadow-xs'
              : 'text-gray-600 hover:text-gray-900',
          ]"
        >
          <ImageIcon class="w-3.5 h-3.5" :class="activeTab === 'banners' ? 'text-[#0F3822]' : 'text-gray-500'" aria-hidden="true" />
          <span>Banner Beranda</span>
          <span
            :class="[
              'text-[10px] px-1.5 py-0.5 rounded-full tabular-nums',
              activeTab === 'banners' ? 'bg-[#EAF2EC] text-[#0F3822]' : 'bg-white/70 text-gray-600',
            ]"
          >
            {{ bannerStats.total }}
          </span>
        </button>
      </div>

      <!-- Tab Banner Beranda -->
      <AdminBannerManagerSection
        v-if="activeTab === 'banners'"
        ref="bannerManagerRef"
        :promos="promos"
        @update:stats="bannerStats = $event"
      />

      <!-- Tab Aturan Promo -->
      <template v-else>
        <!-- Search Bar -->
        <div class="relative">
          <Search class="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Cari kode atau judul promo..."
            aria-label="Cari kode atau judul promo"
            class="w-full h-11 pl-10 pr-10 rounded-2xl bg-white border border-gray-200/80 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822]"
          />
          <button
            v-if="searchQuery"
            type="button"
            @click="searchQuery = ''"
            aria-label="Bersihkan pencarian"
            class="w-7 h-7 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
          >
            <X class="w-3.5 h-3.5" />
          </button>
        </div>

        <!-- Filter Chip (1 Baris Horizontal Scroll) -->
        <div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5" role="group" aria-label="Filter jenis promo">
          <button
            v-for="opt in PROMO_TYPE_OPTIONS"
            :key="opt.value"
            type="button"
            :aria-pressed="activeFilter === opt.value"
            @click="activeFilter = opt.value"
            :class="[
              'min-h-9 px-3 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 transition-colors duration-150 flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]',
              activeFilter === opt.value
                ? 'bg-[#0F3822] text-white border-[#0F3822]'
                : 'bg-white text-gray-700 border-gray-200 hover:bg-[#F7FAF8]',
            ]"
          >
            <span>{{ opt.label }}</span>
            <span
              :class="[
                'text-[10px] px-1.5 py-0.5 rounded-full tabular-nums',
                activeFilter === opt.value
                  ? 'bg-white/20 text-white'
                  : 'bg-[#F7FAF8] text-gray-600',
              ]"
            >
              {{ getTypeCount(opt.value) }}
            </span>
          </button>
        </div>

        <!-- Loading State -->
        <section v-if="isLoadingPromos && promos.length === 0" class="space-y-3" aria-label="Memuat daftar promo">
          <div
            v-for="n in 3"
            :key="n"
            class="bg-white rounded-3xl border border-gray-100 shadow-sm p-4 space-y-3 animate-pulse"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="h-6 w-28 rounded-xl bg-gray-200/80" />
              <div class="h-6 w-11 rounded-full bg-gray-200/80" />
            </div>
            <div class="h-4 w-3/4 rounded-lg bg-gray-200/80" />
            <div class="h-14 w-full rounded-2xl bg-[#F7FAF8]" />
          </div>
        </section>

        <!-- Error State -->
        <section
          v-else-if="loadError && promos.length === 0"
          class="bg-white rounded-3xl border border-rose-200/80 shadow-sm p-6 text-center space-y-3"
        >
          <div class="w-12 h-12 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto">
            <AlertTriangle class="w-5 h-5" />
          </div>
          <div class="space-y-1">
            <p class="text-sm font-extrabold text-gray-900">Gagal memuat aturan promo</p>
            <p class="text-xs text-gray-500 leading-relaxed">{{ loadError }}</p>
          </div>
          <button
            type="button"
            @click="refreshPromos()"
            class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#0b2a19] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-2"
          >
            <RefreshCw class="w-3.5 h-3.5" />
            <span>Coba Lagi</span>
          </button>
        </section>

        <!-- Daftar Kartu Promo -->
        <section v-else-if="filteredPromos.length > 0" class="space-y-3" aria-label="Daftar aturan promo">
          <AdminPromoCard
            v-for="promo in filteredPromos"
            :key="promo.id"
            :promo="promo"
            :is-toggling="togglingPromoId === promo.id"
            @toggle-active="handleToggleActive"
            @edit="openEditSheet"
            @delete="openDeleteSheet"
          />
        </section>

        <!-- Empty State -->
        <section
          v-else
          class="bg-white rounded-3xl border border-gray-100 shadow-sm p-8 text-center space-y-3"
        >
          <div class="w-12 h-12 rounded-2xl bg-[#F7FAF8] text-[#0F3822] flex items-center justify-center mx-auto">
            <Tag class="w-5 h-5" />
          </div>
          <div class="space-y-1">
            <p class="text-sm font-extrabold text-gray-900">Belum ada promo ditemukan</p>
            <p class="text-xs text-gray-500">
              Ubah filter pencarian atau buat aturan promo baru untuk pelanggan Sangray.
            </p>
          </div>
          <div class="flex items-center justify-center gap-2 pt-1">
            <button
              v-if="activeFilter !== 'all' || searchQuery"
              type="button"
              @click="activeFilter = 'all'; searchQuery = ''"
              class="px-4 py-2 rounded-full border border-gray-200 text-xs font-bold text-gray-700 hover:bg-[#F7FAF8] cursor-pointer"
            >
              Reset Filter
            </button>
            <button
              type="button"
              @click="openCreateSheet"
              class="px-4 py-2 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#0b2a19] cursor-pointer"
            >
              + Buat Promo
            </button>
          </div>
        </section>
      </template>
    </main>

    <!-- BottomSheet Tambah / Edit Promo -->
    <AdminPromoFormSheet
      v-model:open="isFormSheetOpen"
      :editing-promo="editingPromo"
      :all-promos="promos"
      :sample-delivery-fee="sampleDeliveryFee"
      :is-saving="isSavingPromo"
      @submit="handleSubmitPromo"
    />

    <!-- BottomSheet Konfirmasi Hapus Promo -->
    <AdminPromoDeleteSheet
      v-model:open="isDeleteSheetOpen"
      :promo="promoToDelete"
      :is-deleting="isDeletingPromo"
      @confirm="handleConfirmDelete"
    />
  </div>
</template>
