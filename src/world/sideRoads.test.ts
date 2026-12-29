// Side roads on the real routes (sideRoads.ts): each sits on its own levelled bench, like the
// ridden road, and the drawn ground never covers its asphalt.
import { describe, expect, it, vi } from 'vitest';
import { ensureTrack, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { ensureLoop, isRealRoute, realLoopRoute } from '../routes/real/loops';
import { splitGrids } from '../routes/real/terrain';
import { getRoute, ROUTE_DS } from '../routes/route';
import { RoadFrame } from './junctionMouth';
import { roadPoint } from './road';
import type { DemGrid } from '../routes/types';
import { workInput } from './roadWorks';
import * as THREE from 'three';
import { buildSideRoads, keepPropsOff, occupySideRoads, planSideRoads, sideRoadRows } from './sideRoads';
import { Props } from './props';
import { planTowns, townMask } from './scenery';
import { buildSettlements } from './settlement';
import { buildFarms, placeMotorhomes } from './farms';
import { buildMappedPlaces } from './mappedPlaces';
import { Site, styleFor } from './site';

// Town name boards draw text on a canvas; Node has none. A blank texture stands in.
vi.mock('./textures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./textures')>()),
  textTexture: () => new THREE.Texture(),
}));
import { MOUTH_FAR, ROAD_HALF_WIDTH, TerrainField } from './terrainField';

// The project ships no Node types: node:fs comes in untyped (see propAssets.test.ts).
const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);
// The side roads' asphalt colours (sideRoads.ts C), as stored in the vertex colours.
const ASPHALT = new THREE.Color(0x6a6866);
const ASPHALT_ALT = new THREE.Color(0x666462);
const FILES = import.meta.glob('../routes/real/sideroads/*.json');
const ROUTES = Object.keys(FILES).map((p) => p.slice(p.lastIndexOf('/') + 1, -'.json'.length)).sort();
// Real climbs with hand-picked side roads (Loze) are checked like the routes.
for (const id of ROUTES) await (isRealRoute(id) ? ensureLoop(id) : ensureTrack(id));

/** The ridden road's drawn asphalt height nearest (x, z), sample `i` near it. */
function drawnHeight(route: ReturnType<typeof getRoute>, i: number, x: number, z: number): number {
  let best = Infinity;
  let s = i * ROUTE_DS;
  for (let k = i - 3; k <= i + 2; k++) {
    const a = (k + route.count) % route.count;
    const b = (a + 1) % route.count;
    const vx = route.x[b] - route.x[a];
    const vz = route.z[b] - route.z[a];
    const t = Math.max(0, Math.min(1, ((x - route.x[a]) * vx + (z - route.z[a]) * vz) / (vx * vx + vz * vz || 1)));
    const d = Math.hypot(route.x[a] + vx * t - x, route.z[a] + vz * t - z);
    if (d < best) {
      best = d;
      s = (a + t) * ROUTE_DS;
    }
  }
  return roadPoint(route, s, 0)[1];
}

/**
 * The drawn asphalt's height exactly at (x, z), by the inverse of roadPoint near a sample; Infinity
 * just off its edge (drawn in straight pieces, so it cuts inside a bend), NaN if not found. In a tight bend it is not the height of the nearest centre-line point.
 */
function asphaltAt(route: ReturnType<typeof getRoute>, near: number, x: number, z: number): number {
  // The way back down a real road is not drawn: the way up is what lies there.
  const up = route.retraceOf?.[near] ?? -1;
  const i = up >= 0 ? Math.round(up) % route.count : near;
  const dx = x - route.x[i];
  const dz = z - route.z[i];
  const lat = dz * route.tx[i] - dx * route.tz[i];
  const [s, l] = new RoadFrame(route).local(x, z, i * ROUTE_DS, lat);
  const p = roadPoint(route, s, l);
  if (Math.hypot(p[0] - x, p[2] - z) > 0.01) return NaN;
  return Math.abs(l) <= ROAD_HALF_WIDTH + 0.01 ? p[1] : Infinity;
}

