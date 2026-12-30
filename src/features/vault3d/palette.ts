import type { VaultPalette, VaultThemeMode } from "../../domain/vault";

export const VAULT_PALETTES = {
  dark: {
    shellColor: 0x181b22,
    ribColor: 0x0e1015,
    trimColor: 0x2c313d,
    shardColor: 0x1d212b,
    coreColor: 0x1a0b0e,
    accentColor: 0xd71921,
    hemiSky: 0x9aa6bf,
    hemiGround: 0x120608,
    keyLight: 0xe6ecf8,
    rimLight: 0xff3b44,
  },
  light: {
    shellColor: 0x252932,
    ribColor: 0x14171d,
    trimColor: 0x444b59,
    shardColor: 0x2a2f3a,
    coreColor: 0x240b0f,
    accentColor: 0xc81920,
    hemiSky: 0xffffff,
    hemiGround: 0x291a1c,
    keyLight: 0xffffff,
    rimLight: 0xd71921,
  },
} as const satisfies Record<VaultThemeMode, VaultPalette>;
