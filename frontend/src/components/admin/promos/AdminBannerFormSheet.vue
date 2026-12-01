<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  ArrowRight,
  Check,
  Loader2,
  Search,
  Upload,
  X,
} from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';
import DatePickerField from '@/components/DatePickerField.vue';
import {
  BANNER_THEME_OPTIONS,
  getBannerThemeMeta,
  isValidBannerImageInput,
  type BannerFormDraft,
  type BannerTargetPreset,
} from '@/composables/useAdminBanners';
import type { V2CatalogProduct } from '@/utils/catalogApi';
import type { V2PromoRule } from '@/utils/promoStorage';

const props = defineProps<{
  open: boolean;
  editingBannerId: string | null;
  isSaving: boolean;
  isCompressingImage: boolean;
  promos: V2PromoRule[];
  filteredCatalogProducts: V2CatalogProduct[];
  isLoadingCatalogProducts: boolean;
}>();

const draft = defineModel<BannerFormDraft>('draft', { required: true });
const productSearchQuery = defineModel<string>('productSearchQuery', { required: true });

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'submit'): void;
  (e: 'select-target-preset', preset: BannerTargetPreset): void;
  (e: 'toggle-product', productId: string): void;
  (e: 'toggle-promotion', promotionId: string): void;
  (e: 'upload-image', file: File): void;
}>();

const bannerImageInputRef = ref<HTMLInputElement | null>(null);

const availableVoucherPromos = computed(() =>
  props.promos.filter((p) => p.isActive),
);

function triggerBannerImageUpload(): void {
  bannerImageInputRef.value?.click();
}

function handleBannerImageFileChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  emit('upload-image', file);
}
</script>

