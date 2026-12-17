import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contient, distanceBord, bordsDeLaReunion, distanceAuxSegments, longueurCommune, sontVoisins } from '../app/js/geo.js';
import { pt, rect, polygon, multi } from './aide.mjs';

const dans = (g, x, y) => contient(g, ...pt(x, y));

test('point dans un polygone simple', () => {
  const g = polygon(rect(0, 0, 100, 100));
  assert.equal(dans(g, 50, 50), true);
  assert.equal(dans(g, 150, 50), false);
  assert.equal(dans(g, -1, 50), false);
});

test('point dans un polygone avec trou : le trou est dehors', () => {
  const g = polygon(rect(0, 0, 200, 200), rect(80, 80, 120, 120));
  assert.equal(dans(g, 100, 100), false, 'centre du trou');
  assert.equal(dans(g, 50, 100), true, 'entre le trou et le bord');
  assert.equal(dans(g, 300, 100), false, 'dehors');
});

test('polygone avec plusieurs trous', () => {
  const g = polygon(rect(0, 0, 300, 100), rect(20, 20, 60, 60), rect(200, 20, 260, 80));
  assert.equal(dans(g, 40, 40), false);
  assert.equal(dans(g, 230, 50), false);
  assert.equal(dans(g, 120, 50), true);
});

test('MultiPolygon : chaque morceau compte, pas l’espace entre eux', () => {
  const g = multi([rect(0, 0, 100, 100)], [rect(300, 0, 400, 100), rect(330, 30, 370, 70)]);
  assert.equal(dans(g, 50, 50), true, 'premier morceau');
  assert.equal(dans(g, 310, 50), true, 'second morceau');
  assert.equal(dans(g, 200, 50), false, 'entre les deux');
  assert.equal(dans(g, 350, 50), false, 'dans le trou du second morceau');
});

test('distance au bord, trous compris', () => {
  const g = polygon(rect(0, 0, 200, 200), rect(80, 80, 120, 120));
  assert.ok(Math.abs(distanceBord(g, ...pt(50, 100)) - 30) < 0.5, 'à 30 m du trou');
  assert.ok(Math.abs(distanceBord(g, ...pt(10, 100)) - 10) < 0.5, 'à 10 m du bord extérieur');
  assert.ok(Math.abs(distanceBord(g, ...pt(-25, 100)) - 25) < 0.5, 'dehors, à 25 m');
});

test('bords de la réunion : la limite commune entre deux secteurs disparaît', () => {
  const a = polygon(rect(0, 0, 200, 200));
  const b = polygon(rect(200, 0, 400, 200));
  const bords = bordsDeLaReunion([a, b]);
  // près de la limite commune (x = 200), le bord le plus proche est loin
  assert.ok(distanceAuxSegments(bords, ...pt(202, 100)) > 95);
  // près du bord extérieur, il est bien là
  assert.ok(Math.abs(distanceAuxSegments(bords, ...pt(395, 100)) - 5) < 1);
  // un seul secteur : la limite à x = 200 compte
  assert.ok(Math.abs(distanceAuxSegments(bordsDeLaReunion([a]), ...pt(195, 100)) - 5) < 1);
});

test('limite commune découpée différemment des deux côtés', () => {
  // même limite x = 200, mais B a des sommets intermédiaires que A n'a pas
  const a = polygon(rect(0, 0, 200, 200));
  const b = polygon([pt(200, 0), pt(400, 0), pt(400, 200), pt(200, 200), pt(200, 150), pt(200, 73), pt(200, 31), pt(200, 0)]);
  const bords = bordsDeLaReunion([a, b]);
  assert.ok(distanceAuxSegments(bords, ...pt(200, 100)) > 95);
});

test('limite commune partielle : seule la partie partagée disparaît', () => {
  const a = polygon(rect(0, 0, 200, 200));
  const b = polygon(rect(200, 100, 400, 300)); // ne touche A que sur y de 100 à 200
  const bords = bordsDeLaReunion([a, b]);
  assert.ok(Math.abs(distanceAuxSegments(bords, ...pt(195, 50)) - 5) < 1, 'partie non partagée : bord');
  assert.ok(distanceAuxSegments(bords, ...pt(200, 150)) > 45, 'partie partagée : pas un bord');
});

test('voisins : limite partagée oui, simple coin ou écart de 30 m non', () => {
  const a = polygon(rect(0, 0, 200, 200));
  const b = polygon(rect(200, 0, 400, 200));
  const coin = polygon(rect(200, 200, 300, 300));
  const loin = polygon(rect(230, 0, 400, 200));
  assert.ok(longueurCommune(a, b) > 190);
  assert.equal(sontVoisins(a, b), true);
  assert.equal(sontVoisins(a, coin), false);
  assert.equal(sontVoisins(a, loin), false);
});
