/* Sangray Kopi & Culture — Service Worker Web Push (ADR-014 VAPID Mandiri) */

function sanitizePushUrl(raw) {
  if (typeof raw !== 'string') return '/notifikasi';
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\u0000-\u001f\u007f]/.test(trimmed)
  ) {
    return '/notifikasi';
  }
  return trimmed;
}

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let data = {
    title: 'Sangray Kopi & Culture',
    body: 'Ada pembaruan terbaru untuk Anda.',
    url: '/notifikasi',
    image: undefined,
    tag: 'sangray-notification',
  };

  try {
    const parsed = event.data.json();
    if (parsed && typeof parsed === 'object') {
      data = {
        ...data,
        ...parsed,
      };
    }
  } catch {
    const text = event.data.text();
    if (text) data.body = text;
  }

  const isStaffOrderAlert = typeof data.tag === 'string' && data.tag.startsWith('order-');
  const resolvedUrl = sanitizePushUrl(data.url);
  const resolvedTag = isStaffOrderAlert
    ? 'sangray-admin-order'
    : data.tag || 'sangray-notification';

  const options = {
    body: data.body,
    tag: resolvedTag,
    data: {
      url: resolvedUrl,
    },
    ...(isStaffOrderAlert
      ? {
          requireInteraction: true,
          renotify: true,
          vibrate: [400, 150, 400, 150, 600],
        }
      : {}),
    ...(data.image ? { image: data.image } : {}),
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(data.title, options),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
        for (const client of clientList) {
          client.postMessage({
            type: 'SANGRAY_PUSH_RECEIVED',
            payload: {
              title: data.title,
              body: data.body,
              url: resolvedUrl,
              category: data.category || 'info',
              tag: resolvedTag,
            },
          });
        }
      }),
    ]),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = sanitizePushUrl(
    event.notification.data && event.notification.data.url,
  );

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          if ('navigate' in client) {
            client.navigate(targetUrl).catch(() => undefined);
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
