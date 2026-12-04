<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';
import { X } from 'lucide-vue-next';

const props = defineProps<{
  open: boolean;
  imageUrl: string;
  orderNumber?: string;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
}>();

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open) {
    emit('update:open', false);
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <div
    v-if="open && imageUrl"
    role="dialog"
    aria-modal="true"
    aria-label="Preview bukti pembayaran"
    class="fixed inset-0 z-[70] pointer-events-auto bg-black/85 backdrop-blur-xs flex flex-col items-center justify-center p-4"
    @click.self="emit('update:open', false)"
  >
    <div class="w-full max-w-md flex items-center justify-between text-white mb-3">
      <p class="text-xs font-bold tabular-nums">
        Bukti Transfer #{{ orderNumber }}
      </p>
      <button
        type="button"
        @click="emit('update:open', false)"
        aria-label="Tutup preview bukti pembayaran"
        class="h-11 w-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <X class="h-5 w-5" />
      </button>
    </div>
    <div class="w-full max-w-md max-h-[80vh] rounded-2xl bg-white p-2 shadow-2xl overflow-auto">
      <img
        :src="imageUrl"
        :alt="`Bukti bayar diperbesar ${orderNumber ?? ''}`"
        width="800"
        height="800"
        class="w-full h-auto object-contain rounded-xl"
      />
    </div>
  </div>
</template>
