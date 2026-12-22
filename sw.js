/* Service worker de Bodega.
   - La página (index.html) se pide siempre al servidor, saltándose el caché de GitHub: así el celular abre la última versión.
     Sin internet se usa la última copia guardada.
   - catalogo.js y codigos.js van con ?v=<huella> en index.html: se guardan una vez y se reutilizan hasta que cambie la huella
     (no se vuelven a bajar 5 MB cada vez que se abre la app).
   - Manifest e íconos: caché primero, se refrescan de fondo.
   - No toca ninguna petición externa (nube, mapas, pdf.js, Tesseract...). */
const CACHE = 'bodega-v2';
const FIJOS = ['manifest.json', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FIJOS.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const base = self.registration.scope;
  if (req.mode === 'navigate' || url.pathname.endsWith('/') || (url.pathname.endsWith('/index.html') && !url.searchParams.has('ver'))) {
    e.respondWith(
      fetch(base + 'index.html?_=' + Date.now(), { cache: 'no-store' })
        .then((res) => { if (res && res.ok) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(base + 'index.html', copia)); } return res; })
        .catch(() => caches.match(base + 'index.html'))
    );
    return;
  }
  if (/\/(catalogo|codigos)\.js$/.test(url.pathname) && url.searchParams.has('v')) {
    e.respondWith(caches.open(CACHE).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.ok) {
        c.put(req, res.clone());
        c.keys().then((ks) => ks.forEach((k) => { const u = new URL(k.url); if (u.pathname === url.pathname && u.search !== url.search) c.delete(k); }));
      }
      return res;
    }))));
    return;
  }
  if (FIJOS.some((u) => url.pathname.endsWith('/' + u))) {
    e.respondWith(caches.match(req).then((hit) => {
      const red = fetch(req).then((res) => { if (res && res.ok) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); } return res; }).catch(() => hit);
      return hit || red;
    }));
  }
});
