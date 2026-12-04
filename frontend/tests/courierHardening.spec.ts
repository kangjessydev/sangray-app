import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockRequest = vi.fn();
const mockAuthStore = { isAuthenticated: true };
const mockToastStore = {
  success: vi.fn(),
  error: vi.fn(),
  copied: vi.fn(),
};
const mockSyncOrderPatch = vi.fn();
const mockWindowOpen = vi.fn();

vi.mock('vue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue')>();
  return {
    ...actual,
    onMounted: vi.fn(),
    onUnmounted: vi.fn(),
  };
});

vi.mock('@/api/client', () => ({
  ApiError: class ApiError extends Error {
    statusCode: number;
    constructor(message: string, statusCode = 500) {
      super(message);
      this.statusCode = statusCode;
    }
  },
  formatRupiah: (val: unknown) => `Rp ${Number(val || 0).toLocaleString('id-ID')}`,
  request: (...args: unknown[]) => mockRequest(...args),
}));

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => mockAuthStore,
}));

vi.mock('@/stores/toast', () => ({
  useToastStore: () => mockToastStore,
}));

vi.mock('@/utils/operationalStorage', () => ({
  loadDeliveryOperations: () => ({
    isCafeCourierOnline: true,
    courierActiveSlots: ['instant'],
    courierMaxDistanceKm: 5,
  }),
  loadNotificationSettings: () => ({
    courierSoundEnabled: false,
  }),
  playNotificationBeep: vi.fn(),
}));

vi.mock('@/utils/adminOrderHelpers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/adminOrderHelpers')>();
  return {
    ...actual,
    syncOrderPatchToCustomerStorage: (...args: unknown[]) => mockSyncOrderPatch(...args),
  };
});

import * as courierDashboardModule from '@/composables/useCourierDashboard';

