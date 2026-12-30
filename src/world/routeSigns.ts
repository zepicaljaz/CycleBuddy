import * as THREE from 'three';
import type { Countryside, SignStyle } from '../routes/countryside';
import type { RealObjects } from '../routes/real/objects';
import { nearWork, ROUTE_DS } from '../routes/route';
import { paint } from './geometry';
import { keepShared, material } from './materials';
import { signBack, signCanvas, signFace, type SignPaint, type SignShape } from './roadSigns';
import type { Junction, TownSpan } from './scenery';
import { EDGE, type Site } from './site';

/**
 * Traffic signs along the road, put where the road rules put them (rules: docs/WORLD_OBJECTS.md →
 * "Road signs"):
 * - Speed limits. A real road takes them from OpenStreetMap (`maxspeed` on the ridden road's ways,
 *   src/routes/real/objects/): a sign wherever the mapped limit changes, for each direction. Where
 *   nothing is mapped, and on generated roads, the national rule: the town limit (50 km/h, 30 mph
 *   in Britain, 25 mph in the US) just past each town's name board, the limit outside towns
 *   (`Countryside.ruralLimit`, or the country's: 90, 80 in France and the Low Countries, the
 *   national-speed-limit disc in Britain, 55 mph in the US) just after leaving it.
 * - Warnings: winding road before a series of hairpins, a steep-climb sign with its grade at the
 *   foot of a climb of 7 % or more, falling rocks where the road is cut into a high slope.
 * - Give way where a generated side road meets the ridden road (real routes have theirs from
 *   junctionSigns.ts).
 * Signs stand on the right of the traffic they are for (on the left in Britain), facing it, 1.6 m
 * off the asphalt. On a climb ridden up and back down its own road (`Route.retraceOf`) each leg
 * carries its own direction's signs. European signs in Europe, British in mph, American signs
 * (yellow diamonds, "SPEED LIMIT" boards) on the American roads.
 *
 * Every face is painted once into one atlas per road and the signs are merged into a few meshes,
 * one per 600 m cell, drawn within 900 m.
 */

export interface SignSpot {
  face: string;
  x: number;
  y: number;
  z: number;
  /** Yaw turning the face (+Z) toward the traffic it is for. */
  yaw: number;
  /** Metres along the route and which traffic it is for: +1 riding the route's way, -1 the other. */
  s: number;
  dir: 1 | -1;
}

/** The side a sign stands on, for the traffic going `dir`: right, or left where they drive on the left. */
const LAT = EDGE + 1.6;
const CELL = 600;
const RANGE = 900;

export interface SignRules {
  signs: SignStyle;
  urban: number;
  rural: number;
}

export function signRules(cs: Countryside, style: { signs: SignStyle; ruralLimit: number } | null): SignRules {
  const signs = style?.signs ?? cs.signs ?? 'eu';
  const rural = style?.ruralLimit ?? cs.ruralLimit ?? (signs === 'uk' ? 60 : signs === 'us' ? 55 : 90);
  return { signs, urban: signs === 'uk' ? 30 : signs === 'us' ? 25 : 50, rural };
}

/** A bend on the line: where it starts and ends along the route, and its turn (radians, + right). */
export interface Bend {
  s0: number;
  s1: number;
  turn: number;
}

/** A hairpin turns this much or more; a bend worth a sign of its own this much. */
const HAIRPIN_TURN = (130 * Math.PI) / 180;
const SHARP_TURN = (75 * Math.PI) / 180;
/** Each bend of an S turns at least this much. */
const S_TURN = (55 * Math.PI) / 180;

/**
 * The route's bends: each run of samples turning faster than 60° in 40 m, widened 20 m each way,
 * with the line's whole turn over it. Runs closer than 30 m that turn the same way are one bend.
 */
export function findBends(route: Site['route']): Bend[] {
  const n = route.count;
  const turnAt = (i: number) => {
    const a = Math.max(0, i);
    const b = Math.min(n - 1, i + 1);
    return Math.atan2(route.tx[a] * route.tz[b] - route.tz[a] * route.tx[b], route.tx[a] * route.tx[b] + route.tz[a] * route.tz[b]);
  };
  // Turn per sample over 40 m (20 samples), so a bend is found by its rate, not by a flag.
  const W = 20;
  const raw: Bend[] = [];
  let i = 0;
  while (i < n - 1) {
    let t = 0;
    for (let k = i; k < Math.min(n - 1, i + W); k++) t += turnAt(k);
    if (Math.abs(t) < Math.PI / 3) {
      i++;
      continue;
    }
    // Grow the run while each next 40 m window still turns that fast the same way.
    const sign = Math.sign(t);
    let j = i;
    while (j + 1 < n - 1) {
      let u = 0;
      for (let k = j + 1; k < Math.min(n - 1, j + 1 + W); k++) u += turnAt(k);
      if (u * sign < Math.PI / 3) break;
      j++;
    }
    const a = Math.max(0, i - 10);
    const b = Math.min(n - 2, j + W + 10);
    let turn = 0;
    for (let k = a; k < b; k++) turn += turnAt(k);
    raw.push({ s0: a * ROUTE_DS, s1: b * ROUTE_DS, turn });
    i = j + W;
  }
  const out: Bend[] = [];
  for (const b of raw) {
    const last = out[out.length - 1];
    if (last && b.s0 - last.s1 < 30 && Math.sign(b.turn) === Math.sign(last.turn)) {
      last.s1 = b.s1;
      last.turn += b.turn;
    } else out.push({ ...b });
  }
  return out;
}

