<script setup lang="ts">
import { AlertCircle, CloudOff, Lock, SearchX, WifiOff } from 'lucide-vue-next';
import { computed } from 'vue';
import { classifyApiError, type ApiErrorKind } from '@/utils/apiErrorClassifier';

const props = withDefaults(
  defineProps<{
    title?: string;
    message?: string;
    kind?: ApiErrorKind;
    error?: unknown;
    retryable?: boolean;
    retryLabel?: string;
    retrying?: boolean;
  }>(),
  {
    retryable: undefined,
    retryLabel: 'Coba Lagi',
    retrying: false,
  },
);

const emit = defineEmits<{
  retry: [];
}>();

const classified = computed(() => (props.error ? classifyApiError(props.error) : null));

const resolvedKind = computed<ApiErrorKind>(() => props.kind ?? classified.value?.kind ?? 'server');
const resolvedTitle = computed(
  () => props.title ?? classified.value?.title ?? 'Koneksi Sedang Terganggu',
);
const resolvedMessage = computed(
  () =>
    props.message ??
    classified.value?.message ??
    'Sedang ada kendala sebentar. Silakan coba lagi ya.',
);
const resolvedRetryable = computed(() => {
  if (typeof props.retryable === 'boolean') return props.retryable;
  if (classified.value) return classified.value.retryable;
  return resolvedKind.value !== 'not_found' && resolvedKind.value !== 'session_expired' && resolvedKind.value !== 'forbidden';
});

const iconComponent = computed(() => {
  switch (resolvedKind.value) {
    case 'offline':
      return WifiOff;
    case 'not_found':
      return SearchX;
    case 'session_expired':
    case 'forbidden':
      return Lock;
    case 'client':
      return AlertCircle;
    default:
      return CloudOff;
  }
});

const iconBadgeClass = computed(() => {
  if (resolvedKind.value === 'offline' || resolvedKind.value === 'timeout') {
    return 'bg-amber-50 text-amber-700 border border-amber-200/80';
  }
  if (resolvedKind.value === 'not_found') {
    return 'bg-gray-100 text-gray-600 border border-gray-200';
  }
  return 'bg-rose-50 text-rose-600 border border-rose-200/80';
});
</script>

<template>
  <div
    role="alert"
    class="rounded-2xl bg-white border border-gray-200/80 p-6 text-center shadow-sm space-y-3"
  >
    <div
      class="h-12 w-12 rounded-2xl mx-auto flex items-center justify-center"
      :class="iconBadgeClass"
      aria-hidden="true"
    >
      <component :is="iconComponent" class="h-6 w-6" />
    </div>

    <div class="space-y-1">
      <p class="text-sm font-extrabold text-gray-900">{{ resolvedTitle }}</p>
      <p class="text-xs text-gray-500 max-w-xs mx-auto leading-relaxed">{{ resolvedMessage }}</p>
    </div>

    <div v-if="resolvedRetryable || $slots.actions" class="pt-1 flex flex-wrap items-center justify-center gap-2">
      <button
        v-if="resolvedRetryable"
        type="button"
        :disabled="retrying"
        class="min-h-[44px] px-5 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#18492E] active:scale-[0.98] transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F3822]"
        @click="emit('retry')"
      >
        {{ retrying ? 'Memuat…' : retryLabel }}
      </button>
      <slot name="actions" />
    </div>
  </div>
</template>
