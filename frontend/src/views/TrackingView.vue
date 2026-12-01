<script setup lang="ts">
import { computed } from 'vue';
import { ArrowLeft, MessageCircle, ReceiptText, RefreshCw } from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import OrderReviewModal from '@/components/OrderReviewModal.vue';
import TrackingOrderSummaryCard from '@/components/tracking/TrackingOrderSummaryCard.vue';
import TrackingReviewCard from '@/components/tracking/TrackingReviewCard.vue';
import TrackingSearchForm from '@/components/tracking/TrackingSearchForm.vue';
import TrackingStatusCard from '@/components/tracking/TrackingStatusCard.vue';
import { toSafeNumber, useTrackingOrder } from '@/composables/useTrackingOrder';
import { getAdminPaymentMethodText } from '@/utils/adminOrderHelpers';
import { formatV2OrderAddons, safeFormatDateWib } from '@/utils/orderHelper';

const {
  orderNumberInput,
  tokenInput,
  orderData,
  loading,
  refreshing,
  isDevPreview,
  errorMessage,
  copiedOrderNumber,
  businessProfile,
  headerOutletLabel,
  statusMeta,
  orderStepper,
  isAwaitingPaymentVerification,
  isAwaitingPaymentUnpaid,
  whatsappSupportUrl,
  parsedAddress,
  parsedNote,
  isPaymentExpired,
  whatsappCashierUrl,
  whatsappReceiptShareUrl,
  orderReview,
  isReviewModalOpen,
  reviewModalOrder,
  handleBack,
  handleTrackOrder,
  handleManualRefresh,
  simulateNextDevStatus,
  handleResetSearch,
  copyOrderNumber,
  goToReuploadProof,
  goToInvoice,
  handleReorderCancelled,
  syncOrderReview,
} = useTrackingOrder();

const canShowRefresh = computed(
  () => Boolean(orderData.value && !statusMeta.value.isCompleted && !statusMeta.value.isCancelled),
);

