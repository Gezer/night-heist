// Offline play. The page itself comes from the network first, so a new version shows up as soon as there is a connection.
// The big script carries its version in the address and never changes, so a stored copy is used at once.
const VERSION = '1798079743529', CACHE = 'night-heist-' + VERSION, WAIT = 4000;
const FILES = ['./', 'index.html', 'game.js?v=' + VERSION, 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
// 'reload' goes past the browser's own cache, which may still hold files of the previous version. The script is new by name and already there.
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: f.startsWith('game.js') ? 'default' : 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('night-heist-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url), script = url.search.startsWith('?v=');
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Only this version's own set is stored, all at once by install, so what starts offline always fits together.
  const stored = () => caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: !script }));
  if (script) { e.respondWith(stored().then((r) => r || fetch(e.request))); return; }
  // A connection that hangs counts as none after a while.
  e.respondWith(new Promise((done, fail) => {
    const stop = new AbortController(), late = setTimeout(() => stored().then((r) => { if (r) { done(r); stop.abort(); } }), WAIT);
    fetch(e.request, { signal: stop.signal }).then((r) => { clearTimeout(late); if (r.ok) done(r); else stored().then((q) => done(q || r), () => done(r)); }, (x) => { clearTimeout(late); stored().then((r) => (r ? done(r) : fail(x)), fail); });
  }));
});
