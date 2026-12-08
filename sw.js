const CACHE = 'chu-anki-v16';
const BASE = ['./', './index.html', './style.css', './app.js', './src/learning.js', './src/session.js', './src/cards.js', './src/units.js', './src/report.js', './src/share.js', './src/version.js', './manifest.webmanifest', './data/manifest.json'];
// 版の取り込みでは、ブラウザの一時保存の古いファイルを使わず、必ず取り直す。
const fresh = url => new Request(url, { cache: 'reload' });
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  const response = await fetch(fresh('./data/manifest.json'));
  if (!response.ok) throw new Error('問題一覧を取得できません');
  const files = await response.json();
  await cache.addAll([...BASE, ...files.map(file => `./${file}`)].map(fresh));
  try {
    const units = await fetch(fresh('./data/units.json'));
    if (units.ok) await cache.put('./data/units.json', units);
  } catch { /* 対応表がなくても問題を利用できる。 */ }
  try {
    const cardIndex = await fetch(fresh('./data/cards/index.json'));
    if (cardIndex.ok) {
      const cardFiles = await cardIndex.clone().json();
      await cache.put('./data/cards/index.json', cardIndex);
      await cache.addAll(cardFiles.map(file => fresh(`./${file}`)));
    }
  } catch { /* カードがなくても問題を利用できる。 */ }
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('chu-anki-') && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request)));
});
