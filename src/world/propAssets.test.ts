import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { PROP_MODELS, toPropGeometry } from './propAssets';

// Read the files straight from disk. The project ships no Node types, so node:fs comes in
// through a non-literal import (typed any) instead of a typed one.
const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);
const DIR = new URL('../assets/models/', import.meta.url);
const BYTES = new Map<string, Uint8Array>(
  (fs.readdirSync(DIR) as string[])
    .filter((f) => f.endsWith('.glb'))
    .map((f) => [f, new Uint8Array(fs.readFileSync(new URL(f, DIR)))] as const),
);
const files = [...BYTES.keys()].sort();

async function load(file: string): Promise<{ gltf: { scene: THREE.Object3D; parser: { json: any } }; bytes: number }> {
  const u8 = BYTES.get(file);
  if (!u8) throw new Error(`missing ${file}`);
  const gltf = await new GLTFLoader().parseAsync(u8.slice().buffer, '');
  return { gltf: gltf as never, bytes: u8.byteLength };
}

/** Allowed size of each family at scale 1, metres: [min, max] of width (largest of x/z) and height. */
const FAMILY: Record<string, { tris: [number, number]; width: [number, number]; height: [number, number] }> = {
  tree: { tris: [100, 300], width: [1.5, 10], height: [7, 13] },
  mugo: { tris: [100, 300], width: [2.5, 5], height: [0.8, 2.2] },
  boulder: { tris: [30, 150], width: [1, 3.5], height: [0.6, 2.6] },
  scree: { tris: [30, 150], width: [4, 6.5], height: [0.1, 1] },
  cliff: { tris: [30, 150], width: [10, 20], height: [6, 15] },
  // One vineyard bay (post, wires, vine) or the 10-triangle row-end post.
  vine: { tris: [10, 300], width: [0.05, 2.6], height: [1.8, 2.6] },
  // A clump of one field crop (wheat to maize), or a round hay bale.
  crop: { tris: [100, 300], width: [0.6, 2.6], height: [0.9, 2.6] },
  bale: { tris: [20, 100], width: [1.2, 1.8], height: [1.2, 1.8] },
  // Landmarks: one copy each per road, so a richer budget: chapel up to 1,500 triangles,
  // huts up to 800, wayside pieces small.
  chapel: { tris: [200, 1500], width: [6, 14], height: [9, 16] },
  hut: { tris: [150, 800], width: [9, 22], height: [8, 15] },
  wayside: { tris: [24, 200], width: [0.8, 3], height: [2.5, 5] },
  // The Restefond barracks (47 x 44 m round a courtyard) and a plain concrete blockhouse.
  barracks: { tris: [300, 800], width: [44, 49], height: [10, 13] },
  bunker: { tris: [40, 200], width: [9, 12], height: [3, 5] },
  // Desert sandstone: formations a few per road, the road arch one per road.
  desert_rock: { tris: [60, 400], width: [3, 15], height: [3, 11] },
  desert_stones: { tris: [30, 200], width: [3, 7], height: [0.2, 1.2] },
  desert_road_arch: { tris: [300, 1000], width: [20, 35], height: [10, 18] },
  // Farm buildings: one or two per farm, so a building's budget, not a tree's.
  hayrack: { tris: [300, 900], width: [6, 11], height: [5, 8] },
  // A lattice pylon: few per road, every bar costs triangles (Domen chose the medium
  // level, 2026-12-15). Legs reach 0.3 m below ground, like a landmark's walls.
  pylon: { tris: [300, 1000], width: [6, 12], height: [30, 36] },
  // Railway: a few copies per route, moving; bodies ride 0.55 m up on separate bogies.
  train_body: { tris: [200, 800], width: [18, 26], height: [3, 6] },
  train_bogie: { tris: [60, 250], width: [2.8, 3.6], height: [0.6, 1.3] },
  rail_track: { tris: [150, 500], width: [11.9, 12.1], height: [0.4, 0.8] },
  // Wind turbine: the tower and the rotor are separate models so the rotor can turn.
  turbine: { tris: [100, 400], width: [5, 12], height: [40, 50] },
  turbine_rotor: { tris: [80, 300], width: [30, 45], height: [28, 40] },
  // Ski lifts: towers and stations on the ground, and what hangs from the rope.
  lift_tower: { tris: [300, 600], width: [3, 7], height: [10, 14] },
  lift_chair: { tris: [80, 200], width: [1, 3], height: [3.5, 4.6] },
  lift_station: { tris: [300, 600], width: [12, 15], height: [7, 10] },
  cable_tower: { tris: [150, 400], width: [5, 15], height: [24, 30] },
  cable_cabin: { tris: [200, 400], width: [4, 6], height: [6, 7.5] },
  cable_station: { tris: [250, 500], width: [18, 21], height: [14, 17] },
  drag_tower: { tris: [80, 200], width: [0.5, 4], height: [6, 8] },
  drag_hanger: { tris: [24, 80], width: [0.3, 0.8], height: [4, 5] },
};
/** Ski-lift models that hang from the rope: their origin is the grip, on top. */
const LIFT_HANGS = ['lift_chair', 'cable_cabin', 'drag_hanger'];
const LIFT_FAMILY = (name: string): string | undefined => (/^(lift|cable|drag)_/.test(name) ? name.replace(/_far$/, '') : undefined);
/** Lift footings and station walls run this far below y = 0: lifts stand on steep ground. */
const LIFT_SINK = 3.1;

