<script setup lang="ts">
import { ref } from 'vue';
import { ArrowRight, ChevronUp, ShoppingBag } from 'lucide-vue-next';
import QuickCartDrawer from './QuickCartDrawer.vue';

withDefaults(
  defineProps<{
    visible?: boolean;
    count: number;
    itemName?: string;
    itemDetail?: string;
    totalPrice?: string;
    buttonText?: string;
  }>(),
  {
    visible: true,
    itemName: '',
    itemDetail: '',
    totalPrice: '',
    buttonText: 'Checkout',
  },
);

const emit = defineEmits<{
  (e: 'checkout'): void;
}>();

const isQuickCartOpen = ref(false);
</script>

<template>
  <transition name="v2-floating-bar">
    <div
      v-if="visible && count > 0"
      class="fixed bottom-[80px] left-0 right-0 max-w-md mx-auto px-4 z-[35] select-none"
    >
      <div class="rounded-2xl bg-[#0F3822] text-white p-2 pl-2.5 flex items-center justify-between gap-2 shadow-2xl border border-emerald-600/30">
        <!-- Area Kiri: Badan Kartu -> Buka Quick Cart BottomSheet -->
        <button
          type="button"
          @click="isQuickCartOpen = true"
          class="flex items-center gap-2.5 min-w-0 flex-1 pr-2 py-0.5 text-left rounded-xl hover:bg-white/10 active:scale-[0.99] transition cursor-pointer"
          aria-label="Lihat ringkasan keranjang"
        >
          <!-- Counter Badge Bulat Amber -->
          <div class="h-6 w-6 rounded-full bg-amber-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-2xs tabular-nums">
            <template v-if="count > 0">{{ count }}</template>
            <ShoppingBag v-else class="h-3.5 w-3.5" />
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1">
              <h4 class="text-xs font-black text-white truncate">{{ itemName }}</h4>
              <ChevronUp class="h-3.5 w-3.5 text-emerald-200/80 shrink-0" />
            </div>
            <p class="text-[10px] text-emerald-200/90 font-medium truncate">{{ itemDetail }}</p>
          </div>
        </button>

        <!-- Area Kanan: Tombol Checkout Langsung -->
        <button
          type="button"
          @click="emit('checkout')"
          class="rounded-xl bg-white text-gray-900 font-bold text-xs px-3.5 py-2 flex items-center gap-1.5 shadow-md hover:bg-gray-100 active:scale-95 transition cursor-pointer shrink-0"
        >
          <span>{{ buttonText }}</span>
          <ArrowRight class="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  </transition>

  <!-- Quick Cart BottomSheet (tersedia otomatis di semua halaman V2) -->
  <QuickCartDrawer
    v-model:open="isQuickCartOpen"
    @checkout="emit('checkout')"
  />
</template>
