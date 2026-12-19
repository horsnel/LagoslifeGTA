import * as THREE from 'three';
import { CITY_CONFIGS, CITY_NPCS, CITY_PORTALS, type CityId } from '../shared/world.ts';
import type { SharedTexturePack } from './ProceduralTextures.ts';
import { createRiggedAvatar, type RiggedAvatarInstance } from './AvatarRig.ts';

export interface MovingVehicle {
  index: number;
  kind: 'danfo' | 'sedan' | 'okada' | 'keke';
  x: number;
  z: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  speed: number;
  range: number;
  colorHex: number;
}

interface AmbientPedestrian {
  rig: RiggedAvatarInstance;
  x: number;
  z: number;
  minZ: number;
  maxZ: number;
  dir: 1 | -1;
  speed: number;
}

export interface CitySceneHandles {
  group: THREE.Group;
  streetLightBulbs: THREE.MeshStandardMaterial;
  windowMaterial: THREE.MeshStandardMaterial;
  waterMesh: THREE.Mesh;
  npcRigs: Map<string, { rig: RiggedAvatarInstance; def: (typeof CITY_NPCS)['lagos'][number] }>;
  portalRings: THREE.Mesh[];
  update: (dt: number, elapsed: number, nightFactor: number) => void;
  dispose: () => void;
}

function createLandmarkLOD(
  fullGroup: THREE.Group,
  simpleGeo: THREE.BufferGeometry,
  simpleMat: THREE.Material,
  billboardColor: string,
  billboardLabel: string,
  height: number,
): THREE.LOD {
  const lod = new THREE.LOD();
  lod.addLevel(fullGroup, 0);

  const simpleMesh = new THREE.Mesh(simpleGeo, simpleMat);
  simpleMesh.position.y = height * 0.5;
  lod.addLevel(simpleMesh, 85);

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = billboardColor;
  ctx.fillRect(28, 16, 72, 96);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(billboardLabel, 64, 122);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sprite.scale.set(16, 20, 1);
  sprite.position.y = height * 0.5;
  lod.addLevel(sprite, 155);

  return lod;
}

function buildCurvedPalmTree(
  textures: SharedTexturePack,
  height: number,
  leanX: number,
  leanZ: number,
  castShadow: boolean,
): THREE.Group {
  const palm = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.35, height * 0.38, leanZ * 0.35),
    new THREE.Vector3(leanX * 0.78, height * 0.74, leanZ * 0.78),
    new THREE.Vector3(leanX, height, leanZ),
  ]);
  const trunkGeo = new THREE.TubeGeometry(curve, 12, 0.24, 8, false);
  // Taper trunk slightly towards crown
  const pos = trunkGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const py = pos.getY(i);
    const t = THREE.MathUtils.clamp(py / height, 0, 1);
    const pt = curve.getPoint(t);
    const scale = THREE.MathUtils.lerp(1.32, 0.65, t);
    pos.setX(i, pt.x + (pos.getX(i) - pt.x) * scale);
    pos.setZ(i, pt.z + (pos.getZ(i) - pt.z) * scale);
  }
  trunkGeo.computeVertexNormals();
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#785a40', roughness: 0.92, metalness: 0.0 });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.castShadow = castShadow;
  palm.add(trunk);

  const crown = new THREE.Group();
  crown.position.set(leanX, height, leanZ);
  palm.add(crown);

  // Coconuts cluster
  const nutMat = new THREE.MeshStandardMaterial({ color: '#5c3a1e', roughness: 0.85 });
  const nutGeo = new THREE.SphereGeometry(0.18, 7, 7);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const nut = new THREE.Mesh(nutGeo, nutMat);
    nut.position.set(Math.cos(a) * 0.24, -0.22, Math.sin(a) * 0.24);
    crown.add(nut);
  }

  // Arching feathery alpha-cutout palm fronds
  const frondGeo = new THREE.PlaneGeometry(1.75, 4.3, 1, 5);
  const fPos = frondGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const fy = Math.max(0, fPos.getY(i) + 2.15); // 0 at base, 4.3 at tip
    const u = THREE.MathUtils.clamp(fy / 4.3, 0, 1);
    const droop = -Math.pow(u, 1.85) * 1.65;
    const arch = Math.sin(u * Math.PI) * 0.45;
    fPos.setY(i, arch + droop);
    fPos.setZ(i, fy);
  }
  fPos.needsUpdate = true;
  frondGeo.computeVertexNormals();
  frondGeo.computeBoundingSphere();
  const frondMat = new THREE.MeshStandardMaterial({
    map: textures.palmFrond,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0.02,
  });

  const frondCount = 9;
  for (let i = 0; i < frondCount; i++) {
    const frond = new THREE.Mesh(frondGeo, frondMat);
    frond.rotation.y = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.14;
    frond.rotation.x = i % 3 === 0 ? -0.32 : i % 3 === 1 ? -0.05 : 0.2;
    frond.castShadow = castShadow;
    crown.add(frond);
  }

  return palm;
}

function buildLeafyTree(textures: SharedTexturePack, height: number, tint: string, castShadow: boolean): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.28, height * 0.48, 8),
    new THREE.MeshStandardMaterial({ color: '#5c4028', roughness: 0.92 }),
  );
  trunk.position.y = height * 0.24;
  trunk.castShadow = castShadow;
  g.add(trunk);

  const foliageMat = new THREE.MeshStandardMaterial({
    color: tint,
    map: textures.leafCluster,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.8,
  });
  const cardGeo = new THREE.PlaneGeometry(2.6, 2.4);
  const offsets: Array<[number, number, number, number]> = [
    [0, height * 0.62, 0, 0],
    [0.7, height * 0.56, 0.4, 0.9],
    [-0.7, height * 0.58, -0.35, 1.8],
    [0.2, height * 0.74, -0.5, 2.5],
    [-0.35, height * 0.7, 0.65, 0.4],
  ];
  for (const [ox, oy, oz, ry] of offsets) {
    const p1 = new THREE.Mesh(cardGeo, foliageMat);
    p1.position.set(ox, oy, oz);
    p1.rotation.set(-0.25, ry, 0.15);
    p1.castShadow = castShadow;
    const p2 = p1.clone();
    p2.rotation.y += Math.PI / 2;
    g.add(p1, p2);
  }
  return g;
}

function buildBeachUmbrella(
  x: number,
  z: number,
  fabricTex: THREE.CanvasTexture,
  tiltZ: number,
  castShadow: boolean,
): THREE.Group {
  const u = new THREE.Group();
  u.position.set(x, 0, z);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.055, 2.75, 8),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.7, roughness: 0.3 }),
  );
  pole.position.y = 1.375;
  pole.castShadow = castShadow;
  u.add(pole);

  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(1.95, 0.65, 10, 1, true),
    new THREE.MeshStandardMaterial({ map: fabricTex, side: THREE.DoubleSide, roughness: 0.8 }),
  );
  canopy.position.y = 2.65;
  canopy.rotation.z = tiltZ;
  canopy.castShadow = castShadow;
  u.add(canopy);
  return u;
}

