import { seamAt } from '../world/kitAtlas';
import { circle, hem, HEAVY, pockets, seat, shape, zip, type Pt } from './kitArt';
import type { KitPens, Pen } from './kitPen';

/*
 * The leaders' jerseys: yellow, pink and red for the race lead, green for points, polka dots for the
 * mountains. Laid out after a picture the owner chose (2026-12-26), which shows the fronts only: the
 * backs are ours. Its real makers' and sponsors' logos are replaced by our own marks in the same places.
 */

export interface LeaderArt {
  id: 'leadyellow' | 'leadpink' | 'leadred' | 'leadgreen' | 'leadpolka';
  name: string;
  /** Who wears it. */
  worn: string;
  draw(k: KitPens): void;
}

type Ctx = CanvasRenderingContext2D;
export type Mark = (c: Ctx) => void;

const INK = '#232427';
const WHITE = '#f3f2ee';

// ---- Marks, drawn about their own centre in cm. ----

/** The jersey maker's mark: a wheel rolling over two slopes. About 6 wide. */
export const maker = (wheel: string, left: string, right: string): Mark => (c) => {
  shape(c, left, [[-3, 2.4], [-1.5, -0.1], [0.1, 2.4]]);
  shape(c, right, [[0.5, 2.4], [1.7, 0.5], [3, 2.4]]);
  c.strokeStyle = wheel;
  c.lineWidth = 0.6;
  c.beginPath();
  c.arc(0.35, -1, 1.45, 0, Math.PI * 2);
  c.stroke();
  c.lineWidth = 0.22;
  c.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = 0.3 + (i * Math.PI) / 3;
    c.moveTo(0.35 - Math.cos(a) * 1.3, -1 - Math.sin(a) * 1.3);
    c.lineTo(0.35 + Math.cos(a) * 1.3, -1 + Math.sin(a) * 1.3);
  }
  c.stroke();
};

/** The name bar under it, rising a little to the right, with a slanted end in a second colour. */
const nameBar = (bar: string, end: string, text: string): Mark => (c) => {
  c.rotate(-0.035);
  shape(c, bar, [[-4.6, -1.1], [2.9, -1.1], [2.3, 1.1], [-4.6, 1.1]]);
  shape(c, end, [[2.9, -1.1], [4.7, -1.1], [4.1, 1.1], [2.3, 1.1]]);
  c.scale(0.0112, 0.0112);
  c.font = '800 100px "Avenir Next Condensed", "Avenir Next", Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = text;
  c.fillText('CYCLEBUDDY', -92, 6);
};

/** Yellow, the race against the clock: a stopwatch's open rim and its two hands. About 13 wide. */
const clock = (color: string): Mark => (c) => {
  // The rim swells towards the bottom: the gap between two shifted ellipses.
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(0, 0, 6.6, 4.7, 0, -2.45, 0.42, true);
  c.ellipse(0.25, -0.34, 6.45, 4.55, 0, 0.42, -2.45, false);
  c.closePath();
  c.fill();
  shape(c, color, [[-4.4, -4.2], [-3.4, -4.3], [-3.1, -0.6], [6.4, 0.1], [6.5, 0.65], [-4.2, 0.7]]);
  circle(c, -3.65, 0.05, 1, color);
  c.strokeStyle = color;
  c.lineWidth = 0.34;
  c.beginPath();
  for (const a of [0.85, 1.57, 2.3]) {
    c.moveTo(Math.cos(a) * 5.2, Math.sin(a) * 3.7);
    c.lineTo(Math.cos(a) * 4.3, Math.sin(a) * 3.05);
  }
  c.stroke();
};

/** Red: a road climbing in bends to a flag, on a white patch. 10 wide. */
const road = (color: string, patch: string): Mark => (c) => {
  c.fillStyle = patch;
  c.beginPath();
  c.roundRect(-5.1, -4, 10.2, 8, 0.9);
  c.fill();
  c.strokeStyle = color;
  c.lineWidth = 0.95;
  c.lineJoin = c.lineCap = 'round';
  c.beginPath();
  c.moveTo(3.7, 2.5);
  c.lineTo(-1.2, 1.9);
  c.quadraticCurveTo(-2.6, 1.5, -1.3, 0.8);
  c.lineTo(1.1, -0.1);
  c.quadraticCurveTo(2, -0.7, 0.7, -1);
  c.lineTo(-2.4, -1.3);
  c.stroke();
  shape(c, color, [[-3.1, -2.9], [-0.3, -2.5], [-2.5, -1.7], [-2.5, -1], [-3.1, -1]]);
};

