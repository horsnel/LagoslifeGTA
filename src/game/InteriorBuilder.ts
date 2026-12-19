import * as THREE from 'three';
import { CITY_NPCS, INTERIOR_STATIONS, type CityId, type InteriorId } from '../shared/world.ts';
import type { SharedTexturePack } from './ProceduralTextures.ts';
import { createRiggedAvatar, type RiggedAvatarInstance } from './AvatarRig.ts';

export interface InteriorSceneHandles {
  groups: Record<Exclude<InteriorId, 'exterior'>, THREE.Group>;
  npcRigs: Map<string, { rig: RiggedAvatarInstance; def: (typeof CITY_NPCS)['lagos'][number] }>;
  update: (dt: number, elapsed: number, activeInterior: InteriorId) => void;
  dispose: () => void;
}

function buildPottedPlant(x: number, z: number, textures: SharedTexturePack): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.24, 0.62, 10),
    new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.65 }),
  );
  pot.position.y = 0.31;
  g.add(pot);

  const leafMat = new THREE.MeshStandardMaterial({
    map: textures.leafCluster,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    color: '#22c55e',
    roughness: 0.72,
  });
  for (let i = 0; i < 4; i++) {
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.15), leafMat);
    card.position.y = 1.05;
    card.rotation.y = (i / 4) * Math.PI;
    card.rotation.x = -0.18;
    g.add(card);
  }
  return g;
}

