// @vitest-environment happy-dom
import { createApp, defineComponent, nextTick } from 'vue';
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

const beepMock = vi.fn();
vi.mock('@/utils/operationalStorage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/operationalStorage')>();
  return {
    ...actual,
    playNotificationBeep: (...args: unknown[]) => beepMock(...args),
    loadNotificationSettings: () => ({
      adminSoundEnabled: true,
      courierSoundEnabled: true,
      pushEnabled: false,
      persistentRingEnabled: true,
      keepScreenAwake: false,
    }),
  };
});

type StreamCb = (ev: { orderNumber?: string; status?: string }) => void;
const streamListeners = new Set<StreamCb>();
vi.mock('@/composables/useAdminOrderStream', () => ({
  isAdminStreamConnected: { value: true },
  stopAdminOrderStream: vi.fn(),
  subscribeAdminOrderStream: (cb: StreamCb) => {
    streamListeners.add(cb);
    return () => {
      streamListeners.delete(cb);
    };
  },
}));

const requestMock = vi.fn();
vi.mock('@/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/client')>();
  return {
    ...actual,
    request: (...args: unknown[]) => requestMock(...args),
    registerUnauthorizedHandler: vi.fn(),
  };
});

const routerReplaceMock = vi.fn();
vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>();
  return {
    ...actual,
    useRoute: () => ({
      params: { id: 'ord-1' },
      fullPath: '/admin/orders/ord-1',
      query: {},
    }),
    useRouter: () => ({
      push: vi.fn(),
      replace: routerReplaceMock,
      back: vi.fn(),
    }),
  };
});

async function flushPromises(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

describe('Batch 3A — Anti Self-Trigger Alarm, Anti Double Beep, & Anti Double Fetch Admin', () => {
  beforeEach(() => {
    storageMap.clear();
    streamListeners.clear();
    beepMock.mockReset();
    requestMock.mockReset();
    routerReplaceMock.mockReset();
    setActivePinia(createPinia());
  });

  it('[T-G3-03] useAdminCashierAlert mencegah self-trigger saat order disuppress dan membunyikan 1x untuk order baru', async () => {
    const alertMod = (await import('@/composables/useAdminCashierAlert')) as typeof import('@/composables/useAdminCashierAlert') & {
      suppressCashierAlertForOrder?: (orderNumber: string) => void;
    };

    expect(typeof alertMod.suppressCashierAlertForOrder).toBe('function');
    alertMod.startAdminCashierMonitor();

    try {
      alertMod.suppressCashierAlertForOrder!('SG-SELF-1');
      for (const cb of streamListeners) {
        cb({ orderNumber: 'SG-SELF-1', status: 'confirmed' });
      }
      expect(beepMock).toHaveBeenCalledTimes(0);
      expect(alertMod.isCashierRinging.value).toBe(false);

      for (const cb of streamListeners) {
        cb({ orderNumber: 'SG-NEW-2', status: 'awaiting_payment' });
      }
      expect(beepMock).toHaveBeenCalledTimes(1);
      expect(alertMod.isCashierRinging.value).toBe(true);

      alertMod.stopCashierRinging();
      expect(alertMod.isCashierRinging.value).toBe(false);
    } finally {
      alertMod.stopAdminCashierMonitor();
    }
  });

  it('[T-G3-03] useAdminOrders tidak memanggil playNotificationBeep duplikat saat order baru tiba via polling/SSE', async () => {
    let callIdx = 0;
    requestMock.mockImplementation((path: string) => {
      if (path === '/admin/orders') {
        callIdx += 1;
        if (callIdx === 1) {
          return Promise.resolve([]);
        }
        return Promise.resolve([
          {
            id: 'ord-new-1',
            orderNumber: 'SG-NEW-99',
            status: 'placed',
            paymentStatus: 'paid',
            orderType: 'pickup',
            totalAmount: '25000',
            createdAt: '2026-12-04T06:00:00.000Z',
          },
        ]);
      }
      return Promise.resolve({});
    });

    const { useAdminOrders } = await import('@/composables/useAdminOrders');
    const Comp = defineComponent({
      setup() {
        return useAdminOrders();
      },
      template: '<div />',
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const app = createApp(Comp);
    app.use(createPinia());
    const vm = app.mount(container) as unknown as { fetchOrders: (o?: { silent?: boolean }) => Promise<void> };
    await flushPromises();

    await vm.fetchOrders({ silent: true });
    await flushPromises();

    expect(beepMock).toHaveBeenCalledTimes(0);

    app.unmount();
    container.remove();
  });

  it('[T-G3-04] useAdminOrderDetail anti double-fetch focus+visibilitychange, note bebas "V2", & 401 redirect ke staff-login', async () => {
    const { ApiError } = await import('@/api/client');
    const { useAuthStore } = await import('@/stores/auth');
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

    let getCount = 0;
    let confirmBody = '';
    requestMock.mockImplementation((path: string, init?: { method?: string; body?: string }) => {
      if (path === '/admin/orders/ord-1' && (!init?.method || init.method === 'GET')) {
        getCount += 1;
        return Promise.resolve({
          id: 'ord-1',
          orderNumber: 'SG-ORD-1',
          status: 'awaiting_payment',
          paymentStatus: 'pending',
          orderType: 'pickup',
          totalAmount: '25000',
        });
      }
      if (path === '/admin/payments/ord-1/confirm' && init?.method === 'POST') {
        confirmBody = String(init.body ?? '');
        return Promise.resolve({
          id: 'ord-1',
          orderNumber: 'SG-ORD-1',
          status: 'placed',
          paymentStatus: 'paid',
        });
      }
      return Promise.resolve({});
    });

    const { useAdminOrderDetail } = await import('@/composables/useAdminOrderDetail');
    const Comp = defineComponent({
      setup() {
        return useAdminOrderDetail();
      },
      template: '<div />',
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const app = createApp(Comp);
    app.use(createPinia());
    const vm = app.mount(container) as unknown as {
      confirmPayment: () => Promise<void>;
      fetchOrderDetail: () => Promise<void>;
    };
    await flushPromises();

    const baseCount = getCount;
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('focus'));
    await flushPromises();

    // Harus ter-throttle menjadi maksimal 1 fetch tambahan (bukan 2x)
    expect(getCount - baseCount).toBeLessThanOrEqual(1);

    await vm.confirmPayment();
    await flushPromises();
    expect(confirmBody).not.toContain('V2');

    // Simulasikan 401 -> harus redirect ke staff-login dengan query redirect
    requestMock.mockRejectedValueOnce(new ApiError('Unauthorized', 401));
    await vm.fetchOrderDetail();
    await flushPromises();
    expect(routerReplaceMock).toHaveBeenCalledWith({
      name: 'staff-login',
      query: { redirect: '/admin/orders/ord-1' },
    });

    app.unmount();
    container.remove();
  });
});
