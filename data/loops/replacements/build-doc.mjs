// Builds docs/FREE_RIDE_REPLACEMENTS.html: each generated Free ride loop next to a real-road replacement,
// top view and side view, before and after, on one scale per pair.
// node data/loops/replacements/build-doc.mjs   (reads before.json, measured.json, picks.mjs here)
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PICKS, LAND, STAYS } from './picks.mjs';
import { fit, ground } from './fit.mjs';
import { NEW } from './newloops.mjs';

const PLACEMENTS = {};
const medianOf = (a) => [...a].sort((u, v) => u - v)[a.length >> 1];

const here = (f) => new URL(f, import.meta.url);
const BEFORE = JSON.parse(fs.readFileSync(here('before.json'), 'utf8'));
const AFTER = JSON.parse(fs.readFileSync(here('measured.json'), 'utf8'));
const out = process.argv[2] || fileURLToPath(new URL('../../../docs/FREE_RIDE_REPLACEMENTS.html', import.meta.url));

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
const fmt = (n) => Math.round(n).toLocaleString('en-GB');
const nice = (v, list) => list.find((x) => x >= v) ?? list.at(-1);

/** One loop in a common shape: metres top view, height every 100 m, climbs in km. */
function before(id) {
  const b = BEFORE[id];
  return {
    km: b.km, ascent: b.ascentM, elev: b.elev,
    pts: b.path.map(([x, z]) => [x, z]),
    climbs: b.climbs.map((c) => ({ s: c.start / 1000, km: c.length / 1000, gain: c.gain, avg: c.avg * 100, name: c.name })),
    north: false,
  };
}
/** A real loop already in the game (src/routes/real/loops): top view every ~80 m, height every 100 m, climbs of 50 m or more found in the profile. */
function realLoop(id) {
  const t = JSON.parse(fs.readFileSync(here(`../../../src/routes/real/loops/${id}.json`), 'utf8')).track;
  const cum = [0];
  for (let i = 1; i < t.x.length; i++) cum.push(cum[i - 1] + Math.hypot(t.x[i] - t.x[i - 1], t.z[i] - t.z[i - 1]));
  const total = cum.at(-1), pts = [], elev = [];
  let j = 0;
  for (let d = 0; d <= total; d += 100) { while (cum[j] < d && j < cum.length - 1) j++; elev.push(t.y[j]); if (elev.length % 1 === 0) pts.push([t.x[j], t.z[j]]); }
  const e = elev, st = 0.1, climbs = [];
  let a = 0, p = 0;
  for (let k = 1; k < e.length; k++) {
    if (e[k] > e[p]) p = k;
    if (p === a && e[k] < e[a]) a = k;
    if (e[p] - e[k] > 15) { if (e[p] - e[a] >= 50) climbs.push({ s: a * st, km: (p - a) * st, gain: e[p] - e[a], avg: (e[p] - e[a]) / ((p - a) * st * 10) }); a = k; p = k; }
    else if (e[k] < e[a]) { a = k; p = k; }
  }
  if (e[p] - e[a] >= 50) climbs.push({ s: a * st, km: (p - a) * st, gain: e[p] - e[a], avg: (e[p] - e[a]) / ((p - a) * st * 10) });
  let up = 0;
  for (let k = 1; k < e.length; k++) up += Math.max(0, e[k] - e[k - 1]);
  return { km: total / 1000, ascent: up, elev, pts, climbs, north: true };
}
/** The replacement: the real road line carrying the OLD profile (planned), stretched to the real length.
 *  fit() says where on the routed line (and in which direction) the real hills agree best with the old profile. */
function placed(p) {
  const b = BEFORE[p.old], a = AFTER[p.key];
  // start: among the starts whose class fit is within 2 points of the best, the one that keeps the planned heights nearest the real ground
  const gapAt = (s) => { const g = ground(p.key, s.dir, s.shift, b.elev.length), d = b.elev.map((v, i) => v - g[i]), md = medianOf(d); return d.reduce((u, v) => u + Math.abs(v - md), 0) / d.length; };
  const f = fit(p.old, p.key, (all) => { const top = Math.max(...all.map((x) => x.score)); return all.filter((x) => x.score >= top - 0.02).map((x) => ({ x, g: gapAt(x) })).reduce((u, v) => (v.g < u.g ? v : u)).x; });
  const n = b.elev.length, ratio = a.km / b.km;
  const sh = a.shape.slice();
  if (f.dir < 0) sh.reverse();
  const k = Math.round((f.shift / n) * (sh.length - 1));
  const rot = sh.slice(k).concat(sh.slice(1, k + 1));
  const g = ground(p.key, f.dir, f.shift, n);
  // the real ground is drawn at the height where it sits on average under the planned profile
  const diff = b.elev.map((v, i) => v - g[i]), med = [...diff].sort((u, v) => u - v)[n >> 1];
  const gaps = diff.map((d) => Math.abs(d - med));
  const gapMean = gaps.reduce((u, v) => u + v, 0) / n, gapMax = Math.max(...gaps);
  return {
    km: a.km, ascent: b.ascentM, elev: b.elev, step: a.km / n, ratio,
    ground: g.map((v) => v + med), gapMean, gapMax, groundAscent: a.ascent, groundMin: a.min, groundMax: a.max,
    pts: rot.map(([x, y]) => [x, -y]),
    climbs: b.climbs.map((c) => { const km = (c.length / 1000) * ratio; return { s: (c.start / 1000) * ratio, km, gain: c.gain, avg: c.gain / (km * 10) }; }),
    north: true, fit: f, startKm: (f.shift / n) * a.km,
  };
}

/** Match: length within 3 % and a ground fit of 70 % is strong; within 7 % and a fit of 50 % (or a mean height gap under 70 m) is fair; else weak.
 *  Nearly flat routes (under 4 m of climbing per km) are judged on their flats only: their few small rises can not be found on real ground. */
