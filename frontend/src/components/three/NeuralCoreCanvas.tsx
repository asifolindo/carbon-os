import React, { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import * as THREE from 'three';

interface Stop {
  p: number;
  v: number;
}

// Unobstructed right-bay architectural hero stage at p=0, sweeping dramatically across the full viewport on scroll
const OVERVIEW_STOPS_X: Stop[] = [
  { p: 0.0, v: 2.42 },
  { p: 0.34, v: -2.28 },
  { p: 0.72, v: 2.22 },
  { p: 1.0, v: 0.58 },
];
const OVERVIEW_STOPS_Y: Stop[] = [
  { p: 0.0, v: 0.08 },
  { p: 0.34, v: 0.16 },
  { p: 0.72, v: 0.08 },
  { p: 1.0, v: 0.04 },
];
const OVERVIEW_STOPS_S: Stop[] = [
  { p: 0.0, v: 1.06 },
  { p: 0.34, v: 1.02 },
  { p: 0.72, v: 0.98 },
  { p: 1.0, v: 1.03 },
];

const WORKSPACE_STOPS_X: Stop[] = [
  { p: 0.0, v: 2.62 },
  { p: 0.48, v: -2.42 },
  { p: 0.88, v: 2.32 },
  { p: 1.0, v: 1.85 },
];
const WORKSPACE_STOPS_Y: Stop[] = [
  { p: 0.0, v: 0.09 },
  { p: 0.48, v: -0.06 },
  { p: 0.88, v: 0.12 },
  { p: 1.0, v: 0.06 },
];
const WORKSPACE_STOPS_S: Stop[] = [
  { p: 0.0, v: 0.98 },
  { p: 0.48, v: 0.94 },
  { p: 0.88, v: 0.95 },
  { p: 1.0, v: 0.97 },
];

// Dedicated Mobile Portrait Choreography (<= 820px):
// 1) Home Overview: jewel-proportioned 0.56x hourglass centered inside the open mobile hero showcase window at p=0,
//    then weaving within the narrow portrait screen bounds as it shatters on scroll!
const MOBILE_OVERVIEW_STOPS_X: Stop[] = [
  { p: 0.0, v: 0.0 },
  { p: 0.32, v: -0.36 },
  { p: 0.68, v: 0.36 },
  { p: 1.0, v: 0.0 },
];
const MOBILE_OVERVIEW_STOPS_Y: Stop[] = [
  { p: 0.0, v: 0.27 },
  { p: 0.32, v: 0.02 },
  { p: 0.68, v: -0.06 },
  { p: 1.0, v: 0.0 },
];
const MOBILE_OVERVIEW_STOPS_S: Stop[] = [
  { p: 0.0, v: 0.47 },
  { p: 0.32, v: 0.57 },
  { p: 0.68, v: 0.56 },
  { p: 1.0, v: 0.57 },
];

// 2) Mobile Auth Showcase: miniature 0.38x museum centerpiece perched cleanly in the open top showcase header above Sign-In!
const MOBILE_AUTH_STOPS_X: Stop[] = [
  { p: 0.0, v: 0.0 },
  { p: 0.5, v: -0.22 },
  { p: 1.0, v: 0.18 },
];
const MOBILE_AUTH_STOPS_Y: Stop[] = [
  { p: 0.0, v: 1.88 },
  { p: 0.5, v: 0.45 },
  { p: 1.0, v: 0.1 },
];
const MOBILE_AUTH_STOPS_S: Stop[] = [
  { p: 0.0, v: 0.38 },
  { p: 0.5, v: 0.52 },
  { p: 1.0, v: 0.54 },
];

// 3) Mobile Inner Workspace Tabs (Timer, Roadmap, Topics, Review, etc.): compact 0.46x hourglass framed below page subtitle & behind translucent cards
const MOBILE_WORKSPACE_STOPS_X: Stop[] = [
  { p: 0.0, v: 0.56 },
  { p: 0.48, v: -0.38 },
  { p: 0.88, v: 0.38 },
  { p: 1.0, v: 0.16 },
];
const MOBILE_WORKSPACE_STOPS_Y: Stop[] = [
  { p: 0.0, v: 0.42 },
  { p: 0.48, v: 0.04 },
  { p: 0.88, v: -0.06 },
  { p: 1.0, v: 0.02 },
];
const MOBILE_WORKSPACE_STOPS_S: Stop[] = [
  { p: 0.0, v: 0.46 },
  { p: 0.48, v: 0.54 },
  { p: 0.88, v: 0.54 },
  { p: 1.0, v: 0.56 },
];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(0.00001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function sample(stops: Stop[], p: number): number {
  if (p <= stops[0].p) return stops[0].v;
  if (p >= stops[stops.length - 1].p) return stops[stops.length - 1].v;
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (p >= a.p && p <= b.p) {
      const t = (p - a.p) / Math.max(0.0001, b.p - a.p);
      const s = t * t * (3 - 2 * t);
      return a.v + (b.v - a.v) * s;
    }
  }
  return stops[stops.length - 1].v;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// SCULPTURAL HOROLOGICAL BOROSILICATE GEOMETRY PROFILES (Ikepod / Leica Ratio)
// ============================================================================
const GLASS_HALF_H = 1.66;
const REPOSE_SLOPE = 0.6745; // tan(34 deg) exact dry mineral angle of repose

/**
 * Taut architectural blown-borosilicate outer silhouette R_out(y):
 * - Smooth solid optical-crystal Venturi waist lens at y = 0 (R_out = 0.172)
 * - Graceful ovoid-parabolic bulbs peaking around |y| ~ 0.96 (R_max ~ 0.855)
 * - Precision ground cylindrical seating necks at |y| -> 1.66 (R_neck ~ 0.678)
 */
function hourglassOuterRadius(y: number): number {
  const au = clamp(Math.abs(y) / GLASS_HALF_H, 0, 1);
  // Smooth waist flare + taut ovoid bell tapering cleanly into the metal plinth collar
  const waistRelease = smoothstep(0.0, 0.18, au);
  const bell = Math.pow(Math.sin(Math.PI * (0.04 + 0.785 * Math.pow(au, 0.82))), 1.24);
  const collarSupport = 0.16 * Math.pow(au, 2.4);
  return 0.172 + (0.645 * bell + collarSupport) * (0.22 + 0.78 * waistRelease);
}

/**
 * Variable radial wall thickness W(y) of real hand-drawn / lathe-blown borosilicate 3.3:
 * - Thick solid optical crystal at the drawn Venturi waist (~0.146 radial thickness -> 0.026 capillary bore!)
 * - Crisp thin crystal wall across the wide bulb equator (~0.046 radial thickness)
 * - Reinforced seating rim inside the CNC titanium plinth (~0.068 radial thickness)
 */
function hourglassWallThickness(y: number): number {
  const au = clamp(Math.abs(y) / GLASS_HALF_H, 0, 1);
  const waistLens = Math.exp(-Math.pow(au / 0.145, 2.0)) * 0.102;
  const collarRim = smoothstep(0.82, 1.0, au) * 0.022;
  return 0.045 + waistLens + collarRim;
}

function hourglassInnerRadius(y: number): number {
  return Math.max(0.026, hourglassOuterRadius(y) - hourglassWallThickness(y));
}

function hourglassAnalyticalNormal(y: number, theta: number, outward = true, inner = false): THREE.Vector3 {
  const eps = 0.0035;
  const fn = inner ? hourglassInnerRadius : hourglassOuterRadius;
  const rPlus = fn(clamp(y + eps, -GLASS_HALF_H, GLASS_HALF_H));
  const rMinus = fn(clamp(y - eps, -GLASS_HALF_H, GLASS_HALF_H));
  const drDy = (rPlus - rMinus) / (2 * eps);

  const n = new THREE.Vector3(Math.cos(theta), -drDy, Math.sin(theta)).normalize();
  return outward ? n : n.negate();
}

function hourglassPoint(y: number, theta: number, inner = false): THREE.Vector3 {
  const r = inner ? hourglassInnerRadius(y) : hourglassOuterRadius(y);
  return new THREE.Vector3(r * Math.cos(theta), y, r * Math.sin(theta));
}

// ============================================================================
// COMMERCIAL TABLETOP GLASS & HOROLOGY PHOTOGRAPHY STUDIO HDRI
// ============================================================================
function createFeatheredSoftboxTexture(
  peakHex: number,
  edgeHex: number,
  hdrMultiplier: number,
  addWindowGrid = false
): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const peak = new THREE.Color(peakHex);
  const edge = new THREE.Color(edgeHex);

  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const ny = (y / (h - 1)) * 2 - 1;
    for (let x = 0; x < w; x++) {
      const nx = (x / (w - 1)) * 2 - 1;
      // Smooth super-elliptical silk diffuser falloff
      const dist = Math.pow(Math.abs(nx), 2.4) + Math.pow(Math.abs(ny), 2.6);
      let falloff = clamp(1 - dist * 0.78, 0, 1);
      falloff = falloff * falloff * (3 - 2 * falloff);

      // Architectural steel window mullions for crisp real-world glass curvature cues
      let mullion = 1.0;
      if (addWindowGrid) {
        if (Math.abs(nx) < 0.032 || Math.abs(ny + 0.32) < 0.018 || Math.abs(ny - 0.34) < 0.018) {
          mullion = 0.06;
        }
      }

      const r = (edge.r + (peak.r - edge.r) * falloff) * mullion;
      const g = (edge.g + (peak.g - edge.g) * falloff) * mullion;
      const b = (edge.b + (peak.b - edge.b) * falloff) * mullion;

      const idx = (y * w + x) * 4;
      img.data[idx] = clamp(Math.round(r * 255), 0, 255);
      img.data[idx + 1] = clamp(Math.round(g * 255), 0, 255);
      img.data[idx + 2] = clamp(Math.round(b * 255), 0, 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  (tex as any)._hdrMult = hdrMultiplier;
  return tex;
}

function createPhotographicStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  isDaylight: boolean
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(isDaylight ? 0xdde4ee : 0x04070f);

  const tempTex: THREE.Texture[] = [];
  const tempGeo: THREE.BufferGeometry[] = [];
  const tempMat: THREE.Material[] = [];

  // Enclosed architectural studio room box for authentic horizon & ambient bounce
  const roomGeo = new THREE.BoxGeometry(36, 28, 36);
  tempGeo.push(roomGeo);
  const roomMat = new THREE.MeshBasicMaterial({
    color: isDaylight ? 0xd5dde8 : 0x070c18,
    side: THREE.BackSide,
  });
  tempMat.push(roomMat);
  envScene.add(new THREE.Mesh(roomGeo, roomMat));

  const addPanel = (
    w: number,
    h: number,
    pos: [number, number, number],
    look: [number, number, number],
    opts: { color?: number; intensity?: number; softboxTex?: THREE.CanvasTexture }
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    tempGeo.push(geo);
    let mat: THREE.MeshBasicMaterial;
    if (opts.softboxTex) {
      const mult = opts.intensity ?? 1.0;
      mat = new THREE.MeshBasicMaterial({
        map: opts.softboxTex,
        color: new THREE.Color(mult, mult, mult),
        side: THREE.DoubleSide,
      });
    } else {
      mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(opts.color ?? 0xffffff).multiplyScalar(opts.intensity ?? 1.0),
        side: THREE.DoubleSide,
      });
    }
    tempMat.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.lookAt(look[0], look[1], look[2]);
    envScene.add(m);
  };

  const windowSoftbox = createFeatheredSoftboxTexture(0xfffdf8, 0xdbe6f5, 1.0, true);
  const stripSoftbox = createFeatheredSoftboxTexture(0xffffff, 0xcfdced, 1.0, false);
  tempTex.push(windowSoftbox, stripSoftbox);

  if (isDaylight) {
    // Grounded architectural tabletop slab beneath the object (creates authentic dark horizon meniscus in lower glass curve!)
    addPanel(28, 28, [0, -11.5, 0], [0, 0, 0], { color: 0x3b4556, intensity: 0.85 });
    // Bright gallery skylight ceiling
    addPanel(26, 24, [0, 13.5, 0], [0, 0, 0], { softboxTex: stripSoftbox, intensity: 2.5 });

    // Primary North-Left Architectural Industrial Multi-Pane Window (4.6x HDR warm sun core)
    addPanel(8.8, 16.5, [-9.2, 4.2, 9.6], [0, 0, 0], { softboxTex: windowSoftbox, intensity: 4.6 });
    // Secondary Front-Left Rim Fill Strip
    addPanel(3.2, 15.5, [-4.2, 5.4, 12.2], [0, 0, 0], { softboxTex: stripSoftbox, intensity: 3.1 });

    // Right Vertical Commercial Strip-Softbox (continuous liquid highlight ribbon down right glass edge & titanium chamfers)
    addPanel(4.6, 17.5, [10.4, 2.6, 7.8], [0, 0, 0], { softboxTex: stripSoftbox, intensity: 3.6 });

    // CRITICAL COMMERCIAL GLASS TECHNIQUE: Deep Black-Velvet Negative-Fill Studio Flags at +/-96 deg & rear!
    // Gives clear IOR 1.517 borosilicate unmistakable ink-dark Fresnel edge contours & high-contrast metallic depth!
    addPanel(9.5, 22.0, [-13.2, 0.0, -1.6], [0, 0, 0], { color: 0x070a11, intensity: 1.0 });
    addPanel(9.5, 22.0, [13.2, 0.0, -1.8], [0, 0, 0], { color: 0x070a11, intensity: 1.0 });
    addPanel(5.2, 18.0, [2.2, 1.0, -13.5], [0, 0, 0], { color: 0x0d131f, intensity: 1.0 });
    // Subtle rear-left kicker rim light for crystal edge separation
    addPanel(3.4, 14.0, [-7.5, 4.5, -11.5], [0, 0, 0], { softboxTex: stripSoftbox, intensity: 2.9 });
  } else {
    // Dark Horological Gallery Studio
    addPanel(28, 28, [0, -11.5, 0], [0, 0, 0], { color: 0x0c1220, intensity: 1.0 });
    addPanel(8.2, 16.5, [-9.4, 4.5, 9.2], [0, 0, 0], { softboxTex: windowSoftbox, intensity: 4.8 });
    addPanel(3.8, 17.5, [10.6, 2.2, 6.8], [0, 0, 0], { softboxTex: stripSoftbox, intensity: 4.2 });
    addPanel(14.0, 14.0, [0, 13.5, 0], [0, 0, 0], { softboxTex: stripSoftbox, intensity: 2.4 });
    addPanel(3.6, 15.0, [-6.5, 4.0, -11.5], [0, 0, 0], { softboxTex: stripSoftbox, intensity: 3.2 });
  }

  const rt = pmrem.fromScene(envScene, 0.015);
  pmrem.dispose();
  tempTex.forEach((t) => t.dispose());
  tempGeo.forEach((g) => g.dispose());
  tempMat.forEach((m) => m.dispose());
  return rt.texture;
}

