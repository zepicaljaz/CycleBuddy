import { circle, GEO, HEAVY, hem, mix, NARROW, pockets, ramp, seat, shape, thigh, zip } from '../career/kitArt';
import type { Pen, WordStyle } from '../career/kitPen';
import { seamAt } from '../world/kitAtlas';
import { mulberry32 } from '../util/math';
import { inBox, noise, onCloth, Relief, round, scatter, spot, whole, type Ctx, type Field, type PlayerKitArt, type Pt } from './playerKitTools';

/*
 * Five more of the player's jerseys, the ones that look made of something else: Comic (print),
 * Octopus, Stained glass, Knit and Kintsugi (mended pottery). More: playerKitArt.ts and
 * playerKitArtMore.ts. All sponsors and emblems are invented.
 */

const LOUD: WordStyle = { font: 'Impact', weight: 400 };
const SPOKEN: WordStyle = { font: '"Chalkboard SE"', weight: 700 };
const CARVED: WordStyle = { font: 'Herculanum', weight: 400 };
const ENGRAVED: WordStyle = { font: 'Copperplate', weight: 700 };
const SOFT: WordStyle = { font: '"Arial Rounded MT Bold"', weight: 400 };

/** Traces a closed outline. */
function trace(c: Ctx, pts: Pt[]): void {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
}

/** Fills and outlines a shape, corners kept sharp. */
function inked(c: Ctx, pts: Pt[], color: string, line: string, width: number): void {
  trace(c, pts);
  c.lineJoin = 'miter';
  c.miterLimit = 3;
  c.lineWidth = width;
  c.strokeStyle = line;
  c.stroke();
  c.fillStyle = color;
  c.fill();
}

// ---- Comic ----

