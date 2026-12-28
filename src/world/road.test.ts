import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ROUTES } from '../routes/definitions';
import { ensureAllTracks, hasRealRoad, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMBS } from '../routes/real/data';
import { excerptRoute, getRoute, Route, ROUTE_DS } from '../routes/route';
import { isBigClimb, paintAt, placeRoadPaint, planRoadPaint } from './climbs';
import { buildRoad, ON_ROAD_DEPTH, ROAD_DEPTH, roadPatch, roadPoint, shoulderReach } from './road';
import { ROAD_HALF_WIDTH } from './terrainField';

// Real-road tracks load on demand in the game (routes/real/build.ts); these tests build them synchronously.
await ensureAllTracks();

const roads = REAL_CLIMBS.filter((c) => hasRealRoad(c.id)).map((c) => ({ id: c.id, route: getRoute(realClimbRoute(c)) }));

/** Lanes to test: away from the strip edges, where a point is on two triangles at once. */
const LANES = [-3.1, -1.8, -0.6, 0.6, 1.8, 3.1];

const PAINT = {
  asphalt: 0x6a6866, asphaltAlt: 0x666462, line: 0xe9e6dc,
  // The concrete track up Bola del Mundo.
  concrete: 0xbda58e, concreteAlt: 0xb69e87,
  // Concrete ramps and cattle grids are road too (Los Machucos).
  laneConcrete: 0x9f9a8e, laneConcreteAlt: 0x98938a, groove: 0x76726a, gridBar: 0x8b8d8f, gridPit: 0x2b2a28,
};

interface Layer {
  y: number;
  paint: keyof typeof PAINT;
}

/** The drawn asphalt and lines (not gravel or earth), looked up from above. */
function surface(route: Route): (x: number, z: number, y: number) => Layer[] {
  const kinds = (Object.keys(PAINT) as (keyof typeof PAINT)[]).map((name) => ({ name, c: new THREE.Color(PAINT[name]) }));
  const cells = new Map<string, { p: number[]; paint: keyof typeof PAINT }[]>();
  for (const mesh of buildRoad(route).children as THREE.Mesh[]) {
    const pos = mesh.geometry.getAttribute('position');
    const col = mesh.geometry.getAttribute('color');
    for (let v = 0; v < pos.count; v += 3) {
      const r = col.getX(v), g = col.getY(v), b = col.getZ(v);
      let kind = kinds.find((k) => Math.abs(r - k.c.r) + Math.abs(g - k.c.g) + Math.abs(b - k.c.b) < 1e-4);
      // In a tunnel the same paint is darker (road.ts tunnelShade): the nearest one, scaled.
      if (!kind) {
        let best = 2e-4;
        for (const k of kinds) {
          const scale = (r * k.c.r + g * k.c.g + b * k.c.b) / (k.c.r * k.c.r + k.c.g * k.c.g + k.c.b * k.c.b);
          if (scale < 0.3 || scale > 1) continue;
          const err = Math.abs(r - k.c.r * scale) + Math.abs(g - k.c.g * scale) + Math.abs(b - k.c.b * scale);
          if (err < best) {
            best = err;
            kind = k;
          }
        }
      }
      if (!kind) continue;
      const p: number[] = [];
      for (let k = v; k < v + 3; k++) p.push(pos.getX(k) + mesh.position.x, pos.getY(k), pos.getZ(k) + mesh.position.z);
      // The dashed line lies 1 cm over the asphalt: it is paint on the road, not a second road.
      const dash = kind.name === 'line' && Math.hypot(p[0] - p[3], p[2] - p[5]) < 0.2 && nearCentre(route, p);
      if (dash) continue;
      const tri = { p, paint: kind.name };
      for (let a = Math.floor(Math.min(p[0], p[3], p[6]) / 8); a <= Math.floor(Math.max(p[0], p[3], p[6]) / 8); a++) {
        for (let b = Math.floor(Math.min(p[2], p[5], p[8]) / 8); b <= Math.floor(Math.max(p[2], p[5], p[8]) / 8); b++) {
          const key = `${a},${b}`;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key)!.push(tri);
        }
      }
    }
  }
  return (x, z, y) => {
    const out: Layer[] = [];
    for (const { p, paint } of cells.get(`${Math.floor(x / 8)},${Math.floor(z / 8)}`) ?? []) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = p;
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
      const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      const w = 1 - u - v;
      if (u < 1e-5 || v < 1e-5 || w < 1e-5) continue;
      const h = u * ay + v * by + w * cy;
      if (Math.abs(h - y) < 1) out.push({ y: h, paint });
    }
    return out;
  };
}

