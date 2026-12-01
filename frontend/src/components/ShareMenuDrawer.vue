<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import {
  DrawerContent,
  DrawerDescription,
  DrawerOverlay,
  DrawerPortal,
  DrawerRoot,
  DrawerTitle,
} from 'vaul-vue';
import {
  Coffee,
  QrCode,
  X,
} from 'lucide-vue-next';
import { useToastStore } from '@/stores/toast';
import QrPreviewModal from '@/components/QrPreviewModal.vue';
import ShareActionRow from '@/components/ShareActionRow.vue';

export interface ShareProductData {
  name: string;
  price: number;
  originalPrice?: number;
  image: string;
  slug: string;
  isBestSeller?: boolean;
}

const props = defineProps<{
  open: boolean;
  product: ShareProductData;
}>();

const emit = defineEmits<{
  (e: 'update:open', val: boolean): void;
}>();

const route = useRoute();
const toastStore = useToastStore();

const shareUrl = computed(() => {
  if (typeof window !== 'undefined') {
    return `${window.location.origin}/menu/${props.product.slug}`;
  }
  return `https://sangray.id/menu/${props.product.slug}`;
});

const isCopied = ref(false);
const isQrModalOpen = ref(false);
let copyTimer: number | null = null;

function openQrModal() {
  emit('update:open', false);
  isQrModalOpen.value = true;
}

async function handleCopyLink(customMessage?: string | Event) {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(shareUrl.value);
    }
  } catch {
    // Fallback silent
  }
  isCopied.value = true;
  const label = typeof customMessage === 'string' ? customMessage : 'Tautan menu tersalin';
  toastStore.copied(label);
  if (copyTimer !== null) window.clearTimeout(copyTimer);
  copyTimer = window.setTimeout(() => {
    copyTimer = null;
    isCopied.value = false;
  }, 2200);
}

function shareWhatsApp() {
  const text = encodeURIComponent(
    `Yuk ngopi bareng di Sangray Soreang! Cobain ${props.product.name} (Rp ${props.product.price.toLocaleString('id-ID')}):\n${shareUrl.value}`,
  );
  window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
}

async function handleShareSystem() {
  const text = `Cobain ${props.product.name} di Sangray Kopi & Culture`;
  if (navigator.share) {
    try {
      await navigator.share({
        title: `${props.product.name} — Sangray Kopi & Culture`,
        text,
        url: shareUrl.value,
      });
      return;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      // Fallback salin tautan jika share sheet gagal
    }
  }
  await handleCopyLink();
}

watch(
  () => route.fullPath,
  () => {
    isQrModalOpen.value = false;
    if (props.open) {
      emit('update:open', false);
    }
  },
);

onUnmounted(() => {
  if (copyTimer !== null) {
    window.clearTimeout(copyTimer);
    copyTimer = null;
  }
});
</script>

<template>
  <DrawerRoot :open="props.open" @update:open="emit('update:open', $event)">
    <DrawerPortal>
      <DrawerOverlay class="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs transition-opacity duration-300" />

      <DrawerContent
        class="fixed bottom-0 left-0 right-0 z-50 mx-auto max-w-md rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl flex flex-col max-h-[90vh] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <div class="w-10 h-1 bg-gray-300 rounded-full mx-auto mb-3 shrink-0 cursor-grab active:cursor-grabbing" aria-hidden="true" />

        <div class="flex items-start justify-between pb-3 shrink-0">
          <div>
            <DrawerTitle class="text-base font-black text-gray-900 tracking-tight">
              Bagikan Menu
            </DrawerTitle>
            <DrawerDescription class="text-xs text-gray-500 mt-0.5">
              Ajak teman atau rekan ngopi bareng di Sangray
            </DrawerDescription>
          </div>
          <button
            type="button"
            @click="emit('update:open', false)"
            class="min-h-[44px] min-w-[44px] rounded-full bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 active:scale-95 transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            aria-label="Tutup Dialog Bagikan"
          >
            <X class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div class="space-y-4">
          <!-- 1. Kartu Preview Produk + 1 Tombol Modal QR -->
          <div class="bg-[#F0F5F2] border border-[#E2ECE5] rounded-2xl p-3 flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <img
                v-if="product.image"
                :src="product.image"
                :alt="product.name"
                width="48"
                height="48"
                class="w-12 h-12 rounded-xl object-cover shrink-0 border border-white/60 shadow-2xs"
              />
              <div
                v-else
                class="w-12 h-12 rounded-xl bg-[#E5ECE7] text-[#0F3822]/50 flex items-center justify-center shrink-0"
              >
                <Coffee class="h-5 w-5" aria-hidden="true" />
              </div>
              <div class="min-w-0">
                <span
                  v-if="product.isBestSeller"
                  class="inline-block text-[9px] font-bold text-[#0F3822] bg-[#E5ECE7] px-1.5 py-0.5 rounded-md mb-0.5"
                >
                  BEST SELLER
                </span>
                <h4 class="text-xs font-black text-gray-900 truncate tracking-tight">
                  {{ product.name }}
                </h4>
                <div class="flex items-center gap-1.5 mt-0.5">
                  <span class="text-xs font-black text-gray-900 tabular-nums">
                    Rp {{ product.price.toLocaleString('id-ID') }}
                  </span>
                  <span
                    v-if="product.originalPrice && product.originalPrice > product.price"
                    class="text-[10px] text-gray-400 line-through tabular-nums"
                  >
                    Rp {{ product.originalPrice.toLocaleString('id-ID') }}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              @click="openQrModal"
              class="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-gray-200/90 flex items-center justify-center text-gray-700 hover:bg-gray-50 active:scale-95 transition-[background-color,transform] duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              title="Lihat QR Code"
              aria-label="Lihat QR Code Produk"
            >
              <QrCode class="h-4 w-4 stroke-[1.8]" aria-hidden="true" />
            </button>
          </div>

          <!-- 2. Aksi Standar Sangray Opsi 1: WhatsApp, Salin Link, Lainnya (kondisional OS) -->
          <ShareActionRow
            :copied="isCopied"
            @whatsapp="shareWhatsApp"
            @copy="handleCopyLink()"
            @native-share="handleShareSystem"
          />
        </div>
      </DrawerContent>
    </DrawerPortal>
  </DrawerRoot>

  <!-- Modal Preview QR Menu Seragam -->
  <QrPreviewModal
    v-model:open="isQrModalOpen"
    :title="product.name"
    :subtitle="`Rp ${product.price.toLocaleString('id-ID')}`"
    :qr-value="shareUrl"
    caption="Scan QR untuk membuka halaman menu ini."
    download-label="Unduh QR"
    :download-filename="`QR-Menu-${product.slug}`"
    @downloaded="(msg) => toastStore.success(msg)"
  />
</template>
