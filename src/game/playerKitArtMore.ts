import { circle, GEO, HEAVY, hem, mix, NARROW, pockets, ramp, seat, shape, thigh, zip } from '../career/kitArt';
import { patch, ribs } from '../career/kitArtMore';
import type { Pen, WordStyle } from '../career/kitPen';
import { seamAt } from '../world/kitAtlas';
import { design, inBox, scatter, shard, whole, type Ctx, type PlayerKitArt, type Pt } from './playerKitTools';

/*
 * Five of the player's jerseys, the ones built on a pattern: Seventies, Azulejo,
 * Terrazzo, Sunset and Dazzle (more: playerKitArt.ts, playerKitArtCraft.ts, playerKitArtClub.ts). All sponsors and emblems are invented.
 */

const SIGN: WordStyle = { font: 'SignPainter', weight: 600 };
const TYPED: WordStyle = { font: '"American Typewriter"', weight: 700 };
const PLAQUE: WordStyle = { font: '"Bodoni 72"', weight: 700 };
const TIGHT: WordStyle = { font: 'Futura', weight: 800 };

// ---- Seventies ----

const seventies: PlayerKitArt = {
  id: 'seventies',
  draw(k) {
    const CREAM = '#f2e0bd';
    const BROWN = '#4a281c';
    const RUST = '#b23f26';
    const ORANGE = '#e0702c';
    const GOLD = '#edb23a';
    /** Rings of colour, from the outside in. */
    const rings = (c: Ctx, r: number, step: number) => [BROWN, RUST, ORANGE, GOLD].forEach((color, i) => circle(c, 0, 0, r - i * step, color));
    /** Vellutone: a record with a rust label. */
    const record = (r: number) => (c: Ctx) => {
      circle(c, 0, 0, r, '#2a1610');
      c.strokeStyle = 'rgba(242,224,189,.24)';
      c.lineWidth = r * 0.022;
      for (let i = 0; i < 6; i++) {
        c.beginPath();
        c.arc(0, 0, r * (0.5 + i * 0.082), 0, Math.PI * 2);
        c.stroke();
      }
      // Two wedges of light on the grooves.
      c.fillStyle = 'rgba(255,240,215,.13)';
      for (const a of [-1.05, 2.09]) {
        c.beginPath();
        c.moveTo(0, 0);
        c.arc(0, 0, r * 0.95, a, a + 0.42);
        c.closePath();
        c.fill();
      }
      circle(c, 0, 0, r * 0.4, RUST);
      circle(c, 0, 0, r * 0.3, GOLD);
      circle(c, 0, 0, r * 0.07, CREAM);
    };
    for (const pen of k.body) {
      pen.fill(CREAM).mosaic((_x, _v, r) => mix('#ecd7b0', '#f7e9cd', r));
      // The rings stand on the side seam, so they close behind the arm: a big set at one hip, a small one on the other shoulder.
      whole(pen, (c) => {
        c.save();
        c.translate(seamAt(52), 50);
        rings(c, 25, 3.4);
        circle(c, 0, 0, 11.4, CREAM);
        record(10.2)(c);
        c.restore();
        c.save();
        c.translate(-seamAt(7), 7);
        rings(c, 13.4, 2.1);
        circle(c, 0, 0, 5, CREAM);
        c.restore();
      });
      // Knitted wool.
      ribs(pen, 0.72, 0.2, -2, 62, () => 'rgba(74,40,28,.1)');
      pen.facets(0.055).collar(BROWN, GOLD);
    }
    zip(k, BROWN, 'rgba(255,240,210,.4)');
    const name: WordStyle = { ...SIGN, stroke: CREAM, strokeW: 1.1, rot: -0.09 };
    k.front.word('Vellutone', -0.6, 25.6, 11, BROWN, { ...name, fit: 31 }).word('hi-fi stereo', 6.4, 30.6, 2.5, RUST, { ...SIGN, rot: -0.09, stroke: CREAM, strokeW: 0.8 });
    k.front.word('TASTALINA', 8.4, 12.6, 2.1, BROWN, TYPED).word('dal 1971', 8.4, 15.3, 1.6, RUST, TYPED);
    k.back.word('Vellutone', 0, 19.4, 12, BROWN, { ...name, fit: 33 }).word('hi-fi stereo', -6.6, 25.4, 2.9, RUST, { ...SIGN, rot: -0.09, stroke: CREAM, strokeW: 0.8 }).word('TASTALINA', -9, 36, 2.6, BROWN, { ...TYPED, stroke: CREAM, strokeW: 0.9 });
    pockets(k, 'rgba(50,20,10,.36)');
    k.sleeveL.fill(BROWN);
    k.sleeveR.fill(CREAM).mosaic((_x, _v, r) => mix('#ecd7b0', '#f7e9cd', r));
    for (const s of k.sleeves) {
      const dark = s === k.sleeveL;
      ribs(s, 0.72, 0.2, 0, 32, () => (dark ? 'rgba(255,230,190,.07)' : 'rgba(74,40,28,.1)'));
      s.facets(0.06);
      [RUST, ORANGE, GOLD].forEach((color, i) => s.band(color, 19.4 + i * 1.9, 21.3 + i * 1.9));
      s.mark(3, 12, record(3.9)).word('Vellutone', 3, 27.4, 3.4, dark ? CREAM : BROWN, { ...SIGN, fit: 12 });
    }
    for (const l of k.legs) {
      l.fill(BROWN).facets(0.09);
      thigh(l, 'Vellutone', CREAM, 7.2, 23.8, 1.4, { ...SIGN, fit: 19.5 });
      [RUST, ORANGE, GOLD].forEach((color, i) => l.band(color, 35.4 + i * 1.7, 37.1 + i * 1.7));
    }
    seat(k);
  },
};

