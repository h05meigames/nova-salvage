// NOVA SALVAGE — a tiny static dev server (Node 22, standard library only).
//
// Serves game/ at the root so the game plays at http://localhost:8080:
//
//   node serve.ts            # port 8080
//   node serve.ts --port 8093
//
// Only files under game/ are served; anything else is a 404. No network
// access is needed and none is made.

import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(new URL('.', import.meta.url).pathname);
const gameRoot = join(repoRoot, 'game');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function portFromArgs(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && i + 1 < args.length) {
      const n = Number(args[i + 1]);
      if (Number.isInteger(n) && n > 0 && n < 65536) return n;
    }
    const m = /^--port=(\d+)$/.exec(args[i]);
    if (m) return Number(m[1]);
  }
  return 8080;
}

function resolvePath(urlPath: string): string | null {
  const clean = decodeURIComponent(urlPath.split('?')[0]);
  const rel = clean === '/' ? 'index.html' : clean.replace(/^\//, '');
  const full = normalize(join(gameRoot, rel));
  if (!full.startsWith(gameRoot)) return null; // never escape game/
  if (!existsSync(full) || !statSync(full).isFile()) return null;
  return full;
}

const port = portFromArgs();
const server = createServer((req, res) => {
  const file = resolvePath(req.url || '/');
  if (file === null) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('not found\n');
    return;
  }
  try {
    const body = readFileSync(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch (err) {
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(`read error: ${err instanceof Error ? err.message : String(err)}\n`);
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`NOVA SALVAGE dev server: http://127.0.0.1:${port}/`);
});
