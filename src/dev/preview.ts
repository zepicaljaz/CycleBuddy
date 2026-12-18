import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Atmosphere, ATMOSPHERES, type TimeOfDay } from '../world/atmosphere';
import { Graphics, QUALITY } from '../world/graphics';
import { InstancedModel, StaticBatch } from '../world/batch';
import { building, PALETTES, type BuildingKind } from '../world/buildings';
import { BRANDS } from '../world/bikes';
import { buildCar, buildCarWheel, CAR_SPECS, ESTATE_SPEC, wheelMatrices } from '../world/cars';
import { RiderRenderer, DEFAULT_COLORS, type RiderColors, type RiderPose } from '../world/riders';
import { material } from '../world/materials';
import { boat, BOAT_KINDS, pier } from '../world/boats';
import { flume, waterWheel, windmillSails, windmillTower, WINDMILL_HUB } from '../world/mills';
import { motorcycle } from '../world/motorcycle';
import { parkedMotorhome } from '../world/motorhome';
import { organizerCar, organizerWheel, ORGANIZER_PAINT } from '../world/organizerCar';
import { parkedTractor, TRACTOR_SCHEMES, TractorRig } from '../world/tractor';
import { addCrowdMotion } from '../world/models';
import { alpineHotel } from '../world/alpineHotel';
import { modernHotel } from '../world/modernHotel';
import { alpineRestaurant } from '../world/alpineRestaurant';
import { WALL_STONES } from '../routes/stone';
import { buildRetainingWalls } from '../world/retainingWallMesh';
import { RetainingWalls, type WallRun } from '../world/retainingWalls';
import { fencePost, fenceSpan, guardrailBeam, guardrailPost, stoneWall, woodPost, woodRails } from '../world/fences';
import { buildSignCatalog } from '../world/roadSigns';
import { buildSpectator, SPECTATOR_LOOKS, type SpectatorKind } from '../world/spectators';
import { preloadPropAssets, propAsset, PROP_MODELS } from '../world/propAssets';
import { skyLit } from '../world/skyLight';

// Dev-only page for looking at models up close: /preview.html?scene=riders

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const hud = document.getElementById('hud')!;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 20000);
const graphics = new Graphics(canvas, scene, camera);
graphics.setQuality(QUALITY.ultra);
const atmosphere = new Atmosphere(scene, 2600, new THREE.Vector3());
const time = (params.get('time') as TimeOfDay) || 'noon';
atmosphere.apply(ATMOSPHERES[time], graphics.renderer);
graphics.applyAtmosphere(ATMOSPHERES[time]);
scene.fog = null;

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
camera.position.set(3.2, 1.5, 3.2);
controls.target.set(0, 0.8, 0);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5f7a3a, roughness: 0.95 }));
ground.receiveShadow = true;
scene.add(ground);
const road = new THREE.Mesh(new THREE.PlaneGeometry(600, 7.6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a3b3e, roughness: 0.9 }));
road.position.y = 0.005;
road.receiveShadow = true;
scene.add(road);

