// Shows the plant's notifications. It stores nothing and does not touch page loads.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let m = {};
  try {
    m = e.data.json();
  } catch {
    /* Phones require something to be shown, so fall through to plain words. */
  }
  e.waitUntil(
    self.registration.showNotification(m.title || 'Your plant says hello', {
      body: m.body || '',
      icon: m.icon || '/icon-192.png',
      badge: '/badge.png',
      tag: m.tag,
      renotify: !!m.tag,
      requireInteraction: !!m.urgent,
      vibrate: m.urgent ? [300, 150, 300, 150, 300] : undefined,
      data: { url: m.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const here = open.find((c) => new URL(c.url).pathname === url.pathname) ?? open[0];
      if (!here) return self.clients.openWindow(url.href);
      await here.focus();
      if (here.url !== url.href) await here.navigate(url.href).catch(() => self.clients.openWindow(url.href));
    })(),
  );
});
