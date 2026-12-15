import React, { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

interface Stop {
  p: number;
  v: number;
}

// Dynamic full-viewport scroll trajectory (sweeps center-hero -> left -> right as it shatters, rewinds on scroll-up)
const OVERVIEW_STOPS_X: Stop[] = [
  { p: 0.0, v: 0.0 },
  { p: 0.34, v: -2.15 },
  { p: 0.72, v: 2.25 },
  { p: 1.0, v: 0.65 },
];
const OVERVIEW_STOPS_Y: Stop[] = [
  { p: 0.0, v: -1.35 },
  { p: 0.34, v: 0.22 },
  { p: 0.72, v: 0.12 },
  { p: 1.0, v: 0.05 },
];
const OVERVIEW_STOPS_S: Stop[] = [
  { p: 0.0, v: 1.24 },
  { p: 0.34, v: 1.02 },
  { p: 0.72, v: 0.98 },
  { p: 1.0, v: 1.05 },
];

const WORKSPACE_STOPS_X: Stop[] = [
  { p: 0.0, v: 2.85 },
  { p: 0.48, v: -2.45 },
  { p: 0.88, v: 2.35 },
  { p: 1.0, v: 1.85 },
];
const WORKSPACE_STOPS_Y: Stop[] = [
  { p: 0.0, v: 0.14 },
  { p: 0.48, v: -0.08 },
  { p: 0.88, v: 0.14 },
  { p: 1.0, v: 0.06 },
];
const WORKSPACE_STOPS_S: Stop[] = [
  { p: 0.0, v: 0.9 },
  { p: 0.48, v: 0.92 },
  { p: 0.88, v: 0.94 },
  { p: 1.0, v: 0.96 },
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

/**
 * Photographic Commercial Glass Studio HDR Rig:
 * Multi-pane architectural window softboxes (dark window mullions dividing ultra-bright HDR panels
 * are the #1 optical cue that makes curved blown glass look genuinely photographed), paired with
 * razor-thin rim strip lights, warm champagne-gold metal kickers, and a subtle studio floor gradient.
 */
function createPhotographicGlassStudioEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x02040a);

  const addPanel = (
    w: number,
    h: number,
    colorHex: number,
    intensity: number,
    pos: [number, number, number],
    lookAt: [number, number, number] = [0, 0, 0]
  ) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(mesh);
  };

  // 1. 3-Pane Architectural Studio Key Window (left-front) — wraps liquid specular window panes across the curved glass bulbs!
  addPanel(3.4, 13.5, 0xffffff, 6.2, [-10.5, 5.5, 8.5]);
  addPanel(3.4, 13.5, 0xf5f9ff, 5.8, [-6.6, 6.2, 10.6]);
  addPanel(3.2, 13.5, 0xeef6ff, 5.0, [-2.8, 6.6, 11.8]);

  // 2. Razor-Sharp Vertical Rim Strip Light (right contour highlight — defines glass silhouette!)
  addPanel(2.1, 18.0, 0xe2f7ff, 6.5, [11.5, 2.0, 4.5]);
  addPanel(1.4, 16.0, 0xffffff, 5.5, [9.5, 3.0, -7.5]);

  // 3. Signature Carbon-Mint Optical Refraction Kicker (left-rear rim)
  addPanel(3.6, 15.0, 0x5df0a8, 4.4, [-11.5, -1.5, -6.0]);

  // 4. Warm Champagne-Gold Horology Rim Kicker (illuminates titanium/gold caps & sand!)
  addPanel(6.5, 8.0, 0xffd79a, 3.6, [6.5, -8.5, 8.5]);

  // 5. Overhead Crown Highlight & Subtle Studio Floor Bounce
  addPanel(12.0, 6.0, 0xdcebff, 3.2, [0, 14.5, 2.0]);
  addPanel(22.0, 22.0, 0x101c36, 0.85, [0, -14.0, 0]);

  const rt = pmrem.fromScene(envScene, 0.022);
  pmrem.dispose();
  return rt.texture;
}

const GLASS_HALF_H = 1.56; // Total blown-glass body height = 3.12
const WALL_THICKNESS = 0.068;

/**
 * Exact C-infinity blown-crystal hourglass outer radius R(y) for y in [-GLASS_HALF_H, +GLASS_HALF_H]:
 * - Pinched narrow optical neck at y = 0 (r = 0.145)
 * - Full, sensual curved upper & lower chambers peaking around |y| ~ 0.92 (r ~ 1.08)
 * - Smoothly seating into the machined metal end-caps at |y| = 1.56 (r ~ 0.86)
 */
function hourglassOuterRadius(y: number): number {
  const au = clamp(Math.abs(y) / GLASS_HALF_H, 0, 1);
  const bell = Math.pow(Math.sin(Math.PI * Math.pow(au, 0.78) * 0.76), 1.32);
  return 0.145 + 0.88 * bell + 0.15 * au * au;
}

function hourglassInnerRadius(y: number): number {
  return Math.max(0.065, hourglassOuterRadius(y) - WALL_THICKNESS);
}

/**
 * Analytical smooth surface normal of the unbroken blown-glass hourglass at (y, theta).
 * Because every pre-fractured glass shard uses this exact analytical normal on its curved faces,
 * all 80+ shards merge into a 100.00% seamless, liquid-smooth blown-glass bulb when intact!
 */
function hourglassAnalyticalNormal(y: number, theta: number, outward = true): THREE.Vector3 {
  const eps = 0.004;
  const rPlus = hourglassOuterRadius(clamp(y + eps, -GLASS_HALF_H, GLASS_HALF_H));
  const rMinus = hourglassOuterRadius(clamp(y - eps, -GLASS_HALF_H, GLASS_HALF_H));
  const drDy = (rPlus - rMinus) / (2 * eps);

  const nx = Math.cos(theta);
  const ny = -drDy;
  const nz = Math.sin(theta);
  const n = new THREE.Vector3(nx, ny, nz).normalize();
  return outward ? n : n.negate();
}