/** Whether a line triangle belongs to the centre dash: its first corner is by the centre line. */
function nearCentre(route: Route, p: number[]): boolean {
  for (let i = 0; i < route.count; i++) {
    if (Math.abs(route.x[i] - p[0]) < 0.1 && Math.abs(route.z[i] - p[2]) < 0.1) return true;
  }
  return false;
}

/** Share of road points covered by no layer and by more than one, between two distances. */
function coverage(route: Route, layers: ReturnType<typeof surface>, from: number, to: number) {
  let n = 0;
  let none = 0;
  let twice = 0;
  // An odd step, so no point falls on a seam between two segments.
  for (let s = from + 0.137; s < to; s += 3.0973) {
    // On a bike path the lanes lie closer together, like its asphalt.
    const k = route.halfWidth(Math.floor(route.wrap(s) / ROUTE_DS)) / ROAD_HALF_WIDTH;
    for (const lat of LANES) {
      const p = route.place(s, lat * k);
      const found = layers(p.x, p.z, p.y).length;
      n++;
      if (!found) none++;
      if (found > 1) twice++;
    }
  }
  return { none: none / n, twice: twice / n };
}

describe('a road with narrow lanes', () => {
  it('is asphalt with a low brown side of one height, then the hillside: no gravel strip', () => {
    const { route } = roads.find((r) => r.id === 'los-machucos-bustablado')!;
    const green = [0.1, 0.5, 0.1];
    const meshes = buildRoad(route, null, [], () => green).children as THREE.Mesh[];
    let brown = 0;
    let wide = 0;
    let uneven = 0;
    let banks = 0;
    for (const mesh of meshes) {
      const pos = mesh.geometry.getAttribute('position');
      const col = mesh.geometry.getAttribute('color');
      if (mesh.name === 'lane-bank') {
        banks += pos.count / 12;
        continue;
      }
      // Asphalt, lines and concrete are greys; the side's earth is redder than blue. Two triangles a quad.
      for (let v = 0; v < pos.count; v += 6) {
        if (col.getX(v) <= col.getZ(v) * 1.4) continue;
        brown++;
        // Its first edge runs outwards: a hand's breadth at most, half the side's height.
        if (Math.hypot(pos.getX(v) - pos.getX(v + 1), pos.getZ(v) - pos.getZ(v + 1)) > 0.12) wide++;
        if (Math.abs(Math.abs(pos.getY(v) - pos.getY(v + 1)) - 0.135) > 0.01) uneven++;
      }
    }
    expect(brown).toBeGreaterThan(8000);
    expect(banks).toBeGreaterThan(4000);
    expect(wide).toBe(0);
    expect(uneven).toBe(0);
  });
});

