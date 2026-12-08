/* Service worker do BRL Match (PWA em /m). Escopo: /m/.
 *
 * Cache: só a "casca" do app — a página /m (rede primeiro, cópia para abrir
 * offline), os arquivos versionados de /assets (imutáveis) e os ícones.
 * Nada de dados: chamadas ao Supabase (API, Storage, Auth) passam direto, sem
 * cache — o celular pode ser compartilhado e os dados são de clientes.
 *
 * Push: mostra a notificação enviada pelas edge functions (match-notify,
 * match-dm-notify) e, ao tocar, abre/foca o app na tela certa.
 */
const VERSION = "match-pwa-v1";
const SHELL_CACHE = `${VERSION}-shell`;
const ASSET_CACHE = `${VERSION}-assets`;
const MAX_ASSETS = 150;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

async function trimAssets() {
  const cache = await caches.open(ASSET_CACHE);
  const keys = await cache.keys();
  if (keys.length <= MAX_ASSETS) return;
  await Promise.all(keys.slice(0, keys.length - MAX_ASSETS).map((k) => cache.delete(k)));
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase, CDNs: sem cache

  // Navegação dentro do app: rede primeiro; offline cai na última casca salva.
  if (req.mode === "navigate" && url.pathname.startsWith("/m")) {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(req);
          if (fresh.ok) {
            const cache = await caches.open(SHELL_CACHE);
            await cache.put("/m/", fresh.clone());
          }
          return fresh;
        } catch {
          const cached = await caches.match("/m/");
          return cached ?? Response.error();
        }
      })(),
    );
    return;
  }

  // Arquivos versionados (hash no nome) e ícones: cache primeiro.
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/m/icons/")) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        const fresh = await fetch(req);
        if (fresh.ok) {
          const cache = await caches.open(ASSET_CACHE);
          await cache.put(req, fresh.clone());
          trimAssets();
        }
        return fresh;
      })(),
    );
  }
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "BRL Match", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "BRL Match";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/m/icons/icon-192.png",
      badge: "/m/icons/badge-96.png",
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      data: { url: data.url || "/m/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(
    (event.notification.data && event.notification.data.url) || "/m/",
    self.location.origin,
  ).href;
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const app = all.find((c) => new URL(c.url).pathname.startsWith("/m"));
      if (app) {
        await app.focus();
        app.postMessage({ type: "match:navigate", url: target });
        return;
      }
      await self.clients.openWindow(target);
    })(),
  );
});
