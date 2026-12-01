<script setup lang="ts">
import { computed } from 'vue';
import { Bike, Check, Copy, Link2, Store, UtensilsCrossed } from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import PaymentMethodLogo from '@/components/payment/PaymentMethodLogo.vue';
import {
  getAdminPaymentMethodText,
  getPaymentStatusBadgeClass,
  getPaymentStatusLabel,
} from '@/utils/adminOrderHelpers';
import {
  extractItemizedOrderDiscounts,
  formatOrderItemModifiers,
  getPickupVerificationCode,
  getV2OrderEtaText,
  hasSubmittedPaymentProof,
  safeFormatDateWib,
} from '@/utils/orderHelper';

const props = defineProps<{
  invoiceData: any;
  storeName: string;
  branchName?: string;
  outletAddress: string;
  copiedField: 'code' | 'token' | 'link' | null;
  parsedAddress: { address: string; landmark: string | null };
  parsedNote: {
    cleanNote: string;
    isExactCash: boolean;
    codPaidAmount: number | null;
    codChangeAmount: number;
  };
  trackingUrl: string;
}>();

const emit = defineEmits<{
  copy: [value: string, field: 'code' | 'token' | 'link'];
}>();

function toSafeNumber(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

const status = computed(() => String(props.invoiceData?.status || '').trim().toLowerCase());
const payStatus = computed(() => String(props.invoiceData?.paymentStatus || '').trim().toLowerCase());
const methodCode = computed(
  () =>
    String(
      props.invoiceData?.paymentMethodCodeSnapshot ||
        props.invoiceData?.paymentMethodCode ||
        '',
    )
      .trim()
      .toLowerCase(),
);

const isExpired = computed(
  () =>
    status.value === 'payment_expired' ||
    (status.value === 'cancelled' && props.invoiceData?.cancellationReason === 'payment_expired'),
);
const isCancelled = computed(() => status.value === 'cancelled' || isExpired.value);
const isCompleted = computed(() => status.value === 'completed');
const isVerifying = computed(
  () => status.value === 'awaiting_payment' && hasSubmittedPaymentProof(props.invoiceData),
);
const isPickup = computed(() => (props.invoiceData?.orderType || 'delivery') === 'pickup');
const isPickupActive = computed(
  () => isPickup.value && !isCancelled.value && !isCompleted.value,
);
const pickupCode = computed(() => getPickupVerificationCode(props.invoiceData?.orderNumber));

const resolvedPaymentBadge = computed(() => {
  if (isExpired.value) {
    return {
      label: 'KEDALUWARSA',
      badgeClass: 'bg-gray-100 text-gray-700 border border-gray-200',
    };
  }
  if (payStatus.value === 'refunded') {
    return {
      label: 'DIKEMBALIKAN',
      badgeClass: 'bg-sky-50 text-sky-800 border border-sky-200',
    };
  }
  if (isCancelled.value) {
    return {
      label: 'DIBATALKAN',
      badgeClass: 'bg-rose-50 text-rose-700 border border-rose-200',
    };
  }
  if (isVerifying.value) {
    return {
      label: 'DICEK KASIR',
      badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
    };
  }
  if (isPickup.value && (methodCode.value === 'cash' || methodCode.value === 'cash_pickup') && payStatus.value !== 'paid') {
    return {
      label: 'BAYAR DI KASIR',
      badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
    };
  }
  if (!isPickup.value && methodCode.value === 'cash' && payStatus.value !== 'paid') {
    return {
      label: 'BAYAR KE KURIR',
      badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
    };
  }
  return {
    label: getPaymentStatusLabel(props.invoiceData?.paymentStatus, methodCode.value),
    badgeClass: getPaymentStatusBadgeClass(props.invoiceData?.paymentStatus, methodCode.value),
  };
});

const paymentMethodLabel = computed(() => {
  if (props.invoiceData?.paymentMethodSnapshot?.name) {
    return String(props.invoiceData.paymentMethodSnapshot.name);
  }
  return getAdminPaymentMethodText(methodCode.value);
});

const paymentMethodLogoUrl = computed(
  () => props.invoiceData?.paymentMethodSnapshot?.config?.logoUrl || null,
);

const paymentMethodArchetype = computed(() => {
  const snapArch = props.invoiceData?.paymentMethodSnapshot?.archetype;
  if (snapArch) return snapArch;
  if (methodCode.value === 'bank_transfer') return 'account_transfer';
  if (methodCode.value === 'cash' || methodCode.value === 'cash_pickup') return 'pay_on_fulfillment';
  return 'qr_image';
});

const discountSummary = computed(() => extractItemizedOrderDiscounts(props.invoiceData));
const totalItemsCount = computed(() => {
  const items = Array.isArray(props.invoiceData?.items) ? props.invoiceData.items : [];
  return items.reduce((sum: number, it: any) => sum + Math.max(0, Number(it?.quantity ?? 0) || 0), 0);
});

const footerNoteText = computed(() => {
  if (isExpired.value) return 'Batas waktu pembayaran berakhir. Pesanan dibatalkan otomatis.';
  if (payStatus.value === 'refunded') return 'Dana telah dikembalikan sesuai metode pembayaran.';
  if (isCancelled.value) return 'Pesanan dibatalkan — bukan bukti pembayaran sah.';
  if (isVerifying.value) return 'Menunggu verifikasi kasir. Status akan diperbarui otomatis.';
  return `Struk digital resmi ${props.storeName}.`;
});

const addressLine = computed(() => {
  const branch = props.branchName?.trim();
  return branch ? `${branch}, ${props.outletAddress}` : props.outletAddress;
});
</script>

<template>
  <section class="rounded-2xl bg-white border border-gray-200/80 shadow-2xs overflow-hidden">
    <!-- Bagian Atas Struk: Outlet, Nomor Pesanan, Waktu, & Fulfillment -->
    <div class="p-4 space-y-3">
      <div class="flex items-start justify-between gap-2.5">
        <div class="flex items-center gap-2.5 min-w-0 flex-1">
          <div class="h-9 w-9 rounded-xl bg-[#0F3822] text-white flex items-center justify-center shrink-0">
            <UtensilsCrossed class="h-4 w-4 stroke-[2]" aria-hidden="true" />
          </div>
          <div class="min-w-0">
            <h3 class="text-sm font-black text-gray-900 tracking-tight truncate">
              {{ storeName }}
            </h3>
            <p class="text-[11px] text-gray-500 truncate">
              {{ addressLine }}
            </p>
          </div>
        </div>

        <span
          class="px-2.5 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0"
          :class="resolvedPaymentBadge.badgeClass"
        >
          {{ resolvedPaymentBadge.label }}
        </span>
      </div>

      <!-- Baris Nomor Pesanan, Waktu, & Salin Link Lacak (1 Kolom Datar, Anti-Overflow 360px) -->
      <div class="border-t border-gray-100 pt-2.5 space-y-1">
        <div class="flex items-center justify-between gap-2 min-h-[36px]">
          <span class="text-[11px] font-medium text-gray-500 shrink-0">No. Pesanan</span>
          <button
            type="button"
            @click="emit('copy', invoiceData.orderNumber, 'code')"
            class="min-h-[36px] px-1.5 -mr-1.5 rounded-lg inline-flex items-center gap-1.5 font-mono text-xs font-black text-gray-900 hover:text-[#0F3822] transition-colors cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            <span>#{{ invoiceData.orderNumber }}</span>
            <Check v-if="copiedField === 'code'" class="h-3.5 w-3.5 text-[#0F3822]" aria-hidden="true" />
            <Copy v-else class="h-3.5 w-3.5 text-gray-400" aria-hidden="true" />
          </button>
        </div>

        <div class="flex items-center justify-between gap-2 min-h-[32px]">
          <span class="text-[11px] font-medium text-gray-500 shrink-0">Waktu</span>
          <span class="text-xs font-semibold text-gray-800 tabular-nums text-right">
            {{ safeFormatDateWib(invoiceData.createdAt) }}
          </span>
        </div>

        <div
          v-if="!isExpired && trackingUrl"
          class="flex items-center justify-between gap-2 min-h-[36px]"
        >
          <span class="text-[11px] font-medium text-gray-500 shrink-0">Akses Lacak</span>
          <button
            type="button"
            @click="emit('copy', trackingUrl, 'link')"
            class="min-h-[36px] px-1.5 -mr-1.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-bold text-[#0F3822] hover:underline transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            <Check v-if="copiedField === 'link'" class="h-3.5 w-3.5" aria-hidden="true" />
            <Link2 v-else class="h-3.5 w-3.5" aria-hidden="true" />
            <span>{{ copiedField === 'link' ? 'Link Tersalin' : 'Salin Link Lacak' }}</span>
          </button>
        </div>
      </div>

      <!-- Strip Kondisional Kode Ambil Pickup (Hanya saat pickup masih aktif) -->
      <div
        v-if="isPickupActive && pickupCode"
        class="rounded-xl bg-[#F0F5F2] border border-[#D5E3D8] px-3 py-2 flex items-center justify-between gap-2"
      >
        <span class="text-[11px] font-bold text-[#0F3822]">
          Kode Ambil di Kasir
        </span>
        <span class="font-mono text-base font-black tracking-[0.14em] text-[#0F3822] tabular-nums">
          {{ pickupCode }}
        </span>
      </div>

      <!-- Info Pengantaran / Pengambilan (Datar tanpa pill ETA pada selesai/batal) -->
      <div class="border-t border-gray-100 pt-3 flex items-start gap-2.5">
        <div class="h-7 w-7 rounded-full bg-[#F0F5F2] text-[#0F3822] flex items-center justify-center shrink-0">
          <Bike v-if="!isPickup" class="h-3.5 w-3.5 stroke-[2.2]" aria-hidden="true" />
          <Store v-else class="h-3.5 w-3.5 stroke-[2.2]" aria-hidden="true" />
        </div>
        <div class="min-w-0 flex-1 space-y-0.5">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-xs font-bold text-gray-900">
              {{ isPickup ? 'Ambil Sendiri' : 'Pesan Antar' }}
            </span>
            <span
              v-if="!isCancelled && !isCompleted"
              class="px-2 py-0.5 rounded-full bg-[#FFE7D9] text-[#C75A1F] text-[10px] font-bold tabular-nums"
            >
              {{ getV2OrderEtaText(invoiceData) }}
            </span>
          </div>
          <p class="text-[11px] text-gray-600 leading-snug">
            {{ isPickup
              ? outletAddress
              : (parsedAddress.address || 'Area Soreang & Sekitarnya') }}
          </p>
          <p
            v-if="!isPickup && parsedAddress.landmark"
            class="text-[11px] text-amber-800 leading-snug"
          >
            Patokan: {{ parsedAddress.landmark }}
          </p>
          <p
            v-if="parsedNote.isExactCash"
            class="text-[11px] font-semibold text-[#0F3822]"
          >
            COD: Uang Pas
          </p>
          <p
            v-else-if="parsedNote.codPaidAmount"
            class="text-[11px] font-semibold text-[#0F3822] tabular-nums"
          >
            COD Bayar: {{ formatRupiah(parsedNote.codPaidAmount) }}
            <template v-if="parsedNote.codChangeAmount > 0">
              (Kembalian {{ formatRupiah(parsedNote.codChangeAmount) }})
            </template>
          </p>
        </div>
      </div>
    </div>

    <!-- Pemisah Sobekan Struk -->
    <div class="relative flex items-center py-1">
      <span class="h-5 w-5 rounded-full bg-[#F3F7F4] border-r border-gray-200/80 -ml-2.5 shrink-0" aria-hidden="true" />
      <div class="flex-1 border-t border-dashed border-gray-200 mx-1.5" />
      <span class="h-5 w-5 rounded-full bg-[#F3F7F4] border-l border-gray-200/80 -mr-2.5 shrink-0" aria-hidden="true" />
    </div>

    <!-- Bagian Rincian Menu & Biaya -->
    <div class="p-4 space-y-3.5">
      <div class="flex items-center justify-between">
        <span class="text-[10px] font-black uppercase tracking-wider text-gray-400">
          Rincian Menu
        </span>
        <span class="text-[11px] font-bold text-gray-600 tabular-nums">
          {{ totalItemsCount || invoiceData.items?.length || 0 }} Item
        </span>
      </div>

      <div class="space-y-3">
        <div
          v-for="(item, idx) in invoiceData.items"
          :key="item.id || item.productId || idx"
          class="flex items-start justify-between gap-2.5"
        >
          <div class="min-w-0 flex-1 space-y-0.5">
            <p class="text-xs font-bold text-gray-900 leading-snug">
              <span class="tabular-nums">{{ item.quantity }}×</span> {{ item.productNameSnapshot }}
            </p>
            <p v-if="formatOrderItemModifiers(item)" class="text-[11px] text-gray-500 leading-snug">
              {{ formatOrderItemModifiers(item) }}
            </p>
            <p v-if="item.note" class="text-[11px] text-gray-500 leading-snug">
              Catatan: {{ item.note }}
            </p>
          </div>

          <span class="text-xs font-bold text-gray-900 tabular-nums shrink-0 whitespace-nowrap">
            {{ formatRupiah(item.subtotal) }}
          </span>
        </div>
      </div>

      <!-- Catatan Pesanan (Per Transaksi, Sejajar Tracking) -->
      <div v-if="parsedNote.cleanNote" class="border-t border-gray-100 pt-2.5 space-y-0.5">
        <span class="text-[11px] font-medium text-gray-400 block">
          Catatan pesanan
        </span>
        <p class="text-xs text-gray-800 leading-snug">
          {{ parsedNote.cleanNote }}
        </p>
      </div>

      <!-- Pemisah Garis Putus -->
      <div class="border-t border-dashed border-gray-200 pt-3 space-y-2 text-xs">
        <div class="flex items-center justify-between gap-2 text-gray-600">
          <span>Subtotal Menu</span>
          <span class="font-semibold text-gray-900 tabular-nums shrink-0 whitespace-nowrap">
            {{ formatRupiah(invoiceData.subtotal ?? 0) }}
          </span>
        </div>

        <div
          v-if="!isPickup"
          class="flex items-center justify-between gap-2 text-gray-600"
        >
          <span>Ongkos Kirim</span>
          <span class="font-semibold text-gray-900 tabular-nums shrink-0 whitespace-nowrap">
            {{ formatRupiah(invoiceData.deliveryFee ?? 0) }}
          </span>
        </div>

        <template v-if="discountSummary.items.length > 0">
          <div
            v-for="disc in discountSummary.items"
            :key="disc.id"
            class="flex items-center justify-between gap-2 text-[#0F3822] font-semibold"
          >
            <span class="truncate">{{ disc.label }}</span>
            <span class="tabular-nums shrink-0 whitespace-nowrap">
              -{{ formatRupiah(disc.amount) }}
            </span>
          </div>
        </template>
        <template v-else>
          <div
            v-if="toSafeNumber(invoiceData.productDiscountTotal) > 0"
            class="flex items-center justify-between gap-2 text-[#0F3822] font-semibold"
          >
            <span>Diskon Produk</span>
            <span class="tabular-nums shrink-0 whitespace-nowrap">
              -{{ formatRupiah(invoiceData.productDiscountTotal) }}
            </span>
          </div>
          <div
            v-if="toSafeNumber(invoiceData.deliveryDiscount) > 0"
            class="flex items-center justify-between gap-2 text-[#0F3822] font-semibold"
          >
            <span>Diskon Ongkir</span>
            <span class="tabular-nums shrink-0 whitespace-nowrap">
              -{{ formatRupiah(invoiceData.deliveryDiscount) }}
            </span>
          </div>
        </template>

        <!-- Total Pembayaran & Logo Metode Bayar -->
        <div class="pt-3 border-t border-gray-100 flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <PaymentMethodLogo
              :logo-url="paymentMethodLogoUrl"
              :archetype="paymentMethodArchetype"
              :alt="paymentMethodLabel"
              size="sm"
              :disabled="isCancelled"
            />
            <div class="min-w-0">
              <span class="text-xs font-extrabold text-gray-900 block">
                Total Bayar
              </span>
              <span class="text-[11px] text-gray-500 block truncate">
                {{ paymentMethodLabel }}
              </span>
            </div>
          </div>

          <div class="text-right shrink-0">
            <span
              class="tabular-nums whitespace-nowrap block"
              :class="isCancelled ? 'text-base font-black text-gray-400 line-through' : 'text-lg font-black text-gray-900'"
            >
              {{ formatRupiah(invoiceData.totalAmount ?? 0) }}
            </span>
            <span
              v-if="!isCancelled && discountSummary.totalSavings > 0"
              class="text-[11px] font-bold text-[#0F3822] tabular-nums whitespace-nowrap block"
            >
              Hemat {{ formatRupiah(discountSummary.totalSavings) }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Footer Struk Jujur (Tanpa Barcode Palsu) -->
    <div class="bg-[#F7FAF8] border-t border-gray-100 px-4 py-3 text-center">
      <p class="text-[11px] text-gray-500 leading-relaxed">
        {{ footerNoteText }}
      </p>
    </div>
  </section>
</template>
