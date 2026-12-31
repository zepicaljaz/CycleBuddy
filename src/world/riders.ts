import * as THREE from 'three';
import { InstancedModel, markRange, prepare, type Prepared } from './batch';
import { BB, BRANDS, brandAtlas, brandSpec, buildBike, crankModel, CRANK, decalColor, FRONT_AXLE, REAR_AXLE, type BikeBrand } from './bikes';
import { kitLayer, kitMaterials, kitVersion, wearKits } from './kitTextures';
import { GLASSES, wornGlasses, type GlassesId } from './glasses';
import { HELMETS, wornHelmet, type HelmetId } from './helmets';
import { buildBody, FOOT_Z, headTransform, HIP, LEG_Z, SHIN, THIGH } from './riderBody';
import { buildKitJersey, buildKitShorts } from './riderCloth';
import { buildFrame, buildLens, farLens, glassesTints } from './riderGlasses';
import { buildHelmet, farHelmet } from './riderHelmet';
import { buildHips, hipMaterials, HipPose, THIGH_REST } from './riderHips';
import { buildShoe } from './riderShoe';
import type { Model } from './materials';
import { ankleAt, BoneRows, commitBones, MAX_STANDING, skinned, standLean, standMaterials, StandPose, standToes, writeBones } from './riderStand';

export interface RiderColors {
  jersey: string;
  jerseyAccent: string;
  shorts: string;
  /** Its colour. Which helmet it is: `helmetModel`. */
  helmet: string;
  frame: string;
  wheels: string;
  shoes: string;
  skin: string;
  /** Drawn kit (a team id, a leader's jersey, or one of the player's own in game/playerKits.ts) over jersey, stripe and shorts. Those stay as the colours until it has loaded. */
  kit?: string;
  /** Mountains jersey dots, for the plain jersey. Absent on every other kit. */
  polka?: string;
  /** The brand's name on the frame. Unset: a colour that reads on the frame. */
  frameText?: string;
  /** Frame brand. Cosmetic only. */
  bike: BikeBrand;
  /** Wheel brand. Cosmetic only, chosen apart from the frame. Defaults to the frame. */
  wheelBrand?: BikeBrand;
  /** Which glasses. Unset: the first pair (`wornGlasses`). */
  glasses?: GlassesId;
  /** Colours of their frame and lens. Unset: the pair's own. */
  glassesFrame?: string;
  glassesLens?: string;
  /** Which helmet. Unset: the first one (`wornHelmet`). */
  helmetModel?: HelmetId;
}

export const DEFAULT_COLORS: RiderColors = {
  jersey: '#1fa39a',
  jerseyAccent: '#ffffff',
  shorts: '#1b1f27',
  helmet: '#f4f4f4',
  frame: '#e2412e',
  wheels: '#20232a',
  shoes: '#f4f4f4',
  skin: '#e0b48f',
  bike: 'montvar',
  wheelBrand: 'montvar',
};

export interface RiderPose {
  x: number;
  y: number;
  z: number;
  /** Unit direction of travel in XZ. */
  tx: number;
  tz: number;
  grade: number;
  /** Crank angle in radians. */
  crank: number;
  /** Wheel rotation in radians. */
  wheel: number;
  /** 0..1 how much the rider is standing / rocking (climbing efforts). */
  effort: number;
  /** 0 in the saddle .. 1 out of it, dancing on the pedals (riderStand.ts). Ramp it over about half a second. */
  stand?: number;
  visible: boolean;
  /** First person: draw the bike and hide the body, so the bars stay in frame. */
  cockpit?: boolean;
  /** Gold ring on the road under the player's bike, used in a race. */
  mark?: boolean;
  /** Coloured ring under a teammate or a classification leader. */
  ring?: 'team' | 'yellow' | 'green' | 'polka' | 'pink' | 'red';
}