<template>
  <BottomSheet
    :open="open"
    @update:open="emit('update:open', $event)"
    :title="editingBannerId ? 'Edit Banner Beranda' : 'Tambah Banner Beranda'"
    description="Atur tampilan, jadwal tayang, dan halaman tujuan banner di Beranda."
    show-close-button
    expandable
    initial-snap="full"
    content-class="px-5 pt-3 pb-0"
  >
    <div class="space-y-4 pb-4">
      <!-- Live Preview -->
      <div
        class="rounded-2xl border p-3.5 text-white relative overflow-hidden"
        :class="getBannerThemeMeta(draft.theme).bgClass"
      >
        <span
          class="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide"
          :class="getBannerThemeMeta(draft.theme).badgeClass"
        >
          {{ draft.badge.trim() || 'Promo Spesial' }}
        </span>
        <p class="mt-1.5 text-sm font-black leading-snug text-white truncate">
          {{ draft.title.trim() || 'Judul Banner Beranda' }}
        </p>
        <p class="mt-0.5 text-[11px] text-white/80 line-clamp-2">
          {{ draft.subtitle.trim() || 'Deskripsi singkat promo atau layanan yang disorot.' }}
        </p>
        <div class="mt-2.5">
          <span
            class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold"
            :class="getBannerThemeMeta(draft.theme).ctaClass"
          >
            <span>{{ draft.ctaText.trim() || 'Lihat Promo' }}</span>
            <ArrowRight class="w-3 h-3" />
          </span>
        </div>
      </div>

      <!-- Tema Warna -->
      <div class="space-y-1.5">
        <p class="text-xs font-bold text-gray-700">Tema Warna Banner</p>
        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="opt in BANNER_THEME_OPTIONS"
            :key="opt.value"
            type="button"
            @click="draft.theme = opt.value"
            :class="[
              'flex items-center justify-center gap-2 py-2 px-2.5 rounded-2xl border text-xs font-bold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]',
              draft.theme === opt.value
                ? 'bg-[#0F3822] text-white border-[#0F3822]'
                : 'bg-[#F7FAF8] text-gray-700 border-gray-200 hover:bg-gray-100',
            ]"
          >
            <span
              class="w-3.5 h-3.5 rounded-full border border-white/60 shrink-0"
              :class="opt.swatchClass"
            />
            <span>{{ opt.label }}</span>
          </button>
        </div>
      </div>

      <!-- Badge & Judul -->
      <div class="space-y-3">
        <div>
          <label for="banner-badge" class="block text-xs font-bold text-gray-700 mb-1">
            Teks Badge
          </label>
          <input
            id="banner-badge"
            v-model="draft.badge"
            type="text"
            placeholder="Contoh: Promo Hari Ini"
            class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822] focus:bg-white"
          />
        </div>

        <div>
          <label for="banner-title" class="block text-xs font-bold text-gray-700 mb-1">
            Judul Banner
          </label>
          <input
            id="banner-title"
            v-model="draft.title"
            type="text"
            placeholder="Contoh: Ngopi Pagi Lebih Hemat"
            class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822] focus:bg-white"
          />
        </div>

        <div>
          <label for="banner-subtitle" class="block text-xs font-bold text-gray-700 mb-1">
            Subjudul
          </label>
          <textarea
            id="banner-subtitle"
            v-model="draft.subtitle"
            rows="2"
            placeholder="Contoh: Cek voucher diskon produk & gratis ongkir."
            class="w-full px-3.5 py-2.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822] focus:bg-white resize-none"
          />
        </div>

        <!-- Konten Detail Banner (content) -->
        <div>
          <label for="banner-content" class="block text-xs font-bold text-gray-700 mb-1">
            Konten / Deskripsi Detail (opsional)
          </label>
          <textarea
            id="banner-content"
            v-model="draft.content"
            rows="3"
            maxlength="20000"
            placeholder="Tulis detail campaign, syarat singkat, atau cerita promo untuk halaman /promo/:slug..."
            class="w-full px-3.5 py-2.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822] focus:bg-white resize-y"
          />
        </div>

        <!-- Gambar Banner (imageUrl: Upload WebP / URL https://) -->
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <label for="banner-image-url" class="block text-xs font-bold text-gray-700">
              Gambar Banner (opsional)
            </label>
            <button
              v-if="draft.imageUrl"
              type="button"
              @click="draft.imageUrl = ''"
              class="text-[11px] font-bold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-md px-1"
            >
              <X class="w-3 h-3" />
              <span>Hapus Gambar</span>
            </button>
          </div>

          <div
            v-if="draft.imageUrl && isValidBannerImageInput(draft.imageUrl)"
            class="rounded-2xl overflow-hidden border border-gray-200 bg-gray-100 aspect-[16/7] w-full"
          >
            <img
              :src="draft.imageUrl"
              alt="Preview gambar banner"
              width="640"
              height="280"
              class="w-full h-full object-cover"
            />
          </div>

          <div class="flex items-center gap-2">
            <input
              ref="bannerImageInputRef"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              class="hidden"
              @change="handleBannerImageFileChange"
            />
            <button
              type="button"
              :disabled="isCompressingImage"
              @click="triggerBannerImageUpload"
              class="h-11 px-3.5 rounded-2xl bg-[#F7FAF8] border border-gray-200 text-xs font-bold text-[#0F3822] hover:bg-emerald-50/70 inline-flex items-center gap-1.5 shrink-0 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            >
              <Loader2 v-if="isCompressingImage" class="w-3.5 h-3.5 animate-spin" />
              <Upload v-else class="w-3.5 h-3.5" />
              <span>{{ isCompressingImage ? 'Mengompres...' : 'Upload Foto' }}</span>
            </button>
            <input
              id="banner-image-url"
              v-model="draft.imageUrl"
              type="text"
              placeholder="atau tempel URL https://..."
              class="min-w-0 flex-1 h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822] focus:bg-white"
            />
          </div>
          <p class="text-[11px] text-gray-500">
            Format PNG, JPG, atau WEBP (otomatis dikompres ke WebP). SVG tidak diizinkan.
          </p>
        </div>

        <div>
          <label for="banner-cta" class="block text-xs font-bold text-gray-700 mb-1">
            Teks Tombol (CTA)
          </label>
          <input
            id="banner-cta"
            v-model="draft.ctaText"
            type="text"
            placeholder="Lihat Promo"
            class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822] focus:bg-white"
          />
        </div>

        <div>
          <label for="banner-slug" class="block text-xs font-bold text-gray-700 mb-1">
            Slug Banner
          </label>
          <input
            id="banner-slug"
            v-model="draft.slug"
            @input="draft.slugTouched = true"
            type="text"
            placeholder="ngopi-pagi-lebih-hemat"
            class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] font-mono text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822] focus:bg-white"
          />
        </div>
      </div>

      <!-- Rute Tujuan -->
      <div class="space-y-2">
        <label for="banner-target-path" class="block text-xs font-bold text-gray-700">
          Rute Tujuan
        </label>
        <div class="flex flex-wrap gap-1.5">
          <button
            type="button"
            @click="emit('select-target-preset', '/promo')"
            :class="[
              'px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors duration-150 cursor-pointer',
              draft.targetPath === '/promo'
                ? 'bg-[#0F3822] text-white border-[#0F3822]'
                : 'bg-[#F7FAF8] text-gray-700 border-gray-200 hover:bg-gray-100',
            ]"
          >
            /promo
          </button>
          <button
            type="button"
            @click="emit('select-target-preset', '/menu')"
            :class="[
              'px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors duration-150 cursor-pointer',
              draft.targetPath === '/menu'
                ? 'bg-[#0F3822] text-white border-[#0F3822]'
                : 'bg-[#F7FAF8] text-gray-700 border-gray-200 hover:bg-gray-100',
            ]"
          >
            /menu
          </button>
          <button
            type="button"
            @click="emit('select-target-preset', '/preorder')"
            :class="[
              'px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors duration-150 cursor-pointer',
              draft.targetPath === '/preorder'
                ? 'bg-[#0F3822] text-white border-[#0F3822]'
                : 'bg-[#F7FAF8] text-gray-700 border-gray-200 hover:bg-gray-100',
            ]"
          >
            /preorder
          </button>
          <button
            type="button"
            @click="emit('select-target-preset', 'promo-slug')"
            :class="[
              'px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors duration-150 cursor-pointer',
              draft.targetPath.startsWith('/promo/')
                ? 'bg-[#0F3822] text-white border-[#0F3822]'
                : 'bg-[#F7FAF8] text-gray-700 border-gray-200 hover:bg-gray-100',
            ]"
          >
            /promo/:slug
          </button>
        </div>
        <input
          id="banner-target-path"
          v-model="draft.targetPath"
          type="text"
          placeholder="/promo atau /promo/slug-banner"
          class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] font-mono text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822] focus:bg-white"
        />
      </div>

      <!-- Kode Promo Terkait (Opsional) -->
      <div class="space-y-1.5">
        <label for="banner-promo-code" class="block text-xs font-bold text-gray-700">
          Kode Promo Terkait (opsional)
        </label>
        <select
          id="banner-promo-code"
          v-model="draft.promoCode"
          class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822] focus:bg-white"
        >
          <option value="">Tidak dikaitkan ke promo tertentu</option>
          <option
            v-for="promo in availableVoucherPromos"
            :key="promo.id"
            :value="promo.code"
          >
            {{ promo.code }} — {{ promo.title }}
          </option>
        </select>
      </div>

      <!-- Jadwal Tayang Banner (startsAt & endsAt) -->
      <div class="space-y-2">
        <p class="text-xs font-bold text-gray-700">Jadwal Tayang (opsional)</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label for="banner-starts-at" class="block text-[11px] font-semibold text-gray-600 mb-1">
              Mulai Tayang
            </label>
            <DatePickerField
              id="banner-starts-at"
              v-model="draft.startsAtLocal"
              title="Mulai Tayang Banner"
              placeholder="Pilih mulai tayang"
              :with-time="true"
              default-time="00:00"
            />
          </div>
          <div>
            <label for="banner-ends-at" class="block text-[11px] font-semibold text-gray-600 mb-1">
              Berakhir Tayang
            </label>
            <DatePickerField
              id="banner-ends-at"
              v-model="draft.endsAtLocal"
              title="Berakhir Tayang Banner"
              placeholder="Pilih berakhir tayang"
              :with-time="true"
              default-time="23:59"
              :min-value="draft.startsAtLocal"
            />
          </div>
        </div>
        <p class="text-[11px] text-gray-500">
          Kosongkan jika banner aktif tanpa batas waktu.
        </p>
      </div>

      <!-- Produk Terkait (productIds) -->
      <div class="space-y-2">
        <div class="flex items-center justify-between gap-2">
          <p class="text-xs font-bold text-gray-700">
            Produk Katalog Terkait
            <span class="text-[#0F3822] tabular-nums">({{ draft.productIds.length }})</span>
          </p>
          <button
            v-if="draft.productIds.length > 0"
            type="button"
            @click="draft.productIds = []"
            class="text-[11px] font-bold text-gray-500 hover:text-gray-800 cursor-pointer"
          >
            Reset
          </button>
        </div>

        <div class="relative">
          <Search class="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            v-model="productSearchQuery"
            type="text"
            placeholder="Cari produk katalog..."
            aria-label="Cari produk katalog untuk ditautkan ke banner"
            class="w-full h-9 pl-8 pr-3 rounded-xl border border-gray-200 bg-[#F7FAF8] text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822] focus:bg-white"
          />
        </div>

        <div
          v-if="isLoadingCatalogProducts"
          class="rounded-2xl border border-gray-200 bg-[#F7FAF8] p-3 text-xs text-gray-500 flex items-center gap-2"
        >
          <Loader2 class="w-3.5 h-3.5 animate-spin" />
          <span>Memuat daftar produk katalog...</span>
        </div>
        <div
          v-else-if="filteredCatalogProducts.length === 0"
          class="rounded-2xl border border-gray-200 bg-[#F7FAF8] p-3 text-xs text-gray-500"
        >
          Tidak ada produk yang cocok.
        </div>
        <div
          v-else
          class="max-h-40 overflow-y-auto rounded-2xl border border-gray-200 bg-[#F7FAF8] p-2 space-y-1"
          role="group"
          aria-label="Pilih produk katalog terkait banner"
        >
          <button
            v-for="prod in filteredCatalogProducts"
            :key="prod.id"
            type="button"
            @click="emit('toggle-product', prod.id)"
            :aria-pressed="draft.productIds.includes(prod.id)"
            :class="[
              'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-semibold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]',
              draft.productIds.includes(prod.id)
                ? 'bg-[#0F3822] text-white'
                : 'bg-white text-gray-800 hover:bg-gray-100 border border-gray-100',
            ]"
          >
            <span class="truncate">{{ prod.name }}</span>
            <span
              :class="[
                'w-4 h-4 rounded-md flex items-center justify-center shrink-0',
                draft.productIds.includes(prod.id)
                  ? 'bg-white/20 text-white'
                  : 'border border-gray-300 bg-white text-transparent',
              ]"
            >
              <Check class="w-3 h-3" />
            </span>
          </button>
        </div>
      </div>

      <!-- Promo Terkait (promotionIds) -->
      <div class="space-y-2">
        <div class="flex items-center justify-between gap-2">
          <p class="text-xs font-bold text-gray-700">
            Promo / Voucher Terkait
            <span class="text-[#0F3822] tabular-nums">({{ draft.promotionIds.length }})</span>
          </p>
          <button
            v-if="draft.promotionIds.length > 0"
            type="button"
            @click="draft.promotionIds = []"
            class="text-[11px] font-bold text-gray-500 hover:text-gray-800 cursor-pointer"
          >
            Reset
          </button>
        </div>

        <div
          v-if="promos.length === 0"
          class="rounded-2xl border border-gray-200 bg-[#F7FAF8] p-3 text-xs text-gray-500"
        >
          Belum ada aturan promo yang tersedia.
        </div>
        <div
          v-else
          class="max-h-40 overflow-y-auto rounded-2xl border border-gray-200 bg-[#F7FAF8] p-2 space-y-1"
          role="group"
          aria-label="Pilih promo terkait banner"
        >
          <button
            v-for="promo in promos"
            :key="promo.id"
            type="button"
            @click="emit('toggle-promotion', promo.id)"
            :aria-pressed="draft.promotionIds.includes(promo.id)"
            :class="[
              'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-semibold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]',
              draft.promotionIds.includes(promo.id)
                ? 'bg-[#0F3822] text-white'
                : 'bg-white text-gray-800 hover:bg-gray-100 border border-gray-100',
            ]"
          >
            <span class="truncate">
              <span class="font-mono font-bold">{{ promo.code }}</span> — {{ promo.title }}
            </span>
            <span
              :class="[
                'w-4 h-4 rounded-md flex items-center justify-center shrink-0',
                draft.promotionIds.includes(promo.id)
                  ? 'bg-white/20 text-white'
                  : 'border border-gray-300 bg-white text-transparent',
              ]"
            >
              <Check class="w-3 h-3" />
            </span>
          </button>
        </div>
      </div>

      <!-- Status Aktif -->
      <div class="flex items-center justify-between gap-3 bg-[#F7FAF8] rounded-2xl p-3.5 border border-gray-100">
        <div>
          <p class="text-xs font-bold text-gray-900">Tampilkan di Beranda</p>
          <p class="text-[11px] text-gray-500">
            {{ draft.isActive ? 'Banner langsung tampil di carousel Beranda' : 'Simpan sebagai draft tersembunyi' }}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          :aria-checked="draft.isActive"
          :aria-label="draft.isActive ? 'Sembunyikan banner dari beranda' : 'Tampilkan banner di beranda'"
          @click="draft.isActive = !draft.isActive"
          :class="[
            'w-11 h-6 rounded-full p-0.5 transition-colors duration-150 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1',
            draft.isActive ? 'bg-[#0F3822]' : 'bg-gray-300',
          ]"
        >
          <span
            :class="[
              'block w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-150',
              draft.isActive ? 'translate-x-5' : 'translate-x-0',
            ]"
          />
        </button>
      </div>

      <!-- Hybrid Broadcast Notifikasi (ADR-014 — default false agar edit typo tidak spam) -->
      <div
        class="flex items-center justify-between gap-3 bg-[#F7FAF8] rounded-2xl p-3.5 border border-[#0F3822]/15"
      >
        <div>
          <p class="text-xs font-bold text-gray-900">Kirim Notifikasi Banner ke Pelanggan</p>
          <p class="text-[11px] text-gray-500">
            Aktifkan jika ingin menyiarkan banner ini ke tab Promo &amp; layar HP pelanggan.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          :aria-checked="draft.sendNotification"
          aria-label="Kirim notifikasi banner ke pelanggan"
          @click="draft.sendNotification = !draft.sendNotification"
          class="relative inline-flex h-6 w-11 p-0.5 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
          :class="draft.sendNotification ? 'bg-[#0F3822]' : 'bg-gray-300'"
        >
          <span
            class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
            :class="draft.sendNotification ? 'translate-x-5' : 'translate-x-0'"
          />
        </button>
      </div>
    </div>

    <template #footer>
      <div class="py-4 border-t border-gray-100 bg-white flex gap-2.5">
        <button
          type="button"
          :disabled="isSaving"
          @click="emit('update:open', false)"
          class="flex-1 h-11 rounded-2xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          Batal
        </button>
        <button
          type="button"
          :disabled="isSaving"
          @click="emit('submit')"
          class="flex-1 h-11 rounded-2xl bg-[#0F3822] text-white text-xs font-bold hover:bg-[#0b2a19] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-2"
        >
          <Loader2 v-if="isSaving" class="w-3.5 h-3.5 animate-spin" />
          <span>{{ isSaving ? 'Menyimpan...' : editingBannerId ? 'Simpan Banner' : 'Tambah Banner' }}</span>
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
