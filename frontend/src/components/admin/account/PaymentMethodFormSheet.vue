<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { Image as ImageIcon, Link2, Loader2, Trash2, Upload } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';
import NumericField from '@/components/NumericField.vue';
import PaymentMethodLogo from '@/components/payment/PaymentMethodLogo.vue';
import { useToastStore } from '@/stores/toast';
import { compressImageToWebpDataUrl, isAllowedRasterImageFile } from '@/utils/imageWebp';
import {
  createAdminPaymentMethod,
  updateAdminPaymentMethod,
  type PaymentMethodArchetype,
  type PaymentMethodConfig,
  type PaymentMethodItem,
  type ShippingMethodItem,
} from '@/utils/shippingPaymentApi';

const props = defineProps<{
  open: boolean;
  editingItem: PaymentMethodItem | null;
  shippingMethods: ShippingMethodItem[];
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'saved', item: PaymentMethodItem): void;
}>();

const toastStore = useToastStore();
const isEditMode = computed(() => Boolean(props.editingItem));
const isSaving = ref(false);
const isUploadingQr = ref(false);
const isUploadingLogo = ref(false);

const PAYMENT_TYPE_OPTIONS: Array<{
  value: PaymentMethodArchetype;
  label: string;
  hint: string;
}> = [
  { value: 'qr_image', label: 'QRIS / Kode QR', hint: 'Scan gambar QR lalu unggah bukti bayar' },
  { value: 'account_transfer', label: 'Transfer Bank / E-Wallet', hint: 'Nomor rekening atau nomor HP tujuan' },
];

const form = reactive({
  code: '',
  name: '',
  description: '',
  archetype: 'account_transfer' as PaymentMethodArchetype,
  logoUrl: '',
  qrImageUrl: '',
  merchantName: 'Sangray Kopi & Culture',
  providerName: '',
  accountNumber: '',
  accountHolder: '',
  instruction: '',
  requireCashConfirmationOnComplete: true,
  allowDelivery: true,
  allowPickup: true,
  restrictShipping: false,
  allowedShippingCodes: [] as string[],
  minOrderAmount: '',
  maxOrderAmount: '',
  requiresProof: true,
  sortOrder: 0,
  isActive: true,
});

