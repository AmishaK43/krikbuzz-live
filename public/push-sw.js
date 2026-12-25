self.addEventListener('push', event => {
  let payload = {};

  try {
    payload = event.data
      ? event.data.json()
      : {};
  } catch {
    payload = {};
  }

  event.waitUntil(
    self.registration.showNotification(
      payload.title || 'Wicket! - Krikbuzz Live',
      {
        body: payload.body ||
          'A wicket has fallen in the live match.',

        icon: '/pwa-192.png',

        badge: '/pwa-192.png',

        tag: payload.tag || 'krikbuzz-wicket',

        vibrate: [200, 100, 200],

        data: {
          url: '/'
        }
      }
    )
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true
      });

      for (const client of windows) {
        if (
          new URL(client.url).origin ===
          self.location.origin
        ) {
          await client.focus();
          return;
        }
      }

      await self.clients.openWindow('/');
    })()
  );
});