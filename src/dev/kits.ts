import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { WORLD_KITS } from '../career/kitArt';
import { wearLead } from '../career/jerseys';
import { CHAMPION_KITS } from '../career/kitArtChampions';
import { LEADER_KITS } from '../career/kitArtLeaders';
import { MORE_KITS } from '../career/kitArtMore';
import { facetNormals, KitPens } from '../career/kitPen';
import { teamById, teamKit } from '../career/teams';
import { NATURE_KITS } from '../game/playerKitArt';
import { CLUB_KITS } from '../game/playerKitArtClub';
import { CRAFT_KITS } from '../game/playerKitArtCraft';
import { PATTERN_KITS } from '../game/playerKitArtMore';
import { STARTER_KITS } from '../game/playerKitArtStarter';
import { PLAYER_KITS, wearPlayerKit } from '../game/playerKits';
import { KIT_SIZE } from '../world/kitTextures';
import { DEFAULT_COLORS, type RiderColors } from '../world/riders';
import { garment, hanger } from './kitGarment';
import { KitRider } from './kitRider';

// Dev-only page: the drawn kits on a hanger and on the game's rider.
// /kits.html the 22 World Tour teams, /kits.html?own the player's own, /kits.html?leaders the leaders' jerseys,
// /kits.html?champions the world and European champion's.

interface Shown {
  id: string;
  name: string;
  /** Under the name: the jersey it was modelled on, or who sponsors it. */
  after: string;
  colors: RiderColors;
  draw(k: KitPens): void;
}
/** The page packed into one file has no address to ask, so it brings its own. */
const page = new URLSearchParams((window as unknown as { KIT_PAGE?: string }).KIT_PAGE ?? location.search);
const own = page.has('own');
const leaders = page.has('leaders');
const champions = page.has('champions');
const OWN_ART = [...STARTER_KITS, ...NATURE_KITS, ...PATTERN_KITS, ...CRAFT_KITS, ...CLUB_KITS];
const KITS: Shown[] = champions
  ? CHAMPION_KITS.map((k) => ({ id: k.id, name: k.name, after: k.worn, colors: wearLead(DEFAULT_COLORS, k.id), draw: k.draw }))
  : leaders
  ? LEADER_KITS.map((k) => ({ id: k.id, name: k.name, after: k.worn, colors: wearLead(DEFAULT_COLORS, k.id), draw: k.draw }))
  : own
  ? PLAYER_KITS.map((k) => ({ id: k.id, name: k.name, after: k.sponsors, colors: wearPlayerKit(DEFAULT_COLORS, k.id), draw: OWN_ART.find((a) => a.id === k.id)!.draw }))
  : [...MORE_KITS, ...WORLD_KITS].map((k) => ({ id: k.team, name: teamById(k.team)!.name, after: k.modelledOn, colors: teamKit(teamById(k.team)!), draw: k.draw }));

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** Crops of the reference picture, put in when the page is packed into one file. Never in the repo. */
const refs = (window as unknown as { KIT_REFS?: string[] }).KIT_REFS ?? [];

const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
gl.setClearColor(0, 0);
const env = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;

function stage(): { scene: THREE.Scene; camera: THREE.PerspectiveCamera } {
  const scene = new THREE.Scene();
  scene.environment = env;
  scene.environmentIntensity = 0.36;
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(-0.7, 0.9, 1.5);
  const rim = new THREE.DirectionalLight(0xdfe8ff, 0.9);
  rim.position.set(1.4, 0.5, -0.8);
  scene.add(key, rim, new THREE.HemisphereLight(0xffffff, 0x777777, 0.6));
  return { scene, camera: new THREE.PerspectiveCamera(20, 1, 0.1, 2000) };
}

const normalCanvas = document.createElement('canvas');
facetNormals(normalCanvas);
const normalMap = new THREE.CanvasTexture(normalCanvas);
normalMap.anisotropy = 4;
normalMap.flipY = false;

const materials = new Map<string, THREE.Material>();
function cloth(kit: Shown): THREE.Material {
  let m = materials.get(kit.id);
  if (!m) {
    const canvas = document.createElement('canvas');
    kit.draw(new KitPens(canvas));
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    map.flipY = false;
    m = new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.78, normalScale: new THREE.Vector2(1, -1) });
    materials.set(kit.id, m);
  }
  return m;
}

// Hanger view.
const hang = stage();
const turntable = new THREE.Group();
const shell = garment();
const outside = new THREE.Mesh(shell);
const inside = new THREE.Mesh(shell, new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.95, side: THREE.BackSide }));
turntable.add(outside, inside, hanger());
hang.scene.add(turntable);