/** Green: a sprig of two leaves on a dark patch. 8.4 wide. */
const sprig = (leaf: string, patch: string): Mark => (c) => {
  c.fillStyle = patch;
  c.fillRect(-4.2, -3.5, 8.4, 7);
  c.fillStyle = leaf;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(0, 0.9);
    c.bezierCurveTo(s * 0.4, -1.3, s * 1.5, -1.9, s * 3.1, -2.3);
    c.bezierCurveTo(s * 3.2, -0.4, s * 2, 1.1, 0, 1.1);
    c.fill();
  }
  shape(c, leaf, [[-0.5, 0.6], [0.5, 0.6], [0.28, 2.8], [-0.28, 2.8]]);
};

/** Polka dots, the climbers: two peaks over a blue line. 9.4 wide. */
const peaks = (rock: string, line: string | null): Mark => (c) => {
  shape(c, rock, [[-4.5, 1.9], [-1.7, -2.4], [-0.1, 0], [1.6, -2.2], [4.5, 1.9]]);
  if (line) {
    c.fillStyle = line;
    c.fillRect(-4.6, 2.5, 9.2, 1.05);
  }
};

// ---- Pieces every one of the five is sewn from. ----

/** A panel along the side seam, `inset` cm wide on this half, with slanted ends. Meets its twin on the other half. */
function flank(pen: Pen, color: string, inset: number, from: number, to: number, slant = 1.1): void {
  pen.mark(0, 0, (c) => {
    c.fillStyle = color;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * 40, from + slant);
      c.lineTo(s * seamAt(from), from + slant);
      c.lineTo(s * (seamAt(from) - inset), from);
      for (let v = from + 1; v < to; v++) c.lineTo(s * (seamAt(v) - inset), v);
      c.lineTo(s * (seamAt(to) - inset), to);
      c.lineTo(s * seamAt(to), to - slant);
      c.lineTo(s * 40, to - slant);
      c.closePath();
      c.fill();
    }
  });
}

/** A strip along the shoulder seam, half on the front and half on the back. */
function shoulder(pen: Pen, color: string): void {
  pen.mark(0, 0, (c) => {
    c.fillStyle = color;
    for (const s of [-1, 1]) {
      c.beginPath();
      for (let v = 4.6; v <= 8.6; v += 0.5) c.lineTo(s * (seamAt(v) - 3.6), v + 1.2);
      c.lineTo(s * 40, 9.8);
      c.lineTo(s * 40, 4.6);
      c.closePath();
      c.fill();
    }
  });
}

/** Two slanted tabs on the collar. */
function tabs(k: KitPens, color: string): void {
  for (const s of [-1, 1]) k.front.mark(s * 5.6, 65, (c) => shape(c, color, [[-1.5, -0.9 - s * 0.25], [1.5, -0.9 + s * 0.25], [1.5, 0.9 + s * 0.25], [-1.5, 0.9 - s * 0.25]]));
}

/** A bar round the outside of a sleeve or leg. */
const bar = (pen: Pen, color: string, from: number, to: number, half: number) => pen.box(color, 0, (from + to) / 2, half * 2, to - from);

interface Shorts {
  cloth: string;
  /** The seam line down the front of each thigh. */
  seam: string;
  side: string;
  hem: string;
  /** The small bar above the left knee. */
  tag?: string;
}

