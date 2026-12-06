import { createRouter, createWebHistory } from 'vue-router';
import { registerUnauthorizedHandler } from '@/api/client';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';

export type StaffRole = 'ADMIN' | 'COURIER';
export type BackendStaffRole = 'owner' | 'courier';

export function resolveStaffUiRole(rawRole?: string, uiRole?: string): StaffRole | '' {
  if (uiRole === 'ADMIN' || uiRole === 'COURIER') {
    return uiRole;
  }
  const normalized = (rawRole || '').trim().toLowerCase();
  if (normalized === 'owner') {
    return 'ADMIN';
  }
  if (normalized === 'courier') {
    return 'COURIER';
  }
  return '';
}

declare module 'vue-router' {
  interface RouteMeta {
    requiresStaff?: boolean;
    allowedRoles?: StaffRole[];
    allowedStaffRoles?: BackendStaffRole[];
  }
}

export function resolveAuthenticatedStaffRedirect(
  uiRole: StaffRole,
  rawRedirect: unknown,
): string {
  const fallback = uiRole === 'COURIER' ? '/kurir' : '/admin';
  const candidate = Array.isArray(rawRedirect) ? rawRedirect[0] : rawRedirect;

  if (typeof candidate !== 'string') {
    return fallback;
  }

  const trimmed = candidate.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    /[\r\n\\]/.test(trimmed)
  ) {
    return fallback;
  }

  const pathOnly = trimmed.split('?')[0].split('#')[0];
  if (pathOnly === '/login') {
    return fallback;
  }

  if (uiRole === 'COURIER') {
    const isAllowedCourierTarget =
      pathOnly === '/kurir' ||
      pathOnly.startsWith('/kurir/') ||
      pathOnly === '/admin/account';
    return isAllowedCourierTarget ? trimmed : '/kurir';
  }

  const isAllowedAdminTarget =
    pathOnly === '/admin' ||
    pathOnly.startsWith('/admin/') ||
    pathOnly === '/kurir' ||
    pathOnly.startsWith('/kurir/');

  return isAllowedAdminTarget ? trimmed : fallback;
}

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior(_to, _from, savedPosition) {
    if (savedPosition) {
      return savedPosition;
    }
    return { top: 0 };
  },
  routes: [
    // Customer Routes
    {
      path: '/',
      name: 'home',
      component: () => import('../views/HomeView.vue'),
    },
    {
      path: '/menu',
      name: 'menu',
      component: () => import('../views/MenuView.vue'),
    },
    {
      path: '/menu/:slug',
      name: 'product-detail',
      component: () => import('../views/ProductDetailView.vue'),
    },
    {
      path: '/promo',
      name: 'promo',
      component: () => import('../views/PromoView.vue'),
    },
    {
      path: '/promo/:slug',
      name: 'promo-detail',
      component: () => import('../views/PromoDetailView.vue'),
    },
    {
      path: '/preorder',
      name: 'preorder',
      component: () => import('../views/PreorderView.vue'),
    },
    {
      path: '/pesanan',
      name: 'orders',
      component: () => import('../views/OrdersView.vue'),
    },
    {
      path: '/akun',
      name: 'account',
      component: () => import('../views/AccountView.vue'),
    },
    {
      path: '/notifikasi',
      name: 'notifications',
      component: () => import('../views/NotificationsView.vue'),
    },
    {
      path: '/checkout',
      name: 'checkout',
      component: () => import('../views/CheckoutView.vue'),
    },
    {
      path: '/pembayaran/:id',
      name: 'payment',
      component: () => import('../views/PaymentView.vue'),
    },
    {
      path: '/tracking/:id?',
      name: 'tracking',
      component: () => import('../views/TrackingView.vue'),
    },
    {
      path: '/invoice/:id?',
      name: 'invoice',
      component: () => import('../views/InvoiceView.vue'),
    },
    {
      path: '/antar/:token',
      name: 'delivery-pass',
      component: () => import('../views/DeliveryPassView.vue'),
    },
    {
      path: '/login',
      name: 'staff-login',
      component: () => import('../views/StaffLoginView.vue'),
    },

    // Admin & Courier Routes (guarded)
    {
      path: '/admin',
      name: 'admin',
      component: () => import('../views/AdminView.vue'),
      meta: { requiresStaff: true, allowedRoles: ['ADMIN'] },
    },
    {
      path: '/admin/orders',
      name: 'admin-orders',
      component: () => import('../views/AdminOrdersView.vue'),
      meta: { requiresStaff: true, allowedRoles: ['ADMIN'] },
    },
    {
      path: '/admin/orders/:id',
      name: 'admin-order-detail',
      component: () => import('../views/AdminOrderDetailView.vue'),
      meta: { requiresStaff: true, allowedRoles: ['ADMIN'] },
    },
    {
      path: '/admin/menu',
      name: 'admin-menu',
      component: () => import('../views/AdminMenuView.vue'),
      meta: { requiresStaff: true, allowedRoles: ['ADMIN'] },
    },
    {
      path: '/admin/products/new',
      name: 'admin-product-create',
      component: () => import('../views/AdminProductFormView.vue'),
      meta: { requiresStaff: true, allowedRoles: ['ADMIN'] },
    },
    {
      path: '/admin/products/:id/edit',
      name: 'admin-product-edit',
      component: () => import('../views/AdminProductFormView.vue'),
      meta: { requiresStaff: true, allowedRoles: ['ADMIN'] },
    },
    {
      path: '/admin/promos',
      name: 'admin-promos',
      component: () => import('../views/AdminPromosView.vue'),
      meta: { requiresStaff: true, allowedRoles: ['ADMIN'] },
    },
    {
      path: '/admin/account',
      name: 'admin-account',
      component: () => import('../views/AdminAccountView.vue'),
      meta: { requiresStaff: true, allowedRoles: ['ADMIN', 'COURIER'] },
    },
    {
      path: '/admin/settings/schedule',
      name: 'admin-settings-schedule',
      component: () => import('../views/AdminScheduleSettingsView.vue'),
      meta: {
        requiresStaff: true,
        allowedRoles: ['ADMIN'],
        allowedStaffRoles: ['owner'],
      },
    },
    {
      path: '/admin/settings/shipping',
      name: 'admin-settings-shipping',
      component: () => import('../views/AdminShippingSettingsView.vue'),
      meta: {
        requiresStaff: true,
        allowedRoles: ['ADMIN'],
        allowedStaffRoles: ['owner'],
      },
    },
    {
      path: '/admin/settings/payments',
      name: 'admin-settings-payments',
      component: () => import('../views/AdminPaymentSettingsView.vue'),
      meta: {
        requiresStaff: true,
        allowedRoles: ['ADMIN'],
        allowedStaffRoles: ['owner'],
      },
    },
    {
      path: '/admin/broadcasts',
      name: 'admin-broadcasts',
      component: () => import('../views/AdminBroadcastsView.vue'),
      meta: {
        requiresStaff: true,
        allowedRoles: ['ADMIN'],
        allowedStaffRoles: ['owner'],
      },
    },
    {
      path: '/admin/broadcasts/new',
      name: 'admin-broadcasts-new',
      component: () => import('../views/AdminBroadcastFormView.vue'),
      meta: {
        requiresStaff: true,
        allowedRoles: ['ADMIN'],
        allowedStaffRoles: ['owner'],
      },
    },
    {
      path: '/kurir',
      name: 'courier',
      component: () => import('../views/CourierView.vue'),
      meta: { requiresStaff: true, allowedRoles: ['ADMIN', 'COURIER'] },
    },

    // Legacy & Alias Redirects (pertahankan query & hash)
    {
      path: '/admin/pesanan',
      redirect: (to) => ({ path: '/admin/orders', query: to.query, hash: to.hash }),
    },
    {
      path: '/admin/akun',
      redirect: (to) => ({ path: '/admin/account', query: to.query, hash: to.hash }),
    },
    {
      path: '/track',
      redirect: (to) => ({ path: '/tracking', query: to.query, hash: to.hash }),
    },
    {
      path: '/courier',
      redirect: (to) => ({ path: '/kurir', query: to.query, hash: to.hash }),
    },
    {
      path: '/v2',
      redirect: (to) => ({ path: '/', query: to.query, hash: to.hash }),
    },
    {
      path: '/v2/admin/pesanan',
      redirect: (to) => ({ path: '/admin/orders', query: to.query, hash: to.hash }),
    },
    {
      path: '/v2/admin/akun',
      redirect: (to) => ({ path: '/admin/account', query: to.query, hash: to.hash }),
    },
    {
      path: '/v2/:pathMatch(.*)*',
      redirect: (to) => {
        const raw = to.params.pathMatch;
        const suffix = Array.isArray(raw) ? raw.join('/') : raw || '';
        return {
          path: suffix ? `/${suffix}` : '/',
          query: to.query,
          hash: to.hash,
        };
      },
    },

    ...(import.meta.env.DEV
      ? [
          {
            path: '/dev/preview',
            name: 'dev-preview',
            component: () => import('../views/DevPreviewView.vue'),
          },
        ]
      : []),

    // 404 Catch-All Fallback
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('../views/NotFoundView.vue'),
    },
  ],
});

