// Writes (or replaces) the loops.mjs config of each replacement loop, from newloops.mjs and the prep-<id>.json that prep.mjs left.
// node addconfigs.mjs [oldId ...]        (no ids: every loop that has a prep file)
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NEW } from './newloops.mjs';
import { PICKS } from './picks.mjs';

const here = (f) => new URL(f, import.meta.url);
const FILE = fileURLToPath(new URL('../../../scripts/real-track/loops.mjs', import.meta.url));
let src = fs.readFileSync(FILE, 'utf8');
const ids = process.argv.slice(2);
const todo = (ids.length ? ids : Object.keys(NEW)).filter((o) => fs.existsSync(here(`prep-${NEW[o].id}.json`)));
const SPURS = fs.existsSync(here('spurs.json')) ? JSON.parse(fs.readFileSync(here('spurs.json'), 'utf8')) : {};
const LAND = { high: 'High Mountains', green: 'Green Hills', limestone: 'Limestone Hills', spruce: 'Sprucelands', desert: 'Desert', grass: 'Grasslands' };
const q = (s) => `'${String(s).replace(/'/g, "\\'")}'`;
const num = (n) => (Math.round(n * 100000) / 100000).toFixed(5);

for (const old of todo) {
  const nw = NEW[old], pre = JSON.parse(fs.readFileSync(here(`prep-${nw.id}.json`), 'utf8'));
  const pick = PICKS.find((p) => p.old === old);
  // Dead-end fingers cut from the line (findneedles.mjs -> spurs.json): [lonA, latA, lonB, latB], the line goes from A straight to B.
  const spurs = SPURS[nw.id] ?? [];
  const spurText = spurs.length ? `\n    spurs: [${spurs.map((c) => `[${c.join(', ')}]`).join(', ')}], // a finger the router rode out and back, 7 m beside the road (Dolomite Crown km 5.9)` : '';
  // the real places: the pick's own list ("Town, Town · Region, Country") and the extras
  const places = [...new Set([...pick.place.split(/[,·()]/).map((t) => t.replace(/^the far side was routed toward /, '').replace(/ and /g, ', ')).flatMap((t) => t.split(',')).map((t) => t.trim()).filter((t) => t.length > 2), ...nw.extraReal])];
  const via = pre.via.map(([lo, la]) => `[${num(lo)}, ${num(la)}]`);
  const viaText = via.reduce((acc, v, i) => acc + (i % 5 === 0 ? '\n      ' : ' ') + v + (i < via.length - 1 ? ',' : ''), '');
  const climbs = nw.climbs.map(([name, by], k) => {
    const rp = pre.ramps[k] ?? [];
    return `      { name: ${q(name)}, inspiredBy: ${q(by)}${rp.length ? `, ramps: [${rp.map((r) => `[${r.join(',')}]`).join(',')}]` : ''} },`;
  }).join('\n');
  const towns = pre.spots.map((km, k) => `      { name: ${q(nw.villages[k])}, km: ${km}, length: 200, village: true },`).join('\n');
  const sc = Object.entries(nw.scenery).map(([k, v]) => `${k}: ${typeof v === 'string' ? q(v) : v}`).join(', ');
  const block = `  ${q(nw.id)}: {
    // ${LAND[nw.landscape]}, built on 2026-12-18 from the suggested replacements (docs/FREE_RIDE_REPLACEMENTS.html); replaces the generated '${old}'.
    // The road is ${pick.place}. The line is the cached data/osm/loop-<id>.json (waypoints every ~1.5 km along the measured replacement); heights: design/${nw.id}.json (the old loop's profile laid on it).
    code: ${q(nw.code)},
    realPlaces: [${places.map(q).join(', ')}],
    name: ${q(nw.name)},
    description: ${q(nw.description)},
    difficulty: ${q(nw.difficulty)},
    landscape: ${q(nw.landscape)},
    design: true,
    // The planned line, gravel stretches ridden as asphalt (as the 28 planned loops, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,${pre.profile !== 'fastbike' ? `\n    profile: ${q(pre.profile)},` : ''}
    scenery: { ${sc} },
    via: [${viaText}
    ],${spurText}
    climbs: [
${climbs}
    ],${nw.river ? `\n    river: ${nw.river},` : ''}
    towns: [
${towns}
    ],
  },
`;
  const head = `  ${q(nw.id)}: {`;
  const at = src.indexOf('\n' + head);
  if (at >= 0) {
    const end = src.indexOf('\n  },\n', at) + '\n  },\n'.length;
    src = src.slice(0, at + 1) + block + src.slice(end);
  } else {
    const last = src.lastIndexOf('\n};');
    src = src.slice(0, last + 1) + block + src.slice(last + 1);
  }
  console.log('config', nw.id, `${pre.km} km, ${pre.via.length} via, ${pre.spots.length} villages`);
}
fs.writeFileSync(FILE, src);
