import React, { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(0.00001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic pseudo-random generator so fracture cracks and shard trajectories
 * look organically chaotic yet stay 100% consistent across frames and mounts.
 */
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
 * High-contrast dark-studio HDR environment map (crisp overhead softboxes, icy-cyan rim light,
 * mint kicker, and deep negative fill) so polished glass faces and raw jagged fracture edges
 * flash realistic photographic reflections as they tumble in 3D.
 */
function createGlassStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x02040a);

  const addSoftbox = (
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

  // Sharp studio key window softboxes (creates bright specular sweeps across tumbling glass faces)
  addSoftbox(16, 7, 0xf7fbff, 4.4, [-8, 11, 10]);
  addSoftbox(4, 15, 0xd8f3ff, 3.8, [11, 5, 7]);
  // Signature Carbon-Mint rim strip light
  addSoftbox(4, 16, 0x5df0a8, 3.3, [-12, -2, -5]);
  // Cool deep-sapphire backlight fill
  addSoftbox(12, 8, 0x4584ff, 2.5, [7, -9, -8]);

  const rt = pmrem.fromScene(envScene, 0.03);
  pmrem.dispose();
  return rt.texture;
}

/**
 * Renders a high-DPI luxury skeleton-chronometer sapphire dial texture.
 * Because every broken glass shard's UVs are mapped to its exact intact clock-face coordinates,
 * each tumbling shard literally carries its fractured piece of the numerals, minute ticks, and sub-dials!
 */
function createCrystalClockDialTexture(maxAnisotropy: number, isMobile: boolean): THREE.CanvasTexture {
  const S = isMobile ? 512 : 1024;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  const scale = S / 1024;

  ctx.clearRect(0, 0, S, S);
  ctx.save();
  ctx.scale(scale, scale);

  const cx = 512;
  const cy = 512;
  const R = 486;

  // Subtle smoked-sapphire radial vignette tint (clearer in center to reveal skeleton gears, deeper at chapter ring)
  const bgGrad = ctx.createRadialGradient(cx, cy, 70, cx, cy, R);
  bgGrad.addColorStop(0.0, 'rgba(8, 15, 32, 0.14)');
  bgGrad.addColorStop(0.55, 'rgba(9, 17, 36, 0.34)');
  bgGrad.addColorStop(0.84, 'rgba(11, 20, 42, 0.62)');
  bgGrad.addColorStop(1.0, 'rgba(6, 12, 26, 0.78)');
  ctx.fillStyle = bgGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill();

  // Fine concentric watchmaker guilloche hairlines
  [468, 430, 358, 224, 148].forEach((rad, i) => {
    ctx.strokeStyle = i === 1 ? 'rgba(93, 240, 168, 0.32)' : 'rgba(180, 205, 250, 0.18)';
    ctx.lineWidth = i === 1 ? 1.8 : 1.1;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Crosshair horology axes
  ctx.strokeStyle = 'rgba(165, 195, 245, 0.13)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - 340, cy);
  ctx.lineTo(cx - 80, cy);
  ctx.moveTo(cx + 80, cy);
  ctx.lineTo(cx + 340, cy);
  ctx.moveTo(cx, cy - 340);
  ctx.lineTo(cx, cy - 80);
  ctx.moveTo(cx, cy + 80);
  ctx.lineTo(cx, cy + 340);
  ctx.stroke();

  // 60 Precision Minute / Second Chapter Ring Ticks + 300 1/5th-Second Micro-Ticks
  for (let i = 0; i < 300; i++) {
    const ang = (i / 300) * Math.PI * 2 - Math.PI / 2;
    const isHour = i % 25 === 0;
    const isMinute = i % 5 === 0;

    const rOuter = 464;
    const rInner = isHour ? 426 : isMinute ? 442 : 454;

    ctx.strokeStyle = isHour
      ? '#f3f7ff'
      : isMinute
      ? 'rgba(215, 230, 255, 0.78)'
      : 'rgba(155, 182, 230, 0.28)';
    ctx.lineWidth = isHour ? 3.6 : isMinute ? 1.8 : 0.9;

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * rInner, cy + Math.sin(ang) * rInner);
    ctx.lineTo(cx + Math.cos(ang) * rOuter, cy + Math.sin(ang) * rOuter);
    ctx.stroke();
  }

  // Glowing Mint 5-Minute Luminescent Pips around outer chapter ring
  for (let h = 0; h < 12; h++) {
    const ang = (h / 12) * Math.PI * 2 - Math.PI / 2;
    const px = cx + Math.cos(ang) * 476;
    const py = cy + Math.sin(ang) * 476;
    ctx.save();
    ctx.fillStyle = '#5df0a8';
    ctx.shadowColor = '#5df0a8';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(px, py, h % 3 === 0 ? 4.5 : 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Crisp Architectural Numerals (12, 01..11) etched into the sapphire crystal
  // Note: Canvas Y goes downward, while 3D world +Y goes upward (v = 1 at +Y),
  // and CanvasTexture has flipY = true by default, so top of canvas (y < 512) maps to +Y (12 o'clock)!
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let h = 1; h <= 12; h++) {
    const ang = (h / 12) * Math.PI * 2 - Math.PI / 2;
    const isCardinal = h % 3 === 0;
    const rNum = 390;
    const nx = cx + Math.cos(ang) * rNum;
    const ny = cy + Math.sin(ang) * rNum;

    ctx.font = isCardinal
      ? '800 34px "Inter", system-ui, sans-serif'
      : '600 20px "JetBrains Mono", monospace';
    ctx.fillStyle = isCardinal ? '#f5f8ff' : 'rgba(200, 218, 250, 0.78)';
    const label = isCardinal ? String(h) : String(h).padStart(2, '0');
    ctx.fillText(label, nx, ny);
  }

  // Upper Dial Signature Branding
  ctx.font = '800 17px "Inter", sans-serif';
  ctx.fillStyle = 'rgba(243, 246, 255, 0.9)';
  ctx.fillText('C A R B O N   O S', cx, cy - 178);

  ctx.font = '600 11.5px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(93, 240, 168, 0.88)';
  ctx.fillText('CHRONOMETRE // SAPPHIRE', cx, cy - 154);

  // 6-O'Clock Recessed Chronograph Sub-Dial
  const subY = cy + 166;
  ctx.strokeStyle = 'rgba(155, 185, 240, 0.34)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, subY, 68, 0, Math.PI * 2);
  ctx.stroke();

  for (let s = 0; s < 24; s++) {
    const a = (s / 24) * Math.PI * 2 - Math.PI / 2;
    const r0 = s % 6 === 0 ? 54 : 60;
    ctx.strokeStyle = s % 6 === 0 ? '#5df0a8' : 'rgba(180, 205, 250, 0.38)';
    ctx.lineWidth = s % 6 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, subY + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * 66, subY + Math.sin(a) * 66);
    ctx.stroke();
  }
  ctx.font = '700 10.5px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(185, 205, 242, 0.72)';
  ctx.fillText('FOCUS · 25', cx, subY + 24);

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

interface ShardData {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  scatterVec: THREE.Vector3;
  curlVec: THREE.Vector3;
  rotAxis: THREE.Vector3;
  rotSpeed: number;
  delay: number;
  floatPhase: number;
  floatAmp: number;
}

/**
 * Generates a 100% watertight, zero-gap spiderweb glass fracture decomposition of a circular crystal disk
 * around an off-center impact point `(ix, iy)`.
 * Every interior crack vertex is shared identically by neighboring polygons so at `shatter = 0`,
 * the 64+ shards lock together into a completely seamless sheet of unbroken sapphire glass!
 */
function buildSpiderwebCrystalShards(
  radius: number,
  thickness: number,
  zBase: number,
  impactX: number,
  impactY: number,
  numRays: number,
  ringFractions: number[],
  faceMat: THREE.Material,
  edgeMat: THREE.Material,
  rng: () => number,
  uvRadius: number
): { shards: ShardData[]; geometries: THREE.BufferGeometry[] } {
  const shards: ShardData[] = [];
  const geometries: THREE.BufferGeometry[] = [];

  // 1. Irregular radial ray angles around 0..2*PI
  const baseAngles: number[] = [];
  for (let j = 0; j < numRays; j++) {
    const jitter = (rng() - 0.5) * ((Math.PI * 2) / numRays) * 0.52;
    baseAngles.push((j / numRays) * Math.PI * 2 + jitter);
  }
  baseAngles.sort((a, b) => a - b);

  // 2. Build concentric fracture ring vertices V[ringIdx][rayIdx]
  // Ring 0 is the single impact point (impactX, impactY).
  // Outer ring (last) lies strictly on the circle of `radius` so outer perimeter is round!
  const numRings = ringFractions.length;
  const grid: Array<Array<[number, number]>> = [];

  for (let k = 0; k < numRings; k++) {
    const frac = ringFractions[k];
    const isOuter = k === numRings - 1;
    const row: Array<[number, number]> = [];

    for (let j = 0; j < numRays; j++) {
      const ang = baseAngles[j] + (isOuter ? 0 : (rng() - 0.5) * 0.11);
      // Distance from impact point to circle boundary along ray direction `ang`
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      // Solve |(impact + t * d)|^2 = radius^2 => t^2 + 2*(impact.d)*t + (|impact|^2 - R^2) = 0
      const b = 2 * (impactX * dx + impactY * dy);
      const c = impactX * impactX + impactY * impactY - radius * radius;
      const tMax = (-b + Math.sqrt(Math.max(0.001, b * b - 4 * c))) / 2;

      const rFrac = isOuter ? 1.0 : clamp(frac * (0.86 + rng() * 0.28), 0.06, 0.94);
      const t = tMax * rFrac;
      row.push([impactX + dx * t, impactY + dy * t]);
    }
    grid.push(row);
  }

  // Helper to convert a 2D polygon in clock-face coordinates into an extruded 3D glass shard mesh
  const emitPolygonShard = (pts: Array<[number, number]>, ringTier: number) => {
    let cx = 0;
    let cy = 0;
    for (const [px, py] of pts) {
      cx += px;
      cy += py;
    }
    cx /= pts.length;
    cy /= pts.length;

    const shape = new THREE.Shape();
    pts.forEach(([px, py], idx) => {
      const lx = px - cx;
      const ly = py - cy;
      if (idx === 0) shape.moveTo(lx, ly);
      else shape.lineTo(lx, ly);
    });
    shape.closePath();

    // bevelEnabled: false guarantees vertex-for-vertex watertight fit at shatter = 0!
    // Group 0 = front/back polished sapphire faces; Group 1 = frosted raw glass fracture walls!
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: thickness,
      bevelEnabled: false,
      curveSegments: 1,
    });
    geo.translate(0, 0, -thickness / 2);

    // Map UVs strictly to original intact clock-face coordinates so dial numerals fracture accurately!
    const posAttr = geo.attributes.position;
    const uvAttr = geo.attributes.uv;
    for (let v = 0; v < posAttr.count; v++) {
      const wx = posAttr.getX(v) + cx;
      const wy = posAttr.getY(v) + cy;
      uvAttr.setXY(v, wx / (2 * uvRadius) + 0.5, wy / (2 * uvRadius) + 0.5);
    }
    uvAttr.needsUpdate = true;
    geometries.push(geo);

    const mesh = new THREE.Mesh(geo, [faceMat, edgeMat]);
    const basePos = new THREE.Vector3(cx, cy, zBase);
    mesh.position.copy(basePos);

    // Compute realistic radial blast + zero-gravity scatter vector across the whole screen
    const fromImpact = new THREE.Vector2(cx - impactX, cy - impactY);
    const distFromImpact = Math.max(0.08, fromImpact.length());
    const dir2 = fromImpact.normalize();

    // Inner shards near impact burst forward/faster; outer shards fling wide across left/right viewport margins!
    const spreadMag = 2.6 + rng() * 3.8 + ringTier * 0.55;
    const zScatter = (rng() - 0.38) * 3.8 + (1 - ringTier / numRings) * 1.1;

    const scatterVec = new THREE.Vector3(
      dir2.x * spreadMag * 1.32 + (rng() - 0.5) * 1.1,
      dir2.y * spreadMag * 0.92 + (rng() - 0.5) * 0.9,
      zScatter
    );

    // Secondary swirling curl offset as shards drift further out
    const curlVec = new THREE.Vector3(
      -dir2.y * (0.7 + rng() * 1.3),
      dir2.x * (0.7 + rng() * 1.3) - 0.35,
      (rng() - 0.5) * 1.2
    );

    const rotAxis = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
    const rotSpeed = (1.6 + rng() * 3.4) * (rng() > 0.5 ? 1 : -1);

    // Crack propagation wave: inner impact shards break at delay ~0.0, outer ring shards ~0.04
    const delay = clamp((distFromImpact / (radius * 1.3)) * 0.045, 0, 0.05);

    shards.push({
      mesh,
      basePos,
      scatterVec,
      curlVec,
      rotAxis,
      rotSpeed,
      delay,
      floatPhase: rng() * Math.PI * 2,
      floatAmp: 0.03 + rng() * 0.055,
    });
  };

  // Emit inner needle shards radiating directly from the impact epicenter
  for (let j = 0; j < numRays; j++) {
    const jNext = (j + 1) % numRays;
    emitPolygonShard([[impactX, impactY], grid[0][j], grid[0][jNext]], 0);
  }

  // Emit mid & outer polygonal shards (splitting ~55% of quads diagonally into sharp glass triangles/splinters)
  for (let k = 0; k < numRings - 1; k++) {
    const isOuterBand = k === numRings - 2;
    for (let j = 0; j < numRays; j++) {
      const jNext = (j + 1) % numRays;
      const p00 = grid[k][j];
      const p01 = grid[k][jNext];
      const p11 = grid[k + 1][jNext];
      const p10 = grid[k + 1][j];

      if (isOuterBand) {
        // Subdivide outer arc edge along shortest circle-perimeter arc so outer clock silhouette is smoothly round!
        const a0 = Math.atan2(p10[1], p10[0]);
        const a1 = Math.atan2(p11[1], p11[0]);
        let delta = a1 - a0;
        while (delta <= -Math.PI) delta += Math.PI * 2;
        while (delta > Math.PI) delta -= Math.PI * 2;
        const pArc1: [number, number] = [
          Math.cos(a0 + delta * 0.33) * radius,
          Math.sin(a0 + delta * 0.33) * radius,
        ];
        const pArc2: [number, number] = [
          Math.cos(a0 + delta * 0.67) * radius,
          Math.sin(a0 + delta * 0.67) * radius,
        ];

        if (rng() > 0.42) {
          emitPolygonShard([p00, p01, pArc2, pArc1, p10], k + 1);
          emitPolygonShard([p01, p11, pArc2], k + 1);
        } else {
          emitPolygonShard([p00, p01, p11, pArc2, pArc1, p10], k + 1);
        }
      } else if (rng() > 0.45) {
        // Diagonal fracture split into 2 razor-sharp triangular glass shards
        emitPolygonShard([p00, p01, p11], k + 1);
        emitPolygonShard([p00, p11, p10], k + 1);
      } else {
        emitPolygonShard([p00, p01, p11, p10], k + 1);
      }
    }
  }

  return { shards, geometries };
}

/**
 * Builds 16 fractured CNC-machined outer watch-case bezel arc segments that lock into a
 * seamless circular ring at `shatter = 0` and break apart into heavy curved metal/glass arcs on scroll!
 */
function buildSegmentedBezelCase(
  innerR: number,
  outerR: number,
  thickness: number,
  numSegments: number,
  bezelMat: THREE.Material,
  markerMat: THREE.Material,
  rng: () => number
): { shards: ShardData[]; geometries: THREE.BufferGeometry[] } {
  const shards: ShardData[] = [];
  const geometries: THREE.BufferGeometry[] = [];

  const angles: number[] = [];
  for (let i = 0; i < numSegments; i++) {
    angles.push((i / numSegments) * Math.PI * 2 + (rng() - 0.5) * 0.08);
  }
  angles.sort((a, b) => a - b);

  const subArcSteps = 5;

  for (let i = 0; i < numSegments; i++) {
    const aStart = angles[i];
    let aEnd = angles[(i + 1) % numSegments];
    if (aEnd <= aStart) aEnd += Math.PI * 2;

    const pts: Array<[number, number]> = [];
    for (let s = 0; s <= subArcSteps; s++) {
      const a = aStart + ((aEnd - aStart) * s) / subArcSteps;
      pts.push([Math.cos(a) * outerR, Math.sin(a) * outerR]);
    }
    for (let s = subArcSteps; s >= 0; s--) {
      const a = aStart + ((aEnd - aStart) * s) / subArcSteps;
      pts.push([Math.cos(a) * innerR, Math.sin(a) * innerR]);
    }

    let cx = 0;
    let cy = 0;
    for (const [px, py] of pts) {
      cx += px;
      cy += py;
    }
    cx /= pts.length;
    cy /= pts.length;

    const shape = new THREE.Shape();
    pts.forEach(([px, py], idx) => {
      if (idx === 0) shape.moveTo(px - cx, py - cy);
      else shape.lineTo(px - cx, py - cy);
    });
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: thickness,
      bevelEnabled: false,
      curveSegments: 1,
    });
    geo.translate(0, 0, -thickness / 2);
    geometries.push(geo);

    const segMesh = new THREE.Mesh(geo, bezelMat);

    // Attach any 12-hour applied baton lugs that fall within this bezel arc segment
    for (let h = 0; h < 12; h++) {
      let hAng = (h / 12) * Math.PI * 2;
      if (hAng < aStart) hAng += Math.PI * 2;
      if (hAng >= aStart && hAng < aEnd) {
        const lugGeo = new THREE.BoxGeometry(h % 3 === 0 ? 0.055 : 0.032, 0.13, thickness + 0.03);
        geometries.push(lugGeo);
        const lug = new THREE.Mesh(lugGeo, markerMat);
        const rMid = (innerR + outerR) * 0.5 - 0.02;
        lug.position.set(Math.cos(hAng) * rMid - cx, Math.sin(hAng) * rMid - cy, 0.01);
        lug.rotation.z = hAng - Math.PI / 2;
        segMesh.add(lug);
      }
    }

    const basePos = new THREE.Vector3(cx, cy, 0);
    segMesh.position.copy(basePos);

    const aMid = (aStart + aEnd) * 0.5;
    const radialDir = new THREE.Vector2(Math.cos(aMid), Math.sin(aMid));
    const spread = 3.2 + rng() * 2.8;

    shards.push({
      mesh: segMesh,
      basePos,
      scatterVec: new THREE.Vector3(
        radialDir.x * spread * 1.28,
        radialDir.y * spread * 0.92,
        (rng() - 0.55) * 3.1
      ),
      curlVec: new THREE.Vector3(-radialDir.y * 0.9, radialDir.x * 0.9, (rng() - 0.5) * 0.8),
      rotAxis: new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(),
      rotSpeed: (1.1 + rng() * 2.1) * (rng() > 0.5 ? 1 : -1),
      delay: 0.035 + rng() * 0.03,
      floatPhase: rng() * Math.PI * 2,
      floatAmp: 0.025 + rng() * 0.04,
    });
  }

  return { shards, geometries };
}