/**
 * A junction at s where a driver coming out cannot see far along the road (Vienna Convention: a
 * stop sign where the view is restricted): a bend within 80 m, or a crest that hides the road.
 */
export function shortView(route: Site['route'], s: number): boolean {
  const i0 = Math.max(0, Math.floor((s - 80) / ROUTE_DS));
  const i1 = Math.min(route.count - 1, Math.floor((s + 80) / ROUTE_DS));
  for (let i = i0; i <= i1; i++) if (route.hairpin[i]) return true;
  const i = Math.min(route.count - 1, Math.max(0, Math.floor(s / ROUTE_DS)));
  const y = route.y[i];
  // A crest: the road ahead and behind drops away by more than a car's height within 60 m.
  const at = (ds: number) => route.y[Math.min(route.count - 1, Math.max(0, i + Math.round(ds / ROUTE_DS)))];
  return y - at(-60) > 1.6 && y - at(60) > 1.6;
}

/** A distance board's width at life size, and how much it grows (less than the small signs). */
const BOARD_W = 2.4;
const GROW_BOARD = 1.2;

export function planRouteSigns(site: Site, towns: TownSpan[], spurs: Junction[], real: RealObjects | null, rules: SignRules, crossings: number[] = []): SignSpot[] {
  const { route, field } = site;
  const out: SignSpot[] = [];
  const retrace = !!route.retraceOf;
  const setWalls = route.def.scenery.fixes?.walls ?? [];
  const leftHand = rules.signs === 'uk';
  const speedFace = (v: number) => (rules.signs === 'us' ? `us-speed:${v}` : rules.signs === 'uk' && v === rules.rural ? 'nsl' : `speed:${v}`);
  const warn = (k: string) => (rules.signs === 'us' ? `us-${k}` : k);

  /** A sign near s for traffic going `dir`, moved a few metres where the spot is taken. */
  const put = (s0: number, dir: 1 | -1, face: string, width = 0): boolean => {
    if (retrace && dir < 0) return false;
    const side = (leftHand ? -1 : 1) * dir;
    // A wide board stands across the verge, its near end where a sign's post would be.
    const lat = width ? LAT + width / 2 - 0.4 : LAT;
    const room = width ? width / 2 + 0.3 : 0.7;
    for (const ds of [0, 5, -5, 10, -10, 16, -16, 24, -24]) {
      const s = s0 + ds;
      if (s < 0 || s > route.length) continue;
      const i = Math.min(route.count - 1, Math.floor(s / ROUTE_DS));
      if (nearWork(route, i, 15)) continue;
      let p = site.at(s, side * lat);
      // Where rock stands at the road's edge, the sign stands on the verge in front of it.
      // On the verge in front of a rock face or of a wall set there by hand (`fixes.walls`), not inside it.
      const walled = !width && (field.inCrag(p.x, p.z) || setWalls.some((w) => w.side === side && s >= w.from - 2 && s <= w.to + 2));
      if (walled) p = site.at(s, side * (EDGE + 0.55));
      if (field.inCrag(p.x, p.z) || field.onLake(p.x, p.z) || field.overWater(p.x, p.z) || field.onSideRoad(p.x, p.z, 1 + width / 2)) continue;
      if (field.roadDistance(p.x, p.z) < EDGE + 1 + (width ? width / 2 - 0.6 : 0)) continue;
      const g = field.heightAt(p.x, p.z);
      const y = site.roadY(s);
      if (Math.abs(g - y) > 1.4) continue;
      if (width) {
        // Both posts on ground near the road's height.
        const a = site.at(s, side * (lat - width * 0.36));
        const b = site.at(s, side * (lat + width * 0.36));
        if (Math.abs(field.heightAt(a.x, a.z) - y) > 1.4 || Math.abs(field.heightAt(b.x, b.z) - y) > 1.4) continue;
        if ([a, b].some((q) => field.onLake(q.x, q.z) || field.overWater(q.x, q.z) || field.onSideRoad(q.x, q.z, 0.6))) continue;
      }
      if (!walled && !site.free(p.x, p.z, 0, room, room)) continue;
      if (out.some((o) => o.dir === dir && Math.abs(o.s - s) < 30 && Math.hypot(o.x - p.x, o.z - p.z) < 30)) continue;
      const yaw = dir > 0 ? Math.atan2(-p.tx, -p.tz) : Math.atan2(p.tx, p.tz);
      out.push({ face, x: p.x, y: g, z: p.z, yaw, s, dir });
      site.occupy(p.x, p.z, 0, width ? room : 0.5, width ? room : 0.5, 0);
      return true;
    }
    return false;
  };

  // Speed limits: mapped on a real road, else by the towns.
  const mapped = real ? mappedLimits(site, real) : null;
  if (mapped) {
    let prev = 0;
    for (let i = 0; i < route.count; i += 5) {
      const v = mapped[i];
      if (!v || v === prev) continue;
      const s = i * ROUTE_DS;
      put(s + 8, 1, speedFace(v));
      if (prev) put(s - 8, -1, speedFace(prev));
      prev = v;
    }
  } else {
    for (const t of towns) {
      if (t.s1 - t.s0 < 120) continue;
      put(t.s0 + 14, 1, speedFace(rules.urban));
      put(t.s1 + 30, 1, speedFace(rules.rural));
      put(t.s1 - 14, -1, speedFace(rules.urban));
      put(t.s0 - 30, -1, speedFace(rules.rural));
    }
  }

  // Bends, measured on the line (Domen, 2026-12-16: the double-bend sign stood where no double
  // bend followed). Double bend before a real S (two bends the opposite way, the second within
  // 150 m) and before a series of hairpins; a single bend sign before a sharp bend on its own.
  const bends = findBends(route);
  const inTown = (s: number) => towns.some((t) => s > t.s0 - 40 && s < t.s1 + 40);
  for (const dir of [1, -1] as const) {
    const list = dir > 0 ? bends : bends.slice().reverse().map((b) => ({ s0: b.s1, s1: b.s0, turn: -b.turn }));
    const ahead = (b: Bend, by: number) => b.s0 - dir * by;
    const gap = (a: Bend, b: Bend) => dir * (b.s0 - a.s1);
    let lastSign = -Infinity;
    for (let k = 0; k < list.length; ) {
      // The group: bends each starting within 400 m of the last one's end.
      let m = k;
      while (m + 1 < list.length && gap(list[m], list[m + 1]) < 400) m++;
      const group = list.slice(k, m + 1);
      const first = group[0];
      const hairpins = group.filter((b) => Math.abs(b.turn) >= HAIRPIN_TURN).length;
      const s = ahead(first, 120);
      const right = first.turn > 0;
      if (Math.abs(s - lastSign) > 250) {
        let face: string | null = null;
        if (hairpins >= 2) face = right ? 'winding' : 'windingL';
        else if (group.length >= 2 && group[0].turn * group[1].turn < 0 && Math.min(Math.abs(group[0].turn), Math.abs(group[1].turn)) >= S_TURN && gap(group[0], group[1]) < 150) face = right ? 'winding' : 'windingL';
        else if (group.length === 1 && Math.abs(first.turn) >= SHARP_TURN && !inTown(s)) face = right ? 'bendR' : 'bendL';
        if (face && put(s, dir, warn(face))) lastSign = s;
      }
      k = m + 1;
    }
  }

  // A level crossing with barriers ahead (Vienna Convention A,26a; the round RXR sign in the US),
  // 150 m before it each way.
  // One sign before the first of crossings close together (a double line, a line crossing twice).
  const gate = rules.signs === 'us' ? 'us-rxr' : 'railgate';
  for (const c of crossings) {
    for (const dir of [1, -1] as const) {
      if (crossings.some((o) => o !== c && dir * (c - o) > 0 && dir * (c - o) < 350)) continue;
      for (const back of [150, 120, 190, 100]) if (put(c - dir * back, dir, gate)) break;
    }
  }

  // A steep climb ahead: its average grade, at its foot.
  for (const c of route.climbs) {
    const pct = Math.round(c.avgGrade * 100);
    if (pct >= 7) put(c.foot - 40, 1, `${warn('steep')}:${pct}`);
  }

  // Falling rocks where the road is cut into a high slope, at most one in 2.5 km.
  let lastRocks = -Infinity;
  for (let s = 200; s < route.length - 200; s += 50) {
    if (s - lastRocks < 2500) continue;
    if (towns.some((t) => s > t.s0 - 100 && s < t.s1 + 100)) continue;
    let high = 0;
    for (let d = 0; d <= 200; d += 50) {
      const i = Math.floor((s + d) / ROUTE_DS);
      if (i >= route.count) break;
      const y = route.y[i];
      for (const side of [-1, 1]) {
        const p = site.at(s + d, side * 22);
        if (field.heightAt(p.x, p.z) - y > 11) {
          high++;
          break;
        }
      }
    }
    if (high >= 5 && put(s - 60, 1, warn('rocks'))) {
      put(s + 260, -1, warn('rocks'));
      lastRocks = s;
    }
  }

  // A distance board just past each town: the next towns along the road and how far (Domen,
  // 2026-12-16: "big signs with names of villages and towns"). Only names the route already has.
  const named = towns.filter((t) => t.name && t.s1 - t.s0 >= 60).sort((a, b) => a.s0 - b.s0);
  for (const dir of [1, -1] as const) {
    const order = dir > 0 ? named : named.slice().reverse();
    for (let k = 0; k < order.length; k++) {
      const from = dir > 0 ? order[k].s1 : order[k].s0;
      const next = order.slice(k + 1).filter((t) => {
        const d = dir * ((dir > 0 ? t.s0 : t.s1) - from);
        return d > 1200 && d < 45000;
      }).slice(0, 2);
      if (!next.length) continue;
      const lines = next.map((t) => `${t.name}|${Math.max(1, Math.round((dir * ((dir > 0 ? t.s0 : t.s1) - from)) / 1000))}`);
      put(from + dir * 70, dir, `${rules.signs === 'us' ? 'us-dist' : rules.signs === 'uk' ? 'uk-dist' : 'dist'}:${lines.join(';')}`, BOARD_W * GROW_BOARD);
    }
  }

  // Give way on each generated side road, on its right, facing the traffic coming out of it.
  for (const j of spurs) {
    if (!j.length) continue;
    const s0 = j.idx * ROUTE_DS;
    // Right of a car driving out of the spur is the side toward +s when the spur leaves on the right.
    const along = (leftHand ? -1 : 1) * j.side * 5.4;
    const p = site.at(s0 + along, j.side * (EDGE + 4));
    if (field.onSideRoad(p.x, p.z, 0.5) || !site.free(p.x, p.z, 0, 0.7, 0.7)) continue;
    const yaw = Math.atan2(-p.tz * j.side, p.tx * j.side);
    out.push({ face: shortView(route, s0) ? 'stop' : 'yield', x: p.x, y: field.heightAt(p.x, p.z), z: p.z, yaw, s: s0, dir: 1 });
    site.occupy(p.x, p.z, 0, 0.5, 0.5, 0);
  }
  return out;
}

