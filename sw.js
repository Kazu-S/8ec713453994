const CACHE = 'chu-anki-v12';
const BASE = ['./', './index.html', './style.css', './app.js', './src/learning.js', './src/session.js', './src/cards.js', './src/units.js', './manifest.webmanifest', './data/manifest.json'];
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  const response = await fetch('./data/manifest.json');
  if (!response.ok) throw new Error('問題一覧を取得できません');
  const files = await response.json();
  await cache.addAll([...BASE, ...files.map(file => `./${file}`)]);
  try {
    const units = await fetch('./data/units.json');
    if (units.ok) await cache.put('./data/units.json', units);
  } catch { /* 対応表がなくても問題を利用できる。 */ }
  try {
    const cardIndex = await fetch('./data/cards/index.json');
    if (cardIndex.ok) {
      const cardFiles = await cardIndex.clone().json();
      await cache.put('./data/cards/index.json', cardIndex);
      await cache.addAll(cardFiles.map(file => `./${file}`));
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
