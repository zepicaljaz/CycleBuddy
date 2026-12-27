// Builds the 2027 rosters: names and hand-set levels + published facts -> ratings, and a page to read them on.
//   node scripts/career/build-roster.mjs
// In:  data/career/riders-2027.names.txt (our names, types, levels), riders-2027.facts.json (team, country, birth year, sources)
// Out: data/career/riders-2027.json (for the game, later), docs/career/ROSTERS_2027.html (to read)
// Nothing in the game reads these files yet.
import fs from 'node:fs';
import { page } from './roster-page.mjs';

const root = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');

export const KEYS = ['fl', 'hi', 'me', 'mo', 'tt', 'sp', 'en', 'st', 're'];
const LONG = { fl: 'flat', hi: 'hills', me: 'medium', mo: 'mountain', tt: 'tt', sp: 'sprint', en: 'endurance', st: 'stamina', re: 'recovery' };
/** How far each rating sits under the rider's best one, by type. */
const SHAPE = {
  G: { mo: 0, me: -1, hi: -6, tt: -7, fl: -12, sp: -17, en: -3, st: -4, re: -5 },
  C: { mo: 0, me: -2, hi: -6, tt: -14, fl: -14, sp: -17, en: -5, st: -6, re: -6 },
  S: { sp: 0, fl: -5, hi: -10, me: -15, mo: -18, tt: -13, en: -10, st: -9, re: -6 },
  K: { hi: 0, fl: -2, sp: -5, me: -6, mo: -11, tt: -8, en: -5, st: -6, re: -5 },
  P: { hi: 0, me: -1, mo: -4, sp: -6, fl: -6, tt: -9, en: -5, st: -6, re: -5 },
  T: { tt: 0, fl: -3, hi: -7, me: -8, mo: -11, sp: -11, en: -5, st: -6, re: -6 },
  M: { mo: 0, me: 0, hi: -4, fl: -7, tt: -9, sp: -14, en: -3, st: -4, re: -4 },
  R: { fl: 0, tt: -4, hi: -4, me: -8, mo: -12, sp: -8, en: -3, st: -4, re: -4 },
  L: { sp: 0, fl: 0, hi: -5, me: -11, mo: -14, tt: -8, en: -5, st: -6, re: -5 },
};
export const ROLE = { G: 'Overall', C: 'Climber', S: 'Sprinter', K: 'Classics', P: 'Puncheur', T: 'Time trial', M: 'Mountain helper', R: 'Flat helper', L: 'Lead-out' };
const PROGRAM = { G: 'gc', C: 'gc', S: 'sprint', K: 'classic', P: 'hill', T: 'tt', M: 'helper', R: 'helper', L: 'helper' };
const FLOOR = 55;
/** The lowest-rated riders of each team: the ones who ride the Pro races. */
export const PRO_SQUAD = 12;

const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };

/**
 * How much a rider's 2026 results move the level set by hand. Riders are put in order by ranking points
 * and compared with the hand-set order. Half the gap counts, 3 up or 2 down at most (1 down for a star or a
 * rider with no points): a bad or injured year does not make a bad rider, and helpers never score.
 */
function resultShift(level, wanted, points) {
  const gap = Math.round((wanted - level) / 2);
  return Math.max(points && level < 85 ? -2 : -1, Math.min(3, gap));
}

const levelOf = (spec) => +(spec.match(/P(\d\d)/)?.[1] ?? 0);

function ratings(real, type, spec, shift) {
  const set = {};
  let level = 0;
  for (const part of spec.trim().split(/\s+/)) {
    const m = part.match(/^(P|fl|hi|me|mo|tt|sp|en|st|re)(\d\d)$/);
    if (!m) throw new Error(`${real}: cannot read "${part}"`);
    if (m[1] === 'P') level = +m[2]; else set[m[1]] = +m[2];
  }
  if (!level) throw new Error(`${real}: no level`);
  const top = Math.max(90, level);
  level = Math.min(top, level + shift);
  for (const key of Object.keys(set)) set[key] = Math.min(top, set[key] + shift);
  return Object.fromEntries(KEYS.map((key) => {
    if (set[key]) return [key, set[key]];
    const off = SHAPE[type][key];
    // A point either way, always the same for the same rider, so two helpers are not copies.
    const wobble = off === 0 ? 0 : (hash(real + key) % 3) - 1;
    return [key, Math.max(FLOOR, Math.min(level, level + off + wobble))];
  }));
}

