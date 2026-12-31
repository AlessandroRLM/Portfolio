import * as THREE from "three";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { CSS2DRenderer } from "three/addons/renderers/CSS2DRenderer.js";
import type {
  VaultControllerHandle,
  VaultPointerSource,
  VaultProgressSource,
  VaultShardInput,
  VaultShell,
  VaultThemeMode,
} from "../../domain/vault";
import { EtherealCircuitSystem } from "./circuitSystem";
import { VAULT_PALETTES } from "./palette";
import { createStudioEnvironment } from "./studioEnvironment";

export interface VaultSceneControllerOptions {
  readonly container: HTMLElement;
  readonly shell: VaultShell;
  readonly shards: readonly VaultShardInput[];
  readonly initialTheme: VaultThemeMode;
  readonly progressSource: VaultProgressSource;
  readonly pointerSource: VaultPointerSource;
  readonly reducedMotion: boolean;
}

export class VaultSceneController implements VaultControllerHandle {
  private readonly container: HTMLElement;
  private readonly progressSource: VaultProgressSource;
  private readonly pointerSource: VaultPointerSource;
  private readonly reducedMotion: boolean;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly labelRenderer: CSS2DRenderer;
  private readonly bloomPass: UnrealBloomPass | null;
  private readonly scene: THREE.Scene;
  private envRenderTarget: THREE.WebGLRenderTarget;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly assemblyRoot = new THREE.Group();
  private readonly timer: THREE.Timer;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;

  private readonly vaultShell: VaultShell;
  private readonly circuitSystem: EtherealCircuitSystem;

  private readonly baseYaw = -0.52;
  private readonly basePitch = 0.14;

  private readonly resizeObserver: ResizeObserver;
  private readonly intersectionObserver: IntersectionObserver;

  private smoothedOpen = 0;
  private smoothedYaw = 0;
  private smoothedPitch = 0;
  private elapsedSeconds = 0;
  private isVisible = true;
  private disposed = false;

  constructor(options: VaultSceneControllerOptions) {
    this.container = options.container;
    this.progressSource = options.progressSource;
    this.pointerSource = options.pointerSource;
    this.reducedMotion = options.reducedMotion;
    this.vaultShell = options.shell;

    const palette = VAULT_PALETTES[options.initialTheme];

    const width = Math.max(this.container.clientWidth, 240);
    const height = Math.max(this.container.clientHeight, 220);

    // HalfFloatType HDR buffer unlocks Three.js r188 built-in setEffects() with native MSAA preserved
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      outputBufferType: THREE.HalfFloatType,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure =
      options.initialTheme === "dark" ? 0.86 : 1.02;
    this.renderer.domElement.className = "vault-canvas";
    this.container.appendChild(this.renderer.domElement);

    // Restrained HDR Bloom: high threshold (1.35) blooms ONLY crimson core pins & optical signal peaks
    if (!this.reducedMotion) {
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        options.initialTheme === "dark" ? 0.22 : 0.12,
        0.38,
        1.35,
      );
      this.renderer.setEffects([this.bloomPass]);
    } else {
      this.bloomPass = null;
    }

    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.domElement.className = "vault-labels-layer";
    this.container.appendChild(this.labelRenderer.domElement);

    this.scene = new THREE.Scene();

    // Custom Dark Architectural Studio Softbox IBL for restrained obsidian chamfer contrast
    this.envRenderTarget = createStudioEnvironment(
      this.renderer,
      options.initialTheme,
    );
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity =
      options.initialTheme === "dark" ? 0.60 : 0.90;

