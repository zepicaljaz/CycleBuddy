import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { teamById, teamKit } from '../career/teams';
import type { Atmosphere } from '../world/atmosphere';
import { uploadKits } from '../world/kitTextures';
import { DEFAULT_COLORS, RiderRenderer, type RiderPose } from '../world/riders';

/*
 * /preview.html?scene=stand: the seated ride and the ride out of the saddle side by side, same bike,
 * same cadence, same moment of the pedal stroke. `&view=side|front|behind|chase`, `&speed=slow|stop`,
 * `&team=<id>` a team's kit, `&crank=<rad>` holds the pedals, `&stand=<0..1>` holds the new rider part
 * of the way up, `&lod=1|2` the far models, `&both` gets the left rider up too, half a turn behind:
 * the riders out of the saddle share one bone texture, so look at more than one.
 */

interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  renderer: THREE.WebGLRenderer;
  atmosphere: Atmosphere;
  params: URLSearchParams;
  hud: HTMLElement;
}

/** The riders' lane. */
const LANE = 1.8;
/** 78 turns a minute. */
const CADENCE = (78 / 60) * Math.PI * 2;
/** Metres a second at that cadence, uphill. */
const SPEED = 5.2;
const DASH = 6;
/** Seconds to get up or sit down. */
const RISE = 0.6;

type View = 'side' | 'front' | 'behind' | 'chase';
/** Where each view puts the two riders and the camera. */
const VIEWS: Record<View, { name: string; seated: [number, number]; standing: [number, number]; eye: [number, number, number]; at: [number, number, number] }> = {
  side: { name: 'Side', seated: [-1.05, 0], standing: [1.05, 0], eye: [0, 1.15, 5.4], at: [0, 0.8, 0] },
  front: { name: 'Front', seated: [0, 0.75], standing: [0, -0.75], eye: [5.2, 1.35, 0], at: [0, 0.82, 0] },
  behind: { name: 'Behind', seated: [0, -0.75], standing: [0, 0.75], eye: [-5.2, 1.5, 0], at: [0, 0.82, 0] },
  chase: { name: 'Race camera', seated: [1.5, -0.7], standing: [1.5, 0.7], eye: [-6.5, 2.7, 0], at: [6, 0.9, 0] },
};

const SPEEDS = { normal: { name: 'Normal speed', k: 1 }, slow: { name: 'Slow', k: 0.25 }, stop: { name: 'Stop', k: 0 } };
type Speed = keyof typeof SPEEDS;

const CSS = `
#stand { position: fixed; inset: 0; pointer-events: none; color: #fff; font-family: Poppins, sans-serif; text-shadow: 0 1px 10px rgba(0,0,0,.55); }
#stand .name { position: absolute; left: 0; top: 0; font-weight: 800; font-size: clamp(17px, 2.4vw, 32px); white-space: nowrap; }
#stand .bar { position: absolute; left: 0; right: 0; bottom: 0; padding: 14px clamp(16px, 3vw, 40px) 18px; display: flex; flex-wrap: wrap; gap: 10px clamp(24px, 5vw, 72px); background: rgba(14,20,18,.72); text-shadow: none; pointer-events: auto; }
#stand .set { display: flex; gap: 6px 22px; flex-wrap: wrap; }
#stand button { all: unset; cursor: pointer; font-weight: 600; font-size: 17px; line-height: 1.9; opacity: .72; border-bottom: 3px solid transparent; }
#stand button:hover { opacity: 1; }
#stand button[aria-pressed=true] { opacity: 1; border-color: #ff7f2a; }
#stand button:focus-visible { outline: 2px solid #ff7f2a; outline-offset: 4px; }
`;

