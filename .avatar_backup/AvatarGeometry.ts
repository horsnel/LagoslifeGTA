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
      const theta = u * Math.PI * 2; // 0 = +Z front? use sin for X, cos for Z so u=0.5 is front/back cleanly
      const sx = Math.sin(theta);
      const cz = Math.cos(theta);
      // Superellipse projection for crisp anatomical pectorals, delts, quads, jacket edges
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
 * Generates an open-front shell loft (e.g. open bomber jacket draped around torso,
 * leaving chest exposed for inner ribbed white tank top & brass zipper tracks!).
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

  // Wrap from +halfGapRad (viewer left of chest) around back (PI) to 2*PI - halfGapRad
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
 * Anatomically sculpted African male cranium & face with brow ridge,
 * recessed orbital sockets, prominent cheekbones, strong jawline & chin.
 */
export function buildSculptedHeadGeo(preset: FacePreset, isHero: boolean): THREE.BufferGeometry {
  const segW = isHero ? 28 : 16;
  const segH = isHero ? 22 : 12;
  const geo = new THREE.SphereGeometry(0.116, segW, segH);
  const pos = geo.attributes.position;

  const jawWidth = preset === 'broad' ? 1.07 : preset === 'angular' ? 0.91 : 0.98;
  const cheekBoost = preset === 'broad' ? 0.012 : preset === 'angular' ? 0.016 : 0.013;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Overall elongated natural human cranial proportions (taller & deeper front-to-back)
    x *= 0.88;
    y *= 1.13;
    z *= 1.02;

    const frontMask = THREE.MathUtils.clamp((z - 0.01) / 0.1, 0, 1);

    // Back occipital skull rounding
    if (z < -0.02 && y > -0.03) {
      z -= 0.01 * Math.sin(THREE.MathUtils.clamp((y + 0.03) / 0.16, 0, 1) * Math.PI);
    }

    // Taper lower face into strong masculine jaw & chin
    if (y < -0.015) {
      const jt = THREE.MathUtils.clamp((-0.015 - y) / 0.12, 0, 1);
      // Slight jaw angle widening near ear-bottom, then firm chin taper
      const angleBump = Math.sin(jt * Math.PI) * 0.011 * jawWidth;
      x *= THREE.MathUtils.lerp(1.0, 0.62 * jawWidth, jt * jt);
      x += Math.sign(x) * angleBump * (1 - frontMask * 0.55);
      // Subtle forward chin projection
      if (z > 0.01 && Math.abs(x) < 0.048) {
        z += jt * 0.022 * Math.exp(-Math.pow(x / 0.032, 2));
      }
      // Flatten underside under jaw
      if (y < -0.105 && z < 0.04) {
        y = THREE.MathUtils.lerp(y, -0.105, 0.45);
      }
    }

    // Subtle temple narrowing
    if (y > 0.035 && y < 0.09 && Math.abs(x) > 0.06 && z > -0.01) {
      x *= 0.94;
    }

    // Prominent cheekbones (zygomatic arches)
    const cheekBand = Math.exp(-Math.pow((y - 0.008) / 0.028, 2));
    const sideMask = THREE.MathUtils.clamp((Math.abs(x) - 0.028) / 0.06, 0, 1);
    if (z > 0.015) {
      x += Math.sign(x) * cheekBand * sideMask * cheekBoost * 0.65;
      z += cheekBand * sideMask * cheekBoost * 0.48;
    }

    // Subtle brow ridge for realistic masculine light catch
    const browBand = Math.exp(-Math.pow((y - 0.048) / 0.016, 2));
    if (z > 0.05 && Math.abs(x) < 0.068) {
      z += browBand * 0.011 * (1 - Math.pow(x / 0.068, 2));
    }

    // Recessed orbital eye sockets so eyelids & glossy irises sit inside the face
    const eyeY = 0.024;
    const eyeX = 0.037;
    for (const s of [-1, 1]) {
      const dx = (x - s * eyeX) / 0.022;
      const dy = (y - eyeY) / 0.015;
      const d2 = dx * dx + dy * dy;
      if (z > 0.05 && d2 < 1.8) {
        z -= 0.011 * Math.exp(-d2 * 1.4);
      }
    }

    // Flattened/slightly sculpted philtrum & mouth area
    const mouthY = -0.046;
    if (z > 0.06 && Math.abs(x) < 0.036) {
      const md = Math.pow((y - mouthY) / 0.022, 2);
      z += 0.006 * Math.exp(-md) * (1 - Math.pow(x / 0.036, 2));
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an organic multi-fingered sculpted hand (palm + thumb + 4 curled fingers)
 * merged per-material for crisp silhouettes and low draw calls.
 */
export function buildSculptedHand(
  side: -1 | 1,
  skinMat: THREE.Material,
  castShadow: boolean,
  isHero: boolean,
): THREE.Group {
  const hand = new THREE.Group();
  const palmParts: THREE.BufferGeometry[] = [];

  // Tapered fleshy palm with slight palmar curve (wider at knuckles than wrist)
  const palmGeo = createLoftGeometry(
    [
      { y: 0.0, rx: 0.028, rz: 0.019, pow: 2.3 },
      { y: -0.045, rx: 0.036, rz: 0.017, pow: 2.6, frontScale: 0.85 },
      { y: -0.088, rx: 0.040, rz: 0.015, pow: 2.6, frontScale: 0.88 },
    ],
    isHero ? 12 : 8,
    true,
    true,
  );
  palmParts.push(palmGeo);

  // Subtle thumb mount (thenar eminence)
  const thumbBase = new THREE.SphereGeometry(0.018, 7, 6);
  thumbBase.scale(0.85, 1.35, 0.9);
  thumbBase.translate(-side * 0.022, -0.042, 0.013);
  palmParts.push(thumbBase);

  // Build curved 3-segment finger along a CatmullRomCurve3
  const addFinger = (
    root: THREE.Vector3,
    mid: THREE.Vector3,
    tip: THREE.Vector3,
    baseRadius: number,
  ) => {
    const curve = new THREE.CatmullRomCurve3([root, mid, tip]);
    const tube = new THREE.TubeGeometry(curve, isHero ? 6 : 4, baseRadius, isHero ? 7 : 5, false);
    // Taper finger from knuckle to rounded tip
    const fp = tube.attributes.position;
    for (let i = 0; i < fp.count; i++) {
      const vx = fp.getX(i);
      const vy = fp.getY(i);
      const vz = fp.getZ(i);
      const t = THREE.MathUtils.clamp((root.y - vy) / Math.max(0.02, root.y - tip.y), 0, 1);
      const pt = curve.getPoint(t);
      const s = THREE.MathUtils.lerp(1.06, 0.62, t);
      fp.setXYZ(i, pt.x + (vx - pt.x) * s, pt.y + (vy - pt.y) * s, pt.z + (vz - pt.z) * s);
    }
    tube.computeVertexNormals();
    palmParts.push(tube);

    const cap = new THREE.SphereGeometry(baseRadius * 0.64, 6, 5);
    cap.translate(tip.x, tip.y, tip.z);
    palmParts.push(cap);
  };

  // 4 fingers facing slightly inward & gently curled in relaxed athletic pose
  // side=+1 is Left hand (+X), thumb sits on inner-front side (-X, +Z)
  const fingerSpecs: Array<{ x: number; len: number; rad: number; curlZ: number }> = [
    { x: -side * 0.027, len: 0.078, rad: 0.0086, curlZ: 0.024 }, // Index
    { x: -side * 0.009, len: 0.086, rad: 0.0090, curlZ: 0.028 }, // Middle
    { x: side * 0.009, len: 0.080, rad: 0.0084, curlZ: 0.030 },  // Ring
    { x: side * 0.026, len: 0.064, rad: 0.0072, curlZ: 0.029 },  // Pinky
  ];
  for (const f of fingerSpecs) {
    addFinger(
      new THREE.Vector3(f.x, -0.084, 0.002),
      new THREE.Vector3(f.x - side * 0.004, -0.084 - f.len * 0.56, f.curlZ * 0.72),
      new THREE.Vector3(f.x - side * 0.011, -0.084 - f.len, f.curlZ),
      f.rad,
    );
  }

  // Opposable thumb on medial front side
  addFinger(
    new THREE.Vector3(-side * 0.032, -0.044, 0.016),
    new THREE.Vector3(-side * 0.046, -0.076, 0.034),
    new THREE.Vector3(-side * 0.038, -0.104, 0.048),
    0.0102,
  );

  // Merge non-indexed geometries cleanly so the whole sculpted hand is ONE draw call!
  const normalized = palmParts.map((g) => {
    const ni = g.index ? g.toNonIndexed() : g;
    if (!ni.attributes.uv) {
      const cnt = ni.attributes.position.count;
      ni.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(cnt * 2), 2));
    }
    return ni;
  });
  const merged = mergeGeometries(normalized, false);
  palmParts.forEach((g) => g.dispose());
  normalized.forEach((g) => g.dispose());

  if (merged) {
    const mesh = new THREE.Mesh(merged, skinMat);
    mesh.castShadow = castShadow;
    hand.add(mesh);
  }
  return hand;
}