describe('Fase K-2: Frontend Kurir Logic, COD & Race Condition Hardening', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthStore.isAuthenticated = true;
    vi.stubGlobal('window', {
      open: mockWindowOpen,
      location: { href: '' },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      setInterval: vi.fn(),
      clearInterval: vi.fn(),
    });
    vi.stubGlobal('navigator', {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('[RED-K2-01] needsCodCollection & codSummary hanya menghitung COD yang belum lunas dan totalAmount > 0', () => {
    const needsCodCollection = (courierDashboardModule as Record<string, any>).needsCodCollection;
    expect(typeof needsCodCollection).toBe('function');

    expect(
      needsCodCollection({
        paymentMethodCodeSnapshot: 'cash',
        paymentStatus: 'unpaid',
        totalAmount: 50000,
      }),
    ).toBe(true);

    expect(
      needsCodCollection({
        paymentMethodCodeSnapshot: 'cash',
        paymentStatus: 'paid',
        totalAmount: 50000,
      }),
    ).toBe(false);

    expect(
      needsCodCollection({
        paymentMethodCodeSnapshot: 'cash',
        paymentStatus: 'unpaid',
        totalAmount: 0,
      }),
    ).toBe(false);

    const dashboard = courierDashboardModule.useCourierDashboard();
    dashboard.allCourierOrders.value = [
      {
        id: 'ord-cod-unpaid',
        status: 'delivering',
        paymentMethodCodeSnapshot: 'cash',
        paymentStatus: 'unpaid',
        totalAmount: 45000,
      },
      {
        id: 'ord-cod-paid',
        status: 'ready',
        paymentMethodCodeSnapshot: 'cash',
        paymentStatus: 'paid',
        totalAmount: 60000,
      },
      {
        id: 'ord-cod-zero',
        status: 'ready',
        paymentMethodCodeSnapshot: 'cash',
        paymentStatus: 'unpaid',
        totalAmount: 0,
      },
    ];

    expect(dashboard.codSummary.value).toEqual({ count: 1, total: 45000 });
  });

  it('[RED-K2-02] mencegah double-submit / race condition saat updateDeliveryStatus dipanggil dua kali simultan', async () => {
    let resolvePatch!: (value: unknown) => void;
    const pendingPatch = new Promise((resolve) => {
      resolvePatch = resolve;
    });

    mockRequest.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        return pendingPatch;
      }
      return Promise.resolve([]);
    });

    const dashboard = courierDashboardModule.useCourierDashboard();
    dashboard.allCourierOrders.value = [
      { id: 'ord-1', orderNumber: 'ORD-001', status: 'ready', orderType: 'delivery' },
    ];

    const p1 = dashboard.updateDeliveryStatus('ord-1', 'delivering');
    const p2 = dashboard.updateDeliveryStatus('ord-1', 'delivering');

    resolvePatch({ id: 'ord-1', orderNumber: 'ORD-001', status: 'delivering' });
    await Promise.all([p1, p2]);

    const patchCalls = mockRequest.mock.calls.filter(
      ([url, init]) => url === '/admin/orders/ord-1/status' && (init as RequestInit)?.method === 'PATCH',
    );
    expect(patchCalls).toHaveLength(1);
  });

  it('[RED-K2-03] fail-closed saat tidak terautentikasi: tidak memutasi allCourierOrders secara lokal dan memanggil toastStore.error', async () => {
    mockAuthStore.isAuthenticated = false;
    const dashboard = courierDashboardModule.useCourierDashboard();
    dashboard.allCourierOrders.value = [
      { id: 'ord-1', orderNumber: 'ORD-001', status: 'delivering', orderType: 'delivery' },
    ];

    await dashboard.updateDeliveryStatus('ord-1', 'completed');

    expect(dashboard.allCourierOrders.value[0].status).toBe('delivering');
    expect(mockRequest).not.toHaveBeenCalled();
    expect(mockToastStore.error).toHaveBeenCalled();
    expect(mockToastStore.success).not.toHaveBeenCalled();
  });

  it('[RED-K2-04] confirmCompleteOrder menolak COD unpaid tanpa centang, dan mengizinkan COD sudah paid tanpa codCashConfirmed', async () => {
    mockRequest.mockResolvedValue({ id: 'ord-cod-paid', orderNumber: 'ORD-002', status: 'completed', paymentStatus: 'paid' });
    const dashboard = courierDashboardModule.useCourierDashboard();

    // Kasus 1: COD unpaid tanpa centang -> harus diblokir
    const unpaidCodOrder = {
      id: 'ord-cod-unpaid',
      orderNumber: 'ORD-001',
      status: 'delivering',
      orderType: 'delivery',
      paymentMethodCodeSnapshot: 'cash',
      paymentStatus: 'unpaid',
      totalAmount: 50000,
    };
    dashboard.allCourierOrders.value = [unpaidCodOrder];
    dashboard.triggerCompleteModal(unpaidCodOrder);
    dashboard.isCodCashReceived.value = false;
    dashboard.confirmCompleteOrder();

    expect(mockRequest).not.toHaveBeenCalled();
    expect(mockToastStore.error).toHaveBeenCalled();

    // Kasus 2: COD sudah paid -> boleh selesai tanpa isCodCashReceived, tanpa note COD & tanpa codCashConfirmed
    vi.clearAllMocks();
    mockRequest.mockResolvedValue({
      id: 'ord-cod-paid',
      orderNumber: 'ORD-002',
      status: 'completed',
      paymentStatus: 'paid',
    });
    const paidCodOrder = {
      id: 'ord-cod-paid',
      orderNumber: 'ORD-002',
      status: 'delivering',
      orderType: 'delivery',
      paymentMethodCodeSnapshot: 'cash',
      paymentStatus: 'paid',
      totalAmount: 50000,
    };
    dashboard.allCourierOrders.value = [paidCodOrder];
    dashboard.triggerCompleteModal(paidCodOrder);
    dashboard.isCodCashReceived.value = false;
    await dashboard.confirmCompleteOrder();

    const patchCall = mockRequest.mock.calls.find(
      ([url, init]) => url === '/admin/orders/ord-cod-paid/status' && (init as RequestInit)?.method === 'PATCH',
    );
    expect(patchCall).toBeTruthy();
    const sentBody = JSON.parse((patchCall![1] as RequestInit).body as string);
    expect(sentBody.codCashConfirmed).toBeUndefined();
    expect(sentBody.note).not.toContain('Uang tunai COD');
  });

  it('[RED-K2-05] sendWhatsApp menolak nomor kosong dan copyText gagal salin memicu toastStore.error (bukan toastStore.copied)', async () => {
    const dashboard = courierDashboardModule.useCourierDashboard();

    dashboard.triggerWaModal({ id: 'ord-1', customerPhone: '' });
    dashboard.sendWhatsApp('Halo kak');
    expect(mockWindowOpen).not.toHaveBeenCalled();
    expect(mockToastStore.error).toHaveBeenCalled();

    vi.clearAllMocks();
    vi.stubGlobal('navigator', {
      clipboard: {
        writeText: vi.fn().mockRejectedValue(new Error('Clipboard denied')),
      },
    });

    await dashboard.copyText('08123456789', 'Nomor HP');
    expect(mockToastStore.copied).not.toHaveBeenCalled();
    expect(mockToastStore.error).toHaveBeenCalled();
  });

  it('[RED-K2-06] CourierActiveOrderCard.vue dan CourierCompleteSheet.vue memakai needsCodCollection(order)', () => {
    const cardSource = readFileSync(
      resolve(process.cwd(), 'src/components/courier/CourierActiveOrderCard.vue'),
      'utf8',
    );
    const sheetSource = readFileSync(
      resolve(process.cwd(), 'src/components/courier/CourierCompleteSheet.vue'),
      'utf8',
    );

    expect(cardSource).toContain('needsCodCollection(order)');
    expect(cardSource).not.toContain('isPayOnFulfillmentOrder(order)');
    expect(sheetSource).toContain('needsCodCollection(order)');
    expect(sheetSource).not.toContain('isPayOnFulfillmentOrder(order)');
  });
});

