<script setup lang="ts">
import { Check } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';
import { formatRupiah } from '@/api/client';
import { needsCodCollection, QUICK_RECEIVER_CHIPS } from '@/composables/useCourierDashboard';

defineProps<{
  open: boolean;
  order: any | null;
  receiverNote: string;
  isCodCashReceived: boolean;
  isSubmitting: boolean;
}>();

const emit = defineEmits<{
  'update:open': [value: boolean];
  'update:receiverNote': [value: string];
  'update:isCodCashReceived': [value: boolean];
  confirm: [];
}>();
</script>

<template>
  <BottomSheet
    :open="open"
    title="Selesaikan Pengantaran"
    :description="order ? `Pesanan ${order.orderNumber} • ${order.customerName}` : ''"
    :show-close-button="true"
    content-class="p-5"
    @update:open="emit('update:open', $event)"
  >
    <div v-if="order" class="space-y-4">
      <div>
        <label for="courier-receiver-note" class="block text-xs font-bold text-gray-700 mb-2">
          Diterima oleh:
        </label>
        <div class="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1 mb-2.5">
          <button
            v-for="chip in QUICK_RECEIVER_CHIPS"
            :key="chip"
            type="button"
            @click="emit('update:receiverNote', chip)"
            class="whitespace-nowrap shrink-0 min-h-9 px-3.5 py-1.5 rounded-full text-xs font-bold transition-[background-color,color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            :class="receiverNote === chip
              ? 'bg-[#0F3822] text-white'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'"
          >
            {{ chip }}
          </button>
        </div>
        <input
          id="courier-receiver-note"
          :value="receiverNote"
          @input="emit('update:receiverNote', ($event.target as HTMLInputElement).value)"
          type="text"
          maxlength="150"
          placeholder="Catatan penerima..."
          class="w-full h-12 rounded-xl border border-gray-200 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        />
      </div>

      <label
        v-if="needsCodCollection(order)"
        class="flex items-start gap-3 rounded-2xl bg-amber-50 border border-amber-200 p-3.5 cursor-pointer"
      >
        <input
          :checked="isCodCashReceived"
          @change="emit('update:isCodCashReceived', ($event.target as HTMLInputElement).checked)"
          type="checkbox"
          class="mt-0.5 h-5 w-5 shrink-0 rounded border-amber-400 accent-[#0F3822]"
        />
        <span class="text-xs text-amber-950 leading-snug">
          Saya sudah menerima uang tunai COD sebesar
          <strong class="font-black tabular-nums">{{ formatRupiah(order.totalAmount) }}</strong>
          secara lunas.
        </span>
      </label>
    </div>

    <template v-if="order" #footer>
      <div class="p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          @click="emit('confirm')"
          :disabled="
            isSubmitting ||
            (needsCodCollection(order) && !isCodCashReceived)
          "
          class="w-full h-12 rounded-xl bg-[#0F3822] text-white text-sm font-extrabold flex items-center justify-center gap-2 hover:bg-[#0b2a19] transition-[background-color,opacity] duration-150 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F3822]"
        >
          <Check class="h-4 w-4" aria-hidden="true" />
          <span>Konfirmasi Selesai</span>
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
