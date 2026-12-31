import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Atmosphere, ATMOSPHERES, type TimeOfDay } from '../world/atmosphere';
import { Graphics, QUALITY } from '../world/graphics';
import { InstancedModel, StaticBatch } from '../world/batch';
import { building, PALETTES, type BuildingKind } from '../world/buildings';
import { landmarkModels } from '../world/routeLandmarks';
import { houseLook, type LookName } from '../world/houseLooks';
import { BRANDS } from '../world/bikes';
import { buildCar, buildCarWheel, CAR_SPECS, ESTATE_SPEC, wheelMatrices } from '../world/cars';
import { RiderRenderer, DEFAULT_COLORS, type RiderColors, type RiderPose } from '../world/riders';
import { LEAD_COLORS, wearLead, type LeadId } from '../career/jerseys';
import { DRAWN_KITS, TEAMS, teamKit } from '../career/teams';
import { DEFAULT_KIT, PLAYER_KITS, wearPlayerKit } from '../game/playerKits';
import { GLASSES } from '../world/glasses';
import { HELMETS } from '../world/helmets';
import { buildFrame, buildLens, glassesTints } from '../world/riderGlasses';
import { buildHelmet } from '../world/riderHelmet';
import { GLASSES_SHOT, HELMET_SHOT, meshes, modelPicture, tint } from './modelPicture';
import { uploadKits } from '../world/kitTextures';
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
import { standScene } from './standScene';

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

/** Every drawn team kit, baked images on the game's riders. `&lod=1|2` far models, `&team=<id>` one team, `&own` the player's own jerseys instead, `&leaders` the leaders'. */
scenes.kits = () => {
  const only = params.get('team');
  const looks: { id: string; colors: () => RiderColors }[] = params.has('own')
    ? PLAYER_KITS.map((k) => ({ id: k.id, colors: () => wearPlayerKit(DEFAULT_COLORS, k.id) }))
    : params.has('leaders')
    ? (Object.keys(LEAD_COLORS) as LeadId[]).map((id) => ({ id, colors: () => wearLead(DEFAULT_COLORS, id) }))
    : TEAMS.filter((t) => DRAWN_KITS.has(t.id)).map((t) => ({ id: t.id, colors: () => teamKit(t) }));
  const teams = looks.filter((l) => !only || l.id === only);
  const riders = new RiderRenderer(teams.length);
  riders.setColors(teams.map((t) => t.colors()));
  scene.add(riders.group);
  const poses: RiderPose[] = teams.map((_, i) => ({
    x: only ? 0 : -Math.floor(i / 5) * 2.4, y: 0, z: only ? 0 : ((i % 5) - 2) * 1.1, tx: 1, tz: 0, grade: 0, crank: i, wheel: 0, effort: 0, visible: true,
  }));
  const lod = params.get('lod');
  const far = lod === '1' ? new THREE.Vector3(50, 0, 0) : lod === '2' ? new THREE.Vector3(1e5, 0, 0) : undefined;
  return (dt) => {
    for (const p of poses) {
      if (isNaN(fixedCrank)) p.crank += dt * 9.4;
      else p.crank = fixedCrank;
    }
    uploadKits(graphics.renderer);
    riders.update(poses, far ?? camera.position);
  };
};

/**
 * A rider in each of `looks`, side by side, in the shoes of the game. `&lod=1|2` far models. `&bake` sends the
 * pictures for the Bike and kit page to `node scripts/kits/bake.mjs glasses` (or `helmets`), which prints the address.
 */
function lineUp(looks: Partial<RiderColors>[], pictures: () => [string, HTMLCanvasElement][]): (dt: number) => void {
  const riders = new RiderRenderer(looks.length);
  riders.setColors(looks.map((look) => ({ ...wearPlayerKit(DEFAULT_COLORS, DEFAULT_KIT.id), ...look })));
  scene.add(riders.group);
  const poses: RiderPose[] = looks.map((_, i) => ({ x: 0, y: 0, z: (i - (looks.length - 1) / 2) * 0.62, tx: 1, tz: 0, grade: 0, crank: 0.4 + i, wheel: 0, effort: 0, visible: true }));
  const lod = params.get('lod');
  const far = lod === '1' ? new THREE.Vector3(50, 0, 0) : lod === '2' ? new THREE.Vector3(1e5, 0, 0) : undefined;
  camera.position.set(3.4, 1.6, 0.9);
  controls.target.set(0.2, 1.25, 0);
  if (params.has('bake')) void bake(pictures());
  return () => {
    uploadKits(graphics.renderer);
    riders.update(poses, far ?? camera.position);
  };
}
/** Each pair. `&frame=c8202f` and `&lens=2f8f4e` paint them. */
scenes.glasses = () => {
  const [glassesFrame, glassesLens] = ['frame', 'lens'].map((key) => (params.has(key) ? `#${params.get(key)}` : undefined));
  return lineUp(GLASSES.map((g) => ({ glasses: g.id, glassesFrame, glassesLens })), () => GLASSES.map((g) => {
    const model = meshes([...buildLens(g.id, 0), ...buildFrame(g.id)]);
    for (const [slot, color] of Object.entries(glassesTints(g.id))) tint(model, slot, color);
    return [g.id, modelPicture(graphics.renderer, scene, model, GLASSES_SHOT)];
  }));
};
/** Each helmet. `&color=c8202f` paints them. */
scenes.helmets = () =>
  lineUp(HELMETS.map((h) => ({ helmetModel: h.id, helmet: `#${params.get('color') ?? 'f3f2f0'}` })), () => HELMETS.map((h) => {
    const model = meshes(buildHelmet(h.id, 0));
    tint(model, 'helmet', '#f3f2f0');
    return [h.id, modelPicture(graphics.renderer, scene, model, HELMET_SHOT)];
  }));