function rate(p, r) {
  const b = BEFORE[p.old], flat = b.ascentM / b.km < 4;
  const score = flat ? r.fit.flats : r.fit.score;
  const dl = Math.abs(r.ratio - 1) * 100;
  const m = dl <= 3 && score >= 0.7 ? 'Strong' : dl <= 7 && (score >= 0.5 || r.gapMean <= 70) ? 'Fair' : 'Weak';
  return { match: m, score, flat, dl };
}

function ranges(c, km) {
  let a = c.s, b = c.s + c.km;
  const r = [];
  if (a < 0) { r.push([km + a, km]); a = 0; }
  if (b > km) { r.push([0, b - km]); b = km; }
  r.push([a, b]);
  return r.filter(([x, y]) => y > x);
}

function mapSvg(r, span, label) {
  const S = 300, pad = 20, sc = (S - 2 * pad) / span;
  const xs = r.pts.map((p) => p[0]), ys = r.pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const ox = (S - (x1 - x0) * sc) / 2, oy = (S - (y1 - y0) * sc) / 2;
  const pt = r.pts.map(([x, y]) => [ox + (x - x0) * sc, oy + (y - y0) * sc]);
  const cum = [0];
  for (let i = 1; i < r.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]));
  const k = r.km / cum.at(-1);
  const kmAt = cum.map((d) => d * k);
  const P = (q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`;
  const at = (km) => {
    const i = kmAt.findIndex((v) => v >= km);
    if (i <= 0) return pt[Math.max(i, 0)];
    const t = (km - kmAt[i - 1]) / (kmAt[i] - kmAt[i - 1] || 1);
    return [pt[i - 1][0] + t * (pt[i][0] - pt[i - 1][0]), pt[i - 1][1] + t * (pt[i][1] - pt[i - 1][1])];
  };
  let s = `<svg class="map" viewBox="0 0 ${S} ${S}" role="img" aria-label="${esc(label)}: top view${r.north ? ', north up' : ''}">`;
  s += `<polyline class="road" points="${pt.map(P).join(' ')}"/>`;
  for (const c of r.climbs) for (const [a, b] of ranges(c, r.km)) {
    const seg = [at(a), ...pt.filter((_, i) => kmAt[i] > a && kmAt[i] < b), at(b)];
    s += `<polyline class="mclimb${c.avg < 3 ? ' soft' : ''}" points="${seg.map(P).join(' ')}"/>`;
  }
  const a1 = at(r.km * 0.1), a2 = at(r.km * 0.1 + Math.max(0.15, r.km * 0.012));
  const ang = (Math.atan2(a2[1] - a1[1], a2[0] - a1[0]) * 180) / Math.PI;
  s += `<path class="arrow" d="M-6,-6 L7,0 L-6,6 Z" transform="translate(${P(a1)}) rotate(${ang.toFixed(0)})"/>`;
  const [sx, sy] = pt[0];
  s += `<circle class="start" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="5"/>`;
  const sk = nice((span / 1000) * 0.25, [0.5, 1, 2, 5, 10, 20, 25]);
  s += `<line class="scale" x1="12" x2="${(12 + sk * 1000 * sc).toFixed(1)}" y1="288" y2="288"/><text class="axis" x="12" y="281">${sk} km</text>`;
  if (r.north) s += `<text class="axis" x="290" y="16" text-anchor="end">N ↑</text>`;
  return s + '</svg>';
}

function profileSvg(r, maxKm, mPerPx, label) {
  const e = r.elev, st = r.step ?? 0.1; // km between two samples
  const W = 640, base = 138, x0 = 8, pxKm = (W - 16) / maxKm;
  const lo = Math.min(...e), hi = Math.max(...e);
  const X = (km) => x0 + km * pxKm, Y = (m) => base - (m - lo) / mPerPx;
  const pts = e.map((m, i) => `${X(i * st).toFixed(1)},${Y(m).toFixed(1)}`);
  const H = 164;
  let s = `<svg class="profile" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}: side view, ${fmt(lo)} to ${fmt(hi)} m">`;
  s += `<path class="area" d="M${x0},${base} L${pts.join(' L')} L${X((e.length - 1) * st).toFixed(1)},${base} Z"/>`;
  if (r.ground) s += `<polyline class="ground" points="${r.ground.map((m, i) => `${X(i * st).toFixed(1)},${Y(m).toFixed(1)}`).join(' ')}"/>`;
  s += `<polyline class="line" points="${pts.join(' ')}"/>`;
  r.climbs.forEach((c, i) => {
    for (const [a, b] of ranges(c, r.km)) {
      const i0 = Math.max(0, Math.round(a / st)), i1 = Math.min(e.length - 1, Math.round(b / st));
      const seg = [];
      for (let j = i0; j <= i1; j++) seg.push(`${X(j * st).toFixed(1)},${Y(e[j]).toFixed(1)}`);
      if (seg.length > 1) s += `<polyline class="climb${c.avg < 3 ? ' soft' : ''}" points="${seg.join(' ')}"/>`;
    }
    const [a, b] = ranges(c, r.km).sort((u, v) => v[1] - v[0] - (u[1] - u[0]))[0];
    const jm = Math.min(e.length - 1, Math.round(((a + b) / 2) / st));
    s += `<text class="cnum" x="${X((a + b) / 2).toFixed(1)}" y="${Math.max(12, Y(e[jm]) - 10).toFixed(1)}">${i + 1}</text>`;
  });
  s += `<line class="base" x1="${x0}" x2="${W - 8}" y1="${base}" y2="${base}"/>`;
  const step = maxKm > 60 ? 10 : 5;
  for (let k = 0; k <= maxKm; k += step) {
    const x = X(k), last = k + step > maxKm;
    s += `<line class="tick" x1="${x}" x2="${x}" y1="${base}" y2="${base + 4}"/><text class="axis" x="${x}" y="${base + 17}" text-anchor="${k === 0 ? 'start' : last ? 'end' : 'middle'}">${k}${last ? ' km' : ''}</text>`;
  }
  s += `<text class="axis" x="${W - 8}" y="12" text-anchor="end">${r.ground ? 'planned heights: ' : ''}lowest ${fmt(lo)} m · highest ${fmt(hi)} m</text></svg>`;
  return s;
}

