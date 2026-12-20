// The homepage pictures of the real climbs and real routes, rendered by the game.
//
//   node scripts/site-shots.mjs [--url http://localhost:5173] [--only <id>[,<id>…]]
//
// Starts a small receiver on 127.0.0.1:5299 and prints one /preview.html?scene=road address per
// shot in scripts/site-shots.json. Open each in Chrome with the dev server running (npm run dev),
// in a 1280 × 720 window and kept visible (a hidden page stops streaming terrain). When the
// terrain is complete the page posts its frame here, and the receiver writes
// public/site/climbs/<id>.jpg or public/site/routes/<id>.jpg. Ctrl-C when the last one says "saved". No browser automation:
// the shots come from a normal browser window, so they look like the game does.
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(name);
  return i < 0 ? undefined : argv[i + 1];
};
const base = flag('--url') ?? 'http://localhost:5173';
const only = flag('--only')?.split(',');
const PORT = 5299;
const list = JSON.parse(readFileSync(path.join(root, 'scripts/site-shots.json'), 'utf8'));
/** Shot key ("climbs/<id>", "routes/<id>") to its view. */
const wanted = new Map();
for (const kind of ['climbs', 'routes']) {
  mkdirSync(path.join(root, 'public/site', kind), { recursive: true });
  for (const shot of list[kind]) if (!only || only.includes(shot.id)) wanted.set(`${kind}/${shot.id}`, shot);
}

const server = createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'content-type');
  if (req.method === 'OPTIONS') return res.end();
  const id = decodeURIComponent((req.url ?? '').slice(1));
  if (req.method !== 'POST' || !wanted.has(id)) {
    res.statusCode = 404;
    return res.end();
  }
  const parts = [];
  req.on('data', (chunk) => parts.push(chunk));
  req.on('end', () => {
    const body = Buffer.concat(parts);
    if (body.length < 20_000 || body[0] !== 0xff || body[1] !== 0xd8) {
      console.log(`${id}: not a JPEG or blank (${body.length} bytes), skipped`);
      res.statusCode = 400;
      return res.end();
    }
    writeFileSync(path.join(root, 'public/site', `${id}.jpg`), body);
    console.log(`${id}: saved ${Math.round(body.length / 1024)} kB`);
    res.end('ok');
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Receiving on http://127.0.0.1:${PORT}. Open each of these in a 1280 × 720 window:`);
  for (const [key, s] of wanted) {
    const q = new URLSearchParams({ scene: 'road', id: s.id, t: s.t ?? 'golden' });
    for (const name of ['km', 'h', 'back', 'aim', 'drop', 'pitch', 'look']) if (s[name] !== undefined) q.set(name, String(s[name]));
    if (s.riders?.length) q.set('riders', s.riders.join(','));
    q.set('save', `http://127.0.0.1:${PORT}/${key}`);
    console.log(`${base}/preview.html?${q}`);
  }
});
