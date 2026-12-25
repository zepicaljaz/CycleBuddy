// Bakes the drawn team kits (src/career/kitArt.ts, kitArtMore.ts) to the images the game loads.
//
//   node scripts/kits/bake.mjs      then open the address it prints, on a Mac
//
// The browser draws them, because the lettering uses macOS fonts (Avenir Next, Futura, Rockwell):
// baked once, every player sees the same letters. It writes src/assets/kits/<team>.webp (the
// cloth), src/assets/kits/facets.webp (the shared normal map) and src/assets/kits/figures/<team>.webp
// (the hanging jersey for the Career screens), then stops.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'src/assets/kits');
const port = Number(process.env.PORT ?? 5373);
mkdirSync(path.join(out, 'figures'), { recursive: true });

const server = await createServer({
  root,
  // Reloading on its own output would start the bake again.
  server: { port, strictPort: true, open: false, watch: null, hmr: false },
  plugins: [
    {
      name: 'kits-bake',
      configureServer(s) {
        s.middlewares.use('/kits-bake', (req, res) => {
          const name = new URL(req.url, 'http://x').searchParams.get('name') ?? '';
          const parts = [];
          req.on('data', (d) => parts.push(d));
          req.on('end', () => {
            res.end();
            if (name === 'done') {
              console.log('Done.');
              setTimeout(() => process.exit(0), 200);
            } else if (/^(figures\/)?[a-z]+$/.test(name)) {
              const data = Buffer.concat(parts);
              writeFileSync(path.join(out, `${name}.webp`), data);
              console.log(`${name}.webp ${(data.length / 1024).toFixed(0)} KB`);
            }
          });
        });
      },
    },
  ],
});
await server.listen();
console.log(`Open http://localhost:${port}/kits.html?bake`);