type Updater = (dt: number, t: number) => void;
/** Riders scene: a fixed crank angle in radians (`&crank=` or `preview.crank(a)`), NaN to pedal. */
let fixedCrank = Number(params.get('crank') ?? NaN);
const scenes: Record<string, () => Updater> = {
  riders() {
    const kits: Partial<RiderColors>[] = [
      { jersey: '#e94e1b', jerseyAccent: '#ffffff', frame: '#1d1d1f', helmet: '#e94e1b', shorts: '#1d1d1f' },
      { jersey: '#1f5fbf', jerseyAccent: '#ffd23f', frame: '#e8e8e8', helmet: '#ffffff', shorts: '#14213d', wheels: '#1c1d22' },
      { jersey: '#2fa84f', jerseyAccent: '#ffffff', frame: '#2a6fd6', helmet: '#2fa84f', shoes: '#1c1d22', skin: '#a8724f' },
      { jersey: '#ffcd1f', jerseyAccent: '#1d1d1f', frame: '#ffcd1f', helmet: '#1d1d1f', shorts: '#1d1d1f' },
      { jersey: '#ffffff', jerseyAccent: '#c8102e', frame: '#c8102e', helmet: '#ffffff', shorts: '#c8102e', skin: '#f1c7a5' },
    ];
    const n = BRANDS.length;
    const riders = new RiderRenderer(n);
    riders.setColors(BRANDS.map((b, i) => ({ ...DEFAULT_COLORS, ...kits[i % kits.length], bike: b.id })));
    scene.add(riders.group);
    const only = params.get('brand');
    const poses: RiderPose[] = BRANDS.map((b, i) => ({
      x: 0, y: 0, z: only ? (b.id === only ? 0 : 1e4) : (i - (n - 1) / 2) * 1.5, tx: 1, tz: 0, grade: 0,
      crank: 0, wheel: 0, effort: 0, visible: !only || b.id === only,
    }));
    const lod = params.get('lod');
    const far = lod === '1' ? new THREE.Vector3(50, 0, 0) : lod === '2' ? new THREE.Vector3(1e5, 0, 0) : undefined;
    return (dt) => {
      for (const p of poses) {
        if (isNaN(fixedCrank)) p.crank += dt * 9.4;
        else p.crank = fixedCrank;
        p.wheel += dt * 9.4 * 0.9;
      }
      riders.update(poses, far ?? camera.position);
    };
  },
};

scenes.cars = () => {
  const detail = Number(params.get('lod') ?? 0) as 0 | 1 | 2;
  const paints = [0xa31d22, 0xf1f2f3, 0x1f3f7a, 0x6d7177, 0x18191c];
  const wheels = new InstancedModel(buildCarWheel(detail), CAR_SPECS.length * 4);
  scene.add(wheels.group);
  const bodies = CAR_SPECS.map((spec, i) => {
    const im = new InstancedModel(buildCar(spec.kind, detail), 1);
    im.count = 1;
    im.setTint(0, 'paint', paints[i % paints.length]);
    im.setTint(0, 'brake', new THREE.Color(1, 1, 1));
    scene.add(im.group);
    const base = params.has('row') ? new THREE.Matrix4().makeTranslation((i - 2) * 5.6, 0, 0) : new THREE.Matrix4().makeTranslation(0, 0, (i - 2) * 3.2);
    return { spec, im, base };
  });
  const mats = Array.from({ length: 4 }, () => new THREE.Matrix4());
  wheels.count = CAR_SPECS.length * 4;
  let spin = 0;
  return (dt, t) => {
    spin += dt * 4;
    bodies.forEach(({ spec, im, base }, i) => {
      im.setMatrix(0, base);
      const b = Math.sin(t * 2 + i) > 0.3 ? 5 : 1;
      im.setTint(0, 'brake', new THREE.Color(b, b, b));
      im.commit();
      wheelMatrices(spec, base, spin, mats);
      mats.forEach((m, k) => wheels.setMatrix(i * 4 + k, m));
    });
    wheels.commit();
  };
};

scenes.buildings = () => {
  const kinds: BuildingKind[] = (params.get('kinds')?.split(',') as BuildingKind[]) ?? ['cottage', 'house', 'gablefront', 'modern', 'townhouse', 'shop', 'farmhouse', 'adobe', 'villa', 'duplex', 'apartment', 'tower', 'garage', 'garage2', 'barn', 'silo', 'church'];
  const pal = PALETTES[(params.get('pal') as keyof typeof PALETTES) || 'alpine'];
  const batch = new StaticBatch();
  const variant = Number(params.get('v') ?? 0);
  let x = 0;
  kinds.forEach((kind, i) => {
    const b = building(kind, variant);
    const m = new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(x + b.w / 2, 0, -12);
    x += b.w + 4;
    batch.add(b.model, m, { wall: pal.walls[i % pal.walls.length], roof: pal.roofs[i % pal.roofs.length], accent: pal.accents[i % pal.accents.length] });
  });
  scene.add(batch.build('buildings'));
  ground.scale.set(4, 1, 4);
  return () => undefined;
};