function slugifyCode(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

const resolvedCode = computed(() => {
  if (isEditMode.value) return form.code;
  const generated = slugifyCode(form.name);
  return generated.length >= 2 ? generated : '';
});

const showLogoUrlInput = ref(false);
const showQrUrlInput = ref(false);
const qrImageError = ref(false);
const qrFileInputRef = ref<HTMLInputElement | null>(null);

const manualLogoUrl = computed({
  get: () => (form.logoUrl.startsWith('data:') ? '' : form.logoUrl),
  set: (val: string) => {
    form.logoUrl = val;
  },
});

const manualQrImageUrl = computed({
  get: () => (form.qrImageUrl.startsWith('data:') ? '' : form.qrImageUrl),
  set: (val: string) => {
    form.qrImageUrl = val;
    qrImageError.value = false;
  },
});

function populateForm(item: PaymentMethodItem | null) {
  showLogoUrlInput.value = false;
  showQrUrlInput.value = false;
  qrImageError.value = false;
  if (!item) {
    form.code = '';
    form.name = '';
    form.description = '';
    form.archetype = 'qr_image';
    form.logoUrl = '';
    form.qrImageUrl = '';
    form.merchantName = 'Sangray Kopi & Culture';
    form.providerName = '';
    form.accountNumber = '';
    form.accountHolder = '';
    form.instruction = 'Scan kode QRIS lalu unggah bukti pembayaran.';
    form.requireCashConfirmationOnComplete = true;
    form.allowDelivery = true;
    form.allowPickup = true;
    form.restrictShipping = false;
    form.allowedShippingCodes = [];
    form.minOrderAmount = '';
    form.maxOrderAmount = '';
    form.requiresProof = true;
    form.sortOrder = 0;
    form.isActive = true;
    return;
  }

  form.code = item.code;
  form.name = item.name;
  form.description = item.description ?? '';
  form.archetype = item.archetype;
  const cfg = item.config ?? {};
  form.logoUrl = cfg.logoUrl ?? '';
  form.qrImageUrl = cfg.qrImageUrl ?? '';
  form.merchantName = cfg.merchantName ?? 'Sangray Kopi & Culture';
  form.providerName = cfg.providerName ?? '';
  form.accountNumber = cfg.accountNumber ?? '';
  form.accountHolder = cfg.accountHolder ?? '';
  form.instruction = cfg.instruction ?? '';
  form.requireCashConfirmationOnComplete = cfg.requireCashConfirmationOnComplete !== false;
  form.allowDelivery = item.allowedOrderTypes.includes('delivery');
  form.allowPickup = item.allowedOrderTypes.includes('pickup');
  form.restrictShipping = Array.isArray(item.allowedShippingCodes) && item.allowedShippingCodes.length > 0;
  form.allowedShippingCodes = Array.isArray(item.allowedShippingCodes)
    ? [...item.allowedShippingCodes]
    : [];
  form.minOrderAmount = item.minOrderAmount ?? '';
  form.maxOrderAmount = item.maxOrderAmount ?? '';
  form.requiresProof = item.requiresProof;
  form.sortOrder = item.sortOrder;
  form.isActive = item.isActive;
}

watch(
  () => [props.open, props.editingItem] as const,
  ([isOpen]) => {
    if (isOpen) populateForm(props.editingItem);
  },
  { immediate: true },
);

watch(
  () => form.archetype,
  (next) => {
    if (!isEditMode.value) {
      form.requiresProof = next !== 'pay_on_fulfillment';
      if (next === 'qr_image') {
        form.instruction = 'Scan kode QRIS lalu unggah bukti pembayaran.';
      } else if (next === 'account_transfer') {
        form.instruction = 'Transfer sesuai total tagihan lalu unggah bukti transfer.';
      } else {
        form.instruction = 'Bayar tunai langsung saat serah terima pesanan.';
      }
    }
  },
);

function triggerQrUpload() {
  qrFileInputRef.value?.click();
}

function clearQrImage() {
  form.qrImageUrl = '';
  qrImageError.value = false;
}

async function handleQrFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (!isAllowedRasterImageFile(file)) {
    toastStore.error('Format gambar QRIS harus PNG, JPG, atau WebP.');
    return;
  }
  isUploadingQr.value = true;
  try {
    const compressed = await compressImageToWebpDataUrl(file, {
      maxWidth: 960,
      maxHeight: 960,
      maxSizeKb: 450,
    });
    form.qrImageUrl = compressed.dataUrl;
    qrImageError.value = false;
    toastStore.success(`Gambar QRIS terkompres (${compressed.sizeKb} KB).`);
  } catch (err) {
    toastStore.error(err instanceof Error ? err.message : 'Gagal memproses gambar QRIS.');
  } finally {
    isUploadingQr.value = false;
  }
}

async function handleLogoFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (!isAllowedRasterImageFile(file)) {
    toastStore.error('Format logo harus PNG, JPG, atau WebP.');
    return;
  }
  isUploadingLogo.value = true;
  try {
    const compressed = await compressImageToWebpDataUrl(file, {
      maxWidth: 256,
      maxHeight: 256,
      maxSizeKb: 150,
    });
    form.logoUrl = compressed.dataUrl;
    toastStore.success(`Logo metode terkompres (${compressed.sizeKb} KB).`);
  } catch (err) {
    toastStore.error(err instanceof Error ? err.message : 'Gagal memproses gambar logo.');
  } finally {
    isUploadingLogo.value = false;
  }
}

function toggleShippingCode(code: string) {
  const idx = form.allowedShippingCodes.indexOf(code);
  if (idx >= 0) {
    form.allowedShippingCodes.splice(idx, 1);
  } else {
    form.allowedShippingCodes.push(code);
  }
}

function buildConfig(): PaymentMethodConfig {
  const logoUrl = form.logoUrl.trim();
  if (form.archetype === 'qr_image') {
    return {
      qrImageUrl: form.qrImageUrl.trim(),
      logoUrl,
      merchantName: form.merchantName.trim() || 'Sangray Kopi & Culture',
      instruction: form.instruction.trim() || 'Scan kode QRIS lalu unggah bukti pembayaran.',
    };
  }
  if (form.archetype === 'account_transfer') {
    return {
      providerName: form.providerName.trim(),
      accountNumber: form.accountNumber.trim(),
      accountHolder: form.accountHolder.trim(),
      logoUrl,
      instruction: form.instruction.trim() || 'Transfer sesuai total tagihan lalu unggah bukti transfer.',
    };
  }
  return {
    logoUrl,
    instruction: form.instruction.trim() || 'Bayar tunai langsung saat serah terima pesanan.',
    requireCashConfirmationOnComplete: form.requireCashConfirmationOnComplete,
  };
}

