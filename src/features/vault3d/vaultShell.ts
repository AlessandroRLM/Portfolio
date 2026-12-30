import * as THREE from "three";
import type { VaultPalette, VaultShell } from "../../domain/vault";

interface ArticulatedDoor {
  readonly group: THREE.Group;
  readonly basePosition: THREE.Vector3;
  readonly openOffset: THREE.Vector3;
  readonly openRotation: THREE.Euler;
}

export class ObsidianVaultShell implements VaultShell {
  readonly root = new THREE.Group();

  private readonly doors: ArticulatedDoor[] = [];
  private readonly topCap = new THREE.Group();
  private readonly bottomCap = new THREE.Group();
  private readonly coreGroup = new THREE.Group();
  private readonly outerRing: THREE.Mesh;
  private readonly innerRing: THREE.Mesh;
  private readonly coreCrystal: THREE.Mesh;
  private readonly coreLight: THREE.PointLight;

  private readonly shellMaterial: THREE.MeshStandardMaterial;
  private readonly ribMaterial: THREE.MeshStandardMaterial;
  private readonly trimMaterial: THREE.MeshStandardMaterial;
  private readonly accentMaterial: THREE.MeshStandardMaterial;
  private readonly coreMaterial: THREE.MeshStandardMaterial;

  constructor(options: { readonly palette: VaultPalette }) {
    const { palette } = options;

    this.shellMaterial = new THREE.MeshStandardMaterial({
      color: palette.shellColor,
      metalness: 0.78,
      roughness: 0.34,
    });

    this.ribMaterial = new THREE.MeshStandardMaterial({
      color: palette.ribColor,
      metalness: 0.62,
      roughness: 0.56,
    });

    this.trimMaterial = new THREE.MeshStandardMaterial({
      color: palette.trimColor,
      metalness: 0.88,
      roughness: 0.24,
    });

    this.accentMaterial = new THREE.MeshStandardMaterial({
      color: palette.accentColor,
      emissive: palette.accentColor,
      emissiveIntensity: 1.6,
      metalness: 0.3,
      roughness: 0.35,
    });

    this.coreMaterial = new THREE.MeshStandardMaterial({
      color: palette.coreColor,
      emissive: palette.accentColor,
      emissiveIntensity: 1.15,
      metalness: 0.55,
      roughness: 0.28,
      flatShading: true,
    });

    this.buildDoors();
    this.buildCaps();

    const coreAssets = this.buildCore(palette);
    this.outerRing = coreAssets.outerRing;
    this.innerRing = coreAssets.innerRing;
    this.coreCrystal = coreAssets.coreCrystal;
    this.coreLight = coreAssets.coreLight;

    this.root.add(this.topCap, this.bottomCap, this.coreGroup);
  }

  private buildDoors(): void {
    const slabGeo = new THREE.BoxGeometry(0.68, 1.88, 0.22);
    const ribGeo = new THREE.BoxGeometry(0.11, 1.78, 0.28);
    const bevelGeo = new THREE.BoxGeometry(0.72, 0.14, 0.26);
    const seamGeo = new THREE.BoxGeometry(0.03, 1.56, 0.04);

    const quadrants: readonly {
      readonly sx: -1 | 1;
      readonly sz: -1 | 1;
    }[] = [
      { sx: -1, sz: 1 },
      { sx: 1, sz: 1 },
      { sx: -1, sz: -1 },
      { sx: 1, sz: -1 },
    ];

    for (const q of quadrants) {
      const group = new THREE.Group();

      const slab = new THREE.Mesh(slabGeo, this.shellMaterial);
      group.add(slab);

      // Gothic vertical structural buttress ribs
      const outerRib = new THREE.Mesh(ribGeo, this.ribMaterial);
      outerRib.position.set(q.sx * 0.24, 0, q.sz * 0.05);
      group.add(outerRib);

      const innerRib = new THREE.Mesh(ribGeo, this.trimMaterial);
      innerRib.scale.set(0.65, 0.92, 0.8);
      innerRib.position.set(-q.sx * 0.18, 0, q.sz * 0.04);
      group.add(innerRib);

      // Horizontal machined gothic collars
      for (const yPos of [-0.62, 0, 0.62]) {
        const collar = new THREE.Mesh(bevelGeo, this.trimMaterial);
        collar.position.set(0, yPos, q.sz * 0.03);
        group.add(collar);
      }

      // Subtle crimson interior seam revealed as the door opens
      const crimsonSeam = new THREE.Mesh(seamGeo, this.accentMaterial);
      crimsonSeam.position.set(-q.sx * 0.34, 0, -q.sz * 0.08);
      group.add(crimsonSeam);

      const basePosition = new THREE.Vector3(q.sx * 0.38, 0, q.sz * 0.38);
      group.position.copy(basePosition);

      const openOffset = new THREE.Vector3(q.sx * 0.82, 0, q.sz * 0.72);
      const openRotation = new THREE.Euler(0, -q.sx * q.sz * 0.42, -q.sx * 0.08);

      this.doors.push({ group, basePosition, openOffset, openRotation });
      this.root.add(group);
    }
  }