scenes.farm = () => {
  const batch = new StaticBatch();
  batch.add(parkedTractor(1), new THREE.Matrix4().makeRotationY(0.6).setPosition(-6, 0, 4));
  batch.add(windmillTower(Number(params.get('v') ?? 0)), new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(18, 0, -22));
  batch.add(waterWheel(), new THREE.Matrix4().makeTranslation(-14, 1.4, -10));
  batch.add(flume(7, 4.1), new THREE.Matrix4().makeTranslation(-14, 0, -10));
  scene.add(batch.build('farm'));
  const sails = new THREE.Group();
  for (const g of windmillSails().groups) sails.add(new THREE.Mesh(g.geom, material(g.mat)));
  const hub = WINDMILL_HUB.clone().applyMatrix4(new THREE.Matrix4().makeRotationY(-Math.PI / 2));
  sails.position.set(18 + hub.x, hub.y, -22 + hub.z);
  sails.rotation.y = -Math.PI / 2;
  sails.traverse((o) => (o.castShadow = true));
  scene.add(sails);
  const wheel = new THREE.Group();
  for (const g of waterWheel().groups) wheel.add(new THREE.Mesh(g.geom, material(g.mat)));
  const rigs = TRACTOR_SCHEMES.map((_, i) => {
    const rig = new TractorRig(i);
    scene.add(rig.group);
    return rig;
  });
  ground.scale.set(4, 1, 4);
  let d = 0;
  return (dt, t) => {
    sails.rotateX(-dt * 0.9);
    d += dt * 2.5;
    rigs.forEach((rig, i) => {
      if (params.has('still')) return rig.pose(i * 4.5 - 6, 0, -2, 0, 0, 0, 0, 0.3);
      const a = d / 9 + (i * Math.PI) / 2;
      rig.pose(Math.cos(a) * 9, 0, Math.sin(a) * 9 - 2, -a - Math.PI / 2, 0, 0, d, 0.25);
    });
    void t;
  };
};

scenes.spectators = () => {
  const time = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, flatShading: true });
  addCrowdMotion(mat, time, 'bob');
  const kinds = Object.keys(SPECTATOR_LOOKS) as SpectatorKind[];
  let x = 0;
  for (const kind of kinds) {
    SPECTATOR_LOOKS[kind].forEach((_, i) => {
      const mesh = new THREE.InstancedMesh(buildSpectator(kind, i), mat, 1);
      mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, x));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      x += kind === 'child' ? 1.05 : 1.35;
    });
    x += 0.35;
  }
  controls.target.set(0, 0.9, x / 2);
  camera.position.set(3.4, 1.35, x / 2);
  return (_dt, t) => {
    time.value = t;
  };
};

scenes.fences = () => {
  road.visible = false;
  (ground.material as THREE.MeshStandardMaterial).color.set(0x8e9290);
  const metalMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.68, metalness: 0.16 });
  const woodMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92 });
  const stoneMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.97 });
  const toward = new THREE.Vector3(0, 0, 1);
  const place = (geom: THREE.BufferGeometry, mat: THREE.Material, matrices: THREE.Matrix4[]) => {
    if (!matrices.length) return;
    const mesh = new THREE.InstancedMesh(geom, mat, matrices.length);
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  const run = (x0: number, x1: number, z: number, step: number, kind: 'metal' | 'wood' | 'stone') => {
    const posts: THREE.Matrix4[][] = [[], [], []];
    const spans: THREE.Matrix4[][] = [[], [], [], []];
    let n = 0;
    for (let x = x0; x <= x1 + 1e-3; x += step) {
      if (kind !== 'stone') {
        const bucket = kind === 'metal' ? posts[0] : posts[n % 3];
        bucket.push(fencePost(new THREE.Vector3(x, 0, z), toward));
      }
      if (n > 0) {
        const along = new THREE.Vector3(step, 0, 0);
        const mid = new THREE.Vector3(x - step / 2, 0, z);
        spans[kind === 'stone' ? (n - 1) % 4 : 0].push(fenceSpan(mid, along, toward, kind === 'stone' ? step / 2 : step));
      }
      n++;
    }
    if (kind === 'metal') {
      place(guardrailPost(), metalMat, posts[0]);
      place(guardrailBeam(), metalMat, spans[0]);
    } else if (kind === 'wood') {
      posts.forEach((list, variant) => place(woodPost(variant), woodMat, list));
      place(woodRails(), woodMat, spans[0]);
    } else {
      spans.forEach((list, variant) => place(stoneWall(variant), stoneMat, list));
    }
  };
  run(-5.2, 0.8, 0, 2, 'metal');
  run(2.4, 7.4, 0, 2, 'wood');
  run(9, 15, 0, 2, 'stone');
  const crowd = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.78 });
  const people: Array<[SpectatorKind, number, number]> = [
    ['man', 0, -4.2],
    ['woman', 1, -2.4],
    ['elder', 0, -0.6],
    ['child', 1, 10],
    ['woman', 2, 12.2],
  ];
  const face = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
  for (const [kind, look, x] of people) {
    const mesh = new THREE.InstancedMesh(buildSpectator(kind, look), crowd, 1);
    mesh.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3(x, 0, -1.25), face, new THREE.Vector3(1, 1, 1)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  controls.target.set(4.6, 0.6, 0);
  camera.position.set(4.6, 1.7, 7.4);
  return () => undefined;
};

