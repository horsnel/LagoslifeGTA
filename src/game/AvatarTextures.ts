import * as THREE from 'three';

function mkCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function toTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
  maxAniso = 4,
): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = maxAniso;
  return t;
}

export interface AvatarDetailTextureSet {
  denimAlbedo: THREE.CanvasTexture;
  denimDistressedAlbedo: THREE.CanvasTexture;
  denimBump: THREE.CanvasTexture;
  cargoDenimAlbedo: THREE.CanvasTexture;
  cargoDenimBump: THREE.CanvasTexture;
  hoodieFleeceAlbedo: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  ribKnitBump: THREE.CanvasTexture;
  tankAlbedo: THREE.CanvasTexture;
  leatherBump: THREE.CanvasTexture;
  zipperAlbedo: THREE.CanvasTexture;
  skinBump: THREE.CanvasTexture;
  faceShadingMap: THREE.CanvasTexture;
  hairCoilsBump: THREE.CanvasTexture;
  sneakerPanelAlbedo: THREE.CanvasTexture;
  sneakerBump: THREE.CanvasTexture;
  chestCrownEmblem: THREE.CanvasTexture;
  tattooMark: THREE.CanvasTexture;
  crownGraphic: THREE.CanvasTexture;
  ankaraFabric: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

let cachedAvatarTextures: AvatarDetailTextureSet | null = null;
let cachedRefCount = 0;

/**
 * Shared procedural PBR texture suite for our studio-grade humanoid avatars.
 * Cached across player, NPCs, pedestrians, and the character customizer preview
 * to keep memory low and avoid duplicate GPU uploads on mobile.
 */
export function acquireAvatarTextures(maxAniso = 4): AvatarDetailTextureSet {
  if (cachedAvatarTextures) {
    cachedRefCount++;
    return cachedAvatarTextures;
  }

  const all: THREE.Texture[] = [];
  const keep = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // 1. Clean Indigo Denim + Bump (twill weave, whiskering, seams)
  const [denC, dCtx] = mkCanvas(256, 256);
  const [denBC, dbCtx] = mkCanvas(256, 256);
  const dGrad = dCtx.createLinearGradient(0, 0, 256, 0);
  dGrad.addColorStop(0, '#c2cbd4');
  dGrad.addColorStop(0.28, '#eef3f8');
  dGrad.addColorStop(0.5, '#d5dde6');
  dGrad.addColorStop(0.75, '#f2f6fa');
  dGrad.addColorStop(1, '#bcc6d0');
  dCtx.fillStyle = dGrad;
  dCtx.fillRect(0, 0, 256, 256);
  dbCtx.fillStyle = '#808080';
  dbCtx.fillRect(0, 0, 256, 256);

  for (let i = -256; i < 512; i += 4) {
    dCtx.strokeStyle = i % 8 === 0 ? 'rgba(20,32,48,0.12)' : 'rgba(255,255,255,0.09)';
    dCtx.lineWidth = 1.5;
    dCtx.beginPath();
    dCtx.moveTo(i, 0);
    dCtx.lineTo(i + 256, 256);
    dCtx.stroke();

    dbCtx.strokeStyle = i % 8 === 0 ? '#5c5c5c' : '#a8a8a8';
    dbCtx.lineWidth = 1.2;
    dbCtx.beginPath();
    dbCtx.moveTo(i, 0);
    dbCtx.lineTo(i + 256, 256);
    dbCtx.stroke();
  }
  const fadeG = dCtx.createRadialGradient(128, 128, 14, 128, 128, 92);
  fadeG.addColorStop(0, 'rgba(255,255,255,0.28)');
  fadeG.addColorStop(1, 'rgba(255,255,255,0)');
  dCtx.fillStyle = fadeG;
  dCtx.fillRect(0, 0, 256, 256);

  for (let y = 24; y < 240; y += 26) {
    dCtx.strokeStyle = 'rgba(15,23,42,0.08)';
    dCtx.lineWidth = 2;
    dCtx.beginPath();
    dCtx.moveTo(20, y);
    dCtx.quadraticCurveTo(128, y + (y % 52 === 0 ? 5 : -4), 236, y);
    dCtx.stroke();
  }
  dCtx.strokeStyle = 'rgba(180,145,95,0.42)';
  dCtx.lineWidth = 2;
  dCtx.setLineDash([5, 4]);
  dCtx.beginPath();
  dCtx.moveTo(6, 0);
  dCtx.lineTo(6, 256);
  dCtx.moveTo(250, 0);
  dCtx.lineTo(250, 256);
  dCtx.stroke();
  dCtx.setLineDash([]);

  const denimAlbedo = keep(toTex(denC, true, 1, 1, maxAniso));
  const denimBump = keep(toTex(denBC, false, 1, 2, maxAniso));

  // 1b. Washed Charcoal Cargo Denim (neutral multiply-friendly w/ warm gold stitch seams, whiskering & knee wash)
  const [cgC, cgCtx] = mkCanvas(256, 256);
  const [cgBC, cgbCtx] = mkCanvas(256, 256);
  const cgGrad = cgCtx.createLinearGradient(0, 0, 256, 0);
  cgGrad.addColorStop(0, '#9ea5ae');
  cgGrad.addColorStop(0.22, '#dce0e6');
  cgGrad.addColorStop(0.5, '#adb4be');
  cgGrad.addColorStop(0.78, '#e3e7ed');
  cgGrad.addColorStop(1, '#989fa8');
  cgCtx.fillStyle = cgGrad;
  cgCtx.fillRect(0, 0, 256, 256);
  cgbCtx.fillStyle = '#7e7e7e';
  cgbCtx.fillRect(0, 0, 256, 256);

  // Fine diagonal twill weave
  for (let i = -256; i < 512; i += 3) {
    cgCtx.strokeStyle = i % 6 === 0 ? 'rgba(15,18,22,0.16)' : 'rgba(255,255,255,0.08)';
    cgCtx.lineWidth = 1.2;
    cgCtx.beginPath();
    cgCtx.moveTo(i, 0);
    cgCtx.lineTo(i + 256, 256);
    cgCtx.stroke();

    cgbCtx.strokeStyle = i % 6 === 0 ? '#5a5a5a' : '#a8a8a8';
    cgbCtx.lineWidth = 1.1;
    cgbCtx.beginPath();
    cgbCtx.moveTo(i, 0);
    cgbCtx.lineTo(i + 256, 256);
    cgbCtx.stroke();
  }
  // Washed center-thigh/knee acid-fade highlight
  const washG = cgCtx.createRadialGradient(128, 122, 16, 128, 122, 108);
  washG.addColorStop(0, 'rgba(255,255,255,0.34)');
  washG.addColorStop(0.6, 'rgba(235,238,242,0.12)');
  washG.addColorStop(1, 'rgba(0,0,0,0)');
  cgCtx.fillStyle = washG;
  cgCtx.fillRect(0, 0, 256, 256);

  // Stacked denim crease bands (shadow + highlight pair)
  for (let y = 18; y < 245; y += 22) {
    cgCtx.strokeStyle = 'rgba(10,12,16,0.22)';
    cgCtx.lineWidth = 2.4;
    cgCtx.beginPath();
    cgCtx.moveTo(8, y);
    cgCtx.quadraticCurveTo(128, y + ((y * 7) % 13) - 6, 248, y);
    cgCtx.stroke();
    cgCtx.strokeStyle = 'rgba(255,255,255,0.16)';
    cgCtx.lineWidth = 1.5;
    cgCtx.beginPath();
    cgCtx.moveTo(8, y + 3);
    cgCtx.quadraticCurveTo(128, y + 3 + ((y * 7) % 13) - 6, 248, y + 3);
    cgCtx.stroke();

    cgbCtx.strokeStyle = '#3f3f3f';
    cgbCtx.lineWidth = 3;
    cgbCtx.beginPath();
    cgbCtx.moveTo(8, y);
    cgbCtx.quadraticCurveTo(128, y + ((y * 7) % 13) - 6, 248, y);
    cgbCtx.stroke();
    cgbCtx.strokeStyle = '#c8c8c8';
    cgbCtx.lineWidth = 2;
    cgbCtx.beginPath();
    cgbCtx.moveTo(8, y + 3);
    cgbCtx.quadraticCurveTo(128, y + 3 + ((y * 7) % 13) - 6, 248, y + 3);
    cgbCtx.stroke();
  }
  // Contrast warm gold outseam & inseam double-stitch lines
  cgCtx.strokeStyle = 'rgba(196,154,88,0.68)';
  cgCtx.lineWidth = 1.8;
  cgCtx.setLineDash([4, 3]);
  for (const sx of [4, 10, 128, 246, 252]) {
    cgCtx.beginPath();
    cgCtx.moveTo(sx, 0);
    cgCtx.lineTo(sx, 256);
    cgCtx.stroke();
  }
  cgCtx.setLineDash([]);

  const cargoDenimAlbedo = keep(toTex(cgC, true, 1, 1, maxAniso));
  const cargoDenimBump = keep(toTex(cgBC, false, 1, 1, maxAniso));

  // 2. Distressed Indigo Denim Knee Rip Overlay
  const [ripC, rCtx] = mkCanvas(256, 256);
  rCtx.drawImage(denC, 0, 0);
  const drawRip = (cx: number, cy: number, rw: number, rh: number) => {
    rCtx.save();
    rCtx.beginPath();
    rCtx.ellipse(cx, cy, rw, rh, 0.04, 0, Math.PI * 2);
    rCtx.fillStyle = '#4f2f1e';
    rCtx.fill();
    rCtx.strokeStyle = '#e5e7eb';
    rCtx.lineWidth = 3;
    rCtx.stroke();
    for (let y = cy - rh + 4; y < cy + rh - 2; y += 5) {
      const span = rw * Math.sqrt(Math.max(0.05, 1 - Math.pow((y - cy) / rh, 2)));
      rCtx.strokeStyle = y % 2 === 0 ? 'rgba(235,232,226,0.92)' : 'rgba(195,190,182,0.85)';
      rCtx.lineWidth = 1.6;
      rCtx.beginPath();
      rCtx.moveTo(cx - span, y);
      rCtx.quadraticCurveTo(cx, y + (y % 10 === 0 ? 2 : -1.5), cx + span, y);
      rCtx.stroke();
    }
    rCtx.restore();
  };
  drawRip(128, 128, 42, 16);
  const denimDistressedAlbedo = keep(toTex(ripC, true, 1, 1, maxAniso));
  denimDistressedAlbedo.wrapS = THREE.ClampToEdgeWrapping;
  denimDistressedAlbedo.wrapT = THREE.ClampToEdgeWrapping;

  // 3. Heavyweight Cotton Fleece Albedo (subtle mottled charcoal grain + seam lines, neutral multiply-friendly)
  const [hfC, hfCtx] = mkCanvas(256, 256);
  hfCtx.fillStyle = '#e4e6e9';
  hfCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const x = (i * 53 + (i % 13) * 7) % 256;
    const y = (i * 97 + (i % 11) * 5) % 256;
    const v = 205 + ((i * 29) % 44);
    hfCtx.fillStyle = `rgb(${v},${v},${v + 2})`;
    hfCtx.fillRect(x, y, 2, 2);
  }
  // Soft vertical drape ambient shading
  const hShade = hfCtx.createLinearGradient(0, 0, 256, 0);
  hShade.addColorStop(0, 'rgba(0,0,0,0.08)');
  hShade.addColorStop(0.25, 'rgba(255,255,255,0.08)');
  hShade.addColorStop(0.5, 'rgba(0,0,0,0.06)');
  hShade.addColorStop(0.75, 'rgba(255,255,255,0.06)');
  hShade.addColorStop(1, 'rgba(0,0,0,0.08)');
  hfCtx.fillStyle = hShade;
  hfCtx.fillRect(0, 0, 256, 256);
  const hoodieFleeceAlbedo = keep(toTex(hfC, true, 2, 2, maxAniso));

