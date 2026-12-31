import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DEFAULT_KIT, wearPlayerKit } from '../../../src/game/playerKits';
import { Atmosphere, ATMOSPHERES } from '../../../src/world/atmosphere';
import { InstancedModel } from '../../../src/world/batch';
import { Graphics, QUALITY } from '../../../src/world/graphics';
import { uploadKits } from '../../../src/world/kitTextures';
import { material, type Model } from '../../../src/world/materials';
import { headTransform } from '../../../src/world/riderBody';
import { DEFAULT_COLORS, RiderRenderer, type RiderPose } from '../../../src/world/riders';
import { buildGlasses, GLASSES, type GlassesId } from '../../../src/world/riderGlasses';
import { buildShoe } from '../../../src/world/riderShoe';

/*
 * The game's own rider on the road, with the new shoes and glasses put on over the game's. The new
 * models are the real ones (src/world/riderShoe.ts, riderGlasses.ts); only the swap is done here.
 */

type Lod = Record<'body' | 'foot', { model: InstancedModel }>;

export function meshes(model: Model): THREE.Group {
  const g = new THREE.Group();
  for (const part of model) {
    const base = material(part.mat) as THREE.MeshStandardMaterial;
    const mesh = new THREE.Mesh(part.geom, part.tint ? base.clone() : base);
    mesh.castShadow = true;
    mesh.userData.tint = part.tint;
    g.add(mesh);
  }
  return g;
}

/** Colours the parts of a model that take a picked colour. */
export function tint(g: THREE.Object3D, slot: string, color: THREE.ColorRepresentation): void {
  g.traverse((o) => {
    if (o instanceof THREE.Mesh && o.userData.tint === slot) (o.material as THREE.MeshStandardMaterial).color.set(color);
  });
}

