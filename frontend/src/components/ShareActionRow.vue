<script setup lang="ts">
import { Check, Link2, MessageCircle, Share2 } from 'lucide-vue-next';

withDefaults(
  defineProps<{
    copied: boolean;
    copyLabel?: string;
  }>(),
  {
    copyLabel: 'Salin Link',
  },
);

const emit = defineEmits<{
  whatsapp: [];
  copy: [];
  'native-share': [];
}>();

const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
</script>

<template>
  <div
    class="grid gap-3 pt-1 pb-2"
    :class="canNativeShare ? 'grid-cols-3' : 'grid-cols-2 max-w-[240px] mx-auto'"
  >
    <button
      type="button"
      @click="emit('whatsapp')"
      class="group flex flex-col items-center gap-2 min-h-[44px] py-1 rounded-2xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-2"
    >
      <span
        class="h-[52px] w-[52px] rounded-full bg-[#E7F8EE] text-[#15803D] flex items-center justify-center group-hover:bg-[#D8F3E3] group-active:scale-95 transition-[background-color,transform] duration-150"
      >
        <MessageCircle class="h-5 w-5 stroke-[2]" aria-hidden="true" />
      </span>
      <span class="text-xs font-semibold text-gray-800">WhatsApp</span>
    </button>

    <button
      type="button"
      @click="emit('copy')"
      class="group flex flex-col items-center gap-2 min-h-[44px] py-1 rounded-2xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-2"
    >
      <span
        class="h-[52px] w-[52px] rounded-full flex items-center justify-center group-active:scale-95 transition-[background-color,color,transform] duration-150"
        :class="
          copied
            ? 'bg-[#0F3822] text-white'
            : 'bg-[#F0F5F2] text-[#0F3822] group-hover:bg-[#E2ECE5]'
        "
      >
        <Check v-if="copied" class="h-5 w-5 stroke-[2.5]" aria-hidden="true" />
        <Link2 v-else class="h-5 w-5 stroke-[2]" aria-hidden="true" />
      </span>
      <span
        class="text-xs font-semibold"
        :class="copied ? 'text-[#0F3822]' : 'text-gray-800'"
      >
        {{ copied ? 'Tersalin' : copyLabel }}
      </span>
    </button>

    <button
      v-if="canNativeShare"
      type="button"
      @click="emit('native-share')"
      class="group flex flex-col items-center gap-2 min-h-[44px] py-1 rounded-2xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-2"
    >
      <span
        class="h-[52px] w-[52px] rounded-full bg-[#F0F5F2] text-[#0F3822] flex items-center justify-center group-hover:bg-[#E2ECE5] group-active:scale-95 transition-[background-color,transform] duration-150"
      >
        <Share2 class="h-5 w-5 stroke-[2]" aria-hidden="true" />
      </span>
      <span class="text-xs font-semibold text-gray-800">Lainnya</span>
    </button>
  </div>
</template>