const RAIL_FAMILY: Record<string, string> = {
  train_loco: 'train_body',
  train_coach: 'train_body',
  train_bogie_loco: 'train_bogie',
  train_bogie_coach: 'train_bogie',
  rail_track: 'rail_track',
};
const railFamily = (name: string) => RAIL_FAMILY[name.replace(/_far$/, '')];
/** Train bodies sit on their bogies: the lowest point is the underframe, this high. */
const BODY_FLOOR: [number, number] = [0.4, 0.7];

const LANDMARK_FAMILY: Record<string, string> = {
  ruska_kapelica: 'chapel',
  mountain_hut_a: 'hut',
  mountain_hut_b: 'hut',
  wayside_shrine: 'wayside',
  wayside_cross: 'wayside',
  restefond_barracks: 'barracks',
  bunker: 'bunker',
};
/** Desert formations: 64 KB files and bases bedded below y = 0 like the landmarks. */
const DESERT_FAMILY = (name: string): string | undefined =>
  !name.startsWith('desert_')
    ? undefined
    : name.startsWith('desert_road_arch')
      ? 'desert_road_arch'
      : name.startsWith('desert_stones')
        ? 'desert_stones'
        : 'desert_rock';
/** Desert formations that have a far version. */
const DESERT_FAR = ['desert_arch', 'desert_hoodoo', 'desert_spire', 'desert_rubble', 'desert_road_arch'];
/** Farm buildings: building budget, 64 KB files, footings bedded below y = 0 like landmarks. */
const FARM_FAMILY: Record<string, string> = { hayrack: 'hayrack', hayrack_far: 'hayrack' };
/** Wind turbine parts: the tower's base is bedded below y = 0; the rotor's origin is its hub. */
const TURBINE_FAMILY: Record<string, string> = {
  wind_turbine: 'turbine',
  wind_turbine_far: 'turbine',
  wind_turbine_rotor: 'turbine_rotor',
  wind_turbine_rotor_far: 'turbine_rotor',
};
/** Landmark walls run this far below y = 0 to bed into a slope. */
const LANDMARK_SINK = 0.65;

const PYLON_FAMILY: Record<string, string> = { power_pylon: 'pylon', power_pylon_far: 'pylon' };

const familyOf = (name: string) =>
  LANDMARK_FAMILY[name] ??
  DESERT_FAMILY(name) ??
  FARM_FAMILY[name] ??
  PYLON_FAMILY[name] ??
  railFamily(name) ??
  TURBINE_FAMILY[name] ??
  LIFT_FAMILY(name) ??
  (name.startsWith('mugo') ? 'mugo' : name.startsWith('boulder') ? 'boulder' : name.startsWith('scree') ? 'scree' : name.startsWith('cliff') ? 'cliff' : name.startsWith('vine') ? 'vine' : name.startsWith('crop') ? 'crop' : name.startsWith('hay_bale') ? 'bale' : 'tree');

