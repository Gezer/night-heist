// Serves dist/. Only this computer by default; `--lan` also lets phones on the same Wi-Fi in.
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
const dist = path.resolve(import.meta.dirname, '..', 'dist'), lan = process.argv.includes('--lan'), port = Number(process.env.PORT) || 8123;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
http.createServer((q, s) => {
  let name;
  try { name = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { s.writeHead(400).end(); return; }
  const f = path.join(dist, name.endsWith('/') ? name + 'index.html' : name);
  if (!f.startsWith(dist + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { s.writeHead(404).end('not found'); return; }
  s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(s);
}).listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`http://localhost:${port}`);
  if (lan) for (const l of Object.values(os.networkInterfaces())) for (const a of l) if (a.family === 'IPv4' && !a.internal) console.log(`On your phone (same Wi-Fi): http://${a.address}:${port}`);
});
