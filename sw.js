const CACHE_NAME = 'sudah-al-daiyah-master-v20-pbi-infaq-v2';
const CORE_ASSETS = [
  './images/qr-infaq-duitnow.jpg',
  './',
  './index.html',
  './styles.css?v=19_drawer',
  './app.js?v=20_pbi',
  './data.js?v=18_translit',
  './Gagasan_Ummah_Fadhilah_Kuasa_Nasional_dan_PBI.pdf',
  './docs/Sumbangan_Sudah_al-Daiyah_Dalam_Ummah_Fadhilah_Kuasa_Nasional_dan_PBI.pdf',
  './docs/Sumbangan_Sudah_al-Daiyah_Dalam_Ummah_Fadhilah_Kuasa_Nasional_dan_PBI.docx',
  './manifest.json',
  './images/hero-bg.jpg',
  './images/hero-bg-dark.jpg',
  './fonts/amiri-arabic-400.woff2',
  './fonts/amiri-latin-400.woff2',
  './fonts/amiri-arabic-700.woff2',
  './fonts/amiri-latin-700.woff2',
  './assets/cover.jpg',
  './assets/fasal_1.png',
  './assets/fasal_2.png',
  './assets/fasal_3.png',
  './assets/fasal_4.png',
  './assets/fasal_5.png',
  './assets/fasal_6.png',
  './assets/fasal_7.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Jangan ganggu permintaan Range (206 Partial Content) supaya seek audio/video lancar
  if (req.headers.has('range')) return;

  // Media (/media/): rangkaian dahulu tanpa menyekat pemasangan PWA
  if (url.pathname.includes('/media/')) {
    event.respondWith(
      fetch(req).catch(() => caches.match(req))
    );
    return;
  }

  // Navigasi halaman: rangkaian dahulu, jatuh balik ke index.html jika luar talian
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', clone));
          }
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Fail teras (JS/CSS/JSON): Stale-While-Revalidate
  if (/\.(js|css|json)$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          const networkPromise = fetch(req)
            .then((res) => {
              if (res && res.status === 200) {
                cache.put(req, res.clone());
              }
              return res;
            })
            .catch(() => cached);
          return cached || networkPromise;
        })
      )
    );
    return;
  }

  // Imej & ikon: Cache-First
  event.respondWith(
    caches.match(req).then((cached) => {
      return cached || fetch(req).then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      });
    })
  );
});
