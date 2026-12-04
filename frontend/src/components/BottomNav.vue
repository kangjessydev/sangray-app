<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { Home, ReceiptText, Ticket, User, Utensils } from 'lucide-vue-next';
import { useRoute, useRouter } from 'vue-router';
import { getStoredUserOrders, subscribeV2OrdersUpdated } from '@/utils/orderReviewStorage';

const ONGOING_NAV_STATUSES = new Set([
  'awaiting_payment',
  'placed',
  'confirmed',
  'preparing',
  'ready',
  'delivering',
]);

const route = useRoute();
const router = useRouter();
const activeOrderCount = ref(0);
let unsubscribeOrders: (() => void) | null = null;

function refreshActiveOrderCount() {
  activeOrderCount.value = getStoredUserOrders().filter((o) =>
    ONGOING_NAV_STATUSES.has(String(o.status || '').toLowerCase()),
  ).length;
}

onMounted(() => {
  refreshActiveOrderCount();
  unsubscribeOrders = subscribeV2OrdersUpdated(refreshActiveOrderCount);
});

onUnmounted(() => {
  unsubscribeOrders?.();
  unsubscribeOrders = null;
});

const navItems = [
  { label: 'Beranda', path: '/', icon: Home },
  { label: 'Menu', path: '/menu', icon: Utensils },
  { label: 'Promo', path: '/promo', icon: Ticket },
  { label: 'Pesanan', path: '/pesanan', icon: ReceiptText },
  { label: 'Akun', path: '/akun', icon: User },
] as const;

function isTabActive(path: string) {
  const current = route.path.replace(/\/+$/, '') || '/';
  return current === path;
}
</script>

<template>
  <nav
    class="fixed bottom-0 left-0 right-0 max-w-md mx-auto z-30 bg-white border-t border-gray-200/90 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] px-2 shadow-[0_-4px_16px_rgba(0,0,0,0.04)] flex justify-around items-center select-none"
    aria-label="Navigasi Bawah"
  >
    <button
      v-for="item in navItems"
      :key="item.path"
      type="button"
      @click="router.push(item.path)"
      class="group flex flex-col items-center gap-0.5 min-w-[56px] transition-colors duration-200 cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] rounded-xl py-0.5"
      :class="isTabActive(item.path) ? 'text-[#0F3822]' : 'text-gray-400 hover:text-gray-600'"
      :aria-current="isTabActive(item.path) ? 'page' : undefined"
    >
      <span
        class="relative flex items-center justify-center rounded-full px-3.5 py-1 transition-colors duration-200 ease-out"
        :class="isTabActive(item.path) ? 'bg-[#0F3822]/10' : 'bg-transparent'"
      >
        <component
          :is="item.icon"
          class="h-5 w-5 transition-transform duration-200 ease-out"
          :class="isTabActive(item.path) ? 'stroke-[2.3] scale-105' : 'stroke-[1.75]'"
        />
        <span
          v-if="item.path === '/pesanan' && activeOrderCount > 0"
          class="absolute -top-0.5 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#0F3822] text-white text-[10px] font-black leading-none flex items-center justify-center tabular-nums ring-2 ring-white"
        >
          {{ activeOrderCount > 9 ? '9+' : activeOrderCount }}
        </span>
      </span>
      <span
        class="text-[11px] tracking-tight leading-none transition-colors duration-200"
        :class="isTabActive(item.path) ? 'font-bold' : 'font-medium'"
      >
        {{ item.label }}
      </span>
    </button>
  </nav>
</template>
