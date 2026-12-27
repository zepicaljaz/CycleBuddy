import * as THREE from 'three';

/**
 * Low-poly trees and rocks made in Blender (scripts/blender/, see the CLAUDE.md there)
 * and shipped as small GLB files. Each file is its own hashed asset, fetched only
 * when a ride starts, and GLTFLoader is imported dynamically, so neither lands in the
 * boot chunk.
 *
 * Every model becomes a BufferGeometry shaped exactly like the code-built props in
 * models.ts: non-indexed, with `position`, `normal` and `color` (Float32, 3 per
 * vertex, linear, flat per face). The wind-sway shader needs nothing else: it bends
 * by local height above 2 m. Anything missing (file not built, fetch failed, parse
 * failed) returns null, and callers fall back to the code-built geometry.
 */
const FILES = import.meta.glob('../assets/models/*.glb', { query: '?url', import: 'default' }) as Record<
  string,
  () => Promise<string>
>;

/**
 * What exists, by name. Far versions are `<name>_far` (about 40 % of the triangles)
 * and `propAsset(name, true)` finds them. `sway: false` models (rocks, cliffs, scree)
 * should not sit under a material with addWindSway if they are taller than 2 m:
 * the sway grows with height and would bend a cliff.
 */
export const PROP_MODELS = {
  /** Conifers and broadleaf trees, 9-12 m tall at scale 1 (mugo 1.6 m, holm oak 7.5 m). */
  trees: ['spruce_a', 'spruce_b', 'larch', 'mugo', 'scots_pine', 'aleppo_pine', 'cypress', 'beech', 'holm_oak'],
  /** 1.5-3 m angular boulders, the size of the code-built rock. */
  boulders: ['boulder_a', 'boulder_b', 'boulder_c', 'boulder_d', 'boulder_e'],
  /** 4-6 m flat spreads of small stones, under 0.5 m tall. For scree ground cover. */
  scree: ['scree_patch_a', 'scree_patch_b'],
  /** 11-18 m wide, 7-14 m tall rock faces. Front faces +Z, back open, base at y = 0. */
  cliffs: ['cliff_face_a', 'cliff_face_b', 'cliff_face_c'],
  /** Dwarf mountain pine for scrub / krummholz above the trees. */
  scrub: ['mugo'],
  /**
   * Mapped landmarks on the real roads (src/world/landmarks.ts): the Russian Chapel,
   * two mountain huts, a wayside shrine and cross. Walls reach 0.4-0.6 m below y = 0
   * so they bed into a slope. Static, never under the wind-sway material.
   */
  landmarks: ['ruska_kapelica', 'mountain_hut_a', 'mountain_hut_b', 'wayside_shrine', 'wayside_cross', 'restefond_barracks', 'bunker'],
  /**
   * Desert sandstone formations, 3.5-10 m tall at scale 1: arches, hoodoo, spire,
   * stacked pillar, mushroom rock, window arch, rubble heap, and a patch of small
   * stones. Bases bedded up to 0.3 m below y = 0. `_far` versions exist for the arch,
   * hoodoo, spire and rubble; the rest are cheap enough near and far. Static, never
   * under the wind-sway material. Placed by desertRocks.ts (docs/WORLD_OBJECTS.md).
   */
  desert: [
    'desert_arch', 'desert_hoodoo', 'desert_spire', 'desert_pillar', 'desert_mushroom',
    'desert_window', 'desert_rubble', 'desert_stones',
  ],
  /**
   * Sandstone arch that spans the road (one per road, like a landmark): 29.5 m across,
   * 15 m tall, the road runs along Z under it with 13 m clear between the legs
   * (|x| < 6.5) and at least 7.5 m of headroom. Has a `_far` version.
   */
  desertArch: ['desert_road_arch'],
  /**
   * Vineyard rows (scripts/blender/vineyard.py). `vine_a` / `vine_b` are one 2.4 m bay
   * along X: a post at x = -1.2, two wires to x = +1.2 and one trained vine with grapes,
   * about 2 m tall. Bays tile every 2.4 m; `vine_post` closes a row at its +X end (no far
   * version, 10 triangles). Placed by vineyards.ts (docs/WORLD_OBJECTS.md).
   */
  vineyard: ['vine_a', 'vine_b', 'vine_post'],
  /**
   * Field crops (scripts/blender/crops.py): one clump each, about 1.5 m across, base at
   * y = 0. Wheat 1.2 m, rapeseed 1.4 m, sunflower 2.1 m (heads face -Z), maize 2.4 m.
   * Near a rider a field is filled with clumps about 0.93 m apart; far away it is a
   * crop-coloured carpet with one row of clumps round it. `hay_bale` (no far version)
   * lies along X on meadows. Placed by fields.ts (docs/WORLD_OBJECTS.md).
   */
  crops: ['crop_wheat', 'crop_maize', 'crop_rapeseed', 'crop_sunflower', 'hay_bale'],
  /**
   * Farm buildings. `hayrack`: double hayrack (kozolec), 8.9 x 4 m, 6.5 m tall, three
   * bays along X, hay on the rungs, front +Z; stone footings 0.25 m below y = 0.
   * Static, never under the wind-sway material. Placed by hayracks.ts.
   */
  farm: ['hayrack'],
  /**
   * Lattice power pylon (scripts/blender/pylon.py), 33 m, double circuit: three
   * crossarms a side along Z, the line runs along X. Legs and footings reach 0.3 m below
   * y = 0. 872 triangles, far 384: draw a line as one batch, far model past a few
   * hundred metres. Cable points (insulator bottoms, earth wire on the apex) are in the
   * script. Placed by powerLines.ts.
   */
  pylons: ['power_pylon'],
  /**
   * The railway (scripts/blender/railway.py): locomotive and coach bodies (origin on the
   * rail tops, long axis X, sitting 0.55 m up on their bogies), their bogies (origin at
   * the pivot on the rail tops) and a 12 m piece of track that tiles along X and bends
   * along a curve. Laid and run by railway.ts through trainMotion.ts.
   */
  railway: ['train_loco', 'train_coach', 'train_bogie_loco', 'train_bogie_coach', 'rail_track'],
  /**
   * Wind turbine in two parts so the rotor can turn: `wind_turbine` (40 m tower,
   * nacelle; base 0.3 m below y = 0, rotor side +Z) and `wind_turbine_rotor` (spinner
   * and three 22 m blades, origin at the hub). Put the rotor at WIND_TURBINE_HUB on the
   * tower and turn it about its own Z axis at WIND_TURBINE_SPIN, like the windmill
   * sails in farms.ts. Static otherwise, never under the wind-sway material. Placed by
   * windTurbines.ts.
   */
  turbines: ['wind_turbine', 'wind_turbine_rotor'],
  /**
   * Ski lifts (scripts/blender/skilift.py). Towers and stations stand on the ground under the
   * middle of the line, which runs along X; `lift_chair`, `cable_cabin` and `drag_hanger` hang
   * from their grip on the rope at the origin (the hanger has no far version). Rope heights and
   * gauges are in skiLifts.ts. Placed there, only where OpenStreetMap maps a lift.
   */
  lifts: ['lift_tower', 'lift_chair', 'lift_station', 'cable_tower', 'cable_cabin', 'cable_station', 'drag_tower', 'drag_hanger'],
} as const;