function climbList(r, named) {
  if (!r.climbs.length) return '<p class="none">No climb of 50 m or more.</p>';
  return '<ol>' + r.climbs.map((c) => {
    const at = c.s < 0.05 ? 'from the start' : `from km ${f1(c.s)}`;
    const extra = c.max500 != null ? ` · steepest 500 m ${f1(c.max500)} %` : '';
    return `<li class="${c.avg < 3 ? 'soft' : ''}">${named && c.name ? esc(c.name) + ': ' : ''}${f1(c.km)} km, ${fmt(c.gain)} m, ${f1(c.avg)} %<span> · ${at}${extra}</span></li>`;
  }).join('') + '</ol>';
}

function panel(kind, title, sub, r, span, maxKm, mPerPx, named, tag) {
  const legend = r.ground ? `<p class="legend"><i class="key line"></i> planned profile (the old one) <i class="key ground"></i> the real ground under the road, matched to the planned heights on average: it really lies at ${fmt(r.groundMin)} to ${fmt(r.groundMax)} m with ${fmt(r.groundAscent)} m of climbing</p>` : '';
  return `<div class="panel ${kind}"><div class="ph"><span class="tag">${tag ?? (kind === 'old' ? 'Before' : 'After')}</span><h4>${esc(title)}</h4><p class="sub">${esc(sub)}</p>
<dl><div><dt>km</dt><dd>${f1(r.km).replace(/\.0$/, '')}</dd></div><div><dt>m up</dt><dd>${fmt(r.ascent)}</dd></div><div><dt>climbs</dt><dd>${r.climbs.length || '–'}</dd></div></dl></div>
${mapSvg(r, span, title)}${profileSvg(r, maxKm, mPerPx, title)}${legend}${climbList(r, named)}</div>`;
}