// ---- Azulejo ----

const azulejo: PlayerKitArt = {
  id: 'azulejo',
  draw(k) {
    const W = '#f7f8f5';
    const B = '#2450b8';
    const DEEP = '#17337f';
    const PALE = '#8fb0e6';
    const Y = '#f3b833';
    /** One glazed tile of side `t`, hand-painted: a flower in the middle, quarter rings that meet the neighbours'. */
    const tile = (c: Ctx, t: number, odd: boolean) => {
      const h = t / 2;
      c.fillStyle = odd ? '#eef2f8' : W;
      c.fillRect(-h, -h, t, t);
      c.save();
      c.beginPath();
      c.rect(-h, -h, t, t);
      c.clip();
      for (const [x, y] of [[-h, -h], [h, -h], [h, h], [-h, h]]) {
        circle(c, x, y, t * 0.36, B);
        circle(c, x, y, t * 0.29, odd ? '#eef2f8' : W);
        circle(c, x, y, t * 0.22, PALE);
        circle(c, x, y, t * 0.12, DEEP);
      }
      for (let i = 0; i < 4; i++) {
        c.save();
        c.rotate((i * Math.PI) / 2);
        // Long petal to the side, short leaf to the corner.
        c.fillStyle = B;
        c.beginPath();
        c.moveTo(0, -t * 0.05);
        c.quadraticCurveTo(t * 0.13, -t * 0.22, 0, -t * 0.47);
        c.quadraticCurveTo(-t * 0.13, -t * 0.22, 0, -t * 0.05);
        c.fill();
        c.fillStyle = '#dfe8f7';
        c.beginPath();
        c.ellipse(0, -t * 0.25, t * 0.018, t * 0.1, 0, 0, Math.PI * 2);
        c.fill();
        c.rotate(Math.PI / 4);
        c.fillStyle = DEEP;
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(t * 0.09, -t * 0.13, 0, -t * 0.27);
        c.quadraticCurveTo(-t * 0.09, -t * 0.13, 0, 0);
        c.fill();
        c.restore();
      }
      circle(c, 0, 0, t * 0.085, DEEP);
      circle(c, 0, 0, t * 0.055, Y);
      c.restore();
      c.strokeStyle = 'rgba(120,135,165,.55)';
      c.lineWidth = 0.13;
      c.strokeRect(-h, -h, t, t);
    };
    const tiles = (pen: Pen, t: number, from: number, to: number) =>
      whole(pen, (c) => {
        c.save();
        c.beginPath();
        c.rect(-32, from, 64, to - from);
        c.clip();
        const n = Math.ceil(30 / t) + 1;
        for (let row = 0; from + row * t < to; row++) {
          for (let col = -n; col <= n; col++) {
            c.save();
            c.translate(col * t, from + (row + 0.5) * t);
            tile(c, t, (row + col) % 2 !== 0);
            c.restore();
          }
        }
        c.restore();
      });
    /** A border strip: a rope of diamonds between two lines. */
    const border = (pen: Pen, v: number, high: number, ground = DEEP) => {
      pen.band(ground, v, v + high);
      whole(pen, (c) => {
        const w = high * 1.5;
        for (let i = -26; i <= 26; i++) {
          const x = i * w;
          shape(c, W, [[x - w * 0.42, v + high / 2], [x, v + high * 0.2], [x + w * 0.42, v + high / 2], [x, v + high * 0.8]]);
          circle(c, x, v + high / 2, high * 0.12, Y);
        }
        c.fillStyle = W;
        c.fillRect(-32, v + high * 0.04, 64, high * 0.07);
        c.fillRect(-32, v + high * 0.89, 64, high * 0.07);
      });
    };
    /** The name as a street sign: a white plaque with a painted frame. */
    const plaque = (pen: Pen, v: number, w: number, h: number, size: number, text: string) => {
      pen.box(W, 0, v, w + 1.4, h + 1.4, 0.5).box(DEEP, 0, v, w, h, 0.4).box(W, 0, v, w - 1.2, h - 1.2, 0.2).box(B, 0, v, w - 1.9, h - 1.9, 0.2).box(W, 0, v, w - 2.4, h - 2.4, 0.1);
      pen.word(text, 0, v, size, DEEP, { ...PLAQUE, gap: 0.05, fit: w - 6.4 });
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) pen.mark(sx * (w / 2 - 0.3), v + sy * (h / 2 - 0.3), (c) => (circle(c, 0, 0, 1.15, W), circle(c, 0, 0, 0.9, DEEP), circle(c, 0, 0, 0.36, Y)));
      }
    };
    const T = 26 / 3;
    for (const pen of k.body) {
      const back = pen.panel === 'back';
      const yoke = back ? 9 : 12;
      tiles(pen, T, yoke, 64);
      pen.band(B, -4, yoke);
      whole(pen, (c) => {
        // A painted line of waves over the yoke.
        c.strokeStyle = PALE;
        c.lineWidth = 0.34;
        for (const lift of [0, 1.7]) {
          c.beginPath();
          for (let x = -30; x <= 30; x += 0.3) c.lineTo(x, yoke - 2 - lift + Math.sin(x * 1.45 + lift) * 0.5);
          c.stroke();
        }
      });
      border(pen, yoke, 2.4);
      pen.facets(0.06).collar(DEEP, Y);
    }
    zip(k, DEEP, 'rgba(255,255,255,.4)');
    plaque(k.front, 25.6, 31, 9.6, 6, 'FORNAZUL');
    k.front.box(DEEP, 0, 34.6, 14, 3.6, 0.4).word('BARROLUZ', 0, 34.6, 2.1, W, { ...NARROW, gap: 0.14 });
    plaque(k.back, 21.4, 33, 10.4, 6.4, 'FORNAZUL');
    k.back.box(DEEP, 0, 56.6, 17, 4.4, 0.4).word('BARROLUZ', 0, 56.6, 2.6, W, { ...NARROW, gap: 0.14 });
    pockets(k, 'rgba(15,30,80,.42)');
    for (const s of k.sleeves) {
      s.fill(B).mosaic((_x, _v, r) => mix('#1f48aa', '#2b5ac6', r)).facets(0.05);
      border(s, 5.2, 2.2);
      s.word('FORNAZUL', 3, 13.6, 3.2, W, { ...PLAQUE, gap: 0.05, fit: 14.5 }).word('BARROLUZ', 3, 17.4, 1.6, PALE, { ...NARROW, gap: 0.16 });
      tiles(s, 6, 21.2, 27.2);
      border(s, 27.2, 2.6);
    }
    for (const l of k.legs) {
      l.fill(DEEP).facets(0.1);
      thigh(l, 'FORNAZUL', W, 5, 22.4, 1.4, { ...PLAQUE, gap: 0.05, fit: 18 });
      tiles(l, 6, 34.4, 40.4);
      border(l, 40.4, 2.8);
      border(l, 32.6, 1.8);
    }
    seat(k);
  },
};

