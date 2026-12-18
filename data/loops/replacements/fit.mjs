// How well does a real road carry an old (generated) profile? node fit.mjs [oldId ...]
// For each old route and each measured loop: stretch the loop to the old length, try every start (100 m steps) and both directions,
// and count how much of the old profile's climbs / flats / descents (1 km average, +-2 %) lie on real road that climbs / is flat / descends.
import fs from 'node:fs';
const before = JSON.parse(fs.readFileSync(new URL('before.json', import.meta.url), 'utf8'));
const measured = JSON.parse(fs.readFileSync(new URL(process.env.MEASURED || 'measured.json', import.meta.url), 'utf8'));
const W = 10; // 1 km window in 100 m samples
const cls = (g) => (g > 0.02 ? 1 : g < -0.02 ? -1 : 0);

function smoothGrades(elev, n) {
  const g = [];
  for (let i = 0; i < n; i++) g.push((elev[(i + W) % n] - elev[i]) / (W * 100)); // grade over the next 1 km, circular
  return g;
}
const resample = (arr, n) => {
  const m = arr.length, out = [];
  for (let i = 0; i < n; i++) { const x = (i * m) / n, a = Math.floor(x), t = x - a; out.push(arr[a % m] * (1 - t) + arr[(a + 1) % m] * t); }
  return out;
};

/** The real ground under the old profile: the measured loop, reversed if dir < 0, stretched to n samples, starting `shift` samples in. */
export function ground(key, dir, shift, n) {
  let er = measured[key].profile.slice();
  if (dir < 0) er.reverse();
  const m = er.length, drr = er[0] - er.at(-1);
  er = resample(er.map((v, i) => v + (drr * i) / m), n);
  return Array.from({ length: n }, (_, i) => er[(i + shift) % n]);
}

/** Every start (100 m steps) and direction, scored: how much of the old climbs / flats / descents lie on real road that climbs / is flat / descends. */
export function fitAll(oldId, key) {
  const o = before[oldId], r = measured[key];
  const eo = o.elev, n = eo.length;
  // the old loop is closed by the game; remove the small drift of the 100 m samples
  const drift = eo.at(-1) - eo[0];
  const eoc = eo.map((v, i) => v - (drift * i) / n);
  const go = smoothGrades(eoc, n).map(cls);
  const all = [];
  for (const dir of [1, -1]) {
    let er = r.profile.slice();
    if (dir < 0) er.reverse();
    const m = er.length;
    const drr = er[0] - er.at(-1);
    er = er.map((v, i) => v + (drr * i) / m);
    er = resample(er, n);
    const gr = smoothGrades(er, n).map(cls);
    for (let s = 0; s < n; s++) {
      let upOld = 0, upOk = 0, flatOld = 0, flatOk = 0, dnOld = 0, dnOk = 0;
      for (let i = 0; i < n; i++) {
        const c = gr[(i + s) % n];
        if (go[i] === 1) { upOld++; if (c === 1) upOk++; }
        else if (go[i] === 0) { flatOld++; if (c === 0) flatOk++; }
        else { dnOld++; if (c === -1) dnOk++; }
      }
      // score: mean of the recall of each class the old loop has (climb, flat, descent)
      const parts = [];
      if (upOld) parts.push(upOk / upOld);
      if (flatOld) parts.push(flatOk / flatOld);
      if (dnOld) parts.push(dnOk / dnOld);
      all.push({ score: parts.reduce((a, b) => a + b, 0) / parts.length, climbs: upOld ? upOk / upOld : 1, flats: flatOld ? flatOk / flatOld : 1, desc: dnOld ? dnOk / dnOld : 1, shift: s, dir });
    }
  }
  return { all, lenRatio: r.km / o.km, n };
}

/** The best start by class fit. Pass a `pick(all)` to choose among the starts another way. */
export function fit(oldId, key, pick) {
  const { all, lenRatio } = fitAll(oldId, key);
  const best = pick ? pick(all) : all.reduce((p, q) => (q.score > p.score ? q : p));
  return { ...best, lenRatio };
}

if ((process.argv[1] || '').endsWith('fit.mjs')) {
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(before);
  for (const id of ids) {
    const rows = Object.keys(measured).map((k) => ({ k, ...fit(id, k) })).filter((x) => Math.abs(x.lenRatio - 1) < 0.2).sort((a, b) => b.score - a.score);
    console.log(`\n${id} (${before[id].km.toFixed(1)} km, +${Math.round(before[id].ascentM)} m)`);
    for (const x of rows.slice(0, 5)) console.log(`  ${x.k.padEnd(18)} ${measured[x.k].km.toFixed(1).padStart(5)} km  fit ${(x.score * 100).toFixed(0)}%  climbs on real hill ${(x.climbs * 100).toFixed(0)}%  flats on real flat ${(x.flats * 100).toFixed(0)}%  desc ${(x.desc * 100).toFixed(0)}%  dir ${x.dir}`);
  }
}
