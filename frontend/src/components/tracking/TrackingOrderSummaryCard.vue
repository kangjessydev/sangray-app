<script setup lang="ts">
import { computed } from 'vue';
import { Bike, ExternalLink, MapPin, MessageCircle, Phone, Store } from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import PaymentMethodLogo from '@/components/payment/PaymentMethodLogo.vue';
import {
  getAdminPaymentMethodText,
  getPaymentStatusBadgeClass,
  getPaymentStatusLabel,
} from '@/utils/adminOrderHelpers';
import { toSafeNumber } from '@/composables/useTrackingOrder';

const props = defineProps<{
  orderData: any;
  parsedAddress: { address: string; landmark: string | null };
  parsedNote: {
    cleanNote: string;
    isExactCash: boolean;
    codPaidAmount: number | null;
    codChangeAmount: number;
  };
  whatsappSupportUrl: string;
  outletAddress?: string;
  outletMapsUrl?: string;
  isAwaitingPayment?: boolean;
  isAwaitingPaymentVerification?: boolean;
}>();

const safeOutletMapsUrl = computed(() => {
  const raw = typeof props.outletMapsUrl === 'string' ? props.outletMapsUrl.trim() : '';
  return /^https?:\/\//i.test(raw) ? raw : '';
});

const isDelivery = computed(() => (props.orderData?.orderType || 'delivery') === 'delivery');

const fulfillmentTitle = computed(() => {
  if (!isDelivery.value) return 'Ambil Sendiri';
  return (
    props.orderData?.delivery?.shippingMethodNameSnapshot ||
    (props.orderData?.delivery?.deliveryType === 'gosend_estimate' ? 'Estimasi GoSend' : 'Kurir Kafe')
  );
});

const fulfillmentSubtitle = computed(() => {
  const timing =
    props.orderData?.delivery?.deliveryTimingType || props.orderData?.deliveryTimingType;
  if (timing === 'scheduled') return 'Pesanan Terjadwal';
  return isDelivery.value ? 'Pengantaran Langsung' : 'Ambil di Outlet';
});

const paymentMethodLabel = computed(() => {
  if (props.orderData?.paymentMethodSnapshot?.name) {
    return String(props.orderData.paymentMethodSnapshot.name);
  }
  return getAdminPaymentMethodText(
    props.orderData?.paymentMethodCodeSnapshot || props.orderData?.paymentMethodCode,
  );
});

const paymentMethodLogoUrl = computed(
  () => props.orderData?.paymentMethodSnapshot?.config?.logoUrl || null,
);

const paymentMethodArchetype = computed(() => {
  const snapArch = props.orderData?.paymentMethodSnapshot?.archetype;
  if (snapArch) return snapArch;
  const code = props.orderData?.paymentMethodCodeSnapshot || props.orderData?.paymentMethodCode || '';
  if (code === 'bank_transfer') return 'account_transfer';
  if (code === 'cash' || code === 'cash_pickup') return 'pay_on_fulfillment';
  return 'qr_image';
});

const supportButtonLabel = computed(() =>
  props.isAwaitingPayment ? 'Chat Kasir' : 'Chat Kafe',
);

const resolvedPaymentStatusLabel = computed(() => {
  const status = String(props.orderData?.paymentStatus || '').trim().toLowerCase();
  if (props.isAwaitingPaymentVerification && status !== 'paid') {
    return 'DICEK KASIR';
  }
  return getPaymentStatusLabel(
    props.orderData?.paymentStatus,
    props.orderData?.paymentMethodCodeSnapshot || props.orderData?.paymentMethodCode,
  );
});

const resolvedPaymentStatusBadgeClass = computed(() => {
  const status = String(props.orderData?.paymentStatus || '').trim().toLowerCase();
  if (props.isAwaitingPaymentVerification && status !== 'paid') {
    return 'bg-amber-50 text-amber-800 border border-amber-200/80';
  }
  return getPaymentStatusBadgeClass(
    props.orderData?.paymentStatus,
    props.orderData?.paymentMethodCodeSnapshot || props.orderData?.paymentMethodCode,
  );
});

