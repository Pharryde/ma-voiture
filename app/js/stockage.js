/* Stockage local : tout reste sur le téléphone (localStorage), rien n'est envoyé ailleurs. */
const PREFIXE = 'mv2.';
export const MAX_HISTO = 7;

export const store = {
  get(k, defaut = null) {
    try { const v = localStorage.getItem(PREFIXE + k); return v == null ? defaut : JSON.parse(v); } catch { return defaut; }
  },
  set(k, v) {
    try { localStorage.setItem(PREFIXE + k, JSON.stringify(v)); return true; } catch { return false; }
  },
  del(k) { try { localStorage.removeItem(PREFIXE + k); } catch { /* rien */ } }
};

const PROFIL_VIDE = { prenom: '', vehicule: '', plaque: '', secteurs: ['', ''], finAbo: '' };

export function chargerProfil() {
  const brut = store.get('profil', {}) || {};
  const p = { ...PROFIL_VIDE, ...brut };
  const s = Array.isArray(brut.secteurs) ? brut.secteurs : [];
  p.secteurs = [String(s[0] || ''), String(s[1] || '')];
  return p;
}

/** Reprend les données de la première version (clés « mv. ») une seule fois. */
export function migrerV1() {
  try {
    if (localStorage.getItem(PREFIXE + 'migre')) return;
    const ancien = (k) => { try { return JSON.parse(localStorage.getItem('mv.' + k)); } catch { return null; } };
    const p = ancien('profil');
    if (p && !store.get('profil')) {
      store.set('profil', {
        prenom: p.prenom || '', vehicule: p.vehicule || '', plaque: p.plaque || '', finAbo: p.finAbo || '',
        secteurs: Array.isArray(p.secteurs) ? p.secteurs : [p.secteurId || '', '']
      });
    }
    const v = ancien('voiture');
    if (v && Number.isFinite(v.lat) && !store.get('voiture')) store.set('voiture', { lat: v.lat, lng: v.lng, acc: v.acc || 0, t: v.t || Date.now(), note: v.note || '', manuel: !!v.manuel });
    const h = ancien('historique');
    if (Array.isArray(h) && !store.get('historique')) {
      store.set('historique', h.slice(0, MAX_HISTO).map((x) => ({ t: x.t, lat: x.lat, lng: x.lng, etat: x.etat, secteur: x.ici || null, couleur: null, note: x.note || '' })));
    }
    for (const k of ['profil', 'voiture', 'historique', 'secteurs', 'zones']) localStorage.removeItem('mv.' + k);
    localStorage.setItem(PREFIXE + 'migre', '1');
  } catch { /* rien */ }
}

/** Demande au navigateur de ne pas effacer les données de l'app quand le téléphone manque de place. */
export async function demanderPersistance() {
  try {
    if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch { /* pas grave */ }
}

/** Efface profil, voiture et historique (les données open data et la carte, publiques, restent en cache). */
export function effacerDonneesPerso() {
  for (const k of ['profil', 'voiture', 'historique']) store.del(k);
}
