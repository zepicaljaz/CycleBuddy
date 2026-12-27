import { circle, hem, pockets, seat, shape, zip } from '../career/kitArt';
import type { KitPens, Pen, WordStyle } from '../career/kitPen';
import { BODY, torsoW } from '../world/kitAtlas';
import type { Ctx, PlayerKitArt, Pt } from './playerKitTools';

/*
 * Seven of the player's jerseys, the club kits: plain cloth in two or three quiet colours, one band
 * or stripe, and a small club name on the chest. Laid out after a picture the owner chose
 * (2026-12-26), which shows the fronts only: the backs are ours. x is + on the wearer's left, where
 * the one-sided details are (a sleeve band, a leg mark). All clubs and emblems are invented.
 */

const CLUB: WordStyle = { font: '"DIN Alternate"', weight: 700, gap: 0.03 };

/** Club lettering: text, x, v, size, the widest it may get, and the gap between letters. Drawn a little fatter than the font, to hold up small. */
type Line = [text: string, x: number, v: number, size: number, fit: number, gap?: number];
function say(pen: Pen, color: string, ...text: Line[]): void {
  for (const [line, x, v, size, fit, gap = 0.04] of text) pen.word(line, x, v, size, color, { ...CLUB, gap, fit, stroke: color, strokeW: size * 0.05 });
}

/** A stripe down the body between two front-view x, out to the shoulder line and no further. */
function stripe(pen: Pen, color: string, a: number, b: number, from: number, to: number): void {
  const [left, right]: [Pt[], Pt[]] = [[], []];
  for (let v = from; v <= to; v++) {
    const out = torsoW(Math.min(46, BODY.top - v)) * 0.996;
    left.push([Math.min(a, out), v]);
    right.push([Math.min(b, out), v]);
  }
  pen.poly(color, [...left, ...right.reverse()]);
}

/** The big cloth facets of the picture: a shaded side under each arm, a light one above the hem. */
function cut(pen: Pen): void {
  for (const s of [-1, 1]) {
    pen.poly('rgba(0,0,0,.1)', [[s * 24, 24], [s * 14, 27.6], [s * 6.9, 53.2], [s * 15.3, 46.6], [s * 24, 48]]);
    pen.poly('rgba(255,255,255,.04)', [[s * 15.3, 46.6], [s * 6.9, 53.2], [s * 18, 60.4], [s * 24, 60.4], [s * 24, 48]]);
    pen.poly('rgba(255,255,255,.03)', [[0, 11], [s * 9, 7], [s * 13, 16], [s * 6, 25], [0, 24]]);
  }
}

/** What every club kit has: facets, zip with its puller, three pockets, plain shorts with a stitched gripper. */
function sew(k: KitPens, collar: string, shorts: string): void {
  for (const pen of k.body) {
    cut(pen);
    pen.facets(0.035).collar(collar);
  }
  for (const s of k.sleeves) s.facets(0.05);
  zip(k, 'rgba(0,0,0,.34)', 'rgba(0,0,0,.45)');
  k.front.box('#8d9093', 0, 7.4, 0.8, 3.4, 0.25);
  pockets(k, 'rgba(0,0,0,.24)');
  for (const l of k.legs) l.fill(shorts).facets(0.08).band('rgba(0,0,0,.4)', 37.3, 37.6);
  seat(k);
}

/** Summit Amateurs: a ridge with one high top, about 5 wide, feet on y = 0. */
const ridge = (color: string) => (c: Ctx) =>
  shape(c, color, [[-2.5, 0], [-1.5, -0.7], [-1.1, -0.55], [-0.35, -1.3], [-0.3, -1.75], [0.1, -2.3], [0.5, -1.6], [0.6, -1.15], [1.05, -0.95], [1.4, -0.5], [2.2, 0]]);

/** The Summit badge: ridge and name in a hexagon, 11.6 wide. */
function badge(pen: Pen, x: number, v: number, s: number, color: string): void {
  pen.mark(x, v, (c) => {
    c.strokeStyle = color;
    c.lineWidth = 0.36;
    c.lineJoin = 'round';
    c.beginPath();
    for (const [a, b] of [[0, -4.6], [5.8, -2.5], [5.8, 2.5], [0, 4.6], [-5.8, 2.5], [-5.8, -2.5]]) c.lineTo(a, b);
    c.closePath();
    c.stroke();
    c.translate(0, -0.95);
    ridge(color)(c);
  }, s);
  say(pen, color, ['SUMMIT', x, v + 0.55 * s, 2.35 * s, 9.2 * s, 0.08], ['AMATEURS', x, v + 2.35 * s, 1.05 * s, 6 * s, 0.16]);
}

