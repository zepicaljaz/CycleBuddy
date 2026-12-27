import { mulberry32 } from '../util/math';
import { arc, ATLAS, BODY, seamAt, torsoD, torsoW, type Region } from '../world/kitAtlas';

/*
 * Drawing on cloth. A kit is one texture atlas with six panels: jersey front and back, two
 * sleeves, two short legs. Panels are measured in centimetres of cloth, so a circle drawn here
 * is a circle on the rider, and any mesh that knows "how far round, how far down" can wear it.
 * The panels, their units and where the seams are: src/world/kitAtlas.ts.
 */

/** A flat front-view x (cm) laid onto the cloth. */
function wrapX(x: number, v: number): number {
  const w = torsoW(Math.min(46, BODY.top - v));
  const d = torsoD(Math.min(46, BODY.top - v));
  const f = Math.abs(x) / w;
  if (f >= 0.998) return Math.sign(x) * (29 + (Math.abs(x) - w));
  return arc(x, d * Math.sqrt(1 - f * f), w, d);
}

type Pt = [number, number];
type Paint = string | CanvasGradient;

export interface WordStyle {
  font?: string;
  weight?: number | string;
  italic?: boolean;
  /** Shrink to this width, cm. */
  fit?: number;
  /** Stretch or squeeze sideways. */
  wide?: number;
  rot?: number;
  gap?: number;
  align?: CanvasTextAlign;
  stroke?: string;
  strokeW?: number;
}

const FACE = '"Avenir Next", "Helvetica Neue", Arial, sans-serif';

/** The triangles every kit shares, so the painted facets and the light's facets line up. */
interface Tri {
  p: [Pt, Pt, Pt];
  cx: number;
  cy: number;
  r: number;
  tilt: Pt;
}

function triangles(region: Region, seed: number): Tri[] {
  const rng = mulberry32(seed);
  const step = 7.4;
  const nx = Math.ceil((region.half * 2) / step) + 2;
  const ny = Math.ceil(region.long / step) + 2;
  const at: Pt[][] = [];
  for (let j = 0; j <= ny; j++) {
    at.push([]);
    for (let i = 0; i <= nx; i++) {
      at[j].push([-region.half + (i - 1) * step + (rng() - 0.5) * step * 0.8 + (j % 2) * step * 0.4, (j - 1) * step + (rng() - 0.5) * step * 0.7]);
    }
  }
  const out: Tri[] = [];
  const add = (a: Pt, b: Pt, c: Pt) => out.push({ p: [a, b, c], cx: (a[0] + b[0] + c[0]) / 3, cy: (a[1] + b[1] + c[1]) / 3, r: rng(), tilt: [rng() - 0.5, rng() - 0.5] });
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const [a, b, c, d] = [at[j][i], at[j][i + 1], at[j + 1][i + 1], at[j + 1][i]];
      if (rng() < 0.5) add(a, b, c), add(a, c, d);
      else add(a, b, d), add(b, c, d);
    }
  }
  return out;
}

const PANELS = ['front', 'back', 'legL', 'legR', 'sleeveL', 'sleeveR'] as const;
export type Panel = (typeof PANELS)[number];
let shared: Record<Panel, Tri[]> | null = null;
function facetsOf(panel: Panel): Tri[] {
  shared ??= Object.fromEntries(PANELS.map((p, i) => [p, triangles(ATLAS[p], 40 + i)])) as Record<Panel, Tri[]>;
  return shared[panel];
}

/** Draws on one panel, in centimetres. */
export class Pen {
  readonly region: Region;
  constructor(
    readonly c: CanvasRenderingContext2D,
    readonly panel: Panel,
  ) {
    this.region = ATLAS[panel];
  }

  /** Runs `draw` clipped to the panel with the pen in cm. */
  private on(draw: (c: CanvasRenderingContext2D) => void): void {
    const { c, region: r } = this;
    c.save();
    c.beginPath();
    c.rect(r.x, r.y, r.w, r.h);
    c.clip();
    c.translate(r.x + r.w / 2, r.y);
    c.scale(r.w / (r.half * 2), r.h / r.long);
    draw(c);
    c.restore();
  }

