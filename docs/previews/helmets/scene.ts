import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { meshes, tint } from '../../../src/dev/modelPicture';
import { DEFAULT_KIT, wearPlayerKit } from '../../../src/game/playerKits';
import { Atmosphere, ATMOSPHERES } from '../../../src/world/atmosphere';
import type { InstancedModel } from '../../../src/world/batch';
import { Graphics, QUALITY } from '../../../src/world/graphics';
import { uploadKits } from '../../../src/world/kitTextures';
import { material } from '../../../src/world/materials';
import { headTransform } from '../../../src/world/riderBody';
import { buildHead } from '../../../src/world/riderHead';
import { buildHelmet, HELMETS, type HelmetId } from '../../../src/world/riderHelmet';
import { DEFAULT_COLORS, RiderRenderer, type RiderPose } from '../../../src/world/riders';

/*
 * The game's own rider on the road, with a new helmet put on in place of the game's. The helmets are
 * the real models (src/world/riderHelmet.ts); only the swap is done here.
 */

/** Turn of a helmet in the view of all five, as in the list's pictures. */
const TURN = 0.62;

export class Studio {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.02, 20000);
  readonly controls: OrbitControls;
  readonly graphics: Graphics;
  readonly rider = new RiderRenderer(1);
  readonly pose: RiderPose = { x: 0, y: 0, z: 0, tx: 1, tz: 0, grade: 0, crank: 0.35, wheel: 0.3, effort: 0, visible: true };
  /** One helmet, or all, in front of a plain wall instead of on the rider. */
  alone: 'one' | 'all' | null = null;
  private readonly wall = new THREE.Mesh(new THREE.SphereGeometry(6, 32, 16), new THREE.MeshBasicMaterial({ color: 0x8f9aa6, side: THREE.BackSide, toneMapped: false }));
  private readonly stand = new THREE.Group();
  private readonly ground: THREE.Mesh[] = [];
  /** Everything that sits on the head. */
  private readonly head = new THREE.Group();
  private readonly hair: THREE.Mesh;
  readonly helmets = new Map(HELMETS.map((h) => [h.id, meshes(buildHelmet(h.id, 0))]));
  /** null: the helmet of the game today. */
  helmet: HelmetId | null = 'scafo';
  color = '#f3f2f0';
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
    this.hair = new THREE.Mesh(buildHead(0).hair, material('matte'));
    this.head.add(this.hair, ...this.helmets.values());
    this.wall.position.y = 1;
    this.stand.position.set(0, 1, 0);
    this.scene.add(this.rider.group, this.head, this.wall, this.stand);
    this.dress();
  }

  dress(): void {
    this.rider.setColors([{ ...wearPlayerKit(DEFAULT_COLORS, DEFAULT_KIT.id), helmet: this.color }]);
    for (const h of this.helmets.values()) tint(h, 'helmet', this.color);
  }

  /** Free width over free height of the window. */
  get free(): number {
    return (innerWidth - this.cover.left) / (innerHeight - this.cover.bottom);
  }

  /** Middle of the helmet on the rider, for the camera. */
  readonly middle = new THREE.Vector3(-0.012, 0.055, 0).applyMatrix4(headTransform());

  /** Where a helmet stands when all are shown: rows of two, or of three in a wide window. */
  seat(id: HelmetId, out: THREE.Vector3): THREE.Vector3 {
    const i = HELMETS.findIndex((h) => h.id === id);
    const cols = this.free > 1.25 ? 3 : 2;
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, HELMETS.length - row * cols);
    const rows = Math.ceil(HELMETS.length / cols);
    return out.set(0, ((rows - 1) / 2 - row) * 0.3, ((inRow - 1) / 2 - (i % cols)) * 0.34);
  }

  /** Where the name of a helmet goes on the screen in that view, CSS pixels. */
  label(id: HelmetId): { x: number; y: number } {
    const p = this.seat(id, new THREE.Vector3()).add(this.stand.position);
    p.y -= 0.125;
    p.project(this.camera);
    return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
  }

  frame(dt: number): void {
    this.atmosphere.update(this.camera, this.controls.target);
    uploadKits(this.graphics.renderer);
    this.rider.update([this.pose]);
    // The helmet the game draws now is the only satin on the body; its inside and straps are with the hair.
    const { body } = (this.rider as unknown as { lods: { body: { model: InstancedModel } }[] }).lods[0];
    for (const x of body.model.meshes) if (x.tint === 'helmet' || !x.tint) x.mesh.visible = this.helmet === null;
    // The head goes with the body, which leans a little with the pedals.
    body.model.meshes[0].mesh.getMatrixAt(0, this.head.matrix);
    this.head.matrix.multiply(headTransform());
    this.head.matrixWorldNeedsUpdate = true;
    this.hair.visible = this.helmet !== null && !this.alone;
    for (const [id, g] of this.helmets) {
      g.visible = this.alone === 'all' || id === this.helmet;
      const home = this.alone ? this.stand : this.head;
      if (g.parent !== home) home.add(g);
      for (const o of g.children) o.castShadow = !this.alone;
      g.rotation.y = this.alone ? TURN : 0;
      if (this.alone === 'all') this.seat(id, g.position).y -= 0.045;
      else g.position.set(0, this.alone ? -0.045 : 0, 0);
    }
    for (const g of this.ground) g.visible = !this.alone;
    this.rider.group.visible = this.head.visible = !this.alone;
    this.stand.visible = this.wall.visible = this.alone !== null;
    this.controls.update();
    const [w, h] = [innerWidth, innerHeight];
    this.camera.setViewOffset(w, h, -this.cover.left / 2, this.cover.bottom / 2, w, h);
    this.graphics.render(dt);
  }
}
