<script setup lang="ts">
import { ClipboardList, Coffee, Megaphone, Tag } from 'lucide-vue-next';

defineProps<{
  activeOrdersCount: number;
  availableMenuCount: number;
  activePromoCount: number;
}>();

const emit = defineEmits<{
  (e: 'open-broadcast'): void;
}>();
</script>

<template>
  <nav
    aria-label="Menu cepat admin"
    class="bg-white rounded-3xl border border-gray-100 shadow-2xs p-3 grid grid-cols-4 gap-2"
  >
    <RouterLink
      to="/admin/orders"
      class="group flex flex-col items-center gap-1.5 py-1.5 px-1 rounded-2xl hover:bg-[#F7FAF8] transition-[background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
    >
      <div
        class="relative h-11 w-11 rounded-2xl bg-[#E8F1EC] text-[#0F3822] flex items-center justify-center group-active:scale-95 transition-transform duration-150"
      >
        <ClipboardList class="h-5 w-5" aria-hidden="true" />
        <span
          v-if="activeOrdersCount > 0"
          class="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black leading-none flex items-center justify-center tabular-nums ring-2 ring-white"
        >
          {{ activeOrdersCount > 99 ? '99+' : activeOrdersCount }}
        </span>
      </div>
      <span class="text-[11px] font-bold text-gray-800 leading-tight text-center">
        Pesanan
      </span>
    </RouterLink>

    <RouterLink
      to="/admin/menu"
      class="group flex flex-col items-center gap-1.5 py-1.5 px-1 rounded-2xl hover:bg-[#F7FAF8] transition-[background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
    >
      <div
        class="relative h-11 w-11 rounded-2xl bg-amber-50 text-amber-800 flex items-center justify-center group-active:scale-95 transition-transform duration-150"
      >
        <Coffee class="h-5 w-5" aria-hidden="true" />
        <span
          v-if="availableMenuCount > 0"
          class="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-600 text-white text-[9px] font-black leading-none flex items-center justify-center tabular-nums ring-2 ring-white"
        >
          {{ availableMenuCount > 99 ? '99+' : availableMenuCount }}
        </span>
      </div>
      <span class="text-[11px] font-bold text-gray-800 leading-tight text-center">
        Menu
      </span>
    </RouterLink>

    <RouterLink
      to="/admin/promos"
      class="group flex flex-col items-center gap-1.5 py-1.5 px-1 rounded-2xl hover:bg-[#F7FAF8] transition-[background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
    >
      <div
        class="relative h-11 w-11 rounded-2xl bg-emerald-50 text-emerald-800 flex items-center justify-center group-active:scale-95 transition-transform duration-150"
      >
        <Tag class="h-5 w-5" aria-hidden="true" />
        <span
          v-if="activePromoCount > 0"
          class="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-700 text-white text-[9px] font-black leading-none flex items-center justify-center tabular-nums ring-2 ring-white"
        >
          {{ activePromoCount > 99 ? '99+' : activePromoCount }}
        </span>
      </div>
      <span class="text-[11px] font-bold text-gray-800 leading-tight text-center">
        Promo
      </span>
    </RouterLink>

    <button
      type="button"
      @click="emit('open-broadcast')"
      class="group flex flex-col items-center gap-1.5 py-1.5 px-1 rounded-2xl hover:bg-[#F7FAF8] transition-[background-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
    >
      <div
        class="h-11 w-11 rounded-2xl bg-sky-50 text-sky-800 flex items-center justify-center group-active:scale-95 transition-transform duration-150"
      >
        <Megaphone class="h-5 w-5" aria-hidden="true" />
      </div>
      <span class="text-[11px] font-bold text-gray-800 leading-tight text-center">
        Broadcast
      </span>
    </button>
  </nav>
</template>
