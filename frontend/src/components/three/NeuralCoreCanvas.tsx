import React, { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import * as THREE from 'three';

interface Stop {
  p: number;
  v: number;
}

// Smooth full-screen scroll trajectory: monumental hero -> left sweep -> right sweep -> rewinds on scroll-up
const OVERVIEW_STOPS_X: Stop[] = [
  { p: 0.0, v: 0.0 },
  { p: 0.34, v: -2.15 },
  { p: 0.72, v: 2.25 },
  { p: 1.0, v: 0.65 },
];
const OVERVIEW_STOPS_Y: Stop[] = [
  { p: 0.0, v: -1.32 },
  { p: 0.34, v: 0.22 },
  { p: 0.72, v: 0.12 },
  { p: 1.0, v: 0.05 },
];
const OVERVIEW_STOPS_S: Stop[] = [
  { p: 0.0, v: 1.22 },
  { p: 0.34, v: 1.02 },
  { p: 0.72, v: 0.98 },
  { p: 1.0, v: 1.04 },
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
 * Commercial Daylight Tabletop Glass Photography Studio HDR Environment:
 * In real studio photography of clear glass on a light sweep, clear glass gets its crisp visible
 * silhouette from TWO things:
 *  1) Bright sunlit north-facing window panes (clean specular white highlights without neon/glitter),
 *  2) Dark charcoal "negative-fill studio flags" placed at grazing +/-95 deg side angles so Fresnel
 *     edge reflections outline the curved clear borosilicate walls against the bright daylight backdrop!
 */
function createStudioEnvironment(renderer: THREE.WebGLRenderer, isDaylight: boolean): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(isDaylight ? 0xe7eef7 : 0x03060e);

  const addCard = (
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

  if (isDaylight) {
    // Soft overcast sky ceiling
    addCard(26, 20, 0xffffff, 1.85, [0, 14, 0]);
    // Warm-white studio sweep floor
    addCard(28, 28, 0xd8e2ef, 1.0, [0, -13, 0]);

    // 3-pane sunlit architectural studio window (left-front) with dark charcoal window muntin bars between panes
    addCard(3.2, 13.0, 0xffffff, 3.4, [-9.8, 5.2, 8.8]);
    addCard(0.38, 13.2, 0x1b2434, 1.0, [-7.9, 5.5, 9.6]);
    addCard(3.2, 13.0, 0xfdfeff, 3.2, [-6.0, 5.8, 10.4]);
    addCard(0.38, 13.2, 0x1b2434, 1.0, [-4.1, 6.0, 11.1]);
    addCard(3.0, 13.0, 0xf8fbff, 2.9, [-2.3, 6.2, 11.6]);

    // Right daylight fill softbox
    addCard(5.0, 15.0, 0xffffff, 2.8, [9.5, 3.5, 7.5]);

    // CRITICAL FOR CLEAR GLASS IN DAYLIGHT: Left & Right Black Negative-Fill Studio Flags!
    // Gives clear transparent glass authentic dark graphite Fresnel rim contours & visible inner wall thickness!
    addCard(7.5, 19.0, 0x0e1522, 1.0, [-12.5, 0.5, -1.5]);
    addCard(7.5, 19.0, 0x0e1522, 1.0, [12.5, 0.5, -1.8]);
    addCard(9.0, 6.0, 0x1a2436, 1.0, [0, -10.5, -8.0]);
  } else {
    // Clean dark architectural studio (zero neon bulb glitter — pure white/cool studio softboxes)
    addCard(3.4, 13.5, 0xffffff, 3.8, [-10.0, 5.5, 8.5]);
    addCard(3.4, 13.5, 0xf4f8ff, 3.4, [-6.2, 6.0, 10.5]);
    addCard(2.4, 17.0, 0xe4f2ff, 3.8, [11.2, 2.0, 4.5]);
    addCard(14.0, 10.0, 0x162238, 1.1, [0, -13.0, 0]);
  }

  const rt = pmrem.fromScene(envScene, 0.02);
  pmrem.dispose();
  return rt.texture;
}

const GLASS_HALF_H = 1.56;
const WALL_THICKNESS = 0.068;
const REPOSE_SLOPE = 0.6745; // tan(34 deg) — exact natural angle of repose of dry silica/basalt sand!

/**
 * Smooth C-infinity blown borosilicate hourglass outer profile R(y).
 */
function hourglassOuterRadius(y: number): number {
  const au = clamp(Math.abs(y) / GLASS_HALF_H, 0, 1);
  const bell = Math.pow(Math.sin(Math.PI * Math.pow(au, 0.78) * 0.76), 1.32);
  return 0.135 + 0.89 * bell + 0.15 * au * au;
}

function hourglassInnerRadius(y: number): number {
  return Math.max(0.055, hourglassOuterRadius(y) - WALL_THICKNESS);
}

function hourglassAnalyticalNormal(y: number, theta: number, outward = true): THREE.Vector3 {
  const eps = 0.004;
  const rPlus = hourglassOuterRadius(clamp(y + eps, -GLASS_HALF_H, GLASS_HALF_H));
  const rMinus = hourglassOuterRadius(clamp(y - eps, -GLASS_HALF_H, GLASS_HALF_H));
  const drDy = (rPlus - rMinus) / (2 * eps);

  const n = new THREE.Vector3(Math.cos(theta), -drDy, Math.sin(theta)).normalize();
  return outward ? n : n.negate();
}