function parseNullableBigIntStr(raw: string): string | null {
  const digits = raw.replace(/[^0-9]/g, '').trim();
  return digits ? digits : null;
}

async function handleSubmit() {
  if (isSaving.value || isUploadingQr.value || isUploadingLogo.value) return;
  if (form.name.trim().length < 2) {
    toastStore.error('Nama metode pembayaran minimal 2 karakter.');
    return;
  }
  if (form.archetype === 'qr_image' && !form.qrImageUrl.trim()) {
    toastStore.error('Unggah atau isi URL gambar QRIS terlebih dahulu.');
    return;
  }
  if (
    form.archetype === 'account_transfer' &&
    (!form.providerName.trim() || !form.accountNumber.trim() || !form.accountHolder.trim())
  ) {
    toastStore.error('Lengkapi nama bank/e-wallet, nomor rekening, dan atas nama.');
    return;
  }
  const allowedOrderTypes: ('delivery' | 'pickup')[] = [];
  if (form.allowDelivery) allowedOrderTypes.push('delivery');
  if (form.allowPickup) allowedOrderTypes.push('pickup');
  if (allowedOrderTypes.length === 0) {
    toastStore.error('Pilih minimal 1 jenis pesanan (Pesan Antar atau Ambil Sendiri).');
    return;
  }

  const finalCode = isEditMode.value
    ? form.code
    : resolvedCode.value || `bayar_${Date.now().toString(36).slice(-5)}`;

  const allowedShippingCodes =
    form.restrictShipping && form.allowedShippingCodes.length > 0
      ? [...form.allowedShippingCodes]
      : null;

  isSaving.value = true;
  try {
    let saved: PaymentMethodItem;
    const commonPayload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      archetype: form.archetype,
      config: buildConfig(),
      allowedOrderTypes,
      allowedShippingCodes,
      minOrderAmount: parseNullableBigIntStr(form.minOrderAmount),
      maxOrderAmount: parseNullableBigIntStr(form.maxOrderAmount),
      requiresProof: form.requiresProof,
      ...(isEditMode.value ? { sortOrder: form.sortOrder } : {}),
      isActive: form.isActive,
    };

    if (isEditMode.value && props.editingItem) {
      saved = await updateAdminPaymentMethod(props.editingItem.id, commonPayload);
      toastStore.success(`Metode pembayaran '${saved.name}' berhasil diperbarui.`);
    } else {
      saved = await createAdminPaymentMethod({
        code: finalCode,
        ...commonPayload,
      });
      toastStore.success(`Metode pembayaran '${saved.name}' berhasil ditambahkan.`);
    }
    emit('saved', saved);
    emit('update:open', false);
  } catch (err) {
    toastStore.error(err instanceof Error ? err.message : 'Gagal menyimpan metode pembayaran.');
  } finally {
    isSaving.value = false;
  }
}
</script>

