// A push always becomes visible, including on iOS. Its payload cannot change
// the destination or cause the puzzle clock to start.
self.addEventListener("push", (event) => {
  event.waitUntil(
    self.registration.showNotification("Frantic Daily", {
      body: "Your board is ready. Find the words your friends miss.",
      icon: "/icon.png",
      tag: "frantic-daily",
      data: "daily",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const url = new URL("/?daily=1", self.location.origin).href;
      // Never navigate a tab away from a party or a running puzzle.
      const existing = (
        await self.clients.matchAll({ type: "window", includeUncontrolled: true })
      ).find((w) => w.url === url);
      if (existing) {
        await existing.focus();
        return existing.navigate(url);
      }
      return self.clients.openWindow(url);
    })(),
  );
});