// ---- Terrazzo ----

const terrazzo: PlayerKitArt = {
  id: 'terrazzo',
  draw(k) {
    const LILAC = '#c4b0ea';
    const PLUM = '#5b2a6e';
    const NIGHT = '#3c1f4d';
    const CORAL = '#ff7d66';
    const GOLD = '#f2bd45';
    const TEAL = '#2a9490';
    const W = '#fdfaff';
    const BRASS = '#d9a93f';
    /** Stone in a poured floor: `big` cm at most, off the lettering where `free` says no. */
    const stones = (pen: Pen, seed: number, big: number, colors: string[], where: (x: number, v: number) => boolean) => {
      // Big stones first, then small ones into the gaps.
      for (const [n, from, to] of [[260, 0.62, 1], [1100, 0.26, 0.5], [1500, 0.1, 0.2]] as const) {
        scatter(pen, seed + n, n, (x, v, r) => (where(x, v) ? big * (from + (to - from) * r) : 0), (c, r, rng) => shard(c, colors[Math.floor(rng() * colors.length)], r, rng, undefined, 0.78 + rng() * 0.35), n === 260 ? 1.5 : 1.35);
      }
    };
    /** Brass strips part the floor into slabs. Points in front-view cm on the cloth. */
    const strip = (pen: Pen, pts: Pt[]) => whole(pen, (c) => {
      for (const [color, w] of [['rgba(60,31,77,.35)', 0.75], [BRASS, 0.5], ['#f7dc92', 0.16]] as const) {
        c.strokeStyle = color;
        c.lineWidth = w;
        c.beginPath();
        pts.forEach(([x, v], i) => (i ? c.lineTo(x, v) : c.moveTo(x, v)));
        c.stroke();
      }
    });
    for (const pen of k.body) {
      const back = pen.panel === 'back';
      const v = back ? 20 : 25;
      // Three slabs: plum over the shoulders, lilac through the middle, coral at one hip. The slab lines meet at the side seams.
      const top = (x: number) => 13 - (x / 26) * 5 * (back ? -1 : 1) * design(pen) - (back ? 3 : 0);
      const low = (x: number) => 48 - (x / 26) * 7;
      pen.fill(LILAC).mosaic((_x, _v, r) => mix('#bba5e4', '#cfbef1', r));
      whole(pen, (c) => {
        shape(c, PLUM, [[-32, -4], [32, -4], [32, top(32)], [-32, top(-32)]]);
        shape(c, CORAL, [[-32, 72], [32, 72], [32, low(32)], [-32, low(-32)]]);
      });
      const text = (x: number, y: number) => inBox(x, y, 0, v, 34, back ? 12 : 11);
      stones(pen, back ? 40 : 50, 2.6, [PLUM, CORAL, GOLD, TEAL, W, W, '#9278d0'], (x, y) => y > top(x) + 1.5 && y < low(x) - 1.5 && !text(x, y));
      stones(pen, back ? 41 : 51, 1.5, [LILAC, CORAL, GOLD, '#8a4fa3', W], (x, y) => y < top(x) - 1);
      stones(pen, back ? 42 : 52, 1.9, [PLUM, W, GOLD, LILAC, '#e2553f'], (x, y) => y > low(x) + 1.4 && !(back ? inBox(x, y, 0, 57, 18, 5) : inBox(x, y, 9.6, 54.6, 15, 4.6)));
      strip(pen, [[-32, top(-32)], [32, top(32)]]);
      strip(pen, [[-32, low(-32)], [32, low(32)]]);
      pen.facets(0.055).collar(NIGHT, BRASS);
    }
    zip(k, NIGHT, 'rgba(255,255,255,.35)');
    const word: WordStyle = { ...GEO, gap: 0.02 };
    k.front.word('TERRAMOSA', 0, 24.4, 6, NIGHT, { ...word, fit: 32 }).word('poured floors', 0, 28.8, 2, PLUM, { ...GEO, weight: 500, gap: 0.12 });
    k.front.word('GROUTELLO', 9.6, 54.6, 2.2, W, { ...HEAVY, gap: 0.05 });
    k.back.word('TERRAMOSA', 0, 19, 6.2, NIGHT, { ...word, fit: 31 }).word('poured floors', 0, 23.8, 2.3, PLUM, { ...GEO, weight: 500, gap: 0.12 }).word('GROUTELLO', 0, 57, 2.4, W, { ...HEAVY, gap: 0.05 });
    pockets(k, 'rgba(50,20,60,.34)');
    for (const s of k.sleeves) {
      const left = s === k.sleeveL;
      s.fill(left ? CORAL : LILAC).mosaic((_x, _v, r) => (left ? mix('#f9705a', '#ff8c76', r) : mix('#bba5e4', '#cfbef1', r)));
      stones(s, left ? 60 : 70, 1.9, left ? [PLUM, W, GOLD, LILAC, '#e2553f'] : [PLUM, CORAL, GOLD, TEAL, W], (x, v) => v < 25 && !inBox(x, v, 3, 14, 16, 6.4));
      s.facets(0.05).word('TERRAMOSA', 3, 14, 2.7, left ? W : NIGHT, { ...word, fit: 14 });
      strip(s, [[-30, 25.6], [30, 25.6]]);
      s.band(PLUM, 25.8, 34);
    }
    for (const l of k.legs) {
      l.fill(NIGHT).facets(0.1);
      stones(l, l === k.legL ? 80 : 90, 1.5, [LILAC, CORAL, GOLD, TEAL, W, PLUM], (_x, v) => v > 34.6);
      strip(l, [[-30, 33.6], [30, 33.6]]);
      thigh(l, 'TERRAMOSA', W, 4.2, 23, 1.4, { ...word, fit: 19 });
    }
    seat(k);
  },
};

