// Builds the Free ride route book (maps + profiles) from data/loops/*.json.
// node data/loops/book/gen.mjs data/loops <out.html>  (reads template.html beside this file)
import fs from 'node:fs';
import path from 'node:path';

const [dir, out] = process.argv.slice(2);
const A = JSON.parse(fs.readFileSync(path.join(dir, 'real-routes.json'), 'utf8')).routes;
const B = JSON.parse(fs.readFileSync(path.join(dir, 'proposals.json'), 'utf8')).loops;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
const fmt = (n) => Math.round(n).toLocaleString('en-GB');

const realRoutes = [
  ['A1', 'sella-ronda', 'Sella Ronda', 'Dolomites, Italy', 'Four passes round the Sella massif. From the start: Passo Gardena, Campolongo down to Arabba, Pordoi and Sella. Almost all main road.',
    ['Passo Gardena', 'Passo Campolongo', 'Passo Pordoi', 'Passo Sella'], null, true],
  ['A2', 'col-d-eze', 'Col d\'Èze from Nice', 'Côte d\'Azur, France · the Paris–Nice climb', 'From the sea at Èze along the coast road to Nice, up the Grande Corniche to the Col d\'Èze and La Turbie high above Monaco, then down to the sea again.',
    ['Rise on the coast road', 'Col d\'Èze from Nice'], 'The steepest 500 m (13.7 %) is in the Nice streets at the foot: check it.', true],
  ['A3', 'soller-valldemossa', 'Sóller and Valldemossa', 'Mallorca, Spain', 'Along the cliff road from Sóller to Deià and Valldemossa, inland to Bunyola, then over the Coll de Sóller and its hairpins back to Sóller.',
    ['Out of Sóller', 'Rise before Deià', 'Deià to Valldemossa', 'Coll de Sóller from Bunyola'], 'The router went out and back to some waypoints (70 km before the cut): check the line turn by turn, above all over the Coll de Sóller. No cars may use the road tunnel; the loop must take the pass.', true],
  ['A4', 'ghisallo', 'Madonna del Ghisallo loop', 'Lake Como, Italy', 'Along the lake to Bellagio, up to the cyclists\' chapel at Ghisallo, down to Onno and back along the shore.',
    ['Rise on the lake road', 'Bellagio to Civenna', 'Madonna del Ghisallo'], null, true],
  ['A5', 'lake-annecy', 'Lake Annecy', 'Haute-Savoie, France', 'Round Lake Annecy from the town: the west shore to Duingt and Doussard, back along the east shore past Talloires, with one short climb above the lake.',
    ['Rise above Talloires'], 'About 15 % is tagged cycle path (the west shore): build on the road beside it.', true],
  ['A6', 'old-la-honda', 'Old La Honda loop', 'California, USA · Woodside', 'The Bay Area\'s benchmark climb: Portola Road to Old La Honda, through the redwoods to Skyline Boulevard, north along the ridge and down Kings Mountain Road.',
    ['Old La Honda and Skyline'], 'Old La Honda itself is about km 4.3 to 8.5 (about 350 m at about 8 %); the found climb runs on up Skyline to 723 m. A published profile should split it.', true],
  ['A7', 'cheddar-levels', 'Cheddar and the Somerset Levels', 'Somerset, England', 'Flat: from Cheddar along the foot of the Mendips to Westbury-sub-Mendip, across the moors of the Levels to Theale and Wedmore, and back to Cheddar under the gorge.',
    [], 'Replaces the Cheddar Gorge loop (the user wanted A7 flat). Traffic keeps left. About a third is on the A371 and B-roads.', true],
  ['A8', 'vaals-three-countries', 'Vaalserberg and the three-country point', 'Limburg, Netherlands', 'From Vaals up the Vaalserberg to where the Netherlands, Belgium and Germany meet, through the Belgian border lanes and back over the Limburg hills.',
    ['Out of the Geul valley', 'Vaalserberg'], 'Crosses into Belgium and back. Waypoints were up to 600 m off: check the line.', true],
  ['A9', 'els-angels', 'Els Àngels from Girona', 'Catalonia, Spain', 'The pros\' training climb out of Girona: up to the Els Àngels sanctuary, down through Madremanya and back across the plain.',
    ['Els Àngels'], null, true],
  ['A10', 'dandenongs-1in20', 'The 1 in 20, Dandenong Ranges', 'Melbourne, Australia', 'Melbourne\'s favourite climb through the tree ferns of the Dandenongs, on to Sassafras and Olinda, down to Montrose and back along the foot of the hills.',
    ['The 1 in 20', 'Rise to Olinda'], 'The first 5 km run on two dead-straight suburban main roads on the plain below the hills: real roads, not a glitch. Traffic keeps left.', true],
];