let isRedirectingUnauthorized = false;

registerUnauthorizedHandler(() => {
  const authStore = useAuthStore();
  authStore.clearSession(true);

  const currentRoute = router.currentRoute.value;
  if (
    isRedirectingUnauthorized ||
    currentRoute.name === 'staff-login' ||
    currentRoute.path === '/login'
  ) {
    return;
  }

  isRedirectingUnauthorized = true;
  useToastStore().error('Sesi Anda berakhir', 'Silakan masuk kembali untuk melanjutkan.');
  const currentFullPath = currentRoute.fullPath;
  const query =
    currentFullPath && currentFullPath !== '/login' ? { redirect: currentFullPath } : undefined;

  void router
    .replace({
      name: 'staff-login',
      query,
    })
    .finally(() => {
      isRedirectingUnauthorized = false;
    });
});

router.beforeEach(async (to) => {
  // F-M02: Staf yang sudah terautentikasi otomatis di-redirect dari /login
  if (to.name === 'staff-login') {
    const authStore = useAuthStore();
    if (!authStore.isHydrated) {
      await authStore.hydrateSession();
    }

    if (authStore.isAuthenticated && authStore.adminUser) {
      const userUiRole = resolveStaffUiRole(authStore.adminUser.role, authStore.adminUser.uiRole);
      if (!userUiRole) {
        authStore.clearSession(true);
        return true;
      }
      return resolveAuthenticatedStaffRedirect(userUiRole, to.query.redirect);
    }

    return true;
  }

  if (!to.meta.requiresStaff) {
    return true;
  }

  const authStore = useAuthStore();
  await authStore.hydrateSession();

  if (!authStore.isAuthenticated) {
    return {
      name: 'staff-login',
      query: { redirect: to.fullPath },
    };
  }

  const allowedRoles = to.meta.allowedRoles;
  const allowedStaffRoles = to.meta.allowedStaffRoles;
  const rawRole = (authStore.adminUser?.role || '').trim().toLowerCase();
  const userUiRole = resolveStaffUiRole(rawRole, authStore.adminUser?.uiRole);

  const isUiRoleAllowed =
    !allowedRoles || allowedRoles.length === 0 || (Boolean(userUiRole) && allowedRoles.includes(userUiRole as StaffRole));
  const isStaffRoleAllowed =
    !allowedStaffRoles ||
    allowedStaffRoles.length === 0 ||
    allowedStaffRoles.includes(rawRole as BackendStaffRole);

  if (!isUiRoleAllowed || !isStaffRoleAllowed) {
    if (userUiRole === 'ADMIN') {
      return { name: 'admin' };
    }
    if (userUiRole === 'COURIER') {
      return { name: 'courier' };
    }
    authStore.clearSession(true);
    return {
      name: 'staff-login',
      query: { redirect: to.fullPath },
    };
  }

  return true;
});

export default router;