export function shorts(k: KitPens, o: Shorts): void {
  for (const l of k.legs) {
    l.fill(o.cloth).facets(0.09);
    // The dark centre panel between the seam lines.
    l.poly('rgba(255,255,255,.035)', [[-40, -2], [9.5, -2], [8.8, 19.8], [17, 27.9], [15.8, 37.4], [-40, 37.4]]);
    l.line(o.seam, 0.7, [[9.5, 0], [8.8, 19.8], [17, 27.9], [15.8, 37.6]]);
    l.poly(o.side, [[-3.9, 14], [3.1, 14], [3.9, 14.9], [3.9, 30.7], [-3.9, 30.7]]);
    hem(l, o.hem, 5.6);
    l.band('rgba(0,0,0,.3)', 37.2, 37.45);
  }
  if (o.tag) k.legR.mark(11, 33.4, (c) => shape(c, o.tag!, [[-3.1, -0.75], [3.1, -1.05], [3.1, 0.75], [-3.1, 1.05]]));
  seat(k);
}

/** Facets, zip with its puller, pockets: what is sewn last. */
export function finish(k: KitPens, collar: string, teeth: string, facets = 0.1): void {
  for (const pen of k.body) pen.collar(collar).facets(facets);
  for (const s of k.sleeves) s.facets(facets);
  zip(k, teeth, 'rgba(0,0,0,.3)');
  k.front.box('#3d4045', 0, 7.5, 1, 3.2, 0.25);
  pockets(k, 'rgba(0,0,0,.2)');
}

/** The maker's side of the chest, and the same small on the pockets. */
function signature(k: KitPens, mark: Mark, name: Mark): void {
  k.front.mark(-9.5, 11.6, mark).mark(-9.4, 16.9, name);
  k.back.mark(0, 51.4, name, 1.15);
}

const yellow: LeaderArt = {
  id: 'leadyellow',
  name: 'Yellow',
  worn: 'Race leader: France Tour, other stage races',
  draw(k) {
    const Y = '#f8d714';
    const NAVY = '#24425f';
    for (const pen of k.body) {
      pen.fill(Y);
      flank(pen, INK, 4.4, 30.6, 39);
      flank(pen, INK, 4.4, 44.6, 53.2);
      // The clock's rim again, thin, over each shoulder.
      pen.mark(0, 0, (c) => {
        c.strokeStyle = NAVY;
        c.lineWidth = 0.3;
        for (const s of [-1, 1]) {
          c.beginPath();
          c.ellipse(s * 15.6, 3.4, 5, 3.6, s * 0.4, 0.1, Math.PI - 0.1);
          c.stroke();
        }
      });
    }
    for (const s of k.sleeves) s.fill(Y);
    finish(k, Y, '#b89a0c');
    tabs(k, INK);
    signature(k, maker(NAVY, INK, '#d8322c'), nameBar(INK, '#a98f3a', Y));
    k.front.mark(9.6, 13.9, clock(NAVY));
    k.back.mark(0, 17.6, clock(NAVY), 1.75).word('LEADER', 0, 29.4, 4, INK, { ...HEAVY, gap: 0.12 });
    for (const s of k.sleeves) s.mark(1.2, 19.6, clock(NAVY), 0.72);
    shorts(k, { cloth: INK, seam: '#4b4d52', side: Y, hem: Y, tag: Y });
  },
};

const pink: LeaderArt = {
  id: 'leadpink',
  name: 'Pink',
  worn: 'Race leader: Italy Tour',
  draw(k) {
    const PINK = '#ee8b9c';
    const PLUM = '#8f3554';
    for (const pen of k.body) {
      pen.fill(PINK);
      flank(pen, PLUM, 2.6, 14, 31.4);
      flank(pen, WHITE, 4.4, 30.8, 41.8);
      flank(pen, PLUM, 4.4, 41.8, 52.6);
      shoulder(pen, PLUM);
    }
    for (const s of k.sleeves) {
      s.fill(PINK);
      bar(s, PLUM, 15.8, 18, 6);
      bar(s, PLUM, 20, 21.7, 6);
      hem(s, WHITE, 5.8);
    }
    finish(k, PINK, '#a9546a');
    const ring: Mark = (c) => {
      circle(c, 0, 0, 2.5, WHITE);
      circle(c, 0, 0, 2.05, '#e8566c');
    };
    signature(k, ring, nameBar('#4c2338', '#c04a6b', '#f7c3cc'));
    const bars: Mark = (c) => {
      shape(c, WHITE, [[-5.7, -2.5], [5.7, -2.2], [5.7, -0.4], [-5.7, -0.6]]);
      shape(c, PLUM, [[-5.7, 0.1], [5.7, 0.3], [5.7, 2.3], [-5.7, 2]]);
    };
    k.front.mark(9.3, 13.2, bars);
    k.back.mark(0, 11.4, ring, 1.25).mark(0, 20, bars, 1.75).word('LEADER', 0, 29.4, 4, PLUM, { ...HEAVY, gap: 0.12 });
    shorts(k, { cloth: '#23263a', seam: '#d77f93', side: PINK, hem: PINK, tag: '#ef7489' });
  },
};

