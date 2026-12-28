import * as THREE from 'three';
import {
  BloomEffect,
  BrightnessContrastEffect,
  Effect,
  EffectComposer,
  EffectPass,
  HueSaturationEffect,
  KernelSize,
  RenderPass,
  SMAAEffect,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import type { AtmospherePreset } from './atmosphere';
import { FrameBudget, LOW_SHADOW_SIZE, STEP_SHADOW_SIZE, stepLabel } from './frameBudget';
import type { TerrainQuality } from './terrain';

// HueSaturationEffect only caps colour at 1. With saturation above 0 it pushes
// the weak channel of a dark, saturated colour (an orange jersey lit by the
// brown ground light) below 0. BrightnessContrastEffect works in sRGB, so the
// pass encodes to sRGB right after it: pow() of a negative is NaN and the pixel
// comes out pure black. Contrast in turn maps sRGB under ~8/255 below 0, and the
// final encode does the same to that. Clamp at 0 after each: one max() each in
// the merged pass shader.
class ClampEffect extends Effect {
  constructor() {
    super('ClampEffect', 'void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){outputColor=vec4(max(inputColor.rgb,0.0),inputColor.a);}');
  }
}

// The orthographic shadow camera stores gl_FragCoord.z. Apple GPUs compute that
// coarsely, so with the sun 9° up a whole face fails the compare and goes black.
// The depth shader already has a high-precision zw; write that instead.
THREE.ShaderLib.depth.fragmentShader = THREE.ShaderLib.depth.fragmentShader.replace(
  '#include <logdepthbuf_fragment>',
  `#ifdef USE_REVERSED_DEPTH_BUFFER
	float fragZ = vHighPrecisionZW.x / vHighPrecisionZW.y;
#else
	float fragZ = vHighPrecisionZW.x / vHighPrecisionZW.y * 0.5 + 0.5;
#endif
#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? fragZ : log2( vFragDepth ) * logDepthBufFC * 0.5;
#else
	gl_FragDepth = fragZ;
#endif`,
);

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export interface QualitySettings {
  label: string;
  pixelRatio: number;
  shadowMapSize: number;
  shadowExtent: number;
  bloom: boolean;
  terrain: TerrainQuality;
}

// Perf: no screen-space AO pass in any preset (2026-11-29). It cost ~2 ms a frame at 1x, does not
// work with the reversed depth buffer, and the ground and trees carry their AO in vertex colours.
export const QUALITY: Record<GraphicsQuality, QualitySettings> = {
  low: {
    label: 'Low', pixelRatio: 1, shadowMapSize: 1024, shadowExtent: 60, bloom: false,
    terrain: { viewDistance: 6000, splitDistance: 900, lod0Distance: 300, treeDensity: 0.6, propNearDistance: 80 },
  },
  medium: {
    label: 'Medium', pixelRatio: 1.25, shadowMapSize: 2048, shadowExtent: 90, bloom: true,
    terrain: { viewDistance: 9000, splitDistance: 1200, lod0Distance: 450, treeDensity: 0.8, propNearDistance: 120 },
  },
  high: {
    label: 'High', pixelRatio: 1.5, shadowMapSize: 4096, shadowExtent: 110, bloom: true,
    terrain: { viewDistance: 12000, splitDistance: 1500, lod0Distance: 600, treeDensity: 1, propNearDistance: 180 },
  },
  ultra: {
    label: 'Ultra', pixelRatio: 2, shadowMapSize: 4096, shadowExtent: 130, bloom: true,
    terrain: { viewDistance: 15000, splitDistance: 1800, lod0Distance: 750, treeDensity: 1.2, propNearDistance: 300 },
  },
};

/**
 * Perf: reversed depth (float depth, 1 at the near plane) where the browser has EXT_clip_control.
 * It keeps the precision a 0.3 m to 40 km frustum needs, like the logarithmic depth buffer, but
 * without writing gl_FragDepth in every fragment shader, which turns off early depth testing
 * (and hidden-surface removal on Apple GPUs): forests were shading every leaf behind the first.
 * GPU time per frame on the reference laptop (Stelvio forest, 1x, no AO): 18.1 → 15.2 ms.
 * Browsers without the extension keep the logarithmic depth buffer.
 */
function hasClipControl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ok = !!gl?.getExtension('EXT_clip_control');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return ok;
  } catch {
    return false;
  }
}
/** WebGL renderer + cinematic post-processing chain. */
export class Graphics {
  readonly renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private renderPass: RenderPass;
  /** The renderer uses a reversed float depth buffer (else logarithmic depth). */
  readonly reversedDepth: boolean;
  private bloom: BloomEffect;
  private hueSat: HueSaturationEffect;
  private toneMapping: ToneMappingEffect;
  /** Built once each and reused. Disposing one would dispose the effects they share. */
  /** By bloom (1) and antialiasing (2): the effect pass for each combination, built when first needed. */
  private effectPasses: (EffectPass | null)[] = [null, null, null, null];
  private contrast: BrightnessContrastEffect;
  private clampSat: ClampEffect;
  private clampEnd: ClampEffect;
  private vignette: VignetteEffect;
  private smaa: SMAAEffect;
  private quality: QualitySettings = QUALITY.high;
  /** setTarget and setQuality usually come in pairs. The chain is rebuilt once, before the next frame. */
  private passesDirty = true;
  private dprQuery: MediaQueryList | null = null;
  /**
   * Dynamic resolution and the step-down below the preset (frameBudget.ts), on during a ride.
   * Menus draw at a fixed 30 fps on purpose, so they never adapt.
   */
  adaptive = false;
  private budget = new FrameBudget();
  /** Frames drawn, for the shadow map every other frame (`shadowRate` step). */
  private frameNo = 0;
  /** The light whose shadow map size the shadows step changes (the sun), set with the quality. */
  private shadowLight: THREE.DirectionalLight | null = null;
  /** Perf: a menu panel covers most of the canvas (App sets it). Bloom is left out of the chain. */
  private liteMenu = false;
  /** Pass chain needs reassembling (bloom pass swap). */
  private effectsDirty = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
  ) {
    const reversed = hasClipControl();
    this.reversedDepth = reversed;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      stencil: false,
      depth: true,
      powerPreference: 'high-performance',
      // Near is 0.3 m and far is 40 km. A normal depth buffer spends its
      // precision on the bike, so a window a few centimetres proud of a wall
      // flickers once the building is a few hundred metres away. Reversed
      // float depth fixes that cheaply; log depth is the fallback (hasClipControl).
      reversedDepthBuffer: reversed,
      logarithmicDepthBuffer: !reversed,
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Half-float framebuffers stamp flickering 32×32 black squares onto cars,
    // houses and trees while the camera or the world moves. An 8-bit target
    // does not. Headlights still bloom: they clip to white, which is over the
    // bloom threshold.
    this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.UnsignedByteType });
    this.renderPass = new RenderPass(scene, camera);
    // Mipmap bloom spreads one bright window or wave into a black frame. The
    // smaller blur stays finite, so a glint stays a glint.
    // Perf: blurred at a quarter of the resolution with the medium kernel (was half, large): the
    // same soft glow at a quarter of the blur's pixels.
    this.bloom = new BloomEffect({ intensity: 0.6, luminanceThreshold: 0.82, luminanceSmoothing: 0.2, mipmapBlur: false, resolutionScale: 0.25, kernelSize: KernelSize.MEDIUM });
    this.hueSat = new HueSaturationEffect({ saturation: 0.12 });
    this.toneMapping = new ToneMappingEffect({ mode: ToneMappingMode.AGX });
    this.contrast = new BrightnessContrastEffect({ brightness: 0.0, contrast: 0.06 });
    this.vignette = new VignetteEffect({ offset: 0.3, darkness: 0.45 });
    this.clampSat = new ClampEffect();
    this.clampEnd = new ClampEffect();
    this.smaa = new SMAAEffect();
    this.watchPixelRatio();
  }

  /** Point the pipeline at a different scene/camera (used when switching routes). */
  setTarget(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    this.scene = scene;
    this.camera = camera;
    this.passesDirty = true;
    this.resize();
  }

  /**
   * The effect pass for the current bloom and antialiasing settings. An effect that is off is left
   * out, not drawn at zero.
   */
  private effectPass(): EffectPass {
    const bloom = this.useBloom();
    const smaa = !this.budget.dropped('smaa');
    const k = (bloom ? 1 : 0) + (smaa ? 2 : 0);
    let pass = this.effectPasses[k];
    if (!pass) {
      const chain: Effect[] = [];
      if (bloom) chain.push(this.bloom);
      chain.push(this.toneMapping, this.hueSat, this.clampSat, this.contrast, this.vignette, this.clampEnd);
      if (smaa) chain.push(this.smaa);
      pass = new EffectPass(this.camera, ...chain);
      this.effectPasses[k] = pass;
    }
    return pass;
  }

  private useBloom(): boolean {
    return this.quality.bloom && !this.liteMenu && !this.budget.dropped('bloom');
  }

  private shadowSize(): number {
    const q = this.quality.shadowMapSize;
    if (this.budget.dropped('shadowsLow')) return Math.min(LOW_SHADOW_SIZE, q);
    return this.budget.dropped('shadows') ? Math.min(STEP_SHADOW_SIZE, q) : q;
  }

  /** Sets the sun's shadow map size; a new size frees the old map so three allocates the new one. */
  private applyShadowSize(force: boolean): void {
    const light = this.shadowLight;
    if (!light) return;
    const size = this.shadowSize();
    if (!force && light.shadow.mapSize.x === size) return;
    light.shadow.mapSize.set(size, size);
    light.shadow.map?.dispose();
    light.shadow.map = null;
  }

  /** Menus behind a covering panel: bloom off. Coming back is instant (no rebuild). */
  set lite(on: boolean) {
    if (on === this.liteMenu) return;
    this.liteMenu = on;
    this.effectsDirty = true;
  }

  /** The quality actually drawn, for the `?perf` overlay: the preset and what the frame budget took off. */
  qualityLabel(): string {
    const off: string[] = this.budget.droppedSteps().map(stepLabel);
    if (this.liteMenu) off.push('menu: bloom off');
    return off.length ? `${this.quality.label} (${off.join(', ')})` : this.quality.label;
  }

  private rebuildPasses() {
    this.passesDirty = false;
    // removeAllPasses does not dispose anything; the render and effect passes are reused.
    this.composer.removeAllPasses();
    this.renderPass.mainScene = this.scene;
    this.renderPass.mainCamera = this.camera;
    this.assemble();
  }

  /** Puts the chain together: render, then the effects (with or without bloom). */
  private assemble() {
    this.effectsDirty = false;
    this.composer.removeAllPasses();
    this.composer.addPass(this.renderPass);
    const effects = this.effectPass();
    effects.mainCamera = this.camera;
    effects.mainScene = this.scene;
    this.composer.addPass(effects);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.composer.setSize(w, h);
  }

  /**
   * The user's preset (or a new world with the same one). Starts with nothing stepped down.
   */
  setQuality(q: QualitySettings, shadowLight?: THREE.DirectionalLight): void {
    this.budget.setPreset(q);
    this.quality = q;
    if (shadowLight && this.reversedDepth) {
      // With reversed depth three applies the shadow bias the other way round: the sun's
      // -0.0004 (towards the light) shadowed whole sunlit walls. Same size, other sign.
      shadowLight.shadow.bias = Math.abs(shadowLight.shadow.bias);
    }
    if (shadowLight) this.shadowLight = shadowLight;
    this.applyShadowSize(true);
    this.applyPixelRatio();
    this.passesDirty = true;
    this.resize();
  }

  private applyPixelRatio(): void {
    this.renderer.setPixelRatio(this.targetRatio());
  }

  private targetRatio(): number {
    return this.budget.targetRatio(window.devicePixelRatio || 1);
  }

  /** Current render pixel ratio, for the perf overlay. */
  get pixelRatio(): number {
    return this.renderer.getPixelRatio();
  }

  /** One frame drawn: the frame budget may change the resolution or give up (or take back) a step. */
  private adapt(now: number): void {
    const change = this.budget.frame(now, this.adaptive, window.devicePixelRatio || 1);
    if (!change) return;
    if (change === 'level') {
      this.applyShadowSize(false);
      this.effectsDirty = true;
    }
    if (this.renderer.getPixelRatio() !== this.targetRatio()) {
      this.applyPixelRatio();
      this.resize();
    }
  }

  /** Moving the window to a screen with another pixel density changes devicePixelRatio. */
  private watchPixelRatio(): void {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const onChange = () => {
      this.applyPixelRatio();
      this.resize();
      this.watchPixelRatio();
    };
    this.dprQuery?.removeEventListener('change', this.dprListener);
    this.dprListener = onChange;
    this.dprQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    this.dprQuery.addEventListener('change', onChange, { once: true });
  }

  private dprListener: () => void = () => {};

  applyAtmosphere(p: AtmospherePreset): void {
    this.hueSat.saturation = p.saturation;
    this.bloom.intensity = p.bloom;
    this.toneMapping.mode = ToneMappingMode.AGX;
    this.renderer.toneMappingExposure = p.exposure;
  }

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render(dt: number): void {
    // The display's frame time (the one requestAnimationFrame gets), not the moment this line runs:
    // the riders' AI takes longer in some frames than others, which would read as uneven frames.
    this.adapt(Number(document.timeline?.currentTime ?? performance.now()));
    // Perf (`shadowRate` step): the shadow map every other frame. three keeps the light's shadow
    // matrix from the frame it drew the map, so the lookup and the map stay in step; only moving
    // things' shadows lag a frame.
    const shadows = this.renderer.shadowMap;
    if (this.budget.dropped('shadowRate')) {
      shadows.autoUpdate = false;
      shadows.needsUpdate = (this.frameNo & 1) === 0;
    } else shadows.autoUpdate = true;
    this.frameNo++;
    if (this.passesDirty) this.rebuildPasses();
    else if (this.effectsDirty) this.assemble();
    this.composer.render(dt);
  }
}