function hourglassPoint(y: number, theta: number, inner = false): THREE.Vector3 {
  const r = inner ? hourglassInnerRadius(y) : hourglassOuterRadius(y);
  return new THREE.Vector3(r * Math.cos(theta), y, r * Math.sin(theta));
}

/**
 * Builds a single thick-walled, genuinely curved 3D glass shell shard from a 3-corner or 4-corner
 * fracture polygon in cylindrical `(y, theta)` space!
 * - Material Group 0 = Smooth curved outer & inner blown-crystal glass faces (analytical normals!)
 * - Material Group 1 = Sharp flat-shaded raw fracture cut walls around the shard perimeter!
 * - Centered at the shard's own 3D center of mass so it tumbles naturally in zero-gravity!
 */
function createCurvedGlassShardGeometry(
  cornersYT: Array<[number, number]>, // 3 or 4 corners [y, theta] in counter-clockwise (y, theta) order
  subdivs = 4
): { geometry: THREE.BufferGeometry; centroid: THREE.Vector3 } {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  const faceIndices: number[] = []; // Group 0: polished curved glass
  const edgeIndices: number[] = []; // Group 1: sharp fractured thickness walls

  const pushVert = (p: THREE.Vector3, n: THREE.Vector3, u: number, v: number): number => {
    const idx = positions.length / 3;
    positions.push(p.x, p.y, p.z);
    normals.push(n.x, n.y, n.z);
    uvs.push(u, v);
    return idx;
  };

  const S = subdivs;
  const isTri = cornersYT.length === 3;

  // 1. Sample smooth curved outer & inner vertices across the polygon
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

        const pOut = hourglassPoint(y, th, false);
        const nOut = hourglassAnalyticalNormal(y, th, true);
        const pIn = hourglassPoint(y, th, true);
        const nIn = hourglassAnalyticalNormal(y, th, false);

        const texU = (th / (Math.PI * 2)) % 1;
        const texV = (y + GLASS_HALF_H) / (2 * GLASS_HALF_H);

        oRow.push(pushVert(pOut, nOut, texU, texV));
        iRow.push(pushVert(pIn, nIn, texU, texV));
      }
      outerGrid.push(oRow);
      innerGrid.push(iRow);
    }

    for (let i = 0; i < S; i++) {
      for (let j = 0; j < S - i; j++) {
        const o00 = outerGrid[i][j];
        const o10 = outerGrid[i + 1][j];
        const o01 = outerGrid[i][j + 1];
        faceIndices.push(o00, o10, o01);

        const i00 = innerGrid[i][j];
        const i10 = innerGrid[i + 1][j];
        const i01 = innerGrid[i][j + 1];
        faceIndices.push(i00, i01, i10);

        if (j < S - i - 1) {
          const o11 = outerGrid[i + 1][j + 1];
          faceIndices.push(o10, o11, o01);

          const i11 = innerGrid[i + 1][j + 1];
          faceIndices.push(i10, i01, i11);
        }
      }
    }
  } else {
    // 4-corner bilinear patch [C00, C10, C11, C01]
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

        const pOut = hourglassPoint(y, th, false);
        const nOut = hourglassAnalyticalNormal(y, th, true);
        const pIn = hourglassPoint(y, th, true);
        const nIn = hourglassAnalyticalNormal(y, th, false);

        const texU = (th / (Math.PI * 2)) % 1;
        const texV = (y + GLASS_HALF_H) / (2 * GLASS_HALF_H);

        oRow.push(pushVert(pOut, nOut, texU, texV));
        iRow.push(pushVert(pIn, nIn, texU, texV));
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

  // Compute true 3D centroid of the curved glass shard before building flat-shaded fracture side walls
  const vertCountSoFar = positions.length / 3;
  const centroid = new THREE.Vector3();
  for (let k = 0; k < vertCountSoFar; k++) {
    centroid.x += positions[k * 3];
    centroid.y += positions[k * 3 + 1];
    centroid.z += positions[k * 3 + 2];
  }
  centroid.divideScalar(Math.max(1, vertCountSoFar));

  // 2. Build sharp flat-shaded 3D fracture thickness walls along every perimeter edge!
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

      // Compute outward flat fracture normal (pointing away from shard centroid)
      const e1 = bo.clone().sub(ao);
      const e2 = ai.clone().sub(ao);
      const wallN = new THREE.Vector3().crossVectors(e1, e2).normalize();
      const midWall = ao.clone().add(bi).multiplyScalar(0.5);
      if (wallN.dot(midWall.sub(centroid)) < 0) {
        wallN.negate();
      }

      const v0 = pushVert(ao, wallN, 0, 0);
      const v1 = pushVert(bo, wallN, 1, 0);
      const v2 = pushVert(bi, wallN, 1, 1);
      const v3 = pushVert(ai, wallN, 0, 1);

      // Ensure triangle winding matches wallN
      const triN = new THREE.Vector3().crossVectors(bo.clone().sub(ao), bi.clone().sub(ao));
      if (triN.dot(wallN) >= 0) {
        edgeIndices.push(v0, v1, v2, v0, v2, v3);
      } else {
        edgeIndices.push(v0, v2, v1, v0, v3, v2);
      }
    }
  }

  // Recenter all shard vertices around its own 3D centroid
  const totalVerts = positions.length / 3;
  for (let k = 0; k < totalVerts; k++) {
    positions[k * 3] -= centroid.x;
    positions[k * 3 + 1] -= centroid.y;
    positions[k * 3 + 2] -= centroid.z;
  }

  const allIndices = [...faceIndices, ...edgeIndices];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(allIndices);

  geo.addGroup(0, faceIndices.length, 0); // Group 0: Polished refracting crystal
  geo.addGroup(faceIndices.length, edgeIndices.length, 1); // Group 1: Raw frosted fracture edge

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

/**
 * Fractures the entire 3D blown-crystal hourglass bulb into ~84 watertight curved 3D glass shards
 * (smaller razor-sharp shards concentrated near the high-stress pinched glass waist, larger sweeping
 * curved shards across the upper & lower chambers).
 */