export function standScene({ scene, camera, controls, renderer, atmosphere, params, hud }: Stage): (dt: number) => void {
  hud.hidden = true;
  // Only two riders to light: a small, sharp shadow map that meets the tyres.
  atmosphere.sun.shadow.mapSize.set(2048, 2048);
  atmosphere.setShadowExtent(7);
  const riders = new RiderRenderer(2);
  const team = teamById(params.get('team') ?? 'hive');
  const colors = team ? teamKit(team) : DEFAULT_COLORS;
  riders.setColors([colors, colors]);
  scene.add(riders.group);
  const poses: RiderPose[] = [0, 1].map(() => ({ x: 0, y: 0.005, z: 0, tx: 1, tz: 0, grade: 0, crank: 0.4, wheel: 0, effort: 0, stand: 0, visible: true }));

  // Lane marks sliding past, so the riders read as moving.
  const marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.6, 0.12).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe9e9e4, roughness: 0.9 }), 40);
  marks.frustumCulled = false;
  marks.receiveShadow = true;
  for (let i = 0; i < 40; i++) marks.setMatrixAt(i, new THREE.Matrix4().makeTranslation((i - 20) * DASH, 0.012, 0));
  scene.add(marks);

  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const ui = document.createElement('div');
  ui.id = 'stand';
  const both = params.has('both');
  const names = [both ? 'Out of the saddle' : 'Seated (now)', 'Out of the saddle (new)'].map((text) => {
    const el = document.createElement('div');
    el.className = 'name';
    el.textContent = text;
    ui.append(el);
    return el;
  });
  const bar = document.createElement('div');
  bar.className = 'bar';
  ui.append(bar);
  document.body.append(ui);

  /** A row of choices, one of them on. */
  function choices<T extends string>(list: Record<T, { name: string }>, first: T, pick: (id: T) => void): void {
    const set = document.createElement('div');
    set.className = 'set';
    const buttons = (Object.keys(list) as T[]).map((id) => {
      const b = document.createElement('button');
      b.textContent = list[id].name;
      b.onclick = () => choose(id);
      set.append(b);
      return { id, b };
    });
    const choose = (id: T) => {
      for (const o of buttons) o.b.setAttribute('aria-pressed', String(o.id === id));
      pick(id);
    };
    bar.append(set);
    choose(first);
  }

  let view: View = 'side';
  const place = () => {
    const v = VIEWS[view];
    [v.seated, v.standing].forEach(([x, z], i) => {
      poses[i].x = x;
      poses[i].z = LANE + z;
    });
    // Narrow windows step back until both riders fit.
    const back = Math.max(1, (view === 'side' ? 1.25 : 0.95) / camera.aspect);
    const at = new THREE.Vector3(v.at[0], v.at[1], LANE + v.at[2]);
    camera.position.set(v.eye[0], v.eye[1], LANE + v.eye[2]).sub(at).multiplyScalar(back).add(at);
    controls.target.copy(at);
    controls.update();
  };
  let k = 1;
  let up = true;
  let stand = 1;
  const wanted = params.get('view') as View;
  choices(VIEWS, wanted in VIEWS ? wanted : 'side', (id) => {
    view = id;
    place();
  });
  const speed = params.get('speed') as Speed;
  choices(SPEEDS, speed in SPEEDS ? speed : 'normal', (id) => (k = SPEEDS[id].k));
  choices<'up' | 'down'>({ up: { name: 'Out of the saddle' }, down: { name: 'Sit down' } }, 'up', (id) => (up = id === 'up'));
  window.addEventListener('resize', () => requestAnimationFrame(place));
  requestAnimationFrame(place);

  const held = params.has('crank') ? Number(params.get('crank')) : NaN;
  const heldStand = params.has('stand') ? Number(params.get('stand')) : NaN;
  const lod = params.get('lod');
  const far = lod === '1' ? new THREE.Vector3(50, 0, 0) : lod === '2' ? new THREE.Vector3(1e5, 0, 0) : undefined;
  const spot = new THREE.Vector3();
  const at: [number, number][] = [[0, 0], [0, 0]];
  let run = 0;
  return (dt) => {
    const step = dt * k;
    run += step * SPEED;
    marks.position.x = -(run % DASH);
    const move = (k || 1) * (dt / RISE);
    stand = Math.max(0, Math.min(1, stand + (up ? move : -move)));
    poses[1].stand = isNaN(heldStand) ? stand : heldStand;
    if (both) poses[0].stand = poses[1].stand;
    for (const p of poses) {
      p.crank = isNaN(held) ? p.crank + step * CADENCE : held;
      p.wheel += (step * SPEED) / 0.34;
    }
    if (both) poses[0].crank = poses[1].crank + Math.PI;
    uploadKits(renderer);
    riders.update(poses, far ?? camera.position);
    // Names over the riders' helmets, pushed apart where they would meet.
    camera.updateMatrixWorld();
    poses.forEach((p, i) => {
      spot.set(p.x, p.y + 1.9, p.z).project(camera);
      names[i].style.visibility = Math.abs(spot.z) < 1 ? 'visible' : 'hidden';
      at[i] = [((spot.x + 1) / 2) * innerWidth, ((1 - spot.y) / 2) * innerHeight];
    });
    const between = at[1][0] - at[0][0];
    const close = Math.max(0, (names[0].offsetWidth + names[1].offsetWidth) / 2 + 28 - Math.abs(between)) / 2;
    const apart = between < 0 ? -close : close;
    names.forEach((el, i) => (el.style.transform = `translate(${at[i][0] + (i ? apart : -apart)}px, ${at[i][1]}px) translate(-50%, -100%)`));
  };
}