const itemizedDiscounts = computed<Array<{ id: string; label: string; amount: number }>>(() => {
  const rawList = Array.isArray(props.orderData?.discounts) ? props.orderData.discounts : [];
  const mapped = rawList
    .map((d: any, idx: number) => ({
      id: String(d?.id || `disc-${idx}`),
      label: String(d?.description || 'Diskon Promo').trim(),
      amount: toSafeNumber(d?.discountAmount),
    }))
    .filter((d: { amount: number }) => d.amount > 0);
  return mapped;
});

const totalSavings = computed(() => {
  if (itemizedDiscounts.value.length > 0) {
    return itemizedDiscounts.value.reduce((sum, d) => sum + d.amount, 0);
  }
  return (
    toSafeNumber(props.orderData?.productDiscountTotal) +
    toSafeNumber(props.orderData?.deliveryDiscount)
  );
});

function formatItemModifiers(item: any): string {
  const parts: string[] = [];
  if (typeof item?.variantNameSnapshot === 'string' && item.variantNameSnapshot.trim()) {
    const variantParts = item.variantNameSnapshot
      .split(/[•·,]/)
      .map((v: string) => v.trim())
      .filter(Boolean);
    parts.push(...variantParts);
  }
  if (Array.isArray(item?.addons)) {
    for (const addon of item.addons) {
      const label = String(addon?.addonNameSnapshot || addon?.name || '').trim();
      if (label) parts.push(label);
    }
  }
  return parts.join(', ');
}
</script>

