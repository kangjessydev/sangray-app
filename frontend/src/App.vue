<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import BottomNav from './components/BottomNav.vue';
import StaffBottomNav from './components/StaffBottomNav.vue';
import ToastContainer from './components/ToastContainer.vue';
import FloatingOrderBar from './components/FloatingOrderBar.vue';
import OrderReviewModal from './components/OrderReviewModal.vue';
import { useCartStore } from './stores/cart';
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

onMounted(() => {
  refreshFloatingOrder();
  unsubscribeOrdersUpdated = subscribeV2OrdersUpdated(refreshFloatingOrder);
});

onUnmounted(() => {
  unsubscribeOrdersUpdated?.();
  removeTransitionGuard?.();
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

// Transisi rute dua arah: slide-left saat masuk sub-halaman V2, slide-right saat kembali
const transitionName = ref('');

function isV2SubPage(path: string) {
  return (
    path.startsWith('/login') ||
    path.startsWith('/menu/') ||
    path.startsWith('/promo/') ||
    path.startsWith('/preorder') ||
    path.startsWith('/admin/orders/') ||
    path.startsWith('/admin/products/') ||
    path.startsWith('/admin/promos') ||
    path.startsWith('/notifikasi') ||
    path.startsWith('/checkout') ||
    path.startsWith('/pembayaran/') ||
    path.startsWith('/tracking') ||
    path.startsWith('/invoice')
  );
}

removeTransitionGuard = router.beforeEach((to, from) => {
  if (from.matched.length === 0) {
    transitionName.value = '';
    return;
  }

  const isEnteringDetail = isV2SubPage(to.path) && !isV2SubPage(from.path);
  const isLeavingDetail = isV2SubPage(from.path) && !isV2SubPage(to.path);

  if (isEnteringDetail) {
    transitionName.value = 'page-slide-left';
  } else if (isLeavingDetail) {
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
