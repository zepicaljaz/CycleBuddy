import * as THREE from 'three';
import type { Soup } from './isosurface';

/*
 * The cloth of a team kit: one texture atlas with six panels (jersey front and back, two
 * sleeves, two short legs). The designs (src/career/kitArt.ts) draw into it, and any mesh that
 * knows "how far round, how far down" can wear it: the riders (riderCloth.ts) and the hanging
 * jersey of the preview. Panels are measured in centimetres of cloth.
 *
 * Front and back: x = 0 on the zip or the spine, seams near ±26; v = 0 at the neck, 62 at the hem.
 * Sleeves: s = 0 on the outer side, + to the front; v = 4 at the shoulder joint, 29.5 at the hem.
 * Legs: s = 0 on the outer side, + to the front, ±27 on the inside; v = 2 at the waist, 43 at the hem.
 */

export interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Half the panel's width and its full length, cm. */
  half: number;
  long: number;
  /** Panels are stored as seen from outside; on the viewer's right side the front is on the left. */
  flip?: boolean;
}

export const ATLAS = {
  w: 2048,
  h: 2304,
  front: { x: 0, y: 0, w: 1024, h: 1024, half: 29, long: 68 },
  back: { x: 1024, y: 0, w: 1024, h: 1024, half: 29, long: 68 },
  legL: { x: 0, y: 1024, w: 1024, h: 768, half: 29, long: 46 },
  legR: { x: 1024, y: 1024, w: 1024, h: 768, half: 29, long: 46, flip: true },
  sleeveL: { x: 0, y: 1792, w: 1024, h: 512, half: 27, long: 32 },
  sleeveR: { x: 1024, y: 1792, w: 1024, h: 512, half: 27, long: 32, flip: true },
} satisfies Record<string, number | Region>;

export const BODY = { top: 62, collar: 67, collarH: 3.5 };
export const LEG = { top: 2 };
export const SLEEVE = { lead: 4, end: 29.5 };

export const table = (ts: number[], vs: number[], t: number): number => {
  if (t <= ts[0]) return vs[0];
  for (let i = 1; i < ts.length; i++) {
    if (t <= ts[i]) {
      const f = (t - ts[i - 1]) / (ts[i] - ts[i - 1]);
      return vs[i - 1] + (vs[i] - vs[i - 1]) * (0.4 * f + 0.6 * f * f * (3 - 2 * f));
    }
  }
  return vs[vs.length - 1];
};

// The body the cloth is cut for: half width and half depth by height above the hem.
const TY = [-4, 0, 12, 26, 38, 46, 51, 54.5, 57, 59, 62];
const TW = [18.8, 18.3, 17.2, 17.4, 18.3, 18.4, 17.2, 14.6, 11.2, 8.6, 7.4];
const TD = [11.4, 11.2, 10.6, 11.4, 12.2, 11.6, 10.2, 9, 8.1, 7.5, 7.2];
export const torsoW = (y: number): number => table(TY, TW, y);
export const torsoD = (y: number): number => table(TY, TD, y);

/** Quarter of an ellipse's perimeter. */
export const quarter = (a: number, b: number): number => (Math.PI / 4) * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));

/** Signed length along an ellipse from its front end to the point's angle. */
export function arc(x: number, z: number, a: number, b: number): number {
  const end = Math.atan2(Math.abs(x) / a, z / b);
  let s = 0;
  const n = 12;
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) * end) / n;
    s += Math.hypot(a * Math.cos(t), b * Math.sin(t)) * (end / n);
  }
  return Math.sign(x) * s;
}

/** Cloth distance from the centre line to the side seam at this v. */
export const seamAt = (v: number): number => quarter(torsoW(BODY.top - v), torsoD(BODY.top - v));

function uv(region: Region, u: number, v: number, out: number[]): void {
  const side = region.flip ? -u : u;
  const cu = Math.max(0.006, Math.min(0.994, (side + region.half) / (region.half * 2)));
  // The margin keeps the next panel's colours out of the edge at small sizes.
  const cv = Math.max(0.014, Math.min(0.988, v / region.long));
  out.push((region.x + cu * region.w) / ATLAS.w, (region.y + cv * region.h) / ATLAS.h);
}

export type Cloth = (x: number, y: number, z: number) => [number, number];

/** One panel of cloth: drops into the shared buffers with its texture coordinates. */
export class Garment {
  private pos: number[] = [];
  private nor: number[] = [];
  private tex: number[] = [];

  add(s: Soup, region: Region, cloth: Cloth, wrap = 0): void {
    for (let t = 0; t < s.pos.length; t += 9) {
      const c = [0, 1, 2].map((k) => cloth(s.pos[t + k * 3], s.pos[t + k * 3 + 1], s.pos[t + k * 3 + 2]));
      // A triangle across the inner seam: bring its corners to the same end of the panel.
      if (wrap && Math.max(c[0][0], c[1][0], c[2][0]) - Math.min(c[0][0], c[1][0], c[2][0]) > wrap) {
        const front = c.filter((p) => p[0] > 0).length >= 2;
        for (const p of c) if (front !== p[0] > 0) p[0] = (front ? 1 : -1) * region.half;
      }
      for (let k = 0; k < 3; k++) {
        this.pos.push(s.pos[t + k * 3], s.pos[t + k * 3 + 1], s.pos[t + k * 3 + 2]);
        this.nor.push(s.nor[t + k * 3], s.nor[t + k * 3 + 1], s.nor[t + k * 3 + 2]);
        uv(region, c[k][0], c[k][1], this.tex);
      }
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.tex, 2));
    return g;
  }
}