describe('a real road is drawn once', () => {
  it('has nine real roads to check', () => {
    expect(roads.length).toBeGreaterThanOrEqual(9);
  });

  for (const { id, route } of roads) {
    describe(id, () => {
      const climb = route.climbs[0];
      const layers = surface(route);

      it('has one layer of asphalt up the climb', () => {
        const { none, twice } = coverage(route, layers, climb.start + 40, climb.end - 40);
        expect(twice).toBeLessThan(0.005);
        expect(none).toBeLessThan(0.002);
      });

      it('has road under every metre of the lap, the way down and the turnarounds included', () => {
        expect(coverage(route, layers, 0, route.length).none).toBeLessThan(0.002);
      });

      it('rides down on the drawn road', () => {
        const on = route.retraceOf!;
        let retraced = 0;
        let off = 0;
        let near = Infinity;
        let far = 0;
        for (let i = 0; i < route.count; i++) {
          const j = (i + 1) % route.count;
          const step = Math.hypot(route.x[j] - route.x[i], route.z[j] - route.z[i]);
          near = Math.min(near, step);
          far = Math.max(far, step);
          if (on[i] < 0) continue;
          retraced++;
          const a = Math.floor(on[i]);
          const t = on[i] - a;
          expect(on[a], 'lies on road of its own').toBe(-1);
          off = Math.max(off, Math.abs(route.y[a] + (route.y[a + 1] - route.y[a]) * t - route.y[i]));
          off = Math.max(off, Math.hypot(route.x[a] + (route.x[a + 1] - route.x[a]) * t - route.x[i], route.z[a] + (route.z[a + 1] - route.z[a]) * t - route.z[i]));
        }
        // Everything but the two turnaround loops is ridden twice. Tre Cime turns on its real
        // one-way loop at the hut (`loopBack`): 331 m back plus the 198 m of road above where
        // it rejoins are ridden once, so half of those 529 m more is not retraced. Mangart's
        // one-way ring round the saddle: 994 m up to the top and 699 m back down, 1,692 m.
        // La Bonette's one-way ring round the Cime: 1,078 m up and 876 m back to the col, 1,954 m.
        // Hautacam's circuit of the summit platform: 306 m, and the 211 m of climb above where it
        // rejoins the D 100.
        const realLoop = id === 'tre-cime-misurina' ? 529 / 2 : id === 'mangart-log-pod-mangartom' ? 1692 / 2 : id === 'bonette-jausiers' ? 1954 / 2 : id === 'hautacam-ayros-arbouix' ? 517 / 2 : 0;
        expect(retraced * ROUTE_DS).toBeGreaterThan(route.length / 2 - 300 - realLoop);
        expect(off).toBeLessThan(0.002);
        expect(near).toBeGreaterThan(1.3);
        expect(far).toBeLessThan(2.5);
      });

      it('is one grey where a turnaround loop crosses itself', () => {
        let overlap = 0;
        let mixed = 0;
        for (let i = 0; i < route.count; i++) {
          if (route.retraceOf![i] >= 0) continue;
          for (const lat of LANES) {
            const p = route.place(i * ROUTE_DS + 0.7, lat);
            const found = layers(p.x, p.z, p.y);
            if (found.length < 2) continue;
            overlap++;
            if (new Set(found.map((f) => f.paint)).size > 1) mixed++;
          }
        }
        expect(overlap, 'the loops cross their own neck').toBeGreaterThan(0);
        expect(mixed / overlap).toBeLessThan(0.1);
      });

      it('keeps its gravel shoulders on the climb', () => {
        const { left, right } = shoulderReach(route);
        let n = 0;
        let bare = 0;
        for (let i = Math.ceil(climb.start / ROUTE_DS); i < climb.end / ROUTE_DS; i++) {
          n += 2;
          if (left[i] <= ROAD_HALF_WIDTH + 0.05) bare++;
          if (right[i] <= ROAD_HALF_WIDTH + 0.05) bare++;
        }
        expect(bare / n).toBeLessThan(0.03);
      });

      it('never folds over itself in a tight bend', () => {
        let down = 0;
        for (const mesh of buildRoad(route).children as THREE.Mesh[]) {
          const pos = mesh.geometry.getAttribute('position');
          const col = mesh.geometry.getAttribute('color');
          for (let v = 0; v < pos.count; v += 3) {
            // Asphalt and lines are the greys and whites; gravel and earth are browns, redder than blue.
            if (col.getX(v) > col.getZ(v) * 1.2) continue;
            const ux = pos.getX(v + 1) - pos.getX(v);
            const uz = pos.getZ(v + 1) - pos.getZ(v);
            const wx = pos.getX(v + 2) - pos.getX(v);
            const wz = pos.getZ(v + 2) - pos.getZ(v);
            // Twice the triangle's area seen from above, negative when it faces down.
            if (uz * wx - ux * wz < -0.02) down++;
          }
        }
        expect(down).toBe(0);
      });

      it('has every painted name lying on top of the asphalt', () => {
        let checked = 0;
        let wrong = 0;
        let hidden = 0;
        for (const big of route.climbs.filter(isBigClimb)) {
          for (const paint of placeRoadPaint(route, planRoadPaint(big.start + 30, big.end - 25, route.def.seed + Math.round(big.start), 'ride'))) {
            const at = paintAt(route, paint);
            const polygons = roadPatch(route, at.s - paint.length / 2, at.s + paint.length / 2, at.lat - paint.width / 2, at.lat + paint.width / 2, 0.045);
            let area = 0;
            let buried = 0;
            for (const poly of polygons) {
              for (let k = 1; k + 1 < poly.length; k++) {
                const [a, b, c] = [poly[0], poly[k], poly[k + 1]];
                const flat = ((b.s - a.s) * (c.lat - a.lat) - (b.lat - a.lat) * (c.s - a.s)) / 2;
                area -= flat;
                if (Math.abs(flat) < 1e-3) continue;
                // Front face up.
                expect((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z)).toBeGreaterThan(0);
                const x = (a.x + b.x + c.x) / 3;
                const z = (a.z + b.z + c.z) / 3;
                const y = (a.y + b.y + c.y) / 3;
                const under = layers(x, z, y);
                if (!under.length) continue;
                checked++;
                const gap = y - Math.max(...under.map((u) => u.y));
                if (gap < 0.03 || gap > 0.06) wrong++;
                // Road above the paint hides that much of the word.
                if (gap < 0) buried -= flat;
              }
            }
            // roadPatch leaves out a sliver under 1e-4 of a 4 m segment: up to 0.4 mm of the word at each end.
            expect(Math.abs(area - paint.length * paint.width), 'the whole word is painted').toBeLessThan(5e-4 + 2 * 4e-4 * paint.width);
            if (buried > area * 0.03) hidden++;
          }
        }
        expect(checked).toBeGreaterThan(200);
        expect(wrong / checked).toBeLessThan(0.002);
        expect(hidden, 'words partly under the asphalt').toBe(0);
      });
    });
  }
});