const img = (f) => 'data:image/jpeg;base64,' + fs.readFileSync(here(f)).toString('base64');
const INDEX = JSON.parse(fs.readFileSync(here('../../../src/routes/real/loopIndex.json'), 'utf8'));
/** The other Desert maps: real loops already in the game. Their route, length and height stay; only the world around the road changes. */
const DESERT_MAPS = [
  { id: 'red-mesa', short: 'Starts in the canyon with the walls at full height; over the 15 km climb they fall away and the land opens to the mesa top; on the way down they rise again.', place: 'Colorado National Monument, near Fruita · Colorado, USA',
    look: 'The map that becomes “the climb out of the canyon”. It starts on the canyon floor with the walls at full height, and as the road climbs 15 km up to the mesa the walls fall away on both sides and the land opens up (the third picture above). On the long way down the walls rise again and the ride ends back in the canyon. The road, the length and the 1,092 m of climbing do not change.',
    notes: ['The wall height follows the road height: full at the lowest point of the loop, about a third at the top of the climb.', 'The real road already runs in a real canyon country, so the land under it fits the picture.'] },
  { id: 'gypsum-gulches', short: 'A narrow canyon with lower walls, rock towers close to the road and boulders in the gullies.', place: 'Tabernas desert · Almería, Spain',
    look: 'Rolling road through dry gullies with no long climb: a narrow canyon with lower walls (about two thirds of the Dune Sea walls), the rock towers and mushrooms close to the road, and boulders in the gullies.',
    notes: ['Route, length and height unchanged.'] },
  { id: 'ember-fields', short: 'The same walls in dark volcanic stone: they dip a little on each of the four climbs and rise between them.', place: 'Lanzarote · Canary Islands, Spain',
    look: 'Four even climbs over bare volcanic ground. The same walls and rocks, but in dark volcanic stone instead of rust: the walls fall a little on each climb and rise again between them. A shorter loop, so the rock towers come close together.',
    notes: ['Route, length and height unchanged.', 'Dark tint is the one change to the model colours here.'] },
  { id: 'sunflat-basin', short: 'A wide canyon floor: the walls stand far back and are the tallest of all, the road stays flat.', place: 'Borrego Springs · California, USA',
    look: 'Flat, 54 m of climbing in 20 km. A wide canyon floor: the walls stand further back (about 150 m) and are the tallest of all the maps, so the ride feels like crossing the bottom of a huge canyon. Straight roads and long views stay.',
    notes: ['Route, length and height unchanged. Flat stays flat for Career mode.'] },
  { id: 'scarlet-escarpment', short: 'Wall on the cliff side only, the other side open to the valley; it rises with the road.', place: 'Red Rock Canyon Scenic Drive, near Las Vegas · Nevada, USA',
    look: 'A one-way drive below red sandstone cliffs, one long climb and a long fast descent. The wall stands on the cliff side only and the other side stays open to the valley; it climbs with the road and the rock towers sit at the foot of the cliff.',
    notes: ['Route, length and height unchanged.'] },
];
const TURNS = JSON.parse(fs.readFileSync(here('turns.json'), 'utf8'));
const MPP = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40];
/** What has been built from the suggestions (built.json, written by checkbuilt.mjs). */
function builtBlock() {
  if (!fs.existsSync(here('built.json'))) return '';
  const B = JSON.parse(fs.readFileSync(here('built.json'), 'utf8'));
  const byId = Object.fromEntries(Object.entries(NEW).map(([old, n]) => [n.id, { old, n }]));
  const rows = B.map((r) => {
    const { old, n } = byId[r.id], o = BEFORE[old], land = PICKS.find((p) => p.old === old).land;
    return `<tr class="${land}"><th scope="row">${esc(n.name)}<span>${esc(LAND[land].name)}</span></th><td>${f1(o.km)} → ${f1(r.km)}</td><td>${fmt(o.ascentM)} → ${fmt(r.up)}</td><td>${r.alike} %</td><td>${r.gap} m</td><td>${r.minR} m</td><td>${r.crossings} / ${r.twice} %</td></tr>`;
  }).join('');
  return `<div class="changes" id="built"><b>Built on 2026-12-18: ${B.length} of the 14 loops are in the game (on a branch, not merged)</b>
<ul>
<li>Each is a real loop of the game now (planned profile = the old loop’s profile laid on the real road, as for the 28 planned loops), in its landscape, with made-up villages, rivers and the old climb names. The old generated loops are hidden from the road pickers; Career stages keep using them.</li>
<li><b>Dune Sea is not built yet.</b> I found that the router’s first Fuerteventura line had 7.9 km of motorway (the “main road” figure left motorways out, my mistake: a bike may not ride them), and the first Headland Run line 23.9 km (before cleaning). Headland Run is re-routed for bikes without any: 67.0 km as built, 4.8 % shorter than the old loop. A ring of Fuerteventura without motorway needs 46 km (15 % longer than the old 40 km) or 36 km (11 % shorter) to stay on paved roads, and Joshua Tree, Sedona and Moab gave nothing usable. Until you choose, the generated Dune Sea stays in the Desert list.</li>
<li>Columns: length and climbing old → built; <i>grade classes alike</i> = the share of the road whose 1 km gradient class (climb, flat, descent) is the same as in the old loop; <i>side-view gap</i> = mean height difference of the two profiles in metres; sharpest turn as a radius; crossings / road ridden twice. No crossing and no road ridden twice anywhere. Where the old profile’s wall or descent is steeper than a real road of this length can be ridden under the 16 % trainer limit, the new climb is a little lower: two Wall Lanes walls (9 and 11 m), one Headland Run climb and Gritstone Circuit’s first (4 m each), Almond Coast’s three climbs (6 to 12 m) and Dolomite Crown’s third and fifth (8 m each).</li>
</ul>
<div class="scroll"><table><thead><tr><th>Loop</th><th>km</th><th>m up</th><th>Grade classes alike</th><th>Side-view gap</th><th>Sharpest turn</th><th>Crossings / twice</th></tr></thead><tbody>${rows}</tbody></table></div></div>
`;
}
function desertIntro() {
  const defs = [
    { name: 'Dune Sea', turn: TURNS['dune-sea'].min, now: 'invented loop → real road (below)', km: f1(BEFORE.dunes.km) + ' → ' + f1(AFTER[PICKS.find((p) => p.old === 'dunes').key].km), up: fmt(BEFORE.dunes.ascentM), look: 'Valley floor for the whole ride; the one 3 km rim climb (km 13) is the road climbing toward the rim, the walls drop as it goes up and rise again on the way down.' },
    ...DESERT_MAPS.map((d) => ({ name: INDEX[d.id].name, turn: TURNS[d.id].min, now: 'real road, unchanged', km: f1(INDEX[d.id].length / 1000), up: fmt(INDEX[d.id].ascent), look: d.short })),
  ];
  return `<div class="canyon"><h3>The Desert look: a ride in the valley of a canyon</h3>
<p>Your wish: every Desert map rides on the floor of a Grand Canyon, with huge rock walls on both sides, and the 3D desert rocks we already have (towers, mushrooms, windows, arches, rubble) used in these worlds. Red Canyon, the map with the big climb, becomes the climb out of the canyon. Distance and height of every map stay exactly as they are; no route is built or changed yet.</p>
<figure class="wide"><img src="${img('canyon-valley.jpg')}" alt="Riders on a desert road between two high rust-red canyon walls, rock towers and an arch on the valley floor, golden evening light"><figcaption><b>The valley.</b> The ride on the canyon floor: walls in three tiers on each side, the nearest 36 m from the road, the desert rock towers and boulders on the floor in the same rust as the walls. Evening light shown; any time of day works.</figcaption></figure>
<div class="two"><figure><img src="${img('canyon-arch.jpg')}" alt="The road passing under a natural rock arch between canyon walls"><figcaption><b>The arch.</b> The road arch (about 32 m across at the size shown) spans the road in one or two places per map, never where a real bridge or tunnel is, with clear ground round its legs.</figcaption></figure>
<figure><img src="${img('canyon-rim.jpg')}" alt="Lower rock walls far from the road, the land open under a wide sky"><figcaption><b>Near the top of a climb.</b> The walls are about two thirds of the size and 2.5 times as far from the road: the canyon opens out. This is how Red Canyon ends its climb.</figcaption></figure></div>
<p class="fit">This is a look study, not a map: a preview page built for this (branch <code>feature/desert-canyon</code>, not merged) that uses the game’s own cliff faces scaled to about 40 to 210 m, tinted rust, in three tiers per side (nearest wall 36 m from the road, adjustable with <code>&amp;wall=</code>), the eight desert rock models, the boulders and the road arch on the floor, each tinted so that its average colour equals the walls’, and the game’s riders. Nothing is placed in any world yet. The preview draws about 450,000 triangles in 340 draw calls without any batching, so in the game the walls would go through the same instancing and far models as the other rocks, and I would check the frame rate on this laptop before building it.</p>
<ul>
<li><b>Walls follow the road height:</b> tall where the road is lowest, falling away as it climbs out, rising again on the way down. On flat maps they keep one height and stand further back.</li>
<li><b>Rocks:</b> the desert models stand on the valley floor 11 to 30 m from the road, boulders at the roadside and the foot of the walls, scree where the walls meet the floor. Wall faces are the existing cliff models: no new model types. Every rock model has the same average colour as the walls, so they read as one stone.</li>
<li><b>No sharp turns (your caution):</b> a wall or rock row follows the road at a fixed distance, so it can only be built where the road bends gently. The sharpest turn on the six roads is a radius of 25 to 44 m over 30 m of road (table below): none is a hairpin. Where a bend is tighter than 60 m the inside wall is pushed back so it never reaches the road, and a wall is never bent round a turn tighter than 25 m. For Dune Sea the figure is on the raw routed line, before the game builder smooths it.</li>
<li><b>No overlapping objects (your caution):</b> the preview already places everything by footprint: walls sit side by side by their real width, each tier starts behind the back of the one in front, and every rock goes on free ground at least 2 m from the road edge, with the arch keeping its own clear ground. When the maps are generated the same rule runs on every map, with a test that fails if two footprints overlap, or an object sits on a bridge, a tunnel, a building, a sign or the road.</li>
<li><b>Routes:</b> only Dune Sea gets a new road (it was invented). The other five keep their real road, length and height.</li>
</ul>
<div class="scroll"><table><thead><tr><th>Map</th><th>Road</th><th>km</th><th>m up</th><th>Sharpest turn</th><th>The canyon look</th></tr></thead><tbody>${defs.map((d) => `<tr class="desert"><th scope="row">${esc(d.name)}</th><td>${esc(d.now)}</td><td>${d.km}</td><td>${d.up}</td><td>${d.turn} m<span>radius</span></td><td class="wrap">${esc(d.look)}</td></tr>`).join('')}</tbody></table></div></div>`;
}
function desertMaps() {
  return DESERT_MAPS.map((d) => {
    const r = realLoop(d.id), ix = INDEX[d.id];
    r.km = ix.length / 1000; r.ascent = ix.ascent;
    const maxKm = Math.ceil(r.km / 10) * 10, mPerPx = nice(rangeOf(r) / 112, MPP);
    return `<article id="${d.id}" class="desert"><div class="head"><div><h3>${esc(ix.name)} <i>road unchanged</i></h3><p class="where">Real road (internal, never shown in the game): ${esc(d.place)}</p></div><span class="match">Look only</span></div>
<div class="pair">${panel('old', ix.name, 'The loop in the game now', r, spanOf(r), maxKm, mPerPx, false, 'Now and after')}<div class="notes"><p>${esc(d.look)}</p><ul>${d.notes.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div></div></article>`;
  }).join('');
}

