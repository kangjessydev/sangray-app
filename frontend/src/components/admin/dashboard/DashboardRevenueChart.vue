<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { BarChart3 } from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import type { AnalyticsRange, AnalyticsRevenuePoint } from '@/utils/analyticsApi';

const props = defineProps<{
  range: AnalyticsRange;
  series: AnalyticsRevenuePoint[];
  loading?: boolean;
}>();

const selectedIdx = ref<number | null>(null);

watch(
  () => [props.range, props.series.length] as const,
  () => {
    selectedIdx.value = null;
  },
);

const parsedSeries = computed(() =>
  props.series.map((pt) => {
    const revNum = Number(pt.revenue || '0');
    return {
      ...pt,
      revNum: Number.isFinite(revNum) && revNum > 0 ? revNum : 0,
    };
  }),
);

const maxRevenue = computed(() => {
  let max = 0;
  for (const pt of parsedSeries.value) {
    if (pt.revNum > max) max = pt.revNum;
  }
  return max;
});

const hasAnyData = computed(() =>
  parsedSeries.value.some((pt) => pt.revNum > 0 || pt.orders > 0),
);

const activePoint = computed(() => {
  if (selectedIdx.value !== null && parsedSeries.value[selectedIdx.value]) {
    return parsedSeries.value[selectedIdx.value];
  }
  if (!hasAnyData.value) return null;
  // Default sorot titik terakhir yang punya nilai, atau titik terakhir
  for (let i = parsedSeries.value.length - 1; i >= 0; i -= 1) {
    if (parsedSeries.value[i].revNum > 0 || parsedSeries.value[i].orders > 0) {
      return parsedSeries.value[i];
    }
  }
  return parsedSeries.value[parsedSeries.value.length - 1] ?? null;
});

function barHeightPct(revNum: number): number {
  if (maxRevenue.value <= 0 || revNum <= 0) return 0;
  return Math.max(8, Math.round((revNum / maxRevenue.value) * 100));
}

function shouldShowXAxisLabel(index: number, total: number): boolean {
  if (total <= 7) return true;
  if (total <= 24) return index % 4 === 0 || index === total - 1;
  return index % 5 === 0 || index === total - 1;
}

const rangeSubtitle = computed(() => {
  if (props.range === 'today') return 'Per jam hari ini (WIB)';
  if (props.range === '30d') return '30 hari terakhir (WIB)';
  return '7 hari terakhir (WIB)';
});
</script>

<template>
  <section
    aria-labelledby="revenue-chart-heading"
    class="bg-white rounded-3xl border border-gray-100 shadow-2xs p-4 space-y-3"
  >
    <div class="flex items-start justify-between gap-2">
      <div>
        <h2 id="revenue-chart-heading" class="text-sm font-black text-gray-900">
          Tren Omzet
        </h2>
        <p class="text-[11px] font-medium text-gray-500">{{ rangeSubtitle }}</p>
      </div>

      <div v-if="activePoint" class="text-right">
        <p class="text-xs font-black text-[#0F3822] tabular-nums">
          {{ formatRupiah(activePoint.revenue) }}
        </p>
        <p class="text-[10px] font-semibold text-gray-500 tabular-nums">
          {{ activePoint.label }} • {{ activePoint.orders }} pesanan
        </p>
      </div>
    </div>

    <div v-if="loading && series.length === 0" class="h-36 rounded-2xl bg-gray-100 animate-pulse" />

    <div
      v-else-if="!hasAnyData"
      class="h-36 rounded-2xl bg-[#F7FAF8] border border-dashed border-[#D5E0D8] flex flex-col items-center justify-center text-center px-4 gap-1.5"
    >
      <BarChart3 class="h-6 w-6 text-gray-400" aria-hidden="true" />
      <p class="text-xs font-bold text-gray-700">Belum ada omzet pada periode ini</p>
      <p class="text-[11px] text-gray-500">
        Grafik akan terisi otomatis setelah ada pesanan selesai.
      </p>
    </div>

    <div v-else class="space-y-1.5">
      <!-- Bar Chart Interaktif (Tap/Klik untuk detail) -->
      <div class="h-36 pt-2 flex items-end gap-1" role="list" aria-label="Grafik batang tren omzet">
        <button
          v-for="(pt, idx) in parsedSeries"
          :key="pt.bucket"
          type="button"
          :aria-label="`${pt.label}: ${formatRupiah(pt.revenue)}, ${pt.orders} pesanan`"
          @click="selectedIdx = idx"
          class="flex-1 h-full flex flex-col justify-end items-center group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] rounded-lg"
        >
          <span
            class="w-full max-w-[26px] rounded-t-lg transition-[opacity,background-color] duration-150"
            :class="
              activePoint?.bucket === pt.bucket
                ? 'bg-[#0F3822]'
                : pt.revNum > 0
                  ? 'bg-[#1B5E3B]/45 group-hover:bg-[#1B5E3B]/75'
                  : 'bg-gray-100'
            "
            :style="{ height: pt.revNum > 0 ? `${barHeightPct(pt.revNum)}%` : '4px' }"
          />
        </button>
      </div>

      <!-- Label Sumbu X -->
      <div class="flex items-center justify-between gap-1 pt-1 border-t border-gray-100">
        <span
          v-for="(pt, idx) in parsedSeries"
          :key="`lbl-${pt.bucket}`"
          class="flex-1 text-center text-[9px] font-semibold text-gray-400 tabular-nums truncate"
        >
          {{ shouldShowXAxisLabel(idx, parsedSeries.length) ? pt.label : '' }}
        </span>
      </div>
    </div>
  </section>
</template>
