<script setup lang="ts">
import { Banknote, ZoomIn } from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import {
  getAdminPaymentMethodText,
  getPaymentStatusBadgeClass,
  getPaymentStatusLabel,
  isPayOnFulfillmentOrder,
} from '@/utils/adminOrderHelpers';

defineProps<{
  order: any;
  totalDiscount: number;
  parsedNoteAndCod: {
    cleanNote: string;
    isExactCash: boolean;
    codPaidAmount: number | null;
    codChangeAmount: number;
  };
  paymentProofUrl: string | null;
}>();

const emit = defineEmits<{
  zoomProof: [];
}>();
</script>

<template>
  <section class="bg-white rounded-3xl border border-gray-200/80 p-4 shadow-sm space-y-3 text-xs">
    <div class="flex items-center justify-between gap-2 pb-2.5 border-b border-gray-100">
      <div class="flex items-center gap-2">
        <Banknote class="h-4 w-4 text-[#0F3822]" />
        <span class="font-extrabold text-gray-900">{{ getAdminPaymentMethodText(order.paymentMethodCodeSnapshot) }}</span>
      </div>
      <span
        :class="[
          'px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase',
          getPaymentStatusBadgeClass(order.paymentStatus, order.paymentMethodCodeSnapshot),
        ]"
      >
        {{ getPaymentStatusLabel(order.paymentStatus, order.paymentMethodCodeSnapshot) }}
      </span>
    </div>

    <div class="space-y-2">
      <div class="flex justify-between text-gray-600">
        <span>Subtotal Menu</span>
        <span class="tabular-nums font-medium text-gray-900">{{ formatRupiah(order.subtotal || 0) }}</span>
      </div>
      <div v-if="Number(order.deliveryFee || 0) > 0" class="flex justify-between text-gray-600">
        <span>Ongkos Kirim</span>
        <span class="tabular-nums font-medium text-gray-900">{{ formatRupiah(order.deliveryFee) }}</span>
      </div>
      <div v-if="totalDiscount > 0" class="flex justify-between text-emerald-700">
        <span>Diskon</span>
        <span class="tabular-nums font-semibold">-{{ formatRupiah(totalDiscount) }}</span>
      </div>
    </div>

    <div class="flex justify-between items-center pt-2.5 border-t border-gray-100 text-sm font-black text-gray-900">
      <span>Total Tagihan</span>
      <span class="tabular-nums text-[#0F3822]">{{ formatRupiah(order.totalAmount || 0) }}</span>
    </div>

    <!-- Rincian Pecahan & Kembalian COD -->
    <div
      v-if="isPayOnFulfillmentOrder(order)"
      class="rounded-2xl bg-[#F7FAF8] border border-gray-200/70 p-3 space-y-1.5"
    >
      <template v-if="parsedNoteAndCod.codPaidAmount">
        <div class="flex items-center justify-between gap-2 text-gray-600">
          <span>Uang Pelanggan</span>
          <span class="font-bold text-gray-900 tabular-nums">
            {{ formatRupiah(parsedNoteAndCod.codPaidAmount) }}
          </span>
        </div>
        <div class="flex items-center justify-between gap-2">
          <span class="font-bold text-gray-800">Siapkan Kembalian</span>
          <span
            v-if="parsedNoteAndCod.codChangeAmount > 0"
            class="px-2.5 py-0.5 rounded-full bg-[#0F3822] text-white font-bold tabular-nums"
          >
            {{ formatRupiah(parsedNoteAndCod.codChangeAmount) }}
          </span>
          <span v-else class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#0F3822] font-bold">
            Uang Pas
          </span>
        </div>
      </template>
      <template v-else-if="parsedNoteAndCod.isExactCash">
        <div class="flex items-center justify-between gap-2">
          <span class="font-bold text-gray-800">Siapkan Kembalian</span>
          <span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#0F3822] font-bold">Uang Pas</span>
        </div>
      </template>
      <div v-else class="flex items-center justify-between gap-2 text-gray-500">
        <span>Uang Pelanggan</span>
        <span class="italic">Belum dicatat</span>
      </div>
    </div>

    <!-- Ringkasan & Preview Bukti Transfer Non-COD -->
    <div
      v-if="paymentProofUrl || order.status === 'awaiting_payment' || (order.paymentStatus !== 'paid' && !isPayOnFulfillmentOrder(order))"
      class="rounded-2xl border border-dashed border-gray-300 bg-gray-50/70 p-3 space-y-2"
    >
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11px] font-bold text-gray-700">Bukti Transfer / Mutasi</span>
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
        @click="emit('zoomProof')"
        aria-label="Perbesar bukti pembayaran"
        class="group relative w-full overflow-hidden rounded-xl bg-white border border-gray-200 cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F3822]"
      >
        <img
          :src="paymentProofUrl"
          :alt="`Bukti bayar ${order.orderNumber}`"
          width="480"
          height="240"
          class="w-full max-h-40 object-contain transition-transform duration-200 group-hover:scale-[1.02]"
        />
      </button>
      <p v-else class="text-[11px] text-gray-500 leading-relaxed">
        Belum ada file bukti unggahan. Periksa mutasi rekening atau riwayat QRIS masuk secara manual sebelum konfirmasi.
      </p>
    </div>
  </section>
</template>
