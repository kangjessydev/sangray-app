<script setup lang="ts">
import { Download, Printer, X } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';
import { formatRupiah } from '@/api/client';
import { useToastStore } from '@/stores/toast';
import {
  buildOrderReceiptText,
  getAdminPaymentMethodText,
  getPaymentStatusLabel,
} from '@/utils/adminOrderHelpers';

const props = withDefaults(
  defineProps<{
    open: boolean;
    order: any | null;
    inputId?: string;
  }>(),
  {
    inputId: 'receipt-sheet',
  },
);

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
}>();

const toastStore = useToastStore();

function handleDirectPrint() {
  window.print();
}

function handleDownloadReceipt() {
  const order = props.order;
  if (!order) return;
  const content = buildOrderReceiptText(order, formatRupiah);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Struk-${order.orderNumber}.txt`;
  a.click();
  URL.revokeObjectURL(url);
  toastStore.success(`Struk #${order.orderNumber} diunduh`);
}
</script>

<template>
  <BottomSheet
    :open="open"
    title="Cetak & Unduh Struk"
    :description="`Pesanan #${order?.orderNumber ?? ''} • ${order?.customerName ?? ''}`"
    max-height-class="max-h-[88vh]"
    content-class="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
    @update:open="emit('update:open', $event)"
  >
    <template #header="{ close }">
      <div class="flex items-start justify-between gap-3 pb-3 border-b border-gray-100">
        <div class="flex items-start gap-3 min-w-0">
          <div class="h-10 w-10 rounded-2xl bg-[#EAF2EC] text-[#0F3822] flex items-center justify-center shrink-0">
            <Printer class="h-5 w-5" />
          </div>
          <div class="min-w-0">
            <p class="text-base font-black text-gray-900">Cetak &amp; Unduh Struk</p>
            <p class="text-xs text-gray-500 mt-0.5 tabular-nums">
              Pesanan #{{ order?.orderNumber }} • {{ order?.customerName }}
            </p>
          </div>
        </div>

        <button
          type="button"
          @click="close"
          aria-label="Tutup menu cetak"
          class="h-8 w-8 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center hover:bg-gray-200 transition cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <X class="h-4 w-4" />
        </button>
      </div>
    </template>

    <div v-if="order" class="py-4 space-y-4">
      <!-- Preview Struk Mini -->
      <div class="rounded-2xl bg-[#F7FAF8] border border-gray-200/80 p-3.5 space-y-2 text-xs">
        <div class="flex items-center justify-between font-bold text-gray-900">
          <span>Total Tagihan</span>
          <span class="text-sm text-[#0F3822] tabular-nums">{{ formatRupiah(order.totalAmount || 0) }}</span>
        </div>
        <div class="flex items-center justify-between text-[11px] text-gray-500">
          <span>{{ getAdminPaymentMethodText(order.paymentMethodCodeSnapshot) }}</span>
          <span class="font-bold">{{ getPaymentStatusLabel(order.paymentStatus, order.paymentMethodCodeSnapshot) }}</span>
        </div>
      </div>

      <!-- Tombol Cetak & Unduh -->
      <div class="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          @click="handleDirectPrint"
          class="h-11 rounded-full bg-[#0F3822] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 hover:bg-[#18492E] transition cursor-pointer"
        >
          <Printer class="h-4 w-4" />
          <span>Cetak / PDF</span>
        </button>

        <button
          type="button"
          @click="handleDownloadReceipt"
          class="h-11 rounded-full bg-[#EEF3EF] text-gray-900 text-xs font-extrabold flex items-center justify-center gap-1.5 hover:bg-[#E2EAE4] transition cursor-pointer"
        >
          <Download class="h-4 w-4" />
          <span>Unduh Struk</span>
        </button>
      </div>
    </div>
  </BottomSheet>
</template>