describe('names where they can be read', () => {
  for (const { id, route } of roads) {
    it(`${id}: no word is squashed in a tight bend, and hardly any is left out`, () => {
      for (const kind of ['ride', 'race'] as const) {
        let planned = 0;
        let placed = 0;
        let tightest = 1;
        for (const climb of route.climbs.filter(isBigClimb)) {
          const plan = planRoadPaint(climb.start + 30, climb.end - 25, route.def.seed + Math.round(climb.start), kind);
          const words = placeRoadPaint(route, plan);
          planned += plan.length;
          placed += words.length;
          words.forEach((paint, n) => {
            for (const other of words.slice(0, n)) expect(Math.abs(other.s - paint.s), 'two words on one spot').toBeGreaterThan((other.length + paint.length) / 2);
            const at = paintAt(route, paint);
            for (const poly of roadPatch(route, at.s - paint.length / 2, at.s + paint.length / 2, at.lat - paint.width / 2, at.lat + paint.width / 2, 0)) {
              let drawn = 0;
              let flat = 0;
              for (let k = 1; k + 1 < poly.length; k++) {
                const [a, b, c] = [poly[0], poly[k], poly[k + 1]];
                drawn += Math.abs((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z)) / 2;
                flat += Math.abs((b.s - a.s) * (c.lat - a.lat) - (b.lat - a.lat) * (c.s - a.s)) / 2;
              }
              // A sliver says nothing about how the letters look.
              // On a bike path or a narrower road every word is as narrow as the road: only the bend's own squeeze counts.
              const path = (route.halfWidth(Math.floor(route.wrap(at.s) / ROUTE_DS)) - (route.trim ? route.trimAt(at.s) : 0)) / ROAD_HALF_WIDTH;
              if (flat > 0.2) tightest = Math.min(tightest, drawn / flat / path);
            }
          });
        }
        expect(tightest, `${kind}: how far the most squashed part of a word is squeezed`).toBeGreaterThan(0.4);
        expect(placed / planned, `${kind}: words kept`).toBeGreaterThan(0.95);
      }
    });
  }
});

