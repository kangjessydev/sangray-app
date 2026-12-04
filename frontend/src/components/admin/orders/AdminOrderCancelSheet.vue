<script setup lang="ts">
import { ref, watch } from 'vue';
import BottomSheet from '@/components/BottomSheet.vue';

const props = withDefaults(
  defineProps<{
    open: boolean;
    loading?: boolean;
  }>(),
  {
    loading: false,
  },
);

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'confirm', reason: string): void;
}>();

const cancelReason = ref('');

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) {
      cancelReason.value = '';
    }
  },
);

function handleConfirm() {
  emit('confirm', cancelReason.value.trim());
}
</script>

<template>
  <BottomSheet
    :open="open"
    title="Batalkan Pesanan?"
    description="Pesanan yang dibatalkan akan masuk ke riwayat dan tidak dapat diproses lagi."
    max-height-class="max-h-[90dvh]"
    content-class="p-5"
    @update:open="emit('update:open', $event)"
  >
    <div>
      <div>
        <label for="cancel-reason" class="block text-xs font-bold text-gray-700 mb-1.5">
          Alasan Pembatalan (opsional)
        </label>
        <input
          id="cancel-reason"
          v-model="cancelReason"
          type="text"
          maxlength="255"
          placeholder="Contoh: Stok varian habis / permintaan pelanggan"
          class="w-full h-11 px-4 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs text-gray-900 focus:outline-none focus:border-rose-500 focus:bg-white"
        />
      </div>
    </div>

    <template #footer>
      <div class="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex gap-2.5">
        <button
          type="button"
          :disabled="loading"
          @click="emit('update:open', false)"
          class="flex-1 h-11 rounded-full border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-60 cursor-pointer"
        >
          Kembali
        </button>
        <button
          type="button"
          :disabled="loading"
          @click="handleConfirm"
          class="flex-1 h-11 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold disabled:opacity-60 cursor-pointer"
        >
          {{ loading ? 'Membatalkan...' : 'Ya, Batalkan' }}
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