/**
 * Each route sample's mapped limit (0 where none): the value of the OSM way under it running the
 * same way. Null when less than a quarter of the road is mapped (then the town rule is used).
 */
export function mappedLimits(site: Site, real: RealObjects): Uint16Array | null {
  const { route } = site;
  if (!real.speed.length) return null;
  const segs: number[] = [];
  for (const w of real.speed) {
    for (let k = 0; k + 1 < w.line.length; k++) segs.push(w.line[k][0], w.line[k][1], w.line[k + 1][0], w.line[k + 1][1], w.value);
  }
  // Segments by 50 m cell (each under every cell its box touches, padded by the 12 m reach).
  const CELL = 50;
  const cells = new Map<number, number[]>();
  const key = (i: number, k: number) => (i + 1e5) * 2e5 + (k + 1e5);
  for (let k = 0; k < segs.length; k += 5) {
    const i0 = Math.floor((Math.min(segs[k], segs[k + 2]) - 12) / CELL);
    const i1 = Math.floor((Math.max(segs[k], segs[k + 2]) + 12) / CELL);
    const j0 = Math.floor((Math.min(segs[k + 1], segs[k + 3]) - 12) / CELL);
    const j1 = Math.floor((Math.max(segs[k + 1], segs[k + 3]) + 12) / CELL);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const list = cells.get(key(i, j));
        if (list) list.push(k);
        else cells.set(key(i, j), [k]);
      }
    }
  }
  const out = new Uint16Array(route.count);
  let hit = 0;
  for (let i = 0; i < route.count; i++) {
    const x = route.x[i];
    const z = route.z[i];
    let best = 12;
    let v = 0;
    const near = cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (near) for (let n = 0; n < near.length; n++) {
      const k = near[n];
      const ax = segs[k];
      const az = segs[k + 1];
      const dx = segs[k + 2] - ax;
      const dz = segs[k + 3] - az;
      const l2 = dx * dx + dz * dz;
      if (l2 < 1) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
      if (d >= best) continue;
      // Along the road, not a way crossing it.
      const cos = Math.abs(dx * route.tx[i] + dz * route.tz[i]) / Math.sqrt(l2);
      if (cos < 0.8) continue;
      best = d;
      v = segs[k + 4];
    }
    out[i] = v;
    if (v) hit++;
  }
  if (hit < route.count * 0.25) return null;
  // Close short holes (an unmapped bridge, a crossing) from the piece before.
  let gap = 0;
  for (let i = 1; i < route.count; i++) {
    if (out[i]) {
      if (gap && gap < 120) for (let k = i - gap; k < i; k++) out[k] = out[i - gap - 1] || out[i];
      gap = 0;
    } else gap++;
  }
  return out;
}

