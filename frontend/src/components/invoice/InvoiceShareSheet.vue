<script setup lang="ts">
import { ref } from 'vue';
import {
  Check,
  Copy,
  Download,
  Link2,
  QrCode,
  ReceiptText,
  X,
} from 'lucide-vue-next';
import {
  DrawerContent,
  DrawerDescription,
  DrawerOverlay,
  DrawerPortal,
  DrawerRoot,
  DrawerTitle,
} from 'vaul-vue';
import { formatRupiah } from '@/api/client';
import { useToastStore } from '@/stores/toast';
import QrPreviewModal from '@/components/QrPreviewModal.vue';
import ShareActionRow from '@/components/ShareActionRow.vue';

const shareOpen = defineModel<boolean>('shareOpen', { default: false });
const leavePromptOpen = defineModel<boolean>('leavePromptOpen', { default: false });

defineProps<{
  orderNumber: string;
  activeToken: string;
  totalAmount: number;
  itemCount: number;
  trackingUrl: string;
  copiedField: 'code' | 'token' | 'link' | null;
}>();

const emit = defineEmits<{
  copy: [value: string, field: 'code' | 'token' | 'link'];
  'share-whatsapp': [];
  'share-system': [];
  'print-pdf': [];
  'confirm-exit': [];
}>();

const toastStore = useToastStore();
const isQrModalOpen = ref(false);

function openQrModal() {
  shareOpen.value = false;
  isQrModalOpen.value = true;
}
</script>