// Rider view, built the first time a kit is opened.
let road: ({ rider: KitRider } & ReturnType<typeof stage>) | null = null;
function roadView(kit: Shown) {
  if (!road) {
    const s = stage();
    const rider = new KitRider(cloth(kit));
    s.scene.add(rider.group);
    road = { ...s, rider };
  }
  road.rider.dress(kit.colors);
  road.rider.material = cloth(kit);
  return road;
}

interface View {
  canvas: HTMLCanvasElement;
  yaw: number;
  pitch: number;
  goal: number;
  dirty: boolean;
  draw(): void;
}

function present(v: View, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
  const ratio = Math.min(2, devicePixelRatio);
  const w = Math.max(2, Math.round(v.canvas.clientWidth * ratio));
  const h = Math.max(2, Math.round(v.canvas.clientHeight * ratio));
  if (v.canvas.width !== w) v.canvas.width = w;
  if (v.canvas.height !== h) v.canvas.height = h;
  const size = gl.getSize(new THREE.Vector2());
  if (size.x !== w || size.y !== h) gl.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  gl.render(scene, camera);
  const c = v.canvas.getContext('2d')!;
  c.clearRect(0, 0, w, h);
  c.drawImage(gl.domElement, 0, 0);
}

function hangView(canvas: HTMLCanvasElement, kit: () => Shown): View {
  const v: View = {
    canvas, yaw: 0, pitch: 0, goal: 0, dirty: true,
    draw() {
      outside.material = cloth(kit());
      turntable.rotation.y = v.yaw;
      const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
      const dist = Math.max(121 / 2, 90 / 2 / aspect) / Math.tan(THREE.MathUtils.degToRad(10));
      hang.camera.position.set(0, 16 + Math.sin(v.pitch) * dist, Math.cos(v.pitch) * dist);
      hang.camera.lookAt(0, 16, 0);
      present(v, hang.scene, hang.camera);
    },
  };
  return v;
}

function bikeView(canvas: HTMLCanvasElement, kit: () => Shown): View {
  const v: View = {
    canvas, yaw: 2.45, pitch: 0.22, goal: 2.45, dirty: true,
    draw() {
      const r = roadView(kit());
      const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
      const dist = Math.max(1.72 / 2, 1.62 / 2 / aspect) / Math.tan(THREE.MathUtils.degToRad(10));
      const p = Math.max(-0.1, v.pitch);
      // At yaw 0 the camera looks at the rider head on; drag turns the rider like the hanger.
      r.camera.position.set(0.04 + Math.cos(v.yaw) * Math.cos(p) * dist, 0.86 + Math.sin(p) * dist, Math.sin(v.yaw) * Math.cos(p) * dist);
      r.camera.lookAt(0.04, 0.86, 0);
      present(v, r.scene, r.camera);
    },
  };
  return v;
}

const views: View[] = [];
function dragging(v: View, tap?: () => void): void {
  let from: { x: number; y: number; yaw: number; pitch: number; moved: boolean } | null = null;
  v.canvas.addEventListener('pointerdown', (e) => {
    from = { x: e.clientX, y: e.clientY, yaw: v.yaw, pitch: v.pitch, moved: false };
    v.canvas.setPointerCapture(e.pointerId);
  });
  v.canvas.addEventListener('pointermove', (e) => {
    if (!from) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    if (Math.hypot(dx, dy) > 5) from.moved = true;
    if (!from.moved) return;
    v.yaw = v.goal = from.yaw + (dx / v.canvas.clientWidth) * 4;
    v.pitch = Math.max(-0.5, Math.min(1.1, from.pitch + (dy / v.canvas.clientHeight) * 2));
    wake(v);
  });
  const end = (e: PointerEvent) => {
    if (from && !from.moved && e.type === 'pointerup') tap?.();
    from = null;
  };
  v.canvas.addEventListener('pointerup', end);
  v.canvas.addEventListener('pointercancel', end);
}

// Nothing is drawn unless something moved, so the page costs nothing while you look at it.
let running = false;
function wake(v?: View): void {
  if (v) v.dirty = true;
  if (running) return;
  running = true;
  requestAnimationFrame(tick);
}
function tick(): void {
  let more = false;
  for (const v of views) {
    if (Math.abs(v.goal - v.yaw) > 0.002) {
      v.yaw += (v.goal - v.yaw) * 0.2;
      v.dirty = more = true;
    }
    if (v.dirty && v.canvas.offsetParent) {
      v.dirty = false;
      v.draw();
    }
  }
  running = more;
  if (more) requestAnimationFrame(tick);
}

