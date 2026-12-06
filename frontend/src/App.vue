<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import BottomNav from './components/BottomNav.vue';
import StaffBottomNav from './components/StaffBottomNav.vue';
import ToastContainer from './components/ToastContainer.vue';
import GlobalOfflineBanner from './components/GlobalOfflineBanner.vue';
import FloatingOrderBar from './components/FloatingOrderBar.vue';
import OrderReviewModal from './components/OrderReviewModal.vue';
import { useCartStore } from './stores/cart';
import { useAuthStore } from './stores/auth';
import {
  isCashierRinging,
  ringingOrderNumber,
  startAdminCashierMonitor,
  stopAdminCashierMonitor,
  stopCashierRinging,
} from '@/composables/useAdminCashierAlert';
import {
  dismissReviewPrompt,
  getActivePaidOrders,
  getStoredUserOrders,
  getUnreviewedCompletedOrder,
  subscribeV2OrdersUpdated,
  type V2StoredOrder,
} from '@/utils/orderReviewStorage';

const route = useRoute();
const router = useRouter();
const cartStore = useCartStore();

const V2_MAIN_TAB_NAMES = new Set<string | symbol | undefined | null>([
  'home',
  'menu',
  'promo',
  'orders',
  'account',
]);
const V2_STAFF_TAB_NAMES = new Set<string | symbol | undefined | null>([
  'admin',
  'admin-orders',
  'admin-menu',
  'courier',
  'admin-account',
]);
const V2_FLOATING_CART_ROUTE_NAMES = new Set<string | symbol | undefined | null>([
  'home',
  'menu',
  'promo',
  'orders',
  'promo-detail',
]);
const showV2BottomNav = computed(() => V2_MAIN_TAB_NAMES.has(route.name));
const showV2StaffBottomNav = computed(() => V2_STAFF_TAB_NAMES.has(route.name));

const floatingOrder = ref<V2StoredOrder | null>(null);
const activeOrderCount = ref(0);
const isReviewModalOpen = ref(false);
const activeReviewOrder = ref<V2StoredOrder | null>(null);

function refreshFloatingOrder() {
  const activeOrders = getActivePaidOrders();
  activeOrderCount.value = activeOrders.length;
  if (activeOrders.length > 0) {
    floatingOrder.value = activeOrders[0] ?? null;
    return;
  }
  floatingOrder.value = getUnreviewedCompletedOrder();
}

let unsubscribeOrdersUpdated: (() => void) | null = null;
let removeTransitionGuard: (() => void) | null = null;

const authStore = useAuthStore();
const isStaffAdminSession = computed(
  () =>
    authStore.isAuthenticated &&
    authStore.adminUser?.uiRole !== 'COURIER' &&
    route.path.startsWith('/admin'),
);

watch(
  isStaffAdminSession,
  (active) => {
    if (active) {
      startAdminCashierMonitor();
    } else {
      stopAdminCashierMonitor();
    }
  },
  { immediate: true },
);

function handleOpenRingingOrders() {
  stopCashierRinging();
  if (route.path !== '/admin/orders') {
    void router.push('/admin/orders');
  }
}

onMounted(() => {
  refreshFloatingOrder();
  unsubscribeOrdersUpdated = subscribeV2OrdersUpdated(refreshFloatingOrder);
});

onUnmounted(() => {
  unsubscribeOrdersUpdated?.();
  removeTransitionGuard?.();
  stopAdminCashierMonitor();
});

watch(
  () => route.fullPath,
  () => {
    refreshFloatingOrder();
  },
);

const FLOATING_ORDER_BAR_HIDDEN_ROUTE_NAMES = new Set<string | symbol | undefined | null>([
  'admin',
  'admin-orders',
  'admin-order-detail',
  'admin-menu',
  'admin-product-create',
  'admin-product-edit',
  'admin-promos',
  'admin-account',
  'courier',
  'staff-login',
  'orders',
  'tracking',
  'payment',
  'checkout',
  'invoice',
  'not-found',
]);

const isFloatingOrderBarAllowedRoute = computed(() => {
  if (route.meta.requiresStaff) return false;
  if (FLOATING_ORDER_BAR_HIDDEN_ROUTE_NAMES.has(route.name)) return false;
  const path = route.path;
  if (
    path.startsWith('/admin') ||
    path.startsWith('/kurir') ||
    path.startsWith('/login') ||
    path.startsWith('/pesanan') ||
    path.startsWith('/tracking') ||
    path.startsWith('/pembayaran') ||
    path.startsWith('/checkout') ||
    path.startsWith('/invoice')
  ) {
    return false;
  }
  return true;
});

const hasFloatingCartForOrderBar = computed(() => {
  return V2_FLOATING_CART_ROUTE_NAMES.has(route.name) && cartStore.totalItemsCount > 0;
});

const floatingOrderBarBottomOffsetClass = computed(() => {
  if (hasFloatingCartForOrderBar.value || showV2BottomNav.value) {
    return '';
  }
  if (route.name === 'product-detail') {
    return 'bottom-[84px]';
  }
  return 'bottom-4';
});

