<script setup lang="ts">
import { AlertCircle, CloudOff, WifiOff } from 'lucide-vue-next';
import { computed } from 'vue';
import type { ApiErrorKind } from '@/utils/apiErrorClassifier';

const props = withDefaults(
  defineProps<{
    message: string;
    kind?: ApiErrorKind;
    retryLabel?: string;
    showRetry?: boolean;
    retrying?: boolean;
  }>(),
  {
    kind: 'server',
    retryLabel: 'Coba Lagi',
    showRetry: true,
    retrying: false,
  },
);

const emit = defineEmits<{
  retry: [];
}>();

const isWarmBanner = computed(() => props.kind === 'offline' || props.kind === 'timeout');

const containerClass = computed(() =>
  isWarmBanner.value
    ? 'bg-amber-50/90 border-amber-200 text-amber-950'
    : 'bg-rose-50/90 border-rose-200 text-rose-800',
);

const iconComponent = computed(() => {
  if (props.kind === 'offline') return WifiOff;
  if (props.kind === 'timeout' || props.kind === 'server') return CloudOff;
  return AlertCircle;
});

const iconClass = computed(() => (isWarmBanner.value ? 'text-amber-700' : 'text-rose-600'));

const buttonClass = computed(() =>
  isWarmBanner.value
    ? 'bg-amber-900/10 hover:bg-amber-900/15 text-amber-950 focus-visible:ring-amber-700'
    : 'bg-rose-700/10 hover:bg-rose-700/15 text-rose-800 focus-visible:ring-rose-600',
);
</script>

<template>
  <div
    role="alert"
    class="rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-3"
    :class="containerClass"
  >
    <div class="flex items-center gap-2.5 min-w-0">
      <component :is="iconComponent" class="h-4 w-4 shrink-0" :class="iconClass" aria-hidden="true" />
      <p class="text-xs font-medium leading-snug">{{ message }}</p>
    </div>

    <button
      v-if="showRetry"
      type="button"
      :disabled="retrying"
      class="min-h-[44px] px-3.5 rounded-full text-xs font-bold shrink-0 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2"
      :class="buttonClass"
      @click="emit('retry')"
    >
      {{ retrying ? 'Memuat…' : retryLabel }}
    </button>
  </div>
</template>