<template>
  <div class="space-y-4">
    <!-- Kartu Info Pengantaran / Ambil Sendiri -->
    <div class="rounded-3xl bg-white border border-gray-200/80 p-4 shadow-2xs space-y-3">
      <div class="flex items-center gap-3">
        <div class="h-9 w-9 rounded-2xl bg-[#E5ECE7] text-[#0F3822] flex items-center justify-center shrink-0">
          <Bike v-if="isDelivery" class="h-4 w-4 stroke-[2]" />
          <Store v-else class="h-4 w-4 stroke-[2]" />
        </div>
        <div class="min-w-0 flex-1">
          <p class="text-xs font-extrabold text-gray-900 leading-snug">
            {{ fulfillmentTitle }}
          </p>
          <p class="text-[11px] text-gray-500">
            {{ fulfillmentSubtitle }}
          </p>
        </div>
      </div>

      <!-- Info Kurir (Khusus Saat Sedang Diantar) -->
      <div
        v-if="isDelivery && orderData.status === 'delivering' && orderData.courierName"
        class="pt-3 border-t border-gray-100 flex items-center justify-between gap-2"
      >
        <div class="min-w-0">
          <p class="text-[10px] font-bold uppercase tracking-wider text-gray-400">Kurir Pengantar</p>
          <p class="text-xs font-extrabold text-gray-900 truncate">{{ orderData.courierName }}</p>
        </div>
        <a
          v-if="orderData.courierPhone"
          :href="`tel:${orderData.courierPhone}`"
          class="px-3 py-1.5 rounded-full bg-[#E5ECE7] text-[#0F3822] text-[11px] font-bold inline-flex items-center gap-1.5 hover:bg-[#D5E3D8] shrink-0 transition-colors"
        >
          <Phone class="h-3.5 w-3.5" />
          <span>Hubungi</span>
        </a>
      </div>

      <!-- Alamat & Patokan Kurir (Terpisah dari Catatan Pesanan) -->
      <div
        v-if="isDelivery && orderData.deliveryAddress"
        class="pt-3 border-t border-gray-100 flex items-start gap-2.5"
      >
        <MapPin class="h-4 w-4 text-[#0F3822] shrink-0 mt-0.5" />
        <div class="min-w-0 text-xs space-y-1">
          <p class="font-semibold text-gray-900 leading-snug">
            {{ parsedAddress.address }}
          </p>
          <p v-if="parsedAddress.landmark" class="text-[11px] text-amber-800">
            Patokan kurir: {{ parsedAddress.landmark }}
          </p>
          <p v-if="parsedNote.isExactCash" class="text-[11px] font-semibold text-[#0F3822]">
            COD: Uang Pas
          </p>
          <p v-else-if="parsedNote.codPaidAmount" class="text-[11px] font-semibold text-[#0F3822] tabular-nums">
            COD Bayar: {{ formatRupiah(parsedNote.codPaidAmount) }}
            <template v-if="parsedNote.codChangeAmount > 0">
              (Kembalian {{ formatRupiah(parsedNote.codChangeAmount) }})
            </template>
          </p>
        </div>
      </div>

      <div
        v-if="!isDelivery && (outletAddress || parsedNote.isExactCash || parsedNote.codPaidAmount)"
        class="pt-3 border-t border-gray-100 text-xs space-y-2"
      >
        <div v-if="outletAddress" class="flex items-start justify-between gap-2.5">
          <div class="flex items-start gap-2 min-w-0">
            <MapPin class="h-4 w-4 text-[#0F3822] shrink-0 mt-0.5" />
            <p class="font-semibold text-gray-800 leading-snug">
              {{ outletAddress }}
            </p>
          </div>
          <a
            v-if="safeOutletMapsUrl"
            :href="safeOutletMapsUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="px-2.5 py-1 rounded-full bg-[#F7FAF8] border border-gray-200 text-[11px] font-bold text-[#0F3822] inline-flex items-center gap-1 hover:bg-[#EFF5F1] shrink-0 transition-colors"
          >
            <span>Arah</span>
            <ExternalLink class="h-3 w-3" />
          </a>
        </div>
        <p v-if="parsedNote.isExactCash" class="text-[11px] font-semibold text-[#0F3822]">
          Bayar Tunai: Uang Pas
        </p>
        <p v-else-if="parsedNote.codPaidAmount" class="text-[11px] font-semibold text-[#0F3822] tabular-nums">
          Bayar Tunai: {{ formatRupiah(parsedNote.codPaidAmount) }}
          <template v-if="parsedNote.codChangeAmount > 0">
            (Kembalian {{ formatRupiah(parsedNote.codChangeAmount) }})
          </template>
        </p>
      </div>

      <!-- Baris Penerima & Bantuan -->
      <div class="pt-3 border-t border-gray-100 flex items-center justify-between gap-3">
        <div class="min-w-0">
          <p class="text-xs font-bold text-gray-900 truncate">
            {{ orderData.customerName || 'Pelanggan' }}
          </p>
          <p class="text-[11px] text-gray-500 font-mono truncate">
            {{ orderData.customerPhone || '-' }}
          </p>
        </div>

        <a
          v-if="whatsappSupportUrl && !isAwaitingPaymentVerification"
          :href="whatsappSupportUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="px-3 py-1.5 rounded-full bg-[#F7FAF8] border border-gray-200 text-xs font-bold text-[#0F3822] flex items-center gap-1.5 hover:bg-[#EFF5F1] shrink-0 transition-colors"
        >
          <MessageCircle class="h-3.5 w-3.5" />
          <span>{{ supportButtonLabel }}</span>
        </a>
      </div>
    </div>

    <!-- Kartu Daftar Item & Rincian Biaya -->
    <div class="rounded-3xl bg-white border border-gray-200/80 p-4 shadow-2xs space-y-3.5">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-xs font-black text-gray-900 uppercase tracking-wider">
          Rincian Pesanan ({{ orderData.items?.length || 0 }})
        </h2>
        <span
          class="px-2.5 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0"
          :class="resolvedPaymentStatusBadgeClass"
        >
          {{ resolvedPaymentStatusLabel }}
        </span>
      </div>

      <div class="divide-y divide-gray-100">
        <div
          v-for="(item, idx) in orderData.items"
          :key="item.id || item.productId || idx"
          class="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
        >
          <div class="min-w-0">
            <p class="text-xs font-bold text-gray-900 leading-snug">
              {{ item.quantity }}x {{ item.productNameSnapshot }}
            </p>
            <p v-if="formatItemModifiers(item)" class="text-[11px] text-gray-500 leading-relaxed mt-0.5">
              {{ formatItemModifiers(item) }}
            </p>
            <p v-if="item.note" class="text-[11px] text-gray-500 mt-0.5">
              Catatan: {{ item.note }}
            </p>
          </div>

          <span class="text-xs font-bold text-gray-900 tabular-nums shrink-0 whitespace-nowrap">
            {{ formatRupiah(item.subtotal) }}
          </span>
        </div>
      </div>

      <!-- Catatan Pesanan Datar (Menyatu dengan Ritme Struk) -->
      <div
        v-if="parsedNote.cleanNote"
        class="pt-3 border-t border-gray-100 space-y-0.5 text-xs"
      >
        <p class="text-[11px] text-gray-500">Catatan pesanan</p>
        <p class="text-xs font-medium text-gray-800 leading-snug">
          {{ parsedNote.cleanNote }}
        </p>
      </div>

      <div class="pt-3 border-t border-gray-100 space-y-1.5 text-xs">
        <div class="flex justify-between text-gray-600">
          <span>Subtotal Menu</span>
          <span class="font-semibold text-gray-900 tabular-nums shrink-0 whitespace-nowrap">
            {{ formatRupiah(orderData.subtotal ?? 0) }}
          </span>
        </div>

        <div v-if="isDelivery" class="flex justify-between text-gray-600">
          <span>Ongkos Kirim</span>
          <span class="font-semibold text-gray-900 tabular-nums shrink-0 whitespace-nowrap">
            {{ formatRupiah(orderData.deliveryFee ?? 0) }}
          </span>
        </div>

        <!-- Potongan Harga Dirinci Satu Per Satu (dari order_discounts) -->
        <template v-if="itemizedDiscounts.length > 0">
          <div
            v-for="disc in itemizedDiscounts"
            :key="disc.id"
            class="flex justify-between gap-2 text-[#0F3822] font-semibold"
          >
            <span class="truncate">{{ disc.label }}</span>
            <span class="tabular-nums shrink-0 whitespace-nowrap">
              -{{ formatRupiah(disc.amount) }}
            </span>
          </div>
        </template>

        <!-- Fallback untuk order historis tanpa relasi order_discounts -->
        <template v-else>
          <div
            v-if="toSafeNumber(orderData.productDiscountTotal) > 0"
            class="flex justify-between text-[#0F3822] font-semibold"
          >
            <span>Diskon Produk</span>
            <span class="tabular-nums shrink-0 whitespace-nowrap">
              -{{ formatRupiah(orderData.productDiscountTotal) }}
            </span>
          </div>

          <div
            v-if="toSafeNumber(orderData.deliveryDiscount) > 0"
            class="flex justify-between text-[#0F3822] font-semibold"
          >
            <span>Diskon Ongkir</span>
            <span class="tabular-nums shrink-0 whitespace-nowrap">
              -{{ formatRupiah(orderData.deliveryDiscount) }}
            </span>
          </div>
        </template>

        <div class="pt-2.5 border-t border-gray-100 flex items-center justify-between gap-3">
          <div class="flex items-center gap-2 min-w-0">
            <PaymentMethodLogo
              :logo-url="paymentMethodLogoUrl"
              :archetype="paymentMethodArchetype"
              :alt="paymentMethodLabel"
              size="sm"
            />
            <div class="min-w-0">
              <span class="font-black text-gray-900 block leading-tight">Total Bayar</span>
              <span class="text-[11px] text-gray-500 block truncate">
                {{ paymentMethodLabel }}
              </span>
            </div>
          </div>
          <div class="text-right shrink-0">
            <span
              class="block text-base font-black tabular-nums whitespace-nowrap"
              :class="
                orderData.status === 'cancelled'
                  ? 'text-gray-400 line-through'
                  : 'text-[#0F3822]'
              "
            >
              {{ formatRupiah(orderData.totalAmount ?? 0) }}
            </span>
            <span
              v-if="totalSavings > 0 && orderData.status !== 'cancelled'"
              class="block text-[10px] font-bold text-emerald-700 tabular-nums"
            >
              Hemat {{ formatRupiah(totalSavings) }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
