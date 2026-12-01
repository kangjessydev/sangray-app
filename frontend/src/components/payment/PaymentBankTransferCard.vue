<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-vue-next';
import PaymentMethodLogo from '@/components/payment/PaymentMethodLogo.vue';
import {
  compressImageToWebpDataUrl,
  isAllowedRasterImageFile,
} from '@/utils/imageWebp';

export interface PaymentBankAccountInfo {
  bankName: string;
  accountNumber: string;
  rawAccountNumber: string;
  accountHolder: string;
}

const props = defineProps<{
  orderNumber: string;
  methodName?: string;
  methodDescription?: string | null;
  logoUrl?: string | null;
  canReupload: boolean;
  bankAccount: PaymentBankAccountInfo;
  instruction?: string;
  requiresProof?: boolean;
  copiedAccount: boolean;
  proofPreviewUrl: string | null;
  proofFileName: string;
  uploadError: string | null;
}>();

const hasConfiguredAccount = computed(() => Boolean(props.bankAccount.accountNumber.trim()));

const emit = defineEmits<{
  (e: 'copy-account', rawAccountNumber: string): void;
  (e: 'file-selected', payload: { previewUrl: string | null; fileName: string }): void;
  (e: 'upload-error', message: string | null): void;
}>();

const isGuideOpen = ref(false);
const compressing = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);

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

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'bukti-transfer';
    const ext = result.mimeType === 'image/jpeg' ? 'jpg' : 'webp';
    emit('file-selected', {
      previewUrl: result.dataUrl,
      fileName: `${baseName}.${ext} (${result.sizeKb} KB)`,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'Gagal memproses gambar bukti transfer. Coba pilih gambar lain.';
    emit('upload-error', message);
  } finally {
    compressing.value = false;
    input.value = '';
  }
}
</script>