/** Metro Crit Club: a baguette across a spanner, about 5.4 wide; `ground` is the cloth behind it. */
const baguette = (color: string, ground: string) => (c: Ctx) => {
  c.save();
  c.rotate(Math.PI / 4);
  c.fillStyle = color;
  c.fillRect(-2.6, -0.28, 5.2, 0.56);
  for (const s of [-1, 1]) {
    circle(c, s * 2.75, 0, 0.82, color);
    shape(c, ground, [[s * 2.7, -0.3], [s * 3.9, -0.42], [s * 3.9, 0.42], [s * 2.7, 0.3]]);
  }
  c.rotate(-Math.PI / 2);
  for (const [grow, col] of [[0.32, ground], [0, color]] as const) {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(0, 0, 3.9 + grow, 1.02 + grow, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = ground;
  c.lineWidth = 0.24;
  c.beginPath();
  for (const x of [-1.9, -0.6, 0.7, 2]) {
    c.moveTo(x - 0.35, 0.42);
    c.lineTo(x + 0.35, -0.42);
  }
  c.stroke();
  c.restore();
};

/** Coastal Velo: a scallop, about 5 wide; `ground` shows between its ribs. */
const scallop = (color: string, ground: string) => (c: Ctx) => {
  const [lobes, foot]: [number, Pt] = [7, [0, 1.5]];
  const at = (i: number, r = 1): Pt => {
    const a = Math.PI + (i / lobes) * Math.PI;
    return [foot[0] + Math.cos(a) * 2.45 * r, 0.7 + Math.sin(a) * 2.3 * r];
  };
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(...foot);
  c.lineTo(...at(0));
  for (let i = 0; i < lobes; i++) c.quadraticCurveTo(...at(i + 0.5, 1.2), ...at(i + 1));
  c.closePath();
  c.fill();
  shape(c, color, [[-1.35, 1], [1.35, 1], [1.15, 1.75], [-1.15, 1.75]]);
  c.strokeStyle = ground;
  c.lineWidth = 0.2;
  c.beginPath();
  for (let i = 1; i < lobes; i++) {
    c.moveTo(...at(i, 0.98));
    c.lineTo(foot[0] + (at(i)[0] - foot[0]) * 0.2, foot[1] + (at(i)[1] - foot[1]) * 0.2);
  }
  c.stroke();
};

const roast: PlayerKitArt = {
  id: 'roast',
  draw(k) {
    const NAVY = '#20304a';
    const RUST = '#c0663f';
    for (const pen of k.body) pen.fill(NAVY).band(RUST, 24.2, 29.4);
    for (const s of k.sleeves) s.fill(NAVY);
    k.sleeveR.band(RUST, 19.2, 24.8);
    sew(k, NAVY, '#19273d');
    say(k.front, RUST, ['ROAST &', 9.5, 17, 2.9, 11.2], ['RIDE CO.', 9.5, 20, 2.9, 11.2]);
    say(k.back, RUST, ['ROAST & RIDE', 0, 17.4, 4.6, 27], ['MASTERS', 0, 52.4, 1.9, 9, 0.2]);
    say(k.legR, RUST, ['ROAST &', 0, 30, 2.7, 10], ['RIDE CO.', 0, 32.8, 2.7, 10]);
  },
};

const nordic: PlayerKitArt = {
  id: 'nordic',
  draw(k) {
    const SLATE = '#566268';
    const SNOW = '#e4e3de';
    const PINE = '#245f4c';
    for (const pen of k.body) pen.fill(SNOW).band(SLATE, -5, 29.6);
    k.sleeveL.fill(SLATE);
    k.sleeveR.fill(SNOW).band(PINE, 17.6, 40);
    sew(k, SLATE, '#303d44');
    say(k.front, SNOW, ['NORDIC', 9.5, 17, 3.1, 10.8]);
    say(k.front, '#c9cfd0', ['VÉLO CLUB', 9.5, 19.9, 2.4, 10.8]);
    say(k.back, SNOW, ['VÉLO NORDIC', 0, 18.6, 4.6, 27]);
    k.back.box(PINE, 0, 44.9, 12, 2.6);
  },
};

const aero: PlayerKitArt = {
  id: 'aero',
  draw(k) {
    const CHALK = '#e5e4df';
    const INK = '#18191b';
    for (const pen of k.body) {
      pen.fill(CHALK);
      for (const [a, b] of [[6.7, 9], [10.5, 12.8]]) {
        stripe(pen, INK, a, b, -1, 15);
        stripe(pen, INK, a, b, 23, 66);
      }
    }
    for (const s of k.sleeves) s.fill(CHALK);
    sew(k, CHALK, '#151617');
    for (const pen of k.body) say(pen, INK, ['AERO', 9.8, 17.4, 3.2, 8], ['CLUB', 9.8, 20.7, 3.2, 8]);
  },
};

const summit: PlayerKitArt = {
  id: 'summit',
  draw(k) {
    const GREEN = '#1a4e38';
    const TAN = '#c6a77b';
    const BLACK = '#151617';
    for (const pen of k.body) pen.fill(GREEN);
    for (const s of k.sleeves) {
      s.fill(GREEN);
      hem(s, TAN, 4.4);
    }
    sew(k, TAN, BLACK);
    badge(k.front, 9.4, 18.6, 1, TAN);
    badge(k.back, 0, 22.6, 1.75, TAN);
    for (const l of k.legs) {
      l.poly(TAN, [[-5.6, 24.6], [-3.4, 22.4], [3.4, 22.4], [5.6, 24.6], [5.6, 33.4], [-5.6, 33.4]]);
      l.mark(0, 29.6, ridge(BLACK), 1.55);
      hem(l, TAN, 5.4);
    }
  },
};

const metro: PlayerKitArt = {
  id: 'metro',
  draw(k) {
    const WINE = '#5b2125';
    const GOLD = '#d8a23f';
    const YELLOW = '#eab033';
    for (const pen of k.body) pen.fill(WINE);
    for (const s of k.sleeves) s.fill(WINE);
    hem(k.sleeveR, YELLOW, 4.6);
    sew(k, WINE, '#141416');
    say(k.front, GOLD, ['METRO', -9.3, 16.6, 3.2, 9.8], ['CRIT CLUB', -9.3, 19.5, 2.2, 9.2], ['CITY BAKERS', -9.3, 21.9, 1.9, 9.8]);
    k.front.mark(10, 18.8, baguette(GOLD, WINE), 0.86);
    say(k.back, GOLD, ['METRO', 0, 16.8, 6.2, 24, 0.06], ['CRIT CLUB', 0, 22.2, 3.4, 22, 0.08]);
    k.back.mark(0, 52.4, baguette(GOLD, WINE), 0.95);
    say(k.legR, YELLOW, ['METRO', 0, 29.6, 3.6, 11], ['CRIT CLUB', 0, 33.2, 2.5, 11]);
  },
};

const coastal: PlayerKitArt = {
  id: 'coastal',
  draw(k) {
    const TEAL = '#1b546e';
    const SKY = '#8dbfd4';
    const FOAM = '#eef2f3';
    const NAVY = '#172840';
    // The light yoke ends where a raglan sleeve would be sewn on.
    const edge: Pt[] = [[6, -4], [7, 2.4], [8.1, 5.4], [10, 7.1], [12.1, 9], [14, 11.1], [15.6, 13.4], [16.9, 16], [17.8, 18.6], [18.8, 21.4], [24, 24], [24, 30]];
    for (const pen of k.body) {
      pen.fill(TEAL).poly(SKY, [...edge, ...[...edge].reverse().map(([x, v]): Pt => [-x, v])]);
      pen.band(FOAM, 25.8, 27.9).band(TEAL, 29.9, 70);
    }
    for (const s of k.sleeves) s.fill(TEAL);
    sew(k, TEAL, NAVY);
    k.front.mark(9.5, 14.7, scallop(TEAL, SKY));
    say(k.front, TEAL, ['COASTAL', 9.5, 19, 3.2, 12], ['VELO CLUB', 9.5, 22, 2.1, 9]);
    say(k.back, TEAL, ['COASTAL', 0, 15.6, 5.4, 23, 0.05], ['VELO CLUB', 0, 20.8, 3, 18, 0.12]);
    k.back.mark(0, 52.2, scallop(SKY, TEAL), 1.5);
    k.legR.mark(0, 29.6, (c) => {
      c.strokeStyle = FOAM;
      c.lineWidth = 0.6;
      c.lineJoin = 'round';
      c.beginPath();
      for (const [x, y] of [[0, -3.9], [4.6, -1.6], [4.6, 2.6], [-4.6, 2.6], [-4.6, -1.6]]) c.lineTo(x, y);
      c.closePath();
      c.stroke();
      c.translate(0, 0.4);
      scallop(FOAM, NAVY)(c);
    }).box(FOAM, 0, 34.4, 11, 2.7, 0.2);
    say(k.legR, NAVY, ['COASTAL', 0, 34.4, 2.1, 9.6]);
  },
};

const strada: PlayerKitArt = {
  id: 'strada',
  draw(k) {
    const SAND = '#caaf86';
    const PLUM = '#5a2340';
    for (const pen of k.body) pen.fill(SAND).band(PLUM, 23.6, 33.4);
    for (const s of k.sleeves) s.fill(SAND);
    k.sleeveR.band(PLUM, 18.6, 25);
    sew(k, SAND, '#491d2b');
    say(k.front, PLUM, ['STRADA', 9.3, 17, 3.2, 10.8], ['CYCLING CLUB', 9.3, 19.8, 1.9, 10.8]);
    say(k.back, SAND, ['STRADA CLUB', 0, 28.6, 5, 29, 0.05]);
  },
};

export const CLUB_KITS: PlayerKitArt[] = [roast, nordic, aero, summit, metro, coastal, strada];
