/**
 * sw.js — the app shell, offline.
 *
 * A reload with no connection has to show the app, not the browser's error
 * page. This worker keeps the shell: the HTML and the assets it loads.
 *
 * The rules are the ones the app's own data follows, and they are the reason
 * this file is short:
 *
 *  - **The HTML is network-first.** A new deployment has to reach the athlete
 *    on the next load, not the one after the cache expires.
 *  - **The assets are cache-first.** Their names carry a hash, so the file
 *    behind a name never changes.
 *  - **Only this origin.** The exercise media and the API belong to somebody
 *    else: the media is kept on the device by the app itself, and the API
 *    answers differently for every athlete.
 *
 * The catalog and the media are not here. The catalog is read from IndexedDB
 * and the media from the media cache, both of which the app owns, so this
 * worker only has to make the app *start*.
 *
 * The cache is versioned: a new deployment that changes this file leaves a
 * different name behind, and the old one is deleted when this worker takes
 * over.
 */

const CACHE = "cronos-shell-v5";
const MEDIA_CACHE = "cronos-media-v1";
const SHELL = [
  "/",
  "/inicio",
  "/instalar",
  "/index.html",
  "/manifest.json",
  "/logo.jpg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/fonts/inter-latin.woff2",
  "/fonts/jetbrains-mono-latin.woff2",
];

/**
 * The development server's modules are not assets.
 *
 * A dev module URL -- `/src/...`, `/@vite/client`, `/node_modules/.vite/deps/...`
 * -- is same-origin, so the cache-first rule below would store it and keep
 * serving it for as long as the cache lives. A stale module then fails with
 * "The requested module '...' does not provide an export named '...'", which
 * reads like a broken import and is not one: the export is in the file, the
 * browser is holding an older copy of it.
 *
 * So the worker stands aside for them. The dev server is the network.
 */
function isDevModule(url) {
  return (
    url.pathname.startsWith("/src/") ||
    url.pathname.startsWith("/@") ||
    url.pathname.startsWith("/node_modules/")
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // One missing file must not stop the worker: the shell is also stored
      // the first time the app is opened, which is the case that matters.
      .then((cache) => Promise.allSettled(SHELL.map((url) => cache.add(url))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE && key !== MEDIA_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
  if (event.data && event.data.type === "WARM_OFFLINE_URLS" && Array.isArray(event.data.urls)) {
    const urls = event.data.urls.filter((u) => typeof u === "string" && u.startsWith("/"));
    event.waitUntil(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        for (let i = 0; i < urls.length; i += 8) {
          const slice = urls.slice(i, i + 8);
          await Promise.allSettled(
            slice.map(async (u) => {
              const existing = await cache.match(u);
              if (!existing) await cache.add(u);
            }),
          );
        }
      }),
    );
  }
  if (event.ports && event.ports[0]) {
    try {
      event.ports[0].postMessage({ ok: true });
    } catch {
      // Ignore closed MessageChannel ports.
    }
  }
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  if (request.headers.has("authorization")) return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Nunca interceptar callbacks OAuth como caché estática.
  if (url.searchParams.has("code") || url.searchParams.has("access_token")) return;

  // The dev server's modules: the worker does not stand in the way of them.
  if (isDevModule(url)) return;

  // The shell: the network first, the stored copy when there is no network.
  // A navigation to a client route (/admin, /coach/portal, ...) must always
  // resolve to index.html so React Router can render it; a cached or network
  // 404 for the raw path must never reach the user as a blank page.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put("/index.html", copy));
            return response;
          }
          // Non-OK (404, 500, ...) for a client route: serve the shell so the
          // SPA router takes over instead of showing a blank page.
          return caches.match("/index.html");
        })
        .catch(() => caches.match("/index.html").then((res) => res || caches.match("/"))),
    );
    return;
  }

  // Machine equipment photos & app icons: cache-first in MEDIA_CACHE with SWR refresh.
  if (url.pathname.startsWith("/images/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then((cache) =>
        cache.match(request).then((cached) => {
          const networkFetch = fetch(request)
            .then((response) => {
              if (response.ok && response.type === "basic") {
                cache.put(request, response.clone());
              }
              return response;
            })
            .catch(() => cached);
          return cached || networkFetch;
        }),
      ),
    );
    return;
  }

  // The assets: the name carries the hash, so what is behind it never changes.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        const cacheControl = response.headers.get("cache-control") || "";
        if (
          response.ok &&
          response.type === "basic" &&
          !/no-store|private/i.test(cacheControl)
        ) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    }),
  );
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "Cronos Gym",
    body: "Es hora de entrenar.",
    url: "/",
    tag: "cronos-push",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        title: parsed.title || payload.title,
        body: parsed.body || payload.body,
        url: parsed.url || payload.url,
        tag: parsed.tag || payload.tag,
      };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: payload.tag,
      vibrate: [120, 60, 120],
      data: { url: payload.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.url) || "/";

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) {
          if (client.url.includes(targetUrl)) {
            return client.focus();
          }
        }
      }
      if (list.length > 0 && "focus" in list[0]) {
        return list[0].focus();
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
