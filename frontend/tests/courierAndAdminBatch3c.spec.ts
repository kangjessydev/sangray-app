import { createApp, nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockRequest = vi.fn();
const mockFetchOperationalSettingsFromApi = vi.fn();
const mockSubscribeOperationalSettingsUpdated = vi.fn();
const mockFetchAdminAnalyticsOverview = vi.fn();
const mockFetchAdminRatingSummaryFromApi = vi.fn();
const mockSubscribeAdminOrderStream = vi.fn();

let mockDeliveryOpsState = {
  isCafeCourierOnline: false,
  cafeCourierOfflineReason: 'Hujan deras',
  courierActiveSlots: ['instant', '11:00', '14:00'],
  courierMaxDistanceKm: 5,
};

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useRoute: () => ({ path: '/admin', name: 'admin', query: {}, params: {} }),
  RouterLink: {
    props: ['to'],
    template: '<a><slot /></a>',
  },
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
  useAuthStore: () => ({
    isAuthenticated: true,
    user: { fullName: 'Admin Sangray', name: 'Admin Sangray', role: 'owner' },
  }),
}));

vi.mock('@/stores/toast', () => ({
  useToastStore: () => ({
    success: vi.fn(),
    error: vi.fn(),
    copied: vi.fn(),
  }),
}));

vi.mock('@/composables/useAdminOrderStream', async () => {
  const { ref } = await import('vue');
  return {
    isAdminStreamConnected: ref(false),
    stopAdminOrderStream: vi.fn(),
    subscribeAdminOrderStream: (...args: unknown[]) => {
      mockSubscribeAdminOrderStream(...args);
      return () => {};
    },
  };
});

vi.mock('@/utils/operationalStorage', () => ({
  loadDeliveryOperations: () => ({ ...mockDeliveryOpsState }),
  loadNotificationSettings: () => ({ courierSoundEnabled: false }),
  playNotificationBeep: vi.fn(),
  fetchOperationalSettingsFromApi: (...args: unknown[]) =>
    mockFetchOperationalSettingsFromApi(...args),
  subscribeOperationalSettingsUpdated: (listener: () => void) => {
    mockSubscribeOperationalSettingsUpdated(listener);
    return () => {};
  },
}));

vi.mock('@/utils/analyticsApi', () => ({
  fetchAdminAnalyticsOverview: (...args: unknown[]) =>
    mockFetchAdminAnalyticsOverview(...args),
}));

vi.mock('@/utils/orderReviewStorage', () => ({
  BASELINE_RATING: 4.8,
  MIN_REAL_REVIEWS: 5,
  fetchAdminRatingSummaryFromApi: (...args: unknown[]) =>
    mockFetchAdminRatingSummaryFromApi(...args),
}));

import CourierView from '@/views/CourierView.vue';
import AdminView from '@/views/AdminView.vue';

async function flushUi() {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

describe('Batch 3C: CourierView & AdminView hardening', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.clearAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    mockDeliveryOpsState = {
      isCafeCourierOnline: false,
      cafeCourierOfflineReason: 'Hujan deras',
      courierActiveSlots: ['instant', '11:00', '14:00'],
      courierMaxDistanceKm: 5,
    };
    mockRequest.mockResolvedValue({ orders: [] });
    mockFetchOperationalSettingsFromApi.mockResolvedValue({
      ok: true,
      settings: null,
    });
    mockFetchAdminAnalyticsOverview.mockResolvedValue({
      kpi: {
        totalRevenue: 1500000,
        previousRevenue: 1000000,
        revenueGrowthPct: 50,
        totalOrders: 12,
        completedOrders: 10,
        pendingOrders: 2,
        avgOrderValue: 125000,
        activePromoCount: 1,
      },
      revenueSeries: [],
      paymentBreakdown: [],
      fulfillmentBreakdown: [],
      topProducts: [],
      recentOrders: [],
    });
    mockFetchAdminRatingSummaryFromApi.mockResolvedValue({
      displayRating: 4.8,
      realAverage: 0,
      realReviewCount: 0,
      minRealReviews: 5,
      baselineRating: 4.8,
      isUsingRealOnly: false,
    });
  });

  afterEach(() => {
    container.remove();
  });

  it('CourierView memanggil fetchOperationalSettingsFromApi saat mount, menampilkan alasan offline reaktif, dan menghapus Tagih COD serta Instan + Slot', async () => {
    const app = createApp(CourierView);
    app.mount(container);
    await flushUi();

    expect(mockFetchOperationalSettingsFromApi).toHaveBeenCalled();
    expect(mockSubscribeOperationalSettingsUpdated).toHaveBeenCalled();

    const text = container.textContent ?? '';
    expect(text).toContain('Hujan deras');
    expect(text).not.toContain('Tagih COD');
    expect(text).not.toContain('Instan +');
    expect(text).toContain('Kurir Internal • Maks. 5 km');

    // Simulasikan update operasional dari event broadcast
    mockDeliveryOpsState.cafeCourierOfflineReason = 'Kurir istirahat';
    const listener = mockSubscribeOperationalSettingsUpdated.mock.calls[0]?.[0] as (() => void) | undefined;
    expect(listener).toBeTypeOf('function');
    listener?.();
    await flushUi();
    expect(container.textContent ?? '').toContain('Kurir istirahat');

    app.unmount();
  });

  it('AdminView tidak menampilkan baseline dummy 4.8 saat realReviewCount === 0 dan mendukung toggle privasi omzet GoBiz-style', async () => {
    const app = createApp(AdminView);
    app.mount(container);
    await flushUi();

    const initialText = container.textContent ?? '';
    // 1. Rating 0 ulasan tidak boleh tampil 4.8
    expect(initialText).toContain('Belum ada ulasan');
    expect(initialText).not.toContain('4.8');

    // 2. Toggle privasi omzet GoBiz-style
    expect(initialText).toContain('1.500.000');
    expect(initialText).toContain('1.000.000');
    const toggleBtn = container.querySelector('button[aria-label*="omzet"]') as HTMLButtonElement | null;
    expect(toggleBtn).not.toBeNull();

    toggleBtn?.click();
    await flushUi();
    const hiddenText = container.textContent ?? '';
    expect(hiddenText).toContain('Rp •••••••');
    expect(hiddenText).not.toContain('1.500.000');
    expect(hiddenText).not.toContain('1.000.000');

    toggleBtn?.click();
    await flushUi();
    expect(container.textContent ?? '').toContain('1.500.000');

    app.unmount();
  });
});
