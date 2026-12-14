/* عامل الخدمة: يستقبل تنبيه "طلبك جاهز" حتى لو الصفحة مقفلة */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("push", e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) {}
  const title = d.title || "طلبك جاهز!";
  e.waitUntil(Promise.all([
    self.registration.showNotification(title, {
      body: d.body || "تفضّل استلمه من الكاونتر", tag: d.token || "wathba", renotify: true, requireInteraction: true,
      vibrate: [400, 150, 400, 150, 700], icon: "/icon-192.png", badge: "/icon-192.png", data: { url: d.url || "/" }, lang: "ar", dir: "rtl"
    }),
    d.token ? fetch("/api/ack", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: d.token, state: "delivered" }) }).catch(() => {}) : null
  ]));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.includes(url) && "focus" in c) return c.focus();
    return self.clients.openWindow(url);
  }));
});
