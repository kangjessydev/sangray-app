<script setup lang="ts">
import { computed } from 'vue';
import {
  AlertTriangle,
  Banknote,
  Bike,
  ChevronDown,
  Copy,
  FileText,
  Printer,
  ShieldCheck,
  Store,
} from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import {
  formatElapsedTime,
  getAdminOrderStatusText,
  getAdminPaymentMethodText,
  getElapsedTimeBadgeClass,
  getInitials,
  getItemOptionsText,
  getOrderPaymentProofUrl,
  getPaymentStatusLabel,
  getScheduleBadgeLabel,
  getServiceBadgeLabel,
  isPayOnFulfillmentOrder,
  parseOrderNoteAndCod,
} from '@/utils/adminOrderHelpers';
import { isGoSendOrder } from '@/composables/useAdminOrders';

const props = defineProps<{
  order: any;
  isUnopened: boolean;
  isExpanded: boolean;
  isMutatingThis: boolean;
}>();

const emit = defineEmits<{
  (e: 'open-detail', order: any): void;
  (e: 'copy-phone', phone: string): void;
  (e: 'toggle-expand', orderId: string): void;
  (e: 'open-print', order: any): void;
  (e: 'primary-action', order: any): void;
}>();

function getStatusPillClass(status: string): string {
  switch (status) {
    case 'awaiting_payment':
      return 'bg-rose-50 text-rose-700 border border-rose-200/80';
    case 'placed':
      return 'bg-[#0F3822]/10 text-[#0F3822] border border-[#0F3822]/20';
    case 'confirmed':
      return 'bg-sky-50 text-sky-800 border border-sky-200/80';
    case 'preparing':
      return 'bg-amber-50 text-amber-800 border border-amber-200/80';
    case 'ready':
    case 'completed':
      return 'bg-emerald-50 text-[#0F3822] border border-emerald-200/80';
    case 'delivering':
      return 'bg-cyan-50 text-cyan-800 border border-cyan-200/80';
    case 'cancelled':
      return 'bg-rose-50 text-rose-700 border border-rose-200/80';
    default:
      return 'bg-gray-100 text-gray-700';
  }
}

const displayStatusLabel = computed(() => {
  if (props.order.status === 'placed') return 'Pesanan Baru';
  if (props.order.status === 'confirmed') return 'Diterima';
  if (props.order.status === 'ready') {
    return props.order.orderType === 'delivery' ? 'Siap Diantar' : 'Siap Diambil';
  }
  return getAdminOrderStatusText(props.order.status);
});

const parsedNoteAndCod = computed(() =>
  parseOrderNoteAndCod(props.order.customerNote, props.order.totalAmount),
);

const scheduleBadge = computed(() => getScheduleBadgeLabel(props.order));

const primaryActionConfig = computed<
  { label: string; buttonClass: string; isPassive?: boolean } | null
>(() => {
  switch (props.order.status) {
    case 'awaiting_payment':
      return {
        label: 'Cek Mutasi / Konfirmasi',
        buttonClass: 'bg-rose-50 text-rose-800 border border-rose-200/80 hover:bg-rose-100/80',
      };
    case 'placed':
      return {
        label: 'Terima & Siapkan →',
        buttonClass: 'bg-[#0F3822] text-white hover:bg-[#18492E]',
      };
    case 'confirmed':
      return {
        label: 'Mulai Siapkan →',
        buttonClass: 'bg-[#C75A1F] text-white hover:bg-[#B24E19]',
      };
    case 'preparing':
      return {
        label: 'Selesai Disiapkan (Siap)',
        buttonClass: 'bg-[#C75A1F] text-white hover:bg-[#B24E19]',
      };
    case 'ready':
      if (props.order.orderType !== 'delivery') {
        return {
          label: 'Serahkan ke Pelanggan',
          buttonClass: 'bg-gray-100 text-gray-800 border border-gray-200/80 hover:bg-gray-200/70',
        };
      }
      if (isGoSendOrder(props.order)) {
        return {
          label: 'Serahkan ke Driver GoSend',
          buttonClass: 'bg-[#0F3822] text-white hover:bg-[#18492E]',
        };
      }
      return {
        label: 'Menunggu Kurir Kafe',
        buttonClass: 'bg-[#EEF3EF] text-[#0F3822] border border-[#0F3822]/15',
        isPassive: true,
      };
    case 'delivering':
      if (isGoSendOrder(props.order)) {
        return {
          label: 'Tandai Selesai',
          buttonClass: 'bg-[#C75A1F] text-white hover:bg-[#B24E19]',
        };
      }
      return {
        label: 'Sedang Diantar Kurir Kafe',
        buttonClass: 'bg-[#EEF3EF] text-[#0F3822] border border-[#0F3822]/15',
        isPassive: true,
      };
    default:
      return null;
  }
});
</script>