function hourglassPoint(y: number, theta: number, inner = false): THREE.Vector3 {
  const r = inner ? hourglassInnerRadius(y) : hourglassOuterRadius(y);
  return new THREE.Vector3(r * Math.cos(theta), y, r * Math.sin(theta));
}

/**
 * Builds a single thick-walled curved 3D glass shard from a 3- or 4-corner polygon in (y, theta) space.
 * Group 0 = Smooth curved outer/inner clear glass faces; Group 1 = Flat-shaded frosted broken glass edges.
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

        oRow.push(
          pushVert(
            hourglassPoint(y, th, false),
            hourglassAnalyticalNormal(y, th, true),
            (th / (Math.PI * 2)) % 1,
            (y + GLASS_HALF_H) / (2 * GLASS_HALF_H)
          )
        );
        iRow.push(
          pushVert(
            hourglassPoint(y, th, true),
            hourglassAnalyticalNormal(y, th, false),
            (th / (Math.PI * 2)) % 1,
            (y + GLASS_HALF_H) / (2 * GLASS_HALF_H)
          )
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

        oRow.push(
          pushVert(
            hourglassPoint(y, th, false),
            hourglassAnalyticalNormal(y, th, true),
            (th / (Math.PI * 2)) % 1,
            (y + GLASS_HALF_H) / (2 * GLASS_HALF_H)
          )
        );
        iRow.push(
          pushVert(
            hourglassPoint(y, th, true),
            hourglassAnalyticalNormal(y, th, false),
            (th / (Math.PI * 2)) % 1,
            (y + GLASS_HALF_H) / (2 * GLASS_HALF_H)
          )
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

  // Perimeter fracture thickness walls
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

      const v0 = pushVert(ao, wallN, 0, 0);
      const v1 = pushVert(bo, wallN, 1, 0);
      const v2 = pushVert(bi, wallN, 1, 1);
      const v3 = pushVert(ai, wallN, 0, 1);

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
): { shards: ShardItem[]; geometries: THREE.BufferGeometry[] } {
  const shards: ShardItem[] = [];
  const geometries: THREE.BufferGeometry[] = [];

  const yStops = isMobile
    ? [-1.56, -1.04, -0.46, -0.11, 0.13, 0.48, 1.05, 1.56]
    : [-1.56, -1.16, -0.74, -0.34, -0.09, 0.11, 0.36, 0.76, 1.18, 1.56];

  const numTiers = yStops.length - 1;
  const numCols = isMobile ? 8 : 11;
  const subdivs = isMobile ? 3 : 4;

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
    rowPts.push([rowPts[0][0], rowPts[0][1] + Math.PI * 2]);
    grid.push(rowPts);
  }

  const emitShard = (corners: Array<[number, number]>) => {
    const { geometry, centroid } = createCurvedGlassShardGeometry(corners, subdivs);
    geometries.push(geometry);

    const mesh = new THREE.Mesh(geometry, [glassFaceMat, fractureEdgeMat]);
    mesh.position.copy(centroid);

    const radialXZ = new THREE.Vector2(centroid.x, centroid.z);
    const rLen = Math.max(0.05, radialXZ.length());
    radialXZ.divideScalar(rLen);

    const distFromWaist = Math.abs(centroid.y) / GLASS_HALF_H;
    const lateralMag = 2.7 + rng() * 3.8 + (1 - distFromWaist) * 0.9;
    const vertMag = centroid.y * (1.15 + rng() * 0.9) + (rng() - 0.55) * 1.4;
    const depthMag = radialXZ.y * (2.1 + rng() * 2.3) + (rng() - 0.42) * 1.7;

    shards.push({
      mesh,
      basePos: centroid,
      scatterVec: new THREE.Vector3(
        radialXZ.x * lateralMag * 1.32 + (rng() - 0.5) * 0.9,
        vertMag,
        depthMag
      ),
      curlVec: new THREE.Vector3(
        -radialXZ.y * (0.8 + rng() * 1.2),
        -0.45 + (rng() - 0.5) * 0.9, // subtle realistic gravitational arc on broken glass!
        radialXZ.x * (0.8 + rng() * 1.2)
      ),
      rotAxis: new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(),
      rotSpeed: (1.7 + rng() * 3.4) * (rng() > 0.5 ? 1 : -1),
      delay: clamp(distFromWaist * 0.048, 0, 0.052),
      phase: rng() * Math.PI * 2,
      floatAmp: 0.03 + rng() * 0.05,
    });
  };

  for (let r = 0; r < numTiers; r++) {
    for (let c = 0; c < numCols; c++) {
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
 * Computes exact volume-conserving sand geometry parameters for any transfer progress `f` in [0.12, 0.88]:
 * - `upperWallY`: outer contact height of sand in upper glass chamber (drops smoothly as `f` grows)
 * - `upperVortexY`: center funnel vortex floor (dips downward at ~32 deg drainage funnel angle!)
 * - `lowerWallY`: outer base contact height of sand in lower glass chamber (rises as `f` grows)
 * - `lowerApexY`: conical 34-degree angle-of-repose peak right under the falling stream!
 */