/** Every kind of retaining-wall stone (routes/stone.ts), one short wall each, two rows. */
scenes.walls = () => {
  const runs: WallRun[] = WALL_STONES.map((_, i) => {
    const x0 = -21 + (i % 6) * 7.2;
    const z = i < 6 ? -9 : 0;
    return {
      kind: 'cut',
      tier: 0,
      seed: i * 97 + 5,
      bend: i,
      nodes: Array.from({ length: 4 }, (_n, k) => ({ x: x0 + k * 2, z, nx: 0, nz: 1, top: 3.2, low: 0, base: -0.4, depth: 2, lip: NaN, lipY: NaN, tight: 0 })),
    };
  });
  const walls = buildRetainingWalls(new RetainingWalls(runs), () => [0.12, 0.25, 0.06], (bend) => WALL_STONES[bend]);
  scene.add(walls.group);
  controls.target.set(0, 1.5, -4);
  camera.position.set(0, 8, 26);
  return () => walls.update(camera.position);
};

scenes.hotel = () => {
  const batch = new StaticBatch();
  batch.add(alpineHotel(), new THREE.Matrix4());
  scene.add(batch.build('hotel'));
  ground.scale.set(1.4, 1, 1.4);
  controls.target.set(0, 4.6, -1);
  camera.position.set(34, 13, -18);
  return () => undefined;
};

scenes.modern = () => {
  const batch = new StaticBatch();
  batch.add(modernHotel(), new THREE.Matrix4());
  scene.add(batch.build('modern-hotel'));
  ground.scale.set(0.5, 1, 0.5);
  (ground.material as THREE.MeshStandardMaterial).color.set(0x8d928c);
  controls.target.set(1.4, 3.4, -0.4);
  camera.position.set(16, 8.5, -12);
  return () => undefined;
};

scenes.restaurant = () => {
  const batch = new StaticBatch();
  batch.add(alpineRestaurant('wood'), new THREE.Matrix4());
  scene.add(batch.build('restaurant'));
  ground.scale.set(0.55, 1, 0.55);
  (ground.material as THREE.MeshStandardMaterial).color.set(0x8d928c);
  controls.target.set(0.6, 2.8, 0.2);
  camera.position.set(15, 9.5, 13);
  return () => undefined;
};

scenes.waterfront = () => {
  const batch = new StaticBatch();
  batch.add(pier(14, 2.4), new THREE.Matrix4().makeTranslation(-8, 0, 6));
  BOAT_KINDS.forEach((kind, i) => batch.add(boat(kind), new THREE.Matrix4().makeTranslation(i * 8 - 8, 0.2, -4)));
  batch.add(parkedMotorhome(), new THREE.Matrix4().makeTranslation(-4, 0, 10));
  batch.add(motorcycle(true), new THREE.Matrix4().makeTranslation(8, 0, 6));
  scene.add(batch.build('waterfront'));
  return () => undefined;
};