<template>
  <section class="space-y-4">
    <!-- Info Unggah Ulang Bukti -->
    <div
      v-if="canReupload"
      class="rounded-2xl bg-amber-50/90 border border-amber-200/80 p-3.5 flex items-start gap-2.5 text-amber-950"
    >
      <ShieldCheck class="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
      <p class="text-xs font-medium leading-relaxed">
        Pesanan <strong class="font-bold">#{{ orderNumber }}</strong> sedang menunggu verifikasi kasir. Anda dapat mengganti atau mengunggah ulang bukti transfer di bawah ini.
      </p>
    </div>

    <!-- Rekening Tujuan -->
    <div class="rounded-3xl bg-white border border-gray-200/80 p-4 shadow-2xs space-y-3.5">
      <div class="flex items-center gap-2.5">
        <PaymentMethodLogo
          :logo-url="logoUrl"
          archetype="account_transfer"
          :alt="methodName?.trim() || 'Transfer Bank'"
          size="md"
        />
        <div class="min-w-0">
          <h2 class="text-sm font-black text-gray-900">
            {{ methodName?.trim() || 'Transfer Bank' }}
          </h2>
          <p v-if="methodDescription?.trim()" class="text-[11px] text-gray-500">
            {{ methodDescription }}
          </p>
        </div>
      </div>

      <div
        v-if="hasConfiguredAccount"
        class="rounded-2xl bg-[#F7FAF8] border border-gray-200/80 p-3.5 space-y-2.5"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-semibold text-gray-500">Bank Tujuan</span>
          <span class="text-xs font-extrabold text-gray-900">{{ bankAccount.bankName }}</span>
        </div>

        <div class="flex items-center justify-between gap-2 pt-2 border-t border-gray-200/70">
          <div class="min-w-0">
            <span class="text-[11px] font-semibold text-gray-500 block">Nomor Rekening</span>
            <span class="text-base font-black text-gray-900 font-mono tabular-nums tracking-wide whitespace-nowrap">
              {{ bankAccount.accountNumber }}
            </span>
          </div>
          <button
            type="button"
            @click="emit('copy-account', bankAccount.rawAccountNumber)"
            class="h-10 px-3.5 rounded-full bg-white border border-gray-200 text-xs font-bold text-[#0F3822] flex items-center gap-1.5 hover:bg-[#F3F7F4] active:scale-[0.98] transition-[background-color,transform] cursor-pointer shrink-0"
          >
            <Check v-if="copiedAccount" class="h-3.5 w-3.5 text-[#0F3822]" />
            <Copy v-else class="h-3.5 w-3.5" />
            <span>{{ copiedAccount ? 'Tersalin' : 'Salin' }}</span>
          </button>
        </div>

        <div class="flex items-center justify-between gap-2 pt-2 border-t border-gray-200/70">
          <span class="text-[11px] font-semibold text-gray-500">Atas Nama</span>
          <span class="text-xs font-bold text-gray-900">{{ bankAccount.accountHolder }}</span>
        </div>
      </div>

      <!-- State Kosong Jujur: Rekening Belum Dikonfigurasi -->
      <div
        v-else
        role="status"
        class="rounded-2xl bg-amber-50/90 border border-amber-200/80 p-4 flex flex-col items-center text-center space-y-2"
      >
        <div class="h-10 w-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center">
          <AlertCircle class="h-5 w-5 stroke-[2.2]" />
        </div>
        <div class="space-y-1">
          <p class="text-xs font-extrabold text-amber-950">Rekening Transfer Belum Tersedia</p>
          <p class="text-[11px] text-amber-900 leading-relaxed max-w-xs">
            Nomor rekening tujuan belum diatur oleh toko. Silakan hubungi kasir atau pilih metode pembayaran lain.
          </p>
        </div>
      </div>

      <!-- Catatan / Instruksi Admin -->
      <div
        v-if="hasConfiguredAccount && instruction"
        class="rounded-2xl bg-[#F7FAF8] border border-[#E2ECE5] px-3.5 py-2.5 text-xs text-gray-700 leading-relaxed"
      >
        {{ instruction }}
      </div>

      <!-- Akordion Petunjuk Transfer -->
      <div v-if="hasConfiguredAccount" class="rounded-2xl border border-gray-200/80 overflow-hidden">
        <button
          type="button"
          @click="isGuideOpen = !isGuideOpen"
          :aria-expanded="isGuideOpen"
          class="w-full px-3.5 py-3 bg-[#F7FAF8] flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[#EFF5F1] transition-colors"
        >
          <span class="text-xs font-bold text-gray-900">Petunjuk Transfer Bank</span>
          <ChevronDown
            class="h-4 w-4 text-gray-500 transition-transform duration-200"
            :class="isGuideOpen ? 'rotate-180' : ''"
          />
        </button>
        <div v-if="isGuideOpen" class="px-3.5 py-3 bg-white border-t border-gray-100">
          <ol class="list-decimal list-inside space-y-1.5 text-xs text-gray-600 leading-relaxed">
            <li>Salin nomor rekening <strong class="text-gray-900">{{ bankAccount.bankName }}</strong> di atas.</li>
            <li>Lakukan transfer melalui Mobile Banking, Internet Banking, atau ATM sesuai nominal tagihan.</li>
            <li>Simpan atau screenshot bukti transfer yang berhasil.</li>
            <li>Unggah bukti transfer pada kolom di bawah ini untuk verifikasi kasir.</li>
          </ol>
        </div>
      </div>
    </div>

    <!-- Wajib Upload Bukti Transfer -->
    <div
      v-if="hasConfiguredAccount && requiresProof !== false"
      class="rounded-3xl bg-white border border-gray-200/80 p-4 shadow-2xs space-y-3"
    >
      <div class="flex items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-black text-gray-900">Upload Bukti Transfer</h2>
          <p class="text-[11px] text-gray-500">Wajib unggah screenshot atau foto struk transfer</p>
        </div>
        <span class="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-[10px] font-bold text-rose-700">
          Wajib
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
        class="rounded-2xl bg-[#F7FAF8] border border-gray-200 p-3 space-y-3"
      >
        <div class="relative overflow-hidden rounded-xl bg-white border border-gray-200 aspect-[4/3] flex items-center justify-center">
          <img
            :src="proofPreviewUrl"
            alt="Preview bukti transfer"
            width="400"
            height="300"
            class="w-full h-full object-contain"
          />
        </div>

        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <ImageIcon class="h-4 w-4 text-[#0F3822] shrink-0" />
            <span class="text-xs font-semibold text-gray-700 truncate">
              {{ proofFileName || 'bukti-transfer.webp' }}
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
        class="w-full rounded-2xl border-2 border-dashed border-[#CBD8CE] bg-[#F7FAF8] hover:bg-[#EFF5F1] disabled:opacity-60 p-6 flex flex-col items-center justify-center text-center gap-2 transition-colors cursor-pointer"
      >
        <div class="h-11 w-11 rounded-2xl bg-[#E5ECE7] text-[#0F3822] flex items-center justify-center">
          <Loader2 v-if="compressing" class="h-5 w-5 animate-spin" />
          <Upload v-else class="h-5 w-5 stroke-[2]" />
        </div>
        <div>
          <p class="text-xs font-bold text-gray-900">
            {{ compressing ? 'Mengompresi gambar...' : 'Pilih Foto / Screenshot Bukti' }}
          </p>
          <p class="text-[11px] text-gray-500 mt-0.5">
            Format JPG, PNG, atau WEBP (dikompresi otomatis ke WebP ≤ 450 KB)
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
  </section>
</template>
