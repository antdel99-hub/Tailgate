// Keeps the app itself openable without signal. Map tiles and crew data are not stored here.
const C = 'tailgate-next-4', SHELL = ['/', '/icon.png', '/manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(C);
    // File names under _next/static change with every version, so a stored copy is never stale.
    if (u.pathname.startsWith('/_next/static/')) { const hit = await c.match(e.request); if (hit) return hit; }
    try { const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; }
    catch (x) { const hit = await c.match(e.request) || (e.request.mode === 'navigate' && await c.match('/')); if (hit) return hit; throw x; }
  })());
});
// Reminders sent each morning by app/api/push/route.js.
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch { m = { body: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(m.title || 'Tailgate', { body: m.body || '', icon: '/icon.png', badge: '/icon.png', tag: m.tag, data: { url: m.url || '/' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (all[0]) return all[0].focus();
    return self.clients.openWindow(e.notification.data?.url || '/');
  })());
});
