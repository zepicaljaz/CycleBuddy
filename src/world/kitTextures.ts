import * as THREE from 'three';
import { ATLAS } from './kitAtlas';
import { keepShared } from './materials';
import { bent } from './riderHips';

/*
 * The drawn team kits on the riders. Each kit is one image (src/assets/kits/<team>.webp, baked
 * from src/career/kitArt.ts and kitArtMore.ts by scripts/kits/bake.mjs), and all of them sit in one texture array,
 * so riders of every team are drawn in one call: the instance's `kit` tint holds the layer.
 * Nothing is fetched or put on the GPU until a rider wears a kit, and it is freed when none does.
 *
 * The player's own drawn jerseys (src/assets/kits/own/, picked in Bike and kit) sit in a second array, as
 * big as it has to be: in the menus one slot for the jersey worn and one for the next picked, on a Free ride
 * or a workout one for each jersey on the road (up to 18, about 6 MB each), and small again after it.
 */

const FILES = import.meta.glob('../assets/kits/*.webp', { query: '?url', import: 'default' }) as Record<string, () => Promise<string>>;
const OWN_FILES = import.meta.glob('../assets/kits/own/*.webp', { query: '?url', import: 'default' }) as Record<string, () => Promise<string>>;
const isOwn = (name: string): boolean => `../assets/kits/own/${name}.webp` in OWN_FILES;
const fileOf = (name: string) => FILES[`../assets/kits/${name}.webp`] ?? OWN_FILES[`../assets/kits/own/${name}.webp`];
const FACETS = 'facets';

/** Teams with a drawn kit. A team's place in this list is its layer. */
export const KIT_IDS: readonly string[] = Object.keys(FILES).map((f) => f.split('/').pop()!.replace('.webp', '')).filter((id) => id !== FACETS).sort();

/** The player's own drawn jerseys. */
export const OWN_KIT_IDS: readonly string[] = Object.keys(OWN_FILES).map((f) => f.split('/').pop()!.replace('.webp', '')).sort();
/** Layer numbers from here on are slots of the own jerseys' array. */
export const OWN_FROM = 100;
const OWN_SLOTS = 2;

/** Images are baked at half the drawing's size: 7.5 px a centimetre, sharper than a rider two metres from the camera needs. */
export const KIT_SIZE = { w: ATLAS.w / 2, h: ATLAS.h / 2 };

const map = { value: null as THREE.DataArrayTexture | null };
const ownMap = { value: null as THREE.DataArrayTexture | null };
/** The faceted light every kit shares. */
const facets = new THREE.Texture();
facets.flipY = false;
facets.anisotropy = 4;
let facetsReady: Promise<void> | null = null;

const ready = new Set<string>();
const loading = new Map<string, Promise<void>>();
interface Decoded { id: string; image: ImageBitmap }
const waiting: Decoded[] = [];
const ownWaiting: Decoded[] = [];
/** Which own jersey is in each slot of its array. */
let slots: (string | null)[] = [];
/** The own jerseys riders have on now. Their slots are never written over. */
let ownWorn: string[] = [];
/** The own jerseys last asked for: the array has room for these and the worn ones. */
let ownWanted: string[] = [];
const ownRoom = (): number => Math.max(OWN_SLOTS, new Set([...ownWorn, ...ownWanted]).size);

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
      else (isOwn(id) ? ownWaiting : waiting).push({ id, image });
    })
    .catch(() => {
      // The rider keeps the plain colours. A later race tries again.
      facetsReady = facets.image ? facetsReady : null;
      if (loading.get(id) === p) loading.delete(id);
    });
  loading.set(id, p);
  return p;
}

/** Fetches and decodes these kits, teams' and the player's own. Resolves when they can go to the GPU, at the next frame. Unknown ids are skipped. */
export async function loadKits(ids: Iterable<string | undefined>): Promise<void> {
  const want = new Set<string>();
  for (const id of ids) if (id && fileOf(id) && id !== FACETS) want.add(id);
  const own = [...want].filter(isOwn);
  if (own.length) {
    ownWanted = own;
    // More than the array has room for: start over with a bigger one, and load the worn ones again too.
    if (ownMap.value && ownRoom() > slots.length) {
      freeOwn();
      for (const id of ownWorn) want.add(id);
    }
  }
  await Promise.all([...want].map(load));
}

/** The kit's layer once it can be drawn, or -1: wear the plain colours. */
export function kitLayer(id: string | undefined): number {
  if (!id) return -1;
  if (ready.has(id)) return KIT_IDS.indexOf(id);
  const slot = slots.indexOf(id);
  return slot < 0 ? -1 : OWN_FROM + slot;
}

let version = 0;
/** Changes when kits arrive or go: riders look their layers up again. */
export const kitVersion = (): number => version;

const arrived: string[] = [];
const at = new THREE.Vector3();

