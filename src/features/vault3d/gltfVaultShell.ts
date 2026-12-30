import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import type { VaultPalette, VaultShell } from "../../domain/vault";

function disposeMaterialTextures(material: THREE.Material): void {
  for (const value of Object.values(material)) {
    if (value instanceof THREE.Texture) {
      value.dispose();
    }
  }
}

/**
 * Loads the Blender-authored Obsidian Vault GLB (meshopt + WebP PBR maps + Cycles-baked AO)
 * and scrubs its exported glTF AnimationClips (linked telescopic steel rails,
 * articulated V-linkage struts, and monocoque armor shells) via AnimationMixer.
 */
export class GltfVaultShell implements VaultShell {
  readonly root: THREE.Group;

  private readonly mixer: THREE.AnimationMixer | null;
  private readonly maxDuration: number;
  private readonly coreLight: THREE.PointLight;
  private readonly crimsonMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly pcbMaterials: THREE.MeshStandardMaterial[] = [];

  private constructor(options: {
    readonly scene: THREE.Group;
    readonly animations: readonly THREE.AnimationClip[];
    readonly palette: VaultPalette;
  }) {
    this.root = options.scene;

    if (options.animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(this.root);
      let longest = 0;
      for (const clip of options.animations) {
        const action = this.mixer.clipAction(clip);
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
        action.play();
        if (clip.duration > longest) {
          longest = clip.duration;
        }
      }
      this.maxDuration = longest;
      this.mixer.setTime(0);
    } else {
      this.mixer = null;
      this.maxDuration = 0;
    }

    const visitedMats = new Set<THREE.Material>();
    this.root.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const mats = Array.isArray(child.material)
        ? child.material
        : [child.material];
      for (const mat of mats) {
        if (visitedMats.has(mat)) continue;
        visitedMats.add(mat);

        if (!(mat instanceof THREE.MeshStandardMaterial)) continue;

        // Keep baked Cycles AO realistic without exceeding 1.0 (threejs-materials rule)
        if (mat.aoMap) {
          mat.aoMapIntensity = 0.92;
        }

        if (mat.name.includes("Crimson")) {
          this.crimsonMaterials.push(mat);
        } else if (mat.name.includes("PCB")) {
          this.pcbMaterials.push(mat);
        }
      }
    });

    const coreAnchor = this.root.getObjectByName("Core_Spine") ?? this.root;
    this.coreLight = new THREE.PointLight(
      options.palette.accentColor,
      1.2,
      5.2,
      2,
    );
    this.coreLight.position.set(0, 0, 0.65);
    coreAnchor.add(this.coreLight);
  }

  static async load(options: {
    readonly url: string;
    readonly palette: VaultPalette;
  }): Promise<GltfVaultShell> {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(options.url);
    return new GltfVaultShell({
      scene: gltf.scene,
      animations: gltf.animations,
      palette: options.palette,
    });
  }

  update(openProgress: number, elapsedSeconds: number): void {
    const clamped = Math.min(Math.max(openProgress, 0), 1);
    const eased = 1 - Math.pow(1 - clamped, 2.15);

    if (this.mixer && this.maxDuration > 0) {
      const safeEnd = Math.max(this.maxDuration - 0.002, 0);
      this.mixer.setTime(eased * safeEnd);
    }

    const breathe = Math.sin(elapsedSeconds * 1.9);
    // Internal core light illuminates the hollow chamber right behind the real 3D punched holes!
    this.coreLight.intensity = 2.6 + eased * 9.5 + breathe * 0.55;

    // Crimson processor pins & side reactor bars visible through real holes when closed, blooming when open
    const coreEmissive = 1.05 + eased * 1.25 + breathe * 0.14;
    for (const mat of this.crimsonMaterials) {
      mat.emissiveIntensity = coreEmissive;
    }

    // Subtle etched PCB signal veins on front/back/side core boards
    const pcbEmissive = 0.28 + eased * 0.78 + breathe * 0.08 * eased;
    for (const mat of this.pcbMaterials) {
      mat.emissiveIntensity = pcbEmissive;
    }
  }

  applyPalette(palette: VaultPalette): void {
    this.coreLight.color.setHex(palette.accentColor);
    for (const mat of this.crimsonMaterials) {
      mat.emissive.setHex(palette.accentColor);
    }
  }

  dispose(): void {
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer.uncacheRoot(this.root);
    }

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();

    this.root.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        geometries.add(child.geometry);
        const list = Array.isArray(child.material)
          ? child.material
          : [child.material];
        for (const mat of list) {
          materials.add(mat);
        }
      }
    });

    for (const geo of geometries) {
      geo.dispose();
    }
    for (const mat of materials) {
      disposeMaterialTextures(mat);
      mat.dispose();
    }
  }
}