function buildFruitCrate(x: number, z: number, fruitColor: string): THREE.Group {
  const c = new THREE.Group();
  c.position.set(x, 0, z);
  const woodMat = new THREE.MeshStandardMaterial({ color: '#92623a', roughness: 0.9 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.68, 0.85), woodMat);
  box.position.y = 0.34;
  c.add(box);
  const tray = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.08, 0.92), woodMat);
  tray.position.y = 0.7;
  c.add(tray);

  const fruitMat = new THREE.MeshStandardMaterial({ color: fruitColor, roughness: 0.55 });
  const fGeo = new THREE.SphereGeometry(0.095, 7, 7);
  for (let ix = -2; ix <= 2; ix++) {
    for (let iz = -1; iz <= 1; iz++) {
      const f = new THREE.Mesh(fGeo, fruitMat);
      f.position.set(ix * 0.2, 0.81 + ((ix + iz) % 2 === 0 ? 0.04 : 0), iz * 0.24);
      c.add(f);
    }
  }
  return c;
}

function buildDetailedShopBuilding(params: {
  w: number;
  h: number;
  d: number;
  textures: SharedTexturePack;
  signTex: THREE.CanvasTexture;
  facadeColor: string;
  shopTrimColor: string;
  roofCorrugated?: boolean;
  hasBalconies?: boolean;
  castShadow: boolean;
  faceDir: 1 | -1; // +1 faces +X (west side of road), -1 faces -X (east side of road)
  windowMat: THREE.MeshStandardMaterial;
}): THREE.Group {
  const { w, h, d, textures, signTex, facadeColor, shopTrimColor, roofCorrugated, hasBalconies, castShadow, faceDir, windowMat } = params;
  const g = new THREE.Group();

  // Main upper body
  const bodyMat = windowMat.clone();
  bodyMat.color = new THREE.Color(facadeColor);
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
  body.position.y = h / 2;
  body.castShadow = castShadow;
  body.receiveShadow = true;
  g.add(body);

  // Ground-floor recessed storefront fascia + awning
  const shopBase = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.35, 3.6, d + 0.2),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.2 }),
  );
  shopBase.position.y = 1.8;
  g.add(shopBase);

  const frontX = faceDir * (w / 2 + 0.26);
  const glassFront = new THREE.Mesh(
    new THREE.PlaneGeometry(d - 1.2, 2.5),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.18, metalness: 0.72 }),
  );
  glassFront.position.set(frontX, 1.55, 0);
  glassFront.rotation.y = faceDir > 0 ? Math.PI / 2 : -Math.PI / 2;
  g.add(glassFront);

  // Bright red/blue commercial fascia sign
  const fascia = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 1.65, d - 0.8),
    new THREE.MeshStandardMaterial({ color: shopTrimColor, roughness: 0.42 }),
  );
  fascia.position.set(faceDir * (w / 2 + 0.35), 3.9, 0);
  g.add(fascia);

  const signPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.min(11, d - 1.6), 1.55),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38, emissive: '#1e293b', emissiveIntensity: 0.2 }),
  );
  signPlane.position.set(faceDir * (w / 2 + 0.6), 3.9, 0);
  signPlane.rotation.y = faceDir > 0 ? Math.PI / 2 : -Math.PI / 2;
  g.add(signPlane);

  // Projecting balconies, railings & AC condenser units
  if (hasBalconies) {
    const slabMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.72 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.6, roughness: 0.4 });
    const acMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.55 });
    const floors = Math.floor((h - 5.2) / 3.4);
    for (let fl = 0; fl < floors; fl++) {
      const fy = 5.6 + fl * 3.4;
      for (const bz of [-d * 0.28, d * 0.28]) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 4.4), slabMat);
        slab.position.set(faceDir * (w / 2 + 0.55), fy, bz);
        slab.castShadow = castShadow;
        g.add(slab);

        const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 4.4), railMat);
        railTop.position.set(faceDir * (w / 2 + 1.05), fy + 1.0, bz);
        g.add(railTop);
        for (let r = -2; r <= 2; r++) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.95, 0.06), railMat);
          post.position.set(faceDir * (w / 2 + 1.05), fy + 0.5, bz + r * 0.95);
          g.add(post);
        }

        // AC condenser box beside balcony
        const ac = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 0.78), acMat);
        ac.position.set(faceDir * (w / 2 + 0.24), fy + 1.5, bz + 2.45);
        g.add(ac);
      }
    }
  }

  // Cornice + roof detail (water tank or corrugated Lagos roof)
  const cornice = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.55, 0.48, d + 0.55),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.75 }),
  );
  cornice.position.y = h + 0.2;
  g.add(cornice);

  if (roofCorrugated) {
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.65, 2.2, 4),
      new THREE.MeshStandardMaterial({ map: textures.roofCorrugated, roughness: 0.65, metalness: 0.28 }),
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = h + 1.4;
    roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    g.add(roof);
  } else {
    // Classic rooftop black water tank on stand
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.85, 1.5, 12),
      new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.6 }),
    );
    tank.position.set(-faceDir * 1.2, h + 1.2, -d * 0.2);
    g.add(tank);
  }

  return g;
}

function buildDanfoMesh(castShadow: boolean, textures: SharedTexturePack, withLuggage = false): THREE.Group {
  const g = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.36, metalness: 0.14 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.48 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15, metalness: 0.82 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#d4d4d8', metalness: 0.75, roughness: 0.25 });

  // Lower chassis & black bumpers
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.15, 4.9), yellowMat);
  body.position.y = 0.92;
  body.castShadow = castShadow;
  g.add(body);

  const fBumper = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.26, 0.24), stripeMat);
  fBumper.position.set(0, 0.48, 2.48);
  const rBumper = fBumper.clone();
  rBumper.position.z = -2.48;
  g.add(fBumper, rBumper);

  // Upper cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.95, 4.65), yellowMat);
  cabin.position.set(0, 1.88, -0.05);
  cabin.castShadow = castShadow;
  g.add(cabin);

  // Signature twin black Lagos Danfo stripes
  for (const sy of [1.02, 1.22]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.1, 4.92), stripeMat);
    stripe.position.y = sy;
    g.add(stripe);
  }

  // Windshield + rear window + side windows
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.82, 0.68), glassMat);
  frontGlass.position.set(0, 1.88, 2.29);
  const backGlass = frontGlass.clone();
  backGlass.position.z = -2.39;
  backGlass.rotation.y = Math.PI;
  const sideGlassL = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.56), glassMat);
  sideGlassL.position.set(1.02, 1.88, -0.08);
  sideGlassL.rotation.y = Math.PI / 2;
  const sideGlassR = sideGlassL.clone();
  sideGlassR.position.x = -1.02;
  sideGlassR.rotation.y = -Math.PI / 2;
  g.add(frontGlass, backGlass, sideGlassL, sideGlassR);

  // Crisp "LAGOS" rear & front license plates
  const plateMat = new THREE.MeshStandardMaterial({ map: textures.signs.licensePlate, roughness: 0.4 });
  const rPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.24), plateMat);
  rPlate.position.set(0, 0.88, -2.47);
  rPlate.rotation.y = Math.PI;
  const fPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.24), plateMat);
  fPlate.position.set(0, 0.5, 2.61);
  g.add(rPlate, fPlate);

  // Roof rack rails + optional colorful stacked Lagos suitcases/crates (from LAGOS RUN ref!)
  const rack = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.08, 3.25), rimMat);
  rack.position.set(0, 2.42, -0.3);
  g.add(rack);

  if (withLuggage) {
    const lugColors = ['#dc2626', '#2563eb', '#92623a', '#16a34a', '#d97706'];
    const lugSpecs: Array<[number, number, number, number, number, number]> = [
      [-0.42, 2.72, -0.7, 0.78, 0.52, 0.92],
      [0.42, 2.68, -0.55, 0.74, 0.46, 0.86],
      [-0.36, 2.7, 0.45, 0.76, 0.48, 0.82],
      [0.36, 2.66, 0.4, 0.68, 0.42, 0.78],
      [0.0, 3.12, -0.15, 0.95, 0.44, 0.88],
    ];
    lugSpecs.forEach(([lx, ly, lz, w, h, d], idx) => {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color: lugColors[idx % lugColors.length], roughness: 0.75 }),
      );
      box.position.set(lx, ly, lz);
      box.rotation.y = (idx % 2 === 0 ? 1 : -1) * 0.08;
      box.castShadow = castShadow;
      g.add(box);
    });
  }

  // Headlights & Taillights
  const headMat = new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fef08a', emissiveIntensity: 1.4 });
  const tailMat = new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#ef4444', emissiveIntensity: 1.0 });
  for (const sx of [-0.68, 0.68]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.08), headMat);
    hl.position.set(sx, 0.86, 2.46);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.08), tailMat);
    tl.position.set(sx, 0.88, -2.46);
    g.add(hl, tl);
  }

  // Wheels + rims
  const wGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12);
  wGeo.rotateZ(Math.PI / 2);
  const rGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.28, 8);
  rGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-1.02, 1.45], [1.02, 1.45], [-1.02, -1.45], [1.02, -1.45]]) {
    const w = new THREE.Mesh(wGeo, tireMat);
    w.position.set(wx, 0.36, wz);
    const r = new THREE.Mesh(rGeo, rimMat);
    r.position.set(wx, 0.36, wz);
    g.add(w, r);
  }
  return g;
}

