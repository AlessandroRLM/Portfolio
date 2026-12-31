# Design System — Alessandro López Medina Portfolio (Obsidian Engine)

## Visual Theme & Atmosphere

Dark-first industrial minimalism fusing brutalist architectural gravity, machined dark obsidian hardware, and subtle gothic structural verticality, anchored by a single surgical crimson accent (`#D71921`). The hero stays low-density and atmospheric so the interactive 3D Obsidian Vault leads; modular bento compartments live strictly below the hero in the curated work showcase.

## Color Tokens (`src/styles/tokens.css`)

### Dark Default (`:root`, `[data-theme="dark"]`)
- **Obsidian Void (`--bg`)**: `#07080a` — Primary page ground
- **Carbon Surface (`--surface`)**: `#101216` — Bento tiles, cards, form container
- **Elevated Carbon (`--surface-elevated`)**: `#161920` — Interactive hover surface
- **Chalk Ink (`--fg`)**: `#f2f3f5` — Primary headings, numbers, copy
- **Muted Steel (`--fg-2`)**: `#a4a9b4` — Secondary prose and labels (WCAG AA > 8:1)
- **Quiet Ash (`--fg-3`)**: `#838894` — Metadata and placeholders (WCAG AA > 5.3:1)
- **Hairline Border (`--border`)**: `rgba(242, 243, 245, 0.1)` — Structural elevation (single elevation mechanism; no drop shadows)
- **Signal Crimson (`--accent`)**: `#d71921` — Restrained single accent reserved strictly for the live status dot, 3D vault interior core/rim illumination, numeric separators, focus outlines, and experience markers

### Optional Light Theme (`[data-theme="light"]`)
- **Matte Hardware Stone (`--bg`)**: `#f2f2f0`
- **Pure Tile (`--surface`)**: `#ffffff`
- **Charcoal Ink (`--fg`)**: `#111214`
- **Signal Crimson (`--accent`)**: `#c81920`

## Typography (`src/styles/base.css`)

- **Display & Body (`--font-sans`)**: Self-hosted variable `Schibsted Grotesk` (`400–600`, `src/assets/fonts/schibsted-grotesk-*.woff2`). Sentence-case headings, tight tracking (`-0.03em` to `-0.035em`), balanced wrapping, body measure `48–68ch`.
- **Metadata & Tabular Figures (`--font-mono`)**: Self-hosted variable `Chivo Mono` (`400–500`, `src/assets/fonts/chivo-mono-*.woff2`). Reserved strictly for navigation controls, 3D shard keyword chips, tabular data, code identifiers, and provenance tags.

## Architecture & SOLID Boundaries

