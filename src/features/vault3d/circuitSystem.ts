import * as THREE from "three";
import { CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";
import type { VaultPalette, VaultShardInput } from "../../domain/vault";

interface CircuitCalloutNode {
  readonly endpoint: THREE.Vector3;
  readonly nodeSprite: THREE.Sprite;
  readonly labelObject: CSS2DObject;
  readonly calloutEl: HTMLDivElement;
  readonly phase: number;
}

interface TracePathSpec {
  readonly points: readonly THREE.Vector3[];
  readonly phase: number;
  readonly weight: number;
  readonly glyphSize: number;
  readonly spacing: number;
  /** Progress threshold (0..1) where auxiliary traces start dissolving softly; 1.0 keeps full length. */
  readonly fadeStart: number;
  /** World-space |y| ceiling where the trace fades out smoothly into darkness. */
  readonly maxHeight: number;
  /** Whether to place a visible via ring at the terminal tip (disabled on height-faded traces). */
  readonly hasTipVia: boolean;
}

function createRadialGlowTexture(options: {
  readonly size: number;
  readonly coreAlpha: number;
  readonly midStop: string;
  readonly outerStop: string;
}): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = options.size;
  canvas.height = options.size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const half = options.size * 0.5;
    const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
    gradient.addColorStop(0, `rgba(255, 244, 240, ${options.coreAlpha})`);
    gradient.addColorStop(0.22, options.midStop);
    gradient.addColorStop(0.56, options.outerStop);
    gradient.addColorStop(1, "rgba(215, 25, 33, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, options.size, options.size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a crisp 2-cell monospace glyph atlas: left half = "0", right half = "1".
 */
function createBinaryGlyphAtlas(): THREE.CanvasTexture {
  const width = 256;
  const height = 128;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font =
      '600 94px "Chivo Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

    // Subtle soft optical halo baked into glyph alpha
    ctx.shadowColor = "rgba(255, 255, 255, 0.85)";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
    ctx.fillText("0", 64, 68);
    ctx.fillText("1", 192, 68);

    // Crisp inner glyph stroke
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ffffff";
    ctx.fillText("0", 64, 68);
    ctx.fillText("1", 192, 68);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a crisp circular PCB solder via ring texture for trace elbows and pins.
 */
function createViaRingTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const half = size * 0.5;
    ctx.clearRect(0, 0, size, size);

    const glow = ctx.createRadialGradient(half, half, 4, half, half, half);
    glow.addColorStop(0, "rgba(255, 240, 236, 0.65)");
    glow.addColorStop(0.45, "rgba(215, 25, 33, 0.45)");
    glow.addColorStop(1, "rgba(215, 25, 33, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);

    ctx.beginPath();
    ctx.arc(half, half, 14, 0, Math.PI * 2);
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = "#fff2ee";
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Offsets a 90°/45° PCB polyline cleanly into a tightly bundled parallel companion track,
 * preserving mitered 45° bends so multi-lane buses move together like a real motherboard.
 */
function offsetPcbTrace(
  points: readonly THREE.Vector3[],
  offsetX: number,
  offsetY: number,
  offsetZ: number,
  trimEndRatio = 1,
): readonly THREE.Vector3[] {
  if (points.length < 2) return points;

  const shifted = points.map((pt, idx) => {
    // Keep core pin origin slightly tighter so buses fan cleanly out of the processor bay
    const pinScale = idx === 0 ? 0.55 : 1;
    return new THREE.Vector3(
      pt.x + offsetX * pinScale,
      pt.y + offsetY * pinScale,
      pt.z + offsetZ,
    );
  });

  if (trimEndRatio >= 0.999) return shifted;

  // Trim the companion lane at a staggered length so parallel tracks terminate organically
  const cumLengths: number[] = [0];
  let totalLength = 0;
  for (let i = 1; i < shifted.length; i += 1) {
    const prev = shifted[i - 1];
    const curr = shifted[i];
    if (!prev || !curr) continue;
    totalLength += prev.distanceTo(curr);
    cumLengths.push(totalLength);
  }
  const targetLen = totalLength * trimEndRatio;
  const trimmed: THREE.Vector3[] = [];
  const first = shifted[0];
  if (first) trimmed.push(first);

  for (let i = 1; i < shifted.length; i += 1) {
    const prev = shifted[i - 1];
    const curr = shifted[i];
    const lenPrev = cumLengths[i - 1] ?? 0;
    const lenCurr = cumLengths[i] ?? totalLength;
    if (!prev || !curr) continue;

    if (lenCurr < targetLen) {
      trimmed.push(curr);
    } else {
      const segLen = Math.max(lenCurr - lenPrev, 1e-5);
      const t = Math.min(Math.max((targetLen - lenPrev) / segLen, 0), 1);
      trimmed.push(new THREE.Vector3().lerpVectors(prev, curr, t));
      break;
    }
  }
  return trimmed;
}

/**
 * Samples every PCB trace at uniform arc-length intervals and batches all camera-facing
 * binary ("0" / "1") billboard quads into ONE single BufferGeometry draw call.
 */
function buildBinaryGlyphGeometry(
  traces: readonly TracePathSpec[],
): THREE.BufferGeometry {
  const positions: number[] = [];
  const corners: number[] = [];
  const uvs: number[] = [];
  const progresses: number[] = [];
  const phases: number[] = [];
  const weights: number[] = [];
  const sizes: number[] = [];
  const seeds: number[] = [];
  const fadeStarts: number[] = [];
  const maxHeights: number[] = [];
  const indices: number[] = [];

  let quadCount = 0;
  const samplePos = new THREE.Vector3();

  traces.forEach((trace, traceIdx) => {
    const pts = trace.points;
    if (pts.length < 2) return;

    const cumLengths: number[] = [0];
    let totalLength = 0;
    for (let i = 1; i < pts.length; i += 1) {
      const prev = pts[i - 1];
      const curr = pts[i];
      if (!prev || !curr) continue;
      totalLength += prev.distanceTo(curr);
      cumLengths.push(totalLength);
    }
    if (totalLength < 1e-4) return;

    const steps = Math.max(Math.floor(totalLength / trace.spacing), 3);

    for (let s = 0; s <= steps; s += 1) {
      const progress = s / steps;
      const targetDist = progress * totalLength;

      let segIdx = 0;
      for (let i = 1; i < cumLengths.length; i += 1) {
        const len = cumLengths[i];
        if (len !== undefined && len >= targetDist) {
          segIdx = i - 1;
          break;
        }
      }

      const a = pts[segIdx];
      const b = pts[segIdx + 1] ?? a;
      const lenA = cumLengths[segIdx] ?? 0;
      const lenB = cumLengths[segIdx + 1] ?? totalLength;
      if (!a || !b) continue;

      const segLen = Math.max(lenB - lenA, 1e-5);
      const localT = Math.min(Math.max((targetDist - lenA) / segLen, 0), 1);
      samplePos.lerpVectors(a, b, localT);

      const baseVertex = quadCount * 4;
      const seed = traceIdx * 31.7 + s * 13.37;

      const quadCorners: readonly [number, number, number, number][] = [
        [-1, -1, 0, 0],
        [1, -1, 1, 0],
        [-1, 1, 0, 1],
        [1, 1, 1, 1],
      ];

      for (const [cx, cy, u, v] of quadCorners) {
        positions.push(samplePos.x, samplePos.y, samplePos.z);
        corners.push(cx, cy);
        uvs.push(u, v);
        progresses.push(progress);
        phases.push(trace.phase);
        weights.push(trace.weight);
        sizes.push(trace.glyphSize);
        seeds.push(seed);
        fadeStarts.push(trace.fadeStart);
        maxHeights.push(trace.maxHeight);
      }

      indices.push(
        baseVertex,
        baseVertex + 1,
        baseVertex + 2,
        baseVertex + 2,
        baseVertex + 1,
        baseVertex + 3,
      );
      quadCount += 1;
    }
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("aCorner", new THREE.Float32BufferAttribute(corners, 2));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute(
    "aProgress",
    new THREE.Float32BufferAttribute(progresses, 1),
  );
  geometry.setAttribute("aPhase", new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute("aWeight", new THREE.Float32BufferAttribute(weights, 1));
  geometry.setAttribute("aSize", new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute("aSeed", new THREE.Float32BufferAttribute(seeds, 1));
  geometry.setAttribute(
    "aFadeStart",
    new THREE.Float32BufferAttribute(fadeStarts, 1),
  );
  geometry.setAttribute(
    "aMaxHeight",
    new THREE.Float32BufferAttribute(maxHeights, 1),
  );
  return geometry;
}

/**
 * Builds subtle ghost PCB guide rails connecting the multi-lane binary bus tracks,
 * carrying identical staggered fade attributes so lines and digits dissolve together.
 */
function buildGhostTraceGeometry(
  traces: readonly TracePathSpec[],
): THREE.BufferGeometry {
  const positions: number[] = [];
  const progresses: number[] = [];
  const phases: number[] = [];
  const weights: number[] = [];
  const fadeStarts: number[] = [];
  const maxHeights: number[] = [];

  for (const trace of traces) {
    const pts = trace.points;
    if (pts.length < 2) continue;

    const cumLengths: number[] = [0];
    let totalLength = 0;
    for (let i = 1; i < pts.length; i += 1) {
      const prev = pts[i - 1];
      const curr = pts[i];
      if (!prev || !curr) continue;
      totalLength += prev.distanceTo(curr);
      cumLengths.push(totalLength);
    }
    const invTotal = totalLength > 1e-5 ? 1 / totalLength : 1;

    for (let i = 1; i < pts.length; i += 1) {
      const a = pts[i - 1];
      const b = pts[i];
      const lenA = cumLengths[i - 1];
      const lenB = cumLengths[i];
      if (!a || !b || lenA === undefined || lenB === undefined) continue;

      positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
      progresses.push(lenA * invTotal, lenB * invTotal);
      phases.push(trace.phase, trace.phase);
      weights.push(trace.weight, trace.weight);
      fadeStarts.push(trace.fadeStart, trace.fadeStart);
      maxHeights.push(trace.maxHeight, trace.maxHeight);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute(
    "aProgress",
    new THREE.Float32BufferAttribute(progresses, 1),
  );
  geometry.setAttribute("aPhase", new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute("aWeight", new THREE.Float32BufferAttribute(weights, 1));
  geometry.setAttribute(
    "aFadeStart",
    new THREE.Float32BufferAttribute(fadeStarts, 1),
  );
  geometry.setAttribute(
    "aMaxHeight",
    new THREE.Float32BufferAttribute(maxHeights, 1),
  );
  return geometry;
}

/**
 * Collects PCB bend elbows and primary trace pins for subtle circular via pads.
 */
function buildViaPadGeometry(
  traces: readonly TracePathSpec[],
): THREE.BufferGeometry {
  const positions: number[] = [];
  const corners: number[] = [];
  const uvs: number[] = [];
  const progresses: number[] = [];
  const phases: number[] = [];
  const fadeStarts: number[] = [];
  const maxHeights: number[] = [];
  const indices: number[] = [];

  let padCount = 0;

  for (const trace of traces) {
    const pts = trace.points;
    if (pts.length < 3) continue;

    const elbowIndices = trace.hasTipVia ? [2, pts.length - 1] : [2];
    for (const idx of elbowIndices) {
      const pt = pts[idx];
      if (!pt) continue;
      const prog = idx / (pts.length - 1);
      const baseVertex = padCount * 4;
      const quadCorners: readonly [number, number, number, number][] = [
        [-1, -1, 0, 0],
        [1, -1, 1, 0],
        [-1, 1, 0, 1],
        [1, 1, 1, 1],
      ];
      for (const [cx, cy, u, v] of quadCorners) {
        positions.push(pt.x, pt.y, pt.z);
        corners.push(cx, cy);
        uvs.push(u, v);
        progresses.push(prog);
        phases.push(trace.phase);
        fadeStarts.push(trace.fadeStart);
        maxHeights.push(trace.maxHeight);
      }
      indices.push(
        baseVertex,
        baseVertex + 1,
        baseVertex + 2,
        baseVertex + 2,
        baseVertex + 1,
        baseVertex + 3,
      );
      padCount += 1;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("aCorner", new THREE.Float32BufferAttribute(corners, 2));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute(
    "aProgress",
    new THREE.Float32BufferAttribute(progresses, 1),
  );
  geometry.setAttribute("aPhase", new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute(
    "aFadeStart",
    new THREE.Float32BufferAttribute(fadeStarts, 1),
  );
  geometry.setAttribute(
    "aMaxHeight",
    new THREE.Float32BufferAttribute(maxHeights, 1),
  );
  return geometry;
}

function createBinaryShaderMaterial(options: {
  readonly atlas: THREE.CanvasTexture;
  readonly accentHex: number;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uAtlas: { value: options.atlas },
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uOpacity: { value: 0 },
      uAccentColor: { value: new THREE.Color(options.accentHex) },
      uHotColor: { value: new THREE.Color(0xfff0ea) },
    },
    vertexShader: /* glsl */ `
      attribute vec2 aCorner;
      attribute float aProgress;
      attribute float aPhase;
      attribute float aWeight;
      attribute float aSize;
      attribute float aSeed;
      attribute float aFadeStart;
      attribute float aMaxHeight;

      varying vec2 vUv;
      varying float vProgress;
      varying float vPhase;
      varying float vWeight;
      varying float vSeed;
      varying float vFadeStart;
      varying float vMaxHeight;
      varying float vWorldY;

      void main() {
        vUv = uv;
        vProgress = aProgress;
        vPhase = aPhase;
        vWeight = aWeight;
        vSeed = aSeed;
        vFadeStart = aFadeStart;
        vMaxHeight = aMaxHeight;
        vWorldY = position.y;

        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        mvPos.xy += aCorner * aSize;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform float uTime;
      uniform float uReveal;
      uniform float uOpacity;
      uniform vec3 uAccentColor;
      uniform vec3 uHotColor;

      varying vec2 vUv;
      varying float vProgress;
      varying float vPhase;
      varying float vWeight;
      varying float vSeed;
      varying float vFadeStart;
      varying float vMaxHeight;
      varying float vWorldY;

      float hash11(float p) {
        return fract(sin(p * 127.1 + 311.7) * 43758.5453123);
      }

      void main() {
        float drawMask = 1.0 - smoothstep(uReveal - 0.08, uReveal + 0.01, vProgress);
        float tipFade = vFadeStart >= 0.99
          ? 1.0
          : 1.0 - smoothstep(vFadeStart, 1.0, vProgress);
        float heightFade = 1.0 - smoothstep(vMaxHeight * 0.62, vMaxHeight, abs(vWorldY));
        float envFade = drawMask * tipFade * heightFade;
        if (envFade <= 0.002 || uOpacity <= 0.001) discard;

        // Dual traveling clock packets sweeping outward along each motherboard bus
        float waveA = fract(vProgress * 1.15 - uTime * 0.36 + vPhase);
        float pulseA = exp(-pow((waveA - 0.5) * 10.0, 2.0));
        float waveB = fract(vProgress * 1.15 - uTime * 0.22 + vPhase + 0.54);
        float pulseB = exp(-pow((waveB - 0.5) * 13.0, 2.0)) * 0.55;
        float pulse = max(pulseA, pulseB);

        // Etched PCB bit stays steady until a clock pulse ripples across and flips it
        float baseBit = step(0.5, hash11(vSeed));
        float clockStep = floor(uTime * 0.85 + vPhase * 3.0);
        float flipMask = step(0.28, pulse) * step(0.5, hash11(vSeed + clockStep * 1.31));
        float bit = abs(baseBit - flipMask);

        vec2 atlasUv = vec2(clamp(vUv.x, 0.04, 0.96) * 0.5 + bit * 0.5, vUv.y);
        float glyph = texture2D(uAtlas, atlasUv).a;
        if (glyph <= 0.02) discard;

        float leadTip = exp(-pow((vProgress - uReveal) * 14.0, 2.0)) * step(0.03, uReveal) * (1.0 - smoothstep(0.92, 1.0, uReveal));
        float coreHeat = 1.0 - smoothstep(0.0, 0.34, vProgress);

        vec3 col = mix(uAccentColor, uHotColor, clamp(coreHeat * 0.32 + pulse * 0.82 + leadTip * 0.88, 0.0, 1.0));
        float energy = (0.56 + coreHeat * 0.32 + pulse * 1.36 + leadTip * 1.15) * vWeight;
        float alpha = clamp(envFade * uOpacity * glyph * (0.72 + pulse * 0.42), 0.0, 1.0);

        gl_FragColor = vec4(col * energy * glyph, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

function createGhostTraceMaterial(accentHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uOpacity: { value: 0 },
      uAccentColor: { value: new THREE.Color(accentHex) },
      uHotColor: { value: new THREE.Color(0xffe6e0) },
    },
    vertexShader: /* glsl */ `
      attribute float aProgress;
      attribute float aPhase;
      attribute float aWeight;
      attribute float aFadeStart;
      attribute float aMaxHeight;

      varying float vProgress;
      varying float vPhase;
      varying float vWeight;
      varying float vFadeStart;
      varying float vMaxHeight;
      varying float vWorldY;

      void main() {
        vProgress = aProgress;
        vPhase = aPhase;
        vWeight = aWeight;
        vFadeStart = aFadeStart;
        vMaxHeight = aMaxHeight;
        vWorldY = position.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uReveal;
      uniform float uOpacity;
      uniform vec3 uAccentColor;
      uniform vec3 uHotColor;

      varying float vProgress;
      varying float vPhase;
      varying float vWeight;
      varying float vFadeStart;
      varying float vMaxHeight;
      varying float vWorldY;

      void main() {
        float drawMask = 1.0 - smoothstep(uReveal - 0.08, uReveal + 0.01, vProgress);
        float tipFade = vFadeStart >= 0.99
          ? 1.0
          : 1.0 - smoothstep(vFadeStart, 1.0, vProgress);
        float heightFade = 1.0 - smoothstep(vMaxHeight * 0.62, vMaxHeight, abs(vWorldY));
        float envFade = drawMask * tipFade * heightFade;
        if (envFade <= 0.002 || uOpacity <= 0.001) discard;

        float wave = fract(vProgress * 1.15 - uTime * 0.36 + vPhase);
        float pulse = exp(-pow((wave - 0.5) * 10.0, 2.0));
        vec3 col = mix(uAccentColor, uHotColor, pulse * 0.55);

        float alpha = clamp(envFade * uOpacity * (0.24 + pulse * 0.28) * vWeight, 0.0, 1.0);

        gl_FragColor = vec4(col * (0.76 + pulse * 0.5), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

function createViaPadMaterial(options: {
  readonly texture: THREE.CanvasTexture;
  readonly accentHex: number;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uMap: { value: options.texture },
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uOpacity: { value: 0 },
      uAccentColor: { value: new THREE.Color(options.accentHex) },
    },
    vertexShader: /* glsl */ `
      attribute vec2 aCorner;
      attribute float aProgress;
      attribute float aPhase;
      attribute float aFadeStart;
      attribute float aMaxHeight;

      varying vec2 vUv;
      varying float vProgress;
      varying float vPhase;
      varying float vFadeStart;
      varying float vMaxHeight;
      varying float vWorldY;

      void main() {
        vUv = uv;
        vProgress = aProgress;
        vPhase = aPhase;
        vFadeStart = aFadeStart;
        vMaxHeight = aMaxHeight;
        vWorldY = position.y;

        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        mvPos.xy += aCorner * 0.024;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uTime;
      uniform float uReveal;
      uniform float uOpacity;
      uniform vec3 uAccentColor;

      varying vec2 vUv;
      varying float vProgress;
      varying float vPhase;
      varying float vFadeStart;
      varying float vMaxHeight;
      varying float vWorldY;

      void main() {
        float vis = 1.0 - smoothstep(uReveal - 0.05, uReveal + 0.02, vProgress);
        float tipFade = vFadeStart >= 0.99
          ? 1.0
          : 1.0 - smoothstep(vFadeStart, 1.0, vProgress);
        float heightFade = 1.0 - smoothstep(vMaxHeight * 0.62, vMaxHeight, abs(vWorldY));
        float envFade = vis * tipFade * heightFade;
        if (envFade <= 0.01 || uOpacity <= 0.01) discard;

        vec4 tex = texture2D(uMap, vUv);
        if (tex.a <= 0.02) discard;

        float shimmer = 0.78 + 0.22 * sin(uTime * 2.8 + vPhase * 6.28);
        vec3 col = mix(uAccentColor, tex.rgb, 0.55) * shimmer;
        gl_FragColor = vec4(col, tex.a * envFade * uOpacity * 0.62);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

function buildPrimaryTracePath(options: {
  readonly slotIndex: number;
  readonly slotCount: number;
  readonly verticalSign: -1 | 1;
}): {
  readonly points: readonly THREE.Vector3[];
  readonly align: "left" | "right";
} {
  const { slotIndex, slotCount, verticalSign } = options;
  const normalized =
    slotCount <= 1 ? 0 : (slotIndex / (slotCount - 1)) * 2 - 1;

  // Emerge from Core_Spine crimson micro-pin columns
  const startX = normalized * 0.132;
  const startY = verticalSign * (0.14 + Math.abs(normalized) * 0.15);
  const startZ = 0.59;

  // Crisp 45° PCB dogleg inside the opened central vault gap
  const laneX = normalized * 0.30;
  const jogY1 = verticalSign * (0.56 + Math.abs(normalized) * 0.14);
  const laneZ = 0.45 - Math.abs(normalized) * 0.16;

  // Exit vertically past upper/lower monocoque crown
  const exitY = verticalSign * 1.06;

  // 45° chamfer fan out to clean callout endpoint (kept inside canvas margin)
  const tipX = normalized * 0.62 + (normalized === 0 ? 0.18 : 0);
  const tipY = verticalSign * (1.28 + (slotIndex % 2) * 0.16);
  const tipZ = laneZ * 0.85;

  const bendY = exitY + verticalSign * 0.12;
  const align: "left" | "right" = tipX < 0 ? "left" : "right";

  return {
    points: [
      new THREE.Vector3(startX, startY, startZ),
      new THREE.Vector3(startX, verticalSign * 0.38, startZ),
      new THREE.Vector3(laneX, jogY1, laneZ),
      new THREE.Vector3(laneX, exitY, laneZ),
      new THREE.Vector3(tipX, bendY, tipZ),
      new THREE.Vector3(tipX, tipY, tipZ),
    ],
    align,
  };
}

/**
 * Generates multi-lane parallel motherboard PCB bus clusters (3 companion tracks per bus)
 * fanning diagonally upward, downward, and horizontally off Core_Spine, with each companion
 * line fading out cleanly at staggered heights so the silhouette breathes organically.
 */
function buildMotherboardBusBundles(): readonly TracePathSpec[] {
  const specs: TracePathSpec[] = [];

  // 1) Four diagonal upper & lower 3-track motherboard bus clusters (12 traces)
  const verticalClusters: readonly {
    readonly dirX: -1 | 1;
    readonly dirY: -1 | 1;
    readonly zBase: number;
    readonly basePhase: number;
  }[] = [
    { dirX: -1, dirY: 1, zBase: 0.46, basePhase: 0.08 },
    { dirX: 1, dirY: 1, zBase: 0.42, basePhase: 0.34 },
    { dirX: -1, dirY: -1, zBase: 0.44, basePhase: 0.59 },
    { dirX: 1, dirY: -1, zBase: 0.40, basePhase: 0.82 },
  ];

  for (const cluster of verticalClusters) {
    const { dirX, dirY, zBase, basePhase } = cluster;
    const basePoints: readonly THREE.Vector3[] = [
      new THREE.Vector3(dirX * 0.08, dirY * 0.14, zBase),
      new THREE.Vector3(dirX * 0.08, dirY * 0.36, zBase),
      new THREE.Vector3(dirX * 0.28, dirY * 0.56, zBase * 0.9),
      new THREE.Vector3(dirX * 0.28, dirY * 0.88, zBase * 0.84),
      new THREE.Vector3(dirX * 0.56, dirY * 1.16, zBase * 0.76),
      new THREE.Vector3(dirX * 0.56, dirY * 1.44, zBase * 0.72),
    ];

    // 3 tightly coupled parallel tracks per motherboard bus, each fading at a staggered height
    const laneConfigs: readonly {
      readonly offsetX: number;
      readonly offsetY: number;
      readonly offsetZ: number;
      readonly trim: number;
      readonly maxHeight: number;
      readonly fadeStart: number;
      readonly weight: number;
      readonly glyphSize: number;
    }[] = [
      {
        offsetX: 0,
        offsetY: 0,
        offsetZ: 0,
        trim: 1.0,
        maxHeight: 1.38,
        fadeStart: 0.56,
        weight: 0.72,
        glyphSize: 0.025,
      },
      {
        offsetX: dirX * 0.052,
        offsetY: -dirY * 0.028,
        offsetZ: -0.02,
        trim: 0.84,
        maxHeight: 1.10,
        fadeStart: 0.44,
        weight: 0.56,
        glyphSize: 0.022,
      },
      {
        offsetX: dirX * 0.104,
        offsetY: -dirY * 0.056,
        offsetZ: -0.04,
        trim: 0.66,
        maxHeight: 0.86,
        fadeStart: 0.34,
        weight: 0.42,
        glyphSize: 0.020,
      },
    ];

    laneConfigs.forEach((lane, laneIdx) => {
      specs.push({
        points: offsetPcbTrace(
          basePoints,
          lane.offsetX,
          lane.offsetY,
          lane.offsetZ,
          lane.trim,
        ),
        phase: basePhase + laneIdx * 0.09,
        weight: lane.weight,
        glyphSize: lane.glyphSize,
        spacing: 0.086,
        fadeStart: lane.fadeStart,
        maxHeight: lane.maxHeight,
        hasTipVia: false,
      });
    });
  }

  // 2) Four lateral horizontal -> 45° -> vertical PCB wing buses (12 traces)
  // Breaks single-column vertical "Matrix" feel with authentic motherboard cross-routing
  const wingConfigs: readonly {
    readonly dirX: -1 | 1;
    readonly dirY: -1 | 1;
    readonly startY: number;
    readonly phase: number;
  }[] = [
    { dirX: -1, dirY: 1, startY: 0.16, phase: 0.14 },
    { dirX: 1, dirY: 1, startY: 0.12, phase: 0.41 },
    { dirX: -1, dirY: -1, startY: -0.14, phase: 0.67 },
    { dirX: 1, dirY: -1, startY: -0.18, phase: 0.91 },
  ];

  for (const wing of wingConfigs) {
    const { dirX, dirY, startY, phase } = wing;
    const baseWing: readonly THREE.Vector3[] = [
      new THREE.Vector3(dirX * 0.13, startY, 0.54),
      new THREE.Vector3(dirX * 0.36, startY, 0.48),
      new THREE.Vector3(dirX * 0.54, startY + dirY * 0.18, 0.40),
      new THREE.Vector3(dirX * 0.78, startY + dirY * 0.18, 0.34),
      new THREE.Vector3(dirX * 0.94, startY + dirY * 0.36, 0.28),
      new THREE.Vector3(dirX * 0.94, startY + dirY * 0.72, 0.24),
    ];

    const subLanes: readonly {
      readonly offsetY: number;
      readonly offsetZ: number;
      readonly trim: number;
      readonly maxHeight: number;
      readonly fadeStart: number;
      readonly weight: number;
    }[] = [
      {
        offsetY: 0,
        offsetZ: 0,
        trim: 1.0,
        maxHeight: 0.92,
        fadeStart: 0.52,
        weight: 0.66,
      },
      {
        offsetY: dirY * 0.048,
        offsetZ: -0.025,
        trim: 0.78,
        maxHeight: 0.72,
        fadeStart: 0.40,
        weight: 0.50,
      },
      {
        offsetY: -dirY * 0.048,
        offsetZ: -0.045,
        trim: 0.58,
        maxHeight: 0.56,
        fadeStart: 0.30,
        weight: 0.38,
      },
    ];

    subLanes.forEach((sub, idx) => {
      specs.push({
        points: offsetPcbTrace(
          baseWing,
          dirX * idx * 0.018,
          sub.offsetY,
          sub.offsetZ,
          sub.trim,
        ),
        phase: phase + idx * 0.11,
        weight: sub.weight,
        glyphSize: 0.022,
        spacing: 0.084,
        fadeStart: sub.fadeStart,
        maxHeight: sub.maxHeight,
        hasTipVia: false,
      });
    });
  }

  return specs;
}

/**
 * Multi-lane binary PCB optical circuit system emerging from the opened Obsidian Vault core.
 * Renders tightly coupled 90°/45° motherboard bus bundles (flanking companion tracks, diagonal
 * vertical buses, and lateral horizontal PCB wings) formed from steady etched streaming 0s and 1s
 * that fade smoothly at staggered heights, plus Open/Closed CSS2D keyword callouts driven by `shards`.
 */
export class EtherealCircuitSystem {
  readonly root = new THREE.Group();

  private readonly callouts: CircuitCalloutNode[] = [];
  private readonly binaryMesh: THREE.Mesh;
  private readonly binaryGeometry: THREE.BufferGeometry;
  private readonly binaryMaterial: THREE.ShaderMaterial;
  private readonly binaryAtlasTexture: THREE.CanvasTexture;
  private readonly ghostLines: THREE.LineSegments;
  private readonly ghostGeometry: THREE.BufferGeometry;
  private readonly ghostMaterial: THREE.ShaderMaterial;
  private readonly viaMesh: THREE.Mesh;
  private readonly viaGeometry: THREE.BufferGeometry;
  private readonly viaMaterial: THREE.ShaderMaterial;
  private readonly viaTexture: THREE.CanvasTexture;
  private readonly coreGlowSprite: THREE.Sprite;
  private readonly coreGlowMaterial: THREE.SpriteMaterial;
  private readonly coreGlowTexture: THREE.CanvasTexture;
  private readonly nodeGlowTexture: THREE.CanvasTexture;
  private readonly nodeMaterials: THREE.SpriteMaterial[] = [];

  constructor(options: {
    readonly shards: readonly VaultShardInput[];
    readonly palette: VaultPalette;
  }) {
    const { shards, palette } = options;

    this.binaryAtlasTexture = createBinaryGlyphAtlas();
    this.viaTexture = createViaRingTexture();

    this.coreGlowTexture = createRadialGlowTexture({
      size: 128,
      coreAlpha: 0.65,
      midStop: "rgba(235, 38, 46, 0.36)",
      outerStop: "rgba(215, 25, 33, 0.08)",
    });

    this.nodeGlowTexture = createRadialGlowTexture({
      size: 64,
      coreAlpha: 1.0,
      midStop: "rgba(255, 92, 82, 0.72)",
      outerStop: "rgba(215, 25, 33, 0.16)",
    });

    this.coreGlowMaterial = new THREE.SpriteMaterial({
      map: this.coreGlowTexture,
      color: palette.accentColor,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.coreGlowSprite = new THREE.Sprite(this.coreGlowMaterial);
    this.coreGlowSprite.position.set(0, 0, 0.56);
    this.coreGlowSprite.scale.set(1.45, 1.9, 1);
    this.root.add(this.coreGlowSprite);

    const allTraces: TracePathSpec[] = [...buildMotherboardBusBundles()];

    const topCount = Math.ceil(shards.length / 2);
    const bottomCount = shards.length - topCount;

    shards.forEach((shard, index) => {
      const isTop = index < topCount;
      const slotIndex = isTop ? index : index - topCount;
      const slotCount = isTop ? topCount : bottomCount;
      const verticalSign: -1 | 1 = isTop ? 1 : -1;

      const path = buildPrimaryTracePath({
        slotIndex,
        slotCount,
        verticalSign,
      });

      const phase = index * 0.27;
      // Primary keyword bus lane (crisp all the way to its callout endpoint)
      allTraces.push({
        points: path.points,
        phase,
        weight: 1.0,
        glyphSize: 0.032,
        spacing: 0.078,
        fadeStart: 1.0,
        maxHeight: 2.6,
        hasTipVia: true,
      });

      // Two flanking parallel companion PCB tracks that hug the keyword trace and fade at staggered heights
      allTraces.push({
        points: offsetPcbTrace(
          path.points,
          -0.044,
          -verticalSign * 0.018,
          -0.015,
          0.84,
        ),
        phase: phase + 0.08,
        weight: 0.58,
        glyphSize: 0.023,
        spacing: 0.084,
        fadeStart: 0.48,
        maxHeight: 1.24,
        hasTipVia: false,
      });

      allTraces.push({
        points: offsetPcbTrace(
          path.points,
          0.044,
          -verticalSign * 0.032,
          -0.028,
          0.66,
        ),
        phase: phase + 0.16,
        weight: 0.44,
        glyphSize: 0.021,
        spacing: 0.088,
        fadeStart: 0.36,
        maxHeight: 0.96,
        hasTipVia: false,
      });

      const endpoint =
        path.points[path.points.length - 1] ?? new THREE.Vector3();
      const calloutNode = this.createCalloutNode({
        shard,
        endpoint,
        align: path.align,
        phase,
        accentHex: palette.accentColor,
      });
      this.callouts.push(calloutNode);
    });

    this.ghostGeometry = buildGhostTraceGeometry(allTraces);
    this.ghostMaterial = createGhostTraceMaterial(palette.accentColor);
    this.ghostLines = new THREE.LineSegments(
      this.ghostGeometry,
      this.ghostMaterial,
    );
    this.ghostLines.frustumCulled = false;
    this.root.add(this.ghostLines);

    this.viaGeometry = buildViaPadGeometry(allTraces);
    this.viaMaterial = createViaPadMaterial({
      texture: this.viaTexture,
      accentHex: palette.accentColor,
    });
    this.viaMesh = new THREE.Mesh(this.viaGeometry, this.viaMaterial);
    this.viaMesh.frustumCulled = false;
    this.root.add(this.viaMesh);

    this.binaryGeometry = buildBinaryGlyphGeometry(allTraces);
    this.binaryMaterial = createBinaryShaderMaterial({
      atlas: this.binaryAtlasTexture,
      accentHex: palette.accentColor,
    });
    this.binaryMesh = new THREE.Mesh(this.binaryGeometry, this.binaryMaterial);
    this.binaryMesh.frustumCulled = false;
    this.root.add(this.binaryMesh);
  }

  private createCalloutNode(options: {
    readonly shard: VaultShardInput;
    readonly endpoint: THREE.Vector3;
    readonly align: "left" | "right";
    readonly phase: number;
    readonly accentHex: number;
  }): CircuitCalloutNode {
    const spriteMat = new THREE.SpriteMaterial({
      map: this.nodeGlowTexture,
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    spriteMat.color
      .setHex(options.accentHex)
      .lerp(new THREE.Color(0xffffff), 0.76);
    this.nodeMaterials.push(spriteMat);

    const nodeSprite = new THREE.Sprite(spriteMat);
    nodeSprite.position.copy(options.endpoint);
    nodeSprite.scale.setScalar(0.18);
    this.root.add(nodeSprite);

    const wrapper = document.createElement("div");
    wrapper.className = "vault-circuit-anchor";

    const callout = document.createElement("div");
    callout.className = `vault-circuit-callout is-${options.align}`;

    const leader = document.createElement("span");
    leader.className = "vault-circuit-leader";
    leader.setAttribute("aria-hidden", "true");

    const text = document.createElement("span");
    text.className = "vault-circuit-text";
    text.textContent = options.shard.label;

    if (options.align === "left") {
      callout.append(text, leader);
    } else {
      callout.append(leader, text);
    }
    wrapper.append(callout);

    const labelObject = new CSS2DObject(wrapper);
    labelObject.position.copy(options.endpoint);
    labelObject.visible = false;
    this.root.add(labelObject);

    return {
      endpoint: options.endpoint,
      nodeSprite,
      labelObject,
      calloutEl: callout,
      phase: options.phase,
    };
  }

  update(openProgress: number, elapsedSeconds: number): void {
    const clamped = Math.min(Math.max(openProgress, 0), 1);
    const eased = 1 - Math.pow(1 - clamped, 2.05);

    const reveal = Math.min(Math.max((eased - 0.1) * 1.18, 0), 1);
    const circuitOpacity = Math.min(Math.max((eased - 0.08) * 1.35, 0), 1);
    const labelOpacity = Math.min(Math.max((eased - 0.42) * 1.85, 0), 1);

    for (const mat of [
      this.binaryMaterial,
      this.ghostMaterial,
      this.viaMaterial,
    ]) {
      const timeUniform = mat.uniforms["uTime"];
      const revealUniform = mat.uniforms["uReveal"];
      const opacityUniform = mat.uniforms["uOpacity"];
      if (timeUniform) timeUniform.value = elapsedSeconds;
      if (revealUniform) revealUniform.value = reveal;
      if (opacityUniform) opacityUniform.value = circuitOpacity;
    }

    const coreBreath = 1 + Math.sin(elapsedSeconds * 2.1) * 0.07;
    this.coreGlowMaterial.opacity = circuitOpacity * 0.26;
    this.coreGlowSprite.scale.set(
      (1.1 + eased * 0.68) * coreBreath,
      (1.5 + eased * 0.88) * coreBreath,
      1,
    );

    const nodeVisibility = Math.min(Math.max((reveal - 0.72) * 3.5, 0), 1);

    for (const node of this.callouts) {
      const twinkle =
        0.86 + Math.sin(elapsedSeconds * 3.1 + node.phase * 6.28) * 0.16;
      node.nodeSprite.material.opacity = nodeVisibility * 0.92 * twinkle;
      node.nodeSprite.scale.setScalar((0.15 + nodeVisibility * 0.08) * twinkle);

      const showLabel = labelOpacity > 0.02;
      node.labelObject.visible = showLabel;
      if (showLabel) {
        node.calloutEl.style.opacity = labelOpacity.toFixed(3);
      }
    }
  }

  applyPalette(palette: VaultPalette): void {
    for (const mat of [
      this.binaryMaterial,
      this.ghostMaterial,
      this.viaMaterial,
    ]) {
      const accentUniform = mat.uniforms["uAccentColor"];
      if (accentUniform && accentUniform.value instanceof THREE.Color) {
        accentUniform.value.setHex(palette.accentColor);
      }
    }
    this.coreGlowMaterial.color.setHex(palette.accentColor);
    for (const mat of this.nodeMaterials) {
      mat.color
        .setHex(palette.accentColor)
        .lerp(new THREE.Color(0xffffff), 0.76);
    }
  }

  dispose(): void {
    for (const node of this.callouts) {
      node.labelObject.element.remove();
      this.root.remove(node.labelObject);
      this.root.remove(node.nodeSprite);
    }
    for (const mat of this.nodeMaterials) {
      mat.dispose();
    }
    this.binaryGeometry.dispose();
    this.binaryMaterial.dispose();
    this.binaryAtlasTexture.dispose();
    this.ghostGeometry.dispose();
    this.ghostMaterial.dispose();
    this.viaGeometry.dispose();
    this.viaMaterial.dispose();
    this.viaTexture.dispose();
    this.coreGlowMaterial.dispose();
    this.coreGlowTexture.dispose();
    this.nodeGlowTexture.dispose();
  }
}
