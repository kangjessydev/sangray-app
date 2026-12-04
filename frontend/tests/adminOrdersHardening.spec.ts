import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockRequest = vi.fn();
const mockAuthStore = {
  isAuthenticated: true,
  clearSession: vi.fn(),
};
const mockToastStore = {
  success: vi.fn(),
  error: vi.fn(),
  copied: vi.fn(),
};
const mockSyncOrderPatch = vi.fn();
const mockRoute = { params: { id: 'ord-1' } };
const mockRouter = {
  push: vi.fn(),
  replace: vi.fn(),
};

vi.mock('vue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue')>();
  return {
    ...actual,
    onMounted: vi.fn(),
    onUnmounted: vi.fn(),
  };
});

vi.mock('vue-router', () => ({
  useRoute: () => mockRoute,
  useRouter: () => mockRouter,
}));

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
  fetchOperationalSettingsFromApi: vi.fn().mockResolvedValue(null),
  loadNotificationSettings: () => ({ adminSoundEnabled: false }),
  loadStoreOperations: () => ({ isOpen: true, closedNote: '', weeklySchedule: [] }),
  playNotificationBeep: vi.fn(),
}));

vi.mock('@/utils/adminOrderHelpers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/adminOrderHelpers')>();
  return {
    ...actual,
    syncOrderPatchToCustomerStorage: (...args: unknown[]) => mockSyncOrderPatch(...args),
  };
});

import { useAdminOrderDetail } from '@/composables/useAdminOrderDetail';
import { useAdminOrders } from '@/composables/useAdminOrders';