const comic: PlayerKitArt = {
  id: 'comic',
  draw(k) {
    const K = '#15141a';
    const W = '#fffdf3';
    const Y = '#ffd21f';
    const C = '#1fb5ea';
    const R = '#ee2f2a';
    /** Printer's dots on a slanted grid; `r` gives a dot's radius at a place. */
    const dots = (c: Ctx, color: string, step: number, box: [number, number, number, number], r: (x: number, v: number) => number) => {
      c.fillStyle = color;
      const [x0, v0, x1, v1] = box;
      for (let j = 0, v = v0; v <= v1; v += step / 2, j++) {
        for (let x = x0 + (j % 2 ? step / 2 : 0); x <= x1; x += step) {
          const q = r(x, v);
          if (q < 0.06) continue;
          c.beginPath();
          c.arc(x, v, q, 0, Math.PI * 2);
          c.fill();
        }
      }
    };
    /** Rays out of a point, every other one light. */
    const rays = (c: Ctx, x: number, v: number, n: number, color: string, turn = 0) => {
      c.fillStyle = color;
      for (let i = 0; i < n; i++) {
        const a = turn + (i / n) * Math.PI * 2;
        c.beginPath();
        c.moveTo(x, v);
        c.lineTo(x + Math.cos(a) * 90, v + Math.sin(a) * 90);
        c.lineTo(x + Math.cos(a + Math.PI / n) * 90, v + Math.sin(a + Math.PI / n) * 90);
        c.closePath();
        c.fill();
      }
    };
    /** A bang: spikes of uneven length round an ellipse. */
    const bang = (w: number, h: number, n: number, seed: number, deep = 0.72): Pt[] => {
      const rng = mulberry32(seed);
      return Array.from({ length: n * 2 }, (_, i): Pt => {
        const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
        const q = i % 2 ? deep : 0.92 + rng() * 0.22;
        return [(Math.cos(a) * w * q) / 2, (Math.sin(a) * h * q) / 2];
      });
    };
    /** A bang with a drop shadow and two inks. */
    const boom = (c: Ctx, w: number, h: number, n: number, seed: number, outer: string, inner: string, line = 0.7) => {
      const pts = bang(w, h, n, seed);
      c.save();
      c.translate(w * 0.025, h * 0.05);
      inked(c, pts, K, K, line);
      c.restore();
      inked(c, pts, outer, K, line);
      inked(c, pts.map(([x, y]): Pt => [x * 0.84, y * 0.84]), inner, inner, 0.01);
    };
    /** A speech balloon with its tail to (tx, ty). */
    const balloon = (c: Ctx, w: number, h: number, tx: number, ty: number) => {
      const path = () => {
        c.beginPath();
        c.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      };
      const tail: Pt[] = [[Math.sign(tx) * w * 0.08, h * 0.3], [tx, ty], [Math.sign(tx) * w * 0.3, h * 0.24]];
      c.strokeStyle = K;
      c.lineWidth = 0.7;
      c.lineJoin = 'round';
      path();
      c.stroke();
      trace(c, tail);
      c.stroke();
      c.fillStyle = W;
      path();
      c.fill();
      trace(c, tail);
      c.fill();
    };
    /** A rider bent over the bars, about 11 wide, wheels on the line y = 0. */
    const rider = (c: Ctx, jersey: string) => {
      const stroke = (color: string, w: number, ...lines: Pt[][]) => {
        c.strokeStyle = color;
        c.lineWidth = w;
        c.lineCap = c.lineJoin = 'round';
        c.beginPath();
        for (const pts of lines) pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.stroke();
      };
      for (const x of [-3.4, 3.4]) {
        circle(c, x, -2.1, 2.15, K);
        circle(c, x, -2.1, 1.7, W);
        stroke(K, 0.12, [[x - 1.6, -2.1], [x + 1.6, -2.1]], [[x, -3.7], [x, -0.5]], [[x - 1.1, -3.2], [x + 1.1, -1]], [[x + 1.1, -3.2], [x - 1.1, -1]]);
      }
      stroke(K, 0.62, [[-3.4, -2.1], [-1.6, -5], [2.3, -5.2], [-0.2, -2.1], [-3.4, -2.1]], [[-0.2, -2.1], [-1.9, -5.9]], [[3.4, -2.1], [2.2, -5.9], [3.3, -6.2]]);
      stroke(R, 0.26, [[-3.4, -2.1], [-1.6, -5], [2.3, -5.2], [-0.2, -2.1], [-3.4, -2.1]]);
      const leg: Pt[] = [[-1.7, -6.6], [1, -4.9], [-0.2, -1.2], [0.7, -1]];
      const back: Pt[] = [[-1.9, -6.7], [0.2, -9], [1.6, -9.4]];
      const arm: Pt[] = [[1.3, -9], [2, -7.4], [3.2, -6.3]];
      stroke(K, 1.5, leg);
      stroke('#f3b98d', 0.9, leg);
      stroke(K, 1.35, [leg[0], [0.4, -5.3]]);
      stroke(K, 2.5, back);
      stroke(jersey, 1.8, back);
      stroke(K, 1.2, arm);
      stroke('#f3b98d', 0.62, arm);
      circle(c, 2.9, -10.4, 1.25, K);
      circle(c, 2.9, -10.4, 0.88, '#f3b98d');
      c.fillStyle = K;
      c.beginPath();
      c.ellipse(2.6, -11, 1.75, 1.15, 0.3, Math.PI * 0.98, Math.PI * 2.02);
      c.fill();
      c.fillStyle = Y;
      c.beginPath();
      c.ellipse(2.6, -11.05, 1.35, 0.78, 0.3, Math.PI, Math.PI * 2);
      c.fill();
    };
    /** One frame of the strip: its own colour and dots, inside a black border and a white gutter. */
    const frame = (pen: Pen, pts: Pt[], color: string, draw: (c: Ctx) => void) =>
      whole(pen, (c) => {
        trace(c, pts);
        c.lineJoin = 'miter';
        c.strokeStyle = W;
        c.lineWidth = 2.4;
        c.stroke();
        c.save();
        trace(c, pts);
        c.clip();
        c.fillStyle = color;
        c.fillRect(-40, -10, 80, 90);
        draw(c);
        c.restore();
        trace(c, pts);
        c.strokeStyle = K;
        c.lineWidth = 0.75;
        c.stroke();
      });
    const sound = (pen: Pen, text: string, x: number, v: number, size: number, color: string, rot: number, fit = 20, line = 1.1) =>
      pen.word(text, x, v, size, color, { ...LOUD, italic: true, rot, fit, gap: 0.03, stroke: K, strokeW: line });

    for (const pen of k.body) {
      const back = pen.panel === 'back';
      const v = back ? 20 : 25;
      pen.fill(Y);
      whole(pen, (c) => {
        rays(c, 0, v, 22, '#ffe777', 0.07);
        // Orange dots thicken towards the shoulders and the sides.
        dots(c, '#ff9420', 1.5, [-30, -2, 30, 46], (x, y) => Math.min(0.62, Math.max(0, (Math.hypot(x / 1.15, (y - v) * 1.1) - 13) * 0.045)));
      });
    }
    // Front: two frames along the hem, cut on the slant.
    frame(k.front, [[-34, 41], [4.6, 43.6], [0.6, 70], [-34, 70]], C, (c) => {
      dots(c, W, 1.3, [-32, 40, 8, 64], (_x, y) => Math.max(0, 0.6 - (y - 40) * 0.05));
      shape(c, '#0f7fb0', [[-34, 60], [-22, 49], [-13, 58], [-7, 54], [8, 66], [-34, 70]]);
      shape(c, W, [[-22, 49], [-25.4, 52.1], [-22.7, 51.6], [-21, 53], [-19, 52]]);
      shape(c, K, [[-34, 66.2], [8, 54.6], [8, 72], [-34, 72]]);
      shape(c, '#5b5d6b', [[-34, 67.2], [8, 55.6], [8, 72], [-34, 72]]);
      c.save();
      c.translate(-9.4, 59.7);
      c.rotate(-0.27);
      rider(c, R);
      c.restore();
    });
    frame(k.front, [[7, 43.75], [34, 45.4], [34, 70], [3, 70]], R, (c) => {
      rays(c, 16, 53, 16, '#ff5a4c', 0.1);
      dots(c, '#b3141d', 1.2, [2, 42, 32, 64], (x, y) => Math.max(0, (y - 50) * 0.05 + (x - 16) * 0.01));
    });
    k.front.mark(14.4, 53.2, (c) => boom(c, 15, 11.6, 11, 5, Y, W, 0.55));
    sound(k.front, 'PUFF!', 14.4, 53.4, 4.4, R, -0.12, 8.6, 0.9);

    // Back: the three pockets are a strip of their own, from the climb to the puncture.
    const top = (x: number) => 44.2 + Math.abs(x) * 0.02;
    frame(k.back, [[-34, top(34)], [-7.2, top(7)], [-7.2, 70], [-34, 70]], R, (c) => {
      rays(c, -14, 52, 16, '#ff5a4c', 0.16);
      dots(c, '#b3141d', 1.2, [-32, 43, -6, 64], (_x, y) => Math.max(0, (y - 49) * 0.05));
    });
    frame(k.back, [[-4.8, top(5)], [4.8, top(5)], [4.8, 70], [-4.8, 70]], C, (c) => {
      dots(c, W, 1.2, [-6, 43, 6, 64], (_x, y) => Math.max(0, 0.55 - (y - 43) * 0.05));
      shape(c, K, [[-8, 61.4], [8, 57.4], [8, 72], [-8, 72]]);
    });
    frame(k.back, [[7.2, top(7)], [34, top(34)], [34, 70], [7.2, 70]], '#7a3fd0', (c) => {
      rays(c, 14, 52, 16, '#9259e6', 0.16);
      dots(c, '#4b1f94', 1.2, [6, 43, 32, 64], (_x, y) => Math.max(0, (y - 49) * 0.05));
    });
    for (const [x, seed, text, fit] of [[-14, 8, 'HUFF!', 8], [14, 13, 'PSSST!', 8.4]] as const) {
      k.back.mark(x, 53, (c) => boom(c, 14, 11.6, 11, seed, Y, W, 0.55));
      sound(k.back, text, x, 53.2, 4.2, R, -0.1, fit, 0.9);
    }
    k.back.mark(0, 59.4, (c) => {
      c.rotate(-0.245);
      rider(c, Y);
    }, 0.86);

    for (const pen of k.body) {
      pen.facets(0.045);
      // The gutter between two pages runs down the side seams.
      pen.sides(K, 1.7, 0).sides(W, 1.1, 0);
      pen.collar(K, R);
    }
    zip(k, K, 'rgba(255,255,255,.45)');
    const name = (pen: Pen, v: number, w: number, h: number, size: number) => {
      pen.mark(0, v, (c) => boom(c, w, h, 17, 21, R, W, 0.8), 1, -0.05);
      pen.word('BLIMZAP', 0.5, v + 0.6, size, K, { ...LOUD, italic: true, rot: -0.08, gap: 0.03, fit: 26, stroke: K, strokeW: 1.5 });
      pen.word('BLIMZAP', 0, v, size, Y, { ...LOUD, italic: true, rot: -0.08, gap: 0.03, fit: 26, stroke: K, strokeW: 1 });
    };
    name(k.front, 25.4, 39.5, 20.5, 8);
    k.front.box(K, 0, 36.2, 18, 3.2).box(W, 0, 36.2, 17.3, 2.5).word('INKWHOMP COMICS', 0, 36.2, 1.7, K, { ...HEAVY, gap: 0.1, fit: 15.6 });
    name(k.back, 20, 40, 20.5, 8.4);
    k.back.box(K, 0, 36.6, 22, 4.4).box(W, 0, 36.6, 21.1, 3.5).word('INKWHOMP COMICS', 0, 36.6, 2.3, K, { ...HEAVY, gap: 0.08, fit: 19 });
    k.front.mark(-10.2, 12.4, (c) => balloon(c, 11.4, 5.4, 3.4, 5)).word('How far', -10.2, 11.5, 1.9, K, SPOKEN).word('to the top?', -10.2, 13.3, 1.9, K, SPOKEN);

    for (const s of k.sleeves) {
      const left = s === k.sleeveL;
      s.fill(left ? C : R);
      whole(s, (c) => dots(c, left ? W : Y, 1.6, [-30, -2, 30, 33], (_x, v) => Math.max(0, 0.66 - v * 0.032)));
      s.facets(0.05).mark(3, 15.4, (c) => boom(c, 19, 11, 13, left ? 31 : 44, left ? R : C, W, 0.6), 1, -0.06);
      s.word('BLIMZAP', 3, 15.4, 4.1, Y, { ...LOUD, italic: true, rot: -0.08, gap: 0.03, fit: 12, stroke: K, strokeW: 0.9 });
      hem(s, K, 4.2);
      hem(s, W, 1, 2.6);
      hem(s, Y, 2);
    }
    for (const l of k.legs) {
      const left = l === k.legL;
      l.fill(K).facets(0.1);
      whole(l, (c) => dots(c, Y, 1.7, [-30, 26, 30, 42], (_x, v) => Math.min(0.72, Math.max(0, (v - 28) * 0.062))));
      thigh(l, 'BLIMZAP', Y, 6, 22, 1.4, { ...LOUD, italic: true, gap: 0.04, fit: 17, stroke: K, strokeW: 1.6 });
      hem(l, W, 2.4);
      hem(l, left ? R : C, 1.8);
    }
    seat(k);
  },
};

