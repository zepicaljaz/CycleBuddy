import { circle, GEO, HEAVY, hem, type KitArt, mix, NARROW, pockets, type Pt, seamText, seat, shape, SLAB, thigh, zip } from './kitArt';
import type { Pen, WordStyle } from './kitPen';

/*
 * Seven more World Tour kits (the other fifteen: kitArt.ts). Same rule as there:
 * the layout and colours that make the real jersey readable from a distance, on our own team
 * with our own name, sponsors and emblem. No real marks.
 */

type Draw = (c: CanvasRenderingContext2D) => void;
const mirror = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [-x, y]);

// ---- Emblems, drawn about their own centre in cm. ----

/** An eight-point north star, radius about 4. */
const star = (color: string): Draw => (c) => {
  const pts: Pt[] = [];
  for (let i = 0; i < 16; i++) {
    const r = i % 2 ? 1.05 : i % 4 ? 2.3 : 4.2;
    pts.push([r * Math.sin((i * Math.PI) / 8), -r * Math.cos((i * Math.PI) / 8)]);
  }
  shape(c, color, pts);
};

/** North Fuel's round badge: an oil drop in a ring, radius 4. */
const dropRing = (line: string, ground: string): Draw => (c) => {
  circle(c, 0, 0, 4, line);
  circle(c, 0, 0, 3.45, ground);
  c.fillStyle = line;
  c.beginPath();
  c.moveTo(0, -2.8);
  c.bezierCurveTo(0.7, -1.3, 1.8, -0.5, 1.8, 0.8);
  c.arc(0, 0.8, 1.8, 0, Math.PI);
  c.bezierCurveTo(-1.8, -0.5, -0.7, -1.3, 0, -2.8);
  c.fill();
};

/** Gold Hour: an hourglass in heavy outline with the sand half run, about 12 wide and 18 tall. */
const hourglass = (color: string, ground: string): Draw => (c) => {
  const glass = (g: number) => {
    c.beginPath();
    c.moveTo(-5.2 + g, -6.6);
    c.bezierCurveTo(-5.2 + g, -2.6, -1.1 + g * 0.55, -1.6, -1.1 + g * 0.55, 0);
    c.bezierCurveTo(-1.1 + g * 0.55, 1.6, -5.2 + g, 2.6, -5.2 + g, 6.6);
    c.lineTo(5.2 - g, 6.6);
    c.bezierCurveTo(5.2 - g, 2.6, 1.1 - g * 0.55, 1.6, 1.1 - g * 0.55, 0);
    c.bezierCurveTo(1.1 - g * 0.55, -1.6, 5.2 - g, -2.6, 5.2 - g, -6.6);
    c.closePath();
    c.fill();
  };
  c.fillStyle = color;
  glass(0);
  c.fillStyle = ground;
  glass(1.35);
  // Sand: what is left above, the thread, and the heap below.
  shape(c, color, [[-2.4, -3.6], [2.4, -3.6], [0.4, -0.9], [0.4, 2.6], [3, 6.8], [-3, 6.8], [-0.4, 2.6], [-0.4, -0.9]]);
  for (const s of [-1, 1]) shape(c, color, [[-6.4, s * 8.9], [6.4, s * 8.9], [5.7, s * 6.3], [-5.7, s * 6.3]]);
};

/** A red button with two clock hands, radius 1.9. */
const button = (color: string): Draw => (c) => {
  circle(c, 0, 0, 1.9, '#ffffff');
  circle(c, 0, 0, 1.72, color);
  c.strokeStyle = '#ffffff';
  c.lineWidth = 0.42;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(0, -1.15);
  c.lineTo(0, 0);
  c.lineTo(0.8, 0.5);
  c.stroke();
};

