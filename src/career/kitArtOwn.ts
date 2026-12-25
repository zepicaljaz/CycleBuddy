import { circle, GEO, HEAVY, hem, type KitArt, mix, NARROW, pockets, type Pt, ramp, seamText, seat, shape, SLAB, thigh, zip } from './kitArt';
import type { Pen, WordStyle } from './kitPen';

/*
 * World Tour kits with no real jersey behind them: each one draws what its team's name says.
 * Same cloth, same pens and same level of detail as kitArt.ts.
 */

type Draw = (c: CanvasRenderingContext2D) => void;
const mirror = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [-x, y]);
const path = (c: CanvasRenderingContext2D, pts: Pt[]) => {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
};
/** Repeatable 0..1 noise. */
const rnd = (i: number) => {
  const h = Math.sin(i * 91.7 + 4.1) * 43758.5;
  return h - Math.floor(h);
};

// ---- Emblems, drawn about their own centre in cm. ----

/** North Fuel: an oil drop with the north star in it. */
const drop = (body: string, star: string): Draw => (c) => {
  c.fillStyle = body;
  c.beginPath();
  c.moveTo(0, -4.6);
  c.bezierCurveTo(1.2, -2, 3.3, -0.6, 3.3, 1.7);
  c.arc(0, 1.7, 3.3, 0, Math.PI);
  c.bezierCurveTo(-3.3, -0.6, -1.2, -2, 0, -4.6);
  c.fill();
  shape(c, star, [[0, -1.7], [0.55, 1.1], [2.5, 1.7], [0.55, 2.3], [0, 4.3], [-0.55, 2.3], [-2.5, 1.7], [-0.55, 1.1]]);
};

/** Gold Hour: a watch dial at ten past ten, radius 10. */
const dial = (face: string, gold: string, pale: string): Draw => (c) => {
  circle(c, 0, 0, 10.4, 'rgba(60,36,6,.45)');
  circle(c, 0, 0, 10, pale);
  circle(c, 0, 0, 9.5, gold);
  circle(c, 0, 0, 9.1, face);
  for (let i = 0; i < 60; i++) {
    c.save();
    c.rotate((i * Math.PI) / 30);
    c.fillStyle = i % 5 ? gold : pale;
    if (i % 5) c.fillRect(-0.06, -8.7, 0.12, 0.65);
    else c.fillRect(i % 15 ? -0.24 : -0.42, -8.7, i % 15 ? 0.48 : 0.84, i % 15 ? 1.9 : 2.5);
    c.restore();
  }
  // Small seconds.
  circle(c, 0, 4, 2, gold);
  circle(c, 0, 4, 1.8, mix(face, '#ffffff', 0.08));
  const hand = (turn: number, long: number, wide: number, color: string) => {
    c.save();
    c.rotate(turn);
    shape(c, color, [[-wide * 0.5, 1.4], [-wide, -long * 0.62], [0, -long], [wide, -long * 0.62], [wide * 0.5, 1.4]]);
    c.restore();
  };
  hand(-Math.PI / 3 + 0.09, 5, 0.55, pale);
  hand(Math.PI / 3, 7.4, 0.42, pale);
  circle(c, 0, 0, 0.8, gold);
  c.save();
  c.translate(0, 4);
  c.rotate(2.4);
  c.fillStyle = pale;
  c.fillRect(-0.08, -1.6, 0.16, 2);
  c.restore();
};

/** Credit Rouge: the fine-line rosette of a banknote, radius 9.4. */
const rosette = (ground: string, line: string, monogram = true): Draw => (c) => {
  circle(c, 0, 0, 9.4, line);
  circle(c, 0, 0, 9, ground);
  c.strokeStyle = line;
  c.lineJoin = 'round';
  const ring = (r: number, wave: number, petals: number, turn: number, width: number) => {
    c.lineWidth = width;
    c.beginPath();
    for (let i = 0; i <= 240; i++) {
      const a = (i / 240) * Math.PI * 2;
      const q = r + wave * Math.cos(petals * a + turn);
      if (i) c.lineTo(q * Math.cos(a), q * Math.sin(a));
      else c.moveTo(q * Math.cos(a), q * Math.sin(a));
    }
    c.closePath();
    c.stroke();
  };
  for (let i = 0; i < 6; i++) ring(6.5, 1.9, 12, (i * Math.PI) / 3, 0.13);
  ring(8.55, 0.16, 48, 0, 0.12);
  if (!monogram) return;
  circle(c, 0, 0, 4.5, line);
  circle(c, 0, 0, 4.15, ground);
  c.fillStyle = line;
  c.font = '700 50px Rockwell, "Avenir Next", serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.scale(0.092, 0.1);
  c.fillText('CR', 0, 3);
};

