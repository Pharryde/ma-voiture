// Télécharge les secteurs résidents et les zones de stationnement TaM depuis l'open data
// de Montpellier Méditerranée Métropole (licence ODbL), les vérifie et les range dans app/donnees/.
// Si un téléchargement échoue ou si le fichier reçu est invalide, la copie précédente est gardée :
// l'app continue de fonctionner avec les dernières données valides.
//
// Usage : node outils/maj-donnees.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { erreurSecteurs, erreurZones } from '../app/js/donnees.js';

const BASE = 'https://data.montpellier3m.fr/sites/default/files/ressources/';
const DOSSIER = fileURLToPath(new URL('../app/donnees/', import.meta.url));
const FICHIERS = [
  { nom: 'secteurs.json', source: 'TAM_MMM_SecteursStationnement.json', erreur: erreurSecteurs },
  { nom: 'zones.json', source: 'TAM_MMM_ZoneStationnement.json', erreur: erreurZones }
];
const PAGE = 'https://data.montpellier3m.fr/dataset/stationnement-payant-en-voirie-montpellier';

const arrondir = (v) => (Array.isArray(v) ? v.map(arrondir) : typeof v === 'number' ? Math.round(v * 1e7) / 1e7 : v);
function nettoyer(d) {
  return {
    type: 'FeatureCollection',
    features: d.features.map((f) => ({
      type: 'Feature',
      properties: f.properties,
      geometry: { type: f.geometry.type, coordinates: arrondir(f.geometry.coordinates) }
    }))
  };
}
const empreinte = (texte) => createHash('sha256').update(texte).digest('hex').slice(0, 16);

async function telecharger(url) {
  let derniere;
  for (let essai = 1; essai <= 3; essai++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { 'User-Agent': 'ma-voiture (app perso, mise a jour hebdomadaire)' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return JSON.parse(await r.text());
    } catch (e) {
      derniere = e;
      await new Promise((ok) => setTimeout(ok, 2000 * essai));
    }
  }
  throw derniere;
}

const lire = (chemin, defaut) => { try { return JSON.parse(readFileSync(chemin, 'utf8')); } catch { return defaut; } };

async function principal() {
  mkdirSync(DOSSIER, { recursive: true });
  const cheminMeta = DOSSIER + 'meta.json';
  const ancienne = lire(cheminMeta, {});
  const maintenant = new Date().toISOString();
  const meta = {
    source: 'Montpellier Méditerranée Métropole / TaM, open data « Stationnement payant en voirie à Montpellier »',
    page: PAGE,
    licence: 'ODbL 1.0 (Open Database License)',
    licence_url: 'https://opendatacommons.org/licenses/odbl/1-0/',
    fichiers: {}
  };
  let alertes = 0;
  for (const f of FICHIERS) {
    const chemin = DOSSIER + f.nom;
    const prec = (ancienne.fichiers && ancienne.fichiers[f.nom]) || {};
    try {
      const brut = await telecharger(BASE + f.source);
      const err = f.erreur(brut);
      if (err) throw new Error('fichier invalide : ' + err);
      const texte = JSON.stringify(nettoyer(brut));
      const emp = empreinte(texte);
      const change = !existsSync(chemin) || emp !== prec.empreinte;
      if (change) writeFileSync(chemin, texte);
      meta.fichiers[f.nom] = {
        source: BASE + f.source,
        entites: brut.features.length,
        empreinte: emp,
        modifie_le: change ? maintenant : prec.modifie_le || maintenant,
        verifie_le: maintenant
      };
      console.log(`${f.nom} : ${change ? 'MIS À JOUR' : 'inchangé'} (${brut.features.length} entités)`);
    } catch (e) {
      alertes++;
      meta.fichiers[f.nom] = { ...prec, derniere_erreur: `${maintenant} : ${e.message}` };
      console.log(`::warning::${f.nom} non mis à jour (${e.message}). La copie précédente est gardée.`);
      if (!existsSync(chemin)) { console.error(`Aucune copie de ${f.nom} : impossible de continuer.`); process.exit(1); }
    }
  }
  writeFileSync(cheminMeta, JSON.stringify(meta, null, 2) + '\n');
  if (alertes) console.log(`${alertes} fichier(s) non mis à jour.`);
}

principal().catch((e) => { console.error(e); process.exit(1); });
