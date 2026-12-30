import type * as THREE from "three";

export interface VaultShardInput {
  readonly id: string;
  readonly label: string;
  readonly detail: string;
}

export interface VaultShell {
  readonly root: THREE.Object3D;
  update(openProgress: number, elapsedSeconds: number): void;
  applyPalette(palette: VaultPalette): void;
  dispose(): void;
}

export type VaultThemeMode = "dark" | "light";

export interface VaultPointerState {
  readonly x: number;
  readonly y: number;
  readonly dragYaw: number;
  readonly dragPitch: number;
}

export interface VaultProgressSource {
  getProgress(): number;
  setManualOpen(isOpen: boolean): void;
  isManualOpen(): boolean;
  dispose(): void;
}

export interface VaultPointerSource {
  getState(): VaultPointerState;
  dispose(): void;
}

export interface VaultPalette {
  readonly shellColor: number;
  readonly ribColor: number;
  readonly trimColor: number;
  readonly shardColor: number;
  readonly coreColor: number;
  readonly accentColor: number;
  readonly hemiSky: number;
  readonly hemiGround: number;
  readonly keyLight: number;
  readonly rimLight: number;
}

export interface VaultControllerHandle {
  setTheme(mode: VaultThemeMode): void;
  toggleInspect(): boolean;
  isInspecting(): boolean;
  dispose(): void;
}
