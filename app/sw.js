/* Service worker : l'app fonctionne sans réseau (parking souterrain).
   - l'app elle-même : copie en cache, renouvelée à chaque nouvelle version publiée ;
   - les secteurs (donnees/) : réseau d'abord, copie en cache sinon ;
   - le plan de Montpellier : téléchargé une fois en entier, puis servi morceau par morceau depuis le cache. */
const VERSION = 'dev'; // remplacé à chaque publication
const DEV = ['localhost', '127.0.0.1'].includes(self.location.hostname);
const APP = `mv-app-${VERSION}`;
const DONNEES = 'mv-donnees';
const CARTE = 'mv-carte';
const FICHIER_CARTE = 'carte/montpellier.pmtiles';
const DELAI_RESEAU = 4000;

const POLICES = ['Noto Sans Regular', 'Noto Sans Medium', 'Noto Sans Italic']
  .flatMap((f) => ['0-255', '256-511', '8192-8447'].map((r) => `carte/polices/${f}/${r}.pbf`));
const SPRITES = ['light', 'dark'].flatMap((t) => ['', '@2x'].flatMap((s) => ['json', 'png'].map((e) => `carte/sprites/${t}${s}.${e}`)));
const FICHIERS_APP = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  ...['app', 'carte', 'donnees', 'geo', 'gps', 'stockage', 'verdict', 'version'].map((m) => `js/${m}.js`),
  'vendor/maplibre-gl/maplibre-gl.mjs', 'vendor/maplibre-gl/maplibre-gl-worker.mjs', 'vendor/maplibre-gl/maplibre-gl.css',
  'vendor/pmtiles/pmtiles.js', 'vendor/basemaps/basemaps.js',
  'icons/favicon-32.png', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  ...POLICES, ...SPRITES
];
const FICHIERS_DONNEES = ['donnees/secteurs.json', 'donnees/zones.json', 'donnees/meta.json'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const app = await caches.open(APP);
    await app.addAll(FICHIERS_APP.map((f) => new Request(f, { cache: 'reload' })));
    const donnees = await caches.open(DONNEES);
    await Promise.all(FICHIERS_DONNEES.map(async (f) => {
      try { const r = await fetch(f, { cache: 'reload' }); if (r.ok) await donnees.put(f, r); } catch { /* on garde l'ancienne copie */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('mv-app-') && k !== APP) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'carte') e.waitUntil(cacherCarte());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const chemin = url.pathname.slice(new URL(self.registration.scope).pathname.length);
  if (chemin === FICHIER_CARTE) e.respondWith(servirCarte(req));
  else if (chemin.startsWith('donnees/')) e.respondWith(reseauDabord(req, DONNEES));
  else if (req.mode === 'navigate') e.respondWith(DEV ? reseauDabord(req, APP, 'index.html') : cacheDabord(req, 'index.html'));
  else e.respondWith(DEV ? reseauDabord(req, APP) : cacheDabord(req));
});

function avecDelai(promesse, ms) {
  return Promise.race([promesse, new Promise((_, rej) => setTimeout(() => rej(new Error('délai')), ms))]);
}

async function reseauDabord(req, nomCache, secours) {
  const cache = await caches.open(nomCache);
  try {
    const r = await avecDelai(fetch(req), DELAI_RESEAU);
    if (r.ok) await cache.put(req.url.split('?')[0], r.clone()).catch(() => {});
    return r;
  } catch {
    return (await caches.match(req, { ignoreSearch: true })) || (secours && (await caches.match(secours))) || Response.error();
  }
}

async function cacheDabord(req, secours) {
  const enCache = await caches.match(req, { ignoreSearch: true });
  if (enCache) return enCache;
  try {
    const r = await fetch(req);
    if (r.ok) { const c = await caches.open(APP); await c.put(req.url.split('?')[0], r.clone()).catch(() => {}); }
    return r;
  } catch {
    return (secours && (await caches.match(secours))) || Response.error();
  }
}

// ---------- Plan de Montpellier (fichier PMTiles lu par plages d'octets) ----------
let blobCarte = null, etagCarte = null, telechargement = null;

async function lireCarteEnCache() {
  if (blobCarte) return blobCarte;
  const r = await (await caches.open(CARTE)).match(FICHIER_CARTE);
  if (!r) return null;
  etagCarte = r.headers.get('etag');
  blobCarte = await r.blob();
  return blobCarte;
}

async function servirCarte(req) {
  const blob = await lireCarteEnCache().catch(() => null);
  if (!blob) return fetch(req); // pas encore en cache : directement depuis le serveur
  const entetes = { 'Content-Type': 'application/octet-stream', 'Accept-Ranges': 'bytes' };
  if (etagCarte) entetes.ETag = etagCarte;
  const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range') || '');
  if (!m) return new Response(blob, { status: 200, headers: { ...entetes, 'Content-Length': String(blob.size) } });
  const debut = Number(m[1]);
  const fin = Math.min(m[2] ? Number(m[2]) : blob.size - 1, blob.size - 1);
  if (debut > fin) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${blob.size}` } });
  return new Response(blob.slice(debut, fin + 1), {
    status: 206,
    headers: { ...entetes, 'Content-Range': `bytes ${debut}-${fin}/${blob.size}`, 'Content-Length': String(fin - debut + 1) }
  });
}

/** Télécharge le plan complet une fois (≈ 12 Mo) ; le retélécharge seulement si sa taille a changé sur le serveur. */
function cacherCarte() {
  if (!telechargement) {
    telechargement = (async () => {
      const cache = await caches.open(CARTE);
      const ancien = await cache.match(FICHIER_CARTE);
      if (ancien) {
        const tete = await fetch(FICHIER_CARTE, { method: 'HEAD', cache: 'no-cache' });
        if (!tete.ok || tete.headers.get('content-length') === ancien.headers.get('content-length')) return;
      }
      const r = await fetch(FICHIER_CARTE, { cache: 'no-cache' });
      if (r.status !== 200) return;
      await cache.put(FICHIER_CARTE, r);
      blobCarte = null;
    })().catch(() => { /* hors ligne ou plus de place : on réessaiera au prochain lancement */ })
      .finally(() => { telechargement = null; });
  }
  return telechargement;
}