function handleOpenTracking(orderId: string) {
  const matched =
    (floatingOrder.value?.orderNumber === orderId ? floatingOrder.value : null) ??
    getStoredUserOrders().find((o) => o.orderNumber === orderId) ??
    null;
  const token = matched?.accessToken?.trim();
  router.push({
    path: `/tracking/${encodeURIComponent(orderId)}`,
    query: token ? { t: token } : undefined,
  });
}

function handleOpenReview(orderId: string) {
  const matched =
    (floatingOrder.value?.orderNumber === orderId ? floatingOrder.value : null) ??
    getStoredUserOrders().find((order) => order.orderNumber === orderId) ??
    null;
  if (!matched) return;
  activeReviewOrder.value = matched;
  isReviewModalOpen.value = true;
}

function handleDismissReview(orderId: string) {
  dismissReviewPrompt(orderId);
}

// Transisi rute dua arah: slide-left saat masuk sub-halaman lebih dalam, slide-right saat kembali
const transitionName = ref('');

function getSubPageDepth(path: string): number {
  if (path.startsWith('/admin/broadcasts/new')) {
    return 2;
  }
  if (
    path.startsWith('/login') ||
    path.startsWith('/menu/') ||
    path.startsWith('/promo/') ||
    path.startsWith('/preorder') ||
    path.startsWith('/admin/orders/') ||
    path.startsWith('/admin/products/') ||
    path.startsWith('/admin/promos') ||
    path.startsWith('/admin/settings/') ||
    path.startsWith('/admin/broadcasts') ||
    path.startsWith('/notifikasi') ||
    path.startsWith('/checkout') ||
    path.startsWith('/pembayaran/') ||
    path.startsWith('/tracking') ||
    path.startsWith('/invoice') ||
    path.startsWith('/antar/')
  ) {
    return 1;
  }
  return 0;
}

removeTransitionGuard = router.beforeEach((to, from) => {
  if (from.matched.length === 0) {
    transitionName.value = '';
    return;
  }

  const toDepth = getSubPageDepth(to.path);
  const fromDepth = getSubPageDepth(from.path);

  if (toDepth > fromDepth) {
    transitionName.value = 'page-slide-left';
  } else if (toDepth < fromDepth) {
    transitionName.value = 'page-slide-right';
  } else if (to.path !== from.path) {
    transitionName.value = 'page-fade';
  } else {
    transitionName.value = '';
  }
});
</script>

<template>
  <div class="min-h-screen bg-gray-100 flex justify-center">
    <!-- Mobile Container Shell (Max-W-MD) -->
    <div class="w-full max-w-md min-h-screen bg-white shadow-2xl relative flex flex-col overflow-x-hidden">
      <!-- Banner Status Offline Global (ADR-019) -->
      <GlobalOfflineBanner />
      <!-- Banner Dering Mode Kasir (Global /admin/* saat ada pesanan baru) -->
      <div
        v-if="isCashierRinging && isStaffAdminSession"
        role="alert"
        class="sticky top-0 z-50 bg-[#0F3822] text-white px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-md"
      >
        <div class="min-w-0">
          <p class="text-xs font-extrabold leading-tight truncate">
            Pesanan Baru Masuk! {{ ringingOrderNumber ? `#${ringingOrderNumber}` : '' }}
          </p>
          <p class="text-[11px] text-emerald-100/90 leading-tight">
            Ketuk Buka atau Matikan Dering
          </p>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            class="h-8 px-2.5 rounded-full bg-white text-[#0F3822] text-[11px] font-extrabold hover:bg-emerald-50 cursor-pointer"
            @click="handleOpenRingingOrders"
          >
            Buka
          </button>
          <button
            type="button"
            class="h-8 px-2.5 rounded-full bg-white/15 border border-white/25 text-white text-[11px] font-bold hover:bg-white/25 cursor-pointer"
            @click="stopCashierRinging"
          >
            Matikan
          </button>
        </div>
      </div>
      <main class="flex-1 relative">
        <router-view v-slot="{ Component, route: currentRoute }">
          <transition :name="transitionName">
            <component :is="Component" :key="currentRoute.path" />
          </transition>
        </router-view>
      </main>
      <!-- ToastContainer global di atas layar -->
      <ToastContainer />
      <!-- FloatingOrderBar & OrderReviewModal global untuk Customer V2 -->
      <FloatingOrderBar
        :visible="isFloatingOrderBarAllowedRoute"
        :order="floatingOrder"
        :active-count="activeOrderCount"
        :has-floating-cart="hasFloatingCartForOrderBar"
        :bottom-offset-class="floatingOrderBarBottomOffsetClass"
        @open-tracking="handleOpenTracking"
        @open-review="handleOpenReview"
        @dismiss-review="handleDismissReview"
      />
      <OrderReviewModal
        v-model:open="isReviewModalOpen"
        :order="activeReviewOrder"
        @submitted="refreshFloatingOrder"
      />
      <!-- BottomNav dirender di shell agar tidak ikut berkedip saat pindah tab utama V2 -->
      <BottomNav v-if="showV2BottomNav" />
      <!-- StaffBottomNav untuk area Admin & Kurir V2 -->
      <StaffBottomNav v-if="showV2StaffBottomNav" />
    </div>
  </div>
</template>
