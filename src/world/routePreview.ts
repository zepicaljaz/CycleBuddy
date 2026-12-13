import { excerptRoute, ROUTE_DS, type Route } from '../routes/route';
import { planTowns } from './scenery';
import { TerrainField } from './terrainField';
import { World } from './world';

/**
 * Still of one route's landscape, with no rider. The free-ride list uses the
 * compressed files in public/route-previews so opening that page does not build a world.
 */
export function previewDistance(route: Route): number {
  const towns = planTowns(route);
  const water = route.def.scenery.waterLevel;
  const inTown = (s: number) => towns.some((t) => s >= t.s0 - 140 && s <= t.s1 + 140);
  let bestS = Math.min(route.length * 0.42, Math.max(route.length * 0.2, 800));
  let best = -Infinity;
  const step = Math.max(ROUTE_DS * 12, route.length / 72);
  for (let s = step; s < route.length - step * 0.4; s += step) {
    if (inTown(s)) continue;
    const y = route.elevationAt(s);
    const ahead = route.elevationAt(route.wrap(s + 420));
    let score = Math.abs(ahead - y) * 1.6 + Math.min(y, 2200) * 0.012;
    if (water !== null) score += Math.max(0, 28 - Math.abs(y - water - 6)) * 2.4;
    if (score > best) {
      best = score;
      bestS = s;
    }
  }
  return bestS;
}

/** Width of a loop's still in the list of loops (shown 230 px wide). */
export const LOOP_STILL_WIDTH = 640;
/**
 * Width of a landscape tile's picture. The tile is up to 340 px high and crops the
 * 16:9 still, so a high-density screen draws it close to 700 px high.
 */
export const TILE_STILL_WIDTH = 1280;
const JPEG_QUALITY = 0.86;

function stillCanvas(width: number): HTMLCanvasElement {
  const height = Math.round((width * 9) / 16);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.style.cssText = `position:fixed;left:-6000px;top:0;width:${width}px;height:${height}px;pointer-events:none`;
  document.body.appendChild(canvas);
  return canvas;
}

/** Draw frames until the terrain and trees are in, then read the picture off the canvas. */
async function capture(world: World, canvas: HTMLCanvasElement, width: number): Promise<string> {
  const deadline = performance.now() + 30000;
  let last = -1;
  let stable = 0;
  while (performance.now() < deadline) {
    world.update(0, 0, 0, []);
    const progress = world.loadProgress;
    if (Math.abs(progress - last) < 0.001) stable += 1;
    else stable = 0;
    last = progress;
    if (progress >= 0.999 ? stable >= 3 : stable >= 40) break;
    await new Promise((resolve) => setTimeout(resolve, 80));
  }
  world.update(0, 0, 0, []);
  // The canvas is drawn at the screen's pixel ratio; scaling down smooths the edges.
  const shot = document.createElement('canvas');
  shot.width = width;
  shot.height = Math.round((width * 9) / 16);
  const ctx = shot.getContext('2d');
  if (!ctx) throw new Error('preview surface');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, shot.width, shot.height);
  return shot.toDataURL('image/jpeg', JPEG_QUALITY);
}

/** Loops whose card shows the road running ahead through that world's landscape. */
const VALLEY_PREVIEWS = new Set(['cielo', 'provence', 'dolomite', 'canyon', 'highland', 'brittany', 'flanders']);

/** A stretch of road with the camera looking along it, not back into the rest of the loop. */
function valleyFrame(route: Route): { excerpt: Route; anchor: number } {
  if (route.def.id === 'cielo') {
    const anchorFull = (route.climbs[0]?.start ?? 1000) - 1000;
    const cut = excerptRoute(route, anchorFull - 900, anchorFull + 15000);
    return { excerpt: cut.route, anchor: anchorFull - cut.from };
  }
  const climb = route.climbs[0]?.start ?? route.length * 0.35;
  const anchorFull = Math.max(1800, Math.min(climb - 900, Math.max(1800, route.length - 4500)));
  const cut = excerptRoute(route, Math.max(0, anchorFull - 800), Math.min(route.length - 4, anchorFull + 12000));
  return { excerpt: cut.route, anchor: anchorFull - cut.from };
}

/**
 * The road runs up the alley and the landscape stands on either side.
 * The rider stays out of the picture.
 */
