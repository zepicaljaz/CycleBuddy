import { circle, HEAVY, hem, mix, NARROW, pockets, ramp, seamText, seat, shape, thigh, zip } from '../career/kitArt';
import type { Pen, WordStyle } from '../career/kitPen';
import { above, below, design, fromRound, inBox, noise, onCloth, Relief, round, scatter, spot, whole, type Ctx, type PlayerKitArt, type Pt } from './playerKitTools';

/*
 * Five of the player's jerseys, the ones from nature: Melon, Koi, Contour, Mint chip and
 * Aurora (more: playerKitArtMore.ts, playerKitArtCraft.ts, playerKitArtClub.ts). All sponsors and emblems are invented.
 */

const ROUND: WordStyle = { font: '"Arial Rounded MT Bold"', weight: 400 };
const HUMAN: WordStyle = { font: '"Gill Sans"', weight: 700 };
const INK: WordStyle = { font: 'Optima', weight: 900 };
const SCRIPT: WordStyle = { font: '"Snell Roundhand"', weight: 900 };
const LIGHT: WordStyle = { font: 'Futura', weight: 500 };

// ---- Emblems, drawn about their own centre in cm. ----

/** Zumello: a slice of melon, 9 wide. */
const slice = (rim: string) => (c: Ctx) => {
  const half = (r: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(0, -1.6, r, 0, Math.PI);
    c.closePath();
    c.fill();
  };
  half(4.5, rim);
  half(3.95, '#f3fbdc');
  half(3.45, '#ff6a5c');
  for (const [x, y] of [[-1.9, -0.7], [0, -0.7], [1.9, -0.7], [-0.95, 0.55], [0.95, 0.55]]) {
    c.fillStyle = '#3a1216';
    c.beginPath();
    c.ellipse(x, y, 0.24, 0.42, 0, 0, Math.PI * 2);
    c.fill();
  }
};

