<script setup lang="ts">
import { computed } from 'vue';
import { Bike, Home, ReceiptText, User, Utensils } from 'lucide-vue-next';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

const staffNavItems = [
  { label: 'Beranda', path: '/admin', icon: Home },
  { label: 'Pesanan', path: '/admin/orders', icon: ReceiptText },
  { label: 'Menu', path: '/admin/menu', icon: Utensils },
  { label: 'Kurir', path: '/kurir', icon: Bike },
  { label: 'Akun', path: '/admin/account', icon: User },
] as const;

const visibleNavItems = computed(() => {
  if (authStore.adminUser?.uiRole === 'COURIER') {
    return staffNavItems.filter((item) => item.path === '/kurir' || item.path === '/admin/account');
  }
  return staffNavItems;
});

function isTabActive(path: string) {
  const current = route.path.replace(/\/+$/, '') || '/';
  return current === path;
}
</script>

<template>
  <nav
    class="fixed bottom-0 left-0 right-0 max-w-md mx-auto z-30 bg-white border-t border-gray-200/90 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] px-2 shadow-[0_-4px_16px_rgba(0,0,0,0.04)] flex justify-around items-center select-none"
    aria-label="Navigasi Staff v2"
  >
    <button
      v-for="item in visibleNavItems"
      :key="item.path"
      type="button"
      @click="router.push(item.path)"
      class="group flex flex-col items-center gap-0.5 min-w-[56px] transition-colors duration-200 cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] rounded-xl py-0.5"
      :class="isTabActive(item.path) ? 'text-[#0F3822]' : 'text-gray-400 hover:text-gray-600'"
      :aria-current="isTabActive(item.path) ? 'page' : undefined"
    >
      <span
        class="flex items-center justify-center rounded-full px-3.5 py-1 transition-colors duration-200 ease-out"
        :class="isTabActive(item.path) ? 'bg-[#0F3822]/10' : 'bg-transparent'"
      >
        <component
          :is="item.icon"
          class="h-5 w-5 transition-transform duration-200 ease-out"
          :class="isTabActive(item.path) ? 'stroke-[2.3] scale-105' : 'stroke-[1.75]'"
        />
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
