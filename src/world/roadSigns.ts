import * as THREE from 'three';
import { keepShared, material } from './materials';

/**
 * European / Italian alpine traffic signs: canvas-painted faces on low-poly posts.
 * Faces are painted so text and pictograms stay readable; posts stay vertex-coloured.
 */

const RED = '#c8202a';
const WHITE = '#f5f5f0';
const BLACK = '#1a1a1a';
const BLUE = '#1f4fa0';
const BROWN = '#6b4423';
const YELLOW = '#ffcc00';
const POST = 0x8a8d90;
const BASE = 0x6e7174;
const BACK = 0x9a9da0;

type Paint = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

function tex(paint: Paint, w: number, h: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  paint(ctx, w, h);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Unlit so painted colours match the reference (no wash from the sun). */
function faceMat(paint: Paint, w: number, h: number, alpha = true): THREE.MeshBasicMaterial {
  const map = tex(paint, w, h);
  return keepShared(
    new THREE.MeshBasicMaterial({
      map,
      transparent: alpha,
      alphaTest: alpha ? 0.35 : 0,
      side: THREE.FrontSide,
      toneMapped: false,
    }),
  );
}

/** Unlit grey so the reverse of a board stays visible in any light. */
function backMat(): THREE.MeshBasicMaterial {
  return keepShared(new THREE.MeshBasicMaterial({ color: BACK, toneMapped: false }));
}

type CutShape = 'octagon' | 'circle' | 'triUp' | 'triDown' | 'arrowR' | 'fingerR' | 'fingerL';

/** Solid grey silhouette used as the reverse of a cut-out sign. */
function paintGreyBack(shape: CutShape): Paint {
  const grey = '#9a9da0';
  return (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.46;
    if (shape === 'octagon') poly(ctx, ngon(cx, cy, r, 8, Math.PI / 8), grey);
    else if (shape === 'circle') poly(ctx, ngon(cx, cy, r, 24), grey);
    else if (shape === 'triUp') poly(ctx, triUp(cx, cy, r), grey);
    else if (shape === 'triDown') poly(ctx, triDown(cx, cy, r), grey);
    else if (shape === 'arrowR') {
      ctx.fillStyle = grey;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w * 0.82, 0);
      ctx.lineTo(w, h / 2);
      ctx.lineTo(w * 0.82, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
    } else if (shape === 'fingerR' || shape === 'fingerL') {
      ctx.fillStyle = grey;
      ctx.beginPath();
      if (shape === 'fingerR') {
        ctx.moveTo(0, 0);
        ctx.lineTo(w * 0.88, 0);
        ctx.lineTo(w, h / 2);
        ctx.lineTo(w * 0.88, h);
        ctx.lineTo(0, h);
      } else {
        ctx.moveTo(w, 0);
        ctx.lineTo(w * 0.12, 0);
        ctx.lineTo(0, h / 2);
        ctx.lineTo(w * 0.12, h);
        ctx.lineTo(w, h);
      }
      ctx.closePath();
      ctx.fill();
    }
  };
}

function fit(ctx: CanvasRenderingContext2D, text: string, cx: number, cy: number, maxW: number, size: number, weight: string, color: string): void {
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let s = size;
  ctx.font = `${weight} ${s}px Arial, Helvetica, sans-serif`;
  while (s > 8 && ctx.measureText(text).width > maxW) {
    s -= 1;
    ctx.font = `${weight} ${s}px Arial, Helvetica, sans-serif`;
  }
  ctx.fillText(text, cx, cy);
}

function poly(ctx: CanvasRenderingContext2D, pts: number[][], fill?: string, stroke?: string, lw = 0): void {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function ngon(cx: number, cy: number, r: number, n: number, rot = 0): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

/** Inverted triangle (give-way): point down. */
function triDown(cx: number, cy: number, r: number): number[][] {
  return [
    [cx, cy + r],
    [cx - r * 1.12, cy - r * 0.85],
    [cx + r * 1.12, cy - r * 0.85],
  ];
}

/** Warning triangle: point up. */
function triUp(cx: number, cy: number, r: number): number[][] {
  return [
    [cx, cy - r],
    [cx + r * 1.12, cy + r * 0.85],
    [cx - r * 1.12, cy + r * 0.85],
  ];
}

function warnFace(inner: (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) => void, yellow = false): Paint {
  return (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.46;
    poly(ctx, triUp(cx, cy, r), RED);
    poly(ctx, triUp(cx, cy, r * 0.78), yellow ? YELLOW : WHITE);
    inner(ctx, cx, cy + r * 0.06, r * 0.55);
  };
}

// --- painters ----------------------------------------------------------------

function paintStop(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.46;
  poly(ctx, ngon(cx, cy, r, 8, Math.PI / 8), RED);
  poly(ctx, ngon(cx, cy, r * 0.86, 8, Math.PI / 8), WHITE);
  poly(ctx, ngon(cx, cy, r * 0.78, 8, Math.PI / 8), RED);
  fit(ctx, 'STOP', cx, cy, r * 1.35, r * 0.42, '900', WHITE);
}

function paintYield(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.46;
  poly(ctx, triDown(cx, cy, r), RED);
  poly(ctx, triDown(cx, cy, r * 0.72), WHITE);
}

function paintSpeed(n: number): Paint {
  return (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.46;
    poly(ctx, ngon(cx, cy, r, 24), RED);
    poly(ctx, ngon(cx, cy, r * 0.78, 24), WHITE);
    fit(ctx, String(n), cx, cy + 2, r * 1.2, r * 0.85, '800', BLACK);
  };
}

/**
 * Climb grade (reference sheet): yellow field, red rim, black right-triangle
 * rising L→R (vertical on the right), black "%" parallel just above the slope.
 */
function paintSteep(pct: number): Paint {
  return warnFace((ctx, cx, cy, r) => {
    // Right triangle (ascent): as large as fits with a slim margin from the red rim.
    const x0 = cx - r * 0.95;
    const x1 = cx + r * 0.78;
    const yBot = cy + r * 0.85;
    const yTop = cy - r * 0.15;
    ctx.fillStyle = BLACK;
    ctx.beginPath();
    ctx.moveTo(x0, yBot);
    ctx.lineTo(x1, yTop);
    ctx.lineTo(x1, yBot);
    ctx.closePath();
    ctx.fill();
    // "%" above the hypotenuse — big enough to read from the saddle.
    const label = `${Math.round(Math.abs(pct))}%`;
    const dx = x1 - x0;
    const dy = yTop - yBot;
    const len = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);
    const nx = dy / len;
    const ny = -dx / len;
    ctx.save();
    ctx.translate((x0 + x1) / 2 + nx * r * 0.26, (yBot + yTop) / 2 + ny * r * 0.26);
    ctx.rotate(ang);
    fit(ctx, label, 0, 0, r * 1.2, r * 0.46, '800', BLACK);
    ctx.restore();
  }, true);
}

/**
 * Double curve, first to the right — official StVO Zeichen 105-20 pictogram
 * (arrow + thick U ribbon + swallowtail), scaled into the warning triangle.
 */
function paintWinding(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Exact outline from Zeichen 105-20 (bbox ≈ 232–401 × 93–371).
  const ICON =
    'm 232.137,92.633 28.175,28.191 28.196,-28.191 0,107.183 54.937,-26.633 c 20.004,-9.703 44.09,-1.343 53.809,18.66 2.641,5.485 4.031,11.481 4.031,17.582 l 0,112.266 -28.195,48.82 -28.192,-48.82 0,-86.558 -54.921,26.632 c -20.008,9.703 -44.11,1.36 -53.809,-18.66 -2.656,-5.484 -4.031,-11.48 -4.031,-17.582 z';
  const vbX = 232.137;
  const vbY = 92.633;
  const vbW = 169.15;
  const vbH = 277.88;
  warnFace((c, cx, cy, r) => {
    // Fit inside the white field. Slight left nudge — visual mass sits right of bbox centre.
    const scale = (r * 1.55) / vbH;
    c.fillStyle = BLACK;
    c.save();
    // Flip Y (official SVG uses scaleY −1); map path bbox centre → plate centre.
    c.translate(cx - (vbX + vbW / 2) * scale - r * 0.03, cy + (vbY + vbH / 2) * scale);
    c.scale(scale, -scale);
    c.fill(new Path2D(ICON));
    c.restore();
  })(ctx, w, h);
}

/**
 * Falling rocks — Italian II.30/a (caduta massi da sinistra): stepped cliff on
 * the left with a ground line, six flat-top hexagon rocks cascading right.
 * Geometry traced from the official Codice della Strada pictogram.
 */
function paintRocks(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  warnFace((c, cx, cy, r) => {
    // Unit = half cliff height; SVG y+ down. Larger so the pictogram fills the plate.
    const s = r * 1.08;
    const ox = cx - s * 0.02;
    const oy = cy + s * 0.02;
    const X = (u: number) => ox + u * s;
    const Y = (v: number) => oy + v * s;

    c.fillStyle = BLACK;
    // Stepped cliff + ground line (official path, normalised).
    const cliff: [number, number][] = [
      [-0.0449, -1.0],
      [-1.1995, 1.0],
      [1.1995, 1.0],
      [1.1564, 0.9248],
      [0.423, 0.9248],
      [0.289, 0.6941],
      [0.081, 0.6941],
      [-0.1084, 0.3475],
      [0.1177, -0.0084],
      [-0.0344, -0.2485],
      [0.1177, -0.4838],
      [-0.021, -0.6918],
      [0.053, -0.8398],
    ];
    c.beginPath();
    c.moveTo(X(cliff[0][0]), Y(cliff[0][1]));
    for (let i = 1; i < cliff.length; i++) c.lineTo(X(cliff[i][0]), Y(cliff[i][1]));
    c.closePath();
    c.fill();

    // Flat-top hex rocks: [centerU, centerV, flat-to-flat width].
    const rocks: [number, number, number][] = [
      [0.1368, -0.704, 0.1165],
      [0.1724, -0.2512, 0.1544],
      [0.3761, -0.0959, 0.2738],
      [0.2646, 0.1411, 0.1031],
      [0.4274, 0.2538, 0.1462],
      [0.667, 0.3663, 0.2738],
    ];
    for (const [u, v, fw] of rocks) {
      const hx = X(u);
      const hy = Y(v);
      const R = (fw * s) / 2; // flat-top: width = 2R
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + (i * Math.PI) / 3;
        const x = hx + Math.cos(a) * R;
        const y = hy + Math.sin(a) * R;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.closePath();
      c.fill();
    }
  })(ctx, w, h);
}

function paintBike(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  warnFace((c, cx, cy, r) => {
    c.strokeStyle = BLACK;
    c.fillStyle = BLACK;
    c.lineWidth = r * 0.1;
    const drawWheel = (x: number, y: number) => {
      c.beginPath();
      c.arc(x, y, r * 0.22, 0, Math.PI * 2);
      c.stroke();
    };
    const y = cy + r * 0.15;
    drawWheel(cx - r * 0.38, y);
    drawWheel(cx + r * 0.38, y);
    // Frame.
    c.beginPath();
    c.moveTo(cx - r * 0.38, y);
    c.lineTo(cx - r * 0.05, cy - r * 0.15);
    c.lineTo(cx + r * 0.25, y);
    c.lineTo(cx - r * 0.05, cy - r * 0.15);
    c.lineTo(cx + r * 0.15, cy - r * 0.45);
    c.moveTo(cx + r * 0.38, y);
    c.lineTo(cx + r * 0.15, cy - r * 0.45);
    c.stroke();
    // Handlebars + seat.
    c.beginPath();
    c.moveTo(cx + r * 0.02, cy - r * 0.45);
    c.lineTo(cx + r * 0.32, cy - r * 0.45);
    c.moveTo(cx - r * 0.12, cy - r * 0.2);
    c.lineTo(cx - r * 0.22, cy - r * 0.35);
    c.stroke();
  })(ctx, w, h);
}

function paintProhibited(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.46;
  poly(ctx, ngon(cx, cy, r, 24), RED);
  poly(ctx, ngon(cx, cy, r * 0.7, 24), WHITE);
}

function paintDeadEnd(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = BLUE;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = Math.min(w, h) * 0.06;
  ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth);
  const cx = w / 2;
  const cy = h / 2;
  const tw = w * 0.55;
  const th = h * 0.12;
  const stem = w * 0.16;
  // White T
  ctx.fillStyle = WHITE;
  ctx.fillRect(cx - tw / 2, cy - h * 0.28, tw, th);
  ctx.fillRect(cx - stem / 2, cy - h * 0.28, stem, h * 0.55);
  // Red bar on the crossbar (no through road).
  ctx.fillStyle = RED;
  ctx.fillRect(cx - tw / 2, cy - h * 0.28, tw, th * 0.7);
}

