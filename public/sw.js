// 알림을 받아 보여 주는 일만 한다. 화면을 저장해 두지 않는다 (보드는 늘 서버에서 새로 읽음).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json(); } catch {}
  // 받으면 꼭 하나는 보여 줘야 한다 (안 보이면 브라우저가 알림을 끊음)
  e.waitUntil(self.registration.showNotification(m.title || 'Agent.D', { body: m.body || '', tag: m.tag || 'agentduck', renotify: true, icon: '/icon.png' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => (l[0] ? l[0].focus() : self.clients.openWindow('/'))));
});
