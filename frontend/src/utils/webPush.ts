import {
  fetchVapidPublicKey,
  subscribeGuestPushApi,
  subscribeStaffPushApi,
  unsubscribeGuestPushApi,
  unsubscribeStaffPushApi,
} from './notificationsApi';

export type WebPushStatus =
  | 'unsupported'
  | 'ios_needs_install'
  | 'server_disabled'
  | 'server_error'
  | 'denied'
  | 'unsubscribed'
  | 'subscribed';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isIosSafariWithoutPwaInstall(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isIos && !isStandalone;
}

export function isBrowserPushSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

async function getPushRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/sw-push.js');
  if (existing) return existing;
  return navigator.serviceWorker.register('/sw-push.js', { scope: '/' });
}

export async function inspectWebPushStatus(): Promise<{
  status: WebPushStatus;
  vapidPublicKey: string | null;
}> {
  if (isIosSafariWithoutPwaInstall()) {
    return { status: 'ios_needs_install', vapidPublicKey: null };
  }
  if (!isBrowserPushSupported()) {
    return { status: 'unsupported', vapidPublicKey: null };
  }
  if (Notification.permission === 'denied') {
    return { status: 'denied', vapidPublicKey: null };
  }

  let vapid = { enabled: false, publicKey: null as string | null };
  try {
    vapid = await fetchVapidPublicKey();
  } catch {
    return { status: 'server_error', vapidPublicKey: null };
  }

  if (!vapid.enabled || !vapid.publicKey) {
    return { status: 'server_disabled', vapidPublicKey: null };
  }

  try {
    const reg = await navigator.serviceWorker.getRegistration('/sw-push.js');
    const existingSub = reg ? await reg.pushManager.getSubscription() : null;
    if (existingSub && Notification.permission === 'granted') {
      return { status: 'subscribed', vapidPublicKey: vapid.publicKey };
    }
  } catch {
    // Abaikan jika registrasi SW belum siap
  }

  return { status: 'unsubscribed', vapidPublicKey: vapid.publicKey };
}

export async function enableWebPush(params: {
  mode: 'guest' | 'staff';
  guestDeviceId?: string;
}): Promise<{ ok: boolean; status: WebPushStatus; message: string }> {
  if (isIosSafariWithoutPwaInstall()) {
    return {
      ok: false,
      status: 'ios_needs_install',
      message: 'Di iPhone/iPad, tambahkan aplikasi ke Home Screen terlebih dahulu untuk mengaktifkan notifikasi.',
    };
  }
  if (!isBrowserPushSupported()) {
    return {
      ok: false,
      status: 'unsupported',
      message: 'Browser ini belum mendukung Web Push Notification.',
    };
  }

  let vapid: { enabled: boolean; publicKey: string | null };
  try {
    vapid = await fetchVapidPublicKey();
  } catch {
    return {
      ok: false,
      status: 'server_error',
      message: 'Gagal terhubung ke server notifikasi. Coba lagi beberapa saat.',
    };
  }
  if (!vapid.enabled || !vapid.publicKey) {
    return {
      ok: false,
      status: 'server_disabled',
      message: 'Layanan Web Push belum dikonfigurasi oleh admin server.',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      status: permission === 'denied' ? 'denied' : 'unsubscribed',
      message:
        permission === 'denied'
          ? 'Izin notifikasi diblokir di browser. Aktifkan lewat pengaturan situs browser Anda.'
          : 'Permintaan izin notifikasi dibatalkan.',
    };
  }

  const reg = await getPushRegistration();
  await navigator.serviceWorker.ready;

  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) {
    try {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapid.publicKey),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
      const name = err instanceof Error ? err.name : '';
      if (
        msg.includes('push service not available') ||
        msg.includes('push service error') ||
        name === 'AbortError'
      ) {
        return {
          ok: false,
          status: 'unsupported',
          message:
            'Layanan push tidak tersedia di browser ini. Gunakan Chrome/Firefox/Edge atau aktifkan Google Push Services di pengaturan Brave.',
        };
      }
      throw err;
    }
  }

  const json = subscription.toJSON();
  const p256dh = json.keys?.p256dh ?? '';
  const auth = json.keys?.auth ?? '';
  if (!subscription.endpoint || !p256dh || !auth) {
    throw new Error('Kunci langganan push dari browser tidak lengkap.');
  }

  const payload = {
    endpoint: subscription.endpoint,
    keys: { p256dh, auth },
    guestDeviceId: params.mode === 'guest' ? (params.guestDeviceId ?? null) : null,
    userAgent: navigator.userAgent?.slice(0, 480) ?? null,
  };

  if (params.mode === 'staff') {
    await subscribeStaffPushApi(payload);
  } else {
    await subscribeGuestPushApi(payload);
  }

  return {
    ok: true,
    status: 'subscribed',
    message: 'Notifikasi push berhasil diaktifkan di perangkat ini!',
  };
}

export async function disableWebPush(mode: 'guest' | 'staff'): Promise<void> {
  if (!isBrowserPushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration('/sw-push.js');
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (!sub) return;
  const endpoint = sub.endpoint;
  try {
    await sub.unsubscribe();
  } catch {
    // Tetap lanjut nonaktifkan di server
  }
  if (mode === 'staff') {
    await unsubscribeStaffPushApi(endpoint);
  } else {
    await unsubscribeGuestPushApi(endpoint);
  }
}
