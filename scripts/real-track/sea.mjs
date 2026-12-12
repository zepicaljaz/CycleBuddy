// The sea beside a real route, from the OpenStreetMap coastline (natural=coastline). OSM draws
// every coastline way with the land on its left and the water on its right. The ways are joined
// into chains, the chains cut to a box (the route's terrain), and each piece of sea is closed
// along the box edge, clockwise, to the next piece's entry: the usual way to turn coastlines
// into water polygons. Islands wholly inside the box are left as sea (none of the routes has one
// near the road: the builder prints any it drops).
//
// Coordinates are [lon, lat] (x east, y north). `seaRings(ways, box)` returns rings of [lon, lat].

const same = (a, b) => a[0] === b[0] && a[1] === b[1];

/** Join coastline ways end to start into chains (open or closed). */
export function joinCoast(ways) {
  const parts = ways.map((w) => w.geometry.map((g) => [g.lon, g.lat]));
  const chains = [];
  while (parts.length) {
    let chain = parts.shift();
    for (let grown = true; grown; ) {
      grown = false;
      for (let k = 0; k < parts.length; k++) {
        const p = parts[k];
        if (same(p[0], chain.at(-1))) chain = chain.concat(p.slice(1));
        else if (same(p.at(-1), chain[0])) chain = p.concat(chain.slice(1));
        else continue;
        parts.splice(k, 1);
        grown = true;
        break;
      }
    }
    chains.push(chain);
  }
  return chains;
}

/**
 * Position along the box edge, clockwise from the north-west corner (north edge eastward, east edge
 * southward, south edge westward, west edge northward), in the box's own units.
 */
function edgePos(p, box) {
  const { west, east, south, north } = box;
  const w = east - west, h = north - south;
  const eps = 1e-9;
  if (Math.abs(p[1] - north) < eps) return p[0] - west;
  if (Math.abs(p[0] - east) < eps) return w + (north - p[1]);
  if (Math.abs(p[1] - south) < eps) return w + h + (east - p[0]);
  return 2 * w + h + (p[1] - south);
}

function inBox(p, box) {
  return p[0] >= box.west && p[0] <= box.east && p[1] >= box.south && p[1] <= box.north;
}

/** Where segment a→b crosses the box edge (a inside, b outside, or the reverse). */
function crossing(a, b, box) {
  let best = null;
  const tryT = (t) => {
    if (t < 0 || t > 1) return;
    const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const eps = 1e-9;
    if (p[0] < box.west - eps || p[0] > box.east + eps || p[1] < box.south - eps || p[1] > box.north + eps) return;
    if (!best || t < best.t) best = { t, p: [Math.min(box.east, Math.max(box.west, p[0])), Math.min(box.north, Math.max(box.south, p[1]))] };
  };
  const dx = b[0] - a[0], dy = b[1] - a[1];
  if (dx) { tryT((box.west - a[0]) / dx); tryT((box.east - a[0]) / dx); }
  if (dy) { tryT((box.south - a[1]) / dy); tryT((box.north - a[1]) / dy); }
  return best;
}

/** The parts of an open chain inside the box, each from the box edge to the box edge. */
function clip(chain, box, dropped) {
  const pieces = [];
  let cur = null;
  for (let i = 0; i < chain.length; i++) {
    const p = chain[i];
    const inside = inBox(p, box);
    if (i === 0) {
      if (inside) { dropped.push('a coastline starts inside the box'); cur = null; }
      continue;
    }
    const q = chain[i - 1];
    const wasIn = inBox(q, box);
    if (!wasIn && inside) {
      const c = crossing(p, q, box);
      cur = [c.p, p];
    } else if (wasIn && inside) {
      if (cur) cur.push(p);
    } else if (wasIn && !inside) {
      if (cur) {
        const c = crossing(q, p, box);
        cur.push(c.p);
        pieces.push(cur);
      }
      cur = null;
    } else {
      // Both outside: the segment may still cut a corner of the box.
      const c1 = crossing(q, p, box);
      if (c1) {
        const c2 = crossing(p, q, box);
        if (c2 && Math.hypot(c1.p[0] - c2.p[0], c1.p[1] - c2.p[1]) > 1e-9) pieces.push([c1.p, c2.p]);
      }
    }
  }
  if (cur) dropped.push('a coastline ends inside the box');
  return pieces;
}

