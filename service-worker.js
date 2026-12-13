// service-worker.js

const APP_VERSION = "v1.1.3";
const PRECACHE = `precache-${APP_VERSION}`;
const RUNTIME = `runtime-${APP_VERSION}`;

// App shell: allt som behövs för att starta offline
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./create.html",
  "./pattern.html",
  "./help.html",
  "./offline.html",

  "./vendor/bootstrap/css/bootstrap.min.css",
  "./css/mystyle.css",

  "./js/db.js",
  "./js/utils.js",
  "./js/image.js",
  "./js/backup.js",
  "./js/index.js",
  "./js/create.js",
  "./js/pattern.js",
  "./js/pwa.js",

  "./manifest.webmanifest",

  "./resources/icon-192.png",
  "./resources/icon-512.png",
  "./resources/favicon.png"
];

// Install: cacha app shell
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(PRECACHE);
      await cache.addAll(PRECACHE_URLS);
    } catch (err) {
      await caches.delete(PRECACHE);
      console.error("Service worker kunde inte cacha appens grundfiler:", err);
      throw err;
    }
  })());
});

// Activate: rensa gamla caches + ta kontroll
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(k => k.startsWith("precache-") || k.startsWith("runtime-"))
        .filter(k => k !== PRECACHE && k !== RUNTIME)
        .map(k => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

// Aktivera en väntande version först efter användarens bekräftelse.
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

// Cache-hjälpfunktioner
async function cacheResponse(cache, req, response) {
  if (response && response.ok) {
    try {
      await cache.put(req, response.clone());
    } catch (err) {
      console.warn("Svar kunde inte sparas i cache:", req.url, err);
    }
  }
  return response;
}

// Cache-first: returnera cache om den finns, annars hämta från nätet
async function cacheFirst(req) {
  let cache;
  try {
    cache = await caches.open(RUNTIME);
    const cached = await cache.match(req);
    if (cached) return cached;
  } catch (err) {
    console.warn("Svar kunde inte läsas ur cache:", req.url, err);
  }

  const fresh = await fetch(req);
  return cache ? cacheResponse(cache, req, fresh) : fresh;
}

// Stale-while-revalidate: returnera cache om den finns, 
// annars hämta från nätet och uppdatera cache
async function staleWhileRevalidate(req, event) {
  const cachePromise = caches.open(RUNTIME);

  const cachedPromise = cachePromise
    .then((cache) => cache.match(req))
    .catch((err) => {
      console.warn("Svar kunde inte läsas ur cache:", req.url, err);
      return null;
    });

  const fetchPromise = fetch(req)
    .then(async (fresh) => {
      try {
        const cache = await cachePromise;
        return await cacheResponse(cache, req, fresh);
      } catch (err) {
        console.warn("Runtime-cache kunde inte öppnas:", err);
        return fresh;
      }
    })
    .catch(async () => (await cachedPromise) || null);

  event.waitUntil(fetchPromise.then(() => undefined));

  const cached = await cachedPromise;
  return cached || (await fetchPromise) || new Response("Offline", { status: 503 });
}

// Network-first: hämta från nätet, annars returnera cache
async function networkFirst(req) {
  try {
    const fresh = await fetch(req);
    try {
      const cache = await caches.open(RUNTIME);
      return await cacheResponse(cache, req, fresh);
    } catch (err) {
      console.warn("Navigationssvar kunde inte cachas:", req.url, err);
      return fresh;
    }
  } catch {
    try {
      const cache = await caches.open(RUNTIME);
      const cached = await cache.match(req);
      if (cached) return cached;
    } catch (err) {
      console.warn("Navigationssvar kunde inte läsas ur cache:", req.url, err);
    }
    return caches.match(new URL("./offline.html", self.registration.scope).href);
  }
}

// Fetch: hantera förfrågningar
self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Bara hantera same-origin
  if (url.origin !== self.location.origin) return;
  if (req.method !== "GET") return;

  // Navigationsförfrågningar: network-first (för att alltid få senaste versionen av appen)
  if (req.mode === "navigate") {
    event.respondWith(networkFirst(req));
    return;
  }

  // CSS/JS/Images/manifest: stale-while-revalidate
  if (
    req.destination === "script" ||
    req.destination === "style" ||
    req.destination === "image" ||
    url.pathname.endsWith(".webmanifest")
  ) {
    event.respondWith(staleWhileRevalidate(req, event));
    return;
  }

  // Fallback: cache-first
  event.respondWith(cacheFirst(req));
});