/** Summit / pass board: climb name on the brown band, altitude on the blue band. */
function paintPass(name: string, altitudeM: number): Paint {
  return (ctx, w, h) => {
    ctx.fillStyle = BROWN;
    ctx.fillRect(0, 0, w, h * 0.48);
    ctx.fillStyle = BLUE;
    ctx.fillRect(0, h * 0.48, w, h * 0.52);
    fit(ctx, name.toUpperCase(), w / 2, h * 0.24, w * 0.9, h * 0.2, '800', WHITE);
    // Mountain glyph.
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.moveTo(w * 0.12, h * 0.88);
    ctx.lineTo(w * 0.28, h * 0.58);
    ctx.lineTo(w * 0.38, h * 0.7);
    ctx.lineTo(w * 0.52, h * 0.52);
    ctx.lineTo(w * 0.55, h * 0.88);
    ctx.closePath();
    ctx.fill();
    fit(ctx, `${Math.round(altitudeM)} m`, w * 0.72, h * 0.72, w * 0.4, h * 0.18, '700', WHITE);
  };
}

function paintTornante(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#c8c8c4';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);
  fit(ctx, 'TORNANTE', w * 0.32, h * 0.32, w * 0.55, h * 0.2, '800', BLACK);
  fit(ctx, 'KEHRE', w * 0.32, h * 0.55, w * 0.45, h * 0.18, '700', BLACK);
  // U-turn arrow pointing right.
  const ax = w * 0.72;
  const ay = h * 0.55;
  ctx.strokeStyle = BLACK;
  ctx.fillStyle = BLACK;
  ctx.lineWidth = h * 0.08;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.arc(ax - h * 0.08, ay - h * 0.05, h * 0.22, Math.PI * 0.15, Math.PI * 1.15, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(ax + h * 0.05, ay + h * 0.15);
  ctx.lineTo(ax + h * 0.28, ay - h * 0.02);
  ctx.lineTo(ax - h * 0.02, ay - h * 0.08);
  ctx.closePath();
  ctx.fill();
}

function paintBikeRoute(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = BLUE;
  // Pointed arrow board (point on the right).
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w * 0.82, 0);
  ctx.lineTo(w, h / 2);
  ctx.lineTo(w * 0.82, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
  // Bike icon.
  ctx.strokeStyle = WHITE;
  ctx.fillStyle = WHITE;
  ctx.lineWidth = h * 0.08;
  const by = h * 0.55;
  ctx.beginPath();
  ctx.arc(w * 0.12, by, h * 0.18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w * 0.26, by, h * 0.18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w * 0.12, by);
  ctx.lineTo(w * 0.18, h * 0.28);
  ctx.lineTo(w * 0.26, by);
  ctx.stroke();
  fit(ctx, 'SELLA RONDA  14 km', w * 0.58, h * 0.5, w * 0.55, h * 0.32, '700', WHITE);
}

function paintTown(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = BLUE;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = Math.min(w, h) * 0.05;
  ctx.strokeRect(ctx.lineWidth, ctx.lineWidth, w - ctx.lineWidth * 2, h - ctx.lineWidth * 2);
  fit(ctx, 'SELVA DI', w / 2, h * 0.35, w * 0.85, h * 0.22, '800', WHITE);
  fit(ctx, 'VAL GARDENA', w / 2, h * 0.65, w * 0.88, h * 0.22, '800', WHITE);
}

function paintFinger(label: string, pointRight = true): Paint {
  return (ctx, w, h) => {
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    if (pointRight) {
      ctx.moveTo(0, 0);
      ctx.lineTo(w * 0.88, 0);
      ctx.lineTo(w, h / 2);
      ctx.lineTo(w * 0.88, h);
      ctx.lineTo(0, h);
    } else {
      ctx.moveTo(w, 0);
      ctx.lineTo(w * 0.12, 0);
      ctx.lineTo(0, h / 2);
      ctx.lineTo(w * 0.12, h);
      ctx.lineTo(w, h);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = BLACK;
    ctx.textAlign = pointRight ? 'left' : 'right';
    ctx.textBaseline = 'middle';
    let s = h * 0.45;
    ctx.font = `700 ${s}px Arial, Helvetica, sans-serif`;
    while (s > 8 && ctx.measureText(label).width > w * 0.78) {
      s -= 1;
      ctx.font = `700 ${s}px Arial, Helvetica, sans-serif`;
    }
    ctx.fillText(label, pointRight ? w * 0.06 : w * 0.94, h / 2);
  };
}

function paintAlignChevrons(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // White board, blue chevrons pointing left (>>> flipped).
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = BLUE;
  const draw = (x: number) => {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.14, h * 0.12);
    ctx.lineTo(x, h * 0.5);
    ctx.lineTo(x + w * 0.14, h * 0.88);
    ctx.lineTo(x + w * 0.26, h * 0.88);
    ctx.lineTo(x + w * 0.12, h * 0.5);
    ctx.lineTo(x + w * 0.26, h * 0.12);
    ctx.closePath();
    ctx.fill();
  };
  draw(w * 0.12);
  draw(w * 0.38);
  draw(w * 0.64);
}

function paintHazardChevrons(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = YELLOW;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = BLACK;
  const draw = (x: number) => {
    ctx.beginPath();
    ctx.moveTo(x, h * 0.12);
    ctx.lineTo(x + w * 0.14, h * 0.5);
    ctx.lineTo(x, h * 0.88);
    ctx.lineTo(x + w * 0.12, h * 0.88);
    ctx.lineTo(x + w * 0.26, h * 0.5);
    ctx.lineTo(x + w * 0.12, h * 0.12);
    ctx.closePath();
    ctx.fill();
  };
  draw(w * 0.08);
  draw(w * 0.34);
  draw(w * 0.6);
}

// --- mesh helpers ------------------------------------------------------------

function postMesh(h: number): THREE.Mesh {
  const geom = new THREE.BoxGeometry(0.06, h, 0.06);
  geom.translate(0, h / 2, 0);
  const m = new THREE.Mesh(geom, material('matte'));
  m.castShadow = true;
  // Tint via vertex colors on a clone... use a shared grey material instead.
  m.material = keepShared(new THREE.MeshStandardMaterial({ color: POST, roughness: 0.65, metalness: 0.15 }));
  return m;
}

function baseMesh(): THREE.Mesh {
  const geom = new THREE.BoxGeometry(0.22, 0.03, 0.22);
  geom.translate(0, 0.015, 0);
  return new THREE.Mesh(geom, keepShared(new THREE.MeshStandardMaterial({ color: BASE, roughness: 0.7 })));
}

function boardBox(w: number, h: number, face: THREE.Material, depth = 0.05): THREE.Mesh {
  const back = backMat();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), [back, back, back, back, face, back]);
  mesh.castShadow = true;
  return mesh;
}

