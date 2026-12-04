<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { Bell, ChevronDown, Coffee } from 'lucide-vue-next';
import { useNotificationStore } from '@/stores/notifications';
import {
  evaluateStoreLiveStatus,
  fetchOperationalSettingsFromApi,
  loadBusinessProfile,
  loadStoreOperations,
  subscribeOperationalSettingsUpdated,
  type BusinessProfileSettings,
  type StoreOperationsSettings,
} from '@/utils/operationalStorage';
import OutletDrawer from './OutletDrawer.vue';

const props = defineProps<{
  outletName?: string;
  storeStatus?: string;
  sticky?: boolean;
}>();

const isOutletDrawerOpen = ref(false);
const notificationStore = useNotificationStore();

const storeOps = ref<StoreOperationsSettings>(loadStoreOperations());
const businessProfile = ref<BusinessProfileSettings>(loadBusinessProfile());
const nowTick = ref<Date>(new Date());

let lastFetchAt = 0;
let tickTimer: number | null = null;
let unsubscribeOps: (() => void) | null = null;

function syncFromLocalCache(): void {
  storeOps.value = loadStoreOperations();
  businessProfile.value = loadBusinessProfile();
  nowTick.value = new Date();
}

async function refreshFromApi(force = false): Promise<void> {
  const nowMs = Date.now();
  if (!force && nowMs - lastFetchAt < 10_000) return;
  lastFetchAt = nowMs;
  const res = await fetchOperationalSettingsFromApi();
  storeOps.value = res.data.storeOperations;
  businessProfile.value = res.data.businessProfile;
  nowTick.value = new Date();
}

function handleWindowFocus(): void {
  syncFromLocalCache();
  void refreshFromApi(false);
  void notificationStore.syncGuestNotifications(false);
}

function handleVisibilityChange(): void {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
    handleWindowFocus();
  }
}

function handleServiceWorkerMessage(event: MessageEvent): void {
  if (event.data && event.data.type === 'SANGRAY_PUSH_RECEIVED') {
    void notificationStore.syncGuestNotifications(true);
  }
}

const liveStatus = computed(() =>
  evaluateStoreLiveStatus(storeOps.value, nowTick.value),
);

const resolvedOutletTitle = computed(() => {
  if (props.outletName) return props.outletName;
  const store = businessProfile.value.storeName.trim();
  const branch = businessProfile.value.branchName.trim();
  if (store && branch) return `${store} • ${branch}`;
  return store || branch || 'Outlet';
});

const resolvedStatusText = computed(() => {
  if (props.storeStatus) return props.storeStatus;
  return liveStatus.value.headerStatusText;
});

const statusDotClass = computed(() => {
  if (liveStatus.value.isOpenNow) return 'bg-emerald-500 animate-pulse';
  if (liveStatus.value.reason === 'temporary_closed') return 'bg-rose-500';
  return 'bg-amber-500';
});

const statusTextClass = computed(() => {
  if (liveStatus.value.isOpenNow) return 'text-gray-600';
  if (liveStatus.value.reason === 'temporary_closed') return 'text-rose-600';
  return 'text-amber-700';
});

onMounted(() => {
  syncFromLocalCache();
  void refreshFromApi(true);
  void notificationStore.syncGuestNotifications(false);
  unsubscribeOps = subscribeOperationalSettingsUpdated(syncFromLocalCache);
  window.addEventListener('focus', handleWindowFocus);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage);
  }
  tickTimer = window.setInterval(() => {
    nowTick.value = new Date();
  }, 60_000);
});

onUnmounted(() => {
  unsubscribeOps?.();
  window.removeEventListener('focus', handleWindowFocus);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.removeEventListener('message', handleServiceWorkerMessage);
  }
  if (tickTimer !== null) {
    window.clearInterval(tickTimer);
    tickTimer = null;
  }
});
</script>

<template>
  <header
    class="px-4 flex items-center justify-between gap-2 select-none"
    :class="sticky
      ? 'sticky top-0 z-40 py-3 bg-[#F3F7F4]/95 backdrop-blur-md border-b border-[#DFE7E1] shadow-2xs'
      : 'relative pt-4 pb-2.5 bg-[#F3F7F4] z-10'"
  >
    <!-- Lokasi & Status Buka Toko -->
    <div class="flex items-center gap-2.5 min-w-0">
      <div class="h-9 w-9 rounded-full bg-[#E5ECE7] text-[#0F3822] flex items-center justify-center font-bold shadow-2xs border border-[#D5E0D8] shrink-0">
        <Coffee class="h-[18px] w-[18px]" />
      </div>
      <div class="min-w-0">
        <button
          type="button"
          @click="isOutletDrawerOpen = true"
          class="flex items-center gap-1 text-xs font-black text-gray-900 leading-tight hover:text-[#0F3822] transition-colors cursor-pointer max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] rounded"
          aria-label="Info Outlet & Jam Operasional"
        >
          <span class="truncate">{{ resolvedOutletTitle }}</span>
          <ChevronDown class="h-3.5 w-3.5 text-gray-500 shrink-0" />
        </button>
        <div class="flex items-center gap-1.5 mt-0.5 min-w-0">
          <span class="h-2 w-2 rounded-full shrink-0" :class="statusDotClass" />
          <span
            class="text-[10px] font-semibold truncate tabular-nums"
            :class="statusTextClass"
          >
            {{ resolvedStatusText }}
          </span>
        </div>
      </div>
    </div>

    <!-- Ikon Lonceng Notifikasi (ADR-014 — 2-Tab Promo & Info) -->
    <RouterLink
      to="/notifikasi"
      class="relative h-11 w-11 rounded-full bg-white border border-[#DFE7E1] text-[#0F3822] flex items-center justify-center shadow-2xs hover:bg-[#E5ECE7] active:scale-95 transition-[background-color,transform] duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      aria-label="Buka Notifikasi"
    >
      <Bell class="h-[18px] w-[18px]" aria-hidden="true" />
      <span
        v-if="notificationStore.unreadCount > 0"
        class="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black leading-none flex items-center justify-center tabular-nums ring-2 ring-[#F3F7F4]"
      >
        {{ notificationStore.unreadCount > 99 ? '99+' : notificationStore.unreadCount }}
      </span>
    </RouterLink>
  </header>

  <!-- Bottom Sheet Info Outlet & Jadwal 7 Hari -->
  <OutletDrawer
    v-model:open="isOutletDrawerOpen"
    :store-ops="storeOps"
    :business-profile="businessProfile"
    :live-status="liveStatus"
  />
</template>
