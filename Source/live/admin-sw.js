// The helper behind the installed admin app: it shows order alerts while the panel is closed, and a
// plain page when there is no connection. It keeps three public files and nothing else. Orders,
// customers and everything under /api/ always come from the server and are never stored here.
const KEEP = 'admin-__BUILD__';
// 'admin-offline', not 'admin-offline.html': Cloudflare redirects the longer address, and a browser
// refuses to open a page kept from a redirect.
const FILES = ['/admin-offline', '/live-panel.css', '__ICONS__admin-192.png'];
const START = '__START__';

self.addEventListener('install', (event) => event.waitUntil(caches.open(KEEP).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('admin-') && name !== KEEP) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === 'navigate') event.respondWith(fetch(request).catch(() => caches.match('/admin-offline')));
  else if (FILES.includes(new URL(request.url).pathname)) event.respondWith(fetch(request).catch(async () => (await caches.match(request, { ignoreSearch: true })) || Response.error()));
});

const panels = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => all.filter((c) => c.url.startsWith(self.registration.scope)));
self.addEventListener('push', (event) => event.waitUntil((async () => {
  let d = {}; try { d = event.data.json(); } catch { /* an alert is shown all the same */ }
  if (Number.isInteger(d.fresh) && 'setAppBadge' in self.navigator) self.navigator.setAppBadge(d.fresh).catch(() => {});
  for (const panel of await panels()) panel.postMessage({ kind: 'fresh' });
  await self.registration.showNotification(d.title || '__AR__', { body: d.body || '', tag: d.tag || 'order', renotify: true, dir: 'auto', icon: '__ICONS__admin-192.png', badge: '__ICONS__admin-badge.png', data: { no: d.no || '' } });
})()));
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const no = event.notification.data?.no || '';
  event.waitUntil((async () => {
    const [panel] = await panels();
    if (!panel) { await self.clients.openWindow(`${START}__ORDERS__${no ? `/${no}` : ''}`); return; }
    await panel.focus().catch(() => {});
    panel.postMessage({ kind: 'open', no });
  })());
});
// The browser gave this device a new address. Without a valid sign-in the panel repairs it the next
// time it is opened.
self.addEventListener('pushsubscriptionchange', (event) => event.waitUntil((async () => {
  const fresh = event.newSubscription || (event.oldSubscription ? await self.registration.pushManager.subscribe(event.oldSubscription.options) : null);
  if (!fresh) return;
  const { endpoint, keys } = fresh.toJSON();
  await fetch('/api/admin/push', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint, ...keys }) });
})().catch(() => {})));