/** Opaque rectangular board (box with lettered +z face and grey reverse). */
function plate(w: number, h: number, face: THREE.Material, depth = 0.06): THREE.Mesh {
  return boardBox(w, h, face, depth);
}

/**
 * Cut-out sign: painted front + matching grey reverse, so the plate is visible from behind.
 * Transparent corners stay empty on both sides.
 */
function cutout(w: number, h: number, face: THREE.Material, shape: CutShape): THREE.Group {
  const g = new THREE.Group();
  const geom = new THREE.PlaneGeometry(w, h);
  const front = new THREE.Mesh(geom, face);
  front.position.z = 0.028;
  front.castShadow = true;
  const back = new THREE.Mesh(geom.clone(), faceMat(paintGreyBack(shape), Math.max(256, Math.round(w * 200)), Math.max(256, Math.round(h * 200))));
  back.rotation.y = Math.PI;
  back.position.z = -0.028;
  back.castShadow = true;
  g.add(front, back);
  return g;
}

function addPost(group: THREE.Group, x: number, z: number, h: number): void {
  const p = postMesh(h);
  p.position.set(x, 0, z);
  group.add(p);
  const b = baseMesh();
  b.position.set(x, 0, z);
  group.add(b);
}

/** Speed limits used on Italian roads in the game (km/h). */
export type SpeedLimit = 50 | 70 | 90;
export const SPEED_LIMITS: SpeedLimit[] = [50, 70, 90];

