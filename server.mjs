// Server statis mini (tanpa dependensi) — dipakai preview dan render.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.css': 'text/css' };

export function startServer(root, port = 0) {
  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      let p = path.normalize(path.join(root, decodeURIComponent(url.pathname)));
      if (!p.startsWith(root)) { res.writeHead(403); return res.end('forbidden'); }
      if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
      if (!fs.existsSync(p)) { res.writeHead(404); return res.end('not found: ' + url.pathname); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(p).pipe(res);
    } catch (e) { res.writeHead(500); res.end(String(e)); }
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ server, port: server.address().port })));
}

// `node server.mjs [stories/xxx.js]` → jalankan preview di browser
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.dirname(fileURLToPath(import.meta.url));
  const story = process.argv[2] ? `?story=./${process.argv[2].replace(/^\.\//, '')}` : '';
  const { port } = await startServer(root, 5173);
  console.log(`Preview: http://127.0.0.1:${port}/index.html${story}\n(Ctrl+C untuk berhenti)`);
}