const LAND = {
  high: ['High Mountains', '1 loop · 30 km · 800 m · 2 climbs'],
  green: ['Green Hills', '3 loops · 20–40 km · 300–600 m · 2–3 climbs'],
  limestone: ['Limestone Hills', '2 loops · 10–30 km · 200–500 m'],
  spruce: ['Sprucelands', '5 loops · 15–40 km · 100–700 m'],
  desert: ['Desert', '2 loops · 15–30 km · one flat, one hilly'],
};
const landscapeLoops = [
  ['H1', 'cortina-misurina', 'Up through forest to a high pass, past a mountain lake, down a side valley and home on the main valley road.', 'Cortina d\'Ampezzo, Passo Tre Croci, Misurina, Carbonin, Cimabanche', 'About 8 km longer than asked. The way back was measured on the old railway path; the build uses the road.'],
  ['G1', 'goriska-brda', 'Ridge-top villages and three short vineyard climbs.', 'Goriška Brda: Vipolže, Dobrovo, Šmartno, Kojsko', 'Briefly crosses into Italy: check the road there.'],
  ['G2', 'remouchamps-redoute', 'A short, steep wall out of a river valley, plateau lanes, then a long drag back up.', 'Remouchamps, La Redoute, Ardennes', 'Ramps over 16 % on the wall are capped.'],
  ['G3', 'jeruzalem-hills', 'Rolling vineyard ridges, with the longest climb right at the start.', 'Ljutomer, Jeruzalem hills', null],
  ['L1', 'les-baux-alpilles', 'Flat olive-grove lanes, then one steady climb to a village on a white rock spur, and down the other side.', 'Maussane-les-Alpilles, Paradou, Les Baux-de-Provence (Alpilles)', 'New on 2026-12-09, replacing the old L1 (too much climbing for 14 km). Check the short stretches tagged path.'],
  ['L2', 'kras-plateau', 'Rolling karst plateau between stone villages. No real climb.', 'Kras: Štanjel, Komen, Kobjeglava', null],
  ['S1', 'kvilda-plateau', 'High, open plateau with bogs and spruce, and one short climb.', 'Kvilda, Horská Kvilda, Šumava', 'The cut removed big router detours: check the middle part is a paved road.'],
  ['S2', 'schluchsee-shore', 'A flat lap of a forest reservoir.', 'Schluchsee, Aha, Seebrugg', 'The far shore is a gravel path with no road: may need replacing.'],
  ['S3', 'titisee-breitnau', 'From a lake up a steady forest rise to a high village, down a wooded valley.', 'Titisee, Hinterzarten, Breitnau, Neustadt', 'About a quarter tagged path. No climb steep enough to time.'],
  ['S4', 'schluchsee-st-blasien', 'Over a forest ridge into a valley town and back along the reservoir.', 'Schluchsee, Menzenschwand, St. Blasien, Häusern', null],
  ['S5', 'gerardmer-la-bresse', 'Past two small mountain lakes, through a valley town and over a forest col.', 'Gérardmer, Longemer, Retournemer, La Bresse, Col de Grosse Pierre', null],
  ['D1', 'borrego-springs', 'Dead-flat square of desert roads inside a ring of bare mountains.', 'Borrego Springs, California', null],
  ['D2', 'red-rock-canyon', 'One-way scenic road under red sandstone cliffs, with one long climb.', 'Red Rock Canyon, Nevada', 'Close the 118 m gap between the ends on real road.'],
];