const facts = new Map(JSON.parse(read('data/career/riders-2027.facts.json')).map((f) => [`${f.team}|${f.real}`, f]));
const slug = (s) => s.normalize('NFD').replace(/[^A-Za-z]/g, '').toLowerCase();
const wanted = new Map();
{
  let at = null;
  const all = read('data/career/riders-2027.names.txt').split('\n').flatMap((line) => {
    if (line.startsWith('[')) at = line.slice(1, -1);
    if (!line.includes('|') || line.startsWith('#')) return [];
    const [real, , , , spec] = line.split('|');
    return [{ key: `${at}|${real}`, level: levelOf(spec), points: facts.get(`${at}|${real}`)?.points26 ?? 0 }];
  });
  const levels = all.map((r) => r.level).sort((a, b) => b - a);
  // Riders without a point all share the average level of the places they fill.
  const scored = all.filter((r) => r.points).length;
  const rest = Math.round(levels.slice(scored).reduce((a, b) => a + b, 0) / Math.max(1, levels.length - scored));
  all.sort((a, b) => b.points - a.points).forEach((r, i) => wanted.set(r.key, r.points ? levels[i] : rest));
}
const teams = new Map();
let team = null;
for (const line of read('data/career/riders-2027.names.txt').split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  if (line.startsWith('[')) { team = line.slice(1, -1); teams.set(team, []); continue; }
  const [real, first, last, type, spec] = line.split('|');
  const fact = facts.get(`${team}|${real}`);
  if (!fact || !SHAPE[type]) throw new Error(`No facts or type for ${real}`);
  const r = ratings(real, type, spec, resultShift(levelOf(spec), wanted.get(`${team}|${real}`), fact.points26));
  const road = ['fl', 'hi', 'me', 'mo', 'tt', 'sp'].map((k) => r[k]);
  teams.get(team).push({
    id: `${team}-${slug(first[0] + last)}`, real, first, last, country: fact.country, age: 2027 - fact.born, ageKnown: !fact.bornGuess,
    type, program: PROGRAM[type], r, best: Math.max(...road), avg: road.reduce((a, b) => a + b, 0) / 6,
    points: fact.points26, isNew: fact.isNew, sources: fact.sources,
  });
}
for (const riders of teams.values()) {
  riders.sort((a, b) => b.best - a.best || b.avg - a.avg);
  riders.forEach((rider, i) => { rider.pro = i >= riders.length - PRO_SQUAD; });
}
const ids = [...teams.values()].flat().map((r) => r.id);
if (new Set(ids).size !== ids.length) throw new Error('Two riders share an id');

const out = [...teams].flatMap(([teamId, riders]) => riders.map((r) => ({
  id: r.id, first: r.first, last: r.last, country: r.country, teamId, age: r.age, program: r.program, role: ROLE[r.type], proRaces: r.pro,
  attrs: Object.fromEntries(KEYS.map((k) => [LONG[k], r.r[k]])),
})));
fs.writeFileSync(new URL('data/career/riders-2027.json', root), `[\n${out.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);

const defs = [...read('src/career/teams.ts').matchAll(/^ {2}k\('([a-z]+)', '([^']+)', 'world'/gm)].map((m) => ({ id: m[1], name: m[2] }));
fs.mkdirSync(new URL('docs/career/', root), { recursive: true });
fs.writeFileSync(new URL('docs/career/ROSTERS_2027.html', root), page({
  teams: defs.map((d) => ({ ...d, riders: teams.get(d.id), kit: `data:image/webp;base64,${fs.readFileSync(new URL(`src/assets/kits/figures/${d.id}.webp`, root)).toString('base64')}` })),
}));
console.log(`${out.length} riders, ${teams.size} teams`);
