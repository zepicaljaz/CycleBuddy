import type { KitPens, Pen } from '../career/kitPen';
import { mulberry32 } from '../util/math';

/*
 * Tools for the player's drawn jerseys (playerKitArt.ts, playerKitArtMore.ts, playerKitArtCraft.ts,
 * playerKitArtClub.ts), on top of the cloth pens in career/kitPen.ts: patterns that run round the
 * body without a break at the side seams, areas and level lines of a field, and scattered pieces
 * that never overlap.
 * Inside `pen.mark(0, 0, ...)` u and v are the panel's own cm; `design` turns u into front-view x.
 */

export type Ctx = CanvasRenderingContext2D;
export type Pt = [number, number];

/** A drawn jersey: its id in playerKits.ts, and the drawing. */
export interface PlayerKitArt {
  id: string;
  draw(k: KitPens): void;
}

/** +1 where the panel's u runs like the front view's x, -1 where it is mirrored. */
export const design = (pen: Pen): number => (pen.panel === 'back' || pen.region.flip ? -1 : 1);

/** Draws in the panel's own cm, mirrored where needed so that x is always the front view's. */
export function whole(pen: Pen, draw: (c: Ctx) => void): void {
  pen.mark(0, 0, (c) => {
    c.scale(design(pen), 1);
    draw(c);
  });
}

/** A value for every point in space, so a pattern meets itself at the seams. */
export type Field = (x: number, y: number, z: number) => number;

/** Smooth noise, about -1 to 1. */
export function noise(seed: number): Field {
  const at = (i: number, j: number, k: number) => {
    let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177) ^ Math.imul(seed, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    return (((h ^ (h >>> 16)) >>> 0) / 4294967295) * 2 - 1;
  };
  const ease = (t: number) => t * t * (3 - 2 * t);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return (x, y, z) => {
    const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
    const [a, b, c] = [ease(x - i), ease(y - j), ease(z - k)];
    const row = (dj: number, dk: number) => mix(at(i, j + dj, k + dk), at(i + 1, j + dj, k + dk), a);
    return mix(mix(row(0, 0), row(1, 0), b), mix(row(0, 1), row(1, 1), b), c);
  };
}

/** Half the way round the body, cm: front centre to back centre. */
const HALF_ROUND = 48;
/** How far round the body a point is, cm: 0 on the zip, ±48 on the spine, + on the front view's right. */
export function round(pen: Pen, x: number): number {
  return pen.panel === 'back' ? Math.sign(x || 1) * HALF_ROUND - x : x;
}

/** A field as this panel sees it: the body is a tube, each sleeve and leg a thinner one beside it. */
export function onCloth(pen: Pen, f: Field): (x: number, v: number) => number {
  const { panel } = pen;
  if (panel === 'front' || panel === 'back') {
    const r = HALF_ROUND / Math.PI;
    return (x, v) => {
      const a = round(pen, x) / r;
      return f(Math.sin(a) * r, v, Math.cos(a) * r);
    };
  }
  const leg = panel.startsWith('leg');
  const r = leg ? 8.6 : 8;
  const to = (panel.endsWith('L') ? -1 : 1) * (leg ? 70 : 40);
  return (s, v) => f(to + Math.cos(s / r) * r, v + (leg ? 80 : 0), Math.sin(s / r) * r);
}

/** A field sampled over one panel: filled areas and level lines with smooth edges. */
export class Relief {
  private readonly nx: number;
  private readonly ny: number;
  private readonly h: Float32Array;

  constructor(
    private readonly pen: Pen,
    f: (x: number, v: number) => number,
    private readonly step = 0.5,
  ) {
    this.nx = Math.ceil(60 / step);
    this.ny = Math.ceil((pen.region.long + 2) / step);
    this.h = new Float32Array((this.nx + 1) * (this.ny + 1));
    for (let j = 0; j <= this.ny; j++) for (let i = 0; i <= this.nx; i++) this.h[j * (this.nx + 1) + i] = f(-30 + i * step, -1 + j * step);
  }