// A landscape loop as built (src/routes/real/loops/<id>.json), in the shape the book draws.
const LOOP_DIR = new URL('../../../src/routes/real/loops/', import.meta.url);
const INDEX = JSON.parse(fs.readFileSync(new URL('../../../src/routes/real/loopIndex.json', import.meta.url), 'utf8'));
function built(id) {
  const L = JSON.parse(fs.readFileSync(new URL(`${id}.json`, LOOP_DIR), 'utf8')), t = L.track;
  const kx = 111320 * Math.cos((t.origin.lat * Math.PI) / 180), ky = 110540;
  const d = [0];
  for (let i = 1; i < t.x.length; i++) d.push(d[i - 1] + Math.hypot(t.x[i] - t.x[i - 1], t.z[i] - t.z[i - 1]));
  const total = d.at(-1);
  const yAt = (m) => {
    let i = d.findIndex((v) => v >= m);
    if (i <= 0) return t.y[Math.max(i, 0)] ?? t.y.at(-1);
    const k = (m - d[i - 1]) / (d[i] - d[i - 1] || 1);
    return t.y[i - 1] + k * (t.y[i] - t.y[i - 1]);
  };
  const path = [];
  for (let i = 0, last = -Infinity; i < t.x.length; i++) {
    if (d[i] - last < 20 && i < t.x.length - 1) continue;
    path.push([t.origin.lon + t.x[i] / kx, t.origin.lat - t.z[i] / ky]); last = d[i];
  }
  const elevationEvery100m = [];
  for (let m = 0; m <= total; m += 100) elevationEvery100m.push(yAt(m));
  const secStart = [0];
  t.sections.forEach((l) => secStart.push(secStart.at(-1) + l));
  const climbsDetected = L.climbs.map((c) => {
    const a = secStart[c.fromSection], b = secStart[c.toSection + 1], gain = yAt(b) - yAt(a);
    let max500 = 0;
    for (let m = a; m + 500 <= b; m += 25) max500 = Math.max(max500, (yAt(m + 500) - yAt(m)) / 5);
    if (b - a < 500) max500 = (gain / (b - a)) * 100;
    return { startKm: a / 1000, km: (b - a) / 1000, gain, avg: (gain / (b - a)) * 100, top: yAt(b), max500 };
  });
  return { gameId: id, gameName: L.name, description: L.description, landscape: L.landscape, km: total / 1000, ascentM: INDEX[id].ascent, path, elevationEvery100m, climbsDetected, names: L.climbs.map((c) => c.name) };
}

// What changed against the plan, per landscape loop (shown under the climbs).
const BUILT_NOTES = {
  G1: 'The ridge climb is timed in two parts (Lower Ridge, Belltower Ridge) because its middle is flat.',
  G2: 'The second climb, from the valley floor to the plateau, is timed as two short segments. The long drag near the end is not timed.',
  G3: 'Press House Kick is a short Free ride segment, too short for the Hill climb race.',
  S2: 'No paved road round the far shore, so the loop rides the near shore, crosses into the next valley north and comes back over the hills.',
  S3: 'Ridden the other way round from the plan, so the long wooded valley is a climb.',
  D1: 'Starts on the straight road north of the roundabout.',
};

