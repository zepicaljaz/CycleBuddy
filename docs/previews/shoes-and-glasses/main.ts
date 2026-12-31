import * as THREE from 'three';
import { PALETTE } from '../../../src/game/garageView';
import { buildGlasses, GLASSES, type GlassesId } from '../../../src/world/riderGlasses';
import { buildBody } from '../../../src/world/riderBody';
import { buildShoe } from '../../../src/world/riderShoe';
import { meshes, Studio, tint } from './scene';
import './page.css';

// Preview only, not in the game. npx vite, then /docs/previews/shoes-and-glasses/index.html.

type Tab = 'glasses' | 'shoes';
type View = 'close' | 'front' | 'side' | 'rider' | 'alone' | 'all';
const VIEWS: Record<Tab, [View, string][]> = {
  glasses: [['close', 'Close up'], ['front', 'Front'], ['side', 'Side'], ['rider', 'Whole rider'], ['alone', 'On their own'], ['all', 'All five']],
  shoes: [['close', 'Close up'], ['front', 'Front'], ['side', 'Behind'], ['rider', 'Whole rider'], ['alone', 'On its own']],
};
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const studio = new Studio(document.getElementById('c') as HTMLCanvasElement);
const app = document.getElementById('app')!;
let tab: Tab = 'glasses';
let view: View = 'close';
let pair: GlassesId = 'vento';
studio.glasses = pair;

// Pictures for the list, from the same models.
const pairPicture = new Map(GLASSES.map((g) => [g.id, studio.picture(meshes(buildGlasses(g.id, 0)), v(0.42, 0.075, 0.3), v(0.012, -0.002, 0), 14.5, 132, 74)]));
const shoePicture = (model: ReturnType<typeof buildShoe>) => {
  const g = meshes(model);
  tint(g, 'shoes', '#f4f4f4');
  tint(g, 'socks', '#f8f8f8');
  return studio.picture(g, v(0.32, 0.3, 0.55), v(-0.035, 0.062, 0), 17, 132, 74);
};
const shoePictures = { new: shoePicture(buildShoe(0, 1, false)), old: shoePicture(buildBody(0).foot) };

function row(attr: string, on: boolean, picture: string, name: string, text: string): string {
  return `<button type="button" class="row" ${attr} aria-pressed="${on}"><img src="${picture}" alt="" width="132" height="74" /><span><b>${name}</b><small>${text}</small></span></button>`;
}

function draw(): void {
  const list =
    tab === 'glasses'
      ? GLASSES.map((g) => row(`data-pair="${g.id}"`, g.id === pair, pairPicture.get(g.id)!, g.name, g.blurb)).join('')
      : row('data-shoe="new"', !studio.oldShoes, shoePictures.new, 'New shoe', 'Two dials, carbon sole, heel cup, cleat') +
        row('data-shoe="old"', studio.oldShoes, shoePictures.old, 'Shoe today', 'To compare') +
        `<h2>Try a colour</h2><div class="swatches">${PALETTE.map((c) => `<button type="button" data-color="${c}" style="background:${c}" aria-label="Colour ${c}" aria-pressed="${c === studio.shoeColor}"></button>`).join('')}</div>
        <p class="note">The colour is picked in Bike and kit as it is today.</p>`;
  app.innerHTML = `<section class="panel">
      <p class="tag">Preview, not in the game yet</p>
      <nav aria-label="What to look at">${(['glasses', 'shoes'] as const).map((t) => `<button type="button" data-tab="${t}" aria-pressed="${t === tab}">${t === 'glasses' ? 'Glasses' : 'Shoes'}</button>`).join('')}</nav>
      <div class="list">${list}</div>
    </section>
    <div class="views" role="group" aria-label="View">${VIEWS[tab].map(([id, name]) => `<button type="button" data-view="${id}" aria-pressed="${id === view}">${name}</button>`).join('')}
      ${tab === 'shoes' && view !== 'alone' ? `<button type="button" data-pedal aria-pressed="${studio.pedalling}">${studio.pedalling ? 'Stop pedalling' : 'Pedal'}</button>` : ''}</div>
    ${view === 'all' ? GLASSES.map((g) => `<b class="name" data-name="${g.id}">${g.name}</b>`).join('') : ''}
    <p class="hint">Drag to turn, scroll to zoom</p>`;
  const box = app.querySelector('.panel')!.getBoundingClientRect();
  const under = box.width > innerWidth * 0.9;
  studio.cover = under ? { left: 0, bottom: box.height } : { left: box.right, bottom: 0 };
}

