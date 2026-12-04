<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  ArrowRight,
  Check,
  Image as ImageIcon,
  Link2,
  Loader2,
  Search,
  Trash2,
  Upload,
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
const showImageUrlInput = ref(false);
const imageLoadError = ref(false);

const manualImageUrl = computed({
  get: () => (draft.value.imageUrl.startsWith('data:') ? '' : draft.value.imageUrl),
  set: (val: string) => {
    draft.value.imageUrl = val;
    imageLoadError.value = false;
  },
});

watch(
  () => [props.open, props.editingBannerId] as const,
  () => {
    showImageUrlInput.value = false;
    imageLoadError.value = false;
  },
);

const availableVoucherPromos = computed(() =>
  props.promos.filter((p) => p.isActive),
);

function triggerBannerImageUpload(): void {
  bannerImageInputRef.value?.click();
}

function clearBannerImage(): void {
  draft.value.imageUrl = '';
  imageLoadError.value = false;
}

function handleBannerImageFileChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  imageLoadError.value = false;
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

        <!-- Gambar Banner (Visual-First: Tap-to-Upload + Progressive URL) -->
        <div class="space-y-2">
          <label class="block text-xs font-bold text-gray-700">
            Gambar Banner (opsional)
          </label>

          <input
            ref="bannerImageInputRef"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            class="hidden"
            @change="handleBannerImageFileChange"
          />

          <div
            v-if="draft.imageUrl && isValidBannerImageInput(draft.imageUrl) && !imageLoadError"
            class="relative rounded-2xl overflow-hidden border border-gray-200 bg-gray-100 aspect-[16/7] w-full"
          >
            <img
              :src="draft.imageUrl"
              alt="Preview gambar banner"
              width="640"
              height="280"
              class="w-full h-full object-cover"
              @error="imageLoadError = true"
            />
            <div class="absolute top-2.5 right-2.5 flex items-center gap-1.5">
              <button
                type="button"
                :disabled="isCompressingImage"
                @click="triggerBannerImageUpload"
                class="h-8 px-3 rounded-full bg-black/60 hover:bg-black/75 active:scale-95 text-white text-[11px] font-bold inline-flex items-center gap-1.5 backdrop-blur-xs transition-[transform,background-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
              >
                <Loader2 v-if="isCompressingImage" class="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <Upload v-else class="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ganti Foto</span>
              </button>
              <button
                type="button"
                aria-label="Hapus gambar banner"
                @click="clearBannerImage"
                class="h-8 w-8 rounded-full bg-black/60 hover:bg-rose-600 active:scale-95 text-white flex items-center justify-center backdrop-blur-xs transition-[transform,background-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
              >
                <Trash2 class="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <button
            v-else
            type="button"
            :disabled="isCompressingImage"
            @click="triggerBannerImageUpload"
            class="aspect-[16/7] w-full rounded-2xl border-2 border-dashed border-gray-200 bg-[#F7FAF8] hover:border-[#0F3822]/40 hover:bg-[#F3F7F4] active:scale-[0.99] flex flex-col items-center justify-center px-4 text-center space-y-1.5 transition-[transform,background-color,border-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
          >
            <div
              class="w-10 h-10 rounded-2xl bg-white border border-gray-200/80 text-[#0F3822] flex items-center justify-center shadow-2xs"
            >
              <Loader2 v-if="isCompressingImage" class="w-5 h-5 animate-spin" aria-hidden="true" />
              <ImageIcon v-else class="w-5 h-5" aria-hidden="true" />
            </div>
            <div class="space-y-0.5">
              <p class="text-xs font-bold text-gray-800">
                {{
                  isCompressingImage
                    ? 'Mengompres ke WebP...'
                    : imageLoadError
                      ? 'URL gambar gagal dimuat — ketuk untuk unggah'
                      : 'Ketuk untuk unggah gambar banner'
                }}
              </p>
              <p class="text-[11px] text-gray-500">
                Otomatis resize &amp; konversi WebP ringan (SVG tidak diizinkan)
              </p>
            </div>
          </button>

          <div class="space-y-2">
            <button
              type="button"
              @click="showImageUrlInput = !showImageUrlInput"
              class="relative after:absolute after:-inset-2 text-[11px] font-bold text-[#0F3822] hover:underline inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] rounded px-1"
            >
              <Link2 class="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {{
                  showImageUrlInput
                    ? 'Sembunyikan input link URL'
                    : 'Atau tempel link gambar (URL)'
                }}
              </span>
            </button>

            <input
              v-if="showImageUrlInput"
              id="banner-image-url"
              v-model="manualImageUrl"
              type="text"
              inputmode="url"
              placeholder="https://contoh.com/banner-promo.webp atau /banners/..."
              aria-label="URL gambar banner"
              class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822] focus:bg-white"
            />
          </div>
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
          :disabled="isSaving || isCompressingImage"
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