function world(id: string) {
  const route = getRoute(isRealRoute(id) ? realLoopRoute(id) : realClimbRoute(REAL_CLIMB_MAP.get(id)!)).wide;
  const t = route.def.track!.terrain!;
  const raw: Uint8Array = fs.readFileSync(new URL(`../assets/terrain/${t.file}`, import.meta.url));
  const u16 = new Uint16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  const dem: DemGrid[] = splitGrids(u16, t.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
  const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery: route.def.scenery, places: route.def.track?.places, dem, ...workInput(route) });
  return { route, field, dem };
}

/** The terrain grid's own height (no road bench, cut or lake bed), as sideroads.mjs reads it. */
function demHeight(dem: DemGrid[], x: number, z: number): number {
  for (const g of dem) {
    const fx = (x - g.x0) / g.cell;
    const fz = (z - g.z0) / g.cell;
    if (fx < 0 || fz < 0 || fx >= g.w - 1 || fz >= g.h - 1) continue;
    const gx = Math.floor(fx), gz = Math.floor(fz), tx = fx - gx, tz = fz - gz, W = g.w, d = g.data;
    const a = d[gz * W + gx] * (1 - tx) + d[gz * W + gx + 1] * tx;
    const b = d[(gz + 1) * W + gx] * (1 - tx) + d[(gz + 1) * W + gx + 1] * tx;
    return (a * (1 - tz) + b * tz) * (g.scale ?? 1);
  }
  return NaN;
}