export function buildInteriors(city: CityId, textures: SharedTexturePack, isLite: boolean): InteriorSceneHandles {
  const npcRigs = new Map<string, { rig: RiggedAvatarInstance; def: (typeof CITY_NPCS)['lagos'][number] }>();
  const stationRings: THREE.Mesh[] = [];

  const createRoomShell = (halfW: number, halfD: number, wallColor: string): THREE.Group => {
    const room = new THREE.Group();
    const floorMat = new THREE.MeshStandardMaterial({
      map: textures.woodFloor,
      roughness: 0.62,
      metalness: 0.08,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 2, halfD * 2), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = !isLite;
    room.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.84, side: THREE.DoubleSide });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 5.2, 0.4), wallMat);
    backWall.position.set(0, 2.6, -halfD);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5.2, halfD * 2), wallMat);
    leftWall.position.set(-halfW, 2.6, 0);
    const rightWall = leftWall.clone();
    rightWall.position.x = halfW;
    room.add(backWall, leftWall, rightWall);

    // Warm LED cove ceiling trim
    const coveMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#fde68a', emissiveIntensity: 1.4 });
    const backCove = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.9, 0.12, 0.18), coveMat);
    backCove.position.set(0, 4.95, -halfD + 0.35);
    room.add(backCove);
    return room;
  };

  // 1. HOME APARTMENT — Modern warm living room with KIVORA TV wall, sectional sofa, bed & kitchen island
  const home = createRoomShell(8, 8, '#3f3b37');

  // Wood slatted TV feature wall + "KIVORA Play · Chat · Live" TV
  const slatMat = new THREE.MeshStandardMaterial({ color: '#784826', roughness: 0.72 });
  for (let i = -4; i <= 4; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.8, 0.12), slatMat);
    slat.position.set(i * 0.45, 2.3, -7.7);
    home.add(slat);
  }
  const tvFrame = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 2.15, 0.16),
    new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.25, metalness: 0.6 }),
  );
  tvFrame.position.set(0, 2.55, -7.58);
  const tvScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(3.55, 1.95),
    new THREE.MeshStandardMaterial({ map: textures.signs.tvKivora, emissive: '#f43f5e', emissiveIntensity: 0.25, roughness: 0.2 }),
  );
  tvScreen.position.set(0, 2.55, -7.49);
  home.add(tvFrame, tvScreen);

  // Woven rug + plush sectional sofa + oak coffee table
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(6.8, 4.8),
    new THREE.MeshStandardMaterial({ color: '#71717a', roughness: 0.96 }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.02, 0.8);
  home.add(rug);

  const sofaMat = new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.88 });
  const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.65, 1.35), sofaMat);
  sofaBase.position.set(0, 0.325, 2.0);
  const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.85, 0.35), sofaMat);
  sofaBack.position.set(0, 0.88, 2.52);
  const coffeeTbl = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.48, 1.15),
    new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.68 }),
  );
  coffeeTbl.position.set(0, 0.24, 0.0);
  home.add(sofaBase, sofaBack, coffeeTbl);

  // Cozy Bed (left)
  const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.56, 3.0), new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.8 }));
  bedFrame.position.set(-5, 0.28, -4.8);
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.35, 0.2), new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 }));
  headboard.position.set(-5, 0.85, -6.25);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.38, 2.75), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.9 }));
  mattress.position.set(-5, 0.72, -4.8);
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(2.98, 0.22, 1.6), new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.88 }));
  blanket.position.set(-5, 0.94, -4.1);
  const pillowL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, 0.65), new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.85 }));
  pillowL.position.set(-5.7, 0.96, -5.75);
  const pillowR = pillowL.clone();
  pillowR.position.x = -4.3;
  home.add(bedFrame, headboard, mattress, blanket, pillowL, pillowR);

  // Kitchenette & island counter (right)
  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.08, 1.7), new THREE.MeshStandardMaterial({ color: '#f4f4f5', roughness: 0.38 }));
  counter.position.set(4.9, 0.54, -5.7);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.38, 12), new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.2 }));
  pot.position.set(4.9, 1.28, -5.7);
  home.add(counter, pot);
  home.add(buildPottedPlant(-6.6, 2.4, textures));
  home.add(buildPottedPlant(6.6, -2.2, textures));

  // 2. WORKPLACE OFFICE TOWER — Glass skyline backdrop, "WORK · CREATE · GROW", oak desks & dual monitors
  const workplace = createRoomShell(10, 10, '#1e293b');
  const glassBack = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 4.4),
    new THREE.MeshStandardMaterial({ map: textures.glassTower, emissiveMap: textures.glassTowerEmissive, emissive: '#38bdf8', emissiveIntensity: 0.38, roughness: 0.2, metalness: 0.7 }),
  );
  glassBack.position.set(0, 2.5, -9.76);
  workplace.add(glassBack);

  const officeSign = new THREE.Mesh(
    new THREE.PlaneGeometry(6.8, 3.6),
    new THREE.MeshStandardMaterial({ map: textures.signs.officeWall, roughness: 0.32, emissive: '#18181b', emissiveIntensity: 0.2 }),
  );
  officeSign.position.set(-9.76, 2.8, -1.5);
  officeSign.rotation.y = Math.PI / 2;
  workplace.add(officeSign);

  const buildWorkstation = (dx: number, dz: number) => {
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 1.65), new THREE.MeshStandardMaterial({ color: '#b47c48', roughness: 0.58 }));
    deskTop.position.set(dx, 0.92, dz);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.9, 1.45), new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.6 }));
    legL.position.set(dx - 1.7, 0.45, dz);
    const legR = legL.clone();
    legR.position.x = dx + 1.7;
    workplace.add(deskTop, legL, legR);

    for (const mx of [-0.75, 0.75]) {
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.64, 0.08),
        new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#38bdf8', emissiveIntensity: 0.68, roughness: 0.2 }),
      );
      screen.position.set(dx + mx, 1.44, dz - 0.15);
      workplace.add(screen);
    }
  };
  buildWorkstation(-4.5, -1.5);
  buildWorkstation(4.5, -1.5);
  buildWorkstation(0, -6.3);
  workplace.add(buildPottedPlant(-8.2, -7.8, textures));
  workplace.add(buildPottedPlant(8.2, -7.8, textures));

  // 3. SOCIAL HUB — Warm pendant lounge, wooden Ayo Mancala table, Quiz podium, Rhythm stage & Suya bar
  const socialHub = createRoomShell(12, 12, '#312e81');

  // Warm pendant lamps across ceiling
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#fbbf24', emissiveIntensity: 2.2 });
  for (const [lx, lz] of [[-6, -1.5], [0, -5], [6, -1.5], [-6, 5]]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 6), new THREE.MeshStandardMaterial({ color: '#18181b' }));
    cord.position.set(lx, 4.3, lz);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.35, 10), new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.5 }));
    shade.position.set(lx, 3.4, lz);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), bulbMat);
    bulb.position.set(lx, 3.25, lz);
    socialHub.add(cord, shade, bulb);
  }

  // Carved Wooden Ayo (Mancala) Table & Stools
  const ayoBase = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.86, 1.8), new THREE.MeshStandardMaterial({ color: '#5c3114', roughness: 0.72 }));
  ayoBase.position.set(-6.5, 0.43, -1.5);
  const ayoBoard = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.14, 0.72),
    new THREE.MeshStandardMaterial({ color: '#d97706', emissive: '#92400e', emissiveIntensity: 0.35, roughness: 0.55 }),
  );
  ayoBoard.position.set(-6.5, 0.94, -1.5);
  socialHub.add(ayoBase, ayoBoard);

  // Culture Quiz Podium
  const podium = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.15, 1.4), new THREE.MeshStandardMaterial({ color: '#4338ca', roughness: 0.55 }));
  podium.position.set(0, 0.58, -7);
  socialHub.add(podium);

  // Rhythm Tap Neon Stage & Speakers
  const stage = new THREE.Mesh(
    new THREE.BoxGeometry(4.8, 0.35, 4.8),
    new THREE.MeshStandardMaterial({ color: '#ec4899', emissive: '#db2777', emissiveIntensity: 0.45, roughness: 0.3 }),
  );
  stage.position.set(6.5, 0.18, -1.5);
  socialHub.add(stage);

  // Suya & Small Chops Bar with crisp sign
  const bar = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.25, 1.8), new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.7 }));
  bar.position.set(-7.2, 0.62, 5.7);
  const barSign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.0, 1.25),
    new THREE.MeshStandardMaterial({ map: textures.signs.barSign, emissive: '#991b1b', emissiveIntensity: 0.32 }),
  );
  barSign.position.set(-7.2, 2.75, 5.7);
  barSign.rotation.y = Math.PI / 2;
  socialHub.add(bar, barSign);

  const groups: Record<Exclude<InteriorId, 'exterior'>, THREE.Group> = {
    home,
    workplace,
    social_hub: socialHub,
  };

  // Floor ring markers for interactive stations
  for (const st of INTERIOR_STATIONS) {
    const color = st.kind === 'exit' ? '#38bdf8' : st.kind === 'clock_in' ? '#10b981' : '#f59e0b';
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.25, 22),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.75, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(st.x, 0.06, st.z);
    groups[st.interior].add(ring);
    stationRings.push(ring);
  }

  // Interior NPCs (with Ankara/Varsity/Polo outfits)
  for (const npc of CITY_NPCS[city]) {
    if (npc.interior === 'exterior') continue;
    const rig = createRiggedAvatar(
      {
        skinTone: npc.skinTone,
        hairStyle: 'fade',
        hairColor: '#18181b',
        shirtColor: npc.shirtColor,
        pantsColor: '#18181b',
        shoeColor: '#f8fafc',
        outfit: npc.role.toLowerCase().includes('chef') ? 'ankara' : 'polo',
      },
      textures.contactShadow,
      !isLite,
      textures,
      'npc',
    );
    rig.root.position.set(npc.x, 0, npc.z);
    rig.root.rotation.y = npc.yaw;
    groups[npc.interior].add(rig.root);
    npcRigs.set(npc.id, { rig, def: npc });
  }

  const update = (dt: number, elapsed: number, activeInterior: InteriorId) => {
    if (activeInterior === 'exterior') return;
    stationRings.forEach((r, idx) => {
      const s = 1 + Math.sin(elapsed * 3 + idx) * 0.06;
      r.scale.set(s, s, 1);
    });
    for (const entry of npcRigs.values()) {
      if (entry.def.interior === activeInterior) {
        entry.rig.update(dt);
      }
    }
  };

  return {
    groups,
    npcRigs,
    update,
    dispose: () => {
      for (const entry of npcRigs.values()) entry.rig.dispose();
      Object.values(groups).forEach((grp) => {
        grp.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            (obj as THREE.Mesh).geometry.dispose();
          }
        });
      });
    },
  };
}
