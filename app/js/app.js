/* Ma voiture — retrouver sa voiture et vérifier ses secteurs d'abonnement résident TaM (Montpellier). */
import { calculerVerdict, texteVerdict, voisinsDe, secteurParId, idDe, nomDe, idsValides, NOMS_ZONE } from './verdict.js';
import { erreurSecteurs, erreurZones } from './donnees.js';
import { store, MAX_HISTO, chargerProfil, migrerV1, demanderPersistance, effacerDonneesPerso } from './stockage.js';
import { localiser, messageErreurGeo, estIOS } from './gps.js';
import * as carte from './carte.js';
import { VERSION } from './version.js';

// ---------- Constantes et petits outils ----------
const COULEURS_ZONE = { Jaune: '#f2c200', Orange: '#f07c00', Verte: '#2e9e4f', ZTCD: '#e0393e' };
const COULEUR_ETAT = { ok: '#10804a', limite: '#d68a00', hors: '#cf2a31', config: '#8a9098', inconnu: '#8a9098' };
const ICONE_ETAT = { ok: 'check', limite: 'alert', hors: 'x', config: 'question', inconnu: 'question' };
const NOM_ETAT = { ok: 'Dans le secteur', limite: 'Près de la limite', hors: 'Hors secteur', config: 'Secteurs non choisis', inconnu: 'Non vérifié' };
const P = {
  car: 'M5 17h14M5 17v-5l2.2-5.2A1.5 1.5 0 0 1 8.6 6h6.8a1.5 1.5 0 0 1 1.4.8L19 12v5M5 17v2M19 17v2M5 12h14M8 14.5h.01M16 14.5h.01',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  locate: 'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M2 12h3M19 12h3',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  x: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  alert: 'M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  question: 'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  route: 'M6 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 17V11a4 4 0 0 1 4-4h6M18 7v6a4 4 0 0 1-4 4H8',
  move: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',
  leave: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4',
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'
};
const ic = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- État ----------
migrerV1();
const etat = {
  profil: chargerProfil(),
  voiture: store.get('voiture', null),
  histo: (store.get('historique', []) || []).slice(0, MAX_HISTO),
  secteurs: null, zones: null, meta: null, origineDonnees: '',
  loc: null,    // localisation en cours { acc }
  verif: null,  // vérification sans enregistrer { pos, r }
  ajust: null,  // ajustement manuel { lng, lat }
  moi: null     // dernière position connue de l'utilisateur
};
const sauverProfil = () => store.set('profil', etat.profil);
const mesIds = () => idsValides(etat.profil.secteurs);
const verdictEn = (p) => calculerVerdict({ secteurs: etat.secteurs, zones: etat.zones, ids: mesIds(), lng: p.lng, lat: p.lat, precision: p.acc || 0 });