// --------------------------------------------------------------------------------- drawing

interface FaceDef {
  paint: SignPaint;
  shape: SignShape | 'diamond' | 'rect' | 'board';
  /** Width over height of a board (whole atlas cells across); 1 for a sign. */
  aspect?: number;
  /** Quad size (m) that shows the whole cell; the painted sign is inside it. */
  size: number;
  /** Height of the face's centre above the ground. */
  y: number;
}

const { fit, poly, ngon, BLACK, WHITE, YELLOW } = signCanvas;

function paintNsl(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.46;
  poly(ctx, ngon(cx, cy, r, 24), BLACK);
  poly(ctx, ngon(cx, cy, r * 0.9, 24), WHITE);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = BLACK;
  ctx.fillRect(-r, -r * 0.13, r * 2, r * 0.26);
  ctx.restore();
}

function paintUsSpeed(v: number): SignPaint {
  return (ctx, w, h) => {
    const x0 = w * 0.15;
    const y0 = h * 0.06;
    const bw = w * 0.7;
    const bh = h * 0.88;
    ctx.fillStyle = BLACK;
    ctx.fillRect(x0, y0, bw, bh);
    ctx.fillStyle = WHITE;
    ctx.fillRect(x0 + 6, y0 + 6, bw - 12, bh - 12);
    fit(ctx, 'SPEED', w / 2, y0 + bh * 0.17, bw * 0.8, bh * 0.15, '800', BLACK);
    fit(ctx, 'LIMIT', w / 2, y0 + bh * 0.34, bw * 0.8, bh * 0.15, '800', BLACK);
    fit(ctx, String(v), w / 2, y0 + bh * 0.68, bw * 0.85, bh * 0.42, '800', BLACK);
  };
}

