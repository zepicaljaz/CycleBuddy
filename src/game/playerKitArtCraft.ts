import { circle, hem, mix, pockets, seat, thigh, zip } from '../career/kitArt';
import type { Pen, WordStyle } from '../career/kitPen';
import { mulberry32 } from '../util/math';
import { noise, onCloth, Relief, scatter, spot, whole, type Ctx, type PlayerKitArt } from './playerKitTools';

/*
 * Kintsugi, one of the player's jerseys: black pottery, broken and mended with gold. More:
 * playerKitArt.ts, playerKitArtMore.ts and playerKitArtClub.ts. All sponsors and emblems are invented.
 */

const ENGRAVED: WordStyle = { font: 'Copperplate', weight: 700 };

const kintsugi: PlayerKitArt = {
  id: 'kintsugi',
  draw(k) {
    const GLAZE = '#15181f';
    const GOLD = '#dba83c';
    const PALEGOLD = '#ffe7a3';
    const BRONZE = '#80591c';
    const IVORY = '#f1e8d6';
    const INDIGO = '#27468f';
    const CELADON = '#8fc4ad';
    const [n1, n2, n3] = [noise(41), noise(57), noise(63)];
    type Spot3 = [number, number, number];
    /** A piece: where it sits, and what it is made of (0 the black glaze, 1 painted ivory, 2 celadon). */
    interface Piece { p: Spot3; kind: 0 | 1 | 2 }
    /** Breaks the cloth round one blow: small pieces at the blow, longer ones outwards. */
    const shatter = (cx: number, cv: number, back: boolean, seed: number): Piece[] => {
      const rng = mulberry32(seed);
      const out: Piece[] = [];
      [[2.6, 5], [8.6, 7], [18, 9], [30, 10], [44, 10]].forEach(([r, n], j) => {
        for (let i = 0; i < n; i++) {
          const a = ((i + (j % 2) * 0.5 + (rng() - 0.5) * 0.62) / n) * Math.PI * 2;
          const q = r * (0.86 + rng() * 0.3);
          const [x, v] = [cx + Math.cos(a) * q, cv + Math.sin(a) * q];
          if (Math.abs(x) < 23 && v > -4 && v < 68) out.push({ p: spot(x, v, back), kind: 0 });
        }
      });
      return out;
    };
    // Two blows: low on the front's left, and behind the right shoulder.
    const body = [...shatter(-9, 43, false, 4), ...shatter(9, 35, true, 12)];
    // A few pieces come from other pots.
    for (const [x, v, back, kind] of [[-15, 50, false, 1], [3, 55, false, 2], [16, 34, false, 1], [21, 17, false, 2], [-18, 34, true, 1], [14, 41, true, 1], [4, 31, true, 2], [-16, 52, true, 2]] as const) {
      const [a, b, c] = spot(x, v, back);
      const d = (q: Piece) => Math.hypot(q.p[0] - a, q.p[1] - b, q.p[2] - c);
      body.reduce((best, q) => (d(q) < d(best) ? q : best)).kind = kind;
    }
    const wobble = (x: number, y: number, z: number): Spot3 => [
      x + n1(x / 6, y / 6, z / 6) * 1.7 + n2(x / 1.5, y / 1.5, z / 1.5) * 0.42,
      y + n2(x / 6, y / 6, z / 6) * 1.7 + n3(x / 1.5, y / 1.5, z / 1.5) * 0.42,
      z + n3(x / 6, y / 6, z / 6) * 1.7,
    ];
    /** At a place: how far inside the black, ivory and celadon pieces it is, and how far off the nearest seam. */
    const look = (pen: Pen, set: Piece[]) => {
      const known = new Map<number, number[]>();
      const [at, to] = [[0, 1, 2].map((axis) => onCloth(pen, (...p) => p[axis])), set.map((q) => ({ ...q }))];
      return (x: number, v: number): number[] => {
        const key = Math.round((x + 40) * 100) * 1e5 + Math.round((v + 10) * 100);
        let out = known.get(key);
        if (out) return out;
        const [a, b, c] = wobble(at[0](x, v), at[1](x, v), at[2](x, v));
        const near = [1e9, 1e9, 1e9];
        let [first, second] = [1e9, 1e9];
        for (const { p, kind } of to) {
          const d = Math.hypot(a - p[0], b - p[1], c - p[2]);
          near[kind] = Math.min(near[kind], d);
          if (d < first) [first, second] = [d, first];
          else if (d < second) second = d;
        }
        // The lacquer ran wider in places.
        const ran = 1 + n2(a / 3, b / 3, c / 3) * 0.55;
        out = [Math.min(near[1], near[2]) - near[0], Math.min(near[0], near[2]) - near[1], Math.min(near[0], near[1]) - near[2], (second - first) / ran];
        known.set(key, out);
        return out;
      };
    };
    const STEP = 0.28;
    /** The mended seams, `wide` cm across: bronze at the edge, gold, and light along the middle. */
    const mend = (pen: Pen, off: (x: number, v: number) => number, wide: number) =>
      new Relief(pen, (x, v) => wide - off(x, v), STEP).fill(-0.2, BRONZE).fill(0, GOLD).fill(wide * 0.56, PALEGOLD);
    /** Ivory pieces: blue brush leaves. */
    const painted = (pen: Pen, seed: number) => {
      pen.fill(IVORY).mosaic((_x, _v, r) => mix('#e9dec8', '#f8f1e2', r));
      scatter(pen, seed, 700, () => 1.9, (c, r, rng) => {
        c.rotate(rng() * Math.PI * 2);
        for (let i = 0; i < 5; i++) {
          c.save();
          c.rotate((i / 5) * Math.PI * 2);
          c.fillStyle = i % 2 ? INDIGO : '#4668b4';
          c.beginPath();
          c.moveTo(0, -r * 0.14);
          c.quadraticCurveTo(r * 0.5, -r * 0.5, 0, -r);
          c.quadraticCurveTo(-r * 0.5, -r * 0.5, 0, -r * 0.14);
          c.fill();
          c.restore();
        }
        circle(c, 0, 0, r * 0.16, '#d8483a');
      }, 1.04);
    };
    const vessel = (pen: Pen, set: Piece[], seed: number, wide = 0.6) => {
      const at = look(pen, set);
      // From the back: painted ivory everywhere, celadon over its own pieces, fine crackle on both, then the black glaze.
      painted(pen, seed);
      new Relief(pen, (x, v) => at(x, v)[2], STEP).fill(0, CELADON);
      const rng = mulberry32(seed + 90);
      whole(pen, (c) => {
        c.strokeStyle = 'rgba(60,75,70,.34)';
        c.lineWidth = 0.08;
        c.beginPath();
        for (let i = 0; i < 150; i++) {
          let [x, v, a] = [(rng() - 0.5) * 60, rng() * pen.region.long, rng() * Math.PI * 2];
          c.moveTo(x, v);
          for (let q = 0; q < 9; q++) {
            a += (rng() - 0.5) * 1.1;
            x += Math.cos(a) * 1.3;
            v += Math.sin(a) * 1.3;
            c.lineTo(x, v);
          }
        }
        c.stroke();
      });
      new Relief(pen, (x, v) => at(x, v)[0], STEP).fill(0, GLAZE);
      // Oil spots in the glaze: small, silver-blue, thicker towards the hem.
      scatter(pen, seed + 7, 2600, (x, v, r) => (at(x, v)[0] > 1 && r < 0.25 + v / 90 ? 0.09 + r * 0.26 : 0), (c, r, rng) => circle(c, 0, 0, r, `rgba(${rng() < 0.5 ? '120,150,190' : '165,150,125'},${(0.2 + rng() * 0.35).toFixed(2)})`), 1.6);
      mend(pen, (x, v) => at(x, v)[3], wide);
    };
    /** Mendoro: a tea bowl with one gold seam, 9 wide. */
    const bowl = (color: string, seam: string) => (c: Ctx) => {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(-4.4, -2.6);
      c.bezierCurveTo(-4.3, 1.2, -2.8, 2.7, -1.7, 3);
      c.lineTo(-1.7, 3.9);
      c.lineTo(1.7, 3.9);
      c.lineTo(1.7, 3);
      c.bezierCurveTo(2.8, 2.7, 4.3, 1.2, 4.4, -2.6);
      c.closePath();
      c.fill();
      c.strokeStyle = seam;
      c.lineWidth = 0.42;
      c.lineJoin = 'round';
      c.beginPath();
      for (const [x, y] of [[-1.3, -2.8], [-0.5, -1], [-1.2, 0.3], [0.3, 1.4], [0.1, 3]]) c.lineTo(x, y);
      c.moveTo(-0.5, -1);
      c.lineTo(1.6, -0.2);
      c.lineTo(3.9, -1.3);
      c.stroke();
    };
    const word: WordStyle = { ...ENGRAVED, gap: 0.08, stroke: GLAZE, strokeW: 2 };
    for (const pen of k.body) vessel(pen, body, pen.panel === 'back' ? 5 : 3);
    for (const pen of k.body) pen.facets(0.06).collar(GLAZE, GOLD);
    zip(k, GOLD, 'rgba(60,35,0,.6)');
    k.front.mark(9.4, 13.4, bowl(PALEGOLD, GLAZE), 0.72);
    k.front.word('MENDORO', 0, 25.4, 6.6, PALEGOLD, { ...word, fit: 31 }).word('MENDED TABLEWARE', 0, 30.2, 1.8, GOLD, { ...ENGRAVED, gap: 0.2, stroke: GLAZE, strokeW: 1.2 });
    k.back.word('MENDORO', 0, 20, 7, PALEGOLD, { ...word, fit: 32 }).word('GLAZEWICK', 0, 57, 2.8, PALEGOLD, { ...ENGRAVED, gap: 0.12, stroke: GLAZE, strokeW: 1.8 });
    pockets(k, 'rgba(255,225,150,.16)');
    /** Pieces of a sleeve or a leg: [cm round it from the outer side, v, kind]. */
    const limb = (pen: Pen, list: [number, number, (0 | 1 | 2)?][]): Piece[] => list.map(([x, v, kind = 0]) => ({ p: [0, 1, 2].map((axis) => onCloth(pen, (...p) => p[axis])(x, v)) as Spot3, kind }));
    k.sleeves.forEach((s, n) => {
      const pieces: [number, number, (0 | 1 | 2)?][] = n
        ? [[2, 4], [-9, 9, 2], [12, 10], [3, 14], [-6, 20], [9, 21], [1, 25], [-14, 24, 1], [18, 26], [22, 14], [-22, 14]]
        : [[0, 4], [9, 8, 1], [-8, 11], [2, 14], [10, 20], [-4, 21], [4, 26], [-13, 26], [14, 27, 2], [22, 14], [-22, 14]];
      vessel(s, limb(s, pieces), 20 + n, 0.52);
      s.facets(0.06).word('MENDORO', 3, 14, 3, PALEGOLD, { ...word, strokeW: 1.4, fit: 14.4 });
      hem(s, GLAZE, 2.2);
      hem(s, GOLD, 0.7, 2.2);
    });
    for (const l of k.legs) {
      l.fill(GLAZE).facets(0.1);
      const at = look(l, limb(l, [[0, 27], [9, 32], [-9, 31], [3, 37], [-5, 39], [12, 40], [-14, 39], [20, 35], [-20, 34], [6, 43], [-25, 41], [25, 42], [18, 27], [-18, 26]]));
      // The cracks start at the hem and run out up the thigh.
      mend(l, (x, v) => at(x, v)[3] + Math.max(0, 38 - v) * 0.07, 0.56);
      thigh(l, 'MENDORO', PALEGOLD, 4.8, 21, 1.4, { ...ENGRAVED, gap: 0.08, fit: 17 });
      hem(l, GOLD, 0.8);
    }
    seat(k);
  },
};

export const CRAFT_KITS: PlayerKitArt[] = [kintsugi];
