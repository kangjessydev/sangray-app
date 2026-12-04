import { createApp, nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const requestMock = vi.fn();
vi.mock('@/api/client', () => ({
  ApiError: class ApiError extends Error {
    statusCode: number;
    constructor(message: string, statusCode = 500) {
      super(message);
      this.statusCode = statusCode;
    }
  },
  request: requestMock,
  registerUnauthorizedHandler: vi.fn(),
}));

const fetchAdminShippingMethodsMock = vi.fn();
const fetchAdminPaymentMethodsMock = vi.fn();
vi.mock('@/utils/shippingPaymentApi', () => ({
  fetchAdminShippingMethods: fetchAdminShippingMethodsMock,
  fetchAdminPaymentMethods: fetchAdminPaymentMethodsMock,
}));

const fetchOperationalSettingsFromApiMock = vi.fn();
vi.mock('@/utils/operationalStorage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/operationalStorage')>();
  return {
    ...actual,
    fetchOperationalSettingsFromApi: fetchOperationalSettingsFromApiMock,
  };
});

async function flushPromises(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('Fase 3A Batch 3A-2 — Frontend Auth, Router RBAC, & AdminAccountView Hardening', () => {
  let pinia: ReturnType<typeof createPinia>;

  beforeEach(() => {
    vi.clearAllMocks();
    pinia = createPinia();
    setActivePinia(pinia);
    fetchOperationalSettingsFromApiMock.mockResolvedValue(null);
    fetchAdminShippingMethodsMock.mockResolvedValue([]);
    fetchAdminPaymentMethodsMock.mockResolvedValue([]);
  });

  describe('[INS-3A-06] Dead Code Removal & Allowlist mapStaffUiRole di stores/auth.ts', () => {
    it('menghapus dead exports/properties token, checkAuth, dan setUser dari useAuthStore()', async () => {
      const { useAuthStore } = await import('@/stores/auth');
      const store = useAuthStore();

      expect('token' in store).toBe(false);
      expect('checkAuth' in store).toBe(false);
      expect('setUser' in store).toBe(false);
    });

    it('mapStaffUiRole() menerapkan allowlist ketat 2-role: hanya owner -> ADMIN, manager/staff/unknown_role/courier/kosong -> COURIER', async () => {
      const { mapStaffUiRole } = await import('@/stores/auth');

      expect(mapStaffUiRole('owner')).toBe('ADMIN');
      expect(mapStaffUiRole('manager')).toBe('COURIER');
      expect(mapStaffUiRole('staff')).toBe('COURIER');

      expect(mapStaffUiRole('courier')).toBe('COURIER');
      expect(mapStaffUiRole('unknown_role')).toBe('COURIER');
      expect(mapStaffUiRole('')).toBe('COURIER');
      expect(mapStaffUiRole(undefined)).toBe('COURIER');
    });
  });

  describe('[INS-3A-01] & [INS-3A-02] Router RBAC Granularity & Anti Infinite-Redirect Loop', () => {
    it('rute admin-settings-schedule, admin-settings-shipping, dan admin-settings-payments memiliki meta.allowedStaffRoles = ["owner"]', async () => {
      const { default: router } = await import('@/router');
      const routes = router.getRoutes();

      const targetRouteNames = [
        'admin-settings-schedule',
        'admin-settings-shipping',
        'admin-settings-payments',
      ];

      for (const name of targetRouteNames) {
        const route = routes.find((r) => r.name === name);
        expect(route, `Route ${name} harus ada`).toBeDefined();
        expect(
          (route?.meta as Record<string, unknown>)?.allowedStaffRoles,
          `Route ${name} wajib memiliki meta.allowedStaffRoles: ['owner']`,
        ).toEqual(['owner']);
      }
    });

    it('user role "staff" (uiRole: "ADMIN") yang mengakses /admin/settings/shipping diarahkan ke /admin', async () => {
      const { useAuthStore } = await import('@/stores/auth');
      const { default: router } = await import('@/router');

      const authStore = useAuthStore();
      authStore.adminUser = {
        id: 'staff-1',
        email: 'staff@sangray.id',
        name: 'Staf Kasir',
        fullName: 'Staf Kasir',
        role: 'staff',
        uiRole: 'ADMIN',
        isActive: true,
      };
      authStore.isHydrated = true;

      await router.push('/');
      await router.push('/admin/settings/shipping');

      expect(router.currentRoute.value.path).toBe('/admin');
    });

    it('user role "unknown_role" tanpa uiRole valid yang mengakses /admin/orders memanggil clearSession(true) dan diarahkan ke /login tanpa infinite loop', async () => {
      const { useAuthStore } = await import('@/stores/auth');
      const { default: router } = await import('@/router');

      const authStore = useAuthStore();
      authStore.adminUser = {
        id: 'unknown-1',
        email: 'unknown@sangray.id',
        name: 'Unknown',
        fullName: 'Unknown',
        role: 'unknown_role',
        uiRole: '' as never,
        isActive: true,
      };
      authStore.isHydrated = true;

      const clearSessionSpy = vi.spyOn(authStore, 'clearSession');

      await router.push('/');

      let hydrateHopCount = 0;
      const origHydrate = authStore.hydrateSession;
      vi.spyOn(authStore, 'hydrateSession').mockImplementation(async (force?: boolean) => {
        hydrateHopCount += 1;
        if (hydrateHopCount > 10) {
          throw new Error('INFINITE_REDIRECT_LOOP_DETECTED: router.beforeEach berputar > 10 kali');
        }
        return origHydrate(force);
      });

      await router.push('/admin/orders');

      expect(clearSessionSpy).toHaveBeenCalledWith(true);
      expect(router.currentRoute.value.name).toBe('staff-login');
      expect(router.currentRoute.value.path).toBe('/login');
    });

    it('user role "courier" (uiRole: "COURIER") yang mengakses /admin/orders diarahkan ke /kurir', async () => {
      const { useAuthStore } = await import('@/stores/auth');
      const { default: router } = await import('@/router');

      const authStore = useAuthStore();
      authStore.adminUser = {
        id: 'courier-1',
        email: 'kurir@sangray.id',
        name: 'Kurir Kafe',
        fullName: 'Kurir Kafe',
        role: 'courier',
        uiRole: 'COURIER',
        isActive: true,
      };
      authStore.isHydrated = true;

      await router.push('/');
      await router.push('/admin/orders');

      expect(router.currentRoute.value.path).toBe('/kurir');
    });
  });

  describe('[INS-3A-01] Guard Fetch di AdminAccountView.vue', () => {
    async function mountAdminAccountView(adminUser: {
      id: string;
      email: string;
      name: string;
      fullName: string;
      role: string;
      uiRole: 'ADMIN' | 'COURIER';
      isActive: boolean;
    }): Promise<() => void> {
      const { useAuthStore } = await import('@/stores/auth');
      const { default: router } = await import('@/router');
      const { default: AdminAccountView } = await import('@/views/AdminAccountView.vue');

      const authStore = useAuthStore();
      authStore.adminUser = adminUser;
      authStore.isHydrated = true;

      const container = document.createElement('div');
      document.body.appendChild(container);

      const app = createApp(AdminAccountView);
      app.use(pinia);
      app.use(router);
      app.mount(container);

      await flushPromises();

      return () => {
        app.unmount();
        container.remove();
      };
    }

    it('TIDAK memanggil fetchAdminShippingMethods dan fetchAdminPaymentMethods saat role "courier" (uiRole: "COURIER")', async () => {
      const cleanup = await mountAdminAccountView({
        id: 'courier-1',
        email: 'kurir@sangray.id',
        name: 'Kurir',
        fullName: 'Kurir',
        role: 'courier',
        uiRole: 'COURIER',
        isActive: true,
      });

      try {
        expect(fetchAdminShippingMethodsMock).not.toHaveBeenCalled();
        expect(fetchAdminPaymentMethodsMock).not.toHaveBeenCalled();
      } finally {
        cleanup();
      }
    });

    it('TIDAK memanggil fetchAdminShippingMethods dan fetchAdminPaymentMethods saat role "staff" (uiRole: "ADMIN")', async () => {
      const cleanup = await mountAdminAccountView({
        id: 'staff-1',
        email: 'staff@sangray.id',
        name: 'Staff',
        fullName: 'Staff',
        role: 'staff',
        uiRole: 'ADMIN',
        isActive: true,
      });

      try {
        expect(fetchAdminShippingMethodsMock).not.toHaveBeenCalled();
        expect(fetchAdminPaymentMethodsMock).not.toHaveBeenCalled();
      } finally {
        cleanup();
      }
    });

    it('MEMANGGIL fetchAdminShippingMethods dan fetchAdminPaymentMethods saat role "owner" (uiRole: "ADMIN")', async () => {
      const cleanup = await mountAdminAccountView({
        id: 'owner-1',
        email: 'owner@sangray.id',
        name: 'Owner',
        fullName: 'Owner',
        role: 'owner',
        uiRole: 'ADMIN',
        isActive: true,
      });

      try {
        expect(fetchAdminShippingMethodsMock).toHaveBeenCalledTimes(1);
        expect(fetchAdminPaymentMethodsMock).toHaveBeenCalledTimes(1);
      } finally {
        cleanup();
      }
    });
  });
});
