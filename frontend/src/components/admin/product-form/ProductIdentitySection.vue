<script setup lang="ts">
import { ref, watch } from 'vue';
import {
  Check,
  ChevronDown,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-vue-next';
import { useToastStore } from '@/stores/toast';
import { compressImageToWebpDataUrl, isAllowedRasterImageFile } from '@/utils/imageWebp';
import { NUTRITION_PRESETS } from './productFormHelpers';

const props = defineProps<{
  name: string;
  slug: string;
  isSlugManual: boolean;
  selectedCategoryName: string | null;
  badge: string;
  tag: string;
  nutritionNote: string;
  description: string;
  imagePath: string;
}>();

const emit = defineEmits<{
  (e: 'update:name', value: string): void;
  (e: 'update:slug', value: string): void;
  (e: 'update:nutritionNote', value: string): void;
  (e: 'update:description', value: string): void;
  (e: 'update:imagePath', value: string): void;
  (e: 'toggle-slug-lock'): void;
  (e: 'open-category'): void;
  (e: 'open-badge'): void;
  (e: 'open-tag'): void;
}>();

const toastStore = useToastStore();

const imageLoadError = ref(false);
const isCompressingImage = ref(false);
const compressedSizeKb = ref<number | null>(null);
const showImageUrlInput = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);
const isNutritionPresetsOpen = ref(false);

watch(
  () => props.imagePath,
  (nextVal) => {
    imageLoadError.value = false;
    if (!nextVal || !nextVal.startsWith('data:image/')) {
      compressedSizeKb.value = null;
    }
  },
);

function triggerImageUpload() {
  if (isCompressingImage.value) return;
  fileInputRef.value?.click();
}

function clearImage() {
  emit('update:imagePath', '');
  compressedSizeKb.value = null;
  imageLoadError.value = false;
}

async function handleImageFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  if (!isAllowedRasterImageFile(file)) {
    toastStore.error('Format file tidak didukung. Gunakan gambar JPG, PNG, atau WEBP (bukan SVG).');
    input.value = '';
    return;
  }

  const maxBytes = 10 * 1024 * 1024;
  if (file.size > maxBytes) {
    toastStore.error('Ukuran file asli maksimal 10 MB');
    input.value = '';
    return;
  }

  isCompressingImage.value = true;
  try {
    const result = await compressImageToWebpDataUrl(file, {
      maxWidth: 1000,
      quality: 0.82,
      maxSizeKb: 450,
    });
    emit('update:imagePath', result.dataUrl);
    compressedSizeKb.value = result.sizeKb;
    imageLoadError.value = false;
    showImageUrlInput.value = false;
    toastStore.success(`Foto dikonversi ke WebP (${result.sizeKb} KB)`);
  } catch (err) {
    toastStore.error(err instanceof Error ? err.message : 'Gagal memproses gambar');
  } finally {
    isCompressingImage.value = false;
    input.value = '';
  }
}
</script>

