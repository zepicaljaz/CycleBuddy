import { ROAD_HALF, ROUTE_DS } from '../routes/route';
import type { SurveySpan } from '../routes/types';
import { smoothstep } from '../util/math';

/**
 * Stretches where the ground beside the road lies as the survey has it (SceneryDef.fixes.survey).
 *
 * Beside hairpins the height field starts from the mean height of every leg nearby, which is metres
 * under the upper leg and metres over the lower one: a ditch along the uphill side, a mound along
 * the downhill side. Here the real height grid is laid along the road instead: each leg of the road
 * shifts the grid by the difference between its own height and the grid's under it, every leg by its
 * nearness, so the ground leaves the verge as the real slope does and stays smooth between two legs.
 * It raises as well as lowers. (`fixes.flat` only lowers, to one set slope.)
 */

/** Road samples this near a point shape the ground there. */
const LOOK = 88;
const CELL = 24;
/** Out to `reach` the survey holds; over this many metres more the usual ground takes over. */
export const SURVEY_REACH = 60;
const FADE = 26;
/** ...and over this many at both ends of a stretch. */
const END = 22;
/** Metres from the asphalt where the slope starts, and where it is the survey's in full. */
const VERGE = 1.4;
const FULL = 6;
/** A `bank` stands this far out from the asphalt, behind its wall. */
const BANK_FROM = 1.6;
const BANK_FULL = 4;

interface Road {
  x: Float32Array;
  z: Float32Array;
  y: Float32Array;
  /** Survey minus road at each sample; NaN on a bridge. */
  offset: Float32Array;
  /** On a way down that rides the way up: the earlier sample, else -1. */
  retraced: Float32Array | null;
}

/** Floats per sample: per side its share, reach, start, bank and pitch. */
const STRIDE = 10;

const key = (ix: number, iz: number) => (ix + 32768) * 65536 + (iz + 32768);

export class SurveyGround {
  private readonly cells = new Map<number, number[]>();
  private readonly boxes: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];

  /** Per sample and side (left, right): how much of it is a stretch, and its reach, start, bank and pitch. */
  private readonly at4: Float32Array;

  constructor(spans: readonly SurveySpan[], private readonly road: Road) {
    const n = road.x.length;
    for (const q of spans) {
      const box = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
      const out = (q.reach ?? SURVEY_REACH) + FADE;
      for (let i = Math.max(0, Math.floor((q.from - END) / ROUTE_DS)); i <= Math.min(n - 1, Math.ceil((q.to + END) / ROUTE_DS)); i++) {
        box.minX = Math.min(box.minX, road.x[i] - out);
        box.maxX = Math.max(box.maxX, road.x[i] + out);
        box.minZ = Math.min(box.minZ, road.z[i] - out);
        box.maxZ = Math.max(box.maxZ, road.z[i] + out);
      }
      this.boxes.push(box);
    }
    this.at4 = new Float32Array(n * STRIDE);
    for (const q of spans) {
      for (let i = Math.max(0, Math.floor((q.from - END) / ROUTE_DS)); i <= Math.min(n - 1, Math.ceil((q.to + END) / ROUTE_DS)); i++) {
        const s = i * ROUTE_DS;
        const v = smoothstep(q.from - END, q.from, s) * (1 - smoothstep(q.to, q.to + END, s));
        const o = i * STRIDE + (q.side > 0 ? 5 : 0);
        if (v > this.at4[o]) this.at4.set([v, q.reach ?? SURVEY_REACH, q.start ?? 0, q.bank ?? 0, q.pitch ?? 0], o);
      }
    }
    // Only the road near a stretch, and each piece of it once (not again on the way down).
    for (let i = 0; i < n; i++) {
      if (road.retraced && road.retraced[i] >= 0) continue;
      const x = road.x[i], z = road.z[i];
      if (!this.boxes.some((b) => x > b.minX - LOOK && x < b.maxX + LOOK && z > b.minZ - LOOK && z < b.maxZ + LOOK)) continue;
      const k = key(Math.floor(x / CELL), Math.floor(z / CELL));
      const list = this.cells.get(k);
      if (list) list.push(i);
      else this.cells.set(k, [i]);
    }
  }

  /** The ground at (x, z), `h` without this, `real` the survey's height there. */
  at(x: number, z: number, h: number, real: number): number {
    let inside = false;
    for (const b of this.boxes) if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ) inside = true;
    if (!inside) return h;
    const { x: rx, z: rz, y: ry, offset } = this.road;
    const n = rx.length;
    let sum = 0, on = 0, elev = 0, off = 0, offSum = 0, near = Infinity, reach = 0, full = 0, bank = 0, pitch = 0;
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), r = Math.ceil(LOOK / CELL);
    for (let iz = cz - r; iz <= cz + r; iz++) {
      for (let ix = cx - r; ix <= cx + r; ix++) {
        const list = this.cells.get(key(ix, iz));
        if (!list) continue;
        for (let q = 0; q < list.length; q++) {
          const i = list[q];
          const dx = x - rx[i], dz = z - rz[i];
          const d2 = dx * dx + dz * dz;
          if (d2 >= LOOK * LOOK) continue;
          const d = Math.sqrt(d2);
          if (d < near) near = d;
          // Steep, so the leg a point lies by decides, and smooth between two of them.
          const w = ((1 - d / LOOK) ** 2) / (d2 + 2) ** 2;
          sum += w;
          elev += ry[i] * w;
          if (offset[i] === offset[i]) {
            off += offset[i] * w;
            offSum += w;
          }
          const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
          const o = i * STRIDE + (dx * -(rz[b] - rz[a]) + dz * (rx[b] - rx[a]) < 0 ? 0 : 5);
          const v = this.at4[o] * w;
          reach += this.at4[o + 1] * v;
          full += this.at4[o + 2] * v;
          bank += this.at4[o + 3] * v;
          pitch += this.at4[o + 4] * v;
          on += v;
        }
      }
    }
    if (on <= 0 || offSum <= 0 || near <= ROAD_HALF + VERGE) return h;
    reach /= on;
    const from = ROAD_HALF + VERGE + full / on;
    const keep = Math.min(1, on / sum) * (1 - smoothstep(reach, reach + FADE, near));
    if (keep <= 0) return h;
    const shelf = elev / sum - 0.3;
    const rise = real - off / offSum - shelf;
    let ground = shelf + rise * smoothstep(from, from + FULL, near);
    // With a `pitch` the bank leaves the verge no steeper than that until it meets the slope: over
    // FULL metres a 40 degree hillside was caught up with in a 60 degree band of bare grey.
    if (pitch > 0) {
      const most = (pitch / on) * (near - from);
      ground = shelf + Math.max(-most, Math.min(most, rise));
    }
    // Behind a set wall the ground is at least level with its top.
    if (bank > 0) {
      const held = shelf + (bank / on) * smoothstep(ROAD_HALF + BANK_FROM, ROAD_HALF + BANK_FULL, near) * (1 - smoothstep(24, 40, near));
      if (held > ground) ground = held;
    }
    return h + (ground - h) * keep;
  }
}