<template>
  <article
    role="button"
    tabindex="0"
    @click="emit('open-detail', order)"
    @keydown.enter.self.prevent="emit('open-detail', order)"
    @keydown.space.self.prevent="emit('open-detail', order)"
    class="rounded-3xl bg-white border border-gray-200/75 p-4 shadow-sm space-y-3 cursor-pointer hover:border-gray-300 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A32]/30"
    :class="isUnopened ? 'new-order-glow' : ''"
  >
    <!-- Header Kartu -->
    <div class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-1.5 min-w-0">
        <span class="font-mono text-[11px] font-semibold text-gray-500 whitespace-nowrap">
          {{ order.orderNumber }}
        </span>
        <span
          class="px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
          :class="getStatusPillClass(order.status)"
        >
          <span v-if="isUnopened" class="relative flex h-2 w-2 shrink-0" aria-hidden="true">
            <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
            <span class="relative inline-flex rounded-full h-2 w-2 bg-[#0F3822]" />
          </span>
          <span>{{ displayStatusLabel }}</span>
        </span>
      </div>

      <span
        class="px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 tabular-nums"
        :class="getElapsedTimeBadgeClass(order.createdAt)"
      >
        {{ formatElapsedTime(order.createdAt) }}
      </span>
    </div>

    <!-- Pelanggan & Layanan -->
    <div class="flex items-center justify-between gap-2 pt-0.5">
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="h-10 w-10 rounded-full bg-[#EAF2EC] text-[#0F3822] font-black text-xs flex items-center justify-center shrink-0">
          {{ getInitials(order.customerName) }}
        </div>
        <div class="min-w-0">
          <h2 class="text-sm font-black text-gray-900 truncate">{{ order.customerName }}</h2>
          <button
            v-if="order.customerPhone"
            type="button"
            @click.stop="emit('copy-phone', order.customerPhone)"
            class="text-xs text-gray-500 hover:text-[#0F3822] flex items-center gap-1 cursor-pointer tabular-nums"
          >
            <span>{{ order.customerPhone }}</span>
            <Copy class="h-3 w-3 text-gray-400" />
          </button>
        </div>
      </div>

      <div class="flex items-center gap-1.5 shrink-0">
        <span
          class="px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
          :class="order.orderType === 'delivery'
            ? 'bg-amber-50 text-amber-900 border border-amber-200/70'
            : 'bg-[#F3F7F4] text-[#0F3822] border border-emerald-200/70'"
        >
          <Bike v-if="order.orderType === 'delivery'" class="h-3 w-3" />
          <Store v-else class="h-3 w-3" />
          <span>{{ getServiceBadgeLabel(order) }}</span>
        </span>
        <span
          v-if="scheduleBadge"
          class="px-2 py-1 rounded-full text-[10px] font-bold whitespace-nowrap"
          :class="scheduleBadge === 'PO'
            ? 'bg-violet-50 text-violet-800 border border-violet-200/80'
            : scheduleBadge === 'Terjadwal'
              ? 'bg-sky-50 text-sky-800 border border-sky-200/80'
              : 'bg-gray-100 text-gray-700 border border-gray-200/80'"
        >
          {{ scheduleBadge }}
        </span>
      </div>
    </div>

    <!-- Kotak Daftar Item (Kitchen Checklist) -->
    <div class="rounded-2xl bg-[#F8FAF9] border border-gray-200/60 px-3.5 py-3">
      <div class="divide-y divide-gray-200/60">
        <div
          v-for="(item, idx) in (order.items || []).slice(0, 2)"
          :key="item.id || idx"
          class="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3 text-xs text-gray-800"
        >
          <div class="flex items-start gap-2.5 min-w-0 flex-1">
            <span class="bg-gray-100 rounded-md px-1.5 py-0.5 text-[11px] font-bold text-gray-700 tabular-nums shrink-0 mt-0.5">
              {{ item.quantity }}x
            </span>
            <div class="min-w-0 leading-snug">
              <span class="font-semibold text-gray-900">{{ item.productNameSnapshot }}</span>
              <span
                v-if="item.isPreorder"
                class="ml-1.5 px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 text-[10px] font-bold"
              >
                PO
              </span>
              <p v-if="getItemOptionsText(item)" class="mt-0.5 text-[11px] text-gray-500 leading-snug">
                {{ getItemOptionsText(item) }}
              </p>
              <p v-if="item.note" class="mt-0.5 text-[11px] italic text-[#C75A1F] leading-snug">
                {{ item.note }}
              </p>
            </div>
          </div>
          <span class="text-xs font-bold text-gray-900 tabular-nums shrink-0">
            {{ formatRupiah(item.subtotal || 0) }}
          </span>
        </div>
      </div>

      <div
        v-if="(order.items?.length || 0) > 2"
        class="grid transition-[grid-template-rows,opacity] duration-200 ease-out"
        :class="isExpanded ? 'grid-rows-[1fr] opacity-100 mt-2.5 pt-2.5 border-t border-gray-200/60' : 'grid-rows-[0fr] opacity-0'"
      >
        <div class="overflow-hidden divide-y divide-gray-200/60">
          <div
            v-for="(item, idx) in (order.items || []).slice(2)"
            :key="item.id || `extra-${idx}`"
            class="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3 text-xs text-gray-800"
          >
            <div class="flex items-start gap-2.5 min-w-0 flex-1">
              <span class="bg-gray-100 rounded-md px-1.5 py-0.5 text-[11px] font-bold text-gray-700 tabular-nums shrink-0 mt-0.5">
                {{ item.quantity }}x
              </span>
              <div class="min-w-0 leading-snug">
                <span class="font-semibold text-gray-900">{{ item.productNameSnapshot }}</span>
                <span
                  v-if="item.isPreorder"
                  class="ml-1.5 px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 text-[10px] font-bold"
                >
                  PO
                </span>
                <p v-if="getItemOptionsText(item)" class="mt-0.5 text-[11px] text-gray-500 leading-snug">
                  {{ getItemOptionsText(item) }}
                </p>
                <p v-if="item.note" class="mt-0.5 text-[11px] italic text-[#C75A1F] leading-snug">
                  {{ item.note }}
                </p>
              </div>
            </div>
            <span class="text-xs font-bold text-gray-900 tabular-nums shrink-0">
              {{ formatRupiah(item.subtotal || 0) }}
            </span>
          </div>
        </div>
      </div>

      <button
        v-if="(order.items?.length || 0) > 2"
        type="button"
        @click.stop="emit('toggle-expand', order.id)"
        class="mt-2.5 pt-2 border-t border-gray-200/60 w-full flex items-center justify-between gap-2 text-[11px] font-bold text-[#0F3822] hover:underline cursor-pointer text-left"
      >
        <span class="truncate">
          {{
            isExpanded
              ? 'Sembunyikan item'
              : `+${order.items.length - 2} item lainnya${order.items[2]?.productNameSnapshot ? ` (${order.items[2].productNameSnapshot})` : ''}`
          }}
        </span>
        <ChevronDown
          class="h-3.5 w-3.5 shrink-0 transition-transform duration-200"
          :class="{ 'rotate-180': isExpanded }"
        />
      </button>
    </div>

    <!-- Kotak Catatan Transaksi Terpisah -->
    <div
      v-if="parsedNoteAndCod.cleanNote"
      class="rounded-2xl bg-amber-50/70 border border-amber-200/70 px-3.5 py-2.5 flex items-start gap-2 text-xs text-amber-950"
    >
      <FileText class="h-3.5 w-3.5 text-amber-700 shrink-0 mt-0.5" />
      <p class="leading-snug">
        <strong class="font-bold">Catatan:</strong>
        {{ parsedNoteAndCod.cleanNote }}
      </p>
    </div>

    <!-- Strip Pembayaran 1 Baris Utuh -->
    <div
      v-if="order.paymentStatus !== 'paid' && !isPayOnFulfillmentOrder(order)"
      class="rounded-2xl bg-rose-50/75 border border-rose-200/80 px-3.5 py-2.5 flex items-center justify-between gap-2"
    >
      <span class="inline-flex items-center gap-1.5 text-xs font-extrabold text-rose-800 min-w-0">
        <AlertTriangle class="h-3.5 w-3.5 text-rose-600 shrink-0" />
        <span class="truncate">{{ getPaymentStatusLabel(order.paymentStatus, order.paymentMethodCodeSnapshot) }} • {{ getAdminPaymentMethodText(order.paymentMethodCodeSnapshot) }}</span>
      </span>
      <div class="flex items-center gap-1.5 shrink-0">
        <span
          v-if="order.status === 'awaiting_payment' && (order.hasPaymentProof || getOrderPaymentProofUrl(order))"
          class="inline-flex items-center rounded-full bg-emerald-100 border border-emerald-300/80 px-2 py-0.5 text-[10px] font-bold text-[#0F3822]"
        >
          Ada Bukti
        </span>
        <span class="text-xs font-black text-rose-900 tabular-nums">
          {{ formatRupiah(order.totalAmount) }}
        </span>
      </div>
    </div>

    <div
      v-else-if="isPayOnFulfillmentOrder(order) && order.paymentStatus !== 'paid'"
      class="rounded-2xl bg-amber-50/70 border border-amber-300/80 px-3.5 py-2.5 space-y-1"
    >
      <div class="flex items-center justify-between gap-2">
        <span class="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-950 min-w-0">
          <Banknote class="h-3.5 w-3.5 text-[#C75A1F] shrink-0" />
          <span>Tagihan COD:</span>
        </span>
        <span class="text-xs font-black text-gray-900 tabular-nums shrink-0">
          {{ formatRupiah(order.totalAmount) }}
        </span>
      </div>
      <div
        v-if="parsedNoteAndCod.isExactCash"
        class="text-[11px] font-semibold text-emerald-800 flex items-center justify-between"
      >
        <span>Pembayaran COD</span>
        <span>Uang Pas</span>
      </div>
      <div
        v-else-if="parsedNoteAndCod.codPaidAmount"
        class="text-[11px] font-semibold text-amber-900 flex items-center justify-between tabular-nums"
      >
        <span>Bayar {{ formatRupiah(parsedNoteAndCod.codPaidAmount) }}</span>
        <span v-if="parsedNoteAndCod.codChangeAmount > 0">
          Kembalian {{ formatRupiah(parsedNoteAndCod.codChangeAmount) }}
        </span>
        <span v-else>Uang Pas</span>
      </div>
    </div>

    <div
      v-else
      class="rounded-2xl bg-emerald-50/75 border border-emerald-200/80 px-3.5 py-2.5 flex items-center justify-between gap-2"
    >
      <span class="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0F3822] min-w-0">
        <ShieldCheck class="h-3.5 w-3.5 text-[#0F3822] shrink-0" />
        <span class="truncate">LUNAS • {{ getAdminPaymentMethodText(order.paymentMethodCodeSnapshot) }}</span>
      </span>
      <span class="text-xs font-black text-[#0F3822] tabular-nums shrink-0">
        {{ formatRupiah(order.totalAmount) }}
      </span>
    </div>

    <!-- Baris Aksi Bawah ([ Print ] + [ Aksi Utama ]) -->
    <div class="flex items-center gap-2 pt-0.5">
      <button
        type="button"
        @click.stop="emit('open-print', order)"
        aria-label="Cetak struk"
        class="h-10 w-10 rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 flex items-center justify-center shrink-0 cursor-pointer transition"
      >
        <Printer class="h-4 w-4" />
      </button>
      <div
        v-if="primaryActionConfig?.isPassive"
        class="flex-1 h-10 px-4 rounded-xl text-xs font-extrabold whitespace-nowrap flex items-center justify-center gap-1.5 select-none"
        :class="primaryActionConfig.buttonClass"
      >
        <Bike class="h-3.5 w-3.5 shrink-0" />
        <span>{{ primaryActionConfig.label }}</span>
      </div>
      <button
        v-else-if="primaryActionConfig"
        type="button"
        :disabled="isMutatingThis"
        @click.stop="emit('primary-action', order)"
        class="flex-1 h-10 px-4 rounded-xl text-xs font-extrabold whitespace-nowrap flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        :class="primaryActionConfig.buttonClass"
      >
        {{ isMutatingThis ? 'Memproses...' : primaryActionConfig.label }}
      </button>
    </div>
  </article>
</template>

<style scoped>
@keyframes newOrderGlow {
  0%,
  100% {
    box-shadow:
      0 1px 2px 0 rgb(0 0 0 / 0.05),
      0 0 0 0 rgba(15, 56, 34, 0.14);
  }
  50% {
    box-shadow:
      0 4px 14px -2px rgba(15, 56, 34, 0.16),
      0 0 0 3px rgba(16, 185, 129, 0.18);
  }
}

.new-order-glow {
  animation: newOrderGlow 2.4s ease-in-out infinite;
}

@media (prefers-reduced-motion: reduce) {
  .new-order-glow {
    animation: none;
    box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.25);
  }
}
</style>