if (own || leaders || champions) document.title = document.querySelector('h1')!.textContent = own ? 'Your jerseys' : leaders ? "Leaders' jerseys" : "Champions' jerseys";
const wall = $('wall');
// All side by side, whole on one screen.
if (champions) wall.style.cssText = `grid-template-columns: repeat(${KITS.length}, minmax(0, 1fr)); max-width: calc((100vh - 210px) * ${0.78 * KITS.length}); margin: 0 auto`;
KITS.forEach((kit, i) => {
  const el = document.createElement('button');
  el.className = 'kit';
  el.setAttribute('aria-label', `${kit.name}, open large`);
  const canvas = document.createElement('canvas');
  const name = document.createElement('b');
  name.textContent = kit.name;
  const after = document.createElement('span');
  after.textContent = kit.after;
  el.append(canvas, name, after);
  wall.append(el);
  const v = hangView(canvas, () => kit);
  views.push(v);
  dragging(v, () => open(i));
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') e.preventDefault(), open(i);
  });
});

const turns = [...document.querySelectorAll<HTMLButtonElement>('#views button')];
for (const b of turns) {
  b.addEventListener('click', () => {
    for (const o of turns) o.setAttribute('aria-pressed', String(o === b));
    for (const v of views.slice(0, KITS.length)) (v.goal = Number(b.dataset.turn)), (v.pitch = 0), (v.dirty = true);
    wake();
  });
}

let shown = 0;
const dialog = $<HTMLDialogElement>('dialog');
const big = hangView($<HTMLCanvasElement>('kitBig'), () => KITS[shown]);
const bike = bikeView($<HTMLCanvasElement>('bikeBig'), () => KITS[shown]);
views.push(big, bike);
dragging(big);
dragging(bike);
function open(i: number): void {
  shown = (i + KITS.length) % KITS.length;
  const kit = KITS[shown];
  $('name').textContent = kit.name;
  $('after').textContent = own || leaders || champions ? kit.after : `Modelled on ${kit.after}`;
  const ref = $<HTMLImageElement>('ref');
  const crop = refs[shown];
  ref.hidden = !crop;
  if (crop) ref.src = crop;
  if (!dialog.open) dialog.showModal();
  document.documentElement.style.overflow = 'hidden';
  big.dirty = bike.dirty = true;
  wake();
}
$('prev').addEventListener('click', () => open(shown - 1));
$('next').addEventListener('click', () => open(shown + 1));
$('close').addEventListener('click', () => dialog.close());
dialog.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') open(shown - 1);
  if (e.key === 'ArrowRight') open(shown + 1);
});
dialog.addEventListener('close', () => (document.documentElement.style.overflow = ''));

// Baking (scripts/kits/bake.mjs opens this page and listens): the images the game uses.
async function bake(): Promise<void> {
  const send = async (name: string, canvas: HTMLCanvasElement, quality: number) => {
    const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/webp', quality));
    await fetch(`/kits-bake?name=${name}`, { method: 'POST', body: blob });
  };
  const smaller = (from: HTMLCanvasElement, w: number, h: number) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(from, 0, 0, w, h);
    return c;
  };
  // The team kits, the leaders' and champions' jerseys and the player's own go to their own folders; the light they share goes with the teams'.
  const dir = own ? 'own/' : leaders || champions ? 'lead/' : '';
  // Quality 1 is lossless: blocks in the normals would show as dents in the cloth.
  if (!dir) await send('facets', smaller(normalCanvas, KIT_SIZE.w, KIT_SIZE.h), 1);
  const figure = document.createElement('canvas');
  figure.style.cssText = 'position:fixed;left:0;top:0;width:216px;height:288px';
  document.body.append(figure);
  for (const kit of KITS) {
    const canvas = document.createElement('canvas');
    kit.draw(new KitPens(canvas));
    await send(dir + kit.id, smaller(canvas, KIT_SIZE.w, KIT_SIZE.h), 0.94);
    // No screen shows a picture of a leader's or champion's jersey.
    if (leaders || champions) continue;
    turntable.children[2].visible = false;
    outside.material = cloth(kit);
    turntable.rotation.y = 0;
    // Just the cloth, hem to collar, filling the picture.
    const far = 53.5 / Math.tan(THREE.MathUtils.degToRad(10));
    hang.camera.position.set(0, 10.5, far);
    hang.camera.lookAt(0, 10.5, 0);
    present({ canvas: figure } as View, hang.scene, hang.camera);
    turntable.children[2].visible = true;
    await send(`${dir}figures/${kit.id}`, figure, 0.92);
  }
  figure.remove();
  document.title = 'Baked';
  await fetch('/kits-bake?name=done', { method: 'POST' });
}
if (new URLSearchParams(location.search).has('bake')) void bake();

addEventListener('resize', () => {
  for (const v of views) v.dirty = true;
  wake();
});
wake();