/** An empty array of kit images on the GPU. */
function kitArray(renderer: THREE.WebGLRenderer, layers: number): THREE.DataArrayTexture {
  const texture = new THREE.DataArrayTexture(null, KIT_SIZE.w, KIT_SIZE.h, layers);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  texture.generateMipmaps = true;
  texture.source.dataReady = false;
  texture.needsUpdate = true;
  renderer.initTexture(texture);
  return texture;
}

/** Puts one image into its layer. The smaller versions are made for the whole array at once, so only after the last one. */
function putKit(renderer: THREE.WebGLRenderer, texture: THREE.DataArrayTexture, layer: number, image: ImageBitmap, last: boolean): void {
  texture.generateMipmaps = last;
  renderer.copyTextureToTexture(new THREE.Texture(image), texture, null, at.set(0, 0, layer));
  image.close();
}

/** The own jerseys: each goes to a slot nobody is wearing. */
function uploadOwn(renderer: THREE.WebGLRenderer): void {
  if (!ownMap.value) {
    slots = Array.from({ length: ownRoom() }, () => null);
    ownMap.value = kitArray(renderer, slots.length);
  }
  while (ownWaiting.length) {
    const { id, image } = ownWaiting.shift()!;
    const empty = slots.indexOf(null);
    const slot = empty >= 0 ? empty : slots.findIndex((worn) => !ownWorn.includes(worn!));
    if (slot < 0) {
      loading.delete(id);
      image.close();
      continue;
    }
    const before = slots[slot];
    if (before) loading.delete(before);
    putKit(renderer, ownMap.value, slot, image, !ownWaiting.length);
    slots[slot] = id;
  }
  version++;
}

/** Puts loaded kits on the GPU, a few a frame. Call once per frame, before the riders' update. */
export function uploadKits(renderer: THREE.WebGLRenderer): void {
  if (ownWaiting.length) uploadOwn(renderer);
  if (!waiting.length) return;
  const texture = (map.value ??= kitArray(renderer, KIT_IDS.length));
  for (let n = 0; n < 3 && waiting.length; n++) {
    const { id, image } = waiting.shift()!;
    putKit(renderer, texture, KIT_IDS.indexOf(id), image, !waiting.length);
    arrived.push(id);
  }
  if (waiting.length) return;
  for (const id of arrived) ready.add(id);
  arrived.length = 0;
  version++;
}

/**
 * The kits riders have on from now: fetches the missing ones, and gives the memory back where nobody
 * wears one any more (about 140 MB for the teams, whatever their number in the race; the own jerseys' array
 * goes back to its two slots, 13 MB, once the riders of a Free ride are gone).
 */
export function wearKits(ids: readonly (string | undefined)[]): void {
  ownWorn = [...new Set(ids.filter((id): id is string => !!id && isOwn(id)))];
  if (!ownWorn.length || (slots.length > OWN_SLOTS && ownWorn.length <= OWN_SLOTS)) freeOwn();
  if (!ids.some((id) => id && !isOwn(id))) freeTeams();
  void loadKits(ids);
}

function forget(own: boolean, queue: Decoded[]): void {
  for (const id of [...loading.keys()]) if (isOwn(id) === own) loading.delete(id);
  for (const w of queue) w.image.close();
  queue.length = 0;
}

function freeTeams(): void {
  forget(false, waiting);
  if (!map.value) return;
  map.value.dispose();
  map.value = null;
  ready.clear();
  version++;
  arrived.length = 0;
}

function freeOwn(): void {
  forget(true, ownWaiting);
  if (!ownMap.value) return;
  ownMap.value.dispose();
  ownMap.value = null;
  slots = [];
  version++;
}

function cloth(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ normalMap: facets, roughness: 0.78, side: THREE.DoubleSide });
  // The atlas counts down from the top, so the drawing's up is minus v.
  m.normalScale.y = -1;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.kitMap = map;
    shader.uniforms.ownMap = ownMap;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2DArray kitMap;\nuniform sampler2DArray ownMap;')
      .replace('#include <color_fragment>', `float kitLayer = floor(vColor.r + 0.5);
diffuseColor.rgb = kitLayer < ${OWN_FROM.toFixed(1)} ? texture(kitMap, vec3(vNormalMapUv, kitLayer)).rgb : texture(ownMap, vec3(vNormalMapUv, kitLayer - ${OWN_FROM.toFixed(1)})).rgb;`);
  };
  m.customProgramCacheKey = () => 'team-kit';
  return keepShared(m);
}

let mats: { jersey: THREE.Material; shorts: THREE.Material } | null = null;
/** The kit's surface for the jersey, and one that bends with the thighs. Built once. */
export function kitMaterials(): { jersey: THREE.Material; shorts: THREE.Material } {
  return (mats ??= { jersey: cloth(), shorts: bent(cloth()) });
}
