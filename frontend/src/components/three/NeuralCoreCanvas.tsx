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

// Overview (/) 3-stage scroll choreography:
// Stage 1 Hero (monumental lower-center hardware showcase) -> Stage 2 Left margin -> Stage 3 Right margin
const OVERVIEW_STOPS_X: Stop[] = [
  { p: 0.0, v: 0.0 },
  { p: 0.42, v: -2.85 },
  { p: 0.86, v: 2.95 },
  { p: 1.0, v: 2.35 },
];
const OVERVIEW_STOPS_Y: Stop[] = [
  { p: 0.0, v: -2.42 },
  { p: 0.42, v: 0.24 },
  { p: 0.86, v: 0.14 },
  { p: 1.0, v: 0.05 },
];
const OVERVIEW_STOPS_S: Stop[] = [
  { p: 0.0, v: 1.32 },
  { p: 0.42, v: 0.94 },
  { p: 0.86, v: 0.9 },
  { p: 1.0, v: 0.94 },
];

// Inner workspace modules: poised cleanly at the side, traversing & fanning open smoothly on scroll
const WORKSPACE_STOPS_X: Stop[] = [
  { p: 0.0, v: 3.15 },
  { p: 0.48, v: -3.15 },
  { p: 0.88, v: 2.85 },
  { p: 1.0, v: 2.5 },
];
const WORKSPACE_STOPS_Y: Stop[] = [
  { p: 0.0, v: 0.22 },
  { p: 0.48, v: -0.1 },
  { p: 0.88, v: 0.18 },
  { p: 1.0, v: 0.06 },
];
const WORKSPACE_STOPS_S: Stop[] = [
  { p: 0.0, v: 0.84 },
  { p: 0.48, v: 0.8 },
  { p: 0.88, v: 0.85 },
  { p: 1.0, v: 0.88 },
];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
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

/**
 * Generates a high-contrast HDR Dark-Studio Hardware Photography Environment Map
 * (key softbox, crisp architectural rim strip, sapphire kicker, pitch-black negative fill)
 * so beveled smoked glass, anodized dark metal, and clearcoated carbon catch real studio reflections.
 */
function createLuxuryStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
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

  // Large overhead diagonal key softbox (sweeps crisp white reflection across beveled smoked glass)
  addSoftbox(18, 9, 0xf4f8ff, 3.6, [-9, 12, 10]);
  // Razor-thin mint rim strip light (kicks 45-degree diamond-cut bezel chamfers)
  addSoftbox(3.5, 16, 0x5df0a8, 3.1, [12, 3, -6]);
  // Cool sapphire side fill softbox
  addSoftbox(11, 7, 0x4c8dff, 2.4, [8, -7, 9]);
  // Warm subtle underside bounce
  addSoftbox(12, 5, 0xffe4b8, 1.1, [-6, -11, -5]);

  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  return rt.texture;
}

/**
 * Procedurally synthesizes a 2x2 Twill 3K Carbon-Fiber Weave for the base hardware substrate.
 */