/**
 * Builds a precision skeletonized horology gear wheel with machined spokes and outer teeth.
 */
function createSkeletonGearGeometry(
  radius: number,
  teeth: number,
  thickness: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const innerRim = radius * 0.78;
  const toothH = radius * 0.09;
  const steps = teeth * 4;

  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const mod = i % 4;
    const r = mod === 1 || mod === 2 ? radius + toothH : radius;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  // 5 skeletonized triangular cutouts between spokes
  const spokes = 5;
  const hubR = radius * 0.24;
  for (let s = 0; s < spokes; s++) {
    const a0 = (s / spokes) * Math.PI * 2 + 0.14;
    const a1 = ((s + 1) / spokes) * Math.PI * 2 - 0.14;
    if (a1 <= a0) continue;
    const hole = new THREE.Path();
    hole.moveTo(Math.cos(a0) * hubR, Math.sin(a0) * hubR);
    hole.lineTo(Math.cos(a0) * innerRim, Math.sin(a0) * innerRim);
    const aMid = (a0 + a1) * 0.5;
    hole.lineTo(Math.cos(aMid) * innerRim, Math.sin(aMid) * innerRim);
    hole.lineTo(Math.cos(a1) * innerRim, Math.sin(a1) * innerRim);
    hole.lineTo(Math.cos(a1) * hubR, Math.sin(a1) * hubR);
    hole.closePath();
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 1,
  });
  geo.translate(0, 0, -thickness / 2);
  return geo;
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
    renderer.toneMappingExposure = 1.22;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x03050c);

    const studioEnv = createGlassStudioEnvironment(renderer);
    scene.environment = studioEnv;

    const camera = new THREE.PerspectiveCamera(36, initW / initH, 0.1, 200);
    camera.position.set(0, 0, 9.4);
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
        0.26, // diamond specular glint & crack-ignition glow
        0.44,
        1.02
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    // Studio Lighting for Glass Refraction, Bevel Glints & Metallic Horology
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.35);
    keyLight.position.set(-6, 8, 9);
    scene.add(keyLight);

    const iceRimLight = new THREE.DirectionalLight(0xc9f4ff, 1.75);
    iceRimLight.position.set(8, 5, -5);
    scene.add(iceRimLight);

    const mintAccentLight = new THREE.DirectionalLight(0x5df0a8, 1.35);
    mintAccentLight.position.set(-7, -5, 6);
    scene.add(mintAccentLight);

    // =========================================================================
    // 1. DEEP-SPACE AMBIENT STARFIELD
    // =========================================================================
    const starCount = isMobileGpu ? 450 : 950;
    const starPos = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const rng = mulberry32(20261215);

    for (let i = 0; i < starCount; i++) {
      const u = rng();
      const v = rng();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const r = 68 + rng() * 24;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPos[i * 3 + 2] = r * Math.cos(phi);

      const tint = rng();
      const c =
        tint > 0.85
          ? new THREE.Color(0x88f5c4)
          : tint > 0.6
          ? new THREE.Color(0xa6c8ff)
          : new THREE.Color(0xe0eaff);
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
      opacity: 0.68,
      depthWrite: false,
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    // =========================================================================
    // 2. SAPPHIRE GLASS, RAW FRACTURE EDGE & WATCHMAKER METALS
    // =========================================================================
    const maxAniso = Math.min(isMobileGpu ? 2 : 8, renderer.capabilities.getMaxAnisotropy());
    const clockDialTex = createCrystalClockDialTexture(maxAniso, isMobileGpu);

    // Group 0: Polished Smoked-Sapphire Crystal Face (carries the fractured clock dial markings!)
    const frontCrystalFaceMat = new THREE.MeshPhysicalMaterial({
      map: clockDialTex,
      color: new THREE.Color(0xdbeaff),
      metalness: 0.04,
      roughness: 0.025,
      transparent: true,
      opacity: 0.86,
      clearcoat: 1.0,
      clearcoatRoughness: 0.015,
      reflectivity: 1.0,
      ior: 1.77, // Sapphire optical index
      envMapIntensity: 2.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Back Exhibition Sapphire Crystal Face (clear smoked glass without dial numerals)
    const backCrystalFaceMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x13223b),
      metalness: 0.05,
      roughness: 0.03,
      transparent: true,
      opacity: 0.52,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      ior: 1.77,
      envMapIntensity: 2.4,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Group 1: Raw Frosted Glass Fracture Walls!
    // Invisible at shatter = 0 (so intact crystal has ZERO internal seam lines!),
    // then flashes icy-mint on impact and gleams like real snapped tempered glass edges!
    const fractureEdgeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xe6f9ff),
      metalness: 0.12,
      roughness: 0.16,
      transparent: true,
      opacity: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 3.4,
      emissive: new THREE.Color(0x5df0a8),
      emissiveIntensity: 0.0,
      depthWrite: false,
    });

    const brushedTitaniumCaseMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x1b2436),
      metalness: 0.93,
      roughness: 0.22,
      clearcoat: 0.5,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.7,
    });

    const rhodiumSilverMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xd7e2f4),
      metalness: 0.97,
      roughness: 0.14,
      envMapIntensity: 2.1,
    });

    const warmGoldGearMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xe5c185),
      metalness: 0.94,
      roughness: 0.2,
      envMapIntensity: 1.8,
    });

    const lumeMintMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x5df0a8),
      emissive: new THREE.Color(0x5df0a8),
      emissiveIntensity: 2.5,
      roughness: 0.18,
    });

    // =========================================================================
    // 3. ASSEMBLE THE SHATTERING SKELETON GLASS CHRONOMETER
    // =========================================================================
    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    // Subtle atmospheric backlight behind the intact clock (fades gracefully as clock scatters wide)
    const haloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColA: { value: new THREE.Color(0x183d86) },
        uColB: { value: new THREE.Color(0x18734f) },
        uOpacity: { value: 0.38 },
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
          float a = pow(clamp(1.0 - d, 0.0, 1.0), 3.0) * uOpacity;
          vec3 c = mix(uColB, uColA, smoothstep(0.1, 0.85, d));
          gl_FragColor = vec4(c * a, a);
        }
      `,
    });
    const haloPlane = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 7.0), haloMat);
    haloPlane.position.z = -1.2;
    worldGroup.add(haloPlane);

    const clockRoot = new THREE.Group();
    worldGroup.add(clockRoot);

    const impactLight = new THREE.PointLight(0x7affc6, 2.2, 9, 1.5);
    impactLight.position.set(0.32, -0.22, 0.35);
    clockRoot.add(impactLight);

    const disposableGeos: THREE.BufferGeometry[] = [];
    const allShards: ShardData[] = [];

    const CLOCK_R = 1.82;

    // --- A. FRONT SMOKED-SAPPHIRE DIAL CRYSTAL (~72 Seamless Spiderweb Glass Shards) ---
    const frontBuild = buildSpiderwebCrystalShards(
      CLOCK_R,
      0.088, // substantial 3D crystal thickness so fracture edges gleam!
      0.16,  // front crystal plane Z
      0.34,  // off-center impact point X (near 4 o'clock for dramatic asymmetric spiderweb!)
      -0.24, // off-center impact point Y
      isMobileGpu ? 12 : 16,
      [0.18, 0.42, 0.71, 1.0],
      frontCrystalFaceMat,
      fractureEdgeMat,
      rng,
      CLOCK_R
    );
    frontBuild.shards.forEach((s) => {
      s.mesh.renderOrder = 6;
      clockRoot.add(s.mesh);
      allShards.push(s);
    });
    disposableGeos.push(...frontBuild.geometries);

    // --- B. BACK EXHIBITION SAPPHIRE CRYSTAL (~24 Deeper Glass Shards for Full 3D Depth) ---
    const backBuild = buildSpiderwebCrystalShards(
      CLOCK_R * 0.96,
      0.065,
      -0.16, // exhibition caseback plane Z
      -0.25,
      0.2,
      isMobileGpu ? 8 : 10,
      [0.44, 1.0],
      backCrystalFaceMat,
      fractureEdgeMat,
      rng,
      CLOCK_R
    );
    backBuild.shards.forEach((s) => {
      s.mesh.renderOrder = 2;
      // Push back-crystal shards slightly deeper in -Z on scatter for rich multi-plane parallax
      s.scatterVec.z -= 1.1;
      clockRoot.add(s.mesh);
      allShards.push(s);
    });
    disposableGeos.push(...backBuild.geometries);

    // --- C. 16 FRACTURED BRUSHED-TITANIUM OUTER BEZEL CASE SEGMENTS ---
    const bezelBuild = buildSegmentedBezelCase(
      CLOCK_R - 0.03,
      CLOCK_R + 0.17,
      0.36,
      isMobileGpu ? 12 : 16,
      brushedTitaniumCaseMat,
      rhodiumSilverMat,
      rng
    );
    bezelBuild.shards.forEach((s) => {
      clockRoot.add(s.mesh);
      allShards.push(s);
    });
    disposableGeos.push(...bezelBuild.geometries);

    // --- D. EXPOSED SKELETON MECHANICAL MOVEMENT GEARS (Separate & Float in Zero-G on Shatter!) ---
    const mainGearGeo = createSkeletonGearGeometry(0.76, 36, 0.042);
    const secGearGeo = createSkeletonGearGeometry(0.46, 24, 0.04);
    const balanceWheelGeo = createSkeletonGearGeometry(0.38, 18, 0.035);
    disposableGeos.push(mainGearGeo, secGearGeo, balanceWheelGeo);

    const mainGear = new THREE.Mesh(mainGearGeo, rhodiumSilverMat);
    const secGear = new THREE.Mesh(secGearGeo, warmGoldGearMat);
    const balanceWheel = new THREE.Mesh(balanceWheelGeo, warmGoldGearMat);

    const gearSpecs = [
      {
        mesh: mainGear,
        base: new THREE.Vector3(0, 0, -0.03),
        scatter: new THREE.Vector3(-1.35, 0.85, -1.6),
        axis: new THREE.Vector3(0.4, 0.7, 0.2).normalize(),
        spinRate: 0.08,
      },
      {
        mesh: secGear,
        base: new THREE.Vector3(0.62, 0.56, -0.07),
        scatter: new THREE.Vector3(1.95, 1.35, -1.2),
        axis: new THREE.Vector3(-0.6, 0.4, 0.5).normalize(),
        spinRate: -0.18,
      },
      {
        mesh: balanceWheel,
        base: new THREE.Vector3(-0.58, -0.52, -0.06),
        scatter: new THREE.Vector3(-2.1, -1.25, -0.9),
        axis: new THREE.Vector3(0.5, -0.5, 0.4).normalize(),
        spinRate: 2.4, // rapid oscillating balance escapement
      },
    ];
    gearSpecs.forEach((g) => {
      g.mesh.position.copy(g.base);
      clockRoot.add(g.mesh);
    });

    // --- E. LIVE REAL-TIME TICKING CLOCK HANDS (Detach & Float Amidst Shards on Scroll!) ---
    const createWatchHand = (
      length: number,
      tail: number,
      width: number,
      zPos: number,
      bodyMat: THREE.Material,
      hasLumeStrip: boolean
    ) => {
      const handGroup = new THREE.Group();
      handGroup.position.set(0, 0, zPos);

      // Tapered Dauphine sword hand blade
      const shape = new THREE.Shape();
      shape.moveTo(-width * 0.55, -tail);
      shape.lineTo(width * 0.55, -tail);
      shape.lineTo(width * 0.5, length * 0.72);
      shape.lineTo(0, length);
      shape.lineTo(-width * 0.5, length * 0.72);
      shape.closePath();

      const bladeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: false });
      bladeGeo.translate(0, 0, -0.011);
      disposableGeos.push(bladeGeo);

      const blade = new THREE.Mesh(bladeGeo, bodyMat);
      handGroup.add(blade);

      if (hasLumeStrip) {
        const lumeGeo = new THREE.BoxGeometry(width * 0.34, length * 0.56, 0.026);
        disposableGeos.push(lumeGeo);
        const lume = new THREE.Mesh(lumeGeo, lumeMintMat);
        lume.position.set(0, length * 0.36, 0);
        handGroup.add(lume);
      }

      const capGeo = new THREE.CylinderGeometry(width * 1.15, width * 1.15, 0.036, 16);
      capGeo.rotateX(Math.PI / 2);
      disposableGeos.push(capGeo);
      handGroup.add(new THREE.Mesh(capGeo, bodyMat));

      clockRoot.add(handGroup);
      return handGroup;
    };

    const hourHand = createWatchHand(0.96, 0.18, 0.082, 0.04, rhodiumSilverMat, true);
    const minuteHand = createWatchHand(1.42, 0.24, 0.058, 0.075, rhodiumSilverMat, true);
    const secondHand = createWatchHand(1.56, 0.36, 0.024, 0.105, lumeMintMat, false);

    // --- F. 130 INSTANCED RAZOR-SHARP MICRO-GLASS SPLINTERS (1 Draw Call!) ---
    const splinterCount = isMobileGpu ? 65 : 140;
    const splinterGeo = new THREE.OctahedronGeometry(0.036, 0);
    splinterGeo.scale(1.6, 0.55, 0.28); // sharp elongated glass flake
    disposableGeos.push(splinterGeo);

    const splinterMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xeaf8ff),
      metalness: 0.1,
      roughness: 0.05,
      transparent: true,
      opacity: 0.0,
      clearcoat: 1.0,
      envMapIntensity: 3.2,
      depthWrite: false,
    });
    const splintersInstanced = new THREE.InstancedMesh(splinterGeo, splinterMat, splinterCount);
    clockRoot.add(splintersInstanced);

    const splinterSpecs = Array.from({ length: splinterCount }, () => {
      const ang = rng() * Math.PI * 2;
      const r0 = rng() * CLOCK_R * 0.95;
      const bx = Math.cos(ang) * r0;
      const by = Math.sin(ang) * r0;
      const burstDir = new THREE.Vector2(bx - 0.34, by + 0.24).normalize();
      const dist = 3.0 + rng() * 4.8;
      return {
        base: new THREE.Vector3(bx, by, 0.14),
        scatter: new THREE.Vector3(
          burstDir.x * dist * 1.35 + (rng() - 0.5) * 1.6,
          burstDir.y * dist * 0.95 + (rng() - 0.5) * 1.4,
          (rng() - 0.35) * 4.4
        ),
        rotSpeed: new THREE.Vector3(
          (rng() - 0.5) * 9,
          (rng() - 0.5) * 9,
          (rng() - 0.5) * 9
        ),
        scale: 0.45 + rng() * 1.25,
        phase: rng() * Math.PI * 2,
      };
    });

    // =========================================================================
    // 4. TIME-REVERSAL SHATTER & REASSEMBLY SCROLL LOOP
    // =========================================================================
    const prefersReduced =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.getAttribute('data-reduced-motion') === 'true';

    let curP = 0;
    let clockTime = 0;

    const ENTRY_DUR = 1.65;
    const ENTRY_START_Y = -4.2;
    let entryElapsed = prefersReduced ? ENTRY_DUR : 0;

    const dummyObj = new THREE.Object3D();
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

      // Smoothly damped scroll progress curP in [0, 1]
      // Rewinds deterministically back to 0.0000 when user scrolls back to top!
      const docEl = document.documentElement;
      const maxScroll = Math.max(1, docEl.scrollHeight - window.innerHeight);
      const rawScrollP = window.scrollY <= 1 ? 0 : clamp(window.scrollY / maxScroll, 0, 1);

      curP += (rawScrollP - curP) * (reduced ? 1 : Math.min(1, dt * 6.0));
      if (rawScrollP === 0 && curP < 0.0006) {
        curP = 0; // Snap dead-flush at top so all 72 glass shards lock 100% seamlessly!
      }

      if (!reduced) {
        clockTime += dt;
      }

      let entryY = 0;
      if (entryElapsed < ENTRY_DUR) {
        entryElapsed = Math.min(ENTRY_DUR, entryElapsed + dt);
        const t = entryElapsed / ENTRY_DUR;
        const eased = 1 - Math.pow(1 - t, 3);
        entryY = ENTRY_START_Y * (1 - eased);
      }

      const isOverview = isOverviewRef.current;
      const sideScale = clamp(window.innerWidth / 1280, 0.5, 1.0);

      // Position & Scale of the Clock Center:
      // - On Home (/): starts monumental in lower-hero (x=0, y=-1.82), rises into full-viewport center as shards scatter around the screen!
      // - On Inner Tabs: poised cleanly on the side margin at top (x=2.75), expanding across the screen as you scroll down!
      const baseX = isOverview ? Math.sin(curP * Math.PI * 1.4) * 0.45 : (1 - smoothstep(0, 0.35, curP)) * 2.75 * sideScale;
      const baseY = isOverview ? -1.82 + smoothstep(0, 0.38, curP) * 1.92 : 0.15;
      const baseScale = isOverview
        ? 1.24 - smoothstep(0, 0.4, curP) * 0.16
        : 0.88 + smoothstep(0, 0.4, curP) * 0.14;

      const idleFloatY = reduced ? 0 : Math.sin(clockTime * 1.05) * 0.04 * (1 - curP * 0.5);
      worldGroup.position.set(baseX, baseY + entryY + idleFloatY, 0);
      worldGroup.scale.setScalar(baseScale);

      // Subtle studio perspective tilt on the whole clock & shard field
      const idleTiltY = reduced ? 0 : Math.sin(clockTime * 0.55) * 0.08;
      const idleTiltX = reduced ? 0 : Math.cos(clockTime * 0.45) * 0.04;
      clockRoot.rotation.x = -0.18 + Math.sin(curP * Math.PI) * 0.16 + idleTiltX;
      clockRoot.rotation.y = 0.22 - curP * 0.58 + idleTiltY;

      // --- SHATTER PARAMETER & FRACTURE EDGE FLASH ---
      // Ignites immediately on scroll, opening cracks first (0..0.08) then scattering wide across viewport (0.08..1.0)
      const shatter = curP;

      // At shatter === 0: fracture walls are 100% invisible so crystal is one seamless unbroken pane!
      // At shatter 0.01..0.12: brief emerald-ice fracture ignition flash, then crisp frosted white glass edge!
      const edgeVis = smoothstep(0.001, 0.022, shatter);
      const impactFlash = smoothstep(0.001, 0.03, shatter) * (1 - smoothstep(0.03, 0.22, shatter));
      fractureEdgeMat.opacity = edgeVis * 0.92;
      fractureEdgeMat.emissiveIntensity = impactFlash * 2.8 + edgeVis * 0.18;
      splinterMat.opacity = smoothstep(0.01, 0.06, shatter) * 0.88;
      haloMat.uniforms.uOpacity.value = 0.38 * (1 - smoothstep(0.05, 0.55, shatter) * 0.55);
      impactLight.intensity = 2.0 + impactFlash * 7.5;

      // --- ANIMATE EVERY GLASS SHARD & BEZEL SEGMENT (Exact Time-Reversible Trajectory!) ---
      for (let i = 0; i < allShards.length; i++) {
        const sh = allShards[i];
        const localS = clamp((shatter - sh.delay) / Math.max(0.001, 1 - sh.delay), 0, 1);

        if (localS <= 0.0001) {
          sh.mesh.position.copy(sh.basePos);
          sh.mesh.quaternion.identity();
        } else {
          // Explosive initial crack-burst ease-out + wide graceful zero-gravity drift
          const burstEase = 1 - Math.pow(1 - localS, 2.35);
          const curlEase = localS * localS;

          // Gentle zero-gravity suspension bobbing scaled by localS (vanishes cleanly to 0 as you rewind to top!)
          const hoverWeight = smoothstep(0.0, 0.18, localS);
          const bobX = reduced ? 0 : Math.sin(clockTime * 0.9 + sh.floatPhase) * sh.floatAmp * hoverWeight;
          const bobY = reduced ? 0 : Math.cos(clockTime * 0.75 + sh.floatPhase) * sh.floatAmp * hoverWeight;

          sh.mesh.position.set(
            sh.basePos.x + sh.scatterVec.x * burstEase + sh.curlVec.x * curlEase + bobX,
            sh.basePos.y + sh.scatterVec.y * burstEase + sh.curlVec.y * curlEase + bobY,
            sh.basePos.z + sh.scatterVec.z * burstEase + sh.curlVec.z * curlEase
          );

          // Slow-motion tumbling rotation that catches studio softbox light flashes across flat crystal faces!
          const tumbleAngle =
            burstEase * sh.rotSpeed +
            (reduced ? 0 : Math.sin(clockTime * 0.65 + sh.floatPhase) * 0.12 * hoverWeight);
          tmpQuat.setFromAxisAngle(sh.rotAxis, tumbleAngle);
          sh.mesh.quaternion.copy(tmpQuat);
        }
      }

      // --- ANIMATE LIVE WALL-CLOCK HANDS (Tick real time when intact; detach & float on shatter!) ---
      const wallNow = new Date();
      const secs = wallNow.getSeconds() + wallNow.getMilliseconds() / 1000;
      const mins = wallNow.getMinutes() + secs / 60;
      const hrs = (wallNow.getHours() % 12) + mins / 60;

      // Clockwise angles around -Z
      const secAngle = -(secs / 60) * Math.PI * 2;
      const minAngle = -(mins / 60) * Math.PI * 2;
      const hrAngle = -(hrs / 12) * Math.PI * 2;

      const handScatter = 1 - Math.pow(1 - smoothstep(0.03, 0.95, shatter), 2.1);

      hourHand.position.set(-1.55 * handScatter, 0.95 * handScatter, 0.04 + 0.85 * handScatter);
      hourHand.rotation.set(0.9 * handScatter, -1.1 * handScatter, hrAngle + 0.8 * handScatter);

      minuteHand.position.set(1.85 * handScatter, 0.72 * handScatter, 0.075 + 1.25 * handScatter);
      minuteHand.rotation.set(-1.15 * handScatter, 0.95 * handScatter, minAngle - 1.2 * handScatter);

      secondHand.position.set(0.65 * handScatter, -1.75 * handScatter, 0.105 + 1.65 * handScatter);
      secondHand.rotation.set(1.35 * handScatter, 1.2 * handScatter, secAngle + 1.9 * handScatter);

      // --- ANIMATE EXPOSED SKELETON GEARS ---
      const gearS = 1 - Math.pow(1 - smoothstep(0.04, 1.0, shatter), 2.0);
      for (const g of gearSpecs) {
        g.mesh.position.set(
          g.base.x + g.scatter.x * gearS,
          g.base.y + g.scatter.y * gearS,
          g.base.z + g.scatter.z * gearS
        );
        const spin =
          g.spinRate > 1
            ? Math.sin(clockTime * 7.5) * 0.45 // oscillating balance wheel!
            : clockTime * g.spinRate;
        g.mesh.rotation.set(
          g.axis.x * gearS * 1.8,
          g.axis.y * gearS * 1.8,
          spin * (1 - gearS * 0.6)
        );
      }

      // --- ANIMATE 140 MICRO-GLASS SPLINTERS ---
      if (shatter <= 0.002) {
        splintersInstanced.visible = false;
      } else {
        splintersInstanced.visible = true;
        const spEase = 1 - Math.pow(1 - shatter, 2.2);
        for (let i = 0; i < splinterCount; i++) {
          const sp = splinterSpecs[i];
          const drift = reduced ? 0 : Math.sin(clockTime * 1.2 + sp.phase) * 0.06 * spEase;
          dummyObj.position.set(
            sp.base.x + sp.scatter.x * spEase + drift,
            sp.base.y + sp.scatter.y * spEase + drift,
            sp.base.z + sp.scatter.z * spEase
          );
          dummyObj.rotation.set(
            sp.rotSpeed.x * spEase + clockTime * 0.15 * spEase,
            sp.rotSpeed.y * spEase + clockTime * 0.12 * spEase,
            sp.rotSpeed.z * spEase
          );
          dummyObj.scale.setScalar(sp.scale * smoothstep(0.002, 0.05, shatter));
          dummyObj.updateMatrix();
          splintersInstanced.setMatrixAt(i, dummyObj.matrix);
        }
        splintersInstanced.instanceMatrix.needsUpdate = true;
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
      composer?.dispose();
      studioEnv.dispose();
      clockDialTex.dispose();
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
