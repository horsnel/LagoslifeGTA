import * as THREE from 'three';

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  isColor = true,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  return tex;
}

export interface SharedTexturePack {
  road: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  paver: THREE.CanvasTexture;
  paverBump: THREE.CanvasTexture;
  kerbStripe: THREE.CanvasTexture;
  windowDay: THREE.CanvasTexture;
  windowEmissive: THREE.CanvasTexture;
  glassTower: THREE.CanvasTexture;
  glassTowerEmissive: THREE.CanvasTexture;
  plasterWall: THREE.CanvasTexture;
  roofCorrugated: THREE.CanvasTexture;
  marketCanopyRedYellow: THREE.CanvasTexture;
  marketCanopyBlue: THREE.CanvasTexture;
  crownTeeBack: THREE.CanvasTexture;
  ankaraPrint: THREE.CanvasTexture;
  palmFrond: THREE.CanvasTexture;
  leafCluster: THREE.CanvasTexture;
  woodFloor: THREE.CanvasTexture;
  hedgeMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  signs: {
    supermarket: THREE.CanvasTexture;
    lagosMall: THREE.CanvasTexture;
    billboardDreams: THREE.CanvasTexture;
    billboardAchieve: THREE.CanvasTexture;
    billboardLives: THREE.CanvasTexture;
    highwayGantry: THREE.CanvasTexture;
    directionalSign: THREE.CanvasTexture;
    busStopAd: THREE.CanvasTexture;
    licensePlate: THREE.CanvasTexture;
    tvKivora: THREE.CanvasTexture;
    officeWall: THREE.CanvasTexture;
    barSign: THREE.CanvasTexture;
    shopGeneric: THREE.CanvasTexture;
  };
  dispose: () => void;
}