    this.camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 40);
    this.camera.position.set(0, 0.14, 6.95);
    this.camera.lookAt(0, -0.02, 0);

    // Sculpted low-key architectural lighting — keeps obsidian dark and highlights razor-sharp
    this.hemiLight = new THREE.HemisphereLight(
      palette.hemiSky,
      palette.hemiGround,
      0.16,
    );
    this.keyLight = new THREE.DirectionalLight(palette.keyLight, 1.05);
    this.keyLight.position.set(-4.2, 5.4, 4.8);

    this.rimLight = new THREE.DirectionalLight(palette.rimLight, 0.95);
    this.rimLight.position.set(4.5, -1.2, -3.6);

    this.scene.add(this.hemiLight, this.keyLight, this.rimLight);

    this.circuitSystem = new EtherealCircuitSystem({
      shards: options.shards,
      palette,
    });

    this.assemblyRoot.add(this.vaultShell.root, this.circuitSystem.root);
    this.assemblyRoot.rotation.y = this.baseYaw;
    this.assemblyRoot.rotation.x = this.basePitch;
    this.scene.add(this.assemblyRoot);

    this.timer = new THREE.Timer();
    this.timer.connect(document);

    this.syncSize();

    // Pre-compile shaders asynchronously to prevent first-frame scroll stutter
    void this.renderer.compileAsync(this.scene, this.camera);

    this.resizeObserver = new ResizeObserver(() => {
      this.syncSize();
    });
    this.resizeObserver.observe(this.container);

    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (!first) return;
        this.isVisible = first.isIntersecting;
        this.updateLoopState();
      },
      { threshold: 0.02 },
    );
    this.intersectionObserver.observe(this.container);

    this.renderSingleFrame(0);
    this.updateLoopState();
  }

  private syncSize(): void {
    const width = Math.max(this.container.clientWidth, 240);
    const height = Math.max(this.container.clientHeight, 220);
    this.camera.aspect = width / height;
    this.camera.position.z = width < 480 ? 7.85 : 6.95;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.labelRenderer.setSize(width, height);
    if (this.reducedMotion) {
      this.renderSingleFrame(0);
    }
  }

  private updateLoopState(): void {
    if (this.disposed) return;
    if (this.reducedMotion || !this.isVisible) {
      this.renderer.setAnimationLoop(null);
      return;
    }
    this.renderer.setAnimationLoop(() => {
      this.timer.update();
      const dt = Math.min(this.timer.getDelta(), 0.05);
      this.renderSingleFrame(dt);
    });
  }

  private renderSingleFrame(dt: number): void {
    const targetOpen = this.progressSource.getProgress();
    const pointer = this.pointerSource.getState();

    if (this.reducedMotion) {
      this.smoothedOpen = targetOpen;
      this.smoothedYaw = this.baseYaw;
      this.smoothedPitch = this.basePitch;
    } else {
      this.elapsedSeconds += dt;
      const damp = 1 - Math.exp(-7.5 * Math.max(dt, 0.016));
      this.smoothedOpen += (targetOpen - this.smoothedOpen) * damp;

      // Subtle architectural sway around the iconic 3/4 view; full drag orbit remains free
      const idleSway = Math.sin(this.elapsedSeconds * 0.28) * 0.11;
      const targetYaw =
        this.baseYaw + idleSway + pointer.x * 0.26 + pointer.dragYaw;
      const targetPitch = this.basePitch + pointer.y * 0.12 + pointer.dragPitch;

      this.smoothedYaw += (targetYaw - this.smoothedYaw) * damp;
      this.smoothedPitch += (targetPitch - this.smoothedPitch) * damp;
    }

    this.assemblyRoot.rotation.y = this.smoothedYaw;
    this.assemblyRoot.rotation.x = this.smoothedPitch;

    this.vaultShell.update(this.smoothedOpen, this.elapsedSeconds);
    this.circuitSystem.update(this.smoothedOpen, this.elapsedSeconds);

    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);
  }

  setTheme(mode: VaultThemeMode): void {
    const palette = VAULT_PALETTES[mode];

    const previousEnv = this.envRenderTarget;
    this.envRenderTarget = createStudioEnvironment(this.renderer, mode);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = mode === "dark" ? 0.60 : 0.90;
    this.renderer.toneMappingExposure = mode === "dark" ? 0.86 : 1.02;
    previousEnv.dispose();

    if (this.bloomPass) {
      this.bloomPass.strength = mode === "dark" ? 0.22 : 0.12;
    }

    this.hemiLight.color.setHex(palette.hemiSky);
    this.hemiLight.groundColor.setHex(palette.hemiGround);
    this.keyLight.color.setHex(palette.keyLight);
    this.rimLight.color.setHex(palette.rimLight);
    this.vaultShell.applyPalette(palette);
    this.circuitSystem.applyPalette(palette);

    if (this.reducedMotion) {
      this.renderSingleFrame(0);
    }
  }

  toggleInspect(): boolean {
    const next = !this.progressSource.isManualOpen();
    this.progressSource.setManualOpen(next);
    if (this.reducedMotion) {
      this.renderSingleFrame(0);
    }
    return next;
  }

  isInspecting(): boolean {
    return this.progressSource.isManualOpen();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.renderer.setEffects([]);
    this.bloomPass?.dispose();
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    this.progressSource.dispose();
    this.pointerSource.dispose();
    this.timer.dispose();
    this.vaultShell.dispose();
    this.circuitSystem.dispose();
    this.envRenderTarget.dispose();
    this.renderer.domElement.remove();
    this.labelRenderer.domElement.remove();
    this.renderer.dispose();
  }
}