describe('prop models (GLB)', () => {
  it('has a file for every registered model, and a far version of every tree', () => {
    const names = new Set(files.map((f) => f.replace(/\.glb$/, '')));
    const all = [...PROP_MODELS.trees, ...PROP_MODELS.boulders, ...PROP_MODELS.scree, ...PROP_MODELS.cliffs, ...PROP_MODELS.landmarks, ...PROP_MODELS.desert, ...PROP_MODELS.desertArch, ...PROP_MODELS.vineyard, ...PROP_MODELS.crops, ...PROP_MODELS.farm, ...PROP_MODELS.pylons, ...PROP_MODELS.turbines, ...PROP_MODELS.lifts];
    for (const n of all) expect(names.has(n), n).toBe(true);
    for (const n of [...PROP_MODELS.trees, ...DESERT_FAR, 'vine_a', 'vine_b', ...PROP_MODELS.crops.filter((c) => c !== 'hay_bale'), ...PROP_MODELS.farm, ...PROP_MODELS.pylons, ...PROP_MODELS.turbines]) expect(names.has(`${n}_far`), `${n}_far`).toBe(true);
    for (const n of PROP_MODELS.lifts.filter((l) => l !== 'drag_hanger')) expect(names.has(`${n}_far`), `${n}_far`).toBe(true);
    for (const n of PROP_MODELS.railway) {
      expect(names.has(n), n).toBe(true);
      expect(names.has(`${n}_far`), `${n}_far`).toBe(true);
    }
  });

  for (const file of files) {
    const name = file.replace(/\.glb$/, '');
    it(`${name}: small, only POSITION/NORMAL/COLOR_0, within budget and size, on the ground`, async () => {
      const { gltf, bytes } = await load(file);
      // Plain GLB is about 70-100 bytes a triangle; landmarks (one copy per road) may be bigger.
      expect(bytes).toBeLessThan((LANDMARK_FAMILY[name] || DESERT_FAMILY(name) || FARM_FAMILY[name] || PYLON_FAMILY[name] || railFamily(name) || LIFT_FAMILY(name) ? 64 : 30) * 1024);
      const json = gltf.parser.json;
      expect(json.meshes).toHaveLength(1);
      expect(json.images ?? []).toHaveLength(0);
      expect(json.textures ?? []).toHaveLength(0);
      for (const prim of json.meshes[0].primitives) {
        expect(Object.keys(prim.attributes).sort()).toEqual(['COLOR_0', 'NORMAL', 'POSITION']);
      }

      const g = toPropGeometry(gltf.scene);
      expect(g).not.toBeNull();
      const geom = g!;
      expect(geom.index).toBeNull();
      expect(Object.keys(geom.attributes).sort()).toEqual(['color', 'normal', 'position']);
      for (const a of ['position', 'normal', 'color']) {
        const attr = geom.getAttribute(a) as THREE.BufferAttribute;
        expect(attr.itemSize).toBe(3);
        expect(attr.array).toBeInstanceOf(Float32Array);
        expect(attr.array.every((v: number) => Number.isFinite(v))).toBe(true);
      }
      const col = geom.getAttribute('color').array as Float32Array;
      expect(Math.min(...col)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...col)).toBeLessThanOrEqual(1);

      const tris = geom.getAttribute('position').count / 3;
      const fam = FAMILY[familyOf(name)];
      if (name.endsWith('_far')) {
        // Far trees: well under the near model, which is what makes them worth having.
        const near = toPropGeometry((await load(file.replace('_far', ''))).gltf.scene)!;
        expect(tris).toBeLessThanOrEqual(near.getAttribute('position').count / 3 * 0.5);
        expect(tris).toBeGreaterThanOrEqual(24);
      } else {
        expect(tris).toBeGreaterThanOrEqual(fam.tris[0]);
        expect(tris).toBeLessThanOrEqual(fam.tris[1]);
      }

      const box = geom.boundingBox!;
      // Origin at the ground centre, +Y up: the base sits on y = 0 (scree bedded in a little).
      if (familyOf(name) === 'turbine_rotor') {
        // The rotor turns about its origin: the hub sits there, blades all round it.
        expect(box.min.y).toBeLessThan(-5);
        expect(box.max.y).toBeGreaterThan(5);
        // Depth: the spinner nose sticks out 2.9 m in front (+Z), so the box centre sits ~1 m forward.
        expect(Math.abs(box.min.z + box.max.z) / 2).toBeLessThan(2);
      } else if (LIFT_HANGS.includes(LIFT_FAMILY(name) ?? '')) {
        expect(box.max.y).toBeLessThan(0.5);
        expect(box.min.y).toBeLessThan(-3);
      } else if (LIFT_FAMILY(name)) {
        // The far towers may stop at ground level: the footings are detail.
        expect(box.min.y).toBeLessThan(0.3);
        expect(box.min.y).toBeGreaterThanOrEqual(-LIFT_SINK);
      } else if (railFamily(name) === 'train_body') {
        expect(box.min.y).toBeGreaterThanOrEqual(BODY_FLOOR[0]);
        expect(box.min.y).toBeLessThanOrEqual(BODY_FLOOR[1]);
      } else if (LANDMARK_FAMILY[name] || DESERT_FAMILY(name) || FARM_FAMILY[name] || PYLON_FAMILY[name] || TURBINE_FAMILY[name]) {
        expect(box.min.y).toBeLessThan(0);
        // The barracks stand on a terrace, their front walls 6.5 m down to the road.
        expect(box.min.y).toBeGreaterThanOrEqual(name === 'restefond_barracks' ? -6.55 : -LANDMARK_SINK);
      } else expect(Math.abs(box.min.y)).toBeLessThan(0.15);
      // The big hut's lean-to sits off one end, so its box centre is 1.7 m off the origin.
      expect(Math.abs((box.min.x + box.max.x) / 2)).toBeLessThan(familyOf(name) === 'cliff' ? 1 : familyOf(name) === 'hut' ? 2 : 1.5);
      const size = box.getSize(new THREE.Vector3());
      const width = Math.max(size.x, size.z);
      expect(width).toBeGreaterThanOrEqual(fam.width[0]);
      expect(width).toBeLessThanOrEqual(fam.width[1]);
      expect(size.y).toBeGreaterThanOrEqual(fam.height[0]);
      expect(size.y).toBeLessThanOrEqual(fam.height[1]);
    });
  }

  it('cliff faces open to +Z: most front-facing area points toward +Z', async () => {
    for (const name of PROP_MODELS.cliffs) {
      const g = toPropGeometry((await load(`${name}.glb`)).gltf.scene)!;
      const n = g.getAttribute('normal');
      let front = 0;
      let backFacing = 0;
      for (let i = 0; i < n.count; i++) {
        if (n.getZ(i) > 0.3) front++;
        if (n.getZ(i) < -0.3) backFacing++;
      }
      expect(front).toBeGreaterThan(backFacing * 3);
    }
  });
});