function buildFracturedHourglassCrystal(
  glassFaceMat: THREE.Material,
  fractureEdgeMat: THREE.Material,
  isMobile: boolean,
  rng: () => number
): { shards: ShardItem[]; geometries: THREE.BufferGeometry[] } {
  const shards: ShardItem[] = [];
  const geometries: THREE.BufferGeometry[] = [];

  // Vertical fracture tiers (denser near the narrow waist y = 0 where glass stress shatters first!)
  const yStops = isMobile
    ? [-1.56, -1.04, -0.46, -0.12, 0.14, 0.48, 1.05, 1.56]
    : [-1.56, -1.16, -0.74, -0.34, -0.09, 0.11, 0.36, 0.76, 1.18, 1.56];

  const numTiers = yStops.length - 1;
  const numCols = isMobile ? 8 : 11;
  const subdivs = isMobile ? 3 : 4;

  // Build periodic vertex grid V[row][col] in (y, theta) space where V[row][numCols] === V[row][0] + (0, 2*PI)
  const grid: Array<Array<[number, number]>> = [];
  for (let r = 0; r <= numTiers; r++) {
    const isEndRim = r === 0 || r === numTiers;
    const baseY = yStops[r];
    const ySpan =
      r > 0 && r < numTiers
        ? Math.min(Math.abs(yStops[r] - yStops[r - 1]), Math.abs(yStops[r + 1] - yStops[r]))
        : 0;

    const rowPts: Array<[number, number]> = [];
    for (let c = 0; c < numCols; c++) {
      const baseTh = (c / numCols) * Math.PI * 2;
      const jitY = isEndRim ? 0 : (rng() - 0.5) * ySpan * 0.52;
      const jitTh = (rng() - 0.5) * ((Math.PI * 2) / numCols) * (isEndRim ? 0.25 : 0.54);
      rowPts.push([baseY + jitY, baseTh + jitTh]);
    }
    // Exact periodic closure at 2*PI so seam shards lock with 0.000000 gap!
    rowPts.push([rowPts[0][0], rowPts[0][1] + Math.PI * 2]);
    grid.push(rowPts);
  }

  const emitShard = (corners: Array<[number, number]>) => {
    const { geometry, centroid } = createCurvedGlassShardGeometry(corners, subdivs);
    geometries.push(geometry);

    const mesh = new THREE.Mesh(geometry, [glassFaceMat, fractureEdgeMat]);
    mesh.position.copy(centroid);

    // Radial blast from the pinched glass waist (0, 0, 0) outward across the whole 3D viewport!
    const radialXZ = new THREE.Vector2(centroid.x, centroid.z);
    const rLen = Math.max(0.05, radialXZ.length());
    radialXZ.divideScalar(rLen);

    const distFromWaist = Math.abs(centroid.y) / GLASS_HALF_H; // 0 at waist -> 1 at caps
    const lateralMag = 2.8 + rng() * 3.9 + (1 - distFromWaist) * 0.9;
    const vertMag = centroid.y * (1.15 + rng() * 0.95) + (rng() - 0.5) * 1.4;
    const depthMag = radialXZ.y * (2.2 + rng() * 2.4) + (rng() - 0.42) * 1.8;

    const scatterVec = new THREE.Vector3(
      radialXZ.x * lateralMag * 1.35 + (rng() - 0.5) * 0.9,
      vertMag,
      depthMag
    );

    const curlVec = new THREE.Vector3(
      -radialXZ.y * (0.85 + rng() * 1.25),
      (rng() - 0.5) * 1.1,
      radialXZ.x * (0.85 + rng() * 1.25)
    );

    // Shockwave propagates from the narrow waist (delay = 0) up & down to the bulbs (delay ~ 0.05)
    const delay = clamp(distFromWaist * 0.048, 0, 0.052);

    shards.push({
      mesh,
      basePos: centroid,
      scatterVec,
      curlVec,
      rotAxis: new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(),
      rotSpeed: (1.8 + rng() * 3.6) * (rng() > 0.5 ? 1 : -1),
      delay,
      phase: rng() * Math.PI * 2,
      floatAmp: 0.035 + rng() * 0.055,
    });
  };

  for (let r = 0; r < numTiers; r++) {
    for (let c = 0; c < numCols; c++) {
      // Counter-clockwise in (y, theta): y increases up, theta increases right ->
      // wait: in createCurvedGlassShardGeometry, C00=(y0,th0), C10=(y1,th0), C11=(y1,th1), C01=(y0,th1)
      const p00 = grid[r][c];
      const p10 = grid[r + 1][c];
      const p11 = grid[r + 1][c + 1];
      const p01 = grid[r][c + 1];

      const splitRoll = rng();
      if (splitRoll < 0.34) {
        emitShard([p00, p10, p11]);
        emitShard([p00, p11, p01]);
      } else if (splitRoll < 0.68) {
        emitShard([p00, p10, p01]);
        emitShard([p10, p11, p01]);
      } else {
        emitShard([p00, p10, p11, p01]);
      }
    }
  }

  return { shards, geometries };
}

/**
 * Builds sculpted upper & lower internal sand cones contoured accurately inside `hourglassInnerRadius(y)`.
 */