// A loop whose start was moved (`startKm` on the measured line): the same loop, ridden from there.
function fromStart(r) {
  if (!r.startKm) return r;
  const p = r.path, kx = 111320 * Math.cos((p[0][1] * Math.PI) / 180), ky = 110540;
  const cum = [0];
  for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot((p[i][0] - p[i - 1][0]) * kx, (p[i][1] - p[i - 1][1]) * ky));
  const i = cum.findIndex((d) => (d / cum.at(-1)) * r.km >= r.startKm);
  const e = r.elevationEvery100m, j = Math.round(r.startKm * 10);
  return {
    ...r,
    path: [...p.slice(i), ...p.slice(1, i + 1)],
    elevationEvery100m: [...e.slice(j), ...e.slice(0, j)],
    climbsDetected: r.climbsDetected.map((c) => ({ ...c, startKm: (((c.startKm - r.startKm) % r.km) + r.km) % r.km })),
  };
}

const startFlag = (r, flag) => r.startKm ? `Start at km ${r.startKm} of the measured line${r.startNote.startsWith("(") ? " " : ", "}${r.startNote}.${flag ? " " + flag : ""}` : flag;

// Climbs in ride order, wrapped onto [0, km).
function climbsOf(r) {
  return (r.climbsDetected || []).map((c) => {
    let s = c.startKm;
    if (s >= r.km - 0.05) s -= r.km;
    return { ...c, s };
  }).sort((a, b) => a.s - b.s);
}
// Distance ranges [a, b] on [0, km] covered by a climb (split at the start/finish line).
function ranges(c, km) {
  let a = c.s, b = c.s + c.km;
  const out = [];
  if (a < 0) { out.push([km + a, km]); a = 0; }
  if (b > km) { out.push([0, b - km]); b = km; }
  out.push([a, b]);
  return out.filter(([x, y]) => y > x);
}

