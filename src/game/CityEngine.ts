import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  CITY_CONFIGS,
  CITY_NPCS,
  CITY_PORTALS,
  INTERIOR_BOUNDS,
  INTERIOR_STATIONS,
  getCityColliders,
  getCityLocalTime,
  stepPlayerMovement,
  type AvatarConfig,
  type CityId,
  type EmoteType,
  type InteriorId,
} from '../shared/world.ts';
import { createProceduralTexturePack, type SharedTexturePack } from './ProceduralTextures.ts';
import { createRiggedAvatar, type RiggedAvatarInstance } from './AvatarRig.ts';
import { buildCityScene, type CitySceneHandles } from './CityBuilder.ts';
import { buildInteriors, type InteriorSceneHandles } from './InteriorBuilder.ts';
import { createSkyDome, type SkyDomeHandle } from './SkyDome.ts';
import { detectWebGLSupport } from './webglProbe.ts';

export interface RemotePlayerState {
  playerId: string;
  username: string;
  x: number;
  z: number;
  yaw: number;
  interior: InteriorId;
  speed: number;
  emote: EmoteType;
  avatar: AvatarConfig;
}

export interface EngineMetrics {
  fps: number;
  drawCalls: number;
  triangles: number;
  localHour: number;
  localTimeFormatted: string;
  autoLiteTriggered: boolean;
}

export interface PromptNearby {
  kind: 'portal' | 'station' | 'npc';
  id: string;
  label: string;
  subLabel?: string;
}

export interface MinimapSnapshot {
  x: number;
  z: number;
  yaw: number;
  camYaw: number;
  interior: InteriorId;
  city: CityId;
  remotes: Array<{ x: number; z: number }>;
}

// Pre-allocated math helpers (zero GC inside animation loop)
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _skyDay = new THREE.Color();
const _skyDusk = new THREE.Color('#f97316');
const _skyNight = new THREE.Color('#090d1a');
const _skyOut = new THREE.Color();

function getSurfaceElevation(x: number, z: number, interior: InteriorId): number {
  if (interior !== 'exterior') return 0;
  // Raised west & east terracotta sidewalks (matches CityBuilder BoxGeometry top = 0.08)
  if (x >= -16.8 && x <= -7.65 && z >= -62 && z <= 66) return 0.08;
  if (x >= 7.65 && x <= 16.6 && z >= -62 && z <= 66) return 0.08;
  return 0;
}

