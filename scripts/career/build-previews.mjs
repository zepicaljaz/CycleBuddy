// Builds docs/previews/career-world-tour.html: the proposed World Tour only Career, as pages to click through.
//   node scripts/career/build-previews.mjs      (after build-roster.mjs)
// The races, stage profiles and points tables come from the game; the season shown is a made-up sample.
// Nothing in the game uses this.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { flags } from './flags.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (p) => fs.readFileSync(root + p, 'utf8');

/** Races that move up to the World Tour, on top of the 14 there now. */
const TO_WORLD = ['opening-classic', 'south-week', 'harbour-race', 'coast-classic', 'riviera-tour', 'ridge-race', 'italia-week', 'continental-alps', 'mountain-week', 'vosges-tour', 'plateau', 'northern-tour', 'autumn', 'late-sprint', 'last-hill'];
/** Races left out: short copies of a stage used elsewhere. */
const DROPPED = ['jur-day', 'festival', 'town-race', 'bastille'];
/** Opening Classic shares 7 February with Gulf Classic, so it opens the season in January. */
const MOVED = { 'opening-classic': { month: 1, day: 24 } };

// The game loads its road data with fetch; here it comes from disk.
const webFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  const path = String(url);
  if (/^https?:/.test(path) && !path.includes('localhost')) return webFetch(url, options);
  return new Response(fs.readFileSync(root + decodeURIComponent(path.replace(/^https?:\/\/[^/]+/, '').split('?')[0])));
};
const server = await createServer({ root, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
let races; let teams;
try {
  const cal = await server.ssrLoadModule('/src/career/calendar.ts');
  await cal.ensureCareerRoads();
  const { cybPoints } = await server.ssrLoadModule('/src/career/classify.ts');
  const { TEAMS } = await server.ssrLoadModule('/src/career/teams.ts');
  races = cal.RACES.filter((r) => !DROPPED.includes(r.id)).map((r) => {
    const level = r.champ ? 'champ' : r.level === 'world' || TO_WORLD.includes(r.id) ? 'world' : 'pro';
    const at = { ...r, level, ...MOVED[r.id] };
    const days = MOVED[r.id] ? [MOVED[r.id]] : cal.raceDays(r);
    const table = (kind) => Array.from({ length: 20 }, (_, i) => cybPoints(at, kind, i + 1));
    return {
      id: r.id, name: r.name, level, profile: r.profile, was: r.level,
      from: [days[0].month, days[0].day], to: [days.at(-1).month, days.at(-1).day],
      gc: table('overall'), st: table('stage'),
      stages: r.stages.map((s) => {
        const w = cal.stageWindow(s);
        const { route, from, to } = cal.stageCourse(s);
        return { km: +w.km.toFixed(1), up: Math.round(w.ascent), label: cal.terrainLabel(w.kind, cal.terrainBand(w.ascent, w.km)), prof: Array.from({ length: 61 }, (_, i) => Math.round(route.elevationAt(from + (to - from) * i / 60))) };
      }),
    };
  }).sort((a, b) => a.from[0] - b.from[0] || a.from[1] - b.from[1]);
  teams = TEAMS.filter((t) => t.division === 'world').map((t) => ({ id: t.id, name: t.name, focus: t.focus, kit: `data:image/webp;base64,${fs.readFileSync(`${root}src/assets/kits/figures/${t.id}.webp`).toString('base64')}` }));
} finally { await server.close(); }

const num = ([m, d]) => m * 100 + d;
const world = races.filter((r) => r.level === 'world');
for (const [i, a] of world.entries()) {
  for (const b of world.slice(i + 1)) if (num(a.from) <= num(b.to) && num(b.from) <= num(a.to)) throw new Error(`${a.name} and ${b.name} are on the same days`);
}
const KEYS = ['flat', 'hills', 'medium', 'mountain', 'tt', 'sprint', 'endurance', 'stamina', 'recovery'];
const champions = JSON.parse(read('data/career/champions-2027.json'));
const all = JSON.parse(read('data/career/riders-2027.json'));
for (const id of Object.values(champions)) if (!all.some((r) => r.id === id)) throw new Error(`No rider ${id} for a champion's title`);
const picture = (path) => `data:image/webp;base64,${fs.readFileSync(root + path).toString('base64')}`;
const champKits = { world: picture('scripts/career/preview/champworld.webp'), euro: picture('scripts/career/preview/champeuro.webp') };
const riders = all.map((r) => ({ w: Object.keys(champions).filter((title) => champions[title] === r.id), n: `${r.first[0]}. ${r.last}`, c: r.country, t: r.teamId, y: r.age, o: r.role, p: r.proRaces ? 1 : 0, a: KEYS.map((k) => r.attrs[k]) }));

const data = JSON.stringify({ races, teams, riders, champKits, flags: flags(all.map((r) => r.country)) }).replace(/</g, '\\u003c');
const html = read('scripts/career/preview/page.html')
  .replace('/*CSS*/', () => read('scripts/career/preview/page.css'))
  .replace('/*DATA*/', () => `const DATA=${data};`)
  .replace('/*JS*/', () => read('scripts/career/preview/page.js'));
fs.mkdirSync(`${root}docs/previews`, { recursive: true });
fs.writeFileSync(`${root}docs/previews/career-world-tour.html`, html);
const stageDays = (list) => list.reduce((n, r) => n + r.stages.length, 0);
console.log(`World Tour ${world.length} races, ${stageDays(world)} race days; Pro ${races.filter((r) => r.level === 'pro').length}; ${Math.round(html.length / 1024)} KB`);
process.exit(0);