describe('Fase A-2: Frontend Admin Orders & Dashboard Logic, Race Condition & Anti-Mock', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthStore.isAuthenticated = true;
    mockRoute.params.id = 'ord-1';
    vi.stubGlobal('window', {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      setInterval: vi.fn(),
      clearInterval: vi.fn(),
    });
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('[RED-2A-03] menolak jalur mutasi palsu ord-demo-* saat !authStore.isAuthenticated dan bebas ord-demo- di useAdminOrderDetail.ts', async () => {
    mockAuthStore.isAuthenticated = false;
    const detail = useAdminOrderDetail();
    detail.order.value = {
      id: 'ord-demo-123',
      orderNumber: 'ORD-DEMO-123',
      status: 'awaiting_payment',
      paymentStatus: 'unpaid',
      statusHistories: [],
    };

    const statusOk = await detail.updateStatus('preparing', 'Test');
    await detail.handleConfirmCancel('Stok habis');
    await detail.confirmPayment();

    expect(statusOk).toBe(false);
    expect(detail.order.value.status).toBe('awaiting_payment');
    expect(detail.order.value.paymentStatus).toBe('unpaid');
    expect(mockSyncOrderPatch).not.toHaveBeenCalled();
    expect(mockRequest).not.toHaveBeenCalled();
    expect(mockToastStore.success).not.toHaveBeenCalled();

    const detailSource = readFileSync(
      resolve(process.cwd(), 'src/composables/useAdminOrderDetail.ts'),
      'utf8',
    );
    expect(detailSource).not.toContain('ord-demo-');
  });

  it('[RED-2A-04] polling silent yang selesai setelah mutasi di useAdminOrders.ts tidak boleh menimpa status order terbaru', async () => {
    let resolveStalePoll!: (rows: any[]) => void;
    const stalePollPromise = new Promise<any[]>((resolve) => {
      resolveStalePoll = resolve;
    });

    mockRequest.mockImplementation((url: string, init?: RequestInit) => {
      if (url === '/admin/orders' && (!init?.method || init.method === 'GET')) {
        return stalePollPromise;
      }
      if (url === '/admin/orders/ord-1/status' && init?.method === 'PATCH') {
        return Promise.resolve({
          id: 'ord-1',
          orderNumber: 'ORD-001',
          status: 'preparing',
          paymentStatus: 'paid',
          orderType: 'pickup',
          items: [],
        });
      }
      return Promise.resolve([]);
    });

    const adminOrders = useAdminOrders();
    adminOrders.orders.value = [
      {
        id: 'ord-1',
        orderNumber: 'ORD-001',
        status: 'placed',
        paymentStatus: 'paid',
        orderType: 'pickup',
        items: [],
      },
    ];

    // Mulai silent polling terlebih dahulu (snapshot lama masih status 'placed')
    const pollPromise = adminOrders.fetchOrders({ silent: true });

    // Sementara polling in-flight, kasir memutasi order menjadi 'preparing'
    adminOrders.selectedOrderForAccept.value = adminOrders.orders.value[0];
    await adminOrders.confirmAcceptAndPrepare(15);
    expect(adminOrders.orders.value[0].status).toBe('preparing');

    // Respons polling lama tiba belakangan dengan status 'placed'
    resolveStalePoll([
      {
        id: 'ord-1',
        orderNumber: 'ORD-001',
        status: 'placed',
        paymentStatus: 'paid',
        orderType: 'pickup',
        items: [],
      },
    ]);
    await pollPromise;

    expect(adminOrders.orders.value[0].status).toBe('preparing');
  });

  it('[RED-2A-05] re-entrancy guard actionLoading memblokir cancel/updateStatus saat confirmPayment sedang berjalan', async () => {
    let resolvePayment!: (val: unknown) => void;
    const pendingPayment = new Promise((resolve) => {
      resolvePayment = resolve;
    });

    mockRequest.mockImplementation((url: string) => {
      if (url.includes('/payments/')) {
        return pendingPayment;
      }
      return Promise.resolve({
        id: 'ord-1',
        orderNumber: 'ORD-001',
        status: 'confirmed',
        paymentStatus: 'paid',
      });
    });

    const detail = useAdminOrderDetail();
    detail.order.value = {
      id: 'ord-1',
      orderNumber: 'ORD-001',
      status: 'awaiting_payment',
      paymentStatus: 'pending',
    };

    const payPromise = detail.confirmPayment();
    const cancelPromise = detail.handleConfirmCancel('Batal mendadak');
    const statusPromise = detail.updateStatus('preparing', 'Mulai');

    resolvePayment({
      id: 'ord-1',
      orderNumber: 'ORD-001',
      status: 'confirmed',
      paymentStatus: 'paid',
    });
    await Promise.all([payPromise, cancelPromise, statusPromise]);

    const statusCalls = mockRequest.mock.calls.filter(([url]) =>
      String(url).includes('/status'),
    );
    expect(statusCalls).toHaveLength(0);
  });

  it('[RED-2A-11] checklist dapur checkedItemIds bertahan saat fetchOrderDetail dipanggil ulang untuk order yang sama', async () => {
    mockRequest.mockResolvedValue({
      id: 'ord-1',
      orderNumber: 'ORD-001',
      status: 'preparing',
      items: [{ id: 'item-1', productNameSnapshot: 'Kopi Susu' }],
    });

    const detail = useAdminOrderDetail();
    await detail.fetchOrderDetail();
    detail.checkedItemIds.value['item-1'] = true;

    await detail.fetchOrderDetail();
    expect(detail.checkedItemIds.value['item-1']).toBe(true);
  });

  it('[RED-2A-06] AdminView.vue memakai sequence counter fetchSeq dan tidak memblokir selectRange saat isLoading === true', () => {
    const adminViewSource = readFileSync(
      resolve(process.cwd(), 'src/views/AdminView.vue'),
      'utf8',
    );

    expect(adminViewSource).toContain('fetchSeq');
    expect(adminViewSource).not.toContain('if (!authStore.isAuthenticated || isLoading.value) return;');
  });
});

describe('Fase A-3: ADR-013 Pay-on-Fulfillment & PrepSheet Guard', () => {
  it('[RED-2A-07a] AdminOrderActiveCard.vue memakai isPayOnFulfillmentOrder(order) dan bebas hardcode cash', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/components/admin/orders/AdminOrderActiveCard.vue'),
      'utf8',
    );

    expect(source).toContain('isPayOnFulfillmentOrder(order)');
    expect(source).not.toContain("paymentMethodCodeSnapshot === 'cash'");
    expect(source).not.toContain("paymentMethodCodeSnapshot !== 'cash'");
  });

  it('[RED-2A-07b] AdminOrderDetailBillingCard.vue memakai isPayOnFulfillmentOrder(order) dan bebas hardcode cash', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/components/admin/orders/AdminOrderDetailBillingCard.vue'),
      'utf8',
    );

    expect(source).toContain('isPayOnFulfillmentOrder(order)');
    expect(source).not.toContain("paymentMethodCodeSnapshot === 'cash'");
    expect(source).not.toContain("paymentMethodCodeSnapshot !== 'cash'");
  });

  it('[RED-2A-07c] AdminOrderPrepSheet.vue memakai isPayOnFulfillmentOrder, tombol tolak disabled saat loading, footer sticky kedua variant, dan max-h-[90dvh]', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/components/admin/orders/AdminOrderPrepSheet.vue'),
      'utf8',
    );

    expect(source).toContain('isPayOnFulfillmentOrder(order)');
    expect(source).not.toContain("paymentMethodCodeSnapshot === 'cash'");
    expect(source).not.toContain('max-h-[88vh]');
    expect(source).toContain('max-h-[90dvh]');
    expect(source).toContain('<template #footer>');
    expect(source).toContain('Mulai Siapkan Sekarang');
    // Pastikan tombol Tolak / Stok Habis memiliki :disabled="loading"
    expect(source).toMatch(/:disabled="loading"[\s\S]*?@click="handleReject"/);
  });
});