export class CityEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: SharedTexturePack;
  private skyDome: SkyDomeHandle;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private interiorLight: THREE.PointLight;
  private envMapTexture: THREE.Texture;

  private cityHandles: CitySceneHandles | null = null;
  private interiorHandles: InteriorSceneHandles | null = null;
  private localAvatar: RiggedAvatarInstance | null = null;
  private remoteRigs = new Map<
    string,
    { rig: RiggedAvatarInstance; targetX: number; targetZ: number; targetYaw: number; interior: InteriorId; speed: number; emote: EmoteType }
  >();

  private isSoftwareGl: boolean;
  private liteMode = false;
  private disposed = false;
  private contextLost = false;
  private frameId = 0;
  private resizeObserver: ResizeObserver | null = null;
  private clock = new THREE.Clock();

  private city: CityId = 'lagos';
  private interior: InteriorId = 'exterior';
  private localX = -10.8;
  private localZ = 20;
  private localYaw = Math.PI;
  private localSpeed = 0;
  private localEmote: EmoteType = 'none';
  private camYaw = 0;
  private camPitch = 0.14;
  private transitionAlpha = 0;
  private timeOverrideHour: number | null = null;

  // Input state
  private keys = new Set<string>();
  private joystickVec = { x: 0, z: 0 };
  private sprintActive = false;
  private draggingCamera = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // FPS & draw call monitoring
  private fpsFrames = 0;
  private fpsTimer = 0;
  private currentFps = 60;
  private lowFpsStrikes = 0;
  private autoLiteTriggered = false;

  // Network callbacks
  private onMoveIntent?: (intent: { dx: number; dz: number; sprint: boolean; interior: InteriorId; yaw: number }) => void;
  private onNearbyChange?: (nearby: PromptNearby | null) => void;
  private onMetrics?: (metrics: EngineMetrics) => void;
  private onInteriorChange?: (interior: InteriorId) => void;
  private lastIntentSend = 0;
  private lastNearbyKey = '';

  constructor(
    container: HTMLElement,
    options: {
      city: CityId;
      avatar: AvatarConfig;
      initialX: number;
      initialZ: number;
      initialInterior: InteriorId;
      liteMode: boolean;
      onMoveIntent?: (intent: { dx: number; dz: number; sprint: boolean; interior: InteriorId; yaw: number }) => void;
      onNearbyChange?: (nearby: PromptNearby | null) => void;
      onMetrics?: (metrics: EngineMetrics) => void;
      onInteriorChange?: (interior: InteriorId) => void;
    },
  ) {
    this.container = container;
    this.city = options.city;
    this.localX = options.initialX;
    this.localZ = options.initialZ;
    this.interior = options.initialInterior;
    this.liteMode = options.liteMode;
    this.onMoveIntent = options.onMoveIntent;
    this.onNearbyChange = options.onNearbyChange;
    this.onMetrics = options.onMetrics;
    this.onInteriorChange = options.onInteriorChange;

    const support = detectWebGLSupport();
    if (!support.supported) {
      throw new Error(support.reason || 'WebGL2 is unavailable in this browser.');
    }
    this.isSoftwareGl = support.isSoftwareGl;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.liteMode,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.applyRenderScale();
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !this.liteMode;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth || 1280, container.clientHeight || window.innerHeight || 720);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#cfe8ff', 0.0046);

    const aspect = (container.clientWidth || 1280) / (container.clientHeight || 720);
    const fov = aspect < 0.85 ? 64 : 56;
    this.camera = new THREE.PerspectiveCamera(fov, aspect, 0.2, 360);
    this.camera.position.set(this.localX, 2.5, this.localZ + 5.2);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envMapTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMapTexture;
    pmremGenerator.dispose();

    // Custom GLSL Atmospheric Sky Dome
    this.skyDome = createSkyDome();
    this.scene.add(this.skyDome.mesh);

    // Outdoor Daylight + Hemisphere Fill + Warm Interior Light
    this.hemiLight = new THREE.HemisphereLight('#bae6fd', '#8b5a2b', 0.88);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff7ed', 1.65);
    this.sunLight.position.set(45, 70, 35);
    this.sunLight.castShadow = !this.isSoftwareGl && !this.liteMode;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 190;
    const d = 55;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.interiorLight = new THREE.PointLight('#fef3c7', 0, 36, 1.4);
    this.interiorLight.position.set(0, 4.4, 0);
    this.scene.add(this.interiorLight);

    this.textures = createProceduralTexturePack(this.renderer.capabilities.getMaxAnisotropy());
    this.loadCityGeometry(this.city, options.avatar);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.tick();
  }

  private applyRenderScale() {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(this.liteMode ? 0.75 : 1.0);
    } else {
      const base = Math.min(window.devicePixelRatio || 1, 2);
      this.renderer.setPixelRatio(this.liteMode ? Math.max(0.75, base * 0.75) : base);
    }
  }

  setLiteMode(enabled: boolean) {
    if (this.liteMode === enabled) return;
    this.liteMode = enabled;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !enabled;
    this.sunLight.castShadow = !this.isSoftwareGl && !enabled;
    this.applyRenderScale();
  }

  setTimeOverride(hour: number | null) {
    this.timeOverrideHour = hour;
  }

  setJoystick(x: number, z: number) {
    this.joystickVec.x = x;
    this.joystickVec.z = z;
  }

  setSprint(active: boolean) {
    this.sprintActive = active;
  }

  triggerEmote(emote: EmoteType) {
    this.localEmote = emote;
    if (emote === 'sit' || emote === 'none') return;
    const durationMs = emote === 'jump' ? 900 : emote === 'interact' ? 850 : 2800;
    setTimeout(() => {
      if (this.localEmote === emote) this.localEmote = 'none';
    }, durationMs);
  }

  switchCity(newCity: CityId, avatar: AvatarConfig, x: number, z: number, interior: InteriorId) {
    this.city = newCity;
    this.localX = x;
    this.localZ = z;
    this.interior = interior;
    this.clearRemotePlayers();
    this.loadCityGeometry(newCity, avatar);
  }

  private loadCityGeometry(city: CityId, avatar: AvatarConfig) {
    if (this.cityHandles) {
      this.scene.remove(this.cityHandles.group);
      this.cityHandles.dispose();
    }
    if (this.interiorHandles) {
      Object.values(this.interiorHandles.groups).forEach((g) => this.scene.remove(g));
      this.interiorHandles.dispose();
    }
    if (this.localAvatar) {
      this.scene.remove(this.localAvatar.root);
      this.localAvatar.dispose();
    }

    this.cityHandles = buildCityScene(city, this.textures, this.liteMode);
    this.scene.add(this.cityHandles.group);

    this.interiorHandles = buildInteriors(city, this.textures, this.liteMode);
    Object.values(this.interiorHandles.groups).forEach((g) => {
      g.visible = false;
      this.scene.add(g);
    });

    this.localAvatar = createRiggedAvatar(avatar, this.textures.contactShadow, !this.liteMode, this.textures, 'hero');
    const groundY = getSurfaceElevation(this.localX, this.localZ, this.interior);
    this.localAvatar.root.position.set(this.localX, groundY, this.localZ);
    this.localAvatar.root.rotation.y = this.localYaw;
    this.scene.add(this.localAvatar.root);

    this.applyInteriorVisibility();
  }

  private applyInteriorVisibility() {
    if (!this.cityHandles || !this.interiorHandles) return;
    const isExt = this.interior === 'exterior';
    this.cityHandles.group.visible = isExt;
    this.skyDome.mesh.visible = isExt;
    this.interiorHandles.groups.home.visible = this.interior === 'home';
    this.interiorHandles.groups.workplace.visible = this.interior === 'workplace';
    this.interiorHandles.groups.social_hub.visible = this.interior === 'social_hub';
    this.interiorLight.intensity = isExt ? 0 : 3.2;
  }

  enterInterior(target: InteriorId) {
    if (target === this.interior) return;
    const prev = this.interior;
    this.interior = target;
    if (target === 'home') {
      this.localX = 0;
      this.localZ = 5.5;
    } else if (target === 'workplace') {
      this.localX = 0;
      this.localZ = 7.0;
    } else if (target === 'social_hub') {
      this.localX = 0;
      this.localZ = 8.5;
    } else {
      const portal = CITY_PORTALS.find((p) => p.interior === prev);
      this.localX = portal ? portal.exteriorExit.x : -10.8;
      this.localZ = portal ? portal.exteriorExit.z : 20;
    }
    this.transitionAlpha = 1.0;
    this.applyInteriorVisibility();
    this.onInteriorChange?.(target);
    this.onMoveIntent?.({ dx: 0, dz: 0, sprint: false, interior: target, yaw: this.localYaw });
  }

  reconcileLocalPosition(serverX: number, serverZ: number, serverInterior: InteriorId) {
    if (serverInterior !== this.interior) {
      this.interior = serverInterior;
      this.applyInteriorVisibility();
      this.onInteriorChange?.(serverInterior);
    }
    const err = Math.hypot(serverX - this.localX, serverZ - this.localZ);
    if (err > 3.0) {
      this.localX = serverX;
      this.localZ = serverZ;
    } else if (err > 0.25) {
      this.localX = THREE.MathUtils.lerp(this.localX, serverX, 0.25);
      this.localZ = THREE.MathUtils.lerp(this.localZ, serverZ, 0.25);
    }
  }

  syncRemotePlayers(players: RemotePlayerState[]) {
    const activeIds = new Set(players.map((p) => p.playerId));
    for (const [id, entry] of this.remoteRigs.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.rig.root);
        entry.rig.dispose();
        this.remoteRigs.delete(id);
      }
    }

    for (const p of players) {
      let entry = this.remoteRigs.get(p.playerId);
      if (!entry) {
        const rig = createRiggedAvatar(p.avatar, this.textures.contactShadow, !this.liteMode, this.textures, 'npc');
        rig.root.position.set(p.x, getSurfaceElevation(p.x, p.z, p.interior), p.z);
        this.scene.add(rig.root);
        entry = {
          rig,
          targetX: p.x,
          targetZ: p.z,
          targetYaw: p.yaw,
          interior: p.interior,
          speed: p.speed,
          emote: p.emote,
        };
        this.remoteRigs.set(p.playerId, entry);
      } else {
        entry.targetX = p.x;
        entry.targetZ = p.z;
        entry.targetYaw = p.yaw;
        entry.interior = p.interior;
        entry.speed = p.speed;
        entry.emote = p.emote;
      }
      entry.rig.root.visible = p.interior === this.interior;
    }
  }

  private clearRemotePlayers() {
    for (const entry of this.remoteRigs.values()) {
      this.scene.remove(entry.rig.root);
      entry.rig.dispose();
    }
    this.remoteRigs.clear();
  }

  getLocalPosition() {
    return { x: this.localX, z: this.localZ, interior: this.interior };
  }

  getMinimapState(): MinimapSnapshot {
    const remotes: Array<{ x: number; z: number }> = [];
    for (const entry of this.remoteRigs.values()) {
      if (entry.interior === this.interior) {
        remotes.push({ x: entry.rig.root.position.x, z: entry.rig.root.position.z });
      }
    }
    return {
      x: this.localX,
      z: this.localZ,
      yaw: this.localYaw,
      camYaw: this.camYaw,
      interior: this.interior,
      city: this.city,
      remotes,
    };
  }

  private resolveCameraCollision(anchorX: number, anchorZ: number, camX: number, camZ: number): { x: number; z: number } {
    const margin = 0.65;
    if (this.interior !== 'exterior') {
      const bounds = INTERIOR_BOUNDS[this.interior];
      const clampedX = Math.max(-bounds.halfW + margin, Math.min(bounds.halfW - margin, camX));
      const clampedZ = Math.max(-bounds.halfD + margin, Math.min(bounds.halfD - margin, camZ));
      return { x: clampedX, z: clampedZ };
    }

    const colliders = getCityColliders(this.city);
    let safeT = 1.0;
    const dx = camX - anchorX;
    const dz = camZ - anchorZ;

    // Sample ray along anchor -> camera and stop before entering any building AABB
    const steps = 8;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const sx = anchorX + dx * t;
      const sz = anchorZ + dz * t;
      for (const b of colliders) {
        if (sx >= b.minX - margin && sx <= b.maxX + margin && sz >= b.minZ - margin && sz <= b.maxZ + margin) {
          safeT = Math.max(0.28, (i - 1) / steps);
          return { x: anchorX + dx * safeT, z: anchorZ + dz * safeT };
        }
      }
    }
    return { x: camX, z: camZ };
  }

  private findNearbyInteractable(): PromptNearby | null {
    if (this.interior === 'exterior') {
      for (const p of CITY_PORTALS) {
        if (Math.hypot(this.localX - p.exteriorPos.x, this.localZ - p.exteriorPos.z) < 4.5) {
          return { kind: 'portal', id: p.interior, label: p.label, subLabel: 'Press E or tap Interact' };
        }
      }
    } else {
      for (const st of INTERIOR_STATIONS) {
        if (st.interior === this.interior && Math.hypot(this.localX - st.x, this.localZ - st.z) <= st.radius) {
          return { kind: 'station', id: st.kind, label: st.label, subLabel: 'Press E or tap Interact' };
        }
      }
    }

    for (const npc of CITY_NPCS[this.city]) {
      if (npc.interior === this.interior && Math.hypot(this.localX - npc.x, this.localZ - npc.z) < 4.5) {
        return { kind: 'npc', id: npc.id, label: `Talk to ${npc.name}`, subLabel: npc.role };
      }
    }
    return null;
  }

  private updateLightingCycle(nowMs: number, elapsed: number) {
    const local = getCityLocalTime(this.city, nowMs);
    const hourFloat = this.timeOverrideHour !== null ? this.timeOverrideHour : local.hour + local.minute / 60;

    const dayArc = Math.sin(((hourFloat - 6) / 12) * Math.PI);
    const sunElev = THREE.MathUtils.clamp(dayArc, -0.3, 1);
    const nightFactor = THREE.MathUtils.clamp(1 - (sunElev + 0.1) * 1.4, 0, 1);

    const cfg = CITY_CONFIGS[this.city];
    _skyDay.set('#cfe8ff');
    if (hourFloat >= 17 && hourFloat <= 19.5) {
      _skyOut.copy(_skyDay).lerp(_skyDusk, 0.55);
    } else if (hourFloat >= 5 && hourFloat <= 7) {
      _skyOut.copy(_skyDusk).lerp(_skyDay, 0.45);
    } else {
      _skyOut.copy(_skyDay).lerp(_skyNight, nightFactor);
    }

    const isExt = this.interior === 'exterior';
    if (!isExt) {
      _skyOut.set('#1e1b18');
    }

    this.scene.background = _skyOut;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(_skyOut);
      this.scene.fog.density = isExt ? THREE.MathUtils.lerp(0.0044, 0.0068, nightFactor) : 0.016;
    }

    // Sync GLSL procedural sky dome (sun disc, clouds, dusk band, stars)
    this.skyDome.update(elapsed, hourFloat, !isExt);
    this.skyDome.mesh.position.set(this.localX, 0, this.localZ);

    const sunAngle = ((hourFloat - 6) / 12) * Math.PI;
    this.sunLight.position.set(
      this.localX + Math.cos(sunAngle) * 65,
      Math.max(14, Math.sin(sunAngle) * 78),
      this.localZ + 40,
    );
    this.sunLight.target.position.set(this.localX, 0, this.localZ);
    const isGolden = (hourFloat >= 16.2 && hourFloat <= 19.6) || (hourFloat >= 5.2 && hourFloat <= 7.4);
    this.sunLight.color.set(isGolden ? '#fdba74' : cfg.skyTint === '#93c5fd' ? '#f8fafc' : '#fff7ed');
    this.sunLight.intensity = isExt ? (isGolden ? 1.85 : THREE.MathUtils.lerp(1.7, 0.36, nightFactor)) : 0.35;
    this.hemiLight.intensity = isExt ? THREE.MathUtils.lerp(0.92, 0.36, nightFactor) : 0.65;

    return { nightFactor, hour: Math.floor(hourFloat), formatted: local.formatted };
  }

  private tick = () => {
    if (this.disposed || this.contextLost) return;

    const dt = Math.min(0.08, this.clock.getDelta() || 0.016);
    const elapsed = this.clock.elapsedTime;
    const now = Date.now();

    // 1. Gather player movement input relative to camera yaw
    let rawX = this.joystickVec.x;
    let rawZ = this.joystickVec.z;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) rawZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) rawZ += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) rawX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) rawX += 1;
    const sprint = this.sprintActive || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    const cosY = Math.cos(this.camYaw);
    const sinY = Math.sin(this.camYaw);
    const dx = rawX * cosY + rawZ * sinY;
    const dz = -rawX * sinY + rawZ * cosY;

    const moved = stepPlayerMovement({
      x: this.localX,
      z: this.localZ,
      dx,
      dz,
      dt,
      sprint,
      interior: this.interior,
      city: this.city,
    });
    this.localX = moved.x;
    this.localZ = moved.z;
    this.localSpeed = moved.speed;

    if (moved.moved) {
      this.localYaw = Math.atan2(dx, dz);
      this.localEmote = 'none';
    }

    const groundY = getSurfaceElevation(this.localX, this.localZ, this.interior);
    if (this.localAvatar) {
      this.localAvatar.root.position.set(this.localX, groundY, this.localZ);
      // Shortest-angle lerp for yaw
      let diff = this.localYaw - this.localAvatar.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const yawStep = diff * Math.min(1, dt * 12);
      this.localAvatar.root.rotation.y += yawStep;
      const turnRate = dt > 0.001 ? yawStep / dt : 0;
      this.localAvatar.setState(this.localSpeed, this.localEmote, turnRate);
      this.localAvatar.update(dt);
    }

    // 2. Send 10Hz movement intent to server
    if (now - this.lastIntentSend >= 100) {
      this.lastIntentSend = now;
      this.onMoveIntent?.({
        dx: Math.abs(dx) > 0.01 ? dx : 0,
        dz: Math.abs(dz) > 0.01 ? dz : 0,
        sprint,
        interior: this.interior,
        yaw: this.localYaw,
      });
    }

    // 3. Interpolate remote AOI players
    const interpRate = this.liteMode ? 6 : 12;
    for (const entry of this.remoteRigs.values()) {
      entry.rig.root.position.x = THREE.MathUtils.damp(entry.rig.root.position.x, entry.targetX, interpRate, dt);
      entry.rig.root.position.z = THREE.MathUtils.damp(entry.rig.root.position.z, entry.targetZ, interpRate, dt);
      entry.rig.root.position.y = getSurfaceElevation(entry.rig.root.position.x, entry.rig.root.position.z, entry.interior);
      entry.rig.root.rotation.y = THREE.MathUtils.damp(entry.rig.root.rotation.y, entry.targetYaw, interpRate, dt);
      entry.rig.setState(entry.speed, entry.emote);
      entry.rig.update(dt);
    }

    // 4. Lighting, sky dome, city props & interiors
    const cycle = this.updateLightingCycle(now, elapsed);
    this.cityHandles?.update(dt, elapsed, cycle.nightFactor);
    this.interiorHandles?.update(dt, elapsed, this.interior);

    // 5. Heroic Third-Person Camera with Building/Wall Collision Avoidance
    const dist = this.interior === 'exterior' ? 4.95 : 5.4;
    const baseHeight = this.interior === 'exterior' ? 2.25 : 2.75;
    const rawCamX = this.localX + Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist;
    const rawCamZ = this.localZ + Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist;
    const safeCam = this.resolveCameraCollision(this.localX, this.localZ, rawCamX, rawCamZ);
    const camY = Math.max(groundY + 1.15, groundY + baseHeight + Math.sin(this.camPitch) * dist * 0.65 + this.transitionAlpha * 4.5);

    _camDesired.set(safeCam.x, camY, safeCam.z);
    this.transitionAlpha = THREE.MathUtils.damp(this.transitionAlpha, 0, 5.5, dt);
    this.camera.position.lerp(_camDesired, 1 - Math.exp(-10 * dt));

    // Look slightly ahead of hero so boulevard skyline & bridge frame naturally
    const lookAhead = this.interior === 'exterior' ? 2.2 : 1.0;
    _camTarget.set(
      this.localX - Math.sin(this.camYaw) * lookAhead,
      groundY + 1.48,
      this.localZ - Math.cos(this.camYaw) * lookAhead,
    );
    this.camera.lookAt(_camTarget);

    // 6. Nearby prompt check
    const nearby = this.findNearbyInteractable();
    const nearbyKey = nearby ? `${nearby.kind}:${nearby.id}` : '';
    if (nearbyKey !== this.lastNearbyKey) {
      this.lastNearbyKey = nearbyKey;
      this.onNearbyChange?.(nearby);
    }

    // 7. Render & FPS / Draw-Call Telemetry
    this.renderer.render(this.scene, this.camera);

    this.fpsFrames++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsTimer);
      this.fpsFrames = 0;
      this.fpsTimer = 0;

      if (!this.isSoftwareGl && !this.liteMode && this.currentFps < 25) {
        this.lowFpsStrikes++;
        if (this.lowFpsStrikes >= 3) {
          this.autoLiteTriggered = true;
          this.setLiteMode(true);
        }
      } else {
        this.lowFpsStrikes = 0;
      }

      this.onMetrics?.({
        fps: this.currentFps,
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        localHour: cycle.hour,
        localTimeFormatted: cycle.formatted,
        autoLiteTriggered: this.autoLiteTriggered,
      });
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || gl.isContextLost() || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 120);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.frameId = window.setTimeout(cb, 120);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed || gl.isContextLost()) return;
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    this.draggingCamera = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.draggingCamera) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.camYaw -= dx * 0.006;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.004, -0.1, 0.55);
  };

  private onPointerUp = () => {
    this.draggingCamera = false;
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  };

  private onContextRestored = () => {
    this.contextLost = false;
    if (!this.disposed) {
      this.tick();
    }
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    const aspect = w / h;
    this.camera.fov = aspect < 0.85 ? 64 : 56;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored, false);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onResize());
      this.resizeObserver.observe(this.container);
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost, false);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored, false);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    this.clearRemotePlayers();
    this.localAvatar?.dispose();
    this.cityHandles?.dispose();
    this.interiorHandles?.dispose();
    this.skyDome.dispose();
    this.textures.dispose();
    this.envMapTexture.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
