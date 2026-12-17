// Copie les bibliothèques de carte (installées par npm) dans app/vendor/,
// pour que l'app ne charge rien depuis un autre site.
// Usage : npm install && node outils/copier-vendor.mjs
import { copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const racine = fileURLToPath(new URL('..', import.meta.url));
const nm = (p) => path.join(racine, 'node_modules', p);
const dest = (p) => path.join(racine, 'app', 'vendor', p);

const copies = [
  ['maplibre-gl/dist/maplibre-gl.mjs', 'maplibre-gl/maplibre-gl.mjs'],
  ['maplibre-gl/dist/maplibre-gl-worker.mjs', 'maplibre-gl/maplibre-gl-worker.mjs'],
  ['maplibre-gl/dist/maplibre-gl.css', 'maplibre-gl/maplibre-gl.css'],
  ['maplibre-gl/LICENSE.txt', 'maplibre-gl/LICENSE.txt'],
  ['pmtiles/dist/pmtiles.js', 'pmtiles/pmtiles.js'],
  ['@protomaps/basemaps/dist/basemaps.js', 'basemaps/basemaps.js']
];
// pmtiles et @protomaps/basemaps (BSD-3-Clause) ne livrent pas de fichier LICENSE : voir app/vendor/LICENCES.md
for (const [de, vers] of copies) {
  const src = nm(de);
  if (!existsSync(src)) { console.warn('absent :', de); continue; }
  mkdirSync(path.dirname(dest(vers)), { recursive: true });
  copyFileSync(src, dest(vers));
  console.log('copié', vers);
}