const rows = [], sections = [];
const spanOf = (r) => { const xs = r.pts.map((q) => q[0]), ys = r.pts.map((q) => q[1]); return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)); };
const rangeOf = (r) => Math.max(...r.elev) - Math.min(...r.elev);
for (const land of Object.keys(LAND)) {
  const items = PICKS.filter((p) => p.land === land);
  const stayArts = STAYS.filter((q) => q.land === land).map((q) => {
    const b = before(q.old), def = BEFORE[q.old], maxKm = Math.ceil(b.km / 10) * 10, mPerPx = nice(rangeOf(b) / 112, [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40]);
    rows.push(`<tr class="${land}"><td><a href="#${q.old}">${esc(def.name)}</a><span>${esc(LAND[land].name)}</span></td><th scope="row">Stays as it is<span>no replacement</span></th><td>${f1(b.km)}<span>unchanged</span></td><td>${fmt(b.ascent)}<span>unchanged</span></td><td>${b.climbs.length || '–'}</td><td>–</td><td>–</td><td class="m">Stays</td></tr>`);
    return `<article id="${q.old}" class="${land}"><div class="head"><div><h3>${esc(def.name)} <i>stays as it is</i></h3><p class="where">No replacement: you like how it circles the lake.</p></div><span class="match">Stays</span></div>
<div class="pair">${panel('old', def.name, 'The loop in the game now', b, spanOf(b), maxKm, mPerPx, true, 'Now and after')}<div class="notes"><p>${esc(q.why)}</p></div></div></article>`;
  }).join('');
  const arts = stayArts + items.map((p) => {
    const b = before(p.old), a = placed(p), def = BEFORE[p.old], rt = rate(p, a);
    PLACEMENTS[p.old] = { key: p.key, dir: a.fit.dir, shift: a.fit.shift, n: BEFORE[p.old].elev.length, startKm: +a.startKm.toFixed(3), kmReal: a.km, kmOld: BEFORE[p.old].km };
    p.match = rt.match;
    const nm = p.name ?? def.name, kept = p.name == null;
    const cls = rt.match === 'Weak' ? 'weak' : rt.match === 'Strong' ? 'strong' : '';
    const span = Math.max(spanOf(b), spanOf(a));
    const maxKm = Math.ceil(Math.max(b.km, a.km) / 10) * 10;
    const range = (r) => Math.max(...r.elev) - Math.min(...r.elev);
    const mPerPx = nice(Math.max(range(b), range(a), Math.max(...a.ground) - Math.min(...a.ground)) / 112, [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40]);
    const m = AFTER[p.key], pc = (x) => Math.round(x * 100);
    const dkm = (a.ratio - 1) * 100, sgn = dkm >= 0 ? '+' : '−';
    const roads = `${m.majorPct} % main road · ${m.pathPct} % cycle path or track · ${m.unpavedPct} % unpaved · ${m.twicePct} % ridden twice`;
    const fitTxt = `Length ${f1(a.km)} km against ${f1(b.km)} km (${sgn}${f1(Math.abs(dkm))} %): the old profile is stretched by that much, so every climb and flat keeps its order and its height, only a little longer or shorter. Real ground under it: where the planned profile climbs the real road climbs for ${pc(a.fit.climbs)} % of that distance, where it is flat the real road is flat for ${pc(a.fit.flats)} %, where it descends the real road descends for ${pc(a.fit.desc)} %. The planned heights are ${fmt(a.gapMean)} m from the real ground on average and ${fmt(a.gapMax)} m at most.${rt.flat ? ' This loop is nearly flat, so only the flats count for the rating.' : ''} Best start found: ${f1(a.startKm)} km along the routed line, ridden ${a.fit.dir > 0 ? 'in the routed direction' : 'in reverse'}.`;
    rows.push(`<tr class="${land}"><td><a href="#${p.old}">${esc(def.name)}</a><span>${esc(LAND[land].name)}</span></td><th scope="row">${kept ? 'Same name' : esc(p.name)}<span>${esc(p.place.split(' · ')[1] || '')}</span></th><td>${f1(b.km)} → ${f1(a.km)}<span>${sgn}${f1(Math.abs(dkm))} %</span></td><td>${fmt(b.ascent)}<span>real ground ${fmt(a.groundAscent)}</span></td><td>${b.climbs.length || '–'}</td><td>${pc(rt.score)} %<span>${rt.flat ? 'flats only' : 'all parts'}</span></td><td>${fmt(a.gapMean)} / ${fmt(a.gapMax)}<span>mean / max m</span></td><td class="m ${cls}">${esc(rt.match)}</td></tr>`);
    return `<article id="${p.old}" class="${land}"><div class="head"><div><h3>${esc(def.name)} ${kept ? '<i>on a real road, same name</i>' : `<i>→</i> ${esc(p.name)}`}</h3>
<p class="where">Real road (internal, never shown in the game): ${esc(p.place)}</p></div><span class="match ${cls}">${esc(rt.match)}</span></div>
<div class="pair">${panel('old', def.name, 'Generated: invented road', b, span, maxKm, mPerPx, true)}${panel('new', nm, `Real road line, old profile laid on it (${sgn}${f1(Math.abs(dkm))} % long)`, a, span, maxKm, mPerPx, true)}</div>
<div class="notes"><p>${esc(p.why)}</p><p class="fit">${esc(fitTxt)}</p><p class="roads">${esc(roads)} · steepest real climb 500 m ${f1(Math.max(0, ...m.climbs.map((c) => c.max500)))} %</p><ul>${p.checks.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div></article>`;
  }).join('');
  const n = items.length, st = stayArts ? ` ${STAYS.filter((q) => q.land === land).length} stays as it is.` : '';
  sections.push(`<section class="${land}" id="land-${land}"><header><h2>${esc(LAND[land].name)}</h2><p>${esc(LAND[land].note)} ${n === 1 ? '1 loop' : n + ' loops'} to replace.${st}</p></header>${land === 'desert' ? desertIntro() : ''}${arts}${land === 'desert' ? desertMaps() : ''}</section>`);
}

