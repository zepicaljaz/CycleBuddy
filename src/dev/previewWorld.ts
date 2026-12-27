import * as THREE from 'three';
import { getRouteDef } from '../routes/definitions';
import { getRoute } from '../routes/route';
import { ensureTrack, realClimbRoute } from '../routes/real/build';
import { ensureLoop, isRealLoop, realLoopRoute } from '../routes/real/loops';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { loadRouteTerrain } from '../routes/real/terrain';
import { loadRealObjects } from '../routes/real/objects';
import type { TimeOfDay } from '../world/atmosphere';
import { BRAND_IDS } from '../world/bikes';
import type { GraphicsQuality } from '../world/graphics';
import { preloadPropAssets } from '../world/propAssets';
import { DEFAULT_COLORS, type RiderPose } from '../world/riders';
import { planTowns } from '../world/scenery';
import { World, type CameraMode } from '../world/world';
import { DRAWN_KITS, TEAMS, teamKit } from '../career/teams';

// Dev-only: a real world with a small group riding through it. /preview.html?scene=world&route=lake&s=800

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const hud = document.getElementById('hud')!;
const requested = params.get('route') ?? 'lake';
const climb = REAL_CLIMB_MAP.get(requested);
if (climb) await ensureTrack(climb.id); // real-road tracks load on demand
if (isRealLoop(requested)) await ensureLoop(requested); // and the landscape loops
const route = getRoute(climb ? realClimbRoute(climb) : isRealLoop(requested) ? realLoopRoute(requested) : getRouteDef(requested));
// The Blender trees, rocks and landmarks, as in a ride (without them the world shows the code-built fallbacks).
await Promise.all([loadRouteTerrain(route), preloadPropAssets(), loadRealObjects(route)]);
const names = params.get('names') === 'race' ? { dir: 1 as const } : undefined;
const world = new World(route, canvas, null, (params.get('q') as GraphicsQuality) || 'ultra', (params.get('time') as TimeOfDay) || 'noon', { roadWriting: names });
world.cameraMode = (params.get('cam') as CameraMode) || 'chase';
// `&adaptive`: dynamic resolution and the auto quality step-down, as in a ride (shown in `?perf`).
world.graphicsRef.adaptive = params.has('adaptive');
const count = Number(params.get('riders') ?? 6);
const jerseys = ['#e94e1b', '#1f5fbf', '#2fa84f', '#ffcd1f', '#ffffff', '#c8102e', '#7b3fbf', '#18191c'];
const teams = TEAMS.filter((t) => DRAWN_KITS.has(t.id));
world.setRiderColors(
  // `&kits`: the drawn World Tour kits, as in a career race.
  Array.from({ length: count }, (_, i) => params.has('kits') ? teamKit(teams[i % teams.length]) : ({ ...DEFAULT_COLORS, jersey: jerseys[i % jerseys.length], helmet: jerseys[(i + 3) % jerseys.length], bike: BRAND_IDS[i % BRAND_IDS.length] })),
);
let s = Number(params.get('s') ?? 400);
let speed = Number(params.get('v') ?? 9);
const poses: RiderPose[] = Array.from({ length: count }, () => ({ x: 0, y: 0, z: 0, tx: 1, tz: 0, grade: 0, crank: 0, wheel: 0, effort: 0.5, visible: true }));
const slot = (i: number) => ({ back: Math.floor(i / 2) * 2.1, lat: i % 2 ? 1.25 : 0.65 });

let free: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
const internals = world as unknown as { updateCamera: (...a: unknown[]) => void };
const followCamera = internals.updateCamera.bind(world);
internals.updateCamera = (...a: unknown[]) => {
  if (!free) return followCamera(...a);
  world.camera.position.copy(free.pos);
  world.camera.lookAt(free.look);
};

