/**
 * Service Worker PWA — I Ching · El Libro de los Cambios
 * Estrategia Network-First con respaldo offline completo:
 *  - Compatible con GitHub Pages (rutas relativas) y localhost (go.bat sin caché).
 *  - En localhost/127.0.0.1 siempre solicita recursos frescos (no-store) para desarrollo sin caché.
 *  - Nunca intercepta llamadas a la API de Google Gemini ni orígenes externos de IA.
 */
const CACHE_NAME = "iching-pwa-v9";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/styles.css",
  "./data/iching-data.js",
  "./js/config.js",
  "./js/audio.js",
  "./js/wheel.js",
  "./js/confucius.js",
  "./js/pdf-export.js",
  "./js/pwa.js",
  "./js/app.js",
  "./vendor/jspdf.umd.min.js",
  "./assets/confucius.jpg",
  "./assets/icon.svg",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/icon-maskable-512.png",
  "./assets/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          CORE_ASSETS.map((url) =>
            cache.add(new Request(url, { cache: "reload" })).catch(() => null)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Nunca cachear llamadas al proxy de Cloudflare Workers ni a DeepSeek / APIs de IA
  if (
    url.hostname.endsWith(".workers.dev") ||
    url.hostname.includes("deepseek.com") ||
    (url.hostname.includes("googleapis.com") && !url.hostname.startsWith("fonts."))
  ) {
    return;
  }

  // Solo gestionar el mismo origen (y fuentes de Google con respaldo suave)
  const isSameOrigin = url.origin === self.location.origin;
  const isLocalDev = url.hostname === "127.0.0.1" || url.hostname === "localhost";

  if (!isSameOrigin) {
    if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
      event.respondWith(
        fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
            }
            return res;
          })
          .catch(() => caches.match(req))
      );
    }
    return;
  }

  // Estrategia Network-First: siempre trae la versión más nueva (sin caché en localhost)
  // y responde desde caché si no hay conexión a internet.
  event.respondWith(
    fetch(isLocalDev ? new Request(req, { cache: "no-store" }) : req)
      .then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(req, { ignoreSearch: true });
        if (cached) return cached;
        if (req.mode === "navigate") {
          return caches.match("./index.html");
        }
        throw new Error("Recurso no disponible sin conexión");
      })
  );
});
