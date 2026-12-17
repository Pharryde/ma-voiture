/* Carte : MapLibre + extrait OpenStreetMap de Montpellier servi par l'app elle-même (aucun serveur de tuiles tiers). */
import * as maplibregl from '../vendor/maplibre-gl/maplibre-gl.mjs';

const BASE = new URL('.', location.href).href; // dossier de la page (ex. https://pseudo.github.io/ma-voiture/)
const CARTE = BASE + 'carte/montpellier.pmtiles';
export const CENTRE = [3.8767, 43.6108];
const LIMITES = [[3.72, 43.52], [4.03, 43.70]];

const sombre = matchMedia('(prefers-color-scheme: dark)');
const theme = () => (sombre.matches ? 'dark' : 'light');
const accent = () => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#1f5eff';

let map = null;
let donneesSecteurs = { type: 'FeatureCollection', features: [] };
let donneesPrecision = { type: 'FeatureCollection', features: [] };
let mVoiture = null, mMoi = null;

function style(t) {
  return {
    version: 8,
    glyphs: BASE + 'carte/polices/{fontstack}/{range}.pbf',
    sprite: BASE + 'carte/sprites/' + t,
    sources: {
      protomaps: {
        type: 'vector',
        url: 'pmtiles://' + CARTE,
        attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · <a href="https://protomaps.com" target="_blank" rel="noopener">Protomaps</a>'
      }
    },
    layers: basemaps.layers('protomaps', basemaps.namedFlavor(t), { lang: 'fr' })
  };
}

function ajouterCalques() {
  const a = accent();
  map.addSource('secteurs', { type: 'geojson', data: donneesSecteurs });
  map.addSource('precision', { type: 'geojson', data: donneesPrecision });
  map.addLayer({ id: 'secteurs-autres', type: 'line', source: 'secteurs', filter: ['!', ['get', 'mien']],
    paint: { 'line-color': theme() === 'dark' ? '#9aa1a9' : '#6b7178', 'line-width': 1.2, 'line-dasharray': [3, 3] } });
  map.addLayer({ id: 'secteurs-miens-fond', type: 'fill', source: 'secteurs', filter: ['get', 'mien'],
    paint: { 'fill-color': a, 'fill-opacity': 0.14 } });
  map.addLayer({ id: 'secteurs-miens-ligne', type: 'line', source: 'secteurs', filter: ['get', 'mien'],
    paint: { 'line-color': a, 'line-width': 3 } });
  map.addLayer({ id: 'precision-fond', type: 'fill', source: 'precision', paint: { 'fill-color': '#1f5eff', 'fill-opacity': 0.1 } });
  map.addLayer({ id: 'precision-ligne', type: 'line', source: 'precision', paint: { 'line-color': '#1f5eff', 'line-width': 1 } });
}

export function creerCarte(conteneur, { centre = CENTRE, zoom = 14 } = {}) {
  const protocole = new pmtiles.Protocol();
  maplibregl.addProtocol('pmtiles', protocole.tile);
  map = new maplibregl.Map({
    container: conteneur,
    style: style(theme()),
    center: centre,
    zoom,
    minZoom: 11,
    maxZoom: 19,
    maxBounds: LIMITES,
    attributionControl: false,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new maplibregl.AttributionControl({
    compact: false,
    customAttribution: 'Secteurs © TaM / Montpellier Méditerranée Métropole (ODbL)'
  }), 'bottom-right');
  map.on('style.load', ajouterCalques);
  // Icône absente du jeu d'icônes (ex. « townhall ») : on met une image vide plutôt qu'un avertissement.
  map.on('styleimagemissing', (e) => {
    if (!map.hasImage(e.id)) map.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) });
  });
  sombre.addEventListener('change', () => map.setStyle(style(theme()), { diff: false }));
  new ResizeObserver(() => map.resize()).observe(conteneur);
  return map;
}