const red: LeaderArt = {
  id: 'leadred',
  name: 'Red',
  worn: 'Race leader: Spanish Tour',
  draw(k) {
    const RED = '#dc1f2b';
    const DEEP = '#a31620';
    for (const pen of k.body) {
      pen.fill(RED);
      flank(pen, DEEP, 2.4, 14, 31);
      flank(pen, WHITE, 4.2, 30.8, 52.6);
      shoulder(pen, WHITE);
    }
    for (const s of k.sleeves) {
      s.fill(RED);
      bar(s, WHITE, 11.4, 18.4, 5.2);
      bar(s, WHITE, 20.4, 22, 5.2);
      hem(s, DEEP, 5.6);
    }
    finish(k, RED, '#8d121b');
    tabs(k, WHITE);
    signature(k, maker(WHITE, '#2f5fa8', INK), nameBar(INK, WHITE, WHITE));
    k.front.mark(9.4, 13.9, road(RED, WHITE));
    k.back.mark(0, 16.8, road(RED, WHITE), 1.7).word('LEADER', 0, 29.4, 4, WHITE, { ...HEAVY, gap: 0.12 });
    shorts(k, { cloth: INK, seam: '#c9252f', side: RED, hem: RED, tag: WHITE });
  },
};

const green: LeaderArt = {
  id: 'leadgreen',
  name: 'Green',
  worn: 'Points leader',
  draw(k) {
    const GREEN = '#22a84f';
    const DEEP = '#136b38';
    for (const pen of k.body) {
      pen.fill(GREEN);
      flank(pen, DEEP, 5.4, 14, 54);
      flank(pen, WHITE, 3.8, 30.8, 42);
      flank(pen, WHITE, 3.8, 43.2, 51);
      shoulder(pen, WHITE);
    }
    for (const s of k.sleeves) {
      s.fill(GREEN);
      s.poly(WHITE, [[-3.4, 11.2], [3.4, 11.2], [5, 13.4], [5, 16.6], [2.6, 18.8], [-2.6, 18.8], [-5, 16.6], [-5, 13.4]]);
      bar(s, WHITE, 20.6, 22.2, 5);
      hem(s, DEEP, 5.6);
    }
    finish(k, GREEN, '#0f5a2e');
    tabs(k, WHITE);
    signature(k, maker(WHITE, DEEP, '#d8322c'), nameBar(INK, WHITE, WHITE));
    const patch: Mark = (c) => {
      sprig(WHITE, DEEP)(c);
      c.fillStyle = WHITE;
      c.fillRect(-4.2, 4, 8.4, 1.8);
    };
    k.front.mark(9.2, 13, patch);
    k.back.mark(0, 14.6, patch, 1.55).word('POINTS', 0, 29.4, 4, WHITE, { ...HEAVY, gap: 0.12 });
    shorts(k, { cloth: INK, seam: '#2b9a51', side: GREEN, hem: GREEN, tag: WHITE });
    for (const l of k.legs) l.poly(WHITE, [[0, 20.6], [2.6, 24], [0, 27.4], [-2.6, 24]]);
  },
};