scenes.organizer = () => {
  const liveries = [ORGANIZER_PAINT.career, ORGANIZER_PAINT.hillclimb];
  const body = new InstancedModel(organizerCar(), liveries.length);
  const wheels = new InstancedModel(organizerWheel(), liveries.length * 4);
  scene.add(body.group, wheels.group);
  const mats = Array.from({ length: 4 }, () => new THREE.Matrix4());
  const bases = liveries.map((paint, i) => {
    const base = new THREE.Matrix4().makeTranslation(0, 0, (i - 0.5) * 3.4);
    body.setTint(i, 'paint', paint);
    body.setMatrix(i, base);
    wheelMatrices(ESTATE_SPEC, base, 0, mats);
    mats.forEach((m, k) => wheels.setMatrix(i * 4 + k, m));
    return base;
  });
  body.count = bases.length;
  wheels.count = bases.length * 4;
  body.commit();
  wheels.commit();
  controls.target.set(0, 1, 0);
  camera.position.set(6.5, 3.2, 5.5);
  return () => undefined;
};

/** European/Italian traffic signs from the reference sheet (canvas faces + posts). */
scenes.signs = () => {
  scene.add(buildSignCatalog());
  (ground.material as THREE.MeshStandardMaterial).color.set(0x9a9da0);
  road.visible = false;
  controls.target.set(0, 1.55, 3.0);
  camera.position.set(0, 11, 13.5);
  camera.fov = 52;
  camera.updateProjectionMatrix();
  return () => undefined;
};

/**
 * Desert canyon valley: the look wished for the Desert maps (a ride on the floor of a canyon, huge
 * rock walls on both sides, the desert rock models standing on the floor and an arch over the road).
 * The walls are the Blender cliff faces scaled up and tinted rust. /preview.html?scene=canyon&view=valley|arch|rim
 */