/** Credit Rouge: a banknote rosette, one half, rising like a sun. Radius 4. */
const risingRosette = (color: string): Draw => (c) => {
  c.strokeStyle = color;
  c.lineWidth = 0.42;
  for (let i = 0; i < 7; i++) {
    c.save();
    c.rotate(((i - 3) * Math.PI) / 7.4);
    c.beginPath();
    c.ellipse(0, -2.5, 0.78, 1.75, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }
  c.fillStyle = color;
  c.beginPath();
  c.arc(0, 0.35, 0.95, Math.PI, 0);
  c.fill();
  c.fillRect(-3.6, 0.55, 7.2, 0.42);
};

/** Nordic Jet: a jet from above, nose up, about 8 cm long. */
const JET: Pt[] = [[0, -4.6], [0.6, -3], [0.66, -0.9], [3.4, 1.7], [3.4, 2.6], [0.66, 1.6], [0.55, 3], [1.7, 3.9], [1.7, 4.5], [0, 4.1]];
const jet = (color: string, edge?: string, width = 0.9): Draw => (c) => {
  const pts = [...JET, ...mirror(JET).reverse()];
  if (edge) {
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.strokeStyle = edge;
    c.lineWidth = width;
    c.lineJoin = 'round';
    c.stroke();
  }
  shape(c, color, pts);
};

/** Nordic Jet's name: block letters on an arch, white round navy, with the jet standing in the middle. */
const arched = (word: string, size: number, step: number, ink: string, edge: string): Draw => (c) => {
  const n = word.length;
  const half = n / 2;
  const letters = (paint: () => void) => {
    for (let i = 0; i < n; i++) {
      const slot = i < half ? i - half : i - half + 1;
      const x = Math.sign(slot) * (Math.abs(slot) * step + step * 0.12);
      c.save();
      c.translate(x, 0.022 * x * x);
      c.rotate(x * 0.024);
      c.scale(size / 100, (size / 100) * 1.18);
      c.font = '900 100px "Avenir Next Condensed", "Avenir Next", Arial, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      paintLetter = word[i];
      paint();
      c.restore();
    }
  };
  let paintLetter = '';
  c.lineJoin = 'round';
  letters(() => {
    c.strokeStyle = edge;
    c.lineWidth = 27;
    c.strokeText(paintLetter, 0, 0);
  });
  c.save();
  c.translate(0, -0.6);
  c.scale(size / 6, size / 4.5);
  jet(ink, edge, 1.5)(c);
  c.restore();
  letters(() => {
    c.fillStyle = ink;
    c.fillText(paintLetter, 0, 0);
  });
};

/** Alpine Post: an envelope whose flap is a mountain. About 7 by 5. */
const letter = (color: string, ground: string): Draw => (c) => {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(-3.7, -1.2, 7.4, 4.6, 0.3);
  c.fill();
  shape(c, ground, [[-3.7, -1.1], [-3.7, -0.4], [0, 1.9], [3.7, -0.4], [3.7, -1.1], [0, 1.1]]);
  shape(c, color, [[-3.5, -1.5], [-0.7, -4.6], [0.5, -3.1], [1.2, -3.8], [3.5, -1.5], [0, 0.6]]);
  shape(c, ground, [[-0.7, -3.9], [-1.7, -2.7], [-0.9, -2.9], [-0.4, -2.2], [0.2, -2.8]]);
};

/** Dutch Wind: a mill's four sails with a lattice on one side of each. */
const sails = (color: string, long: number, turn: number): Draw => (c) => {
  for (let i = 0; i < 4; i++) {
    c.save();
    c.rotate(turn + (i * Math.PI) / 2);
    c.fillStyle = color;
    c.fillRect(-long * 0.045, -long, long * 0.09, long);
    const w = long * 0.34;
    for (let k = 0; k < 4; k++) c.fillRect(0, -long + k * long * 0.2, w, long * 0.07);
    c.fillRect(w - long * 0.07, -long, long * 0.07, long * 0.67);
    c.restore();
  }
  circle(c, 0, 0, long * 0.13, color);
};

/** Iberia Sun: a half sun over water. */
const halfSun = (color: string): Draw => (c) => {
  c.fillStyle = color;
  c.beginPath();
  c.arc(0, 0, 1.9, Math.PI, 0);
  c.fill();
  for (const [v, w] of [[0.45, 1.9], [1.15, 1.3], [1.85, 0.7]]) c.fillRect(-w, v, w * 2, 0.36);
};

// ---- Cloth. ----

/** Fine vertical ribs, the knit the light catches. `color` gets the strength at that x. */
export function ribs(pen: Pen, step: number, width: number, from: number, to: number, color: (x: number) => string): void {
  pen.mark(0, 0, (c) => {
    for (let x = -30; x <= 30; x += step) {
      c.fillStyle = color(x);
      c.fillRect(x - width / 2, from, width, to - from);
    }
  });
}

/** Draws inside a rectangle of cloth, with 0, 0 at its middle. */
export function patch(pen: Pen, x0: number, v0: number, x1: number, v1: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void): void {
  const [w, h] = [x1 - x0, v1 - v0];
  pen.mark((x0 + x1) / 2, (v0 + v1) / 2, (c) => {
    c.beginPath();
    c.rect(-w / 2, -h / 2, w, h);
    c.clip();
    draw(c, w, h);
  });
}

/** The team's name along the outside of a thigh, one word above the other, clear of the hip's fold. */
export function thighs(pen: Pen, first: string, second: string, color: string, o: WordStyle): void {
  thigh(pen, first, color, 4.4, 25.6, 3.2, { ...o, fit: 16 });
  thigh(pen, second, color, 4.4, 25.6, -1.2, { ...o, fit: 16 });
}

export const MORE_KITS: KitArt[] = [
  {
    team: 'northfuel',
    modelledOn: 'Uno-X Mobility',
    draw(k) {
      const R = '#e3201b';
      const Y = '#ffc31c';
      const K = '#141416';
      const W = '#ffffff';
      const red = (_x: number, _v: number, r: number) => mix('#d31a17', '#ee2c22', r);
      for (const pen of k.body) {
        const v = pen.panel === 'back' ? 22.4 : 24.4;
        pen.fill(R).mosaic(red);
        // The knit shows as darker ribs, stronger towards the hem.
        ribs(pen, 1.15, 0.34, 33, 63, (x) => `rgba(110,0,8,${(0.2 + 0.16 * Math.abs(Math.sin(x * 0.9))).toFixed(2)})`);
        ribs(pen, 2.3, 0.3, 46, 63, () => 'rgba(255,150,40,.4)');
        // The yellow band swells over the chest and thins under the arms.
        pen.poly(Y, [[-32, v - 4.6], [-17, v - 5.8], [0, v - 6.3], [17, v - 5.8], [32, v - 4.6], [32, v + 4.6], [17, v + 6.2], [0, v + 6.7], [-17, v + 6.2], [-32, v + 4.6]]);
        pen.facets(0.07).collar('#b01212', Y);
        // The star follows the name on both sides, so x turns round on the back.
        const x = pen.panel === 'back' ? -1 : 1;
        pen.box('#d51a18', 10.6 * x, v + 0.2, 9.4, 10.6).mark(10.6 * x, v + 0.2, star(W), 1.02);
        pen.word('NORTH', -5 * x, v + 0.3, 6.6, K, { ...HEAVY, fit: 20, wide: 1.02 });
      }
      zip(k, '#a91212', 'rgba(255,190,60,.35)');
      k.front.word('FJORD OIL', -9, 10.6, 1.9, W, NARROW).word('KALDA', -9, 13.8, 1.7, W, { ...HEAVY, italic: true }).word('REIN 1000', 9, 10.6, 1.7, W, NARROW).word('NORDVIK', 9, 13.8, 1.6, W, HEAVY);
      k.back.mark(0, 9.6, dropRing(W, R), 0.95).word('FJORD OIL', 0, 35, 3.4, W, { ...HEAVY, gap: 0.03 }).word('NORTH FUEL', 0, 40, 2, W, { ...NARROW, gap: 0.1 });
      pockets(k, 'rgba(70,0,0,.4)');
      for (const s of k.sleeves) {
        s.fill(R).mosaic(red);
        ribs(s, 1.15, 0.34, 0, 32, () => 'rgba(110,0,8,.26)');
        s.facets(0.06).poly(Y, [[-3.4, -4], [9.4, -4], [9.4, 3.6], [-3.4, 3.6]]).mark(3, 12.4, dropRing(W, R), 1.12);
        s.box(K, 3, 22.6, 11, 5.4, 0.5).word('FJORD', 3, 21.4, 2.1, Y, HEAVY).word('OIL', 3, 23.9, 2.1, W, { ...HEAVY, gap: 0.12 });
        hem(s, '#b01212', 0.9);
      }
      for (const l of k.legs) {
        l.fill(K).facets(0.09);
        thighs(l, 'NORTH', 'FUEL', W, { ...NARROW, gap: 0.12 });
        hem(l, R, 1.5);
        hem(l, Y, 1, 1.5);
      }
      seat(k);
    },
  },
  {
    team: 'goldhour',
    modelledOn: 'Tudor Pro Cycling',
    draw(k) {
      const K = '#18181b';
      const R = '#ee2a30';
      const W = '#eef0f7';
      const word: WordStyle = { ...SLAB, gap: 0.02 };
      for (const pen of k.body) pen.fill(K).mosaic((_x, _v, r) => mix('#121214', '#222227', r)).facets(0.06).collar('#101012', R);
      zip(k, '#050506', 'rgba(255,255,255,.14)');
      k.front.word('FALCORA', -8.4, 11.6, 1.7, W, NARROW).word('sporthaus', 8.4, 11.6, 2, W, { weight: 700 });
      k.front.word('GOLD HOUR', 0, 18, 5.4, W, { ...word, fit: 29 }).mark(0, 33.4, hourglass(R, K), 1.12);
      k.front.mark(12.4, 51, button(R), 1.15);
      seamText(k, 'GOLD HOUR', W, 2.9, 37, { ...word, gap: 0.04 });
      k.back.word('SWISS TIMED', 0, 7, 2, W, { ...SLAB, gap: 0.06 }).mark(0, 20.4, hourglass(R, K), 1.14).word('GOLD HOUR', 0, 36.4, 5.4, W, { ...word, fit: 31 }).word('sporthaus', 0, 41.4, 1.7, W, { weight: 700 });
      pockets(k, 'rgba(255,255,255,.13)');
      k.back.box(R, 0, 59.4, 6.4, 7);
      for (const s of k.sleeves) {
        s.fill(K);
        // The sleeves are a net: a fine light grid.
        s.mark(0, 0, (c) => {
          c.fillStyle = 'rgba(230,232,245,.13)';
          for (let x = -30; x <= 30; x += 0.8) c.fillRect(x, 0, 0.13, 32);
          for (let v = 0; v <= 30; v += 0.8) c.fillRect(-30, v, 60, 0.13);
        });
        s.facets(0.06).word('ZENTRA', 3, 5.6, 2.5, W, { ...HEAVY, italic: true }).word('MSV', 3, 11, 3.2, W, word);
        s.mark(3, 17.8, hourglass(R, K), 0.42).word('GOLD HOUR', 3, 23.8, 2.2, W, { ...word, fit: 11.5 });
        hem(s, '#0c0c0e', 2.2);
      }
      for (const l of k.legs) {
        l.fill('#131315').facets(0.08);
        thighs(l, 'GOLD', 'HOUR', W, word);
        l.mark(1, 37.4, hourglass(R, '#131315'), 0.3);
      }
      seat(k);
    },
  },
  {
    team: 'creditrouge',
    modelledOn: 'Cofidis',
    draw(k) {
      const B = '#6f1230';
      const Y = '#f8b91d';
      const R = '#ef3324';
      const W = '#ffffff';
      const K = '#2a0a14';
      const wine = (_x: number, _v: number, r: number) => mix('#5f0d28', '#7d1838', r);
      const soft: WordStyle = { font: '"Avenir Next"', weight: 600 };
      for (const pen of k.body) {
        const back = pen.panel === 'back';
        pen.fill(B).mosaic(wine);
        // Bright red shoulders between the wine body and the yellow sleeves.
        for (const s of [-1, 1]) pen.poly(R, back ? [[s * 5, -4], [s * 34, -4], [s * 34, 24], [s * 18, 21], [s * 12.4, 12], [s * 7.6, 5]] : [[s * 5, -4], [s * 34, -4], [s * 34, 25], [s * 18.2, 22], [s * 13, 13], [s * 8.6, 6]]);
        // The red of the back pockets runs round to the sides.
        if (back) pen.poly(R, [[-34, 45], [-15, 44.5], [-13.6, 63], [-34, 63]]).poly(R, [[34, 45], [15, 44.5], [13.6, 63], [34, 63]]);
        else pen.poly(R, [[-34, 45], [-17.6, 48], [-15.6, 63], [-34, 63]]).poly(R, [[34, 45], [17.6, 48], [15.6, 63], [34, 63]]);
        pen.facets(0.06).collar('#4d0a20', Y);
      }
      zip(k, '#3c0719');
      // The name climbs the chest, under a yellow rosette.
      const climb = (pen: Pen, x: number, v: number, size: number) => pen.word('Credit Rouge', x, v, size, W, { ...soft, rot: -Math.PI / 2, fit: size * 5.2 }).mark(x - 0.2, v - size * 2.6 - 1.7, risingRosette(Y), size * 0.158);
      climb(k.front, -7.4, 36.6, 7.2);
      k.front.word('ETXEA', 6.6, 11.6, 2, W, { ...HEAVY, gap: 0.05 }).word('LOUPE', 7.4, 15.6, 2.4, W, { ...HEAVY, italic: true, wide: 1.15 }).word('uvela', 7.4, 19.4, 2.4, W, { weight: 800 });
      climb(k.back, 7.6, 29.4, 5.9);
      k.back.word('MONTVAR', -6.6, 14.2, 2.2, W, { ...HEAVY, gap: 0.03 }).word('LOUPE', -6.6, 18.4, 2.3, W, { ...HEAVY, italic: true, wide: 1.15 }).word('Credit Rouge', 0, 54.6, 3.2, W, { ...soft, fit: 20 });
      pockets(k, 'rgba(30,0,10,.5)');
      seamText(k, 'Credit Rouge', W, 3, 33, soft);
      for (const s of k.sleeves) {
        s.fill(Y).mosaic((_x, _v, r) => mix('#f2ad10', '#ffc93a', r)).facets(0.05);
        s.word('Credit', 5.4, 13.6, 5.2, K, { ...soft, weight: 700, rot: (s.region.flip ? 1 : -1) * (Math.PI / 2), fit: 16 });
        s.word('Rouge', 0.4, 13.6, 5.2, K, { ...soft, weight: 700, rot: (s.region.flip ? 1 : -1) * (Math.PI / 2), fit: 16 });
        s.word('LOUPE', 3, 26, 1.9, K, { ...HEAVY, italic: true });
      }
      for (const l of k.legs) {
        l.fill('#141216').facets(0.09);
        thighs(l, 'Credit', 'Rouge', W, soft);
        l.word('Credit Rouge', 2, 39.6, 2.2, W, soft);
      }
      seat(k);
    },
  },
  {
    team: 'nordicjet',
    modelledOn: 'Unibet Rose Rockets',
    draw(k) {
      const P = '#ff3f84';
      const N = '#101430';
      const V = '#33209a';
      const SKY = '#1fa3d6';
      const W = '#ffffff';
      // Sky at the shoulders, night under the name, and sky again at the hem.
      const COLUMN: [number, string][] = [[0, '#25addc'], [0.2, '#1c96d8'], [0.36, '#1a54e0'], [0.52, V], [0.66, N], [0.8, N], [1, V]];
      const FOOT: [number, string][] = [[0, V], [0.3, '#4a2bb4'], [0.55, '#1b62d6'], [0.8, SKY], [1, '#25addc']];
      for (const pen of k.body) {
        const back = pen.panel === 'back' ? 3 : 0;
        pen.fill(SKY).mark(0, 0, (c) => {
          const w = 3.1;
          for (let i = -10; i <= 10; i++) {
            const a = Math.abs(i);
            // Every column fades a little later than the one inside it.
            const drop = Math.min(a, 7) * 2.5 + (a % 2) * 2.2 - back;
            const night = 40 + Math.min(a, 7) * 2.1 - back;
            const x = (i - 0.5) * w;
            const g = c.createLinearGradient(0, -4 + drop, 0, night);
            for (const [t, color] of COLUMN) g.addColorStop(t, color);
            c.fillStyle = g;
            c.fillRect(x, -4, w + 0.05, night + 4.1);
            const f = c.createLinearGradient(0, night, 0, Math.min(64, night + 17));
            for (const [t, color] of FOOT) f.addColorStop(t, color);
            c.fillStyle = f;
            c.fillRect(x, night, w + 0.05, 64 - night);
          }
        });
        pen.facets(0.06).collar(P, '#ff7aaa');
      }
      zip(k, N, 'rgba(120,200,255,.35)');
      const small: WordStyle = { ...HEAVY, italic: true };
      k.front.word('Fjordair', -9, 13, 2.4, W, small).word('NORDVIK', 9, 13, 1.9, W, NARROW).mark(0, 25.6, arched('NORDIC', 6.4, 4.5, '#221a6e', W)).word('JET', 0, 37, 3.2, W, { ...HEAVY, gap: 0.4 });
      k.back.mark(0, 13.6, arched('NORDIC', 6.2, 4.25, '#221a6e', W)).word('JET', 0, 25.6, 3.4, W, { ...HEAVY, gap: 0.4 }).word('ROSALIE', 0, 33.4, 2.8, W, { ...small, gap: 0.05 });
      pockets(k, 'rgba(5,8,40,.45)');
      for (const s of k.sleeves) {
        s.fill(P);
        // Slanted stripes, each broken once like a bolt of lightning.
        for (let v = -1; v < 32; v += 5.4) {
          const edge = (d: number): Pt[] => [[-24, v + d + 5.6], [2.4, v + d - 0.7], [1.4, v + d + 1.7], [5.2, v + d + 0.8], [4.4, v + d + 3], [26, v + d - 2]];
          s.poly(V, [...edge(0), ...edge(2.7).reverse()]);
        }
        s.facets(0.06).word('ROSALIE', 3, 27.2, 2.7, W, { ...small, stroke: V, strokeW: 0.7 });
      }
      for (const l of k.legs) {
        l.fill(N).facets(0.12);
        thighs(l, 'NORDIC', 'JET', W, { ...NARROW, gap: 0.06 });
        l.poly(P, [[-26, 39.6], [6, 37.4], [6, 38.4], [-26, 40.8]]).poly(V, [[-26, 41.2], [6, 39], [6, 40.2], [-26, 42.4]]);
      }
      seat(k);
    },
  },
  {
    team: 'iberiasun',
    modelledOn: 'NSN Cycling',
    draw(k) {
      const B = '#5fb4c6';
      const O = '#f79a33';
      const M = '#e2447f';
      const W = '#f8f8fa';
      const K = '#17181d';
      const L = '#d3c4ea';
      const word: WordStyle = { ...HEAVY, wide: 1.12 };
      /** Three thin white lines across the orange. */
      const lines = (pen: Pen, x: number, v: number, w: number) => [0, 1.2, 2.4].forEach((d) => pen.box(W, x, v + d, w, 0.42));
      /** Black rings round a sun, cut into quarters that shift against each other. */
      const rings: Parameters<typeof patch>[5] = (c, w, h) => {
        c.fillStyle = W;
        c.fillRect(-w, -h, w * 2, h * 2);
        for (let i = 12; i > 0; i--) circle(c, 0, 0, i * 0.78, i % 2 ? K : W);
        c.save();
        c.beginPath();
        c.rect(0, -h, w, h);
        c.rect(-w, 0, w, h);
        c.clip();
        for (let i = 12; i > 0; i--) circle(c, 0, 0, i * 0.78, i % 2 ? W : K);
        c.restore();
      };
      /** Rolling black and white stripes: the sea. */
      const sea: Parameters<typeof patch>[5] = (c, w, h) => {
        c.fillStyle = W;
        c.fillRect(-w, -h, w * 2, h * 2);
        c.strokeStyle = K;
        c.lineWidth = 0.95;
        for (let i = -12; i < 14; i++) {
          c.beginPath();
          for (let y = -h / 2 - 1; y <= h / 2 + 1; y += 0.4) {
            const x = i * 1.9 + Math.sin(y * 0.52) * 2.1 + y * 0.35;
            if (y > -h / 2 - 1) c.lineTo(x, y);
            else c.moveTo(x, y);
          }
          c.stroke();
        }
      };
      /** Rows of black drops, like tiles on a roof. */
      const roof: Parameters<typeof patch>[5] = (c, w, h) => {
        c.fillStyle = W;
        c.fillRect(-w, -h, w * 2, h * 2);
        for (let row = -5; row < 6; row++) for (let col = -7; col < 8; col++) shape(c, K, [[col * 2 + (row % 2 ? 1 : 0), row * 2.2 - 1.25], [col * 2 + 0.92 + (row % 2 ? 1 : 0), row * 2.2], [col * 2 + (row % 2 ? 1 : 0), row * 2.2 + 1.25], [col * 2 - 0.92 + (row % 2 ? 1 : 0), row * 2.2]]);
      };
      const check: Parameters<typeof patch>[5] = (c, w, h) => {
        c.fillStyle = W;
        c.fillRect(-w, -h, w * 2, h * 2);
        c.fillStyle = M;
        const n = 2.5;
        for (let row = 0; row < 2; row++) for (let col = -8; col < 8; col++) if ((row + col) & 1) c.fillRect(w / 2 + col * n, -h / 2 + (row * h) / 2, n, h / 2);
      };
      const hatch: Parameters<typeof patch>[5] = (c, w, h) => {
        c.fillStyle = '#f6c7dc';
        c.fillRect(-w, -h, w * 2, h * 2);
        c.strokeStyle = M;
        c.lineWidth = 0.95;
        for (let i = -14; i < 15; i++) {
          c.beginPath();
          c.moveTo(i * 2 - h, h);
          c.lineTo(i * 2 + h, -h);
          c.stroke();
        }
      };

      // Front: a patchwork. The wearer's right is sky, the left is sun, and a white field carries the name.
      const f = k.front.fill(W);
      f.poly(B, [[-34, -4], [0, -4], [0, 14.4], [-34, 14.4]]).poly(O, [[0, -4], [34, -4], [34, 14.4], [0, 14.4]]);
      f.poly(B, [[-34, 53.4], [0, 53.4], [0, 63], [-34, 63]]).poly(O, [[0, 37], [16.4, 37], [16.4, 63], [0, 63]]);
      lines(f, 15.3, 11, 30);
      f.mark(16.4, 62.5, (c) => {
        c.beginPath();
        c.rect(-12, -12, 12, 12);
        c.clip();
        circle(c, 0, 0, 8.6, L);
      });
      patch(f, 1.8, 27.6, 13.4, 36, rings);
      patch(f, -30, 30, 0, 35.4, check);
      patch(f, -30, 41, -11.4, 53.4, sea);
      patch(f, -11.4, 41, 0, 53.4, roof);
      f.facets(0.05).collar(M, '#f58ab0');
      zip(k, '#d7dbe2', 'rgba(20,30,50,.4)');
      f.word('IBERIA SUN', 0, 20.4, 5.6, K, { ...word, fit: 33 }).word('STONEWAY', -8.6, 26.2, 2.3, K, { ...SLAB, gap: 0.06, fit: 13 });
      f.word('SOLERA', -10, 11.4, 1.7, K, NARROW).word('EKO', 9.6, 8.4, 2.6, K, { ...HEAVY, italic: true }).word('CASA', 8.4, 40.6, 2, '#7a3c06', SLAB).word('FALCORA', 8.4, 43.2, 2.2, '#5a2a04', { ...SLAB, fit: 11 });

      // Back: the same pieces, laid out again, with the pockets in tall stripes.
      const b = k.back.fill(W);
      b.poly(O, [[0, -4], [34, -4], [34, 13], [0, 13]]).poly(B, [[-34, -4], [0, -4], [0, 13], [-34, 13]]);
      b.poly(B, [[-34, 26], [-15, 26], [-15, 63], [-34, 63]]).poly(O, [[17.4, 26], [34, 26], [34, 63], [17.4, 63]]);
      lines(b, 15.3, 9.4, 30);
      for (let i = 0; i < 6; i++) b.box(K, 10.6, 28.6 + i * 2.5, 12.6, 1.3);
      patch(b, -14, 27.4, -1.6, 40, hatch);
      b.box(O, 1.2, 53, 32.4, 20.6);
      for (let i = 0; i < 6; i++) b.box(i % 2 ? W : K, 15.4 - i * 4.6, 53, 2.3, 20.6);
      b.facets(0.05).collar(M, '#f58ab0');
      b.word('IBERIA SUN', 0, 18.8, 5.6, K, { ...word, fit: 30 }).word('EKO', 0, 23.8, 2.4, K, { ...HEAVY, italic: true }).mark(0, 8, halfSun(K), 1.1);
      pockets(k, 'rgba(20,20,40,.3)');

      const [r, l] = [k.sleeveR, k.sleeveL];
      r.fill(B).facets(0.07).word('SOLERA CAPITAL', 3, 7.6, 1.8, K, { ...NARROW, gap: 0.05 }).mark(3, 17.6, (c) => circle(c, 0, 0, 3.7, K)).mark(3, 17.8, halfSun(W), 1.15).word('STONEWAY', 3, 23.6, 1.8, K, { ...SLAB, gap: 0.05 });
      hem(r, O, 1.8);
      hem(r, M, 0.6, 1.8);
      l.fill(B).band(O, -4, 12.4).band(W, 12.4, 16.6);
      for (const v of [8.4, 9.8, 11.2]) l.band(W, v, v + 0.45);
      l.facets(0.07).mark(3, 21, (c) => circle(c, 0, 0, 3.1, K)).mark(3, 21.2, halfSun(W), 0.98).word('SOLERA', 3, 14.5, 2.2, K, NARROW);
      hem(l, M, 1);
      for (const leg of k.legs) {
        leg.fill('#141c3c').facets(0.12);
        thighs(leg, 'IBERIA', 'SUN', W, word);
        hem(leg, leg === k.legL ? O : B, 1.6);
      }
      seat(k);
    },
  },
  {
    team: 'alpinepost',
    modelledOn: 'Pinarello-Q36.5',
    draw(k) {
      const N = '#1f2350';
      const K = '#06070c';
      const G = '#d29a45';
      const W = '#ffffff';
      const navy = (_x: number, _v: number, r: number) => mix('#1b1f49', '#262b5e', r);
      const wide: WordStyle = { ...HEAVY, italic: true, wide: 1.28 };
      for (const pen of k.body) {
        const back = pen.panel === 'back';
        pen.fill(N).mosaic(navy);
        // The middle sinks into black, line by line of the knit.
        pen.mark(0, back ? 30 : 38, (c) => {
          c.save();
          c.scale(1, back ? 1.5 : 1.75);
          const g = c.createRadialGradient(0, 0, 2, 0, 0, 16);
          g.addColorStop(0, back ? 'rgba(6,7,12,.6)' : 'rgba(6,7,12,.98)');
          g.addColorStop(0.45, back ? 'rgba(6,7,12,.4)' : 'rgba(6,7,12,.8)');
          g.addColorStop(1, 'rgba(6,7,12,0)');
          c.fillStyle = g;
          c.fillRect(-18, -18, 36, 36);
          c.restore();
        });
        ribs(pen, 0.95, 0.3, 4, back ? 44 : 63, (x) => (Math.abs(x) < 21 ? `rgba(82,92,190,${(0.34 * Math.sin(((Math.abs(x) + 3) / 24) * Math.PI)).toFixed(2)})` : 'rgba(0,0,0,0)'));
        if (back) pen.poly('#0b0d18', [[-34, 45], [-17, 44.5], [-6, 43.4], [6, 43.4], [17, 44.5], [34, 45], [34, 63], [-34, 63]]);
        pen.facets(0.06).collar('#171a3c', G);
      }
      zip(k, K, 'rgba(210,154,69,.3)');
      k.front.mark(8.6, 11.8, letter(G, N), 0.74).word('MONTVAR', 8.6, 16.9, 1.7, W, HEAVY);
      k.front.word('KANTON', -8.6, 14.6, 3, W, SLAB).word('BANK', -8.6, 11, 1.6, W, { ...SLAB, gap: 0.3 });
      k.front.word('ALPINE', 0, 23, 5, G, { ...wide, fit: 30 }).word('POST', 0, 29.4, 4.6, W, { ...wide, fit: 20 });
      k.back.mark(0, 9.4, (c) => {
        circle(c, 0, 0, 2.5, W);
        circle(c, 0, 0, 2.15, N);
        shape(c, W, [[-1.6, 0.9], [-0.4, -1.4], [0.3, -0.2], [0.7, -0.8], [1.6, 0.9]]);
      });
      k.back.word('ALPINE', 0, 18.6, 5.4, G, { ...wide, fit: 32 }).word('POST', 0, 25.2, 4.8, W, { ...wide, fit: 21 }).word('KANTON BANK', 0, 32.6, 2.8, W, SLAB).word('AMARA', 0, 38, 2.4, W, { ...GEO, gap: 0.05 });
      pockets(k, 'rgba(120,130,200,.22)');
      k.back.line(G, 0.18, [[-6, 53.6], [6, 53.6]]).word('SGN', 0, 51.8, 2.6, W, HEAVY);
      for (const s of k.sleeves) {
        s.fill(N).mosaic(navy);
        ribs(s, 0.95, 0.3, 0, 32, () => 'rgba(82,92,190,.16)');
        s.facets(0.06).word(s === k.sleeveL ? 'KANTON' : 'ALPINE', 4, 12.8, 4.2, W, { ...(s === k.sleeveL ? SLAB : wide), rot: (s.region.flip ? -1 : 1) * (Math.PI / 2), fit: 16 });
        s.mark(-6.4, 13, letter(G, N), 0.72).word('SGN', 3, 24.6, 2.5, W, HEAVY).box(G, 3, 26.4, 9, 0.2);
        hem(s, '#12142e', 1.4);
      }
      for (const l of k.legs) {
        l.fill('#0b0c13').facets(0.09);
        thighs(l, 'ALPINE', 'POST', W, { ...wide, wide: 1.1 });
        hem(l, G, 0.5, 2);
      }
      seat(k);
    },
  },
  {
    team: 'dutchwind',
    modelledOn: 'Picnic PostNL',
    draw(k) {
      const N = '#141c4c';
      const O = '#ff7a2c';
      const R = '#e32a2c';
      const W = '#ffffff';
      const navy = (_x: number, _v: number, r: number) => mix('#10173f', '#1a2459', r);
      /** Red tile with the first word in two lines, orange sail with the second. */
      const tile: Draw = (c) => {
        c.fillStyle = R;
        c.beginPath();
        c.roundRect(-5.6, -5.8, 11.2, 11.6, 0.6);
        c.fill();
      };
      const sail: Draw = (c) => {
        c.fillStyle = O;
        c.beginPath();
        c.moveTo(-4.6, -5.6);
        c.quadraticCurveTo(3.4, -5.8, 5.8, -1.6);
        c.quadraticCurveTo(7, 0.6, 5.2, 2.4);
        c.quadraticCurveTo(1.6, 5.9, -3.4, 5.9);
        c.quadraticCurveTo(-5.6, 5.9, -5.8, 3.4);
        c.lineTo(-6.2, -3.6);
        c.quadraticCurveTo(-6.3, -5.5, -4.6, -5.6);
        c.fill();
      };
      for (const pen of k.body) {
        const back = pen.panel === 'back';
        const v = back ? 25 : 25.6;
        pen.fill(N).mosaic(navy);
        // Two orange stripes from collar to hem, with a gap where the name sits.
        for (const s of [-1, 1]) pen.box(O, s * 2.35, (v - 7.6) / 2 - 1, 3.1, v - 7.6 + 2).box(O, s * 2.35, (v + 7.6 + 63) / 2, 3.1, 63 - v - 7.6);
        pen.facets(0.07).collar(N, O);
        // Red on the wearer's right on the front, and on the left as you look at the back.
        const red = back ? 7.2 : -7.2;
        pen.mark(red, v, tile).mark(-red, v, sail);
        pen.word('DUT', red, v - 2.5, 5, W, { ...HEAVY, wide: 1.08 }).word('CH', red, v + 2.5, 5, W, { ...HEAVY, wide: 1.08 });
        pen.mark(-red - (back ? -0.3 : 0.3), v - 2.6, sails(W, 2.1, 0.5)).word('wind', -red - (back ? -0.3 : 0.3), v + 1.9, 4.1, W, { weight: 800 });
      }
      zip(k, '#0c1130', 'rgba(255,255,255,.4)');
      k.front.word('IGLO', -9.4, 9.2, 1.8, W, GEO).word('VAARA', -9.4, 11.9, 1.8, W, GEO).word('webber', -9.4, 14.6, 1.7, W, { weight: 700 });
      k.front.word('LV LOGISTIEK', 9.6, 9.2, 1.6, W, NARROW).word('MONTVAR', 9.6, 11.9, 1.7, W, { ...HEAVY, italic: true }).word('NOLINI', 9.6, 14.6, 1.9, W, SLAB);
      k.back.word('NOLINI', 8, 14.8, 1.9, W, SLAB).word('DYKE', -8, 14.8, 1.8, W, HEAVY).word('upp', 7.2, 34.6, 2.2, W, { weight: 800 }).word('upp', -7.2, 34.6, 2.2, W, { weight: 800 });
      pockets(k, 'rgba(0,0,10,.45)');
      seamText(k, 'DUTCH WIND', W, 2.1, 40, { gap: 0.05 });
      for (const s of k.sleeves) {
        s.fill(N).mosaic(navy).facets(0.07);
        s.mark(3, 3.4, sail, 0.62, 0.1).word('wind', 3, 3.5, 2.1, W, { weight: 800 });
        s.word('raisa', 3, 14.4, 4.2, W, { weight: 700 }).word('LAPINE', 3, 20, 2.2, W, { ...HEAVY, italic: true, wide: 1.15 });
        hem(s, R, 3.6);
      }
      for (const l of k.legs) {
        l.fill('#101634').facets(0.1);
        thighs(l, 'DUTCH', 'WIND', W, { ...HEAVY });
        l.mark(1, 37.8, (c) => {
          c.save();
          c.translate(-3.1, 0);
          c.scale(0.42, 0.42);
          tile(c);
          c.restore();
          c.translate(3.1, 0);
          c.scale(0.42, 0.42);
          sail(c);
        });
      }
      seat(k);
    },
  },
];
