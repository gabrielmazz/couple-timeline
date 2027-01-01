/* global self, caches */
const prefix = 'couple-public-shell:'
const scope = self.registration.scope
const cacheName = prefix + scope + ':v1'
const offline = new URL('offline.html', scope).href
const publicFiles = [offline, ...['pwa-192.png', 'pwa-512.png', 'pwa-maskable.png'].map(path => new URL(path, scope).href)]

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(publicFiles)))
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key =>
    key.startsWith(prefix + scope + ':') && key !== cacheName).map(key => caches.delete(key)))))
})
self.addEventListener('fetch', event => {
  // Never cache responses containing user records, images, signed URLs or API data.
  const request = event.request
  if (request.mode !== 'navigate' || request.method !== 'GET' || !request.url.startsWith(scope)) return
  event.respondWith(fetch(request).catch(() => caches.open(cacheName).then(cache => cache.match(offline))))
})
