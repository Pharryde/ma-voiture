// Vérifie l'écriture d'archives PMTiles et l'extrait de Montpellier livré avec l'app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { PMTiles } from 'pmtiles';
import { ecrireArchive, tuilesDansBbox, BBOX } from '../outils/extraire-carte.mjs';

const source = (buf) => ({
  getKey: () => 'test',
  getBytes: async (offset, length) => ({ data: buf.buffer.slice(buf.byteOffset + offset, buf.byteOffset + offset + length) })
});

test('archive PMTiles écrite puis relue à l’identique', async () => {
  const tuiles = tuilesDansBbox([3.87, 43.6, 3.89, 43.61], 12, 14).map(([z, x, y], i) => ({
    z, x, y, data: Buffer.from(i % 3 === 0 ? 'identique' : `tuile ${z}/${x}/${y}`)
  }));
  const buf = ecrireArchive(tuiles, { bbox: BBOX, minZoom: 12, maxZoom: 14, metadata: { name: 'test' } });
  const p = new PMTiles(source(buf));
  const h = await p.getHeader();
  assert.equal(h.minZoom, 12);
  assert.equal(h.maxZoom, 14);
  assert.equal(h.numAddressedTiles, tuiles.length);
  assert.ok(h.numTileContents < tuiles.length, 'contenus identiques dédoublonnés');
  for (const t of tuiles) {
    const r = await p.getZxy(t.z, t.x, t.y);
    assert.equal(Buffer.from(r.data).toString(), t.data.toString(), `${t.z}/${t.x}/${t.y}`);
  }
  assert.equal(await p.getZxy(14, 0, 0), undefined);
  assert.equal((await p.getMetadata()).name, 'test');
});

test('extrait de Montpellier livré avec l’app', async (t) => {
  const url = new URL('../app/carte/montpellier.pmtiles', import.meta.url);
  if (!existsSync(url)) return t.skip('extrait absent');
  const p = new PMTiles(source(readFileSync(url)));
  const h = await p.getHeader();
  assert.ok(h.maxZoom >= 15);
  // une tuile de la place de la Comédie existe à chaque zoom
  for (let z = h.minZoom; z <= h.maxZoom; z++) {
    const x = Math.floor(((3.8798 + 180) / 360) * 2 ** z);
    const r = (43.6086 * Math.PI) / 180;
    const y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
    assert.ok(await p.getZxy(z, x, y), `zoom ${z}`);
  }
  assert.match((await p.getMetadata()).attribution, /OpenStreetMap/);
});
