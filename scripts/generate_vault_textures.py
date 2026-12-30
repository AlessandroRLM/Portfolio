"""Generate physically calibrated, high-contrast procedural PBR textures for the Obsidian Vault.

Key PBR calibration:
- Dark anodized CNC aluminum uses mid-dark sRGB albedo (0.22-0.44) + metallic 0.62-0.72
  (anodized oxide over raw alloy), NOT near-black 0.08 albedo + 0.90 metallic which crushes
  both diffuse and specular texture detail to black after sRGB->linear decoding.
- Perforated side grills are physically punched 3D meshes with real empty holes, so no fake
  painted-dot or fake-emissive grill maps are generated.
"""

from __future__ import annotations

import math
from pathlib import Path

import numpy as np
from PIL import Image

OUT_DIR: Path = Path("/home/alopez/Dev/Portfolio/.impeccable/blender/textures")


def height_to_normal(height: np.ndarray, strength: float) -> Image.Image:
    """Convert a 2D float32 height map [0, 1] into a tangent-space RGB normal map."""
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * strength
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength
    nx = -dx
    ny = -dy
    nz = np.ones_like(height, dtype=np.float32)
    length = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-8
    r = np.clip((nx / length) * 0.5 + 0.5, 0.0, 1.0)
    g = np.clip((ny / length) * 0.5 + 0.5, 0.0, 1.0)
    b = np.clip((nz / length) * 0.5 + 0.5, 0.0, 1.0)
    rgb = np.stack([r, g, b], axis=-1)
    return Image.fromarray((rgb * 255.0).astype(np.uint8), mode="RGB")


def save_gray(values: np.ndarray, path: Path) -> None:
    arr = np.clip(values * 255.0, 0.0, 255.0).astype(np.uint8)
    Image.fromarray(arr, mode="L").save(path)


def save_rgb(values: np.ndarray, path: Path) -> None:
    arr = np.clip(values * 255.0, 0.0, 255.0).astype(np.uint8)
    Image.fromarray(arr, mode="RGB").save(path)


def multi_octave_noise(
    size: int, seed: int, octaves: tuple[tuple[int, float], ...]
) -> np.ndarray:
    rng = np.random.default_rng(seed)
    acc = np.zeros((size, size), dtype=np.float32)
    for scale, weight in octaves:
        small = rng.uniform(0.0, 1.0, (scale, scale)).astype(np.float32)
        up = (
            np.array(
                Image.fromarray((small * 255).astype(np.uint8), mode="L").resize(
                    (size, size), Image.Resampling.BICUBIC
                ),
                dtype=np.float32,
            )
            / 255.0
        )
        acc += up * weight
    return np.clip(acc, 0.0, 1.0)


def add_micro_scratches(size: int, seed: int, count: int) -> np.ndarray:
    """Stamp crisp fine brushed-metal wear micro-scratches across a 2D map."""
    rng = np.random.default_rng(seed)
    scratch_map = np.zeros((size, size), dtype=np.float32)
    for _ in range(count):
        x0 = rng.uniform(0.0, size)
        y0 = rng.uniform(0.0, size)
        angle = rng.normal(0.0, 0.22) if rng.random() < 0.72 else rng.uniform(0.0, math.pi)
        length = rng.uniform(size * 0.04, size * 0.22)
        steps = max(int(length), 8)
        t = np.linspace(0.0, 1.0, steps, dtype=np.float32)
        xs = np.round((x0 + np.cos(angle) * length * t) % size).astype(np.int32) % size
        ys = np.round((y0 + np.sin(angle) * length * t) % size).astype(np.int32) % size
        intensity = rng.uniform(0.35, 1.0) * np.sin(t * math.pi)
        np.maximum.at(scratch_map, (ys, xs), intensity)
    return scratch_map