function buildKekeMesh(castShadow: boolean): THREE.Group {
  const g = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.38, metalness: 0.12 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.72 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15, metalness: 0.8 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.52, 2.45), yellowMat);
  base.position.set(0, 0.52, -0.05);
  base.castShadow = castShadow;
  const frontNose = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.66, 0.85, 10), yellowMat);
  frontNose.position.set(0, 0.78, 0.85);
  frontNose.scale.set(1, 1, 0.75);
  const shield = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.56), glassMat);
  shield.position.set(0, 1.28, 0.98);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.24, 2.35), darkMat);
  canopy.position.set(0, 1.66, -0.1);
  canopy.castShadow = castShadow;
  g.add(base, frontNose, shield, canopy);

  for (const [px, pz] of [[-0.64, 0.82], [0.64, 0.82], [-0.64, -1.05], [0.64, -1.05]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.95, 6), darkMat);
    post.position.set(px, 1.2, pz);
    g.add(post);
  }
  const hl = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 8),
    new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fef08a', emissiveIntensity: 1.5 }),
  );
  hl.position.set(0, 0.78, 1.32);
  g.add(hl);

  const wGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.18, 10);
  wGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[0, 1.05], [-0.68, -0.82], [0.68, -0.82]]) {
    const w = new THREE.Mesh(wGeo, darkMat);
    w.position.set(wx, 0.24, wz);
    g.add(w);
  }
  return g;
}

function buildOkadaMesh(riderShirtHex: string, helmetHex: string, castShadow: boolean): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.35, metalness: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.82 });
  const wGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.14, 12);
  wGeo.rotateZ(Math.PI / 2);
  const fW = new THREE.Mesh(wGeo, darkMat);
  fW.position.set(0, 0.3, 0.76);
  const rW = fW.clone();
  rW.position.z = -0.74;
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 1.3), frameMat);
  chassis.position.set(0, 0.62, 0.0);
  chassis.castShadow = castShadow;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.06), darkMat);
  handle.position.set(0, 1.02, 0.56);
  const hl = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 8, 8),
    new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fef08a', emissiveIntensity: 1.6 }),
  );
  hl.position.set(0, 0.88, 0.74);
  const tl = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.09, 0.06),
    new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 1.2 }),
  );
  tl.position.set(0, 0.78, -0.82);

  // Rider silhouette with bright jacket & safety helmet
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.58, 0.28),
    new THREE.MeshStandardMaterial({ color: riderShirtHex, roughness: 0.75 }),
  );
  torso.position.set(0, 1.18, -0.08);
  torso.rotation.x = 0.22;
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 10),
    new THREE.MeshStandardMaterial({ color: helmetHex, roughness: 0.28, metalness: 0.2 }),
  );
  helmet.position.set(0, 1.56, 0.02);
  g.add(fW, rW, chassis, handle, hl, tl, torso, helmet);
  return g;
}

function buildBusStopShelter(textures: SharedTexturePack, isLite: boolean): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.72, roughness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#bae6fd', transparent: true, opacity: 0.26, roughness: 0.12 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#784826', roughness: 0.78 });

  // Roof canopy with glowing interior LED strip
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 6.2), steelMat);
  roof.position.set(0, 2.95, 0);
  roof.castShadow = !isLite;
  const led = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.08, 5.2),
    new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fde047', emissiveIntensity: 1.6 }),
  );
  led.position.set(-0.2, 2.83, 0);
  g.add(roof, led);

  // Corner posts + tinted back glass
  for (const [px, pz] of [[1.15, -2.85], [1.15, 2.85], [-1.05, -2.85], [-1.05, 2.85]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.95, 6), steelMat);
    post.position.set(px, 1.475, pz);
    g.add(post);
  }
  const backPanel = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.2), glassMat);
  backPanel.position.set(1.15, 1.55, 0);
  backPanel.rotation.y = -Math.PI / 2;
  g.add(backPanel);

  // Bench
  const bench = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 3.6), woodMat);
  bench.position.set(0.7, 0.56, -0.4);
  g.add(bench);

  // Backlit "KIVORA · Play. Connect. Live." vertical ad lightbox facing South (+Z) toward player!
  const adFrame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.45, 0.18), steelMat);
  adFrame.position.set(0.1, 1.42, 2.88);
  const adFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.56, 2.26),
    new THREE.MeshStandardMaterial({ map: textures.signs.busStopAd, emissive: '#4338ca', emissiveIntensity: 0.35, roughness: 0.25 }),
  );
  adFace.position.set(0.1, 1.42, 2.98);
  g.add(adFrame, adFace);

  return g;
}

function buildHelicopter(): { group: THREE.Group; mainRotor: THREE.Object3D; tailRotor: THREE.Object3D } {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.55, roughness: 0.32 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', metalness: 0.8, roughness: 0.15 });
  const cab = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 10), bodyMat);
  cab.scale.set(0.95, 0.82, 1.55);
  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 8), glassMat);
  cockpit.position.set(0, 0.08, 1.0);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 4.2, 8), bodyMat);
  tail.rotation.x = Math.PI / 2;
  tail.position.set(0, 0.25, -2.9);
  const mainRotor = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.08, 0.28), new THREE.MeshStandardMaterial({ color: '#09090b' }));
  mainRotor.position.set(0, 1.15, 0);
  const tailRotor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.4, 0.18), new THREE.MeshStandardMaterial({ color: '#facc15' }));
  tailRotor.position.set(0.24, 0.3, -4.85);
  g.add(cab, cockpit, tail, mainRotor, tailRotor);
  return { group: g, mainRotor, tailRotor };
}

