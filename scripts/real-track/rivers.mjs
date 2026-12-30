// Real rivers and streams beside a road, from OpenStreetMap, as `track.places.rivers`
// (the lines the game already carves and draws). Water heights come from the road's own
// terrain grid, so the channel sits in the same ground the rider sees.

/** Default widths where the way has no `width` tag, metres. */
const WIDTH = { river: 9, stream: 3 };
const REACH = 220;   // keep water this near the road
const STEP = 10;
/** Metres from the middle of the road where a bank laid at one slope starts. */
const VERGE = 5.9;

export function buildRivers(elements, { toXZ, grid, road, reach = REACH, streamWidth = WIDTH.stream, lakes = [], dry = () => false, bank = () => 0, steepest = 0, beside = 14 }) {
  // The map draws a stream on through a lake; its banks would cross the water as a strip of grass.
  const lakeAt = (p) => lakes.find((l) => {
    let c = false;
    for (let i = 0, j = l.x.length - 1; i < l.x.length; j = i++) {
      if ((l.z[i] > p.z) !== (l.z[j] > p.z) && p.x < ((l.x[j] - l.x[i]) * (p.z - l.z[i])) / (l.z[j] - l.z[i]) + l.x[i]) c = !c;
    }
    return c;
  });
  /** Where the line from `dry` to `wet` meets the shore. */
  const shore = (dry, wet) => {
    let a = 0, b = 1;
    const at = (t) => ({ x: dry.x + (wet.x - dry.x) * t, z: dry.z + (wet.z - dry.z) * t });
    for (let k = 0; k < 12; k++) { const m = (a + b) / 2; if (lakeAt(at(m))) b = m; else a = m; }
    return at(b);
  };
  // `grid.at`: a caller's own ground (the finest of several grids, water.mjs).
  const ground = grid.at ?? ((x, z) => {
    const fx = Math.max(0, Math.min(grid.w - 1.001, (x - grid.x0) / grid.cell));
    const fz = Math.max(0, Math.min(grid.h - 1.001, (z - grid.z0) / grid.cell));
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    const h = (a, b) => grid.data[b * grid.w + a];
    return (h(i, j) * (1 - tx) + h(i + 1, j) * tx) * (1 - tz) + (h(i, j + 1) * (1 - tx) + h(i + 1, j + 1) * tx) * tz;
  });
  const nearRoad = (p) => {
    let d = Infinity, y = 0;
    for (const r of road) { const q = Math.hypot(r.x - p.x, r.z - p.z); if (q < d) { d = q; y = r.y; } }
    return { d, y };
  };
  const out = [];
  for (const way of elements) {
    const pts = way.geometry.map(toXZ);
    const line = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], len = Math.hypot(b.x - a.x, b.z - a.z);
      const n = Math.max(1, Math.ceil(len / STEP));
      for (let k = 1; k <= n; k++) line.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n });
    }
    const width = Number.parseFloat(way.tags?.width) || (way.tags?.waterway === 'river' ? WIDTH.river : streamWidth);
    // OpenStreetMap draws a waterway in the direction it flows, so the water never rises.
    let level = Infinity;
    let run = [];
    // On a laid bank (`bank`) the last water by the road goes under the ground there, as into a culvert, not off in a square end.
    const culvert = () => {
      const a = run.at(-1), b = run.at(-2);
      if (!a || !b || !bank(a)) return;
      const near = nearRoad(a), len = Math.hypot(a.x - b.x, a.z - b.z) || 1;
      if (near.d > 14 || near.d < VERGE + 1) return;
      const go = Math.min(4, near.d - VERGE);
      run.push({ x: a.x + ((a.x - b.x) / len) * go, z: a.z + ((a.z - b.z) / len) * go, y: near.y - 1.4, w: width });
    };
    const flush = () => { culvert(); if (run.length > 3) out.push(run); run = []; };
    let prev = null, wasLake = null;
    for (const p of line) {
      const lake = lakeAt(p);
      if (lake) {
        level = Math.min(level, lake.level);
        // In at the shore, then nothing until it flows out again.
        if (prev && !wasLake && run.length) { const e = shore(prev, p); run.push({ x: e.x, z: e.z, y: level, w: width }); }
        flush();
        prev = p; wasLake = lake;
        continue;
      }
      if (wasLake && prev) { const e = shore(p, prev); run.push({ x: e.x, z: e.z, y: level, w: width }); }
      prev = p; wasLake = null;
      level = Math.min(level, ground(p.x, p.z) - 0.4);
      const near = nearRoad(p);
      if (near.d > reach || dry(p)) { flush(); continue; }
      // Under or beside the road the water stays well below the deck.
      // Where the bank is laid at one slope (`bank`, rise per metre) it runs down that slope, and into the ground at the verge.
      const slope = bank(p);
      if (slope && near.d > VERGE + 2) level = Math.min(level, near.y + slope * (near.d - VERGE) - 0.4);
      else if (slope) level = Math.min(level, near.y - 0.8);
      else if (near.d < 14) level = Math.min(level, near.y - 2);
      // (`beside`: a coarse grid puts a river next to the road higher than it.)
      else if (near.d < beside) level = Math.min(level, near.y - 0.8);
      run.push({ x: p.x, z: p.z, y: level, w: width });
    }
    flush();
  }
  // A stream falling faster than `steepest` (metres per metre, over 60 m) is a cascade in a gully:
  // drawn as a sheet of water it stood on the hillside like a blue wall. Those stretches are cut out,
  // and what is left of the stream between two of them goes too where it is under 200 m.
  if (steepest) {
    const flat = [];
    for (const run of out) {
      let part = [];
      const end = () => { if (part.length > 20) flat.push(part); part = []; };
      run.forEach((p, i) => {
        const a = run[Math.max(0, i - 3)], b = run[Math.min(run.length - 1, i + 3)];
        if ((a.y - b.y) / Math.max(1, Math.hypot(a.x - b.x, a.z - b.z)) > steepest) end(); else part.push(p);
      });
      end();
    }
    out.length = 0;
    out.push(...flat);
  }
  const r1 = (v) => Math.round(v * 10) / 10;
  return out.map((run) => ({ x: run.map((p) => r1(p.x)), z: run.map((p) => r1(p.z)), y: run.map((p) => r1(p.y)), w: run.map((p) => p.w) }));
}