/** Nordic Jet: a jet from above, nose up, about 8 cm long. */
const jet = (color: string): Draw => (c) => {
  const half: Pt[] = [[0, -4.4], [0.55, -2.8], [0.6, -0.9], [4, 1.9], [4, 2.7], [0.62, 1.5], [0.5, 3], [1.7, 3.9], [1.7, 4.4], [0, 4]];
  shape(c, color, [...half, ...mirror(half).reverse()]);
};

/** Iberia Sun: an orange cut in half. */
const orange = (skin: string, flesh: string): Draw => (c) => {
  circle(c, 0, 0, 2.6, skin);
  circle(c, 0, 0, 2.2, flesh);
  c.fillStyle = skin;
  for (let i = 0; i < 8; i++) {
    c.save();
    c.rotate((i * Math.PI) / 4 + 0.2);
    c.beginPath();
    c.moveTo(0, -0.45);
    c.lineTo(0.55, -1.7);
    c.quadraticCurveTo(0, -2.1, -0.55, -1.7);
    c.closePath();
    c.fill();
    c.restore();
  }
};

/** Alpine Post: a stamp with torn edges, 13 by 15 cm. */
const stamp = (paper: string, ink: string, sky: string): Draw => (c) => {
  const [w, h] = [6.5, 7.5];
  const teeth = (color: string, dx: number, dy: number) => {
    c.fillStyle = color;
    c.beginPath();
    c.rect(-w + dx, -h + dy, w * 2, h * 2);
    for (const [n, len, across] of [[10, w, true], [12, h, false]] as const) {
      for (let i = 0; i < n; i++) {
        const at = -len + ((i + 0.5) * 2 * len) / n;
        for (const s of [-1, 1]) {
          const x = (across ? at : s * w) + dx;
          const y = (across ? s * h : at) + dy;
          c.moveTo(x + 0.4, y);
          c.arc(x, y, 0.4, 0, Math.PI * 2, true);
        }
      }
    }
    c.fill('evenodd');
  };
  teeth('rgba(60,30,20,.3)', 0.35, 0.45);
  teeth(paper, 0, 0);
  c.fillStyle = ink;
  c.fillRect(-5.3, -6.3, 10.6, 12.6);
  c.fillStyle = sky;
  c.fillRect(-4.9, -5.9, 9.8, 9.3);
  circle(c, 2.3, -3.4, 1.35, '#ffd98a');
  shape(c, mix(ink, '#1c2c5c', 0.75), [[-4.9, 1.2], [-3.2, -1], [-2, 0.2], [1.6, -2.6], [4.9, 0.8], [4.9, 3.4], [-4.9, 3.4]]);
  shape(c, '#24356b', [[-4.9, 3.4], [-1.2, -4.1], [0.9, -0.6], [1.8, -1.6], [4.9, 3.4]]);
  shape(c, '#ffffff', [[-1.2, -4.1], [-2.7, -1.1], [-1.7, -1.7], [-1.1, -0.6], [-0.4, -1.6], [0.6, -1.1]]);
  shape(c, '#ffffff', [[1.8, -1.6], [1.1, -0.8], [1.8, -0.5], [2.5, -0.5]]);
  c.fillStyle = paper;
  c.font = '800 40px "Avenir Next", "Helvetica Neue", Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.scale(0.041, 0.041);
  c.fillText('ALPINE  22', 0, 120);
};

/** The wavy lines a post office runs over a stamp. */
const postmark = (ink: string): Draw => (c) => {
  c.strokeStyle = ink;
  c.lineWidth = 0.3;
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    for (let x = 0; x <= 12; x += 0.4) {
      const y = -2.6 + i * 1.3 + Math.sin(x * 1.05) * 0.42;
      if (x) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
    c.stroke();
  }
  for (const r of [3.5, 2.5]) {
    c.beginPath();
    c.arc(-3.5, 0, r, 0, Math.PI * 2);
    c.stroke();
  }
  c.fillStyle = ink;
  c.font = '800 40px "Avenir Next Condensed", Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.translate(-3.5, 0);
  c.scale(0.034, 0.034);
  c.fillText('25 XII', 0, 2);
};

/** Dutch Wind: a mill's four sails, `long` cm each: a spar, and a lattice on one side of it. */
const sails = (spar: string, cloth: string, lattice: string, long: number, turn: number): Draw => (c) => {
  const w = long * 0.24;
  for (let i = 0; i < 4; i++) {
    c.save();
    c.rotate(turn + (i * Math.PI) / 2);
    c.fillStyle = cloth;
    c.fillRect(0, -long, w, long * 0.8);
    c.strokeStyle = lattice;
    c.lineWidth = long * 0.0105;
    for (let k = 0; k <= 10; k++) {
      path(c, [[-w * 0.22, -long + (k * long * 0.8) / 10], [w, -long + (k * long * 0.8) / 10]]);
      c.stroke();
    }
    for (const f of [0.36, 0.68, 1]) {
      path(c, [[w * f, -long], [w * f, -long * 0.2]]);
      c.stroke();
    }
    shape(c, spar, [[-long * 0.026, 0], [-long * 0.015, -long * 1.03], [long * 0.015, -long * 1.03], [long * 0.026, 0]]);
    c.restore();
  }
  circle(c, 0, 0, long * 0.06, spar);
  circle(c, 0, 0, long * 0.028, cloth);
};