function buildAirplane(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', metalness: 0.3, roughness: 0.35 });
  const tailMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.42, 8.2, 10), whiteMat);
  body.rotation.x = Math.PI / 2;
  const wing = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.16, 1.8), whiteMat);
  wing.position.set(0, -0.05, 0.4);
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.9, 1.4), tailMat);
  tailFin.position.set(0, 0.9, -3.4);
  g.add(body, wing, tailFin);
  return g;
}

function buildSedanMesh(colorHex: number, castShadow: boolean): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.24, metalness: 0.62 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#090d16', roughness: 0.12, metalness: 0.88 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.85 });

  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.62, 4.45), bodyMat);
  lower.position.y = 0.56;
  lower.castShadow = castShadow;
  const upper = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.58, 2.35), bodyMat);
  upper.position.set(0, 1.12, -0.15);
  upper.castShadow = castShadow;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.42, 2.15), glassMat);
  glass.position.set(0, 1.12, -0.15);
  g.add(lower, upper, glass);

  const tailMat = new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#ef4444', emissiveIntensity: 1.0 });
  const headMat = new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fef08a', emissiveIntensity: 1.0 });
  for (const sx of [-0.62, 0.62]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.06), tailMat);
    tl.position.set(sx, 0.66, -2.23);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.06), headMat);
    hl.position.set(sx, 0.64, 2.23);
    g.add(tl, hl);
  }

  const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
  wGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-0.92, 1.35], [0.92, 1.35], [-0.92, -1.35], [0.92, -1.35]]) {
    const w = new THREE.Mesh(wGeo, tireMat);
    w.position.set(wx, 0.32, wz);
    g.add(w);
  }
  return g;
}

function buildCableStayedBridge(castShadow: boolean): { group: THREE.Group; lightMat: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.72, metalness: 0.08 });
  const deckMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.65 });
  const cableMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', metalness: 0.6, roughness: 0.3 });
  const lightMat = new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#fde047', emissiveIntensity: 0.4 });

  // Sweeping elevated highway deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(118, 2.4, 14), deckMat);
  deck.position.set(0, 12.5, 0);
  deck.receiveShadow = true;
  g.add(deck);

  // Guardrails & glowing bridge lights
  for (const side of [-6.8, 6.8]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(118, 1.1, 0.5), concreteMat);
    rail.position.set(0, 14.1, side);
    g.add(rail);
  }
  for (let lx = -50; lx <= 50; lx += 10) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 6, 6), lightMat);
    bulb.position.set(lx, 17.0, 6.8);
    g.add(bulb);
  }

  // Twin iconic leaning A-frame pylon towers (Lekki-Ikoyi / Third Mainland signature!)
  for (const px of [-24, 24]) {
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(2.6, 46, 3.0), concreteMat);
      leg.position.set(px, 23, side * 5.2);
      leg.rotation.x = side * -0.17;
      leg.castShadow = castShadow;
      g.add(leg);
    }
    const crossMid = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.6, 12.5), concreteMat);
    crossMid.position.set(px, 11, 0);
    const crossHigh = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.8, 6.8), concreteMat);
    crossHigh.position.set(px, 34, 0);
    const peak = new THREE.Mesh(new THREE.BoxGeometry(3.2, 6.5, 3.2), concreteMat);
    peak.position.set(px, 44.5, 0);
    g.add(crossMid, crossHigh, peak);

    // Taut diagonal stay cables fanning cleanly to the deck
    const topAnchor = new THREE.Vector3(px, 41.5, 0);
    for (const cx of [-26, -20, -14, -8, 8, 14, 20, 26]) {
      const end = new THREE.Vector3(px + cx, 13.5, 0);
      const len = topAnchor.distanceTo(end);
      const cableGeo = new THREE.CylinderGeometry(0.11, 0.11, len, 5);
      const cable = new THREE.Mesh(cableGeo, cableMat);
      cable.position.copy(topAnchor).lerp(end, 0.5);
      cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(topAnchor).normalize());
      g.add(cable);
    }
  }

  return { group: g, lightMat };
}

