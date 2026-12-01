<script setup lang="ts">
import { computed } from 'vue';
import { Check, ChevronRight, ReceiptText, RotateCcw, Star } from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import { getAdminPaymentMethodText } from '@/utils/adminOrderHelpers';
import { getV2OrderStatusMeta, safeFormatElapsedTime } from '@/utils/orderHelper';
import type { V2OrderReview } from '@/utils/orderReviewStorage';
import {
  getCompactOrderItemsText,
  getHistoryTotalItems,
  getOrderSavingsTotal,
  type V2OrderRecord,
} from '@/composables/useOrdersHistory';

const props = defineProps<{
  order: V2OrderRecord;
  review: V2OrderReview | null;
  isReordered: boolean;
}>();

const emit = defineEmits<{
  'go-invoice': [order: V2OrderRecord];
  'go-detail': [order: V2OrderRecord];
  reorder: [order: V2OrderRecord];
  'open-review': [order: V2OrderRecord, star: number];
}>();

const statusMeta = computed(() => getV2OrderStatusMeta(props.order));
const isCancelledOrExpired = computed(() => {
  const status = String(props.order.status || '').trim().toLowerCase();
  return statusMeta.value.isCancelled || status === 'cancelled' || status === 'payment_expired';
});
const summaryTitle = computed(() => getCompactOrderItemsText(props.order));
const totalItems = computed(() => getHistoryTotalItems(props.order));
const savingsTotal = computed(() => getOrderSavingsTotal(props.order));
const paymentMethodLabel = computed(
  () =>
    props.order.paymentMethodSnapshot?.name?.trim() ||
    getAdminPaymentMethodText(props.order.paymentMethodCodeSnapshot),
);

const cancelInfoText = computed(() => {
  if (!isCancelledOrExpired.value) return '';
  if (props.order.paymentStatus === 'refunded') return 'Dana dikembalikan';
  if (props.order.cancellationReason === 'payment_expired') {
    return 'Batas waktu pembayaran berakhir';
  }
  if (props.order.cancellationReason) {
    return `Alasan: ${props.order.cancellationReason}`;
  }
  return '';
});
</script>

