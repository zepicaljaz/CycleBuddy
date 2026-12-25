import { ATLAS, type KitPens, type Pen, seamAt, type WordStyle } from './kitPen';

/*
 * The World Tour kits. Each one keeps the layout and colours that make the real jersey readable
 * from a distance, on our own team: our name, our sponsors, our emblem. No real marks.
 */

export interface KitArt {
  /** Team id in teams.ts. */
  team: string;
  /** The jersey it was modelled on. For the preview only, never shown in the game. */
  modelledOn: string;
  draw(k: KitPens): void;
  /** Helmet, bottle and frame colours that have to change with the new jersey. Otherwise the team's own. */
  gear?: { bottle?: string; helmet?: string; frame?: string };
}

type Pt = [number, number];
/** A point measured on the reference picture (420 px wide crop of one kit) in front-view cm. */
const P = (px: number, py: number): Pt => [(px - 210) / 5.7, 2 + (py - 38) / 5.75];
const at = (...pts: [number, number][]): Pt[] => pts.map(([x, y]) => P(x, y));

const HEAVY: WordStyle = { font: '"Avenir Next"', weight: 900 };
const NARROW: WordStyle = { font: '"Avenir Next Condensed"', weight: 800 };
const SLAB: WordStyle = { font: 'Rockwell', weight: 700 };
const GEO: WordStyle = { font: 'Futura', weight: 700 };

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
function mix(a: string, b: string, t: number): string {
  const k = Math.max(0, Math.min(1, t));
  const A = hex(a);
  const B = hex(b);
  return `#${A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
}
function ramp(stops: [number, string][], t: number): string {
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], (t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
  return stops[stops.length - 1][1];
}

/** Zip down the front, and the hem's shadow where the jersey ends over the shorts. */
function zip(k: KitPens, color: string, teeth = 'rgba(0,0,0,.35)'): void {
  for (const pen of k.body) pen.band('rgba(0,0,0,.16)', 60.4, 60.7).band('rgba(0,0,0,.3)', 61.5, 63);
  for (const leg of k.legs) leg.band('rgba(0,0,0,.22)', -1, 2.6);
  k.front.line(color, 0.55, [[0, 2], [0, 62.2]]).line(teeth, 0.14, [[0, 2], [0, 62.2]]);
}

/** Three back pockets: the hem fold, two seams and the openings. */
function pockets(k: KitPens, color = 'rgba(0,0,0,.28)'): void {
  k.back.line(color, 0.28, [[-17, 44.5], [-6, 43.4], [6, 43.4], [17, 44.5]]);
  for (const x of [-6, 6]) k.back.line(color, 0.22, [[x, 43.4], [x, 61]]);
  k.back.line(color, 0.22, [[-17, 44.5], [-17, 61]]).line(color, 0.22, [[17, 44.5], [17, 61]]);
}

/** Words up both side seams of the jersey, readable on a rider who leans forward. */
function seamText(k: KitPens, text: string, color: string, size: number, from: number, o: WordStyle = {}): void {
  const s = seamAt(from) - 2.4;
  k.front.word(text, -s, from, size, color, { ...NARROW, rot: -Math.PI / 2, ...o });
  k.front.word(text, s, from, size, color, { ...NARROW, rot: Math.PI / 2, ...o });
}

/** A word along the outside of a thigh, from hip to knee on the right leg so it reads on the bike. */
function thigh(pen: Pen, text: string, color: string, size: number, v: number, s = 1.5, o: WordStyle = {}): void {
  pen.word(text, s, v, size, color, { ...HEAVY, rot: (pen.region.flip ? -1 : 1) * (Math.PI / 2), ...o });
}

/** Hem band on a leg or sleeve, measured up from the hem. */
const hem = (pen: Pen, color: string, height: number, up = 0) => {
  const end = pen.region === ATLAS.legL || pen.region === ATLAS.legR ? 43 : 29.5;
  pen.band(color, end - up - height, end - up + (up ? 0 : 4));
};

/** Darker seat pad panel, as in the reference's shorts. */
function pad(k: KitPens, color: string): void {
  for (const leg of k.legs) leg.poly(color, [[40, -2], [15, -2], [14, 7], [17, 18], [22, 25], [40, 27]]);
}

const seat = (k: KitPens) => {
  for (const leg of k.legs) leg.poly('rgba(0,0,0,.28)', [[40, 11], [23, 12], [20.5, 17], [23.5, 21.5], [40, 23]]);
};

const circle = (c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) => {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
};
const shape = (c: CanvasRenderingContext2D, color: string, pts: Pt[]) => {
  c.fillStyle = color;
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fill();
};
const hexagon = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  c.beginPath();
  for (let i = 0; i < 6; i++) c.lineTo(x + r * Math.sin((i * Math.PI) / 3), y - r * Math.cos((i * Math.PI) / 3));
  c.closePath();
};

// ---- Emblems, all drawn about their own centre in cm. ----

/** Yellow Hive: a bee made of one comb cell and two wings. */
const bee = (body: string, cut: string) => (c: CanvasRenderingContext2D) => {
  c.fillStyle = body;
  hexagon(c, 0, 0.6, 2.5);
  c.fill();
  c.fillStyle = cut;
  c.fillRect(-2.4, 0.1, 4.8, 0.55);
  c.fillRect(-2.4, 1.5, 4.8, 0.55);
  c.fillStyle = body;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.ellipse(s * 2.5, -1.8, 2.1, 1.05, s * -0.55, 0, Math.PI * 2);
    c.fill();
  }
};

/** Red Bullion: a gold ingot on a sun, between two red blades. */
const ingot = (c: CanvasRenderingContext2D) => {
  circle(c, 0, 0, 4.4, '#ffc21a');
  for (const s of [-1, 1]) {
    shape(c, '#d9142e', [[s * 2.2, 3.6], [s * 3.4, 0.6], [s * 6.2, -1.6], [s * 11.6, -3.4], [s * 9.4, -1.2], [s * 10.8, -0.9], [s * 8.6, 0.7], [s * 9.8, 1.2], [s * 7.2, 2.4], [s * 8, 3.6]]);
    c.strokeStyle = '#f7e6c4';
    c.lineWidth = 0.22;
    c.beginPath();
    c.moveTo(s * 3.4, 0.6);
    c.lineTo(s * 6.2, -1.6);
    c.lineTo(s * 11.6, -3.4);
    c.stroke();
  }
  shape(c, '#8a5a00', [[-3.1, 2.3], [-2.1, -1], [2.1, -1], [3.1, 2.3]]);
  shape(c, '#fff0b0', [[-2.1, -1], [-1.5, -2], [1.5, -2], [2.1, -1]]);
  shape(c, '#e29a00', [[-2.7, 2], [-1.9, -0.7], [1.9, -0.7], [2.7, 2]]);
};

/** Crimson Trek: a red summit on a yellow sun. */
const summit = (framed: boolean) => (c: CanvasRenderingContext2D) => {
  if (framed) {
    c.fillStyle = '#1d5fae';
    c.fillRect(-8, -8, 16, 16);
    c.strokeStyle = '#8fc4f0';
    c.lineWidth = 0.35;
    c.strokeRect(-8, -8, 16, 16);
  }
  circle(c, 0, 0, 7.1, '#e5231f');
  circle(c, 0, 0, 6.4, '#ffe21a');
  c.save();
  c.beginPath();
  c.arc(0, 0, 6.4, 0, Math.PI * 2);
  c.clip();
  shape(c, '#e5231f', [[-7, 5.2], [-1.6, -3.4], [0.9, 0.4], [2.4, -1.5], [7, 5.2]]);
  shape(c, '#ffffff', [[-1.6, -3.4], [-2.9, -1.3], [-1.8, -1.7], [-1.1, -0.7], [-0.4, -1.6]]);
  c.restore();
};

/** Pink Education: a P built from ruled lines, like a fingerprint or a notebook page. */
const ruledP = (color: string) => (c: CanvasRenderingContext2D) => {
  c.strokeStyle = color;
  c.lineWidth = 0.78;
  for (let i = 0; i < 5; i++) {
    const r = 2.6 + i * 1.32;
    c.beginPath();
    const stem = -1.32 - i * 1.32;
    c.moveTo(stem, 9.2);
    c.lineTo(stem, -1.2);
    c.arcTo(stem, -r, 1.4, -r, r - 1.2);
    c.lineTo(1.4, -r);
    c.arc(1.4, 0, r, -Math.PI / 2, Math.PI / 2);
    c.lineTo(-0.2, r);
    c.stroke();
  }
  circle(c, 1.4, 0, 1.15, color);
};

/** Ivory Hunt: a hunting horn's mouth, reduced to a badge. */
const badge = (text: string) => (c: CanvasRenderingContext2D) => {
  const outline = (g: number) => {
    c.beginPath();
    c.moveTo(-11.6 - g, -3.6 - g);
    c.lineTo(-6.6 - g, -3.6 - g);
    c.quadraticCurveTo(0, -9.2 - g * 1.2, 6.6 + g, -3.6 - g);
    c.lineTo(11.6 + g, -3.6 - g);
    c.lineTo(11.6 + g, 3.6 + g);
    c.lineTo(6.6 + g, 3.6 + g);
    c.quadraticCurveTo(0, 9.2 + g * 1.2, -6.6 - g, 3.6 + g);
    c.lineTo(-11.6 - g, 3.6 + g);
    c.closePath();
    c.fill();
  };
  c.fillStyle = '#f3efe6';
  outline(0.55);
  c.fillStyle = '#cf1f2c';
  outline(0);
  c.fillStyle = '#f6f1e4';
  c.font = '800 50px "Avenir Next", "Helvetica Neue", Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.scale(0.1, 0.115);
  c.fillText(text, 0, 3);
};

/** Movara: two sharp ridges, one behind the other. */
const ridges = (color: string) => (c: CanvasRenderingContext2D) => {
  c.strokeStyle = color;
  c.lineJoin = 'miter';
  c.miterLimit = 6;
  c.lineWidth = 2.7;
  c.beginPath();
  c.moveTo(-10.2, 6.6);
  c.lineTo(-4.6, -5);
  c.lineTo(0, 3.6);
  c.lineTo(4.6, -5);
  c.lineTo(10.2, 6.6);
  c.stroke();
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(-5.6, 6.6);
  c.lineTo(-4.1, 3.4);
  c.moveTo(5.6, 6.6);
  c.lineTo(4.1, 3.4);
  c.stroke();
};

/** Pearl Victors: a pearl in an open shell. */
const pearl = (color: string) => (c: CanvasRenderingContext2D) => {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(-4, -2.6);
  c.quadraticCurveTo(-1, 4.6, 4.6, -2.2);
  c.quadraticCurveTo(1.4, 7.6, -4, -2.6);
  c.fill();
  circle(c, 0.2, -1.3, 1.5, color);
};

/** Jayline: three waves of ore. */
const waves = (color: string) => (c: CanvasRenderingContext2D) => {
  c.strokeStyle = color;
  c.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    c.lineWidth = 0.75 - i * 0.12;
    c.beginPath();
    c.moveTo(-6 + i * 1.4, -1.8 + i * 1.7);
    c.bezierCurveTo(-3, -4.4 + i * 1.7, -0.5, 0.8 + i * 1.7, 2, -1.8 + i * 1.7);
    c.quadraticCurveTo(4, -3.4 + i * 1.7, 6 - i * 1.4, -1.8 + i * 1.7);
    c.stroke();
  }
};

/** Azure Astera: rays off a rising star. */
const rays = (color: string) => (c: CanvasRenderingContext2D) => {
  shape(c, color, [[4.4, -15], [2.8, -6], [-2.6, 1.6], [0.2, -6.6]]);
  shape(c, color, [[-0.6, -5.8], [-7.6, 3.4], [-1.4, 0.4]]);
  shape(c, color, [[-6.4, 6.2], [-1.6, 3.6], [-3.4, 9]]);
  shape(c, color, [[0, 3], [5, -4], [4.6, 9.4]]);
};

export const WORLD_KITS: KitArt[] = [
  {
    team: 'hive',
    modelledOn: 'Visma | Lease a Bike',
    draw(k) {
      const Y = '#f7dc14';
      const K = '#17171a';
      for (const pen of k.body) {
        pen.fill(Y);
        pen.mark(0, 0, (c) => {
          c.strokeStyle = 'rgba(40,34,0,.72)';
          c.lineWidth = 0.24;
          const r = 3.25;
          const m = pen.panel === 'back' ? -1 : 1;
          for (let row = 0; row < 9; row++) {
            for (let col = -5; col <= 5; col++) {
              const x = (col + (row % 2) * 0.5) * r * Math.sqrt(3);
              const y = 62 - row * r * 1.5;
              if (y < 46.5 - x * 0.46) continue;
              hexagon(c, x * m, y, r);
              c.stroke();
            }
          }
        });
        pen.facets(0.09).sides(K, 3.6);
        pen.collar(K, Y);
      }
      seamText(k, 'HIVE BANK', '#ffffff', 1.9, 36);
      const word: WordStyle = { ...HEAVY, wide: 1.02, gap: 0.03 };
      k.front.mark(...P(150, 153), bee('#e2231a', Y), 1.12).word('HIVE', 5.4, P(0, 153)[1], 7, K, word);
      k.front.word('LEASE LINE', -7.6, 14.4, 1.7, K, NARROW).word('HIVE BANK', 10.4, 14.2, 1.5, K, NARROW);
      for (const x of [-13.4, 13.4]) k.front.mark(x, 10.2, bee(K, Y), 0.6, x > 0 ? 0.3 : -0.3);
      k.back.word('HIVE', 0, 19, 8.6, K, word).mark(0, 10.4, bee('#e2231a', Y), 1).word('LEASE LINE', 0, 26.4, 2.6, K, NARROW);
      zip(k, K);
      pockets(k);
      for (const s of k.sleeves) {
        s.fill(Y).facets(0.09).mark(3, 14.5, bee('#e2231a', Y), 0.95);
        hem(s, K, 5.6);
        s.word('HIVE', 3, 26.7, 2.4, Y, HEAVY);
      }
      for (const l of k.legs) {
        l.fill('#141416').facets(0.07);
        thigh(l, 'HIVE', '#ffffff', 5.6, 24);
        l.mark(1.5, l === k.legL ? 13.4 : 34, bee('#e2231a', '#141416'), 0.9);
        l.box('#ffffff', 9, 41, 8, 0.9);
      }
      seat(k);
    },
  },
  {
    team: 'atlas',
    modelledOn: 'UAE Team Emirates',
    draw(k) {
      const K = '#121214';
      const R = '#e1101f';
      for (const pen of k.body) {
        pen.fill('#f5f6f7').facets(0.055).collar('#d5d7da');
        pen.poly('#e4e6e9', at([80, 78], [150, 62], [160, 52], [80, 60])).poly('#e4e6e9', at([340, 78], [270, 62], [260, 52], [340, 60]));
        pen.band('#c4c7cb', 35.6, 36.05);
        pen.poly(K, at([-20, 247], [210, 247], [210, 260], [-20, 260])).poly('#0f9b48', at([210, 247], [440, 247], [440, 260], [210, 260]));
        pen.band(R, 40.6, 42.4);
      }
      k.front.word('ATLAS', 0, P(0, 158)[1], 8.8, K, { ...GEO, weight: 500, fit: 22 });
      k.front.box(R, 0, P(0, 203)[1], 21, 5.4).word('EMIRATES', 0, P(0, 203)[1], 3.7, '#ffffff', { ...HEAVY, fit: 18.6 });
      k.front.mark(-10.8, 11.4, (c) => circle(c, 0, 0, 1, '#f0b400')).word('ATLAS AIR', -8.4, 14.4, 1.7, '#5a86a8', NARROW);
      k.front.box('#7fb0d2', 8.4, 11.4, 5, 1.8).box('#ef5a5f', 8.4, 15, 4.4, 2.2);
      k.front.word('NOVARA', -4.6, 46.4, 2.1, '#5f93c4', HEAVY).word('STEEL', 5.2, 46.4, 2.1, '#2b6fc0', HEAVY);
      k.back.word('ATLAS', 0, 16.5, 9, K, { ...GEO, weight: 500, fit: 24 }).box(R, 0, 26, 24, 5.4).word('EMIRATES', 0, 26, 3.9, '#ffffff', { ...HEAVY, fit: 21 });
      k.back.word('NOVARA STEEL', 0, 50, 2.2, '#2b6fc0', NARROW);
      zip(k, '#8d9096');
      pockets(k, 'rgba(0,0,0,.2)');
      for (const s of k.sleeves) {
        s.fill(K).facets(0.1).word('NOVARA', 4, 10.5, 2.9, '#f4f4f4', { ...HEAVY, fit: 13 });
        s.box(R, 4, 23, 9, 4.4).word('EMIRATES', 4, 23, 1.9, '#ffffff', { ...HEAVY, fit: 7.8 });
      }
      for (const l of k.legs) {
        l.fill('#131315').facets(0.07);
        thigh(l, 'ATLAS', '#e9eaec', 4.6, 28, 0.6, { ...GEO, weight: 500 });
      }
      seat(k);
    },
  },
  {
    team: 'bullion',
    modelledOn: 'Red Bull Bora',
    draw(k) {
      const N = '#1b2b40';
      const R = '#d9142e';
      for (const pen of k.body) {
        pen.fill(N).mosaic((x, v, r) => {
          const base = ramp([[0, '#182942'], [0.45, '#1c3344'], [0.6, '#1b4447'], [1, '#1c4a49']], (x + 26) / 52);
          return mix(base, v > 42 && x < 2 ? '#27306a' : base, 0.75 + r * 0.25);
        });
        pen.poly('#1f5a55', at([152, 232], [262, 232], [250, 262], [170, 282])).poly('#26346f', at([104, 300], [170, 282], [214, 318], [206, 392], [96, 392]));
        pen.poly('#22537c', at([228, 290], [262, 232], [300, 240], [262, 292])).poly('#1d5a50', at([262, 292], [330, 236], [330, 392], [226, 392], [214, 330]));
        pen.facets(0.13).collar('#22354f');
        for (const [s, top] of [[-1, '#f2cf3a'], [1, '#f1f1f1']] as const) {
          pen.poly(top, [[s * 9.4, 3.2], [s * 21, 6.4], [s * 21, 7.6], [s * 9.8, 4.6]]).poly(R, [[s * 9.4, 5.2], [s * 21, 8.4], [s * 21, 10.2], [s * 9.8, 7]]);
        }
      }
      k.front.mark(0, P(0, 159)[1], ingot, 1.02).word('BULLION', 0, P(0, 206)[1], 6.6, R, { ...HEAVY, gap: 0.07, fit: 26 });
      k.front.box('#f2f4f5', -9.4, 15.4, 8.6, 2.3).word('RED RAIL', -9.4, 15.4, 1.6, N, HEAVY).box('#f2f4f5', 9.6, 15.4, 8, 2.3).word('NORDVIK', 9.6, 15.4, 1.5, N, HEAVY).box(R, 9.8, 11.6, 3.8, 3);
      k.back.mark(0, 15, ingot, 1.05).word('BULLION', 0, 25.4, 7, R, { ...HEAVY, gap: 0.07, fit: 28 }).box('#f2f4f5', 0, 50, 10, 2.6).word('RED RAIL', 0, 50, 1.9, N, HEAVY);
      zip(k, '#0d1622');
      pockets(k, 'rgba(255,255,255,.16)');
      k.sleeveL.fill('#1d2d49').facets(0.14);
      k.sleeveR.fill('#1d4247').facets(0.14);
      for (const s of k.sleeves) {
        hem(s, R, 5.4);
        s.word('BULLION', 4, 13, 2.4, '#e8ecef', HEAVY);
      }
      for (const l of k.legs) {
        l.fill('#1a2c35').facets(0.12);
        l.poly('#f7e6c4', [[-9, 24], [8.6, 24], [7, 30], [9.2, 34], [6, 47], [-10, 47], [-8, 34]]);
        l.poly(R, [[-8, 24.8], [7.6, 24.8], [6, 30], [8.2, 34], [5, 47], [-9, 47], [-7, 34]]);
        l.poly('#ffc21a', [[-9, 38.5], [1, 36], [9.6, 40], [6.4, 47], [-10, 47]]);
        l.word('BULLION', 0, 31, 2.8, '#ffffff', { ...HEAVY, fit: 11.4 });
      }
      seat(k);
    },
  },
  {
    team: 'crimson',
    modelledOn: 'Lidl-Trek',
    gear: { bottle: '#1b67b5' },
    draw(k) {
      const B = '#174f92';
      const R = '#e8302a';
      const Y = '#fbdc1e';
      for (const pen of k.body) {
        pen.fill(B).mosaic((_x, v, r) => (v > 44 ? mix('#17467f', '#1d5a9e', r) : mix('#1b559b', '#2166b0', r)));
        pen.poly(R, at([210, 30], [330, 60], [330, 170], [314, 178], [226, 112], [226, 60])).poly(Y, at([258, 40], [350, 62], [350, 78], [262, 52]));
        pen.poly(R, at([70, 66], [150, 40], [156, 52], [70, 80])).facets(0.1).collar('#164a86');
      }
      k.front.mark(0, P(0, 177)[1], summit(true)).box(R, 0, P(0, 255)[1], 30, 9.2).word('CRIMSON', 0, P(0, 255)[1], 6, '#ffffff', { ...HEAVY, fit: 27 });
      k.front.box(Y, -10, 14.7, 9.4, 2.7).word('TREK RAIL', -10, 14.7, 1.7, B, HEAVY).box('#ffffff', 9.4, 15.2, 9.6, 1.5).word('FALCORA', 9.4, 15.2, 1.2, B, HEAVY).box('#f9a39d', 9.6, 11.2, 3.6, 1.5);
      k.back.mark(0, 17, summit(true), 1.05).box(R, 0, 32, 32, 9).word('CRIMSON', 0, 32, 6.2, '#ffffff', { ...HEAVY, fit: 29 }).box(Y, 0, 50, 9.4, 2.7).word('TREK RAIL', 0, 50, 1.7, B, HEAVY);
      seamText(k, 'TREK RAIL', '#8fc4f0', 1.8, 48);
      zip(k, '#0e3463');
      pockets(k);
      k.sleeveL.fill(Y).facets(0.1);
      hem(k.sleeveL, R, 7);
      k.sleeveL.poly('#1d5fae', [[-7, 9.5], [6.5, 9.5], [6.5, 22.6], [-7, 22.6]]).mark(-0.2, 16, summit(false), 0.78);
      k.sleeveR.fill('#1b67b5').facets(0.1).poly(R, [[30, -4], [9, -4], [13, 12], [30, 22]]).poly(Y, [[30, 21], [8, 24.4], [-30, 21], [-30, 34], [30, 34]]).poly('#2e8bd8', [[2, 24.8], [12, 24], [6, 34], [-6, 34]]);
      k.sleeveR.poly('#1d5fae', [[-6.5, 8], [7, 8], [7, 21], [-6.5, 21]]).mark(0.2, 14.4, summit(false), 0.78);
      for (const l of k.legs) {
        l.fill('#17294f').facets(0.13);
        l.poly('#2a67b5', [[-7, 20.6], [7.2, 20.6], [7.2, 34.6], [-7, 34.6]]).mark(0, 27.6, summit(false), 0.84);
        l.box('#46a7e0', 8.6, 38, 8, 1.8).word('CRIMSON', 5, 41, 2.1, '#ffffff', HEAVY);
      }
      seat(k);
    },
  },
  {
    team: 'grenat',
    modelledOn: 'INEOS Grenadiers',
    gear: { bottle: '#ee5a28', helmet: '#e2301d' },
    draw(k) {
      const tone = (x: number, v: number, r: number) => ramp([[0, '#f08a34'], [0.42, '#f0662c'], [0.68, '#e83a22'], [1, '#d32a20']], (x + 21 + (r - 0.5) * 13 + (v - 30) * -0.08) / 42);
      for (const pen of k.body) pen.fill('#ee5a28').mosaic(tone).facets(0.09).collar('#e2301d');
      const plate = (pen: Pen, v: number, s: number) =>
        pen.word('GRE', (pen.panel === 'back' ? 0.4 : -0.4) * s, v, 7.4 * s, '#ffffff', { ...GEO, weight: 500, align: 'right' }).word('NAT', (pen.panel === 'back' ? -0.4 : 0.4) * s, v, 7.4 * s, '#ffffff', { ...HEAVY, align: 'left' }).word('BLACK SALT', 0, v + 6.6 * s, 2.9 * s, '#ffffff', { ...HEAVY, wide: 1.1, gap: 0.08 });
      plate(k.front, P(0, 158)[1], 0.94);
      k.front.box('#ffffff', -10.6, 15, 4, 2, 1).box('#f7b58b', -6.6, 15, 4.4, 2, 1).word('MONTVAR', 9, 15, 2, '#ffffff', NARROW).line('#ffffff', 0.2, [[4, 16.7], [14, 16.7]]);
      plate(k.back, 17, 1.05);
      k.back.word('MONTVAR', 0, 50, 2.6, '#ffffff', NARROW);
      zip(k, '#8d2317');
      pockets(k);
      k.sleeveL.fill('#ef7a30').mosaic((_x, v, r) => mix('#f39a42', '#ec5f28', (v / 32) * 0.7 + r * 0.4)).facets(0.09);
      hem(k.sleeveL, '#e2361f', 4.6);
      k.sleeveR.fill('#8a2a30').mosaic((_x, v, r) => ramp([[0, '#c43326'], [0.35, '#8c2c31'], [0.75, '#4a2438'], [1, '#3a2138']], (v - 2) / 26 + (r - 0.5) * 0.2)).facets(0.1);
      hem(k.sleeveR, '#1d2547', 4.2);
      hem(k.sleeveR, '#d92f25', 1.8, 4.2);
      for (const s of k.sleeves) s.word('GRENAT', 3.5, 12, 2.7, '#ffffff', HEAVY);
      for (const l of k.legs) {
        l.fill('#1b2650').facets(0.12);
        thigh(l, 'GRENAT', '#ffffff', 4.2, 27, 0.5);
      }
      seat(k);
    },
  },
  {
    team: 'pinkedu',
    modelledOn: 'EF Education-EasyPost',
    draw(k) {
      const pinks = (r: number) => ramp([[0, '#d8347c'], [0.4, '#ec4f95'], [0.75, '#f473ad'], [1, '#f99cc6']], r);
      const shards: [string, Pt[]][] = [
        ['#f6d21f', at([138, 72], [198, 86], [160, 92])],
        ['#f6d21f', at([222, 100], [276, 116], [240, 122])],
        ['#f8b06c', at([134, 122], [200, 130], [146, 162])],
        ['#f6d21f', at([170, 296], [206, 300], [184, 316])],
        ['#f39a2c', at([202, 330], [212, 322], [212, 384], [200, 384])],
        ['#f6d21f', at([256, 322], [292, 306], [288, 324])],
        ['#f7a23a', at([118, 262], [128, 246], [134, 280])],
        ['#f6d21f', at([114, 318], [128, 322], [122, 340])],
        ['#f7a23a', at([292, 232], [312, 216], [306, 250])],
        ['#fbc1da', at([214, 296], [252, 320], [222, 340])],
      ];
      for (const pen of k.body) {
        pen.fill('#ee5598').mosaic((_x, _v, r) => pinks(r));
        for (const [col, pts] of shards) pen.poly(col, pts);
        pen.collar('#f283b4');
      }
      k.front.mark(0.4, 31, ruledP('#ffffff'), 1.02, -0.1).poly('#fbaacb', at([146, 276], [246, 260], [246, 276], [148, 292]));
      k.front.word('EDUCATION', -2.4, 43.6, 2.2, '#ffffff', { ...HEAVY, rot: -0.155 }).box('#ffe3ef', 9.4, 19, 10, 1.9).word('PINK FUND', 9.4, 19, 1.5, '#d8347c', HEAVY);
      k.back.poly('#ee5598', [[-13, 8], [13, 8], [13, 34], [-13, 34]]).mark(0, 16.4, ruledP('#ffffff'), 0.98, -0.1).word('PINK EDUCATION', 0, 30.4, 3.2, '#ffffff', { ...HEAVY, fit: 24 }).box('#ee5598', 0, 50, 15, 4.4).word('CAMPUS', 0, 50, 2.8, '#ffffff', HEAVY);
      seamText(k, 'PINK FUND', '#ffffff', 1.7, 40);
      zip(k, '#8f1f54');
      pockets(k);
      for (const s of k.sleeves) s.fill('#ee5598').mosaic((_x, _v, r) => pinks(r)).word('PINK', 3, 11.5, 3.9, '#ffffff', HEAVY).word('EDUCATION', 3, 15, 2, '#ffffff', HEAVY);
      k.sleeveL.poly('#f7a23a', [[18, 22], [24, 25], [18, 27]]);
      k.sleeveR.band('#f6d21f', 19, 24.4);
      for (const l of k.legs) {
        l.fill('#17171a').facets(0.08);
        thigh(l, 'PINK', '#ffffff', 6.4, 25);
        l.mark(1.5, 38.4, ruledP('#ffffff'), 0.26);
      }
      seat(k);
    },
  },
  {
    team: 'cobalt',
    modelledOn: 'Soudal Quick-Step',
    draw(k) {
      const B = '#1d4fb4';
      const K = '#17191f';
      const R = '#e02f2c';
      for (const pen of k.body) {
        pen.fill(B).mosaic((_x, v, r) => (v > 34 ? ramp([[0, '#1741a0'], [0.55, '#1f58c2'], [0.85, '#2a70d6'], [1, '#3a86e4']], r) : mix('#1b4aac', '#2358bf', r)));
        pen.poly('#f3f5f7', at([-10, 146], [104, 142], [316, 142], [430, 146], [430, 236], [314, 226], [106, 226], [-10, 236]));
        for (const s of [-1, 1]) pen.poly('#f3f5f7', [[s * 10.2, 7], [s * 18, 4.6], [s * 18.6, 8.4], [s * 10.6, 10.4]]);
        pen.facets(0.05).collar('#1a3f92');
      }
      k.front.box(R, 0, P(0, 163)[1], 26.4, 3.9).word('COBALT', 0, P(0, 194)[1], 6.2, K, { ...SLAB, fit: 26.4 }).poly('#e23550', at([194, 238], [204, 230], [228, 228], [212, 242]));
      k.front.mark(-8.2, 12.8, (c) => (circle(c, 0, 0, 2, '#ffffff'), circle(c, 0, 0, 1.7, R), circle(c, 0, 0, 0.9, '#ffffff'))).box('#f3f5f7', -8.6, 17, 10.6, 1.7).word('QUICK FLOOR', -8.6, 17, 1.25, B, HEAVY);
      k.front.mark(4.6, 14, (c) => shape(c, '#ffffff', [[0.9, -2.8], [-1.6, 0.6], [-0.1, 0.4], [-1, 2.9], [1.7, -0.7], [0.2, -0.4]]), 0.9).word('NORDVIK', 10.4, 14.4, 1.7, '#8fb4ee', NARROW);
      k.back.box(R, 0, 23.8, 30, 3.8).word('COBALT', 0, 29.4, 6.8, K, { ...SLAB, fit: 30 }).word('QUICK FLOOR', 0, 13.5, 3, '#ffffff', { ...HEAVY, fit: 20 }).word('NORDVIK', 0, 50, 2.6, '#ffffff', NARROW);
      zip(k, '#143a86');
      pockets(k);
      for (const s of k.sleeves) {
        s.fill(B).facets(0.09).band('#f3f5f7', 12.4, 23.6);
        s.box(R, 3.4, 16, 9, 2.2).word('COBALT', 3.4, 19.6, 2.8, K, SLAB);
      }
      for (const l of k.legs) l.fill('#2158c0').facets(0.12);
      pad(k, K);
      for (const l of k.legs) {
        hem(l, '#16181e', 5.4);
        l.box('#ffffff', 0.5, 23.6, 7, 17.6).box(R, 0.5, 23.6, 6, 16.6);
        thigh(l, 'COBALT', '#ffffff', 3.6, 23.6, 0.5, SLAB);
      }
      seat(k);
    },
  },
  {
    team: 'ivory',
    modelledOn: 'Alpecin-Deceuninck',
    gear: { bottle: '#3c5790', helmet: '#3c5790' },
    draw(k) {
      const B = '#3c5790';
      const W = '#f1ede2';
      for (const pen of k.body) {
        pen.fill(B).mosaic((_x, v, r) => mix(ramp([[0, '#46639d'], [0.6, '#3b568f'], [1, '#2f4478']], v / 62), '#5671a8', r * 0.28)).facets(0.07).collar(B, W);
      }
      seamText(k, 'IVORY HUNT', W, 2, 46);
      k.front.mark(0, P(0, 186)[1], badge('IVORY'), 0.98).word('hunt coffee', 0, P(0, 249)[1], 5, W, { ...NARROW, fit: 23 }).line('#a9b7d2', 0.35, [[-8, 42.6], [8, 42.6]]);
      k.front.mark(-9.4, 12.8, (c) => circle(c, 0, 0, 1.3, W)).word('ZENTRA', -10.8, 16.4, 1.7, W, HEAVY).box(W, 7.8, 12.8, 9, 1.9).word('ROASTERS', 7.8, 12.8, 1.4, B, HEAVY).box(W, 7.8, 17.6, 9, 1.4).word('H', -3.8, 16.6, 3.2, W, HEAVY);
      for (const [x, r] of [[-15.4, -0.42], [15.4, 0.42]]) k.front.word('IVORY', x, 9.8, 2.6, W, { ...HEAVY, rot: r });
      k.back.mark(0, 18, badge('IVORY'), 1.12).word('hunt coffee', 0, 31.4, 5.6, W, { ...NARROW, fit: 26 }).word('ZENTRA', 0, 50, 2.6, W, HEAVY);
      zip(k, '#26375f');
      pockets(k);
      for (const s of k.sleeves) {
        s.fill('#3d5891').facets(0.13).word('hunt coffee', 3, 9.4, 2.7, W, NARROW).mark(3, 18.6, badge('IVORY'), 0.44);
      }
      for (const l of k.legs) {
        l.fill('#31487a').facets(0.14);
        l.poly('#2c4170', [[-40, 37.2], [40, 37.2], [40, 50], [-40, 50]]);
        if (l === k.legL) thigh(l, 'hunt coffee', W, 3.8, 25, 0.8, NARROW);
        else l.mark(0.8, 24, badge('IVORY'), 0.7, Math.PI / 2);
      }
      seat(k);
    },
  },
  {
    team: 'marine',
    modelledOn: 'Decathlon AG2R / CMA',
    gear: { bottle: '#22c4b4', helmet: '#22c4b4' },
    draw(k) {
      const T = '#22c4b4';
      const N = '#232a55';
      for (const pen of k.body) {
        pen.fill(N).poly(T, at([-20, 20], [210, 20], [210, 246], [118, 304], [-20, 390])).poly('#eef1f2', at([-20, 390], [118, 304], [210, 246], [210, 400], [-20, 400]));
        pen.poly('#eef1f2', at([288, 40], [324, 40], [350, 112], [334, 140], [314, 146], [294, 92]));
        pen.facets(0.09).collar(T);
      }
      // The white line that runs down the wearer's left side.
      for (const pen of k.body) pen.poly('#eef1f2', at([311, 146], [316, 146], [303, 228], [311, 344], [306, 344], [297, 228]));
      k.front.box(N, -0.6, P(0, 200)[1], 17.4, 6).box('#22c4b4', -3, P(0, 200)[1], 7, 3.6).box('#f4f6f7', 6.6, P(0, 200)[1], 11.6, 4.6).word('MARINE', 6.6, P(0, 200)[1], 3, N, { ...HEAVY, fit: 10.4 });
      k.front.box('#f4f6f7', -9.8, P(0, 162)[1], 7, 4.9).word('DECA', -9.8, P(0, 162)[1], 2.3, '#14897e', HEAVY);
      k.front.box('#f4f6f7', 9.2, 14, 8.6, 1.3).box('#f4f6f7', 9.6, 18.2, 9.6, 1.4);
      k.back.box('#f4f6f7', 0, 18, 27, 7.4).word('MARINE DECA', 0, 18, 4.3, N, { ...HEAVY, fit: 25 }).word('DECA SHOP', 9, 50, 1.9, '#f4f6f7', NARROW);
      zip(k, '#f4f6f7', 'rgba(20,30,60,.4)');
      pockets(k);
      k.sleeveL.fill(T).facets(0.1).word('DECA', 3.4, 14, 3.8, '#f4f6f7', HEAVY);
      k.sleeveR.fill('#1f9fdc').facets(0.1).poly('#eef1f2', [[30, -4], [-30, -4], [-30, 4], [4, 4], [12, 9], [30, 14]]).word('MARINE', 2.4, 15.4, 3.2, '#f4f6f7', HEAVY);
      hem(k.sleeveR, '#eef1f2', 4.8);
      for (const l of k.legs) {
        l.fill('#1f2447').facets(0.13).line('#f4f6f7', 0.7, [[2, 17], [1.4, 36.5]]);
        thigh(l, 'MARINE', '#f4f6f7', 3.2, 24, -2.4);
      }
      seat(k);
    },
  },
  {
    team: 'movara',
    modelledOn: 'Movistar Team',
    draw(k) {
      const C = '#2fc3ea';
      const deep = (x: number, v: number, r: number) => ramp([[0, '#1b3fae'], [0.35, '#1e3c9e'], [0.62, '#1a2d7c'], [1, '#2250bb']], v / 62 + (r - 0.5) * 0.26 + Math.abs(x) * 0.002);
      for (const pen of k.body) {
        pen.fill('#1c3a98').mosaic(deep);
        // Brush strokes that break the colour lower down, like spray off a wave.
        pen.mark(0, 0, (c) => {
          for (let i = 0; i < 90; i++) {
            const h = Math.sin(i * 91.7) * 43758.5;
            const a = h - Math.floor(h);
            const b = Math.sin(i * 47.3) * 9631.7;
            const f = b - Math.floor(b);
            c.fillStyle = i % 3 ? 'rgba(20,32,96,.3)' : 'rgba(52,120,220,.26)';
            c.fillRect(-27 + a * 54, 36 + f * 20, 0.8 + a * 1.3, 2 + f * 5);
          }
        });
        pen.facets(0.08).collar(C);
      }
      k.front.mark(0, P(0, 193)[1], ridges(C), 1.12).word('movara', 0, 41, 3.6, C, { ...HEAVY, gap: 0.05 });
      k.front.word('BLUE PHONE', -9.2, 14.8, 2, C, NARROW).line(C, 0.45, [[-14.4, 16.6], [-3.8, 16.6]]).box(C, 9.4, 14.2, 10, 1.7, 0.8);
      for (const x of [-13.4, 13.4]) k.front.mark(x, 10, ridges(C), 0.22, x > 0 ? 0.3 : -0.3);
      k.back.mark(0, 16.6, ridges(C), 1.12).word('movara', 0, 30, 6, C, { ...HEAVY, gap: 0.04 }).word('BLUE PHONE', 0, 50, 2.6, C, NARROW);
      zip(k, '#101d55');
      pockets(k, 'rgba(255,255,255,.18)');
      for (const s of k.sleeves) {
        s.fill('#1c3a98').mosaic((_x, v, r) => (v + r * 7 > 28 ? ramp([[0, '#2c7fd6'], [1, '#3fd0ee']], r) : v + r * 7 > 24 ? '#235fc4' : ramp([[0, '#1a2f86'], [1, '#2148b0']], r))).facets(0.06).mark(3.4, 12, ridges(C), 0.36);
      }
      for (const l of k.legs) l.fill('#1c2350').facets(0.13);
      thigh(k.legL, 'movara', '#f0f4f8', 4, 21, -1);
      k.legL.mark(6.4, 33.6, ridges(C), 0.4);
      hem(k.legR, '#2547b8', 4.8);
      thigh(k.legR, 'movara', '#f0f4f8', 4, 24, 0.5);
      seat(k);
    },
  },
  {
    team: 'pearl',
    modelledOn: 'Bahrain Victorious',
    draw(k) {
      const G = '#e2a04a';
      const K = '#1a1715';
      for (const pen of k.body) {
        pen.fill('#e6391f').mosaic((_x, v, r) => (v < 16 && r > 0.62 ? mix('#ef8a34', '#f0a040', r) : ramp([[0, '#d9301b'], [0.5, '#ea4a24'], [1, '#f0672e']], r)));
        // Two broad ribbons crossing low on the body, one of them striped.
        pen.poly(G, at([128, 214], [178, 200], [300, 296], [262, 346])).poly('#efb45e', at([182, 262], [300, 214], [304, 250], [196, 322]));
        pen.poly('#e94824', at([116, 330], [268, 236], [292, 276], [128, 366]));
        for (let i = 0; i < 5; i++) pen.poly('#f3a14d', at([132 + i * 11, 236 + i * 2], [138 + i * 11, 234 + i * 2], [150 + i * 11, 320 - i * 8], [143 + i * 11, 324 - i * 8]));
        if (pen === k.front) pen.poly(K, at([214, 304], [258, 302], [246, 350], [228, 346])).poly(G, at([222, 310], [246, 306], [236, 336]));
        pen.facets(0.08).sides(K, 3.8).collar('#e23a20');
      }
      seamText(k, 'VICTOR GOLD', '#f6e6cf', 1.8, 38);
      k.front.word('PEARL', 0, P(0, 151)[1], 6.4, '#ffffff', { ...HEAVY, wide: 1.12, gap: 0.05 }).word('VICTORS', 0, P(0, 177)[1], 4, '#ffffff', { ...HEAVY, wide: 1.12, gap: 0.06 }).mark(6, 35.4, pearl('#ffffff'), 1.05);
      k.front.word('ZENTRA', -10.4, 15.6, 1.7, '#ffe9cf', NARROW).box('#f0b04c', -3.6, 15.4, 3.6, 2, 0.4).word('GOLD', 4.8, 15.6, 1.7, '#ffcf87', NARROW).mark(11.4, 15.6, pearl('#ffffff'), 0.36);
      k.back.word('PEARL', 0, 14, 8, '#ffffff', { ...HEAVY, wide: 1.1, gap: 0.05 }).word('VICTORS', 0, 21.4, 5, '#ffffff', { ...HEAVY, wide: 1.1, gap: 0.05 }).box(K, 0, 51, 15, 3.8).word('VICTOR GOLD', 0, 51, 2.4, '#ffffff', NARROW);
      zip(k, '#8c1c0f');
      pockets(k);
      for (const s of k.sleeves) {
        s.fill('#e6391f').mosaic((_x, v, r) => (v < 15 && r > 0.55 ? '#f09a3c' : ramp([[0, '#d9301b'], [1, '#ef6029']], r))).facets(0.07);
        s.word('PEARL', 2.6, 14.5, 3.6, '#ffffff', { ...HEAVY });
        hem(s, '#d9a65c', 6);
      }
      for (const l of k.legs) {
        l.fill(K).facets(0.08);
        l.poly('#d9a65c', [[-40, 37.4], [-14, 34.4], [14, 33.6], [40, 38.4], [40, 50], [-40, 50]]);
        thigh(l, 'PEARL', '#f6e6cf', 5, 22, 0.8);
        l.word('VICTORS', 5.6, 40, 2.2, '#ffffff', HEAVY);
      }
      seat(k);
    },
  },
  {
    team: 'loire',
    modelledOn: 'Groupama-FDJ',
    gear: { bottle: '#2348ae' },
    draw(k) {
      const B = '#2348ae';
      const N = '#1e3474';
      const R = '#e02a2c';
      const W = '#f2f4f7';
      for (const pen of k.body) {
        pen.fill(B).mosaic((_x, _v, r) => mix('#2040a0', '#2a55c0', r));
        pen.poly(W, at([210, 20], [440, 20], [440, 150], [330, 134], [262, 124], [210, 124]));
        pen.poly(N, at([-20, 180], [440, 180], [440, 212], [-20, 212])).poly('#2a5cc0', at([-20, 212], [440, 212], [440, 246], [-20, 246]));
        pen.poly(W, at([-20, 246], [210, 246], [210, 400], [-20, 400])).poly(R, at([210, 246], [440, 246], [440, 400], [210, 400]));
        pen.facets(0.08).sides('#23408f', 2.6, 22).collar('#2146a6');
      }
      seamText(k, 'BLUE GRAIN', W, 1.7, 40);
      k.front.poly(W, at([236, 243], [252, 211], [288, 211], [272, 243])).word('LOIRE', -9, P(0, 229)[1], 3.9, W, { ...HEAVY, fit: 15 });
      k.front.box(W, -11.6, 13, 4, 3, 1.2).word('MUTUAL', -5.4, 13, 1.7, '#a9c0f2', NARROW).poly(R, at([230, 122], [236, 110], [292, 110], [286, 122])).word('BLEU LOIRE', 9, P(0, 116.4)[1], 1.5, '#ffffff', HEAVY);
      k.back.word('BLEU LOIRE', 0, 21, 5.4, W, { ...HEAVY, fit: 28, stroke: N, strokeW: 1 }).poly(W, at([172, 243], [188, 211], [248, 211], [232, 243])).box(N, 0, 50.6, 12.6, 3.6).word('BLUE GRAIN', 0, 50.6, 2.1, W, NARROW);
      zip(k, W, 'rgba(20,30,70,.4)');
      pockets(k);
      k.sleeveL.fill(N).mosaic((_x, v, r) => mix(v < 10 ? B : N, '#2a4aa0', r * 0.4)).facets(0.08);
      k.sleeveR.fill(R).facets(0.1);
      for (const s of k.sleeves) {
        hem(s, R, 1.5);
        hem(s, W, 1.6, 1.5);
        hem(s, '#2a55bd', 3, 3.1);
        s.word('LOIRE', 3, 13.5, 3.7, W, HEAVY);
      }
      for (const l of k.legs) {
        l.fill('#223a75').facets(0.12);
        thigh(l, 'LOIRE', W, 4, 26, 0);
        l.band('#1d3269', 37.6, 50);
      }
      seat(k);
    },
  },
  {
    team: 'jayline',
    modelledOn: 'Team Jayco AlUla',
    gear: { bottle: '#35b2dc', helmet: '#2a2bb0' },
    draw(k) {
      const I = '#2a2bb0';
      const sky = (x: number, v: number, r: number) =>
        ramp([[0, '#f4fafb'], [0.17, '#dff1f5'], [0.27, '#8fd6ea'], [0.4, '#35b2dc'], [0.56, '#1fc0d6'], [0.68, '#1f8fd6'], [0.82, '#2352c6'], [1, I]], v / 62 + (r - 0.5) * 0.11 + Math.max(0, Math.abs(x) - 9) * 0.013 * (v > 26 ? 1 : 0));
      for (const pen of k.body) pen.fill('#35b2dc').mosaic(sky).facets(0.05).sides(I, 3, 16).collar('#2477cf');
      seamText(k, 'GREEN ORE', '#ffffff', 1.9, 42);
      const word: WordStyle = { ...HEAVY, italic: true, wide: 1.06 };
      k.front.word('Jayline', 0, P(0, 160)[1], 7.4, '#ffffff', { ...word, fit: 27, stroke: 'rgba(24,92,150,.28)', strokeW: 0.5 });
      k.front.mark(0, P(0, 216)[1], waves('#ffffff'), 1).word('GREEN ORE', 0, P(0, 249)[1], 3.8, '#ffffff', { ...GEO, weight: 500, fit: 20 });
      k.front.mark(-10, 13, (c) => circle(c, 0, 0, 1.2, '#1c2a55')).word('FALCORA', -8.2, 16, 1.6, '#1c2a55', NARROW).word('JL', 8, 12.6, 3, '#1c2a55', HEAVY).word('ALPINE DATA', 8, 16, 1.6, '#1c2a55', NARROW);
      k.back.word('Jayline', 0, 18, 9, '#ffffff', { ...word, fit: 31, stroke: 'rgba(24,92,150,.4)', strokeW: 0.6 }).mark(0, 27.2, waves('#ffffff'), 0.9).word('GREEN ORE', 0, 32.6, 3.6, '#ffffff', { ...GEO, weight: 500 });
      zip(k, '#1f5f9e');
      pockets(k, 'rgba(255,255,255,.2)');
      for (const s of k.sleeves) s.fill(I).mosaic((_x, _v, r) => mix('#2527a0', '#3338c4', r)).facets(0.06).word('Jayline', 3, 14, 4, '#ffffff', word);
      for (const l of k.legs) {
        l.fill('#22285c').facets(0.13);
        thigh(l, 'Jayline', '#ffffff', 5.2, 23, 0.6, { italic: true });
        hem(l, '#1f5fd0', 7.4);
      }
      seat(k);
    },
  },
  {
    team: 'lottosun',
    modelledOn: 'Intermarché-Wanty',
    gear: { bottle: '#c6ec1c', helmet: '#c6ec1c', frame: '#262c5a' },
    draw(k) {
      const W = '#f2f4f5';
      const Y = '#c6ec1c';
      const N = '#262c5a';
      for (const pen of k.body) {
        pen.fill(W);
        pen.poly(Y, at([84, 84], [160, 52], [192, 66], [200, 140], [168, 318], [114, 304], [110, 150], [60, 150]));
        pen.poly(N, at([216, 58], [262, 64], [294, 150], [214, 150])).poly(Y, at([254, 42], [330, 60], [334, 84], [270, 64]));
        pen.poly(N, at([-20, 296], [118, 304], [252, 336], [244, 400], [-20, 400])).poly(Y, at([252, 336], [306, 342], [440, 344], [440, 400], [244, 400]));
        pen.facets(0.065).collar('#dfe2e4');
      }
      k.front.word('LOTTO', -9.4, P(0, 174)[1], 5, '#17181c', { ...HEAVY, fit: 17 });
      k.front.mark(0, P(0, 178)[1], (c) => {
        const g = c.createLinearGradient(0.6, 0, 14.4, 0);
        g.addColorStop(0, '#ef5a5e');
        g.addColorStop(1, '#f7c3c4');
        c.fillStyle = g;
        c.fillRect(0.6, -2.3, 13.8, 4);
        c.fillStyle = '#c4313a';
        c.fillRect(0.6, 1.7, 13.8, 0.7);
      }).word('SUN', 7.4, P(0, 176)[1], 3, '#ffffff', { ...HEAVY, gap: 0.12 });
      k.front.box('#87a412', -8.4, 13.6, 7, 2.2).box('#87a412', -8.4, 17.8, 6.4, 1.4).word('TICKET', -8.4, 13.6, 1.5, W, HEAVY).word('CORSANO', 8, 14, 1.5, '#aab2dc', NARROW);
      k.back.box(W, 0, 20, 30, 19).word('LOTTO', 0, 18.6, 6.4, '#17181c', { ...HEAVY, fit: 24 }).box('#ea5a5e', 0, 24.8, 22, 3.8).word('SUN', 0, 24.8, 3, '#ffffff', { ...HEAVY, gap: 0.14 }).word('TICKET', 0, 57, 2.2, W, NARROW);
      zip(k, '#8f959c');
      pockets(k);
      k.sleeveL.fill(W).poly(Y, [[-30, -4], [30, -4], [30, 22], [6, 23.4], [-30, 14]]).facets(0.08);
      k.sleeveR.fill(W).poly(Y, [[-30, -4], [4, -4], [-3, 6], [-30, 9]]).facets(0.07);
      hem(k.sleeveR, N, 6);
      for (const s of k.sleeves) s.word('LOTTO', 3, 14, 3.6, '#17181c', HEAVY);
      for (const l of k.legs) {
        l.fill('#23284f').facets(0.13).line('#f4f6f7', 0.7, [[1.8, 17], [1, 35]]);
        thigh(l, 'LOTTO SUN', '#f4f6f7', 3.4, 23, -2.6);
        l.box('#e24b58', 5, 40, 13.4, 3.6, 0.5).box('#ffffff', 5, 40, 12.4, 2.6, 0.4).word('LOTTO SUN', 5, 40, 1.8, N, HEAVY);
      }
      seat(k);
    },
  },
  {
    team: 'astera',
    modelledOn: 'Astana Qazaqstan',
    draw(k) {
      const T = '#1fb0cc';
      const Y = '#f0d23a';
      const N = '#1f3259';
      for (const pen of k.body) pen.fill(T).mosaic((_x, _v, r) => mix('#18a2bf', '#2cbcd8', r)).facets(0.08).collar(T, Y);
      const word = (pen: Pen, v: number, s: number) =>
        pen.word('ASTERA', 0, v, 6 * s, Y, { ...GEO, italic: true, wide: 1.12, fit: 29 * s }).mark(0, v + 4 * s, (c) => {
          c.strokeStyle = Y;
          c.lineWidth = 0.5;
          c.beginPath();
          c.moveTo(-14.6 * s, 0.6);
          c.quadraticCurveTo(0, -1.4, 14.6 * s, 0.6);
          c.stroke();
        });
      word(k.front, P(0, 160)[1], 0.94);
      k.front.mark(15.4, P(0, 330)[1], rays(Y), 1.05).word('STEPPE AIR', 0, 32.6, 2, '#e8fbff', NARROW);
      word(k.back, 17.4, 1.05);
      k.back.word('STEPPE AIR', 0, 26, 3, '#ffffff', NARROW).mark(-15, 50, rays(Y), 1).word('CORSANO', 0, 51, 2.2, N, HEAVY);
      zip(k, '#14718a');
      pockets(k);
      for (const s of k.sleeves) {
        s.fill(T).facets(0.12).word('ASTERA', 3, 13.4, 3.2, Y, { ...GEO, italic: true });
        hem(s, Y, 3, 1.9);
      }
      for (const l of k.legs) l.fill(T).facets(0.12);
      pad(k, N);
      for (const l of k.legs) {
        l.band(N, 37, 40.8);
        l.band('#e8fbff', 40.8, 41.5);
        l.band(N, 42.2, 50);
        thigh(l, 'ASTERA', Y, 4.4, 24, 0, { ...GEO, italic: true });
      }
      seat(k);
    },
  },
];