/** Tanshiro: a koi curled in a round pond, radius 4. */
const koi = (ground: string, fish: string) => (c: Ctx) => {
  circle(c, 0, 0, 4, ground);
  const R = 2.05;
  const at = (t: number, off: number): Pt => {
    const a = -2.75 + t * 4.1;
    const r = R + off + t * 0.25;
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  const wide = (t: number) => (t < 0.28 ? 0.35 + 0.63 * Math.sin((t / 0.28) * (Math.PI / 2)) : 0.98 - 0.82 * ((t - 0.28) / 0.72) ** 1.15);
  c.fillStyle = fish;
  c.beginPath();
  for (let t = 0; t <= 1.001; t += 0.05) c.lineTo(...at(t, wide(t)));
  for (let t = 1; t >= -0.001; t -= 0.05) c.lineTo(...at(t, -wide(t)));
  c.closePath();
  c.fill();
  // Tail and the two side fins.
  shape(c, fish, [at(0.95, 0.1), at(1.24, 1.15), at(1.13, 0.2), at(1.26, -0.95), at(0.95, -0.12)]);
  shape(c, fish, [at(0.3, 0.8), at(0.5, 1.62), at(0.46, 0.72)]);
  shape(c, fish, [at(0.3, -0.8), at(0.62, -1.7), at(0.5, -0.62)]);
  for (const off of [-0.42, 0.42]) circle(c, ...at(0.09, off), 0.15, ground);
};

/** Cairnfold: three stacked stones on a folded map, 8 wide. */
const cairn = (color: string, ground: string) => (c: Ctx) => {
  shape(c, color, [[-4, 1.4], [-1.4, 0.5], [1.4, 1.4], [4, 0.5], [4, 3.4], [1.4, 4.3], [-1.4, 3.4], [-4, 4.3]]);
  for (const x of [-1.4, 1.4]) {
    c.fillStyle = ground;
    c.fillRect(x - 0.12, 0.4, 0.24, 4);
  }
  c.lineWidth = 0.42;
  c.strokeStyle = ground;
  c.fillStyle = color;
  for (const [y, w, h, turn] of [[0.9, 2.7, 1, -0.04], [-0.9, 1.95, 0.92, 0.09], [-2.55, 1.2, 0.8, -0.12]]) {
    c.beginPath();
    c.ellipse(0.1 * w * Math.sign(turn), y, w, h, turn, 0, Math.PI * 2);
    c.stroke();
    c.fill();
  }
};

/** Gelatorre: a tower of three scoops on a cone, 13 tall. */
const tower = (scoops: [string, string, string], line: string) => (c: Ctx) => {
  shape(c, '#e6ad66', [[-2.35, 1.4], [2.35, 1.4], [0, 6.8]]);
  c.strokeStyle = '#a96c30';
  c.lineWidth = 0.24;
  c.beginPath();
  for (const [a, b] of [[[-1.5, 1.4], [0.75, 5.1]], [[0, 1.4], [1.35, 3.7]], [[1.5, 1.4], [-0.75, 5.1]], [[0, 1.4], [-1.35, 3.7]]]) {
    c.moveTo(a[0], a[1]);
    c.lineTo(b[0], b[1]);
  }
  c.stroke();
  scoops.forEach((color, i) => {
    const y = 0.5 - i * 2.35;
    const r = 2.5 - i * 0.42;
    c.fillStyle = color;
    c.strokeStyle = line;
    c.lineWidth = 0.3;
    c.beginPath();
    c.arc(0, y - 0.6, r, Math.PI * 0.98, Math.PI * 2.02);
    for (let k = 0; k < 4; k++) c.arc(r - (k + 0.5) * (r / 2), y - 0.35, r / 4, 0, Math.PI);
    c.closePath();
    c.fill();
    c.stroke();
  });
  circle(c, 0.2, -6.6, 0.75, '#e2354c');
  c.beginPath();
  c.moveTo(0.3, -7.2);
  c.quadraticCurveTo(0.6, -8.3, 1.7, -8.4);
  c.stroke();
};

/** Nattsken: a lamp's rays over the horizon, radius 3.4. */
const glow = (color: string) => (c: Ctx) => {
  c.strokeStyle = c.fillStyle = color;
  c.lineWidth = 0.42;
  c.beginPath();
  c.arc(0, 0.6, 1.05, Math.PI, 0);
  c.closePath();
  c.fill();
  c.beginPath();
  for (let i = 0; i < 7; i++) {
    const a = Math.PI + (i * Math.PI) / 6;
    const far = i % 2 ? 2.6 : 3.5;
    c.moveTo(Math.cos(a) * 1.7, 0.6 + Math.sin(a) * 1.7);
    c.lineTo(Math.cos(a) * far, 0.6 + Math.sin(a) * far);
  }
  c.moveTo(-3.5, 1.5);
  c.lineTo(3.5, 1.5);
  c.stroke();
};

// ---- Melon ----

/** One dark stripe of a melon's rind, from v0 to v1 round x, jagged on both sides. */
function rindStripe(c: Ctx, color: string, x: number, v0: number, v1: number, width: number, phase: number): void {
  const step = 1.5;
  const left: Pt[] = [];
  const right: Pt[] = [];
  let n = 0;
  for (let v = v0; v <= v1; v += step, n++) {
    const wave = Math.sin(v * 0.55 + phase) * 0.5;
    const jag = n % 2 ? 0.45 : -0.35;
    left.push([x + wave - width / 2 - jag * 0.9, v]);
    right.push([x + wave + width / 2 + jag, v]);
  }
  shape(c, color, [...left, ...right.reverse()]);
}

const melon: PlayerKitArt = {
  id: 'melon',
  draw(k) {
    const W = '#ffffff';
    const DARK = '#0f4d2d';
    const GREEN = '#23804a';
    /** The slice's curve: low in the middle, high under the arms. */
    const rind = (x: number) => 56 - (x / 24) ** 2 * 15;
    for (const pen of k.body) {
      const back = pen.panel === 'back';
      pen.fill('#f9564b').mosaic((x, v, r) => ramp([[0, '#ffb8a2'], [0.1, '#ff8f7c'], [0.28, '#fb6556'], [0.7, '#f64d45'], [1, '#ea3b3c']], (rind(x) - v) / 46 + (r - 0.5) * 0.12));
      below(pen, '#ffc3ad', (x) => rind(x) - 1.3);
      below(pen, '#f5fbdd', (x) => rind(x));
      below(pen, '#a8d672', (x) => rind(x) + 1.7);
      below(pen, GREEN, (x) => rind(x) + 2.6);
      whole(pen, (c) => {
        c.save();
        c.beginPath();
        c.moveTo(-32, 72);
        for (let x = -32; x <= 32; x += 0.5) c.lineTo(x, rind(x) + 2.6);
        c.lineTo(32, 72);
        c.clip();
        for (let i = -6; i <= 6; i++) rindStripe(c, DARK, i * 4.4, rind(i * 4.4) - 1, 66, 1.7, i * 1.7);
        c.restore();
      });
      pen.facets(0.06);
      // Seeds, all pointing to the heart of the slice, clear of the lettering.
      const word = back ? 19 : 24;
      scatter(pen, back ? 71 : 38, 900, (x, v) => {
        if (v > rind(x) - 5 || v < 3 || inBox(x, v, 0, word, 35, 12)) return 0;
        if (inBox(x, v, 0, back ? 8 : 11, back ? 14 : 30, back ? 12 : 9) || (back && inBox(x, v, 0, 31, 24, 7))) return 0;
        return 1.05;
      }, (c, _r, rng, x, v) => {
        c.rotate(Math.atan2(x, 24 - v + 30) + (rng() - 0.5) * 0.35);
        c.fillStyle = '#35110f';
        c.beginPath();
        c.moveTo(0, -1.15);
        c.bezierCurveTo(0.3, -0.5, 0.66, -0.1, 0.62, 0.42);
        c.arc(0, 0.42, 0.62, 0, Math.PI);
        c.bezierCurveTo(-0.66, -0.1, -0.3, -0.5, 0, -1.15);
        c.fill();
        c.fillStyle = 'rgba(255,255,255,.4)';
        c.beginPath();
        c.ellipse(-0.22, 0.3, 0.1, 0.32, 0.15, 0, Math.PI * 2);
        c.fill();
      }, 2.5);
      pen.collar(DARK, '#a8d672');
    }
    zip(k, '#a82a2d', 'rgba(255,255,255,.35)');
    const word: WordStyle = { ...ROUND, stroke: '#b8262f', strokeW: 1.1 };
    k.front.word('ZUMELLO', 0, 24, 6.8, W, { ...word, fit: 31 }).word('cold juice', 0, 29.4, 2.3, W, ROUND);
    k.front.mark(-9, 13.2, slice(DARK), 0.78).word('RINDARO', 9.2, 13.2, 2, W, { ...HEAVY, gap: 0.06 });
    k.back.mark(0, 9.4, slice(DARK), 1.05).word('ZUMELLO', 0, 19, 7.4, W, { ...word, fit: 33 }).word('RINDARO', 0, 31, 3, W, { ...HEAVY, gap: 0.08 });
    pockets(k, 'rgba(60,0,10,.26)');
    seamText(k, 'cold juice', W, 2.4, 30, ROUND);
    for (const s of k.sleeves) {
      s.fill(GREEN);
      whole(s, (c) => {
        for (let i = -5; i <= 5; i++) {
          rindStripe(c, '#8cc75f', i * 5 + 2.5, -2, 34, 0.5, i * 2.1);
          rindStripe(c, DARK, i * 5, -2, 34, 1.9, i * 1.3);
        }
      });
      s.facets(0.08).box('#f9564b', 3.4, 14.2, 15, 5, 2.5).word('ZUMELLO', 3.4, 14.2, 2.9, W, { ...ROUND, fit: 12.4 });
      hem(s, '#f9564b', 3.4);
      hem(s, '#f5fbdd', 1.1, 3.4);
      hem(s, '#a8d672', 0.6, 4.5);
    }
    for (const l of k.legs) {
      l.fill('#123f2a').facets(0.1);
      thigh(l, 'ZUMELLO', W, 4.8, 23.4, 1, { ...ROUND, fit: 19 });
      l.mark(1.4, 37.4, slice('#23804a'), 0.5);
      hem(l, '#f9564b', 1.7);
      hem(l, '#f5fbdd', 0.6, 1.7);
      hem(l, '#a8d672', 0.4, 2.3);
    }
    seat(k);
  },
};

// ---- Koi ----

const koiKit: PlayerKitArt = {
  id: 'koi',
  draw(k) {
    const WHITE = '#f6f2ea';
    const RED = '#e8431f';
    const INKY = '#1d2230';
    const [n1, n2, n3] = [noise(11), noise(23), noise(5)];
    const bump = (p: [number, number, number], r: number) => (x: number, y: number, z: number) => Math.exp(-((x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2) / (r * r));
    // Where the red sits: a shoulder and a hip in front, the other shoulder and the middle behind.
    const more = [bump(spot(-13, 7), 10), bump(spot(-17, 46), 13), bump(spot(13, 4, true), 10), bump(spot(-15, 49, true), 13), bump(spot(21, 44, true), 8), bump(spot(22, 30), 8)];
    const less = [bump(spot(9.6, 30), 9), bump(spot(-9, 24), 9), bump(spot(-6, 18, true), 10), bump(spot(3, 30, true), 12)];
    // No black behind the lettering and the crest.
    const clear = [bump(spot(-9.4, 23), 11), bump(spot(-9, 12), 8), bump(spot(-9, 18, true), 12), bump(spot(8, 19, true), 12), bump(spot(0, 31, true), 13), bump(spot(0, 57, true), 9)];
    const patches = (x: number, y: number, z: number) =>
      n1(x / 9, y / 9, z / 9) * 0.62 + n2(x / 4.2, y / 4.2, z / 4.2) * 0.2 - 0.3 + more.reduce((s, f) => s + f(x, y, z), 0) * 0.85 - less.reduce((s, f) => s + f(x, y, z), 0) * 0.7;
    const spots = (x: number, y: number, z: number) => n3(x / 5.6 + 9, y / 5.6, z / 5.6) - 0.52 - clear.reduce((s, f) => s + f(x, y, z), 0);

    /** A koi's skin: white, red with a soft front edge, a little black, and scales over it all. */
    const skin = (pen: Pen, scales: number) => {
      pen.fill(WHITE).mosaic((_x, _v, r) => mix('#efe9de', '#fbf9f4', r));
      const red = new Relief(pen, onCloth(pen, patches), 0.4);
      red.fill(-0.05, '#f9c3a6').fill(0, '#f0622f').fill(0.07, RED);
      new Relief(pen, onCloth(pen, spots), 0.4).fill(0, INKY);
      whole(pen, (c) => {
        c.globalCompositeOperation = 'multiply';
        c.strokeStyle = '#d8cfc3';
        c.lineWidth = 0.2;
        const w = scales;
        for (let row = -1; row * w * 0.62 < 70; row++) {
          c.beginPath();
          for (let col = -14; col <= 14; col++) {
            const x = (col + (row % 2 ? 0.5 : 0)) * w;
            const v = row * w * 0.62;
            c.moveTo(x + w / 2, v);
            c.arc(x, v, w / 2, 0, Math.PI);
          }
          c.stroke();
        }
      });
      pen.facets(0.05);
    };

    for (const pen of k.body) {
      skin(pen, 3.5);
      pen.collar(INKY, RED);
    }
    zip(k, '#cfc8bc', 'rgba(30,30,40,.4)');
    // Front: the name hangs down one side like a shop banner, with a red seal under it.
    k.front.box(INKY, 9.7, 30.6, 6.6, 39, 0.5).line('#f6f2ea', 0.16, [[6.9, 12], [6.9, 49.2]]).line('#f6f2ea', 0.16, [[12.5, 12], [12.5, 49.2]]);
    [...'TANSHIRO'].forEach((ch, i) => k.front.word(ch, 9.7, 14.4 + i * 4.62, 4.5, WHITE, INK));
    k.front.box(RED, 9.7, 54.4, 6.6, 6.6, 0.5).mark(9.7, 54.4, koi(RED, WHITE), 0.78);
    k.front.word('garden pumps', -9.8, 23, 2.4, INKY, { ...INK, stroke: WHITE, strokeW: 0.7, fit: 14 }).word('PONDERLY', -9.8, 26.8, 2.2, INKY, { ...NARROW, gap: 0.12, stroke: WHITE, strokeW: 0.7 });
    k.back.word('TANSHIRO', 0, 17.6, 6.4, INKY, { ...INK, gap: 0.05, fit: 31, stroke: WHITE, strokeW: 1 }).mark(0, 29.4, koi(INKY, WHITE), 1.42).word('PONDERLY', 0, 39.2, 2.8, INKY, { ...NARROW, gap: 0.14, stroke: WHITE, strokeW: 0.8 });
    pockets(k, 'rgba(40,20,20,.3)');
    for (const s of k.sleeves) {
      skin(s, 3.2);
      s.mark(3, 14, koi(INKY, WHITE), 0.92);
      hem(s, INKY, 4.4);
      hem(s, RED, 0.8, 4.4);
      s.word('TANSHIRO', 3, 27.2, 2.1, WHITE, { ...INK, gap: 0.08 });
    }
    for (const l of k.legs) {
      l.fill(INKY).facets(0.09);
      whole(l, (c) => {
        // Water rings where the fish turned.
        c.strokeStyle = 'rgba(150,175,215,.2)';
        c.lineWidth = 0.3;
        for (let i = 1; i < 6; i++) {
          c.beginPath();
          c.arc(-7, 40, i * 2.7, 0, Math.PI * 2);
          c.stroke();
        }
      });
      thigh(l, 'TANSHIRO', WHITE, 4.4, 23, 1.4, { ...INK, gap: 0.05, fit: 20 });
      l.mark(1.4, 37, koi(RED, WHITE), 0.5);
      hem(l, RED, 1.5);
    }
    seat(k);
  },
};

// ---- Contour ----

const contour: PlayerKitArt = {
  id: 'contour',
  draw(k) {
    const O = '#ff7a2e';
    const W = '#f4f7ea';
    const NIGHT = '#12291e';
    const [n1, n2] = [noise(3), noise(8)];
    const peaks: [[number, number, number], number, number][] = [
      [spot(-9.5, 13), 12, 1], [spot(13, 41), 13, 0.82], [spot(7, 33, true), 13, 1.05], [spot(-13, 9, true), 10, 0.72], [spot(-21, 47), 11, 0.7], [spot(-14, 55, true), 9, 0.55],
    ];
    const land = (x: number, y: number, z: number) =>
      peaks.reduce((h, [p, r, top]) => h + top * Math.exp(-((x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2) / (r * r)), 0) + n1(x / 10, y / 10, z / 10) * 0.17 + n2(x / 4, y / 4, z / 4) * 0.045;
    const green = (h: number) => ramp([[0, '#174231'], [0.25, '#205a3b'], [0.55, '#2f7546'], [0.8, '#5c9452'], [0.95, '#a3b565'], [1.1, '#e3d195']], h);

    /** The sheet: low-poly heights, a grid, contour lines with every fifth one heavier. */
    const sheet = (pen: Pen, lines = 'rgba(232,244,214,.6)', tint = green) => {
      const h = onCloth(pen, land);
      pen.fill(tint(0.2)).mosaic((x, v, r) => tint(h(x, v) + (r - 0.5) * 0.1)).facets(0.05);
      whole(pen, (c) => {
        c.fillStyle = 'rgba(210,235,255,.17)';
        for (let x = -24; x <= 24; x += 8) c.fillRect(x - 0.06, 0, 0.12, 68);
        for (let v = 6; v < 66; v += 8) c.fillRect(-30, v, 60, 0.12);
      });
      const relief = new Relief(pen, h, 0.35);
      for (let i = -3; i < 22; i++) relief.line(i * 0.062, lines, i % 5 ? 0.15 : 0.34);
    };
    /** A summit on the map: a triangle and its height. */
    const summit = (pen: Pen, x: number, v: number, height: string) =>
      pen.mark(x, v, (c) => (shape(c, NIGHT, [[-1.15, 0.85], [0, -1.2], [1.15, 0.85]]), circle(c, 0, 0.15, 0.26, '#f0e2ad'))).word(height, x + (design(pen) > 0 ? 3.2 : -3.2), v + 0.1, 1.7, NIGHT, { ...HUMAN, italic: true });
    /** The day's ride on the map: a line with switchbacks up to a summit. */
    const ride = (pen: Pen, pts: Pt[]) =>
      whole(pen, (c) => {
        const path = () => {
          c.beginPath();
          c.moveTo(...pts[0]);
          for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(...pts[i], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
          c.lineTo(...pts[pts.length - 1]);
        };
        c.lineCap = c.lineJoin = 'round';
        for (const [color, width] of [[NIGHT, 1.35], [O, 0.85]] as const) {
          path();
          c.strokeStyle = color;
          c.lineWidth = width;
          c.stroke();
        }
        circle(c, ...pts[0], 0.95, NIGHT);
        circle(c, ...pts[0], 0.6, W);
      });

    for (const pen of k.body) {
      sheet(pen);
      pen.collar(NIGHT, O);
    }
    ride(k.front, [[16, 60], [12, 55], [5, 56], [3, 51], [9, 48], [6, 44], [-3, 45], [-8, 40], [-3, 36], [-10, 33], [-15, 28], [-9, 24.5], [-14, 20], [-7, 17.6], [-9.5, 14]]);
    summit(k.front, -9.5, 12.6, '2114');
    summit(k.front, 13, 41, '1876');
    ride(k.back, [[-20, 58], [-15, 53], [-7, 54.5], [-4, 49], [3, 47], [0, 42], [9, 41.5], [13, 38], [4, 36.5], [7, 33.6]]);
    summit(k.back, 7, 32.4, '2360');
    zip(k, NIGHT, 'rgba(255,255,255,.3)');
    const halo = { stroke: '#1d5236', strokeW: 1.1 };
    const word: WordStyle = { ...HUMAN, ...halo, gap: 0.05 };
    k.front.word('CAIRNFOLD', 0, 27, 5.6, W, { ...word, fit: 31 }).mark(9.4, 14, cairn(W, '#205a3b'), 0.9).word('PAPER MAPS', 0, 31.6, 1.9, W, { ...HUMAN, ...halo, gap: 0.24 });
    k.back.mark(0, 8.6, cairn(W, '#205a3b'), 0.95).word('CAIRNFOLD', 0, 18.4, 6, W, { ...word, fit: 32 }).word('PAPER MAPS', 0, 23.6, 2, W, { ...HUMAN, ...halo, gap: 0.24 }).word('TARNLIGHT', 0, 57, 2.6, W, { ...NARROW, ...halo, gap: 0.12 });
    pockets(k, 'rgba(0,20,10,.42)');
    for (const s of k.sleeves) {
      sheet(s);
      s.box(NIGHT, 3.2, 13.4, 14.4, 4.4, 0.4).word('TARNLIGHT', 3.2, 13.4, 2.7, W, { ...NARROW, gap: 0.08, fit: 12.6 });
      hem(s, NIGHT, 2.6);
      hem(s, O, 1.1, 2.6);
    }
    for (const l of k.legs) {
      sheet(l, 'rgba(170,215,165,.2)', (h) => mix('#0f2319', '#1c3d2a', h * 0.8 + 0.1));
      thigh(l, 'CAIRNFOLD', W, 4, 23.4, 1.3, { ...HUMAN, gap: 0.05, fit: 20 });
      l.mark(1.4, 37.2, cairn(O, NIGHT), 0.5);
      hem(l, O, 1.3);
    }
    seat(k);
  },
};

// ---- Mint chip ----

const mintchip: PlayerKitArt = {
  id: 'mintchip',
  draw(k) {
    const M = '#a5e3cc';
    const CHOC = '#3d2218';
    const CREAM = '#fff4de';
    const CHERRY = '#e2354c';
    // Chocolate runs down from the shoulders: where each run is round the body, how far down, how wide.
    const runs: [number, number, number][] = [
      [-46, 7, 2.6], [-39.5, 11.5, 2.3], [-33, 5.5, 2.4], [-26.5, 14, 2.6], [-20, 18, 2.3], [-14.6, 9, 2.2], [-9, 12.5, 2.4], [-3.4, 5.5, 2.3],
      [2.4, 8.5, 2.5], [8, 5, 2.2], [13.2, 13.5, 2.4], [19, 8, 2.5], [24.8, 19, 2.5], [31, 9, 2.4], [36.8, 13.5, 2.3], [42.6, 5, 2.4],
    ];
    const coat = (pen: Pen, from: number, gain: number) => (x: number) => {
      const s = round(pen, x);
      let v = from + Math.sin(s * 0.41) * 0.5;
      for (const [at, long, w] of runs) {
        const d = Math.abs(s - at) / w;
        if (d < 1) v = Math.max(v, from + long * gain * (1 - d ** 3.2) ** 0.36);
      }
      return v;
    };
    const chip = (c: Ctx, r: number, rng: () => number) => {
      c.rotate(rng() * Math.PI);
      const l = r * (0.9 + rng() * 0.35);
      const w = r * (0.35 + rng() * 0.3);
      shape(c, CHOC, [[-l, -w * 0.6], [-l * 0.2, -w], [l, -w * 0.45], [l * 0.75, w * 0.9], [-l * 0.5, w]]);
      shape(c, '#6b4433', [[-l, -w * 0.6], [-l * 0.2, -w], [l, -w * 0.45], [l * 0.3, -w * 0.15], [-l * 0.4, -w * 0.2]]);
    };
    /** Chocolate with a wet edge: a dark coat, a lighter lip inside it and a few glints. */
    const pour = (pen: Pen, edge: (x: number) => number) => {
      above(pen, 'rgba(30,90,70,.28)', (x) => edge(x) + 0.55);
      above(pen, CHOC, edge);
    };

    for (const pen of k.body) {
      const back = pen.panel === 'back';
      pen.fill(M).mosaic((_x, v, r) => mix(mix('#94dac0', '#b9ecd9', r), '#86d2b7', v / 150));
      const word = back ? 21 : 25;
      scatter(pen, back ? 19 : 64, 1100, (x, v, r) => (inBox(x, v, 0, word, 38, 11) || (back && (inBox(x, v, 0, 35, 13, 17) || inBox(x, v, 0, 56.6, 25, 5.4))) || (!back && inBox(x, v, 0, 31.4, 25, 5)) ? 0 : r > 0.8 ? 1.5 : 0.55 + r * 0.75), chip, 1.75);
      const edge = coat(pen, back ? 4.5 : 5, back ? 0.62 : 0.72);
      pour(pen, edge);
      pen.facets(0.05);
      whole(pen, (c) => {
        // Glints on the runs.
        c.strokeStyle = 'rgba(255,235,215,.42)';
        c.lineWidth = 0.42;
        c.lineCap = 'round';
        for (const [at, long, w] of runs) {
          const x = fromRound(pen, at);
          const gain = back ? 0.62 : 0.72;
          if (Math.abs(x) > 28 || long < 7) continue;
          c.beginPath();
          c.moveTo(x - w * 0.42, 4.6 + long * gain * 0.35);
          c.lineTo(x - w * 0.42, 4.6 + long * gain * 0.78);
          c.stroke();
        }
      });
      pen.collar('#e6ad66', CHOC);
    }
    zip(k, CHOC, 'rgba(255,255,255,.35)');
    const word: WordStyle = { ...SCRIPT, stroke: CREAM, strokeW: 1.2 };
    k.front.word('Gelatorre', 0, 25, 9, CHOC, { ...word, fit: 31 }).word('GELATO SINCE THIS MORNING', 0, 31.4, 1.75, CHOC, { ...NARROW, gap: 0.1, stroke: M, strokeW: 0.6 });
    k.back.word('Gelatorre', 0, 21, 9.6, CHOC, { ...word, fit: 32 }).mark(0, 35.6, tower(['#f7a8bd', CREAM, '#6fcaa9'], CHOC), 1.02).word('WAFFOLINO', 0, 56.6, 2.7, CHOC, { ...ROUND, gap: 0.08, stroke: M, strokeW: 1 });
    pockets(k, 'rgba(20,60,45,.34)');
    for (const s of k.sleeves) {
      // The sleeves are the wafer, with the chocolate running over the shoulder.
      s.fill('#e6ad66').mosaic((_x, _v, r) => mix('#dc9e55', '#efbd7c', r));
      whole(s, (c) => {
        for (const [color, shift, w] of [['#b3733a', 0, 0.42], ['#f8d6a0', 0.36, 0.2]] as const) {
          c.strokeStyle = color;
          c.lineWidth = w;
          c.beginPath();
          for (let i = -16; i <= 16; i++) {
            for (const way of [-1, 1]) {
              c.moveTo(i * 4 + shift, -4);
              c.lineTo(i * 4 + shift + way * 22, 34);
            }
          }
          c.stroke();
        }
      });
      const edge = (x: number) => 4.6 + 2.6 * Math.sin(x * 0.55 + 0.6) + 1.7 * Math.sin(x * 0.93 + 2);
      pour(s, edge);
      s.facets(0.05).box(CREAM, 3.2, 17, 15.4, 4.8, 2.4).word('WAFFOLINO', 3.2, 17, 2.5, CHOC, { ...ROUND, fit: 12.8 });
      hem(s, M, 2.8);
      hem(s, CHOC, 0.8, 2.8);
    }
    for (const l of k.legs) {
      l.fill(CHOC).facets(0.1);
      // Sprinkles thicken towards the hem.
      scatter(l, l === k.legL ? 5 : 6, 1500, (x, v, r) => (v < 26 || inBox(x, v, 1.2, 23, 11, 23) || r > ((v - 24) / 18) ** 1.5 ? 0 : 0.62), (c, _r, rng) => {
        c.rotate(rng() * Math.PI);
        c.fillStyle = [M, CREAM, CHERRY, '#f7a8bd'][Math.floor(rng() * 4)];
        c.beginPath();
        c.roundRect(-0.72, -0.2, 1.44, 0.4, 0.2);
        c.fill();
      }, 1.2);
      thigh(l, 'Gelatorre', CREAM, 6, 23.4, 1.4, { ...SCRIPT, fit: 19 });
      hem(l, M, 1.6);
    }
    seat(k);
  },
};

// ---- Aurora ----

const aurora: PlayerKitArt = {
  id: 'aurora',
  draw(k) {
    const W = '#f1fbff';
    const GLOW = '#4ff0a8';
    const n = noise(17);
    const turn = (s: number) => (s / 48) * Math.PI;
    interface Curtain { v: number; wave: [number, number, number][]; tall: number; low: string; mid: string; high: string; alpha: number; seed: number }
    const curtains: Curtain[] = [
      { v: 27, wave: [[1, 0.4, 7], [2, 1.9, 4.5], [5, 0.2, 1.4]], tall: 27, low: '120,90,255', mid: '150,80,240', high: '200,70,200', alpha: 0.5, seed: 3 },
      { v: 39, wave: [[1, 2.6, 6], [3, 0.7, 4], [7, 1.1, 1]], tall: 25, low: '96,255,176', mid: '40,215,190', high: '110,90,245', alpha: 0.95, seed: 9 },
      { v: 16, wave: [[2, 0.2, 5], [3, 2.2, 3], [6, 0.4, 1]], tall: 17, low: '90,250,190', mid: '40,190,210', high: '120,80,240', alpha: 0.55, seed: 14 },
    ];
    /** Hanging light: thin upright rays over a wavy lower edge, brightest at the edge. */
    const light = (pen: Pen, where: (x: number) => number, shift = 0) =>
      whole(pen, (c) => {
        c.globalCompositeOperation = 'screen';
        for (const u of curtains) {
          for (let x = -30; x < 30; x += 0.28) {
            const s = where(x);
            const a = turn(s);
            const foot = u.v + shift + u.wave.reduce((sum, [f, p, h]) => sum + Math.sin(a * f + p) * h, 0);
            const ray = 0.62 + 0.5 * n(Math.cos(a) * 16 + u.seed, Math.sin(a) * 16, u.seed) + 0.28 * n(Math.cos(a) * 41, Math.sin(a) * 41, u.seed + 4);
            const strong = Math.max(0.08, Math.min(1, ray)) * u.alpha;
            const top = foot - u.tall * (0.6 + 0.5 * ray);
            const g = c.createLinearGradient(0, top, 0, foot + 1.3);
            g.addColorStop(0, `rgba(${u.high},0)`);
            g.addColorStop(0.35, `rgba(${u.high},${(strong * 0.32).toFixed(3)})`);
            g.addColorStop(0.68, `rgba(${u.mid},${(strong * 0.66).toFixed(3)})`);
            g.addColorStop(0.92, `rgba(${u.low},${strong.toFixed(3)})`);
            g.addColorStop(1, `rgba(${u.low},0)`);
            c.fillStyle = g;
            c.fillRect(x, top, 0.3, foot + 1.3 - top);
          }
        }
      });
    const sky = (_x: number, v: number, r: number) => mix(ramp([[0, '#0b1330'], [0.5, '#122448'], [0.76, '#1b4a6c'], [1, '#2f8f92']], v / 58), '#24457a', r * 0.14);
    const stars = (pen: Pen, seed: number, to: number) =>
      scatter(pen, seed, 260, (_x, v, r) => (v > to ? 0 : 0.07 + r ** 4 * 0.2), (c, r, rng) => circle(c, 0, 0, r, `rgba(240,250,255,${(0.45 + rng() * 0.5).toFixed(2)})`), 8);
    // The range at the hem: summit round the body, height, half width.
    const range: [number, number, number][] = [[-45, 11, 9], [-36, 15, 9], [-27, 9.5, 8], [-19, 17, 10], [-9, 11, 8], [0, 8, 7], [8, 13, 9], [18, 18.5, 11], [28, 11, 8], [36, 14, 9], [44, 9, 8]];
    const mountains = (pen: Pen, foot: number) =>
      whole(pen, (c) => {
        for (const pass of [0, 1]) {
          range.forEach(([s, high, w], i) => {
            if (i % 2 !== pass) return;
            for (const x of pen.panel === 'back' ? [fromRound(pen, s)] : [s]) {
              const top = foot - high;
              const [lit, dark, snow, shade] = pass ? ['#1a3a5c', '#0b1a30', '#f0fffa', '#8cc4cc'] : ['#1f5672', '#123a54', '#b4ebe2', '#62a3b0'];
              const ridge: Pt = [x + w * 0.12, top + high * 0.5];
              shape(c, lit, [[x - w, foot + 3], [x, top], ridge, [x - w * 0.12, foot + 3]]);
              shape(c, dark, [[x, top], [x + w, foot + 3], [x - w * 0.12, foot + 3], ridge]);
              shape(c, snow, [[x, top], [x - w * 0.42, top + high * 0.42], [x - w * 0.24, top + high * 0.36], [x - w * 0.1, top + high * 0.54], [x + w * 0.08, top + high * 0.36]]);
              shape(c, shade, [[x, top], [x + w * 0.08, top + high * 0.36], [x + w * 0.2, top + high * 0.47], [x + w * 0.38, top + high * 0.38]]);
            }
          });
        }
      });

    for (const pen of k.body) {
      pen.fill('#122448').mosaic(sky);
      stars(pen, pen.panel === 'back' ? 4 : 2, 44);
      light(pen, (x) => round(pen, x));
      mountains(pen, 61);
      pen.facets(0.05).collar('#0b1330', GLOW);
    }
    zip(k, '#0a1024', 'rgba(120,255,200,.35)');
    const word: WordStyle = { ...LIGHT, gap: 0.2, stroke: 'rgba(8,16,40,.45)', strokeW: 0.9 };
    k.front.mark(0, 13.4, glow(W), 0.94).word('NATTSKEN', 0, 21.6, 4.6, W, { ...word, fit: 31 }).word('FROSTLINJA', 0, 27, 1.9, W, { ...NARROW, gap: 0.22 });
    k.back.mark(0, 9, glow(W), 1.05).word('NATTSKEN', 0, 18, 5, W, { ...word, fit: 33 }).word('FROSTLINJA', 0, 24, 2.3, W, { ...NARROW, gap: 0.22 });
    pockets(k, 'rgba(4,8,24,.45)');
    for (const s of k.sleeves) {
      s.fill('#122448').mosaic((x, v, r) => sky(x, v * 1.7, r));
      stars(s, s === k.sleeveL ? 31 : 32, 24);
      light(s, (x) => x * 1.8 + (s === k.sleeveL ? -24 : 24), -14);
      s.facets(0.06).mark(3, 10.6, glow(W), 0.76).word('NATTSKEN', 3, 16, 2.3, W, { ...word, fit: 14 });
      hem(s, '#0b1330', 2);
      hem(s, GLOW, 0.7, 2);
    }
    for (const l of k.legs) {
      l.fill('#0b1122').facets(0.1);
      l.fade([[27, 'rgba(79,240,168,0)'], [39, 'rgba(60,210,180,.16)'], [43, 'rgba(79,240,168,.42)']]);
      thigh(l, 'NATTSKEN', W, 4, 22.6, 1.3, { ...LIGHT, gap: 0.14, fit: 20 });
      l.mark(1.3, 37, glow(GLOW), 0.6);
      hem(l, GLOW, 0.8);
    }
    seat(k);
  },
};

export const NATURE_KITS: PlayerKitArt[] = [melon, koiKit, contour, mintchip, aurora];
