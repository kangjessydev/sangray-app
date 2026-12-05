<script setup lang="ts">
import {
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Printer,
  RefreshCw,
  XCircle,
} from 'lucide-vue-next';
import AdminOrderCancelSheet from '@/components/admin/orders/AdminOrderCancelSheet.vue';
import AdminOrderDetailActionBar from '@/components/admin/orders/AdminOrderDetailActionBar.vue';
import AdminOrderDetailBillingCard from '@/components/admin/orders/AdminOrderDetailBillingCard.vue';
import AdminOrderDetailCustomerCard from '@/components/admin/orders/AdminOrderDetailCustomerCard.vue';
import AdminOrderDetailItemsCard from '@/components/admin/orders/AdminOrderDetailItemsCard.vue';
import AdminOrderGoSendSheet from '@/components/admin/orders/AdminOrderGoSendSheet.vue';
import AdminOrderPaymentVerifySheet from '@/components/admin/orders/AdminOrderPaymentVerifySheet.vue';
import AdminOrderPickupHandoverSheet from '@/components/admin/orders/AdminOrderPickupHandoverSheet.vue';
import AdminOrderPrepSheet from '@/components/admin/orders/AdminOrderPrepSheet.vue';
import AdminOrderReceiptSheet from '@/components/admin/orders/AdminOrderReceiptSheet.vue';
import AdminPaymentProofLightbox from '@/components/admin/orders/AdminPaymentProofLightbox.vue';
import { useAdminOrderDetail } from '@/composables/useAdminOrderDetail';
import StaffPageHeader from '@/components/StaffPageHeader.vue';
import {
  formatCancellationReason,
  getAdminOrderHistoryStatusText,
} from '@/utils/adminOrderHelpers';