  /** Design x (front view, or + to the front on limbs) to panel x. */
  private px(x: number): number {
    return this.panel === 'back' || this.region.flip ? -x : x;
  }

  fill(color: Paint): this {
    this.on((c) => {
      c.fillStyle = color;
      c.fillRect(-40, -5, 80, 90);
    });
    return this;
  }

  /** Vertical gradient over the panel, stops at v in cm. */
  fade(stops: [number, string][]): this {
    this.on((c) => {
      const from = stops[0][0];
      const to = stops[stops.length - 1][0];
      const g = c.createLinearGradient(0, from, 0, to);
      for (const [v, col] of stops) g.addColorStop((v - from) / (to - from), col);
      c.fillStyle = g;
      c.fillRect(-40, -5, 80, 90);
    });
    return this;
  }

  /** Colours every facet by where it sits. */
  mosaic(color: (x: number, v: number, r: number) => string | null): this {
    this.on((c) => {
      for (const t of facetsOf(this.panel)) {
        const col = color(this.px(t.cx), t.cy, t.r);
        if (!col) continue;
        c.fillStyle = col;
        c.strokeStyle = col;
        c.lineWidth = 0.08;
        c.beginPath();
        c.moveTo(...t.p[0]);
        c.lineTo(...t.p[1]);
        c.lineTo(...t.p[2]);
        c.closePath();
        c.fill();
        c.stroke();
      }
    });
    return this;
  }

  /** Low-poly shading: every facet a touch lighter or darker. */
  facets(amount = 0.1): this {
    return this.mosaic((_x, _v, r) => (r < 0.5 ? `rgba(0,0,0,${((0.5 - r) * 2 * amount).toFixed(3)})` : `rgba(255,255,255,${((r - 0.5) * 2 * amount).toFixed(3)})`));
  }

  /** Polygon. On the body its points are flat front-view cm and wrap round it; on limbs they are cloth cm. */
  poly(color: Paint, pts: Pt[]): this {
    const body = this.panel === 'front' || this.panel === 'back';
    this.on((c) => {
      c.fillStyle = color;
      c.beginPath();
      pts.forEach((a, i) => {
        const b = pts[(i + 1) % pts.length];
        const n = body ? 8 : 1;
        for (let k = 0; k < n; k++) {
          const x = a[0] + ((b[0] - a[0]) * k) / n;
          const v = a[1] + ((b[1] - a[1]) * k) / n;
          const X = this.px(body ? wrapX(x, v) : x);
          if (i === 0 && k === 0) c.moveTo(X, v);
          else c.lineTo(X, v);
        }
      });
      c.closePath();
      c.fill();
    });
    return this;
  }

  /** Band right across the panel between two v. */
  band(color: Paint, from: number, to: number): this {
    this.on((c) => {
      c.fillStyle = color;
      c.fillRect(-40, from, 80, to - from);
    });
    return this;
  }

  box(color: Paint, x: number, v: number, w: number, h: number, radius = 0): this {
    this.on((c) => {
      c.fillStyle = color;
      c.beginPath();
      c.roundRect(this.px(x) - w / 2, v - h / 2, w, h, radius);
      c.fill();
    });
    return this;
  }

  line(color: string, width: number, pts: Pt[], join: CanvasLineJoin = 'miter'): this {
    this.on((c) => {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.lineJoin = join;
      c.lineCap = join === 'round' ? 'round' : 'butt';
      c.beginPath();
      pts.forEach(([x, v], i) => (i ? c.lineTo(this.px(x), v) : c.moveTo(this.px(x), v)));
      c.stroke();
    });
    return this;
  }

  /** Free drawing around a point; not mirrored, so marks and letters read the right way. */
  mark(x: number, v: number, draw: (c: CanvasRenderingContext2D) => void, scale = 1, rot = 0): this {
    this.on((c) => {
      c.translate(this.px(x), v);
      c.rotate(rot);
      c.scale(scale, scale);
      draw(c);
    });
    return this;
  }

