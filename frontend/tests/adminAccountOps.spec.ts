// @vitest-environment happy-dom
import { createApp, nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const storageMap = new Map<string, string>();
const localStorageShim = {
  getItem: (key: string) => (storageMap.has(key) ? storageMap.get(key)! : null),
  setItem: (key: string, val: string) => {
    storageMap.set(key, String(val));
  },
  removeItem: (key: string) => {
    storageMap.delete(key);
  },
  clear: () => {
    storageMap.clear();
  },
};

vi.stubGlobal('localStorage', localStorageShim);

const requestMock = vi.fn();
vi.mock('@/api/client', () => ({
  request: requestMock,
  registerUnauthorizedHandler: vi.fn(),
}));

const toastSuccessMock = vi.fn();
const toastErrorMock = vi.fn();
vi.mock('@/stores/toast', () => ({
  useToastStore: () => ({
    success: toastSuccessMock,
    error: toastErrorMock,
    warning: vi.fn(),
    info: vi.fn(),
  }),
}));

vi.mock('@/utils/shippingPaymentApi', () => ({
  fetchAdminShippingMethods: vi.fn().mockResolvedValue([]),
  fetchAdminPaymentMethods: vi.fn().mockResolvedValue([]),
}));

async function flushPromises(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

describe('[G4-T01] P0 AdminAccountView toggle Status Toko memakai toggle-emergency & mengunci saat initial load', () => {
  beforeEach(() => {
    storageMap.clear();
    requestMock.mockReset();
    toastSuccessMock.mockReset();
    toastErrorMock.mockReset();
  });

  it('mengunci switch Status Toko selama initial fetch dan mengirim POST /admin/operations/toggle-emergency (0 PUT /admin/operations/settings)', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);

    let resolveInitialOps!: (value: unknown) => void;
    const initialOpsPromise = new Promise((resolve) => {
      resolveInitialOps = resolve;
    });

    requestMock.mockImplementation((path: string, init?: { method?: string }) => {
      if (path === '/operations/settings' && (!init?.method || init.method === 'GET')) {
        return initialOpsPromise;
      }
      if (path === '/admin/operations/toggle-emergency' && init?.method === 'POST') {
        return Promise.resolve({ isOpen: false });
      }
      if (path === '/admin/operations/settings' && init?.method === 'PUT') {
        return Promise.resolve({});
      }
      return Promise.resolve({});
    });

    const { useAuthStore } = await import('@/stores/auth');
    const { default: router } = await import('@/router');
    const { default: AdminAccountView } = await import('@/views/AdminAccountView.vue');

    const authStore = useAuthStore();
    authStore.adminUser = {
      id: 'owner-1',
      email: 'owner@sangray.id',
      name: 'Owner',
      fullName: 'Owner',
      role: 'owner',
      uiRole: 'ADMIN',
      isActive: true,
    };
    authStore.isHydrated = true;

    const container = document.createElement('div');
    document.body.appendChild(container);
    const app = createApp(AdminAccountView);
    app.use(pinia);
    app.use(router);
    app.mount(container);

    await nextTick();

    const storeSwitch = container.querySelector(
      'button[aria-label="Toggle buka atau tutup toko"]',
    ) as HTMLButtonElement | null;
    expect(storeSwitch).not.toBeNull();
    // 1. Switch wajib disabled selama fetch awal masih pending
    expect(storeSwitch!.disabled).toBe(true);

    // Selesaikan fetch awal
    const { DEFAULT_STORE_OPERATIONS, DEFAULT_DELIVERY_OPERATIONS, DEFAULT_BUSINESS_PROFILE } =
      await import('@/utils/operationalStorage');
    resolveInitialOps({
      storeOperations: {
        ...DEFAULT_STORE_OPERATIONS,
        isOpen: true,
        weeklySchedule: DEFAULT_STORE_OPERATIONS.weeklySchedule.map((d) =>
          d.day === 5 ? { ...d, openTime: '08:00', closeTime: '22:00' } : d,
        ),
      },
      deliveryOperations: DEFAULT_DELIVERY_OPERATIONS,
      businessProfile: DEFAULT_BUSINESS_PROFILE,
    });
    await flushPromises();

    expect(storeSwitch!.disabled).toBe(false);

    // 2. Klik toggle Status Toko -> wajib panggil POST /admin/operations/toggle-emergency
    storeSwitch!.click();
    await flushPromises();

    const putCalls = requestMock.mock.calls.filter(
      ([path, init]) => path === '/admin/operations/settings' && init?.method === 'PUT',
    );
    const emergencyCalls = requestMock.mock.calls.filter(
      ([path, init]) => path === '/admin/operations/toggle-emergency' && init?.method === 'POST',
    );

    expect(putCalls.length).toBe(0);
    expect(emergencyCalls.length).toBe(1);
    const emergencyBody = JSON.parse(emergencyCalls[0][1].body);
    expect(emergencyBody.isClosed).toBe(true);

    app.unmount();
    container.remove();
  });
});
