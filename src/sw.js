// Popis i oznaku verzije upisuje build. Ovdje su samo datoteke aplikacije; repertoar je u localStorageu i ne dira se.
const cacheName = 'linija-__VERSION__'
const files = __FILES__

self.addEventListener('install', (event) => {
  // Bez skipWaiting: otvorena stranica zadržava svoje datoteke dok se ne zatvori.
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(files.map((file) => new Request(file, { cache: 'reload' })))))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((names) => Promise.all(names.filter((n) => n.startsWith('linija-') && n !== cacheName).map((n) => caches.delete(n)))).then(() => self.clients.claim()))
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  // Stranica uvijek prvo pita mrežu, pa nova verzija stiže odmah; predmemorija služi samo bez interneta.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await (await caches.open(cacheName)).match('./')) ?? Response.error()))
    return
  }
  event.respondWith(caches.open(cacheName).then(async (cache) => {
    const hit = await cache.match(request)
    if (hit) return hit
    const response = await fetch(request)
    // Rezultati otvaranja spremaju se tek kad zatrebaju, pa ista pozicija radi i bez interneta.
    if (response.ok && new URL(request.url).pathname.includes('/stats/')) await cache.put(request, response.clone())
    return response
  }))
})