export type SignKind =
  | 'stop'
  | 'yield'
  | 'speed'
  | 'steep'
  | 'winding'
  | 'rocks'
  | 'bicycle'
  | 'pass'
  | 'tornante'
  | 'bikeRoute'
  | 'town'
  | 'fingerpost'
  | 'align'
  | 'hazard'
  | 'deadEnd'
  | 'prohibited';

export type SignOpts = {
  /** For `speed`: 50, 70 or 90 depending on the road. */
  speed?: SpeedLimit | number;
  /** For `pass`: the climb / pass name (not a fixed label). */
  climbName?: string;
  /** For `pass`: summit altitude in metres. */
  altitudeM?: number;
  /** For `steep`: climb grade in percent (e.g. 8, 12, 18). */
  gradePct?: number;
};

/** Speed-limit disc for a given km/h (50 / 70 / 90). */
export function buildSpeedLimit(limit: SpeedLimit): THREE.Group {
  return buildSign('speed', { speed: limit });
}

/** Summit / pass board for a climb: name + altitude. */
export function buildPassSign(climbName: string, altitudeM: number): THREE.Group {
  return buildSign('pass', { climbName, altitudeM });
}

/** Steep-grade warning for the climb ahead (`gradePct` is the climb's grade). */
export function buildSteepGrade(gradePct: number): THREE.Group {
  return buildSign('steep', { gradePct });
}