// ---------- Formatage ----------
const heure = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
function jour(t) {
  const d = new Date(t), n = new Date(), h = new Date(); h.setDate(n.getDate() - 1);
  if (d.toDateString() === n.toDateString()) return "aujourd'hui";
  if (d.toDateString() === h.toDateString()) return 'hier';
  return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
}
function depuis(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 1) return "à l'instant";
  if (m < 60) return `depuis ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `depuis ${h} h ${String(m % 60).padStart(2, '0')}`;
  return `depuis ${Math.floor(h / 24)} jours`;
}
const dateFr = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '?');

// ---------- Toast et modale ----------
let tToast;
function toast(msg, duree = 3200) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(tToast); tToast = setTimeout(() => t.classList.remove('on'), duree);
}
function modale(texte, { oui = 'OK', non = 'Annuler' } = {}) {
  return new Promise((res) => {
    $('#modal-txt').textContent = texte; $('#modal-oui').textContent = oui; $('#modal-non').textContent = non;
    $('#modal').hidden = false; $('#modal-oui').focus();
    const fin = (v) => { $('#modal').hidden = true; $('#modal-oui').onclick = $('#modal-non').onclick = null; res(v); };
    $('#modal-oui').onclick = () => fin(true);
    $('#modal-non').onclick = () => fin(false);
  });
}

// ---------- Données des secteurs (open data, copie livrée avec l'app) ----------
async function lireJSON(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
function appliquerDonnees(secteurs, zones, meta, origine) {
  etat.secteurs = secteurs; etat.zones = zones; etat.meta = meta; etat.origineDonnees = origine;
}
async function chargerDonnees() {
  // 1. Dernière copie valide gardée sur le téléphone : affichage immédiat, même hors connexion.
  const s0 = store.get('secteurs'), z0 = store.get('zones'), m0 = store.get('meta');
  if (s0 && !erreurSecteurs(s0)) appliquerDonnees(s0, z0 && !erreurZones(z0) ? z0 : null, m0, 'copie sur le téléphone');
  rendreTout();
  // 2. Fichiers publiés avec l'app (le service worker sert la copie en cache si pas de réseau).
  try {
    const [s, z, m] = await Promise.all([lireJSON('donnees/secteurs.json'), lireJSON('donnees/zones.json').catch(() => null), lireJSON('donnees/meta.json').catch(() => null)]);
    const err = erreurSecteurs(s);
    if (err) throw new Error(err);
    const zOk = z && !erreurZones(z);
    const nouveau = !m0 || !m || JSON.stringify(m.fichiers) !== JSON.stringify(m0.fichiers) || !s0;
    appliquerDonnees(s, zOk ? z : etat.zones, m || m0, 'open data');
    if (nouveau) { store.set('secteurs', s); if (zOk) store.set('zones', z); if (m) store.set('meta', m); }
  } catch (e) {
    if (!etat.secteurs) toast('Secteurs indisponibles pour le moment. Réessaie avec du réseau.');
  }
  verifierSecteursChoisis();
  rendreTout();
}
// Si les données ont changé et qu'un secteur choisi n'existe plus ou n'est plus voisin : on prévient.
function verifierSecteursChoisis() {
  if (!etat.secteurs) return;
  const [s1, s2] = etat.profil.secteurs;
  if (s1 && s2 && secteurParId(etat.secteurs, s1) && !voisinsDe(etat.secteurs, s1).some((f) => idDe(f) === s2)) {
    toast(`Attention : d'après les données à jour, le secteur 2 ne touche plus le secteur 1. Vérifie Compte.`, 6000);
  }
}

// ---------- Actions ----------
async function prendrePosition(options) {
  etat.loc = { acc: null };
  rendreFeuille();
  try {
    return await localiser({
      ...options,
      onProgres: (p) => { etat.loc = { acc: p.acc }; etat.moi = p; carte.placerMoi(p); rendreFeuille(); }
    });
  } finally {
    etat.loc = null;
  }
}

function enregistrerVoiture(pos) {
  const r = verdictEn(pos);
  etat.voiture = { lat: pos.lat, lng: pos.lng, acc: pos.acc, t: Date.now(), note: '' };
  store.set('voiture', etat.voiture);
  etat.histo.unshift({ t: etat.voiture.t, lat: pos.lat, lng: pos.lng, etat: r.etat, secteur: r.ici ? r.ici.nom : null, couleur: r.couleur || null, note: '' });
  etat.histo = etat.histo.slice(0, MAX_HISTO);
  store.set('historique', etat.histo);
  if (navigator.vibrate) navigator.vibrate(r.etat === 'ok' ? 40 : [80, 60, 80]);
  carte.centrer(pos.lng, pos.lat, 17);
  demanderPersistance();
}

async function seGarer() {
  if (etat.loc) return;
  etat.verif = null;
  try { enregistrerVoiture(await prendrePosition()); } catch (e) { toast(messageErreurGeo(e), 7000); }
  rendreTout();
}

async function verifierIci() {
  if (etat.loc) return;
  try {
    const pos = await prendrePosition();
    etat.verif = { pos, r: verdictEn(pos) };
    carte.centrer(pos.lng, pos.lat, 17);
  } catch (e) { toast(messageErreurGeo(e), 7000); }
  rendreTout();
}

async function repartir() {
  if (!(await modale("Tu as repris la voiture ? Sa position sera effacée (elle reste dans l'historique).", { oui: 'Oui, effacer' }))) return;
  etat.voiture = null; store.del('voiture'); rendreTout();
}