function createSandMoundGeometries(segs: number) {
  // Upper chamber funneling sand (y from +0.08 up to +0.98, with funnel dimple at top center)
  const upperPts: THREE.Vector2[] = [new THREE.Vector2(0.0, 0.05)];
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = 0.08 + t * 0.88;
    const r = Math.max(0.03, hourglassInnerRadius(y) - 0.018);
    upperPts.push(new THREE.Vector2(r, y));
  }
  // Concave funnel depression at top surface of upper sand
  upperPts.push(new THREE.Vector2(0.36, 0.88));
  upperPts.push(new THREE.Vector2(0.0, 0.78));
  const upperGeo = new THREE.LatheGeometry(upperPts, segs);

  // Lower chamber accumulated sand dune (y from -1.53 up to conical peak at -0.78)
  const lowerPts: THREE.Vector2[] = [new THREE.Vector2(0.0, -1.54)];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const y = -1.53 + t * 0.42; // -1.53 .. -1.11
    const r = Math.max(0.04, hourglassInnerRadius(y) - 0.018);
    lowerPts.push(new THREE.Vector2(r, y));
  }
  // Smooth conical sand dune rising to apex right under the falling stream
  lowerPts.push(new THREE.Vector2(0.46, -0.94));
  lowerPts.push(new THREE.Vector2(0.18, -0.81));
  lowerPts.push(new THREE.Vector2(0.0, -0.76));
  const lowerGeo = new THREE.LatheGeometry(lowerPts, segs);

  return { upperGeo, lowerGeo };
}

/**
 * Procedural fine sparkling quartz-gold & mint sand normal/roughness micro-grain texture.
 */