// ---- Sunset ----

const sunset: PlayerKitArt = {
  id: 'sunset',
  draw(k) {
    const NIGHT = '#1c1040';
    const PINK = '#ff3f8f';
    const CYAN = '#4fe6f2';
    const W = '#ffffff';
    const DUSK: [number, string][] = [[0, '#3a1670'], [0.22, '#7a1f8f'], [0.48, '#e02f86'], [0.72, '#ff6a4c'], [0.9, '#ffa63f'], [1, '#ffc95c']];
    /** A palm in outline, its foot at 0, 0. */
    const palm = (c: Ctx, color: string, tall: number, lean: number) => {
      c.strokeStyle = c.fillStyle = color;
      c.lineWidth = tall * 0.045;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(lean * 0.1, -tall * 0.55, lean, -tall);
      c.stroke();
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI * (0.02 + i * 0.16);
        const l = tall * (0.46 + (i % 2) * 0.05);
        const [x, y] = [lean + Math.cos(a) * l, -tall + Math.sin(a) * l * 0.55 + l * 0.34];
        const [mx, my] = [lean + Math.cos(a) * l * 0.55, -tall + Math.sin(a) * l * 0.75];
        c.beginPath();
        c.moveTo(lean, -tall);
        c.quadraticCurveTo(mx, my - l * 0.1, x, y);
        c.quadraticCurveTo(mx, my + l * 0.16, lean, -tall);
        c.fill();
      }
    };
    /** The sun: yellow to pink, cut by bars that grow towards the water. */
    const sun = (c: Ctx, r: number, cuts: string) => {
      const g = c.createLinearGradient(0, -r, 0, r);
      g.addColorStop(0, '#fff08a');
      g.addColorStop(0.5, '#ffb03a');
      g.addColorStop(1, '#ff4f7e');
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.fill();
      if (!cuts) return;
      c.save();
      c.beginPath();
      c.arc(0, 0, r + 0.05, 0, Math.PI * 2);
      c.clip();
      c.fillStyle = cuts;
      for (let i = 0; i < 5; i++) c.fillRect(-r, r * (0.2 + i * 0.17), r * 2, r * (0.035 + i * 0.018));
      c.restore();
    };
    /** Night water below the horizon: neon lines running to a point. */
    const grid = (pen: Pen, horizon: number, spread: number) => {
      pen.band(NIGHT, horizon, 72);
      whole(pen, (c) => {
        c.save();
        c.beginPath();
        c.rect(-32, horizon, 64, 40);
        c.clip();
        const lines = (color: string, w: number) => {
          c.strokeStyle = color;
          c.lineWidth = w;
          c.beginPath();
          for (let i = -16; i <= 16; i++) {
            c.moveTo(i * spread * 0.55, horizon);
            c.lineTo(i * spread * 2.1, horizon + 26);
          }
          for (let i = 0; i < 9; i++) {
            const v = horizon + 0.9 * 1.52 ** i;
            c.moveTo(-32, v);
            c.lineTo(32, v);
          }
          c.stroke();
        };
        lines('rgba(255,63,143,.35)', 0.7);
        lines(PINK, 0.2);
        c.restore();
      });
      pen.band('rgba(255,235,190,.9)', horizon - 0.2, horizon + 0.25);
    };
    for (const pen of k.body) {
      const back = pen.panel === 'back';
      const water = 44;
      pen.fill('#e02f86').mosaic((_x, v, r) => ramp(DUSK, v / water + (r - 0.5) * 0.11));
      pen.mark(0, back ? 31 : 32, (c) => {
        circle(c, 0, 0, 15.2, 'rgba(255,214,120,.2)');
        sun(c, 13.4, '#f4527a');
      });
      grid(pen, water, 2.6);
      whole(pen, (c) => {
        // Palms on both shores, one on each side of every seam.
        for (const [x, tall, lean] of [[-19.8, 13.5, 2.2], [-24.4, 21, -1.6], [20.6, 11.5, -2], [24.6, 23, 1.6]]) {
          c.save();
          c.translate(x, water + 0.3);
          palm(c, NIGHT, tall, lean);
          c.restore();
        }
      });
      pen.facets(0.05).collar(NIGHT, PINK);
    }
    zip(k, NIGHT, 'rgba(255,120,190,.5)');
    const word: WordStyle = { ...HEAVY, italic: true, wide: 1.12, stroke: NIGHT, strokeW: 1.5 };
    k.front.word('VOLTAMAR', 0, 24, 6.2, W, { ...word, fit: 33 }).word('SYNTHESISERS', 0, 29, 1.7, NIGHT, { ...HEAVY, gap: 0.3 }).word('PALMATRON', 8.8, 13.4, 1.9, W, { ...NARROW, gap: 0.12 }).word('CH 1–16', -8.8, 13.4, 1.9, '#ffd9ec', { ...NARROW, gap: 0.12 });
    k.back.word('VOLTAMAR', 0, 19, 6.8, W, { ...word, fit: 34 }).word('SYNTHESISERS', 0, 24.6, 1.9, NIGHT, { ...HEAVY, gap: 0.3 }).word('PALMATRON', 0, 57, 2.6, CYAN, { ...NARROW, gap: 0.14, stroke: NIGHT, strokeW: 1.4 });
    pockets(k, 'rgba(255,170,220,.26)');
    for (const s of k.sleeves) {
      s.fill('#e02f86').mosaic((_x, v, r) => ramp(DUSK, (v + 2) / 27 + (r - 0.5) * 0.12)).facets(0.05);
      whole(s, (c) => {
        for (const [x, tall, lean] of [[-13, 13, 2], [16, 15, -2.4]]) {
          c.save();
          c.translate(x, 25.6);
          palm(c, NIGHT, tall, lean);
          c.restore();
        }
      });
      s.mark(3, 19.4, (c) => sun(c, 4.8, '#ff7a4c')).word('VOLTAMAR', 3, 11.4, 2.9, W, { ...word, strokeW: 0.9, fit: 15 });
      hem(s, NIGHT, 4);
      hem(s, CYAN, 0.5, 2.6);
      hem(s, PINK, 0.5, 1.5);
    }
    for (const l of k.legs) {
      l.fill(NIGHT).facets(0.1);
      grid(l, 33.6, 2.4);
      l.band(NIGHT, 0, 33.4);
      l.facets(0.07);
      l.band(CYAN, 33.4, 33.9);
      thigh(l, 'VOLTAMAR', W, 4.2, 23, 1.4, { ...HEAVY, italic: true, wide: 1.1, fit: 19 });
    }
    seat(k);
  },
};

