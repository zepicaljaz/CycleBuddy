import * as THREE from 'three';

/**
 * Perf: sky light for matte surfaces without image-based lighting.
 *
 * MeshStandardMaterial lights every pixel from the environment map (several cube-map taps for
 * the diffuse and specular IBL) on top of the sun, hemisphere and fill lights. Terrain, trees,
 * rocks, buildings and road paint are matte (roughness 0.86-0.96), where the specular part is a
 * few percent. They use MeshLambertMaterial instead and get the environment's diffuse light as
 * 9 spherical-harmonic coefficients of the same sky: one small polynomial per pixel. On the
 * reference laptop (Stelvio forest, High) this cut GPU time per frame by about a fifth.
 *
 * `setSkyLight` fills the shared coefficients whenever the atmosphere changes; `skyLit` patches
 * a Lambert material to add them to its indirect light, as the env map did.
 */

const coefficients = Array.from({ length: 9 }, () => new THREE.Vector3());
const SKY_SH = { value: coefficients };
const sh = new THREE.SphericalHarmonics3();
const basis = new Array<number>(9).fill(0);
const dir = new THREE.Vector3();
const colour = new THREE.Color();

/**
 * Projects the sky radiance (linear RGB per direction, the same function the environment map is
 * drawn from) onto spherical harmonics, times the environment intensity. A 64 x 32 grid is plenty:
 * the irradiance keeps only the broad shape of the sky.
 */
export function setSkyLight(radiance: (dir: THREE.Vector3, out: THREE.Color) => void, intensity: number): void {
  sh.zero();
  const w = 64;
  const h = 32;
  let total = 0;
  for (let y = 0; y < h; y++) {
    const lat = ((y + 0.5) / h - 0.5) * Math.PI;
    const cosLat = Math.cos(lat);
    // Solid angle of a cell shrinks towards the poles.
    const dOmega = cosLat * (Math.PI / h) * ((2 * Math.PI) / w);
    for (let x = 0; x < w; x++) {
      const lon = ((x + 0.5) / w - 0.5) * Math.PI * 2;
      dir.set(Math.cos(lon) * cosLat, Math.sin(lat), Math.sin(lon) * cosLat);
      radiance(dir, colour);
      THREE.SphericalHarmonics3.getBasisAt(dir, basis);
      for (let k = 0; k < 9; k++) {
        sh.coefficients[k].x += colour.r * basis[k] * dOmega;
        sh.coefficients[k].y += colour.g * basis[k] * dOmega;
        sh.coefficients[k].z += colour.b * basis[k] * dOmega;
      }
      total += dOmega;
    }
  }
  // Normalise the grid's total solid angle to exactly 4π.
  const k = ((4 * Math.PI) / total) * intensity;
  for (let i = 0; i < 9; i++) coefficients[i].copy(sh.coefficients[i]).multiplyScalar(k);
}

/** The current coefficients (for tests). */
export function skyLightCoefficients(): readonly THREE.Vector3[] {
  return coefficients;
}

/**
 * Adds the sky's diffuse light to a Lambert material, after any patch it already has (wind sway).
 * `envMapIntensity` is what the material had as a MeshStandardMaterial.
 * The program cache key carries the earlier patch's key, so two patched materials share a shader
 * only when their earlier patches match too.
 */
export function skyLit<T extends THREE.MeshLambertMaterial>(material: T, envMapIntensity = 1): T {
  const scale = { value: envMapIntensity };
  const prev = material.onBeforeCompile;
  // Material's default key is the patch function's source: take the earlier patch's now.
  const prevKey = material.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey ? prev.toString() : material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    prev.call(material, shader, renderer);
    shader.uniforms.uSkySH = SKY_SH;
    shader.uniforms.uSkyScale = scale;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\nuniform vec3 uSkySH[ 9 ];\nuniform float uSkyScale;')
      .replace(
        '#include <lights_fragment_maps>',
        '#include <lights_fragment_maps>\n\tirradiance += uSkyScale * shGetIrradianceAt( inverseTransformDirection( geometryNormal, viewMatrix ), uSkySH );',
      );
  };
  material.customProgramCacheKey = () => `skyLit|${prevKey}`;
  return material;
}
