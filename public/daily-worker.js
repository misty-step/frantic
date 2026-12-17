// Keep existing subscriptions working while moving to encrypted score alerts.
self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
const dayPattern = /^\d{4}-\d\d-\d\d$/;
self.addEventListener("push", (event) => {
  let score;
  try {
    score = event.data?.json();
  } catch {}
  const valid = dayPattern.test(score?.day) && Number.isSafeInteger(score?.points);
  const friend =
    valid && /^[a-z0-9_]{3,16}$/.test(score.handle || "") ? "@" + score.handle : "A friend";
  const title = valid ? friend + " beat your score!" : "Frantic Daily";
  const body = valid
    ? `${score.points} ${score.points === 1 ? "point" : "points"} in Frantic Daily. See the Friends leaderboard.`
    : "Your board is ready. Find the words your friends miss.";
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icon.png",
      tag: valid ? "score-" + score.day + "-" + friend : "frantic-daily",
      data: valid ? score.day : "daily",
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const day = event.notification.data;
  const path = dayPattern.test(day) ? "/?friends=" + day : "/?daily=1";
  event.waitUntil(
    (async () => {
      const url = new URL(path, self.location.origin).href;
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
