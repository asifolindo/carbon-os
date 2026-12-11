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
// Stage 1 Hero (lower-center showcase) -> Stage 2 Today's Queue (Left side) -> Stage 3 Progress & Heatmap (Right side)
const OVERVIEW_STOPS_X: Stop[] = [
  { p: 0.0, v: 0.0 },
  { p: 0.42, v: -2.95 },
  { p: 0.86, v: 3.05 },
  { p: 1.0, v: 2.35 },
];
const OVERVIEW_STOPS_Y: Stop[] = [
  { p: 0.0, v: -2.82 },
  { p: 0.42, v: 0.28 },
  { p: 0.86, v: 0.16 },
  { p: 1.0, v: 0.06 },
];
const OVERVIEW_STOPS_S: Stop[] = [
  { p: 0.0, v: 1.36 },
  { p: 0.42, v: 0.92 },
  { p: 0.86, v: 0.88 },
  { p: 1.0, v: 0.92 },
];

// Inner workspace modules: poised cleanly at the side, traversing & rotating smoothly on scroll
const WORKSPACE_STOPS_X: Stop[] = [
  { p: 0.0, v: 3.25 },
  { p: 0.48, v: -3.25 },
  { p: 0.88, v: 2.95 },
  { p: 1.0, v: 2.55 },
];
const WORKSPACE_STOPS_Y: Stop[] = [
  { p: 0.0, v: 0.25 },
  { p: 0.48, v: -0.12 },
  { p: 0.88, v: 0.22 },
  { p: 1.0, v: 0.08 },
];
const WORKSPACE_STOPS_S: Stop[] = [
  { p: 0.0, v: 0.82 },
  { p: 0.48, v: 0.78 },
  { p: 0.88, v: 0.84 },
  { p: 1.0, v: 0.86 },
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
 * (softbox key lights, ice-mint rim strip, sapphire kicker, pitch-black negative fill)
 * so PBR metals, clearcoated carbon fiber, and diamond crystal render with photographic reflections.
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
    mesh.position.set(...pos);
    mesh.lookAt(...lookAt);
    envScene.add(mesh);
  };

  // Primary Overhead-Left Key Softbox (smooth creamy gradient roll-off, never clipping)
  addSoftbox(16, 10, 0xf5f9ff, 3.6, [-10, 11, 10]);
  // Narrow Razor Rim Strip-Light Right (carves sharp metallic silhouette)
  addSoftbox(5, 18, 0xb8ffe3, 3.4, [13, 3, -4]);
  // Cool Sapphire Under-Fill Panel
  addSoftbox(16, 8, 0x2b66ff, 2.8, [0, -12, 4]);
  // Top-Back Crown Rim Light
  addSoftbox(14, 4, 0xd8f3ff, 3.0, [0, 13, -10]);
  // Subtle Warm Champagne Micro-Accent Kicker (adds photographic realism to titanium)
  addSoftbox(5, 5, 0xffd79a, 1.8, [-12, -5, -6]);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

/**
 * Procedurally synthesizes a high-resolution 2x2 Twill 3K Carbon-Fiber Weave
 * Albedo, Tangent-Space Normal Map, and Anisotropic Roughness Map.
 */