function majHistoVoiture() {
  const v = etat.voiture;
  const h = v && etat.histo.find((x) => x.t === v.t);
  if (!h) return;
  const r = verdictEn(v);
  Object.assign(h, { lat: v.lat, lng: v.lng, note: v.note || '', etat: r.etat, secteur: r.ici ? r.ici.nom : null, couleur: r.couleur || null });
  store.set('historique', etat.histo);
}

function ajuster() {
  etat.ajust = { lng: etat.voiture.lng, lat: etat.voiture.lat };
  carte.centrer(etat.voiture.lng, etat.voiture.lat, 18);
  rendreTout();
}
function validerAjust() {
  Object.assign(etat.voiture, { lat: etat.ajust.lat, lng: etat.ajust.lng, acc: 0, manuel: true });
  etat.ajust = null;
  store.set('voiture', etat.voiture);
  majHistoVoiture();
  rendreTout();
  toast('Position corrigée');
}

function lienItineraire(v) {
  const dest = `${v.lat.toFixed(6)},${v.lng.toFixed(6)}`;
  return estIOS()
    ? `https://maps.apple.com/?daddr=${dest}&dirflg=w`
    : `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=walking`;
}

async function afficherMoi({ silencieux = false } = {}) {
  try {
    const p = await localiser({ minimum: 0, maximum: 8000, cible: 30, onProgres: (q) => { etat.moi = q; carte.placerMoi(q); } });
    etat.moi = p; carte.placerMoi(p);
    if (etat.voiture && !etat.ajust) carte.cadrer([[etat.voiture.lng, etat.voiture.lat], [p.lng, p.lat]]);
    else carte.centrer(p.lng, p.lat, 17);
  } catch (e) { if (!silencieux) toast(messageErreurGeo(e), 7000); }
}