  private buildCaps(): void {
    const mainBlock = new THREE.BoxGeometry(1.52, 0.34, 1.52);
    const stepBlock = new THREE.BoxGeometry(1.18, 0.22, 1.18);
    const crownTrim = new THREE.BoxGeometry(1.58, 0.06, 1.58);

    const buildHalf = (target: THREE.Group, signY: -1 | 1): void => {
      const baseMesh = new THREE.Mesh(mainBlock, this.ribMaterial);
      const stepMesh = new THREE.Mesh(stepBlock, this.shellMaterial);
      stepMesh.position.y = signY * 0.26;
      const trimMesh = new THREE.Mesh(crownTrim, this.trimMaterial);
      trimMesh.position.y = -signY * 0.14;
      target.add(baseMesh, stepMesh, trimMesh);
      target.position.y = signY * 1.13;
    };

    buildHalf(this.topCap, 1);
    buildHalf(this.bottomCap, -1);
  }

  private buildCore(palette: VaultPalette): {
    readonly outerRing: THREE.Mesh;
    readonly innerRing: THREE.Mesh;
    readonly coreCrystal: THREE.Mesh;
    readonly coreLight: THREE.PointLight;
  } {
    const coreCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      this.coreMaterial,
    );
    coreCrystal.scale.set(0.85, 1.45, 0.85);

    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.028, 10, 40),
      this.trimMaterial,
    );
    outerRing.rotation.x = Math.PI * 0.32;

    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.54, 0.02, 8, 32),
      this.accentMaterial,
    );
    innerRing.rotation.y = Math.PI * 0.25;

    const coreLight = new THREE.PointLight(palette.accentColor, 4, 7, 2);
    coreLight.position.set(0, 0, 0.15);

    this.coreGroup.add(coreCrystal, outerRing, innerRing, coreLight);

    return { outerRing, innerRing, coreCrystal, coreLight };
  }

  update(openProgress: number, elapsedSeconds: number): void {
    const eased = 1 - Math.pow(1 - openProgress, 2.2);

    for (const door of this.doors) {
      door.group.position.set(
        door.basePosition.x + door.openOffset.x * eased,
        door.basePosition.y + door.openOffset.y * eased,
        door.basePosition.z + door.openOffset.z * eased,
      );
      door.group.rotation.set(
        door.openRotation.x * eased,
        door.openRotation.y * eased,
        door.openRotation.z * eased,
      );
    }

    this.topCap.position.y = 1.13 + eased * 0.72;
    this.bottomCap.position.y = -1.13 - eased * 0.72;

    // Subtle living core motion + crimson luminance rising as vault opens
    this.coreCrystal.rotation.y = elapsedSeconds * 0.55;
    this.coreCrystal.rotation.x = Math.sin(elapsedSeconds * 0.4) * 0.12;
    this.outerRing.rotation.z = elapsedSeconds * 0.32;
    this.outerRing.rotation.y = elapsedSeconds * 0.22;
    this.innerRing.rotation.x = -elapsedSeconds * 0.48;
    this.innerRing.rotation.z = -elapsedSeconds * 0.26;

    const coreScale = 0.76 + eased * 0.34;
    this.coreGroup.scale.setScalar(coreScale);
    this.coreLight.intensity = 3.5 + eased * 24;
    this.coreMaterial.emissiveIntensity = 0.75 + eased * 1.4;
    this.accentMaterial.emissiveIntensity = 0.9 + eased * 1.45;
  }

  applyPalette(palette: VaultPalette): void {
    this.shellMaterial.color.setHex(palette.shellColor);
    this.ribMaterial.color.setHex(palette.ribColor);
    this.trimMaterial.color.setHex(palette.trimColor);
    this.coreMaterial.color.setHex(palette.coreColor);
    this.coreMaterial.emissive.setHex(palette.accentColor);
    this.accentMaterial.color.setHex(palette.accentColor);
    this.accentMaterial.emissive.setHex(palette.accentColor);
    this.coreLight.color.setHex(palette.accentColor);
  }

  dispose(): void {
    const geometries = new Set<THREE.BufferGeometry>();
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        geometries.add(obj.geometry);
      }
    });
    for (const geo of geometries) {
      geo.dispose();
    }
    this.shellMaterial.dispose();
    this.ribMaterial.dispose();
    this.trimMaterial.dispose();
    this.accentMaterial.dispose();
    this.coreMaterial.dispose();
  }
}