const polka: LeaderArt = {
  id: 'leadpolka',
  name: 'Polka dot',
  worn: 'Mountains leader',
  draw(k) {
    const DOT = '#d3222b';
    const BLUE = '#2a5fb4';
    const SNOW = '#f5f4f1';
    /** Dots in staggered rows. `gap` between dots of a row, `free` keeps a place for the marks. */
    const dots = (pen: Pen, r: number, first: number, step: number, last: number, gap: (v: number) => number, free: (x: number, v: number) => boolean, odd = 0) => {
      const m = pen.panel === 'back' || pen.region.flip ? -1 : 1;
      pen.mark(0, 0, (c) => {
        for (let v = first, row = odd; v <= last; v += step, row++) {
          for (let i = -4; i <= 4; i++) {
            const x = (i + (row % 2 ? 0.5 : 0)) * gap(v);
            if (!free(x, v)) circle(c, x * m, v, r, DOT);
          }
        }
      });
    };
    // Half the body is two and a half gaps wide, so a row either has a whole dot on the seam or none near it.
    const across = (v: number) => (v < 12 ? 9.6 : seamAt(v) / 2.5);
    const onChest = (x: number, v: number) => (x < 0 ? Math.abs(x + 9.4) < 6.6 && v > 8 && v < 19.4 : x > 0 && Math.abs(x - 9.4) < 6.6 && v > 8 && v < 18.6);
    const onBack = (x: number, v: number) => (Math.abs(x) < 13 && v > 8.5 && v < 32) || (Math.abs(x) < 7 && v > 48.5 && v < 54.5);
    k.front.fill(SNOW);
    k.back.fill(SNOW);
    dots(k.front, 2, 2.2, 5.18, 62, across, onChest);
    dots(k.back, 2, 2.2, 5.18, 62, across, onBack);
    for (const pen of k.body) {
      pen.mark(0, 0, (c) => {
        // Two thin red frames at the seam, open towards the back of the body panel.
        c.strokeStyle = '#b8323a';
        c.lineWidth = 0.4;
        for (const s of [-1, 1]) {
          for (const [a, b] of [[30.8, 38.6], [44.8, 52.4]]) {
            c.beginPath();
            c.moveTo(s * 40, a);
            c.lineTo(s * (seamAt(a) - 3.6), a);
            c.lineTo(s * (seamAt(b) - 3.6), b);
            c.lineTo(s * 40, b);
            c.stroke();
          }
        }
      });
    }
    for (const s of k.sleeves) {
      s.fill(SNOW);
      dots(s, 2, 6, 5.18, 24, () => 8.6, (x, v) => Math.abs(x) < 5.6 && v > 13.4 && v < 22.8, 1);
      s.mark(0, 17.6, peaks(DOT, BLUE), 0.98);
      hem(s, DOT, 5.6);
    }
    finish(k, SNOW, '#b9b8b4', 0.07);
    for (const x of [-9.4, -5, 5, 9.4]) k.front.mark(x, 64.8, (c) => circle(c, 0, 0, 1.05, DOT));
    for (const x of [-9.4, -4.7, 0, 4.7, 9.4]) k.back.mark(x, 64.8, (c) => circle(c, 0, 0, 1.05, DOT));
    signature(k, maker(INK, BLUE, DOT), nameBar('#2b3140', '#9a9da3', SNOW));
    k.front.mark(9.6, 13, peaks(DOT, BLUE), 1.08);
    k.back.mark(0, 16, peaks(DOT, BLUE), 2.2).word('MOUNTAINS', 0, 28.8, 3.7, DOT, { ...HEAVY, gap: 0.08, fit: 20.5 });
    shorts(k, { cloth: INK, seam: '#4b4d52', side: SNOW, hem: SNOW });
    for (const l of k.legs) dots(l, 1.3, 38.9, 3, 42.4, () => 6.75, () => false);
    // A hexagon on the right knee, the peaks on the left one.
    k.legL.mark(11, 32.6, (c) => {
      const hex: Pt[] = [[0, -2.8], [2.5, -1.7], [2.5, 1.2], [0, 2.8], [-2.5, 1.2], [-2.5, -1.7]];
      shape(c, SNOW, hex);
      c.strokeStyle = DOT;
      c.lineWidth = 0.42;
      c.lineJoin = 'round';
      c.beginPath();
      for (const p of hex) c.lineTo(...p);
      c.closePath();
      c.stroke();
    });
    k.legR.mark(11, 32.4, (c) => {
      c.fillStyle = SNOW;
      c.fillRect(-3.2, -2.8, 6.4, 5.6);
      c.translate(0, 0.35);
      c.scale(0.6, 0.6);
      peaks(DOT, null)(c);
    });
  },
};

export const LEADER_KITS: LeaderArt[] = [yellow, pink, red, green, polka];