<template>
  <section
    aria-labelledby="card-identity-title"
    class="rounded-3xl bg-white border border-gray-200/70 p-4 shadow-sm space-y-4"
  >
    <div class="flex items-center justify-between">
      <h2 id="card-identity-title" class="text-sm font-black text-gray-900">Foto &amp; Identitas Menu</h2>
      <span class="text-[11px] font-semibold text-gray-400">Wajib *</span>
    </div>

    <!-- Media Uploader WebP (Di Dalam Bingkai) -->
    <div class="space-y-2.5">
      <input
        ref="fileInputRef"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        class="hidden"
        @change="handleImageFileChange"
      />

      <!-- Kondisi Ada Foto Valid -->
      <div
        v-if="imagePath && !imageLoadError"
        class="aspect-[16/11] w-full rounded-2xl bg-[#F7FAF8] border border-gray-200/70 overflow-hidden relative"
      >
        <img
          :src="imagePath"
          :alt="name || 'Preview foto menu'"
          width="640"
          height="440"
          class="w-full h-full object-cover"
          @error="imageLoadError = true"
        />

        <!-- Overlay 2 Tombol Kecil di Sudut Bingkai -->
        <div class="absolute top-2.5 right-2.5 flex items-center gap-1.5">
          <button
            type="button"
            @click="triggerImageUpload"
            :disabled="isCompressingImage"
            class="h-8 px-3 rounded-full bg-black/60 hover:bg-black/75 active:scale-95 text-white text-[11px] font-bold inline-flex items-center gap-1.5 backdrop-blur-xs transition-[transform,background-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <Loader2 v-if="isCompressingImage" class="w-3.5 h-3.5 animate-spin" />
            <Upload v-else class="w-3.5 h-3.5" />
            <span>Ganti Foto</span>
          </button>
          <button
            type="button"
            aria-label="Hapus foto produk"
            @click="clearImage"
            class="h-8 w-8 rounded-full bg-black/60 hover:bg-rose-600 active:scale-95 text-white flex items-center justify-center backdrop-blur-xs transition-[transform,background-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <Trash2 class="w-3.5 h-3.5" />
          </button>
        </div>

        <div
          v-if="compressedSizeKb !== null"
          class="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-full bg-black/60 text-white text-[10px] font-bold tabular-nums backdrop-blur-xs"
        >
          WebP • {{ compressedSizeKb }} KB
        </div>
      </div>

      <!-- Kondisi Kosong / Error: Tap-to-Upload -->
      <button
        v-else
        type="button"
        @click="triggerImageUpload"
        :disabled="isCompressingImage"
        class="aspect-[16/11] w-full rounded-2xl border-2 border-dashed border-gray-200 bg-[#F7FAF8] hover:border-[#0F3822]/40 hover:bg-[#F3F7F4] active:scale-[0.99] flex flex-col items-center justify-center px-4 text-center space-y-2 transition-[transform,background-color,border-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
      >
        <div class="w-11 h-11 rounded-2xl bg-white border border-gray-200/80 text-[#0F3822] flex items-center justify-center shadow-2xs">
          <Loader2 v-if="isCompressingImage" class="w-5 h-5 animate-spin" />
          <ImageIcon v-else class="w-5 h-5" />
        </div>
        <div class="space-y-0.5">
          <p class="text-xs font-bold text-gray-800">
            {{
              isCompressingImage
                ? 'Mengompres ke WebP...'
                : imageLoadError
                  ? 'URL gambar gagal dimuat — ketuk untuk unggah'
                  : 'Ketuk untuk unggah foto menu'
            }}
          </p>
          <p class="text-[11px] text-gray-500">
            Otomatis resize &amp; konversi WebP ringan
          </p>
        </div>
      </button>

      <!-- Toggle Link URL Opsional -->
      <div class="space-y-2">
        <button
          type="button"
          @click="showImageUrlInput = !showImageUrlInput"
          class="text-[11px] font-bold text-[#0F3822] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Link2 class="w-3.5 h-3.5" />
          <span>{{ showImageUrlInput ? 'Sembunyikan input link URL' : 'Atau tempel link gambar (URL)' }}</span>
        </button>

        <input
          v-if="showImageUrlInput"
          id="product-image-url"
          :value="imagePath"
          @input="emit('update:imagePath', ($event.target as HTMLInputElement).value)"
          type="url"
          placeholder="https://contoh.com/foto-menu.webp"
          aria-label="URL foto produk"
          class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
        />
      </div>
    </div>

    <!-- Nama Menu -->
    <div class="space-y-1.5">
      <label for="product-name" class="text-xs font-bold text-gray-700 block">
        Nama Menu <span class="text-rose-500">*</span>
      </label>
      <input
        id="product-name"
        :value="name"
        @input="emit('update:name', ($event.target as HTMLInputElement).value)"
        type="text"
        maxlength="150"
        required
        placeholder="Contoh: Kopi Susu Aren Sangray"
        class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-semibold text-gray-900 placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
      />
    </div>

    <!-- Slug URL -->
    <div class="space-y-1.5">
      <div class="flex items-center justify-between gap-2">
        <label for="product-slug" class="text-xs font-bold text-gray-700 block">
          Slug URL
        </label>
        <button
          type="button"
          @click="emit('toggle-slug-lock')"
          class="text-[11px] font-bold text-[#0F3822] hover:underline inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40 rounded"
        >
          <component :is="isSlugManual ? Unlock : Lock" class="w-3 h-3" />
          <span>{{ isSlugManual ? 'Kunci ke Auto' : 'Ubah Manual' }}</span>
        </button>
      </div>
      <input
        id="product-slug"
        :value="slug"
        @input="emit('update:slug', ($event.target as HTMLInputElement).value)"
        type="text"
        maxlength="180"
        :readonly="!isSlugManual"
        placeholder="kopi-susu-aren-sangray"
        class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 text-xs font-semibold font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        :class="
          isSlugManual
            ? 'bg-white text-gray-900 focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15'
            : 'bg-[#F7FAF8] text-gray-500 cursor-not-allowed'
        "
      />
      <p class="text-[11px] text-gray-500">
        Otomatis mengikuti nama menu kecuali diubah manual.
      </p>
    </div>

    <!-- Kategori -->
    <div class="space-y-1.5">
      <label for="product-category" class="text-xs font-bold text-gray-700 block">
        Kategori
      </label>
      <button
        id="product-category"
        type="button"
        @click="emit('open-category')"
        class="w-full h-11 rounded-2xl bg-[#F7FAF8] border border-gray-200 px-3.5 flex items-center justify-between text-xs font-semibold transition-colors duration-150 cursor-pointer hover:bg-gray-50 focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
        :class="selectedCategoryName ? 'text-gray-900' : 'text-gray-600'"
      >
        <span class="truncate">{{ selectedCategoryName || 'Tanpa Kategori' }}</span>
        <ChevronDown class="w-4 h-4 text-gray-400 shrink-0" />
      </button>
    </div>

    <!-- Badge Sorotan -->
    <div class="space-y-1.5">
      <label for="meta-badge" class="text-xs font-bold text-gray-700 block">
        Badge Sorotan <span class="text-gray-400 font-normal">(Opsional)</span>
      </label>
      <button
        id="meta-badge"
        type="button"
        @click="emit('open-badge')"
        class="w-full h-11 rounded-2xl bg-[#F7FAF8] border border-gray-200 px-3.5 flex items-center justify-between text-xs font-semibold transition-colors duration-150 cursor-pointer hover:bg-gray-50 focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
        :class="badge ? 'text-gray-900' : 'text-gray-400 font-normal'"
      >
        <span class="truncate">{{ badge || 'Pilih badge sorotan (mis. BARISTA PICK)' }}</span>
        <ChevronDown class="w-4 h-4 text-gray-400 shrink-0" />
      </button>
    </div>

    <!-- Tag Singkat -->
    <div class="space-y-1.5">
      <label for="meta-tag" class="text-xs font-bold text-gray-700 block">
        Tag Singkat <span class="text-gray-400 font-normal">(Opsional)</span>
      </label>
      <button
        id="meta-tag"
        type="button"
        @click="emit('open-tag')"
        class="w-full h-11 rounded-2xl bg-[#F7FAF8] border border-gray-200 px-3.5 flex items-center justify-between text-xs font-semibold transition-colors duration-150 cursor-pointer hover:bg-gray-50 focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
        :class="tag ? 'text-gray-900' : 'text-gray-400 font-normal'"
      >
        <span class="truncate">{{ tag || 'Pilih tag singkat (mis. Dingin / Hangat)' }}</span>
        <ChevronDown class="w-4 h-4 text-gray-400 shrink-0" />
      </button>
    </div>

    <!-- Nutrisi / Komposisi Bahan -->
    <div class="space-y-1.5">
      <label for="meta-nutrition" class="text-xs font-bold text-gray-700 block">
        Nutrisi / Komposisi Bahan <span class="text-gray-400 font-normal">(Opsional)</span>
      </label>
      <input
        id="meta-nutrition"
        :value="nutritionNote"
        @input="emit('update:nutritionNote', ($event.target as HTMLInputElement).value)"
        type="text"
        maxlength="1000"
        placeholder="185 kkal • 100% Gula Aren Murni"
        class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
      />
      <div>
        <button
          type="button"
          :aria-expanded="isNutritionPresetsOpen"
          @click="isNutritionPresetsOpen = !isNutritionPresetsOpen"
          class="text-[11px] font-bold text-[#0F3822] hover:underline inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40 rounded"
        >
          <span>{{ isNutritionPresetsOpen ? 'Tutup contoh' : 'Pilih contoh isian nutrisi' }}</span>
          <ChevronDown
            class="w-3.5 h-3.5 transition-transform duration-200 ease-out"
            :class="isNutritionPresetsOpen ? 'rotate-180' : 'rotate-0'"
          />
        </button>

        <div
          class="grid transition-[grid-template-rows,opacity] duration-200 ease-out"
          :class="isNutritionPresetsOpen ? 'grid-rows-[1fr] opacity-100 mt-2' : 'grid-rows-[0fr] opacity-0 pointer-events-none'"
        >
          <div class="overflow-hidden">
            <div class="rounded-2xl bg-[#F7FAF8] border border-gray-200/75 p-3">
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="preset in NUTRITION_PRESETS"
                  :key="preset"
                  type="button"
                  :tabindex="isNutritionPresetsOpen ? 0 : -1"
                  @click="emit('update:nutritionNote', preset)"
                  class="h-8 px-3 rounded-full text-[11px] font-semibold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
                  :class="
                    nutritionNote === preset
                      ? 'bg-[#0F3822] text-white shadow-xs inline-flex items-center gap-1.5'
                      : 'bg-[#E5ECE7] text-gray-800 hover:bg-[#DCE4DE]'
                  "
                >
                  <Check v-if="nutritionNote === preset" class="h-3 w-3 shrink-0" />
                  <span>{{ preset }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Deskripsi -->
    <div class="space-y-1.5">
      <label for="product-description" class="text-xs font-bold text-gray-700 block">
        Deskripsi Menu
      </label>
      <textarea
        id="product-description"
        :value="description"
        @input="emit('update:description', ($event.target as HTMLTextAreaElement).value)"
        rows="4"
        maxlength="2000"
        placeholder="Ceritakan cita rasa, biji kopi, atau bahan utama menu ini..."
        class="w-full p-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-normal leading-relaxed focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
      />
    </div>
  </section>
</template>
