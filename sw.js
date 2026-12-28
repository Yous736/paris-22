/* Hors connexion : l'appli et les lieux sont gardés sur le téléphone. Pages et code : réseau d'abord, copie sinon.
   Les services externes passent sans être touchés (jamais de clé ni de réponse d'API ici) ; seules les tuiles et photos sont gardées, en nombre limité. */
const V = 'paris-r2', IMG = 'paris-img', MAP = 'paris-map';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'css/tokens.css', 'css/app.css', 'fonts/jost.woff2', 'fonts/geist.woff2', 'vendor/maplibre-gl.css', 'vendor/maplibre-gl.mjs', 'vendor/maplibre-gl-worker.mjs', 'vendor/morphdom.js',
  ...['main', 'core', 'dock', 'ui', 'util', 'hours', 'icons', 'plan', 'store', 'seed', 'data', 'services', 'compose', 'share', 'claude', 'map', 'views-main', 'views-outing', 'views-more'].map(n => `app/${n}.js`), ...['core', 'food', 'shop', 'quartiers', 'parkings', 'photos'].map(n => `data/${n}.json`), 'img/hero.jpg', 'img/champs.jpg'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => ![V, IMG, MAP].includes(x)).map(x => caches.delete(x)))).then(() => self.clients.claim())));
const keep = async (name, r, res, max) => { const c = await caches.open(name); await c.put(r, res); if (max && Math.random() < .08) { const k = await c.keys(); for (const x of k.slice(0, Math.max(0, k.length - max))) await c.delete(x); } };
const cached = (e, name, max) => caches.match(e.request).then(h => h || fetch(e.request).then(x => { if (x.ok || x.type === 'opaque') e.waitUntil(keep(name, e.request, x.clone(), max).catch(() => {})); return x; }));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET') return;
  if (u.origin === location.origin) {
    if (/\.(woff2|jpg|webp|png)$/.test(u.pathname) || /\/(vendor|data)\//.test(u.pathname)) return e.respondWith(cached(e, /\.(jpg|webp)$/.test(u.pathname) ? IMG : V, 160));
    return e.respondWith((async () => { const c = await caches.open(V), hit = await c.match(r, { ignoreSearch: r.mode === 'navigate' }); const net = fetch(r).then(x => { if (x.ok) e.waitUntil(c.put(r, x.clone())); return x; });
      /* Réseau lent dans le métro : au bout de 2,5 s on sert la copie. */
      if (!hit) return net.catch(() => r.mode === 'navigate' ? c.match('index.html') : Response.error()); return Promise.race([net.catch(() => hit), new Promise(ok => setTimeout(() => ok(hit), 2500))]); })());
  }
  if (u.host === 'tiles.openfreemap.org') return e.respondWith(cached(e, MAP, 900));
  if (r.destination === 'image' && /wikimedia\.org|vercel-storage\.com/.test(u.host)) return e.respondWith(cached(e, IMG, 160));
});
