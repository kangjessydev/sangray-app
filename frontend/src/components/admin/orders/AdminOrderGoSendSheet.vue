<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Bike, CheckCircle2, MapPin, ShieldCheck, X } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';
import { parseDeliveryAddress } from '@/utils/adminOrderHelpers';

const props = withDefaults(
  defineProps<{
    open: boolean;
    order: any | null;
    mode: 'handover' | 'complete';
    loading?: boolean;
    inputId?: string;
  }>(),
  {
    loading: false,
    inputId: 'gosend-driver-note-input',
  },
);

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'confirm', driverNote: string): void;
}>();

const driverNoteInput = ref('');

const parsedAddress = computed(() => parseDeliveryAddress(props.order?.deliveryAddress));

watch(
  () => [props.open, props.order?.id, props.mode] as const,
  ([isOpen]) => {
    if (isOpen) {
      driverNoteInput.value = props.order?.gosendDriverNote || '';
    }
  },
  { immediate: true },
);

function handleConfirm() {
  emit('confirm', driverNoteInput.value.trim());
}
</script>

<template>
  <BottomSheet
    :open="open"
    :title="mode === 'handover' ? 'Serahkan ke Driver GoSend' : 'Selesaikan Pesanan GoSend'"
    :description="`#${order?.orderNumber ?? ''} • ${order?.customerName ?? ''}`"
    max-height-class="max-h-[88vh]"
    content-class="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
    @update:open="emit('update:open', $event)"
  >
    <template #header="{ close }">
      <div class="flex items-start justify-between gap-3 pb-3 border-b border-gray-100">
        <div class="flex items-start gap-3 min-w-0">
          <div
            class="h-10 w-10 rounded-2xl flex items-center justify-center shrink-0"
            :class="mode === 'handover' ? 'bg-[#EAF2EC] text-[#0F3822]' : 'bg-orange-50 text-[#C75A1F]'"
          >
            <Bike v-if="mode === 'handover'" class="h-5 w-5" />
            <CheckCircle2 v-else class="h-5 w-5" />
          </div>
          <div class="min-w-0">
            <p class="text-base font-black text-gray-900">
              {{ mode === 'handover' ? 'Serahkan ke Driver GoSend' : 'Selesaikan Pesanan GoSend' }}
            </p>
            <p class="text-xs text-gray-500 mt-0.5 tabular-nums truncate">
              #{{ order?.orderNumber }} • {{ order?.customerName }}
            </p>
          </div>
        </div>

        <button
          type="button"
          @click="close"
          aria-label="Tutup konfirmasi GoSend"
          class="h-8 w-8 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center hover:bg-gray-200 transition cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <X class="h-4 w-4" />
        </button>
      </div>
    </template>

    <div v-if="order" class="py-4 space-y-3.5">
      <div class="rounded-2xl bg-[#F7FAF8] border border-gray-200/80 p-3.5 space-y-2.5 text-xs">
        <div class="flex items-center justify-between gap-2">
          <span class="text-gray-500 font-semibold">Nomor Order</span>
          <span class="font-mono font-bold text-gray-900">#{{ order.orderNumber }}</span>
        </div>
        <div class="flex items-center justify-between gap-2">
          <span class="text-gray-500 font-semibold">Pelanggan</span>
          <span class="font-bold text-gray-900">{{ order.customerName || 'Pelanggan' }}</span>
        </div>
        <div class="pt-2 border-t border-gray-200/70 space-y-1">
          <div class="flex items-center gap-1.5 text-gray-500 font-semibold">
            <MapPin class="h-3.5 w-3.5 text-[#0F3822] shrink-0" />
            <span>Alamat Antar</span>
          </div>
          <p class="font-semibold text-gray-900 leading-snug">
            {{ parsedAddress.address || '-' }}
          </p>
          <p v-if="parsedAddress.landmark" class="text-[11px] text-gray-500 leading-snug">
            Patokan: {{ parsedAddress.landmark }}
          </p>
        </div>
        <div
          v-if="mode === 'complete' && order.gosendDriverNote"
          class="pt-2 border-t border-gray-200/70 space-y-1"
        >
          <span class="text-gray-500 font-semibold block">Info Driver GoSend</span>
          <p class="font-bold text-[#0F3822] leading-snug">{{ order.gosendDriverNote }}</p>
        </div>
      </div>

      <div v-if="mode === 'handover'" class="space-y-1.5">
        <label :for="inputId" class="block text-xs font-bold text-gray-700">
          Catatan / Info Driver GoSend <span class="font-normal text-gray-400">(opsional)</span>
        </label>
        <input
          :id="inputId"
          v-model="driverNoteInput"
          type="text"
          placeholder="Contoh: Pak Budi • D 1234 ABC • Link resi..."
          class="w-full h-10 rounded-xl border border-gray-200 bg-white px-3 text-xs text-gray-900 placeholder:text-gray-400 focus:border-[#0F3822] focus:outline-none focus:ring-2 focus:ring-[#0F3822]/15"
        />
      </div>

      <div
        v-else
        class="rounded-2xl bg-emerald-50 border border-emerald-200/80 p-3.5 flex items-start gap-2.5 text-xs text-[#0F3822]"
      >
        <ShieldCheck class="h-4 w-4 shrink-0 mt-0.5" />
        <div class="leading-snug">
          <p class="font-extrabold">Konfirmasi Penerimaan Pelanggan</p>
          <p class="mt-0.5 text-[11px] text-emerald-900">
            Pastikan pesanan telah sampai dan diterima oleh pelanggan melalui driver GoSend sebelum menandai selesai.
          </p>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="pt-3 border-t border-gray-100">
        <button
          type="button"
          :disabled="loading"
          @click="handleConfirm"
          class="w-full h-11 rounded-full text-white text-xs font-extrabold flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer"
          :class="mode === 'handover' ? 'bg-[#0F3822] hover:bg-[#18492E]' : 'bg-[#C75A1F] hover:bg-[#B24E19]'"
        >
          <Bike v-if="mode === 'handover'" class="h-4 w-4" />
          <CheckCircle2 v-else class="h-4 w-4" />
          <span>
            {{
              loading
                ? 'Menyimpan...'
                : mode === 'handover'
                  ? 'Ya, Serahkan ke Driver'
                  : 'Ya, Tandai Selesai'
            }}
          </span>
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
