<script setup lang="ts">
import { Banknote, Check, CheckCircle2 } from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import {
  formatCancellationReason,
  getCompletionNote,
  parseDeliveryAddress,
} from '@/utils/adminOrderHelpers';

defineProps<{
  historyOrders: any[];
  completedCodSummary: { count: number; total: number };
}>();
</script>

<template>
  <div
    v-if="historyOrders.length === 0"
    class="rounded-3xl bg-white border border-gray-200/80 p-8 text-center shadow-2xs"
  >
    <div class="h-12 w-12 rounded-2xl bg-[#F3F7F4] text-[#0F3822] mx-auto flex items-center justify-center mb-3">
      <CheckCircle2 class="h-6 w-6" />
    </div>
    <h2 class="text-sm font-black text-gray-900">Belum ada riwayat pengantaran</h2>
    <p class="text-xs text-gray-500 mt-1">Riwayat pengantaran selesai atau dibatalkan akan tercatat di sini.</p>
  </div>

  <div v-else class="space-y-3">
    <!-- Rekap Setoran COD Terkumpul -->
    <div
      v-if="completedCodSummary.count > 0"
      class="rounded-2xl bg-[#0F3822] text-white p-3.5 flex items-center justify-between gap-3 shadow-sm"
    >
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="h-9 w-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
          <Banknote class="h-4 w-4 text-emerald-300" />
        </div>
        <div class="min-w-0">
          <p class="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
            Total Setoran COD Terkumpul
          </p>
          <p class="text-[11px] text-white/80 tabular-nums">
            Dari {{ completedCodSummary.count }} pengantaran tunai selesai
          </p>
        </div>
      </div>
      <span class="text-base font-black text-white tabular-nums shrink-0">
        {{ formatRupiah(completedCodSummary.total) }}
      </span>
    </div>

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
            <Check class="h-2.5 w-2.5" />
            <span>Selesai Diantar</span>
          </span>
        </div>
        <span
          class="text-xs font-black tabular-nums shrink-0"
          :class="order.status === 'cancelled' ? 'text-gray-400 line-through' : 'text-gray-900'"
        >
          {{ formatRupiah(order.totalAmount) }}
        </span>
      </div>
      <p class="text-xs text-gray-600 truncate">
        <strong class="font-bold text-gray-900">{{ order.customerName }}</strong>
        • {{ parseDeliveryAddress(order.deliveryAddress).address }}
      </p>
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
        <Check class="h-3 w-3 shrink-0" />
        <span class="truncate">{{ getCompletionNote(order) }}</span>
      </p>
    </article>
  </div>
</template>