describe('other ways round a real road', () => {
  const { route } = roads.find((r) => r.id === 'vrsic-kranjska-gora')!;

  it('draws the road once when the lap is reversed', () => {
    const back = new Route({ ...route.def, id: 'vrsic-reversed-test', reversed: true });
    const { none, twice } = coverage(back, surface(back), 0, 6000);
    expect(none).toBeLessThan(0.002);
    expect(twice).toBeLessThan(0.02);
  });

  it('draws a piece cut from the way down alone', () => {
    const climb = route.climbs[0];
    const { route: piece } = excerptRoute(route, climb.end + 600, climb.end + 3600);
    expect(piece.retraceOf!.every((v) => v < 0)).toBe(true);
    expect(coverage(piece, surface(piece), 10, piece.length - 10).none).toBeLessThan(0.002);
  });

  it('paints across the start of the lap without a gap', () => {
    const polygons = roadPatch(route, -3, 5, -1, 1, 0.045);
    const area = polygons.reduce((sum, poly) => {
      for (let k = 1; k + 1 < poly.length; k++) {
        const [a, b, c] = [poly[0], poly[k], poly[k + 1]];
        sum -= ((b.s - a.s) * (c.lat - a.lat) - (b.lat - a.lat) * (c.s - a.s)) / 2;
      }
      return sum;
    }, 0);
    expect(area).toBeCloseTo(16, 3);
  });

  it('draws paint further toward the camera than the road it lies on', () => {
    expect(ON_ROAD_DEPTH.polygonOffsetFactor).toBeLessThan(ROAD_DEPTH.polygonOffsetFactor);
    expect(ON_ROAD_DEPTH.polygonOffsetUnits).toBeLessThanOrEqual(ROAD_DEPTH.polygonOffsetUnits);
  });

  it('leaves generated loops as they were', () => {
    const loop = new Route(ROUTES.find((r) => r.id === 'alpine')!);
    expect(loop.retraceOf).toBeNull();
  });
});

describe('a bike path', () => {
  const route = getRoute(realClimbRoute(REAL_CLIMBS.find((c) => c.id === 'loze-brides-les-bains')!));
  const out = (s: number, lat: number) => {
    const p = roadPoint(route, s, lat);
    const m = roadPoint(route, s, 0);
    return Math.hypot(p[0] - m[0], p[2] - m[2]);
  };

  it('draws the asphalt 4 m wide, and the full road below it', () => {
    for (const side of [-1, 1]) {
      expect(out(18000, side * ROAD_HALF_WIDTH)).toBeCloseTo(2, 1);
      expect(out(8000, side * ROAD_HALF_WIDTH)).toBeCloseTo(ROAD_HALF_WIDTH, 1);
    }
  });

  it('has the low brown side of a narrow lane, then the hillside: no gravel strip, no green panel', () => {
    const green = [0.1, 0.5, 0.1];
    let brown = 0;
    let wide = 0;
    let banks = 0;
    let panel = 0;
    // Well inside the path: its first 1 km piece still has the wide road's gravel.
    const from = route.narrowSpan!.from + 1000;
    for (const mesh of buildRoad(route, null, [], () => green).children as THREE.Mesh[]) {
      const pos = mesh.geometry.getAttribute('position');
      const col = mesh.geometry.getAttribute('color');
      if (mesh.name === 'lane-bank') {
        banks += pos.count / 12;
        continue;
      }
      const start = route.x.findIndex((x, i) => x === mesh.position.x && route.z[i] === mesh.position.z) * ROUTE_DS;
      for (let v = 0; v < pos.count; v += 3) if (col.getY(v) > col.getX(v) * 3) panel++;
      if (start < from || start > 22000) continue;
      for (let v = 0; v < pos.count; v += 6) {
        if (col.getX(v) <= col.getZ(v) * 1.4) continue;
        brown++;
        if (Math.hypot(pos.getX(v) - pos.getX(v + 1), pos.getZ(v) - pos.getZ(v + 1)) > 0.12) wide++;
      }
    }
    expect(panel).toBe(0);
    expect(banks).toBeGreaterThan(3000);
    expect(brown).toBeGreaterThan(4000);
    expect(wide).toBe(0);
  });

  it('draws its hairpins round: no two pieces of asphalt meet at a corner', () => {
    // The outer edge of the drawn road, every half metre through the path's bends.
    let sharpest = 0;
    for (let s = route.narrowSpan!.from + 60; s < 22000; s += 1) {
      const [a, b, c] = [s - 1, s, s + 1].map((q) => roadPoint(route, q, ROAD_HALF_WIDTH));
      const t = Math.atan2((b[0] - a[0]) * (c[2] - b[2]) - (b[2] - a[2]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[2] - a[2]) * (c[2] - b[2]));
      sharpest = Math.max(sharpest, Math.abs(t));
    }
    // In 4 m pieces the corners were 30-60 degrees.
    expect((sharpest * 180) / Math.PI).toBeLessThan(17);
  });
});
