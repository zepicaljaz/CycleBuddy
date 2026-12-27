import { hem, HEAVY } from './kitArt';
import { finish, maker, shorts, type Mark } from './kitArtLeaders';
import type { KitPens, Pen } from './kitPen';

/*
 * The world and European champion's jerseys, laid out after a picture the owner chose (2026-12-27).
 * It shows the fronts only: the backs are ours. Its real maker's logo and federation badges are
 * replaced by our own marks in the same places, and its protected stripes and stars are not used.
 */

export interface ChampionArt {
  id: 'champworld' | 'champeuro';
  name: string;
  /** Who wears it. */
  worn: string;
  draw(k: KitPens): void;
}

const INK = '#232427';
const WHITE = '#f5f4f1';
const GREY = '#85878b';
/** Top to bottom. The owner's order (2026-12-27), not the UCI's: theirs is blue, red, black, yellow, green. */
const STRIPES = ['#d8232a', '#f3cf2b', INK, '#35a03f', '#2a72c8'];

/** Bands of equal height right round a panel, top to bottom. */
function stripes(pen: Pen, colors: string[], from: number, to: number): void {
  const h = (to - from) / colors.length;
  // Each runs on under the next, so no cloth shows through between them.
  colors.forEach((color, i) => pen.band(color, from + i * h, i === colors.length - 1 ? to : from + (i + 1) * h + 0.1));
}

/** A spoked wheel. */
const wheel = (color: string, r: number, width: number): Mark => (c) => {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.stroke();
  c.lineWidth = width * 0.5;
  c.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = 0.39 + (i * Math.PI) / 4;
    c.moveTo(-Math.cos(a) * r, -Math.sin(a) * r);
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.stroke();
};

/** The badge on the heart side: a shield, about 8 wide and 9.6 tall. */
const shield = (line: string, width: number, inside: Mark, fill?: string): Mark => (c) => {
  c.beginPath();
  c.moveTo(0, -4.8);
  c.lineTo(3.9, -3.8);
  c.lineTo(3.9, 1.6);
  c.quadraticCurveTo(3.6, 3.4, 0, 4.8);
  c.quadraticCurveTo(-3.6, 3.4, -3.9, 1.6);
  c.lineTo(-3.9, -3.8);
  c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  c.strokeStyle = line;
  c.lineWidth = width;
  c.lineJoin = 'miter';
  c.stroke();
  c.translate(0, -0.4);
  inside(c);
};

const slab = (c: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) => {
  c.fillStyle = color;
  c.fillRect(x - w / 2, y - h / 2, w, h);
};

const world: ChampionArt = {
  id: 'champworld',
  name: 'World champion',
  worn: 'The world title, in its own kind of race',
  draw(k) {
    for (const pen of k.body) {
      pen.fill(WHITE);
      stripes(pen, STRIPES, 19.4, 39.2);
    }
    for (const s of k.sleeves) {
      s.fill(WHITE);
      stripes(s, STRIPES, 23.2, 29.6);
      s.box(GREY, 4.6, 19.6, 6.4, 1.3);
    }
    finish(k, WHITE, '#a9aaac', 0.09);
    for (const pen of k.body) stripes(pen, STRIPES, 63.3, 67.2);
    const badge = shield(GREY, 0.55, wheel(GREY, 2.3, 0.5));
    /** The stripes in a small bar with a white notch, under the maker's mark. */
    const small: Mark = (c) => {
      c.rotate(-0.035);
      STRIPES.forEach((color, i) => slab(c, color, 0, -1.25 + (i + 0.5) * (2.5 / STRIPES.length), 9.6, 2.5 / STRIPES.length + 0.02));
      slab(c, WHITE, 2.4, 0, 0.5, 2.6);
    };
    k.front.mark(-9.5, 10.8, maker(INK, STRIPES[STRIPES.length - 1], STRIPES[0])).mark(-9.4, 15.9, small);
    k.front.mark(9.4, 10.9, (c) => {
      c.save();
      c.scale(0.74, 0.74);
      badge(c);
      c.restore();
      slab(c, GREY, 0, 4.7, 8.4, 1);
      slab(c, GREY, 0, 6.2, 5.4, 0.8);
    });
    k.back.word('WORLD', 0, 9.6, 3.6, INK, { ...HEAVY, gap: 0.12 }).word('CHAMPION', 0, 14.6, 3.6, INK, { ...HEAVY, gap: 0.12 }).mark(0, 51.8, badge, 0.8);
    shorts(k, { cloth: INK, seam: '#5d5f64', side: WHITE, hem: INK, tag: WHITE });
    for (const l of k.legs) {
      STRIPES.forEach((color, i) => {
        for (const v of [14.8, 25.3]) l.box(color, 0, v + (i + 0.5) * (4 / STRIPES.length), 6.6, 4 / STRIPES.length + 0.02);
      });
      l.mark(0, 22.2, wheel(INK, 2.1, 0.5));
      l.band('rgba(0,0,0,.35)', 36.1, 36.4);
      stripes(l, STRIPES, 36.4, 43.1);
    }
  },
};

const euro: ChampionArt = {
  id: 'champeuro',
  name: 'European champion',
  worn: 'The European title, in its own kind of race',
  draw(k) {
    const BLUE = '#1d57b3';
    const SKY = '#4ba6d6';
    const MID = '#2675bf';
    const DEEP = '#1a4190';
    const GOLD = '#f2bd35';
    const NAVY = '#182140';
    for (const pen of k.body) {
      pen.fill(BLUE).band(WHITE, 19.6, 21.2).band(SKY, 21.2, 26.3).band(MID, 26.2, 31.4).band(DEEP, 31.3, 36.5).band(WHITE, 36.5, 37.9);
    }
    for (const s of k.sleeves) {
      s.fill(BLUE);
      s.band(WHITE, 21.9, 23.2).band(SKY, 23.2, 24.9).band(MID, 24.8, 27.1);
      hem(s, GOLD, 2.5);
    }
    finish(k, DEEP, '#143272', 0.13);
    for (const pen of k.body) pen.band(GOLD, 64.3, 65.6);
    const badge = shield(WHITE, 0.75, wheel(WHITE, 2.3, 0.5));
    const small: Mark = (c) => {
      c.rotate(-0.035);
      slab(c, WHITE, 0, -0.75, 9.6, 0.75);
      slab(c, INK, 0, 0, 9.6, 0.75);
      slab(c, GOLD, 0, 0.75, 9.6, 0.75);
      slab(c, '#a9782a', 3.7, -0.4, 2.2, 1.5);
    };
    k.front.mark(-9.5, 10.8, maker(WHITE, WHITE, '#d8322c')).mark(-9.4, 15.9, small);
    k.front.mark(9.4, 12.7, badge, 0.98);
    k.back.word('EUROPEAN', 0, 9.6, 3.6, WHITE, { ...HEAVY, gap: 0.12 }).word('CHAMPION', 0, 14.6, 3.6, WHITE, { ...HEAVY, gap: 0.12 }).mark(0, 51.8, badge, 0.8);
    shorts(k, { cloth: NAVY, seam: '#2f74bd', side: NAVY, hem: NAVY, tag: WHITE });
    for (const l of k.legs) {
      l.band('rgba(0,0,0,.35)', 36.1, 36.4).band(WHITE, 36.4, 37.7).band(SKY, 37.7, 39.6).band(MID, 39.5, 41.2).band(DEEP, 41.1, 43.1);
    }
  },
};

export const CHAMPION_KITS: ChampionArt[] = [world, euro];
