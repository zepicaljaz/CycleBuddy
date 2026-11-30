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
 * What the frame budget gives up, in this order, once dynamic resolution is already at
 * its floor (1 device pixel per CSS pixel): the 4096² shadow map (to 2048²), then bloom.
 * Only steps the chosen preset has are used; nothing ever goes above it.
 */
type Step = 'shadows' | 'bloom';
const STEP_ORDER: readonly Step[] = ['shadows', 'bloom'];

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
const STEP_SHADOW_SIZE = 2048;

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
  private effectPassBloom: EffectPass | null = null;
  private effectPassPlain: EffectPass | null = null;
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
   * Dynamic resolution, on during a ride. The render scale steps down when frames run long
   * and back up when there is headroom, between 1 device pixel per CSS pixel and the quality's
   * own cap. Menus draw at a fixed 30 fps on purpose, so they never adapt.
   */
  adaptive = false;
  private scale = 1;
  private frameMs: number[] = [];
  /**
   * Perf: the display's frame interval, so a 120 Hz screen aims at 120 fps (8.3 ms) and a 60 Hz one
   * at 60. The shortest 10th-percentile frame of any 1 s window so far (frames are never shorter
   * than the refresh), never under 6 ms (165 Hz). Starts at 60 Hz and resets with the quality.
   */
  private vsyncMs = 1000 / 60;
  private lastFrameAt = 0;
  private windowStart = 0;
  private goodSince = 0;
  /** After a step up that had to come straight back down, stay below it for a while. */
  private ceiling = 1;
  private ceilingUntil = 0;
  private lastStepUp = 0;
  /**
   * Perf: auto step-down below the chosen preset (see STEP_ORDER). `level` steps are off.
   * Down after 3 s over budget at the resolution floor; back up, one step at a time and
   * before any resolution, after 10 s keeping up. A step back up that does not hold for 8 s
   * blocks the next try for 2 minutes. Only while riding (`adaptive`).
   */
  private steps: Step[] = [];
  private level = 0;
  private badAtFloor = 0;
  private lastLevelUp = 0;
  private levelBlockUntil = 0;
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

  /** The effect pass for the current bloom setting. Bloom that is off is left out, not drawn at zero. */
  private effectPass(): EffectPass {
    if (this.useBloom()) {
      this.effectPassBloom ??= new EffectPass(this.camera, this.bloom, this.toneMapping, this.hueSat, this.clampSat, this.contrast, this.vignette, this.clampEnd, this.smaa);
      return this.effectPassBloom;
    }
    this.effectPassPlain ??= new EffectPass(this.camera, this.toneMapping, this.hueSat, this.clampSat, this.contrast, this.vignette, this.clampEnd, this.smaa);
    return this.effectPassPlain;
  }

  private dropped(step: Step): boolean {
    const i = this.steps.indexOf(step);
    return i >= 0 && i < this.level;
  }

  private useBloom(): boolean {
    return this.quality.bloom && !this.liteMenu && !this.dropped('bloom');
  }

  private shadowSize(): number {
    return this.dropped('shadows') ? Math.min(STEP_SHADOW_SIZE, this.quality.shadowMapSize) : this.quality.shadowMapSize;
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

  private setLevel(level: number): void {
    this.level = level;
    this.applyShadowSize(false);
    this.effectsDirty = true;
  }

  /** The quality actually drawn, for the `?perf` overlay: the preset and what the frame budget took off. */
  qualityLabel(): string {
    const off: string[] = this.steps.slice(0, this.level).map((s) => (s === 'shadows' ? `shadows ${STEP_SHADOW_SIZE}` : 'bloom off'));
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
   * The user's preset (or a new world with the same one). A different preset starts with
   * nothing stepped down; the same preset keeps the steps the last ride needed.
   */
  setQuality(q: QualitySettings, shadowLight?: THREE.DirectionalLight): void {
    if (q !== this.quality) {
      this.level = 0;
      this.levelBlockUntil = 0;
    }
    this.quality = q;
    if (shadowLight && this.reversedDepth) {
      // With reversed depth three applies the shadow bias the other way round: the sun's
      // -0.0004 (towards the light) shadowed whole sunlit walls. Same size, other sign.
      shadowLight.shadow.bias = Math.abs(shadowLight.shadow.bias);
    }
    if (shadowLight) this.shadowLight = shadowLight;
    this.steps = STEP_ORDER.filter((s) => (s === 'bloom' ? q.bloom : q.shadowMapSize > STEP_SHADOW_SIZE));
    this.level = Math.min(this.level, this.steps.length);
    this.badAtFloor = 0;
    this.applyShadowSize(true);
    this.scale = 1;
    this.ceilingUntil = 0;
    this.vsyncMs = 1000 / 60;
    this.applyPixelRatio();
    this.passesDirty = true;
    this.resize();
  }

  private applyPixelRatio(): void {
    this.renderer.setPixelRatio(this.targetRatio());
  }

  /** Pixel ratio the scale asks for: the quality cap times the scale, never under 1 (or the screen's own). */
  private targetRatio(): number {
    const top = Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio);
    const floor = Math.min(top, 1);
    return Math.max(floor, Math.round(top * this.scale * 20) / 20);
  }

  /** The resolution cannot go lower (1 device pixel per CSS pixel, or the screen's own). */
  private atFloor(): boolean {
    return this.targetRatio() <= Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio, 1) + 1e-9;
  }

  /** Current render pixel ratio, for the perf overlay. */
  get pixelRatio(): number {
    return this.renderer.getPixelRatio();
  }

  /**
   * One frame drawn. Over each 1 s window the median frame time decides, against the display's
   * frame interval (`vsyncMs`): over 1.2 intervals (20 ms at 60 Hz, 10 ms at 120 Hz) the scale
   * drops a step; at or under 1.05 intervals (keeping up) for 4 s it climbs a step. A climb that
   * has to come back within 6 s caps the scale there for 60 s.
   */
  private adapt(now: number): void {
    const dt = this.lastFrameAt ? now - this.lastFrameAt : 0;
    this.lastFrameAt = now;
    if (!this.adaptive || dt <= 0 || dt > 250) {
      // Paused, hidden or not riding: start the next window fresh.
      this.frameMs.length = 0;
      this.windowStart = now;
      this.goodSince = 0;
      return;
    }
    this.frameMs.push(dt);
    if (now - this.windowStart < 1000) return;
    const sorted = this.frameMs.sort((a, b) => a - b);
    const median = sorted[sorted.length >> 1];
    if (sorted.length >= 20) this.vsyncMs = Math.max(6, Math.min(this.vsyncMs, sorted[Math.floor(sorted.length * 0.1)]));
    this.frameMs.length = 0;
    this.windowStart = now;
    const before = this.targetRatio();
    const slow = median > this.vsyncMs * 1.2;
    const keepingUp = median <= this.vsyncMs * 1.05;
    if (slow && this.atFloor()) {
      // Resolution has nothing left to give: after 3 s like this, drop the next effect.
      this.goodSince = 0;
      this.badAtFloor++;
      if (this.badAtFloor >= 3 && this.level < this.steps.length) {
        if (now - this.lastLevelUp < 8000) this.levelBlockUntil = now + 120000;
        this.setLevel(this.level + 1);
        this.badAtFloor = 0;
      }
      return;
    }
    this.badAtFloor = 0;
    if (keepingUp && this.level > 0 && now >= this.levelBlockUntil) {
      // Effects come back before resolution climbs, the last one dropped first.
      if (!this.goodSince) this.goodSince = now;
      if (now - this.goodSince >= 10000) {
        this.setLevel(this.level - 1);
        this.lastLevelUp = now;
        this.goodSince = now;
      }
      return;
    }
    if (slow) {
      this.goodSince = 0;
      if (now - this.lastStepUp < 6000) {
        this.ceiling = this.scale - 0.1;
        this.ceilingUntil = now + 60000;
      }
      this.scale = Math.max(0.3, this.scale - 0.1);
    } else if (keepingUp) {
      if (!this.goodSince) this.goodSince = now;
      const cap = now < this.ceilingUntil ? this.ceiling : 1;
      if (now - this.goodSince >= 4000 && this.scale < cap - 1e-6) {
        this.scale = Math.min(cap, this.scale + 0.1);
        this.lastStepUp = now;
        this.goodSince = now;
      }
    } else this.goodSince = 0;
    if (this.targetRatio() !== before) {
      this.applyPixelRatio();
      this.resize();
    } else if (slow) this.scale = Math.max(this.scale, this.floorScale());
  }

  /** The scale at which the ratio reaches its floor; going lower changes nothing. */
  private floorScale(): number {
    const top = Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio);
    return Math.min(1, Math.min(top, 1) / top);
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
    this.adapt(performance.now());
    if (this.passesDirty) this.rebuildPasses();
    else if (this.effectsDirty) this.assemble();
    this.composer.render(dt);
  }
}
