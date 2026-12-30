/* ELU Learning - fonctionnement hors connexion (service worker).
   Changez le numéro de version pour forcer la mise à jour des fichiers en cache. */
const CACHE = "elu-v1";
const CORE = ["./", "./index.html", "./manifest.json", "./logo.png", "./icon-192.png", "./icon-512.png",
  "./icon-maskable-512.png", "./apple-touch-icon.png", "./favicon.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(CORE.map((u) => c.add(u).catch(() => {}))))   // un fichier manquant ne bloque pas
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  // Jamais de cache pour le serveur de paiement.
  if (u.hostname.endsWith("workers.dev") || u.hostname.endsWith("netlify.app") || u.pathname.includes("/.netlify/")) return;

  // Page principale : internet d'abord (version à jour), cache en secours hors connexion.
  if (r.mode === "navigate") {
    e.respondWith(
      fetch(r)
        .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put("./index.html", copy)); return res; })
        .catch(() => caches.match("./index.html"))
    );
    return;
  }

  // Le reste (images, scripts, polices) : cache d'abord, puis internet (et on garde une copie).
  e.respondWith(
    caches.match(r).then((hit) =>
      hit ||
      fetch(r)
        .then((res) => {
          const sameOrigin = u.origin === location.origin, fonts = u.hostname.indexOf("fonts.g") === 0;
          if ((res.ok && (sameOrigin || fonts)) || (fonts && res.type === "opaque")) {
            const copy = res.clone(); caches.open(CACHE).then((c) => c.put(r, copy));
          }
          return res;
        })
        .catch(() => hit)
    )
  );
});
