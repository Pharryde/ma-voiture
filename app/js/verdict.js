/* Verdict « suis-je dans mes secteurs ? » — fonctions pures, testées dans tests/. */
import { contient, bordsDeLaReunion, distanceAuxSegments, sontVoisins } from './geo.js';

export const MARGE_MIN = 15; // mètres

export const NOMS_ZONE = {
  Jaune: 'Zone jaune (5 h max)',
  Orange: 'Zone orange (7 h max)',
  Verte: 'Zone verte (10 h max)',
  ZTCD: 'Zone rouge (30 min gratuites)'
};

export const idDe = (f) => String(f.properties.sector_id);
export const nomDe = (f) => f.properties.name;

export function secteurParId(secteurs, id) {
  return (secteurs && secteurs.features.find((f) => idDe(f) === String(id))) || null;
}

/** Secteur résident qui contient le point, ou null. */
export function secteurIci(secteurs, lng, lat) {
  return (secteurs && secteurs.features.find((f) => contient(f.geometry, lng, lat))) || null;
}

/** Zone de couleur au point : 'Jaune' | 'Orange' | 'Verte' | 'ZTCD' | null (non payant). undefined si zones absentes. */
export function zoneIci(zones, lng, lat) {
  if (!zones) return undefined;
  const f = zones.features.find((z) => contient(z.geometry, lng, lat));
  return f ? f.properties.zone : null;
}

// Les bords de la réunion de mes secteurs ne changent que si les données ou les secteurs changent.
const cacheBords = new WeakMap();
export function bordsDeMesSecteurs(secteurs, feats) {
  let parCle = cacheBords.get(secteurs);
  if (!parCle) { parCle = new Map(); cacheBords.set(secteurs, parCle); }
  const cle = feats.map(idDe).sort().join('|');
  if (!parCle.has(cle)) parCle.set(cle, bordsDeLaReunion(feats.map((f) => f.geometry)));
  return parCle.get(cle);
}

/** Identifiants choisis, sans vide ni doublon. */
export const idsValides = (ids) => (ids || []).map((x) => (x == null ? '' : String(x))).filter((x, i, a) => x && a.indexOf(x) === i);

/**
 * Calcule le verdict pour une position.
 * @returns {{etat: 'ok'|'limite'|'hors'|'config'|'inconnu', ici: {id, nom}|null, couleur, distance, marge, dedans, noms, precision}}
 *  - ok      : dans un de mes secteurs, à plus de `marge` d'une limite
 *  - limite  : à moins de `marge` = max(15 m, précision GPS) d'une limite de mes secteurs
 *              (la limite commune entre mes secteurs ne compte pas)
 *  - hors    : hors de mes secteurs, au-delà de la marge
 */
export function calculerVerdict({ secteurs, zones, ids, lng, lat, precision = 0 }) {
  const f = secteurIci(secteurs, lng, lat);
  const base = {
    ici: f ? { id: idDe(f), nom: nomDe(f) } : null,
    couleur: zoneIci(zones, lng, lat),
    precision: Math.round(precision || 0)
  };
  const choisis = idsValides(ids);
  if (!choisis.length) return { ...base, etat: 'config' };
  const mes = choisis.map((id) => secteurParId(secteurs, id)).filter(Boolean);
  if (!mes.length) return { ...base, etat: 'inconnu' };
  const dedans = mes.some((m) => contient(m.geometry, lng, lat));
  const distance = distanceAuxSegments(bordsDeMesSecteurs(secteurs, mes), lng, lat);
  const marge = Math.max(MARGE_MIN, Math.round(precision || 0));
  const etat = distance <= marge ? 'limite' : dedans ? 'ok' : 'hors';
  return { ...base, etat, dedans, distance, marge, noms: mes.map(nomDe) };
}

export function formatDistance(m) {
  if (!Number.isFinite(m)) return '?';
  if (m >= 1000) return `${(m / 1000).toFixed(1).replace('.', ',')} km`;
  return `${Math.round(m)} m`;
}

const liste = (noms) => (noms.length > 1 ? noms.slice(0, -1).join(', ') + ' et ' + noms[noms.length - 1] : noms[0] || '');
const tesSecteurs = (noms) => `${noms.length > 1 ? 'tes secteurs' : 'ton secteur'} ${liste(noms)}`;

/** Textes affichés pour un verdict : { titre, detail }. */
export function texteVerdict(r) {
  const faible = r.precision > 50 ? ` Précision GPS faible (±${r.precision} m).` : '';
  switch (r.etat) {
    case 'ok':
      return { titre: 'Dans ton secteur', detail: `Secteur ${r.ici ? r.ici.nom : liste(r.noms)}, à ${formatDistance(r.distance)} de la limite.` };
    case 'limite':
      return {
        titre: 'Près de la limite',
        detail: (r.dedans
          ? `Secteur ${r.ici ? r.ici.nom : liste(r.noms)}, mais à ${formatDistance(r.distance)} de la limite.`
          : `Tu sembles juste à l'extérieur, à ${formatDistance(r.distance)} de ${tesSecteurs(r.noms)}.`) +
          ` C'est dans la marge d'erreur (${r.marge} m) : vérifie les panneaux.` + faible
      };
    case 'hors':
      return {
        titre: 'Hors de ton secteur',
        detail: `${r.ici ? `Ici c'est le secteur ${r.ici.nom}` : 'Ici tu es hors des secteurs résidents'}, à ${formatDistance(r.distance)} de ${tesSecteurs(r.noms)}.` + faible
      };
    case 'config':
      return { titre: 'Choisis tes secteurs', detail: "Indique les secteurs de ton abonnement dans Compte pour que l'app vérifie." };
    default:
      return { titre: 'Vérification impossible', detail: 'Les secteurs TaM ne sont pas chargés.' };
  }
}

// ---------- Secteurs voisins (pour le menu « Secteur 2 ») ----------
const cacheVoisins = new WeakMap();
/** Secteurs limitrophes du secteur `id`, triés par nom. */
export function voisinsDe(secteurs, id) {
  if (!secteurs) return [];
  let parId = cacheVoisins.get(secteurs);
  if (!parId) { parId = new Map(); cacheVoisins.set(secteurs, parId); }
  const cle = String(id);
  if (!parId.has(cle)) {
    const a = secteurParId(secteurs, cle);
    parId.set(cle, a
      ? secteurs.features.filter((b) => b !== a && sontVoisins(a.geometry, b.geometry)).sort((x, y) => nomDe(x).localeCompare(nomDe(y), 'fr'))
      : []);
  }
  return parId.get(cle);
}