<template>
  <BottomSheet
    :open="open"
    :title="isEditMode ? 'Edit Metode Pembayaran' : 'Tambah Metode Pembayaran'"
    description="Atur cara bayar, batas nominal, dan jenis pesanan yang didukung."
    :show-close-button="true"
    close-label="Tutup form metode pembayaran"
    expandable
    initial-snap="full"
    content-class="px-5 pt-4 pb-6"
    @update:open="emit('update:open', $event)"
  >
    <form id="payment-method-form" class="space-y-4 pb-2" @submit.prevent="handleSubmit">
      <!-- Nama Tampilan -->
      <div>
        <label for="pay-name" class="block text-[11px] font-bold text-gray-700 mb-1.5">
          Nama Metode Pembayaran *
        </label>
        <input
          id="pay-name"
          v-model="form.name"
          type="text"
          placeholder="mis. QRIS Sangray, Transfer BCA, atau Bayar Tunai"
          class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-medium text-gray-900 placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15 transition-colors"
        />
        <p v-if="resolvedCode" class="mt-1 text-[10px] font-medium text-gray-400">
          Kode otomatis: <span class="font-mono text-gray-500">{{ resolvedCode }}</span>
        </p>
      </div>

      <!-- Jenis Pembayaran (Radio Cards) -->
      <div>
        <p class="text-[11px] font-bold text-gray-700 mb-1.5">Jenis Pembayaran</p>
        <div class="grid grid-cols-1 gap-2">
          <button
            v-for="opt in PAYMENT_TYPE_OPTIONS"
            :key="opt.value"
            type="button"
            class="w-full px-3.5 py-2.5 rounded-2xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            :class="
              form.archetype === opt.value
                ? 'bg-[#F0F5F2] border-2 border-[#0F3822]'
                : 'bg-white border-gray-200 hover:bg-[#F7FAF8]'
            "
            @click="form.archetype = opt.value"
          >
            <div>
              <p class="text-xs font-extrabold text-gray-900">{{ opt.label }}</p>
              <p class="text-[11px] text-gray-500">{{ opt.hint }}</p>
            </div>
            <span
              class="h-4 w-4 rounded-full border-2 flex items-center justify-center shrink-0"
              :class="
                form.archetype === opt.value
                  ? 'border-[#0F3822] bg-[#0F3822]'
                  : 'border-gray-300 bg-white'
              "
            >
              <span v-if="form.archetype === opt.value" class="h-1.5 w-1.5 rounded-full bg-white" />
            </span>
          </button>
        </div>
      </div>

      <!-- Logo Metode Pembayaran (Opsional) -->
      <div class="p-3.5 rounded-2xl bg-[#F7FAF8] border border-gray-200/80 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div>
            <label class="block text-[11px] font-bold text-gray-700">Logo Metode (Opsional)</label>
            <p class="text-[10px] text-gray-500">
              Kosongkan untuk memakai logo bawaan ({{ form.archetype === 'qr_image' ? 'QRIS' : form.archetype === 'account_transfer' ? 'Ikon Bank' : 'Ikon Pembayaran' }}).
            </p>
          </div>
          <PaymentMethodLogo
            :logo-url="form.logoUrl"
            :archetype="form.archetype"
            :alt="form.name || 'Logo metode'"
            size="md"
          />
        </div>
        <div class="space-y-2">
          <div class="flex items-center gap-2">
            <label
              class="h-10 px-3.5 rounded-2xl bg-white border border-gray-200 text-xs font-bold text-[#0F3822] inline-flex items-center gap-1.5 cursor-pointer hover:bg-gray-50 shrink-0 focus-within:ring-2 focus-within:ring-[#0F3822]"
            >
              <Loader2 v-if="isUploadingLogo" class="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <Upload v-else class="h-3.5 w-3.5" aria-hidden="true" />
              <span>{{ form.logoUrl.trim() ? 'Ganti Logo' : 'Unggah Logo' }}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                class="hidden"
                @change="handleLogoFileChange"
              />
            </label>
            <button
              v-if="form.logoUrl.trim()"
              type="button"
              aria-label="Hapus logo kustom"
              class="h-10 px-3 rounded-2xl bg-white border border-rose-200 text-xs font-bold text-rose-600 inline-flex items-center gap-1.5 hover:bg-rose-50 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              @click="form.logoUrl = ''"
            >
              <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hapus</span>
            </button>
          </div>

          <button
            type="button"
            @click="showLogoUrlInput = !showLogoUrlInput"
            class="relative after:absolute after:-inset-2 text-[11px] font-bold text-[#0F3822] hover:underline inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] rounded px-1"
          >
            <Link2 class="w-3.5 h-3.5" aria-hidden="true" />
            <span>{{ showLogoUrlInput ? 'Sembunyikan input link URL' : 'Atau tempel link logo (URL)' }}</span>
          </button>

          <input
            v-if="showLogoUrlInput"
            v-model="manualLogoUrl"
            type="text"
            inputmode="url"
            placeholder="https://contoh.com/logo.webp atau /assets/..."
            aria-label="URL logo metode pembayaran"
            class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-white text-xs font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
          />
        </div>
      </div>

      <!-- Detail Sesuai Jenis Pembayaran -->
      <div
        v-if="form.archetype === 'qr_image'"
        class="p-3.5 rounded-2xl bg-[#F7FAF8] border border-gray-200/80 space-y-3"
      >
        <div>
          <label class="block text-[11px] font-bold text-gray-700 mb-1.5">Nama Merchant QRIS</label>
          <input
            v-model="form.merchantName"
            type="text"
            class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-white text-xs focus:outline-none focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
          />
        </div>
        <div class="space-y-2">
          <label class="block text-[11px] font-bold text-gray-700">Gambar QRIS</label>
          <input
            ref="qrFileInputRef"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            class="hidden"
            @change="handleQrFileChange"
          />

          <div
            v-if="form.qrImageUrl && !qrImageError"
            class="relative w-full rounded-2xl border border-gray-200 bg-white p-4 flex items-center justify-center"
          >
            <img
              :src="form.qrImageUrl"
              alt="Pratinjau QRIS"
              width="176"
              height="176"
              class="h-44 w-44 object-contain"
              @error="qrImageError = true"
            />
            <div class="absolute top-2.5 right-2.5 flex items-center gap-1.5">
              <button
                type="button"
                :disabled="isUploadingQr"
                @click="triggerQrUpload"
                class="h-8 px-3 rounded-full bg-black/60 hover:bg-black/75 active:scale-95 text-white text-[11px] font-bold inline-flex items-center gap-1.5 backdrop-blur-xs transition-[transform,background-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
              >
                <Loader2 v-if="isUploadingQr" class="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <Upload v-else class="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ganti Foto</span>
              </button>
              <button
                type="button"
                aria-label="Hapus gambar QRIS"
                @click="clearQrImage"
                class="h-8 w-8 rounded-full bg-black/60 hover:bg-rose-600 active:scale-95 text-white flex items-center justify-center backdrop-blur-xs transition-[transform,background-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
              >
                <Trash2 class="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <button
            v-else
            type="button"
            :disabled="isUploadingQr"
            @click="triggerQrUpload"
            class="w-full py-7 rounded-2xl border-2 border-dashed border-gray-200 bg-white hover:border-[#0F3822]/40 hover:bg-[#F3F7F4] active:scale-[0.99] flex flex-col items-center justify-center px-4 text-center space-y-1.5 transition-[transform,background-color,border-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
          >
            <div
              class="w-10 h-10 rounded-2xl bg-[#F7FAF8] border border-gray-200/80 text-[#0F3822] flex items-center justify-center"
            >
              <Loader2 v-if="isUploadingQr" class="w-5 h-5 animate-spin" aria-hidden="true" />
              <ImageIcon v-else class="w-5 h-5" aria-hidden="true" />
            </div>
            <p class="text-xs font-bold text-gray-800">
              {{
                isUploadingQr
                  ? 'Mengompres ke WebP...'
                  : qrImageError
                    ? 'URL QRIS gagal dimuat — ketuk untuk unggah'
                    : 'Ketuk untuk unggah gambar QRIS'
              }}
            </p>
            <p class="text-[11px] text-gray-500">
              Otomatis resize &amp; konversi WebP ringan
            </p>
          </button>

          <button
            type="button"
            @click="showQrUrlInput = !showQrUrlInput"
            class="relative after:absolute after:-inset-2 text-[11px] font-bold text-[#0F3822] hover:underline inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] rounded px-1"
          >
            <Link2 class="w-3.5 h-3.5" aria-hidden="true" />
            <span>{{ showQrUrlInput ? 'Sembunyikan input link URL' : 'Atau tempel link gambar QRIS (URL)' }}</span>
          </button>

          <input
            v-if="showQrUrlInput"
            v-model="manualQrImageUrl"
            type="text"
            inputmode="url"
            placeholder="https://contoh.com/qris.webp atau /assets/..."
            aria-label="URL gambar QRIS"
            class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-white text-xs font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
          />
        </div>
      </div>

      <div
        v-else-if="form.archetype === 'account_transfer'"
        class="p-3.5 rounded-2xl bg-[#F7FAF8] border border-gray-200/80 space-y-2.5"
      >
        <div>
          <label class="block text-[11px] font-bold text-gray-700 mb-1">Nama Bank / E-Wallet *</label>
          <input
            v-model="form.providerName"
            type="text"
            placeholder="mis. BCA, Mandiri, atau DANA"
            class="w-full h-10 px-3.5 rounded-2xl border border-gray-200 bg-white text-xs focus:outline-none focus:border-[#0F3822]"
          />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-gray-700 mb-1">Nomor Rekening / No. HP *</label>
          <input
            v-model="form.accountNumber"
            type="text"
            placeholder="mis. 1390821111"
            class="w-full h-10 px-3.5 rounded-2xl border border-gray-200 bg-white text-xs font-mono focus:outline-none focus:border-[#0F3822]"
          />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-gray-700 mb-1">Atas Nama *</label>
          <input
            v-model="form.accountHolder"
            type="text"
            placeholder="mis. Sangray Kopi & Culture"
            class="w-full h-10 px-3.5 rounded-2xl border border-gray-200 bg-white text-xs focus:outline-none focus:border-[#0F3822]"
          />
        </div>
      </div>

      <div
        v-else
        class="p-3.5 rounded-2xl bg-[#F7FAF8] border border-gray-200/80 flex items-center justify-between gap-3"
      >
        <div>
          <p class="text-xs font-bold text-gray-900">Konfirmasi Uang Tunai Saat Selesai</p>
          <p class="text-[10px] text-gray-500">Kurir/kasir wajib konfirmasi terima uang tunai.</p>
        </div>
        <button
          type="button"
          role="switch"
          :aria-checked="form.requireCashConfirmationOnComplete"
          aria-label="Wajib konfirmasi uang tunai"
          class="relative inline-flex h-6 w-11 p-0.5 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
          :class="form.requireCashConfirmationOnComplete ? 'bg-[#0F3822]' : 'bg-gray-300'"
          @click="form.requireCashConfirmationOnComplete = !form.requireCashConfirmationOnComplete"
        >
          <span
            class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
            :class="form.requireCashConfirmationOnComplete ? 'translate-x-5' : 'translate-x-0'"
          />
        </button>
      </div>

      <!-- Instruksi & Deskripsi -->
      <div class="space-y-3">
        <div>
          <label for="pay-instruction" class="block text-[11px] font-bold text-gray-700 mb-1.5">
            Instruksi untuk Pelanggan
          </label>
          <textarea
            id="pay-instruction"
            v-model="form.instruction"
            rows="2"
            class="w-full px-3.5 py-2.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-medium text-gray-900 focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15 transition-colors"
          />
        </div>

        <div>
          <label for="pay-desc" class="block text-[11px] font-bold text-gray-700 mb-1.5">
            Catatan Singkat di Daftar Checkout (Opsional)
          </label>
          <input
            id="pay-desc"
            v-model="form.description"
            type="text"
            placeholder="mis. Bebas biaya admin"
            class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-medium text-gray-900 placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15 transition-colors"
          />
        </div>
      </div>

      <!-- Berlaku Untuk & Batas Nominal -->
      <div class="p-3.5 rounded-2xl bg-[#F7FAF8] border border-gray-200/80 space-y-3">
        <div>
          <p class="text-[11px] font-bold text-gray-700 mb-2">Berlaku Untuk Jenis Pesanan</p>
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              class="h-10 rounded-2xl border text-xs font-bold transition-colors cursor-pointer"
              :class="
                form.allowDelivery
                  ? 'bg-[#0F3822] text-white border-[#0F3822]'
                  : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
              "
              @click="form.allowDelivery = !form.allowDelivery"
            >
              Pesan Antar
            </button>
            <button
              type="button"
              class="h-10 rounded-2xl border text-xs font-bold transition-colors cursor-pointer"
              :class="
                form.allowPickup
                  ? 'bg-[#0F3822] text-white border-[#0F3822]'
                  : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
              "
              @click="form.allowPickup = !form.allowPickup"
            >
              Ambil Sendiri
            </button>
          </div>
        </div>

        <div
          v-if="shippingMethods.length > 0"
          class="pt-2.5 border-t border-gray-200/80 space-y-2.5"
        >
          <div class="flex items-center justify-between gap-3">
            <span class="text-xs font-semibold text-gray-700">Batasi ke layanan pengiriman tertentu</span>
            <button
              type="button"
              role="switch"
              :aria-checked="form.restrictShipping"
              aria-label="Batasi ke layanan pengiriman tertentu"
              class="relative inline-flex h-6 w-11 p-0.5 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
              :class="form.restrictShipping ? 'bg-[#0F3822]' : 'bg-gray-300'"
              @click="form.restrictShipping = !form.restrictShipping"
            >
              <span
                class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
                :class="form.restrictShipping ? 'translate-x-5' : 'translate-x-0'"
              />
            </button>
          </div>

          <div v-if="form.restrictShipping" class="flex flex-wrap gap-1.5">
            <button
              v-for="sm in shippingMethods"
              :key="sm.code"
              type="button"
              class="h-8 px-3 rounded-full text-[11px] font-bold border transition-colors cursor-pointer"
              :class="
                form.allowedShippingCodes.includes(sm.code)
                  ? 'bg-[#0F3822] text-white border-[#0F3822]'
                  : 'bg-white text-gray-700 border-gray-200'
              "
              @click="toggleShippingCode(sm.code)"
            >
              {{ sm.name }}
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-gray-200/80">
          <div>
            <label class="block text-[10px] font-semibold text-gray-600 mb-1">Minimal Order</label>
            <NumericField
              v-model="form.minOrderAmount"
              prefix="Rp"
              size="sm"
              bg-class="bg-white"
              placeholder="Bebas"
              aria-label="Minimal order"
            />
          </div>
          <div>
            <label class="block text-[10px] font-semibold text-gray-600 mb-1">Maksimal Order</label>
            <NumericField
              v-model="form.maxOrderAmount"
              prefix="Rp"
              size="sm"
              bg-class="bg-white"
              placeholder="Tanpa batas"
              aria-label="Maksimal order"
            />
          </div>
        </div>
      </div>

      <!-- Switch Bukti Bayar & Status Aktif -->
      <div class="space-y-2">
        <div class="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F7FAF8] border border-gray-200/80">
          <div>
            <p class="text-xs font-bold text-gray-900">Wajib Unggah Bukti Bayar</p>
            <p class="text-[10px] text-gray-500">Pelanggan diminta mengunggah struk/screenshot.</p>
          </div>
          <button
            type="button"
            role="switch"
            :aria-checked="form.requiresProof"
            aria-label="Wajib unggah bukti bayar"
            class="relative inline-flex h-6 w-11 p-0.5 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
            :class="form.requiresProof ? 'bg-[#0F3822]' : 'bg-gray-300'"
            @click="form.requiresProof = !form.requiresProof"
          >
            <span
              class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
              :class="form.requiresProof ? 'translate-x-5' : 'translate-x-0'"
            />
          </button>
        </div>

        <div class="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F7FAF8] border border-gray-200/80">
          <div>
            <p class="text-xs font-bold text-gray-900">Aktifkan Metode Ini</p>
            <p class="text-[10px] text-gray-500">Tampilkan di pilihan pembayaran pelanggan.</p>
          </div>
          <button
            type="button"
            role="switch"
            :aria-checked="form.isActive"
            aria-label="Aktifkan metode pembayaran"
            class="relative inline-flex h-6 w-11 p-0.5 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
            :class="form.isActive ? 'bg-[#0F3822]' : 'bg-gray-300'"
            @click="form.isActive = !form.isActive"
          >
            <span
              class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
              :class="form.isActive ? 'translate-x-5' : 'translate-x-0'"
            />
          </button>
        </div>
      </div>
    </form>

    <template #footer="{ close }">
      <div class="grid grid-cols-2 gap-2.5 pt-3 border-t border-gray-100">
        <button
          type="button"
          class="h-11 rounded-2xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer transition-colors"
          @click="close"
        >
          Batal
        </button>
        <button
          type="submit"
          form="payment-method-form"
          :disabled="isSaving || isUploadingQr || isUploadingLogo"
          class="h-11 rounded-2xl bg-[#0F3822] text-white text-xs font-bold hover:bg-[#14472C] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-[background-color,opacity]"
        >
          <Loader2 v-if="isSaving" class="h-4 w-4 animate-spin" />
          <span>{{ isEditMode ? 'Simpan' : 'Buat Metode' }}</span>
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
