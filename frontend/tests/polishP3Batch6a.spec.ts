import { createApp, nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockPush = vi.fn();
const mockBack = vi.fn();
const mockRequest = vi.fn();
const mockInspectWebPushStatus = vi.fn();
const mockSyncGuestNotifications = vi.fn();

let mockNotificationLoadError: string | null = null;

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack, replace: vi.fn() }),
  useRoute: () => ({
    path: '/pembayaran/ORD-1',
    name: 'payment',
    query: { token: 'tok-1' },
    params: { id: 'ORD-1' },
  }),
  RouterLink: {
    props: ['to'],
    template: '<a><slot /></a>',
  },
}));

vi.mock('vaul-vue', () => ({
  DrawerRoot: {
    props: ['open'],
    template: '<div v-if="open" data-testid="mock-drawer"><slot /></div>',
  },
  DrawerPortal: { template: '<div><slot /></div>' },
  DrawerOverlay: { template: '<div />' },
  DrawerContent: { template: '<div><slot /></div>' },
  DrawerTitle: { template: '<h2><slot /></h2>' },
  DrawerDescription: { template: '<p><slot /></p>' },
}));

vi.mock('@/components/AppHeader.vue', () => ({ default: { template: '<header />' } }));
vi.mock('@/components/AddressMapSheet.vue', () => ({ default: { template: '<div />' } }));
vi.mock('@/components/BottomSheet.vue', () => ({
  default: {
    props: ['open'],
    template: '<div v-if="open"><slot /><slot name="footer" /></div>',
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
    success: vi.fn(),
    error: vi.fn(),
    copied: vi.fn(),
    info: vi.fn(),
  }),
}));

vi.mock('@/stores/notifications', async () => {
  const { ref } = await import('vue');
  return {
    useNotificationStore: () => ({
      promoItems: [],
      infoItems: [],
      unreadCount: 0,
      unreadPromoCount: 0,
      unreadInfoCount: 0,
      isLoading: false,
      get loadError() {
        return mockNotificationLoadError;
      },
      syncGuestNotifications: (...args: unknown[]) => mockSyncGuestNotifications(...args),
      markAllAsRead: vi.fn(),
      markAsRead: vi.fn(),
      lastSyncAt: ref(null),
    }),
  };
});

vi.mock('@/utils/webPush', () => ({
  inspectWebPushStatus: (...args: unknown[]) => mockInspectWebPushStatus(...args),
  enableWebPush: vi.fn(),
  disableWebPush: vi.fn(),
}));

import PaymentView from '@/views/PaymentView.vue';
import NotificationsView from '@/views/NotificationsView.vue';
import AccountView from '@/views/AccountView.vue';

async function flushUi() {
  for (let i = 0; i < 4; i += 1) {
    await Promise.resolve();
    await nextTick();
  }
}

describe('Batch 6A: Polish P3 (PaymentView, NotificationsView, & AccountView)', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    container = document.createElement('div');
    document.body.appendChild(container);
    mockNotificationLoadError = null;
    mockInspectWebPushStatus.mockResolvedValue({ status: 'server_error' });
    mockRequest.mockResolvedValue({
      orderNumber: 'ORD-1',
      status: 'awaiting_payment',
      paymentStatus: 'unpaid',
      paymentMethod: 'gopay_qris',
      totalAmount: 35000,
      items: [],
      createdAt: '2026-12-05T01:00:00.000Z',
    });
  });

  afterEach(() => {
    window.history.replaceState({}, '');
    container.remove();
  });

  it('PaymentView mengizinkan select-text pada nomor pesanan dan menghormati history.state.back ke /pesanan', async () => {
    window.history.replaceState({ back: '/pesanan' }, '');
    const app = createApp(PaymentView);
    app.mount(container);
    await flushUi();

    const root = container.firstElementChild as HTMLElement | null;
    expect(root?.className ?? '').not.toContain('select-none');

    const orderBadge = Array.from(container.querySelectorAll('span')).find((s) =>
      (s.textContent ?? '').includes('#ORD-1'),
    );
    expect(orderBadge?.className ?? '').toContain('select-text');

    const backBtn = container.querySelector('button[aria-label="Kembali ke beranda"]') as HTMLButtonElement | null;
    expect(backBtn).not.toBeNull();
    backBtn?.click();
    await flushUi();

    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockPush).not.toHaveBeenCalledWith('/');

    app.unmount();
  });

  it('NotificationsView memakai pb-28, menampilkan status server_error push, & tombol retry >= 44px', async () => {
    mockNotificationLoadError = 'Gagal terhubung ke server';
    const app = createApp(NotificationsView);
    app.mount(container);
    await flushUi();

    const root = container.firstElementChild as HTMLElement | null;
    expect(root?.className ?? '').toContain('pb-28');

    const text = container.textContent ?? '';
    expect(text).toMatch(/gangguan/i);

    const retryBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      (b.textContent ?? '').includes('Coba Lagi'),
    );
    expect(retryBtn?.className ?? '').toContain('min-h-[44px]');

    app.unmount();
  });

  it('AccountView bebas badge V2, bebas select-none, copy patokan alamat, & tombol close drawer >= 44px', async () => {
    const app = createApp(AccountView);
    app.mount(container);
    await flushUi();

    const root = container.firstElementChild as HTMLElement | null;
    expect(root?.className ?? '').not.toContain('select-none');

    const badges = Array.from(container.querySelectorAll('span')).filter(
      (s) => s.textContent?.trim() === 'V2',
    );
    expect(badges.length).toBe(0);

    // Buka drawer privasi
    const privacyBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      (b.textContent ?? '').includes('Privasi'),
    );
    expect(privacyBtn).toBeTruthy();
    privacyBtn?.click();
    await flushUi();

    const text = container.textContent ?? '';
    expect(text).toContain('patokan alamat untuk kurir');
    expect(text).not.toContain('catatan pesanan default');

    const closeBtn = container.querySelector('button[aria-label="Tutup"]');
    expect(closeBtn?.className ?? '').toContain('h-11');
    expect(closeBtn?.className ?? '').toContain('w-11');

    app.unmount();
  });
});