/**
 * Riders closer than this to the camera get the detailed models, up to NEAR_MAX of them.
 * Perf: was 30 m and 16 riders. A detailed rider is ~30k triangles (drawn twice with its shadow),
 * the mid model ~6.7k; past ~15 m behind a bunch the mid model looks the same at chase-camera size.
 * In a 20-rider bunch (chase camera) 16 riders were detailed; now 8, about 0.2 ms a frame less.
 */
const NEAR = 15;
const NEAR_MAX = 8;
/** Beyond this, the far models. */
const MID = 70;

interface Look {
  brand: number;
  wheel: number;
  /** Index in GLASSES. */
  glasses: number;
  /** Its lens in `LodSet.lenses`: in the pair's own coat, or the plain one in a chosen colour. */
  lens: number;
  /** Index in HELMETS. */
  helmet: number;
  /** Wears a drawn kit; its layer is in `tint.kit`. */
  kit: boolean;
  tint: Record<string, THREE.Color>;
  decal: THREE.Color;
}

function lookFor(rc: RiderColors): Look {
  const spec = brandSpec(rc.bike);
  const wheels = brandSpec(rc.wheelBrand ?? rc.bike);
  const c = (hex: string) => new THREE.Color(hex);
  const layer = kitLayer(rc.kit);
  const glasses = GLASSES.indexOf(wornGlasses(rc.glasses));
  return {
    kit: layer >= 0,
    glasses,
    lens: glasses * 2 + (rc.glassesLens ? 1 : 0),
    helmet: HELMETS.indexOf(wornHelmet(rc.helmetModel)),
    brand: Math.max(0, BRANDS.indexOf(spec)),
    wheel: Math.max(0, BRANDS.indexOf(wheels)),
    tint: {
      jersey: c(rc.jersey),
      jerseyAccent: c(rc.jerseyAccent),
      shorts: c(rc.shorts),
      helmet: c(rc.helmet),
      skin: c(rc.skin),
      shoes: c(rc.shoes),
      socks: c(rc.shoes).lerp(c('#ffffff'), 0.35),
      frame: c(rc.frame),
      wheels: c(rc.wheels),
      bottle: c(rc.jersey),
      crank: c(spec.crank),
      ...glassesTints(rc.glasses, rc.glassesFrame, rc.glassesLens),
      kit: new THREE.Color(Math.max(0, layer), 0, 0),
    },
    decal: c(rc.frameText ?? decalColor(rc.frame, rc.jerseyAccent)),
  };
}

/** One instanced model filled from scratch each frame, re-tinting a slot only when its rider changes. */
class Layer {
  n = 0;
  private owner: Int32Array;
  private slots: string[];

  constructor(readonly model: InstancedModel) {
    this.owner = new Int32Array(model.capacity).fill(-1);
    this.slots = [...new Set(model.meshes.map((m) => m.tint).filter((t): t is string => !!t))];
  }

  put(rider: number, m: THREE.Matrix4, look: Look): void {
    const k = this.n++;
    this.model.setMatrix(k, m);
    if (this.owner[k] === rider) return;
    this.owner[k] = rider;
    for (const s of this.slots) this.model.setTint(k, s, look.tint[s]);
  }

  invalidate(): void {
    this.owner.fill(-1);
  }

  finish(): void {
    this.model.count = this.n;
    this.model.commit();
    this.n = 0;
  }
}

/** Pelvis and thighs: one skinned piece per rider, bent at each hip by that thigh's rotation. */
class HipLayer extends Layer {
  private readonly pose: HipPose;

  constructor(model: InstancedModel) {
    super(model);
    this.pose = new HipPose(model);
  }

  putHips(rider: number, m: THREE.Matrix4, look: Look, left: THREE.Quaternion, right: THREE.Quaternion): void {
    this.pose.set(this.n, left, right);
    this.put(rider, m, look);
  }

  finish(): void {
    this.pose.commit(this.n);
    super.finish();
  }
}

/** Part of the upper body of riders out of the saddle: each follows its own row of bones. */
class StandLayer extends Layer {
  private readonly rows: BoneRows;

  constructor(model: InstancedModel) {
    super(model);
    this.rows = new BoneRows(model);
  }

