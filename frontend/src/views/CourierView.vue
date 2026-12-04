<script setup lang="ts">
import { RouterLink } from 'vue-router';
import StaffPageHeader from '@/components/StaffPageHeader.vue';
import {
  AlertCircle,
  Bike,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Package,
} from 'lucide-vue-next';
import CourierActiveOrderCard from '@/components/courier/CourierActiveOrderCard.vue';
import CourierCompleteSheet from '@/components/courier/CourierCompleteSheet.vue';
import CourierHistorySection from '@/components/courier/CourierHistorySection.vue';
import CourierWhatsAppSheet from '@/components/courier/CourierWhatsAppSheet.vue';
import {
  formatDistanceKm,
  getCourierStatusBadge,
  useCourierDashboard,
} from '@/composables/useCourierDashboard';
import { formatElapsedTime, parseDeliveryAddress } from '@/utils/adminOrderHelpers';
const {
  activeTab,
  allCourierOrders,
  loading,
  fetchError,
  actionLoading,
  showPreparingOrders,
  expandedItemsMap,
  isCourierOnline,
  courierOfflineReason,
  courierMaxDistanceKm,
  isWaSheetOpen,
  selectedOrderForWa,
  isCompleteSheetOpen,
  selectedOrderForComplete,
  receiverNote,
  isCodCashReceived,
  readyAndDeliveringOrders,
  preparingOrders,
  activeOrdersCount,
  completedOrders,
  historyOrders,
  completedCodSummary,
  readyCount,
  deliveringCount,
  fetchCourierOrders,
  toggleExpandItems,
  updateDeliveryStatus,
  openGoogleMaps,
  callCustomer,
  copyText,
  triggerWaModal,
  sendWhatsApp,
  triggerCompleteModal,
  confirmCompleteOrder,
} = useCourierDashboard();
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 font-sans pb-24 max-w-md mx-auto relative select-none">
    <!-- 1. STICKY HEADER SERAGAM -->
    <StaffPageHeader
      title="Kurir Kafe"
      :subtitle="`Kurir Internal • Maks. ${courierMaxDistanceKm} km`"
    >
      <template #icon>
        <Bike class="h-5 w-5" aria-hidden="true" />
        <span
          class="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white"
          :class="isCourierOnline ? 'bg-emerald-500' : 'bg-gray-400'"
        />
      </template>
      <template #actions>
        <RouterLink
          to="/admin/account"
          aria-label="Status kurir, kelola di halaman Akun"
          class="h-8 px-3 rounded-full border shadow-2xs flex items-center gap-1.5 text-xs font-bold transition-colors shrink-0 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          :class="isCourierOnline
            ? 'bg-white border-emerald-200/80 text-[#0F3822] hover:bg-emerald-50/60'
            : 'bg-gray-100 border-gray-200 text-gray-600 hover:bg-gray-200/70'"
        >
          <span class="h-2 w-2 rounded-full" :class="isCourierOnline ? 'bg-emerald-500' : 'bg-gray-400'" />
          <span>{{ isCourierOnline ? 'Online' : 'Offline' }}</span>
        </RouterLink>
      </template>
    </StaffPageHeader>

    <div class="p-4 space-y-3.5">
      <!-- 1c. NOTICE OFFLINE -->
      <div
        v-if="!isCourierOnline"
        class="rounded-2xl bg-gray-100 border border-gray-200 px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-xs text-gray-700"
      >
        <div class="flex items-center gap-2 min-w-0">
          <AlertCircle class="h-4 w-4 text-gray-500 shrink-0" />
          <p class="leading-snug font-medium">
            Kurir sedang <strong>Offline</strong>. Opsi Kurir Kafe di checkout pelanggan dinonaktifkan sementara<template v-if="courierOfflineReason"> (Alasan: <strong>{{ courierOfflineReason }}</strong>)</template>.
          </p>
        </div>
        <RouterLink
          to="/admin/account"
          class="text-[11px] font-bold text-[#0F3822] hover:underline whitespace-nowrap shrink-0"
        >
          Atur di Akun
        </RouterLink>
      </div>

      <!-- 3. STRIP RINGKASAN CEPAT (3 KOLOM CASHLESS) -->
      <div class="rounded-2xl bg-white border border-gray-200/70 py-3 px-1.5 shadow-sm grid grid-cols-3 divide-x divide-gray-100">
        <div class="px-1.5 text-center">
          <span class="text-[11px] font-medium text-gray-500 block">Siap Antar</span>
          <p class="text-lg font-black text-[#0F3822] mt-1 tabular-nums leading-none">{{ readyCount }}</p>
          <span class="text-[10px] text-[#0F3822] font-semibold mt-1 block">Di Dapur</span>
        </div>

        <div class="px-1.5 text-center">
          <span class="text-[11px] font-semibold text-[#C75A1F] block">Di Jalan</span>
          <p class="text-lg font-black text-[#C75A1F] mt-1 tabular-nums leading-none">{{ deliveringCount }}</p>
          <span class="text-[10px] text-[#C75A1F] font-medium mt-1 block">Aktif</span>
        </div>

        <div class="px-1.5 text-center">
          <span class="text-[11px] font-medium text-gray-500 block">Selesai</span>
          <p class="text-lg font-black text-gray-900 mt-1 tabular-nums leading-none">{{ completedOrders.length }}</p>
          <span class="text-[11px] font-medium text-gray-600 mt-1 block">Riwayat</span>
        </div>
      </div>

      <!-- 4. SEGMENTED TAB (Neutral Elevated + ARIA) -->
      <div class="flex items-center gap-2">
        <div
          role="tablist"
          aria-label="Filter daftar tugas kurir"
          class="flex-1 bg-[#E8ECE9] rounded-full p-1 grid grid-cols-2 gap-1"
        >
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'active'"
            @click="activeTab = 'active'"
            class="h-10 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            :class="activeTab === 'active' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'"
          >
            <Bike class="h-3.5 w-3.5" :class="activeTab === 'active' ? 'text-[#0F3822]' : 'text-gray-500'" aria-hidden="true" />
            <span>Aktif ({{ activeOrdersCount }})</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'completed'"
            @click="activeTab = 'completed'"
            class="h-10 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            :class="activeTab === 'completed' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'"
          >
            <CheckCircle2 class="h-3.5 w-3.5" :class="activeTab === 'completed' ? 'text-[#0F3822]' : 'text-gray-500'" aria-hidden="true" />
            <span>Riwayat ({{ historyOrders.length }})</span>
          </button>
        </div>
      </div>

      <!-- 5. LOADING -->
      <div v-if="loading && allCourierOrders.length === 0" class="space-y-3">
        <div v-for="n in 2" :key="n" class="h-56 rounded-2xl bg-white border border-gray-200/80 animate-pulse" />
      </div>

      <!-- 5b. ERROR STATE -->
      <div
        v-else-if="fetchError && allCourierOrders.length === 0"
        class="rounded-3xl bg-white border border-red-200/80 p-6 text-center shadow-2xs space-y-2.5"
      >
        <div class="h-12 w-12 rounded-2xl bg-red-50 text-red-600 mx-auto flex items-center justify-center">
          <AlertCircle class="h-6 w-6" />
        </div>
        <h2 class="text-sm font-black text-gray-900">Gagal memuat tugas pengantaran</h2>
        <p class="text-xs text-gray-500 leading-relaxed">{{ fetchError }}</p>
        <button
          type="button"
          @click="fetchCourierOrders(false)"
          class="inline-flex items-center justify-center min-h-11 px-5 py-2 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-95 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F3822]"
        >
          Coba Lagi
        </button>
      </div>

      <!-- 6. TAB BERJALAN -->
      <template v-else-if="activeTab === 'active'">
        <div
          v-if="readyAndDeliveringOrders.length === 0 && preparingOrders.length === 0"
          class="rounded-3xl bg-white border border-gray-200/80 p-8 text-center shadow-2xs"
        >
          <div class="h-12 w-12 rounded-2xl bg-[#F3F7F4] text-[#0F3822] mx-auto flex items-center justify-center mb-3">
            <Package class="h-6 w-6" />
          </div>
          <h2 class="text-sm font-black text-gray-900">Belum ada tugas pengantaran</h2>
          <p class="text-xs text-gray-500 mt-1">Pesanan delivery baru akan muncul di sini otomatis.</p>
        </div>

        <div v-else class="space-y-3">
          <!-- Daftar Utama: Di Jalan & Siap Antar -->
          <CourierActiveOrderCard
            v-for="order in readyAndDeliveringOrders"
            :key="order.id"
            :order="order"
            :is-items-expanded="Boolean(expandedItemsMap[order.id])"
            :is-action-loading="actionLoading === `order-${order.id}`"
            @copy-text="copyText"
            @open-maps="openGoogleMaps"
            @toggle-expand-items="toggleExpandItems"
            @trigger-wa="triggerWaModal"
            @call-customer="callCustomer"
            @start-delivery="(id) => updateDeliveryStatus(id, 'delivering')"
            @trigger-complete="triggerCompleteModal"
          />

          <!-- Section Collapsible: Sedang Disiapkan Dapur (preparing) -->
          <div v-if="preparingOrders.length > 0" class="pt-1">
            <button
              type="button"
              @click="showPreparingOrders = !showPreparingOrders"
              class="w-full rounded-2xl bg-white/80 border border-gray-200/80 px-4 py-3 flex items-center justify-between text-xs font-bold text-gray-600 hover:bg-white transition cursor-pointer"
            >
              <span class="flex items-center gap-2">
                <Clock class="h-4 w-4 text-gray-400" />
                <span>{{ preparingOrders.length }} pesanan sedang disiapkan dapur</span>
              </span>
              <ChevronUp v-if="showPreparingOrders" class="h-4 w-4 text-gray-400" />
              <ChevronDown v-else class="h-4 w-4 text-gray-400" />
            </button>

            <div v-if="showPreparingOrders" class="mt-2.5 space-y-2.5">
              <article
                v-for="order in preparingOrders"
                :key="order.id"
                class="rounded-2xl bg-white/85 border border-gray-200/80 p-3.5 space-y-2 opacity-90"
                :class="getCourierStatusBadge(order.status).border"
              >
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <span class="font-mono text-xs font-black text-gray-800">{{ order.orderNumber }}</span>
                    <span
                      class="px-2 py-0.5 rounded-full text-[10px] font-bold"
                      :class="getCourierStatusBadge(order.status).badge"
                    >
                      {{ getCourierStatusBadge(order.status).label }}
                    </span>
                  </div>
                  <span class="text-[10px] font-bold text-gray-500 tabular-nums">
                    {{ formatElapsedTime(order.createdAt) }}
                  </span>
                </div>
                <p class="text-xs font-bold text-gray-800">
                  {{ order.customerName }}
                  <span v-if="formatDistanceKm(order.straightLineDistanceM)" class="font-normal text-gray-500">
                    • {{ formatDistanceKm(order.straightLineDistanceM) }}
                  </span>
                </p>
                <p class="text-[11px] text-gray-500 line-clamp-1">
                  {{ parseDeliveryAddress(order.deliveryAddress).address }}
                </p>
              </article>
            </div>
          </div>
        </div>
      </template>

      <!-- 7. TAB SELESAI / RIWAYAT -->
      <CourierHistorySection
        v-else
        :history-orders="historyOrders"
        :completed-cod-summary="completedCodSummary"
      />
    </div>

    <!-- BOTTOMSHEET: TEMPLATE WHATSAPP PELANGGAN -->
    <CourierWhatsAppSheet
      v-model:open="isWaSheetOpen"
      :order="selectedOrderForWa"
      @send-whats-app="sendWhatsApp"
    />

    <!-- BOTTOMSHEET 3: KONFIRMASI SELESAI DIANTAR -->
    <CourierCompleteSheet
      v-model:open="isCompleteSheetOpen"
      v-model:receiver-note="receiverNote"
      v-model:is-cod-cash-received="isCodCashReceived"
      :order="selectedOrderForComplete"
      :is-submitting="Boolean(selectedOrderForComplete && actionLoading === `order-${selectedOrderForComplete.id}`)"
      @confirm="confirmCompleteOrder"
    />
  </div>
</template>