function usDiamond(inner: (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) => void): SignPaint {
  return (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.47;
    poly(ctx, [[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]], BLACK);
    poly(ctx, [[cx, cy - r * 0.93], [cx + r * 0.93, cy], [cx, cy + r * 0.93], [cx - r * 0.93, cy]], YELLOW);
    inner(ctx, cx, cy, r * 0.5);
  };
}

const usWinding = usDiamond((c, cx, cy, r) => {
  c.strokeStyle = BLACK;
  c.lineWidth = r * 0.22;
  c.lineCap = 'butt';
  c.beginPath();
  c.moveTo(cx - r * 0.1, cy + r * 1.1);
  c.bezierCurveTo(cx - r * 0.9, cy + r * 0.5, cx + r * 0.9, cy + r * 0.1, cx + r * 0.1, cy - r * 0.5);
  c.stroke();
  poly(c, [[cx - r * 0.25, cy - r * 0.45], [cx + r * 0.35, cy - r * 1.1], [cx + r * 0.6, cy - r * 0.3]], BLACK);
});

const usRocks = usDiamond((c, cx, cy, r) => {
  fit(c, 'FALLING', cx, cy - r * 0.35, r * 1.7, r * 0.45, '800', BLACK);
  fit(c, 'ROCKS', cx, cy + r * 0.3, r * 1.5, r * 0.45, '800', BLACK);
});

function usSteep(pct: number): SignPaint {
  return usDiamond((c, cx, cy, r) => {
    poly(c, [[cx - r, cy + r * 0.55], [cx + r, cy + r * 0.55], [cx + r, cy - r * 0.35]], BLACK);
    fit(c, `${pct}%`, cx - r * 0.15, cy - r * 0.4, r * 1.1, r * 0.55, '800', BLACK);
  });
}

/** A single sharp bend (Vienna Convention A,1a / Zeichen 103-20): the road turning right. */
const BEND_ARROW = (c: CanvasRenderingContext2D, cx: number, cy: number, r: number, ink: string) => {
  c.strokeStyle = ink;
  c.lineWidth = r * 0.3;
  c.lineCap = 'butt';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(cx - r * 0.3, cy + r * 1.0);
  c.lineTo(cx - r * 0.3, cy - r * 0.1);
  c.quadraticCurveTo(cx - r * 0.3, cy - r * 0.62, cx + r * 0.2, cy - r * 0.62);
  c.stroke();
  poly(c, [[cx + r * 0.15, cy - r * 1.02], [cx + r * 0.72, cy - r * 0.62], [cx + r * 0.15, cy - r * 0.22]], ink);
};

function paintBend(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const R = Math.min(w, h) * 0.46;
  poly(ctx, signCanvas.triUp(cx, cy, R), signCanvas.RED);
  poly(ctx, signCanvas.triUp(cx, cy, R * 0.78), WHITE);
  BEND_ARROW(ctx, cx, cy + R * 0.12, R * 0.48, BLACK);
}

const usBend = usDiamond((c, cx, cy, r) => BEND_ARROW(c, cx, cy + r * 0.05, r * 0.95, BLACK));

/** Where one row of a distance board goes: the town on the left, its distance on the right. */
export interface DistanceRow {
  /** The name, on one line or broken over two at a space or hyphen. */
  lines: string[];
  nameSize: number;
  kmSize: number;
  /** Right end of the painted name, px. */
  nameRight: number;
  /** Left end of the painted distance, px. */
  kmLeft: number;
}

/**
 * Sizes one row of a distance board so the town name and its distance never meet (2026-12-19:
 * "Pinefold" ran under "10 km" on Steepbank Valley). `measure` gives a text's width at a font
 * size. A row that does not fit shrinks name and distance to one letter size, as on a real board,
 * or breaks the name over two lines (Saint-Martin- / sur-la-Chambre) where that keeps it bigger;
 * the distance then takes what room is left, up to the row's full size.
 */
