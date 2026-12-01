// Servicio mínimo: permite instalar la app. No guarda páginas ni datos (los pedidos siempre van en vivo).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