// ============================================================================
// PROCEDURAL OPTICAL THICKNESS, CNC ANISOTROPIC METAL & 1024px MICRO-SAND MAPS
// ============================================================================

/**
 * Encodes exact variable borosilicate radial thickness along UV.y so the drawn Venturi
 * capillary waist refracts like a thick solid optical crystal lens while bulb walls stay crisp & thin.
 */
function createGlassThicknessMap(): THREE.DataTexture {
  const w = 16;
  const h = 256;
  const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    const v = j / (h - 1);
    const y = -GLASS_HALF_H + v * 2 * GLASS_HALF_H;
    const normThick = clamp(hourglassWallThickness(y) / 0.16, 0.18, 1.0);
    const gByte = Math.round(normThick * 255);
    for (let i = 0; i < w; i++) {
      const idx = (j * w + i) * 4;
      data[idx] = gByte;
      data[idx + 1] = gByte; // Three.js thicknessMap reads Green channel
      data[idx + 2] = gByte;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates circumferential CNC lathe-turned brushed titanium maps in LatheGeometry (u, v) strip space:
 * - In LatheGeometry, U runs around the 360-deg circumference and V runs radially along the cross-section!
 * - Authoring concentric turning grooves along V and anisotropy tangent along +U eliminates radial pie-slice UV artifacts!
 */
function createCncHorologicalMetalMaps(isMobile: boolean) {
  const size = isMobile ? 256 : 512;
  const nData = new Uint8Array(size * size * 4);
  const aData = new Uint8Array(size * size * 4);
  const rng = mulberry32(918273);

  const ringProfile = new Float32Array(size + 1);
  for (let r = 0; r <= size; r++) {
    ringProfile[r] =
      Math.sin(r * 1.6) * 0.32 +
      Math.sin(r * 4.3) * 0.22 +
      (rng() - 0.5) * 0.72;
  }

  for (let y = 0; y < size; y++) {
    const dH = (ringProfile[y + 1] - ringProfile[y]) * 0.2;
    for (let x = 0; x < size; x++) {
      // Subtle micro-chatter variation along circumferential spin U
      const spinMicro = Math.sin((x / size) * Math.PI * 16) * 0.015;
      const nx = clamp(spinMicro, -0.35, 0.35);
      const ny = clamp(-dH, -0.35, 0.35);
      const nz = Math.sqrt(Math.max(0.25, 1 - nx * nx - ny * ny));

      const idx = (y * size + x) * 4;
      nData[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      nData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nData[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nData[idx + 3] = 255;

      // Tangent direction (1, 0) along circumferential lathe spin U
      aData[idx] = 255;
      aData[idx + 1] = 128;
      aData[idx + 2] = 235;
      aData[idx + 3] = 255;
    }
  }

  const radialNormal = new THREE.DataTexture(nData, size, size, THREE.RGBAFormat);
  radialNormal.wrapS = radialNormal.wrapT = THREE.RepeatWrapping;
  radialNormal.repeat.set(1, 3);
  radialNormal.needsUpdate = true;

  const anisotropyMap = new THREE.DataTexture(aData, size, size, THREE.RGBAFormat);
  anisotropyMap.wrapS = anisotropyMap.wrapT = THREE.RepeatWrapping;
  anisotropyMap.needsUpdate = true;

  // Conchoidal fracture ripple normal map for snapped borosilicate shard thickness walls
  const fSize = 128;
  const fData = new Uint8Array(fSize * fSize * 4);
  for (let y = 0; y < fSize; y++) {
    for (let x = 0; x < fSize; x++) {
      const u = x / fSize;
      const v = y / fSize;
      const wave =
        Math.cos(u * Math.PI * 10 + Math.sin(v * Math.PI * 4) * 1.4) * 0.28 +
        Math.sin(v * Math.PI * 18) * 0.14;
      const nx = clamp(wave, -0.45, 0.45);
      const ny = clamp(Math.cos(v * Math.PI * 14) * 0.16, -0.45, 0.45);
      const nz = Math.sqrt(Math.max(0.25, 1 - nx * nx - ny * ny));
      const idx = (y * fSize + x) * 4;
      fData[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      fData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      fData[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      fData[idx + 3] = 255;
    }
  }
  const fractureNormal = new THREE.DataTexture(fData, fSize, fSize, THREE.RGBAFormat);
  fractureNormal.wrapS = fractureNormal.wrapT = THREE.RepeatWrapping;
  fractureNormal.needsUpdate = true;

  return { radialNormal, anisotropyMap, fractureNormal };
}

/**
 * High-Definition Cellular Micro-Crystalline Volcanic Obsidian Sand Maps (1024x1024 desktop / 512x512 mobile).
 * Simulates packed 0.15mm crushed black basalt & dark carbon-quartz micro-grains with cavity AO and Sobel normals.
 */
function createHighDefGranularSandMaps(isMobile: boolean) {
  const size = isMobile ? 512 : 1024;
  const mask = size - 1;
  const heightField = new Float32Array(size * size);
  const facetTint = new Float32Array(size * size);
  const rng = mulberry32(77419);

  // Stamp dense packed sub-millimeter spherical/faceted mineral grains onto tileable heightfield
  const grainStamps = isMobile ? 28000 : 95000;
  for (let n = 0; n < grainStamps; n++) {
    const cx = Math.floor(rng() * size);
    const cy = Math.floor(rng() * size);
    const rad = rng() < 0.82 ? 2 : 3;
    const peak = 0.55 + rng() * 0.45;
    const mineralShade = rng();

    for (let dy = -rad; dy <= rad; dy++) {
      const yy = (cy + dy + size) & mask;
      for (let dx = -rad; dx <= rad; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 > rad * rad + 0.5) continue;
        const xx = (cx + dx + size) & mask;
        const h = peak * Math.sqrt(Math.max(0, 1 - d2 / ((rad + 0.45) * (rad + 0.45))));
        const idx = yy * size + xx;
        if (h > heightField[idx]) {
          heightField[idx] = h;
          facetTint[idx] = mineralShade;
        }
      }
    }
  }

  const albedoData = new Uint8Array(size * size * 4);
  const normalData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) & mask;
    const yp = (y + 1) & mask;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) & mask;
      const xp = (x + 1) & mask;
      const idx = y * size + x;

      const hC = heightField[idx];
      const hL = heightField[y * size + xm];
      const hR = heightField[y * size + xp];
      const hD = heightField[ym * size + x];
      const hU = heightField[yp * size + x];

      // Crisp micro-grain Sobel normal
      const gx = (hL - hR) * 1.55;
      const gy = (hD - hU) * 1.55;
      const invLen = 1 / Math.sqrt(gx * gx + gy * gy + 1);

      const p = idx * 4;
      normalData[p] = Math.round((gx * invLen * 0.5 + 0.5) * 255);
      normalData[p + 1] = Math.round((gy * invLen * 0.5 + 0.5) * 255);
      normalData[p + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      normalData[p + 3] = 255;

      // Rich deep volcanic obsidian-basalt albedo with inter-grain cavity occlusion (#0a0d13 -> #232a36)
      const ao = 0.42 + 0.58 * hC;
      const shade = facetTint[idx];
      const baseVal = (12 + shade * 21) * ao;
      albedoData[p] = clamp(Math.round(baseVal), 6, 48);
      albedoData[p + 1] = clamp(Math.round(baseVal * 1.06 + 1), 7, 52);
      albedoData[p + 2] = clamp(Math.round(baseVal * 1.18 + 3), 9, 60);
      albedoData[p + 3] = 255;

      // Dry mineral cleavage roughness: 0.72 on natural quartz-basalt grain facets, 0.97 in dusty crevices
      const rVal = clamp(0.97 - hC * 0.22 - (shade > 0.9 ? 0.07 : 0), 0.66, 0.98);
      const rByte = Math.round(rVal * 255);
      roughData[p] = rByte;
      roughData[p + 1] = rByte;
      roughData[p + 2] = rByte;
      roughData[p + 3] = 255;
    }
  }

  const albedo = new THREE.DataTexture(albedoData, size, size, THREE.RGBAFormat);
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(5, 5);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.needsUpdate = true;

  const normal = new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat);
  normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
  normal.repeat.set(5, 5);
  normal.needsUpdate = true;

  const roughness = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;
  roughness.repeat.set(5, 5);
  roughness.needsUpdate = true;

  return { albedo, normal, roughness };
}

// ============================================================================
// SEAMLESS HERO CRYSTAL VESSEL & CLOSED MANIFOLD FRONTSIDE 3D GLASS SHARDS
// ============================================================================

function buildSeamlessHeroGlassGeometries(isMobile: boolean) {
  const radialSegs = isMobile ? 72 : 144;
  const heightSteps = isMobile ? 96 : 168;

  const outerPts: THREE.Vector2[] = [];
  const innerPts: THREE.Vector2[] = [];

  for (let i = 0; i <= heightSteps; i++) {
    const t = i / heightSteps;
    const y = -GLASS_HALF_H + t * 2 * GLASS_HALF_H;
    outerPts.push(new THREE.Vector2(hourglassOuterRadius(y), y));
  }

  // Dedicated inner Venturi capillary & bore wall geometry across the thick crystal waist [-0.62, +0.62]
  // Makes the narrow 0.026 capillary tube visibly suspended inside the thick 0.172 solid crystal waist!
  const boreSteps = isMobile ? 48 : 88;
  for (let i = 0; i <= boreSteps; i++) {
    const t = i / boreSteps;
    const y = -0.68 + t * 1.36;
    innerPts.push(new THREE.Vector2(hourglassInnerRadius(y), y));
  }

  const heroOuterGeo = new THREE.LatheGeometry(outerPts, radialSegs);
  const heroInnerBoreGeo = new THREE.LatheGeometry(innerPts, isMobile ? 48 : 84);

  return { heroOuterGeo, heroInnerBoreGeo };
}

/**
 * Watertight, strictly outward-wound closed 3D curved borosilicate shard:
 * - Group 0: Smooth curved outer + inner faces (wound strictly CCW outward from the glass solid so FrontSide culls internal faces!)
 * - Group 1: Conchoidal fracture thickness perimeter bevels (deep emerald-charcoal refractive cut glass edges!)
 */
function createCurvedGlassShardGeometry(
  cornersYT: Array<[number, number]>,
  subdivs = 4
): { geometry: THREE.BufferGeometry; centroid: THREE.Vector3 } {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const faceIndices: number[] = [];
  const edgeIndices: number[] = [];

  const pushVert = (p: THREE.Vector3, n: THREE.Vector3, u: number, v: number): number => {
    const idx = positions.length / 3;
    positions.push(p.x, p.y, p.z);
    normals.push(n.x, n.y, n.z);
    uvs.push(u, v);
    return idx;
  };

  const S = subdivs;
  const isTri = cornersYT.length === 3;
  const outerGrid: number[][] = [];
  const innerGrid: number[][] = [];

  if (isTri) {
    const [A, B, C] = cornersYT;
    for (let i = 0; i <= S; i++) {
      const oRow: number[] = [];
      const iRow: number[] = [];
      for (let j = 0; j <= S - i; j++) {
        const u = i / S;
        const v = j / S;
        const w = 1 - u - v;
        const y = w * A[0] + u * B[0] + v * C[0];
        const th = w * A[1] + u * B[1] + v * C[1];
        const uvU = ((th / (Math.PI * 2)) % 1 + 1) % 1;
        const uvV = clamp((y + GLASS_HALF_H) / (2 * GLASS_HALF_H), 0, 1);

        oRow.push(
          pushVert(hourglassPoint(y, th, false), hourglassAnalyticalNormal(y, th, true, false), uvU, uvV)
        );
        iRow.push(
          pushVert(hourglassPoint(y, th, true), hourglassAnalyticalNormal(y, th, false, true), uvU, uvV)
        );
      }
      outerGrid.push(oRow);
      innerGrid.push(iRow);
    }

    for (let i = 0; i < S; i++) {
      for (let j = 0; j < S - i; j++) {
        faceIndices.push(outerGrid[i][j], outerGrid[i + 1][j], outerGrid[i][j + 1]);
        faceIndices.push(innerGrid[i][j], innerGrid[i][j + 1], innerGrid[i + 1][j]);
        if (j < S - i - 1) {
          faceIndices.push(outerGrid[i + 1][j], outerGrid[i + 1][j + 1], outerGrid[i][j + 1]);
          faceIndices.push(innerGrid[i + 1][j], innerGrid[i][j + 1], innerGrid[i + 1][j + 1]);
        }
      }
    }
  } else {
    const [C00, C10, C11, C01] = cornersYT;
    for (let i = 0; i <= S; i++) {
      const oRow: number[] = [];
      const iRow: number[] = [];
      const u = i / S;
      for (let j = 0; j <= S; j++) {
        const v = j / S;
        const y =
          (1 - u) * (1 - v) * C00[0] +
          u * (1 - v) * C10[0] +
          u * v * C11[0] +
          (1 - u) * v * C01[0];
        const th =
          (1 - u) * (1 - v) * C00[1] +
          u * (1 - v) * C10[1] +
          u * v * C11[1] +
          (1 - u) * v * C01[1];
        const uvU = ((th / (Math.PI * 2)) % 1 + 1) % 1;
        const uvV = clamp((y + GLASS_HALF_H) / (2 * GLASS_HALF_H), 0, 1);

        oRow.push(
          pushVert(hourglassPoint(y, th, false), hourglassAnalyticalNormal(y, th, true, false), uvU, uvV)
        );
        iRow.push(
          pushVert(hourglassPoint(y, th, true), hourglassAnalyticalNormal(y, th, false, true), uvU, uvV)
        );
      }
      outerGrid.push(oRow);
      innerGrid.push(iRow);
    }

    for (let i = 0; i < S; i++) {
      for (let j = 0; j < S; j++) {
        const o00 = outerGrid[i][j];
        const o10 = outerGrid[i + 1][j];
        const o11 = outerGrid[i + 1][j + 1];
        const o01 = outerGrid[i][j + 1];
        faceIndices.push(o00, o10, o11, o00, o11, o01);

        const i00 = innerGrid[i][j];
        const i10 = innerGrid[i + 1][j];
        const i11 = innerGrid[i + 1][j + 1];
        const i01 = innerGrid[i][j + 1];
        faceIndices.push(i00, i11, i10, i00, i01, i11);
      }
    }
  }

  const vertCountSoFar = positions.length / 3;
  const centroid = new THREE.Vector3();
  for (let k = 0; k < vertCountSoFar; k++) {
    centroid.x += positions[k * 3];
    centroid.y += positions[k * 3 + 1];
    centroid.z += positions[k * 3 + 2];
  }
  centroid.divideScalar(Math.max(1, vertCountSoFar));

  // Conchoidal fracture thickness bevel walls around shard perimeter
  const numSides = cornersYT.length;
  for (let side = 0; side < numSides; side++) {
    const P0 = cornersYT[side];
    const P1 = cornersYT[(side + 1) % numSides];
    for (let step = 0; step < S; step++) {
      const t0 = step / S;
      const t1 = (step + 1) / S;
      const y0 = P0[0] + (P1[0] - P0[0]) * t0;
      const th0 = P0[1] + (P1[1] - P0[1]) * t0;
      const y1 = P0[0] + (P1[0] - P0[0]) * t1;
      const th1 = P0[1] + (P1[1] - P0[1]) * t1;

      const ao = hourglassPoint(y0, th0, false);
      const bo = hourglassPoint(y1, th1, false);
      const bi = hourglassPoint(y1, th1, true);
      const ai = hourglassPoint(y0, th0, true);

      const wallN = new THREE.Vector3()
        .crossVectors(bo.clone().sub(ao), ai.clone().sub(ao))
        .normalize();
      const midWall = ao.clone().add(bi).multiplyScalar(0.5);
      if (wallN.dot(midWall.sub(centroid)) < 0) {
        wallN.negate();
      }

      const v0 = pushVert(ao, wallN, t0 * 2, 0);
      const v1 = pushVert(bo, wallN, t1 * 2, 0);
      const v2 = pushVert(bi, wallN, t1 * 2, 1);
      const v3 = pushVert(ai, wallN, t0 * 2, 1);

      const triN = new THREE.Vector3().crossVectors(bo.clone().sub(ao), bi.clone().sub(ao));
      if (triN.dot(wallN) >= 0) {
        edgeIndices.push(v0, v1, v2, v0, v2, v3);
      } else {
        edgeIndices.push(v0, v2, v1, v0, v3, v2);
      }
    }
  }

  const totalVerts = positions.length / 3;
  for (let k = 0; k < totalVerts; k++) {
    positions[k * 3] -= centroid.x;
    positions[k * 3 + 1] -= centroid.y;
    positions[k * 3 + 2] -= centroid.z;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex([...faceIndices, ...edgeIndices]);
  geo.addGroup(0, faceIndices.length, 0);
  geo.addGroup(faceIndices.length, edgeIndices.length, 1);

  return { geometry: geo, centroid };
}

interface ShardItem {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  scatterVec: THREE.Vector3;
  curlVec: THREE.Vector3;
  rotAxis: THREE.Vector3;
  rotSpeed: number;
  delay: number;
  phase: number;
  floatAmp: number;
}

function buildFracturedHourglassCrystal(
  glassFaceMat: THREE.Material,
  fractureEdgeMat: THREE.Material,
  isMobile: boolean,
  rng: () => number
): { shards: ShardItem[]; geometries: THREE.BufferGeometry[]; shardGroup: THREE.Group } {
  const shards: ShardItem[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const shardGroup = new THREE.Group();

  // Strictly monotonic non-overlapping yStops (tight controlled jitter near waist so zero polygons ever self-intersect!)
  const yStops = isMobile
    ? [-1.66, -1.12, -0.58, -0.17, 0.17, 0.58, 1.12, 1.66]
    : [-1.66, -1.24, -0.82, -0.42, -0.14, 0.14, 0.42, 0.82, 1.24, 1.66];

  const numTiers = yStops.length - 1;
  const numCols = isMobile ? 8 : 12;
  const subdivs = isMobile ? 3 : 4;

  const grid: Array<Array<[number, number]>> = [];
  for (let r = 0; r <= numTiers; r++) {
    const isEndRim = r === 0 || r === numTiers;
    const baseY = yStops[r];
    const isNearWaist = Math.abs(baseY) < 0.25;
    const ySpan =
      r > 0 && r < numTiers
        ? Math.min(Math.abs(yStops[r] - yStops[r - 1]), Math.abs(yStops[r + 1] - yStops[r]))
        : 0;

    const rowPts: Array<[number, number]> = [];
    for (let c = 0; c < numCols; c++) {
      const baseTh = (c / numCols) * Math.PI * 2;
      const jitY = isEndRim ? 0 : (rng() - 0.5) * ySpan * (isNearWaist ? 0.28 : 0.42);
      const jitTh = (rng() - 0.5) * ((Math.PI * 2) / numCols) * (isEndRim ? 0.22 : 0.42);
      rowPts.push([baseY + jitY, baseTh + jitTh]);
    }
    rowPts.push([rowPts[0][0], rowPts[0][1] + Math.PI * 2]);
    grid.push(rowPts);
  }

  const emitShard = (corners: Array<[number, number]>) => {
    const { geometry, centroid } = createCurvedGlassShardGeometry(corners, subdivs);
    geometries.push(geometry);

    const mesh = new THREE.Mesh(geometry, [glassFaceMat, fractureEdgeMat]);
    mesh.position.copy(centroid);
    mesh.castShadow = true;
    shardGroup.add(mesh);

    const radialXZ = new THREE.Vector2(centroid.x, centroid.z);
    const rLen = Math.max(0.05, radialXZ.length());
    radialXZ.divideScalar(rLen);

    const distFromWaist = Math.abs(centroid.y) / GLASS_HALF_H;
    // Keep broken shards tighter inside narrow mobile portrait frustums so they remain richly visible on screen
    const mobileSpreadScale = isMobile ? 0.66 : 1.0;
    const lateralMag = (2.6 + rng() * 3.9 + (1 - distFromWaist) * 1.1) * mobileSpreadScale;
    const vertMag = (centroid.y * (1.1 + rng() * 0.85) + (rng() - 0.52) * 1.3) * (isMobile ? 0.82 : 1.0);
    const depthMag = (radialXZ.y * (2.0 + rng() * 2.4) + (rng() - 0.45) * 1.6) * mobileSpreadScale;

    shards.push({
      mesh,
      basePos: centroid,
      scatterVec: new THREE.Vector3(
        radialXZ.x * lateralMag * 1.34 + (rng() - 0.5) * 0.85,
        vertMag,
        depthMag
      ),
      curlVec: new THREE.Vector3(
        -radialXZ.y * (0.75 + rng() * 1.15),
        -0.55 + (rng() - 0.5) * 0.85,
        radialXZ.x * (0.75 + rng() * 1.15)
      ),
      rotAxis: new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(),
      rotSpeed: (1.8 + rng() * 3.5) * (rng() > 0.5 ? 1 : -1),
      delay: clamp(distFromWaist * 0.042, 0, 0.046),
      phase: rng() * Math.PI * 2,
      floatAmp: 0.028 + rng() * 0.048,
    });
  };

  for (let r = 0; r < numTiers; r++) {
    for (let c = 0; c < numCols; c++) {
      const p00 = grid[r][c];
      const p10 = grid[r + 1][c];
      const p11 = grid[r + 1][c + 1];
      const p01 = grid[r][c + 1];

      const splitRoll = rng();
      if (splitRoll < 0.36) {
        emitShard([p00, p10, p11]);
        emitShard([p00, p11, p01]);
      } else if (splitRoll < 0.72) {
        emitShard([p00, p10, p01]);
        emitShard([p10, p11, p01]);
      } else {
        emitShard([p00, p10, p11, p01]);
      }
    }
  }

  return { shards, geometries, shardGroup };
}

// ============================================================================
// VOLUME-CONSERVING PHYSICAL SAND GEOMETRY (EXACT GLASS WETTING + DEEP CRATER)
// ============================================================================

function computeSandState(fillProgress: number) {
  const f = clamp(fillProgress, 0.12, 0.88);

  // Upper chamber drains downward from y = 1.24 down toward y = 0.28
  const upperWallY = 1.24 - f * 0.94;
  // Exact optical contact against inner borosilicate wall (eliminates milky air-gap wash-out!)
  const upperWallR = Math.max(0.028, hourglassInnerRadius(upperWallY) - 0.0025);
  const funnelDrop = Math.min(upperWallY - 0.045, upperWallR * 0.64);
  const upperVortexY = upperWallY - funnelDrop;

  // Lower chamber grows upward with exact 34-deg angle-of-repose cone!
  const lowerWallY = -1.58 + f * 0.56;
  const lowerWallR = Math.max(0.035, hourglassInnerRadius(lowerWallY) - 0.0025);
  const lowerApexY = Math.min(-0.18, lowerWallY + lowerWallR * REPOSE_SLOPE);

  return {
    upperWallY,
    upperWallR,
    upperVortexY,
    lowerWallY,
    lowerWallR,
    lowerApexY,
  };
}

function buildDynamicSandGeometries(fillProgress: number, segs: number) {
  const st = computeSandState(fillProgress);

  // 1. Upper Sand Volume (flush against inner glass wall + deep self-shadowing 33-deg drainage funnel crater)
  const upperPts: THREE.Vector2[] = [new THREE.Vector2(0.0, 0.036)];
  const wallSteps = 18;
  for (let i = 0; i <= wallSteps; i++) {
    const t = i / wallSteps;
    const y = 0.042 + t * Math.max(0.02, st.upperWallY - 0.042);
    const r = Math.max(0.022, hourglassInnerRadius(y) - 0.0025);
    upperPts.push(new THREE.Vector2(r, y));
  }
  const funnelSteps = 10;
  for (let k = 1; k <= funnelSteps; k++) {
    const u = 1 - k / funnelSteps;
    const r = st.upperWallR * u;
    // Crisp meniscus rim curving steeply into central drainage vortex
    const y = st.upperVortexY + (st.upperWallY - st.upperVortexY) * Math.pow(u, 0.82);
    upperPts.push(new THREE.Vector2(r, y));
  }
  const upperGeo = new THREE.LatheGeometry(upperPts, segs);

  // 2. Lower Sand Volume (flush against lower bulb floor + 34-deg angle-of-repose cone + micro-impact dimple)
  const lowerPts: THREE.Vector2[] = [new THREE.Vector2(0.0, -1.62)];
  const baseSteps = 14;
  for (let i = 0; i <= baseSteps; i++) {
    const t = i / baseSteps;
    const y = -1.615 + t * Math.max(0.015, st.lowerWallY - -1.615);
    const r = Math.max(0.026, hourglassInnerRadius(y) - 0.0025);
    lowerPts.push(new THREE.Vector2(r, y));
  }
  const coneSteps = 12;
  for (let k = 1; k <= coneSteps; k++) {
    const u = 1 - k / coneSteps;
    const r = st.lowerWallR * u;
    // Delicate avalanche ripple undulation + tiny stream impact dimple right at u -> 0
    const ripple = Math.sin(u * Math.PI * 5.0) * 0.0035 * u;
    const impactDimple = Math.exp(-Math.pow(u / 0.09, 2.0)) * 0.012;
    const y = st.lowerApexY - r * REPOSE_SLOPE + ripple - impactDimple;
    lowerPts.push(new THREE.Vector2(r, y));
  }
  const lowerGeo = new THREE.LatheGeometry(lowerPts, segs);

  return { upperGeo, lowerGeo, state: st };
}

export interface NeuralCoreCanvasProps {
  variant?: 'app' | 'auth';
}

export const NeuralCoreCanvas: React.FC<NeuralCoreCanvasProps> = ({ variant = 'app' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const location = useLocation();
  const isOverviewRef = useRef(location.pathname === '/');
  const isAuthRef = useRef(variant === 'auth');

  useEffect(() => {
    isOverviewRef.current = location.pathname === '/';
    isAuthRef.current = variant === 'auth';
  }, [location.pathname, variant]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const isMobileGpu =
      window.matchMedia?.('(pointer: coarse)').matches || (window.innerWidth || 1440) <= 860;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: isMobileGpu ? 'default' : 'high-performance',
      });
    } catch {
      return;
    }

    const getSize = () => ({
      w: window.innerWidth || 1440,
      h: window.innerHeight || 900,
    });

    const { w: initW, h: initH } = getSize();
    const maxDpr = isMobileGpu ? 1.35 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    renderer.setPixelRatio(dpr);
    renderer.setSize(initW, initH);

    // Khronos PBR Neutral tone mapping preserves crisp studio daylight whites AND deep obsidian blacks!
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Fast 0.55x FBO refraction on mobile GPUs (~10x fewer pixels than desktop Retina) delivers real optical glass at 60fps!
    (renderer as any).transmissionResolutionScale = isMobileGpu ? 0.55 : 1.0;

    // High-resolution soft shadow mapping for authentic plinth/pillar/funnel self-shadowing
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const scene = new THREE.Scene();

    const daylightEnv = createPhotographicStudioEnvironment(renderer, true);
    const nightEnv = createPhotographicStudioEnvironment(renderer, false);

    let activeThemeIsLight = document.documentElement.getAttribute('data-theme') !== 'dark';
    scene.environment = activeThemeIsLight ? daylightEnv : nightEnv;
    scene.background = new THREE.Color(activeThemeIsLight ? 0xf3f5f8 : 0x040711);

    // Subtle elevated editorial studio camera angle so you peer into the upper sand drainage funnel crater & lower cone!
    const camera = new THREE.PerspectiveCamera(33, initW / initH, 0.1, 200);
    camera.position.set(0, 0.44, 9.55);
    camera.lookAt(0, -0.04, 0);
    scene.add(camera);

    // Architectural Daylight Photography Rig with fitted 2048x2048 Shadow Frustum
    const sunKeyLight = new THREE.DirectionalLight(0xfffdf9, 2.55);
    sunKeyLight.position.set(-6.5, 9.5, 7.8);
    sunKeyLight.castShadow = !isMobileGpu;
    sunKeyLight.shadow.mapSize.set(2048, 2048);
    sunKeyLight.shadow.camera.near = 2.0;
    sunKeyLight.shadow.camera.far = 26.0;
    sunKeyLight.shadow.camera.left = -4.5;
    sunKeyLight.shadow.camera.right = 4.5;
    sunKeyLight.shadow.camera.top = 4.5;
    sunKeyLight.shadow.camera.bottom = -4.5;
    sunKeyLight.shadow.bias = -0.0004;
    sunKeyLight.shadow.normalBias = 0.015;
    scene.add(sunKeyLight);

    const rightSoftboxLight = new THREE.DirectionalLight(0xf3f7fd, 1.45);
    rightSoftboxLight.position.set(8.5, 4.0, 6.2);
    scene.add(rightSoftboxLight);

    const backRimKicker = new THREE.DirectionalLight(0xffffff, 1.3);
    backRimKicker.position.set(-4.5, 6.5, -8.5);
    scene.add(backRimKicker);

    const ambientBounce = new THREE.HemisphereLight(0xffffff, 0xc8d0dc, 0.78);
    scene.add(ambientBounce);

    const rng = mulberry32(20261218);

    // =========================================================================
    // 1. PHOTOREALISTIC OPTICAL BOROSILICATE, CNC ANISOTROPIC TITANIUM & MICRO-SAND MATERIALS
    // =========================================================================
    const glassThicknessTex = createGlassThicknessMap();
    const metalMaps = createCncHorologicalMetalMaps(isMobileGpu);
    const sandMaps = createHighDefGranularSandMaps(isMobileGpu);

    // Shared live optical uniforms linking sand contact heights into the borosilicate glass shader
    const glassOpticalUniforms = {
      uUpperSandY: { value: 0.82 },
      uLowerSandWallY: { value: -1.32 },
    };

    // A1. Seamless Hero Blown Borosilicate 3.3 Optical Crystal (Real optical transmission enabled on both Desktop & Mobile!)
    const heroOuterGlassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xffffff),
      metalness: 0.0,
      roughness: 0.007,
      transmission: 1.0,
      ior: 1.517,
      dispersion: isMobileGpu ? 0.18 : 0.42,
      thickness: 0.64,
      thicknessMap: glassThicknessTex,
      attenuationColor: new THREE.Color(0xd7ebe5),
      attenuationDistance: 3.4,
      clearcoat: 1.0,
      clearcoatRoughness: 0.006,
      specularIntensity: 1.35,
      specularColor: new THREE.Color(0xffffff),
      envMapIntensity: 1.65,
      side: THREE.FrontSide,
    });

    heroOuterGlassMat.onBeforeCompile = (shader) => {
      shader.uniforms.uUpperSandY = glassOpticalUniforms.uUpperSandY;
      shader.uniforms.uLowerSandWallY = glassOpticalUniforms.uLowerSandWallY;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vLocalCrystalPos;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vLocalCrystalPos = position;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uUpperSandY;
           uniform float uLowerSandWallY;
           varying vec3 vLocalCrystalPos;`
        )
        .replace(
          '#include <opaque_fragment>',
          `
          // Physical Double-Wall Borosilicate Rim Absorption & Inner Air/Sand Wetting Meniscus
          float ndv = clamp(abs(dot(geometryNormal, geometryViewDir)), 0.0, 1.0);
          float auY = clamp(abs(vLocalCrystalPos.y) / 1.66, 0.0, 1.0);

          // Curved wall-thickness path peaks at grazing angles & through the thick drawn Venturi waist lens
          float waistThickBoost = exp(-pow(auY / 0.16, 2.0));
          float innerTangentCos = mix(0.29, 0.86, waistThickBoost);
          float wallRimBand = smoothstep(innerTangentCos + 0.14, 0.04, ndv);

          // Authentic Schott borosilicate iron-oxide sea-slate optical absorption through thick curved wall
          vec3 borosilicateEdgeTint = mix(vec3(1.0), vec3(0.48, 0.60, 0.58), wallRimBand * 0.68);
          outgoingLight *= borosilicateEdgeTint;

          // Crisp inner-wall glass-to-air Total Internal Reflection meniscus line (damped where sand wets the glass!)
          float inUpperSand = step(0.04, vLocalCrystalPos.y) * (1.0 - smoothstep(uUpperSandY - 0.025, uUpperSandY + 0.015, vLocalCrystalPos.y));
          float inLowerSand = (1.0 - step(-0.04, vLocalCrystalPos.y)) * (1.0 - smoothstep(uLowerSandWallY - 0.02, uLowerSandWallY + 0.02, vLocalCrystalPos.y));
          float sandWetting = clamp(inUpperSand + inLowerSand, 0.0, 1.0);

          float innerMeniscusLine = exp(-pow((ndv - innerTangentCos) / 0.024, 2.0));
          outgoingLight += vec3(0.22, 0.25, 0.28) * innerMeniscusLine * (1.0 - 0.82 * sandWetting);

          // Subtle optical contact darkening right along the inner sand-glass boundary meniscus
          float meniscusBoundary =
            exp(-pow((vLocalCrystalPos.y - uUpperSandY) / 0.015, 2.0)) * step(0.05, vLocalCrystalPos.y) +
            exp(-pow((vLocalCrystalPos.y - uLowerSandWallY) / 0.015, 2.0)) * (1.0 - step(-0.05, vLocalCrystalPos.y));
          outgoingLight *= (1.0 - 0.15 * meniscusBoundary);

          #include <opaque_fragment>`
        );
    };

    // A2. Inner Venturi Capillary Bore Material (makes the 0.026 capillary channel visibly gleam inside the thick crystal waist!)
    const innerCapillaryBoreMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uIsLight: { value: activeThemeIsLight ? 1.0 : 0.0 },
      },
      vertexShader: `
        varying vec3 vN;
        varying vec3 vV;
        varying float vY;
        void main() {
          vY = position.y;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uIsLight;
        varying vec3 vN;
        varying vec3 vV;
        varying float vY;
        void main() {
          float ndv = abs(dot(normalize(vN), normalize(vV)));
          float fres = pow(1.0 - ndv, 2.4);
          // Fade smoothly away from the thick Venturi waist [-0.66, +0.66]
          float waistMask = 1.0 - smoothstep(0.22, 0.66, abs(vY));
          // Dark optical refraction contour on outer bore edge + crisp white specular inner highlight
          vec3 darkEdge = mix(vec3(0.55, 0.72, 0.78), vec3(0.11, 0.18, 0.21), uIsLight);
          vec3 brightCore = vec3(0.95, 0.98, 1.0);
          float specLine = exp(-pow((ndv - 0.36) / 0.08, 2.0));
          vec3 col = mix(darkEdge, brightCore, specLine * 0.85);
          float alpha = clamp((fres * 0.52 + specLine * 0.34) * waistMask, 0.0, 0.65);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    // A3. Shattered 3D Shard Curved Crystal Faces (FrontSide closed manifold -> zero double-draw haze!)
    const shardFaceGlassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xf7fbfa),
      metalness: 0.0,
      roughness: 0.012,
      transmission: 0.95,
      ior: 1.522,
      dispersion: isMobileGpu ? 0.2 : 0.52,
      thickness: 0.28,
      attenuationColor: new THREE.Color(0x9ec4bc),
      attenuationDistance: 0.95,
      clearcoat: 1.0,
      clearcoatRoughness: 0.01,
      specularIntensity: 1.5,
      envMapIntensity: 1.95,
      side: THREE.FrontSide,
    });

    // A4. Conchoidal Borosilicate Cut-Edge Material (Authentic Schott borosilicate frosted silver-sea-quartz fracture edge!)
    const conchoidalCutEdgeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x526b68),
      metalness: 0.08,
      roughness: 0.15,
      normalMap: metalMaps.fractureNormal,
      normalScale: new THREE.Vector2(0.34, 0.34),
      ior: 1.54,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      specularIntensity: 1.75,
      specularColor: new THREE.Color(0xffffff),
      envMapIntensity: 2.5,
      side: THREE.FrontSide,
    });

    // B1. CNC Radial Lathe-Turned Grade-5 Brushed Titanium
    const brushedTitaniumMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xc8cfd9),
      metalness: 0.96,
      roughness: 0.21,
      normalMap: metalMaps.radialNormal,
      normalScale: new THREE.Vector2(0.28, 0.28),
      anisotropy: isMobileGpu ? 0.0 : 0.86,
      anisotropyMap: isMobileGpu ? null : metalMaps.anisotropyMap,
      clearcoat: 0.15,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.55,
    });

    // B1b. Precision Turned Cylindrical Stainless-Titanium Pillar Material (crisp cylindrical dark/light chrome gradient!)
    const pillarTitaniumMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x9ea8b8),
      metalness: 0.95,
      roughness: 0.22,
      clearcoat: 0.25,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.18,
    });
    // B2. 45-Degree Mirror-Polished Diamond-Cut CNC Chamfer Rim
    const diamondChamferMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xf0f4fa),
      metalness: 1.0,
      roughness: 0.035,
      envMapIntensity: 2.1,
    });

    // B3. Satin PVD Anthracite Horological Collar & Hardware
    const pvdAnthraciteMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x1d232f),
      metalness: 0.89,
      roughness: 0.27,
      clearcoat: 0.18,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.45,
    });

    // B4. Matte Black Viton Elastomer Shock/Sealing O-Ring Gasket
    const vitonGasketMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x111318),
      metalness: 0.04,
      roughness: 0.84,
    });

    // C1. High-Definition 1024px Micro-Crystalline Volcanic Obsidian Sand Volume (EON Powder Backscatter)
    const obsidianSandVolumeMat = new THREE.MeshPhysicalMaterial({
      map: sandMaps.albedo,
      normalMap: sandMaps.normal,
      normalScale: new THREE.Vector2(0.88, 0.88),
      roughnessMap: sandMaps.roughness,
      roughness: 0.92,
      diffuseRoughness: 0.95,
      metalness: 0.0,
      specularIntensity: 0.42,
      envMapIntensity: 0.5,
    });

    // =========================================================================
    // 2. ARCHITECTURAL DAYLIGHT BACKDROP, STUDIO CONTACT SHADOW & OPTICAL CAUSTICS
    // =========================================================================
    const studioBackdropMat = new THREE.ShaderMaterial({
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(activeThemeIsLight ? 0xf7f8fb : 0x060a16) },
        uMid: { value: new THREE.Color(activeThemeIsLight ? 0xeef2f7 : 0x040711) },
        uBot: { value: new THREE.Color(activeThemeIsLight ? 0xe2e8f0 : 0x02040a) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.9999, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uBot;
        varying vec2 vUv;
        void main() {
          // Architectural gallery sweep: soft studio horizon inflecting near y = 0.28
          vec3 col = vUv.y > 0.34
            ? mix(uMid, uTop, smoothstep(0.34, 1.0, vUv.y))
            : mix(uBot, uMid, smoothstep(0.0, 0.34, vUv.y));
          // Warm north-left window sunlight wash across studio wall
          float sunWash = 1.0 - smoothstep(0.0, 0.92, length(vUv - vec2(0.28, 0.76)));
          col += vec3(0.028, 0.027, 0.024) * sunWash;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const studioBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), studioBackdropMat);
    studioBackdrop.frustumCulled = false;
    studioBackdrop.renderOrder = -100;
    scene.add(studioBackdrop);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const parallaxGroup = new THREE.Group();
    worldGroup.add(parallaxGroup);

    const hourglassRoot = new THREE.Group();
    parallaxGroup.add(hourglassRoot);

    // Grounded Tabletop Soft Contact Shadow + Refracted Optical Borosilicate Caustics Plane
    const causticShadowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uIntact: { value: 1.0 },
        uIsLight: { value: activeThemeIsLight ? 1.0 : 0.0 },
        uTime: { value: 0.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uIntact;
        uniform float uIsLight;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          // Zero-seam radial quad edge feather so plane boundaries are 100.0% invisible!
          float edgeFade = pow(1.0 - smoothstep(0.38, 0.92, length(vUv)), 1.8);
          if (edgeFade <= 0.0005) discard;

          // Tight contact ambient occlusion directly beneath the r=0.89 lower titanium plinth + directional cast penumbra
          float contactR = length(vUv * 1.18);
          float contactUmbra = smoothstep(0.62, 0.34, contactR) * 0.26;
          vec2 castP = (vUv - vec2(0.14, -0.05)) * vec2(0.86, 1.15);
          float penumbra = exp(-dot(castP, castP) * 3.8) * 0.18;
          float shadowAlpha = (contactUmbra + penumbra) * mix(0.45, 1.0, uIsLight) * edgeFade;

          // Subtle organic warm sunlight caustic lens focus projected through the lower borosilicate bulb
          vec2 causticP = (vUv - vec2(0.22, -0.06)) * vec2(1.25, 1.65);
          float cr = length(causticP);
          float cAng = atan(causticP.y, causticP.x);
          float focalLobe = exp(-pow((cr - 0.34) / 0.11, 2.0)) * smoothstep(-0.4, 0.7, cos(cAng - 0.12));
          float shimmer = 0.94 + 0.06 * sin(uTime * 1.4);
          float causticAmt = focalLobe * 0.32 * shimmer * edgeFade * uIntact;

          vec3 shadowCol = vec3(0.05, 0.08, 0.13);
          vec3 causticCol = vec3(1.0, 0.99, 0.96);

          float totalA = clamp((shadowAlpha + causticAmt * 0.38) * uIntact, 0.0, 0.55);
          vec3 finalCol = mix(shadowCol, causticCol, clamp(causticAmt / max(0.001, shadowAlpha + causticAmt), 0.0, 1.0));
          gl_FragColor = vec4(finalCol, totalA);
        }
      `,
    });
    const causticShadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), causticShadowMat);
    causticShadowPlane.rotation.x = -Math.PI / 2;
    causticShadowPlane.position.set(0, -GLASS_HALF_H - 0.165, 0);
    // Attached to parallaxGroup (doesn't tumble wildly with hourglassRoot when shattering)
    parallaxGroup.add(causticShadowPlane);

    const disposableGeos: THREE.BufferGeometry[] = [causticShadowPlane.geometry];

    // =========================================================================
    // 3. BUILD SEAMLESS HERO GLASS, INNER CAPILLARY BORE & 96 SHATTER PRISM SHARDS
    // =========================================================================
    const heroGlassGeos = buildSeamlessHeroGlassGeometries(isMobileGpu);
    disposableGeos.push(heroGlassGeos.heroOuterGeo, heroGlassGeos.heroInnerBoreGeo);

    const heroOuterGlassMesh = new THREE.Mesh(heroGlassGeos.heroOuterGeo, heroOuterGlassMat);
    heroOuterGlassMesh.renderOrder = 4;

    const heroInnerBoreMesh = new THREE.Mesh(heroGlassGeos.heroInnerBoreGeo, innerCapillaryBoreMat);
    heroInnerBoreMesh.renderOrder = 3;

    hourglassRoot.add(heroInnerBoreMesh, heroOuterGlassMesh);

    const crystalBuild = buildFracturedHourglassCrystal(
      shardFaceGlassMat,
      conchoidalCutEdgeMat,
      isMobileGpu,
      rng
    );
    crystalBuild.shardGroup.visible = false;
    hourglassRoot.add(crystalBuild.shardGroup);
    disposableGeos.push(...crystalBuild.geometries);

    // =========================================================================
    // 4. DYNAMIC VOLUME-CONSERVING HIGH-DEF SAND CONES + SILKY CAPILLARY CORE THREAD
    // =========================================================================
    const latheSegs = isMobileGpu ? 36 : 64;
    let currentFillProgress = 0.42;
    let lastBuiltFill = currentFillProgress;

    const initialSand = buildDynamicSandGeometries(currentFillProgress, latheSegs);
    let liveSandState = initialSand.state;

    const upperSandMesh = new THREE.Mesh(initialSand.upperGeo, obsidianSandVolumeMat);
    const lowerSandMesh = new THREE.Mesh(initialSand.lowerGeo, obsidianSandVolumeMat);
    upperSandMesh.castShadow = true;
    upperSandMesh.receiveShadow = true;
    lowerSandMesh.castShadow = true;
    lowerSandMesh.receiveShadow = true;
    hourglassRoot.add(upperSandMesh, lowerSandMesh);

    // Continuous ultra-fine silky falling sand core filament down the exact center of the Venturi bore!
    // CRITICAL: transparent=false (with procedural granular alpha-cutout discard) so Three.js renders it INTO
    // transmissionRenderTarget — allowing the clear borosilicate glass bulb to optically refract & magnify the falling stream!
    const streamFilamentGeo = new THREE.CylinderGeometry(0.0065, 0.0125, 1.0, 16, 1, true);
    disposableGeos.push(streamFilamentGeo);
    const streamFilamentMat = new THREE.ShaderMaterial({
      transparent: false,
      depthWrite: true,
      uniforms: {
        uTime: { value: 0 },
        uVisibility: { value: 1.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uVisibility;
        varying vec2 vUv;
        float hash12(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }
        void main() {
          // vUv.y = 1 at orifice top, 0 at lower cone apex
          float edgeProfile = sin(vUv.x * 3.14159265);
          // High-speed falling granular density dither so stream edge breaks naturally into micro-grains
          vec2 grainCell = vec2(floor(vUv.x * 28.0), floor(vUv.y * 190.0 + uTime * 165.0));
          float grainRand = hash12(grainCell);
          float density = mix(0.62, 0.98, pow(vUv.y, 0.65)) * pow(edgeProfile, 0.45) * uVisibility;
          if (density < grainRand * 0.72 + 0.12) discard;

          vec3 obsidian = mix(vec3(0.05, 0.062, 0.086), vec3(0.14, 0.165, 0.21), grainRand);
          gl_FragColor = vec4(obsidian, 1.0);
        }
      `,
    });
    const streamFilamentMesh = new THREE.Mesh(streamFilamentGeo, streamFilamentMat);
    hourglassRoot.add(streamFilamentMesh);

    // =========================================================================
    // 5. WATCHMAKING-GRADE CNC TITANIUM PLINTHS, 45° DIAMOND CHAMFERS & 3 FLANKING PILLARS
    // =========================================================================
    const buildHorologicalPlinth = (isTop: boolean) => {
      const sign = isTop ? 1 : -1;
      const plinthGroup = new THREE.Group();
      // Glass ends at |y| = 1.66; plinth seats around |y| in [1.62, 1.755]
      plinthGroup.position.set(0, sign * GLASS_HALF_H, 0);

      const segs = isMobileGpu ? 48 : 96;

      // Stepped CNC Turned Brushed Titanium Plinth Body (LatheGeometry in local y where +sign is outward end)
      const bodyPts = [
        new THREE.Vector2(0.0, sign * 0.098),
        new THREE.Vector2(0.874, sign * 0.098),
        new THREE.Vector2(0.892, sign * 0.08),
        new THREE.Vector2(0.892, sign * 0.018),
        new THREE.Vector2(0.874, 0.0),
        new THREE.Vector2(0.735, 0.0),
        new THREE.Vector2(0.735, -sign * 0.032),
        new THREE.Vector2(0.682, -sign * 0.032),
        new THREE.Vector2(0.682, sign * 0.025),
        new THREE.Vector2(0.0, sign * 0.025),
      ];
      if (!isTop) bodyPts.reverse();
      const bodyGeo = new THREE.LatheGeometry(bodyPts, segs);
      disposableGeos.push(bodyGeo);

      const bodyMesh = new THREE.Mesh(bodyGeo, brushedTitaniumMat);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      plinthGroup.add(bodyMesh);

      // 2 Razor-Sharp 45-Degree Mirror-Polished Diamond-Cut Outer Chamfer Rims
      const makeChamferRing = (yA: number, rA: number, yB: number, rB: number) => {
        const pts = isTop
          ? [new THREE.Vector2(rA, yA), new THREE.Vector2(rB, yB)]
          : [new THREE.Vector2(rB, yB), new THREE.Vector2(rA, yA)];
        const g = new THREE.LatheGeometry(pts, segs);
        disposableGeos.push(g);
        const m = new THREE.Mesh(g, diamondChamferMat);
        plinthGroup.add(m);
      };
      makeChamferRing(sign * 0.0985, 0.872, sign * 0.079, 0.893);
      makeChamferRing(sign * 0.019, 0.893, -sign * 0.0005, 0.872);

      // Stepped PVD Anthracite Inner Seating Bezel Collar
      const bezelGeo = new THREE.CylinderGeometry(0.742, 0.742, 0.042, segs, 1, true);
      disposableGeos.push(bezelGeo);
      const bezelMesh = new THREE.Mesh(bezelGeo, pvdAnthraciteMat);
      bezelMesh.position.y = -sign * 0.018;
      plinthGroup.add(bezelMesh);

      // Matte Black Viton Elastomer O-Ring Seal Gripping the Borosilicate Neck!
      const gasketGeo = new THREE.TorusGeometry(0.682, 0.015, 14, segs);
      gasketGeo.rotateX(Math.PI / 2);
      disposableGeos.push(gasketGeo);
      const gasketMesh = new THREE.Mesh(gasketGeo, vitonGasketMat);
      gasketMesh.position.y = -sign * 0.032;
      plinthGroup.add(gasketMesh);

      // 6 Recessed Precision Hex-Socket Watchmaker Cap Screws (3 aligned with pillars at 30/150/270 deg + 3 intermediates)
      const screwOuterGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.016, 18);
      const hexSocketGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.02, 6);
      disposableGeos.push(screwOuterGeo, hexSocketGeo);

      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2 + Math.PI / 6;
        const rScrew = 0.815;
        const sx = Math.cos(ang) * rScrew;
        const sz = Math.sin(ang) * rScrew;

        const head = new THREE.Mesh(screwOuterGeo, diamondChamferMat);
        head.position.set(sx, sign * 0.095, sz);
        plinthGroup.add(head);

        const hex = new THREE.Mesh(hexSocketGeo, vitonGasketMat);
        hex.position.set(sx, sign * 0.097, sz);
        plinthGroup.add(hex);
      }

      hourglassRoot.add(plinthGroup);
      return plinthGroup;
    };

    const topCap = buildHorologicalPlinth(true);
    const bottomCap = buildHorologicalPlinth(false);

    // 3 Sculptural Lathe-Turned Tension Pillars placed at 30 deg, 150 deg, and 270 deg (rear-center!)
    // - Dead-center front view of Venturi capillary sand stream is 100% UNOBSTRUCTED!
    // - Rear-center pillar sits directly behind the clear glass bulbs, getting visibly refracted like an optical lens!
    const tieRods: Array<{
      group: THREE.Group;
      basePos: THREE.Vector3;
      scatterVec: THREE.Vector3;
      rotAxis: THREE.Vector3;
    }> = [];

    const pillarSegs = isMobileGpu ? 18 : 32;
    const pillarHalfLen = GLASS_HALF_H + 0.005;
    const shaftPts = [
      new THREE.Vector2(0.021, -pillarHalfLen),
      new THREE.Vector2(0.021, -0.14),
      new THREE.Vector2(0.017, -0.09),
      new THREE.Vector2(0.017, 0.09),
      new THREE.Vector2(0.021, 0.14),
      new THREE.Vector2(0.021, pillarHalfLen),
    ];
    const pillarShaftGeo = new THREE.LatheGeometry(shaftPts, pillarSegs);

    // Precision top/bottom stepped shoulder bushings & central PVD datum collar
    const bushingGeo = new THREE.CylinderGeometry(0.036, 0.03, 0.095, pillarSegs);
    const bushingChamferGeo = new THREE.TorusGeometry(0.034, 0.0045, 10, pillarSegs);
    bushingChamferGeo.rotateX(Math.PI / 2);
    const centerDatumGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.15, pillarSegs);
    const centerRingGeo = new THREE.TorusGeometry(0.0285, 0.004, 10, pillarSegs);
    centerRingGeo.rotateX(Math.PI / 2);
    disposableGeos.push(
      pillarShaftGeo,
      bushingGeo,
      bushingChamferGeo,
      centerDatumGeo,
      centerRingGeo
    );

    const pillarAngles = [Math.PI / 6, (5 * Math.PI) / 6, (3 * Math.PI) / 2];
    for (let i = 0; i < 3; i++) {
      const a = pillarAngles[i];
      const rRod = 0.815;
      const rodGroup = new THREE.Group();
      const basePos = new THREE.Vector3(Math.cos(a) * rRod, 0, Math.sin(a) * rRod);
      rodGroup.position.copy(basePos);

      const shaftMesh = new THREE.Mesh(pillarShaftGeo, pillarTitaniumMat);
      shaftMesh.castShadow = true;
      rodGroup.add(shaftMesh);

      // Top & bottom stepped shoulder ferrules
      const topBush = new THREE.Mesh(bushingGeo, pvdAnthraciteMat);
      topBush.position.y = GLASS_HALF_H - 0.048;
      const botBush = new THREE.Mesh(bushingGeo, pvdAnthraciteMat);
      botBush.rotation.x = Math.PI;
      botBush.position.y = -(GLASS_HALF_H - 0.048);
      rodGroup.add(topBush, botBush);

      const topChamf = new THREE.Mesh(bushingChamferGeo, diamondChamferMat);
      topChamf.position.y = GLASS_HALF_H - 0.095;
      const botChamf = new THREE.Mesh(bushingChamferGeo, diamondChamferMat);
      botChamf.position.y = -(GLASS_HALF_H - 0.095);
      rodGroup.add(topChamf, botChamf);

      // Central horological PVD datum ferrule with twin polished silver rings
      const datum = new THREE.Mesh(centerDatumGeo, pvdAnthraciteMat);
      const cRingTop = new THREE.Mesh(centerRingGeo, diamondChamferMat);
      cRingTop.position.y = 0.075;
      const cRingBot = new THREE.Mesh(centerRingGeo, diamondChamferMat);
      cRingBot.position.y = -0.075;
      rodGroup.add(datum, cRingTop, cRingBot);

      hourglassRoot.add(rodGroup);
      tieRods.push({
        group: rodGroup,
        basePos,
        scatterVec: new THREE.Vector3(Math.cos(a) * 3.85, (i - 1) * 1.35, Math.sin(a) * 3.25),
        rotAxis: new THREE.Vector3(Math.sin(a), 0.38, -Math.cos(a)).normalize(),
      });
    }

    // =========================================================================
    // 6. 18,000 GPU LIT MICRO-CRYSTALLINE VOLCANIC SAND GRAINS (1.2px - 3.0px!)
    // =========================================================================
    // Replaces oversized 12px balls with true sub-millimeter flowing & wind-swept obsidian silica sand!
    const funnelCount = isMobileGpu ? 800 : 1800;
    const streamCount = isMobileGpu ? 1200 : 2800;
    const avalancheCount = isMobileGpu ? 1200 : 2600;
    const bodyCount = isMobileGpu ? 3800 : 10800;
    const totalMicroGrains = funnelCount + streamCount + avalancheCount + bodyCount;

    type GrainRegime = 0 | 1 | 2 | 3; // 0=funnel, 1=stream, 2=avalanche, 3=body
    const gRegime = new Uint8Array(totalMicroGrains);
    const gTOffset = new Float32Array(totalMicroGrains);
    const gSpeed = new Float32Array(totalMicroGrains);
    const gAngle = new Float32Array(totalMicroGrains);
    const gRadJit = new Float32Array(totalMicroGrains);
    const gBodyUpper = new Uint8Array(totalMicroGrains);
    const gBodyRelY = new Float32Array(totalMicroGrains);
    const gBodyRelR = new Float32Array(totalMicroGrains);
    const gScatterX = new Float32Array(totalMicroGrains);
    const gScatterY = new Float32Array(totalMicroGrains);
    const gScatterZ = new Float32Array(totalMicroGrains);
    const gGravX = new Float32Array(totalMicroGrains);
    const gGravY = new Float32Array(totalMicroGrains);
    const gGravZ = new Float32Array(totalMicroGrains);
    const gPhase = new Float32Array(totalMicroGrains);

    const microPositions = new Float32Array(totalMicroGrains * 3);
    const microSizes = new Float32Array(totalMicroGrains);
    const microSeeds = new Float32Array(totalMicroGrains);

    for (let i = 0; i < totalMicroGrains; i++) {
      let reg: GrainRegime = 3;
      if (i < funnelCount) reg = 0;
      else if (i < funnelCount + streamCount) reg = 1;
      else if (i < funnelCount + streamCount + avalancheCount) reg = 2;
      gRegime[i] = reg;

      gTOffset[i] = rng();
      gSpeed[i] =
        reg === 1
          ? 0.82 + rng() * 0.28
          : reg === 2
          ? 0.44 + rng() * 0.34
          : 0.24 + rng() * 0.22;

      const angle = rng() * Math.PI * 2;
      gAngle[i] = angle;
      gRadJit[i] = (rng() - 0.5) * 2.0;

      const inUpper = rng() > 0.48 ? 1 : 0;
      gBodyUpper[i] = inUpper;
      const relY = rng();
      const relR = Math.sqrt(rng());
      gBodyRelY[i] = relY;
      gBodyRelR[i] = relR;

      // Coherent aerodynamic ribbon velocity field (spatially correlated by angle & height so shattered sand forms sweeping silk plumes!)
      const ribbonSwirl = Math.sin(angle * 3.0 + (inUpper ? 0.7 : -0.8)) * 0.42;
      const burstAngle = angle + ribbonSwirl + (rng() - 0.5) * 0.28;
      const fineDrag = 0.55 + Math.pow(rng(), 1.35) * 1.15; // Fine dust trails heavier grains!
      const mobSandScale = isMobileGpu ? 0.68 : 1.0;
      const spread = (1.75 + relR * 2.4 + Math.sin(angle * 2.0) * 0.55) * fineDrag * 1.42 * mobSandScale;

      gScatterX[i] = Math.cos(burstAngle) * spread * 1.28;
      gScatterY[i] =
        ((inUpper ? 0.65 : -0.62) + (relY - 0.5) * 1.85 + Math.cos(angle * 3.0) * 0.45) *
        fineDrag *
        (isMobileGpu ? 0.8 : 1.0);
      gScatterZ[i] = Math.sin(burstAngle) * spread * 1.05;

      gGravX[i] = -Math.sin(burstAngle) * 0.85 + (rng() - 0.5) * 0.35;
      gGravY[i] = -1.05 - rng() * 1.25;
      gGravZ[i] = Math.cos(burstAngle) * 0.85 + (rng() - 0.5) * 0.35;

      gPhase[i] = rng() * Math.PI * 2;
      // Ultra-fine 150-mesh micronized volcanic silica grain size (0.0082 - 0.0185 world units -> velvety fine sand!)
      microSizes[i] = 0.0082 + Math.pow(rng(), 1.75) * 0.0105;
      microSeeds[i] = rng();
    }

    const microSandGeo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(microPositions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    microSandGeo.setAttribute('position', posAttr);
    microSandGeo.setAttribute('aSize', new THREE.BufferAttribute(microSizes, 1));
    microSandGeo.setAttribute('aSeed', new THREE.BufferAttribute(microSeeds, 1));
    disposableGeos.push(microSandGeo);

    // CRITICAL: transparent=false (cutout discard) so all 18,000 lit micro-grains render INTO Three.js's
    // transmissionRenderTarget — visible & optically refracted right through the intact borosilicate glass walls!
    const microSandMat = new THREE.ShaderMaterial({
      transparent: false,
      depthWrite: true,
      uniforms: {
        uScale: { value: (initH * dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(33 * 0.5))) },
        uLightDir: { value: new THREE.Vector3(-0.55, 0.72, 0.42).normalize() },
      },
      vertexShader: `
        attribute float aSize;
        attribute float aSeed;
        uniform float uScale;
        varying float vSeed;
        void main() {
          vSeed = aSeed;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          float ptSize = aSize * uScale / max(0.25, -mvPosition.z);
          gl_PointSize = clamp(ptSize, 0.0, 9.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 uLightDir;
        varying float vSeed;
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float ang = vSeed * 6.2831853;
          float ca = cos(ang), sa = sin(ang);
          vec2 rp = vec2(ca * p.x - sa * p.y, sa * p.x + ca * p.y);
          float polyDist = max(length(rp), (abs(rp.x) * 0.866 + abs(rp.y) * 0.5) * 0.96);
          if (polyDist > 0.95) discard;

          float nz = sqrt(max(0.05, 1.0 - dot(p, p)));
          vec3 grainN = normalize(vec3(p.x, -p.y, nz));

          float diff = max(0.0, dot(grainN, uLightDir));
          vec3 halfV = normalize(uLightDir + vec3(0.0, 0.0, 1.0));
          float facetGlint = step(0.86, vSeed) * pow(max(0.0, dot(grainN, halfV)), 26.0) * 0.34;

          vec3 baseObsidian = mix(vec3(0.055, 0.068, 0.092), vec3(0.165, 0.195, 0.245), fract(vSeed * 7.13));
          vec3 litCol = baseObsidian * (0.48 + 0.78 * diff) + vec3(facetGlint);
          gl_FragColor = vec4(litCol, 1.0);
        }
      `,
    });

    const microSandPoints = new THREE.Points(microSandGeo, microSandMat);
    microSandPoints.frustumCulled = false;
    hourglassRoot.add(microSandPoints);

    // =========================================================================
    // 7. 115 RAZOR-SHARP OPTICAL CRYSTAL MICRO-SPLINTERS ON SHATTER
    // =========================================================================
    const splinterCount = isMobileGpu ? 50 : 115;
    const splinterGeo = new THREE.OctahedronGeometry(0.032, 0);
    splinterGeo.scale(2.1, 0.42, 0.22);
    disposableGeos.push(splinterGeo);

    const splinterMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x223e3a),
      metalness: 0.05,
      roughness: 0.05,
      ior: 1.53,
      clearcoat: 1.0,
      specularIntensity: 1.8,
      envMapIntensity: 2.2,
    });
    const splintersMesh = new THREE.InstancedMesh(splinterGeo, splinterMat, splinterCount);
    splintersMesh.visible = false;
    hourglassRoot.add(splintersMesh);

    const splinterData = Array.from({ length: splinterCount }, () => {
      const y0 = (rng() - 0.5) * GLASS_HALF_H * 1.85;
      const th = rng() * Math.PI * 2;
      const r0 = hourglassOuterRadius(y0);
      const dist = 2.9 + rng() * 4.6;
      return {
        base: new THREE.Vector3(Math.cos(th) * r0, y0, Math.sin(th) * r0),
        scatter: new THREE.Vector3(
          Math.cos(th) * dist * 1.35,
          y0 * 1.28 - 0.45 + (rng() - 0.5) * 2.1,
          Math.sin(th) * dist * 1.08
        ),
        rot: new THREE.Vector3((rng() - 0.5) * 10, (rng() - 0.5) * 10, (rng() - 0.5) * 10),
        scale: 0.42 + rng() * 1.15,
      };
    });

    // =========================================================================
    // 8. LIVE PHYSICS, OPTICAL WETTING & SCROLL SHATTER / REASSEMBLY LOOP
    // =========================================================================
    const prefersReduced =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.getAttribute('data-reduced-motion') === 'true';

    let targetMouseX = 0;
    let targetMouseY = 0;
    let curMouseX = 0;
    let curMouseY = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (isMobileGpu) return;
      targetMouseX = clamp((e.clientX / Math.max(1, window.innerWidth)) * 2 - 1, -1, 1);
      targetMouseY = clamp((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1, -1, 1);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const pickTrajectory = (w: number, overview: boolean, auth: boolean) => {
      if (w <= 820) {
        if (auth) {
          return {
            sx: MOBILE_AUTH_STOPS_X,
            sy: MOBILE_AUTH_STOPS_Y,
            ss: MOBILE_AUTH_STOPS_S,
            lateralMult: 1.0,
          };
        }
        if (overview) {
          return {
            sx: MOBILE_OVERVIEW_STOPS_X,
            sy: MOBILE_OVERVIEW_STOPS_Y,
            ss: MOBILE_OVERVIEW_STOPS_S,
            lateralMult: clamp(w / 410, 0.78, 1.08),
          };
        }
        return {
          sx: MOBILE_WORKSPACE_STOPS_X,
          sy: MOBILE_WORKSPACE_STOPS_Y,
          ss: MOBILE_WORKSPACE_STOPS_S,
          lateralMult: clamp(w / 410, 0.78, 1.08),
        };
      }
      return {
        sx: overview ? OVERVIEW_STOPS_X : WORKSPACE_STOPS_X,
        sy: overview ? OVERVIEW_STOPS_Y : WORKSPACE_STOPS_Y,
        ss: overview ? OVERVIEW_STOPS_S : WORKSPACE_STOPS_S,
        lateralMult: clamp(w / 1320, 0.62, 1.02),
      };
    };

    let curP = 0;
    let prevP = 0;
    let scrollVelocity = 0;
    const initTraj = pickTrajectory(initW, isOverviewRef.current, isAuthRef.current);
    let curX = initTraj.sx[0].v * initTraj.lateralMult;
    let curY = initTraj.sy[0].v;
    let curS = initTraj.ss[0].v;
    let clockTime = 0;
    let orbitSpin = 0;

    const ENTRY_DUR = 1.55;
    const ENTRY_START_Y = -3.4;
    let entryElapsed = prefersReduced ? ENTRY_DUR : 0;

    const dummy = new THREE.Object3D();
    const tmpQuat = new THREE.Quaternion();

    let lastTime = performance.now();
    let rafId = 0;

    const onResize = () => {
      const { w, h } = getSize();
      const nextDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(w, h);
      microSandMat.uniforms.uScale.value =
        (h * nextDpr) / (2 * Math.tan(THREE.MathUtils.degToRad(33 * 0.5)));
    };
    window.addEventListener('resize', onResize);

    const animate = (nowMs: number) => {
      rafId = window.requestAnimationFrame(animate);
      if (document.hidden) {
        lastTime = nowMs;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastTime) / 1000));
      lastTime = nowMs;

      const reduced =
        document.documentElement.getAttribute('data-reduced-motion') === 'true' || prefersReduced;
      const isLight = document.documentElement.getAttribute('data-theme') !== 'dark';

      if (isLight !== activeThemeIsLight) {
        activeThemeIsLight = isLight;
        scene.environment = isLight ? daylightEnv : nightEnv;
        scene.background = new THREE.Color(isLight ? 0xf3f5f8 : 0x040711);
        studioBackdropMat.uniforms.uTop.value.setHex(isLight ? 0xf7f8fb : 0x060a16);
        studioBackdropMat.uniforms.uMid.value.setHex(isLight ? 0xeef2f7 : 0x040711);
        studioBackdropMat.uniforms.uBot.value.setHex(isLight ? 0xe2e8f0 : 0x02040a);
        innerCapillaryBoreMat.uniforms.uIsLight.value = isLight ? 1.0 : 0.0;
        causticShadowMat.uniforms.uIsLight.value = isLight ? 1.0 : 0.0;
      }

      const docEl = document.documentElement;
      const maxScroll = Math.max(1, docEl.scrollHeight - window.innerHeight);
      const rawP = window.scrollY <= 1 ? 0 : clamp(window.scrollY / maxScroll, 0, 1);

      curP += (rawP - curP) * (reduced ? 1 : Math.min(1, dt * 6.0));
      if (rawP === 0 && curP < 0.0005) {
        curP = 0;
      }

      const instantVel = Math.abs(curP - prevP) / Math.max(0.001, dt);
      prevP = curP;
      scrollVelocity += (clamp(instantVel, 0, 2.5) - scrollVelocity) * Math.min(1, dt * 5.0);

      if (!reduced) {
        clockTime += dt;
        orbitSpin += dt * scrollVelocity * 0.36;

        if (curP < 0.04) {
          currentFillProgress = 0.34 + ((clockTime * 0.011) % 0.5);
        }
      }

      if (Math.abs(currentFillProgress - lastBuiltFill) > 0.0022) {
        lastBuiltFill = currentFillProgress;
        const nextSand = buildDynamicSandGeometries(currentFillProgress, latheSegs);
        liveSandState = nextSand.state;
        upperSandMesh.geometry.dispose();
        lowerSandMesh.geometry.dispose();
        upperSandMesh.geometry = nextSand.upperGeo;
        lowerSandMesh.geometry = nextSand.lowerGeo;
      }

      // Sync live sand-glass wetting heights
      glassOpticalUniforms.uUpperSandY.value = liveSandState.upperWallY;
      glassOpticalUniforms.uLowerSandWallY.value = liveSandState.lowerWallY;
      causticShadowMat.uniforms.uTime.value = clockTime;

      curMouseX += (targetMouseX - curMouseX) * Math.min(1, dt * 4.5);
      curMouseY += (targetMouseY - curMouseY) * Math.min(1, dt * 4.5);

      const traj = pickTrajectory(
        window.innerWidth || 1440,
        isOverviewRef.current,
        isAuthRef.current
      );
      const targetX = sample(traj.sx, curP) * traj.lateralMult;
      const targetY = sample(traj.sy, curP);
      const targetS = sample(traj.ss, curP);

      const dampK = reduced ? 1 : Math.min(1, dt * 4.0);
      curX += (targetX - curX) * dampK;
      curY += (targetY - curY) * dampK;
      curS += (targetS - curS) * dampK;

      let entryY = 0;
      if (entryElapsed < ENTRY_DUR) {
        entryElapsed = Math.min(ENTRY_DUR, entryElapsed + dt);
        const t = entryElapsed / ENTRY_DUR;
        const eased = 1 - Math.pow(1 - t, 3);
        entryY = ENTRY_START_Y * (1 - eased);
      }

      const levitateY = reduced ? 0 : Math.sin(clockTime * 0.95) * 0.036;
      worldGroup.position.set(curX, curY + entryY + levitateY, 0);
      worldGroup.scale.setScalar(curS);

      parallaxGroup.rotation.y = curMouseX * 0.14;
      parallaxGroup.rotation.x = curMouseY * 0.08;

      const shatter = curP;
      // Gentle +/-14 deg horological sway when intact so neither front pillar ever crosses the center Venturi sand stream,
      // while the 3rd rear pillar visibly sways & bends through the curved optical glass bulbs! Full 3D tumble on scroll!
      const intactSway = reduced ? 0.16 : Math.sin(clockTime * 0.48) * 0.24;
      hourglassRoot.rotation.z =
        (0.07 + Math.sin(curP * Math.PI) * 0.25) * smoothstep(0, 0.24, curP) +
        (reduced ? 0 : Math.sin(clockTime * 0.55) * 0.012);
      hourglassRoot.rotation.x = 0.075 + Math.sin(curP * Math.PI) * 0.22;
      hourglassRoot.rotation.y = intactSway + orbitSpin + curP * Math.PI * 1.45;

      // Ground contact shadow + optical glass caustics fade smoothly as glass shatters
      const intactFactor = 1 - smoothstep(0.0, 0.16, shatter);
      causticShadowMat.uniforms.uIntact.value = intactFactor;
      causticShadowPlane.visible = intactFactor > 0.005;

      // =========================================================================
      // SEAMLESS HERO CRYSTAL <-> 96 PRISM SHARDS HANDOFF & GRANULAR PHYSICS
      // =========================================================================
      const isFractured = shatter > 0.0028;
      heroOuterGlassMesh.visible = !isFractured;
      heroInnerBoreMesh.visible = !isFractured;
      crystalBuild.shardGroup.visible = isFractured;

      if (isFractured) {
        const shards = crystalBuild.shards;
        for (let i = 0; i < shards.length; i++) {
          const sh = shards[i];
          const localS = clamp((shatter - sh.delay) / Math.max(0.001, 1 - sh.delay), 0, 1);

          if (localS <= 0.0001) {
            sh.mesh.position.copy(sh.basePos);
            sh.mesh.quaternion.identity();
          } else {
            const burst = 1 - Math.pow(1 - localS, 2.25);
            const curl = localS * localS;
            const hoverW = smoothstep(0.0, 0.15, localS);
            const bobX = reduced ? 0 : Math.sin(clockTime * 0.88 + sh.phase) * sh.floatAmp * hoverW;
            const bobY = reduced ? 0 : Math.cos(clockTime * 0.76 + sh.phase) * sh.floatAmp * hoverW;

            sh.mesh.position.set(
              sh.basePos.x + sh.scatterVec.x * burst + sh.curlVec.x * curl + bobX,
              sh.basePos.y + sh.scatterVec.y * burst + sh.curlVec.y * curl + bobY,
              sh.basePos.z + sh.scatterVec.z * burst + sh.curlVec.z * curl
            );

            const liveSpin = reduced ? 0 : clockTime * (sh.rotSpeed * 0.11) * hoverW;
            tmpQuat.setFromAxisAngle(sh.rotAxis, burst * sh.rotSpeed + liveSpin);
            sh.mesh.quaternion.copy(tmpQuat);
          }
        }
      }

      // Solid sand volumes & silky capillary core thread dissolve seamlessly into the 18,000 micro-grains on fracture!
      const moundRemain = 1 - smoothstep(0.003, 0.14, shatter);
      upperSandMesh.visible = moundRemain > 0.01;
      lowerSandMesh.visible = moundRemain > 0.01;
      if (moundRemain > 0.01) {
        upperSandMesh.scale.setScalar(moundRemain);
        lowerSandMesh.scale.setScalar(moundRemain);
      }

      const st = liveSandState;
      const orificeY = 0.038;
      const dropDistance = Math.max(0.14, orificeY - st.lowerApexY);

      streamFilamentMat.uniforms.uTime.value = clockTime;
      const streamVis = 1 - smoothstep(0.002, 0.05, shatter);
      streamFilamentMesh.visible = streamVis > 0.01;
      if (streamVis > 0.01) {
        streamFilamentMat.uniforms.uVisibility.value = streamVis;
        streamFilamentMesh.position.set(0, orificeY - dropDistance * 0.5, 0);
        streamFilamentMesh.scale.set(1, dropDistance, 1);
      }

      // CNC Titanium Plinths & Tension Pillars separate gracefully in zero-g slow motion
      const capS = 1 - Math.pow(1 - smoothstep(0.03, 0.98, shatter), 2.15);
      topCap.position.set(-0.65 * capS, GLASS_HALF_H + 2.35 * capS, -0.48 * capS);
      topCap.rotation.set(0.58 * capS, 0.36 * capS, -0.48 * capS);

      bottomCap.position.set(0.68 * capS, -GLASS_HALF_H - 2.35 * capS, 0.44 * capS);
      bottomCap.rotation.set(-0.54 * capS, -0.4 * capS, 0.56 * capS);

      for (const rod of tieRods) {
        rod.group.position.set(
          rod.basePos.x + rod.scatterVec.x * capS,
          rod.basePos.y + rod.scatterVec.y * capS,
          rod.basePos.z + rod.scatterVec.z * capS
        );
        tmpQuat.setFromAxisAngle(rod.rotAxis, capS * 1.62);
        rod.group.quaternion.copy(tmpQuat);
      }

      // 18,000 GPU Micro-Fine Sand Particles: 3-Regime Intact Physics + Aerodynamic Ribbon Shatter Plumes
      const sandBurst = 1 - Math.pow(1 - shatter, 2.08);
      const sandGravityArc = shatter * shatter;
      const bodyReveal = smoothstep(0.003, 0.045, shatter);

      for (let i = 0; i < totalMicroGrains; i++) {
        const reg = gRegime[i];

        // Hide interior chamber grains until fracture begins (saves overdraw & keeps intact glass 100% crisp!)
        if (reg === 3 && bodyReveal <= 0.001) {
          microPositions[i * 3] = 0;
          microPositions[i * 3 + 1] = 9999; // off-frustum
          microPositions[i * 3 + 2] = 0;
          continue;
        }

        let hx = 0;
        let hy = 0;
        let hz = 0;
        const ang = gAngle[i];

        if (reg === 0) {
          // Regime 0: Radial slide down upper 33-deg conical drainage crater into the central vortex
          const tau = (gTOffset[i] + clockTime * gSpeed[i]) % 1;
          const u = 1 - Math.pow(tau, 1.48);
          const r = Math.max(0.008, (st.upperWallR - 0.008) * u);
          hy = st.upperVortexY + (st.upperWallY - st.upperVortexY) * Math.pow(u, 0.82) + 0.0035;
          hx = Math.cos(ang) * r;
          hz = Math.sin(ang) * r;
        } else if (reg === 1) {
          // Regime 1: Gravitational free-fall stream through Venturi capillary + subtle impact bounce crown!
          const tau = (gTOffset[i] + clockTime * gSpeed[i]) % 1;
          if (tau < 0.91) {
            const ft = tau / 0.91;
            const kin = 0.14 * ft + 0.86 * ft * ft;
            hy = orificeY - dropDistance * kin;
            // Vena-contracta fluidic stream narrowing
            const streamR = 0.015 / Math.sqrt(1 + ft * 6.0);
            hx = Math.cos(ang) * streamR * Math.abs(gRadJit[i]);
            hz = Math.sin(ang) * streamR * Math.abs(gRadJit[i]);
          } else {
            // Micro-impact crown bounce right where stream drills into the lower 34-deg cone apex!
            const bt = (tau - 0.91) / 0.09;
            const bounceR = 0.008 + bt * 0.055 * (0.4 + 0.6 * Math.abs(gRadJit[i]));
            const bounceArc = 4 * bt * (1 - bt) * 0.026;
            hy = st.lowerApexY - bounceR * REPOSE_SLOPE + bounceArc;
            hx = Math.cos(ang) * bounceR;
            hz = Math.sin(ang) * bounceR;
          }
        } else if (reg === 2) {
          // Regime 2: Decelerating micro-avalanche streaks rolling down the exact 34-deg lower cone!
          const tau = (gTOffset[i] + clockTime * gSpeed[i]) % 1;
          const decel = 1 - Math.pow(1 - tau, 2.2);
          const r = 0.01 + (st.lowerWallR - 0.014) * decel;
          hy = st.lowerApexY - r * REPOSE_SLOPE + 0.0035;
          const streakAng = ang + gRadJit[i] * 0.055 * decel;
          hx = Math.cos(streakAng) * r;
          hz = Math.sin(streakAng) * r;
        } else {
          // Regime 3: Dense interior sand mass bursting into sweeping curl-turbulence ribbons on shatter!
          if (gBodyUpper[i]) {
            hy = 0.05 + gBodyRelY[i] * Math.max(0.06, st.upperWallY - 0.06);
          } else {
            hy = -1.58 + gBodyRelY[i] * Math.max(0.06, st.lowerApexY - -1.56);
          }
          const maxR = Math.max(0.02, hourglassInnerRadius(hy) - 0.015) * gBodyRelR[i];
          hx = Math.cos(ang) * maxR;
          hz = Math.sin(ang) * maxR;
        }

        const ph = gPhase[i];
        const swirlX = reduced ? 0 : Math.sin(clockTime * 1.05 + ph) * 0.052 * sandBurst;
        const swirlZ = reduced ? 0 : Math.cos(clockTime * 0.95 + ph) * 0.052 * sandBurst;

        microPositions[i * 3] = hx + gScatterX[i] * sandBurst + gGravX[i] * sandGravityArc + swirlX;
        microPositions[i * 3 + 1] = hy + gScatterY[i] * sandBurst + gGravY[i] * sandGravityArc;
        microPositions[i * 3 + 2] = hz + gScatterZ[i] * sandBurst + gGravZ[i] * sandGravityArc + swirlZ;
      }
      posAttr.needsUpdate = true;

      // Fine Optical Crystal Splinters
      if (shatter <= 0.0028) {
        splintersMesh.visible = false;
      } else {
        splintersMesh.visible = true;
        const spE = 1 - Math.pow(1 - shatter, 2.22);
        const spScale = smoothstep(0.0028, 0.042, shatter);
        for (let i = 0; i < splinterCount; i++) {
          const sd = splinterData[i];
          dummy.position.set(
            sd.base.x + sd.scatter.x * spE,
            sd.base.y + sd.scatter.y * spE,
            sd.base.z + sd.scatter.z * spE
          );
          dummy.rotation.set(
            sd.rot.x * spE + clockTime * 0.34 * spE,
            sd.rot.y * spE + clockTime * 0.28 * spE,
            sd.rot.z * spE
          );
          dummy.scale.setScalar(sd.scale * spScale);
          dummy.updateMatrix();
          splintersMesh.setMatrixAt(i, dummy.matrix);
        }
        splintersMesh.instanceMatrix.needsUpdate = true;
      }

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      daylightEnv.dispose();
      nightEnv.dispose();
      glassThicknessTex.dispose();
      metalMaps.radialNormal.dispose();
      metalMaps.anisotropyMap.dispose();
      metalMaps.fractureNormal.dispose();
      sandMaps.albedo.dispose();
      sandMaps.normal.dispose();
      sandMaps.roughness.dispose();
      upperSandMesh.geometry.dispose();
      lowerSandMesh.geometry.dispose();
      studioBackdrop.geometry.dispose();
      studioBackdropMat.dispose();
      causticShadowMat.dispose();
      innerCapillaryBoreMat.dispose();
      streamFilamentMat.dispose();
      microSandMat.dispose();
      heroOuterGlassMat.dispose();
      shardFaceGlassMat.dispose();
      conchoidalCutEdgeMat.dispose();
      brushedTitaniumMat.dispose();
      pillarTitaniumMat.dispose();
      diamondChamferMat.dispose();
      pvdAnthraciteMat.dispose();
      vitonGasketMat.dispose();
      obsidianSandVolumeMat.dispose();
      splinterMat.dispose();
      disposableGeos.forEach((g) => g.dispose());
      renderer.dispose();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="planet-canvas"
      aria-hidden="true"
      data-testid="neural-core-webgl-canvas"
    />
  );
};
