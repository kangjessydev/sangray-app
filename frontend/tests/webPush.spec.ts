import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableWebPush, inspectWebPushStatus } from '../src/utils/webPush';
import * as notificationsApi from '../src/utils/notificationsApi';

vi.mock('../src/utils/notificationsApi', () => ({
  fetchVapidPublicKey: vi.fn(),
  subscribeGuestPushApi: vi.fn(),
  subscribeStaffPushApi: vi.fn(),
  unsubscribeGuestPushApi: vi.fn(),
  unsubscribeStaffPushApi: vi.fn(),
}));

describe('webPush status error handling [INS-3C-04]', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      PushManager: function PushManager() {},
      Notification: { permission: 'default', requestPermission: vi.fn() },
      matchMedia: vi.fn().mockReturnValue({ matches: false }),
    });
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (Linux; Android 14)',
      serviceWorker: {
        getRegistration: vi.fn().mockResolvedValue(undefined),
        register: vi.fn(),
      },
    });
    vi.stubGlobal('Notification', {
      permission: 'default',
      requestPermission: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('inspectWebPushStatus mengembalikan server_error saat fetchVapidPublicKey reject', async () => {
    vi.mocked(notificationsApi.fetchVapidPublicKey).mockRejectedValueOnce(new Error('Network error'));

    const res = await inspectWebPushStatus();

    expect(res).toEqual({ status: 'server_error', vapidPublicKey: null });
  });

  it('inspectWebPushStatus mengembalikan server_disabled saat server memang menonaktifkan VAPID', async () => {
    vi.mocked(notificationsApi.fetchVapidPublicKey).mockResolvedValueOnce({
      enabled: false,
      publicKey: null,
    });

    const res = await inspectWebPushStatus();

    expect(res).toEqual({ status: 'server_disabled', vapidPublicKey: null });
  });

  it('enableWebPush mengembalikan ok: false dan status server_error saat fetchVapidPublicKey reject', async () => {
    vi.mocked(notificationsApi.fetchVapidPublicKey).mockRejectedValueOnce(new Error('503 Service Unavailable'));

    const res = await enableWebPush({ mode: 'staff' });

    expect(res.ok).toBe(false);
    expect(res.status).toBe('server_error');
  });
});
