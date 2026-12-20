// Service worker LCD v2 — sans framework.
// - pages publiques et voyageur : network-first + cache de secours ;
// - assets hashés : cache-first ;
// - API, auth, staff, aperçu, réservation : JAMAIS mis en cache ;
// - hors ligne : fallback /offline ;
// - purge explicite par message `lcd-purge`.
const VERSION = "lcd-v2-2026-12-05-1";

const PRECACHE = [
  "/",
  "/voyageur",
  "/offline",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/voyageur.js",
];

const SENSIBLE = [
  "/hote",
  "/supervision",
  "/apercu",
  "/reserver",
  "/login",
  "/two-factor",
  "/mot-de-passe-oublie",
  "/reinitialiser-mot-de-passe",
  "/api/",
  "/presta",
  "/proprio",
  "/commercial",
  "/support",
  "/facture",
  "/contrat",
  "/questionnaire",
];

function estSensible(pathname) {
  return SENSIBLE.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(VERSION);
      await Promise.allSettled(PRECACHE.map((url) => cache.add(url)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const noms = await caches.keys();
      await Promise.all(
        noms.filter((nom) => nom !== VERSION).map((nom) => caches.delete(nom)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "lcd-purge") {
    event.waitUntil(
      (async () => {
        const noms = await caches.keys();
        await Promise.all(noms.map((nom) => caches.delete(nom)));
      })(),
    );
  }
});

// Notifications push (T610) : le serveur peut envoyer un payload JSON
// `{ titre, corps, url }`. Sans abonnement, rien n'est envoyé.
self.addEventListener("push", (event) => {
  let donnees = {};
  try {
    donnees = event.data ? event.data.json() : {};
  } catch {
    donnees = {};
  }
  const titre = donnees.titre || "LCD Parc";
  const corps = donnees.corps || "Nouvelle notification.";
  event.waitUntil(
    self.registration.showNotification(titre, {
      body: corps,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: donnees.url || "/hote/notifications" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/hote/notifications";
  event.waitUntil(
    (async () => {
      const fenetres = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const fenetre of fenetres) {
        if ("navigate" in fenetre) await fenetre.navigate(url);
        if ("focus" in fenetre) return fenetre.focus();
      }
      return self.clients.openWindow(url);
    })(),
  );
});

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(VERSION);
    await cache.put(request, response.clone());
  }
  return response;
}

async function networkFirst(request, { cacher }) {
  try {
    const response = await fetch(request);
    if (cacher && response.ok) {
      const cache = await caches.open(VERSION);
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;

    if (request.mode === "navigate") {
      const offline = await caches.match("/offline");
      if (offline) return offline;
    }

    return new Response("Hors ligne", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (
    url.pathname.startsWith("/_app/immutable/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (estSensible(url.pathname)) return;

  event.respondWith(networkFirst(request, { cacher: true }));
});
