// Fabrique app/carte/montpellier.pmtiles : un extrait du fond de carte OpenStreetMap
// (build quotidien Protomaps, licence ODbL) limité à Montpellier, pour que la carte
// marche hors connexion sans interroger aucun serveur de tuiles.
//
// Usage : node outils/extraire-carte.mjs [url-du-build.pmtiles]
// Sans argument, prend le build quotidien le plus récent.
import { PMTiles, FetchSource, zxyToTileId } from 'pmtiles';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Commune de Montpellier + marge (lng min, lat min, lng max, lat max)
export const BBOX = [3.79, 43.56, 3.96, 43.66];
export const MIN_ZOOM = 10;
export const MAX_ZOOM = 15;
const SORTIE = fileURLToPath(new URL('../app/carte/montpellier.pmtiles', import.meta.url));

const lng2x = (lng, z) => Math.floor(((lng + 180) / 360) * 2 ** z);
const lat2y = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};

export function tuilesDansBbox(bbox, minZ, maxZ) {
  const t = [];
  for (let z = minZ; z <= maxZ; z++) {
    for (let x = lng2x(bbox[0], z); x <= lng2x(bbox[2], z); x++) {
      for (let y = lat2y(bbox[3], z); y <= lat2y(bbox[1], z); y++) t.push([z, x, y]);
    }
  }
  return t;
}

// ---------- Écriture d'une archive PMTiles v3 (spécification protomaps/PMTiles) ----------
function varint(octets, v) {
  while (v >= 128) { octets.push((v % 128) | 128); v = Math.floor(v / 128); }
  octets.push(v);
}

export function serialiserRepertoire(entrees) {
  const o = [];
  varint(o, entrees.length);
  let dernier = 0;
  for (const e of entrees) { varint(o, e.tileId - dernier); dernier = e.tileId; }
  for (const e of entrees) varint(o, e.runLength);
  for (const e of entrees) varint(o, e.length);
  entrees.forEach((e, i) => {
    const p = entrees[i - 1];
    if (i > 0 && e.offset === p.offset + p.length) varint(o, 0); else varint(o, e.offset + 1);
  });
  return Buffer.from(o);
}

/** tuiles : [{ z, x, y, data: Buffer (MVT non compressé) }] → Buffer de l'archive */
export function ecrireArchive(tuiles, { bbox, minZoom, maxZoom, metadata }) {
  const triees = tuiles.map((t) => ({ ...t, tileId: zxyToTileId(t.z, t.x, t.y) })).sort((a, b) => a.tileId - b.tileId);
  const contenus = [];
  const parHash = new Map();
  let position = 0;
  const entrees = [];
  for (const t of triees) {
    const gz = gzipSync(t.data, { level: 9 });
    const h = createHash('sha256').update(gz).digest('hex');
    let c = parHash.get(h);
    if (!c) { c = { offset: position, length: gz.length }; parHash.set(h, c); contenus.push(gz); position += gz.length; }
    const prec = entrees[entrees.length - 1];
    if (prec && prec.tileId + prec.runLength === t.tileId && prec.offset === c.offset) prec.runLength++;
    else entrees.push({ tileId: t.tileId, offset: c.offset, length: c.length, runLength: 1 });
  }
  const racine = gzipSync(serialiserRepertoire(entrees), { level: 9 });
  const meta = gzipSync(Buffer.from(JSON.stringify(metadata)), { level: 9 });
  const TAILLE_ENTETE = 127;
  if (TAILLE_ENTETE + racine.length > 16384) throw new Error('Répertoire racine trop grand (il faudrait des répertoires feuilles).');
  const donnees = Buffer.concat(contenus);

  const h = Buffer.alloc(TAILLE_ENTETE);
  h.write('PMTiles', 0, 'ascii'); h.writeUInt8(3, 7);
  const u64 = (v, at) => h.writeBigUInt64LE(BigInt(v), at);
  const offRacine = TAILLE_ENTETE, offMeta = offRacine + racine.length, offFeuilles = offMeta + meta.length, offDonnees = offFeuilles;
  u64(offRacine, 8); u64(racine.length, 16);
  u64(offMeta, 24); u64(meta.length, 32);
  u64(offFeuilles, 40); u64(0, 48);
  u64(offDonnees, 56); u64(donnees.length, 64);
  u64(triees.length, 72); u64(entrees.length, 80); u64(contenus.length, 88);
  h.writeUInt8(1, 96); // clustered
  h.writeUInt8(2, 97); // compression interne : gzip
  h.writeUInt8(2, 98); // compression des tuiles : gzip
  h.writeUInt8(1, 99); // type : MVT
  h.writeUInt8(minZoom, 100); h.writeUInt8(maxZoom, 101);
  const e7 = (v) => Math.round(v * 1e7);
  h.writeInt32LE(e7(bbox[0]), 102); h.writeInt32LE(e7(bbox[1]), 106);
  h.writeInt32LE(e7(bbox[2]), 110); h.writeInt32LE(e7(bbox[3]), 114);
  h.writeUInt8(Math.min(maxZoom, 13), 118);
  h.writeInt32LE(e7((bbox[0] + bbox[2]) / 2), 119); h.writeInt32LE(e7((bbox[1] + bbox[3]) / 2), 123);
  return Buffer.concat([h, racine, meta, donnees]);
}