  putStanding(rider: number, m: THREE.Matrix4, look: Look, row: number): void {
    this.rows.set(this.n, row);
    this.put(rider, m, look);
  }

  finish(): void {
    this.rows.commit(this.n);
    super.finish();
  }
}

/** Down-tube logos for one brand, coloured per rider. */
class DecalLayer {
  n = 0;
  readonly mesh: THREE.InstancedMesh;
  private owner: Int32Array;

  constructor(geom: THREE.BufferGeometry, mat: THREE.Material, capacity: number) {
    this.mesh = new THREE.InstancedMesh(geom, mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 1;
    this.owner = new Int32Array(capacity).fill(-1);
    for (let i = 0; i < capacity; i++) this.mesh.setColorAt(i, new THREE.Color(1, 1, 1));
  }

  put(rider: number, m: THREE.Matrix4, look: Look): void {
    const k = this.n++;
    this.mesh.setMatrixAt(k, m);
    if (this.owner[k] === rider) return;
    this.owner[k] = rider;
    this.mesh.setColorAt(k, look.decal);
    this.colorDirty = true;
  }

  private colorDirty = true;

  invalidate(): void {
    this.owner.fill(-1);
  }

  finish(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n > 0) {
      markRange(this.mesh.instanceMatrix, this.n * 16);
      if (this.colorDirty && this.mesh.instanceColor) markRange(this.mesh.instanceColor, this.n * 3);
      this.colorDirty = false;
    }
    this.n = 0;
  }
}

interface LodSet {
  /** All of the upper body but the jersey. */
  body: Layer;
  /** Plain jersey and shorts, and the drawn team kits. A rider wears one or the other. */
  jersey: Layer;
  shorts: HipLayer;
  kitJersey: Layer;
  kitShorts: HipLayer;
  /** Red circles, only for the mountains jersey. */
  polka: Layer;
  /** The same upper body for riders out of the saddle. */
  standing: { body: StandLayer; jersey: StandLayer; kitJersey: StandLayer; polka: StandLayer };
  /** Bare thighs to the knee. */
  thighs: HipLayer;
  shin: Layer;
  /** Left and right shoe with its pedal. */
  foot: [Layer, Layer];
  /** On the head whether the rider sits or stands. Frames per pair, close up only. */
  glasses: Layer[];
  /** Two per pair (`Look.lens`). Far away one for all. */
  lenses: Layer[];
  /** Per helmet, on the head like the glasses, made when somebody first wears it (`fetchHelmets`). Far away one for all. */
  helmets: (Layer | undefined)[];
  crank: Layer;
  /** Per brand. */
  frame: Layer[];
  wheel: Layer[];
  /** Every layer above. */
  all: Layer[];
}

/** Helmets already built, at both near levels: the next world and the next pick have them at once. */
const helmetModels = new Map<string, Prepared>();
function helmetModel(k: number, detail: 0 | 1): Prepared {
  const key = `${HELMETS[k].id}${detail}`;
  let model = helmetModels.get(key);
  if (!model) helmetModels.set(key, (model = prepare(onRider(buildHelmet(HELMETS[k].id, detail)))));
  return model;
}
/** A model made in the head's own frame, moved to where the head is on the rider. */
function onRider(model: Model): Model {
  for (const part of model) part.geom.applyMatrix4(headTransform());
  return model;
}

/**
 * One frame is not enough: the shadow pass of a world's first frame runs before three.js has counted the
 * lights, and compiles its shaders again on the next. A weak computer draws shadows every other frame.
 */
const WARM_FRAMES = 4;
/** Shrinks a model to nothing. */
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * All riders (AI + player). Each brand and level of detail is a set of InstancedMeshes,
 * filled each frame with only the riders that use it.
 */