/** Delft tiles over a limb or a band: blue painting on white, `size` cm a tile. */
function tiles(pen: Pen, size: number, from: number, to: number, blue: string, white: string, motif: (i: number) => Draw): void {
  pen.band(white, from, to);
  pen.mark(0, from, (c) => {
    c.beginPath();
    c.rect(-40, 0, 80, to - from);
    c.clip();
    const n = Math.ceil(30 / size);
    const rows = Math.ceil((to - from) / size);
    for (let row = 0; row < rows; row++) {
      for (let col = -n; col <= n; col++) {
        const x = col * size;
        const y = (row + 0.5) * size;
        const tint = rnd(row * 37 + col * 11 + 60);
        c.fillStyle = tint > 0.5 ? `rgba(80,130,210,${((tint - 0.5) * 0.24).toFixed(3)})` : `rgba(255,255,255,${(tint * 0.3).toFixed(3)})`;
        c.fillRect(x - size / 2, y - size / 2, size, size);
        c.save();
        c.translate(x, y);
        c.scale(size / 10, size / 10);
        motif(row * 5 + col + 40)(c);
        // The corner flourish every Delft tile has: four of them meet as a small flower.
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) shape(c, blue, [[sx * 5, sy * 5], [sx * 3, sy * 5], [sx * 3.9, sy * 4.4], [sx * 3.2, sy * 3.2], [sx * 4.4, sy * 3.9], [sx * 5, sy * 3]]);
        c.restore();
      }
    }
    c.strokeStyle = 'rgba(40,70,130,.45)';
    c.lineWidth = 0.16;
    for (let col = -n; col <= n + 1; col++) (path(c, [[(col - 0.5) * size, 0], [(col - 0.5) * size, to - from]]), c.stroke());
    for (let row = 0; row <= rows; row++) (path(c, [[-40, row * size], [40, row * size]]), c.stroke());
  });
}

const tulip = (blue: string): Draw => (c) => {
  shape(c, blue, [[-1.9, -3.4], [-0.9, -2.2], [0, -3.7], [0.9, -2.2], [1.9, -3.4], [1.7, -0.9], [0, 0.3], [-1.7, -0.9]]);
  c.fillStyle = blue;
  c.fillRect(-0.2, 0, 0.4, 3.6);
  shape(c, blue, [[0, 3.2], [-2.3, 0.4], [-1.6, 2.6]]);
  shape(c, blue, [[0, 3.2], [2.3, 0.4], [1.6, 2.6]]);
};
const mill = (blue: string, white: string): Draw => (c) => {
  shape(c, blue, [[-1.6, 3.8], [-1, -0.6], [0, -1.6], [1, -0.6], [1.6, 3.8]]);
  c.save();
  c.translate(0, -0.7);
  sails(blue, white, blue, 3.3, 0.5)(c);
  c.restore();
};

/** The team's name along the outside of a thigh, one word above the other, clear of the hip's fold. */
function thighs(pen: Pen, first: string, second: string, color: string, o: WordStyle): void {
  thigh(pen, first, color, 4.4, 25.6, 3.2, { ...o, fit: 16 });
  thigh(pen, second, color, 4.4, 25.6, -1.2, { ...o, fit: 16 });
}

/** Slanted airmail stripes between two v. */
function airmail(pen: Pen, from: number, to: number, paper: string, colors: [string, string]): void {
  pen.band(paper, from, to);
  const lean = (to - from) * 0.75;
  for (let i = -9; i <= 9; i++) {
    const x = i * 5.4;
    pen.mark(0, 0, (c) => shape(c, colors[((i % 2) + 2) % 2], [[x, to], [x + lean, from], [x + lean + 3.1, from], [x + 3.1, to]]));
  }
}