<template>
  <article class="rounded-2xl bg-white border border-gray-200/80 p-4 shadow-2xs space-y-3.5">
    <!-- 1. Header 2-Tingkat Anti-Overflow 360px -->
    <div class="space-y-1">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 min-w-0 flex-wrap">
          <span
            class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap"
            :class="statusMeta.badgeClass"
          >
            {{ statusMeta.label }}
          </span>
          <span
            v-if="order.status === 'completed' && review"
            class="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 text-[10px] font-extrabold tabular-nums whitespace-nowrap"
          >
            ★ {{ review.rating }}.0
          </span>
        </div>

        <span class="text-[11px] font-medium text-gray-400 shrink-0 whitespace-nowrap tabular-nums">
          {{ safeFormatElapsedTime(order.createdAt) }}
        </span>
      </div>

      <div class="flex items-center gap-2 text-[11px] text-gray-500 truncate tabular-nums">
        <span class="font-mono font-bold text-gray-600 shrink-0">#{{ order.orderNumber }}</span>
        <span class="truncate">{{ order.orderType === 'delivery' ? 'Pesan Antar' : 'Ambil Sendiri' }}</span>
      </div>
    </div>

    <!-- 2. Ringkasan Menu & Harga (Tanpa Kotak Placeholder Ikon Kosong) -->
    <div class="flex items-start gap-3">
      <div v-if="order.items[0]?.imageUrl" class="relative shrink-0">
        <img
          :src="order.items[0].imageUrl"
          :alt="summaryTitle"
          width="48"
          height="48"
          loading="lazy"
          class="h-12 w-12 rounded-xl object-cover bg-gray-100 border border-gray-100"
        />
        <span
          v-if="totalItems > 1"
          class="absolute -top-1.5 -right-1.5 h-5 min-w-5 px-1 rounded-full bg-[#0F3822] text-white text-[10px] font-black flex items-center justify-center ring-2 ring-white tabular-nums"
        >
          {{ totalItems }}
        </span>
      </div>

      <div class="min-w-0 flex-1 space-y-1">
        <p class="text-xs font-bold text-gray-900 leading-snug line-clamp-2">
          {{ summaryTitle }}
        </p>

        <div class="flex items-center flex-wrap gap-2 text-[11px] text-gray-500">
          <span
            class="font-black tabular-nums shrink-0 whitespace-nowrap"
            :class="isCancelledOrExpired ? 'text-gray-400 line-through' : 'text-gray-900'"
          >
            {{ formatRupiah(order.totalAmount ?? 0) }}
          </span>
          <span
            v-if="!isCancelledOrExpired && order.status === 'completed' && savingsTotal > 0"
            class="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-[#0F3822] text-[10px] font-extrabold tabular-nums shrink-0 whitespace-nowrap"
          >
            Hemat {{ formatRupiah(savingsTotal) }}
          </span>
          <span class="truncate text-gray-400">{{ paymentMethodLabel }}</span>
        </div>

        <p
          v-if="cancelInfoText"
          class="text-[11px] leading-snug"
          :class="order.paymentStatus === 'refunded' ? 'text-sky-700 font-semibold' : 'text-gray-500 line-clamp-1'"
        >
          {{ cancelInfoText }}
        </p>
      </div>
    </div>

    <!-- 3. Tombol Aksi (Hirarki Baymard: Pesan Lagi = CTA Utama) -->
    <div class="grid grid-cols-2 gap-2.5">
      <button
        v-if="isCancelledOrExpired"
        type="button"
        @click="emit('go-detail', order)"
        class="h-11 px-3 rounded-full bg-white border border-gray-200/90 text-gray-700 text-xs font-bold inline-flex items-center justify-center gap-1 hover:bg-gray-50 active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
      >
        <span>Lihat Detail</span>
        <ChevronRight class="h-3.5 w-3.5 stroke-[2.2]" aria-hidden="true" />
      </button>

      <button
        v-else
        type="button"
        @click="emit('go-invoice', order)"
        class="h-11 px-3 rounded-full bg-white border border-gray-200/90 text-gray-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-gray-50 active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
      >
        <ReceiptText class="h-3.5 w-3.5 stroke-[2.2]" aria-hidden="true" />
        <span>Struk</span>
      </button>

      <button
        type="button"
        @click="emit('reorder', order)"
        class="h-11 px-3 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-[background-color,border-color,color,transform] duration-150 cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
        :class="isReordered
          ? 'bg-[#0F3822] text-white'
          : 'bg-[#EAF1EC] text-[#0F3822] hover:bg-[#DCE8E0]'"
      >
        <Check v-if="isReordered" class="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
        <RotateCcw v-else class="h-3.5 w-3.5 stroke-[2.2]" aria-hidden="true" />
        <span>{{ isReordered ? 'Ditambahkan' : 'Pesan Lagi' }}</span>
      </button>
    </div>

    <!-- 4. Ringkasan Ulasan Tersimpan -->
    <div
      v-if="order.status === 'completed' && review && (review.tags.length > 0 || review.comment)"
      class="rounded-xl bg-[#F7FAF8] border border-gray-200/70 p-3 space-y-1.5"
    >
      <div v-if="review.tags.length > 0" class="flex flex-wrap gap-1.5">
        <span
          v-for="tag in review.tags"
          :key="tag"
          class="px-2 py-0.5 rounded-full bg-white border border-gray-200/80 text-[10px] font-bold text-[#0F3822]"
        >
          {{ tag }}
        </span>
      </div>
      <p v-if="review.comment" class="text-[11px] text-gray-600 line-clamp-2 leading-relaxed">
        “{{ review.comment }}”
      </p>
    </div>

    <!-- 5. Rating Bintang Cepat 1-5 (Belum Diulas, Muat Nyaman di 360px) -->
    <div
      v-if="order.status === 'completed' && !review"
      class="rounded-xl bg-[#FDF8EE] border border-amber-200/80 px-3 py-1.5 flex items-center justify-between gap-2"
    >
      <span class="text-xs font-extrabold text-[#0F3822] shrink-0">
        Beri ulasan
      </span>
      <div
        class="flex items-center gap-0.5"
        role="group"
        aria-label="Beri rating cepat 1 sampai 5 bintang"
      >
        <button
          v-for="star in 5"
          :key="star"
          type="button"
          @click="emit('open-review', order, star)"
          :aria-label="`Beri ${star} bintang untuk pesanan #${order.orderNumber}`"
          class="min-h-[44px] w-9 rounded-xl flex items-center justify-center text-amber-400 hover:bg-amber-100/70 active:scale-90 transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <Star class="h-5 w-5 fill-amber-100 text-amber-400 hover:fill-amber-400 hover:text-amber-500 transition-colors duration-150" aria-hidden="true" />
        </button>
      </div>
    </div>
  </article>
</template>