describe('preloadPropAssets', () => {
  it('never rejects, loads once, and leaves missing models to the code-built fallback', async () => {
    const { preloadPropAssets, propAsset } = await import('./propAssets');
    const warn = console.warn;
    let warnings = 0;
    console.warn = () => void warnings++;
    try {
      const a = preloadPropAssets();
      expect(preloadPropAssets()).toBe(a);
      await expect(a).resolves.toBeUndefined();
      await preloadPropAssets();
    } finally {
      console.warn = warn;
    }
    // In Node the asset URLs cannot be fetched, so nothing loads and one warning is logged.
    expect(warnings).toBeLessThanOrEqual(1);
    expect(propAsset('no_such_model')).toBeNull();
    expect(propAsset('no_such_model', true)).toBeNull();
  });
});

describe('landmark models (GLB)', () => {
  it('match the sizes src/world/landmarks.ts plans with', async () => {
    const { LANDMARK_MODELS } = await import('./landmarks');
    for (const name of PROP_MODELS.landmarks) {
      const g = toPropGeometry((await load(`${name}.glb`)).gltf.scene)!;
      const size = g.boundingBox!.getSize(new THREE.Vector3());
      const dims = LANDMARK_MODELS[name as keyof typeof LANDMARK_MODELS];
      // The planned footprint covers the whole model (eaves, balcony, terrace), within 0.3 m.
      expect(size.x, name).toBeLessThanOrEqual(dims.foot[0] + 0.3);
      expect(size.z, name).toBeLessThanOrEqual(dims.foot[1] + 0.3);
      expect(Math.abs(size.y - dims.h), name).toBeLessThan(0.5);
    }
  });
});

