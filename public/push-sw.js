/* Lembretes de vencimento: recebe o aviso do servidor e abre o app ao tocar.
   Carregado pelo service worker gerado pelo vite-plugin-pwa (importScripts). */

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  const base = self.registration.scope
  event.waitUntil(
    self.registration.showNotification(data.title || 'Julius', {
      body: data.body || '',
      icon: base + 'icons/icon-192.png',
      badge: base + 'icons/badge-96.png',
      tag: 'julius-lembretes',
      renotify: true,
      data: { url: data.url || base },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      for (const w of windows) {
        if (w.url.startsWith(self.registration.scope) && 'focus' in w) {
          w.navigate(url).catch(() => {})
          return w.focus()
        }
      }
      return self.clients.openWindow(url)
    }),
  )
})
