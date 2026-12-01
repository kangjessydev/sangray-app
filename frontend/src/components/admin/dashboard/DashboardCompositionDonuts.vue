<script setup lang="ts">
import { computed } from 'vue';
import { PieChart } from 'lucide-vue-next';
import type { AnalyticsBreakdownItem } from '@/utils/analyticsApi';

const props = defineProps<{
  paymentBreakdown: AnalyticsBreakdownItem[];
  fulfillmentBreakdown: AnalyticsBreakdownItem[];
}>();

const PALETTE = ['#0F3822', '#2E7D54', '#D97706', '#0284C7', '#6B7280'];
const RADIUS = 32;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

interface DonutSlice {
  code: string;
  label: string;
  orders: number;
  pct: number;
  color: string;
  dashArray: string;
  dashOffset: number;
}

function buildDonutSlices(items: AnalyticsBreakdownItem[]): {
  total: number;
  slices: DonutSlice[];
} {
  const valid = items.filter((i) => i.orders > 0);
  const total = valid.reduce((sum, i) => sum + i.orders, 0);
  if (total === 0) return { total: 0, slices: [] };

  let accumulated = 0;
  const slices: DonutSlice[] = valid.slice(0, 5).map((item, idx) => {
    const ratio = item.orders / total;
    const segLen = ratio * CIRCUMFERENCE;
    const offset = -accumulated;
    accumulated += segLen;
    return {
      code: item.code,
      label: item.label,
      orders: item.orders,
      pct: Math.round(ratio * 100),
      color: PALETTE[idx % PALETTE.length],
      dashArray: `${segLen} ${CIRCUMFERENCE - segLen}`,
      dashOffset: offset,
    };
  });

  return { total, slices };
}

const paymentDonut = computed(() => buildDonutSlices(props.paymentBreakdown));
const fulfillmentDonut = computed(() => buildDonutSlices(props.fulfillmentBreakdown));
</script>

<template>
  <section aria-label="Komposisi pesanan" class="grid grid-cols-1 sm:grid-cols-2 gap-3">
    <!-- Donut 1: Metode Pembayaran -->
    <div class="bg-white rounded-3xl border border-gray-100 shadow-2xs p-4 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="text-xs font-black text-gray-900">Metode Pembayaran</h3>
        <span class="text-[10px] font-bold text-gray-400 tabular-nums">
          {{ paymentDonut.total }} trx
        </span>
      </div>

      <div
        v-if="paymentDonut.total === 0"
        class="py-5 flex flex-col items-center justify-center text-center gap-1"
      >
        <PieChart class="h-5 w-5 text-gray-300" aria-hidden="true" />
        <p class="text-[11px] text-gray-400">Belum ada transaksi</p>
      </div>

      <div v-else class="flex items-center gap-3">
        <svg
          viewBox="0 0 84 84"
          width="84"
          height="84"
          class="shrink-0 -rotate-90"
          role="img"
          aria-label="Diagram donut metode pembayaran"
        >
          <circle
            cx="42"
            cy="42"
            :r="RADIUS"
            fill="none"
            stroke="#EEF2F0"
            stroke-width="12"
          />
          <circle
            v-for="s in paymentDonut.slices"
            :key="s.code"
            cx="42"
            cy="42"
            :r="RADIUS"
            fill="none"
            :stroke="s.color"
            stroke-width="12"
            :stroke-dasharray="s.dashArray"
            :stroke-dashoffset="s.dashOffset"
          />
        </svg>

        <ul class="flex-1 min-w-0 space-y-1.5">
          <li
            v-for="s in paymentDonut.slices"
            :key="s.code"
            class="flex items-center justify-between gap-2 text-[11px]"
          >
            <span class="flex items-center gap-1.5 min-w-0">
              <span
                class="h-2.5 w-2.5 rounded-full shrink-0"
                :style="{ backgroundColor: s.color }"
              />
              <span class="font-semibold text-gray-700 truncate">{{ s.label }}</span>
            </span>
            <span class="font-black text-gray-900 tabular-nums shrink-0">{{ s.pct }}%</span>
          </li>
        </ul>
      </div>
    </div>

    <!-- Donut 2: Delivery vs Pickup -->
    <div class="bg-white rounded-3xl border border-gray-100 shadow-2xs p-4 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="text-xs font-black text-gray-900">Tipe Pemenuhan</h3>
        <span class="text-[10px] font-bold text-gray-400 tabular-nums">
          {{ fulfillmentDonut.total }} trx
        </span>
      </div>

      <div
        v-if="fulfillmentDonut.total === 0"
        class="py-5 flex flex-col items-center justify-center text-center gap-1"
      >
        <PieChart class="h-5 w-5 text-gray-300" aria-hidden="true" />
        <p class="text-[11px] text-gray-400">Belum ada transaksi</p>
      </div>

      <div v-else class="flex items-center gap-3">
        <svg
          viewBox="0 0 84 84"
          width="84"
          height="84"
          class="shrink-0 -rotate-90"
          role="img"
          aria-label="Diagram donut tipe pemenuhan"
        >
          <circle
            cx="42"
            cy="42"
            :r="RADIUS"
            fill="none"
            stroke="#EEF2F0"
            stroke-width="12"
          />
          <circle
            v-for="s in fulfillmentDonut.slices"
            :key="s.code"
            cx="42"
            cy="42"
            :r="RADIUS"
            fill="none"
            :stroke="s.color"
            stroke-width="12"
            :stroke-dasharray="s.dashArray"
            :stroke-dashoffset="s.dashOffset"
          />
        </svg>

        <ul class="flex-1 min-w-0 space-y-1.5">
          <li
            v-for="s in fulfillmentDonut.slices"
            :key="s.code"
            class="flex items-center justify-between gap-2 text-[11px]"
          >
            <span class="flex items-center gap-1.5 min-w-0">
              <span
                class="h-2.5 w-2.5 rounded-full shrink-0"
                :style="{ backgroundColor: s.color }"
              />
              <span class="font-semibold text-gray-700 truncate">{{ s.label }}</span>
            </span>
            <span class="font-black text-gray-900 tabular-nums shrink-0">
              {{ s.pct }}% ({{ s.orders }})
            </span>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>