/** Sea rings ([lon, lat]) inside the box. `dropped` collects what could not be used. */
export function seaRings(ways, box, dropped = []) {
  const chains = joinCoast(ways);
  const pieces = [];
  for (const chain of chains) {
    if (chain.length > 3 && same(chain[0], chain.at(-1))) {
      // A closed ring: an island. Wholly inside the box it would need a hole in the sea.
      if (chain.every((p) => inBox(p, box))) { dropped.push(`island of ${chain.length} points`); continue; }
      // A big island (Mallorca) crossing the box: open it at a point outside and clip.
      const k = chain.findIndex((p) => !inBox(p, box));
      const open = chain.slice(k).concat(chain.slice(1, k + 1));
      pieces.push(...clip(open, box, dropped));
      continue;
    }
    pieces.push(...clip(chain, box, dropped));
  }
  if (!pieces.length) return [];
  const per = 2 * (box.east - box.west) + 2 * (box.north - box.south);
  const corners = [[box.west, box.north], [box.east, box.north], [box.east, box.south], [box.west, box.south]];
  const cornerPos = corners.map((c) => edgePos(c, box));
  const ins = pieces.map((p) => edgePos(p[0], box));
  const outs = pieces.map((p) => edgePos(p.at(-1), box));
  const used = new Array(pieces.length).fill(false);
  const rings = [];
  for (let s = 0; s < pieces.length; s++) {
    if (used[s]) continue;
    const ring = [];
    let k = s;
    for (let guard = 0; guard <= pieces.length; guard++) {
      used[k] = true;
      ring.push(...pieces[k]);
      // Clockwise from this exit to the nearest entry (water stays on the right).
      const from = outs[k];
      let next = -1, gap = Infinity;
      for (let m = 0; m < pieces.length; m++) {
        const g = (((ins[m] - from) % per) + per) % per;
        if (g < gap) { gap = g; next = m; }
      }
      for (let c = 0; c < 4; c++) {
        const g = (((cornerPos[c] - from) % per) + per) % per;
        if (g > 0 && g < gap) ring.push({ g, p: corners[c] });
      }
      // Corners in clockwise order.
      const tail = [];
      while (ring.length && !Array.isArray(ring.at(-1))) tail.unshift(ring.pop());
      tail.sort((a, b) => a.g - b.g);
      for (const t of tail) ring.push(t.p);
      if (next === s) break;
      if (used[next]) { dropped.push('a coastline piece closes onto another ring'); break; }
      k = next;
    }
    rings.push(ring);
  }
  return rings;
}

/** Douglas–Peucker in metres (x, z arrays), keeping the ring closed. */
export function simplifyRing(x, z, tol) {
  const n = x.length;
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let worst = -1, wd = 0;
    const dx = x[b] - x[a], dz = z[b] - z[a], l2 = dx * dx + dz * dz || 1;
    for (let i = a + 1; i < b; i++) {
      const t = Math.max(0, Math.min(1, ((x[i] - x[a]) * dx + (z[i] - z[a]) * dz) / l2));
      const d = Math.hypot(x[i] - x[a] - dx * t, z[i] - z[a] - dz * t);
      if (d > wd) { wd = d; worst = i; }
    }
    if (worst >= 0 && wd > tol) { keep[worst] = 1; stack.push([a, worst], [worst, b]); }
  }
  const ox = [], oz = [];
  for (let i = 0; i < n; i++) if (keep[i]) { ox.push(x[i]); oz.push(z[i]); }
  return { x: ox, z: oz };
}