let paused = params.has('still');
const api = {
  world,
  route,
  towns: planTowns(route),
  goto(at: number) {
    s = route.wrap(at);
    world.snapCamera();
  },
  climb(i = 0) {
    api.goto(route.climbs[i]?.start ?? 0);
  },
  cam(mode: CameraMode) {
    free = null;
    world.cameraMode = mode;
    world.snapCamera();
  },
  /** Free camera at an offset from the road point `at`: right, up, back, looking `ahead` down the road. */
  look(at: number, right = 12, up = 6, back = 20, ahead = 30) {
    const p = route.sample(route.wrap(at - back));
    const q = route.sample(route.wrap(at + ahead));
    free = { pos: new THREE.Vector3(p.x - p.tz * right, p.y + up, p.z + p.tx * right), look: new THREE.Vector3(q.x, q.y + 1, q.z) };
    s = route.wrap(at);
  },
  free(x: number, y: number, z: number, lx: number, ly: number, lz: number) {
    free = { pos: new THREE.Vector3(x, y, z), look: new THREE.Vector3(lx, ly, lz) };
  },
  speed(v: number) {
    speed = v;
  },
  pause(p = true) {
    paused = p;
  },
  /**
   * Uncapped cost of one frame in ms: draws the current view `n` times back to back and waits for
   * the GPU to finish (a 1-pixel read), so the display's refresh rate does not hide anything. Run
   * it twice; the first run can include shader compiles. `preview.bench()` in the console.
   */
  bench(n = 30): number {
    const g = world.graphicsRef;
    const px = new Uint8Array(4);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const t0 = performance.now();
    for (let i = 0; i < n; i++) g.render(0);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return Math.round(((performance.now() - t0) / n) * 100) / 100;
  },
  /**
   * Frame cost over `ms`: frames per second, GPU ms per frame (timer queries, where the browser
   * has them; on a Mac they read about one refresh interval once frames keep up, so use `bench`),
   * CPU ms per frame (world.update including the render call), draw calls, triangles.
   * `await preview.measure()` in the console; see docs/PERFORMANCE.md.
   */
  measure(ms = 2500): Promise<{ fps: number; gpu: number | null; cpu: number; calls: number; tris: number; dpr: number }> {
    const sum = { gpu: 0, gpuN: 0, cpu: 0, calls: 0, tris: 0, n: 0 };
    meter = sum;
    const t0 = performance.now();
    return new Promise((done) => {
      const tick = () => {
        if (performance.now() - t0 < ms) return void requestAnimationFrame(tick);
        meter = null;
        const n = Math.max(1, sum.n);
        const r = (v: number) => Math.round(v * 100) / 100;
        done({
          fps: r((sum.n * 1000) / (performance.now() - t0)),
          gpu: sum.gpuN ? r(sum.gpu / sum.gpuN) : null,
          cpu: r(sum.cpu / n),
          calls: Math.round(sum.calls / n),
          tris: Math.round(sum.tris / n),
          dpr: world.graphicsRef.pixelRatio,
        });
      };
      requestAnimationFrame(tick);
    });
  },
};
let meter: { gpu: number; gpuN: number; cpu: number; calls: number; tris: number; n: number } | null = null;
const gl = world.graphicsRef.renderer.getContext() as WebGL2RenderingContext;
const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
const queries: WebGLQuery[] = [];
(window as unknown as { preview: typeof api }).preview = api;

window.addEventListener('resize', () => world.resize());
world.resize();

let last = performance.now();
let fps = 60;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  if (!paused) s = route.wrap(s + speed * dt);
  const lead = slot(0);
  poses.forEach((p, i) => {
    const { back, lat } = slot(i);
    world.poseAt(s - back, lat, p);
    if (!paused) {
      p.crank += dt * speed * 1.05;
      p.wheel = ((s - back) / 0.34) % (Math.PI * 2);
    }
  });
  const riders = poses.map((_, i) => ({ s: s - slot(i).back, lat: slot(i).lat, speed, dir: 1 as const }));
  const info = world.graphicsRef.renderer.info;
  info.autoReset = false;
  info.reset();
  const q = meter && timer ? gl.createQuery() : null;
  if (q && timer) gl.beginQuery(timer.TIME_ELAPSED_EXT, q);
  const t0 = performance.now();
  world.update(paused ? 0 : dt, s, lead.lat, poses, riders);
  if (meter) {
    meter.cpu += performance.now() - t0;
    meter.calls += info.render.calls;
    meter.tris += info.render.triangles;
    meter.n++;
  }
  if (q && timer) {
    gl.endQuery(timer.TIME_ELAPSED_EXT);
    queries.push(q);
  }
  while (queries.length && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) {
    const done = queries.shift()!;
    if (meter && timer && !gl.getParameter(timer.GPU_DISJOINT_EXT)) {
      meter.gpu += gl.getQueryParameter(done, gl.QUERY_RESULT) / 1e6;
      meter.gpuN++;
    }
    gl.deleteQuery(done);
  }
  hud.textContent = `${route.def.id}  s ${s.toFixed(0)} / ${route.length.toFixed(0)}  calls ${info.render.calls}  tris ${info.render.triangles}  fps ${fps.toFixed(0)}`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