async function dernierBuild() {
  const r = await fetch('https://build-metadata.protomaps.dev/builds.json');
  if (!r.ok) throw new Error('Liste des builds indisponible : HTTP ' + r.status);
  const builds = await r.json();
  return 'https://build.protomaps.com/' + builds[builds.length - 1].key;
}

async function principal() {
  const url = process.argv[2] || (await dernierBuild());
  console.log('Source :', url);
  const archive = new PMTiles(new FetchSource(url));
  const entete = await archive.getHeader();
  const metaSource = await archive.getMetadata();
  const liste = tuilesDansBbox(BBOX, MIN_ZOOM, Math.min(MAX_ZOOM, entete.maxZoom));
  console.log(`${liste.length} tuiles à récupérer (zooms ${MIN_ZOOM}-${MAX_ZOOM})`);
  const tuiles = [];
  let i = 0, faites = 0;
  async function ouvrier() {
    while (i < liste.length) {
      const [z, x, y] = liste[i++];
      for (let essai = 1; ; essai++) {
        try {
          const r = await archive.getZxy(z, x, y);
          if (r) tuiles.push({ z, x, y, data: Buffer.from(r.data) });
          break;
        } catch (e) {
          if (essai >= 4) throw e;
          await new Promise((ok) => setTimeout(ok, 1000 * essai));
        }
      }
      if (++faites % 100 === 0) console.log(`  ${faites}/${liste.length}`);
    }
  }
  await Promise.all(Array.from({ length: 6 }, ouvrier));
  const metadata = {
    name: 'Montpellier (extrait Protomaps)',
    attribution: '<a href="https://protomaps.com">Protomaps</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    description: `Extrait de ${url.split('/').pop()} (zooms ${MIN_ZOOM}-${MAX_ZOOM})`,
    vector_layers: metaSource && metaSource.vector_layers,
    'planetiler:osm:osmosisreplicationtime': metaSource && metaSource['planetiler:osm:osmosisreplicationtime']
  };
  const buf = ecrireArchive(tuiles, { bbox: BBOX, minZoom: MIN_ZOOM, maxZoom: Math.min(MAX_ZOOM, entete.maxZoom), metadata });
  mkdirSync(path.dirname(SORTIE), { recursive: true });
  writeFileSync(SORTIE, buf);
  console.log(`Écrit ${SORTIE} : ${tuiles.length} tuiles, ${(buf.length / 1e6).toFixed(1)} Mo`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  principal().catch((e) => { console.error(e); process.exit(1); });
}