const {
  order,
  loading,
  errorMsg,
  actionLoading,
  isCancelSheetOpen,
  isPaymentConfirmSheetOpen,
  isProofZoomOpen,
  isPickupHandoverSheetOpen,
  isGoSendSheetOpen,
  goSendSheetMode,
  isPrepareSheetOpen,
  isPrintSheetOpen,
  checkedItemIds,
  totalChecklistItems,
  checkedChecklistCount,
  parsedAddress,
  parsedNoteAndCod,
  googleMapsUrl,
  totalDiscount,
  isGoSendOrder,
  isCafeCourierOrder,
  completionNoteText,
  paymentProofUrl,
  copiedOrderNumber,
  toggleChecklistItem,
  fetchOrderDetail,
  updateStatus,
  openPrepareSheet,
  confirmStartPreparing,
  handleConfirmCancel,
  confirmPayment,
  openCancelFromPaymentSheet,
  openPickupHandoverSheet,
  confirmPickupHandover,
  openGoSendSheet,
  confirmGoSendAction,
  copyPhone,
  copyOrderNumber,
  openWhatsApp,
  openPrintSheet,
  formatDate,
  goBack,
} = useAdminOrderDetail();
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 font-sans pb-28 max-w-md mx-auto relative">
    <!-- Sticky Topbar Seragam -->
    <StaffPageHeader
      title="Detail Pesanan"
      :subtitle="order ? `#${order.orderNumber}` : ''"
      show-back
      @back="goBack"
    >
      <template #actions>
        <button
          v-if="order"
          type="button"
          aria-label="Cetak atau kirim struk"
          @click="openPrintSheet"
          class="h-9 w-9 rounded-full bg-white border border-[#DFE7E1] text-gray-700 flex items-center justify-center shadow-2xs hover:bg-[#E5ECE7] active:scale-95 transition-[background-color,transform] duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <Printer class="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Muat ulang"
          :disabled="loading"
          @click="fetchOrderDetail"
          class="h-9 w-9 rounded-full bg-white border border-[#DFE7E1] text-gray-700 flex items-center justify-center shadow-2xs hover:bg-[#E5ECE7] active:scale-95 transition-[background-color,transform] duration-150 disabled:opacity-50 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <RefreshCw :class="['h-4 w-4', loading ? 'animate-spin' : '']" aria-hidden="true" />
        </button>
      </template>
    </StaffPageHeader>

    <!-- Loading Skeleton -->
    <div v-if="loading && !order" class="px-4 pt-4 space-y-3">
      <div v-for="i in 3" :key="i" class="bg-white rounded-3xl border border-gray-200/80 p-4 h-32 animate-pulse" />
    </div>

    <!-- Error State -->
    <div v-else-if="errorMsg" class="px-4 pt-6">
      <div class="bg-white rounded-3xl border border-rose-200 p-6 text-center shadow-sm">
        <p class="text-sm font-bold text-rose-700">{{ errorMsg }}</p>
        <button
          type="button"
          @click="fetchOrderDetail"
          class="mt-3 h-10 px-5 rounded-full bg-[#0F3822] text-white text-xs font-extrabold cursor-pointer"
        >
          Coba Lagi
        </button>
      </div>
    </div>

    <!-- Detail Content -->
    <main v-else-if="order" class="px-4 pt-4 space-y-3.5">
      <!-- Pembungkus Nomor Pesanan & Tanggal -->
      <section class="rounded-2xl bg-white border border-gray-200/80 px-4 py-3 shadow-2xs">
        <div class="inline-flex items-center gap-1.5 max-w-full">
          <p class="text-[13px] font-bold text-gray-900 normal-case tabular-nums break-words min-w-0">
            #{{ order.orderNumber }}
          </p>
          <button
            type="button"
            @click="copyOrderNumber"
            :aria-label="copiedOrderNumber ? 'Nomor pesanan disalin' : 'Salin nomor pesanan'"
            title="Salin nomor pesanan"
            class="shrink-0 p-1.5 -m-1 rounded-lg text-gray-400 hover:text-[#0F3822] hover:bg-gray-100/80 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F3822]"
          >
            <Check v-if="copiedOrderNumber" class="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            <Copy v-else class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
        <p class="text-[11px] font-normal text-gray-500 mt-0.5 tabular-nums">
          {{ formatDate(order.createdAt) }}
        </p>
      </section>

      <!-- Banner Status Dibatalkan / Selesai -->
      <section
        v-if="order.status === 'cancelled'"
        class="rounded-2xl bg-rose-50/85 border border-rose-200/80 px-4 py-3 text-xs text-rose-900 flex items-start gap-2.5 shadow-2xs"
      >
        <XCircle class="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
        <div class="min-w-0">
          <p class="font-extrabold text-rose-950">Pesanan Dibatalkan</p>
          <p class="mt-0.5 leading-snug text-rose-800">
            <strong class="font-bold">Alasan:</strong>
            {{ formatCancellationReason(order.cancellationReason || order.cancelReason) }}
          </p>
        </div>
      </section>

      <section
        v-else-if="order.status === 'completed'"
        class="rounded-2xl bg-emerald-50/80 border border-emerald-200/80 px-4 py-3 text-xs text-[#0F3822] flex items-start gap-2.5 shadow-2xs"
      >
        <CheckCircle2 class="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
        <div class="min-w-0">
          <p class="font-extrabold">Pesanan Selesai</p>
          <p v-if="completionNoteText" class="mt-0.5 leading-snug text-emerald-900">
            {{ completionNoteText }}
          </p>
        </div>
      </section>

      <!-- KARTU 1: Daftar Pesanan -->
      <AdminOrderDetailItemsCard
        :items="order.items || []"
        :checked-item-ids="checkedItemIds"
        :total-checklist-items="totalChecklistItems"
        :checked-checklist-count="checkedChecklistCount"
        @toggle-item="toggleChecklistItem"
      />

      <!-- KARTU MANDIRI: Catatan Pelanggan (Transaksi) -->
      <section
        v-if="parsedNoteAndCod.cleanNote"
        class="rounded-3xl bg-amber-50/75 border border-amber-200/80 p-4 shadow-2xs text-xs text-amber-950 flex items-start gap-2.5"
      >
        <FileText class="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
        <div class="min-w-0">
          <span class="font-extrabold block text-[11px] uppercase tracking-wide text-amber-900">
            CATATAN PELANGGAN:
          </span>
          <p class="mt-0.5 leading-snug italic">{{ parsedNoteAndCod.cleanNote }}</p>
        </div>
      </section>

      <!-- KARTU 2: Pelanggan & Layanan -->
      <AdminOrderDetailCustomerCard
        :order="order"
        :parsed-address="parsedAddress"
        :google-maps-url="googleMapsUrl"
        @copy-phone="copyPhone"
        @open-whats-app="openWhatsApp"
      />

      <!-- KARTU 3: Rincian Tagihan / Struk Mini -->
      <AdminOrderDetailBillingCard
        :order="order"
        :total-discount="totalDiscount"
        :parsed-note-and-cod="parsedNoteAndCod"
        :payment-proof-url="paymentProofUrl"
        @zoom-proof="isProofZoomOpen = true"
      />

      <!-- KARTU 4: Timeline Riwayat Status & Batalkan -->
      <section
        v-if="(order.statusHistories && order.statusHistories.length > 0) || ['awaiting_payment', 'placed', 'confirmed'].includes(order.status)"
        class="bg-white rounded-3xl border border-gray-200/80 p-4 shadow-sm space-y-4"
      >
        <div v-if="order.statusHistories && order.statusHistories.length > 0">
          <h2 class="text-xs font-extrabold uppercase tracking-wider text-gray-500 mb-3">
            Riwayat Status
          </h2>
          <div class="relative pl-4 border-l-2 border-[#DFE7E1] space-y-3">
            <div v-for="hist in order.statusHistories" :key="hist.id" class="relative">
              <div class="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-[#0F3822] ring-4 ring-white" />
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-bold text-gray-900">{{ getAdminOrderHistoryStatusText(hist.newStatus, hist.note) }}</span>
                <span class="text-[10px] text-gray-400 tabular-nums">{{ formatDate(hist.createdAt) }}</span>
              </div>
              <p v-if="hist.note" class="text-[11px] text-gray-500 mt-0.5">{{ hist.note }}</p>
            </div>
          </div>
        </div>

        <div
          v-if="['awaiting_payment', 'placed', 'confirmed'].includes(order.status)"
          class="pt-1 border-t border-gray-100 flex justify-center"
        >
          <button
            type="button"
            @click="isCancelSheetOpen = true"
            class="h-10 px-5 rounded-full border border-rose-200 bg-rose-50/70 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-rose-100 transition cursor-pointer"
          >
            <XCircle class="h-3.5 w-3.5" />
            <span>Batalkan Pesanan</span>
          </button>
        </div>
      </section>
    </main>

    <!-- Sticky Bottom Action Bar -->
    <AdminOrderDetailActionBar
      v-if="order && order.status !== 'completed' && order.status !== 'cancelled'"
      :order="order"
      :action-loading="actionLoading"
      :is-cafe-courier-order="isCafeCourierOrder"
      :is-go-send-order="isGoSendOrder"
      @open-payment-confirm="isPaymentConfirmSheetOpen = true"
      @open-prepare="openPrepareSheet"
      @mark-ready="
        updateStatus(
          'ready',
          order.orderType === 'delivery'
            ? 'Pesanan siap diserahkan ke kurir'
            : 'Pesanan siap diambil pelanggan',
        )
      "
      @open-go-send="openGoSendSheet"
      @open-pickup-handover="openPickupHandoverSheet"
    />

    <!-- BottomSheet: Cetak, Unduh & Kirim Email Struk -->
    <AdminOrderReceiptSheet
      v-model:open="isPrintSheetOpen"
      :order="order"
      input-id="detail-receipt-email"
    />

    <!-- BottomSheet Konfirmasi Pembayaran Lunas -->
    <AdminOrderPaymentVerifySheet
      v-model:open="isPaymentConfirmSheetOpen"
      :order="order"
      :confirm-loading="actionLoading === 'payment'"
      :inline-reject="false"
      @confirm="confirmPayment"
      @reject="openCancelFromPaymentSheet"
      @zoom-proof="isProofZoomOpen = true"
    />

    <!-- BottomSheet Serahkan Pesanan Pickup -->
    <AdminOrderPickupHandoverSheet
      v-model:open="isPickupHandoverSheetOpen"
      :order="order"
      :loading="actionLoading === 'status'"
      @confirm="confirmPickupHandover"
    />

    <!-- BottomSheet Konfirmasi GoSend -->
    <AdminOrderGoSendSheet
      v-model:open="isGoSendSheetOpen"
      :order="order"
      :mode="goSendSheetMode"
      :loading="actionLoading === 'status'"
      input-id="detail-gosend-driver-note"
      @confirm="confirmGoSendAction"
    />

    <!-- BottomSheet Mulai Siapkan Pesanan (Estimasi Waktu Dapur) -->
    <AdminOrderPrepSheet
      v-model:open="isPrepareSheetOpen"
      :order="order"
      variant="compact"
      :loading="actionLoading === 'status'"
      @confirm="confirmStartPreparing"
    />

    <!-- BottomSheet Batalkan Pesanan -->
    <AdminOrderCancelSheet
      v-model:open="isCancelSheetOpen"
      :loading="actionLoading === 'cancel'"
      @confirm="handleConfirmCancel"
    />

    <!-- LIGHTBOX PERBESAR BUKTI PEMBAYARAN -->
    <AdminPaymentProofLightbox
      v-model:open="isProofZoomOpen"
      :image-url="paymentProofUrl || ''"
      :order-number="order?.orderNumber"
    />
  </div>
</template>
