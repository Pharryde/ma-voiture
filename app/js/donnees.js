/* Validation des fichiers open data TaM (utilisée par l'app et par le script de mise à jour). */

const BOITE_MONTPELLIER = [3.6, 43.4, 4.2, 43.8];
export const ZONES_CONNUES = ['Jaune', 'Orange', 'Verte', 'ZTCD'];

function anneauValide(a) {
  if (!Array.isArray(a) || a.length < 4) return false;
  for (const c of a) {
    if (!Array.isArray(c) || c.length < 2) return false;
    const [x, y] = c;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    if (x < BOITE_MONTPELLIER[0] || x > BOITE_MONTPELLIER[2] || y < BOITE_MONTPELLIER[1] || y > BOITE_MONTPELLIER[3]) return false;
  }
  return true;
}

function geometrieValide(g) {
  if (!g) return false;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : null;
  return Array.isArray(polys) && polys.length > 0 && polys.every((p) => Array.isArray(p) && p.length > 0 && p.every(anneauValide));
}

const collection = (d) => d && d.type === 'FeatureCollection' && Array.isArray(d.features);

/** Fichier TAM_MMM_SecteursStationnement.json : renvoie un message d'erreur, ou null si valide. */
export function erreurSecteurs(d, { minimum = 10 } = {}) {
  if (!collection(d)) return 'pas une FeatureCollection GeoJSON';
  if (d.features.length < minimum) return `seulement ${d.features.length} secteurs`;
  const ids = new Set();
  for (const f of d.features) {
    const p = f && f.properties;
    if (!p || p.sector_id == null || String(p.sector_id).trim() === '') return 'secteur sans sector_id';
    if (typeof p.name !== 'string' || !p.name.trim()) return `secteur ${p.sector_id} sans nom`;
    if (ids.has(String(p.sector_id))) return `sector_id ${p.sector_id} en double`;
    ids.add(String(p.sector_id));
    if (!geometrieValide(f.geometry)) return `géométrie invalide pour ${p.name}`;
  }
  return null;
}

/** Fichier TAM_MMM_ZoneStationnement.json : renvoie un message d'erreur, ou null si valide. */
export function erreurZones(d) {
  if (!collection(d)) return 'pas une FeatureCollection GeoJSON';
  for (const f of d.features) {
    const z = f && f.properties && f.properties.zone;
    if (!ZONES_CONNUES.includes(z)) return `zone inconnue : ${z}`;
    if (!geometrieValide(f.geometry)) return `géométrie invalide pour la zone ${z}`;
  }
  for (const z of ['Jaune', 'Orange', 'Verte']) {
    if (!d.features.some((f) => f.properties.zone === z)) return `zone ${z} absente`;
  }
  return null;
}
