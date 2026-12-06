<script setup lang="ts">
import { Check, CheckCircle2 } from 'lucide-vue-next';
import {
  formatCancellationReason,
  getCompletionNote,
  parseDeliveryAddress,
} from '@/utils/adminOrderHelpers';
import { safeFormatTimeWib } from '@/utils/orderHelper';

defineProps<{
  historyOrders: any[];
  completedCodSummary?: { count: number; total: number };
}>();
</script>

<template>
  <div
    v-if="historyOrders.length === 0"
    class="rounded-2xl bg-white border border-gray-200/80 p-8 text-center shadow-2xs"
  >
    <div class="h-12 w-12 rounded-2xl bg-[#F3F7F4] text-[#0F3822] mx-auto flex items-center justify-center mb-3">
      <CheckCircle2 class="h-6 w-6" aria-hidden="true" />
    </div>
    <h2 class="text-sm font-black text-gray-900">Belum ada riwayat pengantaran</h2>
    <p class="text-xs text-gray-500 mt-1">Riwayat pengantaran selesai atau dibatalkan akan tercatat di sini.</p>
  </div>

  <div v-else class="space-y-3">
    <article
      v-for="order in historyOrders"
      :key="order.id"
      class="rounded-2xl bg-white border border-gray-200/80 border-l-4 p-3.5 shadow-2xs space-y-1.5"
      :class="order.status === 'cancelled' ? 'border-l-rose-500' : 'border-l-gray-300'"
    >
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <span class="font-mono text-xs font-black text-gray-900 truncate">{{ order.orderNumber }}</span>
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
            <Check class="h-2.5 w-2.5" aria-hidden="true" />
            <span>Selesai Diantar</span>
          </span>
        </div>
        <span class="text-[11px] font-semibold text-gray-500 tabular-nums shrink-0">
          {{ safeFormatTimeWib(order.completedAt || order.cancelledAt || order.updatedAt) || '-' }}
        </span>
      </div>

      <div class="space-y-0.5">
        <p class="text-xs font-bold text-gray-900 truncate">{{ order.customerName }}</p>
        <p class="text-[11px] text-gray-600 line-clamp-2 leading-snug">
          {{ parseDeliveryAddress(order.deliveryAddress).address }}
        </p>
      </div>

      <div
        v-if="order.status === 'cancelled'"
        class="rounded-xl bg-rose-50/70 border border-rose-200/70 px-3 py-2 text-[11px] text-rose-800"
      >
        <strong class="font-bold">Alasan Batal:</strong>
        {{ formatCancellationReason(order) }}
      </div>
      <p
        v-else-if="getCompletionNote(order)"
        class="text-[11px] text-emerald-700 flex items-center gap-1.5 pt-0.5"
      >
        <Check class="h-3 w-3 shrink-0" aria-hidden="true" />
        <span class="truncate">{{ getCompletionNote(order) }}</span>
      </p>
    </article>
  </div>
</template>
