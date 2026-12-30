import * as THREE from "three";
import type { VaultThemeMode } from "../../domain/vault";

interface SoftboxSpec {
  readonly position: readonly [number, number, number];
  readonly lookAt: readonly [number, number, number];
  readonly size: readonly [number, number];
  readonly rgb: readonly [number, number, number];
}

const DARK_STUDIO_SOFTBOXES: readonly SoftboxSpec[] = [
  // Restrained overhead cool key strip — kisses 45° chamfers & steel rails without washing flat faces
  {
    position: [-2.8, 6.4, 4.4],
    lookAt: [0, 0, 0],
    size: [6.4, 1.15],
    rgb: [2.3, 2.5, 2.9],
  },
  // Front-left slim vertical strip — sculpts fluted heatsink ribs & diamond knurl peaks
  {
    position: [-6.6, 0.8, 3.6],
    lookAt: [0, 0, 0],
    size: [1.3, 6.4],
    rgb: [1.7, 1.9, 2.2],
  },
  // Front-right muted silver bounce — picks up perforated grill bevel rings & corner hex bolts
  {
    position: [6.4, 1.6, 3.2],
    lookAt: [0, 0, 0],
    size: [1.8, 5.2],
    rgb: [1.1, 1.2, 1.4],
  },
  // Rear-right surgical crimson rim strip — subtle obsidian edge catchlight matching comp-3
  {
    position: [4.2, -1.8, -5.6],
    lookAt: [0, 0, 0],
    size: [4.8, 1.8],
    rgb: [2.1, 0.14, 0.18],
  },
  // Whisper-low under-floor cool fill so lower chamfers remain legible
  {
    position: [0, -6.2, 1.8],
    lookAt: [0, 0, 0],
    size: [5.4, 3.4],
    rgb: [0.28, 0.32, 0.38],
  },
];

const LIGHT_STUDIO_SOFTBOXES: readonly SoftboxSpec[] = [
  {
    position: [-2.4, 6.5, 4.5],
    lookAt: [0, 0, 0],
    size: [7.6, 2.0],
    rgb: [3.6, 3.8, 4.1],
  },
  {
    position: [-6.2, 1.0, 4.0],
    lookAt: [0, 0, 0],
    size: [2.2, 6.8],
    rgb: [2.7, 2.9, 3.2],
  },
  {
    position: [6.2, 1.5, 3.8],
    lookAt: [0, 0, 0],
    size: [2.6, 6.0],
    rgb: [2.2, 2.3, 2.6],
  },
  {
    position: [4.2, -1.6, -5.4],
    lookAt: [0, 0, 0],
    size: [4.8, 2.0],
    rgb: [2.0, 0.18, 0.22],
  },
  {
    position: [0, -6.0, 2.0],
    lookAt: [0, 0, 0],
    size: [6.4, 4.4],
    rgb: [0.95, 1.0, 1.08],
  },
];

/**
 * Generates a high-contrast dark architectural studio softbox IBL cubemap
 * via PMREMGenerator. Replaces generic RoomEnvironment so dark anodized
 * aluminum stays obsidian while machined bevels and steel rails catch sharp highlights.
 */
export function createStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  mode: VaultThemeMode,
): THREE.WebGLRenderTarget {
  const studioScene = new THREE.Scene();
  studioScene.background = new THREE.Color(mode === "dark" ? 0x050608 : 0x1b1e24);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const enclosureGeo = new THREE.BoxGeometry(20, 20, 20);
  const enclosureMat = new THREE.MeshBasicMaterial({
    color: mode === "dark" ? 0x06070a : 0x22262e,
    side: THREE.BackSide,
  });
  geometries.push(enclosureGeo);
  materials.push(enclosureMat);
  studioScene.add(new THREE.Mesh(enclosureGeo, enclosureMat));

  const specs =
    mode === "dark" ? DARK_STUDIO_SOFTBOXES : LIGHT_STUDIO_SOFTBOXES;

  for (const spec of specs) {
    const geo = new THREE.PlaneGeometry(spec.size[0], spec.size[1]);
    const color = new THREE.Color().setRGB(
      spec.rgb[0],
      spec.rgb[1],
      spec.rgb[2],
    );
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
    });
    const panel = new THREE.Mesh(geo, mat);
    panel.position.set(spec.position[0], spec.position[1], spec.position[2]);
    panel.lookAt(spec.lookAt[0], spec.lookAt[1], spec.lookAt[2]);
    studioScene.add(panel);
    geometries.push(geo);
    materials.push(mat);
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  const renderTarget = pmrem.fromScene(studioScene, 0.035);
  pmrem.dispose();

  for (const geo of geometries) {
    geo.dispose();
  }
  for (const mat of materials) {
    mat.dispose();
  }

  return renderTarget;
}