// ---------- Rendu : feuille du bas (ticket) ----------
function abonnementTermine() {
  const f = etat.profil.finAbo;
  if (!f) return null;
  const fin = new Date(f + 'T23:59:59');
  return isNaN(fin) || fin >= new Date() ? null : fin;
}
function bannieres() {
  let h = '';
  if (!mesIds().length) h += `<div class="banner off">${ic('question')}<span>Choisis les secteurs de ton abonnement dans <a href="#compte">Compte</a>.</span></div>`;
  const fin = abonnementTermine();
  if (fin) h += `<div class="banner lim">${ic('alert')}<span>Ton abonnement est terminé depuis le ${fin.toLocaleDateString('fr-FR')}. Pense à le renouveler.</span></div>`;
  return h;
}
function blocVerdict(r) {
  const t = texteVerdict(r);
  return `<div class="verdict v-${r.etat}"><div class="rond">${ic(ICONE_ETAT[r.etat])}</div>
    <div><h3>${esc(t.titre)}</h3><p>${esc(t.detail)}</p></div></div>`;
}
function ligneIci(r) {
  const parts = [];
  if (r.ici) parts.push(`Ici : <b>secteur ${esc(r.ici.nom)}</b>`);
  else if (etat.secteurs) parts.push('Ici : <b>hors secteur résident</b>');
  if (r.couleur) parts.push(`<span><i class="pastille" style="background:${COULEURS_ZONE[r.couleur] || '#888'}"></i>${esc(NOMS_ZONE[r.couleur] || r.couleur)}</span>`);
  else if (r.couleur === null) parts.push('Pas de stationnement payant ici');
  return parts.map((x) => `<span>${x}</span>`).join('');
}
function rendreFeuille() {
  const v = etat.voiture;
  let h = bannieres();
  if (etat.loc) {
    h += `<div class="ticket"><div class="verdict v-vide"><div class="rond"><div class="spin"></div></div>
      <div><h3>Localisation…</h3><p>${etat.loc.acc ? 'Précision actuelle ±' + etat.loc.acc + ' m' : 'Recherche du signal GPS'}</p></div></div></div>`;
  } else if (etat.ajust) {
    const r = verdictEn({ ...etat.ajust, acc: 0 });
    h += `<div class="ticket">${blocVerdict(r)}<hr class="perfo">
      <p class="meta">${ligneIci(r)}</p>
      <p class="meta">Fais glisser le repère de la voiture à son emplacement exact.</p>
      <div class="row"><button class="btn ghost" data-a="annuler-ajust" type="button">Annuler</button>
      <button class="btn primary grow" data-a="valider-ajust" type="button">Valider</button></div></div>`;
  } else if (etat.verif) {
    const { pos, r } = etat.verif;
    h += `<div class="ticket">${blocVerdict(r)}<hr class="perfo">
      <p class="meta">${ligneIci(r)}<span>±${pos.acc} m</span></p>
      <div class="row"><button class="btn ghost${v ? ' grow' : ''}" data-a="fermer-verif" type="button">Fermer</button>
      ${v ? '' : `<button class="btn primary grow" data-a="garer-ici" type="button">${ic('pin')} Je me gare ici</button>`}</div></div>`;
  } else if (v) {
    const r = verdictEn(v);
    const prec = v.manuel ? 'position ajustée' : v.acc ? `±${v.acc} m` : '';
    const auto = [etat.profil.vehicule, etat.profil.plaque].filter(Boolean).map(esc).join(' · ');
    h += `<div class="ticket">${auto ? `<p class="meta"><b>${auto}</b></p>` : ''}${blocVerdict(r)}<hr class="perfo">
      <p class="meta">${ligneIci(r)}</p>
      <p class="meta"><span>Garée <b>${esc(jour(v.t))} à ${heure(v.t)}</b></span><span id="depuis">${depuis(Date.now() - v.t)}</span>${prec ? `<span>${prec}</span>` : ''}</p>
      <input class="note" id="note" type="text" maxlength="80" placeholder="Note : niveau, n° de place, rue…" value="${esc(v.note)}" aria-label="Note">
      <div class="actions">
        <a class="act prim" href="${lienItineraire(v)}" target="_blank" rel="noopener noreferrer">${ic('route')}Itinéraire</a>
        <button class="act" data-a="ajuster" type="button">${ic('move')}Ajuster</button>
        <button class="act" data-a="repartir" type="button">${ic('leave')}Repartir</button>
      </div>
      <button class="btn link" data-a="verifier" type="button">Vérifier ma position sans enregistrer</button></div>`;
  } else {
    const salut = etat.profil.prenom ? `Bonjour ${esc(etat.profil.prenom)} ! ` : '';
    h += `<div class="ticket" style="--notch:112px"><div class="verdict v-vide"><div class="rond">${ic('car')}</div>
      <div><h3>Aucune voiture garée</h3><p>${salut}Quand tu te gares, appuie ci-dessous : la position est enregistrée et ton secteur vérifié.</p></div></div>
      <hr class="perfo">
      <button class="btn primary big" data-a="garer" type="button">${ic('pin')} Je me gare ici</button>
      <button class="btn link" data-a="verifier" type="button">Vérifier ma position sans enregistrer</button></div>`;
  }
  $('#sheet').innerHTML = h;
}

function rendreCarte() {
  carte.majSecteurs(etat.secteurs, mesIds());
  const v = etat.ajust || etat.voiture;
  if (!v) { carte.retirerVoiture(); return; }
  const r = verdictEn({ ...v, acc: etat.ajust ? 0 : v.acc });
  carte.placerVoiture(v, COULEUR_ETAT[r.etat], {
    mobile: !!etat.ajust,
    onDeplace: (lng, lat) => {
      etat.ajust = { lng, lat };
      rendreFeuille();
      carte.couleurVoiture(COULEUR_ETAT[verdictEn({ lng, lat, acc: 0 }).etat]);
    }
  });
}

