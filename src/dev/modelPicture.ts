import * as THREE from 'three';
import { material, type Model } from '../world/materials';

/** Small pictures of the game's models for lists, and models as plain meshes. Dev only: the game loads what is baked from it. */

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

export interface Shot {
  from: THREE.Vector3;
  to: THREE.Vector3;
  fov: number;
  /** CSS pixels; the picture has twice as many. */
  w: number;
  h: number;
}

/** A pair of glasses in the head frame, from the front right. */
export const GLASSES_SHOT: Shot = { from: new THREE.Vector3(0.42, 0.075, 0.3), to: new THREE.Vector3(0.012, -0.002, 0), fov: 14.5, w: 132, h: 74 };
/** A helmet in the head frame without its straps, from the front right and a little above. */
export const HELMET_SHOT: Shot = { from: new THREE.Vector3(0.72, 0.36, 0.62), to: new THREE.Vector3(-0.018, 0.048, 0), fov: 13, w: 132, h: 74 };

/** A model on a clear background, in the light of `world`. */
export function modelPicture(renderer: THREE.WebGLRenderer, world: THREE.Scene, model: THREE.Object3D, { from, to, fov, w, h }: Shot): HTMLCanvasElement {
  const scene = new THREE.Scene();
  scene.environment = world.environment;
  scene.environmentIntensity = world.environmentIntensity;
  const sun = new THREE.DirectionalLight(0xfff4e4, 2.6);
  sun.position.set(1.2, 2, 1.4);
  scene.add(model, sun, new THREE.HemisphereLight(0xdfe9f5, 0x55585c, 1.1));
  const camera = new THREE.PerspectiveCamera(fov, w / h, 0.01, 10);
  camera.position.copy(from);
  camera.lookAt(to);
  const [pw, ph] = [w * 2, h * 2];
  const target = new THREE.WebGLRenderTarget(pw, ph, { samples: 4, type: THREE.FloatType });
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, camera);
  const px = new Float32Array(pw * ph * 4);
  renderer.readRenderTargetPixels(target, 0, 0, pw, ph, px);
  renderer.setRenderTarget(null);
  target.dispose();
  const canvas = document.createElement('canvas');
  canvas.width = pw;
  canvas.height = ph;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(pw, ph);
  const tone = (v: number) => 255 * Math.min(1, Math.max(0, 1 - Math.exp(-v * 1.15))) ** (1 / 2.2);
  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
      const i = ((ph - 1 - y) * pw + x) * 4;
      const o = (y * pw + x) * 4;
      const a = px[i + 3] || 1;
      for (let c = 0; c < 3; c++) img.data[o + c] = tone(px[i + c] / a);
      img.data[o + 3] = 255 * Math.min(1, px[i + 3]);
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