export class Studio {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.02, 20000);
  readonly controls: OrbitControls;
  readonly graphics: Graphics;
  readonly rider = new RiderRenderer(1);
  readonly pose: RiderPose = { x: 0, y: 0, z: 0, tx: 1, tz: 0, grade: 0, crank: 0.35, wheel: 0.3, effort: 0, visible: true };
  readonly newShoes = [buildShoe(0, -1), buildShoe(0, 1)].map(meshes);
  /** One shoe by itself, off its pedal. */
  readonly loneShoe = meshes(buildShoe(0, 1, false));
  /** One thing by itself in front of a plain wall, instead of the rider on the road. */
  alone: 'glasses' | 'all' | 'shoe' | null = null;
  private readonly wall = new THREE.Mesh(new THREE.SphereGeometry(6, 32, 16), new THREE.MeshBasicMaterial({ color: 0x8f9aa6, side: THREE.BackSide, toneMapped: false }));
  private readonly stand = new THREE.Group();
  private readonly ground: THREE.Mesh[] = [];
  /** Everything that sits on the head. */
  readonly head = new THREE.Group();
  readonly pairs = new Map(GLASSES.map((g) => [g.id, meshes(buildGlasses(g.id, 0))]));
  /** Middle of each pair as it is turned in the view of all five. */
  private readonly middles = new Map(
    [...this.pairs].map(([id, g]) => {
      g.rotation.y = 0.6;
      g.updateMatrixWorld(true);
      return [id, new THREE.Box3().setFromObject(g, true).getCenter(new THREE.Vector3())];
    }),
  );
  glasses: GlassesId | null = 'vento';
  oldShoes = false;
  pedalling = false;
  shoeColor = '#f4f4f4';
  private readonly atmosphere: Atmosphere;
  /** The part of the window the panel covers, CSS pixels: from the left, or from the bottom. */
  cover = { left: 0, bottom: 0 };

  constructor(canvas: HTMLCanvasElement) {
    this.graphics = new Graphics(canvas, this.scene, this.camera);
    this.graphics.setQuality(QUALITY.ultra);
    this.atmosphere = new Atmosphere(this.scene, 2600, new THREE.Vector3());
    this.atmosphere.apply(ATMOSPHERES.noon, this.graphics.renderer);
    this.graphics.applyAtmosphere(ATMOSPHERES.noon);
    this.scene.fog = null;
    const flat = (w: number, h: number, color: number, y: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color, roughness: 0.94 }));
      m.position.y = y;
      m.receiveShadow = true;
      this.scene.add(m);
      this.ground.push(m);
    };
    flat(900, 900, 0x5f7a3a, 0);
    flat(900, 7.6, 0x3a3b3e, 0.005);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.head.matrixAutoUpdate = false;
    this.head.matrix.copy(headTransform());
    for (const g of this.pairs.values()) this.head.add(g);
    this.scene.add(this.rider.group, this.head, this.loneShoe, ...this.newShoes);
    this.loneShoe.position.set(0.035, 0.94, 0);
    this.wall.position.y = 1;
    this.scene.add(this.wall, this.stand);
    this.stand.position.set(-0.03, 1, 0);
    for (const s of this.newShoes) s.matrixAutoUpdate = false;
    this.rider.setColors([this.colors()]);
  }

  private colors() {
    return { ...wearPlayerKit(DEFAULT_COLORS, DEFAULT_KIT.id), shoes: this.shoeColor };
  }

  dress(): void {
    this.rider.setColors([this.colors()]);
    const socks = new THREE.Color(this.shoeColor).lerp(new THREE.Color('#ffffff'), 0.35);
    for (const s of [this.loneShoe, ...this.newShoes]) {
      tint(s, 'shoes', this.shoeColor);
      tint(s, 'socks', socks);
    }
  }

  /** The near rider's own layers. */
  private get lod(): Lod {
    return (this.rider as unknown as { lods: Lod[] }).lods[0];
  }

  /** Middle of the right foot now, for the camera. */
  footAt(out: THREE.Vector3): THREE.Vector3 {
    return out.setFromMatrixPosition(this.newShoes[1].matrix);
  }

  /** Free width over free height of the window. */
  get free(): number {
    return (innerWidth - this.cover.left) / (innerHeight - this.cover.bottom);
  }

  /** Where a pair stands when all five are shown: rows of two, or of three in a wide window. */
  seat(id: GlassesId, out: THREE.Vector3): THREE.Vector3 {
    const i = GLASSES.findIndex((g) => g.id === id);
    const wide = this.free > 1.25;
    const cols = wide ? 3 : 2;
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, GLASSES.length - row * cols);
    const rows = Math.ceil(GLASSES.length / cols);
    return out.set(0, ((rows - 1) / 2 - row) * 0.128, ((inRow - 1) / 2 - (i % cols)) * 0.215);
  }

  /** Where the name of a pair goes on the screen in that view, CSS pixels. */
  label(id: GlassesId): { x: number; y: number } {
    const p = this.seat(id, new THREE.Vector3()).add(this.stand.position);
    p.y -= 0.052;
    p.project(this.camera);
    return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
  }

  /** A small picture of a model on a clear background, for the list. */
  picture(model: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, fov: number, w: number, h: number): string {
    const { renderer } = this.graphics;
    const scene = new THREE.Scene();
    scene.environment = this.scene.environment;
    scene.environmentIntensity = this.scene.environmentIntensity;
    const sun = new THREE.DirectionalLight(0xfff4e4, 2.6);
    sun.position.set(1.2, 2, 1.4);
    scene.add(model, sun, new THREE.HemisphereLight(0xdfe9f5, 0x55585c, 1.1));
    const camera = new THREE.PerspectiveCamera(fov, w / h, 0.01, 10);
    camera.position.copy(from);
    camera.lookAt(to);
    const k = 2;
    const target = new THREE.WebGLRenderTarget(w * k, h * k, { samples: 4, type: THREE.FloatType });
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);
    const px = new Float32Array(w * k * h * k * 4);
    renderer.readRenderTargetPixels(target, 0, 0, w * k, h * k, px);
    renderer.setRenderTarget(null);
    target.dispose();
    const canvas = document.createElement('canvas');
    canvas.width = w * k;
    canvas.height = h * k;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(w * k, h * k);
    const tone = (v: number) => 255 * Math.min(1, Math.max(0, 1 - Math.exp(-v * 1.15))) ** (1 / 2.2);
    for (let y = 0; y < h * k; y++) {
      for (let x = 0; x < w * k; x++) {
        const i = ((h * k - 1 - y) * w * k + x) * 4;
        const o = (y * w * k + x) * 4;
        const a = px[i + 3] || 1;
        for (let c = 0; c < 3; c++) img.data[o + c] = tone(px[i + c] / a);
        img.data[o + 3] = 255 * Math.min(1, px[i + 3]);
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL();
  }

  frame(dt: number): void {
    if (this.pedalling) {
      this.pose.crank += dt * 3;
      this.pose.wheel += dt * 6;
    }
    this.atmosphere.update(this.camera, this.controls.target);
    uploadKits(this.graphics.renderer);
    this.rider.update([this.pose]);
    const { body, foot } = this.lod;
    const m = foot.model.meshes[0].mesh;
    this.newShoes.forEach((s, k) => {
      m.getMatrixAt(k, s.matrix);
      s.matrixWorldNeedsUpdate = true;
      s.visible = !this.oldShoes && !this.alone;
    });
    if (!this.oldShoes) for (const x of foot.model.meshes) x.mesh.visible = false;
    else for (const x of foot.model.meshes) x.mesh.visible = true;
    // The glasses the game draws now: the only glass and gloss on the body.
    for (const x of body.model.meshes) if (x.mesh.material === material('glass') || x.mesh.material === material('gloss')) x.mesh.visible = this.glasses === null;
    for (const [id, g] of this.pairs) {
      g.visible = this.alone === 'all' || id === this.glasses;
      const home = this.alone ? this.stand : this.head;
      if (g.parent !== home) home.add(g);
      // Turned the way the list pictures are, the middle of the whole pair (arms too) on its place.
      g.rotation.y = this.alone === 'all' ? 0.6 : 0;
      if (this.alone === 'all') this.seat(id, g.position).sub(this.middles.get(id)!);
      else g.position.set(0, 0, 0);
    }
    for (const g of this.ground) g.visible = !this.alone;
    this.rider.group.visible = this.head.visible = !this.alone;
    this.loneShoe.visible = this.alone === 'shoe';
    this.stand.visible = this.alone === 'glasses' || this.alone === 'all';
    this.wall.visible = this.alone !== null;
    this.controls.update();
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.setViewOffset(w, h, -this.cover.left / 2, this.cover.bottom / 2, w, h);
    this.graphics.render(dt);
  }
}
