<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  AlertCircle,
  ChevronDown,
  Download,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Upload,
  ZoomIn,
} from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import PaymentMethodLogo from '@/components/payment/PaymentMethodLogo.vue';
import QrPreviewModal from '@/components/QrPreviewModal.vue';
import {
  compressImageToWebpDataUrl,
  isAllowedRasterImageFile,
} from '@/utils/imageWebp';

const props = defineProps<{
  orderNumber: string;
  totalAmount: number | string;
  methodName?: string;
  methodDescription?: string | null;
  logoUrl?: string | null;
  qrisImageUrl?: string | null;
  merchantName?: string;
  instruction?: string;
  requiresProof?: boolean;
  canReupload?: boolean;
  proofPreviewUrl?: string | null;
  proofFileName?: string;
  uploadError?: string | null;
}>();

const emit = defineEmits<{
  (e: 'downloaded', message: string): void;
  (e: 'file-selected', payload: { previewUrl: string | null; fileName: string }): void;
  (e: 'upload-error', message: string | null): void;
}>();

const isGuideOpen = ref(false);
const isZoomOpen = ref(false);
const compressing = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);

const normalizedQrisImageUrl = computed(() => {
  const raw = typeof props.qrisImageUrl === 'string' ? props.qrisImageUrl.trim() : '';
  if (!raw) return null;
  if (/placehold\.co/i.test(raw)) return null;
  return raw;
});

const hasConfiguredQris = computed(() => Boolean(normalizedQrisImageUrl.value));

function handleDownloadQris() {
  const customQrisUrl = normalizedQrisImageUrl.value;
  if (!customQrisUrl) return;
  const orderNum = props.orderNumber || 'SANGRAY';
  const a = document.createElement('a');
  a.href = customQrisUrl;

  const dataMatch = customQrisUrl.match(/^data:image\/(webp|jpeg|jpg|png)/i);
  if (dataMatch) {
    const rawExt = dataMatch[1].toLowerCase();
    const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
    a.download = `QRIS-Sangray-${orderNum}.${ext}`;
    a.click();
    emit('downloaded', 'QRIS berhasil diunduh');
    return;
  }

  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.click();
  emit('downloaded', 'QRIS dibuka di tab baru untuk disimpan');
}