// ---- Octopus ----

/** One arm: its bends as [cm round the body, v], a spiral at the end, its width at the root. */
interface Arm { path: Pt[]; curl?: { x: number; v: number; r: number; turns: number; way: 1 | -1 }; wide: number; suckers: 1 | -1 }

/** A smooth line through points, `n` steps to a stretch. */
function smooth(pts: Pt[], n = 12): Pt[] {
  const out: Pt[] = [];
  const p = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    for (let s = 0; s < n; s++) {
      const t = s / n;
      const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
      const at = (q: 0 | 1) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3);
      out.push([at(0), at(1)]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

const octopus: PlayerKitArt = {
  id: 'octopus',
  draw(k) {
    const W = '#ffffff';
    const DEEP = '#07323f';
    const SKIN = '#ff6f4d';
    const DARK = '#b7302c';
    const LIT = '#ff9a78';
    const CUP = '#ffe0cc';
    const n = noise(29);
    const sea = (v: number, r: number) => ramp([[0, '#4fdccb'], [0.3, '#22b5b3'], [0.65, '#118093'], [1, '#0a5268']], v / 62 + (r - 0.5) * 0.1);

    /** Draws an arm; `to` puts a place round the body on this panel. */
    const arm = (c: Ctx, a: Arm, to: (s: number, v: number) => Pt) => {
      let line = smooth(a.path);
      if (a.curl) {
        const { x, v, r, turns, way } = a.curl;
        const [ex, ev] = a.path[a.path.length - 1];
        const from = Math.atan2(ev - v, ex - x);
        const r0 = Math.hypot(ev - v, ex - x);
        const steps = Math.round(turns * 40);
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          const q = r0 + (r * 0.16 - r0) * t ** 0.8;
          const at = from + way * t * turns * Math.PI * 2;
          line.push([x + Math.cos(at) * q, v + Math.sin(at) * q]);
        }
      }
      // Even steps, so the arm tapers by its length and not by its bends.
      const even: Pt[] = [line[0]];
      let rest = 0;
      for (let i = 1; i < line.length; i++) {
        const [p, q] = [line[i - 1], line[i]];
        const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
        let at = 0.35 - rest;
        for (; at <= d; at += 0.35) even.push([p[0] + ((q[0] - p[0]) * at) / d, p[1] + ((q[1] - p[1]) * at) / d]);
        rest = d - (at - 0.35);
      }
      line = even;
      const last = line.length - 1;
      const wide = (i: number) => (a.wide * (1 - i / last) ** 0.75 + 0.42) / 2;
      const side = (i: number, off: number): Pt => {
        const [p, q] = [line[Math.max(0, i - 1)], line[Math.min(last, i + 1)]];
        const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        return [line[i][0] - ((q[1] - p[1]) / d) * off, line[i][1] + ((q[0] - p[0]) / d) * off];
      };
      const strip = (color: string, lo: number, hi: number, grow = 0) => {
        c.fillStyle = color;
        // In short pieces: where an arm crosses itself, the later part lies on top.
        for (let i = 0; i < last; i += 4) {
          const j = Math.min(last, i + 5);
          const pts: Pt[] = [];
          for (let q = i; q <= j; q++) pts.push(side(q, wide(q) * hi + grow));
          for (let q = j; q >= i; q--) pts.push(side(q, wide(q) * lo - grow));
          trace(c, pts.map(([s, v]) => to(s, v)));
          c.fill();
        }
        if (grow) {
          const [x, v] = to(...line[last]);
          circle(c, x, v, wide(last) + grow, color);
        }
      };
      strip(DARK, -1, 1, 0.36);
      strip(SKIN, -1, 1);
      strip(LIT, -0.66 * a.suckers - 0.14, -0.66 * a.suckers + 0.14);
      for (let i = 3; i < last - 2; ) {
        const r = wide(i) * 0.36;
        const [x, v] = to(...side(i, wide(i) * 0.56 * a.suckers));
        circle(c, x, v, r, CUP);
        circle(c, x, v, r * 0.45, '#e0705a');
        i += Math.max(2, Math.round((r * 2.35) / 0.35));
      }
    };
    /** Front and back joined at the seams: back places are counted on round from the front. */
    const bodyTo = (pen: Pen, side: number) => (s: number, v: number): Pt => [pen.panel === 'back' ? side * 2 * seamAt(v) - s : s, v];
    /** A place on the back, as cm round from the zip on the left (-1) or the right. */
    const behind = (x: number, v: number, side = Math.sign(x)): Pt => [side * 2 * seamAt(v) - x, v];
    const curled = behind(-14.4, 31.4);
    // From the ones that lie behind to the ones in front. Each starts under the head.
    const arms: Arm[] = [
      { path: [behind(-3, 46), behind(-10, 44.6), behind(-17.4, 39.6), behind(-20, 33.4), behind(-18.4, 28.6), behind(-14.8, 27)], curl: { x: curled[0], v: curled[1], r: 4, turns: 1.5, way: -1 }, wide: 4, suckers: -1 },
      { path: [behind(3, 46), behind(12, 44), behind(20, 36), [21.4, 22], [18, 12.6], [12.6, 8.8]], curl: { x: 11, v: 12.4, r: 3.6, turns: 1.4, way: -1 }, wide: 4.2, suckers: -1 },
      { path: [behind(-1.6, 51), behind(-8, 58), behind(-18, 58.4), [-18, 57], [-9, 58.6], [-1, 57.4]], curl: { x: -1.6, v: 53, r: 4.4, turns: 1.4, way: -1 }, wide: 4, suckers: -1 },
      { path: [behind(1.6, 51), behind(8, 58), behind(18, 59), [19, 57.6], [13.4, 57.6]], curl: { x: 12.8, v: 52.8, r: 4.8, turns: 1.4, way: 1 }, wide: 4, suckers: 1 },
      { path: [behind(-3, 49), behind(-11, 53), behind(-19, 48), [-20, 41.4], [-14.4, 37.6]], curl: { x: -12.2, v: 42.4, r: 5, turns: 1.5, way: 1 }, wide: 4.6, suckers: 1 },
      { path: [behind(3, 49), behind(11, 52.4), behind(18.6, 46), [20, 39], [14.4, 35.6]], curl: { x: 11.8, v: 40.2, r: 5, turns: 1.5, way: -1 }, wide: 4.5, suckers: -1 },
    ];
    /** Octavello: a diver's helmet, 8 wide. */
    const helmet = (color: string, glass: string) => (c: Ctx) => {
      c.fillStyle = color;
      c.beginPath();
      c.arc(0, -0.4, 3.5, 0, Math.PI * 2);
      c.fill();
      shape(c, color, [[-3, 2], [3, 2], [4.2, 4.2], [-4.2, 4.2]]);
      for (const s of [-1, 1]) circle(c, s * 3.6, -0.4, 0.9, color);
      circle(c, 0, -0.4, 2.35, glass);
      circle(c, 0, -0.4, 1.85, color);
      circle(c, 0, -0.4, 1.5, glass);
      c.fillStyle = color;
      c.fillRect(-0.2, -2.2, 0.4, 3.6);
      c.fillRect(-1.8, -0.6, 3.6, 0.4);
      for (const x of [-2.6, 0, 2.6]) circle(c, x, 3.2, 0.32, glass);
    };
    const bubbles = (pen: Pen, seed: number, free: (x: number, v: number) => boolean) =>
      scatter(pen, seed, 420, (x, v, r) => (free(x, v) ? 0.25 + r ** 3 * 1.1 : 0), (c, r) => {
        c.strokeStyle = 'rgba(225,255,250,.75)';
        c.lineWidth = 0.14 + r * 0.08;
        c.beginPath();
        c.arc(0, 0, r, 0, Math.PI * 2);
        c.stroke();
        c.fillStyle = 'rgba(225,255,250,.16)';
        c.fill();
        c.beginPath();
        c.arc(0, 0, r * 0.62, Math.PI * 1.05, Math.PI * 1.45);
        c.stroke();
      }, 2.6);
    // Light through the surface: a net of bright lines round drifting cells, thinner with depth.
    const drift = mulberry32(8);
    const cells = Array.from({ length: 74 }, () => ({ a: drift() * Math.PI * 2, v: drift() * 30 - 4 })).map(({ a, v }) => [Math.sin(a) * 15.3, v, Math.cos(a) * 15.3]);
    const net: Field = (x, y, z) => {
      let [first, second] = [1e9, 1e9];
      for (const [a, b, c] of cells) {
        const d = Math.hypot(x + n(x / 4, y / 4, z / 4) * 1.6 - a, (y - b) * 1.5, z + n(z / 4, x / 4, y / 4) * 1.6 - c);
        if (d < first) [first, second] = [d, first];
        else if (d < second) second = d;
      }
      return 0.62 - y * 0.045 - (second - first);
    };

    for (const pen of k.body) {
      const back = pen.panel === 'back';
      pen.fill('#22b5b3').mosaic((_x, v, r) => sea(v, r));
      new Relief(pen, onCloth(pen, net), 0.2).fill(0, '#7fead9').fill(0.3, '#b4f7ea');
      bubbles(pen, back ? 12 : 15, (x, v) => !inBox(x, v, 0, back ? 18 : 25.6, 36, 12) && v > 4);
      whole(pen, (c) => {
        // The head, between the shoulder blades and the pockets.
        const head = (grow: number, color: string) => {
          c.fillStyle = color;
          c.beginPath();
          c.moveTo(-5.4 - grow, 52 + grow);
          c.bezierCurveTo(-7 - grow, 47, -5.6 - grow, 45, -7.4 - grow, 41.4);
          c.bezierCurveTo(-11 - grow, 33, -7 - grow, 26.2 - grow, 0, 26.2 - grow);
          c.bezierCurveTo(7 + grow, 26.2 - grow, 11 + grow, 33, 7.4 + grow, 41.4);
          c.bezierCurveTo(5.6 + grow, 45, 7 + grow, 47, 5.4 + grow, 52 + grow);
          c.closePath();
          c.fill();
        };
        if (back) head(0.42, DARK);
        // Every arm is drawn on both sides; each shows the part that lies there.
        for (const a of arms) arm(c, a, bodyTo(pen, Math.sign(a.path[0][0])));
        if (!back) return;
        head(0, SKIN);
        c.fillStyle = LIT;
        c.beginPath();
        c.ellipse(3.4, 31.4, 2.6, 1.5, 0.6, 0, Math.PI * 2);
        c.fill();
        for (const [x, v, r] of [[-3.6, 30.4, 0.9], [-1.2, 33, 0.6], [-5, 34.4, 0.65], [1, 29.2, 0.5], [4.6, 36, 0.6], [-2.8, 37, 0.5]]) circle(c, x, v, r, '#e4533a');
        for (const s of [-1, 1]) {
          circle(c, s * 4.7, 43.4, 2.5, DARK);
          circle(c, s * 4.7, 43.3, 2.05, '#ffe58c');
          c.fillStyle = DEEP;
          c.beginPath();
          c.roundRect(s * 4.7 - 1.35, 42.75, 2.7, 1.15, 0.5);
          c.fill();
          circle(c, s * 4.7 - 0.6, 42.4, 0.42, W);
        }
      });
      pen.facets(0.05).collar(DEEP, SKIN);
    }
    zip(k, DEEP, 'rgba(255,255,255,.4)');
    const word: WordStyle = { ...SOFT, stroke: DEEP, strokeW: 1.2 };
    k.front.word('OCTAVELLO', 0, 25.4, 6, W, { ...word, fit: 32 }).word('diving gear', 0, 30.4, 2.1, W, { ...SOFT, stroke: '#118093', strokeW: 0.6 });
    k.front.mark(-9.4, 13.4, helmet(W, '#1aa3a8'), 0.72);
    k.back.word('OCTAVELLO', 0, 16.6, 6.4, W, { ...word, fit: 33 }).word('BRINWHISTLE', 0, 22.6, 2.3, W, { ...NARROW, gap: 0.16, stroke: '#118093', strokeW: 0.6 });
    pockets(k, 'rgba(60,5,10,.3)');
    for (const s of k.sleeves) {
      s.fill('#22b5b3').mosaic((_x, v, r) => sea(v * 1.5, r));
      bubbles(s, s === k.sleeveL ? 21 : 22, (x, v) => !inBox(x, v, 3, 12.4, 17, 6));
      const way = s === k.sleeveL ? 1 : -1;
      whole(s, (c) => arm(c, { path: [[-30, 27.6], [-14, 24.4], [0, 21], [16, 18], [30, 14]], wide: 4.6, suckers: way as 1 | -1 }, (x, v) => [x, v]));
      s.facets(0.05).word('OCTAVELLO', 3, 11.4, 2.7, W, { ...word, strokeW: 0.7, fit: 14.6 }).word('BRINWHISTLE', 3, 26.8, 1.7, W, { ...NARROW, gap: 0.12, stroke: '#0a5268', strokeW: 0.7 });
      hem(s, DEEP, 1.1);
    }
    for (const l of k.legs) {
      l.fill(DEEP).facets(0.1);
      thigh(l, 'OCTAVELLO', W, 4.4, 22.6, 1.4, { ...SOFT, fit: 19 });
      l.band(DARK, 36.9, 48).band(SKIN, 37.3, 48).band(LIT, 37.8, 38.2);
      whole(l, (c) => {
        for (let x = -28.5; x < 30; x += 3) {
          circle(c, x, 40.6, 1.15, CUP);
          circle(c, x, 40.6, 0.52, '#e0705a');
        }
      });
    }
    seat(k);
  },
};

// ---- Stained glass ----

const glass: PlayerKitArt = {
  id: 'glass',
  draw(k) {
    const LEAD = '#17131f';
    const MILK = '#fbf3dc';
    const RUBY = '#d3173a';
    const AMBER = '#ffb01f';
    const COBALT = '#1f3fc4';
    const SKY = '#2f9be0';
    const VIOLET = '#7a2ea8';
    const GREEN = '#12935a';
    const rng = mulberry32(77);
    /** One piece of glass in its lead: lighter where the light comes through. */
    const pane = (c: Ctx, color: string, path: () => void, lead = 0.42) => {
      c.beginPath();
      path();
      c.closePath();
      const r = rng();
      c.fillStyle = r < 0.5 ? mix(color, '#0a0620', (0.5 - r) * 0.44) : mix(color, '#ffffff', (r - 0.5) * 0.46);
      c.fill();
      c.strokeStyle = LEAD;
      c.lineWidth = lead;
      c.lineJoin = 'round';
      c.stroke();
    };
    /** A slice of a ring round 0, 0. */
    const slice = (c: Ctx, r0: number, r1: number, a0: number, a1: number) => () => {
      c.arc(0, 0, r1, a0, a1);
      c.arc(0, 0, r0, a1, a0, true);
    };
    /** Rays of glass round a point, cut across by rings; `color` picks by ray and ring. */
    const wheel = (c: Ctx, n: number, rings: number[], color: (i: number, j: number) => string, lead = 0.42) => {
      for (let j = 0; j + 1 < rings.length; j++) {
        // Every other ray is cut a little further out, as a glazier would.
        for (let i = 0; i < n; i++) {
          const push = (q: number) => (q === 0 || q === rings.length - 1 ? rings[q] : rings[q] + (i % 2 ? 1.6 : -1.2));
          pane(c, color(i, j), slice(c, push(j), push(j + 1), (i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2), lead);
        }
      }
    };
    // Hills run right round the hem: height of each ridge above the hem by the place round the body.
    const ridge = (row: number) => (s: number) => {
      const a = (s / 48) * Math.PI;
      return [46.6 + Math.sin(a * 2 + 0.6) * 2.4 + Math.sin(a * 5) * 0.8, 51 + Math.sin(a * 3 + 2.2) * 1.9, 55.6 + Math.sin(a * 2 + 3.9) * 1.7][row];
    };
    const hills = (pen: Pen) =>
      whole(pen, (c) => {
        const tones = [['#1c7f78', '#22958a', '#176a72'], ['#12935a', '#27a94f', '#0f7a55'], ['#7dbb35', '#9ccc3f', '#5aa638']];
        tones.forEach((set, row) => {
          const edge = ridge(row);
          const cut = 6.2 - row * 0.5;
          for (let i = -6; i <= 6; i++) {
            const x0 = (i - 0.5) * cut + (row % 2) * cut * 0.5;
            const lean = ((i * 7 + row * 3) % 5) - 2;
            pane(c, set[(i + 12 + row) % 3], () => {
              for (let x = x0; x <= x0 + cut + 0.01; x += cut / 8) c.lineTo(x, edge(round(pen, x)));
              c.lineTo(x0 + cut + lean, 72);
              c.lineTo(x0 + (((i - 1) * 7 + row * 3) % 5) - 2, 72);
            });
          }
        });
      });
    /** The road up through the hills, wide at the hem. */
    const road = (pen: Pen) =>
      whole(pen, (c) => {
        const mid = smooth([[-8, 66], [-6.5, 61], [1, 58.4], [7.4, 56.2], [6, 53.4], [0.5, 52], [-3, 50.2], [-1.6, 48.4], [1, 47.2]], 8);
        const half = (v: number) => 0.42 + ((v - 46) / 18) * 2.2;
        const left = mid.map(([x, v], i): Pt => { const [p, q] = [mid[Math.max(0, i - 1)], mid[Math.min(mid.length - 1, i + 1)]]; const d = Math.hypot(q[0] - p[0], q[1] - p[1]); return [x + ((q[1] - p[1]) / d) * half(v), v - ((q[0] - p[0]) / d) * half(v) * 0.7]; });
        const right = mid.map(([x, v], i): Pt => [2 * x - left[i][0], 2 * v - left[i][1]]);
        for (let i = 0; i < mid.length - 1; i += 8) {
          const j = Math.min(mid.length - 1, i + 8);
          pane(c, i % 16 ? '#fff0c4' : '#ffe19a', () => {
            for (let q = i; q <= j; q++) c.lineTo(...left[q]);
            for (let q = j; q >= i; q--) c.lineTo(...right[q]);
          }, 0.36);
        }
      });
    /** The name on a scroll of milk glass, 33 wide, with folded ends. */
    const scroll = (pen: Pen, v: number, w: number, h: number, size: number) => {
      pen.mark(0, v, (c) => {
        const bow = (x: number) => ((x / w) * 2) ** 2 * 1.5;
        for (const s of [-1, 1]) {
          pane(c, '#e6cf95', () => ([[s * (w / 2 - 2.6), -h / 2 + 3], [s * (w / 2 + 3.4), -h / 2 + 3.6], [s * (w / 2 + 1.7), 1.8], [s * (w / 2 + 3.4), h / 2 + 3.4], [s * (w / 2 - 2.6), h / 2 + 2.6]] as Pt[]).forEach((p) => c.lineTo(...p)), 0.55);
        }
        c.beginPath();
        for (let x = -w / 2; x <= w / 2 + 0.01; x += w / 24) c.lineTo(x, -h / 2 + bow(x));
        for (let x = w / 2; x >= -w / 2 - 0.01; x -= w / 24) c.lineTo(x, h / 2 + bow(x));
        c.closePath();
        c.fillStyle = MILK;
        c.fill();
        c.strokeStyle = LEAD;
        c.lineWidth = 0.75;
        c.stroke();
      });
      // The letters follow the scroll's bow.
      const text = 'VETRALUNE';
      const step = (w - 4.4) / text.length;
      [...text].forEach((ch, i) => {
        const x = (i - (text.length - 1) / 2) * step;
        const lift = ((x / w) * 2) ** 2 * 1.5;
        pen.word(ch, pen.panel === 'back' ? -x : x, v + lift, size, i ? '#241a3d' : RUBY, { ...CARVED, stroke: i ? '#241a3d' : RUBY, strokeW: 0.24, rot: (x / w) * 0.18 });
      });
    };

    for (const pen of k.body) {
      const back = pen.panel === 'back';
      pen.fill(COBALT);
      if (back) {
        whole(pen, (c) => {
          c.translate(0, 39.4);
          wheel(c, 24, [14.6, 21, 29, 60], (i, j) => [[SKY, COBALT], [COBALT, VIOLET], [VIOLET, COBALT]][j][i % 2]);
        });
        hills(pen);
        whole(pen, (c) => {
          c.translate(0, 39.4);
          // The rose: a ruby heart, twelve petals, twelve lights and a jewelled rim.
          circle(c, 0, 0, 15.1, LEAD);
          wheel(c, 36, [12.9, 14.6], (i) => [AMBER, RUBY, AMBER, COBALT][i % 4], 0.36);
          circle(c, 0, 0, 12.9, LEAD);
          for (let i = 0; i < 12; i++) {
            c.save();
            c.rotate((i / 12) * Math.PI * 2);
            pane(c, i % 2 ? COBALT : VIOLET, () => {
              c.moveTo(0, -3);
              c.lineTo(2.1, -8.2);
              c.arc(0, -8.4, 2.12, 0, Math.PI, true);
            });
            pane(c, i % 2 ? SKY : RUBY, () => {
              c.moveTo(0, -4.6);
              c.lineTo(1.05, -7.8);
              c.arc(0, -8.2, 1.12, 0, Math.PI, true);
            }, 0.34);
            c.rotate(Math.PI / 12);
            pane(c, i % 2 ? AMBER : '#ffd45c', () => c.arc(0, -11, 1.55, 0, Math.PI * 2), 0.36);
            c.restore();
          }
          for (let i = 0; i < 6; i++) {
            c.save();
            c.rotate((i / 6) * Math.PI * 2);
            pane(c, i % 2 ? AMBER : '#ffc94a', () => {
              c.moveTo(0, 0);
              c.quadraticCurveTo(2, -1.8, 0, -4);
              c.quadraticCurveTo(-2, -1.8, 0, 0);
            }, 0.34);
            c.restore();
          }
          pane(c, RUBY, () => c.arc(0, 0, 1.3, 0, Math.PI * 2), 0.4);
        });
      } else {
        whole(pen, (c) => {
          c.translate(0, 45);
          wheel(c, 28, [6.4, 11.4, 19, 28, 38, 66], (i, j) => [
            [AMBER, '#ffd45c'], ['#ff7a2a', AMBER], [RUBY, '#ff7a2a'], [VIOLET, RUBY], [COBALT, SKY],
          ][j][i % 2]);
          pane(c, '#fff2b0', () => c.arc(0, 0, 6.4, 0, Math.PI * 2), 0.5);
          pane(c, '#ffe06a', () => c.arc(0, 0, 4.4, 0, Math.PI * 2), 0.4);
        });
        hills(pen);
        road(pen);
      }
      // The lead down the side seams holds front and back together.
      pen.sides(LEAD, 0.55, 0);
      pen.facets(0.06).collar(LEAD, AMBER);
    }
    zip(k, LEAD, 'rgba(255,255,255,.35)');
    scroll(k.front, 23.6, 32, 7.8, 5.4);
    scroll(k.back, 15, 33, 8, 5.6);
    k.back.box(LEAD, 0, 58, 17, 4, 0.3).word('LEADWYN', 0, 58, 2.5, MILK, { ...GEO, gap: 0.2, fit: 14.4 });
    pockets(k, 'rgba(15,8,30,.5)');
    for (const s of k.sleeves) {
      const left = s === k.sleeveL;
      s.fill(LEAD);
      whole(s, (c) => {
        // A row of tall windows round the arm, over a band of small lights.
        const w = 6;
        for (let i = -5; i <= 5; i++) {
          const set = [[COBALT, SKY], [RUBY, '#ff7a2a'], [VIOLET, COBALT], [GREEN, '#7dbb35']][(i + 20 + (left ? 0 : 1)) % 4];
          c.save();
          c.translate(i * w, 0);
          pane(c, mix(set[0], LEAD, 0.35), () => c.rect(-w / 2, -4, w, 28), 0.4);
          pane(c, set[0], () => {
            c.moveTo(-w / 2 + 0.5, 22.6);
            c.lineTo(-w / 2 + 0.5, 8);
            c.quadraticCurveTo(-w / 2 + 0.6, 4.4, 0, 2.2);
            c.quadraticCurveTo(w / 2 - 0.6, 4.4, w / 2 - 0.5, 8);
            c.lineTo(w / 2 - 0.5, 22.6);
          });
          for (const [v, color] of [[8.4, AMBER], [19.6, set[1]]] as const) pane(c, color, () => ([[0, v - 2.5], [1.7, v], [0, v + 2.5], [-1.7, v]] as Pt[]).forEach((p) => c.lineTo(...p)), 0.36);
          c.restore();
        }
        for (let i = -14; i <= 14; i++) pane(c, [AMBER, RUBY, '#ffd45c', SKY][(i + 28) % 4], () => c.rect(i * 2.1 - 1.05, 23.6, 2.1, 2.1), 0.36);
      });
      s.facets(0.06).box(LEAD, 3, 14, 16.4, 5, 0.5).box(MILK, 3, 14, 15.2, 3.8, 0.3).word('VETRALUNE', 3, 14, 3, '#241a3d', { ...CARVED, fit: 12.6, stroke: '#241a3d', strokeW: 0.16 });
      hem(s, LEAD, 3.8);
      hem(s, AMBER, 0.6, 2.4);
    }
    for (const l of k.legs) {
      l.fill('#1d1733').facets(0.1);
      thigh(l, 'VETRALUNE', MILK, 4.8, 22.6, 1.4, { ...CARVED, fit: 18.6, stroke: MILK, strokeW: 0.2 });
      l.band(LEAD, 34.2, 48);
      whole(l, (c) => {
        for (let i = -6; i <= 6; i++) {
          c.save();
          c.translate(i * 4.6, 38);
          pane(c, i % 2 ? COBALT : VIOLET, () => c.rect(-2.3, -3.2, 4.6, 6.4), 0.4);
          pane(c, [RUBY, AMBER, GREEN][(i + 12) % 3], () => ([[0, -2.8], [1.9, 0], [0, 2.8], [-1.9, 0]] as Pt[]).forEach((p) => c.lineTo(...p)), 0.4);
          c.restore();
        }
      });
      l.band(AMBER, 41.9, 42.4);
    }
    seat(k);
  },
};

// ---- Knit ----

/** Letters for knitting, five stitches wide and nine rows tall. */
const LETTERS: Record<string, string[]> = {
  G: ['.###.', '#...#', '#....', '#....', '#.###', '#...#', '#...#', '#...#', '.###.'],
  A: ['..#..', '.#.#.', '.#.#.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  R: ['####.', '#...#', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#', '#...#'],
  N: ['#...#', '##..#', '##..#', '#.#.#', '#.#.#', '#.#.#', '#..##', '#..##', '#...#'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '.#.#.', '.#.#.', '..#..'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#.#..', '#..#.', '#..#.', '#...#'],
};

/** A knitting chart: which stitches of a w × h block take the second yarn. */
class Chart {
  private readonly on = new Set<number>();
  constructor(
    readonly w: number,
    readonly h: number,
  ) {}
  set(x: number, y: number): this {
    this.on.add(Math.round(y) * 256 + Math.round(x));
    return this;
  }
  has(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.on.has(y * 256 + x);
  }
  line(x0: number, y0: number, x1: number, y1: number): this {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n);
    return this;
  }
  rows(x: number, y: number, rows: string[]): this {
    rows.forEach((row, j) => [...row].forEach((ch, i) => ch === '#' && this.set(x + i, y + j)));
    return this;
  }
}

const knit: PlayerKitArt = {
  id: 'knit',
  draw(k) {
    const RED = '#c5202e';
    const CREAM = '#f7eeda';
    const PINE = '#14503f';
    const GOLD = '#f0b542';
    const SKY = '#8fc7d8';
    const [SW, SH] = [0.64, 0.6];

    // The eight-petalled rose of northern mittens: a rhombus in every eighth.
    const rose = new Chart(17, 17);
    for (let b = 1; b <= 4; b++) for (let a = b + 1; a <= b + 4; a++) for (const sx of [-1, 1]) for (const sy of [-1, 1]) rose.set(8 + sx * a, 8 + sy * b).set(8 + sx * b, 8 + sy * a);
    // Small snow star between the roses.
    const star = new Chart(7, 7).line(3, 0, 3, 6).line(0, 3, 6, 3).line(1, 1, 5, 5).line(5, 1, 1, 5);
    // A bicycle, 23 stitches long.
    const ring = ['..#####..', '.#.....#.', '#.......#', '#.......#', '#...#...#', '#.......#', '#.......#', '.#.....#.', '..#####..'];
    const bike = new Chart(23, 14).rows(0, 5, ring).rows(14, 5, ring).line(4, 9, 10, 9).line(4, 9, 8, 3).line(8, 1, 10, 9).line(8, 3, 15, 3).line(10, 9, 15, 4).line(15, 1, 18, 9).line(15, 1, 18, 1).set(18, 2).line(6, 0, 9, 0).line(9, 9, 11, 9).line(10, 8, 10, 10);
    const heart = new Chart(5, 5).rows(0, 0, ['.#.#.', '#####', '#####', '.###.', '..#..']);
    const name = 'GARNVIKA';
    const long = [...name].reduce((s, ch) => s + LETTERS[ch][0].length + 1, -1);
    const written = new Chart(long, 9);
    let at = 0;
    for (const ch of name) {
      written.rows(at, 0, LETTERS[ch]);
      at += LETTERS[ch][0].length + 1;
    }

    const mod = (a: number, n: number) => ((a % n) + n) % n;
    /** A row of motifs centred on the middle line. */
    const motif = (chart: Chart, every: number, i: number, j: number, shift = 0) => chart.has(mod(i + Math.floor(chart.w / 2) + shift, every), j);
    /** One band of the pattern: how many rows, its ground, and what is knitted into it. */
    interface Band { rows: number; draw(i: number, j: number): string }
    const plain = (rows: number, color: string): Band => ({ rows, draw: () => color });
    const lice = (rows: number, ground: string, spot: string): Band => ({ rows, draw: (i, j) => (j % 4 === 1 && mod(i + (j % 8 === 1 ? 0 : 3), 6) === 0 ? spot : ground) });
    const zigzag = (ground: string, line: string): Band => ({ rows: 5, draw: (i, j) => (Math.abs(mod(i, 8) - 4) === j ? line : ground) });
    const teeth = (up: string, down: string): Band => ({ rows: 3, draw: (i, j) => (Math.abs(mod(i, 6) - 3) >= 3 - j ? down : up) });
    const checks = (a: string, b: string): Band => ({ rows: 2, draw: (i, j) => (mod(i + j, 2) ? a : b) });
    const roses = (ground: string, yarn: string, small: string): Band => ({
      rows: 21,
      draw: (i, j) => (motif(rose, 26, i, j - 2) ? yarn : motif(star, 26, i, j - 7, 13) ? small : ground),
    });
    const bikes: Band = {
      rows: 18,
      draw: (i, j) => (motif(bike, 32, i, j - 2) ? (mod(Math.floor((i + 16) / 32), 2) ? PINE : RED) : motif(heart, 32, i, j - 6, 16) ? GOLD : CREAM),
    };

    /** Knits a panel from the bands, top to bottom; `over` can put another yarn on a stitch. */
    const cast = (pen: Pen, from: number, bands: Band[], over?: (i: number, j: number, x: number, v: number) => string | null) => {
      const rows: { band: Band; j: number }[] = [];
      for (const band of bands) for (let j = 0; j < band.rows; j++) rows.push({ band, j });
      const long = Math.ceil((pen.region.long - from) / SH);
      // The last yarn goes on to the end of the cloth.
      for (let j = 0; rows.length < long; j++) rows.push({ band: bands[bands.length - 1], j });
      whole(pen, (c) => {
        const n = Math.ceil(pen.region.half / SW) + 1;
        rows.forEach(({ band, j }, row) => {
          const v = from + row * SH;
          if (v > pen.region.long) return;
          for (let i = -n; i <= n; i++) {
            const x = i * SW;
            const color = over?.(i, row, x, v) ?? band.draw(i, j);
            // One stitch: two leaves leaning together, darker in the gap.
            c.fillStyle = mix(color, '#140a10', 0.34);
            c.fillRect(x - SW / 2 - 0.01, v - 0.01, SW + 0.02, SH + 0.02);
            for (const s of [-1, 1]) {
              c.fillStyle = s < 0 ? color : mix(color, '#140a10', 0.07);
              c.beginPath();
              c.moveTo(x + s * SW * 0.03, v + SH * 1.12);
              c.lineTo(x + s * SW * 0.03, v + SH * 0.62);
              c.quadraticCurveTo(x + s * SW * 0.16, v + SH * 0.02, x + s * SW * 0.47, v - SH * 0.12);
              c.lineTo(x + s * SW * 0.47, v + SH * 0.42);
              c.quadraticCurveTo(x + s * SW * 0.32, v + SH * 0.84, x + s * SW * 0.03, v + SH * 1.12);
              c.fill();
            }
          }
        });
      });
    };
    const letters = (row0: number) => (i: number, row: number) => (written.has(i + Math.floor(long / 2), row - row0) ? CREAM : null);
    /** A plain knitted rib down each side seam, where the pattern of front and back would clash. */
    const seam = (x: number, v: number) => {
      const d = seamAt(v) - Math.abs(x);
      return d < 1.7 ? (d < 0.9 ? PINE : CREAM) : null;
    };
    const yoke = [plain(3, PINE), lice(8, PINE, SKY), zigzag(PINE, CREAM), plain(1, PINE), teeth(PINE, CREAM), plain(1, CREAM), checks(RED, CREAM)];
    const height = (bands: Band[]) => bands.reduce((s, b) => s + b.rows, 0);

    const pattern = (pen: Pen, bands: Band[], over: (i: number, j: number, x: number, v: number) => string | null) => cast(pen.fill(PINE), pen.panel === 'back' ? 0 : 0.6, bands, over);
    // Front, from the neck: yoke, the name on red, the bicycles, the roses.
    {
      const chest: Band = { rows: 27, draw: (i, j) => (j < 8 || j > 20 ? lice(27, RED, CREAM).draw(i, j) : RED) };
      const bands = [...yoke, chest, checks(CREAM, RED), plain(1, CREAM), bikes, plain(1, CREAM), checks(PINE, CREAM), roses(PINE, CREAM, RED), checks(CREAM, PINE), plain(6, RED)];
      const word = letters(height(yoke) + 10);
      pattern(k.front, bands, (i, row, x, v) => seam(x, v) ?? word(i, row));
    }
    {
      const chest: Band = { rows: 19, draw: (i, j) => (j < 3 || j > 15 ? lice(19, RED, CREAM).draw(i, j) : RED) };
      const bands = [...yoke, chest, checks(CREAM, RED), plain(1, CREAM), bikes, plain(1, CREAM), checks(PINE, CREAM), roses(PINE, CREAM, RED), checks(CREAM, PINE), lice(14, RED, CREAM)];
      const word = letters(height(yoke) + 5);
      // The back is seen from behind: the letters run the other way.
      pattern(k.back, bands, (i, row, x, v) => seam(x, v) ?? word(-i, row));
    }
    for (const pen of k.body) pen.facets(0.05).collar(RED, CREAM);
    zip(k, PINE, 'rgba(255,255,255,.45)');
    /** A sewn-in label. */
    const label = (pen: Pen, x: number, v: number, w: number, text: string, size: number, color = CREAM, ink = PINE) => {
      pen.box('rgba(20,8,12,.35)', x + 0.15, v + 0.25, w, size * 2, 0.2).box(color, x, v, w, size * 2, 0.2);
      for (const s of [-1, 1]) pen.box(ink, x + s * (w / 2 - 0.45), v, 0.14, size * 1.5);
      pen.word(text, x, v, size, ink, { ...GEO, gap: 0.12, fit: w - 2.2 });
    };
    label(k.front, 9.4, 11.4, 10.4, 'VOTTELUND', 1.5);
    label(k.back, 0, 57.4, 17, 'VOTTELUND', 2.2);
    pockets(k, 'rgba(20,8,12,.42)');
    for (const s of k.sleeves) {
      cast(s, 0, [lice(13, RED, CREAM), checks(CREAM, RED), plain(1, CREAM), checks(PINE, CREAM), roses(PINE, CREAM, RED), checks(CREAM, PINE), plain(1, CREAM), teeth(CREAM, RED), { rows: 14, draw: (i) => (mod(i, 4) < 2 ? RED : '#a51724') }]);
      s.facets(0.05);
    }
    for (const l of k.legs) {
      l.fill(PINE).facets(0.09);
      thigh(l, 'GARNVIKA', CREAM, 4.8, 21.4, 1.4, { ...GEO, weight: 800, gap: 0.06, fit: 17.4 });
      cast(l, 33.2, [checks(PINE, CREAM), teeth(PINE, CREAM), plain(1, CREAM), zigzag(RED, CREAM), plain(1, CREAM), { rows: 10, draw: (i) => (mod(i, 4) < 2 ? RED : '#a51724') }]);
    }
    seat(k);
  },
};

// ---- Kintsugi ----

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

export const CRAFT_KITS: PlayerKitArt[] = [comic, octopus, glass, knit, kintsugi];
