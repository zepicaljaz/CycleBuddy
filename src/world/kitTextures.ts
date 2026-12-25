import * as THREE from 'three';
import { ATLAS } from './kitAtlas';
import { keepShared } from './materials';
import { bent } from './riderHips';

/*
 * The drawn team kits on the riders. Each kit is one image (src/assets/kits/<team>.webp, baked
 * from src/career/kitArt.ts and kitArtMore.ts by scripts/kits/bake.mjs), and all of them sit in one texture array,
 * so riders of every team are drawn in one call: the instance's `kit` tint holds the layer.
 * Nothing is fetched or put on the GPU until a rider wears a kit, and it is freed when none does.
 */

const FILES = import.meta.glob('../assets/kits/*.webp', { query: '?url', import: 'default' }) as Record<string, () => Promise<string>>;
const fileOf = (name: string) => FILES[`../assets/kits/${name}.webp`];
const FACETS = 'facets';

/** Teams with a drawn kit. A team's place in this list is its layer. */
export const KIT_IDS: readonly string[] = Object.keys(FILES).map((f) => f.split('/').pop()!.replace('.webp', '')).filter((id) => id !== FACETS).sort();

/** Images are baked at half the drawing's size: 7.5 px a centimetre, sharper than a rider two metres from the camera needs. */
export const KIT_SIZE = { w: ATLAS.w / 2, h: ATLAS.h / 2 };

const map = { value: null as THREE.DataArrayTexture | null };
/** The faceted light every kit shares. */
const facets = new THREE.Texture();
facets.flipY = false;
facets.anisotropy = 4;
let facetsReady: Promise<void> | null = null;

const ready = new Set<string>();
const loading = new Map<string, Promise<void>>();
const waiting: { id: string; image: ImageBitmap }[] = [];

async function bitmap(name: string): Promise<ImageBitmap> {
  const res = await fetch(await fileOf(name)());
  if (!res.ok) throw new Error(`kit ${name}: ${res.status}`);
  return createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

function load(id: string): Promise<void> {
  facetsReady ??= bitmap(FACETS).then((image) => {
    facets.image = image;
    facets.needsUpdate = true;
  });
  const now = loading.get(id);
  if (now) return now;
  const p: Promise<void> = Promise.all([facetsReady, bitmap(id)])
    .then(([, image]) => {
      // Nobody wants it any more: the race was left while it loaded.
      if (loading.get(id) !== p) image.close();
      else waiting.push({ id, image });
    })
    .catch(() => {
      // The rider keeps the plain colours. A later race tries again.
      facetsReady = facets.image ? facetsReady : null;
      if (loading.get(id) === p) loading.delete(id);
    });
  loading.set(id, p);
  return p;
}

/** Fetches and decodes these teams' kits. Resolves when they can go to the GPU, at the next frame. Unknown ids are skipped. */
export async function loadKits(ids: Iterable<string | undefined>): Promise<void> {
  const want = new Set<string>();
  for (const id of ids) if (id && fileOf(id) && id !== FACETS) want.add(id);
  await Promise.all([...want].map(load));
}

/** The kit's layer once it can be drawn, or -1: wear the plain colours. */
export function kitLayer(id: string | undefined): number {
  return id && ready.has(id) ? KIT_IDS.indexOf(id) : -1;
}

let version = 0;
/** Changes when kits arrive or go: riders look their layers up again. */
export const kitVersion = (): number => version;

const arrived: string[] = [];
const at = new THREE.Vector3();

/** Puts loaded kits on the GPU, a few a frame. Call once per frame, before the riders' update. */
export function uploadKits(renderer: THREE.WebGLRenderer): void {
  if (!waiting.length) return;
  let texture = map.value;
  if (!texture) {
    texture = new THREE.DataArrayTexture(null, KIT_SIZE.w, KIT_SIZE.h, KIT_IDS.length);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.anisotropy = 4;
    texture.generateMipmaps = true;
    texture.source.dataReady = false;
    texture.needsUpdate = true;
    renderer.initTexture(texture);
    map.value = texture;
  }
  for (let n = 0; n < 3 && waiting.length; n++) {
    const { id, image } = waiting.shift()!;
    const src = new THREE.Texture(image);
    // The smaller versions are made for the whole array at once, so only after the last one.
    texture.generateMipmaps = !waiting.length;
    renderer.copyTextureToTexture(src, texture, null, at.set(0, 0, KIT_IDS.indexOf(id)));
    image.close();
    arrived.push(id);
  }
  if (waiting.length) return;
  for (const id of arrived) ready.add(id);
  arrived.length = 0;
  version++;
}

/** Nobody wears a kit any more: gives the memory back (about 140 MB, whatever the number of teams in the race). */
export function freeKits(): void {
  loading.clear();
  for (const w of waiting) w.image.close();
  waiting.length = 0;
  if (!map.value) return;
  map.value.dispose();
  map.value = null;
  ready.clear();
  version++;
  arrived.length = 0;
}

function cloth(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ normalMap: facets, roughness: 0.78, side: THREE.DoubleSide });
  // The atlas counts down from the top, so the drawing's up is minus v.
  m.normalScale.y = -1;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.kitMap = map;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2DArray kitMap;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = texture(kitMap, vec3(vNormalMapUv, floor(vColor.r + 0.5))).rgb;');
  };
  m.customProgramCacheKey = () => 'team-kit';
  return keepShared(m);
}

let mats: { jersey: THREE.Material; shorts: THREE.Material } | null = null;
/** The kit's surface for the jersey, and one that bends with the thighs. Built once. */
export function kitMaterials(): { jersey: THREE.Material; shorts: THREE.Material } {
  return (mats ??= { jersey: cloth(), shorts: bent(cloth()) });
}
