// Bakes the drawn kits to the images the game loads: the World Tour teams' (src/career/kitArt.ts,
// kitArtMore.ts), or the player's own jerseys (src/game/playerKitArt.ts, playerKitArtMore.ts,
// playerKitArtCraft.ts, playerKitArtClub.ts, playerKitArtStarter.ts).
//
//   node scripts/kits/bake.mjs          the teams: then open the address it prints, on a Mac
//   node scripts/kits/bake.mjs own      the player's own
//   node scripts/kits/bake.mjs leaders  the leaders' jerseys (src/career/kitArtLeaders.ts), to src/assets/kits/lead/, no figures
//   node scripts/kits/bake.mjs glasses  the small pictures of the glasses (src/world/riderGlasses.ts), to src/assets/glasses/
//   node scripts/kits/bake.mjs helmets  the same of the helmets (src/world/riderHelmet.ts), to src/assets/helmets/
//   node scripts/kits/bake.mjs champions  the champions' jerseys (src/career/kitArtChampions.ts), to the same folder
//
// The browser draws them, because the lettering uses macOS fonts (Avenir Next, Futura, Rockwell):
// baked once, every player sees the same letters. It writes src/assets/kits/<team>.webp (the
// cloth), src/assets/kits/facets.webp (the shared normal map) and src/assets/kits/figures/<team>.webp
// (the hanging jersey for the Career screens), then stops. The player's own go to src/assets/kits/own/
// in the same way.
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
/** Pictures of things to wear: the folder and the scene of the preview page have the same name. */
const worn = ['glasses', 'helmets'].find((name) => name === process.argv[2]);
const out = path.join(root, 'src/assets', worn ?? 'kits');
const own = process.argv[2] === 'own';
const champions = process.argv[2] === 'champions';
const leaders = champions || process.argv[2] === 'leaders';
const port = Number(process.env.PORT ?? 5373);
mkdirSync(path.join(out, worn ? '' : own ? 'own/figures' : leaders ? 'lead' : 'figures'), { recursive: true });

const server = await createServer({
  root,
  // Its own cache, so a dev server running beside it keeps its own.
  cacheDir: path.join(tmpdir(), 'cyclebuddy-kits-bake'),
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
            } else if ((own ? /^own\/(figures\/)?[a-z]+$/ : leaders ? /^lead\/[a-z]+$/ : /^(figures\/)?[a-z]+$/).test(name)) {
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
console.log(worn ? `Open http://localhost:${port}/preview.html?scene=${worn}&bake` : `Open http://localhost:${port}/kits.html?${own ? 'own&' : champions ? 'champions&' : leaders ? 'leaders&' : ''}bake`);