describe('Fase K-3: Kurir Outdoor UI/UX Doctrine & Accessibility Hardening', () => {
  it('[RED-K3-01] CourierView.vue memakai Neutral Elevated tabs + ARIA dan kontras outdoor >= gray-600', () => {
    const viewSource = readFileSync(
      resolve(process.cwd(), 'src/views/CourierView.vue'),
      'utf8',
    );

    expect(viewSource).toContain('role="tablist"');
    expect(viewSource).toContain('role="tab"');
    expect(viewSource).toContain(':aria-selected="activeTab === \'active\'"');
    expect(viewSource).toContain(':aria-selected="activeTab === \'completed\'"');
    expect(viewSource).toContain("activeTab === 'active' ? 'bg-white text-gray-900");
    expect(viewSource).not.toContain('text-[10px] text-gray-400');
  });

  it('[RED-K3-02] CourierActiveOrderCard.vue memakai target outdoor h-12, hit area salin, aria-expanded, dan kontras >= gray-600', () => {
    const cardSource = readFileSync(
      resolve(process.cwd(), 'src/components/courier/CourierActiveOrderCard.vue'),
      'utf8',
    );

    expect(cardSource).toContain('aria-label="Salin nomor HP pelanggan"');
    expect(cardSource).toContain('min-h-9');
    expect(cardSource).toContain(':aria-expanded="isItemsExpanded"');
    expect(cardSource).toContain('h-12 w-12 rounded-full');
    expect(cardSource).toContain('flex-1 h-12 px-4 rounded-full');
    expect(cardSource).not.toContain('text-[11px] text-gray-400');
    expect(cardSource).not.toContain('text-gray-400 italic');
  });

  it('[RED-K3-03] CourierCompleteSheet.vue memakai BottomSheet #footer sticky, tombol h-12, dan quick chips 1 baris', () => {
    const sheetSource = readFileSync(
      resolve(process.cwd(), 'src/components/courier/CourierCompleteSheet.vue'),
      'utf8',
    );

    expect(sheetSource).toContain('<template v-if="order" #footer>');
    expect(sheetSource).toContain('w-full h-12 rounded-xl');
    expect(sheetSource).toContain('overflow-x-auto');
    expect(sheetSource).toContain('whitespace-nowrap');
    expect(sheetSource).not.toContain('flex-wrap gap-1.5');
  });
});