- **Static Astro SSG (`astro.config.mjs`)**: Zero framework JS shipped to the client by default; static bilingual routes `/` (`src/pages/index.astro`) and `/en/` (`src/pages/en/index.astro`) built from Zod-validated Content Collections (`src/content.config.ts`, `src/content/portfolio/{es,en}.json`) via `src/repositories/portfolioRepository.ts`.
- **3D Opening Obsidian Vault (`src/features/vault3d/`)**:
  - `public/models/obsidian-vault.glb` (`scripts/build_obsidian_vault.py` + `scripts/generate_vault_textures.py`) — Blender-authored genuinely hollow chamfered octagonal monocoque with continuous wrap-around 45° fluted heatsink ribs, recessed vertical diamond-knurled grip, **physically punched 3D perforated side grills** (`14×20 = 280` real empty holes per side with `0.042` extruded metal wall thickness looking directly into the crimson-lit `Core_Spine` reactor bars & PCB), countersunk corner hex fastener assemblies, interlocking crown latches, interior rail receiver bushings and perimeter gussets, layered central processor spine (`Core_Spine`) with etched front/back/side PCB traces, micro-heatsink fins, SMD capacitors, 4 brushed-steel telescopic linear guide rails, 8 slotted articulated V-linkage struts, physically calibrated high-contrast `1024px` anodized CNC aluminum / `512px` diamond-knurl & PCB PBR maps (`metallic 0.62–0.76`, mid-dark albedo `0.22–0.46` sRGB), Cycles-baked Ambient Occlusion (`384px` `UV_AO` / `TEXCOORD_1`), per-rigid-part mesh joining (`19` rigid mesh objects), and 18 exported 60-frame glTF `AnimationClips` optimized via `@gltf-transform/cli` (`meshopt` + WebP PBR maps, `2.17 MB`).
  - `studioEnvironment.ts` — Custom low-key dark architectural softbox IBL (`PMREMGenerator`, replacing generic `RoomEnvironment`) with restrained overhead/side cool key strips and a rear crimson edge-catchlight strip so anodized obsidian aluminum shows full surface grain while chamfered bevels pop cleanly.
  - `gltfVaultShell.ts` — Loads the meshopt GLB and scrubs its exported glTF `AnimationClips` via `THREE.AnimationMixer`, drives internal crimson `PointLight` illuminating the real hollow chambers behind the punched 3D grill holes, balances baked `aoMapIntensity`, and lifts open-state core pin/PCB emissives smoothly into the HDR bloom threshold (`vaultShell.ts` retained as procedural fallback).
  - `circuitSystem.ts` — Open/Closed binary PCB optical circuit system radiating dense 90°/45° motherboard bus bundles (14 vertical + 8 lateral core-pin lanes + `N` dynamic keyword traces from `shards`) formed from streaming camera-facing `"0"` and `"1"` monospace billboard glyphs (`BufferGeometry` + 2-cell glyph atlas + additive GLSL `ShaderMaterial`, 1 batched draw call) layered over subtle ghost PCB guide tracks, circular solder via pads, and thin technical leader `CSS2DObject` callouts.
  - `inputDrivers.ts` — Dependency-injected `ScrollVaultProgressDriver` (scroll + manual inspect toggle) and `CanvasPointerDriver` (pointer tilt + desktop drag orbit).
  - `vaultController.ts` — Three.js r188 `WebGLRenderer` (`HalfFloatType` HDR buffer + built-in `setEffects([UnrealBloomPass])` preserving native MSAA and transparent alpha) + `CSS2DRenderer` + `THREE.Timer` + `compileAsync()` shader pre-warm, DPR cap (`<= 2`), `IntersectionObserver` offscreen pause, `ResizeObserver`, `prefers-reduced-motion` static-openable handling, and full resource disposal.
- **Contact Form (`src/services/`, `src/lib/contactController.ts`)**: Pure `DefaultContactValidator` (discriminated `ValidationResult`) and `EmailJSTransport` (discriminated `EmailSendResult`) injected into `ContactController` via `src/lib/bootstrap.ts`.

## Layout & Responsive Architecture (`src/styles/components.css`)

- **Mobile-first only**: Base rules target `375px–430px` phones (`min-height: 44px+` touch targets, zero `max-width` overrides). Progressive breakpoints at `min-width: 720px`, `820px`, `900px`, `960px`, and `1080px` up to `--maxw: 1380px`.
- **Sticky hero & 7-section narrative cadence**: Sticky scroll-runway hero (`190dvh` mobile / `210dvh` desktop) hosting the 3D opening Obsidian Vault (`Backend & Cloud Systems Engineer.` + `"Fundamentals before frameworks."` mantra) → Flagship Ironside Fitness production deep-dive (`~25 min → 0.4–1.9 s`) → Featured Go + GCP + Terraform Cloud Architecture (`infraestructura-y-servicios-cloud`) → 4-tile curated Bento grid (`GCP/CI 696s / 81s`, `Auth Hardening & 43 ADRs`, `SwitchHosts 57.0 MB · 46 ms`, `Bazar Matías ERP`) → Engineering Approach & Stack Separation → Experience → Contact.