export const OWN_KITS: KitArt[] = [
  {
    team: 'northfuel',
    idea: 'Northern lights over a black oil field. The emblem is an oil drop with the north star in it.',
    draw(k) {
      const K = '#0f1419';
      const G = '#3df58e';
      const LIGHT: [number, string][] = [[0, 'rgba(20,64,110,0)'], [0.3, 'rgba(22,86,120,.5)'], [0.6, 'rgba(18,150,136,.78)'], [0.86, 'rgba(38,222,140,.95)'], [1, '#8bffc0']];
      /** One curtain of light: narrow rays standing on a wavy line, brightest at their foot. */
      const curtain = (pen: Pen, line: (x: number) => number, long: number, seed: number) =>
        pen.mark(0, 0, (c) => {
          // The back is stored mirrored, so the wave runs on round the side seams.
          const side = pen.panel === 'back' ? -1 : 1;
          const w = 0.42;
          for (let x = -29; x < 29; x += w) {
            const i = Math.round((x + 29) / w) + seed;
            const foot = line(x * side);
            const top = foot - long * (0.62 + 0.24 * Math.sin(x * side * 0.5 + seed) + 0.34 * rnd(i));
            const g = c.createLinearGradient(0, top, 0, foot);
            for (const [t, color] of LIGHT) g.addColorStop(t, color);
            c.fillStyle = g;
            c.globalAlpha = 0.72 + 0.28 * rnd(i + 500);
            c.fillRect(x, top, w + 0.04, foot - top);
          }
          c.globalAlpha = 1;
          c.strokeStyle = 'rgba(190,255,220,.9)';
          c.lineWidth = 0.22;
          c.beginPath();
          for (let x = -29; x <= 29; x += 0.5) if (x > -29) c.lineTo(x, line(x * side)); else c.moveTo(x, line(x * side));
          c.stroke();
        });
      const dark = (_x: number, _v: number, r: number) => mix('#0b0f13', '#1c252d', r);
      for (const pen of k.body) {
        pen.fill(K).mosaic(dark);
        curtain(pen, (x) => 40.5 + 3.6 * Math.sin(x * 0.2 - 1.2) + 1.3 * Math.sin(x * 0.47 + 2), 13, 40);
        curtain(pen, (x) => 51 + 3.6 * Math.sin(x * 0.17 + 0.9) + 1.2 * Math.sin(x * 0.52), 15, 200);
        for (let i = 0; i < 34; i++) pen.mark(-20 + rnd(i + 9) * 40, 3 + rnd(i + 50) * 25, (c) => circle(c, 0, 0, 0.09 + rnd(i + 90) * 0.15, 'rgba(235,250,255,.8)'));
        pen.facets(0.14).collar(K, G);
      }
      const word = (pen: Pen, v: number, s: number) => pen.word('NORTH', 0, v, 6.4 * s, '#ffffff', { ...HEAVY, wide: 1.1, gap: 0.05 }).word('FUEL', 0, v + 5.4 * s, 4.6 * s, G, { ...HEAVY, wide: 1.1, gap: 0.3 });
      word(k.front, 21.4, 0.94);
      k.front.mark(-9.6, 13, drop(G, K), 0.62).word('FJORD OIL', 9.4, 13.4, 1.9, '#ffffff', NARROW).line(G, 0.35, [[5.6, 15], [13.2, 15]]);
      k.back.mark(0, 10.8, drop(G, K), 0.92);
      word(k.back, 19.6, 1.06);
      k.back.word('FJORD OIL', 0, 58.4, 2.6, '#ffffff', { ...HEAVY, gap: 0.06 });
      zip(k, '#05080a', 'rgba(61,245,142,.5)');
      pockets(k, 'rgba(0,0,0,.4)');
      for (const s of k.sleeves) {
        s.fill(K).mosaic(dark);
        curtain(s, (x) => 25.4 + 1.3 * Math.sin(x * 0.4), 10, 90);
        s.facets(0.14).word('NORTH FUEL', 3, 11.4, 2.5, '#ffffff', { ...HEAVY, fit: 13 });
        hem(s, G, 1.3);
      }
      for (const l of k.legs) {
        l.fill('#0d1115').facets(0.07);
        curtain(l, (x) => 40.6 + 1.1 * Math.sin(x * 0.36), 9, 300);
        l.facets(0.1);
        thighs(l, 'NORTH', 'FUEL', '#ffffff', {});
      }
      seat(k);
    },
  },
  {
    team: 'goldhour',
    idea: 'A Swiss watch. Brushed gold cloth, a black dial at ten past ten, and a minute track on the cuffs and shorts.',
    draw(k) {
      const K = '#17130e';
      const G = '#c9a050';
      const L = '#f6e3b0';
      for (const pen of k.body) {
        const hub = pen.panel === 'back' ? 29 : 25;
        // Brushed metal catches the light in opposite wedges round the dial.
        pen.fill(G).mosaic((x, v, r) => {
          const a = Math.atan2(v - hub, x);
          return ramp([[0, '#94692a'], [0.35, '#b98a3c'], [0.7, '#d6b062'], [1, '#f0d592']], 0.5 + 0.42 * Math.cos(2 * a - 1.1) + (r - 0.5) * 0.3);
        });
        pen.mark(0, hub, (c) => {
          c.strokeStyle = 'rgba(70,44,10,.2)';
          c.lineWidth = 0.14;
          for (let i = 0; i < 72; i++) {
            const a = (i * Math.PI) / 36;
            path(c, [[Math.cos(a) * 10, Math.sin(a) * 10], [Math.cos(a) * 60, Math.sin(a) * 60]]);
            c.stroke();
          }
        });
        pen.facets(0.05).sides(K, 3.4).collar(K, G);
      }
      zip(k, '#5d431a');
      const word = { ...GEO, weight: 500, gap: 0.1 };
      k.front.mark(0, 25, dial(K, G, L), 0.98).word('GOLD HOUR', 0, 40.4, 4.2, K, { ...word, fit: 27 }).word('WATCH CO', 0, 44.6, 2, K, { ...word, gap: 0.3 });
      k.front.word('FALCORA', -9.4, 12, 1.7, K, NARROW).word('SWISS TIMED', 9.4, 12, 1.5, K, NARROW);
      seamText(k, 'WATCH CO', L, 1.8, 40);
      k.back.word('GOLD HOUR', 0, 13.6, 5, K, { ...word, fit: 30 }).mark(0, 29, dial(K, G, L), 1.02);
      pockets(k, 'rgba(60,36,6,.45)');
      k.back.box(K, 0, 52, 17, 3.8).word('WATCH CO', 0, 52, 2.2, L, { ...word, gap: 0.2 });
      /** Minute track: ticks up from a line, every fifth one long. */
      const track = (pen: Pen, v: number, step: number) => {
        pen.band(G, v, v + 0.4);
        for (let i = -40; i <= 40; i++) if (Math.abs(i * step) < 28) pen.box(i % 5 ? G : L, i * step, v - (i % 5 ? 0.7 : 1.1), i % 5 ? 0.16 : 0.42, i % 5 ? 1.4 : 2.2);
      };
      for (const s of k.sleeves) {
        s.fill(K).facets(0.1).word('GOLD HOUR', 3, 12.6, 2.6, G, { ...word, fit: 14 });
        hem(s, G, 2.6);
        track(s, 25, 1.1);
      }
      for (const l of k.legs) {
        l.fill(K).facets(0.08);
        thighs(l, 'GOLD', 'HOUR', G, { ...word });
        track(l, 37.6, 1.1);
        hem(l, G, 1.4);
      }
      seat(k);
    },
  },
  {
    team: 'creditrouge',
    idea: 'A bank from another age. Broad cream stripes on red, and the fine-line rosette printed on banknotes.',
    draw(k) {
      const R = '#c8102e';
      const W = '#f6ead2';
      const D = '#5a0d1e';
      const word = { ...SLAB, gap: 0.03 };
      for (const pen of k.body) {
        pen.fill(R).mosaic((_x, _v, r) => mix('#b80c27', '#d61a38', r));
        for (const x of [-20.4, -13.6, -6.8, 0, 6.8, 13.6, 20.4]) {
          pen.line(W, 2.3, [[x, -2], [x, 63]]);
          for (const s of [-1, 1]) pen.line('rgba(246,234,210,.75)', 0.22, [[x + s * 1.75, -2], [x + s * 1.75, 63]]);
        }
        pen.facets(0.07).collar(D, W);
        const v = pen.panel === 'back' ? 34.2 : 36.8;
        pen.band(W, v - 3.7, v + 3.7).band(D, v - 3.3, v + 3.3);
        // Two waves woven along the edges of the plate, as on a banknote.
        pen.mark(0, v, (c) => {
          c.strokeStyle = 'rgba(246,234,210,.5)';
          c.lineWidth = 0.12;
          for (const s of [-1, 1]) {
            for (let n = 0; n < 4; n++) {
              c.beginPath();
              for (let x = -30; x <= 30; x += 0.25) {
                const y = s * 2.75 + Math.sin(x * 1.5 + (n * Math.PI) / 2) * 0.38;
                if (x > -30) c.lineTo(x, y);
                else c.moveTo(x, y);
              }
              c.stroke();
            }
          }
        });
      }
      zip(k, D, 'rgba(255,240,210,.4)');
      k.front.mark(0, 22.6, rosette(D, W), 0.98).word('CREDIT ROUGE', 0, 36.8, 4, W, { ...word, fit: 29 });
      k.front.box(W, -10.2, 11.6, 7.4, 2.2).word('BANQUE', -10.2, 11.6, 1.6, D, HEAVY).box(W, 10.2, 11.6, 7.4, 2.2).word('MONTVAR', 10.2, 11.6, 1.5, D, HEAVY);
      k.back.mark(0, 19, rosette(D, W), 1.04).word('CREDIT ROUGE', 0, 34.2, 4.3, W, { ...word, fit: 32 }).box(D, 0, 52, 13, 4).word('BANQUE', 0, 52, 2.5, W, { ...word, gap: 0.08 });
      pockets(k);
      for (const s of k.sleeves) {
        s.fill(R).mosaic((_x, _v, r) => mix('#b80c27', '#d61a38', r)).facets(0.05).mark(3, 12.4, rosette(D, W), 0.5);
        hem(s, D, 6.2);
        hem(s, W, 0.5, 6.2);
        s.word('ROUGE', 3, 26.4, 2.7, W, word);
      }
      for (const l of k.legs) {
        l.fill(D).facets(0.12).line(W, 1.9, [[-8, 1], [-8, 47]]).line('rgba(246,234,210,.7)', 0.22, [[-9.5, 1], [-9.5, 47]]).line('rgba(246,234,210,.7)', 0.22, [[-6.5, 1], [-6.5, 47]]);
        thighs(l, 'CREDIT', 'ROUGE', W, { ...word });
        hem(l, R, 3.4);
        hem(l, W, 0.5, 3.4);
      }
      seat(k);
    },
  },
  {
    team: 'nordicjet',
    idea: 'An aircraft in bare metal. Riveted silver panels, a navy wing swept over chest and shoulders, red tail.',
    draw(k) {
      const S = '#b4bfc9';
      const N = '#10264f';
      const R = '#d8202f';
      const metal = (_x: number, v: number, r: number) => ramp([[0, '#94a1ad'], [0.45, '#b2bdc7'], [0.8, '#cdd6dd'], [1, '#e6ecf0']], 0.25 + r * 0.55 + 0.2 * Math.sin(v * 0.16));
      /** Panel seams with a row of rivets beside them. */
      const seams = (pen: Pen, rows: number[], cols: number[], from: number, to: number) => {
        pen.mark(0, 0, (c) => {
          c.strokeStyle = 'rgba(50,66,84,.55)';
          c.lineWidth = 0.17;
          const rivet = (x: number, y: number) => circle(c, x, y, 0.13, 'rgba(50,66,84,.5)');
          for (const v of rows) {
            path(c, [[-30, v], [30, v]]);
            c.stroke();
            for (let x = -29; x < 30; x += 1.15) rivet(x, v + 0.65);
          }
          for (const x of cols) {
            path(c, [[x, from], [x, to]]);
            c.stroke();
            for (let v = from; v < to; v += 1.15) rivet(x + 0.65, v);
          }
        });
      };
      /** A swept band with its point on the centre line: `top` and `end` are where it starts and stops there. */
      const wing = (pen: Pen, color: string, top: number, end: number) => pen.poly(color, [[-32, top + 32], [0, top], [32, top + 32], [32, end + 32], [0, end], [-32, end + 32]]);
      for (const pen of k.body) {
        pen.fill(S).mosaic(metal);
        seams(pen, [9, 46.5, 56], [-18, -9.4, 9.4, 18], -2, 63);
        wing(pen, '#ffffff', 11.4, 36.6);
        wing(pen, N, 12, 31);
        wing(pen, R, 32.2, 35.8);
        pen.facets(0.07).collar(N, R);
      }
      zip(k, '#6b7886');
      const word = { ...HEAVY, italic: true, gap: 0.03 };
      k.front.mark(0, 19.2, jet('#ffffff'), 0.72).word('NORDIC JET', 0, 26.6, 4.2, '#ffffff', { ...word, fit: 24 });
      k.front.word('FJORD AIR', -7.6, 52, 2, N, HEAVY).word('NORDVIK', 7.6, 52, 2, N, HEAVY);
      k.back.mark(0, 18.6, jet('#ffffff'), 0.82).word('NORDIC JET', 0, 26.6, 4.6, '#ffffff', { ...word, fit: 26 }).word('LN-JET', 0, 52, 3.4, N, { ...HEAVY, gap: 0.08 });
      pockets(k, 'rgba(40,56,74,.5)');
      for (const s of k.sleeves) {
        s.fill(R).mosaic((_x, _v, r) => mix('#c21827', '#e42c3a', r)).facets(0.05);
        s.mark(3, 13, jet('#ffffff'), 1.02);
        hem(s, S, 5.6);
        seams(s, [24.6], [], 0, 0);
        s.word('NORDIC JET', 3, 27.4, 2, N, { ...word, fit: 12 });
      }
      for (const l of k.legs) {
        l.fill(N).facets(0.12);
        thighs(l, 'NORDIC', 'JET', '#ffffff', { ...word });
        hem(l, S, 5);
        hem(l, R, 1, 5);
        seams(l, [39.4], [], 0, 0);
      }
      seat(k);
    },
  },
  {
    team: 'iberiasun',
    idea: 'Sunset over the sierra. The sun goes down on a purple sky and breaks into stripes on the water.',
    draw(k) {
      const P = '#5a2472';
      const Y = '#ffc02e';
      const D = '#2f1440';
      const dusk = (_x: number, v: number, r: number) => ramp([[0, '#3a1858'], [0.35, '#5a2472'], [0.62, '#842c78'], [0.82, '#b03a68'], [1, '#c8485a']], v / 34 + (r - 0.5) * 0.2);
      const sea = (_x: number, v: number, r: number) => ramp([[0, '#6a2872'], [0.5, '#4a1d62'], [1, '#2f1440']], (v - 30) / 28 + (r - 0.5) * 0.24);
      const ridge: Pt[] = [[-32, 27.4], [-25, 24], [-20.5, 25.8], [-16, 22.8], [-12, 25.6], [-8.6, 27.6], [-3, 29.4], [4, 29.2], [9, 27], [13, 24.6], [17, 26.6], [22, 22.6], [27, 25.4], [32, 27.4]];
      for (const pen of k.body) {
        const up = pen.panel === 'back' ? 2 : 0;
        pen.fill(P).mosaic((x, v, r) => (v < 30 - up ? dusk(x, v + up, r) : sea(x, v + up, r))).facets(0.05);
        pen.mark(0, 30 - up, (c) => {
          const g = c.createLinearGradient(0, -12.6, 0, 0);
          g.addColorStop(0, '#ffe05a');
          g.addColorStop(0.55, '#ffae2c');
          g.addColorStop(1, '#ff6e35');
          c.fillStyle = g;
          c.beginPath();
          c.arc(0, 0, 12.4, Math.PI, 0);
          c.fill();
          // The sun's own facets.
          for (let i = 0; i < 9; i++) {
            const a = Math.PI + (i * Math.PI) / 9;
            c.fillStyle = `rgba(${i % 2 ? '255,255,255' : '160,40,0'},.1)`;
            c.beginPath();
            c.moveTo(0, 0);
            c.arc(0, 0, 12.4, a, a + Math.PI / 9);
            c.fill();
          }
        });
        pen.poly(D, [...ridge.map(([x, v]): Pt => [x, v - up]), [32, 30.4 - up], [-32, 30.4 - up]]);
        // Broken light on the water, narrower and further apart towards the hem.
        [[38.2, 21, 1.5], [41, 17, 1.4], [44, 18.5, 1.2], [47, 12, 1.1], [50, 14, 0.9], [53, 8, 0.8], [56, 9.5, 0.6]].forEach(([v, w, h], i) => {
          pen.box(ramp([[0, '#ffb52c'], [0.6, '#ff7a35'], [1, '#e2504e']], i / 6), (i % 2 ? 1 : -1) * 0.8, v, w, h, h / 2);
        });
        pen.collar('#3a1858', Y);
      }
      zip(k, '#2a1138', 'rgba(255,192,46,.35)');
      const word = { ...HEAVY, wide: 1.04, gap: 0.03 };
      k.front.word('IBERIA SUN', 0, 34, 4.5, '#fff1cf', { ...word, fit: 29 });
      k.front.mark(-10, 12.4, orange('#ff8a1f', '#ffd98a'), 0.62).word('ZENTRA', 9.6, 12.4, 1.9, '#fff1cf', HEAVY);
      k.back.word('IBERIA SUN', 0, 32, 5, '#fff1cf', { ...word, fit: 32 }).mark(0, 10.4, orange('#ff8a1f', '#ffd98a'), 1);
      pockets(k, 'rgba(255,220,180,.2)');
      for (const s of k.sleeves) {
        s.fill(Y).mosaic((_x, v, r) => ramp([[0, '#ffd043'], [0.5, '#ffb52c'], [1, '#ff8a2c']], v / 32 + (r - 0.5) * 0.3)).facets(0.05);
        s.mark(3, 9.4, orange('#e85a1c', '#ffe9b0'), 0.95).word('IBERIA SUN', 3, 16, 2.6, D, { ...word, fit: 14 });
        hem(s, D, 5);
        for (const [v, w] of [[25.8, 12], [27.2, 9], [28.6, 6]]) s.box('#ffb52c', 3, v, w, 0.6, 0.3);
      }
      for (const l of k.legs) {
        l.fill(D).facets(0.1);
        thighs(l, 'IBERIA', 'SUN', Y, { ...word });
        [[34.6, 9, 0.8], [36.6, 13, 1], [38.8, 18, 1.2], [41.2, 24, 1.4]].forEach(([v, w, h], i) => l.box(ramp([[0, '#e2504e'], [1, '#ffb52c']], i / 3), 1.4, v, w, h, h / 2));
      }
      seat(k);
    },
  },
  {
    team: 'alpinepost',
    idea: 'An airmail envelope. The red flap folds down from the shoulders, with a stamp, a postmark and the striped border.',
    draw(k) {
      const W = '#f4efe2';
      const R = '#d3281f';
      const N = '#24356b';
      for (const pen of k.body) {
        const tip = pen.panel === 'back' ? 26 : 25;
        const flap = (color: string, t: number) => pen.poly(color, [[-32, -4], [32, -4], [32, 7 + t - tip], [0, t], [-32, 7 + t - tip]]);
        pen.fill(W).mosaic((_x, _v, r) => mix('#ebe5d5', '#faf6ec', r));
        // The side folds of the envelope, under the flap.
        for (const s of [-1, 1]) pen.poly('rgba(120,100,70,.14)', [[s * 32, 8], [s * 5, 30], [s * 32, 53]]).line('rgba(120,100,70,.4)', 0.16, [[s * 27, 12], [s * 5, 30], [s * 27, 49]]);
        flap('rgba(80,50,30,.25)', tip + 1);
        flap(R, tip);
        pen.mosaic((x, v, r) => (v < 7 + ((tip - 7) * (32 - Math.abs(x))) / 32 - 1.2 ? `rgba(${r > 0.5 ? '255,120,90' : '110,0,0'},${(Math.abs(r - 0.5) * 0.3).toFixed(3)})` : null));
        airmail(pen, 54.4, 60.6, W, [R, N]);
        pen.facets(0.04).collar('#b9211a', W);
      }
      zip(k, '#b8ad97');
      const word = { ...HEAVY, wide: 1.02, gap: 0.02 };
      k.front.word('ALPINE', 0, 10.6, 5.2, '#ffffff', { ...word, fit: 24 }).word('POST', 0, 16, 4.6, '#ffffff', { ...word, gap: 0.12 });
      k.front.mark(8.4, 40, stamp('#ffffff', R, '#a9d3ea'), 0.98, 0.07).mark(-7.4, 41.4, postmark(N), 1, -0.1);
      k.front.word('STAMP', -9.6, 33.4, 2.2, N, HEAVY).word('FALCORA', 12.4, 27.6, 1.7, N, NARROW);
      k.back.word('ALPINE', 0, 10.8, 5.8, '#ffffff', { ...word, fit: 27 }).word('POST', 0, 17, 5.2, '#ffffff', { ...word, gap: 0.12 });
      pockets(k, 'rgba(90,70,50,.35)');
      k.back.mark(4.8, 35.6, stamp('#ffffff', R, '#a9d3ea'), 1, 0.07).mark(-9.6, 36.6, postmark(N), 1.02, -0.1).word('STAMP', 0, 50, 2.8, N, { ...HEAVY, gap: 0.08 });
      for (const s of k.sleeves) {
        s.fill(W).mosaic((_x, _v, r) => mix('#ebe5d5', '#faf6ec', r)).band(R, -4, 9.6).facets(0.07);
        s.word('ALPINE POST', 3, 15.6, 2.7, N, { ...word, fit: 15 });
        airmail(s, 23.6, 28.4, W, [R, N]);
      }
      for (const l of k.legs) {
        l.fill('#b9211a').facets(0.12);
        thighs(l, 'ALPINE', 'POST', '#ffffff', { ...word });
        airmail(l, 37.6, 41.8, W, [R, N]);
      }
      seat(k);
    },
  },
  {
    team: 'dutchwind',
    idea: 'A windmill on bright orange. The sails cross the whole body, and the sleeves are Delft tiles.',
    draw(k) {
      const O = '#ff7a10';
      const B = '#1f3f94';
      const W = '#f7f8fb';
      for (const pen of k.body) {
        pen.fill(O).mosaic((_x, _v, r) => mix('#f76a06', '#ff8f2a', r));
        const v = pen.panel === 'back' ? 43 : 45;
        pen.mark(0, v, sails('rgba(140,50,0,.28)', 'rgba(140,50,0,.22)', 'rgba(0,0,0,0)', 35, 0.72)).mark(0, v - 0.8, sails(B, W, B, 35, 0.7));
        pen.facets(0.06).collar(B, W);
      }
      zip(k, '#b84e00');
      const word = { ...HEAVY, wide: 1.04 };
      const name = (pen: Pen, v: number, s: number) => pen.word('DUTCH', 0, v, 6 * s, B, { ...word, gap: 0.04 }).word('WIND', 0, v + 5.6 * s, 6 * s, W, { ...word, gap: 0.13 });
      name(k.front, 17, 0.92);
      k.front.word('DYKE', -9.8, 10.8, 1.9, W, HEAVY).word('MONTVAR', 9.8, 10.8, 1.7, W, NARROW);
      name(k.back, 13, 1.04);
      pockets(k);
      k.back.box(B, 0, 57.4, 13, 3.6).word('DYKE', 0, 57.4, 2.5, W, { ...HEAVY, gap: 0.1 });
      for (const s of k.sleeves) {
        s.fill(W);
        tiles(s, 6.4, 0, 25.6, B, W, (i) => (i % 2 ? tulip(B) : mill(B, W)));
        s.facets(0.05);
        hem(s, O, 3.9);
        hem(s, B, 0.6, 3.9);
        s.word('DUTCH WIND', 3, 27.6, 1.9, B, HEAVY);
      }
      for (const l of k.legs) {
        l.fill(B).facets(0.12);
        thighs(l, 'DUTCH', 'WIND', W, { ...word });
        tiles(l, 5.4, 35, 40.4, B, W, (i) => (i % 2 ? tulip(B) : mill(B, W)));
        hem(l, O, 2.6);
      }
      seat(k);
    },
  },
];