def generate_anodized_cnc_metal(size: int) -> None:
    """1024px high-contrast dark anodized CNC aluminum: visible brushing, bead-blast, seams, wear."""
    rng = np.random.default_rng(101)

    # Multi-scale horizontal CNC linear brushing + fine bead-blasted anodized pitting
    row_brush = rng.normal(0.0, 1.0, (size, 1)).astype(np.float32)
    fine_streaks = rng.normal(0.0, 0.55, (size, size // 16)).astype(np.float32)
    fine_up = np.repeat(fine_streaks, 16, axis=1)
    wide_bands = rng.normal(0.0, 0.35, (size // 4, size // 32)).astype(np.float32)
    wide_up = np.repeat(np.repeat(wide_bands, 4, axis=0), 32, axis=1)
    bead_pit = multi_octave_noise(size, seed=112, octaves=((64, 0.45), (128, 0.35), (256, 0.20)))
    surface_patina = multi_octave_noise(size, seed=109, octaves=((4, 0.40), (12, 0.35), (32, 0.25)))
    scratches = add_micro_scratches(size, seed=145, count=140)

    height = (
        0.50
        + 0.14 * row_brush
        + 0.18 * fine_up
        + 0.10 * wide_up
        + (bead_pit - 0.5) * 0.24
        + scratches * 0.16
    )
    height = np.clip(height, 0.0, 1.0)

    # Machined CNC panel groove seams + brushed metallic edge-wear bevels + technical calibration ticks
    y_norm = np.linspace(0.0, 1.0, size, dtype=np.float32)[:, None]
    x_norm = np.linspace(0.0, 1.0, size, dtype=np.float32)[None, :]

    groove = np.zeros((size, size), dtype=np.float32)
    edge_wear = np.zeros((size, size), dtype=np.float32)
    for pos in (0.25, 0.50, 0.75):
        dy = np.abs(y_norm - pos)
        groove = np.maximum(groove, (dy < 0.0042).astype(np.float32))
        edge_wear = np.maximum(edge_wear, ((dy >= 0.0042) & (dy < 0.014)).astype(np.float32))

    dx = np.abs(x_norm - 0.50)
    groove = np.maximum(groove, (dx < 0.0038).astype(np.float32))
    edge_wear = np.maximum(edge_wear, ((dx >= 0.0038) & (dx < 0.013)).astype(np.float32))

    # Micro CNC alignment tick marks & recessed inspection rivets along panel joints
    tick_x = ((x_norm * 32.0) % 1.0) < 0.18
    tick_y = (np.abs(y_norm - 0.50) > 0.016) & (np.abs(y_norm - 0.50) < 0.036)
    ticks = (tick_x & tick_y).astype(np.float32)
    groove = np.maximum(groove, ticks * 0.72)

    height = np.clip(height - groove * 0.52 + edge_wear * 0.18, 0.0, 1.0)

    # Physically accurate dark anodized gunmetal albedo (0.22-0.46 sRGB so textures read unmistakably!)
    base = 0.21 + height * 0.13 + (surface_patina - 0.5) * 0.08 + scratches * 0.09 + edge_wear * 0.11 - groove * 0.17
    albedo_r = np.clip(base * 0.94, 0.04, 0.72)
    albedo_g = np.clip(base * 0.99, 0.04, 0.76)
    albedo_b = np.clip(base * 1.10, 0.05, 0.84)
    save_rgb(np.stack([albedo_r, albedo_g, albedo_b], axis=-1), OUT_DIR / "brushed_albedo.png")

    # Strong tactile roughness contrast: glossy brushed wear & seam lips (0.20) vs matte anodized fields (0.68)
    roughness = (
        0.38
        + (1.0 - height) * 0.22
        + (surface_patina - 0.5) * 0.28
        + groove * 0.36
        - edge_wear * 0.16
        - scratches * 0.18
    )
    roughness = np.clip(roughness, 0.18, 0.78)
    save_gray(roughness, OUT_DIR / "brushed_roughness.png")
    height_to_normal(height, strength=3.6).save(OUT_DIR / "brushed_normal.png")


def generate_machined_grill_metal(size: int) -> None:
    """512px fine brushed & micro-etched dark titanium metal for the physically punched 3D grill."""
    rng = np.random.default_rng(204)
    row_brush = rng.normal(0.0, 0.9, (size, 1)).astype(np.float32)
    streaks = np.repeat(rng.normal(0.0, 0.45, (size, size // 16)).astype(np.float32), 16, axis=1)
    patina = multi_octave_noise(size, seed=211, octaves=((8, 0.45), (24, 0.35), (64, 0.20)))
    scratches = add_micro_scratches(size, seed=222, count=70)

    height = np.clip(0.50 + 0.14 * row_brush + 0.18 * streaks + (patina - 0.5) * 0.20 + scratches * 0.18, 0.0, 1.0)
    base = 0.24 + height * 0.14 + (patina - 0.5) * 0.07 + scratches * 0.10
    albedo = np.stack([np.clip(base * 0.95, 0.05, 0.75), np.clip(base * 1.0, 0.05, 0.78), np.clip(base * 1.09, 0.06, 0.85)], axis=-1)
    save_rgb(albedo, OUT_DIR / "grill_metal_albedo.png")

    roughness = np.clip(0.32 + (1.0 - height) * 0.26 + (patina - 0.5) * 0.22 - scratches * 0.15, 0.18, 0.72)
    save_gray(roughness, OUT_DIR / "grill_metal_roughness.png")
    height_to_normal(height, strength=3.0).save(OUT_DIR / "grill_metal_normal.png")


def generate_knurled_grip(size: int, freq: float) -> None:
    """512px high-contrast lathe-cut diamond knurling (bright steel tips, pitch-black valleys)."""
    y, x = np.mgrid[0:size, 0:size].astype(np.float32) / float(size)
    tri_u = 1.0 - np.abs(((x + y) * freq) % 1.0 - 0.5) * 2.0
    tri_v = 1.0 - np.abs(((x - y) * freq) % 1.0 - 0.5) * 2.0
    pyramid = np.minimum(tri_u, tri_v)
    height = np.clip(pyramid ** 0.72, 0.0, 1.0)

    # Strong metallic tip-to-valley albedo contrast so every diamond catches light cleanly
    base = 0.08 + height * 0.44
    albedo = np.stack(
        [np.clip(base * 0.95, 0.04, 0.72), np.clip(base * 1.0, 0.04, 0.76), np.clip(base * 1.08, 0.05, 0.82)],
        axis=-1,
    )
    save_rgb(albedo, OUT_DIR / "knurl_albedo.png")

    roughness = np.clip(0.20 + (1.0 - height) * 0.68, 0.18, 0.90)
    save_gray(roughness, OUT_DIR / "knurl_roughness.png")
    height_to_normal(height, strength=7.8).save(OUT_DIR / "knurl_normal.png")


def generate_cast_inner_alloy(size: int) -> None:
    """512px bead-blasted dark cast magnesium-alloy with CNC step-over milling marks & micro-pores."""
    acc = multi_octave_noise(size, seed=303, octaves=((8, 0.30), (24, 0.26), (64, 0.24), (160, 0.20)))
    rng = np.random.default_rng(305)
    pores = rng.uniform(0.0, 1.0, (size, size)).astype(np.float32)
    acc = np.where(pores > 0.980, acc * 0.28, acc)

    y_norm = np.linspace(0.0, 1.0, size, dtype=np.float32)[:, None]
    mill_lines = (np.sin(y_norm * 48.0 * math.tau) * 0.5 + 0.5) * 0.16
    height = np.clip(acc * 0.84 + mill_lines, 0.0, 1.0)

    base = 0.15 + height * 0.18
    albedo = np.stack(
        [np.clip(base * 0.95, 0.04, 0.55), np.clip(base * 0.99, 0.04, 0.58), np.clip(base * 1.08, 0.05, 0.64)],
        axis=-1,
    )
    save_rgb(albedo, OUT_DIR / "concrete_albedo.png")

    roughness = np.clip(0.46 + (1.0 - height) * 0.42, 0.42, 0.94)
    save_gray(roughness, OUT_DIR / "concrete_roughness.png")
    height_to_normal(height, strength=4.8).save(OUT_DIR / "concrete_normal.png")


def generate_core_pcb(size: int) -> None:
    """512px matte-black server PCB with crisp metallic copper/silver traces, micro-vias & crimson bus."""
    y, x = np.mgrid[0:size, 0:size].astype(np.float32) / float(size)
    dx = np.abs(x - 0.5)
    dy = np.abs(y - 0.5)

    weave = (np.sin(x * 84.0 * math.tau) * np.sin(y * 84.0 * math.tau)) * 0.05

    trace_mask = np.zeros((size, size), dtype=np.float32)
    for offset in (0.045, 0.08, 0.115, 0.15, 0.19, 0.23, 0.275, 0.32, 0.37, 0.42):
        h_line = (np.abs(dy - offset) < 0.0048) & (dx > 0.05) & (dx < 0.46)
        v_line = (np.abs(dx - offset) < 0.0048) & (dy > 0.05) & (dy < 0.46)
        trace_mask = np.maximum(trace_mask, np.where(h_line | v_line, 1.0, 0.0))

    diag = np.abs(dx - dy)
    for offset in (0.0, 0.055, 0.11, 0.165):
        d_line = (
            (np.abs(diag - offset) < 0.0050)
            & (dx > 0.08)
            & (dx < 0.41)
            & (dy > 0.08)
            & (dy < 0.41)
        )
        trace_mask = np.maximum(trace_mask, np.where(d_line, 1.0, 0.0))

    grid_u = (x * 20.0) % 1.0 - 0.5
    grid_v = (y * 20.0) % 1.0 - 0.5
    via_dist = np.sqrt(grid_u * grid_u + grid_v * grid_v)
    vias = (
        (via_dist < 0.19)
        & (via_dist > 0.07)
        & (dx > 0.07)
        & (dx < 0.45)
        & (dy > 0.07)
        & (dy < 0.45)
    )
    pads = np.where(vias, 1.0, 0.0)
    trace_mask = np.maximum(trace_mask, pads * 0.95)

    height = np.clip(0.30 + weave + trace_mask * 0.65, 0.0, 1.0)
    albedo_r = np.clip(0.085 + trace_mask * 0.34 + pads * 0.16, 0.0, 1.0)
    albedo_g = np.clip(0.092 + trace_mask * 0.24 + pads * 0.15, 0.0, 1.0)
    albedo_b = np.clip(0.105 + trace_mask * 0.25 + pads * 0.15, 0.0, 1.0)
    save_rgb(np.stack([albedo_r, albedo_g, albedo_b], axis=-1), OUT_DIR / "pcb_albedo.png")

    roughness = np.where(trace_mask > 0.35, 0.20, 0.74)
    save_gray(roughness, OUT_DIR / "pcb_roughness.png")
    height_to_normal(height, strength=5.4).save(OUT_DIR / "pcb_normal.png")

    center_falloff = np.exp(-((dx * 2.4) ** 2 + (dy * 2.2) ** 2) * 1.45)
    em_strength = trace_mask * center_falloff * 0.85
    save_rgb(
        np.stack([em_strength, em_strength * 0.08, em_strength * 0.10], axis=-1),
        OUT_DIR / "pcb_emissive.png",
    )


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    generate_anodized_cnc_metal(size=1024)
    generate_machined_grill_metal(size=512)
    generate_knurled_grip(size=512, freq=26.0)
    generate_cast_inner_alloy(size=512)
    generate_core_pcb(size=512)
    print(f"Generated calibrated high-contrast PBR maps in {OUT_DIR}")


if __name__ == "__main__":
    main()
