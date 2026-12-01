<script setup lang="ts">
import { computed } from 'vue';
import {
  Bike,
  ChevronRight,
  CreditCard,
  Store,
} from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import { getAdminPaymentMethodText } from '@/utils/adminOrderHelpers';
import {
  getPickupVerificationCode,
  getV2OrderStatusMeta,
  getV2OrderStepper,
} from '@/utils/orderHelper';
import {
  getCompactOrderItemsText,
  getHistoryTotalItems,
  getOrderEstimateText,
  type V2OrderRecord,
} from '@/composables/useOrdersHistory';

const props = defineProps<{
  order: V2OrderRecord;
}>();

const emit = defineEmits<{
  'go-action': [order: V2OrderRecord];
}>();

const statusMeta = computed(() => getV2OrderStatusMeta(props.order));
const isUnpaid = computed(() => statusMeta.value.code === 'awaiting_payment');
const isVerifying = computed(() => statusMeta.value.code === 'awaiting_verification');
const isPickupReady = computed(
  () => props.order.status === 'ready' && props.order.orderType === 'pickup',
);
const pickupCode = computed(() => getPickupVerificationCode(props.order.orderNumber));
const stepper = computed(() => getV2OrderStepper(props.order));
const estimateText = computed(() => getOrderEstimateText(props.order));
const compactItemsText = computed(() => getCompactOrderItemsText(props.order));
const totalItems = computed(() => getHistoryTotalItems(props.order));
const paymentMethodLabel = computed(
  () =>
    props.order.paymentMethodSnapshot?.name?.trim() ||
    getAdminPaymentMethodText(props.order.paymentMethodCodeSnapshot),
);

const trackingLink = computed(() => ({
  path: `/tracking/${encodeURIComponent(props.order.orderNumber)}`,
  query: props.order.accessToken ? { t: props.order.accessToken } : undefined,
}));
</script>

<template>
  <!-- Varian A: Menunggu Pembayaran (1-satunya CTA Solid Primary di layar) -->
  <article
    v-if="isUnpaid"
    class="rounded-2xl bg-white border border-rose-200/80 p-4 shadow-2xs space-y-3"
  >
    <div class="flex items-center justify-between gap-2">
      <span
        class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap"
        :class="statusMeta.badgeClass"
      >
        {{ statusMeta.label }}
      </span>

      <span class="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 shrink-0 whitespace-nowrap">
        <Bike v-if="order.orderType === 'delivery'" class="h-3.5 w-3.5 stroke-[2]" aria-hidden="true" />
        <Store v-else class="h-3.5 w-3.5 stroke-[2]" aria-hidden="true" />
        <span>{{ order.orderType === 'delivery' ? 'Pesan Antar' : 'Ambil Sendiri' }}</span>
      </span>
    </div>

    <p class="text-xs font-semibold text-rose-700 leading-snug tabular-nums">
      {{ estimateText }}
    </p>

    <div class="border-t border-gray-100 pt-2.5 flex items-start justify-between gap-3">
      <div class="min-w-0 flex-1">
        <p class="text-xs font-bold text-gray-900 leading-snug line-clamp-2">
          {{ compactItemsText }}
        </p>
        <div class="flex items-center gap-2 mt-0.5 text-[11px] tabular-nums">
          <span class="font-medium text-gray-500 shrink-0">{{ totalItems }} item</span>
          <span class="truncate text-gray-400">{{ paymentMethodLabel }}</span>
        </div>
      </div>

      <div class="shrink-0 text-right">
        <span class="text-[10px] font-semibold text-gray-400 block">
          Total
        </span>
        <span class="text-sm font-black text-gray-900 tabular-nums whitespace-nowrap">
          {{ formatRupiah(order.totalAmount ?? 0) }}
        </span>
      </div>
    </div>

    <button
      type="button"
      @click="emit('go-action', order)"
      class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
    >
      <CreditCard class="h-3.5 w-3.5 stroke-[2.2]" aria-hidden="true" />
      <span>Bayar Sekarang</span>
    </button>
  </article>

  <!-- Varian B: Sedang Diproses / Siap / Diantar / Verifikasi (Seluruh Kartu 1-Tap ke Tracking) -->
  <RouterLink
    v-else
    :to="trackingLink"
    class="block rounded-2xl bg-white border border-gray-200/80 p-4 shadow-2xs space-y-3 hover:border-[#0F3822]/30 active:scale-[0.99] transition-[border-color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
  >
    <div class="flex items-center justify-between gap-2">
      <span
        class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap"
        :class="statusMeta.badgeClass"
      >
        {{ statusMeta.label }}
      </span>

      <span class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-gray-500 shrink-0 whitespace-nowrap">
        <Bike v-if="order.orderType === 'delivery'" class="h-3.5 w-3.5 stroke-[2]" aria-hidden="true" />
        <Store v-else class="h-3.5 w-3.5 stroke-[2]" aria-hidden="true" />
        <span>{{ order.orderType === 'delivery' ? 'Pesan Antar' : 'Ambil Sendiri' }}</span>
        <ChevronRight class="h-4 w-4 text-gray-400" aria-hidden="true" />
      </span>
    </div>

    <p class="text-xs font-semibold text-gray-800 leading-snug tabular-nums">
      {{ estimateText }}
    </p>

    <div v-if="!isVerifying" class="h-1 w-full rounded-full bg-gray-100 overflow-hidden" aria-hidden="true">
      <div
        class="h-full w-full rounded-full bg-[#0F3822] origin-left transition-transform duration-300"
        :style="{ transform: `scaleX(${Math.max(0.08, Math.min(1, stepper.progressPercent / 100))})` }"
      />
    </div>

    <div
      v-if="isPickupReady && pickupCode"
      class="rounded-xl bg-[#F0F5F2] border border-[#D5E3D8] px-3 py-2 flex items-center justify-between gap-2"
    >
      <span class="text-[11px] font-bold text-[#0F3822]">
        Kode Ambil di Kasir
      </span>
      <span class="font-mono text-base font-black tracking-[0.14em] text-[#0F3822] tabular-nums">
        {{ pickupCode }}
      </span>
    </div>

    <div class="border-t border-gray-100 pt-2.5 flex items-start justify-between gap-3">
      <div class="min-w-0 flex-1">
        <p class="text-xs font-bold text-gray-900 leading-snug line-clamp-2">
          {{ compactItemsText }}
        </p>
        <div class="flex items-center gap-2 mt-0.5 text-[11px] tabular-nums">
          <span class="font-medium text-gray-500 shrink-0">{{ totalItems }} item</span>
          <span class="truncate text-gray-400">{{ paymentMethodLabel }}</span>
        </div>
      </div>

      <div class="shrink-0 text-right">
        <span class="text-[10px] font-semibold text-gray-400 block">
          Total
        </span>
        <span class="text-sm font-black text-gray-900 tabular-nums whitespace-nowrap">
          {{ formatRupiah(order.totalAmount ?? 0) }}
        </span>
      </div>
    </div>
  </RouterLink>
</template>
