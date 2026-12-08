/* Lets MattisMat start without the server: the three app files are kept on the device and used when the network fails.
   Network first, so a normal visit always gets the newest version. Data (/api/) is never touched here. */
const CACHE = 'mattismat-shell';
const FILES = ['index.html', 'style.css', 'app.js'];
const here = f => new URL(f, self.registration.scope).href;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(FILES.map(async f => {
      const res = await fetch(new Request(here(f), {cache: 'no-store'}));
      if (!res.ok) throw new Error(f);
      await cache.put(here(f), res);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

function keyFor(url) {
  const u = new URL(url);
  if (u.origin !== location.origin) return null;
  const rel = u.href.slice(here('').length);
  if (u.href === here('') || rel === 'index.html') return here('index.html');
  if (rel === 'style.css' || rel === 'app.js') return here(rel);
  return null;
}

async function shell(key) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(key);
  try {
    const fresh = fetch(new Request(key, {cache: 'no-store'}));
    // with a kept copy, give up on a slow network after 4 seconds
    const res = await (kept ? Promise.race([fresh, new Promise((_, no) => setTimeout(no, 4000))]) : fresh);
    if (res.ok) { cache.put(key, res.clone()); return res }
    return kept || res;
  } catch (err) {
    if (kept) return kept;
    throw err;
  }
}

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const key = keyFor(e.request.url);
  if (key) e.respondWith(shell(key));
});