export class RiderRenderer {
  readonly group = new THREE.Group();
  private lods: LodSet[] = [];
  private decals: DecalLayer[] = [];
  private looks: Look[] = [];
  private colors: RiderColors[] = [];
  private kitsSeen = 0;
  private readonly capacity: number;
  private marker: THREE.Mesh;
  private teamRings: THREE.Mesh[] = [];
  private jerseyRings: THREE.Mesh[] = [];
  count = 0;

  constructor(capacity: number) {
    this.capacity = capacity;
    const atlas = brandAtlas();
    const decalMat = new THREE.MeshStandardMaterial({
      map: atlas.texture,
      transparent: true,
      alphaTest: 0.35,
      roughness: 0.3,
      metalness: 0.2,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      depthWrite: false,
    });
    for (const detail of [0, 1, 2] as const) {
      const body = buildBody(detail);
      const near = detail === 0;
      const cap = near ? Math.min(capacity, NEAR_MAX) : capacity;
      const kits = kitMaterials();
      type Surfaces = ReturnType<typeof hipMaterials>['surfaces'];
      const instanced = (model: Parameters<typeof prepare>[0] | Prepared, n: number, materials?: Surfaces) => {
        // Sun shadows are too coarse for a person; they only show as blotches on the body.
        const im = new InstancedModel(model, n, { shadows: true, receive: false, materials });
        this.group.add(im.group);
        return im;
      };
      const layer = (model: Parameters<typeof prepare>[0] | Prepared, n = cap, materials?: Surfaces) => new Layer(instanced(model, n, materials));
      const hipLayer = (model: Parameters<typeof prepare>[0], materials = hipMaterials().surfaces) => new HipLayer(instanced(model, cap, materials));
      const standLayer = (model: Prepared, materials = standMaterials().surfaces) => new StandLayer(instanced(skinned(model, detail), cap, materials));
      // Glasses throw no shadow of their own: it falls on the face or into the helmet's.
      const glasses = (model: Model) => {
        const l = layer(onRider(model));
        for (const m of l.model.meshes) m.mesh.castShadow = false;
        return l;
      };
      const hips = buildHips(detail);
      const upper = { body: prepare(body.body), jersey: prepare(body.jersey), kitJersey: prepare(buildKitJersey(detail)), polka: prepare(body.polka) };
      const set: Omit<LodSet, 'all'> = {
        body: layer(upper.body),
        jersey: layer(upper.jersey),
        shorts: hipLayer(hips.shorts),
        kitJersey: layer(upper.kitJersey, cap, { cloth: kits.jersey }),
        kitShorts: hipLayer(buildKitShorts(detail), { cloth: kits.shorts }),
        polka: layer(upper.polka),
        standing: {
          body: standLayer(upper.body),
          jersey: standLayer(upper.jersey),
          kitJersey: standLayer(upper.kitJersey, { cloth: kits.standing }),
          polka: standLayer(upper.polka),
        },
        thighs: hipLayer(hips.thighs),
        shin: layer(body.shin, cap * 2),
        foot: [layer(buildShoe(detail, -1)), layer(buildShoe(detail, 1))],
        glasses: detail === 0 ? GLASSES.map((g) => glasses(buildFrame(g.id))) : [],
        lenses: detail === 2 ? [glasses(farLens())] : GLASSES.flatMap((g) => [false, true].map((plain) => glasses(buildLens(g.id, detail, plain)))),
        helmets: detail === 2 ? [layer(onRider(farHelmet()))] : [],
        crank: layer(crankModel(detail)),
        frame: [],
        wheel: [],
      };
      BRANDS.forEach((spec, row) => {
        const bike = buildBike(spec, detail, row, atlas.rows);
        set.frame.push(layer(bike.frame));
        set.wheel.push(layer(bike.wheel, cap * 2));
        if (near && bike.decal) {
          const d = new DecalLayer(bike.decal, decalMat, cap);
          this.decals.push(d);
          this.group.add(d.mesh);
        }
      });
      this.lods.push({ ...set, all: [set.body, set.jersey, set.shorts, set.kitJersey, set.kitShorts, set.polka, ...Object.values(set.standing), set.thighs, set.shin, ...set.foot, ...set.glasses, ...set.lenses, ...(detail === 2 ? (set.helmets as Layer[]) : []), set.crank, ...set.frame, ...set.wheel] });
    }

    const ringGeom = new THREE.TorusGeometry(0.95, 0.07, 8, 40);
    ringGeom.rotateX(Math.PI / 2);
    this.marker = new THREE.Mesh(
      ringGeom,
      new THREE.MeshBasicMaterial({
        color: 0xff7f2a,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    this.marker.visible = false;
    this.marker.frustumCulled = false;
    this.marker.renderOrder = 3;
    this.group.add(this.marker);
    for (let i = 0; i < 8; i++) {
      const mate = new THREE.Mesh(
        ringGeom,
        new THREE.MeshBasicMaterial({
          color: 0x3ec6ff,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
      );
      mate.visible = false;
      mate.frustumCulled = false;
      mate.renderOrder = 3;
      this.teamRings.push(mate);
      this.group.add(mate);
    }
    const discGeom = new THREE.CircleGeometry(1.35, 24);
    discGeom.rotateX(-Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const jersey = new THREE.Mesh(
        discGeom,
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
        }),
      );
      jersey.visible = false;
      jersey.frustumCulled = false;
      jersey.renderOrder = 3;
      this.jerseyRings.push(jersey);
      this.group.add(jersey);
    }
  }

  setColors(list: RiderColors[]): void {
    this.colors = list.slice(0, this.capacity);
    this.count = this.colors.length;
    wearKits(this.colors.map((c) => c.kit));
    this.dress();
  }

  private dress(): void {
    this.kitsSeen = kitVersion();
    this.looks = this.colors.map(lookFor);
    this.fetchHelmets();
    for (const set of this.lods) for (const l of set.all) l.invalidate();
    for (const d of this.decals) d.invalidate();
  }

  /** Layers for the helmets somebody wears now. A helmet takes up to 40 ms to build, so not all six for every ride. */
  private fetchHelmets(): void {
    for (const { helmet } of this.looks) {
      for (const lod of [0, 1] as const) {
        const set = this.lods[lod];
        if (set.helmets[helmet]) continue;
        const model = helmetModel(helmet, lod);
        const l = new Layer(new InstancedModel(model, lod === 0 ? Math.min(this.capacity, NEAR_MAX) : this.capacity, { shadows: true, receive: false }));
        // The inside throws no shadow the shell does not.
        model.groups.forEach((g, i) => (l.model.meshes[i].mesh.castShadow = g.mat !== 'matte'));
        this.group.add(l.model.group);
        set.helmets[helmet] = l;
        set.all.push(l);
      }
    }
  }

  setRiderColors(index: number, rc: RiderColors): void {
    if (index >= this.colors.length) return;
    this.colors[index] = rc;
    this.setColors(this.colors);
  }

  private toWarm = WARM_FRAMES;

  /**
   * Perf: nobody stands when a ride starts, so the first attack would compile the standing shaders in the
   * middle of the race and stutter. The first frames draw each of them once, shrunk to nothing.
   */
  private warmStanding(): void {
    this.toWarm--;
    // A layer with a rider in it compiles by itself, and may have no room for one more.
    for (const layer of Object.values(this.lods[0].standing)) if (layer.n === 0) layer.putStanding(0, NOWHERE, this.looks[0], 0);
  }

  private base = new THREE.Matrix4();
  private local = new THREE.Matrix4();
  private tmp = new THREE.Matrix4();
  private quat = new THREE.Quaternion();
  private euler = new THREE.Euler();
  private pos = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  private pedal = new THREE.Vector3();
  private ankle = new THREE.Vector3();
  private hip = new THREE.Vector3();
  private knee = new THREE.Vector3();
  private thighDir = new THREE.Vector3();
  /** Each thigh's turn from its rest direction, [left, right]. */
  private thighTurn = [new THREE.Quaternion(), new THREE.Quaternion()];
  private standing = new StandPose();
  /** The hips' own frame: the bike's, or moved with the pelvis of a rider out of the saddle. */
  private hipBase = new THREE.Matrix4();

  /** @param eye camera position, for picking the level of detail */
  update(poses: RiderPose[], eye?: THREE.Vector3): void {
    if (this.kitsSeen !== kitVersion()) this.dress();
    const n = Math.min(poses.length, this.count);
    this.marker.visible = false;
    for (const ring of this.teamRings) ring.visible = false;
    for (const ring of this.jerseyRings) ring.visible = false;
    let teamRing = 0;
    let jerseyRing = 0;
    const jerseyColor: Record<string, number> = { yellow: 0xffe100, green: 0x128a3e, polka: 0xf4f4f4, pink: 0xf4a3c7, red: 0xe10600 };
    let nearCount = 0;
    let rows = 0;
    for (let i = 0; i < n; i++) {
      const p = poses[i];
      if (!p.visible) continue;
      const look = this.looks[i];
      let lod = 1;
      if (!eye) lod = nearCount < NEAR_MAX ? 0 : 1;
      else {
        const dx = p.x - eye.x;
        const dy = p.y - eye.y;
        const dz = p.z - eye.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < NEAR * NEAR && nearCount < NEAR_MAX) lod = 0;
        else if (d2 > MID * MID) lod = 2;
      }
      if (lod === 0) nearCount++;
      const set = this.lods[lod];

      const yaw = Math.atan2(-p.tz, p.tx);
      const pitch = Math.atan(p.grade);
      const cockpit = p.cockpit === true;
      // A small rock with each pedal stroke. The first-person bike stays level under the camera.
      const stand = cockpit || rows >= MAX_STANDING ? 0 : (p.stand ?? 0);
      const up = stand > 0 ? this.standing : null;
      const rock = standLean(stand, p.crank);
      const sway = cockpit ? 0 : Math.sin(p.crank) * (0.008 + p.effort * 0.018) * (1 - Math.min(1, stand)) + rock;
      this.euler.set(sway, yaw, pitch, 'YZX');
      this.quat.setFromEuler(this.euler);
      this.pos.set(p.x, p.y, p.z);
      this.base.compose(this.pos, this.quat, this.one);
      const jersey = !cockpit && p.ring && p.ring !== 'team' ? this.jerseyRings[jerseyRing++] : undefined;
      const mesh = jersey ?? (!cockpit && p.mark ? this.marker : !cockpit && p.ring === 'team' ? this.teamRings[teamRing++] : undefined);
      if (mesh) {
        if (jersey) (jersey.material as THREE.MeshBasicMaterial).color.setHex(jerseyColor[p.ring!] ?? 0xffffff);
        mesh.visible = true;
        mesh.position.set(p.x, p.y + 0.07, p.z);
        this.euler.set(0, yaw, pitch, 'YZX');
        mesh.quaternion.setFromEuler(this.euler);
      }
      if (up) {
        const row = rows++;
        writeBones(row, up.solve(stand, p.crank, rock));
        set.standing.body.putStanding(i, this.base, look, row);
        (look.kit ? set.standing.kitJersey : set.standing.jersey).putStanding(i, this.base, look, row);
        if (this.colors[i].polka && !look.kit) set.standing.polka.putStanding(i, this.base, look, row);
      } else if (!cockpit) {
        set.body.put(i, this.base, look);
        (look.kit ? set.kitJersey : set.jersey).put(i, this.base, look);
        if (this.colors[i].polka && !look.kit) set.polka.put(i, this.base, look);
      }
      if (!cockpit) {
        const on = up ? this.tmp.multiplyMatrices(this.base, up.headMatrix(this.local)) : this.base;
        if (lod === 0) set.glasses[look.glasses].put(i, on, look);
        set.lenses[lod === 2 ? 0 : look.lens].put(i, on, look);
        set.helmets[lod === 2 ? 0 : look.helmet]!.put(i, on, look);
      }
      set.frame[look.brand].put(i, this.base, look);
      if (lod === 0) this.decals[look.brand].put(i, this.base, look);

      const wheels = set.wheel[look.wheel];
      this.local.makeRotationZ(-p.wheel).setPosition(FRONT_AXLE);
      wheels.put(i, this.tmp.multiplyMatrices(this.base, this.local), look);
      this.local.makeRotationZ(-p.wheel - 1.3).setPosition(REAR_AXLE);
      wheels.put(i, this.tmp.multiplyMatrices(this.base, this.local), look);

      if (cockpit) continue;
      // Negative crank: viewed from the right, the feet turn clockwise, so the front foot goes down.
      this.local.makeRotationZ(-p.crank + Math.PI).setPosition(BB);
      set.crank.put(i, this.tmp.multiplyMatrices(this.base, this.local), look);

      for (let k = 0; k < 2; k++) {
        const side = k === 0 ? -1 : 1;
        const a = -p.crank + (k === 0 ? 0 : Math.PI);
        this.pedal.set(BB.x + Math.cos(a) * CRANK, BB.y + Math.sin(a) * CRANK, side * FOOT_Z);
        // Toes drop through the downstroke and lift over the top.
        const phi = 0.22 - 0.1 * Math.sin(a) - 0.06 * Math.cos(a) + standToes(stand);
        ankleAt(k, p.crank, phi, this.ankle);
        if (up) {
          up.knee(k, this.ankle, this.knee);
          // The hips layer bends its thighs in the pelvis's own frame.
          this.thighDir.subVectors(this.knee, up.hip[k]).normalize().applyQuaternion(this.quat.copy(up.turn[0]).invert());
        } else {
          this.hip.set(HIP.x, HIP.y, side * LEG_Z);
          solveKnee(this.hip, this.ankle, this.knee);
          this.thighDir.subVectors(this.knee, this.hip).normalize();
        }
        this.thighTurn[k].setFromUnitVectors(THIGH_REST[k], this.thighDir);
        set.shin.put(i, this.tmp.multiplyMatrices(this.base, segmentMatrix(this.knee, this.ankle, this.local)), look);
        this.local.makeRotationZ(-phi).setPosition(this.pedal);
        set.foot[k].put(i, this.tmp.multiplyMatrices(this.base, this.local), look);
      }
      const hips = up ? this.hipBase.makeRotationFromQuaternion(up.turn[0]).setPosition(up.move[0]).premultiply(this.base) : this.base;
      set.thighs.putHips(i, hips, look, this.thighTurn[0], this.thighTurn[1]);
      (look.kit ? set.kitShorts : set.shorts).putHips(i, hips, look, this.thighTurn[0], this.thighTurn[1]);
    }
    if (this.toWarm > 0 && n > 0) this.warmStanding();
    commitBones(rows);
    for (const set of this.lods) for (const l of set.all) l.finish();
    for (const d of this.decals) d.finish();
  }
}

const _dir = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _y = new THREE.Vector3(0, 1, 0);

/** Rotation that points +y from a to b, placed at a. Limbs are modelled at full length. */
function segmentMatrix(a: THREE.Vector3, b: THREE.Vector3, out: THREE.Matrix4): THREE.Matrix4 {
  _dir.subVectors(b, a).normalize();
  _q.setFromUnitVectors(_y, _dir);
  return out.makeRotationFromQuaternion(_q).setPosition(a);
}

/** Two-bone IK in the sagittal plane: knee bends forward. */
function solveKnee(hip: THREE.Vector3, foot: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  const dx = foot.x - hip.x;
  const dy = foot.y - hip.y;
  let d = Math.hypot(dx, dy);
  d = Math.min(d, THIGH + SHIN - 1e-3);
  const a = Math.acos(Math.max(-1, Math.min(1, (THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d))));
  const base = Math.atan2(dy, dx);
  const ang = base + a;
  out.set(hip.x + Math.cos(ang) * THIGH, hip.y + Math.sin(ang) * THIGH, (hip.z + foot.z) / 2);
  return out;
}