function mapSvg(r, cl, label) {
  const p = r.path;
  const lat0 = p.reduce((s, q) => s + q[1], 0) / p.length;
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180), ky = 110540;
  const xy = p.map(([lo, la]) => [lo * kx, -la * ky]);
  const xs = xy.map((q) => q[0]), ys = xy.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const S = 300, pad = 22, sc = (S - 2 * pad) / Math.max(x1 - x0, y1 - y0);
  const ox = (S - (x1 - x0) * sc) / 2, oy = (S - (y1 - y0) * sc) / 2;
  const pt = xy.map(([x, y]) => [ox + (x - x0) * sc, oy + (y - y0) * sc]);
  // cumulative distance, scaled to the measured length
  const cum = [0];
  for (let i = 1; i < xy.length; i++) cum.push(cum[i - 1] + Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]));
  const k = r.km / cum[cum.length - 1];
  const kmAt = cum.map((d) => d * k);
  const P = (q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`;
  const at = (km) => {
    let i = kmAt.findIndex((v) => v >= km);
    if (i <= 0) return pt[Math.max(i, 0)];
    const t = (km - kmAt[i - 1]) / (kmAt[i] - kmAt[i - 1] || 1);
    return [pt[i - 1][0] + t * (pt[i][0] - pt[i - 1][0]), pt[i - 1][1] + t * (pt[i][1] - pt[i - 1][1])];
  };
  let s = `<svg class="map" viewBox="0 0 ${S} ${S}" role="img" aria-label="${esc(label)}: shape of the road, north up">`;
  s += `<polyline class="road" points="${pt.map(P).join(' ')}"/>`;
  cl.forEach((c) => {
    for (const [a, b] of ranges(c, r.km)) {
      const seg = [at(a), ...pt.filter((_, i) => kmAt[i] > a && kmAt[i] < b), at(b)];
      s += `<polyline class="mclimb${c.avg < 3 ? ' soft' : ''}" points="${seg.map(P).join(' ')}"/>`;
    }
  });
  // direction arrow at 12 % along
  const a1 = at(r.km * 0.12), a2 = at(r.km * 0.12 + Math.max(0.15, r.km * 0.01));
  const ang = (Math.atan2(a2[1] - a1[1], a2[0] - a1[0]) * 180) / Math.PI;
  s += `<path class="arrow" d="M-6,-6 L7,0 L-6,6 Z" transform="translate(${P(a1)}) rotate(${ang.toFixed(0)})"/>`;
  cl.forEach((c, i) => {
    const m = at(((c.s + c.km / 2) % r.km + r.km) % r.km);
    s += `<circle class="cdot" cx="${m[0].toFixed(1)}" cy="${m[1].toFixed(1)}" r="9"/><text class="cn" x="${m[0].toFixed(1)}" y="${(m[1] + 4.5).toFixed(1)}">${i + 1}</text>`;
  });
  // Start: a solid dot with a label (a ring read as a loop in the road).
  const [sx, sy] = pt[0], left = sx > S / 2;
  s += `<circle class="start" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="5"/><text class="slabel" x="${(sx + (left ? -9 : 9)).toFixed(1)}" y="${(sy + 4).toFixed(1)}" text-anchor="${left ? 'end' : 'start'}">Start</text>`;
  const span = (S - 2 * pad) / sc / 1000; // km across
  const nice = [0.5, 1, 2, 5, 10, 20].find((v) => v >= span * 0.22) || 20;
  s += `<line class="scale" x1="12" x2="${(12 + nice * 1000 * sc).toFixed(1)}" y1="290" y2="290"/><text class="axis" x="12" y="284">${nice} km</text>`;
  s += `<text class="axis" x="290" y="16" text-anchor="end">N ↑</text></svg>`;
  return s;
}

function profileSvg(r, cl, maxKm, mPerPx, label) {
  const e = r.elevationEvery100m;
  const W = 640, base = 140, top = 22, x0 = 8, pxKm = (W - 16) / maxKm;
  const lo = Math.min(...e), hi = Math.max(...e);
  const X = (km) => x0 + km * pxKm, Y = (m) => base - (m - lo) / mPerPx;
  const pts = e.map((m, i) => `${X(i / 10).toFixed(1)},${Y(m).toFixed(1)}`);
  const H = 166;
  let s = `<svg class="profile" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}: height profile, ${fmt(lo)} to ${fmt(hi)} m">`;
  s += `<path class="area" d="M${x0},${base} L${pts.join(' L')} L${X((e.length - 1) / 10).toFixed(1)},${base} Z"/>`;
  s += `<polyline class="line" points="${pts.join(' ')}"/>`;
  cl.forEach((c, i) => {
    for (const [a, b] of ranges(c, r.km)) {
      const i0 = Math.max(0, Math.round(a * 10)), i1 = Math.min(e.length - 1, Math.round(b * 10));
      const seg = [];
      for (let j = i0; j <= i1; j++) seg.push(`${X(j / 10).toFixed(1)},${Y(e[j]).toFixed(1)}`);
      if (seg.length > 1) s += `<polyline class="climb${c.avg < 3 ? ' soft' : ''}" points="${seg.join(' ')}"/>`;
    }
    const [a, b] = ranges(c, r.km).sort((u, v) => (v[1] - v[0]) - (u[1] - u[0]))[0];
    const jm = Math.min(e.length - 1, Math.round(((a + b) / 2) * 10));
    let ty = Y(e[jm]) - 12; if (ty < 12) ty = 12;
    s += `<text class="cnum" x="${X((a + b) / 2).toFixed(1)}" y="${ty.toFixed(1)}">${i + 1}</text>`;
  });
  s += `<line class="base" x1="${x0}" x2="${W - 8}" y1="${base}" y2="${base}"/>`;
  const step = maxKm > 60 ? 10 : 5;
  for (let k = 0; k <= maxKm; k += step) {
    const x = X(k), last = k + step > maxKm;
    s += `<line class="tick" x1="${x}" x2="${x}" y1="${base}" y2="${base + 4}"/><text class="axis" x="${x}" y="${base + 17}" text-anchor="${k === 0 ? 'start' : last ? 'end' : 'middle'}">${k}${last ? ' km' : ''}</text>`;
  }
  s += `<text class="axis" x="${W - 8}" y="12" text-anchor="end">lowest ${fmt(lo)} m · highest ${fmt(hi)} m</text></svg>`;
  return s;
}