  /** Walks the cells; `visit` gets the four corners, round the cell, as [x, v, height over the level]. */
  private cells(level: number, visit: (corners: [number, number, number][]) => void): void {
    const { nx, ny, h, step } = this;
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const at = (di: number, dj: number): [number, number, number] => [-30 + (i + di) * step, -1 + (j + dj) * step, h[(j + dj) * (nx + 1) + i + di] - level];
        visit([at(0, 0), at(1, 0), at(1, 1), at(0, 1)]);
      }
    }
  }

  private static cross(a: [number, number, number], b: [number, number, number]): Pt {
    const t = a[2] / (a[2] - b[2]);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  /** Paints where the field is above the level. */
  fill(level: number, color: string): this {
    whole(this.pen, (c) => {
      c.beginPath();
      // Cells that lie wholly inside are painted as one strip per row.
      let strip: { x0: number; x1: number; v0: number; v1: number } | null = null;
      const flush = () => {
        if (strip) c.rect(strip.x0, strip.v0, strip.x1 - strip.x0, strip.v1 - strip.v0);
        strip = null;
      };
      this.cells(level, (p) => {
        if (p.every((q) => q[2] > 0)) {
          if (strip && strip.v0 === p[0][1]) strip.x1 = p[1][0];
          else {
            flush();
            strip = { x0: p[0][0], x1: p[1][0], v0: p[0][1], v1: p[2][1] };
          }
          return;
        }
        flush();
        const out: Pt[] = [];
        for (let k = 0; k < 4; k++) {
          const [a, b] = [p[k], p[(k + 1) % 4]];
          if (a[2] > 0) out.push([a[0], a[1]]);
          if (a[2] > 0 !== b[2] > 0) out.push(Relief.cross(a, b));
        }
        if (out.length < 3) return;
        out.forEach(([x, v], n) => (n ? c.lineTo(x, v) : c.moveTo(x, v)));
        c.closePath();
      });
      flush();
      c.fillStyle = c.strokeStyle = color;
      // Closes the hairlines between the cells.
      c.lineWidth = 0.06;
      c.fill();
      c.stroke();
    });
    return this;
  }

  /** Draws the level line. */
  line(level: number, color: string, width: number): this {
    whole(this.pen, (c) => {
      c.beginPath();
      this.cells(level, (p) => {
        const out: Pt[] = [];
        for (let k = 0; k < 4; k++) if (p[k][2] > 0 !== p[(k + 1) % 4][2] > 0) out.push(Relief.cross(p[k], p[(k + 1) % 4]));
        for (let k = 0; k + 1 < out.length; k += 2) {
          c.moveTo(...out[k]);
          c.lineTo(...out[k + 1]);
        }
      });
      c.strokeStyle = color;
      c.lineWidth = width;
      c.lineCap = 'round';
      c.stroke();
    });
    return this;
  }
}

/** Throws pieces on a panel so that none touch. `size` gives a piece's radius at a place, or 0 for none there. */
export function scatter(
  pen: Pen, seed: number, tries: number,
  size: (x: number, v: number, r: number) => number,
  draw: (c: Ctx, radius: number, rng: () => number, x: number, v: number) => void,
  gap = 1.15,
): void {
  const rng = mulberry32(seed);
  const placed: [number, number, number][] = [];
  whole(pen, (c) => {
    for (let n = 0; n < tries; n++) {
      const x = (rng() * 2 - 1) * pen.region.half;
      const v = rng() * pen.region.long;
      const r = size(x, v, rng());
      if (r <= 0 || placed.some(([a, b, q]) => Math.hypot(a - x, b - v) < (q + r) * gap)) continue;
      placed.push([x, v, r]);
      c.save();
      c.translate(x, v);
      draw(c, r, rng, x, v);
      c.restore();
    }
  });
}

/** Paints everything below a line across the panel. */
export function below(pen: Pen, color: string, edge: (x: number) => number): void {
  whole(pen, (c) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(-32, 72);
    for (let x = -32; x <= 32; x += 0.4) c.lineTo(x, edge(x));
    c.lineTo(32, 72);
    c.closePath();
    c.fill();
  });
}

/** True inside a box round (x, v): keeps scattered pieces off the lettering. */
export const inBox = (x: number, v: number, cx: number, cv: number, w: number, h: number): boolean => Math.abs(x - cx) < w / 2 && Math.abs(v - cv) < h / 2;

/** An irregular stone or shard with a few corners. */
export function shard(c: Ctx, color: string, radius: number, rng: () => number, corners = 3 + Math.floor(rng() * 4), long = 1): void {
  const turn = rng() * Math.PI * 2;
  c.save();
  c.rotate(rng() * Math.PI);
  c.scale(long, 1);
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < corners; i++) {
    const a = turn + ((i + (rng() - 0.5) * 0.55) / corners) * Math.PI * 2;
    const q = radius * (0.78 + rng() * 0.22);
    c.lineTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  c.closePath();
  c.fill();
  c.restore();
}

/** Paints everything above a line across the panel. */
export function above(pen: Pen, color: string, edge: (x: number) => number): void {
  whole(pen, (c) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(-32, -4);
    for (let x = -32; x <= 32; x += 0.1) c.lineTo(x, edge(x));
    c.lineTo(32, -4);
    c.closePath();
    c.fill();
  });
}

/** Where a spot of the front or back sits in space, for a `Field`. */
export function spot(x: number, v: number, back = false): [number, number, number] {
  const r = HALF_ROUND / Math.PI;
  const a = (back ? HALF_ROUND - x : x) / r;
  return [Math.sin(a) * r, v, Math.cos(a) * r];
}

/** Front-view x on this panel of a place `s` cm round the body (see `round`). */
export const fromRound = (pen: Pen, s: number): number => (pen.panel === 'back' ? HALF_ROUND - ((s + HALF_ROUND * 2) % (HALF_ROUND * 2)) : s);
