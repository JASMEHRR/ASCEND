/* Keeps Glass Home's own files in this browser, so it opens on bad hotel Wi-Fi and with no internet at all (your own
   videos still play). Pages and scripts: the newest when the network answers within 3 seconds, else the kept copy.
   Pictures and fonts: the kept copy first. Everything else (Ascend's API, Firestore, Stremio) is left alone. */
'use strict';
const V = 'glass-home-3a1bc15ea6';
const FILES = ["./","./app.js","./brain.js","./bridge.js","./data.js","./icon-192.png","./icon-512.png","./img/f1-alonso-frost.jpg","./img/f1-alonso-glass.jpg","./img/f1-alonso.jpg","./img/f1-bottas-frost.jpg","./img/f1-bottas-glass.jpg","./img/f1-bottas.jpg","./img/f1-suzuka-frost.jpg","./img/f1-suzuka-glass.jpg","./img/f1-suzuka.jpg","./img/f1-verstappen-frost.jpg","./img/f1-verstappen-glass.jpg","./img/f1-verstappen.jpg","./img/scene-albury-frost.jpg","./img/scene-albury-glass.jpg","./img/scene-albury.jpg","./img/scene-aresquiers-frost.jpg","./img/scene-aresquiers-glass.jpg","./img/scene-aresquiers.jpg","./img/scene-dawn-fg.webp","./img/scene-dawn-frost.jpg","./img/scene-dawn-glass.jpg","./img/scene-dawn.jpg","./img/scene-fog-fg.webp","./img/scene-fog-frost.jpg","./img/scene-fog-glass.jpg","./img/scene-fog.jpg","./img/scene-golden-fg.webp","./img/scene-golden-frost.jpg","./img/scene-golden-glass.jpg","./img/scene-golden.jpg","./img/scene-grose-frost.jpg","./img/scene-grose-glass.jpg","./img/scene-grose.jpg","./img/scene-night-fg.webp","./img/scene-night-frost.jpg","./img/scene-night-glass.jpg","./img/scene-night.jpg","./img/scene-tessellated-frost.jpg","./img/scene-tessellated-glass.jpg","./img/scene-tessellated.jpg","./img/scene-vangvieng-frost.jpg","./img/scene-vangvieng-glass.jpg","./img/scene-vangvieng.jpg","./img/scene-water-frost.jpg","./img/scene-water-glass.jpg","./img/scene-water.jpg","./laptop.css","./laptop.js","./link.js","./manifest.webmanifest","./orb.js","./player.js","./qrcode.js","./relay.js","./remote.js","./setup.html","./style.css","./vendor/firebase-app-compat.js","./vendor/firebase-auth-compat.js","./vendor/firebase-firestore-compat.js","./version.json"];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('glass-home-') && k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const mine = u.origin === location.origin && u.pathname.startsWith('/tv/home/') && !/\.zip$/.test(u.pathname), font = /(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(u.hostname);
  if (!mine && !font) return;
  const keep = (r) => { if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(V).then((c) => c.put(e.request, copy)); } return r; };
  if (font || /\.(jpg|webp|png)$/.test(u.pathname)) { e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then(keep))); return; }
  const kept = () => caches.match(e.request, { ignoreSearch: true });
  e.respondWith(new Promise((done, fail) => {
    const late = setTimeout(() => kept().then((r) => { if (r) done(r); }), 3000);
    fetch(e.request).then((r) => { clearTimeout(late); done(keep(r)); }, () => { clearTimeout(late); kept().then((r) => (r ? done(r) : fail(new Error('offline')))); });
  }));
});
