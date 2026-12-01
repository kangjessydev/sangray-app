<script setup lang="ts">
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Headphones,
  ReceiptText,
  UtensilsCrossed,
} from 'lucide-vue-next';
import AppHeader from '../components/AppHeader.vue';
import FloatingCartBar from '../components/FloatingCartBar.vue';
import OrderReviewModal from '../components/OrderReviewModal.vue';
import OrderOngoingCard from '../components/orders/OrderOngoingCard.vue';
import OrderHistoryCard from '../components/orders/OrderHistoryCard.vue';
import { useOrdersHistory } from '@/composables/useOrdersHistory';

const {
  router,
  activeTab,
  ongoingFilter,
  isSyncingOrders,
  syncErrorMessage,
  isReviewModalOpen,
  selectedOrderForReview,
  initialReviewRating,
  reorderedId,
  historyOrders,
  ongoingCount,
  scheduledOngoingCount,
  filteredOngoingOrders,
  unpaidOngoingOrders,
  inProgressOngoingOrders,
  shouldShowOngoingGroups,
  outletSupportLabel,
  cartCount,
  isCartBarVisible,
  activeCartItemName,
  activeCartItemDetail,
  refreshOrdersFromServer,
  refreshReviews,
  getReviewForOrder,
  openReviewModal,
  goToOrderAction,
  goToOrderDetail,
  goToInvoice,
  handleContactKitchen,
  handleReorder,
  handleCheckout,
} = useOrdersHistory();
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 font-sans pb-36 max-w-md mx-auto relative">
    <!-- 1. TOP BAR: OUTLET SELECTOR & NOTIFIKASI -->
    <AppHeader sticky />

    <main class="p-4 space-y-4">
      <!-- 2. HEADER ULTRA-TENANG (TANPA REFRESH MANUAL & TANPA PILL GANDA) -->
      <div>
        <h1 class="text-xl font-black text-gray-900 tracking-tight">
          Pesanan
        </h1>
      </div>

      <!-- 2b. FEEDBACK ERROR SINKRONISASI (HANYA TAMPIL BILA JARINGAN GAGAL) -->
      <div
        v-if="syncErrorMessage"
        role="alert"
        class="rounded-2xl bg-amber-50 border border-amber-200/80 px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-amber-900"
      >
        <div class="flex items-start gap-2 min-w-0">
          <AlertCircle class="h-4 w-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <p class="text-[11px] font-semibold leading-snug">
            {{ syncErrorMessage }}
          </p>
        </div>
        <button
          type="button"
          :disabled="isSyncingOrders"
          @click="refreshOrdersFromServer(true)"
          class="min-h-[36px] px-3 py-1 rounded-full bg-white border border-amber-300 text-[11px] font-bold text-amber-900 hover:bg-amber-100/70 transition-colors duration-150 cursor-pointer disabled:opacity-50 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          {{ isSyncingOrders ? 'Memuat…' : 'Coba Lagi' }}
        </button>
      </div>

      <!-- 3. SEGMENTED TAB SWITCHER (Elevated White Pill di atas Track Netral) -->
      <div
        role="tablist"
        aria-label="Filter status pesanan"
        class="rounded-full bg-[#E5ECE7] p-1 flex items-center"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'ongoing'"
          @click="activeTab = 'ongoing'"
          class="flex-1 min-h-[40px] py-2 rounded-full text-xs flex items-center justify-center gap-1.5 transition-[background-color,color,box-shadow] duration-150 cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          :class="activeTab === 'ongoing'
            ? 'bg-white text-gray-900 font-extrabold shadow-xs'
            : 'text-gray-500 font-bold hover:text-gray-800'"
        >
          <span
            v-if="ongoingCount > 0"
            class="h-1.5 w-1.5 rounded-full bg-[#0F3822]"
            aria-hidden="true"
          />
          <span>Berjalan ({{ ongoingCount }})</span>
        </button>

        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'history'"
          @click="activeTab = 'history'"
          class="flex-1 min-h-[40px] py-2 rounded-full text-xs flex items-center justify-center gap-1.5 transition-[background-color,color,box-shadow] duration-150 cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          :class="activeTab === 'history'
            ? 'bg-white text-gray-900 font-extrabold shadow-xs'
            : 'text-gray-500 font-bold hover:text-gray-800'"
        >
          <span>Riwayat ({{ historyOrders.length }})</span>
        </button>
      </div>

      <!-- 4. KONTEN TAB: BERJALAN & RIWAYAT -->
      <Transition name="v2-tab-switch" mode="out-in">
        <div v-if="activeTab === 'ongoing'" key="ongoing" class="space-y-3.5">
          <template v-if="ongoingCount > 0">
            <!-- Filter Chip Tonal (Hanya tampil bila ada pesanan terjadwal) -->
            <div v-if="scheduledOngoingCount > 0" class="flex items-center gap-2">
              <button
                type="button"
                :aria-pressed="ongoingFilter === 'all'"
                @click="ongoingFilter = 'all'"
                class="min-h-[44px] px-4 py-2 rounded-full text-xs font-bold border transition-[background-color,border-color,color] duration-150 cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
                :class="ongoingFilter === 'all'
                  ? 'bg-[#EAF1EC] text-[#0F3822] border-[#B7D1BF]'
                  : 'bg-white text-gray-600 border-gray-200/90 hover:text-gray-900 hover:border-gray-300'"
              >
                Semua ({{ ongoingCount }})
              </button>

              <button
                type="button"
                :aria-pressed="ongoingFilter === 'scheduled'"
                @click="ongoingFilter = 'scheduled'"
                class="min-h-[44px] px-4 py-2 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 transition-[background-color,border-color,color] duration-150 cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
                :class="ongoingFilter === 'scheduled'
                  ? 'bg-[#EAF1EC] text-[#0F3822] border-[#B7D1BF]'
                  : 'bg-white text-gray-600 border-gray-200/90 hover:text-gray-900 hover:border-gray-300'"
              >
                <CalendarClock class="h-3.5 w-3.5 stroke-[2.2]" aria-hidden="true" />
                <span>Terjadwal ({{ scheduledOngoingCount }})</span>
              </button>
            </div>

            <div
              v-if="filteredOngoingOrders.length === 0"
              class="rounded-2xl bg-white border border-gray-200/80 p-6 text-center space-y-3 shadow-2xs"
            >
              <div class="h-11 w-11 rounded-full bg-[#E5ECE7] text-[#0F3822] flex items-center justify-center mx-auto">
                <CalendarClock class="h-5 w-5 stroke-[2]" aria-hidden="true" />
              </div>
              <div>
                <h2 class="text-sm font-black text-gray-900">Belum ada pesanan terjadwal</h2>
                <p class="text-xs text-gray-500 mt-1">
                  Pesanan Pre-Order atau yang dijadwalkan pada slot waktu tertentu akan muncul di sini.
                </p>
              </div>
              <button
                type="button"
                @click="ongoingFilter = 'all'"
                class="min-h-[44px] px-5 py-2.5 rounded-full bg-[#EAF1EC] border border-[#D5E3D8] text-[#0F3822] text-xs font-bold hover:bg-[#DCE8E0] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              >
                Lihat Semua Pesanan
              </button>
            </div>

            <!-- Kelompok Urgensi bila ada tagihan unpaid sekaligus pesanan aktif -->
            <template v-else-if="shouldShowOngoingGroups">
              <section class="space-y-2.5" aria-label="Perlu pembayaran">
                <h2 class="text-[11px] font-bold uppercase tracking-wider text-rose-700 px-1">
                  Perlu Pembayaran
                </h2>
                <OrderOngoingCard
                  v-for="order in unpaidOngoingOrders"
                  :key="order.orderNumber"
                  :order="order"
                  @go-action="goToOrderAction"
                />
              </section>

              <section class="space-y-2.5 pt-1" aria-label="Sedang diproses">
                <h2 class="text-[11px] font-bold uppercase tracking-wider text-gray-500 px-1">
                  Sedang Diproses
                </h2>
                <OrderOngoingCard
                  v-for="order in inProgressOngoingOrders"
                  :key="order.orderNumber"
                  :order="order"
                  @go-action="goToOrderAction"
                />
              </section>
            </template>

            <template v-else>
              <OrderOngoingCard
                v-for="order in filteredOngoingOrders"
                :key="order.orderNumber"
                :order="order"
                @go-action="goToOrderAction"
              />
            </template>
          </template>

          <!-- Empty State Saat Tidak Ada Pesanan Aktif -->
          <div
            v-else
            class="rounded-2xl bg-white border border-gray-200/80 p-6 text-center space-y-3.5 shadow-2xs"
          >
            <div class="h-12 w-12 rounded-full bg-[#E5ECE7] text-[#0F3822] flex items-center justify-center mx-auto">
              <UtensilsCrossed class="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 class="text-sm font-black text-gray-900">Belum ada pesanan aktif</h2>
              <p class="text-xs text-gray-500 mt-1">
                Yuk pesan menu favoritmu sekarang atau lacak pesanan dari perangkat lain.
              </p>
            </div>
            <div class="flex flex-wrap items-center justify-center gap-2.5 pt-0.5">
              <button
                type="button"
                @click="router.push('/menu')"
                class="min-h-[44px] px-5 py-2.5 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
              >
                Lihat Menu
              </button>
              <button
                type="button"
                @click="router.push('/tracking')"
                class="min-h-[44px] px-5 py-2.5 rounded-full bg-white border border-gray-200/90 text-gray-700 text-xs font-bold hover:bg-gray-50 active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
              >
                Lacak dengan Kode
              </button>
            </div>
          </div>
        </div>

        <!-- 5. KONTEN TAB: RIWAYAT -->
        <div v-else key="history" class="space-y-3.5">
          <template v-if="historyOrders.length > 0">
            <OrderHistoryCard
              v-for="order in historyOrders"
              :key="order.orderNumber"
              :order="order"
              :review="getReviewForOrder(order.orderNumber)"
              :is-reordered="reorderedId === order.orderNumber"
              @go-invoice="goToInvoice"
              @go-detail="goToOrderDetail"
              @reorder="handleReorder"
              @open-review="openReviewModal"
            />
          </template>

          <div
            v-else
            class="rounded-2xl bg-white border border-gray-200/80 p-6 text-center space-y-3.5 shadow-2xs"
          >
            <div class="h-12 w-12 rounded-full bg-[#E5ECE7] text-[#0F3822] flex items-center justify-center mx-auto">
              <ReceiptText class="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 class="text-sm font-black text-gray-900">Belum ada riwayat pesanan</h2>
              <p class="text-xs text-gray-500 mt-1">
                Pesanan yang sudah selesai atau dibatalkan akan tampil di sini agar mudah dipesan ulang.
              </p>
            </div>
            <div class="flex flex-wrap items-center justify-center gap-2.5 pt-0.5">
              <button
                type="button"
                @click="router.push('/menu')"
                class="min-h-[44px] px-5 py-2.5 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
              >
                Lihat Menu
              </button>
              <button
                type="button"
                @click="router.push('/tracking')"
                class="min-h-[44px] px-5 py-2.5 rounded-full bg-white border border-gray-200/90 text-gray-700 text-xs font-bold hover:bg-gray-50 active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
              >
                Lacak dengan Kode
              </button>
            </div>
          </div>
        </div>
      </Transition>

      <!-- 6. JALUR PEMULIHAN GUEST & KARTU BANTUAN CS -->
      <div v-if="ongoingCount > 0 || historyOrders.length > 0" class="pt-1 text-center">
        <RouterLink
          to="/tracking"
          class="inline-flex items-center justify-center min-h-[44px] px-3 text-xs font-semibold text-gray-500 hover:text-[#0F3822] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] rounded-full"
        >
          Pesanan dari perangkat lain?
          <span class="underline underline-offset-2 ml-1 font-bold text-[#0F3822]">Lacak dengan kode</span>
        </RouterLink>
      </div>

      <div class="rounded-2xl bg-[#EAF1EC] border border-[#D5E3D8] p-4 flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="h-10 w-10 rounded-xl bg-white border border-[#D5E3D8] flex items-center justify-center shrink-0">
            <Headphones class="h-5 w-5 text-[#0F3822] stroke-[2]" aria-hidden="true" />
          </div>
          <div class="min-w-0">
            <h2 class="text-xs font-black tracking-tight text-gray-900">
              Ada kendala pesanan?
            </h2>
            <p class="text-[11px] text-gray-600 leading-snug mt-0.5">
              Hubungi {{ outletSupportLabel }} via WhatsApp
            </p>
          </div>
        </div>

        <button
          type="button"
          @click="handleContactKitchen()"
          class="min-h-[44px] px-4 py-2 rounded-full bg-white border border-gray-200 text-[#0F3822] text-[11px] font-bold inline-flex items-center gap-1 shrink-0 hover:bg-[#F3F7F4] active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-150 cursor-pointer shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <span>Chat CS</span>
          <ArrowRight class="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
        </button>
      </div>
    </main>

    <!-- 7. FLOATING CART BAR & MODAL ULASAN -->
    <FloatingCartBar
      :visible="isCartBarVisible"
      :count="cartCount"
      :item-name="activeCartItemName"
      :item-detail="activeCartItemDetail"
      button-text="Checkout"
      @checkout="handleCheckout"
    />

    <OrderReviewModal
      v-model:open="isReviewModalOpen"
      :order="selectedOrderForReview"
      :initial-rating="initialReviewRating"
      @submitted="refreshReviews"
    />
  </div>
</template>
