const CACHE = "modirino-shell-v8";
const ASSETS = ["./", "./index.html", "./manifest.webmanifest", "./assets/modirino-icon.svg", "./assets/modirino-refresh.css?v=1", "./assets/pasargad-payment-card.svg"];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
  self.skipWaiting();
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))));
  self.clients.claim();
});
self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch {}
  event.waitUntil(self.registration.showNotification(data.title || "مدیرینو", {
    body: data.body || "پیام جدید دریافت شد.",
    icon: "./assets/modirino-icon.svg",
    badge: "./assets/modirino-icon.svg",
    tag: "modirino-incoming-" + (data.conversation_id || "message") + "-" + (data.timestamp || Date.now()),
    renotify: true,
    silent: false,
    data: { url: data.url || "./", conversation_id: data.conversation_id || "" }
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = event.notification.data && event.notification.data.url ? event.notification.data.url : "./";
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async list => {
    for (const client of list) {
      if ("navigate" in client) await client.navigate(target);
      if ("focus" in client) return client.focus();
    }
    return self.clients.openWindow(target);
  }));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then(response => {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put("./index.html", copy));
      return response;
    }).catch(() => caches.match("./index.html")));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request)));
});