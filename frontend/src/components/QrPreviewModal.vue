<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import QRCode from 'qrcode';
import { Download, Loader2, X } from 'lucide-vue-next';

const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{
  title: string;
  subtitle?: string;
  meta?: string;
  caption?: string;
  imageUrl?: string | null;
  qrValue?: string | null;
  alt?: string;
  downloadLabel?: string;
  downloadFilename?: string;
}>();

const emit = defineEmits<{
  downloaded: [message: string];
}>();

const generatedDataUrl = ref('');
const qrError = ref<string | null>(null);

const cleanExternalImageUrl = computed(() => {
  const raw = typeof props.imageUrl === 'string' ? props.imageUrl.trim() : '';
  return raw.length > 0 ? raw : null;
});

const resolvedImageUrl = computed(
  () => cleanExternalImageUrl.value || generatedDataUrl.value || null,
);

async function generateQrDataUrl() {
  const value = typeof props.qrValue === 'string' ? props.qrValue.trim() : '';
  if (!value || cleanExternalImageUrl.value) {
    generatedDataUrl.value = '';
    return;
  }
  qrError.value = null;
  try {
    generatedDataUrl.value = await QRCode.toDataURL(value, {
      width: 280,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0F3822',
        light: '#FFFFFF',
      },
    });
  } catch {
    generatedDataUrl.value = '';
    qrError.value = 'Gagal membuat QR Code di perangkat ini.';
  }
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) {
    e.stopPropagation();
    open.value = false;
  }
}

watch(
  [open, () => props.qrValue, cleanExternalImageUrl],
  ([isOpen, , extUrl]) => {
    if (typeof window !== 'undefined') {
      if (isOpen) {
        window.addEventListener('keydown', handleKeydown);
      } else {
        window.removeEventListener('keydown', handleKeydown);
      }
    }
    if (isOpen && !extUrl) {
      void generateQrDataUrl();
    }
  },
);

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleKeydown);
  }
});

function handleDownload() {
  const url = resolvedImageUrl.value;
  if (!url) return;

  const baseName =
    (props.downloadFilename || 'QR-Sangray')
      .replace(/\.(png|jpe?g|webp|svg)$/i, '')
      .trim() || 'QR-Sangray';

  const a = document.createElement('a');
  a.href = url;

  const dataMatch = url.match(/^data:image\/(svg\+xml|webp|jpeg|jpg|png)/i);
  if (dataMatch) {
    const rawExt = dataMatch[1].toLowerCase();
    const ext = rawExt === 'svg+xml' ? 'svg' : rawExt === 'jpeg' ? 'jpg' : rawExt;
    a.download = `${baseName}.${ext}`;
    a.click();
    emit('downloaded', 'QR berhasil diunduh');
    return;
  }

  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.click();
  emit('downloaded', 'QR dibuka di tab baru untuk disimpan');
}
</script>

<template>
  <Teleport to="body">
    <Transition name="v2-modal">
      <div
        v-if="open"
        role="dialog"
        aria-modal="true"
        :aria-label="`Preview QR ${title}`"
        class="fixed inset-0 z-[60] pointer-events-auto bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
        @click.self="open = false"
      >
        <div class="v2-modal-panel w-full max-w-sm rounded-3xl bg-white p-5 shadow-xl space-y-4 text-center">
          <div class="flex items-center justify-between gap-2.5">
            <div class="flex items-center gap-2.5 min-w-0 text-left">
              <slot name="leading" />
              <div class="min-w-0 space-y-0.5">
                <p class="text-xs font-black text-gray-900 truncate">
                  {{ title }}
                </p>
                <div
                  v-if="subtitle || meta"
                  class="flex items-center gap-2 text-[11px] tabular-nums"
                >
                  <span v-if="subtitle" class="font-bold text-[#0F3822] shrink-0">
                    {{ subtitle }}
                  </span>
                  <span v-if="meta" class="font-medium text-gray-500 truncate">
                    {{ meta }}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              aria-label="Tutup preview QR"
              @click="open = false"
              class="h-11 w-11 rounded-full bg-gray-100 text-gray-700 flex items-center justify-center hover:bg-gray-200 active:scale-95 transition-[background-color,transform] duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            >
              <X class="h-4 w-4 stroke-[2.2]" aria-hidden="true" />
            </button>
          </div>

          <div class="bg-white p-3 rounded-2xl border border-gray-200 flex items-center justify-center">
            <img
              v-if="resolvedImageUrl"
              :src="resolvedImageUrl"
              :alt="alt || `Kode QR ${title}`"
              width="288"
              height="288"
              class="w-64 h-64 sm:w-72 sm:h-72 object-contain block rounded-xl"
            />
            <p v-else-if="qrError" class="text-xs font-semibold text-rose-600 px-3 py-10">
              {{ qrError }}
            </p>
            <div v-else class="w-64 h-64 flex items-center justify-center">
              <Loader2 class="h-6 w-6 animate-spin text-[#0F3822]" aria-hidden="true" />
            </div>
          </div>

          <p v-if="caption" class="text-[11px] text-gray-500 leading-relaxed">
            {{ caption }}
          </p>

          <button
            v-if="downloadLabel && resolvedImageUrl"
            type="button"
            @click="handleDownload"
            class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
          >
            <Download class="h-3.5 w-3.5 stroke-[2.2]" aria-hidden="true" />
            <span>{{ downloadLabel }}</span>
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
