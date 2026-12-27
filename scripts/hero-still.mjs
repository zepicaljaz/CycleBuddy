// Dev: remakes the homepage hero still (public/site/hero-giau-<width>.webp), the live hero's first
// frame, so the fade from picture to live world can't be seen. Run this, then open
//   http://localhost:<dev port>/?hero-still=http://127.0.0.1:8899
// in a 3780 x 1400 window (2.7 to 1, the widest screen the hero covers). The page waits for the
// whole ground, renders the frame and posts it here at each width in HERO_STILL_WIDTHS
// (src/site/homePage.ts); the files land in public/site. Stop it with Ctrl+C.
// Only the dev build listens for ?hero-still (home.ts, loadWorld). Local only.
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'site');
mkdirSync(dir, { recursive: true });
createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  // Chrome asks before a page on one local port posts to another (Private Network Access).
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  if (req.method === 'OPTIONS') return res.end();
  const name = path.basename(new URL(req.url, 'http://x').pathname);
  if (req.method !== 'POST' || !/^hero-[\w-]+\.webp$/.test(name)) { res.statusCode = 400; return res.end(); }
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const body = Buffer.concat(chunks);
    writeFileSync(path.join(dir, name), body);
    console.log('saved', name, body.length, 'bytes');
    res.end('ok');
  });
}).listen(8899, '127.0.0.1', () => console.log('Waiting for the hero still on http://127.0.0.1:8899'));
