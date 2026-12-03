// TopTrack's service worker: shows the noon and 9 PM nudges and the
// likes and notes on your song, friends posting theirs, and opens the globe
// when one is tapped.

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {}
  event.waitUntil(
    self.registration.showNotification(data.title || "TopTrack", {
      body: data.body || "What's your song today?",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: data.tag || "song-nudge",
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list)
        if ("focus" in c) {
          // an open page shows what the push was about (the crown picker)
          c.postMessage({ type: "tt-open", url });
          return c.focus();
        }
      return self.clients.openWindow(url);
    }),
  );
});