/** One sign at the origin, facing +z. */
export function buildSign(kind: SignKind, opts: SignOpts = {}): THREE.Group {
  const g = new THREE.Group();
  g.name =
    kind === 'speed'
      ? `sign-speed-${opts.speed ?? 50}`
      : kind === 'pass'
        ? `sign-pass-${opts.climbName ?? 'climb'}`
        : kind === 'steep'
          ? `sign-steep-${Math.round(opts.gradePct ?? 12)}`
          : `sign-${kind}`;

  const placeFace = (obj: THREE.Object3D, y: number, z = 0.04) => {
    obj.position.set(0, y, z);
    g.add(obj);
  };

  switch (kind) {
    case 'stop': {
      addPost(g, 0, 0, 2.2);
      placeFace(cutout(0.78, 0.78, faceMat(paintStop, 1024, 1024), 'octagon'), 2.05);
      break;
    }
    case 'yield': {
      addPost(g, 0, 0, 2.15);
      placeFace(cutout(0.82, 0.78, faceMat(paintYield, 1024, 1024), 'triDown'), 2.0);
      break;
    }
    case 'speed': {
      const limit = opts.speed ?? 50;
      addPost(g, 0, 0, 2.2);
      placeFace(cutout(0.72, 0.72, faceMat(paintSpeed(limit), 1024, 1024), 'circle'), 2.05);
      break;
    }
    case 'steep': {
      const gradePct = opts.gradePct ?? 12;
      addPost(g, 0, 0, 2.2);
      placeFace(cutout(0.85, 0.8, faceMat(paintSteep(gradePct), 1024, 1024), 'triUp'), 2.05);
      break;
    }
    case 'winding': {
      addPost(g, 0, 0, 2.2);
      placeFace(cutout(0.85, 0.8, faceMat(paintWinding, 1024, 1024), 'triUp'), 2.05);
      break;
    }
    case 'rocks': {
      addPost(g, 0, 0, 2.2);
      placeFace(cutout(0.85, 0.8, faceMat(paintRocks, 1024, 1024), 'triUp'), 2.05);
      break;
    }
    case 'bicycle': {
      addPost(g, 0, 0, 2.2);
      placeFace(cutout(0.85, 0.8, faceMat(paintBike, 1024, 1024), 'triUp'), 2.05);
      break;
    }
    case 'prohibited': {
      addPost(g, 0, 0, 2.2);
      placeFace(cutout(0.72, 0.72, faceMat(paintProhibited, 1024, 1024), 'circle'), 2.05);
      break;
    }
    case 'deadEnd': {
      addPost(g, 0, 0, 2.05);
      placeFace(plate(0.58, 0.58, faceMat(paintDeadEnd, 256, 256, false)), 1.95);
      break;
    }
    case 'pass': {
      const climbName = opts.climbName ?? 'Climb';
      const altitudeM = opts.altitudeM ?? 0;
      addPost(g, -0.45, 0, 2.55);
      addPost(g, 0.45, 0, 2.55);
      placeFace(plate(1.5, 0.95, faceMat(paintPass(climbName, altitudeM), 1024, 640, false)), 2.15);
      break;
    }
    case 'tornante': {
      addPost(g, -0.4, 0, 2.4);
      addPost(g, 0.4, 0, 2.4);
      placeFace(plate(1.35, 0.85, faceMat(paintTornante, 1024, 640, false)), 2.05);
      break;
    }
    case 'bikeRoute': {
      addPost(g, 0, 0, 2.15);
      placeFace(cutout(1.9, 0.4, faceMat(paintBikeRoute, 1024, 220), 'arrowR'), 1.85);
      break;
    }
    case 'town': {
      addPost(g, -0.55, 0, 2.45);
      addPost(g, 0.55, 0, 2.45);
      placeFace(plate(1.7, 0.85, faceMat(paintTown, 1024, 512, false)), 2.1);
      break;
    }
    case 'fingerpost': {
      addPost(g, 0, 0, 3.05);
      const labels = [
        { text: 'PASSO SELLA  8 km', y: 2.85, right: true },
        { text: 'PASSO CAMPOLONGO  12 km', y: 2.5, right: false },
        { text: 'PASSO CAMPOLONGO  12 km', y: 2.15, right: true },
        { text: 'PASSO PORDOI  16 km', y: 1.8, right: false },
      ];
      for (const { text, y, right } of labels) {
        const face = faceMat(paintFinger(text, right), 512, 96);
        const mesh = cutout(1.55, 0.22, face, right ? 'fingerR' : 'fingerL');
        mesh.position.set(right ? 0.72 : -0.72, y, 0.04);
        g.add(mesh);
      }
      break;
    }
    case 'align': {
      addPost(g, -0.5, 0, 1.35);
      addPost(g, 0.5, 0, 1.35);
      placeFace(plate(1.35, 0.42, faceMat(paintAlignChevrons, 512, 160, false)), 1.15);
      break;
    }
    case 'hazard': {
      addPost(g, -0.5, 0, 1.35);
      addPost(g, 0.5, 0, 1.35);
      placeFace(plate(1.35, 0.42, faceMat(paintHazardChevrons, 512, 160, false)), 1.15);
      break;
    }
  }
  return g;
}

