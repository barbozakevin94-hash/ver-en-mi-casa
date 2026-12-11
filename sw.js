// Service worker de «Lo veo en mi casa».
// - Librerías, fuentes y fotos (/vendor/ e /img/, llevan la versión en la ruta): desde la caché, sin esperar a la red.
// - Objetos creados con fotos: la versión liviana y la miniatura se guardan y se abren al instante la próxima vez.
// - La página y la app: primero la red (siempre la última versión); si tarda más de 3 s o no hay conexión, lo guardado.
// - El resto de /api/ va siempre a la red: es el estado real.
const CACHE = 'lo-veo-v3';
const PRECARGA = [
  './', 'app.min.js',
  'vendor/three-0.183.2/three.core.min.js', 'vendor/three-0.183.2/three.module.min.js',
  'vendor/model-viewer-4.4.0/model-viewer-module.min.js',
  'vendor/fuentes-1/inter.woff2', 'vendor/fuentes-1/garamond-500.woff2', 'vendor/fuentes-1/garamond-600.woff2',
];

self.addEventListener('install', (e) => e.waitUntil(
  caches.open(CACHE).then((c) => c.addAll(PRECARGA)).catch(() => {}).then(() => self.skipWaiting())
));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));

async function guardar(req, r) {
  if (r.ok && r.type === 'basic') { const c = await caches.open(CACHE); await c.put(req, r.clone()); }
  return r;
}
async function cachePrimero(req) {
  const g = await caches.match(req);
  return g || guardar(req, await fetch(req));
}
async function objeto(req) {
  const g = await caches.match(req);
  if (g && (g.headers.get('x-liviano') === '1' || req.url.includes('/api/miniatura/'))) return g;
  try { return await guardar(req, await fetch(req)); } catch (e) { return g || Response.error(); }
}
async function redPrimero(req) {
  const red = fetch(req).then((r) => guardar(req, r));
  red.catch(() => {});
  const guardada = caches.match(req, { ignoreSearch: req.mode === 'navigate' });
  const plazo = new Promise((ok) => setTimeout(ok, 3000));
  try {
    const r = await Promise.race([red, plazo.then(() => guardada.then((g) => g || red))]);
    return r || (await red);
  } catch (e) {
    return (await guardada) || Response.error();
  }
}

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.includes('/api/')) {
    if (/\/api\/(modelo|miniatura)\//.test(u.pathname)) e.respondWith(objeto(e.request));
    return;
  }
  e.respondWith(/\/(vendor|img)\//.test(u.pathname) ? cachePrimero(e.request) : redPrimero(e.request));
});