export function distanceRow(measure: (text: string, size: number) => number, name: string, km: string, w: number, rowH: number): DistanceRow {
  const size = rowH * 0.8;
  const left = w * 0.06;
  const right = w * 0.94;
  const room = right - left - rowH * 0.45;
  const nameW = measure(name, size);
  const kmW = measure(km, size);
  let lines = [name];
  let lineW = nameW;
  let nameSize = size * Math.min(1, room / (nameW + kmW));
  if (nameSize < size) {
    let best = -1;
    for (let i = 1; i < name.length - 1; i++) {
      if (name[i] !== ' ' && name[i] !== '-') continue;
      if (best < 0 || Math.abs(i - name.length / 2) < Math.abs(best - name.length / 2)) best = i;
    }
    if (best > 0) {
      const two = name[best] === '-' ? [name.slice(0, best + 1), name.slice(best + 1)] : [name.slice(0, best), name.slice(best + 1)];
      const twoW = Math.max(measure(two[0], size), measure(two[1], size));
      // Two lines fill a row at 55 % of its size each.
      const twoSize = size * Math.min(0.55, room / (twoW + kmW));
      if (twoSize > nameSize) {
        lines = two;
        lineW = twoW;
        nameSize = twoSize;
      }
    }
  }
  const nameRight = left + (lineW * nameSize) / size;
  const kmSize = Math.min(size, (size * (right - rowH * 0.45 - nameRight)) / kmW);
  return { lines, nameSize, kmSize, nameRight, kmLeft: right - (kmW * kmSize) / size };
}

/** The distance a board shows: kilometres, or whole miles on a US board. */
export const distanceText = (km: string, us: boolean): string => (us ? `${Math.max(1, Math.round(Number(km) * 0.621))}` : `${km} km`);

/**
 * A distance board: up to two towns ahead, each "Name|km", separated by ";". Black on white with
 * a black rim in Europe, white on green in the US.
 */
function paintDistance(arg: string, us: boolean): SignPaint {
  const rows = arg.split(';').map((r) => r.split('|'));
  return (ctx, w, h) => {
    const ink = us ? WHITE : BLACK;
    ctx.fillStyle = us ? '#1d6b3a' : WHITE;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = ink;
    ctx.lineWidth = h * 0.045;
    ctx.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12);
    const rowH = (h * 0.8) / Math.max(rows.length, 1);
    const font = (size: number) => `700 ${size}px system-ui, sans-serif`;
    const measure = (text: string, size: number) => {
      ctx.font = font(size);
      return ctx.measureText(text).width;
    };
    rows.forEach(([name, km], i) => {
      const y = h * 0.1 + rowH * (i + 0.5);
      const dist = distanceText(km, us);
      const row = distanceRow(measure, name, dist, w, rowH);
      ctx.save();
      ctx.textBaseline = 'middle';
      ctx.fillStyle = ink;
      ctx.textAlign = 'left';
      ctx.font = font(row.nameSize);
      row.lines.forEach((line, k) => ctx.fillText(line, w * 0.06, y + (k - (row.lines.length - 1) / 2) * row.nameSize * 1.1));
      ctx.textAlign = 'right';
      ctx.font = font(row.kmSize);
      ctx.fillText(dist, w * 0.94, y);
      ctx.restore();
    });
  };
}

/** Level crossing with barriers: a red triangle with a gate (a fence of pickets on a rail). */
function paintRailGate(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const R = Math.min(w, h) * 0.46;
  poly(ctx, signCanvas.triUp(cx, cy, R), signCanvas.RED);
  poly(ctx, signCanvas.triUp(cx, cy, R * 0.78), WHITE);
  const r = R * 0.5;
  const y0 = cy + R * 0.42;
  const top = cy - R * 0.08;
  ctx.fillStyle = BLACK;
  // Rails across, then the pickets with pointed tops.
  ctx.fillRect(cx - r, top + r * 0.18, r * 2, r * 0.12);
  ctx.fillRect(cx - r, y0 - r * 0.32, r * 2, r * 0.12);
  for (let k = 0; k < 5; k++) {
    const x = cx - r * 0.86 + k * r * 0.43;
    poly(ctx, [[x - r * 0.09, y0], [x + r * 0.09, y0], [x + r * 0.09, top], [x, top - r * 0.16], [x - r * 0.09, top]], BLACK);
  }
}

/** The American advance warning: a round yellow sign, a black X and R R. */
function paintRxr(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.46;
  poly(ctx, ngon(cx, cy, r, 32), BLACK);
  poly(ctx, ngon(cx, cy, r * 0.94, 32), YELLOW);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = BLACK;
  for (const a of [Math.PI / 4, -Math.PI / 4]) {
    ctx.save();
    ctx.rotate(a);
    ctx.fillRect(-r * 0.94, -r * 0.07, r * 1.88, r * 0.14);
    ctx.restore();
  }
  ctx.restore();
  fit(ctx, 'R', cx - r * 0.5, cy, r * 0.4, r * 0.5, '800', BLACK);
  fit(ctx, 'R', cx + r * 0.5, cy, r * 0.4, r * 0.5, '800', BLACK);
}

function paintBoardBack(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#9a9da0';
  ctx.fillRect(0, 0, w, h);
}

function paintRectBack(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#9a9da0';
  ctx.fillRect(w * 0.15, h * 0.06, w * 0.7, h * 0.88);
}

function paintDiamondBack(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const r = Math.min(w, h) * 0.47;
  poly(ctx, [[w / 2, h / 2 - r], [w / 2 + r, h / 2], [w / 2, h / 2 + r], [w / 2 - r, h / 2]], '#9a9da0');
}

/**
 * Signs are drawn larger than life (Domen, 2026-12-16: "a bit bigger, so we can read them"): a
 * real 60-90 cm sign is hard to read from the saddle on a screen.
 */
const GROW = 1.45;