/** Preview sheet: shows 50/70/90 and pass boards driven by climb name + altitude. */
export function buildSignCatalog(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'road-sign-catalog';

  const place = (sign: THREE.Group, x: number, z: number) => {
    sign.position.set(x, 0, z);
    root.add(sign);
  };

  // Top: regulatory + grade samples (grade % comes from the climb ahead).
  const top: THREE.Group[] = [
    buildSign('stop'),
    buildSign('yield'),
    buildSpeedLimit(50),
    buildSpeedLimit(70),
    buildSpeedLimit(90),
    buildSteepGrade(8),
    buildSteepGrade(12),
    buildSteepGrade(18),
  ];
  top.forEach((s, i) => place(s, (i - (top.length - 1) / 2) * 1.85, 0));

  // Middle: upgraded S-curve + rocks, then pass boards.
  const mid: THREE.Group[] = [
    buildSign('winding'),
    buildSign('rocks'),
    buildSign('bicycle'),
    buildPassSign('Passo Gardena', 2121),
    buildPassSign('Stelvio', 2757),
    buildSign('tornante'),
  ];
  mid.forEach((s, i) => place(s, (i - (mid.length - 1) / 2) * 2.6, 3.4));

  // Bottom: route / town / furniture.
  const bot: THREE.Group[] = [
    buildSign('bikeRoute'),
    buildSign('town'),
    buildSign('fingerpost'),
    buildSign('align'),
    buildSign('hazard'),
    buildSign('deadEnd'),
    buildSign('prohibited'),
  ];
  bot.forEach((s, i) => place(s, (i - (bot.length - 1) / 2) * 2.35, 6.8));

  return root;
}

