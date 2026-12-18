// 간단한 오프라인 캐시: 한 번 연 화면은 인터넷이 없어도 열린다.
const CACHE = 'boble-v2';
self.addEventListener('install', (e) => { self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith('http')) return;
  // 상품 목록·로그인 확인은 항상 서버에서 새로 받는다 (사진만 캐시).
  const path = new URL(req.url).pathname;
  if (path.startsWith('/api/') && !path.startsWith('/api/img/')) return;
  e.respondWith(
    fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(req).then((r) => r || caches.match('./')))
  );
});