function computeSandState(fillProgress: number) {
  const f = clamp(fillProgress, 0.1, 0.9);

  // Upper chamber drains downward from y = 1.14 down toward y = 0.24
  const upperWallY = 1.18 - f * 0.94;
  const upperWallR = Math.max(0.035, hourglassInnerRadius(upperWallY) - 0.014);
  const funnelDrop = Math.min(upperWallY - 0.055, upperWallR * 0.56);
  const upperVortexY = upperWallY - funnelDrop;

  // Lower chamber fills upward with a true 34-degree angle-of-repose conical pile!
  const lowerWallY = -1.52 + f * 0.52;
  const lowerWallR = Math.max(0.04, hourglassInnerRadius(lowerWallY) - 0.014);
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

/**
 * Builds dynamic volume-conserving LatheGeometries for the upper draining funnel and lower growing 34-deg sand cone.
 */
function buildDynamicSandGeometries(fillProgress: number, segs: number) {
  const st = computeSandState(fillProgress);

  // 1. Upper Sand Chamber (conforms to curved inner glass wall, topped by a conical drainage funnel crater)
  const upperPts: THREE.Vector2[] = [new THREE.Vector2(0.0, 0.045)];
  const wallSteps = 14;
  for (let i = 0; i <= wallSteps; i++) {
    const t = i / wallSteps;
    const y = 0.055 + t * Math.max(0.02, st.upperWallY - 0.055);
    const r = Math.max(0.022, hourglassInnerRadius(y) - 0.014);
    upperPts.push(new THREE.Vector2(r, y));
  }
  // Conical drainage funnel dipping inward from outer wall to central vortex!
  const funnelSteps = 6;
  for (let k = 1; k <= funnelSteps; k++) {
    const u = 1 - k / funnelSteps; // 1 -> 0
    const r = st.upperWallR * u;
    // Slight curved meniscus funnel slope
    const y = st.upperVortexY + (st.upperWallY - st.upperVortexY) * Math.pow(u, 0.85);
    upperPts.push(new THREE.Vector2(r, y));
  }
  const upperGeo = new THREE.LatheGeometry(upperPts, segs);

  // 2. Lower Sand Chamber (conforms to lower bulb floor, crowned by a natural 34-deg angle-of-repose cone!)
  const lowerPts: THREE.Vector2[] = [new THREE.Vector2(0.0, -1.535)];
  const baseSteps = 10;
  for (let i = 0; i <= baseSteps; i++) {
    const t = i / baseSteps;
    const y = -1.53 + t * Math.max(0.015, st.lowerWallY - -1.53);
    const r = Math.max(0.03, hourglassInnerRadius(y) - 0.014);
    lowerPts.push(new THREE.Vector2(r, y));
  }
  // 34-degree angle-of-repose cone slope rising to rounded granular apex under the falling stream
  const coneSteps = 7;
  for (let k = 1; k <= coneSteps; k++) {
    const u = 1 - k / coneSteps; // 1 at wall -> 0 at apex
    const r = st.lowerWallR * u;
    // Smooth tiny rounding right at the very tip where falling stream impacts
    const tipRound = (1 - u) * (1 - u) * 0.018;
    const y = st.lowerApexY - r * REPOSE_SLOPE - tipRound;
    lowerPts.push(new THREE.Vector2(r, y));
  }
  const lowerGeo = new THREE.LatheGeometry(lowerPts, segs);

  return { upperGeo, lowerGeo, state: st };
}

/**
 * Fine matte mineral silica/basalt micro-grain normal & albedo texture (ZERO glitter, ZERO metallic shine).
 */
function createMatteMineralSandTextures() {
  const size = 256;
  const aCanvas = document.createElement('canvas');
  const nCanvas = document.createElement('canvas');
  aCanvas.width = nCanvas.width = size;
  aCanvas.height = nCanvas.height = size;

  const aCtx = aCanvas.getContext('2d')!;
  const nCtx = nCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);
  const nImg = nCtx.createImageData(size, size);
  const rng = mulberry32(44821);

  for (let i = 0; i < size * size; i++) {
    // Natural matte volcanic basalt / dark carbon silica variation (#171c25 .. #2f3847)
    const grain = rng();
    const base = 22 + Math.floor(grain * 24);
    aImg.data[i * 4] = base;
    aImg.data[i * 4 + 1] = base + 4;
    aImg.data[i * 4 + 2] = base + 11;
    aImg.data[i * 4 + 3] = 255;

    const nx = (rng() - 0.5) * 0.65;
    const ny = (rng() - 0.5) * 0.65;
    const nz = Math.sqrt(Math.max(0.25, 1 - nx * nx - ny * ny));
    nImg.data[i * 4] = Math.floor((nx * 0.5 + 0.5) * 255);
    nImg.data[i * 4 + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
    nImg.data[i * 4 + 2] = Math.floor((nz * 0.5 + 0.5) * 255);
    nImg.data[i * 4 + 3] = 255;
  }
  aCtx.putImageData(aImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);

  const albedo = new THREE.CanvasTexture(aCanvas);
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(7, 7);
  albedo.colorSpace = THREE.SRGBColorSpace;

  const normal = new THREE.CanvasTexture(nCanvas);
  normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
  normal.repeat.set(7, 7);

  return { albedo, normal };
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
    const maxDpr = isMobileGpu ? 1.25 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    renderer.setPixelRatio(dpr);
    renderer.setSize(initW, initH);
    // Natural photographic tone mapping — NO bloom pass, NO neon halation, NO light-bulb glow!
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();

    // Pre-build both Daylight Studio & Night Studio HDR environments so theme toggle switches reflections seamlessly!
    const daylightEnv = createStudioEnvironment(renderer, true);
    const nightEnv = createStudioEnvironment(renderer, false);

    let activeThemeIsLight = document.documentElement.getAttribute('data-theme') !== 'dark';
    scene.environment = activeThemeIsLight ? daylightEnv : nightEnv;
    scene.background = new THREE.Color(activeThemeIsLight ? 0xf1f5fb : 0x040711);

    const camera = new THREE.PerspectiveCamera(35, initW / initH, 0.1, 200);
    camera.position.set(0, 0, 9.2);
    scene.add(camera);

    // Clean Natural Architectural Daylight Rig (no colored neon lights!)
    const sunKeyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    sunKeyLight.position.set(-7, 10, 8);
    scene.add(sunKeyLight);

    const skyFillLight = new THREE.DirectionalLight(0xeef4fc, 1.35);
    skyFillLight.position.set(8, 5, 5);
    scene.add(skyFillLight);

    const backRimLight = new THREE.DirectionalLight(0xffffff, 1.15);
    backRimLight.position.set(3, 6, -9);
    scene.add(backRimLight);

    const ambientSky = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.85);
    scene.add(ambientSky);

    const rng = mulberry32(20261217);

    // =========================================================================
    // 1. PURE TRANSPARENT BOROSILICATE GLASS, MATTE VOLCANIC SAND & BRUSHED ALUMINUM
    // =========================================================================
    // Group 0: Authentic Clear Borosilicate Laboratory/Architectural Glass!
    // Zero glitter, zero iridescence rainbow, zero emissive glow — pure optical refraction & crisp Fresnel edges!
    const clearGlassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xffffff),
      metalness: 0.0,
      roughness: 0.014,
      transmission: isMobileGpu ? 0.0 : 0.98,
      transparent: isMobileGpu,
      opacity: isMobileGpu ? 0.24 : 1.0,
      ior: 1.515, // Real borosilicate optical glass IOR
      thickness: 0.46,
      attenuationColor: new THREE.Color(0xe3efec), // Faint authentic sea-glass tint visible only through thick edges
      attenuationDistance: 4.6,
      clearcoat: 1.0,
      clearcoatRoughness: 0.01,
      specularIntensity: 1.3,
      specularColor: new THREE.Color(0xffffff),
      envMapIntensity: 1.55,
      side: THREE.DoubleSide,
    });

    // Group 1: Raw Snapped Frosted Borosilicate Thickness Walls (zero glow — natural frosted glass edge!)
    const frostedFractureMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xe4edf6),
      metalness: 0.0,
      roughness: 0.26,
      transparent: true,
      opacity: 0.0,
      clearcoat: 0.65,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.45,
      depthWrite: false,
    });

    // Minimalist Brushed Raw Anodized Silver-Aluminum & Matte Graphite Frame (Dieter Rams / Apple aesthetic)
    const brushedAluminumMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xd0d8e4),
      metalness: 0.91,
      roughness: 0.24,
      clearcoat: 0.2,
      envMapIntensity: 1.35,
    });

    const matteGraphiteMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x222a38),
      metalness: 0.84,
      roughness: 0.32,
      envMapIntensity: 1.25,
    });

    // True Matte Volcanic Obsidian-Basalt Sand (0% metalness, 0% emissive, 0.88 dry mineral roughness!)
    const sandTex = createMatteMineralSandTextures();
    const matteSandBodyMat = new THREE.MeshStandardMaterial({
      map: sandTex.albedo,
      normalMap: sandTex.normal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      metalness: 0.0,
      roughness: 0.89,
      envMapIntensity: 0.45,
    });

    // =========================================================================
    // 2. ASSEMBLE THE SHATTERING CLEAR-GLASS HOURGLASS & PHYSICAL SAND SYSTEM
    // =========================================================================
    // Subtle sunlit studio architectural backdrop wash (soft daylight gradient + gentle ground shadow pool)
    const studioBackdropMat = new THREE.ShaderMaterial({
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(0xf6f9fd) },
        uBot: { value: new THREE.Color(0xe5edf7) },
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
        uniform vec3 uBot;
        varying vec2 vUv;
        void main() {
          float g = smoothstep(0.0, 1.0, vUv.y);
          vec3 col = mix(uBot, uTop, g);
          // Soft sunlit radial bright studio sweep in upper-left
          float sunPool = 1.0 - smoothstep(0.0, 0.95, length(vUv - vec2(0.32, 0.74)));
          col += vec3(0.035, 0.038, 0.042) * sunPool;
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

    const disposableGeos: THREE.BufferGeometry[] = [];

    // --- A. 80+ CURVED, THICK-WALLED CLEAR BOROSILICATE GLASS SHARDS ---
    const crystalBuild = buildFracturedHourglassCrystal(
      clearGlassMat,
      frostedFractureMat,
      isMobileGpu,
      rng
    );
    crystalBuild.shards.forEach((s) => hourglassRoot.add(s.mesh));
    disposableGeos.push(...crystalBuild.geometries);

    // --- B. DYNAMIC VOLUME-CONSERVING UPPER FUNNEL & LOWER 34-DEG SAND CONE ---
    const latheSegs = isMobileGpu ? 28 : 48;
    let currentFillProgress = 0.28;
    let lastBuiltFill = currentFillProgress;

    const initialSand = buildDynamicSandGeometries(currentFillProgress, latheSegs);
    let liveSandState = initialSand.state;

    const upperSandMesh = new THREE.Mesh(initialSand.upperGeo, matteSandBodyMat);
    const lowerSandMesh = new THREE.Mesh(initialSand.lowerGeo, matteSandBodyMat);
    hourglassRoot.add(upperSandMesh, lowerSandMesh);

    // --- C. BRUSHED SILVER-ALUMINUM & MATTE GRAPHITE END-CAPS + 3 SLENDER STAINLESS TIE-RODS ---
    const createMinimalistEndCap = (isTop: boolean) => {
      const capGroup = new THREE.Group();
      const sign = isTop ? 1 : -1;
      capGroup.position.set(0, sign * (GLASS_HALF_H + 0.052), 0);

      const plateGeo = new THREE.CylinderGeometry(1.05, 1.05, 0.075, isMobileGpu ? 32 : 64);
      const collarGeo = new THREE.CylinderGeometry(0.9, 0.875, 0.058, isMobileGpu ? 32 : 48);
      const trimRingGeo = new THREE.TorusGeometry(0.905, 0.022, 12, isMobileGpu ? 32 : 64);
      trimRingGeo.rotateX(Math.PI / 2);
      disposableGeos.push(plateGeo, collarGeo, trimRingGeo);

      capGroup.add(new THREE.Mesh(plateGeo, brushedAluminumMat));

      const collar = new THREE.Mesh(collarGeo, matteGraphiteMat);
      collar.position.y = -sign * 0.032;
      capGroup.add(collar);

      const trimRing = new THREE.Mesh(trimRingGeo, matteGraphiteMat);
      trimRing.position.y = -sign * 0.036;
      capGroup.add(trimRing);

      // 3 Recessed Machined Tie-Rod Fastener Caps
      const boltGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.105, 12);
      disposableGeos.push(boltGeo);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.35;
        const bolt = new THREE.Mesh(boltGeo, matteGraphiteMat);
        bolt.position.set(Math.cos(a) * 0.96, 0.008 * sign, Math.sin(a) * 0.96);
        capGroup.add(bolt);
      }

      hourglassRoot.add(capGroup);
      return capGroup;
    };

    const topCap = createMinimalistEndCap(true);
    const bottomCap = createMinimalistEndCap(false);

    const tieRods: Array<{
      group: THREE.Group;
      basePos: THREE.Vector3;
      scatterVec: THREE.Vector3;
      rotAxis: THREE.Vector3;
    }> = [];
    const rodGeo = new THREE.CylinderGeometry(0.018, 0.018, GLASS_HALF_H * 2 + 0.06, 12);
    const collarSleeveGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.18, 12);
    disposableGeos.push(rodGeo, collarSleeveGeo);

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.35;
      const rRod = 0.96;
      const rodGroup = new THREE.Group();
      const basePos = new THREE.Vector3(Math.cos(a) * rRod, 0, Math.sin(a) * rRod);
      rodGroup.position.copy(basePos);

      rodGroup.add(new THREE.Mesh(rodGeo, brushedAluminumMat));
      rodGroup.add(new THREE.Mesh(collarSleeveGeo, matteGraphiteMat));

      hourglassRoot.add(rodGroup);
      tieRods.push({
        group: rodGroup,
        basePos,
        scatterVec: new THREE.Vector3(Math.cos(a) * 3.7, (i - 1) * 1.4, Math.sin(a) * 3.1),
        rotAxis: new THREE.Vector3(Math.sin(a), 0.35, -Math.cos(a)).normalize(),
      });
    }

    // --- D. ACCURATE 3-REGIME MATTE VOLCANIC SAND GRAIN PHYSICS (1,500 Instanced Matte Silica Grains!) ---
    // Regime 0: Upper Funnel Surface Grains sliding radially down the conical drainage crater into the orifice
    // Regime 1: Accelerating Free-Fall Orifice Stream (y = y0 - 1/2 g t^2, narrowing via continuity A*v = const)
    // Regime 2: Lower Cone Avalanche Roll Grains cascading down the exact 34-deg slope of the growing lower pile!
    // Regime 3: Interior Sand Body Grains that disperse when the glass chambers shatter on scroll!
    const funnelGrainCount = isMobileGpu ? 90 : 210;
    const streamGrainCount = isMobileGpu ? 140 : 260;
    const avalancheGrainCount = isMobileGpu ? 160 : 330;
    const bodyGrainCount = isMobileGpu ? 320 : 700;
    const totalGrains = funnelGrainCount + streamGrainCount + avalancheGrainCount + bodyGrainCount;

    type GrainRegime = 'funnel' | 'stream' | 'avalanche' | 'body';
    interface PhysicalSandGrain {
      regime: GrainRegime;
      tOffset: number;
      speed: number;
      angle: number;
      radialJitter: number;
      scale: number;
      bodyInUpper: boolean;
      bodyRelY: number;
      bodyRelR: number;
      scatterVec: THREE.Vector3;
      gravityDropVec: THREE.Vector3;
      phase: number;
    }

    const grainGeo = new THREE.DodecahedronGeometry(0.0155, 0); // Natural rounded matte sand grain (not shiny spikes!)
    disposableGeos.push(grainGeo);

    const grainMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xffffff),
      metalness: 0.0,
      roughness: 0.9, // Dry matte mineral silica — zero glitter!
      envMapIntensity: 0.35,
    });

    const sandInstanced = new THREE.InstancedMesh(grainGeo, grainMat, totalGrains);
    sandInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    hourglassRoot.add(sandInstanced);

    const grains: PhysicalSandGrain[] = [];
    const tmpCol = new THREE.Color();

    for (let i = 0; i < totalGrains; i++) {
      let regime: GrainRegime = 'body';
      if (i < funnelGrainCount) regime = 'funnel';
      else if (i < funnelGrainCount + streamGrainCount) regime = 'stream';
      else if (i < funnelGrainCount + streamGrainCount + avalancheGrainCount) regime = 'avalanche';

      // Subtle natural matte volcanic basalt grain variation (#141922 .. #323c4e)
      const shade = rng();
      if (shade > 0.75) tmpCol.setHex(0x2f394a);
      else if (shade > 0.35) tmpCol.setHex(0x1f2633);
      else tmpCol.setHex(0x141922);
      sandInstanced.setColorAt(i, tmpCol);

      const angle = rng() * Math.PI * 2;
      const bodyInUpper = rng() > 0.46;
      const spread = 1.6 + rng() * 4.4;
      const burstAngle = angle + (rng() - 0.5) * 0.65;

      grains.push({
        regime,
        tOffset: rng(),
        speed:
          regime === 'stream'
            ? 0.78 + rng() * 0.24
            : regime === 'avalanche'
            ? 0.48 + rng() * 0.32
            : 0.28 + rng() * 0.22,
        angle,
        radialJitter: (rng() - 0.5) * 2.0,
        scale: 0.65 + rng() * 0.72,
        bodyInUpper,
        bodyRelY: rng(),
        bodyRelR: Math.sqrt(rng()),
        scatterVec: new THREE.Vector3(
          Math.cos(burstAngle) * spread * 1.28,
          (bodyInUpper ? 0.55 : -0.55) + (rng() - 0.5) * 3.2,
          Math.sin(burstAngle) * spread * 1.05
        ),
        // Realistic gravitational downward parabolic pull as sand disperses into open air!
        gravityDropVec: new THREE.Vector3(
          (rng() - 0.5) * 0.7,
          -0.95 - rng() * 1.15,
          (rng() - 0.5) * 0.7
        ),
        phase: rng() * Math.PI * 2,
      });
    }
    if (sandInstanced.instanceColor) {
      sandInstanced.instanceColor.needsUpdate = true;
    }

    // --- E. 95 FINE CLEAR-GLASS SPLINTER FLAKES (Zero glow — pure translucent broken glass slivers!) ---
    const splinterCount = isMobileGpu ? 45 : 95;
    const splinterGeo = new THREE.OctahedronGeometry(0.036, 0);
    splinterGeo.scale(1.8, 0.48, 0.26);
    disposableGeos.push(splinterGeo);

    const splinterMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xdbe7f4),
      metalness: 0.0,
      roughness: 0.08,
      transparent: true,
      opacity: 0.0,
      clearcoat: 1.0,
      envMapIntensity: 1.8,
      depthWrite: false,
    });
    const splintersMesh = new THREE.InstancedMesh(splinterGeo, splinterMat, splinterCount);
    hourglassRoot.add(splintersMesh);

    const splinterData = Array.from({ length: splinterCount }, () => {
      const y0 = (rng() - 0.5) * GLASS_HALF_H * 1.8;
      const th = rng() * Math.PI * 2;
      const r0 = hourglassOuterRadius(y0);
      const dist = 3.0 + rng() * 4.4;
      return {
        base: new THREE.Vector3(Math.cos(th) * r0, y0, Math.sin(th) * r0),
        scatter: new THREE.Vector3(
          Math.cos(th) * dist * 1.32,
          y0 * 1.3 - 0.4 + (rng() - 0.5) * 2.2,
          Math.sin(th) * dist * 1.08
        ),
        rot: new THREE.Vector3((rng() - 0.5) * 9, (rng() - 0.5) * 9, (rng() - 0.5) * 9),
        scale: 0.45 + rng() * 1.15,
      };
    });

    // =========================================================================
    // 3. LIVE PHYSICS, DAYLIGHT REFLECTIONS & SCROLL SHATTER LOOP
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

    let curP = 0;
    let prevP = 0;
    let scrollVelocity = 0;
    let curX = OVERVIEW_STOPS_X[0].v;
    let curY = OVERVIEW_STOPS_Y[0].v;
    let curS = OVERVIEW_STOPS_S[0].v;
    let clockTime = 0;
    let orbitSpin = 0;

    const ENTRY_DUR = 1.65;
    const ENTRY_START_Y = -4.2;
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
        scene.background = new THREE.Color(isLight ? 0xf1f5fb : 0x040711);
        studioBackdropMat.uniforms.uTop.value.setHex(isLight ? 0xf7fafe : 0x060a17);
        studioBackdropMat.uniforms.uBot.value.setHex(isLight ? 0xe4ecf6 : 0x03050c);
      }

      // Smoothly damped scroll progress curP in [0, 1]
      const docEl = document.documentElement;
      const maxScroll = Math.max(1, docEl.scrollHeight - window.innerHeight);
      const rawP = window.scrollY <= 1 ? 0 : clamp(window.scrollY / maxScroll, 0, 1);

      curP += (rawP - curP) * (reduced ? 1 : Math.min(1, dt * 5.8));
      if (rawP === 0 && curP < 0.0006) {
        curP = 0;
      }

      const instantVel = Math.abs(curP - prevP) / Math.max(0.001, dt);
      prevP = curP;
      scrollVelocity += (clamp(instantVel, 0, 2.5) - scrollVelocity) * Math.min(1, dt * 5.0);

      if (!reduced) {
        clockTime += dt;
        orbitSpin += dt * (0.2 + scrollVelocity * 0.32);

        // Advance volume-conserving sand transfer when hourglass is intact!
        if (curP < 0.05) {
          currentFillProgress = 0.16 + ((clockTime * 0.012) % 0.72);
        }
      }

      // Rebuild dynamic upper draining funnel & lower growing 34-deg sand cone as sand transfers!
      if (Math.abs(currentFillProgress - lastBuiltFill) > 0.0025) {
        lastBuiltFill = currentFillProgress;
        const nextSand = buildDynamicSandGeometries(currentFillProgress, latheSegs);
        liveSandState = nextSand.state;
        upperSandMesh.geometry.dispose();
        lowerSandMesh.geometry.dispose();
        upperSandMesh.geometry = nextSand.upperGeo;
        lowerSandMesh.geometry = nextSand.lowerGeo;
      }

      curMouseX += (targetMouseX - curMouseX) * Math.min(1, dt * 4.5);
      curMouseY += (targetMouseY - curMouseY) * Math.min(1, dt * 4.5);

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

      const levitateY = reduced ? 0 : Math.sin(clockTime * 1.05) * 0.05;
      worldGroup.position.set(curX, curY + entryY + levitateY, 0);
      worldGroup.scale.setScalar(curS);

      parallaxGroup.rotation.y = curMouseX * 0.16;
      parallaxGroup.rotation.x = curMouseY * 0.1;

      // Upright architectural tilt when intact so gravity sand stream falls naturally straight down;
      // dynamically tilts and rotates in 3D as it shatters on scroll!
      const shatter = curP;
      hourglassRoot.rotation.z =
        (0.06 + Math.sin(curP * Math.PI) * 0.24) * smoothstep(0, 0.25, curP) +
        (reduced ? 0 : Math.sin(clockTime * 0.65) * 0.025);
      hourglassRoot.rotation.x = 0.11 + Math.sin(curP * Math.PI) * 0.24;
      hourglassRoot.rotation.y = orbitSpin + curP * Math.PI * 1.35;

      // =========================================================================
      // SHATTER & ACCURATE GRANULAR SAND PHYSICS
      // =========================================================================
      const edgeAppear = smoothstep(0.001, 0.022, shatter);
      frostedFractureMat.visible = shatter > 0.001;
      frostedFractureMat.opacity = edgeAppear * 0.86;
      splinterMat.opacity = smoothstep(0.008, 0.05, shatter) * 0.72;

      // 1. Curved Clear-Glass Shards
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
          const bobX = reduced ? 0 : Math.sin(clockTime * 0.9 + sh.phase) * sh.floatAmp * hoverW;
          const bobY = reduced ? 0 : Math.cos(clockTime * 0.78 + sh.phase) * sh.floatAmp * hoverW;

          sh.mesh.position.set(
            sh.basePos.x + sh.scatterVec.x * burst + sh.curlVec.x * curl + bobX,
            sh.basePos.y + sh.scatterVec.y * burst + sh.curlVec.y * curl + bobY,
            sh.basePos.z + sh.scatterVec.z * burst + sh.curlVec.z * curl
          );

          const liveSpin = reduced ? 0 : clockTime * (sh.rotSpeed * 0.1) * hoverW;
          tmpQuat.setFromAxisAngle(sh.rotAxis, burst * sh.rotSpeed + liveSpin);
          sh.mesh.quaternion.copy(tmpQuat);
        }
      }

      // 2. Solid Sand Volumes dissolve seamlessly into the 1,500 individual loose grains on fracture!
      const moundRemain = 1 - smoothstep(0.004, 0.18, shatter);
      upperSandMesh.visible = moundRemain > 0.01;
      lowerSandMesh.visible = moundRemain > 0.01;
      if (moundRemain > 0.01) {
        upperSandMesh.scale.setScalar(moundRemain);
        lowerSandMesh.scale.setScalar(moundRemain);
      }

      // 3. Brushed Aluminum End-Caps & Stainless Tie-Rods
      const capS = 1 - Math.pow(1 - smoothstep(0.035, 0.98, shatter), 2.1);
      topCap.position.set(-0.62 * capS, GLASS_HALF_H + 0.052 + 2.25 * capS, -0.5 * capS);
      topCap.rotation.set(0.6 * capS, 0.38 * capS, -0.5 * capS);

      bottomCap.position.set(0.68 * capS, -(GLASS_HALF_H + 0.052) - 2.25 * capS, 0.42 * capS);
      bottomCap.rotation.set(-0.55 * capS, -0.42 * capS, 0.58 * capS);

      for (const rod of tieRods) {
        rod.group.position.set(
          rod.basePos.x + rod.scatterVec.x * capS,
          rod.basePos.y + rod.scatterVec.y * capS,
          rod.basePos.z + rod.scatterVec.z * capS
        );
        tmpQuat.setFromAxisAngle(rod.rotAxis, capS * 1.65);
        rod.group.quaternion.copy(tmpQuat);
      }

      // 4. ACCURATE 3-REGIME SAND GRAIN SIMULATION + BALLISTIC SHATTER DISPERSION
      const sandBurst = 1 - Math.pow(1 - shatter, 2.05);
      const sandGravityArc = shatter * shatter;
      const st = liveSandState;
      const orificeY = 0.052;
      const dropDistance = Math.max(0.15, orificeY - st.lowerApexY);

      for (let i = 0; i < totalGrains; i++) {
        const g = grains[i];
        let hx = 0;
        let hy = 0;
        let hz = 0;
        let intactVis = 1.0;

        if (g.regime === 'funnel') {
          // Regime 1: Slide radially inward down the conical upper drainage funnel toward the central vortex!
          const tau = (g.tOffset + clockTime * g.speed) % 1;
          // Accelerate slightly as r approaches the central vortex (conservation of radial flux)
          const u = 1 - Math.pow(tau, 1.45); // 1 at outer wall -> 0 at central vortex
          const r = Math.max(0.014, st.upperWallR * u);
          hy = st.upperVortexY + (st.upperWallY - st.upperVortexY) * Math.pow(u, 0.85) + 0.008;
          hx = Math.cos(g.angle) * r;
          hz = Math.sin(g.angle) * r;
        } else if (g.regime === 'stream') {
          // Regime 2: Free-fall gravitational acceleration y(tau) = orificeY - drop * (0.18*tau + 0.82*tau^2)
          // Terminates strictly on the exact live height `st.lowerApexY` of the growing lower sand cone!
          const tau = (g.tOffset + clockTime * g.speed) % 1;
          const kinematicFrac = 0.16 * tau + 0.84 * tau * tau;
          hy = orificeY - dropDistance * kinematicFrac;

          // Vena-contracta stream thinning: faster falling grains narrow into a tight 1.2mm core stream,
          // then flare slightly in the last 4% right as they impact the lower cone apex!
          const impactFlare = smoothstep(0.92, 1.0, tau) * 0.022;
          const streamRadius = 0.018 / Math.sqrt(1 + tau * 5.5) + impactFlare;
          hx = Math.cos(g.angle) * streamRadius * Math.abs(g.radialJitter);
          hz = Math.sin(g.angle) * streamRadius * Math.abs(g.radialJitter);
        } else if (g.regime === 'avalanche') {
          // Regime 3: Cascade radially down the exact 34-degree angle-of-repose slope of the lower sand pile!
          // Starts at cone apex (r = 0, y = lowerApexY) with impact momentum and decelerates under dry friction!
          const tau = (g.tOffset + clockTime * g.speed) % 1;
          const decelFrac = 1 - Math.pow(1 - tau, 2.1); // fast near apex, comes to rest at outer glass wall
          const r = 0.012 + (st.lowerWallR - 0.015) * decelFrac;
          hy = st.lowerApexY - r * REPOSE_SLOPE + 0.008;
          const jitterAng = g.angle + g.radialJitter * 0.08 * decelFrac;
          hx = Math.cos(jitterAng) * r;
          hz = Math.sin(jitterAng) * r;
        } else {
          // Interior chamber body grains: emerge smoothly as the upper/lower solid sand volumes break open!
          if (g.bodyInUpper) {
            hy = 0.07 + g.bodyRelY * Math.max(0.08, st.upperWallY - 0.09);
          } else {
            hy = -1.5 + g.bodyRelY * Math.max(0.08, st.lowerApexY - -1.48);
          }
          const maxR = Math.max(0.025, hourglassInnerRadius(hy) - 0.03) * g.bodyRelR;
          hx = Math.cos(g.angle) * maxR;
          hz = Math.sin(g.angle) * maxR;
          intactVis = smoothstep(0.004, 0.08, shatter);
        }

        if (intactVis <= 0.001) {
          dummy.scale.setScalar(0);
        } else {
          const airDriftX = reduced ? 0 : Math.sin(clockTime * 0.9 + g.phase) * 0.045 * sandBurst;
          const airDriftZ = reduced ? 0 : Math.cos(clockTime * 0.85 + g.phase) * 0.045 * sandBurst;

          dummy.position.set(
            hx + g.scatterVec.x * sandBurst + g.gravityDropVec.x * sandGravityArc + airDriftX,
            hy + g.scatterVec.y * sandBurst + g.gravityDropVec.y * sandGravityArc,
            hz + g.scatterVec.z * sandBurst + g.gravityDropVec.z * sandGravityArc + airDriftZ
          );
          dummy.rotation.set(g.phase + sandBurst * 2.0, g.angle, g.phase);
          dummy.scale.setScalar(g.scale * intactVis);
        }
        dummy.updateMatrix();
        sandInstanced.setMatrixAt(i, dummy.matrix);
      }
      sandInstanced.instanceMatrix.needsUpdate = true;

      // 5. Fine Clear-Glass Splinters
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
            sd.rot.x * spE + clockTime * 0.3 * spE,
            sd.rot.y * spE + clockTime * 0.25 * spE,
            sd.rot.z * spE
          );
          dummy.scale.setScalar(sd.scale * smoothstep(0.002, 0.045, shatter));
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
      sandTex.albedo.dispose();
      sandTex.normal.dispose();
      upperSandMesh.geometry.dispose();
      lowerSandMesh.geometry.dispose();
      studioBackdrop.geometry.dispose();
      studioBackdropMat.dispose();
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