function climbList(cl, names) {
  if (!cl.length) return '<p class="none">No climb found (none of at least 50 m and 2.5 %).</p>';
  return '<ol>' + cl.map((c, i) => {
    const n = names && names[i] ? `${esc(names[i])}: ` : '';
    const at = c.s < 0.05 ? 'from the start' : `from km ${f1(c.s)}`;
    return `<li class="${c.avg < 3 ? 'soft' : ''}">${n}${f1(c.km)} km, ${fmt(c.gain)} m, ${f1(c.avg)} %<span> · ${at} · top ${fmt(c.top)} m · steepest 500 m ${f1(c.max500)} %${c.avg < 3 ? ' · under 3 %, not timed' : ''}</span></li>`;
  }).join('') + '</ol>';
}

function article({ id, code, name, where, r, names, text, flag, internal, maxKm, mPerPx, trusted }) {
  const cl = climbsOf(r);
  return `<article id="${id}"><div class="head"><span class="code">${code}</span><div><h3>${esc(name)}</h3><p class="where">${esc(where)}</p></div>
<dl><div><dt>km</dt><dd>${f1(r.km).replace(/\.0$/, '')}</dd></div><div><dt>m up</dt><dd>${fmt(r.ascentM)}</dd></div></dl></div>
<div class="body">${mapSvg(r, cl, name)}<div class="text"><p>${esc(text)}</p>${climbList(cl, names)}
${internal ? `<p class="internal">Real road (internal, never shown in game): ${esc(internal)}</p>` : ''}
${flag ? `<p class="flag${trusted === false ? ' warn' : ''}"><b>${trusted === false ? 'Not the real course.' : 'Note.'}</b> ${esc(flag)}</p>` : ''}</div></div>
${profileSvg(r, cl, maxKm, mPerPx, name)}</article>`;
}

const rowsA = realRoutes.map(([code, key, name, where]) => {
  const r = fromStart(A[key]), n = climbsOf(r).length;
  return `<tr><td><a href="#${key}">${code}</a></td><th scope="row">${esc(name)}<span>${esc(where.split(' · ')[0])}</span></th><td>${f1(r.km)}</td><td>${fmt(r.ascentM)}</td><td>${n || '–'}</td></tr>`;
}).join('');
const artA = realRoutes.map(([code, key, name, where, text, names, flag, trusted]) =>
  article({ id: key, code, name, where, r: fromStart(A[key]), names, text, flag: startFlag(A[key], flag), trusted: trusted ? undefined : false, maxKm: 60, mPerPx: 7 })).join('');

const rowsB = [], secB = [];
for (const land of Object.keys(LAND)) {
  const items = landscapeLoops.filter(([, key]) => B[key].landscape === land);
  const arts = items.map(([code, key, , internal]) => {
    const r = built(B[key].gameId);
    const flag = BUILT_NOTES[code];
    rowsB.push(`<tr class="${land}"><td><a href="#${r.gameId}">${code}</a></td><th scope="row">${esc(r.gameName)}<span>${LAND[land][0]}</span></th><td>${f1(r.km)}</td><td>${fmt(r.ascentM)}</td><td>${r.climbsDetected.length || '–'}</td></tr>`);
    return article({ id: r.gameId, code, name: r.gameName, where: `${LAND[land][0]} · game id ${r.gameId}`, r, names: r.names, text: r.description, flag, internal, maxKm: 40, mPerPx: 5 });
  }).join('');
  secB.push(`<section class="${land}"><header><h3 class="land">${LAND[land][0]}</h3><p>You asked for: ${LAND[land][1]}</p></header>${arts}</section>`);
}

const tpl = fs.readFileSync(new URL('./template.html', import.meta.url), 'utf8');
fs.writeFileSync(out, tpl
  .replace('%ROWS_A%', rowsA).replace('%ART_A%', artA)
  .replace('%ROWS_B%', rowsB.join('')).replace('%SEC_B%', secB.join('')));
console.log('wrote', out, fs.statSync(out).size, 'bytes');
