import * as THREE from 'three';
import { getRoute } from '../routes/route';
import { ensureTrack, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { ensureLoop, isRealLoop, realLoopRoute } from '../routes/real/loops';
import { loadRouteTerrain } from '../routes/real/terrain';
import { loadRealObjects } from '../routes/real/objects';
import type { TimeOfDay } from '../world/atmosphere';
import { QUALITY } from '../world/graphics';
import { strangerLook } from '../game/playerKits';
import { mulberry32 } from '../util/math';
import { preloadPropAssets } from '../world/propAssets';
import type { RiderPose } from '../world/riders';
import type { RoadsideRunners } from '../world/roadsideRunners';
import type { CrowdLevel } from '../world/scenery';
import { World } from '../world/world';

/**
 * Dev-only: a fixed camera on a real road, for before/after screenshots.
 *
 *   /preview.html?scene=road&id=<trackId or loop id>&km=<km>&look=<ahead|back|left|right|up-slope|down-slope>
 *     &h=<camera height above the road, m, default 1.7>&off=<m right of the centre line, default 0>
 *     &pitch=<deg, added to the look's own tilt>&t=<morning|noon|golden|overcast, default noon>
 *     &riders=<km,km,…> riders standing on the road at those distances
 *     &back=<m>&aim=<km>&drop=<m> an elevated camera: `back` metres down the road from km, `h` above it, looking at the
 *       road at km `aim`, `drop` metres below it (the Free ride "Real climbs" picture is back=30 h=23 aim=6.1 drop=18 on Giau km 5.55)
 *     &race=<quiet|normal|busy|grand> a race on the first climb: crowd, finish, fans on the move; `preview.lanes` lists where they run
 *     &ride=<m/s> a rider sets off from km, the camera `back` (default 7) metres behind, `off` to the right; `preview.at(km)` moves them
 *     &save=<url> once ready, POST the frame as a JPEG to that url (a small local server writes it to disk)
 *
 * Builds the world the way the ride does (app.ts mountWorld: realClimbRoute → loadRouteTerrain → World),
 * without trainer, session or HUD. Always the High preset at pixel ratio 1 with no traffic, so two shots
 * of the same spot differ only by what the code changed. Sets `window.__viewReady = true` once every
 * terrain chunk the camera wants is built and on screen; `window.__viewInfo` says how long that took.
 * Spots for the screenshot script live in scripts/viewpoints.json.
 */

type Look = 'ahead' | 'back' | 'left' | 'right' | 'up-slope' | 'down-slope';
interface ViewInfo {
  id: string;
  km: number;
  look: Look;
  s: number;
  camera: [number, number, number];
  target: [number, number, number];
  buildMs: number;
  readyMs: number;
  chunks: number;
  timedOut: boolean;
}
type ViewWindow = Window & { __viewReady?: boolean; __viewInfo?: ViewInfo; __viewError?: string; preview?: unknown };
const win = window as ViewWindow;
window.addEventListener('error', (e) => (win.__viewError = String(e.message)));
window.addEventListener('unhandledrejection', (e) => (win.__viewError = String(e.reason)));

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const hud = document.getElementById('hud')!;
if (!params.has('hud')) hud.style.display = 'none';
const t0 = performance.now();

const id = params.get('id') ?? 'vrsic-kranjska-gora';
// A real climb or a real loop (src/routes/real/loops). Both load on demand; without this the route builders throw.
const climb = REAL_CLIMB_MAP.get(id);
if (!climb && !isRealLoop(id)) throw new Error(`No real climb or real loop "${id}"`);
await (climb ? ensureTrack(id) : ensureLoop(id));
const def = climb ? realClimbRoute(climb) : realLoopRoute(id);
if (!def.track) throw new Error(`"${id}" has no real road (src/routes/real/tracks)`);
const route = getRoute(def);
// Like app.ts mountWorld: the Blender trees, rocks and cliffs load with the terrain. Without them the
// shots would show the code-built fallback props, not what a ride shows.
await Promise.all([loadRouteTerrain(route), preloadPropAssets(), loadRealObjects(route)]);

const time = (params.get('t') as TimeOfDay) || 'noon';
const riderKm = (params.get('riders') ?? '').split(',').map(Number).filter((v) => Number.isFinite(v) && v > 0);
const world = new World(route, canvas, null, 'high', time, { riderCapacity: Math.max(1, riderKm.length) });
// Fixed pixel ratio 1 (the High preset caps at 1.5 on a retina screen), so every shot has the same pixels.
world.graphicsRef.setQuality({ ...QUALITY.high, pixelRatio: 1 });
world.setTrafficEnabled(false);
world.resize();
const buildMs = performance.now() - t0;

// Riders on the road for pictures, in the drawn jerseys of a Free ride, mid pedal stroke.
const riderPoses: RiderPose[] = [];
if (riderKm.length) {
  const rng = mulberry32(2026);
  world.setRiderColors(riderKm.map(() => strangerLook(rng)));
  riderKm.forEach((rk, i) => {
    const pose: RiderPose = { x: 0, y: 0, z: 0, tx: 1, tz: 0, grade: 0, crank: 0, wheel: 0, effort: 0.6, visible: true };
    world.poseAt(route.wrap(rk * 1000), i % 2 ? -0.5 : 0.45, pose);
    pose.crank = rng() * Math.PI * 2;
    pose.wheel = rng() * Math.PI * 2;
    pose.effort = 0.6;
    pose.visible = true;
    riderPoses.push(pose);
  });
}

const race = params.get('race') as CrowdLevel | null;
if (race) world.setRaceClimb(route.climbs[0], race);
const ride = Number(params.get('ride') ?? 0);
if (ride && !riderPoses.length) {
  world.setRiderColors([strangerLook(mulberry32(7))]);
  riderPoses.push({ x: 0, y: 0, z: 0, tx: 1, tz: 0, grade: 0, crank: 0, wheel: 0, effort: 0.6, visible: true });
}

let look = (params.get('look') as Look) || 'ahead';
const km = Number(params.get('km') ?? 1);
const h = Number(params.get('h') ?? 1.7);
const lat = Number(params.get('off') ?? 0);
const s = route.wrap(km * 1000);
const back = Number(params.get('back') ?? 0);
const here = route.place(route.wrap(s - back), lat);
const ground = lat === 0 ? here.y : Math.max(here.y, world.field.heightAt(here.x, here.z));
const pos = new THREE.Vector3(here.x, ground + h, here.z);

/** Horizontal unit direction and tilt (radians) for each look. */
function lookDirection(): { dx: number; dz: number; tilt: number } {
  const roadSlope = (a: number, b: number) => (route.sample(route.wrap(b)).y - route.sample(route.wrap(a)).y) / Math.abs(b - a);
  // Right of travel is (-tz, tx): x is east, z is south.
  switch (look) {
    case 'back':
      return { dx: -here.tx, dz: -here.tz, tilt: Math.atan(-roadSlope(s - 40, s)) };
    case 'left':
      return { dx: here.tz, dz: -here.tx, tilt: THREE.MathUtils.degToRad(-3) };
    case 'right':
      return { dx: -here.tz, dz: here.tx, tilt: THREE.MathUtils.degToRad(-3) };
    case 'up-slope':
    case 'down-slope': {
      // Ground gradient over ±30 m from the height field (the same one the terrain mesh uses).
      const f = world.field;
      const gx = (f.heightAt(pos.x + 30, pos.z) - f.heightAt(pos.x - 30, pos.z)) / 60;
      const gz = (f.heightAt(pos.x, pos.z + 30) - f.heightAt(pos.x, pos.z - 30)) / 60;
      const len = Math.hypot(gx, gz) || 1;
      const sign = look === 'up-slope' ? 1 : -1;
      return { dx: (sign * gx) / len, dz: (sign * gz) / len, tilt: sign * Math.atan(len) * 0.5 };
    }
    default:
      return { dx: here.tx, dz: here.tz, tilt: Math.atan(roadSlope(s, s + 40)) };
  }
}
const target = new THREE.Vector3();
function aim(): void {
  if (params.has('aim')) {
    const at = route.place(route.wrap(Number(params.get('aim')) * 1000), 0);
    target.set(at.x, at.y - Number(params.get('drop') ?? 0), at.z);
    world.holdPreview(s);
    world.holdFrame(pos.x, pos.y, pos.z, target.x, target.y, target.z);
    return;
  }
  const dir = lookDirection();
  const tilt = dir.tilt + THREE.MathUtils.degToRad(Number(params.get('pitch') ?? 0));
  target.set(pos.x + dir.dx * 100 * Math.cos(tilt), pos.y + 100 * Math.sin(tilt), pos.z + dir.dz * 100 * Math.cos(tilt));
  // holdPreview parks the verge grass and scenery on this stretch; holdFrame pins the camera.
  world.holdPreview(s);
  world.holdFrame(pos.x, pos.y, pos.z, target.x, target.y, target.z);
}
aim();
// The flyover still camera keeps 14 m above the ground (World.keepAboveGround), which is no use for a
// rider's-eye view. Pin the camera exactly instead; camLook is what shadows and the sky follow.
const cam = world as unknown as { updateCamera: (...a: unknown[]) => void; camLook: THREE.Vector3; camPos: THREE.Vector3 };
let rode = s;
const _right = new THREE.Vector3();
/** The rider on the move, and the camera behind them. */
function follow(dt: number): void {
  rode = route.wrap(rode + ride * dt);
  const pose = riderPoses[0];
  world.poseAt(rode, 0.6, pose);
  pose.crank += ride * dt * 1.9;
  pose.wheel += (ride * dt) / 0.34;
  const a = route.place(route.wrap(rode - (Number(params.get('back')) || 7)), lat);
  pos.set(a.x, a.y + h, a.z);
  const b = route.place(route.wrap(rode + 3), lat * 0.4);
  target.copy(_right.set(b.x, b.y + 1, b.z));
}
cam.updateCamera = () => {
  cam.camPos.copy(pos);
  cam.camLook.copy(target);
  world.camera.position.copy(pos);
  world.camera.lookAt(target);
};

// Ready = terrain workers up, every desired chunk live, nothing in flight, for a run of frames in a row.
const terrain = (world as unknown as { terrain: { ready: boolean; progress: number; inflight: Map<number, unknown>; live: Map<string, unknown> } }).terrain;
const STABLE_FRAMES = 30;
const MIN_MS = 1500;
const TIMEOUT_MS = Number(params.get('timeout') ?? 55_000);
let stable = 0;
let settled = 0;
let readyAt = 0;
win.preview = { world, route, pos, target, at: (k: number) => { rode = route.wrap(k * 1000); }, lanes: (world as unknown as { runners: RoadsideRunners | null }).runners?.lanes };
/**
 * Turn the same camera to another look without rebuilding the world (the screenshot script uses this
 * for the second look of a spot). Terrain streams by camera position, so it is already complete;
 * `__viewReady` comes back after the settle frames.
 */
(win as ViewWindow & { __setLook?: (l: Look) => void }).__setLook = (l: Look) => {
  look = l;
  aim();
  win.__viewReady = false;
  settled = 0;
};

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (ride) follow(dt);
  world.update(dt, ride ? rode : s, lat, riderPoses);
  const elapsed = now - t0;
  const done = terrain.ready && terrain.progress >= 1 && terrain.inflight.size === 0;
  stable = done ? stable + 1 : 0;
  if (!readyAt && ((stable >= STABLE_FRAMES && elapsed > MIN_MS) || elapsed > TIMEOUT_MS)) readyAt = now;
  // A few more frames after the last chunk so shadows have caught up.
  if (readyAt && !win.__viewReady && ++settled > 10) {
    win.__viewInfo = {
      id, km, look, s,
      camera: [pos.x, pos.y, pos.z],
      target: [target.x, target.y, target.z],
      buildMs: Math.round(buildMs),
      readyMs: Math.round(readyAt - t0),
      chunks: terrain.live.size,
      timedOut: stable < STABLE_FRAMES,
    };
    win.__viewReady = true;
    const save = params.get('save');
    // The frame is drawn in this same animation frame, so the canvas still holds it.
    if (save) canvas.toBlob((blob) => { if (blob) void fetch(save, { method: 'POST', body: blob }).then(() => (hud.textContent = 'saved')); }, 'image/jpeg', 0.84);
  }
  if (params.has('hud')) hud.textContent = `${id} km ${km} ${look}  chunks ${terrain.live.size} ${(terrain.progress * 100).toFixed(0)}%${win.__viewReady ? '  ready' : ''}`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