/** Where `wind_turbine_rotor` goes on `wind_turbine`, in the tower's own frame (metres). */
export const WIND_TURBINE_HUB = new THREE.Vector3(0, 42.2, 4.3);
/** Rotor speed, rad/s about its local Z: about 10 rpm, slow as big rotors turn. */
export const WIND_TURBINE_SPIN = 1.0;

const geoms = new Map<string, THREE.BufferGeometry>();
const owned = new WeakSet<THREE.BufferGeometry>();
let loading: Promise<void> | null = null;

const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1).replace(/\.glb$/, '');

/** Mesh geometry in the props' format (see the file comment). Null if there is no mesh. */
export function toPropGeometry(root: THREE.Object3D): THREE.BufferGeometry | null {
  root.updateMatrixWorld(true);
  let found: THREE.Mesh | null = null;
  root.traverse((o) => {
    if (!found && (o as THREE.Mesh).isMesh) found = o as THREE.Mesh;
  });
  if (!found) return null;
  const mesh = found as THREE.Mesh;
  const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  src.applyMatrix4(mesh.matrixWorld);
  const pos = src.getAttribute('position');
  if (!pos) return null;
  const count = pos.count;
  const out = new THREE.BufferGeometry();
  const copy = (attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => {
    // glTF may store normals or colours quantised (normalized ints) or colours as
    // RGBA; the instanced prop path expects plain Float32 RGB/XYZ.
    const a = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      a[i * 3] = attr.getX(i);
      a[i * 3 + 1] = attr.getY(i);
      a[i * 3 + 2] = attr.getZ(i);
    }
    return new THREE.BufferAttribute(a, 3);
  };
  out.setAttribute('position', copy(pos));
  const normal = src.getAttribute('normal');
  if (normal) out.setAttribute('normal', copy(normal));
  else out.computeVertexNormals();
  const color = src.getAttribute('color');
  if (color) out.setAttribute('color', copy(color));
  else {
    // No colours: neutral grey rather than black, so a broken export is visible but not a hole.
    const c = new Float32Array(count * 3).fill(0.5);
    out.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  src.dispose();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

async function loadAll(): Promise<void> {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const loader = new GLTFLoader();
  const failed: string[] = [];
  await Promise.all(
    Object.entries(FILES).map(async ([path, url]) => {
      const name = baseName(path);
      try {
        const res = await fetch(await url());
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const gltf = await loader.parseAsync(await res.arrayBuffer(), '');
        const g = toPropGeometry(gltf.scene);
        if (!g) throw new Error('no mesh');
        owned.add(g);
        geoms.set(name, g);
      } catch {
        failed.push(name);
      }
    }),
  );
  if (failed.length) console.warn(`Prop models not loaded, using the code-built ones: ${failed.sort().join(', ')}`);
}

/**
 * Loads every prop model once. Safe to call any number of times and never rejects:
 * a failure is logged once and those props fall back to the code-built geometry.
 */
export function preloadPropAssets(): Promise<void> {
  if (!loading) {
    loading = loadAll().catch((err) => {
      console.warn('Prop models not loaded, using the code-built ones.', err);
    });
  }
  return loading;
}

/** A loaded model by name, its far version when `far` (or the near one if no far exists), or null. */
export function propAsset(name: string, far = false): THREE.BufferGeometry | null {
  if (far) return geoms.get(`${name}_far`) ?? geoms.get(name) ?? null;
  return geoms.get(name) ?? null;
}

/** Loaded models are shared by every world; owners must not dispose them. */
export function isPropAsset(g: THREE.BufferGeometry): boolean {
  return owned.has(g);
}

/** Tests only: hands in a model read from disk (Node has no fetch for the bundled GLBs). */
export function registerPropAsset(name: string, g: THREE.BufferGeometry): void {
  owned.add(g);
  geoms.set(name, g);
}