const strong = PICKS.filter((p) => p.match === 'Strong').length, weak = PICKS.filter((p) => p.match.startsWith('Weak')).length;
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light">
<title>Free Ride: real-road replacements for the generated loops</title>
<style>
/* VOICE: plain planning document. IDEA: each generated loop next to its suggested real road, before and after.
   PICTURE: top view (north up on real roads) and side view per loop, one scale per pair, climbs in orange.
   COLOUR and TYPE: landscape colours per section, grey for the old loop, orange climbs; condensed figures. */
:root{color-scheme:dark;--bg:light-dark(#f4f6f3,#101614);--fg:light-dark(#17201c,#e7ede9);--mute:light-dark(#5b6a63,#98a8a0);--rule:light-dark(#cfd8d2,#2a3631);--panel:light-dark(#fff,#17201d);
--climb:light-dark(#d4560b,#fb8c4a);--old:light-dark(#7a8580,#8d9892);--high:light-dark(#2f6f9f,#6fb2e0);--green:light-dark(#4d7c2a,#9cc96a);--limestone:light-dark(#8a7440,#d3bd82);--spruce:light-dark(#17655a,#5cbfae);--desert:light-dark(#a9502a,#e8926a);--grass:light-dark(#6b7d1f,#bccb6a);
--good:light-dark(#1d6b3a,#79d39a);--bad:light-dark(#9a2b1f,#f08a7e);--tone:var(--fg);--display:'Barlow Condensed','Arial Narrow','Helvetica Neue',sans-serif;--text:system-ui,-apple-system,'Segoe UI',sans-serif}
html[data-theme=light]{color-scheme:light}
*{box-sizing:border-box;min-width:0}
.high{--tone:var(--high)}.green{--tone:var(--green)}.limestone{--tone:var(--limestone)}.spruce{--tone:var(--spruce)}.desert{--tone:var(--desert)}.grass{--tone:var(--grass)}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 var(--text);padding:32px max(16px,4vw) 64px;font-variant-numeric:tabular-nums;overflow-x:clip}
main{max-width:1040px;margin:0 auto;display:flex;flex-direction:column;gap:40px}
h1,h2,h3,h4{font-family:var(--display);margin:0;line-height:1.05;text-wrap:balance;font-weight:700}h1{font-size:48px}h2{font-size:36px;color:var(--tone)}h3{font-size:30px}h3 i{font-style:normal;color:var(--mute);padding:0 .15em}h4{font-size:24px}p{margin:0;max-width:72ch}
.intro{display:flex;flex-direction:column;gap:12px}.intro ul{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:4px;max-width:78ch}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%}th,td{padding:7px 8px;border-bottom:1px solid var(--rule);text-align:right;white-space:nowrap}th{text-align:left;font-weight:600;white-space:normal}th span,td span{display:block;font-weight:400;font-size:13px;color:var(--mute)}
thead th{font-size:13px;color:var(--mute);font-weight:500}thead th:last-child{text-align:right}td:first-child,td:nth-child(2),thead th:nth-child(-n+2){text-align:left}td a{color:var(--tone);font:700 19px var(--display)}tbody th{color:var(--fg)}
td.m{font-weight:600}td.strong,.match.strong{color:var(--good)}td.weak,.match.weak{color:var(--bad)}
section{display:flex;flex-direction:column;gap:28px}section>header{border-bottom:3px solid var(--tone);padding-bottom:8px}section>header p{color:var(--mute)}
article{background:var(--panel);border:1px solid var(--rule);padding:20px;display:flex;flex-direction:column;gap:16px;scroll-margin-top:12px}
.head{display:flex;gap:16px;justify-content:space-between;align-items:flex-start;flex-wrap:wrap}.where{color:var(--mute);font-size:14px;margin-top:4px}.match{font:700 20px var(--display);text-transform:uppercase;letter-spacing:.04em;white-space:nowrap}
.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}.panel{display:flex;flex-direction:column;gap:10px}
.ph{display:grid;grid-template-columns:1fr auto;gap:2px 12px;align-items:end}.tag{grid-column:1/-1;font:700 14px var(--display);letter-spacing:.08em;text-transform:uppercase;color:var(--mute)}.panel.new .tag{color:var(--tone)}
.ph h4{align-self:end}.sub{grid-column:1;color:var(--mute);font-size:13px}
dl{grid-column:2;grid-row:2/4;display:flex;gap:16px;margin:0}dl div{display:flex;flex-direction:column-reverse;align-items:flex-end}dd{margin:0;font:700 34px/1 var(--display)}dt{font-size:12px;color:var(--mute)}
svg{display:block;width:100%;height:auto}.map{max-width:300px;justify-self:center;background:var(--bg);border-radius:2px}
.road{fill:none;stroke:var(--tone);stroke-width:2.6;stroke-linejoin:round}.old .road{stroke:var(--old)}
.mclimb{fill:none;stroke:var(--climb);stroke-width:5;stroke-linecap:round;stroke-linejoin:round}.mclimb.soft,.climb.soft{opacity:.45}
.arrow{fill:var(--fg)}.start{fill:var(--fg);stroke:var(--panel);stroke-width:1.5}
.axis{font:12px var(--text);fill:var(--mute)}.scale,.base,.tick{stroke:var(--mute);stroke-width:1}
.area{fill:var(--tone);opacity:.16}.old .area{fill:var(--old)}.line{fill:none;stroke:var(--tone);stroke-width:1.6}.old .line{stroke:var(--old)}.climb{fill:none;stroke:var(--climb);stroke-width:3.4;stroke-linejoin:round}.cnum{font:700 15px var(--display);fill:var(--climb);text-anchor:middle}
ol{margin:0;padding-left:22px;display:flex;flex-direction:column;gap:3px;font-size:15px}li::marker{color:var(--climb);font-weight:700}li span{color:var(--mute);font-size:13px}li.soft{color:var(--mute)}.none{color:var(--mute);font-size:15px}
.notes{display:flex;flex-direction:column;gap:8px;border-top:1px solid var(--rule);padding-top:12px}.notes ul{margin:0;padding-left:20px;font-size:15px;display:flex;flex-direction:column;gap:2px}.roads,.fit{color:var(--mute);font-size:14px}.fit{color:var(--fg)}
.ground{fill:none;stroke:var(--mute);stroke-width:1.4;stroke-dasharray:4 3}.legend{font-size:12px;color:var(--mute);display:block}.key{display:inline-block;width:18px;height:0;border-top:2px solid var(--tone);vertical-align:middle;margin:0 4px 0 0}.key.ground{border-top:2px dashed var(--mute);margin-left:10px}
.method{display:flex;flex-direction:column;gap:10px;border-top:3px solid var(--fg);padding-top:14px}.method ul{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:4px;max-width:78ch}
#theme{position:fixed;top:12px;right:12px;font:600 13px var(--text);color:var(--fg);background:var(--panel);border:1px solid var(--rule);padding:6px 12px;cursor:pointer;z-index:5}
.canyon{display:flex;flex-direction:column;gap:14px}.canyon ul{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:4px;max-width:78ch}.canyon .fit{font-size:14px;color:var(--mute)}
figure{margin:0;display:flex;flex-direction:column;gap:6px}figure img{display:block;width:100%;height:auto;border:1px solid var(--rule)}figcaption{font-size:14px;color:var(--mute);max-width:78ch}figcaption b{color:var(--fg)}.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
td.wrap{white-space:normal;text-align:left;min-width:280px}.changes{border-left:3px solid var(--climb);padding-left:14px}.changes ul{margin:6px 0 0}
@media(max-width:760px){.two{grid-template-columns:minmax(0,1fr)}}
@media(max-width:760px){.pair{grid-template-columns:minmax(0,1fr)}h1{font-size:38px}h3{font-size:25px}table{font-size:14px}}
</style></head><body><button id="theme" type="button" aria-label="Switch between dark and light">Light</button><script>document.getElementById('theme').onclick=function(){var h=document.documentElement,l=h.dataset.theme==='light';h.dataset.theme=l?'dark':'light';this.textContent=l?'Light':'Dark'}</script><main>
<div class="intro"><h1>Free Ride: real-road replacements</h1>
<p>The 15 loops still offered in Free ride are invented roads. Here is a real road suggested for 14 of them (Mirror Lake stays as it is), with the same length and the same side profile as the old loop: top view and side view, before and after, on the same scale. Nothing here is built yet.</p>
${builtBlock()}
<div class="changes"><b>Changes since the last version</b><ul>
<li><b>Names:</b> Alpe du Geant, Giant of Provence, Dolomite Crown, Flanders Lanes and Dune Sea keep their names.</li>
<li><b>Mirror Lake</b> stays as it is.</li>
<li><b>Dead ends and crossings:</b> you were right to ask, and they were not bridges. In the first version the router rode out to a waypoint and back along the same road, which shows as a dead end or a needle in the top view, and at Riviera Coast (3 places) and Lowland Plain (1 place) two parts of the line crossed at street level. The game’s loop builder would have cut or refused those. Eight lines were re-routed: Riviera Coast, Lowland Plain, Tuscan Hills, Corsican Capes, Eifel Ramps, Flanders Lanes, Limburg Bergs and Dune Sea. Each is now a single ring: no road ridden twice, no crossing, no dead end (checked on the road line: 25 m tolerance for a shared road, 150 m for a needle where two parts run side by side). The six you called okay (Alpe du Geant, Giant of Provence, Dolomite Crown, Levante Coast, Normandy Coast, Condroz Circuit) were not touched.</li>
<li><b>Desert:</b> the canyon look, with pictures and a plan for all six Desert maps, is in the Desert section below. No Desert route is built.</li>
<li><b>Dark theme:</b> this page is dark now; the button at the top right switches to light.</li>
</ul></div>
<ul>
<li><b>Same length, same profile:</b> each new road is within 7 % of the old loop’s length (the old profile is stretched by that difference), and its side view is the old profile, unchanged: Giant of Provence stays one long climb with flat before and after, Dolomite Crown keeps its five climbs (1,516 m), flat stretches stay flat. Career stages are cut from these routes by section, so they keep their character.</li>
<li><b>How the profile sits on a real road:</b> the road line is real (OpenStreetMap), the heights are the planned profile, as for the 28 planned loops (decided 2026-12-14): the ground is pinned to the road and may differ from the real land by hundreds of metres. The real ground is the dashed line in the side view. For each loop every start point and both directions were tried, to put the real hills as near as possible under the planned climbs.</li>
<li><b>Rules, as for the other landscape loops:</b> paved, 12 to 90 km, under 16 %, made-up names, no real place shown in the game. The landscape keeps its look: High Mountains keeps its high pointed peaks, Sprucelands its spruce, and so on.</li>
<li><b>Not reused:</b> none of the 14 shares a road with the 41 landscape loops, 9 real routes or 13 real climbs already in the game (checked on the road line).</li>
<li><b>Maps:</b> the old loops have no real direction (invented), the new ones are north up. Same scale within a pair. Start is the black dot, direction by the arrow, planned climbs orange and numbered.</li>
<li><b>Ground fit:</b> how well the real ground carries the planned profile: the share of the planned climbs that lie on a real climb, of the flats that lie on real flat, and of the descents that lie on a real descent (1 km averages, 2 % limit), averaged. Nearly flat loops are judged on their flats only. Real heights are from about 30 m open elevation data (SRTM).</li>
<li><b>Height gap:</b> how far the planned heights are from the real ground under the road (mean and most, in metres, at the start chosen). The ground is pinned to the road in the game, so a big gap means the land beside the road is cut or raised to meet it.</li>
<li><b>Match:</b> strong is within 3 % of the length and a fit of 70 % or more; fair is within 7 % and a fit of 50 % or more (or a mean gap under 70 m); weak is the rest. ${strong} strong, ${PICKS.length - strong - weak} fair, ${weak} weak. Fair means the length is right but the real hills lie under the planned climbs only in part: the ground fit and the height gap say how much. Dolomite Crown is the loosest (the real land under it is gentle); say if you want a region searched again for it or any other. Dune Sea is judged on its flats only, and its real land is an open plain: the canyon walls come from the game world.</li>
</ul></div>
<div class="scroll"><table><thead><tr><th>Old loop</th><th>Suggested</th><th>km</th><th>m up (planned)</th><th>Climbs</th><th>Ground fit</th><th>Height gap</th><th>Match</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
${sections.join('')}
<div class="method"><h2 style="color:var(--fg)">How these were found</h2>
<ul><li>For each generated loop I looked for a real place of about the same length with the same kind of ride (a single long climb, five mid climbs, a flat lake lap, flat polders, short walls on farm lanes) that is not in the game yet. About ${Math.floor(Object.keys(AFTER).length / 5) * 5} loops were routed with BRouter (OpenStreetMap, fast-bike profile, or the car-eco profile where the bike one chose paths) through waypoints at the villages and passes. The tuned versions that came out near the old length were then compared with the old profile (<code>fit.mjs</code>). After your notes every line was also cleaned: out-and-back spurs and needles are cut (<code>measure.mjs</code>), stems and crossings are reported (<code>reuse.mjs</code>), and where cutting left a line more than 7 % short it was re-routed through other waypoints, or as a ring of waypoints round a centre (<code>ringloop.mjs</code>).</li>
<li>Figures are from the router and SRTM heights, not from the game's builder: expect about 10 % difference once built. Where the clean line is much shorter than the router's, a dead end was cut.</li>
<li>Candidates tried and dropped: Dolomites (Fiemme, Costalunga: 97 km, half main road), Oléron (13 % of the road ridden twice, only 38 km), the lake laps of Aiguebelette, Viverone, Saint-Point, Pfäffikersee, Fuschlsee, Irrsee, Staffelsee, Lago di Pusiano, Lago di Annone and Baldeggersee (little road beside the water, or 20 to 64 % path and gravel), Chianti and a Costa Dorada ring (40 to 75 % of the road ridden twice), Costa Brava (85 km), the Eifel’s Rursee (75 km, 53 % main road), Texel, Walcheren, Schouwen and Flevoland ring roads (38 to 90 km or 15 to 27 % ridden twice).</li>
<li>Data and scripts: <code>data/loops/replacements/</code> (candidates, measured.json, before.json, build-doc.mjs). Roads © OpenStreetMap contributors (ODbL).</li></ul></div>
</main></body></html>`;
fs.writeFileSync(out, html);
fs.writeFileSync(here('placements.json'), JSON.stringify(PLACEMENTS, null, 1) + '\n');
console.log('wrote', out, fs.statSync(out).size, 'bytes');