function createSparklingSandNormalMap(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const rng = mulberry32(99173);

  for (let i = 0; i < size * size; i++) {
    const nx = (rng() - 0.5) * 0.9;
    const ny = (rng() - 0.5) * 0.9;
    const nz = Math.sqrt(Math.max(0.15, 1 - nx * nx - ny * ny));
    img.data[i * 4] = Math.floor((nx * 0.5 + 0.5) * 255);
    img.data[i * 4 + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
    img.data[i * 4 + 2] = Math.floor((nz * 0.5 + 0.5) * 255);
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  return tex;
}

export const NeuralCoreCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const location = useLocation();
  const isOverviewRef = useRef(location.pathname === '/');

  useEffect(() => {
    isOverviewRef.current = location.pathname === '/';
  }, [location.pathname]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const isMobileGpu =
      window.matchMedia?.('(pointer: coarse)').matches || (window.innerWidth || 1440) <= 860;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: !isMobileGpu,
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
    const maxDpr = isMobileGpu ? 1.15 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    renderer.setPixelRatio(dpr);
    renderer.setSize(initW, initH);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x03050c);

    // High-contrast 3-pane studio window HDR environment for photorealistic curved glass reflections
    const studioEnv = createPhotographicGlassStudioEnv(renderer);
    scene.environment = studioEnv;

    const camera = new THREE.PerspectiveCamera(36, initW / initH, 0.1, 200);
    camera.position.set(0, 0, 9.2);
    scene.add(camera);

    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isMobileGpu) {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(dpr);
      composer.setSize(initW, initH);
      composer.addPass(new RenderPass(scene, camera));

      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(initW, initH),
        0.3,  // crisp diamond caustics & specular studio window glints
        0.46,
        1.04
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    // Physical Key, Rim & Caustic Accent Lights
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
    keyLight.position.set(-7, 9, 9);
    scene.add(keyLight);

    const rimStripLight = new THREE.DirectionalLight(0xdaf6ff, 2.0);
    rimStripLight.position.set(9, 4, -6);
    scene.add(rimStripLight);

    const mintCausticLight = new THREE.DirectionalLight(0x5df0a8, 1.45);
    mintCausticLight.position.set(-8, -4, -5);
    scene.add(mintCausticLight);

    const warmGoldLight = new THREE.DirectionalLight(0xffd699, 1.25);
    warmGoldLight.position.set(6, -7, 7);
    scene.add(warmGoldLight);

    const rng = mulberry32(20261216);

    // =========================================================================
    // 1. DEEP-SPACE SUBTLE STARFIELD
    // =========================================================================
    const starCount = isMobileGpu ? 450 : 950;
    const starPos = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const u = rng();
      const v = rng();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const r = 68 + rng() * 26;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPos[i * 3 + 2] = r * Math.cos(phi);

      const tint = rng();
      const c =
        tint > 0.85
          ? new THREE.Color(0x88f5c4)
          : tint > 0.6
          ? new THREE.Color(0xffdfa8)
          : new THREE.Color(0xdce8ff);
      const b = 0.25 + rng() * 0.65;
      starColors[i * 3] = c.r * b;
      starColors[i * 3 + 1] = c.g * b;
      starColors[i * 3 + 2] = c.b * b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.13,
      vertexColors: true,
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    // =========================================================================
    // 2. HYPER-REALISTIC BLOWN-CRYSTAL GLASS, FROSTED FRACTURE & HOROLOGY METALS
    // =========================================================================
    // Group 0: True Physical Optical Lead-Crystal Blown Glass!
    // Uses real screen-space Snell's-law transmission on desktop so the flowing golden-mint sand,
    // tie-rods, and stars visibly bend and magnify through the curved glass bulbs & tumbling shards!
    const blownCrystalMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xf6fbff),
      metalness: 0.0,
      roughness: 0.015,
      transmission: isMobileGpu ? 0.0 : 0.96,
      transparent: isMobileGpu,
      opacity: isMobileGpu ? 0.34 : 1.0,
      ior: 1.56, // High-lead optical crystal refractive index
      thickness: 0.68,
      attenuationColor: new THREE.Color(0xd2f7eb),
      attenuationDistance: 3.4,
      iridescence: 0.42, // Subtle prismatic dispersion rainbow along grazing Fresnel edges
      iridescenceIOR: 1.38,
      clearcoat: 1.0,
      clearcoatRoughness: 0.01,
      specularIntensity: 1.9,
      specularColor: new THREE.Color(0xffffff),
      envMapIntensity: 3.65,
      side: THREE.DoubleSide,
    });

    // Group 1: Raw Snapped Glass Fracture Thickness Walls!
    // 0% opacity when intact (zero internal seam lines!), blazing diamond-ice white/mint when shattered!
    const fractureCutMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xeafaff),
      metalness: 0.08,
      roughness: 0.14,
      transparent: true,
      opacity: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 4.1,
      emissive: new THREE.Color(0x6effbe),
      emissiveIntensity: 0.0,
      depthWrite: false,
    });

    const brushedTitaniumMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x182030),
      metalness: 0.94,
      roughness: 0.21,
      clearcoat: 0.55,
      clearcoatRoughness: 0.14,
      envMapIntensity: 2.1,
    });

    const champagneGoldMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xebd09e),
      metalness: 0.96,
      roughness: 0.15,
      clearcoat: 0.4,
      envMapIntensity: 2.35,
    });

    const sandNormalTex = createSparklingSandNormalMap();
    const sculptedSandMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xf2cf8d),
      normalMap: sandNormalTex,
      normalScale: new THREE.Vector2(0.55, 0.55),
      metalness: 0.48,
      roughness: 0.36,
      emissive: new THREE.Color(0x4a3412),
      emissiveIntensity: 0.35,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
      envMapIntensity: 1.9,
    });

    // =========================================================================
    // 3. ASSEMBLE THE SHATTERING BLOWN-CRYSTAL LUXURY HOURGLASS
    // =========================================================================
    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const haloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColA: { value: new THREE.Color(0x163878) },
        uColB: { value: new THREE.Color(0x176d4b) },
        uOpacity: { value: 0.34 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColA;
        uniform vec3 uColB;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float d = length(vUv - 0.5) * 2.0;
          float a = pow(clamp(1.0 - d, 0.0, 1.0), 3.1) * uOpacity;
          vec3 c = mix(uColB, uColA, smoothstep(0.1, 0.85, d));
          gl_FragColor = vec4(c * a, a);
        }
      `,
    });
    const haloPlane = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 7.2), haloMat);
    haloPlane.position.z = -1.4;
    worldGroup.add(haloPlane);

    // Outer pivot handles mouse parallax + scroll rotation; inner group holds hourglass orientation
    const parallaxGroup = new THREE.Group();
    worldGroup.add(parallaxGroup);

    const hourglassRoot = new THREE.Group();
    parallaxGroup.add(hourglassRoot);

    // Warm/emerald internal light right inside the pinched glass waist illuminating sand & glass edges
    const waistLight = new THREE.PointLight(0xffe0a6, 2.8, 8.5, 1.5);
    hourglassRoot.add(waistLight);

    const disposableGeos: THREE.BufferGeometry[] = [];

    // --- A. ~84 CURVED, THICK-WALLED, REFRACTING 3D GLASS BULB SHARDS ---
    const crystalBuild = buildFracturedHourglassCrystal(
      blownCrystalMat,
      fractureCutMat,
      isMobileGpu,
      rng
    );
    crystalBuild.shards.forEach((s) => hourglassRoot.add(s.mesh));
    disposableGeos.push(...crystalBuild.geometries);

    // --- B. INTERNAL SCULPTED SAND FUNNEL & LOWER SAND DUNE (Refracted through the crystal!) ---
    const { upperGeo, lowerGeo } = createSandMoundGeometries(isMobileGpu ? 28 : 48);
    disposableGeos.push(upperGeo, lowerGeo);
    const upperSandMound = new THREE.Mesh(upperGeo, sculptedSandMat);
    const lowerSandMound = new THREE.Mesh(lowerGeo, sculptedSandMat);
    hourglassRoot.add(upperSandMound, lowerSandMound);

    // --- C. CNC-MACHINED DARK-TITANIUM & CHAMPAGNE-GOLD END-CAPS + 3 HOROLOGICAL TIE-RODS ---
    const createEndCapAssembly = (isTop: boolean) => {
      const capGroup = new THREE.Group();
      const sign = isTop ? 1 : -1;
      capGroup.position.set(0, sign * (GLASS_HALF_H + 0.055), 0);

      const mainPlateGeo = new THREE.CylinderGeometry(1.06, 1.06, 0.085, isMobileGpu ? 32 : 64);
      const goldRingGeo = new THREE.TorusGeometry(0.91, 0.032, 12, isMobileGpu ? 32 : 64);
      goldRingGeo.rotateX(Math.PI / 2);
      const innerSeatGeo = new THREE.CylinderGeometry(0.9, 0.87, 0.065, isMobileGpu ? 32 : 48);
      disposableGeos.push(mainPlateGeo, goldRingGeo, innerSeatGeo);

      capGroup.add(new THREE.Mesh(mainPlateGeo, brushedTitaniumMat));

      const goldRing = new THREE.Mesh(goldRingGeo, champagneGoldMat);
      goldRing.position.y = -sign * 0.042;
      capGroup.add(goldRing);

      const innerSeat = new THREE.Mesh(innerSeatGeo, brushedTitaniumMat);
      innerSeat.position.y = -sign * 0.035;
      capGroup.add(innerSeat);

      // 6 Champagne-Gold Precision Acorn Finials around outer rim
      const finialGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.13, 12);
      disposableGeos.push(finialGeo);
      for (let f = 0; f < 6; f++) {
        const a = (f / 6) * Math.PI * 2;
        const fin = new THREE.Mesh(finialGeo, champagneGoldMat);
        fin.position.set(Math.cos(a) * 0.98, 0.01 * sign, Math.sin(a) * 0.98);
        capGroup.add(fin);
      }

      hourglassRoot.add(capGroup);
      return capGroup;
    };

    const topCap = createEndCapAssembly(true);
    const bottomCap = createEndCapAssembly(false);

    // 3 Slender Champagne-Gold & Satin-Titanium Tension Tie-Rods spanning between the end-caps
    const tieRods: Array<{
      group: THREE.Group;
      basePos: THREE.Vector3;
      scatterVec: THREE.Vector3;
      rotAxis: THREE.Vector3;
    }> = [];
    const rodGeo = new THREE.CylinderGeometry(0.022, 0.022, GLASS_HALF_H * 2 + 0.06, 12);
    const sleeveGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.24, 14);
    disposableGeos.push(rodGeo, sleeveGeo);

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.35;
      const rRod = 0.98;
      const rodGroup = new THREE.Group();
      const basePos = new THREE.Vector3(Math.cos(a) * rRod, 0, Math.sin(a) * rRod);
      rodGroup.position.copy(basePos);

      rodGroup.add(new THREE.Mesh(rodGeo, champagneGoldMat));
      // Center machined titanium damper sleeve at waist level
      rodGroup.add(new THREE.Mesh(sleeveGeo, brushedTitaniumMat));

      hourglassRoot.add(rodGroup);
      tieRods.push({
        group: rodGroup,
        basePos,
        scatterVec: new THREE.Vector3(
          Math.cos(a) * 3.8,
          (i - 1) * 1.45,
          Math.sin(a) * 3.2
        ),
        rotAxis: new THREE.Vector3(Math.sin(a), 0.35, -Math.cos(a)).normalize(),
      });
    }

    // --- D. 1,250 FACETED PHYSICAL QUARTZ-GOLD & MINT SAND CRYSTALS (1 Instanced Draw Call — Refracted Through the Glass!) ---
    // Rendered as opaque physical micro-crystals so Three.js's Snell's-law glass transmission
    // genuinely bends, magnifies, and refracts the falling sand stream through the curved glass neck & tumbling shards!
    const streamCount = isMobileGpu ? 150 : 260;
    const burstSandCount = isMobileGpu ? 450 : 990;
    const totalSand = streamCount + burstSandCount;

    interface SandParticle {
      isStream: boolean;
      streamT: number;
      streamSpeed: number;
      jitterX: number;
      jitterZ: number;
      scale: number;
      homePos: THREE.Vector3;
      scatterVec: THREE.Vector3;
      curlVec: THREE.Vector3;
      phase: number;
    }
    const sandParticles: SandParticle[] = [];

    const grainGeo = new THREE.OctahedronGeometry(0.021, 0);
    disposableGeos.push(grainGeo);

    const grainMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xffffff),
      metalness: 0.72,
      roughness: 0.18,
      emissive: new THREE.Color(0xffcf86),
      emissiveIntensity: 0.55,
      envMapIntensity: 2.4,
    });

    const sandInstanced = new THREE.InstancedMesh(grainGeo, grainMat, totalSand);
    sandInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    hourglassRoot.add(sandInstanced);

    const tmpColor = new THREE.Color();
    for (let i = 0; i < totalSand; i++) {
      const isStream = i < streamCount;
      const colRoll = rng();
      if (colRoll > 0.8) {
        tmpColor.setHex(0x6dffbe); // luminous carbon-mint crystal grain
      } else if (colRoll > 0.32) {
        tmpColor.setHex(0xffd58c); // rich champagne-gold grain
      } else {
        tmpColor.setHex(0xfff2da); // bright diamond-quartz grain
      }
      sandInstanced.setColorAt(i, tmpColor);

      let hx = 0;
      let hy = 0;
      let hz = 0;

      if (isStream) {
        hy = 0.09 - rng() * 0.86;
        hx = (rng() - 0.5) * 0.036;
        hz = (rng() - 0.5) * 0.036;
      } else {
        const inUpper = rng() > 0.45;
        hy = inUpper ? 0.1 + rng() * 0.82 : -1.5 + rng() * 0.7;
        const maxR = Math.max(0.04, hourglassInnerRadius(hy) - 0.04) * Math.sqrt(rng());
        const th = rng() * Math.PI * 2;
        hx = Math.cos(th) * maxR;
        hz = Math.sin(th) * maxR;
      }

      const outAngle = Math.atan2(hz, hx) + (rng() - 0.5) * 0.8;
      const spread = 1.9 + rng() * 4.8;
      sandParticles.push({
        isStream,
        streamT: rng(),
        streamSpeed: 0.52 + rng() * 0.44,
        jitterX: (rng() - 0.5) * 0.036,
        jitterZ: (rng() - 0.5) * 0.036,
        scale: isStream ? 0.68 + rng() * 0.65 : 0.6 + rng() * 0.95,
        homePos: new THREE.Vector3(hx, hy, hz),
        scatterVec: new THREE.Vector3(
          Math.cos(outAngle) * spread * 1.32,
          hy * 1.1 + (rng() - 0.5) * 3.6,
          Math.sin(outAngle) * spread * 1.05
        ),
        curlVec: new THREE.Vector3(
          -Math.sin(outAngle) * (1.2 + rng() * 1.8),
          (rng() - 0.5) * 1.4,
          Math.cos(outAngle) * (1.2 + rng() * 1.8)
        ),
        phase: rng() * Math.PI * 2,
      });
    }
    if (sandInstanced.instanceColor) {
      sandInstanced.instanceColor.needsUpdate = true;
    }

    // --- E. 110 INSTANCED MICRO-CRYSTAL SPLINTERS (Catching Razor-Sharp Studio Light Flashes!) ---
    const splinterCount = isMobileGpu ? 55 : 115;
    const splinterGeo = new THREE.OctahedronGeometry(0.042, 0);
    splinterGeo.scale(1.75, 0.52, 0.3);
    disposableGeos.push(splinterGeo);

    const splinterMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xf0fbff),
      metalness: 0.05,
      roughness: 0.02,
      transparent: true,
      opacity: 0.0,
      clearcoat: 1.0,
      envMapIntensity: 4.2,
      depthWrite: false,
    });
    const splintersMesh = new THREE.InstancedMesh(splinterGeo, splinterMat, splinterCount);
    hourglassRoot.add(splintersMesh);

    const splinterData = Array.from({ length: splinterCount }, () => {
      const y0 = (rng() - 0.5) * GLASS_HALF_H * 1.8;
      const th = rng() * Math.PI * 2;
      const r0 = hourglassOuterRadius(y0);
      const dist = 3.2 + rng() * 4.6;
      return {
        base: new THREE.Vector3(Math.cos(th) * r0, y0, Math.sin(th) * r0),
        scatter: new THREE.Vector3(
          Math.cos(th) * dist * 1.35,
          y0 * 1.4 + (rng() - 0.5) * 2.6,
          Math.sin(th) * dist * 1.1
        ),
        rot: new THREE.Vector3((rng() - 0.5) * 10, (rng() - 0.5) * 10, (rng() - 0.5) * 10),
        scale: 0.45 + rng() * 1.3,
      };
    });

    // =========================================================================
    // 4. DYNAMIC IDLE MOTION, LIVE MOUSE PARALLAX & TIME-REVERSAL SHATTER LOOP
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
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      targetMouseX = clamp(nx, -1, 1);
      targetMouseY = clamp(ny, -1, 1);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let curP = 0;
    let prevP = 0;
    let scrollVelocity = 0;
    let curX = OVERVIEW_STOPS_X[0].v;
    let curY = OVERVIEW_STOPS_Y[0].v;
    let curS = OVERVIEW_STOPS_S[0].v;
    let clockTime = 0;
    let orbitSpin = 0;

    const ENTRY_DUR = 1.75;
    const ENTRY_START_Y = -4.5;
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
      if (composer && bloomPass) {
        composer.setPixelRatio(nextDpr);
        composer.setSize(w, h);
        bloomPass.setSize(w, h);
      }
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
      const isLight = document.documentElement.getAttribute('data-theme') === 'light';

      scene.background = isLight ? new THREE.Color(0xf2f6fc) : new THREE.Color(0x03050c);
      starField.visible = !isLight;
      haloPlane.visible = !isLight;

      // Damped scroll progress curP in [0, 1] — snaps cleanly to 0.0000 at top for seamless glass seal!
      const docEl = document.documentElement;
      const maxScroll = Math.max(1, docEl.scrollHeight - window.innerHeight);
      const rawP = window.scrollY <= 1 ? 0 : clamp(window.scrollY / maxScroll, 0, 1);

      curP += (rawP - curP) * (reduced ? 1 : Math.min(1, dt * 5.8));
      if (rawP === 0 && curP < 0.0006) {
        curP = 0;
      }

      const instantVel = Math.abs(curP - prevP) / Math.max(0.001, dt);
      prevP = curP;
      scrollVelocity += (clamp(instantVel, 0, 2.6) - scrollVelocity) * Math.min(1, dt * 5.0);

      if (!reduced) {
        clockTime += dt;
        // Continuous graceful orbital rotation even when standing still — sweeps studio window reflections across the curved glass!
        orbitSpin += dt * (0.24 + scrollVelocity * 0.35);
      }

      // Smooth mouse parallax damping (tilts reflections live as cursor moves!)
      curMouseX += (targetMouseX - curMouseX) * Math.min(1, dt * 4.5);
      curMouseY += (targetMouseY - curMouseY) * Math.min(1, dt * 4.5);

      // Dynamic Full-Screen Scroll Trajectory (center-hero -> left -> right)
      const isOverview = isOverviewRef.current;
      const stopsX = isOverview ? OVERVIEW_STOPS_X : WORKSPACE_STOPS_X;
      const stopsY = isOverview ? OVERVIEW_STOPS_Y : WORKSPACE_STOPS_Y;
      const stopsS = isOverview ? OVERVIEW_STOPS_S : WORKSPACE_STOPS_S;

      const sideScale = clamp(window.innerWidth / 1280, 0.48, 1.02);
      const targetX = sample(stopsX, curP) * sideScale;
      const targetY = sample(stopsY, curP);
      const targetS = sample(stopsS, curP);

      const dampK = reduced ? 1 : Math.min(1, dt * 3.8);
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

      const levitateY = reduced ? 0 : Math.sin(clockTime * 1.15) * 0.065;
      worldGroup.position.set(curX, curY + entryY + levitateY, 0);
      worldGroup.scale.setScalar(curS);

      // Interactive pointer parallax + multi-axis dynamic 3D rotation
      parallaxGroup.rotation.y = curMouseX * 0.18;
      parallaxGroup.rotation.x = curMouseY * 0.12;

      // Sleek canted showcase angle + continuous spin + dramatic scroll rotation
      hourglassRoot.rotation.z = 0.24 * Math.cos(curP * Math.PI * 1.2) + (reduced ? 0 : Math.sin(clockTime * 0.7) * 0.05);
      hourglassRoot.rotation.x = 0.16 + Math.sin(curP * Math.PI) * 0.28;
      hourglassRoot.rotation.y = orbitSpin + curP * Math.PI * 1.45;

      // =========================================================================
      // SHATTER & TIME-REVERSAL PHYSICS
      // =========================================================================
      const shatter = curP;

      // At shatter === 0: fracture walls are 100% hidden so blown glass has ZERO internal seams!
      const edgeAppear = smoothstep(0.001, 0.02, shatter);
      const shockFlash = smoothstep(0.001, 0.028, shatter) * (1 - smoothstep(0.028, 0.2, shatter));
      fractureCutMat.visible = shatter > 0.001;
      fractureCutMat.opacity = edgeAppear * 0.94;
      fractureCutMat.emissiveIntensity = shockFlash * 3.2 + edgeAppear * 0.16;
      splinterMat.opacity = smoothstep(0.008, 0.05, shatter) * 0.92;
      waistLight.intensity = 2.6 + shockFlash * 8.0 + Math.sin(clockTime * 2.5) * 0.4;
      haloMat.uniforms.uOpacity.value = 0.34 * (1 - smoothstep(0.08, 0.65, shatter) * 0.5);

      // 1. Curved Refracting 3D Glass Bulb Shards
      const shards = crystalBuild.shards;
      for (let i = 0; i < shards.length; i++) {
        const sh = shards[i];
        const localS = clamp((shatter - sh.delay) / Math.max(0.001, 1 - sh.delay), 0, 1);

        if (localS <= 0.0001) {
          sh.mesh.position.copy(sh.basePos);
          sh.mesh.quaternion.identity();
        } else {
          const burst = 1 - Math.pow(1 - localS, 2.3);
          const curl = localS * localS;
          const hoverW = smoothstep(0.0, 0.15, localS);
          const bobX = reduced ? 0 : Math.sin(clockTime * 0.95 + sh.phase) * sh.floatAmp * hoverW;
          const bobY = reduced ? 0 : Math.cos(clockTime * 0.8 + sh.phase) * sh.floatAmp * hoverW;

          sh.mesh.position.set(
            sh.basePos.x + sh.scatterVec.x * burst + sh.curlVec.x * curl + bobX,
            sh.basePos.y + sh.scatterVec.y * burst + sh.curlVec.y * curl + bobY,
            sh.basePos.z + sh.scatterVec.z * burst + sh.curlVec.z * curl
          );

          // Continuous slow zero-G tumble even while suspended mid-scroll so studio reflections flash alive!
          const liveSpin = reduced ? 0 : clockTime * (sh.rotSpeed * 0.12) * hoverW;
          tmpQuat.setFromAxisAngle(sh.rotAxis, burst * sh.rotSpeed + liveSpin);
          sh.mesh.quaternion.copy(tmpQuat);
        }
      }

      // 2. Internal Sculpted Sand Mounds (dissolve smoothly into the 1,600 loose flying grains as glass breaks!)
      const moundRemain = 1 - smoothstep(0.005, 0.24, shatter);
      upperSandMound.visible = moundRemain > 0.01;
      lowerSandMound.visible = moundRemain > 0.01;
      if (moundRemain > 0.01) {
        upperSandMound.scale.set(moundRemain, moundRemain, moundRemain);
        lowerSandMound.scale.set(moundRemain, moundRemain, moundRemain);
      }

      // 3. Machined Titanium & Champagne-Gold End-Caps + 3 Tie-Rods
      const capS = 1 - Math.pow(1 - smoothstep(0.035, 0.98, shatter), 2.1);
      topCap.position.set(-0.65 * capS, GLASS_HALF_H + 0.055 + 2.35 * capS, -0.55 * capS);
      topCap.rotation.set(0.65 * capS, 0.4 * capS, -0.55 * capS);

      bottomCap.position.set(0.72 * capS, -(GLASS_HALF_H + 0.055) - 2.35 * capS, 0.45 * capS);
      bottomCap.rotation.set(-0.58 * capS, -0.45 * capS, 0.62 * capS);

      for (const rod of tieRods) {
        rod.group.position.set(
          rod.basePos.x + rod.scatterVec.x * capS,
          rod.basePos.y + rod.scatterVec.y * capS,
          rod.basePos.z + rod.scatterVec.z * capS
        );
        tmpQuat.setFromAxisAngle(rod.rotAxis, capS * 1.75);
        rod.group.quaternion.copy(tmpQuat);
      }

      // 4. 1,250 Physical Faceted Sand Crystals (Refracted Falling Stream -> Zero-G Swirling Nebula!)
      const sandBurst = 1 - Math.pow(1 - shatter, 2.15);
      const sandCurl = shatter * shatter;

      for (let i = 0; i < totalSand; i++) {
        const sp = sandParticles[i];
        let hx = sp.homePos.x;
        let hy = sp.homePos.y;
        let hz = sp.homePos.z;

        if (sp.isStream) {
          // Accelerating gravity stream pouring through the narrow glass neck onto the lower dune apex!
          const fallT = (sp.streamT + clockTime * sp.streamSpeed) % 1;
          const accel = fallT * fallT; // 1/2 g t^2 gravitational acceleration!
          hy = 0.09 - accel * 0.86;
          const splash = smoothstep(0.86, 1.0, fallT) * 2.8;
          hx = sp.jitterX * (0.4 + splash);
          hz = sp.jitterZ * (0.4 + splash);
        }

        const swirlX = reduced ? 0 : Math.sin(clockTime * 1.15 + sp.phase) * 0.085 * sandBurst;
        const swirlY = reduced ? 0 : Math.cos(clockTime * 0.95 + sp.phase) * 0.085 * sandBurst;

        dummy.position.set(
          hx + sp.scatterVec.x * sandBurst + sp.curlVec.x * sandCurl + swirlX,
          hy + sp.scatterVec.y * sandBurst + sp.curlVec.y * sandCurl + swirlY,
          hz + sp.scatterVec.z * sandBurst + sp.curlVec.z * sandCurl
        );
        dummy.rotation.set(
          clockTime * 1.4 + sp.phase,
          clockTime * 1.1 + sp.phase,
          sp.phase
        );
        // Chamber grains scale up smoothly as mounds dissolve; stream grains are always visible
        const grainVis = sp.isStream ? 1.0 : smoothstep(0.004, 0.09, shatter);
        dummy.scale.setScalar(sp.scale * grainVis);
        dummy.updateMatrix();
        sandInstanced.setMatrixAt(i, dummy.matrix);
      }
      sandInstanced.instanceMatrix.needsUpdate = true;

      // 5. 115 Instanced Micro-Crystal Splinters
      if (shatter <= 0.002) {
        splintersMesh.visible = false;
      } else {
        splintersMesh.visible = true;
        const spE = 1 - Math.pow(1 - shatter, 2.2);
        for (let i = 0; i < splinterCount; i++) {
          const sd = splinterData[i];
          dummy.position.set(
            sd.base.x + sd.scatter.x * spE,
            sd.base.y + sd.scatter.y * spE,
            sd.base.z + sd.scatter.z * spE
          );
          dummy.rotation.set(
            sd.rot.x * spE + clockTime * 0.35 * spE,
            sd.rot.y * spE + clockTime * 0.28 * spE,
            sd.rot.z * spE
          );
          dummy.scale.setScalar(sd.scale * smoothstep(0.002, 0.045, shatter));
          dummy.updateMatrix();
          splintersMesh.setMatrixAt(i, dummy.matrix);
        }
        splintersMesh.instanceMatrix.needsUpdate = true;
      }

      haloPlane.quaternion.copy(camera.quaternion);
      starField.rotation.y = curP * 0.08 + clockTime * 0.004;

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      composer?.dispose();
      studioEnv.dispose();
      sandNormalTex.dispose();
      starGeo.dispose();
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
