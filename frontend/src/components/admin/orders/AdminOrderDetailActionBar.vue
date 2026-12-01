<script setup lang="ts">
import { ArrowRight, Bike, Check, CheckCircle2 } from 'lucide-vue-next';
import { isPayOnFulfillmentOrder } from '@/utils/adminOrderHelpers';

defineProps<{
  order: any;
  actionLoading: string | null;
  isCafeCourierOrder: boolean;
  isGoSendOrder: boolean;
}>();

const emit = defineEmits<{
  openPaymentConfirm: [];
  openPrepare: [];
  markReady: [];
  openGoSend: [mode: 'handover' | 'complete'];
  openPickupHandover: [];
}>();
</script>

<template>
  <div
    class="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-gray-200/80 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
  >
    <div class="max-w-md mx-auto flex items-center gap-2">
      <!-- Prioritas 1: Konfirmasi Pembayaran Non-Tunai -->
      <button
        v-if="order.paymentStatus !== 'paid' && !isPayOnFulfillmentOrder(order)"
        type="button"
        @click="emit('openPaymentConfirm')"
        :disabled="actionLoading === 'payment'"
        class="w-full h-11 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
      >
        <span>{{ actionLoading === 'payment' ? 'Memverifikasi...' : 'Konfirmasi Pembayaran Lunas' }}</span>
        <ArrowRight class="h-4 w-4 shrink-0" />
      </button>

      <!-- Prioritas 2: Alur Dapur -->
      <template v-else>
        <button
          v-if="order.status === 'placed'"
          type="button"
          @click="emit('openPrepare')"
          :disabled="actionLoading === 'status'"
          class="w-full h-11 rounded-full bg-[#0F3822] hover:bg-[#18492E] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
        >
          <span>{{ actionLoading === 'status' ? 'Memproses...' : 'Terima & Siapkan' }}</span>
          <ArrowRight class="h-4 w-4 shrink-0" />
        </button>

        <button
          v-else-if="order.status === 'confirmed'"
          type="button"
          @click="emit('openPrepare')"
          :disabled="actionLoading === 'status'"
          class="w-full h-11 rounded-full bg-[#C75A1F] hover:bg-[#B34D16] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
        >
          <span>{{ actionLoading === 'status' ? 'Memproses...' : 'Mulai Siapkan' }}</span>
          <ArrowRight class="h-4 w-4 shrink-0" />
        </button>

        <button
          v-else-if="order.status === 'preparing'"
          type="button"
          @click="emit('markReady')"
          :disabled="actionLoading === 'status'"
          class="w-full h-11 rounded-full bg-[#0F3822] hover:bg-[#18492E] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
        >
          <span>
            {{
              actionLoading === 'status'
                ? 'Memproses...'
                : order.orderType === 'delivery'
                  ? 'Siap Diantar'
                  : 'Siap Diambil'
            }}
          </span>
          <ArrowRight class="h-4 w-4 shrink-0" />
        </button>

        <div
          v-else-if="isCafeCourierOrder && (order.status === 'ready' || order.status === 'delivering')"
          class="w-full h-11 rounded-full bg-[#EEF3EF] border border-[#0F3822]/15 text-[#0F3822] text-xs font-extrabold flex items-center justify-center gap-1.5 select-none"
        >
          <Bike class="h-4 w-4 shrink-0" />
          <span>{{ order.status === 'ready' ? 'Menunggu Kurir Kafe' : 'Sedang Diantar Kurir Kafe' }}</span>
        </div>

        <button
          v-else-if="isGoSendOrder && order.status === 'ready'"
          type="button"
          @click="emit('openGoSend', 'handover')"
          :disabled="actionLoading === 'status'"
          class="w-full h-11 rounded-full bg-[#0F3822] hover:bg-[#18492E] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
        >
          <span>{{ actionLoading === 'status' ? 'Memproses...' : 'Serahkan ke Driver GoSend' }}</span>
          <ArrowRight class="h-4 w-4 shrink-0" />
        </button>

        <button
          v-else-if="isGoSendOrder && order.status === 'delivering'"
          type="button"
          @click="emit('openGoSend', 'complete')"
          :disabled="actionLoading === 'status'"
          class="w-full h-11 rounded-full bg-[#C75A1F] hover:bg-[#B24E19] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
        >
          <CheckCircle2 class="h-4 w-4 shrink-0" />
          <span>{{ actionLoading === 'status' ? 'Memproses...' : 'Tandai Selesai' }}</span>
        </button>

        <button
          v-else-if="order.orderType !== 'delivery' && order.status === 'ready'"
          type="button"
          @click="emit('openPickupHandover')"
          :disabled="actionLoading === 'status'"
          class="w-full h-11 rounded-full bg-[#0F3822] hover:bg-[#18492E] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
        >
          <Check class="h-4 w-4 shrink-0" />
          <span>{{ actionLoading === 'status' ? 'Memproses...' : 'Serahkan ke Pelanggan' }}</span>
        </button>
      </template>
    </div>
  </div>
</template>
