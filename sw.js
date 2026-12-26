/* Newest files when online, saved copy when offline. Change V only when a file in vendor/ or fonts/ changes. */
const V = 'income-app-1';
const F = ['./', 'local.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'fonts/inter.woff2', 'fonts/outfit.woff2', 'vendor/xlsx.mini.min.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('income-app-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  const nav = r.mode === 'navigate', id = nav ? './' : r;
  e.respondWith((async () => {
    const c = await caches.open(V), old = await c.match(id, { ignoreSearch: true });
    if (old && /\/(vendor|fonts)\//.test(u.pathname)) return old;
    const net = fetch(r, { cache: 'no-cache' }).then(async x => { if (x.ok) await c.put(id, x.clone()); return x; });
    net.catch(() => {});
    if (!old) return net;
    return Promise.race([net.then(x => x.ok ? x : old).catch(() => old), new Promise(z => setTimeout(z, 3000, old))]);
  })());
});
