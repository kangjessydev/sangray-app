<script setup lang="ts">
import { RouterLink, useRouter } from 'vue-router';
import StaffPageHeader from '@/components/StaffPageHeader.vue';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Coffee,
  RefreshCw,
  Search,
  X,
} from 'lucide-vue-next';
import {
  ADMIN_ORDER_FILTER_CHIPS,
  formatCompactRupiah,
  useAdminOrders,
} from '@/composables/useAdminOrders';
import AdminOrderActiveCard from '@/components/admin/orders/AdminOrderActiveCard.vue';
import AdminOrderHistoryCard from '@/components/admin/orders/AdminOrderHistoryCard.vue';
import AdminOrderGoSendSheet from '@/components/admin/orders/AdminOrderGoSendSheet.vue';
import AdminOrderPaymentVerifySheet from '@/components/admin/orders/AdminOrderPaymentVerifySheet.vue';
import AdminOrderPickupHandoverSheet from '@/components/admin/orders/AdminOrderPickupHandoverSheet.vue';
import AdminOrderPrepSheet from '@/components/admin/orders/AdminOrderPrepSheet.vue';
import AdminOrderReceiptSheet from '@/components/admin/orders/AdminOrderReceiptSheet.vue';
import AdminPaymentProofLightbox from '@/components/admin/orders/AdminPaymentProofLightbox.vue';

const router = useRouter();

