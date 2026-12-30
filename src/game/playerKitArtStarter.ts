import logoSvg from '../../logo/cyclebuddy_logo_dark.svg?raw';
import { circle, hem, pockets, seat, shape, zip } from '../career/kitArt';
import type { KitPens, Pen } from '../career/kitPen';
import type { Ctx, PlayerKitArt, Pt } from './playerKitTools';

/*
 * The starter jersey: CycleBuddy's own colours, laid out after a picture the owner made
 * (2026-12-30). It shows the front only: the back is ours. The lettering is the real logo, taken
 * from its file. x is + on the wearer's left.
 */

const WHITE = '#eae8e5';
const COAL = '#2d2f32';
const ORANGE = '#f07a2c';

/** The logo's letters: five dark ones, then five orange ones, on a sheet of 210 x 30. */
const LETTERS = [...logoSvg.matchAll(/<path[^>]*?fill:(#\w+)[^>]*?\sd="([^"]+)"/g)].map(([, fill, d]) => ({ buddy: fill !== '#333333', d }));

/** The logo centred on a point, `width` cm wide: "Cycle" in one colour, "buddy" in the other. */
function logo(pen: Pen, x: number, v: number, width: number, cycle: string, buddy: string, rot = 0): void {
  pen.mark(x, v, (c) => {
    c.translate(-105, -15);
    for (const l of LETTERS) {
      c.fillStyle = l.buddy ? buddy : cycle;
      c.fill(new Path2D(l.d));
    }
  }, width / 210, rot);
}

/** A rider bent low over a big front wheel, about 4 wide, heading to the left. */
const rider = (color: string) => (c: Ctx) => {
  c.strokeStyle = color;
  c.lineWidth = 0.42;
  c.beginPath();
  c.arc(-1.05, 0.6, 1, -0.5, Math.PI * 1.75);
  c.stroke();
  shape(c, color, [[-1.1, -0.85], [-0.2, -1.05], [0.7, -0.95], [1.6, -0.35], [2, 0.5], [1.7, 1.25], [0.75, 1.75], [0.95, 1.1], [0.35, 0.5], [0.6, -0.1], [-0.15, -0.35], [-0.95, -0.4]]);
  // Head down between the arms, helmet pointing back.
  circle(c, -1.15, -1.35, 0.42, color);
  shape(c, color, [[-1.75, -1.4], [-1.45, -1.95], [-0.8, -2.15], [-0.1, -1.95], [0.45, -1.45], [-0.5, -1.4]]);
};

/** Low-poly orange, lighter on the chest and burnt towards the hem. */
const TONES = ['#f8a04e', '#f5923f', '#f28434', '#ee762b', '#e86826', '#de5822'];
const flame = (pen: Pen, from: number, to: number) =>
  pen.mosaic((_x, v, r) => TONES[Math.max(0, Math.min(5, Math.floor((1 - r) * 3.4 + ((v - from) / (to - from)) * 2.6)))]);

/** The seam from the collar to under the arm. */
const RAGLAN: Pt[] = [[7.6, 1], [9.4, 3], [12.6, 5.4], [15.4, 8.4], [17, 11.6], [17.8, 15], [18.2, 18]];

const starter: PlayerKitArt = {
  id: 'starter',
  draw(k: KitPens) {
    for (const pen of k.body) {
      const back = pen === k.back;
      flame(pen, 4, 62);
      // White from the right shoulder, running into the band the name stands on.
      if (back) pen.poly(WHITE, [[-9, -4], [-30, -4], [-30, 22.4], [30, 38.6], [30, 28.6], [0, 20.2]]);
      else pen.poly(WHITE, [[10.4, -4], [8.5, 1.9], [0.1, 18.6], [30, 8.6], [30, 17.8], [-30, 41], [-30, -4]]);
      pen.facets(0.085);
      for (const s of [-1, 1]) {
        pen.poly(COAL, [[s * 40, 17], [s * 18.3, 17], [s * 16.7, 24], [s * 15.6, 35], [s * 15.6, 47], [s * 16.7, 62], [s * 16.8, 63], [s * 40, 63]]);
        pen.poly('rgba(0,0,0,.16)', [...RAGLAN, ...[...RAGLAN].reverse().map(([x, v]): Pt => [x - 0.22, v])].map(([x, v]): Pt => [s * x, v]));
      }
      pen.collar(COAL);
    }

    k.sleeveL.fill(WHITE).facets(0.16);
    hem(k.sleeveL, ORANGE, 5.6);
    k.sleeveL.band('rgba(0,0,0,.18)', 25.1, 25.3);
    flame(k.sleeveR, 0, 34);
    hem(k.sleeveR, COAL, 5);
    hem(k.sleeveR, WHITE, 0.7, 5);
    logo(k.sleeveL, 4, 27.4, 12, WHITE, WHITE);
    logo(k.sleeveR, 4, 27.2, 12, WHITE, ORANGE);

    zip(k, 'rgba(70,72,76,.5)', 'rgba(0,0,0,.4)');
    pockets(k, 'rgba(60,20,0,.32)');

    const tilt = -20 * (Math.PI / 180);
    logo(k.front, 0.5, 24.2, 33, COAL, ORANGE, tilt);
    logo(k.front, -9.3, 12.4, 10.6, COAL, ORANGE);
    k.front.mark(9.4, 12.6, rider(COAL)).mark(3.8, 65.2, rider(WHITE), 0.52);
    logo(k.back, 0.4, 25.4, 33, COAL, ORANGE, -15.5 * (Math.PI / 180));

    for (const l of k.legs) {
      l.fill(COAL).facets(0.1);
      // The front panel's stitching, and the same round the back.
      for (const s of [-1, 1]) {
        const line: Pt[] = [[s * 7.5, 0], [s * 6, 10.8], [s * 10, 21], [s * 19.7, 26.6], [s * 30, 26.8]];
        l.line('#8b8a88', 0.12, line.map(([x, v]): Pt => [x - s * 0.3, v + 0.2])).line(ORANGE, 0.2, line);
      }
    }
    seat(k);
    hem(k.legL, ORANGE, 6.2);
    hem(k.legL, WHITE, 1.1, 4.1);
    hem(k.legR, ORANGE, 1.1, 4.1);
    logo(k.legR, 3, 23.6, 17.5, WHITE, ORANGE, -Math.PI / 2);
  },
};

export const STARTER_KITS: PlayerKitArt[] = [starter];
