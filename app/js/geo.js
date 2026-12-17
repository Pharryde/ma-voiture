/* Calculs géographiques purs (sans dépendance), utilisés par l'app et par les tests.
   Coordonnées GeoJSON en WGS84 : [longitude, latitude].
   Les distances sont calculées dans un repère local en mètres (projection
   équirectangulaire) : l'erreur reste négligeable à l'échelle d'une ville. */

const M_PAR_DEG_LAT = 110540;
const mParDegLng = (lat) => 111320 * Math.cos((lat * Math.PI) / 180);

/** Liste des polygones d'une géométrie : chaque polygone = [anneau extérieur, ...trous]. */
export function polygones(g) {
  if (!g) return [];
  if (g.type === 'Polygon') return [g.coordinates];
  if (g.type === 'MultiPolygon') return g.coordinates;
  return [];
}

// Lancer de rayon sur un anneau [[lng, lat], ...]
function dansAnneau(anneau, x, y) {
  let dedans = false;
  for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) {
    const xi = anneau[i][0], yi = anneau[i][1], xj = anneau[j][0], yj = anneau[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dedans = !dedans;
  }
  return dedans;
}

function dansPolygone(poly, x, y) {
  if (!poly.length || !dansAnneau(poly[0], x, y)) return false;
  for (let k = 1; k < poly.length; k++) if (dansAnneau(poly[k], x, y)) return false; // dans un trou
  return true;
}

/** Le point (lng, lat) est-il dans la géométrie (Polygon ou MultiPolygon, trous compris) ? */
export function contient(g, lng, lat) {
  for (const p of polygones(g)) if (dansPolygone(p, lng, lat)) return true;
  return false;
}

/** Boîte englobante [minLng, minLat, maxLng, maxLat] d'une géométrie. */
export function boite(g) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of polygones(g)) for (const c of p[0]) {
    if (c[0] < b[0]) b[0] = c[0]; if (c[1] < b[1]) b[1] = c[1];
    if (c[0] > b[2]) b[2] = c[0]; if (c[1] > b[3]) b[3] = c[1];
  }
  return b;
}

/** Tous les segments de bord (anneaux extérieurs et trous) : [lng1, lat1, lng2, lat2]. */
export function segments(g) {
  const s = [];
  for (const p of polygones(g)) for (const a of p) {
    for (let i = 0; i < a.length - 1; i++) s.push([a[i][0], a[i][1], a[i + 1][0], a[i + 1][1]]);
  }
  return s;
}

/** Distance (m) du point (lng, lat) au segment [lng1, lat1, lng2, lat2]. */
export function distanceSegment(seg, lng, lat) {
  const kx = mParDegLng(lat), ky = M_PAR_DEG_LAT;
  const ax = (seg[0] - lng) * kx, ay = (seg[1] - lat) * ky;
  const bx = (seg[2] - lng) * kx, by = (seg[3] - lat) * ky;
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  let t = l2 ? -(ax * dx + ay * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(ax + t * dx, ay + t * dy);
}

/** Distance (m) du point à la liste de segments la plus proche (Infinity si liste vide). */
export function distanceAuxSegments(segs, lng, lat) {
  let best = Infinity;
  for (const s of segs) { const d = distanceSegment(s, lng, lat); if (d < best) best = d; }
  return best;
}

/** Distance (m) du point au bord le plus proche d'une géométrie (trous compris). */
export function distanceBord(g, lng, lat) {
  return distanceAuxSegments(segments(g), lng, lat);
}

/**
 * Bords de la réunion de plusieurs géométries : les morceaux de bord qui séparent
 * l'intérieur de la réunion de l'extérieur. Une limite commune entre deux de ces
 * géométries (intérieur des deux côtés) n'est PAS un bord.
 * Chaque bord est découpé en morceaux d'au plus `pas` mètres ; un morceau est gardé
 * si un des deux points situés à `ecart` mètres de part et d'autre est hors de la réunion.
 * Retourne des segments [lng1, lat1, lng2, lat2] (morceaux consécutifs fusionnés).
 */
export function bordsDeLaReunion(geoms, { pas = 2, ecart = 1 } = {}) {
  const dansReunion = (lng, lat) => geoms.some((g) => contient(g, lng, lat));
  const sortie = [];
  for (const g of geoms) {
    for (const [x1, y1, x2, y2] of segments(g)) {
      const latM = (y1 + y2) / 2, kx = mParDegLng(latM), ky = M_PAR_DEG_LAT;
      const dxm = (x2 - x1) * kx, dym = (y2 - y1) * ky, L = Math.hypot(dxm, dym);
      if (!L) continue;
      const n = Math.max(1, Math.ceil(L / pas));
      // normale unitaire en mètres, reconvertie en degrés
      const nx = (-dym / L) * ecart / kx, ny = (dxm / L) * ecart / ky;
      let debut = -1;
      for (let k = 0; k <= n; k++) {
        let expose = false;
        if (k < n) {
          const t = (k + 0.5) / n, mx = x1 + t * (x2 - x1), my = y1 + t * (y2 - y1);
          expose = !dansReunion(mx + nx, my + ny) || !dansReunion(mx - nx, my - ny);
        }
        if (expose && debut < 0) debut = k;
        if (!expose && debut >= 0) {
          const t0 = debut / n, t1 = k / n;
          sortie.push([x1 + t0 * (x2 - x1), y1 + t0 * (y2 - y1), x1 + t1 * (x2 - x1), y1 + t1 * (y2 - y1)]);
          debut = -1;
        }
      }
    }
  }
  return sortie;
}

/**
 * Longueur (m) de bord que deux géométries ont en commun, à `tolerance` mètres près.
 * Mesurée en échantillonnant le bord de a tous les `pas` mètres.
 */
export function longueurCommune(a, b, { tolerance = 2, pas = 5 } = {}) {
  const ba = boite(a), bb = boite(b);
  const marge = tolerance / 80000; // ≈ tolérance en degrés, large
  if (ba[0] > bb[2] + marge || bb[0] > ba[2] + marge || ba[1] > bb[3] + marge || bb[1] > ba[3] + marge) return 0;
  const segB = segments(b);
  let total = 0;
  for (const [x1, y1, x2, y2] of segments(a)) {
    const kx = mParDegLng((y1 + y2) / 2);
    const L = Math.hypot((x2 - x1) * kx, (y2 - y1) * M_PAR_DEG_LAT);
    if (!L) continue;
    const n = Math.max(1, Math.ceil(L / pas));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      if (distanceAuxSegments(segB, x1 + t * (x2 - x1), y1 + t * (y2 - y1)) <= tolerance) total += L / n;
    }
  }
  return total;
}

/** Deux secteurs sont voisins (limitrophes) s'ils partagent au moins `longueurMin` mètres de limite. */
export function sontVoisins(a, b, { tolerance = 2, longueurMin = 25 } = {}) {
  return longueurCommune(a, b, { tolerance }) >= longueurMin;
}