<template>
  <!-- 1. BOTTOM SHEET DRAWER: BAGIKAN & SIMPAN STRUK (Transaksional / Privat) -->
  <DrawerRoot v-model:open="shareOpen">
    <DrawerPortal>
      <DrawerOverlay class="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs transition-opacity duration-300" />
      <DrawerContent
        class="fixed bottom-0 left-0 right-0 z-50 mx-auto max-w-md rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl flex flex-col max-h-[90vh] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <div class="w-10 h-1 bg-gray-300 rounded-full mx-auto mb-3 shrink-0 cursor-grab active:cursor-grabbing" aria-hidden="true" />

        <div class="flex items-start justify-between pb-3 shrink-0">
          <div>
            <DrawerTitle class="text-base font-black text-gray-900 tracking-tight">
              Bagikan &amp; Simpan Struk
            </DrawerTitle>
            <DrawerDescription class="text-xs text-gray-500 mt-0.5">
              Simpan tautan atau token lacak agar tidak hilang saat cache terhapus.
            </DrawerDescription>
          </div>
          <button
            type="button"
            @click="shareOpen = false"
            class="min-h-[44px] min-w-[44px] rounded-full bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 active:scale-95 transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            aria-label="Tutup"
          >
            <X class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div class="space-y-4">
          <!-- Ringkasan Nomor, Token, & Tombol Modal QR -->
          <div class="rounded-2xl bg-[#F0F5F2] border border-[#E2ECE5] p-3 flex items-center justify-between gap-3">
            <div class="min-w-0 space-y-0.5">
              <p class="font-mono text-xs font-black text-gray-900 truncate">
                #{{ orderNumber }}
              </p>
              <button
                v-if="activeToken"
                type="button"
                @click="emit('copy', activeToken, 'token')"
                class="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#0F3822] hover:underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              >
                <span class="truncate">Token: {{ activeToken }}</span>
                <Check v-if="copiedField === 'token'" class="h-3 w-3 shrink-0" aria-hidden="true" />
                <Copy v-else class="h-3 w-3 opacity-70 shrink-0" aria-hidden="true" />
              </button>
              <div class="flex items-center gap-2 text-[11px] tabular-nums">
                <span class="font-bold text-gray-800">{{ formatRupiah(totalAmount) }}</span>
                <span class="text-gray-500">{{ itemCount }} item</span>
              </div>
            </div>

            <button
              type="button"
              @click="openQrModal"
              class="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-gray-200/90 flex items-center justify-center text-gray-700 hover:bg-gray-50 active:scale-95 cursor-pointer shrink-0 transition-[background-color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              title="Lihat QR Lacak"
              aria-label="Lihat QR Lacak"
            >
              <QrCode class="h-4 w-4 stroke-[1.8]" aria-hidden="true" />
            </button>
          </div>

          <!-- Aksi Standar Sangray Opsi 1: WhatsApp, Salin Link, Lainnya (kondisional OS) -->
          <ShareActionRow
            :copied="copiedField === 'link'"
            @whatsapp="emit('share-whatsapp')"
            @copy="emit('copy', trackingUrl, 'link')"
            @native-share="emit('share-system')"
          />
        </div>
      </DrawerContent>
    </DrawerPortal>
  </DrawerRoot>

  <!-- 2. MODAL PREVIEW QR LACAK SERAGAM -->
  <QrPreviewModal
    v-model:open="isQrModalOpen"
    :title="`#${orderNumber}`"
    :subtitle="formatRupiah(totalAmount)"
    :meta="`${itemCount} item`"
    :qr-value="trackingUrl"
    caption="Scan QR ini untuk langsung membuka halaman lacak pesanan."
    download-label="Unduh QR"
    :download-filename="`QR-Lacak-${orderNumber}`"
    @downloaded="(msg) => toastStore.success(msg)"
  />

  <!-- 3. EXIT-INTENT BOTTOM SHEET: PENGINGAT SIMPAN STRUK (Khusus Pesanan Aktif) -->
  <DrawerRoot v-model:open="leavePromptOpen">
    <DrawerPortal>
      <DrawerOverlay class="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs transition-opacity duration-300" />
      <DrawerContent
        class="fixed bottom-0 left-0 right-0 z-50 mx-auto max-w-md rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl flex flex-col max-h-[85vh] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <div class="w-10 h-1 bg-gray-300 rounded-full mx-auto mb-4 shrink-0 cursor-grab active:cursor-grabbing" aria-hidden="true" />

        <div class="text-center space-y-3 pb-4">
          <div class="h-12 w-12 rounded-2xl bg-[#FFE7D9] text-[#C75A1F] flex items-center justify-center mx-auto">
            <ReceiptText class="h-6 w-6 stroke-[2]" aria-hidden="true" />
          </div>
          <div class="space-y-1">
            <DrawerTitle class="text-base font-black text-gray-900 tracking-tight [text-wrap:balance]">
              Simpan Bukti Pesananmu?
            </DrawerTitle>
            <DrawerDescription class="text-xs text-gray-500 leading-relaxed max-w-xs mx-auto">
              Sangray tidak memakai akun login. Jika data browser terhapus, kamu tetap butuh struk atau tautan lacak ini.
            </DrawerDescription>
          </div>
        </div>

        <div class="space-y-2.5">
          <button
            type="button"
            @click="emit('print-pdf')"
            class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-bold inline-flex items-center justify-center gap-2 hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
          >
            <Download class="h-4 w-4 stroke-[2.2]" aria-hidden="true" />
            <span>Unduh PDF Struk</span>
          </button>

          <button
            type="button"
            @click="emit('copy', trackingUrl, 'link'); leavePromptOpen = false"
            class="w-full h-11 rounded-full bg-white border border-gray-200/90 text-gray-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-gray-50 active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
          >
            <Link2 class="h-3.5 w-3.5 stroke-[2.2]" aria-hidden="true" />
            <span>Salin Link Lacak</span>
          </button>

          <button
            type="button"
            @click="emit('confirm-exit')"
            class="w-full min-h-[44px] py-2.5 text-xs font-bold text-gray-500 hover:text-gray-800 transition-colors cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            Keluar Tanpa Menyimpan
          </button>
        </div>
      </DrawerContent>
    </DrawerPortal>
  </DrawerRoot>
</template>
