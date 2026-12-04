import { createApp, nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockRequest = vi.fn();
const mockFetchAdminShippingMethods = vi.fn();
const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useRoute: () => ({
    path: '/antar/tok-123',
    name: 'delivery-pass',
    query: {},
    params: { token: 'tok-123' },
  }),
  RouterLink: {
    props: ['to'],
    template: '<a><slot /></a>',
  },
}));

vi.mock('vue-draggable-plus', () => ({
  VueDraggable: {
    props: ['modelValue'],
    template: '<div><slot /></div>',
  },
}));

vi.mock('@/components/BottomSheet.vue', () => ({
  default: {
    props: ['open', 'title'],
    template: '<div v-if="open"><slot /><slot name="footer" /></div>',
  },
}));

vi.mock('@/components/admin/account/ShippingMethodFormSheet.vue', () => ({
  default: {
    props: ['open', 'editingItem'],
    template: '<div />',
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

vi.mock('@/stores/toast', () => ({
  useToastStore: () => ({
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
    copied: vi.fn(),
  }),
}));

vi.mock('@/utils/shippingPaymentApi', () => ({
  fetchAdminShippingMethods: (...args: unknown[]) => mockFetchAdminShippingMethods(...args),
  updateAdminShippingMethod: vi.fn(),
  deleteAdminShippingMethod: vi.fn(),
  reorderAdminShippingMethods: vi.fn(),
}));

import { ApiError } from '@/api/client';
import DeliveryPassView from '@/views/DeliveryPassView.vue';
import AdminShippingSettingsView from '@/views/AdminShippingSettingsView.vue';
import { subscribeAdminOrderStream, stopAdminOrderStream } from '@/composables/useAdminOrderStream';

async function flushUi() {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

describe('Batch 5A: DeliveryPassView, useAdminOrderStream, & AdminShippingSettingsView', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.clearAllMocks();
    stopAdminOrderStream();
    container = document.createElement('div');
    document.body.appendChild(container);
    mockFetchAdminShippingMethods.mockResolvedValue([]);
  });

  afterEach(() => {
    stopAdminOrderStream();
    vi.unstubAllGlobals();
    container.remove();
  });

  it('DeliveryPassView membedakan error jaringan (dengan tombol Coba Lagi) vs 410 Gone dan memakai max-w-full pada tombol nama', async () => {
    // 1. Error jaringan (500/network) -> tampilkan Gagal Memuat Pengantaran + Coba Lagi
    mockRequest.mockRejectedValueOnce(new Error('Network error'));
    const app1 = createApp(DeliveryPassView);
    app1.mount(container);
    await flushUi();

    const netText = container.textContent ?? '';
    expect(netText).toContain('Gagal Memuat Pengantaran');
    expect(netText).not.toContain('Tautan Tidak Berlaku');
    const retryBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      (b.textContent ?? '').includes('Coba Lagi'),
    );
    expect(retryBtn).toBeTruthy();

    // Klik Coba Lagi -> berhasil memuat data aktif -> cek max-w-full pada tombol nama
    mockRequest.mockResolvedValueOnce({
      orderNumber: 'ORD-001',
      status: 'delivering',
      paymentStatus: 'paid',
      isPaid: true,
      customerName: 'Budi Santoso Panjang Sekali Namanya',
      customerPhone: '081234567890',
      deliveryAddress: 'Jl. Merdeka No. 1',
      deliveryArea: 'Soreang',
      deliveryLat: null,
      deliveryLng: null,
      notes: '',
      items: [],
      totalAmount: 25000,
    });
    retryBtn?.click();
    await flushUi();

    expect(mockRequest).toHaveBeenCalledTimes(2);
    const nameCopyBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      (b.textContent ?? '').includes('Budi Santoso'),
    );
    expect(nameCopyBtn?.className).toContain('max-w-full');
    app1.unmount();

    // 2. 410 Gone -> tetap Tautan Tidak Berlaku tanpa tombol Coba Lagi
    container.innerHTML = '';
    mockRequest.mockRejectedValueOnce(new ApiError('Tautan sudah kedaluwarsa.', 410));
    const app2 = createApp(DeliveryPassView);
    app2.mount(container);
    await flushUi();

    const goneText = container.textContent ?? '';
    expect(goneText).toContain('Tautan Tidak Berlaku');
    expect(goneText).not.toContain('Coba Lagi');
    app2.unmount();
  });

  it('useAdminOrderStream memicu resync otomatis saat onopen setelah pernah onerror', () => {
    let latestEs: {
      onopen: (() => void) | null;
      onerror: (() => void) | null;
      addEventListener: ReturnType<typeof vi.fn>;
      close: ReturnType<typeof vi.fn>;
    } | null = null;

    class MockEventSource {
      onopen: (() => void) | null = null;
      onerror: (() => void) | null = null;
      addEventListener = vi.fn();
      close = vi.fn();
      constructor() {
        // eslint-disable-next-line @typescript-eslint/no-this-alias
        latestEs = this;
      }
    }

    vi.stubGlobal('EventSource', MockEventSource);
    const listener = vi.fn();
    const unsub = subscribeAdminOrderStream(listener);

    // Koneksi awal terbuka -> belum pernah error -> tidak memicu resync ganda
    latestEs?.onopen?.();
    expect(listener).not.toHaveBeenCalled();

    // Terjadi error lalu reconnect onopen -> harus memicu resync listener
    latestEs?.onerror?.();
    latestEs?.onopen?.();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ orderNumber: '' });

    unsub();
  });

  it('AdminShippingSettingsView menampilkan panel error + Muat Ulang saat fetch gagal', async () => {
    mockFetchAdminShippingMethods.mockRejectedValueOnce(new Error('Server timeout'));
    const app = createApp(AdminShippingSettingsView);
    app.mount(container);
    await flushUi();

    const text = container.textContent ?? '';
    expect(text).toContain('Muat Ulang');
    expect(text).not.toContain('Belum Ada Layanan Pengiriman');

    app.unmount();
  });
});