/** What each face key draws, at life size (`faceDef` grows it). */
function faceDef(key: string): FaceDef | null {
  const d = lifeSize(key);
  const grow = d?.aspect ? GROW_BOARD : GROW;
  return d ? { ...d, size: d.size * grow, y: d.y + (d.size * (grow - 1)) / 2 + 0.1 } : null;
}

/** Mirrors a face left to right (a bend the other way). */
function mirror(paint: SignPaint): SignPaint {
  return (ctx, w, h) => {
    ctx.save();
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    paint(ctx, w, h);
    ctx.restore();
  };
}

function lifeSize(key: string): FaceDef | null {
  const cut = key.indexOf(':');
  const kind = cut < 0 ? key : key.slice(0, cut);
  const arg = cut < 0 ? '' : key.slice(cut + 1);
  const n = Number(arg);
  switch (kind) {
    case 'stop':
      return { ...signFace('stop'), size: 0.9, y: 2.0 };
    case 'windingL':
      return { paint: mirror(signFace('winding').paint), shape: 'triUp', size: 0.92, y: 2.05 };
    case 'bendR':
      return { paint: paintBend, shape: 'triUp', size: 0.92, y: 2.05 };
    case 'bendL':
      return { paint: mirror(paintBend), shape: 'triUp', size: 0.92, y: 2.05 };
    case 'us-windingL':
      return { paint: mirror(usWinding), shape: 'diamond', size: 0.95, y: 2.1 };
    case 'us-bendR':
      return { paint: usBend, shape: 'diamond', size: 0.95, y: 2.1 };
    case 'us-bendL':
      return { paint: mirror(usBend), shape: 'diamond', size: 0.95, y: 2.1 };
    case 'railgate':
      return { paint: paintRailGate, shape: 'triUp', size: 0.92, y: 2.05 };
    case 'us-rxr':
      return { paint: paintRxr, shape: 'circle', size: 0.92, y: 2.1 };
    case 'dist':
    case 'uk-dist':
    case 'us-dist':
      return { paint: paintDistance(arg, kind === 'us-dist'), shape: 'board', aspect: 3, size: BOARD_W / 3, y: 1.95 };
    case 'speed':
      return { ...signFace('speed', { speed: n }), size: 0.78, y: 2.05 };
    case 'nsl':
      return { paint: paintNsl, shape: 'circle', size: 0.78, y: 2.05 };
    case 'yield':
      return { ...signFace('yield'), size: 0.9, y: 2.0 };
    case 'winding':
      return { ...signFace('winding'), size: 0.92, y: 2.05 };
    case 'rocks':
      return { ...signFace('rocks'), size: 0.92, y: 2.05 };
    case 'steep':
      return { ...signFace('steep', { gradePct: n }), size: 0.92, y: 2.05 };
    case 'us-speed':
      return { paint: paintUsSpeed(n), shape: 'rect', size: 0.86, y: 2.1 };
    case 'us-winding':
      return { paint: usWinding, shape: 'diamond', size: 0.95, y: 2.1 };
    case 'us-rocks':
      return { paint: usRocks, shape: 'diamond', size: 0.95, y: 2.1 };
    case 'us-steep':
      return { paint: usSteep(n), shape: 'diamond', size: 0.95, y: 2.1 };
  }
  return null;
}

const CELL_PX = 256;
const POST = 0x8a8d90;

export interface RouteSigns {
  group: THREE.Group;
  update(eye: THREE.Vector3): void;
}