function createCarbonFiberTextures(maxAnisotropy: number, isMobile = false) {
  const size = isMobile ? 256 : 1024;
  const cells = 8; // 8x8 silky macro-woven carbon tows -> zero sub-pixel Moiré sparkle!
  const cellPx = size / cells;

  const albedoCanvas = document.createElement('canvas');
  const normalCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  albedoCanvas.width = normalCanvas.width = roughCanvas.width = size;
  albedoCanvas.height = normalCanvas.height = roughCanvas.height = size;

  const aCtx = albedoCanvas.getContext('2d')!;
  const nCtx = normalCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  const aImg = aCtx.createImageData(size, size);
  const nImg = nCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const cy = Math.floor(y / cellPx);
    const fy = (y % cellPx) / cellPx; // 0..1 across tow width

    for (let x = 0; x < size; x++) {
      const cx = Math.floor(x / cellPx);
      const fx = (x % cellPx) / cellPx;

      // 2x2 Twill weave pattern: ((cx + cy) % 4 < 2) => horizontal warp tow, else vertical weft tow
      const isHorizontal = (cx + cy) % 4 < 2;

      // Cross-tow profile & along-tow over/under plunge curvature
      const across = isHorizontal ? fy : fx;
      const along = isHorizontal ? fx : fy;

      // Edge gap between adjacent carbon tows
      const gapMask = Math.sin(Math.PI * clamp(across, 0.02, 0.98));
      // Micro-filaments inside each 3K carbon tow (smooth subtle silk sheen)
      const microStrand = 0.5 + 0.5 * Math.sin(across * Math.PI * 8.0);

      // Smooth pillowed normal vector components in [-1, 1]
      const slopeAcross = Math.cos(across * Math.PI) * 0.34;
      const slopeAlong = Math.cos(along * Math.PI) * 0.14;

      const nx = isHorizontal ? -slopeAlong : -slopeAcross;
      const ny = isHorizontal ? -slopeAcross : -slopeAlong;
      const nz = Math.sqrt(Math.max(0.15, 1.0 - nx * nx - ny * ny));

      // Albedo: anisotropic dark graphite sheen difference between warp & weft tows
      const baseTone = isHorizontal ? 26 : 17;
      const sheen = Math.pow(gapMask, 0.7) * (baseTone + microStrand * 11);
      const lum = Math.floor(clamp(sheen, 6, 48));

      // Roughness:warp vs weft contrast + smooth resin pockets
      const roughVal = Math.floor(
        clamp((isHorizontal ? 58 : 88) + (1.0 - gapMask) * 75 - microStrand * 12, 32, 185)
      );

      const idx = (y * size + x) * 4;
      aImg.data[idx] = lum;
      aImg.data[idx + 1] = lum + 2;
      aImg.data[idx + 2] = lum + 6;
      aImg.data[idx + 3] = 255;

      nImg.data[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.floor((nz * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      rImg.data[idx] = roughVal;
      rImg.data[idx + 1] = roughVal;
      rImg.data[idx + 2] = roughVal;
      rImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const configureTex = (canvas: HTMLCanvasElement, isSRGB: boolean, repeat: number) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = maxAnisotropy;
    if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    albedo: configureTex(albedoCanvas, true, 2.2),
    normal: configureTex(normalCanvas, false, 2.2),
    roughness: configureTex(roughCanvas, false, 2.2),
  };
}

/**
 * Procedurally synthesizes a CNC-Brushed Aerospace Titanium Normal + Roughness Map
 * with subtle radial lathe micro-grooves.
 */
function createBrushedMetalNormalMap(maxAnisotropy: number, isMobile = false): THREE.CanvasTexture {
  const size = isMobile ? 128 : 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const streak = (Math.sin(y * 1.9) * 0.5 + Math.sin(y * 5.7) * 0.35 + (Math.random() - 0.5) * 0.35) * 0.22;
    for (let x = 0; x < size; x++) {
      const fine = (Math.random() - 0.5) * 0.06;
      const nx = fine;
      const ny = streak;
      const nz = 0.96;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.floor((nz * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Builds a chamfered hexagonal / pentagonal armored carbon-fiber plate geometry
 * with real physical thickness, beveled edges, and an inner recessed frame.
 */
function createChamferedHexPlateGeometry(radius: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const sides = 6;
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  // Central optical aperture window cut through each plate so the refracting crystal heart shines through!
  const hole = new THREE.Path();
  const innerR = radius * 0.42;
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a) * innerR;
    const y = Math.sin(a) * innerR;
    if (i === 0) hole.moveTo(x, y);
    else hole.lineTo(x, y);
  }
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.028,
    bevelSegments: 5,
    curveSegments: 12,
  });
  geo.center();

  // Curve every plate into a convex aerodynamic spherical-shell cowling so studio reflections
  // wrap in a silky continuous gradient instead of flashing flat!
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const r2 = vx * vx + vy * vy;
    pos.setZ(i, vz - r2 * 0.44);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a real 3D rectangular-chamfered aerospace gimbal ring (solid cross-section, not a thin line!).
 */
function createMachinedGimbalGeometry(majorR: number, width: number, thickness: number): THREE.LatheGeometry {
  const hw = width / 2;
  const ht = thickness / 2;
  const ch = Math.min(hw, ht) * 0.28; // 45-degree precision chamfer

  // 2D cross-section profile in XY revolved around Y axis
  const pts = [
    new THREE.Vector2(majorR - hw + ch, -ht),
    new THREE.Vector2(majorR + hw - ch, -ht),
    new THREE.Vector2(majorR + hw, -ht + ch),
    new THREE.Vector2(majorR + hw, ht - ch),
    new THREE.Vector2(majorR + hw - ch, ht),
    new THREE.Vector2(majorR - hw + ch, ht),
    new THREE.Vector2(majorR - hw, ht - ch),
    new THREE.Vector2(majorR - hw, -ht + ch),
    new THREE.Vector2(majorR - hw + ch, -ht),
  ];
  return new THREE.LatheGeometry(pts, 128);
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
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x03050c);

    // Studio HDR Environment Map for hyper-realistic PBR metal, carbon clearcoat, and crystal reflections
    const studioEnv = createLuxuryStudioEnvironment(renderer);
    scene.environment = studioEnv;

    const camera = new THREE.PerspectiveCamera(36, initW / initH, 0.1, 200);
    camera.position.set(0, 0, 9.2);
    scene.add(camera);

    // Post-processing on desktop GPUs; direct single-pass render on mobile GPUs for 60fps & cool battery
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isMobileGpu) {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(dpr);
      composer.setSize(initW, initH);
      const renderPass = new RenderPass(scene, camera);
      composer.addPass(renderPass);

      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(initW, initH),
        0.28, // subtle cinema lens halation
        0.48,
        1.08  // strict HDR threshold: only emissive neural pulses bloom, metals/carbon stay razor-sharp!
      );
      composer.addPass(bloomPass);

      const outputPass = new OutputPass();
      composer.addPass(outputPass);
    }

    // Physical Key, Rim & Internal Accent Lights
    const keyLight = new THREE.DirectionalLight(0xf6f9ff, 1.85);
    keyLight.position.set(-6, 7, 7);
    scene.add(keyLight);

    const mintRimLight = new THREE.DirectionalLight(0x68f5b4, 1.65);
    mintRimLight.position.set(7, 2, -5);
    scene.add(mintRimLight);

    const sapphireBackLight = new THREE.DirectionalLight(0x3a6cff, 1.45);
    sapphireBackLight.position.set(-4, -6, -6);
    scene.add(sapphireBackLight);

    // 1. ASTRONOMICAL PINPOINT DEEP-SPACE STARFIELD & SUBTLE VOLUMETRIC BACKDROP
    const starCount = 1100;
    const starPos = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const palette = [
      new THREE.Color(0xdbe8ff),
      new THREE.Color(0xffffff),
      new THREE.Color(0xa6c8ff),
      new THREE.Color(0xffe7c4),
    ];
    for (let i = 0; i < starCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const r = 75 + Math.random() * 25;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPos[i * 3 + 2] = r * Math.cos(phi);
      const col = palette[i % palette.length];
      const dim = 0.25 + Math.pow(Math.random(), 2.2) * 0.75;
      starColors[i * 3] = col.r * dim;
      starColors[i * 3 + 1] = col.g * dim;
      starColors[i * 3 + 2] = col.b * dim;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.14,
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    // 2. PBR MATERIALS (3K Carbon-Fiber Clearcoat, Brushed Aerospace Titanium, Dark Chrome, Optical Diamond Crystal)
    const maxAniso = Math.min(isMobileGpu ? 2 : 8, renderer.capabilities.getMaxAnisotropy());
    const cfTex = createCarbonFiberTextures(maxAniso, isMobileGpu);
    const brushedNormal = createBrushedMetalNormalMap(maxAniso, isMobileGpu);

    const carbonFiberMat = new THREE.MeshPhysicalMaterial({
      map: cfTex.albedo,
      normalMap: cfTex.normal,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: cfTex.roughness,
      metalness: 0.25,
      roughness: 0.36,
      clearcoat: 1.0,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.15,
    });

    const darkTitaniumMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x1b2232),
      normalMap: brushedNormal,
      normalScale: new THREE.Vector2(0.22, 0.22),
      metalness: 0.94,
      roughness: 0.26,
      clearcoat: 0.3,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.2,
    });

    const satinTitaniumMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x7c8aa3),
      normalMap: brushedNormal,
      normalScale: new THREE.Vector2(0.25, 0.25),
      metalness: 0.96,
      roughness: 0.28,
      envMapIntensity: 1.18,
    });

    const obsidianChromeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x0d121d),
      metalness: 0.95,
      roughness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 2.0,
    });

    const diamondCrystalMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(isMobileGpu ? 0x2fd38a : 0xeafdf5),
      metalness: isMobileGpu ? 0.15 : 0.0,
      roughness: 0.04,
      transmission: isMobileGpu ? 0 : 0.93,
      transparent: isMobileGpu,
      opacity: isMobileGpu ? 0.42 : 1.0,
      ior: 2.38, // optical diamond refractive index
      thickness: 2.2,
      attenuationColor: new THREE.Color(0x115e46),
      attenuationDistance: 1.9,
      iridescence: isMobileGpu ? 0.35 : 0.65,
      iridescenceIOR: 1.7,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: isMobileGpu ? 1.8 : 2.4,
      flatShading: true,
    });

    const hdrMintEmissiveMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x5df0a8),
      emissive: new THREE.Color(0x5df0a8),
      emissiveIntensity: 2.6, // exceeds 0.86 bloom threshold for clean photographic glow
      roughness: 0.2,
      metalness: 0.1,
    });

    const hdrSapphireEmissiveMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x5ea2ff),
      emissive: new THREE.Color(0x3a78ff),
      emissiveIntensity: 2.4,
      roughness: 0.2,
      metalness: 0.1,
    });

    const hdrGoldEmissiveMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xffdca0),
      emissive: new THREE.Color(0xffb84d),
      emissiveIntensity: 2.5,
      roughness: 0.2,
    });

    // =========================================================================
    // 3. ASSEMBLE THE HYPER-REALISTIC CARBON NEURAL CORE SCULPTURE
    // =========================================================================
    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    // Subtle Backlight Volumetric Halo behind the hardware so dark carbon edges separate cleanly from space
    const haloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColA: { value: new THREE.Color(0x1c4596) },
        uColB: { value: new THREE.Color(0x1c7c54) },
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
          float a = pow(clamp(1.0 - d, 0.0, 1.0), 3.0) * 0.42;
          vec3 c = mix(uColB, uColA, smoothstep(0.1, 0.85, d));
          gl_FragColor = vec4(c * a, a);
        }
      `,
    });
    const haloPlane = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 7.2), haloMat);
    haloPlane.position.z = -1.2;
    worldGroup.add(haloPlane);

    const chassisGroup = new THREE.Group();
    chassisGroup.rotation.z = 0.24;
    worldGroup.add(chassisGroup);

    // Internal dynamic point light illuminating inner titanium struts & crystal facets from within
    const corePointLight = new THREE.PointLight(0x5df0a8, 4.5, 8, 1.6);
    chassisGroup.add(corePointLight);

    // --- A. INNER LIVING NEURAL SYNAPSE NETWORK & REFRACTIVE DIAMOND CRYSTAL HEART ---
    const innerHeartGroup = new THREE.Group();
    chassisGroup.add(innerHeartGroup);

    // Radiant inner neural nucleus
    const nucleusMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.24, 3),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: new THREE.Color(0x72ffc0),
        emissiveIntensity: 3.4,
        roughness: 0.1,
      })
    );
    innerHeartGroup.add(nucleusMesh);

    // 16 Synaptic Nodes + Curved 3D Fiber-Optic Conduits + Traveling Action-Potential Light Pulses
    const synapseNodes: THREE.Vector3[] = [];
    const nodeCount = 16;
    const nodeHousingGeo = new THREE.SphereGeometry(0.048, 16, 16);
    const nodeCoreGeo = new THREE.SphereGeometry(0.028, 12, 12);

    for (let i = 0; i < nodeCount; i++) {
      const y = 1 - (i / (nodeCount - 1)) * 2;
      const rAtY = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = i * 2.39996323;
      const rad = i % 2 === 0 ? 0.58 : 0.72;
      const pos = new THREE.Vector3(Math.cos(theta) * rAtY * rad, y * rad, Math.sin(theta) * rAtY * rad);
      synapseNodes.push(pos);

      const collar = new THREE.Mesh(nodeHousingGeo, satinTitaniumMat);
      collar.position.copy(pos);
      innerHeartGroup.add(collar);

      const spark = new THREE.Mesh(
        nodeCoreGeo,
        i % 3 === 0 ? hdrGoldEmissiveMat : i % 2 === 0 ? hdrMintEmissiveMat : hdrSapphireEmissiveMat
      );
      spark.position.copy(pos).multiplyScalar(1.03);
      innerHeartGroup.add(spark);
    }

    // Build curved fiber-optic pathways & animated pulse beads
    const fiberCurves: THREE.CatmullRomCurve3[] = [];
    const pulseMeshes: Array<{ mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3; speed: number; offset: number }> = [];
    const fiberMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b6e6c,
      metalness: 0.2,
      roughness: 0.15,
      transmission: 0.6,
      thickness: 0.2,
      emissive: new THREE.Color(0x164e46),
      emissiveIntensity: 0.7,
    });
    const pulseGeo = new THREE.SphereGeometry(0.024, 10, 10);

    for (let i = 0; i < nodeCount; i++) {
      const a = synapseNodes[i];
      const b = synapseNodes[(i + 3) % nodeCount];
      const mid = a.clone().add(b).multiplyScalar(0.34); // bows inward through nucleus
      const curve = new THREE.CatmullRomCurve3([a, mid, b]);
      fiberCurves.push(curve);

      const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.009, 8, false);
      const tubeMesh = new THREE.Mesh(tubeGeo, fiberMat);
      innerHeartGroup.add(tubeMesh);

      const pulseMesh = new THREE.Mesh(
        pulseGeo,
        i % 2 === 0 ? hdrMintEmissiveMat : hdrSapphireEmissiveMat
      );
      innerHeartGroup.add(pulseMesh);
      pulseMeshes.push({
        mesh: pulseMesh,
        curve,
        speed: 0.28 + (i % 5) * 0.08,
        offset: (i / nodeCount) % 1,
      });
    }

    // Faceted Refractive Diamond-Quartz Crystal Encasing the Neural Network
    const crystalShell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.96, 1), diamondCrystalMat);
    chassisGroup.add(crystalShell);

    // Precision Satin-Titanium Crystal Retention Cage (machined struts around crystal vertices)
    const cageWireGeo = new THREE.IcosahedronGeometry(0.985, 1);
    const cageEdges = new THREE.EdgesGeometry(cageWireGeo);
    const posAttr = cageEdges.attributes.position;
    const strutGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 8);
    const jointGeo = new THREE.SphereGeometry(0.026, 12, 12);
    const placedVertices = new Set<string>();

    for (let i = 0; i < posAttr.count; i += 2) {
      const v1 = new THREE.Vector3().fromBufferAttribute(posAttr, i);
      const v2 = new THREE.Vector3().fromBufferAttribute(posAttr, i + 1);
      const dir = v2.clone().sub(v1);
      const len = dir.length();
      const mid = v1.clone().add(v2).multiplyScalar(0.5);

      const strut = new THREE.Mesh(strutGeo, satinTitaniumMat);
      strut.scale.set(1, len, 1);
      strut.position.copy(mid);
      strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      chassisGroup.add(strut);

      for (const v of [v1, v2]) {
        const key = `${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)}`;
        if (!placedVertices.has(key)) {
          placedVertices.add(key);
          const joint = new THREE.Mesh(jointGeo, darkTitaniumMat);
          joint.position.copy(v);
          chassisGroup.add(joint);
        }
      }
    }

    // --- B. 12 ARTICULATED 3K CARBON-FIBER & TITANIUM ARMOR CELLS (Dodecahedral Radial Arrangement) ---
    // Positioned along the 12 vertices of an icosahedron (dual of dodecahedron) with open windows & breathing pistons!
    const phiGolden = (1 + Math.sqrt(5)) / 2;
    const rawDirs = [
      [-1, phiGolden, 0],
      [1, phiGolden, 0],
      [-1, -phiGolden, 0],
      [1, -phiGolden, 0],
      [0, -1, phiGolden],
      [0, 1, phiGolden],
      [0, -1, -phiGolden],
      [0, 1, -phiGolden],
      [phiGolden, 0, -1],
      [phiGolden, 0, 1],
      [-phiGolden, 0, -1],
      [-phiGolden, 0, 1],
    ].map((arr) => new THREE.Vector3(arr[0], arr[1], arr[2]).normalize());

    const hexPlateGeo = createChamferedHexPlateGeometry(0.52, 0.085);
    const bezelPlateGeo = createChamferedHexPlateGeometry(0.45, 0.105);
    const pistonGeo = new THREE.CylinderGeometry(0.022, 0.028, 0.42, 12);

    const armorCells: Array<{ group: THREE.Group; dir: THREE.Vector3; phase: number }> = [];

    rawDirs.forEach((dir, idx) => {
      const cellGroup = new THREE.Group();
      const baseDist = 1.44;
      cellGroup.position.copy(dir).multiplyScalar(baseDist);
      cellGroup.lookAt(dir.clone().multiplyScalar(baseDist + 2));

      // Main Clearcoated 3K Carbon-Fiber Beveled Armor Plate
      const cfPlate = new THREE.Mesh(hexPlateGeo, carbonFiberMat);
      cellGroup.add(cfPlate);

      // Recessed Brushed Dark-Titanium Inner Bezel Liner
      const tiBezel = new THREE.Mesh(bezelPlateGeo, darkTitaniumMat);
      tiBezel.position.z = -0.015;
      cellGroup.add(tiBezel);

      // 6 Micro-Machined Satin Titanium Hex Fastener Pins on Plate Corners
      for (let c = 0; c < 6; c++) {
        const a = (c / 6) * Math.PI * 2 + Math.PI / 6;
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.13, 8), satinTitaniumMat);
        pin.rotation.x = Math.PI / 2;
        pin.position.set(Math.cos(a) * 0.41, Math.sin(a) * 0.41, 0.01);
        cellGroup.add(pin);
      }

      // Glowing Micro-LED Telemetry Strip inlaid along top & bottom aperture bevel
      const ledBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.014, 0.02),
        idx % 3 === 0 ? hdrSapphireEmissiveMat : hdrMintEmissiveMat
      );
      ledBar.position.set(0, 0.245, 0.045);
      cellGroup.add(ledBar);

      // Hydraulic Titanium Mounting Piston connecting armor cell inward toward retention cage
      const piston = new THREE.Mesh(pistonGeo, satinTitaniumMat);
      piston.rotation.x = Math.PI / 2;
      piston.position.set(0, 0.34, -0.24);
      cellGroup.add(piston);

      chassisGroup.add(cellGroup);
      armorCells.push({ group: cellGroup, dir, phase: idx * 0.65 });
    });

    // --- C. THREE CONCENTRIC CNC-MACHINED AEROSPACE GIMBAL RINGS ---
    const gimbalSystem = new THREE.Group();
    worldGroup.add(gimbalSystem);

    // Gimbal 1 (Inner Brushed Dark-Titanium Ring with Recessed Mint Optical Track & Bearing Clamps)
    const gimbal1 = new THREE.Group();
    gimbal1.rotation.set(Math.PI * 0.36, 0.2, 0.15);
    const g1Mesh = new THREE.Mesh(createMachinedGimbalGeometry(1.92, 0.095, 0.075), darkTitaniumMat);
    gimbal1.add(g1Mesh);
    const g1Track = new THREE.Mesh(new THREE.TorusGeometry(1.92, 0.008, 12, 128), hdrMintEmissiveMat);
    g1Track.rotation.x = Math.PI / 2;
    gimbal1.add(g1Track);
    for (let b = 0; b < 4; b++) {
      const ang = (b / 4) * Math.PI * 2;
      const clampBlock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.14), satinTitaniumMat);
      clampBlock.position.set(Math.cos(ang) * 1.92, 0, Math.sin(ang) * 1.92);
      clampBlock.lookAt(0, 0, 0);
      gimbal1.add(clampBlock);
    }
    gimbalSystem.add(gimbal1);

    // Gimbal 2 (Middle Satin Aerospace Titanium Vernier Ring with Sapphire Optical Pips)
    const gimbal2 = new THREE.Group();
    gimbal2.rotation.set(-Math.PI * 0.28, -0.45, 0.3);
    const g2Mesh = new THREE.Mesh(createMachinedGimbalGeometry(2.22, 0.075, 0.11), satinTitaniumMat);
    gimbal2.add(g2Mesh);
    for (let n = 0; n < 12; n++) {
      const ang = (n / 12) * Math.PI * 2;
      const notch = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, 0.125, 0.095),
        n % 3 === 0 ? hdrSapphireEmissiveMat : darkTitaniumMat
      );
      notch.position.set(Math.cos(ang) * 2.22, 0, Math.sin(ang) * 2.22);
      notch.lookAt(0, 0, 0);
      gimbal2.add(notch);
    }
    gimbalSystem.add(gimbal2);

    // Gimbal 3 (Outer Obsidian-Chrome Halo Ring + 8 Orbiting Knowledge Sector Satellites)
    const gimbal3 = new THREE.Group();
    gimbal3.rotation.set(Math.PI * 0.46, 0.72, -0.2);
    const g3Mesh = new THREE.Mesh(createMachinedGimbalGeometry(2.56, 0.055, 0.055), obsidianChromeMat);
    gimbal3.add(g3Mesh);

    // 8 Sector Satellites (precision titanium pods with crystal lenses)
    const satCrystalGeo = new THREE.OctahedronGeometry(0.065, 0);
    const satPodGeo = new THREE.CylinderGeometry(0.082, 0.082, 0.045, 16);
    for (let s = 0; s < 8; s++) {
      const ang = (s / 8) * Math.PI * 2;
      const satGroup = new THREE.Group();
      satGroup.position.set(Math.cos(ang) * 2.56, 0, Math.sin(ang) * 2.56);
      satGroup.lookAt(0, 0, 0);

      const pod = new THREE.Mesh(satPodGeo, darkTitaniumMat);
      satGroup.add(pod);

      const jewel = new THREE.Mesh(
        satCrystalGeo,
        s % 2 === 0 ? hdrMintEmissiveMat : hdrGoldEmissiveMat
      );
      jewel.scale.setScalar(0.58);
      satGroup.add(jewel);

      const lensCover = new THREE.Mesh(satCrystalGeo, diamondCrystalMat);
      satGroup.add(lensCover);

      gimbal3.add(satGroup);
    }
    gimbalSystem.add(gimbal3);

    // =========================================================================
    // 4. SCROLL & INERTIAL MOTION CHOREOGRAPHY LOOP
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
    let spinPhase = 0;
    let clockTime = 0;

    const ENTRY_DUR = 1.85;
    const ENTRY_START_Y = -5.2;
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

      // Normalized page scroll progress p in [0, 1]
      const docEl = document.documentElement;
      const maxScroll = Math.max(1, docEl.scrollHeight - window.innerHeight);
      const pTarget = clamp(window.scrollY / maxScroll, 0, 1);
      curP += (pTarget - curP) * (reduced ? 1 : Math.min(1, dt * 4.8));

      // Physical scroll-velocity inertia for mechanical aperture & gimbal spin-up!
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

      const dampK = reduced ? 1 : Math.min(1, dt * 3.4);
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

      worldGroup.position.set(curX, curY + entryY, 0);
      worldGroup.scale.setScalar(curS);

      if (!reduced) {
        clockTime += dt;
        spinPhase += dt * (0.16 + scrollVelocity * 0.35);
      }

      // 3D Multi-Axis Rotation coupled directly to Scroll + continuous precision drift
      chassisGroup.rotation.y = 0.65 + spinPhase + curP * Math.PI * 1.95;
      chassisGroup.rotation.x = 0.18 + Math.sin(curP * Math.PI * 1.5) * 0.42;

      innerHeartGroup.rotation.y = -spinPhase * 1.4;
      crystalShell.rotation.y = spinPhase * 0.35;

      // Subtle hydraulic breathing actuation on the 12 Carbon-Fiber Armor Cells!
      // Expands slightly as you scroll so you peer deeper into the refracting diamond crystal!
      for (const cell of armorCells) {
        const breathe =
          1.44 +
          (reduced ? 0 : Math.sin(clockTime * 1.35 + cell.phase) * 0.025) +
          scrollVelocity * 0.065;
        cell.group.position.copy(cell.dir).multiplyScalar(breathe);
      }

      // Traveling neural light pulses racing along the 16 3D fiber-optic conduits
      for (const p of pulseMeshes) {
        const t = (clockTime * p.speed + p.offset) % 1;
        p.curve.getPointAt(t, p.mesh.position);
      }

      // Dynamic internal neural core pulse illumination
      corePointLight.intensity = 4.2 + Math.sin(clockTime * 2.6) * 0.8 + scrollVelocity * 1.8;

      // Gyroscopic aerospace gimbal rings counter-precessing in 3D
      gimbal1.rotation.z = spinPhase * 1.35 + curP * Math.PI * 1.6;
      gimbal1.rotation.x = Math.PI * 0.36 + curP * 0.65;

      gimbal2.rotation.y = -0.45 - spinPhase * 0.95 - curP * Math.PI * 1.3;
      gimbal2.rotation.z = 0.3 + Math.sin(curP * Math.PI) * 0.5;

      gimbal3.rotation.z = -0.2 + spinPhase * 0.65 + curP * Math.PI * 1.1;
      gimbal3.rotation.y = 0.72 + curP * 0.85;

      haloPlane.quaternion.copy(camera.quaternion);
      starField.rotation.y = curP * 0.12 + clockTime * 0.006;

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
      cfTex.roughness.dispose();
      brushedNormal.dispose();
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
