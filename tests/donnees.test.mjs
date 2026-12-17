// Vérifie la copie des données open data livrée avec l'app (app/donnees/) et le calcul sur les vrais secteurs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { erreurSecteurs, erreurZones } from '../app/js/donnees.js';
import { calculerVerdict, voisinsDe, secteurParId, bordsDeMesSecteurs, nomDe } from '../app/js/verdict.js';
import { segments, distanceAuxSegments, contient } from '../app/js/geo.js';

const lire = (f) => JSON.parse(readFileSync(new URL(`../app/donnees/${f}`, import.meta.url), 'utf8'));
const secteurs = lire('secteurs.json');
const zones = lire('zones.json');
const parNom = (n) => secteurs.features.find((f) => nomDe(f) === n);

test('les fichiers livrés sont valides', () => {
  assert.equal(erreurSecteurs(secteurs), null);
  assert.equal(erreurZones(zones), null);
  assert.ok(secteurs.features.length >= 15);
});

test('validation : rejette les fichiers cassés', () => {
  assert.match(erreurSecteurs({}), /FeatureCollection/);
  assert.match(erreurSecteurs({ type: 'FeatureCollection', features: [] }), /seulement 0/);
  const casse = structuredClone(secteurs);
  casse.features[0].geometry.coordinates = [[[0, 0], [1, 1]]];
  assert.match(erreurSecteurs(casse), /géométrie invalide/);
  const doublon = structuredClone(secteurs);
  doublon.features[1].properties.sector_id = doublon.features[0].properties.sector_id;
  assert.match(erreurSecteurs(doublon), /en double/);
  assert.match(erreurZones({ type: 'FeatureCollection', features: [] }), /absente/);
});

test('Gares : Port Marianne et Saint-Martin sont bien proposés en 2e secteur', () => {
  const noms = voisinsDe(secteurs, parNom('Gares').properties.sector_id).map(nomDe);
  assert.ok(noms.includes('Port Marianne'), noms.join(', '));
  assert.ok(noms.includes('Saint-Martin'), noms.join(', '));
  assert.ok(!noms.includes('Centre Historique'), 'ne touche Gares que par un coin');
  assert.ok(!noms.includes('Gares'));
});

test('voisinage symétrique sur les vrais secteurs', () => {
  for (const a of secteurs.features) {
    for (const b of voisinsDe(secteurs, a.properties.sector_id)) {
      assert.ok(voisinsDe(secteurs, b.properties.sector_id).includes(a), `${nomDe(a)} / ${nomDe(b)}`);
    }
  }
});

// Un point sur la limite Gares / autre secteur, le plus loin possible des autres bords.
function pointSurLimite(autre) {
  const g = parNom('Gares'), o = parNom(autre);
  const bordsUnion = bordsDeMesSecteurs(secteurs, [g, o]);
  const segO = segments(o.geometry);
  let meilleur = null;
  for (const [x1, y1, x2, y2] of segments(g.geometry)) {
    for (let k = 1; k < 10; k++) {
      const x = x1 + (k / 10) * (x2 - x1), y = y1 + (k / 10) * (y2 - y1);
      if (distanceAuxSegments(segO, x, y) > 0.5) continue; // pas sur la limite commune
      const d = distanceAuxSegments(bordsUnion, x, y);
      if (!meilleur || d > meilleur.d) meilleur = { x, y, d };
    }
  }
  return meilleur;
}

for (const autre of ['Saint-Martin', 'Port Marianne']) {
  test(`vrais secteurs : limite Gares / ${autre} sans alerte, mais orange avec Gares seul`, () => {
    const p = pointSurLimite(autre);
    assert.ok(p && p.d > 30, 'un point de la limite commune loin des autres bords');
    const ids = [parNom('Gares').properties.sector_id, parNom(autre).properties.sector_id];
    const deux = calculerVerdict({ secteurs, zones, ids, lng: p.x, lat: p.y, precision: 10 });
    assert.equal(deux.etat, 'ok');
    const seul = calculerVerdict({ secteurs, zones, ids: [ids[0]], lng: p.x, lat: p.y, precision: 10 });
    assert.equal(seul.etat, 'limite');
  });
}

test('vrais secteurs : un point hors de tous les secteurs', () => {
  // Gare Sud de France (Odysseum / Lattes), hors des secteurs résidents
  const r = calculerVerdict({ secteurs, zones, ids: [parNom('Gares').properties.sector_id], lng: 3.9245, lat: 43.5814, precision: 8 });
  assert.equal(r.etat, 'hors');
  assert.equal(r.ici, null);
  assert.ok(r.distance > 500);
});

test('vrais secteurs : les trous des secteurs sont des zones rouges', () => {
  let trous = 0, rouges = 0;
  for (const f of secteurs.features) {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const p of polys) for (const trou of p.slice(1)) {
      trous++;
      const cx = trou.reduce((s, c) => s + c[0], 0) / trou.length, cy = trou.reduce((s, c) => s + c[1], 0) / trou.length;
      const z = zones.features.find((zf) => contient(zf.geometry, cx, cy));
      if (z && z.properties.zone === 'ZTCD') rouges++;
    }
  }
  assert.ok(trous > 0);
  assert.ok(rouges / trous > 0.8, `${rouges}/${trous}`);
  assert.ok(secteurParId(secteurs, parNom('Gares').properties.sector_id));
});