function createCarbonSubstrateTextures(maxAnisotropy: number, isMobile: boolean) {
  const size = isMobile ? 256 : 512;
  const cells = 8;
  const cellPx = size / cells;

  const albedoCanvas = document.createElement('canvas');
  const normalCanvas = document.createElement('canvas');
  albedoCanvas.width = normalCanvas.width = size;
  albedoCanvas.height = normalCanvas.height = size;

  const aCtx = albedoCanvas.getContext('2d')!;
  const nCtx = normalCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);
  const nImg = nCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const cy = Math.floor(y / cellPx);
    const fy = (y % cellPx) / cellPx;
    for (let x = 0; x < size; x++) {
      const cx = Math.floor(x / cellPx);
      const fx = (x % cellPx) / cellPx;
      const isHorizontal = (cx + cy) % 4 < 2;
      const across = isHorizontal ? fy : fx;
      const along = isHorizontal ? fx : fy;
      const gapMask = Math.sin(Math.PI * clamp(across, 0.02, 0.98));
      const microStrand = 0.5 + 0.5 * Math.sin(across * Math.PI * 8.0);

      const slopeAcross = Math.cos(across * Math.PI) * 0.3;
      const slopeAlong = Math.cos(along * Math.PI) * 0.12;
      const nx = isHorizontal ? -slopeAlong : -slopeAcross;
      const ny = isHorizontal ? -slopeAcross : -slopeAlong;
      const nz = Math.sqrt(Math.max(0.2, 1.0 - nx * nx - ny * ny));

      const baseTone = isHorizontal ? 24 : 15;
      const lum = Math.floor(clamp(Math.pow(gapMask, 0.7) * (baseTone + microStrand * 10), 6, 44));

      const idx = (y * size + x) * 4;
      aImg.data[idx] = lum;
      aImg.data[idx + 1] = lum + 2;
      aImg.data[idx + 2] = lum + 6;
      aImg.data[idx + 3] = 255;

      nImg.data[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.floor((nz * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);

  const prep = (canvas: HTMLCanvasElement, srgb: boolean, rep: number) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep, rep);
    t.anisotropy = maxAnisotropy;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  return {
    albedo: prep(albedoCanvas, true, 5),
    normal: prep(normalCanvas, false, 5),
  };
}

/**
 * Helper to draw a rounded rectangle path on a 2D canvas context.
 */
function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

type LayerThemeKind = 'code' | 'graph' | 'heatmap' | 'chronometer';

/**
 * Renders an ultra-crisp, high-DPI laser-etched telemetry graphic for each of the 4 OS plates:
 * - 'code': Syntax-highlighted code & own-words synthesis IDE surface
 * - 'graph': Hive Mind `shortest_path()` topological dependency graph
 * - 'heatmap': Codeforces-style 20x6 consistency matrix & spaced-repetition recall curve
 * - 'chronometer': Deep-work Pomodoro precision dial & silicon die telemetry
 */
function createEtchedLayerTexture(
  kind: LayerThemeKind,
  maxAnisotropy: number,
  isMobile: boolean
): THREE.CanvasTexture {
  const W = isMobile ? 512 : 1024;
  const H = Math.round(W * 0.68); // matches 2.94 x 2.00 plate aspect ratio
  const s = W / 1024; // scale factor

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.scale(s, s);

  const vw = 1024;
  const vh = 696;

  // Subtle etched perimeter hairline + corner registration fiducials (+)
  ctx.strokeStyle = 'rgba(155, 185, 240, 0.22)';
  ctx.lineWidth = 1.5;
  drawRoundRect(ctx, 34, 30, vw - 68, vh - 60, 46);
  ctx.stroke();

  const drawFiducial = (fx: number, fy: number) => {
    ctx.strokeStyle = 'rgba(93, 240, 168, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(fx - 8, fy);
    ctx.lineTo(fx + 8, fy);
    ctx.moveTo(fx, fy - 8);
    ctx.lineTo(fx, fy + 8);
    ctx.stroke();
  };
  drawFiducial(68, 64);
  drawFiducial(vw - 68, 64);
  drawFiducial(68, vh - 64);
  drawFiducial(vw - 68, vh - 64);

  // Header micro-typography bar
  ctx.font = '700 17px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(93, 240, 168, 0.92)';
  const headerMap: Record<LayerThemeKind, [string, string]> = {
    code: ['L04 // KNOWLEDGE SYNTHESIS & CODE', 'CARBON.OS / NOTEBOOK.CS'],
    graph: ['L03 // HIVE MIND TOPOLOGY', 'SHORTEST_PATH(YOU, MASTERY)'],
    heatmap: ['L02 // SPACED RETENTION MATRIX', 'INTERVALS [1D · 3D · 7D · 14D · 30D]'],
    chronometer: ['L01 // DEEP-WORK CHRONOMETER CORE', 'POMODORO 25:00 · VERIFIED'],
  };
  ctx.fillText(headerMap[kind][0], 96, 72);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(165, 190, 235, 0.65)';
  ctx.fillText(headerMap[kind][1], vw - 96, 72);
  ctx.textAlign = 'left';

  // Divider hairline
  ctx.strokeStyle = 'rgba(150, 180, 235, 0.16)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(86, 94);
  ctx.lineTo(vw - 86, 94);
  ctx.stroke();

  if (kind === 'code') {
    // Left IDE Code Synthesis Panel
    const lines: Array<Array<{ w: number; c: string }>> = [
      [
        { w: 68, c: '#5df0a8' },
        { w: 115, c: '#66b3ff' },
        { w: 170, c: '#f3f6ff' },
        { w: 50, c: '#5df0a8' },
      ],
      [
        { w: 34, c: 'transparent' },
        { w: 86, c: '#c490ff' },
        { w: 145, c: '#f3f6ff' },
        { w: 96, c: '#ffd27a' },
      ],
      [
        { w: 34, c: 'transparent' },
        { w: 64, c: '#5df0a8' },
        { w: 195, c: '#9db4df' },
        { w: 78, c: '#5df0a8' },
      ],
      [
        { w: 68, c: 'transparent' },
        { w: 112, c: '#66b3ff' },
        { w: 162, c: '#f3f6ff' },
      ],
      [
        { w: 68, c: 'transparent' },
        { w: 76, c: '#5df0a8' },
        { w: 140, c: '#ffd27a' },
        { w: 94, c: '#66b3ff' },
      ],
      [
        { w: 34, c: 'transparent' },
        { w: 46, c: '#9db4df' },
      ],
      [
        { w: 84, c: '#5df0a8' },
        { w: 155, c: '#66b3ff' },
        { w: 125, c: '#f3f6ff' },
      ],
      [
        { w: 34, c: 'transparent' },
        { w: 105, c: '#c490ff' },
        { w: 205, c: '#5df0a8' },
      ],
      [
        { w: 34, c: 'transparent' },
        { w: 74, c: '#66b3ff' },
        { w: 150, c: '#9db4df' },
        { w: 86, c: '#ffd27a' },
      ],
    ];

    ctx.font = '600 15px "JetBrains Mono", monospace';
    lines.forEach((tokens, rowIdx) => {
      const y = 136 + rowIdx * 48;
      ctx.fillStyle = 'rgba(140, 165, 210, 0.42)';
      ctx.fillText(String(rowIdx + 1).padStart(2, '0'), 96, y + 12);

      let curX = 142;
      tokens.forEach((tok) => {
        if (tok.c !== 'transparent') {
          ctx.fillStyle = tok.c;
          ctx.shadowColor = tok.c;
          ctx.shadowBlur = tok.c === '#5df0a8' ? 12 : 4;
          drawRoundRect(ctx, curX, y, tok.w, 13, 6.5);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
        curX += tok.w + 14;
      });
    });

    // Right Live Verification Card inside Top Glass
    ctx.fillStyle = 'rgba(93, 240, 168, 0.08)';
    ctx.strokeStyle = 'rgba(93, 240, 168, 0.48)';
    ctx.lineWidth = 1.8;
    drawRoundRect(ctx, 620, 134, 308, 224, 22);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.fillStyle = '#5df0a8';
    ctx.fillText('EVIDENCE PILLARS // 4/4', 648, 174);

    const pillars = [
      ['UNDERSTANDING', 1.0, '#5df0a8'],
      ['ACTIVE RECALL', 0.92, '#5df0a8'],
      ['SPACED RETENTION', 0.86, '#66b3ff'],
      ['APPLIED PROJECT', 0.95, '#ffd27a'],
    ] as const;

    pillars.forEach(([lbl, pct, col], i) => {
      const py = 208 + i * 38;
      ctx.font = '600 12.5px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(225, 236, 255, 0.8)';
      ctx.fillText(lbl, 648, py);

      ctx.fillStyle = 'rgba(150, 175, 230, 0.16)';
      drawRoundRect(ctx, 648, py + 8, 250, 7, 3.5);
      ctx.fill();

      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 10;
      drawRoundRect(ctx, 648, py + 8, 250 * pct, 7, 3.5);
      ctx.fill();
      ctx.shadowBlur = 0;
    });

    // Lower-right terminal badge
    ctx.strokeStyle = 'rgba(102, 179, 255, 0.42)';
    drawRoundRect(ctx, 620, 386, 308, 176, 22);
    ctx.stroke();
    ctx.font = '800 26px "JetBrains Mono", monospace';
    ctx.fillStyle = '#f3f6ff';
    ctx.fillText('shortest_path()', 648, 444);
    ctx.font = '600 14px "JetBrains Mono", monospace';
    ctx.fillStyle = '#5df0a8';
    ctx.fillText('STATUS :: MASTERED · SYNCED', 648, 482);
    ctx.fillStyle = 'rgba(165, 190, 235, 0.65)';
    ctx.fillText('GITHUB // REPO LINKED · LIVE', 648, 514);
  } else if (kind === 'graph') {
    // Topological Hive Mind `shortest_path()` Constellation Schematic
    // Subtle dot grid
    ctx.fillStyle = 'rgba(155, 185, 240, 0.18)';
    for (let gx = 104; gx < vw - 96; gx += 36) {
      for (let gy = 126; gy < vh - 86; gy += 36) {
        ctx.fillRect(gx, gy, 2, 2);
      }
    }

    const spine: Array<[number, number, string]> = [
      [130, 470, 'YOU'],
      [265, 355, 'C# / TS'],
      [415, 315, 'CORE API'],
      [575, 235, 'EF / SQL'],
      [735, 195, 'ARCH'],
      [888, 365, 'MASTERY'],
    ];

    const branches: Array<[number, number, string, number, number]> = [
      [295, 515, 'DSA', 0, 2],
      [470, 475, 'ASYNC', 1, 3],
      [645, 415, 'DOCKER', 3, 5],
      [510, 155, 'TESTING', 2, 4],
    ];

    // Secondary branch links
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = 'rgba(102, 179, 255, 0.42)';
    branches.forEach(([bx, by, , sIdx, tIdx]) => {
      ctx.beginPath();
      ctx.moveTo(spine[sIdx][0], spine[sIdx][1]);
      ctx.lineTo(bx, by);
      ctx.lineTo(spine[tIdx][0], spine[tIdx][1]);
      ctx.stroke();
    });

    // Primary glowing `shortest_path()` spine
    ctx.save();
    ctx.strokeStyle = '#5df0a8';
    ctx.shadowColor = '#5df0a8';
    ctx.shadowBlur = 18;
    ctx.lineWidth = 5;
    ctx.beginPath();
    spine.forEach(([sx, sy], i) => {
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.stroke();
    ctx.restore();

    // Draw branch nodes
    ctx.font = '700 13px "JetBrains Mono", monospace';
    branches.forEach(([bx, by, lbl]) => {
      ctx.fillStyle = '#091226';
      ctx.strokeStyle = '#66b3ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(bx, by, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(190, 212, 250, 0.82)';
      ctx.textAlign = 'center';
      ctx.fillText(lbl, bx, by + 28);
    });

    // Draw primary spine nodes
    ctx.font = '800 15px "JetBrains Mono", monospace';
    spine.forEach(([sx, sy, lbl], i) => {
      const isTerminal = i === 0 || i === spine.length - 1;
      ctx.save();
      ctx.shadowColor = isTerminal ? '#ffffff' : '#5df0a8';
      ctx.shadowBlur = 18;
      ctx.fillStyle = isTerminal ? '#ffffff' : '#5df0a8';
      ctx.beginPath();
      ctx.arc(sx, sy, isTerminal ? 16 : 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = 'rgba(93, 240, 168, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, isTerminal ? 25 : 20, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#f3f6ff';
      ctx.textAlign = 'center';
      ctx.fillText(lbl, sx, sy - 28);
    });
    ctx.textAlign = 'left';
  } else if (kind === 'heatmap') {
    // Codeforces-style Monthly/Yearly Consistency Matrix + Spaced Repetition Memory Curve
    const cols = 22;
    const rows = 6;
    const cellW = 28;
    const gap = 8;
    const startX = 114;
    const startY = 142;

    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        // Deterministic realistic study streak pattern
        const hash = Math.sin(c * 12.9898 + r * 78.233) * 43758.5453;
        const frac = hash - Math.floor(hash);
        const recencyBoost = c / cols;
        const score = frac * 0.72 + recencyBoost * 0.38;

        let fill = 'rgba(140, 170, 225, 0.12)';
        let glow = 0;
        if (score > 0.82) {
          fill = '#5df0a8';
          glow = 12;
        } else if (score > 0.64) {
          fill = 'rgba(93, 240, 168, 0.68)';
          glow = 5;
        } else if (score > 0.46) {
          fill = 'rgba(93, 240, 168, 0.36)';
        } else if (score > 0.3) {
          fill = 'rgba(102, 179, 255, 0.25)';
        }

        ctx.save();
        if (glow > 0) {
          ctx.shadowColor = '#5df0a8';
          ctx.shadowBlur = glow;
        }
        ctx.fillStyle = fill;
        drawRoundRect(ctx, startX + c * (cellW + gap), startY + r * (cellW + gap), cellW, cellW, 6);
        ctx.fill();
        ctx.restore();
      }
    }

    // Bottom Spaced-Repetition Ebbinghaus Reinforcement Waveform
    const waveY = 535;
    ctx.strokeStyle = 'rgba(150, 180, 235, 0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(114, waveY);
    ctx.lineTo(vw - 114, waveY);
    ctx.stroke();

    const anchors = [114, 235, 390, 585, 815, 910];
    ctx.save();
    ctx.strokeStyle = '#5df0a8';
    ctx.shadowColor = '#5df0a8';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(anchors[0], 415);
    for (let i = 0; i < anchors.length - 1; i++) {
      const x0 = anchors[i];
      const x1 = anchors[i + 1];
      const dropY = 492 - i * 11; // retention floor rises with each spaced review!
      ctx.quadraticCurveTo((x0 + x1) * 0.55, dropY, x1, 412);
    }
    ctx.stroke();
    ctx.restore();

    const labels = ['DAY 1', 'DAY 3', 'DAY 7', 'DAY 14', 'DAY 30', 'LOCKED'];
    ctx.font = '700 13px "JetBrains Mono", monospace';
    anchors.forEach((ax, idx) => {
      ctx.fillStyle = '#5df0a8';
      ctx.beginPath();
      ctx.arc(ax, 412, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(215, 228, 252, 0.78)';
      ctx.fillText(labels[idx], ax - 20, waveY + 26);
    });
  } else {
    // 'chronometer' Base Carbon Core Plate — Precision 60-tick Chronometer Ring & Circuit Buses
    const cx = vw * 0.5;
    const cy = vh * 0.53;
    const outerR = 205;

    // Horizontal left/right gold & mint circuit bus traces feeding the central chronometer
    for (let b = -2; b <= 2; b++) {
      const by = cy + b * 36;
      ctx.strokeStyle = b === 0 ? 'rgba(93, 240, 168, 0.65)' : 'rgba(130, 165, 230, 0.25)';
      ctx.lineWidth = b === 0 ? 2.6 : 1.5;
      ctx.beginPath();
      ctx.moveTo(96, by);
      ctx.lineTo(cx - outerR - 26, by);
      ctx.moveTo(cx + outerR + 26, by);
      ctx.lineTo(vw - 96, by);
      ctx.stroke();
    }

    // 60 radial chronometer ticks
    for (let t = 0; t < 60; t++) {
      const ang = (t / 60) * Math.PI * 2 - Math.PI / 2;
      const major = t % 5 === 0;
      const r0 = major ? outerR - 20 : outerR - 11;
      const r1 = outerR;
      ctx.strokeStyle = t <= 42 ? '#5df0a8' : 'rgba(160, 185, 230, 0.3)';
      ctx.lineWidth = major ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.stroke();
    }

    // Glowing active Pomodoro progress arc
    ctx.save();
    ctx.strokeStyle = '#5df0a8';
    ctx.shadowColor = '#5df0a8';
    ctx.shadowBlur = 18;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR - 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 1.42);
    ctx.stroke();
    ctx.restore();

    ctx.font = '800 22px "JetBrains Mono", monospace';
    ctx.fillStyle = '#f3f6ff';
    ctx.textAlign = 'center';
    ctx.fillText('CARBON // CORE', cx, cy + outerR + 42);
    ctx.textAlign = 'left';
  }

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/**
 * Builds a precision rounded-rectangle 2D THREE.Shape centered at (0, 0).
 */
function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const x = -width / 2;
  const y = -height / 2;
  const shape = new THREE.Shape();
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

/**
 * Builds a CNC-machined 45-degree diamond-chamfered perimeter bezel frame (rounded rectangle with window cutout)
 * lying flat in the XZ plane so layers stack cleanly along Y!
 */
function createBeveledFrameGeometry(
  outerW: number,
  outerH: number,
  outerR: number,
  frameBorder: number,
  thickness: number,
  curveSegs: number
): THREE.ExtrudeGeometry {
  const shape = createRoundedRectShape(outerW, outerH, outerR);
  const innerW = outerW - frameBorder * 2;
  const innerH = outerH - frameBorder * 2;
  const innerR = Math.max(0.04, outerR - frameBorder * 0.8);

  const hole = new THREE.Path();
  const hx = -innerW / 2;
  const hy = -innerH / 2;
  hole.moveTo(hx + innerR, hy);
  hole.lineTo(hx + innerW - innerR, hy);
  hole.quadraticCurveTo(hx + innerW, hy, hx + innerW, hy + innerR);
  hole.lineTo(hx + innerW, hy + innerH - innerR);
  hole.quadraticCurveTo(hx + innerW, hy + innerH, hx + innerW - innerR, hy + innerH);
  hole.lineTo(hx + innerR, hy + innerH);
  hole.quadraticCurveTo(hx, hy + innerH, hx, hy + innerH - innerR);
  hole.lineTo(hx, hy + innerR);
  hole.quadraticCurveTo(hx, hy, hx + innerR, hy);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.016,
    bevelSegments: 3,
    curveSegments: curveSegs,
  });
  geo.center();
  geo.rotateX(-Math.PI / 2); // Lay flat in XZ plane (thickness along Y)
  return geo;
}

/**
 * Builds a precision diamond-chamfered solid rounded-rectangle slab (for smoked optical glass & carbon base)
 * lying flat in the XZ plane.
 */
function createBeveledSlabGeometry(
  w: number,
  h: number,
  r: number,
  thickness: number,
  bevel: number,
  curveSegs: number
): THREE.ExtrudeGeometry {
  const shape = createRoundedRectShape(w, h, r);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: curveSegs,
  });
  geo.center();
  geo.rotateX(-Math.PI / 2);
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
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x03050c);

    // Studio HDR Environment Map for photographic glass & anodized-metal reflections
    const studioEnv = createLuxuryStudioEnvironment(renderer);
    scene.environment = studioEnv;

    const camera = new THREE.PerspectiveCamera(35, initW / initH, 0.1, 200);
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
        0.24, // restrained optical glow on HDR laser-etched traces & pulses
        0.45,
        1.05
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    // Studio Three-Point Key / Rim / Kicker Lighting
    const keyLight = new THREE.DirectionalLight(0xf6f9ff, 2.1);
    keyLight.position.set(-6, 9, 8);
    scene.add(keyLight);

    const mintRimLight = new THREE.DirectionalLight(0x5df0a8, 1.45);
    mintRimLight.position.set(7, 4, -6);
    scene.add(mintRimLight);

    const sapphireFillLight = new THREE.DirectionalLight(0x4d8eff, 1.05);
    sapphireFillLight.position.set(5, -6, 6);
    scene.add(sapphireFillLight);

    // =========================================================================
    // 1. DEEP-SPACE SUBTLE AMBIENT STARFIELD
    // =========================================================================
    const starCount = isMobileGpu ? 500 : 1000;
    const starPos = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const r = 68 + Math.random() * 24;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPos[i * 3 + 2] = r * Math.cos(phi);

      const tint = Math.random();
      const c =
        tint > 0.86
          ? new THREE.Color(0x88f5c4)
          : tint > 0.62
          ? new THREE.Color(0x9fc2ff)
          : new THREE.Color(0xdbe6ff);
      const b = 0.25 + Math.random() * 0.65;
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
      opacity: 0.72,
      depthWrite: false,
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    // =========================================================================
    // 2. PBR MATERIALS (Smoked Obsidian Glass, Anodized Graphite, Satin Titanium, 3K Carbon)
    // =========================================================================
    const maxAniso = Math.min(isMobileGpu ? 2 : 8, renderer.capabilities.getMaxAnisotropy());
    const cfTex = createCarbonSubstrateTextures(maxAniso, isMobileGpu);

    const carbonBaseMat = new THREE.MeshPhysicalMaterial({
      map: cfTex.albedo,
      normalMap: cfTex.normal,
      normalScale: new THREE.Vector2(0.26, 0.26),
      metalness: 0.28,
      roughness: 0.34,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.35,
    });

    const anodizedGraphiteMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x161d2b),
      metalness: 0.92,
      roughness: 0.22,
      clearcoat: 0.45,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.55,
    });

    const satinTitaniumMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x8a99b5),
      metalness: 0.96,
      roughness: 0.24,
      envMapIntensity: 1.45,
    });

    // Smoked Obsidian Optical Glass: transparent physical glass with razor-sharp studio clearcoat reflection!
    const smokedGlassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x070d1c),
      metalness: 0.06,
      roughness: 0.05,
      transparent: true,
      opacity: 0.72,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 0.95,
      envMapIntensity: 2.1,
      depthWrite: false,
    });

    const hdrMintMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x5df0a8),
      emissive: new THREE.Color(0x5df0a8),
      emissiveIntensity: 2.7,
      roughness: 0.15,
    });

    const hdrSapphireMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x66b3ff),
      emissive: new THREE.Color(0x3a82ff),
      emissiveIntensity: 2.5,
      roughness: 0.15,
    });

    // =========================================================================
    // 3. ASSEMBLE THE 4-LAYER EXPLODED SMOKED-GLASS OS HARDWARE MONOLITH
    // =========================================================================
    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    // Subtle studio backlight glow behind the stack so dark glass edges pop against deep space
    const haloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColA: { value: new THREE.Color(0x183c82) },
        uColB: { value: new THREE.Color(0x19704d) },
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
        varying vec2 vUv;
        void main() {
          float d = length(vUv - 0.5) * 2.0;
          float a = pow(clamp(1.0 - d, 0.0, 1.0), 3.1) * 0.36;
          vec3 c = mix(uColB, uColA, smoothstep(0.1, 0.85, d));
          gl_FragColor = vec4(c * a, a);
        }
      `,
    });
    const haloPlane = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 7.6), haloMat);
    haloPlane.position.z = -1.5;
    worldGroup.add(haloPlane);

    const stackAssembly = new THREE.Group();
    worldGroup.add(stackAssembly);

    // Internal emerald core light radiating upward from the base plate through the smoked glass stack
    const coreLight = new THREE.PointLight(0x5df0a8, 3.6, 7.5, 1.6);
    coreLight.position.set(0, -0.2, 0);
    stackAssembly.add(coreLight);

    const PLATE_W = 2.94;
    const PLATE_H = 2.0;
    const PLATE_R = 0.24;
    const curveSegs = isMobileGpu ? 8 : 16;

    const frameGeo = createBeveledFrameGeometry(PLATE_W, PLATE_H, PLATE_R, 0.075, 0.042, curveSegs);
    const glassSlabGeo = createBeveledSlabGeometry(
      PLATE_W - 0.13,
      PLATE_H - 0.13,
      PLATE_R - 0.05,
      0.026,
      0.008,
      curveSegs
    );
    const carbonBaseGeo = createBeveledSlabGeometry(PLATE_W, PLATE_H, PLATE_R, 0.068, 0.02, curveSegs);
    const etchedPlaneGeo = new THREE.PlaneGeometry(PLATE_W - 0.18, PLATE_H - 0.18);
    etchedPlaneGeo.rotateX(-Math.PI / 2);

    const standoffCollarGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.07, 14);
    const edgeAccentGeo = new THREE.BoxGeometry(0.42, 0.012, 0.018);

    const cornerOffsets: Array<[number, number]> = [
      [-PLATE_W / 2 + 0.19, -PLATE_H / 2 + 0.19],
      [PLATE_W / 2 - 0.19, -PLATE_H / 2 + 0.19],
      [-PLATE_W / 2 + 0.19, PLATE_H / 2 - 0.19],
      [PLATE_W / 2 - 0.19, PLATE_H / 2 - 0.19],
    ];

    const layerSpecs: Array<{
      kind: LayerThemeKind;
      indexOffset: number; // -1.5, -0.5, +0.5, +1.5
      isCarbonBase?: boolean;
    }> = [
      { kind: 'chronometer', indexOffset: -1.5, isCarbonBase: true },
      { kind: 'heatmap', indexOffset: -0.5 },
      { kind: 'graph', indexOffset: 0.5 },
      { kind: 'code', indexOffset: 1.5 },
    ];

    const etchedTextures: THREE.CanvasTexture[] = [];
    const layerGroups: Array<{ group: THREE.Group; indexOffset: number }> = [];

    // Central recessed silicon/emerald core die on the Base Carbon Plate
    let chronometerRingMesh: THREE.Mesh | null = null;

    layerSpecs.forEach((spec, idx) => {
      const layerGroup = new THREE.Group();

      if (spec.isCarbonBase) {
        // Solid Clearcoated 3K Carbon-Fiber Chassis Base + Anodized Perimeter Trim
        const baseMesh = new THREE.Mesh(carbonBaseGeo, carbonBaseMat);
        layerGroup.add(baseMesh);

        const baseTrim = new THREE.Mesh(frameGeo, anodizedGraphiteMat);
        baseTrim.position.y = 0.024;
        layerGroup.add(baseTrim);

        // Precision machined titanium chronometer bezel ring & glowing optical die core
        const ringGeo = new THREE.TorusGeometry(0.46, 0.018, 12, isMobileGpu ? 48 : 96);
        ringGeo.rotateX(Math.PI / 2);
        chronometerRingMesh = new THREE.Mesh(ringGeo, satinTitaniumMat);
        chronometerRingMesh.position.y = 0.055;
        layerGroup.add(chronometerRingMesh);

        const dieCore = new THREE.Mesh(
          new THREE.CylinderGeometry(0.19, 0.22, 0.032, 6),
          anodizedGraphiteMat
        );
        dieCore.position.y = 0.054;
        layerGroup.add(dieCore);

        const dieJewel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.11, 0.038, 6),
          hdrMintMat
        );
        dieJewel.position.y = 0.056;
        layerGroup.add(dieJewel);
      } else {
        // Anodized Dark-Graphite Beveled Perimeter Frame + Recessed Smoked-Obsidian Optical Glass Slab
        const frameMesh = new THREE.Mesh(frameGeo, anodizedGraphiteMat);
        layerGroup.add(frameMesh);

        const glassMesh = new THREE.Mesh(glassSlabGeo, smokedGlassMat);
        glassMesh.renderOrder = 2 + idx * 2;
        layerGroup.add(glassMesh);
      }

      // Laser-Etched High-DPI Luminous Telemetry Graphic Plane
      const tex = createEtchedLayerTexture(spec.kind, maxAniso, isMobileGpu);
      etchedTextures.push(tex);

      const etchedMat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: spec.isCarbonBase ? 0.92 : 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const etchedMesh = new THREE.Mesh(etchedPlaneGeo, etchedMat);
      etchedMesh.position.y = spec.isCarbonBase ? 0.052 : 0.022;
      etchedMesh.renderOrder = 3 + idx * 2;
      layerGroup.add(etchedMesh);

      // 4 Satin-Titanium Precision Corner Alignment Collars
      cornerOffsets.forEach(([cx, cz]) => {
        const collar = new THREE.Mesh(standoffCollarGeo, satinTitaniumMat);
        collar.position.set(cx, 0.005, cz);
        layerGroup.add(collar);
      });

      // Micro-LED Status Edge Pip on Front Bevel
      const frontLed = new THREE.Mesh(
        edgeAccentGeo,
        idx % 2 === 0 ? hdrMintMat : hdrSapphireMat
      );
      frontLed.position.set(0, 0.004, PLATE_H / 2 + 0.008);
      layerGroup.add(frontLed);

      stackAssembly.add(layerGroup);
      layerGroups.push({ group: layerGroup, indexOffset: spec.indexOffset });
    });

    // --- VERTICAL OPTICAL GUIDE RAILS & TRAVELING DATA PULSES BETWEEN GLASS PLATES ---
    const railGeo = new THREE.CylinderGeometry(0.009, 0.009, 1, 10);
    const railMat = new THREE.MeshPhysicalMaterial({
      color: 0x5c7fa6,
      metalness: 0.7,
      roughness: 0.18,
      transparent: true,
      opacity: 0.55,
    });
    const guideRails: THREE.Mesh[] = [];
    cornerOffsets.forEach(([cx, cz]) => {
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(cx, 0, cz);
      stackAssembly.add(rail);
      guideRails.push(rail);
    });

    // 8 Internal vertical optical data vias carrying luminous pulses through the 4 layers
    const viaCoords: Array<[number, number]> = [
      [-0.82, -0.44],
      [-0.32, 0.48],
      [0.0, 0.0],
      [0.44, -0.38],
      [0.86, 0.36],
      [-0.64, 0.22],
      [0.62, -0.12],
      [0.18, 0.52],
    ];
    const viaLineGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 1, 6);
    const viaLineMat = new THREE.MeshBasicMaterial({
      color: 0x5df0a8,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pulseGeo = new THREE.SphereGeometry(0.022, 10, 10);

    const viaLines: THREE.Mesh[] = [];
    const dataPulses: Array<{
      mesh: THREE.Mesh;
      x: number;
      z: number;
      speed: number;
      phase: number;
      dir: 1 | -1;
    }> = [];

    viaCoords.forEach(([vx, vz], i) => {
      const vLine = new THREE.Mesh(viaLineGeo, viaLineMat);
      vLine.position.set(vx, 0, vz);
      stackAssembly.add(vLine);
      viaLines.push(vLine);

      const pMesh = new THREE.Mesh(pulseGeo, i % 3 === 0 ? hdrSapphireMat : hdrMintMat);
      stackAssembly.add(pMesh);
      dataPulses.push({
        mesh: pMesh,
        x: vx,
        z: vz,
        speed: 0.45 + (i % 4) * 0.14,
        phase: (i / viaCoords.length) % 1,
        dir: i % 2 === 0 ? 1 : -1,
      });
    });

    // =========================================================================
    // 4. SCROLL, EXPLODED-VIEW PARALLAX & LIVING MOTION LOOP
    // =========================================================================
    const prefersReduced =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.getAttribute('data-reduced-motion') === 'true';

    let curP = 0;
    let prevP = 0;
    let scrollVelocity = 0;
    let curX = OVERVIEW_STOPS_X[0].v;
    let curY = OVERVIEW_STOPS_Y[0].v;
    let curS = OVERVIEW_STOPS_S[0].v;
    let clockTime = 0;
    let driftPhase = 0;

    const ENTRY_DUR = 1.8;
    const ENTRY_START_Y = -4.8;
    let entryElapsed = prefersReduced ? ENTRY_DUR : 0;

    worldGroup.position.set(curX, curY + (prefersReduced ? 0 : ENTRY_START_Y), 0);
    worldGroup.scale.setScalar(curS);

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

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      if (document.hidden) {
        lastTime = now;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const reduced =
        document.documentElement.getAttribute('data-reduced-motion') === 'true' || prefersReduced;
      const isLight = document.documentElement.getAttribute('data-theme') === 'light';

      scene.background = isLight ? new THREE.Color(0xf2f6fc) : new THREE.Color(0x03050c);
      starField.visible = !isLight;
      haloPlane.visible = !isLight;
      smokedGlassMat.color.setHex(isLight ? 0x16243d : 0x070d1c);
      smokedGlassMat.opacity = isLight ? 0.82 : 0.72;

      // Normalized page scroll progress p in [0, 1]
      const docEl = document.documentElement;
      const maxScroll = Math.max(1, docEl.scrollHeight - window.innerHeight);
      const pTarget = clamp(window.scrollY / maxScroll, 0, 1);
      curP += (pTarget - curP) * (reduced ? 1 : Math.min(1, dt * 4.8));

      const instantVel = Math.abs(curP - prevP) / Math.max(0.001, dt);
      prevP = curP;
      scrollVelocity += (clamp(instantVel, 0, 2.5) - scrollVelocity) * Math.min(1, dt * 5.0);

      const isOverview = isOverviewRef.current;
      const stopsX = isOverview ? OVERVIEW_STOPS_X : WORKSPACE_STOPS_X;
      const stopsY = isOverview ? OVERVIEW_STOPS_Y : WORKSPACE_STOPS_Y;
      const stopsS = isOverview ? OVERVIEW_STOPS_S : WORKSPACE_STOPS_S;

      const sideScale = clamp(window.innerWidth / 1280, 0.48, 1.04);
      const targetX = sample(stopsX, curP) * sideScale;
      const targetY = sample(stopsY, curP);
      const targetS = sample(stopsS, curP);

      const dampK = reduced ? 1 : Math.min(1, dt * 3.5);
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

      if (!reduced) {
        clockTime += dt;
        driftPhase += dt * (0.14 + scrollVelocity * 0.22);
      }

      const floatY = reduced ? 0 : Math.sin(clockTime * 1.05) * 0.055;
      worldGroup.position.set(curX, curY + entryY + floatY, 0);
      worldGroup.scale.setScalar(curS);

      // Studio Keynote 3/4 Isometric Angle + Smooth Multi-Axis Scroll Rotation
      // Sweeps studio softbox reflections across the beveled smoked-glass surfaces!
      const idleSwayY = reduced ? 0 : Math.sin(driftPhase * 1.1) * 0.14;
      const idleSwayX = reduced ? 0 : Math.cos(driftPhase * 0.85) * 0.045;

      stackAssembly.rotation.x = 0.56 - Math.sin(curP * Math.PI) * 0.18 + idleSwayX;
      stackAssembly.rotation.y = -0.54 + curP * Math.PI * 1.35 + idleSwayY;
      stackAssembly.rotation.z = 0.12 * Math.cos(curP * Math.PI * 1.2);

      // Exploded-View Layer Separation:
      // Tight architectural stack at top (gap ~0.24) -> smoothly fans open on scroll (up to ~0.56)
      const explodeCurve = Math.sin(clamp(curP * 1.15, 0, 1) * Math.PI * 0.72);
      const layerGap =
        0.24 +
        explodeCurve * 0.28 +
        scrollVelocity * 0.055 +
        (reduced ? 0 : Math.sin(clockTime * 1.25) * 0.012);

      for (let i = 0; i < layerGroups.length; i++) {
        const lg = layerGroups[i];
        const wave = reduced ? 0 : Math.sin(clockTime * 1.5 - i * 0.55) * 0.012;
        lg.group.position.y = lg.indexOffset * layerGap + wave;
      }

      // Scale vertical optical guide rails & vias to span cleanly from bottom plate (-1.5*gap) to top plate (+1.5*gap)
      const totalSpan = Math.max(0.2, layerGap * 3.0);
      for (const rail of guideRails) {
        rail.scale.set(1, totalSpan, 1);
      }
      for (const vLine of viaLines) {
        vLine.scale.set(1, totalSpan, 1);
      }

      // Luminous neural/data packets traveling vertically between the 4 smoked-glass OS layers
      const halfSpan = totalSpan * 0.5;
      for (const dp of dataPulses) {
        const rawT = (clockTime * dp.speed + dp.phase) % 1;
        const t = dp.dir === 1 ? rawT : 1 - rawT;
        dp.mesh.position.set(dp.x, -halfSpan + t * totalSpan, dp.z);
      }

      if (chronometerRingMesh && !reduced) {
        chronometerRingMesh.rotation.y = clockTime * 0.35;
      }

      coreLight.intensity = 3.4 + Math.sin(clockTime * 2.2) * 0.65 + scrollVelocity * 1.5;

      haloPlane.quaternion.copy(camera.quaternion);
      starField.rotation.y = curP * 0.1 + clockTime * 0.005;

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
      cfTex.albedo.dispose();
      cfTex.normal.dispose();
      etchedTextures.forEach((t) => t.dispose());
      frameGeo.dispose();
      glassSlabGeo.dispose();
      carbonBaseGeo.dispose();
      etchedPlaneGeo.dispose();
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