/**
 * Generates a realistic coiled curl-fade hairstyle cluster merged into ONE BufferGeometry
 * (eliminating the blocky cylinder + floating dodecahedrons!).
 */
export function buildCoiledHairTopGeo(isHero: boolean): THREE.BufferGeometry | null {
  const count = isHero ? 115 : 42;
  const parts: THREE.BufferGeometry[] = [];

  for (let i = 0; i < count; i++) {
    // Fibonacci hemisphere distribution across top crown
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

  // Slight front hairline edge curls for crisp African fade barbershop lineup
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
 * Generates a realistic sculpted shoe/combat boot/slipper sitting flat at y = -0.095
 * in LeftFoot/RightFoot local space (world y = 0.000 strictly flush with ground!).
 */
export function buildFootwear(params: {
  style: 'combat_boots' | 'sneakers' | 'slippers';
  shoeColor: string;
  skinMat: THREE.Material;
  leatherBump: THREE.Texture;
  castShadow: boolean;
  disposableMats: THREE.Material[];
}): THREE.Group {
  const { style, shoeColor, skinMat, leatherBump, castShadow, disposableMats } = params;
  const g = new THREE.Group();

  const soleMat = new THREE.MeshStandardMaterial({
    color: style === 'sneakers' ? '#e5e7eb' : '#111113',
    roughness: 0.88,
    metalness: 0.04,
  });
  const upperMat = new THREE.MeshStandardMaterial({
    color: shoeColor,
    bumpMap: leatherBump,
    bumpScale: 0.0035,
    roughness: style === 'combat_boots' ? 0.56 : style === 'slippers' ? 0.65 : 0.42,
    metalness: style === 'combat_boots' ? 0.14 : 0.08,
  });
  const laceMat = new THREE.MeshStandardMaterial({ color: '#0b0b0c', roughness: 0.92 });
  disposableMats.push(soleMat, upperMat, laceMat);

  if (style === 'slippers') {
    // Molded cushioned footbed sole (bottom strictly at -0.095)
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

    // Visible bare foot arch + wide leather slide strap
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
    const strap = new THREE.Mesh(
      new THREE.TorusGeometry(0.046, 0.015, 8, 16, Math.PI),
      upperMat,
    );
    strap.position.set(0, -0.056, 0.088);
    strap.scale.set(1.02, 0.72, 1.9);
    g.add(footMesh, strap);
    return g;
  }

  // Sculpted outsole profile (bottom strictly at y = -0.095!)
  const soleShape = new THREE.Shape();
  soleShape.moveTo(-0.046, -0.078);
  soleShape.quadraticCurveTo(-0.052, 0.01, -0.044, 0.055);
  soleShape.quadraticCurveTo(-0.056, 0.115, -0.045, 0.155);
  soleShape.quadraticCurveTo(0, 0.188, 0.047, 0.155);
  soleShape.quadraticCurveTo(0.056, 0.115, 0.044, 0.055);
  soleShape.quadraticCurveTo(0.052, 0.01, 0.044, -0.078);
  soleShape.quadraticCurveTo(0, -0.098, -0.046, -0.078);

  const soleThick = style === 'combat_boots' ? 0.026 : 0.024;
  const soleGeo = new THREE.ExtrudeGeometry(soleShape, {
    depth: soleThick,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  soleGeo.rotateX(Math.PI / 2);
  soleGeo.translate(0, -0.095 + soleThick + 0.004, 0.025);
  const sole = new THREE.Mesh(soleGeo, soleMat);
  sole.castShadow = castShadow;
  g.add(sole);

  if (style === 'combat_boots') {
    // Chunky lug rubber heel block + outsole tread teeth
    const heel = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.022, 0.082), soleMat);
    heel.position.set(0, -0.084, -0.024);
    g.add(heel);
    for (let tz = 0.03; tz <= 0.17; tz += 0.036) {
      const lug = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.01, 0.018), soleMat);
      lug.position.set(0, -0.090, tz);
      g.add(lug);
    }

    // Rounded leather vamp & toe box
    const vampGeo = createLoftGeometry(
      [
        { y: -0.068, rx: 0.049, rz: 0.122, oz: 0.058, pow: 2.5 },
        { y: -0.042, rx: 0.046, rz: 0.105, oz: 0.045, pow: 2.2 },
        { y: -0.018, rx: 0.041, rz: 0.072, oz: 0.012, pow: 2.1 },
      ],
      16,
      false,
      true,
    );
    const vamp = new THREE.Mesh(vampGeo, upperMat);
    vamp.castShadow = castShadow;
    g.add(vamp);

    // Tall 8-eyelet ankle shaft wrapping snugly over lower shin
    const shaftGeo = createLoftGeometry(
      [
        { y: -0.022, rx: 0.047, rz: 0.056, oz: -0.008, pow: 2.2 },
        { y: 0.045, rx: 0.046, rz: 0.052, oz: -0.010, pow: 2.1 },
        { y: 0.112, rx: 0.050, rz: 0.054, oz: -0.010, pow: 2.1 },
        { y: 0.160, rx: 0.053, rz: 0.056, oz: -0.010, pow: 2.1 },
      ],
      14,
      false,
      true,
    );
    const shaft = new THREE.Mesh(shaftGeo, upperMat);
    shaft.castShadow = castShadow;
    g.add(shaft);

    // Crisp criss-cross leather boot laces & metal eyelets
    const eyeletMat = new THREE.MeshStandardMaterial({ color: '#3f3f46', metalness: 0.78, roughness: 0.28 });
    disposableMats.push(eyeletMat);
    for (let i = 0; i < 6; i++) {
      const ly = -0.004 + i * 0.024;
      const lz = 0.048 - Math.min(i, 1) * 0.006;
      const lace = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.006, 0.009), laceMat);
      lace.position.set(0, ly, lz);
      lace.rotation.z = i % 2 === 0 ? 0.22 : -0.22;
      g.add(lace);
    }
    const pullTab = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.036, 0.008), upperMat);
    pullTab.position.set(0, 0.168, -0.064);
    g.add(pullTab);
  } else {
    // Low-top sculpted athletic sneakers with collar padding & tongue
    const vampGeo = createLoftGeometry(
      [
        { y: -0.068, rx: 0.050, rz: 0.120, oz: 0.056, pow: 2.4 },
        { y: -0.036, rx: 0.046, rz: 0.100, oz: 0.042, pow: 2.2 },
        { y: -0.002, rx: 0.041, rz: 0.062, oz: 0.006, pow: 2.1 },
        { y: 0.022, rx: 0.042, rz: 0.052, oz: -0.006, pow: 2.1 },
      ],
      14,
      false,
      true,
    );
    const vamp = new THREE.Mesh(vampGeo, upperMat);
    vamp.castShadow = castShadow;
    g.add(vamp);

    const accentMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.42 });
    disposableMats.push(accentMat);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.018, 0.068), accentMat);
    stripe.position.set(0, -0.044, 0.025);
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.048, 0.014), upperMat);
    tongue.position.set(0, 0.014, 0.044);
    tongue.rotation.x = -0.35;
    g.add(stripe, tongue);
  }

  return g;
}