const {
  isStoreOpen,
  storeHoursText,
  isLoadingOrders,
  hasLoadedOrdersOnce,
  fetchError,
  isMutating,
  mutatingOrderId,
  activeTab,
  statusFilter,
  searchQuery,
  expandedItemsMap,
  activeOrdersCount,
  historyOrdersCount,
  summaryMetrics,
  filteredOrders,
  isPrintSheetOpen,
  selectedOrderForPrint,
  isPaymentVerifySheetOpen,
  selectedOrderForPayment,
  isProofZoomOpen,
  activePaymentProofUrl,
  isAcceptOrderSheetOpen,
  selectedOrderForAccept,
  isPickupHandoverSheetOpen,
  selectedOrderForPickup,
  isGoSendSheetOpen,
  selectedOrderForGoSend,
  goSendSheetMode,
  fetchOrders,
  isUnopenedNewOrder,
  openOrderDetail,
  toggleExpandItems,
  copyText,
  confirmPaymentReceived,
  rejectPaymentOrder,
  confirmAcceptAndPrepare,
  rejectPlacedOrder,
  confirmPickupHandover,
  confirmGoSendAction,
  handlePrimaryOrderAction,
  openPrintSheet,
} = useAdminOrders();
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 font-sans pb-24 max-w-md mx-auto relative select-none">
    <!-- 1. STICKY TOPBAR SERAGAM -->
    <StaffPageHeader
      title="Pesanan"
      :subtitle="`${storeHoursText} • ${activeOrdersCount} aktif`"
    >
      <template #icon>
        <Coffee class="h-5 w-5" aria-hidden="true" />
        <span
          class="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white"
          :class="isStoreOpen ? 'bg-emerald-500' : 'bg-rose-500'"
        />
      </template>
      <template #actions>
        <RouterLink
          to="/admin/account"
          aria-label="Status toko, kelola di halaman Akun"
          class="h-8 px-3 rounded-full border shadow-2xs flex items-center gap-1.5 text-xs font-bold transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          :class="isStoreOpen
            ? 'bg-white border-emerald-200/80 text-[#0F3822] hover:bg-emerald-50/60'
            : 'bg-rose-50 border-rose-200/80 text-rose-700 hover:bg-rose-100/70'"
        >
          <span class="h-2 w-2 rounded-full" :class="isStoreOpen ? 'bg-emerald-500' : 'bg-rose-500'" />
          <span>{{ isStoreOpen ? 'Toko Buka' : 'Toko Tutup' }}</span>
        </RouterLink>

        <button
          type="button"
          aria-label="Muat ulang daftar pesanan"
          :disabled="isLoadingOrders"
          @click="fetchOrders()"
          class="h-9 w-9 rounded-full bg-white border border-[#DFE7E1] text-gray-700 flex items-center justify-center shadow-2xs hover:bg-[#E5ECE7] active:scale-95 transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-50 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <RefreshCw :class="['h-4 w-4', isLoadingOrders ? 'animate-spin' : '']" aria-hidden="true" />
        </button>
      </template>
    </StaffPageHeader>

    <div class="p-4 space-y-3.5">
      <!-- 2. STRIP RINGKASAN CEPAT (1 KARTU TERPADU 4 KOLOM ALA STITCH) -->
      <div class="rounded-2xl bg-white border border-gray-200/70 py-3 px-1.5 shadow-sm grid grid-cols-4 divide-x divide-gray-100">
        <div class="px-1.5 text-center">
          <span class="text-[11px] font-medium text-gray-500 block">Baru</span>
          <p class="text-lg font-black text-[#0F3822] mt-1 tabular-nums leading-none">{{ summaryMetrics.newCount }}</p>
          <span
            v-if="summaryMetrics.awaitingPaymentCount > 0"
            class="text-[10px] text-rose-600 font-semibold mt-1 block tabular-nums"
          >
            +{{ summaryMetrics.awaitingPaymentCount }} blm bayar
          </span>
          <span v-else class="text-[10px] text-[#0F3822] font-semibold mt-1 block">Masuk</span>
        </div>

        <div class="px-1.5 text-center">
          <span class="text-[11px] font-semibold text-[#C75A1F] block">Disiapkan</span>
          <p class="text-lg font-black text-[#C75A1F] mt-1 tabular-nums leading-none">{{ summaryMetrics.preparingCount }}</p>
          <span class="text-[10px] text-[#C75A1F] font-medium mt-1 block">Di Dapur</span>
        </div>

        <div class="px-1.5 text-center">
          <span class="text-[11px] font-medium text-gray-500 block">Siap</span>
          <p class="text-lg font-black text-emerald-700 mt-1 tabular-nums leading-none">{{ summaryMetrics.readyCount }}</p>
          <span class="text-[10px] text-emerald-700 font-semibold mt-1 block">Ambil/Antar</span>
        </div>

        <div class="px-1.5 text-center">
          <span class="text-[11px] font-medium text-gray-500 block">Omzet</span>
          <p class="text-sm font-black text-gray-900 mt-1.5 tabular-nums leading-none">
            {{ formatCompactRupiah(summaryMetrics.completedRevenue) }}
          </p>
          <span class="text-[11px] font-medium text-gray-600 mt-1 block tabular-nums">{{ summaryMetrics.completedCount }} selesai</span>
        </div>
      </div>

      <!-- 3. SEGMENTED TAB (Neutral Elevated + ARIA) -->
      <div
        role="tablist"
        aria-label="Filter tab pesanan"
        class="bg-[#E8ECE9] rounded-full p-1 grid grid-cols-2 gap-1"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'active'"
          @click="activeTab = 'active'"
          class="h-10 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          :class="activeTab === 'active' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'"
        >
          <ClipboardList class="h-3.5 w-3.5" :class="activeTab === 'active' ? 'text-[#0F3822]' : 'text-gray-500'" aria-hidden="true" />
          <span>Diproses ({{ activeOrdersCount }})</span>
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'history'"
          @click="activeTab = 'history'"
          class="h-10 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          :class="activeTab === 'history' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'"
        >
          <CheckCircle2 class="h-3.5 w-3.5" :class="activeTab === 'history' ? 'text-[#0F3822]' : 'text-gray-500'" aria-hidden="true" />
          <span>Riwayat ({{ historyOrdersCount }})</span>
        </button>
      </div>

      <!-- 4. PENCARIAN & FILTER CHIP CEPAT -->
      <div class="space-y-2.5">
        <div class="relative">
          <Search class="h-4 w-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            v-model="searchQuery"
            type="search"
            placeholder="Cari #order, nama, atau no. HP..."
            class="w-full h-10 pl-9 pr-9 rounded-full border border-gray-200/80 bg-white text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#0F3822]/15 focus:border-[#0F3822]"
          />
          <button
            v-if="searchQuery"
            type="button"
            aria-label="Hapus pencarian"
            @click="searchQuery = ''"
            class="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 cursor-pointer"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>

        <div v-if="activeTab === 'active'" class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            v-for="chip in ADMIN_ORDER_FILTER_CHIPS"
            :key="chip.id"
            type="button"
            :aria-pressed="statusFilter === chip.id"
            @click="statusFilter = chip.id"
            class="min-h-9 px-3.5 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            :class="statusFilter === chip.id
              ? 'bg-[#0F3822] text-white'
              : 'bg-white border border-gray-200/80 text-gray-700 hover:bg-gray-50'"
          >
            {{ chip.label }}
          </button>
        </div>
      </div>

      <!-- 5. LOADING SKELETON / ERROR / EMPTY STATE -->
      <div
        v-if="!hasLoadedOrdersOnce && isLoadingOrders"
        class="space-y-3"
        aria-busy="true"
        aria-label="Memuat daftar pesanan"
      >
        <div
          v-for="idx in 3"
          :key="idx"
          class="rounded-3xl bg-white border border-gray-200/75 p-4 shadow-sm space-y-3"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="h-4 w-36 rounded bg-gray-100 animate-pulse" />
            <div class="h-4 w-16 rounded-full bg-gray-100 animate-pulse" />
          </div>
          <div class="flex items-center gap-2.5">
            <div class="h-10 w-10 rounded-full bg-gray-100 animate-pulse shrink-0" />
            <div class="space-y-1.5 flex-1">
              <div class="h-3.5 w-32 rounded bg-gray-200/80 animate-pulse" />
              <div class="h-3 w-24 rounded bg-gray-100 animate-pulse" />
            </div>
          </div>
          <div class="h-16 w-full rounded-2xl bg-[#F8FAF9] animate-pulse" />
          <div class="h-10 w-full rounded-xl bg-gray-100 animate-pulse" />
        </div>
      </div>

      <div
        v-else-if="fetchError"
        role="alert"
        class="rounded-3xl bg-rose-50/90 border border-rose-200/80 p-6 text-center space-y-3"
      >
        <div class="h-10 w-10 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
          <AlertCircle class="h-5 w-5" />
        </div>
        <div>
          <p class="text-sm font-black text-rose-950">Gagal memuat pesanan</p>
          <p class="text-xs text-rose-800/90 mt-1 leading-relaxed">{{ fetchError }}</p>
        </div>
        <button
          type="button"
          :disabled="isLoadingOrders"
          @click="fetchOrders()"
          class="h-10 px-5 rounded-xl bg-rose-700 text-white text-xs font-bold hover:bg-rose-800 transition-colors cursor-pointer disabled:opacity-50"
        >
          {{ isLoadingOrders ? 'Memuat...' : 'Coba Lagi' }}
        </button>
      </div>

      <div
        v-else-if="filteredOrders.length === 0"
        class="rounded-3xl bg-white border border-gray-200/80 p-8 text-center shadow-2xs"
      >
        <p class="text-sm font-black text-gray-900">Tidak ada pesanan</p>
        <p class="text-xs text-gray-500 mt-1">
          {{ activeTab === 'active' ? 'Pesanan baru dari pelanggan akan muncul di sini.' : 'Belum ada riwayat pesanan.' }}
        </p>
      </div>

      <!-- 6. DAFTAR KARTU DIPROSES -->
      <div v-else-if="activeTab === 'active'" class="space-y-3">
        <AdminOrderActiveCard
          v-for="order in filteredOrders"
          :key="order.id"
          :order="order"
          :is-unopened="isUnopenedNewOrder(order)"
          :is-expanded="Boolean(expandedItemsMap[order.id])"
          :is-mutating-this="mutatingOrderId === String(order.id)"
          @open-detail="openOrderDetail"
          @copy-phone="copyText($event, 'Nomor HP')"
          @toggle-expand="toggleExpandItems"
          @open-print="openPrintSheet"
          @primary-action="handlePrimaryOrderAction"
        />
      </div>

      <!-- 7. DAFTAR KARTU RIWAYAT (Gaya Stitch: Ringkas + Bisa Diklik ke Detail) -->
      <div v-else class="space-y-3">
        <AdminOrderHistoryCard
          v-for="order in filteredOrders"
          :key="order.id"
          :order="order"
          @open-detail="router.push(`/admin/orders/${$event.id}`)"
          @open-print="openPrintSheet"
        />
      </div>
    </div>

    <!-- BOTTOMSHEET: CETAK & UNDUH STRUK -->
    <AdminOrderReceiptSheet
      v-model:open="isPrintSheetOpen"
      :order="selectedOrderForPrint"
      input-id="receipt-email"
    />

    <!-- BOTTOMSHEET: VERIFIKASI PEMBAYARAN (awaiting_payment) -->
    <AdminOrderPaymentVerifySheet
      v-model:open="isPaymentVerifySheetOpen"
      :order="selectedOrderForPayment"
      :confirm-loading="isMutating"
      :inline-reject="true"
      @confirm="confirmPaymentReceived"
      @reject="rejectPaymentOrder"
      @zoom-proof="isProofZoomOpen = true"
    />

    <!-- BOTTOMSHEET: TERIMA PESANAN (placed) -->
    <AdminOrderPrepSheet
      v-model:open="isAcceptOrderSheetOpen"
      :order="selectedOrderForAccept"
      :loading="isMutating"
      variant="accept"
      @confirm="confirmAcceptAndPrepare"
      @reject="rejectPlacedOrder"
    />

    <!-- BOTTOMSHEET: SERAHKAN PESANAN PICKUP (ready + pickup) -->
    <AdminOrderPickupHandoverSheet
      v-model:open="isPickupHandoverSheetOpen"
      :order="selectedOrderForPickup"
      :loading="isMutating"
      @confirm="confirmPickupHandover"
    />

    <!-- BOTTOMSHEET: KONFIRMASI GOSEND (ready -> delivering, delivering -> completed) -->
    <AdminOrderGoSendSheet
      v-model:open="isGoSendSheetOpen"
      :order="selectedOrderForGoSend"
      :mode="goSendSheetMode"
      :loading="isMutating"
      input-id="gosend-driver-note-input"
      @confirm="confirmGoSendAction"
    />

    <!-- LIGHTBOX PERBESAR BUKTI PEMBAYARAN -->
    <AdminPaymentProofLightbox
      v-model:open="isProofZoomOpen"
      :image-url="activePaymentProofUrl || ''"
      :order-number="selectedOrderForPayment?.orderNumber"
    />
  </div>
</template>

<style scoped>
.no-scrollbar::-webkit-scrollbar {
  display: none;
}
.no-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
</style>
