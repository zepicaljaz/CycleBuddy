import { ROAD_HALF, ROUTE_DS } from '../routes/route';
import type { RoadSpan } from '../routes/types';

/** The ground lies this much under the road's height, and this much under a bridge's deck. */
const UNDER = 0.12, UNDER_DECK = 0.9;
/** Over this many metres from the open end (where the two legs are joined by a straight line) it takes over from the hillside. */
const OPEN_END = 12;
/** Metres past the middle of the road on the outside of the bend over which it gives way, under the asphalt. */
const OUTSIDE = 2;

interface Field { x: Float64Array; z: Float64Array; y: Float64Array; minX: number; maxX: number; minZ: number; maxZ: number }

/**
 * The patch inside a hairpin (`SceneryDef.fixes.infields`) as one smooth surface between its two
 * legs: at each leg it has that leg's height, in between a mean weighted by how near each is. A
 * bridge in the bend digs its gully on the outside only (the car park at 12.78 km on the Furka:
 * the gully had cut round the asphalt and left holes and spikes of ground).
 */
export class Infields {
  private readonly fields: Field[];

  constructor(spans: readonly RoadSpan[], rx: ArrayLike<number>, rz: ArrayLike<number>, ry: ArrayLike<number>) {
    this.fields = spans.map((q) => {
      const x: number[] = [], z: number[] = [], y: number[] = [];
      for (let i = Math.round(q.from / ROUTE_DS); i <= Math.round(q.to / ROUTE_DS); i++) { x.push(rx[i]); z.push(rz[i]); y.push(ry[i]); }
      return {
        x: Float64Array.from(x), z: Float64Array.from(z), y: Float64Array.from(y),
        minX: Math.min(...x) - OUTSIDE, maxX: Math.max(...x) + OUTSIDE, minZ: Math.min(...z) - OUTSIDE, maxZ: Math.max(...z) + OUTSIDE,
      };
    });
  }

  /** The ground at (x, z), where it was `h`. */
  at(x: number, z: number, h: number): number {
    for (const f of this.fields) {
      if (x < f.minX || x > f.maxX || z < f.minZ || z > f.maxZ) continue;
      const n = f.x.length;
      let inside = false, d = Infinity, sum = 0, weight = 0;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        if (f.z[i] > z !== f.z[j] > z && x < ((f.x[j] - f.x[i]) * (z - f.z[i])) / (f.z[j] - f.z[i]) + f.x[i]) inside = !inside;
        const e = Math.hypot(f.x[i] - x, f.z[i] - z);
        d = Math.min(d, e);
        const w = 1 / Math.max(0.5, e - ROAD_HALF) ** 3;
        sum += w * f.y[i];
        weight += w;
      }
      if (!inside && d > OUTSIDE) continue;
      // Distance from the line that closes the bend.
      const ax = f.x[n - 1] - f.x[0], az = f.z[n - 1] - f.z[0];
      const open = Math.abs((x - f.x[0]) * az - (z - f.z[0]) * ax) / (Math.hypot(ax, az) || 1);
      const t = Math.min(1, open / OPEN_END) * (inside ? 1 : 1 - d / OUTSIDE);
      const deck = Math.min(1, Math.max(0, (d - ROAD_HALF) / 1.2));
      return h + (sum / weight - UNDER_DECK + (UNDER_DECK - UNDER) * deck - h) * t;
    }
    return h;
  }

  /** Whether (x, z) lies inside one of the bends. */
  has(x: number, z: number): boolean {
    return this.fields.some((f) => {
      let inside = false;
      for (let i = 0, j = f.x.length - 1; i < f.x.length; j = i++) {
        if (f.z[i] > z !== f.z[j] > z && x < ((f.x[j] - f.x[i]) * (z - f.z[i])) / (f.z[j] - f.z[i]) + f.x[i]) inside = !inside;
      }
      return inside;
    });
  }
}
