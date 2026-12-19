import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FacePreset } from '../shared/world.ts';

export interface LoftRing {
  y: number;
  rx: number;
  rz: number;
  ox?: number;
  oz?: number;
  /** Superellipse exponent: 2 = ellipse, 2.6..3.2 = slightly squared anatomical muscle/box */
  pow?: number;
  /** Optional subtle chest/back asymmetry (+Z bulge vs -Z flatten) */
  frontScale?: number;
  backScale?: number;
  /** Slight organic cloth crease ripple */
  rippleAmp?: number;
  rippleFreq?: number;
  ripplePhase?: number;
}

/**
 * Generates a smooth, watertight lofted BufferGeometry with clean UVs and normals
 * from a stack of elliptical/superelliptical horizontal cross-section rings.
 */
export function createLoftGeometry(
  rings: LoftRing[],
  radialSegs = 16,
  capBottom = false,
  capTop = false,
): THREE.BufferGeometry {
  const numRings = rings.length;
  const cols = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const yMin = rings[0].y;
  const yMax = rings[numRings - 1].y;
  const ySpan = Math.max(1e-4, yMax - yMin);

  for (let r = 0; r < numRings; r++) {
    const ring = rings[r];
    const ox = ring.ox ?? 0;
    const oz = ring.oz ?? 0;
    const p = ring.pow ?? 2.0;
    const frontS = ring.frontScale ?? 1.0;
    const backS = ring.backScale ?? 1.0;
    const rAmp = ring.rippleAmp ?? 0;
    const rFreq = ring.rippleFreq ?? 5;
    const rPhase = ring.ripplePhase ?? 0;
    const v = (ring.y - yMin) / ySpan;

    for (let c = 0; c <= radialSegs; c++) {
      const u = c / radialSegs;
      const theta = u * Math.PI * 2;
      const sx = Math.sin(theta);
      const cz = Math.cos(theta);
      const nx = Math.sign(sx) * Math.pow(Math.max(Math.abs(sx), 1e-6), 2 / p);
      const nz = Math.sign(cz) * Math.pow(Math.max(Math.abs(cz), 1e-6), 2 / p);
      const zScale = nz >= 0 ? frontS : backS;
      const ripple = rAmp > 0 ? Math.sin(theta * rFreq + rPhase) * rAmp : 0;

      const x = ox + nx * (ring.rx + ripple);
      const z = oz + nz * (ring.rz * zScale + ripple);
      positions.push(x, ring.y, z);
      uvs.push(u, v);
    }
  }

  for (let r = 0; r < numRings - 1; r++) {
    for (let c = 0; c < radialSegs; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, b, d, b, e, d);
    }
  }

  if (capBottom) {
    const cIdx = positions.length / 3;
    const bRing = rings[0];
    positions.push(bRing.ox ?? 0, bRing.y, bRing.oz ?? 0);
    uvs.push(0.5, 0);
    for (let c = 0; c < radialSegs; c++) {
      indices.push(cIdx, c + 1, c);
    }
  }

  if (capTop) {
    const cIdx = positions.length / 3;
    const tRing = rings[numRings - 1];
    positions.push(tRing.ox ?? 0, tRing.y, tRing.oz ?? 0);
    uvs.push(0.5, 1);
    const start = (numRings - 1) * cols;
    for (let c = 0; c < radialSegs; c++) {
      indices.push(cIdx, start + c, start + c + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an open-front shell loft (e.g. open bomber jacket draped around torso).
 */
export function createOpenJacketLoft(
  rings: LoftRing[],
  halfGapRad: number,
  radialSegs = 20,
): THREE.BufferGeometry {
  const numRings = rings.length;
  const cols = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const yMin = rings[0].y;
  const yMax = rings[numRings - 1].y;
  const ySpan = Math.max(1e-4, yMax - yMin);

  const thetaStart = halfGapRad;
  const thetaSpan = Math.PI * 2 - halfGapRad * 2;

  for (let r = 0; r < numRings; r++) {
    const ring = rings[r];
    const ox = ring.ox ?? 0;
    const oz = ring.oz ?? 0;
    const p = ring.pow ?? 2.3;
    const frontS = ring.frontScale ?? 1.0;
    const backS = ring.backScale ?? 1.0;
    const rAmp = ring.rippleAmp ?? 0;
    const rPhase = ring.ripplePhase ?? 0;
    const v = (ring.y - yMin) / ySpan;

    for (let c = 0; c <= radialSegs; c++) {
      const u = c / radialSegs;
      const theta = thetaStart + u * thetaSpan;
      const sx = Math.sin(theta);
      const cz = Math.cos(theta);
      const nx = Math.sign(sx) * Math.pow(Math.max(Math.abs(sx), 1e-6), 2 / p);
      const nz = Math.sign(cz) * Math.pow(Math.max(Math.abs(cz), 1e-6), 2 / p);
      const zScale = nz >= 0 ? frontS : backS;
      const fold = rAmp > 0 ? Math.sin(u * Math.PI * 6 + rPhase) * rAmp : 0;

      positions.push(ox + nx * (ring.rx + fold), ring.y, oz + nz * (ring.rz * zScale + fold));
      uvs.push(u, v);
    }
  }

  for (let r = 0; r < numRings - 1; r++) {
    for (let c = 0; c < radialSegs; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, b, d, b, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Natural draped pullover hood sculpted smoothly around the collar & upper back
 * (replaces the doughnut-looking torus!).
 */
export function buildDrapedHoodGeo(isHero: boolean): THREE.BufferGeometry {
  const segs = isHero ? 24 : 16;
  const rings: LoftRing[] = [
    { y: -0.025, rx: 0.148, rz: 0.118, oz: -0.056, pow: 2.35, backScale: 1.48, rippleAmp: 0.008, rippleFreq: 6, ripplePhase: 0.4 },
    { y: 0.045, rx: 0.156, rz: 0.128, oz: -0.068, pow: 2.3, backScale: 1.56, rippleAmp: 0.010, rippleFreq: 5, ripplePhase: 1.1 },
    { y: 0.115, rx: 0.146, rz: 0.120, oz: -0.052, pow: 2.2, backScale: 1.46, rippleAmp: 0.009, rippleFreq: 5, ripplePhase: 2.0 },
    { y: 0.172, rx: 0.126, rz: 0.112, oz: -0.026, pow: 2.15, backScale: 1.28, rippleAmp: 0.005, rippleFreq: 4, ripplePhase: 0.8 },
    { y: 0.214, rx: 0.104, rz: 0.104, oz: -0.012, pow: 2.05, backScale: 1.12 },
  ];
  const geo = createOpenJacketLoft(rings, 0.56, segs);
  return geo;
}

/**
 * Anatomically sculpted African male cranium & face with brow ridge,
 * recessed orbital sockets, prominent cheekbones, strong jawline & chin.
 */
export function buildSculptedHeadGeo(preset: FacePreset, isHero: boolean): THREE.BufferGeometry {
  const segW = isHero ? 32 : 16;
  const segH = isHero ? 24 : 12;
  const geo = new THREE.SphereGeometry(0.115, segW, segH);
  const pos = geo.attributes.position;

  const jawWidth = preset === 'broad' ? 1.07 : preset === 'angular' ? 0.91 : 0.98;
  const cheekBoost = preset === 'broad' ? 0.012 : preset === 'angular' ? 0.016 : 0.013;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Balanced, authentic young adult male cranial ratio
    x *= 0.89;
    y *= 1.14;
    z *= 1.03;

    const frontMask = THREE.MathUtils.clamp((z - 0.01) / 0.1, 0, 1);

    // Natural occipital rounding at back of skull
    if (z < -0.02 && y > -0.03) {
      z -= 0.011 * Math.sin(THREE.MathUtils.clamp((y + 0.03) / 0.16, 0, 1) * Math.PI);
    }

    // Taper lower face into strong masculine jawline & defined chin
    if (y < -0.012) {
      const jt = THREE.MathUtils.clamp((-0.012 - y) / 0.122, 0, 1);
      const angleBump = Math.sin(jt * Math.PI) * 0.012 * jawWidth;
      x *= THREE.MathUtils.lerp(1.0, 0.61 * jawWidth, jt * jt);
      x += Math.sign(x) * angleBump * (1 - frontMask * 0.5);
      if (z > 0.01 && Math.abs(x) < 0.048) {
        z += jt * 0.022 * Math.exp(-Math.pow(x / 0.032, 2));
      }
      if (y < -0.104 && z < 0.042) {
        y = THREE.MathUtils.lerp(y, -0.104, 0.5);
      }
    }

    // Slight temple narrowing above brow
    if (y > 0.035 && y < 0.09 && Math.abs(x) > 0.058 && z > -0.01) {
      x *= 0.94;
    }

    // Sculpted cheekbones (zygomatic arches)
    const cheekBand = Math.exp(-Math.pow((y - 0.008) / 0.026, 2));
    const sideMask = THREE.MathUtils.clamp((Math.abs(x) - 0.026) / 0.058, 0, 1);
    if (z > 0.015) {
      x += Math.sign(x) * cheekBand * sideMask * cheekBoost * 0.66;
      z += cheekBand * sideMask * cheekBoost * 0.50;
    }

    // Strong masculine brow ridge
    const browBand = Math.exp(-Math.pow((y - 0.046) / 0.016, 2));
    if (z > 0.05 && Math.abs(x) < 0.068) {
      z += browBand * 0.012 * (1 - Math.pow(x / 0.068, 2));
    }

    // Recessed orbital sockets so sculpted eyelids & irises sit naturally deep
    const eyeY = 0.024;
    const eyeX = 0.036;
    for (const s of [-1, 1]) {
      const dx = (x - s * eyeX) / 0.022;
      const dy = (y - eyeY) / 0.015;
      const d2 = dx * dx + dy * dy;
      if (z > 0.05 && d2 < 1.85) {
        z -= 0.012 * Math.exp(-d2 * 1.45);
      }
    }

    // Subtle philtrum & lip mound projection
    const mouthY = -0.046;
    if (z > 0.06 && Math.abs(x) < 0.038) {
      const md = Math.pow((y - mouthY) / 0.022, 2);
      z += 0.007 * Math.exp(-md) * (1 - Math.pow(x / 0.038, 2));
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an organic multi-fingered sculpted hand (wrist flare + palm + thenar pad
 * + 5 tapered, naturally curved fingers with subtle fingernail bevel) in ONE draw call!
 */
export function buildSculptedHand(
  side: -1 | 1,
  skinMat: THREE.Material,
  castShadow: boolean,
  isHero: boolean,
): THREE.Group {
  const hand = new THREE.Group();
  const parts: THREE.BufferGeometry[] = [];

  // Wrist flare smoothly bridging Forearm bone into palm
  const wristGeo = createLoftGeometry(
    [
      { y: -0.004, rx: 0.030, rz: 0.021, pow: 2.2 },
      { y: 0.022, rx: 0.028, rz: 0.022, pow: 2.1 },
    ],
    isHero ? 12 : 8,
    true,
    true,
  );
  parts.push(wristGeo);

  // Tapered anatomical palm (wider across MCP knuckles, subtle palmar hollow)
  const palmGeo = createLoftGeometry(
    [
      { y: 0.0, rx: 0.029, rz: 0.020, pow: 2.3 },
      { y: -0.042, rx: 0.037, rz: 0.0175, pow: 2.6, frontScale: 0.84, backScale: 1.06 },
      { y: -0.086, rx: 0.041, rz: 0.0155, pow: 2.65, frontScale: 0.88, backScale: 1.08 },
    ],
    isHero ? 14 : 8,
    true,
    true,
  );
  parts.push(palmGeo);

  // Muscular thenar eminence (thumb pad)
  const thumbBase = new THREE.SphereGeometry(0.0185, 8, 7);
  thumbBase.scale(0.86, 1.38, 0.92);
  thumbBase.translate(-side * 0.022, -0.042, 0.013);
  parts.push(thumbBase);

  // Subtle knuckle ridge spheres across palm edge
  if (isHero) {
    for (const kx of [-0.027, -0.009, 0.009, 0.026]) {
      const k = new THREE.SphereGeometry(0.0092, 6, 5);
      k.scale(1.0, 0.85, 1.08);
      k.translate(kx, -0.084, -0.006);
      parts.push(k);
    }
  }

  const addFinger = (
    root: THREE.Vector3,
    mid: THREE.Vector3,
    tip: THREE.Vector3,
    baseRadius: number,
  ) => {
    const curve = new THREE.CatmullRomCurve3([root, mid, tip]);
    const tube = new THREE.TubeGeometry(curve, isHero ? 7 : 4, baseRadius, isHero ? 8 : 5, false);
    const fp = tube.attributes.position;
    for (let i = 0; i < fp.count; i++) {
      const vx = fp.getX(i);
      const vy = fp.getY(i);
      const vz = fp.getZ(i);
      const t = THREE.MathUtils.clamp((root.y - vy) / Math.max(0.02, root.y - tip.y), 0, 1);
      const pt = curve.getPoint(t);
      // Slight gentle knuckle swell around t=0.45, graceful taper at tip
      const knuckleSwell = Math.exp(-Math.pow((t - 0.42) / 0.14, 2)) * 0.08;
      const s = THREE.MathUtils.lerp(1.06, 0.60, t) + knuckleSwell;
      fp.setXYZ(i, pt.x + (vx - pt.x) * s, pt.y + (vy - pt.y) * s, pt.z + (vz - pt.z) * s);
    }
    tube.computeVertexNormals();
    parts.push(tube);

    const cap = new THREE.SphereGeometry(baseRadius * 0.62, 6, 5);
    cap.scale(1.0, 0.92, 0.86);
    cap.translate(tip.x, tip.y, tip.z);
    parts.push(cap);
  };

  // Relaxed natural athletic hand spread (index to pinky)
  const fingerSpecs: Array<{ x: number; spreadX: number; len: number; rad: number; curlZ: number }> = [
    { x: -side * 0.028, spreadX: -side * 0.005, len: 0.080, rad: 0.0086, curlZ: 0.021 },
    { x: -side * 0.010, spreadX: -side * 0.001, len: 0.088, rad: 0.0090, curlZ: 0.026 },
    { x: side * 0.009, spreadX: side * 0.002, len: 0.082, rad: 0.0084, curlZ: 0.028 },
    { x: side * 0.027, spreadX: side * 0.005, len: 0.066, rad: 0.0072, curlZ: 0.027 },
  ];
  for (const f of fingerSpecs) {
    addFinger(
      new THREE.Vector3(f.x, -0.084, 0.002),
      new THREE.Vector3(f.x + f.spreadX * 0.5, -0.084 - f.len * 0.55, f.curlZ * 0.68),
      new THREE.Vector3(f.x + f.spreadX - side * 0.009, -0.084 - f.len, f.curlZ),
      f.rad,
    );
  }

  // Opposable thumb on medial front side
  addFinger(
    new THREE.Vector3(-side * 0.032, -0.044, 0.016),
    new THREE.Vector3(-side * 0.048, -0.075, 0.034),
    new THREE.Vector3(-side * 0.039, -0.104, 0.048),
    0.0102,
  );

  const normalized = parts.map((g) => {
    const ni = g.index ? g.toNonIndexed() : g;
    if (!ni.attributes.uv) {
      const cnt = ni.attributes.position.count;
      ni.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(cnt * 2), 2));
    }
    return ni;
  });
  const merged = mergeGeometries(normalized, false);
  parts.forEach((g) => g.dispose());
  normalized.forEach((g) => g.dispose());

  if (merged) {
    const mesh = new THREE.Mesh(merged, skinMat);
    mesh.castShadow = castShadow;
    hand.add(mesh);
  }
  return hand;
}

/**
 * Generates short, textured freeform dreadlock twists rising organically from the crown
 * with a clean barbershop fade silhouette — matches the uploaded Lagos Mall reference!
 * Merged into ONE BufferGeometry for low draw calls on mobile.
 */
export function buildFreeformTwistsGeo(isHero: boolean): THREE.BufferGeometry | null {
  const count = isHero ? 56 : 24;
  const parts: THREE.BufferGeometry[] = [];

  for (let i = 0; i < count; i++) {
    // Fibonacci distribution across upper crown (tapered above temples)
    const t = (i + 0.5) / count;
    const phi = Math.acos(1 - t * 0.56);
    const theta = i * 2.399963229728653;

    const baseRx = 0.092;
    const baseRz = 0.104;
    const bx = Math.sin(phi) * Math.cos(theta) * baseRx;
    const bz = Math.sin(phi) * Math.sin(theta) * baseRz - 0.006;
    const by = 0.068 + Math.cos(phi) * 0.062;

    // Length peaks at center-front crown & drapes slightly forward/outward at edges
    const hash = Math.sin(i * 12.9898) * 43758.5453;
    const rand = hash - Math.floor(hash);
    const len = (isHero ? 0.044 : 0.052) + rand * 0.036 + (bz > 0.03 ? 0.012 : 0);
    const rad = (isHero ? 0.0092 : 0.0125) + rand * 0.0038;

    const outX = Math.sin(phi) * Math.cos(theta);
    const outZ = Math.sin(phi) * Math.sin(theta);
    const droop = t > 0.55 ? 0.35 : -0.15;

    const p0 = new THREE.Vector3(bx, by, bz);
    const p1 = new THREE.Vector3(
      bx + outX * len * 0.55,
      by + Math.cos(phi) * len * 0.55 + 0.012,
      bz + outZ * len * 0.58 + (bz > 0.03 ? 0.014 : 0),
    );
    const p2 = new THREE.Vector3(
      bx + outX * len * 1.12 + (rand - 0.5) * 0.015,
      by + Math.cos(phi) * len * (0.92 - droop * 0.5) + 0.018,
      bz + outZ * len * 1.08 + (bz > 0.025 ? 0.024 : 0),
    );

    const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
    const strand = new THREE.TubeGeometry(curve, isHero ? 5 : 3, rad, isHero ? 6 : 5, false);

    // Taper tips organically so locs aren't blunt cylinders
    const sp = strand.attributes.position;
    for (let k = 0; k < sp.count; k++) {
      const vx = sp.getX(k);
      const vy = sp.getY(k);
      const vz = sp.getZ(k);
      const d0 = p0.distanceTo(new THREE.Vector3(vx, vy, vz));
      const approxT = THREE.MathUtils.clamp(d0 / Math.max(0.02, len), 0, 1);
      if (approxT > 0.65) {
        const pt = curve.getPoint(approxT);
        const s = THREE.MathUtils.lerp(1.0, 0.58, (approxT - 0.65) / 0.35);
        sp.setXYZ(k, pt.x + (vx - pt.x) * s, pt.y + (vy - pt.y) * s, pt.z + (vz - pt.z) * s);
      }
    }
    strand.computeVertexNormals();
    parts.push(strand.index ? strand.toNonIndexed() : strand);

    const tip = new THREE.SphereGeometry(rad * 0.58, 5, 4);
    tip.translate(p2.x, p2.y, p2.z);
    parts.push(tip.index ? tip.toNonIndexed() : tip);
  }

  // Front forehead fringe twists matching the textured line-up in the reference image
  const fringeCount = isHero ? 10 : 5;
  for (let i = 0; i < fringeCount; i++) {
    const u = i / (fringeCount - 1) - 0.5;
    const x = u * 0.132;
    const z = 0.088 - Math.abs(u) * 0.026;
    const y = 0.094 - Math.abs(u) * 0.012;
    const sway = (i % 2 === 0 ? 1 : -1) * 0.012;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, y, z),
      new THREE.Vector3(x + sway * 0.5, y - 0.008, z + 0.024),
      new THREE.Vector3(x + sway, y - 0.028, z + 0.032),
    ]);
    const t = new THREE.TubeGeometry(curve, 4, 0.0088, 5, false);
    parts.push(t.index ? t.toNonIndexed() : t);
  }

  const normalized = parts.map((g) => {
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    return g;
  });
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  return merged;
}

/**
 * Generates a realistic coiled curl-fade hairstyle cluster merged into ONE BufferGeometry.
 */
export function buildCoiledHairTopGeo(isHero: boolean): THREE.BufferGeometry | null {
  const count = isHero ? 115 : 42;
  const parts: THREE.BufferGeometry[] = [];

  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const phi = Math.acos(1 - t * 0.44);
    const theta = i * 2.399963229728653;
    const rx = 0.088;
    const rz = 0.098;
    const x = Math.sin(phi) * Math.cos(theta) * rx;
    const z = Math.sin(phi) * Math.sin(theta) * rz - 0.008;
    const y = 0.088 + Math.cos(phi) * 0.048 + ((i * 7) % 5) * 0.0028;

    const curl = new THREE.IcosahedronGeometry(isHero ? 0.0155 + (i % 3) * 0.0025 : 0.022, 0);
    curl.rotateX((i * 1.1) % Math.PI);
    curl.rotateY((i * 1.7) % Math.PI);
    curl.scale(1.0 + (i % 2) * 0.16, 1.08, 0.96);
    curl.translate(x, y, z);
    parts.push(curl.index ? curl.toNonIndexed() : curl);
  }

  const frontCount = isHero ? 14 : 7;
  for (let i = 0; i < frontCount; i++) {
    const u = i / (frontCount - 1) - 0.5;
    const x = u * 0.125;
    const z = 0.082 - Math.abs(u) * 0.026;
    const y = 0.095 + (1 - Math.abs(u) * 2) * 0.014;
    const curl = new THREE.IcosahedronGeometry(0.0135, 0);
    curl.translate(x, y, z);
    parts.push(curl.index ? curl.toNonIndexed() : curl);
  }

  const normalized = parts.map((g) => {
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    return g;
  });
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  return merged;
}

/**
 * Generates a realistic sculpted shoe / high-top two-tone court sneaker / combat boot / slipper
 * sitting strictly flat at y = -0.095 in LeftFoot/RightFoot local space (world y = 0.000!).
 */
export function buildFootwear(params: {
  style: 'combat_boots' | 'sneakers' | 'slippers';
  shoeColor: string;
  skinMat: THREE.Material;
  leatherBump: THREE.Texture;
  sneakerPanelAlbedo?: THREE.Texture;
  castShadow: boolean;
  disposableMats: THREE.Material[];
}): THREE.Group {
  const { style, shoeColor, skinMat, leatherBump, sneakerPanelAlbedo, castShadow, disposableMats } = params;
  const g = new THREE.Group();

  if (style === 'slippers') {
    const soleMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.88, metalness: 0.04 });
    const upperMat = new THREE.MeshStandardMaterial({ color: shoeColor, bumpMap: leatherBump, bumpScale: 0.0035, roughness: 0.65 });
    disposableMats.push(soleMat, upperMat);

    const soleShape = new THREE.Shape();
    soleShape.moveTo(-0.044, -0.075);
    soleShape.quadraticCurveTo(-0.052, 0.06, -0.044, 0.135);
    soleShape.quadraticCurveTo(0, 0.175, 0.046, 0.135);
    soleShape.quadraticCurveTo(0.052, 0.06, 0.042, -0.075);
    soleShape.quadraticCurveTo(0, -0.095, -0.044, -0.075);
    const soleGeo = new THREE.ExtrudeGeometry(soleShape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 });
    soleGeo.rotateX(Math.PI / 2);
    soleGeo.translate(0, -0.070, 0.03);
    const sole = new THREE.Mesh(soleGeo, soleMat);
    sole.castShadow = castShadow;
    g.add(sole);

    const footMesh = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: -0.07, rx: 0.038, rz: 0.078, oz: 0.038, pow: 2.2 },
          { y: -0.032, rx: 0.034, rz: 0.064, oz: 0.02, pow: 2.1 },
          { y: 0.005, rx: 0.035, rz: 0.038, oz: -0.002 },
        ],
        12,
        true,
        true,
      ),
      skinMat,
    );
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.015, 8, 16, Math.PI), upperMat);
    strap.position.set(0, -0.056, 0.088);
    strap.scale.set(1.02, 0.72, 1.9);
    g.add(footMesh, strap);
    return g;
  }

  // Sculpted sneaker/boot outsole silhouette (bottom strictly flush at y = -0.095)
  const soleShape = new THREE.Shape();
  soleShape.moveTo(-0.047, -0.078);
  soleShape.quadraticCurveTo(-0.054, 0.01, -0.046, 0.055);
  soleShape.quadraticCurveTo(-0.058, 0.118, -0.046, 0.158);
  soleShape.quadraticCurveTo(0, 0.192, 0.048, 0.158);
  soleShape.quadraticCurveTo(0.058, 0.118, 0.046, 0.055);
  soleShape.quadraticCurveTo(0.054, 0.01, 0.047, -0.078);
  soleShape.quadraticCurveTo(0, -0.098, -0.047, -0.078);

  if (style === 'combat_boots') {
    const soleMat = new THREE.MeshStandardMaterial({ color: '#111113', roughness: 0.88, metalness: 0.04 });
    const upperMat = new THREE.MeshStandardMaterial({ color: shoeColor, bumpMap: leatherBump, bumpScale: 0.0035, roughness: 0.56, metalness: 0.14 });
    const laceMat = new THREE.MeshStandardMaterial({ color: '#0b0b0c', roughness: 0.92 });
    disposableMats.push(soleMat, upperMat, laceMat);

    const soleThick = 0.026;
    const soleGeo = new THREE.ExtrudeGeometry(soleShape, { depth: soleThick, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.005, bevelSegments: 2 });
    soleGeo.rotateX(Math.PI / 2);
    soleGeo.translate(0, -0.095 + soleThick + 0.004, 0.025);
    const sole = new THREE.Mesh(soleGeo, soleMat);
    sole.castShadow = castShadow;
    g.add(sole);

    const heel = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.022, 0.082), soleMat);
    heel.position.set(0, -0.084, -0.024);
    g.add(heel);
    for (let tz = 0.03; tz <= 0.17; tz += 0.036) {
      const lug = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.01, 0.018), soleMat);
      lug.position.set(0, -0.090, tz);
      g.add(lug);
    }
    const vamp = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: -0.068, rx: 0.049, rz: 0.122, oz: 0.058, pow: 2.5 },
          { y: -0.042, rx: 0.046, rz: 0.105, oz: 0.045, pow: 2.2 },
          { y: -0.018, rx: 0.041, rz: 0.072, oz: 0.012, pow: 2.1 },
        ],
        16,
        false,
        true,
      ),
      upperMat,
    );
    vamp.castShadow = castShadow;
    const shaft = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: -0.022, rx: 0.047, rz: 0.056, oz: -0.008, pow: 2.2 },
          { y: 0.045, rx: 0.046, rz: 0.052, oz: -0.010, pow: 2.1 },
          { y: 0.112, rx: 0.050, rz: 0.054, oz: -0.010, pow: 2.1 },
          { y: 0.160, rx: 0.053, rz: 0.056, oz: -0.010, pow: 2.1 },
        ],
        14,
        false,
        true,
      ),
      upperMat,
    );
    shaft.castShadow = castShadow;
    g.add(vamp, shaft);
    for (let i = 0; i < 6; i++) {
      const lace = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.006, 0.009), laceMat);
      lace.position.set(0, -0.004 + i * 0.024, 0.048 - Math.min(i, 1) * 0.006);
      lace.rotation.z = i % 2 === 0 ? 0.22 : -0.22;
      g.add(lace);
    }
    const pullTab = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.036, 0.008), upperMat);
    pullTab.position.set(0, 0.168, -0.064);
    g.add(pullTab);
    return g;
  }

  // HIGH-TOP TWO-TONE STREET COURT SNEAKERS (matches reference: white/slate-grey/black!)
  const outsoleMat = new THREE.MeshStandardMaterial({ color: '#1f2329', roughness: 0.9, metalness: 0.04 });
  const midsoleMat = new THREE.MeshStandardMaterial({ color: '#f3f4f6', roughness: 0.62, metalness: 0.02 });
  const whiteLeatherMat = new THREE.MeshStandardMaterial({
    color: shoeColor || '#f2f3f5',
    map: sneakerPanelAlbedo || null,
    bumpMap: leatherBump,
    bumpScale: 0.0022,
    roughness: 0.38,
    metalness: 0.06,
  });
  const slateGreyMat = new THREE.MeshStandardMaterial({
    color: '#6e7682',
    bumpMap: leatherBump,
    bumpScale: 0.0028,
    roughness: 0.44,
    metalness: 0.08,
  });
  const accentBlackMat = new THREE.MeshStandardMaterial({ color: '#16181d', roughness: 0.38, metalness: 0.1 });
  const laceMat = new THREE.MeshStandardMaterial({ color: '#eceef2', roughness: 0.9 });
  disposableMats.push(outsoleMat, midsoleMat, whiteLeatherMat, slateGreyMat, accentBlackMat, laceMat);

  // Dark rubber outsole tread layer (bottom strictly at y = -0.095)
  const outsoleGeo = new THREE.ExtrudeGeometry(soleShape, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.004, bevelSegments: 1 });
  outsoleGeo.rotateX(Math.PI / 2);
  outsoleGeo.translate(0, -0.095 + 0.010, 0.025);
  const outsole = new THREE.Mesh(outsoleGeo, outsoleMat);
  g.add(outsole);

  // Crisp white stitched cupsole midsole directly atop tread
  const midsoleGeo = new THREE.ExtrudeGeometry(soleShape, { depth: 0.019, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.004, bevelSegments: 2 });
  midsoleGeo.rotateX(Math.PI / 2);
  midsoleGeo.translate(0, -0.095 + 0.029, 0.025);
  const midsole = new THREE.Mesh(midsoleGeo, midsoleMat);
  midsole.castShadow = castShadow;
  g.add(midsole);

  // Sculpted white leather vamp / side quarter
  const vampGeo = createLoftGeometry(
    [
      { y: -0.066, rx: 0.050, rz: 0.124, oz: 0.056, pow: 2.5 },
      { y: -0.036, rx: 0.047, rz: 0.106, oz: 0.044, pow: 2.25 },
      { y: -0.004, rx: 0.043, rz: 0.070, oz: 0.010, pow: 2.1 },
    ],
    18,
    false,
    true,
  );
  const vamp = new THREE.Mesh(vampGeo, whiteLeatherMat);
  vamp.castShadow = castShadow;
  g.add(vamp);

  // Slate-grey mudguard toe-box overlay
  const toeOverlay = new THREE.Mesh(
    createLoftGeometry(
      [
        { y: -0.065, rx: 0.0515, rz: 0.062, oz: 0.126, pow: 2.4 },
        { y: -0.044, rx: 0.047, rz: 0.056, oz: 0.120, pow: 2.2 },
        { y: -0.030, rx: 0.038, rz: 0.042, oz: 0.104, pow: 2.0 },
      ],
      14,
      false,
      true,
    ),
    slateGreyMat,
  );
  toeOverlay.castShadow = castShadow;
  g.add(toeOverlay);

  // High-top ankle collar (slate grey padded leather + black inner lining rim)
  const collarGeo = createLoftGeometry(
    [
      { y: -0.024, rx: 0.046, rz: 0.058, oz: -0.012, pow: 2.2 },
      { y: 0.032, rx: 0.048, rz: 0.056, oz: -0.014, pow: 2.15 },
      { y: 0.078, rx: 0.051, rz: 0.058, oz: -0.012, pow: 2.15 },
    ],
    16,
    false,
    true,
  );
  const collar = new THREE.Mesh(collarGeo, slateGreyMat);
  collar.castShadow = castShadow;
  g.add(collar);

  const collarLip = new THREE.Mesh(new THREE.TorusGeometry(0.049, 0.010, 7, 16), accentBlackMat);
  collarLip.rotation.x = Math.PI / 2;
  collarLip.scale.set(1.0, 1.12, 0.9);
  collarLip.position.set(0, 0.076, -0.012);
  g.add(collarLip);

  // Heel counter wrap overlay
  const heelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.051, 0.052, 12, 1, false, Math.PI * 0.55, Math.PI * 0.9), slateGreyMat);
  heelCap.position.set(0, -0.04, -0.028);
  g.add(heelCap);

  // Black iconic dynamic side chevron / swoosh stripe on outer & inner panels
  for (const s of [-1, 1]) {
    const swooshCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.049, -0.044, -0.048),
      new THREE.Vector3(s * 0.052, -0.040, 0.008),
      new THREE.Vector3(s * 0.047, -0.052, 0.062),
      new THREE.Vector3(s * 0.044, -0.036, 0.078),
    ]);
    const swoosh = new THREE.Mesh(new THREE.TubeGeometry(swooshCurve, 10, 0.0072, 6, false), accentBlackMat);
    swoosh.scale.set(0.45, 1.25, 1.0);
    g.add(swoosh);
  }

  // White padded tongue rising cleanly under cargo hem + flat crisscrossed laces
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.095, 0.014), whiteLeatherMat);
  tongue.position.set(0, 0.042, 0.036);
  tongue.rotation.x = -0.26;
  g.add(tongue);

  const tongueTag = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.016, 0.005), accentBlackMat);
  tongueTag.position.set(0, 0.074, 0.038);
  tongueTag.rotation.x = -0.26;
  g.add(tongueTag);

  for (let i = 0; i < 5; i++) {
    const ly = -0.022 + i * 0.019;
    const lz = 0.088 - i * 0.011;
    const lace = new THREE.Mesh(new THREE.BoxGeometry(0.046 - i * 0.002, 0.0055, 0.011), laceMat);
    lace.position.set(0, ly, lz);
    lace.rotation.x = 0.35;
    lace.rotation.z = i % 2 === 0 ? 0.14 : -0.14;
    g.add(lace);
  }

  return g;
}