// ---------- Rendu : historique ----------
function rendreHisto() {
  $('#nb-histo').textContent = MAX_HISTO;
  const ul = $('#histo');
  if (!etat.histo.length) { ul.innerHTML = '<li class="vide">Aucun stationnement pour l\'instant.</li>'; return; }
  ul.innerHTML = etat.histo.map((x) => `<li>
    <span class="dot" style="background:${COULEUR_ETAT[x.etat] || '#8a9098'}" aria-hidden="true"></span>
    <span><span class="t">${esc(jour(x.t))} à ${heure(x.t)}</span> · ${esc(NOM_ETAT[x.etat] || '')}<br>
    <span class="s">${x.secteur ? 'Secteur ' + esc(x.secteur) : 'Hors secteur résident'}${x.couleur ? ' · ' + esc(NOMS_ZONE[x.couleur] || x.couleur) : ''}${x.note ? ' · ' + esc(x.note) : ''}</span></span></li>`).join('');
}

// ---------- Rendu : compte ----------
function optionsSecteurs(liste, choisi) {
  let h = liste.map((f) => `<option value="${esc(idDe(f))}"${idDe(f) === choisi ? ' selected' : ''}>${esc(nomDe(f))}</option>`).join('');
  if (choisi && !liste.some((f) => idDe(f) === choisi)) h += `<option value="${esc(choisi)}" selected>Secteur ${esc(choisi)} (absent des données)</option>`;
  return h;
}
function rendreCompte() {
  const p = etat.profil;
  for (const [id, k] of [['#f-prenom', 'prenom'], ['#f-vehicule', 'vehicule'], ['#f-plaque', 'plaque'], ['#f-fin', 'finAbo']]) {
    if (document.activeElement !== $(id)) $(id).value = p[k] || '';
  }
  const [s1, s2] = p.secteurs;
  const s1Sel = $('#f-secteur1'), s2Sel = $('#f-secteur2');
  if (!etat.secteurs) {
    s1Sel.innerHTML = '<option>Chargement des secteurs…</option>'; s1Sel.disabled = true;
    s2Sel.innerHTML = '<option></option>'; s2Sel.disabled = true;
  } else {
    const tous = etat.secteurs.features.slice().sort((a, b) => nomDe(a).localeCompare(nomDe(b), 'fr'));
    s1Sel.disabled = false;
    s1Sel.innerHTML = '<option value="">— Choisir —</option>' + optionsSecteurs(tous, s1);
    const voisins = s1 ? voisinsDe(etat.secteurs, s1) : [];
    const vide = !s1 ? "Choisis d'abord le secteur 1" : voisins.length ? 'Aucun' : 'Aucun secteur voisin';
    s2Sel.innerHTML = `<option value="">${vide}</option>` + optionsSecteurs(voisins, s2);
    s2Sel.disabled = !s1 || (!voisins.length && !s2);
  }
  const noms = mesIds().map((id) => { const f = secteurParId(etat.secteurs, id); return f ? nomDe(f) : `n° ${id}`; });
  $('#resume-secteurs').textContent = noms.length
    ? `Stationnement résident autorisé : ${noms.length > 1 ? 'secteurs ' + noms.join(' et ') : 'secteur ' + noms[0]}`
    : 'Aucun secteur choisi';
  const fin = abonnementTermine();
  $('#msg-fin').hidden = !fin;
  if (fin) $('#msg-fin').textContent = `Abonnement terminé depuis le ${fin.toLocaleDateString('fr-FR')}.`;
  const m = etat.meta && etat.meta.fichiers && etat.meta.fichiers['secteurs.json'];
  $('#etat-donnees').innerHTML = etat.secteurs
    ? `<b>${etat.secteurs.features.length} secteurs</b>${etat.zones ? ' et zones de couleur' : ''} · ${esc(etat.origineDonnees)}` +
      (m ? `<br>Données du ${dateFr(m.modifie_le)}, vérifiées le ${dateFr(m.verifie_le)}` : '')
    : '<b>Secteurs non chargés.</b> Ouvre l’app une fois avec du réseau.';
  $('#version').textContent = VERSION;
}

