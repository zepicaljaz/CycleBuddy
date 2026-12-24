// Real rivers and streams beside a road, from OpenStreetMap, as `track.places.rivers`
// (the lines the game already carves and draws). Water heights come from the road's own
// terrain grid, so the channel sits in the same ground the rider sees.

/** Default widths where the way has no `width` tag, metres. */
const WIDTH = { river: 9, stream: 3 };
const REACH = 220;   // keep water this near the road
const STEP = 10;

export function buildRivers(elements, { toXZ, grid, road, reach = REACH, steepest = 0 }) {
  const ground = (x, z) => {
    const fx = Math.max(0, Math.min(grid.w - 1.001, (x - grid.x0) / grid.cell));
    const fz = Math.max(0, Math.min(grid.h - 1.001, (z - grid.z0) / grid.cell));
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    const h = (a, b) => grid.data[b * grid.w + a];
    return (h(i, j) * (1 - tx) + h(i + 1, j) * tx) * (1 - tz) + (h(i, j + 1) * (1 - tx) + h(i + 1, j + 1) * tx) * tz;
  };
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
    const width = Number.parseFloat(way.tags?.width) || WIDTH[way.tags?.waterway] || 3;
    // OpenStreetMap draws a waterway in the direction it flows, so the water never rises.
    let level = Infinity;
    let run = [];
    const flush = () => { if (run.length > 3) out.push(run); run = []; };
    for (const p of line) {
      level = Math.min(level, ground(p.x, p.z) - 0.4);
      const near = nearRoad(p);
      if (near.d > reach) { flush(); continue; }
      // Under or beside the road the water stays well below the deck.
      if (near.d < 14) level = Math.min(level, near.y - 2);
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