// ---- Dazzle ----

const dazzle: PlayerKitArt = {
  id: 'dazzle',
  draw(k) {
    const K = '#17181b';
    const W = '#f6f7f8';
    const A = '#e4ff2b';
    /** One slab of a warship's paint: stripes of its own width and angle inside a polygon. */
    const slab = (c: Ctx, pts: Pt[], angle: number, step: number, black: number, shift = 0) => {
      c.save();
      c.beginPath();
      pts.forEach(([x, v], i) => (i ? c.lineTo(x, v) : c.moveTo(x, v)));
      c.closePath();
      c.clip();
      c.fillStyle = W;
      c.fillRect(-60, -60, 120, 180);
      c.translate(pts[0][0], pts[0][1]);
      c.rotate(angle);
      c.fillStyle = K;
      for (let i = -40; i < 40; i++) c.fillRect(-90, i * step + shift, 180, step * black);
      c.restore();
    };
    const FRONT: [Pt[], number, number, number][] = [
      [[[-32, -4], [-2, -4], [-10, 17], [-32, 24]], 0.95, 3.1, 0.52],
      [[[-2, -4], [32, -4], [32, 15], [4, 21], [-10, 17]], -0.42, 2.3, 0.5],
      [[[-32, 24], [-10, 17], [4, 21], [-3, 41], [-32, 36]], -0.08, 2.7, 0.56],
      [[[4, 21], [32, 15], [32, 44], [12, 47], [-3, 41]], 1.12, 3.5, 0.5],
      [[[-32, 36], [-3, 41], [-12, 72], [-32, 72]], 0.62, 2.2, 0.5],
      [[[-3, 41], [12, 47], [32, 44], [32, 72], [-12, 72]], -0.72, 3.2, 0.54],
    ];
    const BACK: [Pt[], number, number, number][] = [
      [[[-32, -4], [6, -4], [-4, 14], [-32, 20]], -0.62, 2.8, 0.52],
      [[[6, -4], [32, -4], [32, 26], [10, 29], [-4, 14]], 0.98, 3.2, 0.5],
      [[[-32, 20], [-4, 14], [10, 29], [2, 43], [-32, 40]], 0.24, 2.4, 0.54],
      [[[10, 29], [32, 26], [32, 50], [2, 43]], -0.5, 3.3, 0.52],
      [[[-32, 40], [2, 43], [-6, 72], [-32, 72]], -1.02, 3, 0.5],
      [[[2, 43], [32, 50], [32, 72], [-6, 72]], 0.5, 2.3, 0.55],
    ];
    const paint = (pen: Pen, slabs: [Pt[], number, number, number][]) =>
      whole(pen, (c) => {
        for (const [pts, angle, step, black] of slabs) slab(c, pts, angle, step, black);
      });
    /** The name on an acid plate, cut on the slant, with a black shadow plate. */
    const plate = (pen: Pen, x: number, v: number, w: number, h: number, size: number, text: string, turn = -0.07) =>
      pen.mark(x, v, (c) => {
        const cut = (dx: number, dy: number, color: string, g = 0) => shape(c, color, [[-w / 2 + h * 0.3 + dx - g, -h / 2 + dy - g], [w / 2 + dx + g * 1.4, -h / 2 + dy - g], [w / 2 - h * 0.3 + dx + g, h / 2 + dy + g], [-w / 2 + dx - g * 1.4, h / 2 + dy + g]]);
        cut(0, 0, W, 1);
        cut(0.75, 0.85, K);
        cut(0, 0, A);
      }, 1, turn).word(text, x, v, size, K, { ...TIGHT, italic: true, rot: turn, gap: 0.02, fit: w - h * 0.75 });
    /** Flimmra: an eye of nested wedges, 8 wide. */
    const eye = (c: Ctx) => {
      shape(c, K, [[-4.6, 0], [0, -3.1], [4.6, 0], [0, 3.1]]);
      shape(c, A, [[-3.5, 0], [0, -2.3], [3.5, 0], [0, 2.3]]);
      shape(c, K, [[-1.6, 0], [0, -2.3], [1.6, 0], [0, 2.3]]);
      shape(c, W, [[-0.6, 0], [0, -0.9], [0.6, 0], [0, 0.9]]);
    };
    paint(k.front, FRONT);
    paint(k.back, BACK);
    for (const pen of k.body) pen.facets(0.07).collar(K, A);
    zip(k, A, 'rgba(0,0,0,.55)');
    plate(k.front, 0, 24.6, 33, 8.6, 6.8, 'FLIMMRA');
    k.front.box(K, 8.8, 12, 11, 3.2).word('SKEWLAB', 8.8, 12, 2.1, A, { ...HEAVY, gap: 0.08, fit: 9.4 });
    k.back.mark(0, 8.6, (c) => (shape(c, W, [[-6.2, 0], [0, -4.2], [6.2, 0], [0, 4.2]]), eye(c)));
    plate(k.back, 0, 20, 35, 9.4, 7.4, 'FLIMMRA');
    k.back.box(K, 0, 32.6, 17, 4.4).word('SKEWLAB', 0, 32.6, 2.9, A, { ...HEAVY, gap: 0.1, fit: 14.6 });
    pockets(k, 'rgba(228,255,43,.85)');
    paint(k.sleeveL, [
      [[[-32, -4], [32, -4], [32, 10], [-32, 18]], 0.7, 2.6, 0.52],
      [[[-32, 18], [32, 10], [32, 34], [-32, 34]], -0.55, 3, 0.52],
    ]);
    paint(k.sleeveR, [
      [[[-32, -4], [32, -4], [32, 17], [-32, 9]], -0.85, 3.1, 0.5],
      [[[-32, 9], [32, 17], [32, 34], [-32, 34]], 0.35, 2.4, 0.54],
    ]);
    for (const s of k.sleeves) {
      s.facets(0.07);
      plate(s, 3.2, 14, 15, 4.8, 3.3, 'FLIMMRA');
      hem(s, A, 2.2);
      hem(s, K, 1, 2.2);
    }
    for (const l of k.legs) {
      l.fill('#101114').facets(0.1);
      const flip = l === k.legL ? 1 : -1;
      patch(l, -29, 34.6, 29, 41.4, (c) => {
        slab(c, [[-32, -8], [32, -8], [32, 8], [-32, 8]], 0.75 * flip, 2.6, 0.52);
      });
      l.band(A, 33.8, 34.6).band(A, 41.4, 47);
      thigh(l, 'FLIMMRA', A, 5.2, 23.4, 1.4, { ...TIGHT, italic: true, gap: 0.03, fit: 18.6 });
    }
    seat(k);
  },
};

export const PATTERN_KITS: PlayerKitArt[] = [seventies, azulejo, terrazzo, sunset, dazzle];
