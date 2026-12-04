<script setup lang="ts">
import { AlertTriangle, CheckCircle2, ShieldCheck, Store, X } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';
import { formatRupiah } from '@/api/client';
import { getPickupVerificationCode } from '@/utils/orderHelper';

withDefaults(
  defineProps<{
    open: boolean;
    order: any | null;
    loading?: boolean;
  }>(),
  {
    loading: false,
  },
);

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'confirm'): void;
}>();
</script>

<template>
  <BottomSheet
    :open="open"
    title="Serahkan Pesanan Pickup"
    :description="`#${order?.orderNumber ?? ''} • ${order?.customerName ?? ''}`"
    max-height-class="max-h-[88vh]"
    content-class="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
    @update:open="emit('update:open', $event)"
  >
    <template #header="{ close }">
      <div class="flex items-start justify-between gap-3 pb-3 border-b border-gray-100">
        <div class="flex items-start gap-3 min-w-0">
          <div class="h-10 w-10 rounded-2xl bg-[#EAF2EC] text-[#0F3822] flex items-center justify-center shrink-0">
            <Store class="h-5 w-5" />
          </div>
          <div class="min-w-0">
            <p class="text-base font-black text-gray-900">Serahkan Pesanan Pickup</p>
            <p class="text-xs text-gray-500 mt-0.5 tabular-nums truncate">
              #{{ order?.orderNumber }} • {{ order?.customerName }}
            </p>
          </div>
        </div>

        <button
          type="button"
          @click="close"
          aria-label="Tutup serah terima pickup"
          class="h-8 w-8 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center hover:bg-gray-200 transition cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <X class="h-4 w-4" />
        </button>
      </div>
    </template>

    <div v-if="order" class="py-4 space-y-3.5">
      <div class="rounded-2xl bg-[#F2F7F4] border border-[#0F3822]/20 p-3.5 text-center space-y-1">
        <span class="text-[10px] font-black uppercase tracking-wider text-[#0F3822]/80 block">
          Kode Ambil Pelanggan
        </span>
        <p class="font-mono text-2xl font-black tracking-[0.18em] text-[#0F3822] tabular-nums">
          {{ getPickupVerificationCode(order.orderNumber) }}
        </p>
        <p class="text-[11px] text-gray-600 leading-snug">
          Cocokkan kode ini dan nama pemesan di layar pelanggan sebelum menyerahkan pesanan.
        </p>
      </div>

      <div class="rounded-2xl bg-[#F7FAF8] border border-gray-200/80 p-3.5 space-y-2 text-xs">
        <div class="flex items-center justify-between gap-2">
          <span class="text-gray-500 font-semibold">Nomor Order</span>
          <span class="font-mono font-bold text-gray-900">#{{ order.orderNumber }}</span>
        </div>
        <div class="flex items-center justify-between gap-2">
          <span class="text-gray-500 font-semibold">Pelanggan</span>
          <span class="font-bold text-gray-900">{{ order.customerName || 'Pelanggan' }}</span>
        </div>
        <div class="pt-2 border-t border-gray-200/70 flex items-center justify-between gap-2">
          <span class="font-bold text-gray-900">Total Tagihan</span>
          <span class="text-sm font-black text-[#0F3822] tabular-nums">
            {{ formatRupiah(order.totalAmount || 0) }}
          </span>
        </div>
      </div>

      <div
        v-if="order.paymentStatus === 'paid'"
        class="rounded-2xl bg-emerald-50 border border-emerald-200/80 p-3.5 flex items-center gap-2.5 text-xs text-[#0F3822]"
      >
        <ShieldCheck class="h-4 w-4 shrink-0" />
        <span class="font-extrabold">Status Pembayaran: LUNAS</span>
      </div>
      <div
        v-else
        class="rounded-2xl bg-amber-50 border border-amber-300/80 p-3.5 flex items-start gap-2.5 text-xs text-amber-950"
      >
        <AlertTriangle class="h-4 w-4 text-[#C75A1F] shrink-0 mt-0.5" />
        <div class="leading-snug">
          <p class="font-extrabold">Pembayaran Belum Lunas</p>
          <p class="mt-0.5 text-[11px] text-amber-900 tabular-nums">
            Pastikan pembayaran digital (QRIS / Transfer) sebesar <strong>{{ formatRupiah(order.totalAmount || 0) }}</strong> sudah terverifikasi lunas sebelum pesanan diserahkan.
          </p>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="pt-3 border-t border-gray-100">
        <button
          type="button"
          :disabled="loading"
          @click="emit('confirm')"
          class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-[#18492E] transition disabled:opacity-60 cursor-pointer"
        >
          <CheckCircle2 class="h-4 w-4" />
          <span>{{ loading ? 'Menyimpan...' : 'Konfirmasi Sudah Diserahkan' }}</span>
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
