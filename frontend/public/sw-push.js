/* Sangray Kopi & Culture — Service Worker Web Push (ADR-014 VAPID Mandiri) */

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

  const options = {
    body: data.body,
    tag: data.tag || 'sangray-notification',
    data: {
      url: typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/notifikasi',
    },
    ...(data.image ? { image: data.image } : {}),
  };

  event.waitUntil(self.registration.showNotification(data.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : '/notifikasi';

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
