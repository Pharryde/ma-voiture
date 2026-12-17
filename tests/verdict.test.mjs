import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculerVerdict, texteVerdict, voisinsDe, idsValides, formatDistance } from '../app/js/verdict.js';
import { pt, rect, polygon, multi, secteur, collection } from './aide.mjs';

// Trois secteurs côte à côte : A | B | C (200 m chacun), A a un trou (zone rouge) au centre,
// D est un MultiPolygon loin à l'écart.
const A = secteur(1, 'Alpha', polygon(rect(0, 0, 200, 200), rect(80, 80, 120, 120)));
const B = secteur(2, 'Bravo', polygon(rect(200, 0, 400, 200)));
const C = secteur(3, 'Charlie', polygon(rect(400, 0, 600, 200)));
const D = secteur(4, 'Delta', multi([rect(0, 1000, 100, 1100)], [rect(300, 1000, 400, 1100)]));
const SECTEURS = collection(A, B, C, D);
const ZONES = collection(
  { type: 'Feature', properties: { zone: 'Jaune' }, geometry: polygon(rect(0, 0, 300, 200), rect(80, 80, 120, 120)) },
  { type: 'Feature', properties: { zone: 'ZTCD' }, geometry: polygon(rect(80, 80, 120, 120)) }
);

const v = (ids, x, y, precision = 5) => calculerVerdict({ secteurs: SECTEURS, zones: ZONES, ids, lng: pt(x, y)[0], lat: pt(x, y)[1], precision });

test('au milieu de mon secteur : vert', () => {
  const r = v(['1'], 40, 40);
  assert.equal(r.etat, 'ok');
  assert.equal(r.ici.nom, 'Alpha');
  assert.equal(r.couleur, 'Jaune');
});

test('limite commune entre mes 2 secteurs : pas d’alerte', () => {
  for (const x of [195, 199, 200.5, 205]) {
    assert.equal(v(['1', '2'], x, 100).etat, 'ok', `x = ${x}`);
  }
});

test('même endroit avec un seul secteur : orange (limite réelle)', () => {
  const r = v(['1'], 195, 100);
  assert.equal(r.etat, 'limite');
  assert.equal(r.dedans, true);
  const dehors = v(['1'], 205, 100);
  assert.equal(dehors.etat, 'limite', 'juste dehors, dans la marge');
  assert.equal(dehors.dedans, false);
});

test('marge GPS : 15 m minimum, sinon la précision', () => {
  assert.equal(v(['1', '2'], 390, 100, 5).etat, 'limite', '10 m du bord, précision 5 m → marge 15 m');
  assert.equal(v(['1', '2'], 380, 100, 5).etat, 'ok', '20 m du bord, marge 15 m');
  assert.equal(v(['1', '2'], 380, 100, 25).etat, 'limite', '20 m du bord, précision 25 m');
  assert.equal(v(['1', '2'], 380, 100, 25).marge, 25);
  assert.equal(v(['1', '2'], 360, 100, 25).etat, 'ok', '40 m du bord, précision 25 m');
});

test('bord d’une zone rouge (trou) dans mon secteur : compte comme une limite', () => {
  assert.equal(v(['1'], 70, 100).etat, 'limite', '10 m du trou');
  const r = v(['1'], 100, 100);
  assert.equal(r.etat, 'hors', 'dans le trou, à 20 m du bord');
  assert.equal(r.ici, null);
  assert.equal(r.couleur, 'ZTCD');
});

test('dans un autre secteur : rouge, avec son nom et la distance', () => {
  const r = v(['1'], 500, 100);
  assert.equal(r.etat, 'hors');
  assert.equal(r.ici.nom, 'Charlie');
  assert.ok(Math.abs(r.distance - 300) < 1);
  const t = texteVerdict(r);
  assert.equal(t.titre, 'Hors de ton secteur');
  assert.match(t.detail, /secteur Charlie, à 300 m de ton secteur Alpha/);
});

test('hors de tous les secteurs : rouge, « hors des secteurs résidents »', () => {
  const r = v(['1', '2'], -100, 100);
  assert.equal(r.etat, 'hors');
  assert.equal(r.ici, null);
  assert.equal(r.couleur, null, 'pas de zone payante');
  assert.ok(Math.abs(r.distance - 100) < 1);
  assert.match(texteVerdict(r).detail, /hors des secteurs résidents, à 100 m de tes secteurs Alpha et Bravo/);
});

test('MultiPolygon comme secteur choisi', () => {
  assert.equal(v(['4'], 350, 1050).etat, 'ok');
  assert.equal(v(['4'], 200, 1050).etat, 'hors', 'entre les deux morceaux');
  assert.ok(Math.abs(v(['4'], 200, 1050).distance - 100) < 1);
});

test('aucun secteur choisi ou données absentes', () => {
  assert.equal(v([], 40, 40).etat, 'config');
  assert.equal(v(['', null], 40, 40).etat, 'config');
  assert.equal(calculerVerdict({ secteurs: null, zones: null, ids: ['1'], lng: 3.88, lat: 43.6 }).etat, 'inconnu');
  assert.equal(v(['99'], 40, 40).etat, 'inconnu', 'identifiant disparu des données');
});

test('doublons et vides ignorés', () => {
  assert.deepEqual(idsValides(['1', '1', '', null, 2]), ['1', '2']);
  assert.equal(v(['1', '1'], 195, 100).etat, 'limite');
});

test('voisins : seulement les secteurs qui partagent une limite', () => {
  assert.deepEqual(voisinsDe(SECTEURS, '2').map((f) => f.properties.name), ['Alpha', 'Charlie']);
  assert.deepEqual(voisinsDe(SECTEURS, '1').map((f) => f.properties.name), ['Bravo']);
  assert.deepEqual(voisinsDe(SECTEURS, '4'), []);
});

test('textes et distances', () => {
  assert.equal(formatDistance(12.4), '12 m');
  assert.equal(formatDistance(1530), '1,5 km');
  assert.equal(texteVerdict(v(['1'], 40, 40)).titre, 'Dans ton secteur');
  assert.match(texteVerdict(v(['1'], 195, 100)).detail, /marge d'erreur \(15 m\)/);
  assert.match(texteVerdict(v(['1'], -100, 100, 80)).detail, /Précision GPS faible \(±80 m\)/);
});