  // 3b. Bomber / Hoodie Fleece micro-weave bump
  const [fbC, fbCtx] = mkCanvas(128, 128);
  fbCtx.fillStyle = '#808080';
  fbCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4200; i++) {
    const x = (i * 53) % 128;
    const y = (i * 97) % 128;
    const v = 100 + ((i * 29) % 58);
    fbCtx.fillStyle = `rgb(${v},${v},${v})`;
    fbCtx.fillRect(x, y, 2, 1);
  }
  const fabricBump = keep(toTex(fbC, false, 4, 4, maxAniso));

  // 4. Ribbed knit bump (cuffs, waist hem, collar)
  const [rbC, rbCtx] = mkCanvas(128, 64);
  for (let x = 0; x < 128; x += 6) {
    const g = rbCtx.createLinearGradient(x, 0, x + 6, 0);
    g.addColorStop(0, '#3a3a3a');
    g.addColorStop(0.5, '#e2e2e2');
    g.addColorStop(1, '#3a3a3a');
    rbCtx.fillStyle = g;
    rbCtx.fillRect(x, 0, 6, 64);
  }
  const ribKnitBump = keep(toTex(rbC, false, 3, 1, maxAniso));

  // 5. White ribbed inner tank / tee albedo
  const [tkC, tkCtx] = mkCanvas(128, 128);
  tkCtx.fillStyle = '#f4f3ef';
  tkCtx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 4) {
    tkCtx.fillStyle = x % 8 === 0 ? 'rgba(0,0,0,0.055)' : 'rgba(255,255,255,0.25)';
    tkCtx.fillRect(x, 0, 2, 128);
  }
  const tankAlbedo = keep(toTex(tkC, true, 3, 2, maxAniso));

  // 6. Pebble leather bump (boots, sneakers & bag)
  const [lbC, lbCtx] = mkCanvas(128, 128);
  lbCtx.fillStyle = '#6f6f6f';
  lbCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 720; i++) {
    const x = (i * 37 + (i % 7) * 11) % 128;
    const y = (i * 61 + (i % 5) * 13) % 128;
    const r = 1.4 + (i % 3) * 0.65;
    lbCtx.fillStyle = i % 2 === 0 ? '#aeaeae' : '#525252';
    lbCtx.beginPath();
    lbCtx.arc(x, y, r, 0, Math.PI * 2);
    lbCtx.fill();
  }
  const leatherBump = keep(toTex(lbC, false, 3, 3, maxAniso));

  // 7. Brass metallic zipper track strip
  const [zpC, zpCtx] = mkCanvas(64, 256);
  zpCtx.fillStyle = '#1f2124';
  zpCtx.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 8) {
    zpCtx.fillStyle = '#d4af37';
    zpCtx.fillRect(16, y + 1, 14, 4);
    zpCtx.fillRect(34, y + 4, 14, 4);
    zpCtx.fillStyle = '#fef08a';
    zpCtx.fillRect(18, y + 1, 6, 2);
  }
  const zipperAlbedo = keep(toTex(zpC, true, 1, 2, maxAniso));

  // 8. Fine skin micro-pore bump
  const [sbC, sbCtx] = mkCanvas(128, 128);
  sbCtx.fillStyle = '#808080';
  sbCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2800; i++) {
    const x = (i * 41) % 128;
    const y = (i * 79) % 128;
    sbCtx.fillStyle = i % 2 === 0 ? '#727272' : '#909090';
    sbCtx.fillRect(x, y, 1.5, 1.5);
  }
  const skinBump = keep(toTex(sbC, false, 4, 4, maxAniso));

  // 8b. Multiply-friendly Facial Shading / AO Map aligned to SphereGeometry UVs (+Z front at u=0.25)
  const [fcC, fcCtx] = mkCanvas(512, 256);
  fcCtx.fillStyle = '#f8f5f2';
  fcCtx.fillRect(0, 0, 512, 256);
  const faceX = 128; // u = 0.25 (+Z center)

  // Warm forehead & cheekbone highlight
  const fHi = fcCtx.createRadialGradient(faceX, 88, 6, faceX, 88, 52);
  fHi.addColorStop(0, 'rgba(255,248,240,0.45)');
  fHi.addColorStop(1, 'rgba(255,248,240,0)');
  fcCtx.fillStyle = fHi;
  fcCtx.fillRect(faceX - 70, 30, 140, 110);

  // Subtle orbital under-eye depth AO
  for (const s of [-1, 1]) {
    const ex = faceX + s * 22;
    const ey = 112;
    const eyeAO = fcCtx.createRadialGradient(ex, ey, 2, ex, ey, 20);
    eyeAO.addColorStop(0, 'rgba(55,28,18,0.44)');
    eyeAO.addColorStop(0.65, 'rgba(70,35,22,0.18)');
    eyeAO.addColorStop(1, 'rgba(0,0,0,0)');
    fcCtx.fillStyle = eyeAO;
    fcCtx.fillRect(ex - 24, ey - 24, 48, 48);

    // Cheekbone warm contour highlight & sub-cheek hollow AO
    const chHi = fcCtx.createRadialGradient(faceX + s * 32, 128, 2, faceX + s * 32, 128, 20);
    chHi.addColorStop(0, 'rgba(255,236,220,0.34)');
    chHi.addColorStop(1, 'rgba(0,0,0,0)');
    fcCtx.fillStyle = chHi;
    fcCtx.fillRect(faceX + s * 32 - 22, 108, 44, 40);

    const cheekHollow = fcCtx.createRadialGradient(faceX + s * 36, 152, 4, faceX + s * 36, 152, 24);
    cheekHollow.addColorStop(0, 'rgba(42,20,14,0.22)');
    cheekHollow.addColorStop(1, 'rgba(0,0,0,0)');
    fcCtx.fillStyle = cheekHollow;
    fcCtx.fillRect(faceX + s * 36 - 26, 126, 52, 52);

    // Subtle nasolabial crease line
    fcCtx.strokeStyle = 'rgba(45,20,14,0.18)';
    fcCtx.lineWidth = 2.2;
    fcCtx.beginPath();
    fcCtx.moveTo(faceX + s * 11, 132);
    fcCtx.quadraticCurveTo(faceX + s * 22, 145, faceX + s * 19, 160);
    fcCtx.stroke();
  }

  // Nose bridge center highlight & nostril underside shadow
  const nHi = fcCtx.createLinearGradient(faceX - 8, 104, faceX + 8, 104);
  nHi.addColorStop(0, 'rgba(0,0,0,0)');
  nHi.addColorStop(0.5, 'rgba(255,248,238,0.36)');
  nHi.addColorStop(1, 'rgba(0,0,0,0)');
  fcCtx.fillStyle = nHi;
  fcCtx.fillRect(faceX - 8, 102, 16, 30);

  const nAO = fcCtx.createRadialGradient(faceX, 138, 2, faceX, 138, 16);
  nAO.addColorStop(0, 'rgba(35,16,10,0.38)');
  nAO.addColorStop(1, 'rgba(0,0,0,0)');
  fcCtx.fillStyle = nAO;
  fcCtx.fillRect(faceX - 20, 126, 40, 24);

  // Subtle under-lip & chin AO
  const jawAO = fcCtx.createLinearGradient(0, 168, 0, 256);
  jawAO.addColorStop(0, 'rgba(30,16,12,0)');
  jawAO.addColorStop(0.42, 'rgba(30,16,12,0.14)');
  jawAO.addColorStop(1, 'rgba(25,14,10,0.42)');
  fcCtx.fillStyle = jawAO;
  fcCtx.fillRect(0, 168, 512, 88);

  const faceShadingMap = keep(toTex(fcC, true, 1, 1, maxAniso));
  faceShadingMap.wrapS = THREE.RepeatWrapping;
  faceShadingMap.wrapT = THREE.ClampToEdgeWrapping;

  // 8c. Hair coils / twist micro-bump
  const [hcC, hcCtx] = mkCanvas(128, 128);
  hcCtx.fillStyle = '#383838';
  hcCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 420; i++) {
    const x = (i * 23) % 128;
    const y = (i * 41) % 128;
    const r = 3 + (i % 3);
    hcCtx.strokeStyle = i % 2 === 0 ? '#b8b8b8' : '#707070';
    hcCtx.lineWidth = 1.6;
    hcCtx.beginPath();
    hcCtx.arc(x, y, r, 0, Math.PI * 1.6);
    hcCtx.stroke();
  }
  const hairCoilsBump = keep(toTex(hcC, false, 3, 3, maxAniso));

  // 9. High-Top Court Sneaker Perforated Leather Panel & Stitch Bump
  const [snC, snCtx] = mkCanvas(256, 128);
  snCtx.fillStyle = '#f2f3f5';
  snCtx.fillRect(0, 0, 256, 128);
  // Subtle leather stitch rows
  snCtx.strokeStyle = 'rgba(80,85,95,0.28)';
  snCtx.lineWidth = 1.2;
  snCtx.setLineDash([3, 3]);
  snCtx.strokeRect(10, 10, 236, 108);
  snCtx.setLineDash([]);
  // Toe-box ventilation pinhole cluster
  snCtx.fillStyle = 'rgba(35,38,44,0.45)';
  for (let row = 0; row < 4; row++) {
    const cnt = 3 + (row % 2);
    for (let col = 0; col < cnt; col++) {
      const px = 128 + (col - (cnt - 1) / 2) * 16;
      const py = 46 + row * 12;
      snCtx.beginPath();
      snCtx.arc(px, py, 2.0, 0, Math.PI * 2);
      snCtx.fill();
    }
  }
  const sneakerPanelAlbedo = keep(toTex(snC, true, 1, 1, maxAniso));
  const sneakerBump = keep(toTex(lbC, false, 2, 2, maxAniso));

  // 10. Embroidered White Chest Crown Emblem (transparent background, crisp stitches)
  const [emC, emCtx] = mkCanvas(128, 128);
  emCtx.clearRect(0, 0, 128, 128);
  emCtx.strokeStyle = '#f8fafc';
  emCtx.fillStyle = '#f8fafc';
  emCtx.lineWidth = 7;
  emCtx.lineJoin = 'round';
  emCtx.lineCap = 'round';
  emCtx.beginPath();
  emCtx.moveTo(26, 82);
  emCtx.lineTo(18, 42);
  emCtx.lineTo(44, 62);
  emCtx.lineTo(64, 28);
  emCtx.lineTo(84, 62);
  emCtx.lineTo(110, 42);
  emCtx.lineTo(102, 82);
  emCtx.closePath();
  emCtx.stroke();
  // Crown base band
  emCtx.fillRect(28, 86, 72, 9);
  // 3 tiny crown tip gems
  for (const [gx, gy] of [[18, 36], [64, 22], [110, 36]]) {
    emCtx.beginPath();
    emCtx.arc(gx, gy, 5.5, 0, Math.PI * 2);
    emCtx.fill();
  }
  const chestCrownEmblem = keep(toTex(emC, true, 1, 1, maxAniso));
  chestCrownEmblem.wrapS = THREE.ClampToEdgeWrapping;
  chestCrownEmblem.wrapT = THREE.ClampToEdgeWrapping;

  // 11. Subtle geometric tattoo ink decal
  const [ttC, ttCtx] = mkCanvas(128, 128);
  ttCtx.clearRect(0, 0, 128, 128);
  ttCtx.strokeStyle = 'rgba(18, 22, 26, 0.56)';
  ttCtx.lineWidth = 3.2;
  ttCtx.lineCap = 'round';
  ttCtx.beginPath();
  ttCtx.moveTo(28, 18);
  ttCtx.quadraticCurveTo(64, 48, 32, 86);
  ttCtx.quadraticCurveTo(64, 108, 96, 62);
  ttCtx.quadraticCurveTo(68, 22, 104, 18);
  ttCtx.stroke();
  ttCtx.lineWidth = 2;
  ttCtx.beginPath();
  ttCtx.moveTo(52, 28);
  ttCtx.lineTo(84, 54);
  ttCtx.lineTo(44, 72);
  ttCtx.lineTo(78, 98);
  ttCtx.stroke();
  const tattooMark = keep(toTex(ttC, true, 1, 1, maxAniso));
  tattooMark.wrapS = THREE.ClampToEdgeWrapping;
  tattooMark.wrapT = THREE.ClampToEdgeWrapping;

  // 12. Streetwear Crown Tee Back Graphic ("LAGOS VIBES")
  const [crC, crCtx] = mkCanvas(256, 256);
  crCtx.fillStyle = '#18181b';
  crCtx.fillRect(0, 0, 256, 256);
  crCtx.strokeStyle = '#f8fafc';
  crCtx.lineWidth = 7;
  crCtx.lineJoin = 'round';
  crCtx.beginPath();
  crCtx.moveTo(88, 124);
  crCtx.lineTo(80, 86);
  crCtx.lineTo(110, 104);
  crCtx.lineTo(128, 76);
  crCtx.lineTo(146, 104);
  crCtx.lineTo(176, 86);
  crCtx.lineTo(168, 124);
  crCtx.closePath();
  crCtx.stroke();
  crCtx.fillStyle = '#f8fafc';
  crCtx.fillRect(88, 128, 80, 6);
  crCtx.font = '800 30px sans-serif';
  crCtx.textAlign = 'center';
  crCtx.fillText('LAGOS', 128, 168);
  crCtx.fillStyle = '#fbbf24';
  crCtx.fillText('VIBES', 128, 200);
  const crownGraphic = keep(toTex(crC, true, 1, 1, maxAniso));
  crownGraphic.wrapS = THREE.ClampToEdgeWrapping;
  crownGraphic.wrapT = THREE.ClampToEdgeWrapping;

  // 13. Vibrant Ankara Wax Print
  const [akC, aCtx] = mkCanvas(256, 256);
  aCtx.fillStyle = '#0f766e';
  aCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      aCtx.fillStyle = (x + y) % 64 === 0 ? '#f59e0b' : '#ef4444';
      aCtx.beginPath();
      aCtx.moveTo(x + 16, y + 2);
      aCtx.lineTo(x + 30, y + 16);
      aCtx.lineTo(x + 16, y + 30);
      aCtx.lineTo(x + 2, y + 16);
      aCtx.closePath();
      aCtx.fill();
      aCtx.fillStyle = '#1e3a8a';
      aCtx.beginPath();
      aCtx.arc(x + 16, y + 16, 6, 0, Math.PI * 2);
      aCtx.fill();
      aCtx.fillStyle = '#fef08a';
      aCtx.beginPath();
      aCtx.arc(x + 16, y + 16, 2.5, 0, Math.PI * 2);
      aCtx.fill();
    }
  }
  const ankaraFabric = keep(toTex(akC, true, 1.5, 1.5, maxAniso));

  // 14. Radial contact shadow
  const [shC, shCtx] = mkCanvas(128, 128);
  const sg = shCtx.createRadialGradient(64, 64, 6, 64, 64, 58);
  sg.addColorStop(0, 'rgba(0,0,0,0.62)');
  sg.addColorStop(0.55, 'rgba(0,0,0,0.24)');
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = sg;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = keep(toTex(shC, true, 1, 1, maxAniso));

  cachedAvatarTextures = {
    denimAlbedo,
    denimDistressedAlbedo,
    denimBump,
    cargoDenimAlbedo,
    cargoDenimBump,
    hoodieFleeceAlbedo,
    fabricBump,
    ribKnitBump,
    tankAlbedo,
    leatherBump,
    zipperAlbedo,
    skinBump,
    faceShadingMap,
    hairCoilsBump,
    sneakerPanelAlbedo,
    sneakerBump,
    chestCrownEmblem,
    tattooMark,
    crownGraphic,
    ankaraFabric,
    contactShadow,
    dispose: () => {
      cachedRefCount = Math.max(0, cachedRefCount - 1);
      void all;
    },
  };
  cachedRefCount = 1;
  return cachedAvatarTextures;
}
