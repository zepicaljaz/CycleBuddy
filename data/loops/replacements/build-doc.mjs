// Builds docs/FREE_RIDE_REPLACEMENTS.html: each generated Free ride loop next to a real-road replacement,
// top view and side view, before and after, on one scale per pair.
// node data/loops/replacements/build-doc.mjs   (reads before.json, measured.json, picks.mjs here)
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PICKS, LAND } from './picks.mjs';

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
function after(key) {
  const a = AFTER[key];
  return {
    km: a.km, ascent: a.ascent, elev: a.profile,
    pts: a.shape.map(([x, y]) => [x, -y]),
    climbs: a.climbs.map((c) => ({ s: c.startKm >= a.km - 0.05 ? c.startKm - a.km : c.startKm, km: c.km, gain: c.gain, avg: c.avg, max500: c.max500, top: c.top })).sort((p, q) => p.s - q.s),
    north: true, raw: a,
  };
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
  const e = r.elev;
  const W = 640, base = 138, x0 = 8, pxKm = (W - 16) / maxKm;
  const lo = Math.min(...e), hi = Math.max(...e);
  const X = (km) => x0 + km * pxKm, Y = (m) => base - (m - lo) / mPerPx;
  const pts = e.map((m, i) => `${X(i / 10).toFixed(1)},${Y(m).toFixed(1)}`);
  const H = 164;
  let s = `<svg class="profile" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}: side view, ${fmt(lo)} to ${fmt(hi)} m">`;
  s += `<path class="area" d="M${x0},${base} L${pts.join(' L')} L${X((e.length - 1) / 10).toFixed(1)},${base} Z"/>`;
  s += `<polyline class="line" points="${pts.join(' ')}"/>`;
  r.climbs.forEach((c, i) => {
    for (const [a, b] of ranges(c, r.km)) {
      const i0 = Math.max(0, Math.round(a * 10)), i1 = Math.min(e.length - 1, Math.round(b * 10));
      const seg = [];
      for (let j = i0; j <= i1; j++) seg.push(`${X(j / 10).toFixed(1)},${Y(e[j]).toFixed(1)}`);
      if (seg.length > 1) s += `<polyline class="climb${c.avg < 3 ? ' soft' : ''}" points="${seg.join(' ')}"/>`;
    }
    const [a, b] = ranges(c, r.km).sort((u, v) => v[1] - v[0] - (u[1] - u[0]))[0];
    const jm = Math.min(e.length - 1, Math.round(((a + b) / 2) * 10));
    s += `<text class="cnum" x="${X((a + b) / 2).toFixed(1)}" y="${Math.max(12, Y(e[jm]) - 10).toFixed(1)}">${i + 1}</text>`;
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

function climbList(r, named) {
  if (!r.climbs.length) return '<p class="none">No climb of 50 m or more.</p>';
  return '<ol>' + r.climbs.map((c) => {
    const at = c.s < 0.05 ? 'from the start' : `from km ${f1(c.s)}`;
    const extra = c.max500 != null ? ` · steepest 500 m ${f1(c.max500)} %` : '';
    return `<li class="${c.avg < 3 ? 'soft' : ''}">${named && c.name ? esc(c.name) + ': ' : ''}${f1(c.km)} km, ${fmt(c.gain)} m, ${f1(c.avg)} %<span> · ${at}${extra}</span></li>`;
  }).join('') + '</ol>';
}

function panel(kind, title, sub, r, span, maxKm, mPerPx, named) {
  return `<div class="panel ${kind}"><div class="ph"><span class="tag">${kind === 'old' ? 'Before' : 'After'}</span><h4>${esc(title)}</h4><p class="sub">${esc(sub)}</p>
<dl><div><dt>km</dt><dd>${f1(r.km).replace(/\.0$/, '')}</dd></div><div><dt>m up</dt><dd>${fmt(r.ascent)}</dd></div><div><dt>climbs</dt><dd>${r.climbs.length || '–'}</dd></div></dl></div>
${mapSvg(r, span, title)}${profileSvg(r, maxKm, mPerPx, title)}${climbList(r, named)}</div>`;
}

const rows = [], sections = [];
for (const land of Object.keys(LAND)) {
  const items = PICKS.filter((p) => p.land === land);
  const arts = items.map((p) => {
    const b = before(p.old), a = after(p.key), def = BEFORE[p.old];
    const spanOf = (r) => { const xs = r.pts.map((q) => q[0]), ys = r.pts.map((q) => q[1]); return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)); };
    const span = Math.max(spanOf(b), spanOf(a));
    const maxKm = Math.ceil(Math.max(b.km, a.km) / 10) * 10;
    const range = (r) => Math.max(...r.elev) - Math.min(...r.elev);
    const mPerPx = nice(Math.max(range(b), range(a)) / 112, [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25]);
    const m = AFTER[p.key];
    const roads = `${m.majorPct} % main road · ${m.pathPct} % cycle path or track · ${m.unpavedPct} % unpaved · ${m.twicePct} % ridden twice`;
    rows.push(`<tr class="${land}"><td><a href="#${p.old}">${esc(def.name)}</a><span>${esc(LAND[land].name)}</span></td><th scope="row">${esc(p.name)}<span>${esc(p.place.split(' · ')[1] || '')}</span></th><td>${f1(b.km)} → ${f1(a.km)}</td><td>${fmt(b.ascent)} → ${fmt(a.ascent)}</td><td>${b.climbs.length || '–'} → ${a.climbs.length || '–'}</td><td class="m ${p.match.startsWith('Weak') ? 'weak' : p.match === 'Strong' ? 'strong' : ''}">${esc(p.match)}</td></tr>`);
    return `<article id="${p.old}" class="${land}"><div class="head"><div><h3>${esc(def.name)} <i>→</i> ${esc(p.name)}</h3>
<p class="where">Real road (internal, never shown in the game): ${esc(p.place)}</p></div><span class="match ${p.match.startsWith('Weak') ? 'weak' : p.match === 'Strong' ? 'strong' : ''}">${esc(p.match)}</span></div>
<div class="pair">${panel('old', def.name, 'Generated: invented road', b, span, maxKm, mPerPx, true)}${panel('new', p.name, 'Real road, as measured', a, span, maxKm, mPerPx, false)}</div>
<div class="notes"><p>${esc(p.why)}</p><p class="roads">${esc(roads)} · steepest climb 500 m ${f1(Math.max(0, ...m.climbs.map((c) => c.max500)))} %</p><ul>${p.checks.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div></article>`;
  }).join('');
  sections.push(`<section class="${land}"><header><h2>${esc(LAND[land].name)}</h2><p>${esc(LAND[land].note)} ${items.length === 1 ? '1 loop' : items.length + ' loops'} to replace.</p></header>${arts}</section>`);
}

const strong = PICKS.filter((p) => p.match === 'Strong').length, weak = PICKS.filter((p) => p.match.startsWith('Weak')).length;
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Free Ride: real-road replacements for the 15 generated loops</title>
<style>
/* VOICE: plain planning document. IDEA: each generated loop next to its suggested real road, before and after.
   PICTURE: top view (north up on real roads) and side view per loop, one scale per pair, climbs in orange.
   COLOUR and TYPE: landscape colours per section, grey for the old loop, orange climbs; condensed figures. */
:root{color-scheme:light dark;--bg:light-dark(#f4f6f3,#101614);--fg:light-dark(#17201c,#e7ede9);--mute:light-dark(#5b6a63,#98a8a0);--rule:light-dark(#cfd8d2,#2a3631);--panel:light-dark(#fff,#17201d);
--climb:light-dark(#d4560b,#fb8c4a);--old:light-dark(#7a8580,#8d9892);--high:light-dark(#2f6f9f,#6fb2e0);--green:light-dark(#4d7c2a,#9cc96a);--limestone:light-dark(#8a7440,#d3bd82);--spruce:light-dark(#17655a,#5cbfae);--desert:light-dark(#a9502a,#e8926a);--grass:light-dark(#6b7d1f,#bccb6a);
--good:light-dark(#1d6b3a,#79d39a);--bad:light-dark(#9a2b1f,#f08a7e);--tone:var(--fg);--display:'Barlow Condensed','Arial Narrow','Helvetica Neue',sans-serif;--text:system-ui,-apple-system,'Segoe UI',sans-serif}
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
.notes{display:flex;flex-direction:column;gap:8px;border-top:1px solid var(--rule);padding-top:12px}.notes ul{margin:0;padding-left:20px;font-size:15px;display:flex;flex-direction:column;gap:2px}.roads{color:var(--mute);font-size:14px}
.method{display:flex;flex-direction:column;gap:10px;border-top:3px solid var(--fg);padding-top:14px}.method ul{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:4px;max-width:78ch}
@media(max-width:760px){.pair{grid-template-columns:minmax(0,1fr)}h1{font-size:38px}h3{font-size:25px}table{font-size:14px}}
</style></head><body><main>
<div class="intro"><h1>Free Ride: real-road replacements</h1>
<p>The 15 loops still offered in Free ride are invented roads. Here is a real road suggested for each, next to the old loop: top view and side view, before and after, on the same scale. Nothing here is built yet.</p>
<ul>
<li><b>Rules, as for the other landscape loops:</b> a real road line from OpenStreetMap, paved, 12 to 90 km, under 16 %, made-up names, no real place shown in the game. The landscape keeps its look: High Mountains keeps its high pointed peaks, Sprucelands its spruce, and so on.</li>
<li><b>Not reused:</b> none of the 15 shares a road with the 41 landscape loops, 9 real routes or 13 real climbs already in the game (checked on the road line).</li>
<li><b>Maps:</b> the old loops have no real direction (invented), the new ones are north up. Both use the same scale within a pair. Start is the black dot, direction by the arrow, climbs orange and numbered.</li>
<li><b>Side views:</b> same distance and height scale within a pair, each starting at its own lowest point. The real heights are from about 30 m open elevation data (SRTM), smoothed: short walls under 50 m do not show. The build would use a planned profile, as for the 28 planned loops.</li>
<li><b>Match:</b> ${strong} strong, ${PICKS.length - strong - weak} fair, ${weak} weak. A weak one is the best I found, not a good fit: say if you want me to search again for those.</li>
</ul></div>
<div class="scroll"><table><thead><tr><th>Old loop</th><th>Suggested</th><th>km</th><th>m up</th><th>Climbs</th><th>Match</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
${sections.join('')}
<div class="method"><h2 style="color:var(--fg)">How these were found</h2>
<ul><li>For each generated loop I looked for a real place with the same kind of ride (long hairpin climb, flat lake lap, short walls on farm lanes) that is not in the game yet, and routed it with BRouter (OpenStreetMap, fast-bike profile, or the car-eco profile where the bike one chose paths) through waypoints at the villages and passes.</li>
<li>Figures are from the router and SRTM heights, not from the game's builder: expect about 10 % difference once built. Where the clean line is much shorter than the router's, a dead end was cut.</li>
<li>Candidates tried and dropped: Dolomites (Fiemme, Costalunga: 97 km, half main road), Oléron (13 % of the road ridden twice, only 38 km), the lakes of Aiguebelette, Paladru, Viverone and Saint-Point (no road all the way round, or 20 to 30 % path and gravel), Chianti and a Costa Dorada ring (40 to 75 % of the road ridden twice), Costa Brava (85 km), the Eifel’s Rursee (75 km, 53 % main road).</li>
<li>Data and scripts: <code>data/loops/replacements/</code> (candidates, measured.json, before.json, build-doc.mjs). Roads © OpenStreetMap contributors (ODbL).</li></ul></div>
</main></body></html>`;
fs.writeFileSync(out, html);
console.log('wrote', out, fs.statSync(out).size, 'bytes');