describe('Fase A-4A: Doktrin Tabs Neutral Elevated, ARIA & Lightbox', () => {
  it('[RED-A2-02a] AdminOrdersView.vue memakai Neutral Elevated tabs + ARIA, quick chips aria-pressed, dan kontras >= gray-600', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/views/AdminOrdersView.vue'),
      'utf8',
    );

    expect(source).toContain('role="tablist"');
    expect(source).toContain('role="tab"');
    expect(source).toContain(':aria-selected="activeTab === \'active\'"');
    expect(source).toContain(':aria-selected="activeTab === \'history\'"');
    expect(source).toContain("activeTab === 'active' ? 'bg-white text-gray-900");
    expect(source).toContain(':aria-pressed="statusFilter === chip.id"');
    expect(source).toContain('min-h-9');
    expect(source).not.toContain('text-[10px] text-gray-400');
  });

  it('[RED-A2-02b] AdminView.vue memakai Neutral Elevated range tabs + ARIA dan kontras ulasan >= gray-600', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/views/AdminView.vue'),
      'utf8',
    );

    expect(source).toContain('role="tablist"');
    expect(source).toContain('role="tab"');
    expect(source).toContain(':aria-selected="selectedRange === opt.value"');
    expect(source).toContain("'bg-white text-gray-900 shadow-xs'");
    expect(source).not.toContain('<span class="text-gray-400 font-medium">');
  });

  it('[RED-A2-05] AdminPaymentProofLightbox.vue memakai pointer-events-auto dan tombol tutup h-11 w-11', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/components/admin/orders/AdminPaymentProofLightbox.vue'),
      'utf8',
    );

    expect(source).toContain('pointer-events-auto');
    expect(source).toContain('h-11 w-11 rounded-full');
  });
});

describe('Fase A-4B: Hardening Sheet Pesanan Admin', () => {
  it('[RED-A4B-01] AdminOrderCancelSheet.vue memakai #footer sticky dan max-h-[90dvh]', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/components/admin/orders/AdminOrderCancelSheet.vue'),
      'utf8',
    );

    expect(source).toContain('<template #footer>');
    expect(source).toContain('max-h-[90dvh]');
    expect(source).not.toContain('max-h-[88vh]');
  });

  it('[RED-A4B-02] AdminOrderPaymentVerifySheet.vue memakai max-h-[90dvh], hit area x, quick chips 1 baris, dan tolak disabled saat confirmLoading', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/components/admin/orders/AdminOrderPaymentVerifySheet.vue'),
      'utf8',
    );

    expect(source).toContain('max-h-[90dvh]');
    expect(source).not.toContain('max-h-[88vh]');
    expect(source).toContain('after:-inset-1.5');
    expect(source).toContain('overflow-x-auto');
    expect(source).toContain('whitespace-nowrap');
    expect(source).not.toContain('flex-wrap gap-1.5');
    expect(source).toMatch(/:disabled="confirmLoading"[\s\S]*?@click="handleRejectClick"/);
  });

  it('[RED-A4B-03] AdminOrderGoSendSheet.vue bebas ord-demo- dan mengecek navigator.clipboard?.writeText', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/components/admin/orders/AdminOrderGoSendSheet.vue'),
      'utf8',
    );

    expect(source).not.toContain('ord-demo-');
    expect(source).toContain('!navigator.clipboard?.writeText');
  });
});