const canShowReceiptActions = computed(
  () =>
    Boolean(
      orderData.value &&
        !isAwaitingPaymentUnpaid.value &&
        !isAwaitingPaymentVerification.value &&
        !statusMeta.value.isCancelled,
    ),
);
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 font-sans max-w-md mx-auto pb-10 relative print:bg-white print:max-w-none print:pb-0">
    <!-- 1. STICKY HEADER RINGKAS 1 BARIS -->
    <header class="sticky top-0 z-30 bg-[#F3F7F4]/95 backdrop-blur-md border-b border-gray-200/70 px-4 py-3 flex items-center gap-3 print:hidden">
      <button
        type="button"
        @click="handleBack"
        aria-label="Kembali"
        class="h-9 w-9 rounded-full bg-white border border-gray-200/90 flex items-center justify-center text-gray-800 hover:bg-gray-50 active:scale-95 transition-transform cursor-pointer shrink-0 shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <ArrowLeft class="h-4 w-4 stroke-[2.2]" />
      </button>

      <div class="min-w-0 flex-1">
        <h1 class="text-base font-black text-gray-900 tracking-tight leading-tight">
          Lacak Pesanan
        </h1>
        <p class="text-[11px] font-medium text-gray-500 truncate">
          {{ headerOutletLabel }}
        </p>
      </div>

      <button
        v-if="canShowRefresh"
        type="button"
        @click="handleManualRefresh"
        :disabled="refreshing"
        aria-label="Perbarui status pesanan"
        class="h-9 px-3 rounded-full bg-white border border-gray-200/90 text-[#0F3822] text-[11px] font-bold inline-flex items-center gap-1.5 hover:bg-[#F7FAF8] active:scale-95 disabled:opacity-60 transition-[background-color,transform] cursor-pointer shrink-0 shadow-2xs"
      >
        <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': refreshing }" />
        <span>{{ refreshing ? 'Memuat' : 'Perbarui' }}</span>
      </button>
    </header>

    <main class="p-4 space-y-4 print:hidden">
      <Transition name="v2-view-switch" mode="out-in">
        <!-- 2. MODE PENCARIAN (FORM INPUT) -->
        <TrackingSearchForm
          v-if="!orderData"
          key="search-mode"
          v-model:order-number-input="orderNumberInput"
          v-model:token-input="tokenInput"
          :loading="loading"
          :error-message="errorMessage"
          @submit="handleTrackOrder"
        />

        <!-- 3. MODE HASIL PELACAKAN (ADAPTIF PER STATUS) -->
        <section v-else key="result-mode" class="space-y-4">
          <TrackingStatusCard
            :order-data="orderData"
            :status-meta="statusMeta"
            :copied-order-number="copiedOrderNumber"
            :is-awaiting-payment-unpaid="isAwaitingPaymentUnpaid"
            :is-awaiting-payment-verification="isAwaitingPaymentVerification"
            :is-payment-expired="isPaymentExpired"
            :whatsapp-cashier-url="whatsappCashierUrl"
            :is-dev-preview="isDevPreview"
            :order-stepper="orderStepper"
            @copy-order-number="copyOrderNumber"
            @reupload-proof="goToReuploadProof"
            @reorder-cancelled="handleReorderCancelled"
            @simulate-next="simulateNextDevStatus"
          />

          <TrackingReviewCard
            v-if="orderData.status === 'completed'"
            :order-review="orderReview"
            @open-review="isReviewModalOpen = true"
          />

          <TrackingOrderSummaryCard
            :order-data="orderData"
            :parsed-address="parsedAddress"
            :parsed-note="parsedNote"
            :whatsapp-support-url="whatsappSupportUrl"
            :outlet-address="businessProfile.outletAddress"
            :outlet-maps-url="businessProfile.mapsUrl"
            :is-awaiting-payment="isAwaitingPaymentUnpaid || isAwaitingPaymentVerification"
            :is-awaiting-payment-verification="isAwaitingPaymentVerification"
          />

          <!-- Aksi Struk Kontekstual (Hanya untuk Pesanan Aktif & Selesai) -->
          <div v-if="canShowReceiptActions" class="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              @click="goToInvoice"
              class="h-10 rounded-full bg-white border border-[#0F3822]/25 text-[#0F3822] text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#F3F7F4] active:scale-[0.98] transition-[background-color,border-color,color,transform] cursor-pointer"
            >
              <ReceiptText class="h-3.5 w-3.5 stroke-[2.2]" />
              <span>Lihat Struk</span>
            </button>

            <a
              :href="whatsappReceiptShareUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="h-10 rounded-full bg-[#E5ECE7] text-[#0F3822] text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#D5E3D8] active:scale-[0.98] transition-[background-color,border-color,color,transform]"
            >
              <MessageCircle class="h-3.5 w-3.5 stroke-[2.2]" />
              <span>Bagikan ke WA</span>
            </a>
          </div>

          <div class="pt-1 text-center">
            <button
              type="button"
              @click="handleResetSearch"
              class="inline-flex items-center justify-center px-3 py-1.5 text-xs font-semibold text-gray-500 hover:text-[#0F3822] transition-colors cursor-pointer"
            >
              Lacak pesanan lain
            </button>
          </div>
        </section>
      </Transition>
    </main>

    <!-- 4. FORMAT CETAK / PDF STRUK BERSIH -->
    <section v-if="orderData" class="hidden print:block p-6 text-gray-900 font-sans text-xs space-y-4">
      <div class="border-b border-gray-300 pb-3 text-center">
        <h2 class="text-base font-black">{{ headerOutletLabel }}</h2>
      </div>

      <div class="space-y-1">
        <div class="flex justify-between">
          <span>No. Pesanan</span>
          <span class="font-bold">#{{ orderData.orderNumber }}</span>
        </div>
        <div class="flex justify-between">
          <span>Tanggal</span>
          <span>{{ safeFormatDateWib(orderData.createdAt) }}</span>
        </div>
        <div class="flex justify-between">
          <span>Pemesan</span>
          <span>{{ orderData.customerName }} ({{ orderData.customerPhone }})</span>
        </div>
        <div v-if="orderData.orderType === 'delivery' && parsedAddress.address" class="flex justify-between gap-4">
          <span>Alamat</span>
          <span class="text-right">{{ parsedAddress.address }}</span>
        </div>
        <div v-if="parsedNote.cleanNote" class="flex justify-between gap-4">
          <span>Catatan</span>
          <span class="text-right">{{ parsedNote.cleanNote }}</span>
        </div>
        <div v-if="parsedNote.isExactCash" class="flex justify-between">
          <span>COD</span>
          <span>Uang Pas</span>
        </div>
        <div v-else-if="parsedNote.codPaidAmount" class="flex justify-between">
          <span>COD Bayar</span>
          <span class="tabular-nums">{{ formatRupiah(parsedNote.codPaidAmount) }}</span>
        </div>
      </div>

      <div class="border-t border-b border-dashed border-gray-300 py-2.5 space-y-2">
        <div v-for="(item, idx) in orderData.items" :key="item.id || item.productId || idx" class="flex justify-between gap-2">
          <div class="min-w-0">
            <span class="font-semibold">{{ item.quantity }}x {{ item.productNameSnapshot }}</span>
            <p v-if="item.variantNameSnapshot || formatV2OrderAddons(item.addons)" class="text-[10px] text-gray-600">
              {{ [item.variantNameSnapshot, formatV2OrderAddons(item.addons)].filter(Boolean).join(' • ') }}
            </p>
            <p v-if="item.note" class="text-[10px] italic text-gray-600">"{{ item.note }}"</p>
          </div>
          <span class="tabular-nums font-semibold shrink-0">{{ formatRupiah(item.subtotal) }}</span>
        </div>
      </div>

      <div class="space-y-1">
        <div class="flex justify-between">
          <span>Subtotal Menu</span>
          <span class="tabular-nums">{{ formatRupiah(orderData.subtotal ?? 0) }}</span>
        </div>
        <div v-if="orderData.orderType === 'delivery'" class="flex justify-between">
          <span>Ongkos Kirim</span>
          <span class="tabular-nums">{{ formatRupiah(orderData.deliveryFee ?? 0) }}</span>
        </div>
        <div v-if="toSafeNumber(orderData.productDiscountTotal) > 0" class="flex justify-between">
          <span>Diskon Produk</span>
          <span class="tabular-nums">-{{ formatRupiah(orderData.productDiscountTotal) }}</span>
        </div>
        <div v-if="toSafeNumber(orderData.deliveryDiscount) > 0" class="flex justify-between">
          <span>Diskon Ongkir</span>
          <span class="tabular-nums">-{{ formatRupiah(orderData.deliveryDiscount) }}</span>
        </div>
        <div class="flex justify-between text-sm font-black pt-1.5 border-t border-gray-200">
          <span>Total ({{ getAdminPaymentMethodText(orderData.paymentMethodCodeSnapshot || orderData.paymentMethodCode) }})</span>
          <span class="tabular-nums">{{ formatRupiah(orderData.totalAmount ?? 0) }}</span>
        </div>
      </div>
    </section>

    <OrderReviewModal
      v-model:open="isReviewModalOpen"
      :order="reviewModalOrder"
      @submitted="syncOrderReview"
    />
  </div>
</template>