async function bake(pictures: [string, HTMLCanvasElement][]): Promise<void> {
  for (const [name, picture] of pictures) {
    const body = await new Promise<Blob | null>((done) => picture.toBlob(done, 'image/webp', 0.92));
    await fetch(`/kits-bake?name=${name}`, { method: 'POST', body });
  }
  await fetch('/kits-bake?name=done', { method: 'POST' });
  document.title = 'Baked';
}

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

// The real routes' own landmarks in a row (routeLandmarks.ts); `n=<number>` one alone.
scenes.landmarks = () => {
  const batch = new StaticBatch();
  const all = landmarkModels();
  const list = params.has('n') ? [all[Number(params.get('n'))]] : all;
  let x = 0, tall = 0;
  for (const { building: b } of list) {
    batch.add(b.model, new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(x + b.w / 2, 0, -12));
    x += b.w + 6;
    tall = Math.max(tall, b.h);
  }
  scene.add(batch.build('landmarks'));
  ground.scale.set(4, 1, 4);
  controls.target.set(x / 2, tall * 0.42, -12);
  camera.position.set(x / 2 + Math.max(x, tall) * 0.45, tall * 0.5, Math.max(x * 0.75, tall * 1.25));
  return () => undefined;
};

scenes.buildings = () => {
  const kinds: BuildingKind[] = (params.get('kinds')?.split(',') as BuildingKind[]) ?? ['cottage', 'house', 'gablefront', 'modern', 'townhouse', 'shop', 'farmhouse', 'adobe', 'villa', 'duplex', 'apartment', 'tower', 'garage', 'garage2', 'barn', 'silo', 'church'];
  // `look=<name>`: a region's own houses and colours (houseLooks.ts).
  const look = houseLook(params.get('look') as LookName);
  const pal = look?.palette ?? PALETTES[(params.get('pal') as keyof typeof PALETTES) || 'alpine'];
  const batch = new StaticBatch();
  const variant = Number(params.get('v') ?? 0);
  let x = 0;
  kinds.forEach((kind, i) => {
    const b = building(kind, variant);
    const m = new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(x + b.w / 2, 0, -12);
    x += b.w + 4;
    const own = look?.walls?.[kind];
    batch.add(b.model, m, { wall: own ? own[i % own.length] : pal.walls[i % pal.walls.length], roof: pal.roofs[i % pal.roofs.length], accent: pal.accents[i % pal.accents.length] });
  });
  scene.add(batch.build('buildings'));
  ground.scale.set(4, 1, 4);
  // The whole row in the picture, seen from the road.
  controls.target.set(x / 2, 4, -12);
  camera.position.set(x / 2 + x * 0.22, 9, 6 + x * 0.55);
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
 * The walls are the Blender cliff faces scaled up and tinted rust; every rock model is tinted to the
 * same average colour as the walls. Nothing overlaps: walls sit side by side by their real width,
 * each tier starts behind the back of the one in front, and rocks are placed on free ground only.
 * /preview.html?scene=canyon&view=valley|arch|rim&time=golden&wall=1  (`wall` scales the wall distance)
 */
scenes.canyon = () => {
  const view = params.get('view') ?? 'valley';
  const rim = view === 'rim';
  const wall = Number(params.get('wall') ?? 1);
  void preloadPropAssets().then(() => build());
  const rust: [number, number, number] = [1.75, 0.8, 0.5];
  const rockMat = skyLit(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const mean = (g: THREE.BufferGeometry) => {
    const c = g.getAttribute('color') as THREE.BufferAttribute;
    let r = 0, gg = 0, b = 0;
    for (let i = 0; i < c.count; i++) { r += c.getX(i); gg += c.getY(i); b += c.getZ(i); }
    return [r / c.count, gg / c.count, b / c.count] as const;
  };
  const tintBy = (g: THREE.BufferGeometry, tint: readonly number[]) => {
    const c = g.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < c.count; i++) c.setXYZ(i, Math.min(1, c.getX(i) * tint[0]), Math.min(1, c.getY(i) * tint[1]), Math.min(1, c.getZ(i) * tint[2]));
    g.computeBoundingBox();
    return g;
  };
  const model = (name: string) => propAsset(name)?.clone() ?? null;
  const wallModel = (name: string, tint: readonly number[]) => { const g = model(name); return g ? tintBy(g, tint) : null; };
  (ground.material as THREE.MeshStandardMaterial).color.set(0xc98d54);
  ground.geometry.dispose();
  ground.geometry = new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2);
  road.geometry.dispose();
  road.geometry = new THREE.PlaneGeometry(3000, 7.6).rotateX(-Math.PI / 2);
  const ROAD_HALF = 3.8;
  /** Footprints already taken on the ground (circles in x, z), so nothing is placed on top of anything else. */
  const taken: { x: number; z: number; r: number }[] = [];
  const free = (x: number, z: number, r: number) => taken.every((t) => Math.hypot(t.x - x, t.z - z) >= t.r + r);
  const put = (g: THREE.BufferGeometry, x: number, z: number, scale: number, yaw: number) => {
    const m = new THREE.Mesh(g, rockMat);
    m.position.set(x, 0, z);
    m.scale.setScalar(scale);
    m.rotation.y = yaw;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  };
  /** A rock on free ground between zMin and zMax from the road (either side); null if nothing fits after a few tries. */
  const rock = (g: THREE.BufferGeometry | null, xMin: number, xMax: number, zMin: number, zMax: number, sMin: number, sMax: number) => {
    if (!g) return;
    const b = g.boundingBox!;
    for (let k = 0; k < 14; k++) {
      const s = sMin + rnd() * (sMax - sMin), side = rnd() < 0.5 ? -1 : 1;
      const x = xMin + rnd() * (xMax - xMin), z = side * (zMin + rnd() * (zMax - zMin));
      const r = (Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2) * s * 0.9;
      if (Math.abs(z) - r < ROAD_HALF + 2 || !free(x, z, r)) continue;
      taken.push({ x, z, r });
      put(g, x, z, s, rnd() * 6.28);
      return;
    }
  };
  function build() {
    const rustWalls = PROP_MODELS.cliffs.map((n) => wallModel(n, rust));
    const paleWalls = PROP_MODELS.cliffs.map((n) => wallModel(n, [1.9, 0.95, 0.6]));
    // The colour every rock must have: the average of the rust walls. Each model is scaled channel by channel to it.
    const wallMean = [0, 0, 0];
    for (const g of rustWalls) if (g) mean(g).forEach((v, i) => (wallMean[i] += v / 3));
    const matched = (name: string) => { const g = model(name); if (!g) return null; const m = mean(g); return tintBy(g, wallMean.map((v, i) => v / m[i])); };
    // Tiers of wall on each side. A cliff face has its front at z = 0 and its body 8 m (at scale 1) behind it, so each
    // tier starts a few metres behind the back of the one in front: no wall overlaps another.
    const specs = rim ? [{ d: 90, s: 3.5 }, { d: 0, s: 6 }] : [{ d: 36, s: 5 }, { d: 0, s: 9 }, { d: 0, s: 15 }];
    specs[0].d *= wall;
    for (let i = 1; i < specs.length; i++) specs[i].d = specs[i - 1].d + 8.4 * specs[i - 1].s + 4;
    for (const side of [-1, 1]) {
      specs.forEach((t, ti) => {
        const set = ti % 2 ? paleWalls : rustWalls;
        for (let x = -900; x < 900; ) {
          const g = set[Math.floor(rnd() * 3)];
          if (!g) break;
          const s = t.s * (0.92 + rnd() * 0.16), w = (g.boundingBox!.max.x - g.boundingBox!.min.x) * s;
          put(g, x + w / 2, side * t.d, s, side < 0 ? 0 : Math.PI);
          x += w + 0.5 + rnd() * 2;
        }
      });
    }
    // The arch over the road keeps its own clear ground: 29.5 m across at scale 1.1 leaves the legs inside the first wall.
    if (view === 'arch') {
      const g = matched(PROP_MODELS.desertArch[0]);
      if (g) { put(g, 75, 0, 1.1, Math.PI / 2); taken.push({ x: 75, z: 0, r: 22 }); }
    }
    const floor = specs[0].d - 6; // rocks stay in front of the first wall
    const names = PROP_MODELS.desert.filter((n) => n !== 'desert_rubble' && n !== 'desert_stones');
    const towers = names.map(matched);
    for (let i = 0; i < 70; i++) rock(towers[Math.floor(rnd() * towers.length)], -300, 480, 11, floor, 1.2, 2.4);
    const boulders = PROP_MODELS.boulders.map(matched);
    for (let i = 0; i < 90; i++) rock(boulders[Math.floor(rnd() * 5)], -300, 400, 7, floor, 0.8, 2.2);
    const rubble = matched('desert_rubble');
    for (let i = 0; i < 12; i++) rock(rubble, -200, 300, 12, floor, 1.2, 1.6);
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

/** Seated and out of the saddle side by side, with buttons for the view and the speed (standScene.ts). */
scenes.stand = () => standScene({ scene, camera, controls, renderer: graphics.renderer, atmosphere, params, hud });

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
