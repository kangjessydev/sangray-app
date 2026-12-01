<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next';

withDefaults(
  defineProps<{
    title: string;
    subtitle?: string;
    showBack?: boolean;
    backLabel?: string;
  }>(),
  {
    subtitle: '',
    showBack: false,
    backLabel: 'Kembali',
  },
);

const emit = defineEmits<{
  (e: 'back'): void;
}>();
</script>

<template>
  <header class="sticky top-0 z-30 bg-[#F3F7F4]/95 backdrop-blur-md border-b border-[#DFE7E1]/80 select-none">
    <div class="max-w-md mx-auto px-4 py-3 space-y-2.5">
      <div class="flex items-center justify-between gap-2.5">
        <div class="flex items-center gap-2.5 min-w-0">
          <button
            v-if="showBack"
            type="button"
            :aria-label="backLabel"
            @click="emit('back')"
            class="h-9 w-9 rounded-full bg-white border border-[#DFE7E1] text-gray-800 flex items-center justify-center shadow-2xs hover:bg-[#E5ECE7] active:scale-95 transition-[background-color,transform] duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            <ArrowLeft class="h-4 w-4" aria-hidden="true" />
          </button>

          <div
            v-else-if="$slots.icon"
            class="relative h-9 w-9 rounded-full bg-[#E5ECE7] text-[#0F3822] border border-[#D5E0D8] flex items-center justify-center shrink-0 shadow-2xs"
          >
            <slot name="icon" />
          </div>

          <div class="min-w-0">
            <h1 class="text-sm font-black text-gray-900 tracking-tight truncate leading-tight">
              {{ title }}
            </h1>
            <p
              v-if="subtitle || $slots.subtitle"
              class="text-[11px] font-medium text-gray-500 truncate tabular-nums mt-0.5"
            >
              <slot name="subtitle">{{ subtitle }}</slot>
            </p>
          </div>
        </div>

        <div v-if="$slots.actions" class="flex items-center gap-2 shrink-0">
          <slot name="actions" />
        </div>
      </div>

      <slot name="bottom" />
    </div>
  </header>
</template>
