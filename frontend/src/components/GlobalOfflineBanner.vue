<script setup lang="ts">
import { WifiOff } from 'lucide-vue-next';
import { onMounted, onUnmounted, ref } from 'vue';
import { useToastStore } from '@/stores/toast';

const toastStore = useToastStore();
const isOffline = ref(typeof navigator !== 'undefined' ? !navigator.onLine : false);

function handleOffline() {
  isOffline.value = true;
}

function handleOnline() {
  const wasOffline = isOffline.value;
  isOffline.value = false;
  if (wasOffline) {
    toastStore.success('Koneksi internet kembali tersambung.');
  }
}

onMounted(() => {
  if (typeof window === 'undefined') return;
  window.addEventListener('offline', handleOffline);
  window.addEventListener('online', handleOnline);
});

onUnmounted(() => {
  if (typeof window === 'undefined') return;
  window.removeEventListener('offline', handleOffline);
  window.removeEventListener('online', handleOnline);
});
</script>

<template>
  <div
    v-if="isOffline"
    role="status"
    aria-live="polite"
    class="sticky top-0 z-50 bg-amber-950 text-amber-50 px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 shadow-sm"
  >
    <WifiOff class="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
    <span>Tidak ada koneksi internet. Beberapa data mungkin belum terbaru.</span>
  </div>
</template>