scenes.canyon = () => {
  const view = params.get('view') ?? 'valley';
  const rim = view === 'rim';
  void preloadPropAssets().then(() => build());
  const rust: [number, number, number] = [1.75, 0.8, 0.5];
  const rockMat = skyLit(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const tinted = (name: string, tint: [number, number, number]) => {
    const g = propAsset(name)?.clone();
    if (!g) return null;
    const c = g.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < c.count; i++) c.setXYZ(i, Math.min(1, c.getX(i) * tint[0]), Math.min(1, c.getY(i) * tint[1]), Math.min(1, c.getZ(i) * tint[2]));
    g.computeBoundingBox();
    return g;
  };
  (ground.material as THREE.MeshStandardMaterial).color.set(0xc98d54);
  (ground.geometry as THREE.PlaneGeometry).dispose();
  ground.geometry = new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2);
  road.geometry.dispose();
  road.geometry = new THREE.PlaneGeometry(3000, 7.6).rotateX(-Math.PI / 2);
  const place = (g: THREE.BufferGeometry | null, x: number, y: number, z: number, scale: number, yaw: number, tint?: boolean) => {
    if (!g) return;
    const m = new THREE.Mesh(g, rockMat);
    m.position.set(x, y, z);
    m.scale.setScalar(scale);
    m.rotation.y = yaw;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    void tint;
  };
  function build() {
    const cliffs = PROP_MODELS.cliffs.map((n) => tinted(n, rust));
    const paleCliffs = PROP_MODELS.cliffs.map((n) => tinted(n, [1.9, 0.95, 0.6]));
    // Three tiers of wall on each side, taller and further back, so the valley reads as deep.
    const tiers = rim
      ? [{ d: 150, s: 4, step: 62 }, { d: 260, s: 7, step: 100 }]
      : [{ d: 48, s: 6, step: 85 }, { d: 100, s: 11, step: 150 }, { d: 190, s: 19, step: 250 }];
    for (const side of [-1, 1]) {
      tiers.forEach((t, ti) => {
        for (let x = -900; x < 900; x += t.step * (0.85 + rnd() * 0.3)) {
          const set = (ti % 2 ? paleCliffs : cliffs);
          place(set[Math.floor(rnd() * 3)], x, 0, side * (t.d + rnd() * 18), t.s * (0.9 + rnd() * 0.25), side < 0 ? 0 : Math.PI);
        }
      });
    }
    // Rock towers and arches standing on the floor.
    const names = PROP_MODELS.desert.filter((n) => n !== 'desert_rubble' && n !== 'desert_stones');
    for (const side of [-1, 1]) {
      for (let x = -300; x < 480; x += 45 + rnd() * 70) {
        place(tinted(names[Math.floor(rnd() * names.length)], [1.25, 0.9, 0.75]), x, 0, side * (22 + rnd() * 18), 1.1 + rnd() * 1.3, rnd() * 6.28);
      }
    }
    // Boulders and rubble along the foot of the walls and at the roadside.
    for (const side of [-1, 1]) {
      for (let x = -300; x < 400; x += 9 + rnd() * 16) {
        const near = rnd() < 0.5;
        place(tinted(PROP_MODELS.boulders[Math.floor(rnd() * 5)], [1.9, 0.95, 0.55]), x, 0, side * (near ? 7 + rnd() * 10 : 40 + rnd() * 25), near ? 0.8 + rnd() * 0.9 : 2 + rnd() * 2.5, rnd() * 6.28);
      }
    }
    for (let x = -200; x < 300; x += 40 + rnd() * 60) place(propAsset('desert_rubble'), x, 0, (rnd() < 0.5 ? -1 : 1) * (12 + rnd() * 20), 1.6, rnd() * 6.28);
    // The arch over the road (29.5 m wide, 15 m tall at scale 1).
    if (view === 'arch') place(tinted(PROP_MODELS.desertArch[0], [1.2, 0.9, 0.7]), 75, 0, 0, 1.6, Math.PI / 2);
  }
  const kits = [
    { jersey: '#e94e1b', helmet: '#e94e1b' }, { jersey: '#1f5fbf', helmet: '#ffffff' }, { jersey: '#ffcd1f', helmet: '#1d1d1f' },
    { jersey: '#ffffff', helmet: '#ffffff' }, { jersey: '#2fa84f', helmet: '#2fa84f' }, { jersey: '#c8102e', helmet: '#1d1d1f' },
  ];
  const riders = new RiderRenderer(6);
  riders.setColors(kits.map((k, i) => ({ ...DEFAULT_COLORS, ...k, bike: BRANDS[i % BRANDS.length].id })));
  scene.add(riders.group);
  const slot = [[0, 0.7], [0, -0.7], [2.3, 0.7], [2.3, -0.7], [4.6, 0.7], [4.6, -0.7]];
  const poses: RiderPose[] = slot.map(([x, z]) => ({ x: -x, y: 0, z, tx: 1, tz: 0, grade: 0, crank: 0, wheel: 0, effort: 0.5, visible: true }));
  camera.fov = Number(params.get('fov') ?? 68);
  camera.updateProjectionMatrix();
  if (view === 'arch') { camera.position.set(-14, 2.6, 3.2); controls.target.set(40, 6, 0); }
  else if (rim) { camera.position.set(-12, 2.8, 4.5); controls.target.set(40, 14, -10); }
  else { camera.position.set(-13, 2.4, 2.6); controls.target.set(60, 17, -2); }
  return (dt) => {
    for (const p of poses) { p.crank += dt * 9.4; p.wheel += dt * 9.4 * 0.9; }
    riders.update(poses, camera.position);
  };
};

const name = params.get('scene') ?? 'riders';
const update = (scenes[name] ?? scenes.riders)();

let paused = params.has('still');
const api = {
  cam(x: number, y: number, z: number, lx = 0, ly = 0.8, lz = 0) {
    camera.position.set(x, y, z);
    controls.target.set(lx, ly, lz);
    controls.update();
  },
  pause(p = true) {
    paused = p;
  },
  /** Riders scene: hold the crank at `a` radians, or pedal again with no argument. */
  crank(a = NaN) {
    fixedCrank = a;
  },
  scene,
  camera,
  graphics,
};
(window as unknown as { preview: typeof api }).preview = api;

function resize() {
  graphics.resize();
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
let t = 0;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!paused) {
    t += dt;
    update(dt, t);
  }
  controls.update();
  atmosphere.update(camera, controls.target);
  graphics.renderer.info.autoReset = false;
  graphics.renderer.info.reset();
  graphics.render(dt);
  hud.textContent = `${name}  calls ${graphics.renderer.info.render.calls}  tris ${graphics.renderer.info.render.triangles}`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
