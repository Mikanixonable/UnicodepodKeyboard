// Service worker for the Unicodepod Keyboard PWA. Only runs when the app is
// served from a real origin (http/https) -- browsers refuse to register
// service workers for file:// pages, so this file is simply never fetched
// in that mode (see the guarded registration in index.html).
//
// Two caches:
//  - CACHE_NAME: the app shell. Network-first, so a reload shows the deployed
//    files; the cache is the offline fallback. Bump CACHE_VERSION when
//    PRECACHE_URLS or this file's behavior changes.
//  - FONT_CACHE_NAME: fonts/*.woff2. Cache-first, and kept across
//    CACHE_VERSION bumps. Bump FONT_CACHE_VERSION whenever the contents of an
//    existing font file change.
const CACHE_PREFIX = 'unicodepod-';
const CACHE_VERSION = 'v16';
const CACHE_NAME = `${CACHE_PREFIX}${CACHE_VERSION}`;
const FONT_CACHE_VERSION = 'v2';
const FONT_CACHE_NAME = `${CACHE_PREFIX}fonts-${FONT_CACHE_VERSION}`;

// App shell: everything needed for the app to boot and be usable offline.
// The bundled fonts (fonts/*.woff2, ~7MB total) are deliberately NOT
// precached -- they're only fetched on demand (via @font-face unicode-range)
// when "拡張" font mode is on AND a matching glyph is actually rendered.
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/base.css',
  './css/loading.css',
  './css/layout.css',
  './css/output.css',
  './css/inputarea.css',
  './css/blockheader.css',
  './css/legend.css',
  './css/blocksidebar.css',
  './css/grid.css',
  './css/charboard.css',
  './css/art.css',
  './css/menu.css',
  './css/modal.css',
  './css/convert.css',
  './css/toast.css',
  './css/responsive.css',
  './css/motion.css',
  './css/fonts-extended.css',
  './css/fonts-pua.css',
  './data/segments.js',
  './data/blocks.js',
  './data/categories.js',
  './data/age.js',
  './data/block_names_ja.js',
  './data/pua_fonts.js',
  './data/pua_env.js',
  './data/pua_ios.js',
  './data/names.js',
  './data/descriptions.js',
  './js/util.js',
  './js/toast.js',
  './js/data.js',
  './js/puaenv.js',
  './js/menu.js',
  './js/colormode.js',
  './js/favhighlight.js',
  './js/blockfavorites.js',
  './js/urlstate.js',
  './js/output.js',
  './js/mylists.js',
  './js/history.js',
  './js/inserter.js',
  './js/artworks.js',
  './js/artlists.js',
  './js/artpatterns.js',
  './js/convert.js',
  './js/grid.js',
  './js/legend.js',
  './js/blockheader.js',
  './js/blocksidebar.js',
  './js/modal.js',
  './js/board.js',
  './js/artshare.js',
  './js/mylistmenu.js',
  './js/modal_art.js',
  './js/panel_art.js',
  './js/modal_pattern.js',
  './js/panel_pattern.js',
  './js/panel_convert.js',
  './js/panel_lists.js',
  './js/outputbar.js',
  './js/displaysettings.js',
  './js/mobilelayout.js',
  './js/tabs.js',
  './js/app.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      // 'reload' skips the HTTP cache so the new shell is really the new one.
      .then((cache) => cache.addAll(PRECACHE_URLS.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      // Cache Storage is shared by the whole origin: only delete our own.
      .then((names) => Promise.all(
        names
          .filter((n) => n.startsWith(CACHE_PREFIX) && n !== CACHE_NAME && n !== FONT_CACHE_NAME)
          .map((n) => caches.delete(n))
      ))
      .then(() => self.clients.claim())
  );
});

function store(cacheName, req, res) {
  const copy = res.clone();
  return caches.open(cacheName).then((cache) => cache.put(req, copy)).catch(() => { /* quota etc. */ });
}

async function fontCacheFirst(e) {
  const cache = await caches.open(FONT_CACHE_NAME);
  const cached = await cache.match(e.request);
  if (cached) return cached;
  // 'no-cache' revalidates, so a bumped FONT_CACHE_VERSION gets the new file.
  const res = await fetch(e.request, { cache: 'no-cache' });
  if (res.ok) e.waitUntil(store(FONT_CACHE_NAME, e.request, res));
  return res;
}

async function networkFirst(e) {
  const req = e.request;
  const isPage = req.mode === 'navigate';
  const fromCache = () => caches.open(CACHE_NAME)
    .then((cache) => cache.match(req, { ignoreSearch: isPage }));
  try {
    const res = await (isPage ? fetch(req) : fetch(req, { cache: 'no-cache' }));
    if (res.ok && !new URL(req.url).search) e.waitUntil(store(CACHE_NAME, req, res));
    // A proxy in front of a stopped server answers 5xx rather than failing.
    if (res.status >= 500) return (await fromCache()) || res;
    return res;
  } catch (err) {
    const cached = await fromCache();
    if (cached) return cached;
    throw err;
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isFont = url.pathname.includes('/fonts/') && url.pathname.endsWith('.woff2');
  e.respondWith(isFont ? fontCacheFirst(e) : networkFirst(e));
});
