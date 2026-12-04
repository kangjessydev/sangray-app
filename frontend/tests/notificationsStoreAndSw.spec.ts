import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useNotificationStore } from '../src/stores/notifications';
import * as notificationsApi from '../src/utils/notificationsApi';

vi.mock('../src/utils/notificationsApi', () => ({
  fetchPublicNotifications: vi.fn(),
  fetchGuestOrderNotifications: vi.fn(),
}));

function createMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return store.size;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

function makeServerItem(
  overrides: Partial<notificationsApi.ServerNotificationItem> & { id: string },
): notificationsApi.ServerNotificationItem {
  return {
    audience: 'guest_broadcast',
    category: 'info',
    title: 'Judul Default',
    body: 'Isi Default',
    imageUrl: null,
    targetPath: null,
    isPinned: false,
    orderId: null,
    promotionId: null,
    bannerId: null,
    isRead: false,
    readAt: null,
    expiresAt: null,
    createdAt: '2026-12-02T10:00:00.000Z',
    updatedAt: '2026-12-02T10:00:00.000Z',
    ...overrides,
  };
}

describe('stores/notifications.ts — Guest Sync, Error Surface & Tab Unread Count', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('memunculkan loadError saat fetchPublicNotifications reject meskipun guestOrders kosong', async () => {
    vi.mocked(notificationsApi.fetchPublicNotifications).mockRejectedValueOnce(
      new Error('Server timeout 504'),
    );

    const store = useNotificationStore();
    await store.syncGuestNotifications(true);

    expect(store.loadError).toBe('Server timeout 504');
    expect(store.items).toEqual([]);
  });

  it('mengurutkan item pinned di atas, lalu createdAt terbaru, dan markAllAsRead hanya menandai kategori aktif', async () => {
    const memStorage = createMemoryStorage({
      sangray_v2_user_orders: JSON.stringify([
        { orderNumber: 'SG-001', accessToken: 'tok-1234567890abcdef' },
      ]),
    });
    vi.stubGlobal('localStorage', memStorage);
    if (typeof window !== 'undefined') {
      Object.defineProperty(window, 'localStorage', {
        value: memStorage,
        configurable: true,
      });
    }

    vi.mocked(notificationsApi.fetchPublicNotifications).mockResolvedValueOnce([
      makeServerItem({
        id: 'promo-old',
        category: 'promo',
        isPinned: false,
        createdAt: '2026-12-02T08:00:00.000Z',
      }),
      makeServerItem({
        id: 'promo-new',
        category: 'promo',
        isPinned: false,
        createdAt: '2026-12-02T11:00:00.000Z',
      }),
      makeServerItem({
        id: 'info-pinned',
        category: 'info',
        isPinned: true,
        createdAt: '2026-12-01T08:00:00.000Z',
      }),
    ]);

    const store = useNotificationStore();
    await store.syncGuestNotifications(true);

    expect(notificationsApi.fetchGuestOrderNotifications).not.toHaveBeenCalled();
    expect(store.items.map((i) => i.id)).toEqual([
      'info-pinned',
      'promo-new',
      'promo-old',
    ]);
    expect(store.promoUnreadCount).toBe(2);
    expect(store.infoUnreadCount).toBe(1);

    store.markAllAsRead('promo');
    expect(store.promoUnreadCount).toBe(0);
    expect(store.infoUnreadCount).toBe(1);
  });
});

describe('public/sw-push.js — Open Redirect Sanitization', () => {
  function loadSwSandbox() {
    const listeners = new Map<string, (event: unknown) => void>();
    const showNotification = vi.fn().mockResolvedValue(undefined);
    const openWindow = vi.fn().mockResolvedValue(undefined);
    const matchAll = vi.fn().mockResolvedValue([]);

    const selfMock = {
      location: { origin: 'https://sangray.id' },
      addEventListener: vi.fn((type: string, cb: (event: unknown) => void) => {
        listeners.set(type, cb);
      }),
      skipWaiting: vi.fn().mockResolvedValue(undefined),
      clients: {
        claim: vi.fn().mockResolvedValue(undefined),
        matchAll,
        openWindow,
      },
      registration: {
        showNotification,
      },
    };

    const swCode = readFileSync(
      resolve(process.cwd(), 'public/sw-push.js'),
      'utf8',
    );
    vm.runInNewContext(swCode, { self: selfMock, URL });

    return { listeners, showNotification, openWindow };
  }

  it('mensanitasi URL berbahaya pada event push menjadi /notifikasi dan mempertahankan path internal aman', async () => {
    const { listeners, showNotification } = loadSwSandbox();
    const onPush = listeners.get('push');
    expect(onPush).toBeTypeOf('function');

    const dangerousUrls = [
      'https://evil.example/phish',
      '//evil.example/phish',
      '/\\evil.example',
      'javascript:alert(1)',
    ];

    for (const badUrl of dangerousUrls) {
      let waitPromise: Promise<unknown> | undefined;
      onPush!({
        data: { json: () => ({ title: 'Test', body: 'Body', url: badUrl }) },
        waitUntil: (p: Promise<unknown>) => {
          waitPromise = p;
        },
      });
      await waitPromise;
      const lastCall = showNotification.mock.calls.at(-1);
      expect(lastCall?.[1]?.data?.url).toBe('/notifikasi');
    }

    let safePromise: Promise<unknown> | undefined;
    onPush!({
      data: { json: () => ({ title: 'Promo', body: 'Cek', url: '/promo/kopi' }) },
      waitUntil: (p: Promise<unknown>) => {
        safePromise = p;
      },
    });
    await safePromise;
    expect(showNotification.mock.calls.at(-1)?.[1]?.data?.url).toBe('/promo/kopi');
  });

  it('mensanitasi URL pada event notificationclick sebelum memanggil clients.openWindow', async () => {
    const { listeners, openWindow } = loadSwSandbox();
    const onClick = listeners.get('notificationclick');
    expect(onClick).toBeTypeOf('function');

    let badWait: Promise<unknown> | undefined;
    onClick!({
      notification: {
        close: vi.fn(),
        data: { url: '//evil.example/hijack' },
      },
      waitUntil: (p: Promise<unknown>) => {
        badWait = p;
      },
    });
    await badWait;
    expect(openWindow).toHaveBeenLastCalledWith('/notifikasi');

    let safeWait: Promise<unknown> | undefined;
    onClick!({
      notification: {
        close: vi.fn(),
        data: { url: '/track/SG-123' },
      },
      waitUntil: (p: Promise<unknown>) => {
        safeWait = p;
      },
    });
    await safeWait;
    expect(openWindow).toHaveBeenLastCalledWith('/track/SG-123');
  });
});