export function createProceduralTexturePack(maxAniso: number): SharedTexturePack {
  const all: THREE.Texture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // 1. Multi-lane Asphalt Road + Bump
  const [roadC, rCtx] = createCanvas(512, 512);
  const [roadBC, rbCtx] = createCanvas(512, 512);
  rCtx.fillStyle = '#3f4148';
  rCtx.fillRect(0, 0, 512, 512);
  rbCtx.fillStyle = '#808080';
  rbCtx.fillRect(0, 0, 512, 512);

  // Subtle tire wear bands
  for (const bx of [110, 180, 330, 400]) {
    const grad = rCtx.createLinearGradient(bx - 30, 0, bx + 30, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.5, 'rgba(18,20,24,0.34)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    rCtx.fillStyle = grad;
    rCtx.fillRect(bx - 30, 0, 60, 512);
  }
  // Asphalt aggregate speckle
  for (let i = 0; i < 6000; i++) {
    const x = (i * 197) % 512;
    const y = (i * 353) % 512;
    const bright = i % 3 === 0 ? 185 : 65;
    rCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.075)';
    rCtx.fillRect(x, y, 2, 2);
    rbCtx.fillStyle = `rgb(${bright},${bright},${bright})`;
    rbCtx.fillRect(x, y, 2, 2);
  }
  // Crisp road markings
  rCtx.fillStyle = '#f4f4f5';
  rCtx.fillRect(14, 0, 10, 512); // outer left edge line
  rCtx.fillRect(488, 0, 10, 512); // outer right edge line
  // Dashed lane divider
  for (let y = 18; y < 512; y += 128) {
    rCtx.fillRect(250, y, 12, 72);
  }
  const road = track(finalizeTex(roadC, maxAniso, true, 1, 14));
  const roadBump = track(finalizeTex(roadBC, maxAniso, false, 1, 14));

  // 2. Terracotta Interlocking Sidewalk Pavers + Bump
  const [pavC, pCtx] = createCanvas(256, 256);
  const [pavBC, pbCtx] = createCanvas(256, 256);
  pCtx.fillStyle = '#8b6f5c';
  pCtx.fillRect(0, 0, 256, 256);
  pbCtx.fillStyle = '#383838';
  pbCtx.fillRect(0, 0, 256, 256);

  const brickColors = ['#c9a482', '#cfa987', '#c29c79', '#d6b28f', '#bc9674', '#caa27f'];
  const rows = 8;
  const cols = 4;
  const bh = 256 / rows;
  const bw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * bw + offset;
      const by = r * bh;
      const col = brickColors[(r * 5 + c * 3 + 12) % brickColors.length];
      pCtx.fillStyle = col;
      pCtx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
      // Warm highlight bevel
      pCtx.fillStyle = 'rgba(255,245,230,0.16)';
      pCtx.fillRect(bx + 2, by + 2, bw - 4, 3);
      pCtx.fillStyle = 'rgba(60,40,20,0.16)';
      pCtx.fillRect(bx + 2, by + bh - 5, bw - 4, 3);
      pbCtx.fillStyle = '#d8d8d8';
      pbCtx.fillRect(bx + 3, by + 3, bw - 6, bh - 6);
    }
  }
  const paver = track(finalizeTex(pavC, maxAniso, true, 3, 28));
  const paverBump = track(finalizeTex(pavBC, maxAniso, false, 3, 28));

  // 3. Black & White Striped Kerb
  const [kerbC, kCtx] = createCanvas(256, 64);
  for (let x = 0; x < 256; x += 64) {
    kCtx.fillStyle = x % 128 === 0 ? '#f1f5f9' : '#18181b';
    kCtx.fillRect(x, 0, 64, 64);
  }
  kCtx.fillStyle = 'rgba(0,0,0,0.14)';
  kCtx.fillRect(0, 48, 256, 16);
  const kerbStripe = track(finalizeTex(kerbC, maxAniso, true, 24, 1));

  // 4. Warm Residential/Commercial Facade + Night Emissive
  const [winC, wCtx] = createCanvas(512, 512);
  const [emiC, eCtx] = createCanvas(512, 512);
  wCtx.fillStyle = '#e7d5bc';
  wCtx.fillRect(0, 0, 512, 512);
  // Subtle stucco grain
  for (let i = 0; i < 3200; i++) {
    wCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(90,65,40,0.045)';
    wCtx.fillRect((i * 173) % 512, (i * 293) % 512, 3, 3);
  }
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 512, 512);

  for (let r = 0; r < 5; r++) {
    const rowY = r * 102;
    // Floor slab band
    wCtx.fillStyle = '#cdb597';
    wCtx.fillRect(0, rowY + 90, 512, 12);
    wCtx.fillStyle = 'rgba(50,35,20,0.15)';
    wCtx.fillRect(0, rowY, 512, 6);

    for (let c = 0; c < 4; c++) {
      const wx = 22 + c * 124;
      const wy = rowY + 18;
      // Recessed window shadow frame
      wCtx.fillStyle = '#9e886d';
      wCtx.fillRect(wx - 4, wy - 4, 82, 64);
      // Sky-tinted reflective glass
      const g = wCtx.createLinearGradient(wx, wy, wx + 74, wy + 56);
      g.addColorStop(0, '#1e3a5f');
      g.addColorStop(0.5, '#3b6ea5');
      g.addColorStop(1, '#102136');
      wCtx.fillStyle = g;
      wCtx.fillRect(wx, wy, 74, 56);
      // Crisp white mullions
      wCtx.fillStyle = '#e2e8f0';
      wCtx.fillRect(wx + 35, wy, 4, 56);
      wCtx.fillRect(wx, wy + 26, 74, 3);
      // Specular streak
      wCtx.fillStyle = 'rgba(255,255,255,0.22)';
      wCtx.fillRect(wx + 6, wy + 4, 14, 48);

      if ((r * 7 + c * 5) % 3 !== 0) {
        eCtx.fillStyle = (r + c) % 2 === 0 ? '#fde68a' : '#fef3c7';
        eCtx.fillRect(wx + 2, wy + 2, 32, 52);
        eCtx.fillRect(wx + 40, wy + 2, 32, 52);
      }
    }
  }
  const windowDay = track(finalizeTex(winC, maxAniso, true, 1, 1));
  const windowEmissive = track(finalizeTex(emiC, maxAniso, true, 1, 1));

  // 5. Modern Glass Skyscraper Curtain Wall + Emissive
  const [gtC, gtCtx] = createCanvas(512, 512);
  const [gteC, gteCtx] = createCanvas(512, 512);
  const bg = gtCtx.createLinearGradient(0, 0, 512, 512);
  bg.addColorStop(0, '#1d4ed8');
  bg.addColorStop(0.45, '#38bdf8');
  bg.addColorStop(1, '#0f172a');
  gtCtx.fillStyle = bg;
  gtCtx.fillRect(0, 0, 512, 512);
  gteCtx.fillStyle = '#000000';
  gteCtx.fillRect(0, 0, 512, 512);

  for (let r = 0; r < 16; r++) {
    const y = r * 32;
    gtCtx.fillStyle = '#e2e8f0';
    gtCtx.fillRect(0, y, 512, 4);
    for (let c = 0; c < 8; c++) {
      const x = c * 64;
      gtCtx.fillStyle = '#0f172a';
      gtCtx.fillRect(x, y, 3, 32);
      if ((r * 3 + c * 7) % 4 === 0) {
        gtCtx.fillStyle = 'rgba(255,255,255,0.16)';
        gtCtx.fillRect(x + 4, y + 5, 58, 25);
      }
      if ((r * 11 + c * 5) % 3 !== 0) {
        gteCtx.fillStyle = r % 3 === 0 ? '#bae6fd' : '#fef08a';
        gteCtx.fillRect(x + 6, y + 8, 52, 18);
      }
    }
  }
  const glassTower = track(finalizeTex(gtC, maxAniso, true, 1, 2));
  const glassTowerEmissive = track(finalizeTex(gteC, maxAniso, true, 1, 2));

  // 6. Warm plaster wall
  const [plC, plCtx] = createCanvas(256, 256);
  plCtx.fillStyle = '#e6cfb1';
  plCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2000; i++) {
    plCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(90,65,40,0.05)';
    plCtx.fillRect((i * 83) % 256, (i * 151) % 256, 3, 3);
  }
  const plasterWall = track(finalizeTex(plC, maxAniso, true, 2, 2));

  // 7. Corrugated Roof
  const [rfC, rfCtx] = createCanvas(256, 256);
  for (let x = 0; x < 256; x += 8) {
    rfCtx.fillStyle = x % 16 === 0 ? '#d97706' : '#f59e0b';
    rfCtx.fillRect(x, 0, 8, 256);
  }
  const roofCorrugated = track(finalizeTex(rfC, maxAniso, true, 2, 2));

  // 8. Beach Umbrella Striped Fabrics
  const [u1C, u1Ctx] = createCanvas(256, 256);
  const segs = 8;
  for (let i = 0; i < segs; i++) {
    u1Ctx.fillStyle = i % 2 === 0 ? '#ef4444' : '#facc15';
    u1Ctx.fillRect((i * 256) / segs, 0, 256 / segs, 256);
  }
  const marketCanopyRedYellow = track(finalizeTex(u1C, maxAniso, true, 1, 1));

  const [u2C, u2Ctx] = createCanvas(256, 256);
  for (let i = 0; i < segs; i++) {
    u2Ctx.fillStyle = i % 2 === 0 ? '#2563eb' : '#38bdf8';
    u2Ctx.fillRect((i * 256) / segs, 0, 256 / segs, 256);
  }
  const marketCanopyBlue = track(finalizeTex(u2C, maxAniso, true, 1, 1));

  // 9. Black Streetwear Tee Back Graphic (Sleek White Crown Emblem)
  const [teeC, teeCtx] = createCanvas(256, 256);
  teeCtx.fillStyle = '#18181b';
  teeCtx.fillRect(0, 0, 256, 256);
  // Subtle fabric weave
  for (let i = 0; i < 600; i++) {
    teeCtx.fillStyle = 'rgba(255,255,255,0.025)';
    teeCtx.fillRect(0, (i * 3) % 256, 256, 1);
  }
  // Crisp minimalist crown emblem centered on back
  teeCtx.strokeStyle = '#f8fafc';
  teeCtx.lineWidth = 7;
  teeCtx.lineJoin = 'round';
  teeCtx.beginPath();
  teeCtx.moveTo(88, 134);
  teeCtx.lineTo(80, 96);
  teeCtx.lineTo(110, 114);
  teeCtx.lineTo(128, 86);
  teeCtx.lineTo(146, 114);
  teeCtx.lineTo(176, 96);
  teeCtx.lineTo(168, 134);
  teeCtx.closePath();
  teeCtx.stroke();
  teeCtx.fillStyle = '#f8fafc';
  teeCtx.fillRect(88, 138, 80, 6);
  teeCtx.font = '800 28px sans-serif';
  teeCtx.textAlign = 'center';
  teeCtx.fillText('LAGOS', 128, 174);
  teeCtx.fillStyle = '#fbbf24';
  teeCtx.fillText('VIBES', 128, 204);
  const crownTeeBack = track(finalizeTex(teeC, maxAniso, true, 1, 1));

  // 10. Vibrant Ankara Geometric Wax Print
  const [ankC, aCtx] = createCanvas(256, 256);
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
  const ankaraPrint = track(finalizeTex(ankC, maxAniso, true, 1, 1));

  // 11. Palm Frond Alpha-Cutout Texture (Feathery Arching Leaflets)
  const [pfC, pfCtx] = createCanvas(256, 512);
  pfCtx.clearRect(0, 0, 256, 512);
  // Central stem
  pfCtx.fillStyle = '#4d7c0f';
  pfCtx.fillRect(123, 0, 10, 512);
  // Feathery leaflets fanning cleanly along both sides
  for (let y = 16; y < 498; y += 16) {
    const t = y / 512;
    const len = 118 * Math.sin(t * Math.PI * 0.96 + 0.08);
    const shade = y % 32 === 0 ? '#16a34a' : '#22c55e';
    pfCtx.fillStyle = shade;
    // Left leaflet
    pfCtx.beginPath();
    pfCtx.moveTo(126, y);
    pfCtx.quadraticCurveTo(126 - len * 0.55, y - 14, 126 - len, y + 12);
    pfCtx.quadraticCurveTo(126 - len * 0.55, y + 4, 126, y + 10);
    pfCtx.fill();
    // Right leaflet
    pfCtx.beginPath();
    pfCtx.moveTo(130, y);
    pfCtx.quadraticCurveTo(130 + len * 0.55, y - 14, 130 + len, y + 12);
    pfCtx.quadraticCurveTo(130 + len * 0.55, y + 4, 130, y + 10);
    pfCtx.fill();
  }
  const palmFrond = track(finalizeTex(pfC, maxAniso, true, 1, 1));
  palmFrond.wrapS = THREE.ClampToEdgeWrapping;
  palmFrond.wrapT = THREE.ClampToEdgeWrapping;

  // 12. Leaf Cluster
  const [lfC, lfCtx] = createCanvas(128, 128);
  lfCtx.clearRect(0, 0, 128, 128);
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2;
    const rad = 18 + (i % 3) * 14;
    lfCtx.fillStyle = i % 3 === 0 ? '#15803d' : i % 3 === 1 ? '#16a34a' : '#22c55e';
    lfCtx.beginPath();
    lfCtx.ellipse(64 + Math.cos(ang) * rad, 64 + Math.sin(ang) * rad, 22, 13, ang, 0, Math.PI * 2);
    lfCtx.fill();
  }
  const leafCluster = track(finalizeTex(lfC, maxAniso, true, 1, 1));

  // 13. Warm Hardwood Floor (Interiors)
  const [wfC, wfCtx] = createCanvas(256, 256);
  const plankCols = ['#7c4a26', '#8d552c', '#6e3f1f', '#9a5f32'];
  for (let y = 0; y < 256; y += 32) {
    wfCtx.fillStyle = plankCols[(y / 32) % plankCols.length];
    wfCtx.fillRect(0, y, 256, 30);
    wfCtx.fillStyle = '#472812';
    wfCtx.fillRect(0, y + 30, 256, 2);
    const seam = ((y * 3) % 192) + 32;
    wfCtx.fillRect(seam, y, 2, 32);
  }
  const woodFloor = track(finalizeTex(wfC, maxAniso, true, 5, 5));

  // 14. Lush Hedge
  const [hgC, hgCtx] = createCanvas(128, 128);
  hgCtx.fillStyle = '#14532d';
  hgCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 400; i++) {
    hgCtx.fillStyle = i % 3 === 0 ? '#166534' : i % 3 === 1 ? '#22c55e' : '#15803d';
    hgCtx.fillRect((i * 41) % 128, (i * 73) % 128, 6, 5);
  }
  const hedgeMap = track(finalizeTex(hgC, maxAniso, true, 6, 1));

  // 15. Radial Contact Shadow
  const [shC, shCtx] = createCanvas(128, 128);
  const shGrad = shCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(0,0,0,0.58)');
  shGrad.addColorStop(0.55, 'rgba(0,0,0,0.24)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = track(finalizeTex(shC, maxAniso, true, 1, 1));

  // 16. Rippling Lagoon Water
  const [wtC, wtCtx] = createCanvas(256, 256);
  wtCtx.fillStyle = '#0369a1';
  wtCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    wtCtx.strokeStyle = i % 2 === 0 ? 'rgba(186,230,253,0.28)' : 'rgba(12,74,110,0.35)';
    wtCtx.lineWidth = 2;
    wtCtx.beginPath();
    const x = (i * 43) % 256;
    const y = (i * 23) % 256;
    wtCtx.moveTo(x, y);
    wtCtx.quadraticCurveTo(x + 20, y - 5, x + 40, y);
    wtCtx.stroke();
  }
  const waterNormal = track(finalizeTex(wtC, maxAniso, true, 12, 6));

  // 17. Crisp Signage & Billboards
  const makeSign = (bgCol: string, fgCol: string, line1: string, line2?: string, w = 512, h = 160) => {
    const [c, ctx] = createCanvas(w, h);
    ctx.fillStyle = bgCol;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = fgCol;
    ctx.font = `800 ${line2 ? 46 : 54}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(line1, w / 2, line2 ? h * 0.36 : h * 0.5);
    if (line2) {
      ctx.font = '700 34px sans-serif';
      ctx.fillText(line2, w / 2, h * 0.72);
    }
    const t = track(finalizeTex(c, maxAniso, true, 1, 1));
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  };

  // Highway Gantry Sign ("Lekki ↗ · Victoria Island ↗ · Third Mainland Bridge ↗")
  const [gnC, gnCtx] = createCanvas(512, 220);
  gnCtx.fillStyle = '#15803d';
  gnCtx.fillRect(0, 0, 512, 220);
  gnCtx.strokeStyle = '#ffffff';
  gnCtx.lineWidth = 8;
  gnCtx.strokeRect(10, 10, 492, 200);
  gnCtx.fillStyle = '#ffffff';
  gnCtx.font = '700 36px sans-serif';
  gnCtx.textAlign = 'left';
  gnCtx.fillText('Lekki  ↗', 44, 68);
  gnCtx.fillText('Victoria Island  ↗', 44, 122);
  gnCtx.fillText('Third Mainland Bridge  ↗', 44, 176);
  const highwayGantry = track(finalizeTex(gnC, maxAniso, true, 1, 1));
  highwayGantry.wrapS = THREE.ClampToEdgeWrapping;
  highwayGantry.wrapT = THREE.ClampToEdgeWrapping;

  // Vertical Skyline Billboard ("LAGOS DREAMS BIGGER")
  const [bdC, bdCtx] = createCanvas(256, 512);
  const bdg = bdCtx.createLinearGradient(0, 0, 0, 512);
  bdg.addColorStop(0, '#1e3a8a');
  bdg.addColorStop(0.6, '#3b82f6');
  bdg.addColorStop(1, '#0f172a');
  bdCtx.fillStyle = bdg;
  bdCtx.fillRect(0, 0, 256, 512);
  bdCtx.fillStyle = '#ffffff';
  bdCtx.font = '900 42px sans-serif';
  bdCtx.textAlign = 'center';
  bdCtx.fillText('LAGOS', 128, 120);
  bdCtx.font = '800 36px sans-serif';
  bdCtx.fillText('DREAMS', 128, 172);
  bdCtx.fillStyle = '#fbbf24';
  bdCtx.fillText('BIGGER', 128, 224);
  // Skyline silhouette bottom
  bdCtx.fillStyle = '#09090b';
  [20, 52, 92, 130, 172, 210].forEach((bx, idx) => {
    const bh2 = 90 + (idx % 3) * 45;
    bdCtx.fillRect(bx, 512 - bh2, 32, bh2);
  });
  const billboardDreams = track(finalizeTex(bdC, maxAniso, true, 1, 1));
  billboardDreams.wrapS = THREE.ClampToEdgeWrapping;
  billboardDreams.wrapT = THREE.ClampToEdgeWrapping;

  // Vertical Billboard 2 ("DREAM · WORK · ACHIEVE")
  const [baC, baCtx] = createCanvas(256, 512);
  const bag = baCtx.createLinearGradient(0, 0, 0, 512);
  bag.addColorStop(0, '#312e81');
  bag.addColorStop(0.55, '#4f46e5');
  bag.addColorStop(1, '#09090b');
  baCtx.fillStyle = bag;
  baCtx.fillRect(0, 0, 256, 512);
  baCtx.fillStyle = '#fde047';
  baCtx.font = '900 40px sans-serif';
  baCtx.textAlign = 'center';
  baCtx.fillText('DREAM', 128, 130);
  baCtx.fillStyle = '#ffffff';
  baCtx.fillText('WORK', 128, 186);
  baCtx.fillStyle = '#38bdf8';
  baCtx.fillText('ACHIEVE', 128, 242);
  baCtx.fillStyle = '#09090b';
  [18, 56, 94, 132, 170, 208].forEach((bx, idx) => {
    const bh2 = 96 + (idx % 3) * 44;
    baCtx.fillRect(bx, 512 - bh2, 32, bh2);
  });
  const billboardAchieve = track(finalizeTex(baC, maxAniso, true, 1, 1));
  billboardAchieve.wrapS = THREE.ClampToEdgeWrapping;
  billboardAchieve.wrapT = THREE.ClampToEdgeWrapping;

  // Roadside Directional Sign ("Lekki → / Victoria Island → / Ikoyi →")
  const [dsC, dsCtx] = createCanvas(384, 220);
  dsCtx.fillStyle = '#15803d';
  dsCtx.fillRect(0, 0, 384, 220);
  dsCtx.strokeStyle = '#ffffff';
  dsCtx.lineWidth = 7;
  dsCtx.strokeRect(10, 10, 364, 200);
  dsCtx.fillStyle = '#ffffff';
  dsCtx.font = '700 32px sans-serif';
  dsCtx.textAlign = 'left';
  dsCtx.fillText('Lekki  →', 32, 66);
  dsCtx.fillText('Victoria Island  →', 32, 120);
  dsCtx.fillText('Ikoyi  →', 32, 174);
  const directionalSign = track(finalizeTex(dsC, maxAniso, true, 1, 1));
  directionalSign.wrapS = THREE.ClampToEdgeWrapping;
  directionalSign.wrapT = THREE.ClampToEdgeWrapping;

  // Bus Stop Backlit Ad Panel ("KIVORA · Play. Connect. Live.")
  const [bsC, bsCtx] = createCanvas(256, 384);
  const bsg = bsCtx.createLinearGradient(0, 0, 0, 384);
  bsg.addColorStop(0, '#1e1b4b');
  bsg.addColorStop(1, '#09090b');
  bsCtx.fillStyle = bsg;
  bsCtx.fillRect(0, 0, 256, 384);
  bsCtx.strokeStyle = '#f8fafc';
  bsCtx.lineWidth = 6;
  bsCtx.strokeRect(10, 10, 236, 364);
  bsCtx.strokeStyle = '#e2e8f0';
  bsCtx.lineWidth = 6;
  bsCtx.beginPath();
  bsCtx.moveTo(96, 165);
  bsCtx.lineTo(90, 130);
  bsCtx.lineTo(116, 148);
  bsCtx.lineTo(128, 122);
  bsCtx.lineTo(140, 148);
  bsCtx.lineTo(166, 130);
  bsCtx.lineTo(160, 165);
  bsCtx.closePath();
  bsCtx.stroke();
  bsCtx.fillStyle = '#ffffff';
  bsCtx.font = '800 40px sans-serif';
  bsCtx.textAlign = 'center';
  bsCtx.fillText('KIVORA', 128, 224);
  bsCtx.font = '600 18px sans-serif';
  bsCtx.fillStyle = '#c4b5fd';
  bsCtx.fillText('Play. Connect. Live.', 128, 258);
  const busStopAd = track(finalizeTex(bsC, maxAniso, true, 1, 1));
  busStopAd.wrapS = THREE.ClampToEdgeWrapping;
  busStopAd.wrapT = THREE.ClampToEdgeWrapping;

  return {
    road,
    roadBump,
    paver,
    paverBump,
    kerbStripe,
    windowDay,
    windowEmissive,
    glassTower,
    glassTowerEmissive,
    plasterWall,
    roofCorrugated,
    marketCanopyRedYellow,
    marketCanopyBlue,
    crownTeeBack,
    ankaraPrint,
    palmFrond,
    leafCluster,
    woodFloor,
    hedgeMap,
    contactShadow,
    waterNormal,
    signs: {
      supermarket: makeSign('#dc2626', '#ffffff', 'LAGOS SUPERMARKET', 'FRESH · GROCERIES · OPEN'),
      lagosMall: makeSign('#111827', '#ffffff', '♛  LAGOS MALL', 'FASHION · TECH · CINEMA', 512, 160),
      billboardDreams,
      billboardAchieve,
      billboardLives: makeSign('#1e293b', '#f8fafc', 'LAGOS', 'LIVES HERE', 512, 256),
      highwayGantry,
      directionalSign,
      busStopAd,
      licensePlate: makeSign('#f8fafc', '#111827', 'LAGOS', undefined, 256, 96),
      tvKivora: makeSign('#09090b', '#f43f5e', 'KIVORA', 'Play · Chat · Live', 512, 288),
      officeWall: makeSign('#18181b', '#f8fafc', 'WORK · CREATE · GROW', 'LAGOS TECH HUB', 512, 288),
      barSign: makeSign('#991b1b', '#fde047', 'SUYA & CHOPS BAR', 'EKO SOCIAL LOUNGE'),
      shopGeneric: makeSign('#0284c7', '#ffffff', 'EKO EXPRESS', 'STYLE · TECH · MORE'),
    },
    dispose: () => all.forEach((t) => t.dispose()),
  };
}

export interface AvatarPreviewTexturePack {
  crownTeeBack: THREE.CanvasTexture;
  ankaraPrint: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createAvatarPreviewTexturePack(maxAniso: number): AvatarPreviewTexturePack {
  const all: THREE.Texture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  const [teeC, teeCtx] = createCanvas(256, 256);
  teeCtx.fillStyle = '#18181b';
  teeCtx.fillRect(0, 0, 256, 256);
  teeCtx.strokeStyle = '#f8fafc';
  teeCtx.lineWidth = 7;
  teeCtx.lineJoin = 'round';
  teeCtx.beginPath();
  teeCtx.moveTo(88, 134);
  teeCtx.lineTo(80, 96);
  teeCtx.lineTo(110, 114);
  teeCtx.lineTo(128, 86);
  teeCtx.lineTo(146, 114);
  teeCtx.lineTo(176, 96);
  teeCtx.lineTo(168, 134);
  teeCtx.closePath();
  teeCtx.stroke();
  teeCtx.fillStyle = '#f8fafc';
  teeCtx.fillRect(88, 138, 80, 6);
  teeCtx.font = '800 28px sans-serif';
  teeCtx.textAlign = 'center';
  teeCtx.fillText('LAGOS', 128, 174);
  teeCtx.fillStyle = '#fbbf24';
  teeCtx.fillText('VIBES', 128, 204);
  const crownTeeBack = track(finalizeTex(teeC, maxAniso, true, 1, 1));

  const [ankC, aCtx] = createCanvas(256, 256);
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
    }
  }
  const ankaraPrint = track(finalizeTex(ankC, maxAniso, true, 1, 1));

  const [shC, shCtx] = createCanvas(128, 128);
  const shGrad = shCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(0,0,0,0.58)');
  shGrad.addColorStop(0.55, 'rgba(0,0,0,0.24)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = track(finalizeTex(shC, maxAniso, true, 1, 1));

  return {
    crownTeeBack,
    ankaraPrint,
    contactShadow,
    dispose: () => all.forEach((t) => t.dispose()),
  };
}
