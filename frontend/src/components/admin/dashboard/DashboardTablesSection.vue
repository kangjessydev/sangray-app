<script setup lang="ts">
import { ArrowRight, Award, ReceiptText } from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import type {
  AnalyticsRecentOrder,
  AnalyticsTopProduct,
} from '@/utils/analyticsApi';
import { safeFormatTimeWib } from '@/utils/orderHelper';

defineProps<{
  topProducts: AnalyticsTopProduct[];
  recentOrders: AnalyticsRecentOrder[];
}>();

function getStatusBadge(status: string): { label: string; cls: string } {
  switch ((status || '').toLowerCase()) {
    case 'awaiting_payment':
      return { label: 'Menunggu Bayar', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'placed':
      return { label: 'Baru', cls: 'bg-sky-50 text-sky-800 border-sky-200' };
    case 'confirmed':
      return { label: 'Dikonfirmasi', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
    case 'preparing':
      return { label: 'Disiapkan', cls: 'bg-violet-50 text-violet-800 border-violet-200' };
    case 'ready':
      return { label: 'Siap', cls: 'bg-teal-50 text-teal-800 border-teal-200' };
    case 'delivering':
      return { label: 'Diantar', cls: 'bg-blue-50 text-blue-800 border-blue-200' };
    case 'completed':
      return { label: 'Selesai', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    case 'cancelled':
      return { label: 'Batal', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
    default:
      return { label: status || '-', cls: 'bg-gray-50 text-gray-700 border-gray-200' };
  }
}
</script>

<template>
  <div class="space-y-4">
    <!-- Tabel 1: Menu Terlaris (Top 5) -->
    <section
      aria-labelledby="top-products-heading"
      class="bg-white rounded-3xl border border-gray-100 shadow-2xs overflow-hidden"
    >
      <div class="px-4 py-3.5 border-b border-gray-100 flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <Award class="h-4 w-4 text-[#0F3822]" aria-hidden="true" />
          <h2 id="top-products-heading" class="text-sm font-black text-gray-900">
            Menu Terlaris
          </h2>
        </div>
        <span class="text-[10px] font-bold text-gray-400">Top 5 (Selesai)</span>
      </div>

      <div v-if="topProducts.length === 0" class="px-4 py-7 text-center space-y-1">
        <p class="text-xs font-bold text-gray-600">Belum ada data penjualan menu</p>
        <p class="text-[11px] text-gray-400">
          Daftar menu terlaris muncul otomatis setelah ada pesanan selesai.
        </p>
      </div>

      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="bg-[#F7FAF8] text-[10px] uppercase tracking-wider text-gray-500 font-bold">
            <tr>
              <th class="px-4 py-2.5 w-8">#</th>
              <th class="px-2 py-2.5">Menu</th>
              <th class="px-2 py-2.5 text-right">Terjual</th>
              <th class="px-4 py-2.5 text-right">Omzet</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="(item, idx) in topProducts" :key="item.productName">
              <td class="px-4 py-2.5 font-black text-gray-400 tabular-nums">{{ idx + 1 }}</td>
              <td class="px-2 py-2.5 font-bold text-gray-900 max-w-[160px] truncate">
                {{ item.productName }}
              </td>
              <td class="px-2 py-2.5 text-right font-bold text-gray-700 tabular-nums">
                {{ item.qtySold }}
              </td>
              <td class="px-4 py-2.5 text-right font-black text-[#0F3822] tabular-nums">
                {{ formatRupiah(item.revenue) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Tabel 2: Aktivitas Pesanan Terbaru -->
    <section
      aria-labelledby="recent-orders-heading"
      class="bg-white rounded-3xl border border-gray-100 shadow-2xs overflow-hidden"
    >
      <div class="px-4 py-3.5 border-b border-gray-100 flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <ReceiptText class="h-4 w-4 text-[#0F3822]" aria-hidden="true" />
          <h2 id="recent-orders-heading" class="text-sm font-black text-gray-900">
            Aktivitas Pesanan Terbaru
          </h2>
        </div>
        <RouterLink
          to="/admin/orders"
          class="inline-flex items-center gap-1 text-[11px] font-bold text-[#0F3822] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] rounded px-1"
        >
          <span>Lihat Semua</span>
          <ArrowRight class="h-3 w-3" aria-hidden="true" />
        </RouterLink>
      </div>

      <div v-if="recentOrders.length === 0" class="px-4 py-7 text-center space-y-1">
        <p class="text-xs font-bold text-gray-600">Belum ada aktivitas pesanan</p>
        <p class="text-[11px] text-gray-400">
          Pesanan masuk dari pelanggan akan tercatat real-time di sini.
        </p>
      </div>

      <div v-else class="divide-y divide-gray-100">
        <RouterLink
          v-for="ord in recentOrders"
          :key="ord.id"
          :to="`/admin/orders/${ord.id}`"
          class="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F7FAF8] transition-[background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F3822]"
        >
          <div class="min-w-0 space-y-0.5">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-xs font-black text-gray-900 tabular-nums">
                #{{ ord.orderNumber }}
              </span>
              <span
                class="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold border"
                :class="getStatusBadge(ord.status).cls"
              >
                {{ getStatusBadge(ord.status).label }}
              </span>
            </div>
            <p class="text-[11px] text-gray-500 truncate">
              {{ ord.customerName }} • {{ ord.orderType === 'pickup' ? 'Pickup' : 'Delivery' }} •
              <span class="tabular-nums">{{ safeFormatTimeWib(ord.createdAt) }}</span>
            </p>
          </div>
          <p class="text-xs font-black text-[#0F3822] tabular-nums shrink-0">
            {{ formatRupiah(ord.totalAmount) }}
          </p>
        </RouterLink>
      </div>
    </section>
  </div>
</template>
