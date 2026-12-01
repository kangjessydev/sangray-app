<script setup lang="ts">
import { Bike, ShoppingBag } from 'lucide-vue-next';

defineProps<{
  modelValue: 'delivery' | 'pickup';
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: 'delivery' | 'pickup'): void;
}>();
</script>

<template>
  <div class="px-4 py-2 select-none">
    <div class="rounded-full bg-[#E2EBE5] p-1 flex items-center shadow-inner">
      <button
        type="button"
        @click="emit('update:modelValue', 'delivery')"
        class="flex-1 py-2 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-colors duration-200 cursor-pointer"
        :class="modelValue === 'delivery' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'"
      >
        <Bike class="h-3.5 w-3.5" :class="modelValue === 'delivery' ? 'text-[#0F3822]' : 'text-gray-500'" />
        <span>Pesan Antar</span>
      </button>
      <button
        type="button"
        @click="emit('update:modelValue', 'pickup')"
        class="flex-1 py-2 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-colors duration-200 cursor-pointer"
        :class="modelValue === 'pickup' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'"
      >
        <ShoppingBag class="h-3.5 w-3.5" :class="modelValue === 'pickup' ? 'text-[#0F3822]' : 'text-gray-500'" />
        <span>Ambil Sendiri</span>
      </button>
    </div>
  </div>
</template>
