'use strict';

const CACHE_VERSION = '1.10.0';
const CACHE_PREFIX = 'veilbound-shell-';
const CACHE_NAME = `${CACHE_PREFIX}${CACHE_VERSION}`;
const APP_SHELL = [
  './index.html',
  './styles.css',
  './rendering.js',
  './game.js',
  './manifest.webmanifest',
  './assets/icon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/title.webp',
  './assets/world.webp',
  './assets/floors.webp',
  './assets/walls.webp',
  './assets/dusk.webp',
  './assets/compass.webp',
  './assets/monuments.webp',
  './assets/ornaments.webp',
  './assets/voices.webp',
  './assets/bearings.webp',
  './assets/stride.webp',
  './assets/duel.webp',
  './assets/ascended.webp',
  './assets/crowned.webp',
  './assets/rebirth.webp',
  './assets/vaults.webp',
  './assets/regalia.webp',
  './assets/eclipse.webp',
  './assets/cast.webp',
  './assets/echoes.webp',
  './assets/doublage.js',
  './assets/colossi.webp',
  './assets/allies.webp',
  './assets/citizens.webp',
  './assets/talents.webp',
  './assets/hours.webp',
  './assets/armature.webp',
  './assets/expressions.webp',
  './assets/hunt.webp',
  './assets/actors.webp',
  './assets/foes.webp',
  './assets/items.webp',
  './assets/masks.webp',
  './assets/relics.webp',
  './assets/cinema.webp',
  './assets/ends.webp',
  './assets/journal.webp',
];
const shellUrls = new Set(APP_SHELL.map(file => new URL(file, self.location.href).href));

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL.map(file => new Request(file, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  url.search = '';
  const index = new URL('./index.html', self.location.href).href;
  const home = new URL('./', self.location.href).href;
  const standalone = new URL('./VEILBOUND_JEU_COMPLET.html', self.location.href).href;
  // Ne pas doubler le stockage des planches en préchargeant le HTML autonome.
  if (request.mode === 'navigate' && url.href === standalone) {
    event.respondWith(fetch(request).catch(() => caches.match(index, { cacheName: CACHE_NAME })));
    return;
  }
  const key = url.href === home ? index : url.href;
  if (!shellUrls.has(key)) return;
  event.respondWith(caches.match(key, { cacheName: CACHE_NAME }).then(cached => cached || fetch(request)));
});