function triggerFilePicker() {
  if (compressing.value) return;
  fileInputRef.value?.click();
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  emit('upload-error', null);
  if (!file) return;

  if (!isAllowedRasterImageFile(file)) {
    emit(
      'upload-error',
      'Format file tidak didukung. Pilih gambar JPG, PNG, atau WEBP (file SVG tidak diizinkan).',
    );
    input.value = '';
    return;
  }

  if (file.size > 10 * 1024 * 1024) {
    emit('upload-error', 'Ukuran file mentah terlalu besar (maksimal 10 MB sebelum kompresi).');
    input.value = '';
    return;
  }

  compressing.value = true;
  try {
    const result = await compressImageToWebpDataUrl(file, {
      maxWidth: 1280,
      maxHeight: 1280,
      quality: 0.82,
      maxSizeKb: 450,
    });
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'bukti-qris';
    const ext = result.mimeType === 'image/jpeg' ? 'jpg' : 'webp';
    emit('file-selected', {
      previewUrl: result.dataUrl,
      fileName: `${baseName}.${ext} (${result.sizeKb} KB)`,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'Gagal memproses gambar bukti pembayaran. Coba pilih gambar lain.';
    emit('upload-error', message);
  } finally {
    compressing.value = false;
    input.value = '';
  }
}
</script>

<template>
  <section class="rounded-3xl bg-white border border-gray-200/80 p-4 shadow-2xs space-y-4">
    <div class="flex items-center gap-2.5">
      <PaymentMethodLogo
        :logo-url="logoUrl"
        archetype="qr_image"
        :alt="methodName?.trim() || 'QRIS'"
        size="md"
      />
      <div class="min-w-0">
        <h2 class="text-sm font-black text-gray-900">
          {{ methodName?.trim() || 'QRIS' }}
        </h2>
        <p v-if="methodDescription?.trim()" class="text-[11px] text-gray-500">
          {{ methodDescription }}
        </p>
      </div>
    </div>

    <!-- QRIS Frame -->
    <div
      v-if="hasConfiguredQris && normalizedQrisImageUrl"
      class="rounded-2xl bg-[#F7FAF8] border border-gray-200/80 p-4 flex flex-col items-center text-center space-y-3"
    >
      <button
        type="button"
        @click="isZoomOpen = true"
        aria-label="Perbesar kode QRIS untuk dipindai"
        class="group relative bg-white p-3.5 rounded-2xl border border-gray-200 shadow-2xs hover:border-[#0F3822]/40 active:scale-[0.98] transition-[border-color,transform] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <img
          :src="normalizedQrisImageUrl"
          :alt="`Kode QRIS Sangray untuk pesanan #${orderNumber}`"
          width="192"
          height="192"
          class="w-48 h-48 object-contain block rounded-lg"
        />
        <span
          class="mt-2 inline-flex items-center justify-center gap-1 text-[11px] font-semibold text-[#0F3822]/80 group-hover:text-[#0F3822]"
        >
          <ZoomIn class="h-3.5 w-3.5" />
          <span>Ketuk QR untuk perbesar</span>
        </span>
      </button>

      <div class="space-y-0.5">
        <p class="text-xs font-extrabold text-gray-900">
          {{ merchantName || 'Sangray Kopi & Culture' }}
        </p>
      </div>

      <button
        type="button"
        @click="handleDownloadQris"
        class="h-10 px-4 rounded-full bg-white border border-[#0F3822]/25 text-[#0F3822] text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#F3F7F4] active:scale-[0.98] transition-[background-color,transform] cursor-pointer"
      >
        <Download class="h-3.5 w-3.5 stroke-[2.2]" />
        <span>Unduh QRIS</span>
      </button>
    </div>

    <!-- State Kosong Jujur: QRIS Belum Dikonfigurasi -->
    <div
      v-else
      role="status"
      class="rounded-2xl bg-amber-50/90 border border-amber-200/80 p-4 flex flex-col items-center text-center space-y-2.5"
    >
      <div class="h-10 w-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center">
        <AlertCircle class="h-5 w-5 stroke-[2.2]" />
      </div>
      <div class="space-y-1">
        <p class="text-xs font-extrabold text-amber-950">QRIS Belum Tersedia</p>
        <p class="text-[11px] text-amber-900 leading-relaxed max-w-xs">
          QRIS belum dikonfigurasi oleh toko, silakan gunakan Transfer Bank atau hubungi kasir.
        </p>
      </div>
    </div>

    <!-- Catatan / Instruksi Admin -->
    <div
      v-if="hasConfiguredQris && instruction"
      class="rounded-2xl bg-[#F7FAF8] border border-[#E2ECE5] px-3.5 py-2.5 text-xs text-gray-700 leading-relaxed"
    >
      {{ instruction }}
    </div>

    <!-- Akordion Petunjuk QRIS -->
    <div v-if="hasConfiguredQris" class="rounded-2xl border border-gray-200/80 overflow-hidden">
      <button
        type="button"
        @click="isGuideOpen = !isGuideOpen"
        :aria-expanded="isGuideOpen"
        class="w-full px-3.5 py-3 bg-[#F7FAF8] flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[#EFF5F1] transition-colors"
      >
        <span class="text-xs font-bold text-gray-900">Petunjuk Pembayaran QRIS</span>
        <ChevronDown
          class="h-4 w-4 text-gray-500 transition-transform duration-200"
          :class="isGuideOpen ? 'rotate-180' : ''"
        />
      </button>
      <div v-if="isGuideOpen" class="px-3.5 py-3 bg-white border-t border-gray-100">
        <ol class="list-decimal list-inside space-y-1.5 text-xs text-gray-600 leading-relaxed">
          <li>Buka aplikasi e-wallet (GoPay, OVO, Dana, ShopeePay) atau Mobile Banking Anda.</li>
          <li>Pilih menu <strong class="text-gray-900">Scan / Bayar QRIS</strong>, atau unggah gambar hasil tombol <strong class="text-gray-900">Unduh QRIS</strong>.</li>
          <li>Pastikan nama merchant tertera <strong class="text-gray-900">{{ merchantName || 'Sangray Kopi & Culture' }}</strong> dan nominal sesuai tagihan.</li>
          <li>
            Selesaikan pembayaran, lalu {{ requiresProof ? 'unggah bukti & tekan tombol' : 'tekan tombol' }}
            <strong class="text-gray-900">{{ requiresProof ? 'Kirim Bukti Pembayaran' : 'Saya Sudah Bayar' }}</strong> di bawah.
          </li>
        </ol>
      </div>
    </div>

    <!-- Upload Bukti QRIS (Wajib atau Opsional sesuai pengaturan Admin) -->
    <div
      v-if="hasConfiguredQris"
      class="rounded-2xl bg-[#F7FAF8] border border-gray-200/80 p-3.5 space-y-3"
    >
      <div
        v-if="canReupload"
        class="rounded-xl bg-amber-50 border border-amber-200/80 p-2.5 flex items-start gap-2 text-amber-950"
      >
        <ShieldCheck class="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
        <p class="text-[11px] font-medium leading-relaxed">
          Pesanan <strong class="font-bold">#{{ orderNumber }}</strong> sedang menunggu verifikasi kasir. Anda dapat {{ proofPreviewUrl ? 'mengunggah ulang' : 'melampirkan' }} bukti pembayaran di bawah ini.
        </p>
      </div>

      <div class="flex items-start justify-between gap-2">
        <div>
          <h3 class="text-xs font-black text-gray-900">
            {{ requiresProof ? 'Upload Bukti Pembayaran' : 'Upload Bukti Pembayaran (Opsional)' }}
          </h3>
          <p class="text-[11px] text-gray-500 mt-0.5 leading-relaxed">
            {{
              requiresProof
                ? 'Wajib unggah screenshot bukti bayar QRIS'
                : 'Tidak wajib — notifikasi QRIS masuk langsung ke kasir (dicek ±5 menit). Kamu boleh lampirkan tangkapan layar di sini untuk mempercepat verifikasi.'
            }}
          </p>
        </div>
        <span
          class="px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0"
          :class="
            requiresProof
              ? 'bg-rose-50 border-rose-200 text-rose-700'
              : 'bg-gray-100 border-gray-200 text-gray-600'
          "
        >
          {{ requiresProof ? 'Wajib' : 'Opsional' }}
        </span>
      </div>

      <input
        ref="fileInputRef"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        class="sr-only"
        @change="handleFileChange"
      />

      <div
        v-if="proofPreviewUrl"
        class="rounded-2xl bg-white border border-gray-200 p-2.5 space-y-2.5"
      >
        <div class="relative overflow-hidden rounded-xl bg-[#F7FAF8] border border-gray-200 aspect-[4/3] flex items-center justify-center">
          <img
            :src="proofPreviewUrl"
            alt="Preview bukti pembayaran QRIS"
            width="400"
            height="300"
            class="w-full h-full object-contain"
          />
        </div>
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <ImageIcon class="h-4 w-4 text-[#0F3822] shrink-0" />
            <span class="text-xs font-semibold text-gray-700 truncate">
              {{ proofFileName || 'bukti-qris.webp' }}
            </span>
          </div>
          <button
            type="button"
            :disabled="compressing"
            @click="triggerFilePicker"
            class="h-9 px-3 rounded-full bg-white border border-gray-200 text-xs font-bold text-[#0F3822] flex items-center gap-1.5 hover:bg-[#F3F7F4] disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Loader2 v-if="compressing" class="h-3.5 w-3.5 animate-spin" />
            <RefreshCw v-else class="h-3.5 w-3.5" />
            <span>{{ compressing ? 'Memproses...' : 'Ganti' }}</span>
          </button>
        </div>
      </div>

      <button
        v-else
        type="button"
        :disabled="compressing"
        @click="triggerFilePicker"
        class="w-full rounded-2xl border-2 border-dashed border-[#CBD8CE] bg-white hover:bg-[#EFF5F1] disabled:opacity-60 p-5 flex flex-col items-center justify-center text-center gap-2 transition-colors cursor-pointer"
      >
        <div class="h-10 w-10 rounded-2xl bg-[#E5ECE7] text-[#0F3822] flex items-center justify-center">
          <Loader2 v-if="compressing" class="h-4 w-4 animate-spin" />
          <Upload v-else class="h-4 w-4 stroke-[2]" />
        </div>
        <div>
          <p class="text-xs font-bold text-gray-900">
            {{ compressing ? 'Mengompresi gambar...' : 'Pilih Foto / Screenshot Bukti' }}
          </p>
          <p class="text-[11px] text-gray-500 mt-0.5">
            Format JPG, PNG, atau WEBP (maks. 450 KB)
          </p>
        </div>
      </button>

      <div
        v-if="uploadError"
        role="alert"
        class="rounded-2xl bg-rose-50 border border-rose-200/80 p-3 flex items-start gap-2 text-rose-700"
      >
        <AlertCircle class="h-4 w-4 shrink-0 mt-0.5" />
        <p class="text-xs font-semibold leading-snug">{{ uploadError }}</p>
      </div>
    </div>

    <!-- Modal Perbesar QRIS Seragam -->
    <QrPreviewModal
      v-model:open="isZoomOpen"
      :title="merchantName || 'Sangray Kopi & Culture'"
      :subtitle="formatRupiah(totalAmount)"
      :image-url="normalizedQrisImageUrl"
      :alt="`Kode QRIS besar untuk pesanan #${orderNumber}`"
      download-label="Unduh QRIS"
      :download-filename="`QRIS-Sangray-${orderNumber || 'SANGRAY'}`"
      @downloaded="(msg) => emit('downloaded', msg)"
    >
      <template #leading>
        <PaymentMethodLogo
          :logo-url="logoUrl"
          archetype="qr_image"
          :alt="methodName?.trim() || 'QRIS'"
          size="sm"
        />
      </template>
    </QrPreviewModal>
  </section>
</template>
