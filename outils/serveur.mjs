// Petit serveur local pour essayer l'app sur l'ordinateur : npm run serveur, puis http://127.0.0.1:8080/
// Il gère les requêtes par plages d'octets (Range), comme GitHub Pages, pour le plan PMTiles.
import http from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = fileURLToPath(new URL('../app/', import.meta.url));
const PORT = Number(process.env.PORT || 8080);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.pbf': 'application/x-protobuf', '.pmtiles': 'application/octet-stream',
  '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8'
};

http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://local').pathname); } catch { res.writeHead(400); return res.end(); }
  if (p.endsWith('/')) p += 'index.html';
  const fichier = path.join(racine, path.normalize(p));
  if (!fichier.startsWith(racine)) { res.writeHead(403); return res.end(); }
  let st;
  try { st = statSync(fichier); if (!st.isFile()) throw new Error(); } catch { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Introuvable'); }
  const entetes = {
    'Content-Type': TYPES[path.extname(fichier).toLowerCase()] || 'application/octet-stream',
    'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache',
    ETag: `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`
  };
  const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  if (m) {
    const debut = Number(m[1]), fin = Math.min(m[2] ? Number(m[2]) : st.size - 1, st.size - 1);
    if (debut > fin) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
    res.writeHead(206, { ...entetes, 'Content-Range': `bytes ${debut}-${fin}/${st.size}`, 'Content-Length': fin - debut + 1 });
    if (req.method === 'HEAD') return res.end();
    return createReadStream(fichier, { start: debut, end: fin }).pipe(res);
  }
  res.writeHead(200, { ...entetes, 'Content-Length': st.size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(fichier).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log(`Ma voiture : http://127.0.0.1:${PORT}/`));
