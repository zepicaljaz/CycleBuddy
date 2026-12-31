import * as THREE from 'three';
import { meshes, modelPicture, tint, type Shot } from '../../../src/dev/modelPicture';
import { PALETTE } from '../../../src/game/garageView';
import { merge } from '../../../src/world/geometry';
import { buildHead } from '../../../src/world/riderHead';
import { buildHelmet, HELMETS, type HelmetId } from '../../../src/world/riderHelmet';
import { Studio } from './scene';
import './page.css';

// Preview only, not in the game. npx vite, then /docs/previews/helmets/index.html.

type View = 'close' | 'front' | 'side' | 'back' | 'above' | 'rider' | 'alone' | 'all';
const VIEWS: [View, string][] = [['close', 'Close up'], ['front', 'Front'], ['side', 'Side'], ['back', 'Back'], ['above', 'From above'], ['rider', 'Whole rider'], ['alone', 'On its own'], ['all', 'All five']];
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const studio = new Studio(document.getElementById('c') as HTMLCanvasElement);
const app = document.getElementById('app')!;
let view: View = 'close';

// Pictures for the list, from the same models.
const SHOT: Shot = { from: v(0.72, 0.34, 0.52), to: v(-0.016, 0.034, 0), fov: 21.5, w: 150, h: 100 };
const picture = (g: THREE.Object3D): string => {
  tint(g, 'helmet', '#f3f2f0');
  return modelPicture(studio.graphics.renderer, studio.scene, g, SHOT).toDataURL();
};
const pictures = new Map(HELMETS.map((h) => [h.id, picture(meshes(buildHelmet(h.id, 0)))]));
const head = buildHead(0);
const today = picture(meshes([{ geom: head.shell, mat: 'satin', tint: 'helmet' }, { geom: merge([head.liner, head.straps]), mat: 'matte' }]));

const row = (id: string, src: string, name: string, text: string): string =>
  `<button type="button" class="row" data-helmet="${id}" aria-pressed="${id === (studio.helmet ?? 'today')}"><img src="${src}" alt="" width="150" height="100" /><span><b>${name}</b><small>${text}</small></span></button>`;

function draw(): void {
  const top = app.querySelector('.list')?.scrollTop ?? 0;
  app.innerHTML = `<section class="panel">
      <p class="tag">Preview, not in the game yet</p>
      <h1>Helmets</h1>
      <div class="list">${HELMETS.map((h) => row(h.id, pictures.get(h.id)!, h.name, h.blurb)).join('')}${row('today', today, 'Helmet today', 'To compare')}
        <h2>Try a colour</h2><div class="swatches">${PALETTE.map((c) => `<button type="button" data-color="${c}" style="background:${c}" aria-label="Colour ${c}" aria-pressed="${c === studio.color}"></button>`).join('')}</div>
        <p class="note">The colour is picked in Bike and kit as it is today.</p></div>
    </section>
    <div class="views" role="group" aria-label="View">${VIEWS.map(([id, name]) => `<button type="button" data-view="${id}" aria-pressed="${id === view}">${name}</button>`).join('')}</div>
    ${view === 'all' ? HELMETS.map((h) => `<b class="name" data-name="${h.id}">${h.name}</b>`).join('') : ''}
    <p class="hint">Drag to turn, scroll to zoom</p>`;
  app.querySelector('.list')!.scrollTop = top;
  const box = app.querySelector('.panel')!.getBoundingClientRect();
  studio.cover = box.width > innerWidth * 0.9 ? { left: 0, bottom: box.height } : { left: box.right, bottom: 0 };
}

/** Camera and the point it looks at for the open view, far enough back for the free part of the window. */
function shot(): { from: THREE.Vector3; to: THREE.Vector3 } {
  const at: Record<View, [THREE.Vector3, THREE.Vector3]> = {
    close: [v(0.66, 0.24, 0.54), studio.middle],
    front: [v(0.92, 0.05, 0.02), studio.middle],
    side: [v(0.02, 0.06, 0.92), studio.middle],
    back: [v(-0.8, 0.26, 0.36), studio.middle],
    above: [v(0.18, 0.93, 0.02), studio.middle],
    rider: [v(2.9, 0.75, 2.9), v(0, 0.88, 0)],
    alone: [v(0.84, 0.3, 0), v(0, 1, 0)],
    all: [v(studio.free > 1.25 ? 2.0 : 2.05, 0.5, 0), v(0, studio.cover.bottom ? 0.955 : 0.985, 0)],
  };
  const [off, to] = at[view];
  const zoom = (innerHeight / (innerHeight - studio.cover.bottom)) * Math.max(1, (view === 'all' ? 0.95 : 0.9) / studio.free);
  return { from: to.clone().addScaledVector(off, zoom), to };
}

let moving = 0;
const start = { from: v(0, 0, 0), to: v(0, 0, 0) };
let goal = { from: v(0, 0, 0), to: v(0, 0, 0) };
const still = matchMedia('(prefers-reduced-motion: reduce)');
function look(jump = false): void {
  studio.alone = view === 'all' ? 'all' : view === 'alone' ? 'one' : null;
  goal = shot();
  start.from.copy(studio.camera.position);
  start.to.copy(studio.controls.target);
  moving = jump || still.matches || studio.alone ? 1 : 0.0001;
  if (moving === 1) {
    studio.camera.position.copy(goal.from);
    studio.controls.target.copy(goal.to);
  }
}

app.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  const wasAlone = studio.alone !== null;
  const d = b.dataset;
  const before = view;
  if (d.helmet) {
    studio.helmet = d.helmet === 'today' ? null : (d.helmet as HelmetId);
    if (view === 'all' || (view === 'alone' && !studio.helmet)) view = 'close';
  } else if (d.color) {
    studio.color = d.color;
    studio.dress();
  } else if (d.view) {
    view = d.view as View;
    if (view === 'alone') studio.helmet ??= HELMETS[0].id;
  }
  const key = Object.entries(d).map(([k, x]) => `[data-${k}="${x}"]`).join('');
  draw();
  app.querySelector<HTMLElement>(key)?.focus({ preventScroll: true });
  if (d.view || view !== before) look(wasAlone);
});
studio.controls.addEventListener('start', () => (moving = 1));
addEventListener('resize', () => {
  studio.graphics.resize();
  draw();
  look(true);
});

studio.graphics.resize();
draw();
look(true);
let last = performance.now();
const frame = (t: number) => {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  if (moving > 0 && moving < 1) {
    moving = Math.min(1, moving + dt / 0.6);
    const k = moving * moving * (3 - 2 * moving);
    studio.camera.position.lerpVectors(start.from, goal.from, k);
    studio.controls.target.lerpVectors(start.to, goal.to, k);
  }
  studio.frame(dt);
  for (const el of app.querySelectorAll<HTMLElement>('.name')) {
    const p = studio.label(el.dataset.name as HelmetId);
    el.style.transform = `translate(-50%, 0) translate(${p.x}px, ${p.y}px)`;
  }
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