async function renderValleyPreview(route: Route, width: number): Promise<string> {
  const { excerpt, anchor } = valleyFrame(route);
  const here = excerpt.sample(anchor);
  const canvas = stillCanvas(width);
  if (!canvas.clientWidth) await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  let world: World | null = null;
  try {
    world = new World(excerpt, canvas, null, 'high', 'golden', {
      riderCapacity: 1,
      corridor: true,
      focus: { x: here.x, z: here.z },
      terrain: { viewDistance: 5600, splitDistance: 1600, lod0Distance: 700, treeDensity: 0.8, treeDistance: 1800 },
    });
    world.riders.group.visible = false;
    world.setTrafficEnabled(false);
    world.holdValley(anchor);
    return await capture(world, canvas, width);
  } finally {
    if (world) {
      const renderer = world.graphicsRef.renderer;
      world.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
    canvas.remove();
  }
}

/**
 * Mirror Lake's card uses the aerial view along the shore: the road
 * comes toward the camera, the lake is beside it, and the island sits ahead.
 * No rider.
 */
async function renderLakePreview(route: Route, width: number): Promise<string | null> {
  const field = new TerrainField({
    x: route.x,
    z: route.z,
    y: route.y,
    seed: route.def.seed,
    scenery: route.def.scenery,
  });
  const island = field.islandCenter();
  if (!island) return null;
  const s = 430;
  const behind = route.sample(route.wrap(s - 26));
  const pose = route.sample(s);
  const dx = island.x - pose.x;
  const dz = island.z - pose.z;
  const dist = Math.hypot(dx, dz) || 1;
  const cross = pose.tx * (dz / dist) - pose.tz * (dx / dist);
  const yaw = (24 * Math.PI) / 180 * Math.sign(cross || 1);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const lookTx = pose.tx * cos - pose.tz * sin;
  const lookTz = pose.tz * cos + pose.tx * sin;
  const lookReach = 170;
  const lookX = pose.x + lookTx * lookReach;
  const lookZ = pose.z + lookTz * lookReach;
  const canvas = stillCanvas(width);
  if (!canvas.clientWidth) await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  let world: World | null = null;
  try {
    world = new World(route, canvas, null, 'high', 'golden', {
      riderCapacity: 1,
      focus: { x: (pose.x + island.x) / 2, z: (pose.z + island.z) / 2 },
      terrain: { viewDistance: 2600, splitDistance: 1600, lod0Distance: 900, treeDensity: 1, treeDistance: 1600 },
    });
    world.riders.group.visible = false;
    world.setTrafficEnabled(false);
    world.holdFrame(behind.x, behind.y + 12, behind.z, lookX, pose.y + 2, lookZ);
    return await capture(world, canvas, width);
  } finally {
    if (world) {
      const renderer = world.graphicsRef.renderer;
      world.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
    canvas.remove();
  }
}

/**
 * Render one compressed JPEG from the real terrain, trees, water and sky.
 * `valley` forces the look-along-the-road framing (the Green Hills tile).
 */
export async function renderRoutePreview(
  route: Route,
  width: number = LOOP_STILL_WIDTH,
  valley: boolean = VALLEY_PREVIEWS.has(route.def.id),
): Promise<string> {
  if (valley) return renderValleyPreview(route, width);
  if (route.def.id === 'lake') {
    const shot = await renderLakePreview(route, width);
    if (shot) return shot;
  }
  const canvas = stillCanvas(width);
  canvas.setAttribute('data-route-preview', route.def.id);
  if (!canvas.clientWidth) await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  const s = previewDistance(route);
  const here = route.sample(s);
  let world: World | null = null;
  try {
    world = new World(route, canvas, null, 'high', 'golden', {
      riderCapacity: 1,
      focus: { x: here.x, z: here.z },
      // The whole road is drawn however far it is: the ground has to reach it, or it hangs in the sky.
      terrain: { viewDistance: 5600, splitDistance: 1200, lod0Distance: 520, treeDensity: 1, treeDistance: 1100 },
    });
    world.riders.group.visible = false;
    world.setTrafficEnabled(false);
    world.holdPreview(s);
    return await capture(world, canvas, width);
  } finally {
    if (world) {
      const renderer = world.graphicsRef.renderer;
      world.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
    canvas.remove();
  }
}