describe('desert road arch (GLB)', () => {
  it('leaves the road clear: no rock within 6.5 m of the centre line below 7.5 m', async () => {
    for (const name of ['desert_road_arch', 'desert_road_arch_far']) {
      const g = toPropGeometry((await load(`${name}.glb`)).gltf.scene)!;
      const pos = g.getAttribute('position');
      let lowest = Infinity;
      // Triangles, not just corners: an edge can dip into the road between two corners.
      for (let i = 0; i < pos.count; i += 3) {
        for (let t = 0; t <= 1; t += 0.25) {
          for (let u = 0; u <= 1 - t; u += 0.25) {
            const w = 1 - t - u;
            const x = pos.getX(i) * w + pos.getX(i + 1) * t + pos.getX(i + 2) * u;
            const y = pos.getY(i) * w + pos.getY(i + 1) * t + pos.getY(i + 2) * u;
            if (Math.abs(x) < 6.5 && y > 0.5) lowest = Math.min(lowest, y);
          }
        }
      }
      expect(lowest, name).toBeGreaterThan(7.5);
    }
  });
});

describe('railway models (GLB)', () => {
  const box = async (name: string) => {
    const g = toPropGeometry((await load(`${name}.glb`)).gltf.scene)!;
    g.computeBoundingBox();
    return g;
  };

  it('match the lengths and heights src/world/trainMotion.ts moves them with', async () => {
    const { TRAIN_CARS, RAIL_TOP, TRACK_PIECE, GAUGE } = await import('./trainMotion');
    for (const car of Object.values(TRAIN_CARS)) {
      const b = (await box(car.model)).boundingBox!;
      expect(b.max.x - b.min.x, car.model).toBeCloseTo(car.length, 1);
      expect(Math.abs(b.max.x + b.min.x), car.model).toBeLessThan(0.05);
      // The bogie's wheels stand on the rail tops (its origin).
      const w = (await box(car.bogie)).boundingBox!;
      expect(w.min.y, car.bogie).toBeGreaterThan(-0.01);
      expect(w.min.y, car.bogie).toBeLessThan(0.1);
      // Wheels between the rails' outer faces' reach: centred over the track.
      expect(Math.abs(w.max.z + w.min.z), car.bogie).toBeLessThan(0.05);
    }
    const t = await box('rail_track');
    const tb = t.boundingBox!;
    expect(tb.max.x - tb.min.x).toBeCloseTo(TRACK_PIECE, 3);
    expect(tb.max.y).toBeCloseTo(RAIL_TOP, 3);
    // The rail heads' inner edges are the gauge apart.
    const p = t.getAttribute('position').array as Float32Array;
    let inner = Infinity;
    for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i + 1] - RAIL_TOP) < 1e-3) inner = Math.min(inner, Math.abs(p[i + 2]));
    expect(2 * inner).toBeCloseTo(GAUGE, 2);
  });

  it('track is cut every 2 m along its length, so it bends smoothly along a curve', async () => {
    for (const name of ['rail_track', 'rail_track_far']) {
      const p = (await box(name)).getAttribute('position').array as Float32Array;
      // Every rail-top edge spans at most 2 m.
      for (let i = 0; i < p.length; i += 9) {
        const xs = [p[i], p[i + 3], p[i + 6]];
        const onRail = [p[i + 1], p[i + 4], p[i + 7]].every((y) => y > 0.4);
        if (onRail) expect(Math.max(...xs) - Math.min(...xs), name).toBeLessThanOrEqual(2.01);
      }
    }
  });
});