// --- faces for route-wide sign atlases (routeSigns.ts) -----------------------

export type { Paint as SignPaint, CutShape as SignShape };

/**
 * The painter and outline of a cut-out sign's face, for drawing it into an atlas cell instead of
 * its own texture (routeSigns.ts puts hundreds of signs along a road in one mesh).
 */
export function signFace(kind: 'stop' | 'yield' | 'speed' | 'steep' | 'winding' | 'rocks' | 'bicycle' | 'prohibited', opts: SignOpts = {}): { paint: Paint; shape: CutShape } {
  switch (kind) {
    case 'stop':
      return { paint: paintStop, shape: 'octagon' };
    case 'yield':
      return { paint: paintYield, shape: 'triDown' };
    case 'speed':
      return { paint: paintSpeed(opts.speed ?? 50), shape: 'circle' };
    case 'steep':
      return { paint: paintSteep(opts.gradePct ?? 10), shape: 'triUp' };
    case 'winding':
      return { paint: paintWinding, shape: 'triUp' };
    case 'rocks':
      return { paint: paintRocks, shape: 'triUp' };
    case 'bicycle':
      return { paint: paintBike, shape: 'triUp' };
    case 'prohibited':
      return { paint: paintProhibited, shape: 'circle' };
  }
}

/** The grey reverse of a cut-out sign of this outline. */
export function signBack(shape: CutShape): Paint {
  return paintGreyBack(shape);
}

/** Canvas helpers the atlas painters share with the signs here. */
export const signCanvas = { fit, poly, ngon, triUp, triDown, RED, WHITE, BLACK, YELLOW };