// Les calques ajoutés par l'app ; s'ils n'existent pas encore, ajouterCalques() prendra les dernières données au chargement du style.
const source = (id) => { try { return map && map.getSource(id); } catch { return undefined; } };

/** Affiche tous les secteurs ; ceux de l'abonnement sont surlignés. */
export function majSecteurs(secteurs, mesIds) {
  donneesSecteurs = {
    type: 'FeatureCollection',
    features: (secteurs ? secteurs.features : []).map((f) => ({
      type: 'Feature', geometry: f.geometry,
      properties: { nom: f.properties.name, mien: mesIds.includes(String(f.properties.sector_id)) }
    }))
  };
  const s = source('secteurs');
  if (s) s.setData(donneesSecteurs);
}

const svgPin = (couleur) => `<svg viewBox="0 0 44 54" aria-hidden="true"><path d="M22 52S4 34.5 4 20a18 18 0 0 1 36 0c0 14.5-18 32-18 32z" fill="${couleur}" stroke="#fff" stroke-width="3"/>
  <g transform="translate(10 8)" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14M5 17v-5l2.2-5.2A1.5 1.5 0 0 1 8.6 6h6.8a1.5 1.5 0 0 1 1.4.8L19 12v5M5 17v2M19 17v2M5 12h14M8 14.5h.01M16 14.5h.01"/></g></svg>`;

/** Repère de la voiture. `mobile` : on peut le faire glisser (Ajuster) ; `onDeplace(lng, lat)` pendant le glissement. */
export function placerVoiture({ lng, lat }, couleur, { mobile = false, onDeplace } = {}) {
  if (!map) return;
  if (!mVoiture) {
    const el = document.createElement('div');
    el.className = 'pin';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', 'Voiture');
    mVoiture = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([lng, lat]).addTo(map);
    mVoiture.on('drag', () => { const p = mVoiture.getLngLat(); if (mVoiture._onDeplace) mVoiture._onDeplace(p.lng, p.lat); });
  }
  mVoiture.setLngLat([lng, lat]);
  mVoiture.getElement().innerHTML = svgPin(couleur);
  mVoiture.getElement().classList.toggle('mobile', mobile);
  mVoiture.setDraggable(mobile);
  mVoiture._onDeplace = onDeplace;
}

export function couleurVoiture(couleur) {
  if (mVoiture) mVoiture.getElement().querySelector('path').setAttribute('fill', couleur);
}

export function retirerVoiture() {
  if (mVoiture) { mVoiture.remove(); mVoiture = null; }
}

function cercle(lng, lat, rayon) {
  const kx = 111320 * Math.cos((lat * Math.PI) / 180), ky = 110540, pts = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * 2 * Math.PI;
    pts.push([lng + (rayon * Math.cos(a)) / kx, lat + (rayon * Math.sin(a)) / ky]);
  }
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [pts] } };
}

/** Ma position (point bleu + cercle de précision). */
export function placerMoi({ lng, lat, acc }) {
  if (!map) return;
  if (!mMoi) {
    const el = document.createElement('div');
    el.className = 'moi';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', 'Ma position');
    mMoi = new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map);
  }
  mMoi.setLngLat([lng, lat]);
  donneesPrecision = { type: 'FeatureCollection', features: acc ? [cercle(lng, lat, acc)] : [] };
  const s = source('precision');
  if (s) s.setData(donneesPrecision);
}

export function centrer(lng, lat, zoom = 17) {
  if (map) map.easeTo({ center: [lng, lat], zoom, duration: 600 });
}

/** Cadre plusieurs points [[lng, lat], ...]. */
export function cadrer(points) {
  if (!map || !points.length) return;
  if (points.length === 1) { centrer(points[0][0], points[0][1]); return; }
  const b = new maplibregl.LngLatBounds(points[0], points[0]);
  points.forEach((p) => b.extend(p));
  map.fitBounds(b, { padding: 70, maxZoom: 18, duration: 600 });
}

export function redimensionner() { if (map) map.resize(); }