// ---------- Navigation ----------
const VUES = ['carte', 'historique', 'compte'];
function ouvrir(vue) {
  if (!VUES.includes(vue)) vue = 'carte';
  for (const x of VUES) $('#v-' + x).hidden = x !== vue;
  document.querySelectorAll('.tabs a').forEach((a) => (a.dataset.tab === vue ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (vue === 'carte') setTimeout(carte.redimensionner, 0);
}
function rendreTout() {
  rendreCarte(); rendreFeuille(); rendreCompte(); rendreHisto();
}

// ---------- Évènements ----------
document.querySelectorAll('[data-icon]').forEach((e) => { e.innerHTML = ic(e.dataset.icon); });
$('#btn-moi').innerHTML = ic('locate');

$('#sheet').addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a;
  if (a === 'garer') seGarer();
  else if (a === 'verifier') verifierIci();
  else if (a === 'fermer-verif') { etat.verif = null; rendreFeuille(); }
  else if (a === 'garer-ici') { const { pos } = etat.verif; etat.verif = null; enregistrerVoiture(pos); rendreTout(); }
  else if (a === 'ajuster') ajuster();
  else if (a === 'valider-ajust') validerAjust();
  else if (a === 'annuler-ajust') { etat.ajust = null; rendreTout(); }
  else if (a === 'repartir') repartir();
});
$('#sheet').addEventListener('input', (e) => {
  if (e.target.id !== 'note' || !etat.voiture) return;
  etat.voiture.note = e.target.value;
  store.set('voiture', etat.voiture);
  majHistoVoiture();
});
$('#btn-moi').addEventListener('click', () => afficherMoi());

for (const [id, k] of [['#f-prenom', 'prenom'], ['#f-vehicule', 'vehicule'], ['#f-plaque', 'plaque']]) {
  $(id).addEventListener('input', (e) => { etat.profil[k] = e.target.value.trim(); sauverProfil(); });
}
$('#f-plaque').addEventListener('change', (e) => { e.target.value = e.target.value.toUpperCase(); etat.profil.plaque = e.target.value.trim(); sauverProfil(); });
$('#f-fin').addEventListener('change', (e) => { etat.profil.finAbo = e.target.value; sauverProfil(); rendreTout(); });
$('#f-secteur1').addEventListener('change', (e) => {
  const s1 = e.target.value, s2 = etat.profil.secteurs[1];
  etat.profil.secteurs[0] = s1;
  if (s2 && (!s1 || !voisinsDe(etat.secteurs, s1).some((f) => idDe(f) === s2))) {
    etat.profil.secteurs[1] = '';
    toast(`Secteur 2 retiré : il ne touche pas ${s1 ? nomDe(secteurParId(etat.secteurs, s1)) : 'le secteur 1'}.`);
  } else toast('Secteurs enregistrés');
  sauverProfil(); rendreTout();
});
$('#f-secteur2').addEventListener('change', (e) => { etat.profil.secteurs[1] = e.target.value; sauverProfil(); rendreTout(); toast('Secteurs enregistrés'); });
$('#btn-effacer').addEventListener('click', async () => {
  if (!(await modale("Effacer ton profil, la position de la voiture et l'historique de ce téléphone ? C'est définitif.", { oui: 'Tout effacer' }))) return;
  effacerDonneesPerso();
  etat.profil = chargerProfil(); etat.voiture = null; etat.histo = []; etat.verif = null; etat.ajust = null;
  rendreTout(); toast('Données effacées');
});

const reseau = () => { $('#hors-ligne').hidden = navigator.onLine; };
window.addEventListener('online', reseau); window.addEventListener('offline', reseau); reseau();
window.addEventListener('hashchange', () => ouvrir(location.hash.slice(1)));
setInterval(() => { const d = $('#depuis'); if (d && etat.voiture) d.textContent = depuis(Date.now() - etat.voiture.t); }, 30000);

// ---------- Démarrage ----------
const v0 = etat.voiture;
carte.creerCarte($('#map'), v0 ? { centre: [v0.lng, v0.lat], zoom: 17 } : {});
ouvrir(location.hash.slice(1));
rendreTout();
chargerDonnees();
if (v0 && location.hash.slice(1) !== 'compte') afficherMoi({ silencieux: true }); // voiture + ma position

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('sw.js').then(async () => {
    const reg = await navigator.serviceWorker.ready;
    if (reg.active) reg.active.postMessage('carte'); // garde le plan complet pour le hors-ligne
  }).catch(() => { /* l'app marche aussi sans */ });
}
window.__mv = { etat, verdictEn };