/** Camera and the point it looks at for the open view, far enough back for the free part of the window. */
function shot(): { from: THREE.Vector3; to: THREE.Vector3 } {
  const foot = studio.footAt(v(0, 0, 0));
  const at: Record<Tab, Record<View, [THREE.Vector3, THREE.Vector3]>> = {
    glasses: {
      close: [v(0.4, -0.05, 0.33), v(0.335, 1.488, 0.012)],
      front: [v(0.54, -0.17, 0.02), v(0.36, 1.485, 0)],
      side: [v(0.11, 0.02, 0.64), v(0.31, 1.49, 0.03)],
      rider: [v(2.9, 0.75, 2.9), v(0, 0.88, 0)],
      alone: [v(0.33, 0.09, 0.24), v(0, 0.995, 0)],
      all: [v(studio.free > 1.25 ? 0.98 : 0.93, 0.1, 0), v(-0.03, 0.985, 0)],
    },
    shoes: {
      close: [v(0.32, 0.26, 0.62), foot.clone().add(v(-0.03, 0.06, 0))],
      front: [v(0.68, 0.3, 0.2), foot.clone().add(v(-0.02, 0.05, 0))],
      side: [v(-0.6, 0.26, 0.42), foot.clone().add(v(-0.03, 0.06, 0))],
      rider: [v(2.9, 0.75, 2.9), v(0, 0.88, 0)],
      alone: [v(0.34, 0.3, 0.5), v(0, 1, 0)],
      all: [v(0.34, 0.3, 0.5), v(0, 1, 0)],
    },
  };
  const [off, to] = at[tab][view];
  const zoom = (innerHeight / (innerHeight - studio.cover.bottom)) * Math.max(1, (view === 'all' ? 0.95 : 1.05) / studio.free);
  return { from: to.clone().addScaledVector(off, zoom), to };
}

let moving = 0;
/** The right foot in the last frame. */
const foot = v(0, 0, 0);
const start = { from: v(0, 0, 0), to: v(0, 0, 0) };
let goal = { from: v(0, 0, 0), to: v(0, 0, 0) };
const still = matchMedia('(prefers-reduced-motion: reduce)');
function look(jump = false): void {
  studio.alone = view === 'all' ? 'all' : view === 'alone' ? (tab === 'glasses' ? 'glasses' : 'shoe') : null;
  goal = shot();
  studio.footAt(foot);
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
  if (d.tab) {
    tab = d.tab as Tab;
    view = 'close';
    studio.pedalling = false;
    studio.pose.crank = tab === 'shoes' ? -1.35 : 0.35;
  } else if (d.pair) {
    pair = studio.glasses = d.pair as GlassesId;
    if (view === 'all') view = 'close';
  }
  else if (d.shoe) {
    studio.oldShoes = d.shoe === 'old';
    if (studio.oldShoes && view === 'alone') view = 'close';
  } else if (d.color) {
    studio.shoeColor = d.color;
    studio.dress();
  } else if (d.view) {
    view = d.view as View;
    if (view === 'alone') studio.oldShoes = false;
    if (tab === 'shoes') {
      studio.pedalling = false;
      studio.pose.crank = -1.35;
    }
  } else if ('pedal' in d) studio.pedalling = !studio.pedalling;
  const key = Object.entries(d).map(([k, x]) => `[data-${k}${x ? `="${x}"` : ''}]`).join('');
  draw();
  app.querySelector<HTMLElement>(key)?.focus({ preventScroll: true });
  if (d.tab || d.view || (wasAlone && (d.shoe || d.pair) && !['alone', 'all'].includes(view))) {
    studio.frame(0);
    look(Boolean(d.tab) || wasAlone);
  }
});
studio.controls.addEventListener('start', () => (moving = 1));
addEventListener('resize', () => {
  studio.graphics.resize();
  draw();
  look(true);
});

studio.dress();
studio.graphics.resize();
draw();
studio.frame(0);
look(true);
const step = v(0, 0, 0);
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
  // Close to the pedalling shoe the camera goes round with it.
  step.copy(foot);
  studio.footAt(foot);
  if (studio.pedalling && view !== 'rider' && !studio.alone) {
    step.subVectors(foot, step);
    for (const p of [studio.camera.position, studio.controls.target, start.from, start.to, goal.from, goal.to]) p.add(step);
  }
  for (const el of app.querySelectorAll<HTMLElement>('.name')) {
    const p = studio.label(el.dataset.name as GlassesId);
    el.style.transform = `translate(-50%, 0) translate(${p.x}px, ${p.y}px)`;
  }
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