/** Merges the planned signs into meshes (browser only: the faces are painted on a canvas). */
export function buildRouteSigns(spots: SignSpot[]): RouteSigns {
  const group = new THREE.Group();
  group.name = 'route-signs';
  // Dev: what was planned where (`scene.getObjectByName('route-signs').userData.spots`).
  group.userData.spots = spots;
  const cells: { x: number; z: number; meshes: THREE.Object3D[] }[] = [];
  const empty = { group, update: () => {} };
  if (!spots.length || typeof document === 'undefined') return empty;

  // The atlas: each face once, and each outline's grey back once.
  const keys = [...new Set(spots.map((s) => s.face))].filter((k) => faceDef(k));
  const defs = new Map(keys.map((k) => [k, faceDef(k)!]));
  const backs = [...new Set([...defs.values()].map((d) => d.shape))];
  const slots = [...keys, ...backs.map((b) => `back:${b}`)];
  const spanOf = (key: string) => (key === 'back:board' ? 3 : key.startsWith('back:') ? 1 : (defs.get(key)!.aspect ?? 1));
  // Packed in rows of eight cells; a board takes three side by side.
  const cols = 8;
  const at: [number, number][] = [];
  let col = 0;
  let row = 0;
  for (const key of slots) {
    const span = spanOf(key);
    if (col + span > cols) {
      col = 0;
      row++;
    }
    at.push([col, row]);
    col += span;
  }
  const canvas = document.createElement('canvas');
  canvas.width = cols * CELL_PX;
  canvas.height = (row + 1) * CELL_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) return empty;
  const uv = new Map<string, [number, number, number, number]>();
  slots.forEach((key, i) => {
    const cx = at[i][0] * CELL_PX;
    const cy = at[i][1] * CELL_PX;
    const cw = spanOf(key) * CELL_PX;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.rect(0, 0, cw, CELL_PX);
    ctx.clip();
    if (key.startsWith('back:')) {
      const shape = key.slice(5);
      if (shape === 'rect') paintRectBack(ctx, CELL_PX, CELL_PX);
      else if (shape === 'board') paintBoardBack(ctx, cw, CELL_PX);
      else if (shape === 'diamond') paintDiamondBack(ctx, CELL_PX, CELL_PX);
      else signBack(shape as SignShape)(ctx, CELL_PX, CELL_PX);
      // Galvanised and in shade: darker than the light painted grey, so the back of a sign for
      // the other way does not read as a blank white board (the faces are unlit).
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(38, 41, 45, 0.62)';
      ctx.fillRect(0, 0, cw, CELL_PX);
      ctx.globalCompositeOperation = 'source-over';
    } else defs.get(key)!.paint(ctx, cw, CELL_PX);
    ctx.restore();
    // u0, v0 (bottom), u1, v1 (top); a pixel in so neighbours never bleed in.
    const u0 = (cx + 1) / canvas.width;
    const u1 = (cx + cw - 1) / canvas.width;
    const v1 = 1 - (cy + 1) / canvas.height;
    const v0 = 1 - (cy + CELL_PX - 1) / canvas.height;
    uv.set(key, [u0, v0, u1, v1]);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const faceMat = keepShared(new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.35, side: THREE.FrontSide, toneMapped: false }));

  // Signs per 600 m cell.
  const byCell = new Map<string, SignSpot[]>();
  for (const s of spots) {
    if (!defs.has(s.face)) continue;
    const k = `${Math.floor(s.x / CELL)},${Math.floor(s.z / CELL)}`;
    const list = byCell.get(k);
    if (list) list.push(s);
    else byCell.set(k, [s]);
  }
  const postGeom = new THREE.BoxGeometry(0.07, 1, 0.07).toNonIndexed();
  postGeom.translate(0, 0.5, 0);
  for (const list of byCell.values()) {
    const ox = list[0].x;
    const oz = list[0].z;
    const pos: number[] = [];
    const uvs: number[] = [];
    const posts: THREE.BufferGeometry[] = [];
    for (const s of list) {
      const d = defs.get(s.face)!;
      const c = Math.cos(s.yaw);
      const sn = Math.sin(s.yaw);
      // The face's right (+X) and its normal (+Z) in world x/z.
      const rx = c;
      const rz = -sn;
      const nx = sn;
      const nz = c;
      const h = d.size / 2;
      const hw = h * (d.aspect ?? 1);
      const quad = (off: number, flip: boolean, [u0, v0, u1, v1]: [number, number, number, number]) => {
        const bx = s.x - ox + nx * off;
        const bz = s.z - oz + nz * off;
        const yc = s.y + d.y;
        const sx = flip ? -1 : 1;
        const p = (a: number, b: number) => [bx + rx * a * hw * sx, yc + b * h, bz + rz * a * hw * sx];
        const A = p(-1, -1), B = p(1, -1), C = p(1, 1), D = p(-1, 1);
        pos.push(...A, ...B, ...C, ...A, ...C, ...D);
        uvs.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
      };
      quad(0.03, false, uv.get(s.face)!);
      quad(-0.03, true, uv.get(`back:${d.shape}`)!);
      // One post, or two under a board.
      for (const off of d.aspect ? [-0.72 * hw, 0.72 * hw] : [0]) {
        const post = postGeom.clone();
        post.scale(d.aspect ? 1.6 : 1, d.y + 0.02, d.aspect ? 1.6 : 1);
        post.translate(s.x - ox - nx * 0.06 + rx * off, s.y - 0.3, s.z - oz - nz * 0.06 + rz * off);
        posts.push(post);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeBoundingSphere();
    const faces = new THREE.Mesh(g, faceMat);
    faces.name = 'route-signs:faces';
    const merged = mergeAll(posts);
    const postMesh = new THREE.Mesh(paint(merged, POST, { jitter: 0.02 }), material('metal'));
    postMesh.name = 'route-signs:posts';
    postMesh.castShadow = true;
    for (const m of [faces, postMesh]) {
      m.position.set(ox, 0, oz);
      m.updateMatrix();
      m.matrixAutoUpdate = false;
      m.visible = false;
      group.add(m);
    }
    cells.push({ x: ox, z: oz, meshes: [faces, postMesh] });
  }
  postGeom.dispose();
  return {
    group,
    update(eye) {
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        const dx = c.x - eye.x;
        const dz = c.z - eye.z;
        const on = dx * dx + dz * dz < (RANGE + CELL) * (RANGE + CELL);
        for (let k = 0; k < c.meshes.length; k++) c.meshes[k].visible = on;
      }
    },
  };
}

function mergeAll(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let n = 0;
  for (const g of list) n += g.getAttribute('position').count;
  const pos = new Float32Array(n * 3);
  let o = 0;
  for (const g of list) {
    const a = g.getAttribute('position').array as Float32Array;
    pos.set(a, o);
    o += a.length;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.computeVertexNormals();
  return out;
}
