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
  fabricBump: THREE.CanvasTexture;
  ribKnitBump: THREE.CanvasTexture;
  tankAlbedo: THREE.CanvasTexture;
  leatherBump: THREE.CanvasTexture;
  zipperAlbedo: THREE.CanvasTexture;
  skinBump: THREE.CanvasTexture;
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

  // Diagonal denim twill weave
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
  // Subtle knee fade / thigh wash
  const fadeG = dCtx.createRadialGradient(128, 128, 14, 128, 128, 92);
  fadeG.addColorStop(0, 'rgba(255,255,255,0.28)');
  fadeG.addColorStop(1, 'rgba(255,255,255,0)');
  dCtx.fillStyle = fadeG;
  dCtx.fillRect(0, 0, 256, 256);

  // Subtle horizontal creases
  for (let y = 24; y < 240; y += 26) {
    dCtx.strokeStyle = 'rgba(15,23,42,0.08)';
    dCtx.lineWidth = 2;
    dCtx.beginPath();
    dCtx.moveTo(20, y);
    dCtx.quadraticCurveTo(128, y + (y % 52 === 0 ? 5 : -4), 236, y);
    dCtx.stroke();
  }
  // Vertical seam highlight
  dCtx.strokeStyle = 'rgba(180,145,95,0.38)';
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

  // 2. Distressed Indigo Denim Knee Rip Overlay (neutral multiply-friendly denim + realistic frayed rips)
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
    // Frayed white weft threads across rip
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

  // 3. Bomber / Hoodie Fleece micro-weave bump
  const [fbC, fbCtx] = mkCanvas(128, 128);
  fbCtx.fillStyle = '#808080';
  fbCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4200; i++) {
    const x = (i * 53) % 128;
    const y = (i * 97) % 128;
    const v = 105 + ((i * 29) % 48);
    fbCtx.fillStyle = `rgb(${v},${v},${v})`;
    fbCtx.fillRect(x, y, 2, 1);
  }
  const fabricBump = keep(toTex(fbC, false, 4, 4, maxAniso));

  // 4. Ribbed knit bump (cuffs, waist hem, collar)
  const [rbC, rbCtx] = mkCanvas(128, 64);
  for (let x = 0; x < 128; x += 6) {
    const g = rbCtx.createLinearGradient(x, 0, x + 6, 0);
    g.addColorStop(0, '#444444');
    g.addColorStop(0.5, '#d6d6d6');
    g.addColorStop(1, '#444444');
    rbCtx.fillStyle = g;
    rbCtx.fillRect(x, 0, 6, 64);
  }
  const ribKnitBump = keep(toTex(rbC, false, 3, 1, maxAniso));

  // 5. White ribbed inner tank / tee albedo (subtle vertical cotton rib)
  const [tkC, tkCtx] = mkCanvas(128, 128);
  tkCtx.fillStyle = '#f2f0ec';
  tkCtx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 4) {
    tkCtx.fillStyle = x % 8 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.22)';
    tkCtx.fillRect(x, 0, 2, 128);
  }
  const tankAlbedo = keep(toTex(tkC, true, 3, 2, maxAniso));

  // 6. Pebble leather bump (combat boots & messenger bag)
  const [lbC, lbCtx] = mkCanvas(128, 128);
  lbCtx.fillStyle = '#6f6f6f';
  lbCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 650; i++) {
    const x = (i * 37 + (i % 7) * 11) % 128;
    const y = (i * 61 + (i % 5) * 13) % 128;
    const r = 1.6 + (i % 3) * 0.7;
    lbCtx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#585858';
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
  for (let i = 0; i < 2400; i++) {
    const x = (i * 41) % 128;
    const y = (i * 79) % 128;
    sbCtx.fillStyle = i % 2 === 0 ? '#747474' : '#8d8d8d';
    sbCtx.fillRect(x, y, 1.5, 1.5);
  }
  const skinBump = keep(toTex(sbC, false, 4, 4, maxAniso));

  // 9. Subtle geometric tattoo ink decal (transparent background)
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

  // 10. Streetwear Crown Tee Back Graphic ("LAGOS VIBES")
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

  // 11. Vibrant Ankara Wax Print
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

  // 12. Radial contact shadow
  const [shC, shCtx] = mkCanvas(128, 128);
  const sg = shCtx.createRadialGradient(64, 64, 6, 64, 64, 58);
  sg.addColorStop(0, 'rgba(0,0,0,0.58)');
  sg.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = sg;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = keep(toTex(shC, true, 1, 1, maxAniso));

  cachedAvatarTextures = {
    denimAlbedo,
    denimDistressedAlbedo,
    denimBump,
    fabricBump,
    ribKnitBump,
    tankAlbedo,
    leatherBump,
    zipperAlbedo,
    skinBump,
    tattooMark,
    crownGraphic,
    ankaraFabric,
    contactShadow,
    dispose: () => {
      cachedRefCount = Math.max(0, cachedRefCount - 1);
      // Keep shared cache alive unless explicitly flushed
      void all;
    },
  };
  cachedRefCount = 1;
  return cachedAvatarTextures;
}