  /** Text centred on a point; `size` is the font size in cm. */
  word(text: string, x: number, v: number, size: number, color: string, o: WordStyle = {}): this {
    return this.mark(x, v, (c) => {
      // Drawn big and scaled down: canvas text is unreliable at a font size of a few units.
      const k = 100;
      c.font = `${o.italic ? 'italic ' : ''}${o.weight ?? 800} ${k}px ${o.font ? `${o.font}, ` : ''}${FACE}`;
      c.letterSpacing = `${(o.gap ?? 0) * k}px`;
      c.textAlign = o.align ?? 'center';
      c.textBaseline = 'middle';
      const wide = o.wide ?? 1;
      const m = c.measureText(text);
      const width = (m.width * wide * size) / k;
      const s = (size / k) * (o.fit && width > o.fit ? o.fit / width : 1);
      c.scale(s * wide, s);
      // Centre on the letters' own height, not the font's line box.
      const mid = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      if (o.stroke) {
        c.strokeStyle = o.stroke;
        c.lineWidth = ((o.strokeW ?? 0.4) * k) / size;
        c.lineJoin = 'round';
        c.strokeText(text, 0, mid);
      }
      c.fillStyle = color;
      c.fillText(text, 0, mid);
    }, 1, o.rot ?? 0);
  }

  /** Side panels down the seams of the body, `inset` cm wide on this half. */
  sides(color: string, inset: number, from = 14): this {
    this.on((c) => {
      c.fillStyle = color;
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(side * 40, from);
        for (let v = from; v <= 63; v += 1) c.lineTo(side * (seamAt(v) - inset + Math.max(0, 1 - (v - from) / 7) * 2.2), v);
        c.lineTo(side * 40, 63);
        c.closePath();
        c.fill();
      }
    });
    return this;
  }

  /** The collar strip along the bottom of the front and back panels. */
  collar(base: string, trim?: string): this {
    this.on((c) => {
      c.fillStyle = base;
      c.fillRect(-40, 62.8, 80, 6);
      if (trim) {
        c.fillStyle = trim;
        c.fillRect(-40, 64.9, 80, 0.75);
      }
    });
    return this;
  }
}

/** All six pens on one canvas. */
export class KitPens {
  readonly front: Pen;
  readonly back: Pen;
  readonly sleeveL: Pen;
  readonly sleeveR: Pen;
  readonly legL: Pen;
  readonly legR: Pen;
  constructor(readonly canvas: HTMLCanvasElement) {
    canvas.width = ATLAS.w;
    canvas.height = ATLAS.h;
    const c = canvas.getContext('2d')!;
    [this.front, this.back, this.sleeveL, this.sleeveR, this.legL, this.legR] = (['front', 'back', 'sleeveL', 'sleeveR', 'legL', 'legR'] as const).map((p) => new Pen(c, p));
  }
  get body(): Pen[] {
    return [this.front, this.back];
  }
  get sleeves(): Pen[] {
    return [this.sleeveL, this.sleeveR];
  }
  get legs(): Pen[] {
    return [this.legL, this.legR];
  }
}

/** Tangent-space normal map of the shared facets, so real light catches them as the kit turns. */
export function facetNormals(canvas: HTMLCanvasElement, strength = 0.17): void {
  const pens = new KitPens(canvas);
  for (const pen of [...pens.body, ...pens.sleeves, ...pens.legs]) {
    pen.fill('rgb(128,128,255)');
    const tilt = new Map(facetsOf(pen.panel).map((t) => [t.r, t.tilt]));
    pen.mosaic((_x, _v, r) => {
      const [a, b] = tilt.get(r)!;
      const x = a * 2 * strength;
      const y = b * 2 * strength;
      const z = Math.sqrt(1 - x * x - y * y);
      const e = (n: number) => Math.round((n * 0.5 + 0.5) * 255);
      return `rgb(${e(x)},${e(y)},${e(z)})`;
    });
  }
}
