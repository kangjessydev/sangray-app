<script setup lang="ts">
import { Check, Printer } from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import {
  formatCancellationReason,
  getCompletionNote,
  getServiceBadgeLabel,
} from '@/utils/adminOrderHelpers';

defineProps<{
  order: any;
}>();

const emit = defineEmits<{
  (e: 'open-detail', order: any): void;
  (e: 'open-print', order: any): void;
}>();

function getCardLeftBorderClass(status: string): string {
  switch (status) {
    case 'awaiting_payment':
      return 'border-l-rose-400';
    case 'placed':
      return 'border-l-[#0F3822]';
    case 'confirmed':
    case 'preparing':
      return 'border-l-amber-500';
    case 'ready':
    case 'delivering':
      return 'border-l-emerald-500';
    case 'cancelled':
      return 'border-l-rose-500';
    default:
      return 'border-l-gray-300';
  }
}
</script>

<template>
  <article
    role="button"
    tabindex="0"
    @click="emit('open-detail', order)"
    @keydown.enter.self.prevent="emit('open-detail', order)"
    @keydown.space.self.prevent="emit('open-detail', order)"
    class="rounded-2xl bg-white border border-gray-200/80 border-l-4 p-3.5 shadow-2xs space-y-2 cursor-pointer hover:border-gray-300 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A32]/30"
    :class="getCardLeftBorderClass(order.status)"
  >
    <div class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-2 min-w-0">
        <span class="font-mono text-[11px] font-semibold text-gray-500 whitespace-nowrap">
          {{ order.orderNumber }}
        </span>
        <span
          v-if="order.status === 'cancelled'"
          class="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-bold shrink-0"
        >
          Dibatalkan
        </span>
        <span
          v-else
          class="px-2 py-0.5 rounded-full bg-emerald-50 text-[#0F3822] text-[10px] font-bold shrink-0 inline-flex items-center gap-1"
        >
          <Check class="h-2.5 w-2.5" />
          <span>Selesai</span>
        </span>
      </div>
      <span
        class="text-xs font-black tabular-nums shrink-0"
        :class="order.status === 'cancelled' ? 'text-gray-400 line-through' : 'text-gray-900'"
      >
        {{ formatRupiah(order.totalAmount) }}
      </span>
    </div>

    <div class="flex items-center justify-between gap-2">
      <p class="text-xs text-gray-600 truncate">
        <strong class="font-bold text-gray-900">{{ order.customerName }}</strong>
        • {{ getServiceBadgeLabel(order) }}
      </p>
      <button
        type="button"
        @click.stop="emit('open-print', order)"
        aria-label="Cetak struk"
        class="h-7 w-7 rounded-full border border-gray-200 text-gray-600 flex items-center justify-center hover:bg-gray-50 cursor-pointer shrink-0"
      >
        <Printer class="h-3.5 w-3.5" />
      </button>
    </div>

    <div
      v-if="order.status === 'cancelled'"
      class="rounded-xl bg-rose-50/70 border border-rose-200/70 px-3 py-2 text-[11px] text-rose-800"
    >
      <strong class="font-bold">Alasan Batal:</strong>
      {{ formatCancellationReason(order.cancellationReason || order.cancelReason) }}
    </div>
    <p v-else-if="getCompletionNote(order)" class="text-[11px] text-emerald-700 flex items-center gap-1.5">
      <Check class="h-3 w-3 shrink-0" />
      <span class="truncate">{{ getCompletionNote(order) }}</span>
    </p>
  </article>
</template>
