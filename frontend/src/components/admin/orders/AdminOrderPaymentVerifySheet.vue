<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Check, ShieldCheck, X, ZoomIn } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';
import { formatRupiah } from '@/api/client';
import { useToastStore } from '@/stores/toast';
import {
  getAdminPaymentMethodText,
  getOrderPaymentProofUrl,
} from '@/utils/adminOrderHelpers';

const props = withDefaults(
  defineProps<{
    open: boolean;
    order: any | null;
    confirmLoading?: boolean;
    inlineReject?: boolean;
  }>(),
  {
    confirmLoading: false,
    inlineReject: false,
  },
);

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'confirm'): void;
  (e: 'reject', reason?: string): void;
  (e: 'zoom-proof'): void;
}>();

const toastStore = useToastStore();
const showRejectForm = ref(false);
const rejectReason = ref('');
const PAYMENT_REJECT_REASONS = [
  'Dana belum masuk mutasi',
  'Nominal transfer tidak sesuai',
  'Bukti transfer tidak valid',
];

const paymentProofUrl = computed(() => getOrderPaymentProofUrl(props.order));

watch(
  () => [props.open, props.order?.id] as const,
  ([isOpen]) => {
    if (isOpen) {
      showRejectForm.value = false;
      rejectReason.value = '';
    }
  },
);

function handleRejectClick() {
  if (!props.inlineReject) {
    emit('reject');
    return;
  }
  if (!showRejectForm.value) {
    showRejectForm.value = true;
    return;
  }
  const reason = rejectReason.value.trim();
  if (!reason) {
    toastStore.error('Masukkan alasan penolakan pembayaran');
    return;
  }
  emit('reject', reason);
}
</script>

<template>
  <BottomSheet
    :open="open"
    title="Verifikasi Pembayaran"
    :description="`#${order?.orderNumber ?? ''} • ${order?.customerName ?? ''}`"
    max-height-class="max-h-[90dvh]"
    content-class="p-5"
    @update:open="emit('update:open', $event)"
  >
    <template #header="{ close }">
      <div class="flex items-start justify-between gap-3 pb-3 border-b border-gray-100">
        <div class="flex items-start gap-3 min-w-0">
          <div class="h-10 w-10 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
            <ShieldCheck class="h-5 w-5" />
          </div>
          <div class="min-w-0">
            <p class="text-base font-black text-gray-900">Verifikasi Pembayaran</p>
            <p class="text-xs text-gray-500 mt-0.5 tabular-nums truncate">
              #{{ order?.orderNumber }} • {{ order?.customerName }}
            </p>
          </div>
        </div>

        <button
          type="button"
          @click="close"
          aria-label="Tutup verifikasi pembayaran"
          class="relative after:content-[''] after:absolute after:-inset-1.5 h-8 w-8 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center hover:bg-gray-200 transition cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <X class="h-4 w-4" />
        </button>
      </div>
    </template>

    <div v-if="order" class="py-4 space-y-3.5">
      <div class="rounded-2xl bg-[#F7FAF8] border border-gray-200/80 p-3.5 space-y-2 text-xs">
        <div class="flex items-center justify-between gap-2">
          <span class="text-gray-500 font-semibold">Pelanggan</span>
          <span class="font-bold text-gray-900 text-right">{{ order.customerName || 'Pelanggan' }}</span>
        </div>
        <div class="flex items-center justify-between gap-2">
          <span class="text-gray-500 font-semibold">Metode Bayar</span>
          <span class="font-bold text-gray-900">
            {{ order.paymentMethodSnapshot?.name || getAdminPaymentMethodText(order.paymentMethodCodeSnapshot) }}
          </span>
        </div>
        <div class="pt-2 border-t border-gray-200/70 flex items-center justify-between gap-2">
          <span class="font-bold text-gray-900">Nominal Tagihan</span>
          <span class="text-base font-black text-[#0F3822] tabular-nums">
            {{ formatRupiah(order.totalAmount || 0) }}
          </span>
        </div>
      </div>

      <div class="rounded-2xl border border-dashed border-gray-300 bg-gray-50/70 p-3.5">
        <div class="flex items-center justify-between gap-2 mb-2">
          <p class="text-[11px] font-bold text-gray-700">Bukti Transfer / Mutasi</p>
          <span
            v-if="paymentProofUrl"
            class="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0F3822]"
          >
            <ZoomIn class="h-3 w-3" />
            <span>Ketuk untuk perbesar</span>
          </span>
        </div>
        <button
          v-if="paymentProofUrl"
          type="button"
          @click="emit('zoom-proof')"
          aria-label="Perbesar bukti pembayaran"
          class="group relative w-full overflow-hidden rounded-xl bg-white border border-gray-200 cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <img
            :src="paymentProofUrl"
            :alt="`Bukti bayar ${order.orderNumber}`"
            width="480"
            height="320"
            class="w-full max-h-52 object-contain transition-transform duration-200 group-hover:scale-[1.02]"
          />
        </button>
        <p v-else class="text-xs text-gray-500 leading-relaxed">
          Belum ada file bukti unggahan. Periksa mutasi rekening atau riwayat QRIS masuk secara manual sebelum konfirmasi.
        </p>
      </div>

      <div
        v-if="inlineReject && showRejectForm"
        class="rounded-2xl bg-rose-50/70 border border-rose-200/80 p-3.5 space-y-2.5"
      >
        <label for="payment-reject-reason" class="block text-xs font-bold text-rose-900">
          Alasan Penolakan / Pembatalan
        </label>
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5">
          <button
            v-for="preset in PAYMENT_REJECT_REASONS"
            :key="preset"
            type="button"
            @click="rejectReason = preset"
            class="whitespace-nowrap shrink-0 min-h-8 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer"
            :class="
              rejectReason === preset
                ? 'bg-rose-700 text-white border-rose-700'
                : 'bg-white text-rose-800 border-rose-200 hover:bg-rose-100/60'
            "
          >
            {{ preset }}
          </button>
        </div>
        <input
          id="payment-reject-reason"
          v-model="rejectReason"
          type="text"
          placeholder="Tulis alasan penolakan pembayaran..."
          class="w-full h-10 px-3 rounded-xl border border-rose-200 bg-white text-xs text-gray-900 focus:outline-none focus:border-rose-500"
        />
      </div>
    </div>

    <template #footer>
      <div class="pt-3 border-t border-gray-100 space-y-2">
        <button
          type="button"
          :disabled="confirmLoading"
          @click="emit('confirm')"
          class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-[#18492E] transition disabled:opacity-60 cursor-pointer"
        >
          <Check class="h-4 w-4" />
          <span>{{ confirmLoading ? 'Menyimpan...' : 'Ya, Dana Sudah Masuk (Lunas)' }}</span>
        </button>
        <button
          type="button"
          :disabled="confirmLoading"
          @click="handleRejectClick"
          class="w-full h-10 rounded-full border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-rose-100 transition disabled:opacity-60 cursor-pointer"
        >
          <X class="h-3.5 w-3.5" />
          <span>{{ inlineReject && showRejectForm ? 'Konfirmasi Tolak & Batalkan Order' : 'Tolak / Batalkan Order' }}</span>
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
