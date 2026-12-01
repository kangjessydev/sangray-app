<script setup lang="ts">
import { computed } from 'vue';
import { formatRupiah } from '@/api/client';
import { getAdminPaymentMethodText, getPaymentStatusLabel } from '@/utils/adminOrderHelpers';
import {
  extractItemizedOrderDiscounts,
  formatOrderItemModifiers,
  getPickupVerificationCode,
  safeFormatDateWib,
} from '@/utils/orderHelper';

const props = defineProps<{
  invoiceData: any;
  activeToken: string;
  outletName: string;
  outletAddress: string;
  parsedAddress: { address: string; landmark: string | null };
  parsedNote: {
    cleanNote: string;
    isExactCash: boolean;
    codPaidAmount: number | null;
    codChangeAmount: number;
  };
}>();

function toSafeNumber(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

const methodCode = computed(
  () =>
    props.invoiceData?.paymentMethodCodeSnapshot ||
    props.invoiceData?.paymentMethodCode ||
    '',
);

const isPickup = computed(() => (props.invoiceData?.orderType || 'delivery') === 'delivery' ? false : true);
const isPickupActive = computed(() => {
  const status = String(props.invoiceData?.status || '').toLowerCase();
  return isPickup.value && status !== 'completed' && status !== 'cancelled' && status !== 'payment_expired';
});
const pickupCode = computed(() => getPickupVerificationCode(props.invoiceData?.orderNumber));

const printStatusText = computed(() => {
  const status = String(props.invoiceData?.status || '').toLowerCase();
  const payStatus = String(props.invoiceData?.paymentStatus || '').toLowerCase();
  if (payStatus === 'refunded') return 'DIKEMBALIKAN';
  if (status === 'cancelled' || status === 'payment_expired') return 'DIBATALKAN';
  return getPaymentStatusLabel(props.invoiceData?.paymentStatus, methodCode.value);
});

const discountSummary = computed(() => extractItemizedOrderDiscounts(props.invoiceData));
</script>

<template>
  <section v-if="invoiceData" class="hidden print:block p-6 text-gray-900 font-sans text-xs space-y-4">
    <div class="border-b border-gray-300 pb-3 text-center">
      <h2 class="text-base font-black">{{ outletName }}</h2>
      <p class="text-[11px] text-gray-600">{{ outletAddress }}</p>
    </div>

    <div class="space-y-1">
      <div class="flex justify-between">
        <span>Nomor Pesanan</span>
        <span class="font-bold">#{{ invoiceData.orderNumber }}</span>
      </div>
      <div v-if="activeToken" class="flex justify-between">
        <span>Token Lacak</span>
        <span class="font-mono font-bold">{{ activeToken }}</span>
      </div>
      <div v-if="isPickupActive && pickupCode" class="flex justify-between">
        <span>Kode Ambil di Kasir</span>
        <span class="font-mono font-black">{{ pickupCode }}</span>
      </div>
      <div class="flex justify-between">
        <span>Status Pembayaran</span>
        <span class="font-bold">{{ printStatusText }}</span>
      </div>
      <div class="flex justify-between">
        <span>Tanggal</span>
        <span>{{ safeFormatDateWib(invoiceData.createdAt) }}</span>
      </div>
      <div class="flex justify-between">
        <span>Pemesan</span>
        <span>{{ invoiceData.customerName || 'Pelanggan' }} ({{ invoiceData.customerPhone || '-' }})</span>
      </div>
      <div v-if="!isPickup && parsedAddress.address" class="flex justify-between gap-4">
        <span>Alamat</span>
        <span class="text-right">{{ parsedAddress.address }}</span>
      </div>
      <div v-if="!isPickup && parsedAddress.landmark" class="flex justify-between gap-4">
        <span>Patokan</span>
        <span class="text-right">{{ parsedAddress.landmark }}</span>
      </div>
      <div v-if="parsedNote.isExactCash" class="flex justify-between">
        <span>COD</span>
        <span>Uang Pas</span>
      </div>
      <div v-else-if="parsedNote.codPaidAmount" class="flex justify-between">
        <span>COD Bayar</span>
        <span class="tabular-nums">{{ formatRupiah(parsedNote.codPaidAmount) }}</span>
      </div>
    </div>

    <div class="border-t border-b border-dashed border-gray-300 py-2.5 space-y-2">
      <div
        v-for="(item, idx) in invoiceData.items"
        :key="item.id || item.productId || idx"
        class="flex justify-between gap-2"
      >
        <div class="min-w-0">
          <span class="font-semibold">{{ item.quantity }}× {{ item.productNameSnapshot }}</span>
          <p v-if="formatOrderItemModifiers(item)" class="text-[10px] text-gray-600">
            {{ formatOrderItemModifiers(item) }}
          </p>
          <p v-if="item.note" class="text-[10px] text-gray-600">Catatan: {{ item.note }}</p>
        </div>
        <span class="tabular-nums font-semibold shrink-0">{{ formatRupiah(item.subtotal) }}</span>
      </div>

      <div v-if="parsedNote.cleanNote" class="pt-2 border-t border-gray-200 space-y-0.5">
        <span class="text-[10px] font-semibold text-gray-500 block">Catatan pesanan</span>
        <p class="text-[11px] text-gray-900">{{ parsedNote.cleanNote }}</p>
      </div>
    </div>

    <div class="space-y-1">
      <div class="flex justify-between">
        <span>Subtotal Menu</span>
        <span class="tabular-nums">{{ formatRupiah(invoiceData.subtotal ?? 0) }}</span>
      </div>
      <div v-if="!isPickup" class="flex justify-between">
        <span>Ongkos Kirim</span>
        <span class="tabular-nums">{{ formatRupiah(invoiceData.deliveryFee ?? 0) }}</span>
      </div>

      <template v-if="discountSummary.items.length > 0">
        <div v-for="disc in discountSummary.items" :key="disc.id" class="flex justify-between">
          <span>{{ disc.label }}</span>
          <span class="tabular-nums">-{{ formatRupiah(disc.amount) }}</span>
        </div>
      </template>
      <template v-else>
        <div v-if="toSafeNumber(invoiceData.productDiscountTotal) > 0" class="flex justify-between">
          <span>Diskon Produk</span>
          <span class="tabular-nums">-{{ formatRupiah(invoiceData.productDiscountTotal) }}</span>
        </div>
        <div v-if="toSafeNumber(invoiceData.deliveryDiscount) > 0" class="flex justify-between">
          <span>Diskon Ongkir</span>
          <span class="tabular-nums">-{{ formatRupiah(invoiceData.deliveryDiscount) }}</span>
        </div>
      </template>

      <div class="flex justify-between text-sm font-black pt-1.5 border-t border-gray-200">
        <span>Total ({{ getAdminPaymentMethodText(methodCode) }})</span>
        <span class="tabular-nums">{{ formatRupiah(invoiceData.totalAmount ?? 0) }}</span>
      </div>
    </div>
  </section>
</template>