describe.each(ROUTES)('side roads: %s', (id) => {
  it('sit on their bench, never under the drawn ground', () => {
    const { route, field } = world(id);
    const plan = planSideRoads(route, field);
    let rows = 0;
    let buried = 0;
    let worst = 0;
    let lifted = 0;
    let bump = 0;
    let floating = 0;
    for (const r of plan.roads) {
      if (r.gravel || r.ring) continue;
      const rs = sideRoadRows(field, r);
      // A flared mouth adds a section carried in under the ridden road; a built mouth covers its first `cut`.
      const tuck = r.mouth[0] && !r.patch[0] && !r.taper[0] ? 1 : 0;
      const first = r.patch[0] ? r.patch[0].cut + 1 : 1;
      const last = r.patch[1] ? rs.length - 1 - r.patch[1].cut : rs.length - 1;
      for (let k = first; k <= last; k++) {
        const a = rs[k - 1];
        const b = rs[k];
        if (a.shoulder < 0.79 || b.shoulder < 0.79) continue;
        rows++;
        // Between two sections: the ground under the asphalt's edges and middle.
        const mx = (a.x + b.x) / 2;
        const mz = (a.z + b.z) / 2;
        const my = (a.y + b.y) / 2;
        let over = -Infinity;
        for (const o of [-a.left * 0.5, 0, a.right * 0.5]) over = Math.max(over, field.surfaceHeight(mx + a.nx * o, mz + a.nz * o) - my);
        if (over > 0.02) buried++;
        worst = Math.max(worst, over);
        const planned = r.y[Math.min(r.y.length - 1, k - tuck)];
        if (b.y - planned > 0.1) lifted++;
        bump = Math.max(bump, b.y - planned);
        // The earth edge reaches the ground: no gap under the road.
        for (const s of [-1, 1]) {
          const o = s * ((s < 0 ? b.left : b.right) + b.shoulder + 0.3);
          if (field.surfaceHeight(b.x + b.nx * o, b.z + b.nz * o) < b.y - 0.15 - 1.0) floating++;
        }
      }
    }
    const what = `${id}: ${rows} sections; buried ${buried} (worst ${worst.toFixed(2)} m), lifted ${lifted} (most ${bump.toFixed(2)} m), floating edges ${floating}`;
    // Only the main roads are drawn (sideroads.mjs MAIN), so a route may have few or none.
    if (!route.def.sideRoads?.length) return;
    expect(rows, what).toBeGreaterThan(0);
    // Under 1 % of sections with ground through the asphalt, never by much; under 2 % lifted off
    // their profile (a lane alongside a higher one, the end of a road at an overpass).
    expect(buried / rows, what).toBeLessThan(0.01);
    expect(worst, what).toBeLessThan(1);
    expect(lifted / rows, what).toBeLessThan(0.02);
    expect(floating / rows, what).toBeLessThan(0.03);
  });

  it('meet the ridden road at its height, just under its asphalt', () => {
    const { route, field } = world(id);
    const plan = planSideRoads(route, field);
    let joins = 0;
    for (const r of plan.roads) {
      for (const e of [0, 1] as const) {
        if (!r.join[e]) continue;
        const k = e === 0 ? 0 : r.y.length - 1;
        const at = field.nearestRoad(r.pts[k * 2], r.pts[k * 2 + 1])!;
        joins++;
        // The ridden road's asphalt is 2 cm over its samples.
        expect(at.elev + 0.02 - r.y[k]).toBeGreaterThan(0.005);
        expect(at.elev + 0.02 - r.y[k]).toBeLessThan(0.05);
      }
    }
    // Every junction is one of these, a roundabout's run or an arm coming into a ring beside it.
    const ringRuns = plan.rings.reduce((n, r) => n + r.spans.length * 2, 0);
    expect(joins).toBeLessThanOrEqual(plan.junctions.length - ringRuns);
    if (plan.junctions.length > ringRuns) expect(joins).toBeGreaterThan(0);
  });

  it('every mouth follows the ridden road and never comes up through its asphalt', () => {
    const { route, field } = world(id);
    const plan = planSideRoads(route, field);
    const meshes = buildSideRoads(route, field, plan);
    let on = 0;
    let worst = -Infinity;
    let where = '';
    let step = 0;
    let stepAt = '';
    const all: THREE.Mesh[] = [];
    meshes.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) all.push(o as THREE.Mesh);
    });
    for (const m of all) {
      const pos = m.geometry.getAttribute('position');
      const col = m.geometry.getAttribute('color');
      for (let i = 0; i < pos.count; i++) {
        // Asphalt only (the shoulders and earth edges run down into the ground on purpose).
        if (Math.abs(col.getX(i) - ASPHALT.r) > 1e-4 && Math.abs(col.getX(i) - ASPHALT_ALT.r) > 1e-4) continue;
        const x = pos.getX(i) + m.position.x;
        const y = pos.getY(i);
        const z = pos.getZ(i) + m.position.z;
        const n = field.nearestRoad(x, z);
        if (!n || route.work?.[n.i]) continue;
        if (n.d < ROAD_HALF_WIDTH - 0.05) {
          // On the ridden road's asphalt (as drawn: road.ts roadPoint): under it.
          on++;
          let over = y - drawnHeight(route, n.i, x, z);
          if (over > -0.002) {
            const exact = asphaltAt(route, n.i, x, z);
            if (exact === exact) over = y - exact;
          }
          if (over > worst) {
            worst = over;
            where = `(${x.toFixed(1)}, ${z.toFixed(1)}) km ${((n.i * route.length) / route.count / 1000).toFixed(2)}`;
          }
        } else if (n.d < MOUTH_FAR - 2) {
          // Beside it, the drawn ground stays under the mouth's asphalt: it follows the ridden road too.
          const up = field.surfaceHeight(x, z) - y;
          if (up > step) {
            step = up;
            stepAt = `(${x.toFixed(1)}, ${z.toFixed(1)}) km ${((n.i * route.length) / route.count / 1000).toFixed(2)} d ${n.d.toFixed(1)}`;
          }
        }
      }
    }
    expect(on, 'vertices on the ridden road').toBeGreaterThan(0);
    expect(worst, `highest side-road vertex over the ridden road's asphalt at ${where}`).toBeLessThan(-0.002);
    expect(step, `drawn ground over a mouth beside the ridden road at ${stepAt}`).toBeLessThan(0.05);
  });

  it('no stubs, no loose end by the ridden road, no second carriageway beside it', () => {
    const { route, field } = world(id);
    const roads = route.def.sideRoads ?? [];
    const rings = route.def.sideRings ?? [];
    const len = (p: number[]) => {
      let l = 0;
      for (let k = 2; k < p.length; k += 2) l += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]);
      return l;
    };
    /** Distance from (x, z) to road `o`'s centre line. */
    const off = (o: (typeof roads)[number], x: number, z: number) => {
      let best = Infinity;
      for (let k = 2; k < o.p.length; k += 2) {
        const ax = o.p[k - 2], az = o.p[k - 1], dx = o.p[k] - ax, dz = o.p[k + 1] - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
      }
      return best;
    };
    let loose = 0;
    for (const r of roads) {
      for (const e of [0, 1] as const) {
        if (r.j & (e ? 10 : 5)) continue;
        const x = e ? r.p[r.p.length - 2] : r.p[0];
        const z = e ? r.p[r.p.length - 1] : r.p[1];
        if (rings.some((g) => Math.hypot(x - g.x, z - g.z) < g.r + g.w / 2 + 2)) continue;
        if (roads.some((o) => o !== r && off(o, x, z) < o.w / 2 + 1.5)) continue;
        loose++;
        // A loose end is the end of a road worth drawing, and far enough from the ridden road not to look cut off.
        expect(len(r.p), `stub at (${x.toFixed(0)}, ${z.toFixed(0)})`).toBeGreaterThanOrEqual(59);
        const near = field.nearestRoad(x, z);
        if (near) expect(near.d, `loose end by the ridden road at (${x.toFixed(0)}, ${z.toFixed(0)})`).toBeGreaterThan(ROAD_HALF_WIDTH + 12);
      }
      // No two-way pair left along the ridden road: nothing runs beside it, parallel, for 20 m.
      let beside = 0;
      for (let k = 2; k < r.p.length; k += 2) {
        const x = r.p[k], z = r.p[k + 1];
        const n = field.nearestRoad(x, z);
        if (!n || n.d < ROAD_HALF_WIDTH + r.w / 2 + 0.6 || n.d > ROAD_HALF_WIDTH + r.w / 2 + 8) continue;
        const dx = x - r.p[k - 2], dz = z - r.p[k - 1];
        const cos = Math.abs(dx * route.tx[n.i] + dz * route.tz[n.i]) / (Math.hypot(dx, dz) || 1);
        if (cos > 0.97) beside += Math.hypot(dx, dz);
      }
      expect(beside, `side road along the ridden road from (${r.p[0].toFixed(0)}, ${r.p[1].toFixed(0)})`).toBeLessThan(30);
    }
    // (A climb's only road, picked by hand, has its one far end loose.)
    if (roads.length) expect(loose).toBeLessThan(Math.max(2, roads.length));
  });

  // (Hand-picked side roads of a climb are checked one by one on the map and may climb a hill.)
  it.runIf(isRealRoute(id))('none on a hillside', () => {
    // The fall line over 20 m on the terrain grid: no road keeps more than about a third of its
    // length on ground steeper than 15 % (sideroads.mjs, HILL; a little more here for the bit a
    // loose end was carried on to the ridden road after that check).
    const { route, dem } = world(id);
    const H = (x: number, z: number) => demHeight(dem, x, z);
    for (const r of route.def.sideRoads ?? []) {
      // Named by hand (routes.mjs `keepRoads`): the real road runs there.
      if (r.keep) continue;
      let len = 0;
      let hill = 0;
      for (let k = 2; k < r.p.length; k += 2) {
        const ax = r.p[k - 2], az = r.p[k - 1];
        const L = Math.hypot(r.p[k] - ax, r.p[k + 1] - az);
        const n = Math.max(1, Math.round(L / 2));
        for (let m = 1; m <= n; m++) {
          const x = ax + ((r.p[k] - ax) * m) / n, z = az + ((r.p[k + 1] - az) * m) / n;
          const fall = Math.hypot(H(x + 10, z) - H(x - 10, z), H(x, z + 10) - H(x, z - 10)) / 20;
          if (!(fall === fall)) continue;
          len += L / n;
          if (fall > 0.15) hill += L / n;
        }
      }
      if (len < 30) continue;
      expect(hill / len, `side road on a hillside from (${r.p[0].toFixed(0)}, ${r.p[1].toFixed(0)})`).toBeLessThan(0.45);
    }
  });

  it('nothing towns, farms or car parks put up stands on a side road or in a mouth', () => {
    // Pavements, lamps, bins, parked cars, hedges, yards and name boards, built as in a ride, on
    // the field World builds (town mask and land cover: they move where houses and yards go).
    const { route, dem } = world(id);
    const towns = planTowns(route);
    const town = townMask(route, towns);
    const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery: route.def.scenery, town, dem: route.terrain ?? dem, cover: route.cover, places: route.def.track?.places, ...workInput(route) });
    const plan = planSideRoads(route, field);
    const props = new Props();
    keepPropsOff(props, field);
    const site = new Site(route, field, props, styleFor(route));
    occupySideRoads(site, plan);
    const junctions = plan.junctions.map((j) => ({ idx: j.idx, side: j.side, length: 0, half: j.half }));
    buildSettlements(site, towns, junctions);
    buildFarms(site, towns, junctions);
    placeMotorhomes(site, route.climbs);
    buildMappedPlaces(route, field, site);
    const group = props.batch.build();
    group.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    const bad: string[] = [];
    group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const pos = o.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        const side = field.sideRoadAt(v.x, v.z);
        // On the asphalt, standing 0.25 to 2.5 m above it (not a road passing under a bridge).
        if (!side || side.d > side.half - 1.4 || v.y < side.y + 0.25 || v.y > side.y + 2.5) continue;
        if (bad.length < 5 && !bad.some((b) => b.startsWith(`(${v.x.toFixed(0)}, `))) bad.push(`(${v.x.toFixed(0)}, ${v.z.toFixed(0)})`);
      }
    });
    expect(bad, 'town geometry on a side road').toEqual([]);
  });

  it('roundabouts, islands and signs keep off the ridden road', () => {
    const { route, field } = world(id);
    const plan = planSideRoads(route, field);
    const meshes = buildSideRoads(route, field, plan);
    // Kerbs, setts, island grass and paving (sideRoads.ts / roundabouts.ts colours).
    const island = [0xc9c5bb, 0x9a8a78, 0x6f8a45, 0xb3aea4].map((c) => new THREE.Color(c));
    let isle = Infinity;
    let sign = Infinity;
    let signs = 0;
    meshes.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const isSign = m.parent?.name === 'junction-signs';
      const pos = m.geometry.getAttribute('position');
      const col = m.geometry.getAttribute('color');
      for (let i = 0; i < pos.count; i++) {
        if (!isSign && !island.some((c) => Math.abs(col.getX(i) - c.r) < 1e-4 && Math.abs(col.getY(i) - c.g) < 1e-4)) continue;
        const n = field.nearestRoad(pos.getX(i) + m.position.x, pos.getZ(i) + m.position.z);
        if (!n || route.work?.[n.i]) continue;
        if (isSign) {
          signs++;
          sign = Math.min(sign, n.d);
        } else isle = Math.min(isle, n.d);
      }
    });
    // Islands stop at the ridden road's asphalt edge; signs stand clear of it.
    expect(isle, 'nearest island or kerb vertex to the ridden road').toBeGreaterThan(ROAD_HALF_WIDTH - 0.05);
    if (plan.junctions.length) expect(signs, 'sign vertices').toBeGreaterThan(0);
    expect(sign, 'nearest sign vertex to the ridden road').toBeGreaterThan(ROAD_HALF_WIDTH + 0.3);
    for (const ring of plan.rings) {
      // Where the ridden road rides a roundabout: no centre line, and an island clear of it or a painted dome.
      for (const [a, b] of ring.spans) for (let i = a; i <= b; i++) expect(plan.marks[i] & 1).toBe(1);
      if (ring.island) expect(ring.dRoute - ring.island).toBeGreaterThan(ROAD_HALF_WIDTH + 0.5);
    }
  });
});