export function buildCityScene(city: CityId, textures: SharedTexturePack, isLite: boolean): CitySceneHandles {
  const cfg = CITY_CONFIGS[city];
  const group = new THREE.Group();
  const portalRings: THREE.Mesh[] = [];
  const npcRigs = new Map<string, { rig: RiggedAvatarInstance; def: (typeof CITY_NPCS)['lagos'][number] }>();
  const ambientPeds: AmbientPedestrian[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const streetLightBulbs = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    emissive: '#fbbf24',
    emissiveIntensity: 0.18,
    roughness: 0.25,
  });
  const windowMaterial = new THREE.MeshStandardMaterial({
    map: textures.windowDay,
    emissiveMap: textures.windowEmissive,
    emissive: new THREE.Color('#fde68a'),
    emissiveIntensity: 0.08,
    roughness: 0.62,
    metalness: 0.14,
  });
  const glassTowerMaterial = new THREE.MeshStandardMaterial({
    map: textures.glassTower,
    emissiveMap: textures.glassTowerEmissive,
    emissive: new THREE.Color('#bae6fd'),
    emissiveIntensity: 0.12,
    roughness: 0.22,
    metalness: 0.68,
  });
  disposableMats.push(streetLightBulbs, windowMaterial, glassTowerMaterial);

  // 1. Rich urban base ground + main multi-lane boulevard + terracotta sidewalks + striped kerbs
  const baseGround = new THREE.Mesh(
    new THREE.PlaneGeometry(220, 220),
    new THREE.MeshStandardMaterial({ color: cfg.groundTint, roughness: 0.94, metalness: 0.02 }),
  );
  baseGround.rotation.x = -Math.PI / 2;
  baseGround.position.y = -0.04;
  baseGround.receiveShadow = true;
  group.add(baseGround);

  // Road carriageways (Southbound & Northbound with asphalt bump map)
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.road,
    bumpMap: textures.roadBump,
    bumpScale: 0.04,
    roughness: 0.86,
    metalness: 0.04,
  });
  const southRoad = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 128), roadMat);
  southRoad.rotation.x = -Math.PI / 2;
  southRoad.position.set(-4.2, 0.0, 2);
  southRoad.receiveShadow = true;
  const northRoad = southRoad.clone();
  northRoad.position.x = 4.2;
  group.add(southRoad, northRoad);

  // Cross-streets connecting Market (West) and Workplace (East)
  const crossRoad = new THREE.Mesh(new THREE.PlaneGeometry(148, 11), roadMat);
  crossRoad.rotation.x = -Math.PI / 2;
  crossRoad.position.set(0, -0.005, -14);
  crossRoad.receiveShadow = true;
  group.add(crossRoad);

  // Central landscaped median with striped kerbs + lush green hedge
  const kerbMat = new THREE.MeshStandardMaterial({ map: textures.kerbStripe, roughness: 0.78 });
  const hedgeMat = new THREE.MeshStandardMaterial({ map: textures.hedgeMap, roughness: 0.92 });
  const medianBase = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.2, 86), kerbMat);
  medianBase.position.set(0, 0.1, -6);
  const medianHedge = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.72, 84), hedgeMat);
  medianHedge.position.set(0, 0.56, -6);
  medianHedge.castShadow = !isLite;
  group.add(medianBase, medianHedge);

  // Wide Terracotta-Tiled Sidewalks (Left Hero Promenade & Right Promenade)
  const paverMat = new THREE.MeshStandardMaterial({
    map: textures.paver,
    bumpMap: textures.paverBump,
    bumpScale: 0.035,
    roughness: 0.82,
    metalness: 0.03,
  });
  const westWalk = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.16, 128), paverMat);
  westWalk.position.set(-12.2, 0.0, 2);
  westWalk.receiveShadow = true;
  const eastWalk = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.16, 128), paverMat);
  eastWalk.position.set(12.1, 0.0, 2);
  eastWalk.receiveShadow = true;
  group.add(westWalk, eastWalk);

  // Crisp Black & White Striped Sidewalk Kerbs along road edge
  const westKerb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 128), kerbMat);
  westKerb.position.set(-7.65, 0.08, 2);
  const eastKerb = westKerb.clone();
  eastKerb.position.x = 7.65;
  group.add(westKerb, eastKerb);

  // Rippling Lagoon / Coastal Waterfront (North)
  const waterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 68),
    new THREE.MeshStandardMaterial({
      color: city === 'nairobi' ? '#14532d' : '#0284c7',
      map: city === 'nairobi' ? textures.hedgeMap : textures.waterNormal,
      roughness: city === 'nairobi' ? 0.9 : 0.16,
      metalness: city === 'nairobi' ? 0.0 : 0.55,
    }),
  );
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(0, -0.35, -88);
  group.add(waterMesh);

  // Waterfront concrete promenade seawall
  const seawall = new THREE.Mesh(
    new THREE.BoxGeometry(190, 0.65, 1.4),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.78 }),
  );
  seawall.position.set(0, 0.2, -55.5);
  group.add(seawall);

  // 2. Hero Boulevard Architecture — Multistorey Lagos Shopfronts, Balconies & Skyscrapers
  // West frontage: Iconic "LAGOS SUPERMARKET" block directly flanking the player's opening view!
  const superBlock = buildDetailedShopBuilding({
    w: 10,
    h: 16.5,
    d: 22,
    textures,
    signTex: textures.signs.supermarket,
    facadeColor: '#f3e1c6',
    shopTrimColor: '#dc2626',
    hasBalconies: true,
    castShadow: !isLite,
    faceDir: 1,
    windowMat: windowMaterial,
  });
  superBlock.position.set(-21.8, 0, 6);
  group.add(superBlock);

  const westNorthShop = buildDetailedShopBuilding({
    w: 10,
    h: 15.5,
    d: 17,
    textures,
    signTex: textures.signs.lagosMall,
    facadeColor: '#e2e8f0',
    shopTrimColor: '#111827',
    hasBalconies: true,
    castShadow: !isLite,
    faceDir: 1,
    windowMat: windowMaterial,
  });
  westNorthShop.position.set(-21.8, 0, -21);
  group.add(westNorthShop);

  // Left-side tall vertical billboard ("DREAM WORK ACHIEVE") flanking Lagos Mall
  const achieveBillboard = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 16, 8.2),
    new THREE.MeshStandardMaterial({ map: textures.signs.billboardAchieve, emissive: '#312e81', emissiveIntensity: 0.34, roughness: 0.3 }),
  );
  achieveBillboard.position.set(-16.2, 15.5, -24);
  group.add(achieveBillboard);

  // East frontage: Modern Glass Skyscrapers + Iconic Billboards ("LAGOS DREAMS BIGGER" & "LAGOS LIVES HERE")
  const eastTower1 = new THREE.Mesh(new THREE.BoxGeometry(11.5, 34, 16.5), glassTowerMaterial);
  eastTower1.position.set(23, 17, -27);
  eastTower1.castShadow = !isLite;
  const eastTower1Crown = new THREE.Mesh(
    new THREE.BoxGeometry(12.2, 2.2, 17.2),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.45, metalness: 0.4 }),
  );
  eastTower1Crown.position.set(23, 34.8, -27);
  group.add(eastTower1, eastTower1Crown);

  // Giant vertical billboard mounted on skyline tower ("LAGOS DREAMS BIGGER")
  const dreamsBillboard = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 22, 10.5),
    new THREE.MeshStandardMaterial({ map: textures.signs.billboardDreams, emissive: '#1e3a8a', emissiveIntensity: 0.32, roughness: 0.3 }),
  );
  dreamsBillboard.position.set(17.1, 20.5, -27);
  dreamsBillboard.rotation.y = 0; // faces -X toward hero boulevard
  group.add(dreamsBillboard);

  const eastTower2 = buildDetailedShopBuilding({
    w: 11,
    h: 19,
    d: 17,
    textures,
    signTex: textures.signs.shopGeneric,
    facadeColor: '#e2e8f0',
    shopTrimColor: '#0f766e',
    hasBalconies: true,
    castShadow: !isLite,
    faceDir: -1,
    windowMat: windowMaterial,
  });
  eastTower2.position.set(22.6, 0, 5);
  group.add(eastTower2);

  // Roadside Billboard ("LAGOS LIVES HERE") on right waterfront grass
  const billPost = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 6.2, 8), new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.6 }));
  billPost.position.set(14.5, 3.1, -40);
  const billBoard = new THREE.Mesh(
    new THREE.BoxGeometry(8.8, 4.4, 0.4),
    new THREE.MeshStandardMaterial({ map: textures.signs.billboardLives, emissive: '#1e293b', emissiveIntensity: 0.28, roughness: 0.35 }),
  );
  billBoard.position.set(14.5, 7.6, -40);
  billBoard.rotation.y = -0.35;
  group.add(billPost, billBoard);

  // Overhead Green Highway Gantry ("Lekki ↗ · Victoria Island ↗ · Third Mainland Bridge ↗")
  const gantryMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.72, roughness: 0.35 });
  const gpL = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 8.8, 8), gantryMat);
  gpL.position.set(-8.1, 4.4, -12);
  const gpR = gpL.clone();
  gpR.position.x = 8.1;
  const gBeam = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.45, 0.45), gantryMat);
  gBeam.position.set(0, 8.2, -12);
  const gSign = new THREE.Mesh(
    new THREE.BoxGeometry(6.4, 2.75, 0.25),
    new THREE.MeshStandardMaterial({ map: textures.signs.highwayGantry, roughness: 0.38 }),
  );
  gSign.position.set(-2.2, 8.2, -11.75);
  group.add(gpL, gpR, gBeam, gSign);

  // 3. West Sidewalk Market Props: Beach Umbrellas, Fruit Crates, Wheelie Bins & Curb Bollards
  group.add(buildBeachUmbrella(-14.6, 15.2, textures.marketCanopyRedYellow, 0.08, !isLite));
  group.add(buildBeachUmbrella(-14.4, 6.2, textures.marketCanopyBlue, -0.06, !isLite));
  group.add(buildBeachUmbrella(-14.5, -2.5, textures.marketCanopyRedYellow, 0.05, !isLite));
  group.add(buildBeachUmbrella(-14.5, -21, textures.marketCanopyBlue, -0.05, !isLite));

  group.add(buildFruitCrate(-14.8, 16.4, '#f97316')); // Oranges
  group.add(buildFruitCrate(-14.8, 14.0, '#eab308')); // Mangoes
  group.add(buildFruitCrate(-14.8, 12.6, '#22c55e')); // Limes
  group.add(buildFruitCrate(-14.8, 6.8, '#ef4444')); // Tomatoes/Peppers

  // Market table with colorful drink bottles (Reference 4 detail!)
  const drinkTbl = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 0.78, 1.85),
    new THREE.MeshStandardMaterial({ color: '#92623a', roughness: 0.85 }),
  );
  drinkTbl.position.set(-14.1, 0.39, 10.4);
  group.add(drinkTbl);
  const bottleCols = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#eab308', '#ec4899'];
  for (let i = 0; i < 12; i++) {
    const btl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.055, 0.28, 7),
      new THREE.MeshStandardMaterial({ color: bottleCols[i % bottleCols.length], roughness: 0.25 }),
    );
    btl.position.set(-14.2 + (i % 2) * 0.24, 0.92, 9.75 + Math.floor(i / 2) * 0.24);
    group.add(btl);
  }

  // Green wheelie bin & blue plastic barrel bin near sidewalk edge
  const binMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.55 });
  const bin = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.96, 0.62), binMat);
  bin.position.set(-12.6, 0.48, 3.8);
  const binLid = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.68), binMat);
  binLid.position.set(-12.6, 1.0, 3.8);
  bin.castShadow = !isLite;
  const blueBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.3, 0.92, 10),
    new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.48 }),
  );
  blueBarrel.position.set(-14.2, 0.46, 17.8);
  group.add(bin, binLid, blueBarrel);

  // Sidewalk Green Planter Beds tucked beside curb bollards (Reference 4!)
  const planterMat = new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.85 });
  for (const pz of [14, -4, -26]) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.26, 2.6), planterMat);
    box.position.set(-8.65, 0.21, pz);
    const shrub = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.45, 2.3), hedgeMat);
    shrub.position.set(-8.65, 0.48, pz);
    group.add(box, shrub);
  }

  // Covered Bus Stop Shelter + Waiting Commuter + Backlit KIVORA Ad Panel (East Sidewalk!)
  const shelter = buildBusStopShelter(textures, isLite);
  shelter.position.set(10.0, 0.08, 4.2);
  group.add(shelter);

  // Green Roadside Directional Signpost ("Lekki → / Victoria Island → / Ikoyi →") beside Bus Stop
  const signPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.12, 4.8, 7),
    new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.7 }),
  );
  signPole.position.set(9.2, 2.4, -3.5);
  const dirBoard = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 2.1, 0.18),
    new THREE.MeshStandardMaterial({ map: textures.signs.directionalSign, roughness: 0.38 }),
  );
  dirBoard.position.set(9.2, 4.3, -3.5);
  group.add(signPole, dirBoard);

  // Wooden Utility Poles + Draped Overhead Power Cables (LAGOS RUN atmosphere!)
  const woodPoleMat = new THREE.MeshStandardMaterial({ color: '#4a3525', roughness: 0.92 });
  const wireMat = new THREE.MeshBasicMaterial({ color: '#18181b' });
  const wireZ = [26, 4, -18, -40];
  wireZ.forEach((wz) => {
    const wp = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 9.6, 6), woodPoleMat);
    wp.position.set(-16.1, 4.8, wz);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 0.16), woodPoleMat);
    arm.position.set(-15.9, 8.9, wz);
    group.add(wp, arm);
  });
  for (let i = 0; i < wireZ.length - 1; i++) {
    for (const ox of [-16.6, -15.3]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ox, 8.9, wireZ[i]),
        new THREE.Vector3(ox, 7.6, (wireZ[i] + wireZ[i + 1]) / 2),
        new THREE.Vector3(ox, 8.9, wireZ[i + 1]),
      ]);
      const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.03, 4, false), wireMat);
      group.add(cable);
    }
  }

  // Instanced Dark Tapered Steel Curb Bollards lining both sidewalks
  const bollardGeo = new THREE.CylinderGeometry(0.08, 0.15, 0.92, 8);
  const bollardMat = new THREE.MeshStandardMaterial({ color: '#18181b', metalness: 0.72, roughness: 0.35 });
  const bollardPositions: Array<[number, number]> = [];
  for (let bz = -48; bz <= 32; bz += 6) {
    if (Math.abs(bz + 14) < 5) continue;
    bollardPositions.push([-8.1, bz], [8.1, bz]);
  }
  const bollards = new THREE.InstancedMesh(bollardGeo, bollardMat, bollardPositions.length);
  const dummy = new THREE.Object3D();
  bollardPositions.forEach(([bx, bz], i) => {
    dummy.position.set(bx, 0.54, bz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bollards.setMatrixAt(i, dummy.matrix);
  });
  bollards.instanceMatrix.needsUpdate = true;
  group.add(bollards);

  // 4. Outer City District Blocks (Homes, Markets, Office Towers, Social Hub)
  const blockDefs: Array<{ x: number; z: number; w: number; h: number; d: number; glass?: boolean; roof?: boolean; color?: string }> = [
    // Residential
    { x: -34, z: 56, w: 14, h: 12, d: 14, roof: true, color: '#f3d5b5' },
    { x: -56, z: 42, w: 16, h: 15, d: 16, roof: true, color: '#f6bd60' },
    { x: -56, z: 66, w: 16, h: 13, d: 16, color: '#e2e8f0' },
    { x: 43, z: 53, w: 18, h: 15, d: 18, color: '#dbeafe' },
    { x: 68, z: 47, w: 16, h: 16, d: 18, roof: true, color: '#fde68a' },
    // Market zone (west)
    { x: -41, z: -23, w: 10, h: 6, d: 10, roof: true, color: '#fed7aa' },
    { x: -41, z: -3, w: 10, h: 6, d: 10, roof: true, color: '#fde68a' },
    { x: -60, z: -17, w: 12, h: 8, d: 14, color: '#fbcfe8' },
    { x: -60, z: 12, w: 12, h: 8, d: 12, roof: true, color: '#e9d5ff' },
    // Workplace towers (east)
    { x: 48, z: -8, w: 18, h: 28, d: 20, glass: true },
    { x: 70, z: -25, w: 16, h: 36, d: 18, glass: true },
    { x: 47, z: -32, w: 18, h: 24, d: 16, glass: true },
    { x: 70, z: 16, w: 16, h: 20, d: 16, color: '#cbd5e1' },
    // Social Hub (south center)
    { x: 0, z: 55, w: 22, h: 10, d: 20, color: '#fef3c7' },
    // Distant skyline silhouettes framing north horizon
    { x: -44, z: -68, w: 18, h: 36, d: 16, glass: true },
    { x: -24, z: -74, w: 14, h: 42, d: 14, glass: true },
    { x: 48, z: -72, w: 18, h: 44, d: 16, glass: true },
    { x: 72, z: -66, w: 16, h: 30, d: 16, glass: true },
  ];
  for (const b of blockDefs) {
    const mat = b.glass
      ? glassTowerMaterial
      : (() => {
          const m = windowMaterial.clone();
          m.color = new THREE.Color(b.color || '#f1f5f9');
          return m;
        })();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mat);
    mesh.position.set(b.x, b.h / 2, b.z);
    mesh.castShadow = !isLite;
    mesh.receiveShadow = true;
    group.add(mesh);

    if (b.roof) {
      const rf = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(b.w, b.d) * 0.68, 2.5, 4),
        new THREE.MeshStandardMaterial({ map: textures.roofCorrugated, roughness: 0.65, metalness: 0.25 }),
      );
      rf.position.set(b.x, b.h + 1.25, b.z);
      rf.rotation.y = Math.PI / 4;
      group.add(rf);
    }
  }

  // Red & white Telecom Mast + slowly rotating Lagoon Ferris Wheel silhouette
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.9, 34, 6),
    new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5, metalness: 0.4 }),
  );
  mast.position.set(36, 17, -62);
  group.add(mast);

  const ferrisWheel = new THREE.Group();
  ferrisWheel.position.set(60, 22, -88);
  const fwRim = new THREE.Mesh(
    new THREE.TorusGeometry(16, 0.55, 8, 28),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', emissive: '#f43f5e', emissiveIntensity: 0.35, metalness: 0.5 }),
  );
  ferrisWheel.add(fwRim);
  for (let i = 0; i < 8; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.24, 32, 0.24), new THREE.MeshStandardMaterial({ color: '#cbd5e1' }));
    spoke.rotation.z = (i / 8) * Math.PI;
    ferrisWheel.add(spoke);
  }
  group.add(ferrisWheel);

  // Animated Sky Life: Banking Helicopter + Cruising Airplane above bridge skyline!
  const heli = buildHelicopter();
  heli.group.position.set(18, 38, -58);
  group.add(heli.group);

  const airplane = buildAirplane();
  airplane.position.set(22, 46, -86);
  airplane.rotation.y = Math.PI * 0.62;
  group.add(airplane);

  // 5. Tall Natural Curved Palm Trees & Leafy Street Trees
  const palmSpots: Array<[number, number, number, number, number]> = [
    [-12.2, 1.5, 11.5, 1.1, -0.4],
    [-13.0, -18, 12.2, 0.9, 0.5],
    [-13.4, 28, 10.5, -0.8, 0.4],
    [-12.5, -42, 11.0, 0.7, -0.5],
    [11.4, -22, 10.8, -0.9, -0.3],
    [11.8, -42, 11.6, -1.0, 0.4],
    [12.2, 16, 10.2, 0.6, 0.3],
    [12.2, -3, 10.8, -0.7, -0.2],
  ];
  for (const [px, pz, h, lx, lz] of palmSpots) {
    const p = buildCurvedPalmTree(textures, h, lx, lz, !isLite);
    p.position.set(px, 0, pz);
    group.add(p);
  }

  const leafySpots: Array<[number, number]> = [
    [-26, 36], [-24, 48], [26, 36], [34, 24], [-34, -36], [28, -44],
  ];
  for (const [tx, tz] of leafySpots) {
    const lt = buildLeafyTree(textures, 7.2, city === 'nairobi' ? '#15803d' : '#16a34a', !isLite);
    lt.position.set(tx, 0, tz);
    group.add(lt);
  }

  // 6. Streetlights with Warm Emissive Luminaires (paired down central median & sidewalks)
  const poleMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.72, roughness: 0.35 });
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.15, 7.6, 7);
  const lampZ = [-42, -26, -10, 8, 26];
  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampZ.length * 2);
  const bulbGeo = new THREE.BoxGeometry(0.75, 0.16, 0.32);
  const bulbInst = new THREE.InstancedMesh(bulbGeo, streetLightBulbs, lampZ.length * 2);
  lampZ.forEach((lz, i) => {
    for (const [sideIdx, lx] of [[-8.6], [8.6]].entries()) {
      const idx = i * 2 + sideIdx;
      dummy.position.set(lx[0], 3.8, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lx[0] + (sideIdx === 0 ? 0.65 : -0.65), 7.55, lz);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(idx, dummy.matrix);
    }
  });
  poleInst.instanceMatrix.needsUpdate = true;
  bulbInst.instanceMatrix.needsUpdate = true;
  group.add(poleInst, bulbInst);

  // 7. City-Specific Hero Landmarks (3-Tier LOD)
  let bridgeLightMat: THREE.MeshStandardMaterial | null = null;
  if (city === 'lagos' || city === 'diaspora') {
    const built = buildCableStayedBridge(!isLite);
    bridgeLightMat = built.lightMat;
    const lod = createLandmarkLOD(
      built.group,
      new THREE.BoxGeometry(100, 14, 10),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1' }),
      '#2563eb',
      city === 'lagos' ? '3rd Mainland' : 'Diaspora Bridge',
      28,
    );
    lod.position.set(0, 0, -76);
    group.add(lod);
  } else if (city === 'accra') {
    const arch = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: '#f5f5f4', roughness: 0.78 });
    const lP = new THREE.Mesh(new THREE.BoxGeometry(3.8, 17, 5), stone);
    lP.position.set(-5.2, 8.5, 0);
    const rP = lP.clone();
    rP.position.x = 5.2;
    const top = new THREE.Mesh(new THREE.BoxGeometry(17.5, 4.2, 6.2), stone);
    top.position.y = 18.2;
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(2.0, 0), new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.4 }));
    star.position.y = 22.8;
    arch.add(lP, rP, top, star);
    const lod = createLandmarkLOD(arch, new THREE.BoxGeometry(15, 19, 5), stone, '#10b981', 'Black Star Arch', 22);
    lod.position.set(0, 0, -48);
    group.add(lod);
  } else {
    // Nairobi: KICC Tower + Karura Forest
    const kicc = new THREE.Group();
    const towerMat = new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.6 });
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.8, 34, 18), towerMat);
    cyl.position.y = 17;
    const heli = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 5.4, 2.2, 18), new THREE.MeshStandardMaterial({ color: '#44403c', roughness: 0.5 }));
    heli.position.y = 35;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.35, 9, 8), new THREE.MeshStandardMaterial({ color: '#ef4444' }));
    spire.position.y = 40;
    kicc.add(cyl, heli, spire);
    const lod = createLandmarkLOD(kicc, new THREE.CylinderGeometry(5.5, 5.5, 34, 10), towerMat, '#22c55e', 'KICC', 36);
    lod.position.set(0, 0, -48);
    group.add(lod);
  }

  // 8. Portal Beacons (Home / Workplace / Social Hub)
  for (const p of CITY_PORTALS) {
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.1, 24), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(p.exteriorPos.x, 0.12, p.exteriorPos.z);
    group.add(ring);
    portalRings.push(ring);
  }

  // 9. Detailed Moving Traffic (Luggage Danfos + Keke Napep + Okadas + Sedans)
  const vehicleDefs: MovingVehicle[] = [
    { index: 0, kind: 'danfo', x: -2.6, z: 10, axis: 'z', dir: -1, speed: 6.2, range: 52, colorHex: 0xfacc15 },
    { index: 1, kind: 'sedan', x: 2.6, z: 14, axis: 'z', dir: -1, speed: 8.8, range: 52, colorHex: 0x111827 },
    { index: 2, kind: 'keke', x: -5.5, z: 2, axis: 'z', dir: -1, speed: 4.8, range: 52, colorHex: 0xfacc15 },
    { index: 3, kind: 'okada', x: 5.5, z: 16, axis: 'z', dir: -1, speed: 10.2, range: 52, colorHex: 0x16a34a },
    { index: 4, kind: 'danfo', x: -5.4, z: -22, axis: 'z', dir: -1, speed: 5.4, range: 52, colorHex: 0xfacc15 },
    { index: 5, kind: 'sedan', x: 5.4, z: -12, axis: 'z', dir: 1, speed: 7.4, range: 52, colorHex: 0xe2e8f0 },
    { index: 6, kind: 'danfo', x: 2.6, z: -34, axis: 'z', dir: 1, speed: 5.8, range: 52, colorHex: 0xfacc15 },
    { index: 7, kind: 'okada', x: -2.6, z: -14, axis: 'z', dir: -1, speed: 9.6, range: 52, colorHex: 0xdc2626 },
  ];
  const vehicleMeshes = vehicleDefs.map((v, idx) => {
    const mesh =
      v.kind === 'danfo'
        ? buildDanfoMesh(!isLite, textures, idx % 2 === 0)
        : v.kind === 'keke'
          ? buildKekeMesh(!isLite)
          : v.kind === 'okada'
            ? buildOkadaMesh(idx % 2 === 0 ? '#ea580c' : '#16a34a', idx % 2 === 0 ? '#dc2626' : '#15803d', !isLite)
            : buildSedanMesh(v.colorHex, !isLite);
    mesh.position.set(v.x, 0, v.z);
    mesh.rotation.y = v.dir < 0 ? Math.PI : 0;
    group.add(mesh);
    return { def: v, mesh };
  });

  // 10. Active Named NPCs (with Ankara/Polo outfits & grounded shadows)
  for (const npc of CITY_NPCS[city]) {
    if (npc.interior !== 'exterior') continue;
    const isMarketVendor = npc.zone === 'market';
    const rig = createRiggedAvatar(
      {
        skinTone: npc.skinTone,
        hairStyle: isMarketVendor ? 'braids' : 'fade',
        hairColor: '#18181b',
        shirtColor: npc.shirtColor,
        pantsColor: '#1e293b',
        shoeColor: '#e2e8f0',
        outfit: isMarketVendor ? 'ankara' : 'polo',
      },
      textures.contactShadow,
      !isLite,
      textures,
      'npc',
    );
    rig.root.position.set(npc.x, 0.08, npc.z);
    rig.root.rotation.y = npc.yaw;
    group.add(rig.root);
    npcRigs.set(npc.id, { rig, def: npc });
  }

  // 11. Lively Background Ambient Pedestrians Strolling Both Sidewalks
  const pedColors = ['#e0e7ff', '#dc2626', '#2563eb', '#10b981', '#f59e0b', '#f8fafc', '#a855f7'];
  const pedConfigs: Array<{ x: number; z: number; minZ: number; maxZ: number; dir: 1 | -1; speed: number; outfit: 'polo' | 'ankara' | 'varsity' }> = [
    { x: -13.2, z: 10.5, minZ: -38, maxZ: 28, dir: 1, speed: 1.55, outfit: 'polo' },
    { x: -11.6, z: 5.0, minZ: -38, maxZ: 28, dir: 1, speed: 1.45, outfit: 'ankara' },
    { x: -12.8, z: -3.5, minZ: -38, maxZ: 28, dir: 1, speed: 1.35, outfit: 'polo' },
    { x: -10.8, z: -12.0, minZ: -38, maxZ: 28, dir: -1, speed: 1.65, outfit: 'varsity' },
    { x: -13.6, z: -20.0, minZ: -38, maxZ: 28, dir: 1, speed: 1.25, outfit: 'ankara' },
    { x: -11.2, z: -28.0, minZ: -38, maxZ: 28, dir: -1, speed: 1.48, outfit: 'polo' },
    { x: 10.8, z: 14.0, minZ: -38, maxZ: 28, dir: -1, speed: 1.5, outfit: 'polo' },
    { x: 12.4, z: -6.0, minZ: -38, maxZ: 28, dir: 1, speed: 1.4, outfit: 'ankara' },
    { x: 11.4, z: -22.0, minZ: -38, maxZ: 28, dir: -1, speed: 1.6, outfit: 'varsity' },
    { x: 12.6, z: 2.0, minZ: -38, maxZ: 28, dir: 1, speed: 0.9, outfit: 'polo' },
  ];
  pedConfigs.forEach((pc, idx) => {
    const rig = createRiggedAvatar(
      {
        skinTone: idx % 2 === 0 ? '#623a25' : '#4a2c1d',
        hairStyle: pc.outfit === 'ankara' ? 'braids' : 'fade',
        hairColor: '#18181b',
        shirtColor: pedColors[idx % pedColors.length],
        pantsColor: idx % 3 === 0 ? '#334155' : '#18181b',
        shoeColor: '#f1f5f9',
        outfit: pc.outfit,
      },
      textures.contactShadow,
      false,
      textures,
      'npc',
    );
    rig.root.position.set(pc.x, 0.08, pc.z);
    rig.root.rotation.y = pc.dir > 0 ? 0 : Math.PI;
    rig.setState(pc.speed, 'none');
    group.add(rig.root);
    ambientPeds.push({ rig, ...pc });
  });

  const update = (dt: number, elapsed: number, nightFactor: number) => {
    // Emissives synced to timezone day/night
    streetLightBulbs.emissiveIntensity = THREE.MathUtils.lerp(0.1, 2.8, nightFactor);
    windowMaterial.emissiveIntensity = THREE.MathUtils.lerp(0.05, 1.35, nightFactor);
    glassTowerMaterial.emissiveIntensity = THREE.MathUtils.lerp(0.12, 1.45, nightFactor);
    if (bridgeLightMat) {
      bridgeLightMat.emissiveIntensity = THREE.MathUtils.lerp(0.35, 3.0, nightFactor);
    }

    // Gently animated lagoon water ripples + distant Ferris wheel rotation
    if (waterMesh.material instanceof THREE.MeshStandardMaterial && waterMesh.material.map) {
      waterMesh.material.map.offset.x = (elapsed * 0.012) % 1;
    }
    ferrisWheel.rotation.z = elapsed * 0.08;

    // Helicopter patrol loop & spinning rotors
    heli.mainRotor.rotation.y = elapsed * 24;
    heli.tailRotor.rotation.x = elapsed * 32;
    heli.group.position.x = Math.sin(elapsed * 0.14) * 34 + 6;
    heli.group.position.z = -60 + Math.cos(elapsed * 0.14) * 16;
    heli.group.rotation.y = Math.cos(elapsed * 0.14) * 0.65;

    // Distant airplane cruising steadily across the sunset skyline
    airplane.position.x = -75 + ((elapsed * 4.2) % 150);
    airplane.position.y = 44 + Math.sin(elapsed * 0.25) * 1.2;

    // Pulse portal rings
    portalRings.forEach((ring, i) => {
      const s = 1 + Math.sin(elapsed * 2.8 + i) * 0.08;
      ring.scale.set(s, s, 1);
    });

    // Traffic motion
    for (const vm of vehicleMeshes) {
      vm.def.z += vm.def.dir * vm.def.speed * dt;
      if (vm.def.z > vm.def.range) vm.def.z = -vm.def.range;
      if (vm.def.z < -vm.def.range) vm.def.z = vm.def.range;
      vm.mesh.position.z = vm.def.z;
    }

    // Named NPC idle animation
    for (const entry of npcRigs.values()) {
      entry.rig.update(dt);
    }

    // Strolling sidewalk pedestrians
    for (const ped of ambientPeds) {
      ped.z += ped.dir * ped.speed * dt;
      if (ped.z > ped.maxZ) {
        ped.z = ped.maxZ;
        ped.dir = -1;
        ped.rig.root.rotation.y = Math.PI;
      } else if (ped.z < ped.minZ) {
        ped.z = ped.minZ;
        ped.dir = 1;
        ped.rig.root.rotation.y = 0;
      }
      ped.rig.root.position.z = ped.z;
      ped.rig.update(dt);
    }
  };

  return {
    group,
    streetLightBulbs,
    windowMaterial,
    waterMesh,
    npcRigs,
    portalRings,
    update,
    dispose: () => {
      for (const entry of npcRigs.values()) entry.rig.dispose();
      for (const ped of ambientPeds) ped.rig.dispose();
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
    },
  };
}
