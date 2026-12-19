import * as THREE from 'three';
import type { AccessoryId, AvatarConfig, EmoteType } from '../shared/world.ts';
import type { SharedTexturePack } from './ProceduralTextures.ts';
import { acquireAvatarTextures } from './AvatarTextures.ts';
import {
  buildCoiledHairTopGeo,
  buildDrapedHoodGeo,
  buildFootwear,
  buildFreeformTwistsGeo,
  buildSculptedHand,
  buildSculptedHeadGeo,
  createLoftGeometry,
  createOpenJacketLoft,
} from './AvatarGeometry.ts';

export type AvatarAnimName =
  | 'idle'
  | 'walk'
  | 'run'
  | 'turn'
  | 'jump'
  | 'sit'
  | 'greet'
  | 'wave'
  | 'dance'
  | 'cheer'
  | 'interact';

let sharedClips: Record<AvatarAnimName, THREE.AnimationClip> | null = null;
let sharedCoiledHairHero: THREE.BufferGeometry | null = null;
let sharedCoiledHairNpc: THREE.BufferGeometry | null = null;
let sharedTwistsHero: THREE.BufferGeometry | null = null;
let sharedTwistsNpc: THREE.BufferGeometry | null = null;

function quatValues(eulerList: Array<[number, number, number]>): number[] {
  const out: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const [rx, ry, rz] of eulerList) {
    e.set(rx, ry, rz, 'XYZ');
    q.setFromEuler(e);
    out.push(q.x, q.y, q.z, q.w);
  }
  return out;
}

function getSharedAvatarClips(): Record<AvatarAnimName, THREE.AnimationClip> {
  if (sharedClips) return sharedClips;

  // Natural grounded breathing, weight shift & micro head glance
  const idle = new THREE.AnimationClip('idle', 3.0, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 1.5, 3.0], [0, 0.96, 0, 0, 0.952, 0, 0, 0.96, 0]),
    new THREE.QuaternionKeyframeTrack('Hips.quaternion', [0, 1.5, 3.0], quatValues([[0, 0.02, 0.01], [0, -0.02, -0.012], [0, 0.02, 0.01]])),
    new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, 1.5, 3.0], quatValues([[0.018, -0.01, 0], [-0.012, 0.015, 0], [0.018, -0.01, 0]])),
    new THREE.QuaternionKeyframeTrack('Chest.quaternion', [0, 1.5, 3.0], quatValues([[0.015, 0, 0], [-0.02, 0, 0], [0.015, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('Neck.quaternion', [0, 1.5, 3.0], quatValues([[0, -0.02, 0], [0, 0.03, 0], [0, -0.02, 0]])),
    new THREE.QuaternionKeyframeTrack('Head.quaternion', [0, 1.5, 3.0], quatValues([[0.01, -0.03, 0], [0.025, 0.04, 0], [0.01, -0.03, 0]])),
    new THREE.QuaternionKeyframeTrack('LeftArm.quaternion', [0, 1.5, 3.0], quatValues([[0.04, 0.04, 0.14], [0.01, 0.04, 0.16], [0.04, 0.04, 0.14]])),
    new THREE.QuaternionKeyframeTrack('RightArm.quaternion', [0, 1.5, 3.0], quatValues([[0.02, -0.04, -0.14], [0.05, -0.04, -0.16], [0.02, -0.04, -0.14]])),
    new THREE.QuaternionKeyframeTrack('LeftForearm.quaternion', [0, 3.0], quatValues([[-0.22, 0, -0.04], [-0.22, 0, -0.04]])),
    new THREE.QuaternionKeyframeTrack('RightForearm.quaternion', [0, 3.0], quatValues([[-0.20, 0, 0.04], [-0.20, 0, 0.04]])),
    new THREE.QuaternionKeyframeTrack('LeftThigh.quaternion', [0, 3.0], quatValues([[-0.03, 0, 0.02], [-0.03, 0, 0.02]])),
    new THREE.QuaternionKeyframeTrack('RightThigh.quaternion', [0, 3.0], quatValues([[0.01, 0, -0.02], [0.01, 0, -0.02]])),
    new THREE.QuaternionKeyframeTrack('LeftShin.quaternion', [0, 3.0], quatValues([[0.04, 0, 0], [0.04, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('RightShin.quaternion', [0, 3.0], quatValues([[0.02, 0, 0], [0.02, 0, 0]])),
  ]);

  // Grounded stride walk (feet heel-to-toe roll, counter-swing shoulders & pelvis)
  const walk = new THREE.AnimationClip('walk', 0.92, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 0.23, 0.46, 0.69, 0.92], [0, 0.935, 0, 0, 0.972, 0, 0, 0.935, 0, 0, 0.972, 0, 0, 0.935, 0]),
    new THREE.QuaternionKeyframeTrack('Hips.quaternion', [0, 0.46, 0.92], quatValues([[0, 0.085, 0.025], [0, -0.085, -0.025], [0, 0.085, 0.025]])),
    new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, 0.46, 0.92], quatValues([[0.035, -0.075, -0.015], [0.035, 0.075, 0.015], [0.035, -0.075, -0.015]])),
    new THREE.QuaternionKeyframeTrack('Chest.quaternion', [0, 0.46, 0.92], quatValues([[0.015, -0.055, 0], [0.015, 0.055, 0], [0.015, -0.055, 0]])),
    new THREE.QuaternionKeyframeTrack('LeftThigh.quaternion', [0, 0.23, 0.46, 0.69, 0.92], quatValues([[-0.46, 0, 0.01], [-0.06, 0, 0], [0.40, 0, 0.01], [0.08, 0, 0], [-0.46, 0, 0.01]])),
    new THREE.QuaternionKeyframeTrack('RightThigh.quaternion', [0, 0.23, 0.46, 0.69, 0.92], quatValues([[0.40, 0, -0.01], [0.08, 0, 0], [-0.46, 0, -0.01], [-0.06, 0, 0], [0.40, 0, -0.01]])),
    new THREE.QuaternionKeyframeTrack('LeftShin.quaternion', [0, 0.23, 0.46, 0.69, 0.92], quatValues([[0.06, 0, 0], [0.16, 0, 0], [0.14, 0, 0], [0.56, 0, 0], [0.06, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('RightShin.quaternion', [0, 0.23, 0.46, 0.69, 0.92], quatValues([[0.14, 0, 0], [0.56, 0, 0], [0.06, 0, 0], [0.16, 0, 0], [0.14, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('LeftFoot.quaternion', [0, 0.23, 0.46, 0.69, 0.92], quatValues([[-0.18, 0, 0], [0.0, 0, 0], [0.24, 0, 0], [0.08, 0, 0], [-0.18, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('RightFoot.quaternion', [0, 0.23, 0.46, 0.69, 0.92], quatValues([[0.24, 0, 0], [0.08, 0, 0], [-0.18, 0, 0], [0.0, 0, 0], [0.24, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('LeftArm.quaternion', [0, 0.23, 0.46, 0.69, 0.92], quatValues([[0.36, 0, 0.12], [0.02, 0, 0.11], [-0.38, 0, 0.12], [0.02, 0, 0.11], [0.36, 0, 0.12]])),
    new THREE.QuaternionKeyframeTrack('RightArm.quaternion', [0, 0.23, 0.46, 0.69, 0.92], quatValues([[-0.38, 0, -0.12], [0.02, 0, -0.11], [0.36, 0, -0.12], [0.02, 0, -0.11], [-0.38, 0, -0.12]])),
    new THREE.QuaternionKeyframeTrack('LeftForearm.quaternion', [0, 0.46, 0.92], quatValues([[-0.22, 0, 0], [-0.54, 0, 0], [-0.22, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('RightForearm.quaternion', [0, 0.46, 0.92], quatValues([[-0.54, 0, 0], [-0.22, 0, 0], [-0.54, 0, 0]])),
  ]);

  // Athletic sprint cycle with forward torso drive, high knee lift & pumping elbows
  const run = new THREE.AnimationClip('run', 0.58, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 0.145, 0.29, 0.435, 0.58], [0, 0.90, 0, 0, 1.02, 0, 0, 0.90, 0, 0, 1.02, 0, 0, 0.90, 0]),
    new THREE.QuaternionKeyframeTrack('Hips.quaternion', [0, 0.29, 0.58], quatValues([[0.06, 0.14, 0.03], [0.06, -0.14, -0.03], [0.06, 0.14, 0.03]])),
    new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, 0.29, 0.58], quatValues([[0.18, -0.14, 0], [0.18, 0.14, 0], [0.18, -0.14, 0]])),
    new THREE.QuaternionKeyframeTrack('LeftThigh.quaternion', [0, 0.145, 0.29, 0.435, 0.58], quatValues([[-0.82, 0, 0], [-0.12, 0, 0], [0.74, 0, 0], [-0.18, 0, 0], [-0.82, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('RightThigh.quaternion', [0, 0.145, 0.29, 0.435, 0.58], quatValues([[0.74, 0, 0], [-0.18, 0, 0], [-0.82, 0, 0], [-0.12, 0, 0], [0.74, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('LeftShin.quaternion', [0, 0.145, 0.29, 0.435, 0.58], quatValues([[0.22, 0, 0], [0.52, 0, 0], [0.40, 0, 0], [1.05, 0, 0], [0.22, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('RightShin.quaternion', [0, 0.145, 0.29, 0.435, 0.58], quatValues([[0.40, 0, 0], [1.05, 0, 0], [0.22, 0, 0], [0.52, 0, 0], [0.40, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('LeftArm.quaternion', [0, 0.29, 0.58], quatValues([[0.78, 0, 0.16], [-0.82, 0, 0.16], [0.78, 0, 0.16]])),
    new THREE.QuaternionKeyframeTrack('RightArm.quaternion', [0, 0.29, 0.58], quatValues([[-0.82, 0, -0.16], [0.78, 0, -0.16], [-0.82, 0, -0.16]])),
    new THREE.QuaternionKeyframeTrack('LeftForearm.quaternion', [0, 0.58], quatValues([[-1.25, 0, 0], [-1.25, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('RightForearm.quaternion', [0, 0.58], quatValues([[-1.25, 0, 0], [-1.25, 0, 0]])),
  ]);

  // Turning pivot step (blended smoothly when player changes direction briskly)
  const turn = new THREE.AnimationClip('turn', 0.6, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 0.3, 0.6], [0, 0.94, 0, 0, 0.92, 0, 0, 0.94, 0]),
    new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, 0.3, 0.6], quatValues([[0.04, 0.14, 0], [0.06, -0.14, 0], [0.04, 0.14, 0]])),
    new THREE.QuaternionKeyframeTrack('LeftThigh.quaternion', [0, 0.3, 0.6], quatValues([[-0.22, 0.08, 0.04], [0.14, -0.05, 0.02], [-0.22, 0.08, 0.04]])),
    new THREE.QuaternionKeyframeTrack('RightThigh.quaternion', [0, 0.3, 0.6], quatValues([[0.14, 0.05, -0.02], [-0.22, -0.08, -0.04], [0.14, 0.05, -0.02]])),
    new THREE.QuaternionKeyframeTrack('LeftShin.quaternion', [0, 0.3, 0.6], quatValues([[0.28, 0, 0], [0.12, 0, 0], [0.28, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('RightShin.quaternion', [0, 0.3, 0.6], quatValues([[0.12, 0, 0], [0.28, 0, 0], [0.12, 0, 0]])),
  ]);

  // Jump cycle: crouch anticipation -> launch extension -> midair tuck -> cushioned landing
  const jump = new THREE.AnimationClip('jump', 0.85, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 0.14, 0.38, 0.68, 0.85], [0, 0.96, 0, 0, 0.80, 0, 0, 1.38, 0, 0, 0.84, 0, 0, 0.96, 0]),
    new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, 0.14, 0.38, 0.68, 0.85], quatValues([[0, 0, 0], [0.24, 0, 0], [-0.10, 0, 0], [0.18, 0, 0], [0, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('LeftThigh.quaternion', [0, 0.14, 0.38, 0.68, 0.85], quatValues([[0, 0, 0], [-0.55, 0, 0], [-0.42, 0, 0], [-0.42, 0, 0], [0, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('RightThigh.quaternion', [0, 0.14, 0.38, 0.68, 0.85], quatValues([[0, 0, 0], [-0.55, 0, 0], [-0.15, 0, 0], [-0.42, 0, 0], [0, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('LeftShin.quaternion', [0, 0.14, 0.38, 0.68, 0.85], quatValues([[0, 0, 0], [0.95, 0, 0], [0.75, 0, 0], [0.72, 0, 0], [0, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('RightShin.quaternion', [0, 0.14, 0.38, 0.68, 0.85], quatValues([[0, 0, 0], [0.95, 0, 0], [0.55, 0, 0], [0.72, 0, 0], [0, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('LeftArm.quaternion', [0, 0.14, 0.38, 0.68, 0.85], quatValues([[0, 0, 0.14], [0.55, 0, 0.18], [-2.1, 0, 0.28], [0.25, 0, 0.22], [0, 0, 0.14]])),
    new THREE.QuaternionKeyframeTrack('RightArm.quaternion', [0, 0.14, 0.38, 0.68, 0.85], quatValues([[0, 0, -0.14], [0.55, 0, -0.18], [-2.1, 0, -0.28], [0.25, 0, -0.22], [0, 0, -0.14]])),
  ]);

  // Relaxed sitting pose (sofa / bench / bus stop)
  const sit = new THREE.AnimationClip('sit', 2.4, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 1.2, 2.4], [0, 0.56, -0.05, 0, 0.555, -0.05, 0, 0.56, -0.05]),
    new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, 1.2, 2.4], quatValues([[-0.08, 0, 0], [-0.05, 0, 0], [-0.08, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('LeftThigh.quaternion', [0, 2.4], quatValues([[-1.48, 0.08, 0], [-1.48, 0.08, 0]])),
    new THREE.QuaternionKeyframeTrack('RightThigh.quaternion', [0, 2.4], quatValues([[-1.48, -0.08, 0], [-1.48, -0.08, 0]])),
    new THREE.QuaternionKeyframeTrack('LeftShin.quaternion', [0, 2.4], quatValues([[1.48, 0, 0], [1.48, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('RightShin.quaternion', [0, 2.4], quatValues([[1.48, 0, 0], [1.48, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('LeftArm.quaternion', [0, 2.4], quatValues([[-0.35, 0, 0.18], [-0.35, 0, 0.18]])),
    new THREE.QuaternionKeyframeTrack('RightArm.quaternion', [0, 2.4], quatValues([[-0.35, 0, -0.18], [-0.35, 0, -0.18]])),
    new THREE.QuaternionKeyframeTrack('LeftForearm.quaternion', [0, 2.4], quatValues([[-0.65, 0.25, 0], [-0.65, 0.25, 0]])),
    new THREE.QuaternionKeyframeTrack('RightForearm.quaternion', [0, 2.4], quatValues([[-0.65, -0.25, 0], [-0.65, -0.25, 0]])),
  ]);

  // Respectful Lagos greeting (chest tap + warm nod)
  const greet = new THREE.AnimationClip('greet', 1.4, [
    new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, 0.45, 0.95, 1.4], quatValues([[0, 0, 0], [0.16, 0, 0], [0.12, 0, 0], [0, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('Head.quaternion', [0, 0.45, 0.95, 1.4], quatValues([[0, 0, 0], [0.22, 0.05, 0], [0.15, 0, 0], [0, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('RightArm.quaternion', [0, 0.35, 0.85, 1.4], quatValues([[0, 0, -0.14], [-0.95, 0.35, -0.18], [-0.95, 0.35, -0.18], [0, 0, -0.14]])),
    new THREE.QuaternionKeyframeTrack('RightForearm.quaternion', [0, 0.35, 0.85, 1.4], quatValues([[-0.2, 0, 0], [-1.35, -0.4, 0], [-1.35, -0.4, 0], [-0.2, 0, 0]])),
  ]);

  // Friendly overhead wave
  const wave = new THREE.AnimationClip('wave', 1.25, [
    new THREE.QuaternionKeyframeTrack('RightArm.quaternion', [0, 0.28, 0.62, 0.94, 1.25], quatValues([[0, 0, -2.4], [0, 0, -2.68], [0, 0, -2.32], [0, 0, -2.68], [0, 0, -2.4]])),
    new THREE.QuaternionKeyframeTrack('RightForearm.quaternion', [0, 0.28, 0.62, 0.94, 1.25], quatValues([[0, 0, -0.18], [0, 0, 0.32], [0, 0, -0.32], [0, 0, 0.32], [0, 0, -0.18]])),
    new THREE.QuaternionKeyframeTrack('Head.quaternion', [0, 0.62, 1.25], quatValues([[0, 0.1, 0.06], [0, -0.1, -0.05], [0, 0.1, 0.06]])),
  ]);

  // Afrobeats groove dance
  const dance = new THREE.AnimationClip('dance', 1.04, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 0.26, 0.52, 0.78, 1.04], [0, 0.95, 0, 0.075, 0.86, 0, 0, 0.95, 0, -0.075, 0.86, 0, 0, 0.95, 0]),
    new THREE.QuaternionKeyframeTrack('Hips.quaternion', [0, 0.26, 0.52, 0.78, 1.04], quatValues([[0, 0.12, 0.04], [0, -0.14, -0.06], [0, 0.12, 0.04], [0, -0.14, -0.06], [0, 0.12, 0.04]])),
    new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, 0.26, 0.52, 0.78, 1.04], quatValues([[0.04, -0.22, -0.1], [0.1, 0.22, 0.1], [0.04, -0.22, -0.1], [0.1, 0.22, 0.1], [0.04, -0.22, -0.1]])),
    new THREE.QuaternionKeyframeTrack('LeftArm.quaternion', [0, 0.52, 1.04], quatValues([[-0.78, 0, 0.72], [-0.22, 0, 1.25], [-0.78, 0, 0.72]])),
    new THREE.QuaternionKeyframeTrack('RightArm.quaternion', [0, 0.52, 1.04], quatValues([[-0.22, 0, -1.25], [-0.78, 0, -0.72], [-0.22, 0, -1.25]])),
    new THREE.QuaternionKeyframeTrack('LeftForearm.quaternion', [0, 0.52, 1.04], quatValues([[-0.9, 0, 0], [-1.35, 0, 0], [-0.9, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('RightForearm.quaternion', [0, 0.52, 1.04], quatValues([[-1.35, 0, 0], [-0.9, 0, 0], [-1.35, 0, 0]])),
  ]);

  // Cheer emote
  const cheer = new THREE.AnimationClip('cheer', 0.92, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 0.46, 0.92], [0, 0.96, 0, 0, 1.22, 0, 0, 0.96, 0]),
    new THREE.QuaternionKeyframeTrack('LeftArm.quaternion', [0, 0.46, 0.92], quatValues([[0, 0, 2.68], [0, 0, 2.95], [0, 0, 2.68]])),
    new THREE.QuaternionKeyframeTrack('RightArm.quaternion', [0, 0.46, 0.92], quatValues([[0, 0, -2.68], [0, 0, -2.95], [0, 0, -2.68]])),
  ]);

  // Natural forward interaction / reach
  const interact = new THREE.AnimationClip('interact', 0.72, [
    new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, 0.34, 0.72], quatValues([[0, 0, 0], [0.12, -0.08, 0], [0, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('RightArm.quaternion', [0, 0.34, 0.72], quatValues([[0, 0, -0.14], [-1.18, 0.14, -0.1], [0, 0, -0.14]])),
    new THREE.QuaternionKeyframeTrack('RightForearm.quaternion', [0, 0.34, 0.72], quatValues([[-0.2, 0, 0], [-0.45, 0, 0], [-0.2, 0, 0]])),
  ]);

  sharedClips = { idle, walk, run, turn, jump, sit, greet, wave, dance, cheer, interact };
  return sharedClips;
}

export interface RiggedAvatarInstance {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  skeleton: THREE.Skeleton;
  setState: (speed: number, emote: EmoteType, turnRate?: number) => void;
  playClip: (clipName: AvatarAnimName) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export function createRiggedAvatar(
  config: AvatarConfig,
  shadowTexture?: THREE.Texture,
  castShadow = true,
  _legacyTextures?: Pick<SharedTexturePack, 'crownTeeBack' | 'ankaraPrint'>,
  detailLevel: 'hero' | 'npc' = 'hero',
): RiggedAvatarInstance {
  const isHero = detailLevel === 'hero';
  const root = new THREE.Group();
  const avTex = acquireAvatarTextures(isHero ? 8 : 4);

  // Resolve defaults matching uploaded reference image for hero players
  const topStyle =
    config.topStyle ||
    (config.outfit === 'ankara'
      ? 'shirt'
      : config.outfit === 'varsity'
        ? 'jacket'
        : config.outfit === 'crown_tee'
          ? 'tshirt'
          : config.outfit === 'polo'
            ? 'shirt'
            : 'bomber_hoodie');
  const bottomStyle = config.bottomStyle || (config.outfit === 'crown_tee' ? 'cargo' : 'distressed_jeans');
  const footwearStyle = config.footwearStyle || (topStyle === 'bomber_hoodie' ? 'combat_boots' : 'sneakers');
  const beardStyle = config.beardStyle ?? (isHero ? 'boxed' : 'stubble');
  const facePreset = config.facePreset || 'defined';
  const build = config.build || 'athletic';
  const heightScale = THREE.MathUtils.clamp(config.heightScale ?? 1.0, 0.94, 1.07);
  const accessories = new Set<AccessoryId>(
    config.accessories ?? (topStyle === 'bomber_hoodie' && isHero ? ['bag', 'chain', 'watch', 'earbuds', 'tattoo'] : ['watch']),
  );

  const isAnkara = config.outfit === 'ankara';
  const isCrownBack = topStyle === 'tshirt' || topStyle === 'jacket';
  const outerColor = config.outerColor || (topStyle === 'jacket' ? '#14171f' : '#2c2f34');
  const innerColor = config.shirtColor || '#f2f1ed';
  const pantsColor =
    config.pantsColor ||
    (bottomStyle === 'cargo' ? '#2c3037' : bottomStyle === 'distressed_jeans' ? '#2c4159' : '#22262e');
  const shoeColor = config.shoeColor || (footwearStyle === 'sneakers' ? '#f0f1f4' : '#18181b');

  // Proportion multipliers from build preset (kept strictly within realistic human bounds)
  const shoulderW = build === 'broad' ? 1.1 : build === 'lean' ? 0.92 : 1.0;
  const torsoW = build === 'broad' ? 1.08 : build === 'lean' ? 0.93 : 1.0;
  const limbGirth = build === 'broad' ? 1.08 : build === 'lean' ? 0.91 : 1.0;

  // Apply realistic overall height scale to character rig
  const modelRoot = new THREE.Group();
  modelRoot.scale.setScalar(heightScale);
  root.add(modelRoot);

  // Soft radial contact shadow flush at y = 0.015
  const shTex = shadowTexture || avTex.contactShadow;
  const contactSh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, opacity: 0.56 }),
  );
  contactSh.rotation.x = -Math.PI / 2;
  contactSh.position.y = 0.012;
  root.add(contactSh);

  // --- 18-Bone Articulated Humanoid Skeleton (Feet grounded at world y = 0.0) ---
  const hips = new THREE.Bone();
  hips.name = 'Hips';
  hips.position.set(0, 0.96, 0);

  const spine = new THREE.Bone();
  spine.name = 'Spine';
  spine.position.set(0, 0.12, 0);
  hips.add(spine);

  const chest = new THREE.Bone();
  chest.name = 'Chest';
  chest.position.set(0, 0.22, 0);
  spine.add(chest);

  const neckBone = new THREE.Bone();
  neckBone.name = 'Neck';
  neckBone.position.set(0, 0.20, 0);
  chest.add(neckBone);

  const headBone = new THREE.Bone();
  headBone.name = 'Head';
  headBone.position.set(0, 0.115, 0.008);
  neckBone.add(headBone);

  const leftShoulder = new THREE.Bone();
  leftShoulder.name = 'LeftShoulder';
  leftShoulder.position.set(0.068 * shoulderW, 0.145, 0);
  chest.add(leftShoulder);

  const leftArm = new THREE.Bone();
  leftArm.name = 'LeftArm';
  leftArm.position.set(0.148 * shoulderW, -0.02, 0);
  leftShoulder.add(leftArm);

  const leftForearm = new THREE.Bone();
  leftForearm.name = 'LeftForearm';
  leftForearm.position.set(0.014, -0.285, 0);
  leftArm.add(leftForearm);

  const leftHand = new THREE.Bone();
  leftHand.name = 'LeftHand';
  leftHand.position.set(0.004, -0.25, 0.008);
  leftForearm.add(leftHand);

  const rightShoulder = new THREE.Bone();
  rightShoulder.name = 'RightShoulder';
  rightShoulder.position.set(-0.068 * shoulderW, 0.145, 0);
  chest.add(rightShoulder);

  const rightArm = new THREE.Bone();
  rightArm.name = 'RightArm';
  rightArm.position.set(-0.148 * shoulderW, -0.02, 0);
  rightShoulder.add(rightArm);

  const rightForearm = new THREE.Bone();
  rightForearm.name = 'RightForearm';
  rightForearm.position.set(-0.014, -0.285, 0);
  rightArm.add(rightForearm);

  const rightHand = new THREE.Bone();
  rightHand.name = 'RightHand';
  rightHand.position.set(-0.004, -0.25, 0.008);
  rightForearm.add(rightHand);

  const leftThigh = new THREE.Bone();
  leftThigh.name = 'LeftThigh';
  leftThigh.position.set(0.102 * torsoW, -0.02, 0);
  hips.add(leftThigh);

  const leftShin = new THREE.Bone();
  leftShin.name = 'LeftShin';
  leftShin.position.set(0, -0.43, 0);
  leftThigh.add(leftShin);

  const leftFoot = new THREE.Bone();
  leftFoot.name = 'LeftFoot';
  leftFoot.position.set(0, -0.415, 0);
  leftShin.add(leftFoot);

  const leftToe = new THREE.Bone();
  leftToe.name = 'LeftToe';
  leftToe.position.set(0, -0.055, 0.12);
  leftFoot.add(leftToe);

  const rightThigh = new THREE.Bone();
  rightThigh.name = 'RightThigh';
  rightThigh.position.set(-0.102 * torsoW, -0.02, 0);
  hips.add(rightThigh);

  const rightShin = new THREE.Bone();
  rightShin.name = 'RightShin';
  rightShin.position.set(0, -0.43, 0);
  rightThigh.add(rightShin);

  const rightFoot = new THREE.Bone();
  rightFoot.name = 'RightFoot';
  rightFoot.position.set(0, -0.415, 0);
  rightShin.add(rightFoot);

  const rightToe = new THREE.Bone();
  rightToe.name = 'RightToe';
  rightToe.position.set(0, -0.055, 0.12);
  rightFoot.add(rightToe);

  modelRoot.add(hips);
  const skeleton = new THREE.Skeleton([
    hips, spine, chest, neckBone, headBone,
    leftShoulder, leftArm, leftForearm, leftHand,
    rightShoulder, rightArm, rightForearm, rightHand,
    leftThigh, leftShin, leftFoot, leftToe,
    rightThigh, rightShin, rightFoot, rightToe,
  ]);

  // --- PBR Material Palette (Realistic Roughness / Metalness Contrast) ---
  const disposableMats: THREE.Material[] = [contactSh.material as THREE.Material];
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  const skinColorObj = new THREE.Color(config.skinTone);
  const skinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: skinColorObj,
      bumpMap: avTex.skinBump,
      bumpScale: 0.0016,
      roughness: 0.54,
      metalness: 0.02,
      sheen: 0.14,
      sheenRoughness: 0.7,
      sheenColor: new THREE.Color('#c8856b'),
    }),
  );

  // Head skin material adds subtle multiply-friendly AO/warmth (orbital, cheek, nostril, jaw)
  const headSkinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: skinColorObj,
      map: avTex.faceShadingMap,
      bumpMap: avTex.skinBump,
      bumpScale: 0.0015,
      roughness: 0.52,
      metalness: 0.02,
      sheen: 0.16,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color('#cb886a'),
    }),
  );

  const lipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: skinColorObj.clone().multiplyScalar(0.76).lerp(new THREE.Color('#6b3630'), 0.42),
      roughness: 0.36,
      metalness: 0.04,
    }),
  );

  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.hairColor,
      bumpMap: avTex.hairCoilsBump,
      bumpScale: 0.004,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const fadeCapMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: skinColorObj.clone().lerp(new THREE.Color(config.hairColor), 0.76),
      bumpMap: avTex.hairCoilsBump,
      bumpScale: 0.0022,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  const innerShirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isAnkara ? '#ffffff' : innerColor,
      map: isAnkara ? avTex.ankaraFabric : avTex.tankAlbedo,
      bumpMap: avTex.fabricBump,
      bumpScale: 0.0025,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );

  const outerFabricMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: outerColor,
      map: topStyle === 'hoodie' ? avTex.hoodieFleeceAlbedo : null,
      bumpMap: avTex.fabricBump,
      bumpScale: topStyle === 'hoodie' ? 0.0045 : 0.0038,
      roughness: topStyle === 'bomber_hoodie' || topStyle === 'jacket' ? 0.68 : 0.88,
      metalness: topStyle === 'bomber_hoodie' ? 0.08 : 0.02,
      side: topStyle === 'bomber_hoodie' || topStyle === 'hoodie' ? THREE.DoubleSide : THREE.FrontSide,
    }),
  );

  const ribKnitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(outerColor).multiplyScalar(0.84),
      bumpMap: avTex.ribKnitBump,
      bumpScale: 0.0065,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );

  const sleeveMat =
    topStyle === 'jacket'
      ? trackMat(
          new THREE.MeshStandardMaterial({
            color: '#ebe8e1',
            bumpMap: avTex.leatherBump,
            bumpScale: 0.003,
            roughness: 0.62,
            metalness: 0.06,
          }),
        )
      : topStyle === 'tshirt' || topStyle === 'shirt'
        ? innerShirtMat
        : outerFabricMat;

  const isCargo = bottomStyle === 'cargo';
  const isDenim = bottomStyle === 'distressed_jeans' || bottomStyle === 'jeans';
  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isCargo ? new THREE.Color(pantsColor).lerp(new THREE.Color('#6b7280'), 0.25) : pantsColor,
      map: isCargo ? avTex.cargoDenimAlbedo : isDenim ? avTex.denimAlbedo : null,
      bumpMap: isCargo ? avTex.cargoDenimBump : isDenim ? avTex.denimBump : avTex.fabricBump,
      bumpScale: isCargo ? 0.0055 : isDenim ? 0.0045 : 0.0025,
      roughness: isCargo || isDenim ? 0.84 : 0.88,
      metalness: 0.03,
    }),
  );

  const leatherBlackMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1b1c1f',
      bumpMap: avTex.leatherBump,
      bumpScale: 0.004,
      roughness: 0.42,
      metalness: 0.16,
    }),
  );
  const silverMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#d4d8df', metalness: 0.92, roughness: 0.2 }),
  );
  const brassZipMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: avTex.zipperAlbedo,
      metalness: 0.85,
      roughness: 0.26,
    }),
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#27272a', metalness: 0.78, roughness: 0.32 }),
  );
  const tattooMat = trackMat(
    new THREE.MeshBasicMaterial({ map: avTex.tattooMark, transparent: true, opacity: 0.65, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
  );

  // =========================================================================
  // 1. CONTINUOUS ANATOMICAL TORSO + WAIST + PELVIS + LAYERED CLOTHING
  // =========================================================================
  // Inner torso loft (shows white ribbed tank in open bomber, or full tee/shirt/hoodie body)
  const isOpenJacket = topStyle === 'bomber_hoodie';
  const segs = isHero ? 20 : 12;

  // Pelvis / Denim waistband (anchored cleanly on Hips bone)
  const pelvisGeo = createLoftGeometry(
    [
      { y: -0.10, rx: 0.162 * torsoW, rz: 0.112, pow: 2.3, backScale: 1.15 },
      { y: -0.02, rx: 0.168 * torsoW, rz: 0.116, pow: 2.35, backScale: 1.18 },
      { y: 0.055, rx: 0.162 * torsoW, rz: 0.110, pow: 2.35, backScale: 1.1 },
    ],
    segs,
    true,
    true,
  );
  const pelvisMesh = new THREE.Mesh(pelvisGeo, pantsMat);
  pelvisMesh.castShadow = castShadow;
  hips.add(pelvisMesh);

  // Belt loops, front button & metal zipper fly detail
  const waistBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.165 * torsoW, 0.167 * torsoW, 0.046, segs),
    pantsMat,
  );
  waistBand.scale.set(1.0, 1.0, 0.72);
  waistBand.position.set(0, 0.044, 0);
  hips.add(waistBand);

  const waistButton = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 12), silverMetalMat);
  waistButton.rotation.x = Math.PI / 2;
  waistButton.position.set(0, 0.044, 0.120);
  hips.add(waistButton);

  for (const ang of [-0.55, 0.55, -1.65, 1.65, Math.PI - 0.55, Math.PI + 0.55]) {
    const loop = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.042, 0.012), pantsMat);
    loop.position.set(Math.sin(ang) * 0.165 * torsoW, 0.044, Math.cos(ang) * 0.120);
    loop.rotation.y = ang;
    hips.add(loop);
  }

  // Fly seam highlight
  const fly = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.10, 0.016), pantsMat);
  fly.position.set(0, -0.02, 0.114);
  hips.add(fly);

  // Inner anatomical ribcage / white ribbed tank top (spans Spine -> Chest)
  const innerTorsoGeo = createLoftGeometry(
    [
      { y: -0.09, rx: 0.156 * torsoW, rz: 0.104, pow: 2.35 },
      { y: 0.02, rx: 0.164 * torsoW, rz: 0.110, pow: 2.35, frontScale: 1.06 },
      { y: 0.16, rx: 0.184 * torsoW, rz: 0.118, pow: 2.45, frontScale: 1.12 },
      { y: 0.28, rx: 0.204 * shoulderW, rz: 0.120, pow: 2.5, frontScale: 1.16 },
      { y: 0.365, rx: 0.182 * shoulderW, rz: 0.108, pow: 2.3 },
      { y: 0.405, rx: 0.128 * shoulderW, rz: 0.090, pow: 2.1 },
    ],
    segs,
    true,
    false,
  );
  const innerTorso = new THREE.Mesh(innerTorsoGeo, innerShirtMat);
  innerTorso.castShadow = castShadow;
  spine.add(innerTorso);

  // Exposed upper chest skin scoop neckline for open bomber hoodie + white tank
  if (isOpenJacket) {
    const chestSkin = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: 0.115, rx: 0.072, rz: 0.022, oz: 0.110 },
          { y: 0.175, rx: 0.095, rz: 0.032, oz: 0.095 },
          { y: 0.225, rx: 0.088, rz: 0.056, oz: 0.035 },
        ],
        12,
        false,
        true,
      ),
      skinMat,
    );
    chest.add(chestSkin);

    // Tank scoop neckline binding rim
    const scoopRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.088, 0.011, 7, 18, Math.PI),
      innerShirtMat,
    );
    scoopRim.rotation.x = 0.65;
    scoopRim.rotation.z = Math.PI;
    scoopRim.position.set(0, 0.162, 0.092);
    chest.add(scoopRim);

    // OPEN CHARCOAL BOMBER JACKET SHELL (real thickness, subtle drape creases!)
    const jacketRings = [
      { y: -0.05, rx: 0.194 * torsoW, rz: 0.132, pow: 2.4, frontScale: 1.08, backScale: 1.12, rippleAmp: 0.005, ripplePhase: 0.4 },
      { y: 0.04, rx: 0.208 * torsoW, rz: 0.140, pow: 2.45, frontScale: 1.10, backScale: 1.16, rippleAmp: 0.008, ripplePhase: 1.2 },
      { y: 0.16, rx: 0.228 * torsoW, rz: 0.146, pow: 2.5, frontScale: 1.14, backScale: 1.18, rippleAmp: 0.007, ripplePhase: 2.1 },
      { y: 0.28, rx: 0.242 * shoulderW, rz: 0.148, pow: 2.55, frontScale: 1.18, backScale: 1.16, rippleAmp: 0.005, ripplePhase: 0.6 },
      { y: 0.37, rx: 0.214 * shoulderW, rz: 0.132, pow: 2.35, frontScale: 1.06, backScale: 1.12 },
      { y: 0.415, rx: 0.155 * shoulderW, rz: 0.106, pow: 2.2 },
    ];
    const jacketGeo = createOpenJacketLoft(jacketRings, 0.42, isHero ? 24 : 16);
    const jacketMesh = new THREE.Mesh(jacketGeo, outerFabricMat);
    jacketMesh.castShadow = castShadow;
    spine.add(jacketMesh);

    // Ribbed knit waist hem (open front matching jacket gap)
    const hemGeo = createOpenJacketLoft(
      [
        { y: -0.088, rx: 0.178 * torsoW, rz: 0.122, pow: 2.4, frontScale: 1.05, backScale: 1.08 },
        { y: -0.036, rx: 0.194 * torsoW, rz: 0.132, pow: 2.4, frontScale: 1.08, backScale: 1.12 },
      ],
      0.42,
      isHero ? 22 : 14,
    );
    const hemMesh = new THREE.Mesh(hemGeo, ribKnitMat);
    spine.add(hemMesh);

    // Twin metallic brass zipper tracks along open front edges + pull tab
    for (const side of [-1, 1]) {
      const zipCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.085 * torsoW, -0.075, 0.128),
        new THREE.Vector3(side * 0.095 * torsoW, 0.06, 0.146),
        new THREE.Vector3(side * 0.102 * torsoW, 0.20, 0.156),
        new THREE.Vector3(side * 0.094 * shoulderW, 0.34, 0.136),
        new THREE.Vector3(side * 0.084 * shoulderW, 0.405, 0.096),
      ]);
      const zipTrack = new THREE.Mesh(
        new THREE.TubeGeometry(zipCurve, 12, 0.0085, 6, false),
        brassZipMat,
      );
      spine.add(zipTrack);

      // Slanted welt hand pockets on bomber front
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.125, 0.014), ribKnitMat);
      pocket.position.set(side * 0.152 * torsoW, 0.085, 0.122);
      pocket.rotation.z = side * -0.24;
      pocket.rotation.y = side * 0.48;
      spine.add(pocket);
    }
    const zipPull = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.032, 0.01), brassZipMat);
    zipPull.position.set(0.086 * torsoW, -0.09, 0.132);
    spine.add(zipPull);

    // Sculpted draped HOODIE HOOD wrapping naturally behind neck & over collar!
    const hoodGroup = new THREE.Group();
    const hoodOuter = new THREE.Mesh(
      new THREE.TorusGeometry(0.118, 0.044, 12, 22, Math.PI * 1.48),
      outerFabricMat,
    );
    hoodOuter.rotation.x = Math.PI * 0.46;
    hoodOuter.rotation.z = Math.PI * 0.76;
    hoodOuter.position.set(0, 0.188, -0.018);
    hoodOuter.scale.set(1.18, 1.0, 1.08);
    hoodOuter.castShadow = castShadow;
    hoodGroup.add(hoodOuter);

    const hoodBackFold = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: 0.06, rx: 0.138, rz: 0.045, oz: -0.145, rippleAmp: 0.008, ripplePhase: 0.5 },
          { y: 0.14, rx: 0.145, rz: 0.056, oz: -0.140, rippleAmp: 0.006, ripplePhase: 1.5 },
          { y: 0.20, rx: 0.115, rz: 0.058, oz: -0.112 },
        ],
        14,
        true,
        true,
      ),
      outerFabricMat,
    );
    hoodGroup.add(hoodBackFold);

    // Hoodie drawstring aglets hanging gently over chest
    for (const s of [-1, 1]) {
      const dsCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.092, 0.175, 0.085),
        new THREE.Vector3(s * 0.125, 0.10, 0.135),
        new THREE.Vector3(s * 0.135, 0.025, 0.148),
      ]);
      hoodGroup.add(new THREE.Mesh(new THREE.TubeGeometry(dsCurve, 6, 0.0045, 5, false), ribKnitMat));
      const aglet = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.018, 6), darkMetalMat);
      aglet.position.set(s * 0.135, 0.02, 0.148);
      hoodGroup.add(aglet);
    }
    chest.add(hoodGroup);
  } else if (topStyle === 'hoodie' || topStyle === 'jacket') {
    // Full heavyweight pullover hoodie or closed streetwear varsity jacket
    const outerGeo = createLoftGeometry(
      [
        { y: -0.068, rx: 0.188 * torsoW, rz: 0.128, pow: 2.38, rippleAmp: 0.005, rippleFreq: 6, ripplePhase: 0.2 },
        { y: 0.05, rx: 0.208 * torsoW, rz: 0.142, pow: 2.42, frontScale: 1.08, backScale: 1.08, rippleAmp: 0.007, rippleFreq: 5, ripplePhase: 1.1 },
        { y: 0.18, rx: 0.224 * torsoW, rz: 0.148, pow: 2.5, frontScale: 1.13, backScale: 1.10, rippleAmp: 0.005, rippleFreq: 4, ripplePhase: 0.7 },
        { y: 0.30, rx: 0.238 * shoulderW, rz: 0.144, pow: 2.5, frontScale: 1.15, backScale: 1.10 },
        { y: 0.39, rx: 0.194 * shoulderW, rz: 0.122, pow: 2.3 },
      ],
      segs,
      true,
      true,
    );
    const outerMesh = new THREE.Mesh(outerGeo, outerFabricMat);
    outerMesh.castShadow = castShadow;
    spine.add(outerMesh);

    // Ribbed knit waist hem
    const hem = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: -0.088, rx: 0.172 * torsoW, rz: 0.118, pow: 2.38 },
          { y: -0.044, rx: 0.188 * torsoW, rz: 0.128, pow: 2.38 },
        ],
        segs,
      ),
      ribKnitMat,
    );
    spine.add(hem);

    if (topStyle === 'hoodie') {
      // Crisp layered white crew-neck tee hem peeking out cleanly below hoodie waistband!
      const teePeek = new THREE.Mesh(
        createLoftGeometry(
          [
            { y: -0.118, rx: 0.170 * torsoW, rz: 0.115, pow: 2.35, rippleAmp: 0.004, rippleFreq: 6, ripplePhase: 0.5 },
            { y: -0.082, rx: 0.172 * torsoW, rz: 0.118, pow: 2.35 },
          ],
          segs,
          true,
          false,
        ),
        innerShirtMat,
      );
      teePeek.castShadow = castShadow;
      spine.add(teePeek);

      // Natural sculpted draped hood (NO doughnut torus!)
      const drapedHood = new THREE.Mesh(buildDrapedHoodGeo(isHero), outerFabricMat);
      drapedHood.position.set(0, 0.145, 0.0);
      drapedHood.castShadow = castShadow;
      chest.add(drapedHood);

      // Inner hood throat collar rim + white cotton tee neck glimpse
      const throatSkin = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.04, 12), skinMat);
      throatSkin.position.set(0, 0.195, 0.02);
      chest.add(throatSkin);

      // Clean white/charcoal drawstrings + metal aglets falling naturally over chest
      const cordMat = trackMat(new THREE.MeshStandardMaterial({ color: '#d4d6db', roughness: 0.88 }));
      for (const s of [-1, 1]) {
        const dsCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 0.056, 0.186, 0.112),
          new THREE.Vector3(s * 0.064, 0.112, 0.166),
          new THREE.Vector3(s * 0.062, 0.036, 0.172),
        ]);
        const cord = new THREE.Mesh(new THREE.TubeGeometry(dsCurve, 8, 0.0044, 5, false), cordMat);
        chest.add(cord);
        const aglet = new THREE.Mesh(new THREE.CylinderGeometry(0.0056, 0.0056, 0.018, 6), darkMetalMat);
        aglet.position.set(s * 0.062, 0.028, 0.172);
        chest.add(aglet);
      }

      // Embroidered white Crown emblem on left chest (+X side)
      const chestEmblem = new THREE.Mesh(
        new THREE.PlaneGeometry(0.068, 0.068),
        trackMat(
          new THREE.MeshStandardMaterial({
            map: avTex.chestCrownEmblem,
            transparent: true,
            roughness: 0.65,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -1,
          }),
        ),
      );
      chestEmblem.position.set(0.095 * shoulderW, 0.048, 0.166);
      chestEmblem.rotation.y = 0.26;
      chestEmblem.rotation.x = -0.04;
      chest.add(chestEmblem);

      // Sculpted kangaroo front pocket with beveled seam trim
      const pocketShape = new THREE.Shape();
      pocketShape.moveTo(-0.125 * torsoW, -0.045);
      pocketShape.lineTo(0.125 * torsoW, -0.045);
      pocketShape.lineTo(0.145 * torsoW, 0.022);
      pocketShape.lineTo(0.098 * torsoW, 0.088);
      pocketShape.lineTo(-0.098 * torsoW, 0.088);
      pocketShape.lineTo(-0.145 * torsoW, 0.022);
      pocketShape.closePath();
      const pocketGeo = new THREE.ExtrudeGeometry(pocketShape, {
        depth: 0.022,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.005,
        bevelSegments: 2,
      });
      const pocketMesh = new THREE.Mesh(pocketGeo, outerFabricMat);
      pocketMesh.position.set(0, 0.015, 0.132);
      pocketMesh.castShadow = castShadow;
      spine.add(pocketMesh);

      // Subtle dark inner pocket opening slits on both sides
      const slitMat = trackMat(new THREE.MeshStandardMaterial({ color: '#14161a', roughness: 0.95 }));
      for (const s of [-1, 1]) {
        const slit = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.072, 0.008), slitMat);
        slit.position.set(s * 0.122 * torsoW, 0.062, 0.158);
        slit.rotation.z = s * 0.62;
        spine.add(slit);
      }
    }
  } else {
    // Crew / collared shirt collar detail
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.082, topStyle === 'shirt' ? 0.022 : 0.015, 8, 18),
      innerShirtMat,
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.185, 0.004);
    chest.add(collar);
  }

  // Optional back crown graphic on streetwear tees/varsity jackets
  if (isCrownBack) {
    const backDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.23, 0.23),
      new THREE.MeshStandardMaterial({
        map: avTex.crownGraphic,
        roughness: 0.72,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    backDecal.position.set(0, 0.04, topStyle === 'jacket' ? -0.156 : -0.138);
    backDecal.rotation.y = Math.PI;
    chest.add(backDecal);
    disposableMats.push(backDecal.material as THREE.Material);
  }

  // =========================================================================
  // 2. ANATOMICAL NECK & SCULPTED AFRICAN MALE HEAD, FACE, BEARD & HAIRSTYLE
  // =========================================================================
  const neckMesh = new THREE.Mesh(
    createLoftGeometry(
      [
        { y: -0.03, rx: 0.068, rz: 0.064, pow: 2.1 },
        { y: 0.04, rx: 0.058, rz: 0.057, pow: 2.0 },
        { y: 0.115, rx: 0.056, rz: 0.055, pow: 2.0 },
      ],
      isHero ? 14 : 10,
      false,
      false,
    ),
    skinMat,
  );
  neckMesh.castShadow = castShadow;
  neckBone.add(neckMesh);

  // Subtle neck ink tattoo matching reference
  if (accessories.has('tattoo')) {
    const neckTat = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.088), tattooMat);
    neckTat.position.set(0.048, 0.045, 0.025);
    neckTat.rotation.y = 1.1;
    neckBone.add(neckTat);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.082, 0.0);
  headBone.add(headGroup);

  const headGeo = buildSculptedHeadGeo(facePreset, isHero);
  const headMesh = new THREE.Mesh(headGeo, headSkinMat);
  headMesh.castShadow = castShadow;
  headGroup.add(headMesh);

  // Subtle left-temple tattoo mark matching reference
  if (accessories.has('tattoo') && isHero) {
    const templeTat = new THREE.Mesh(new THREE.PlaneGeometry(0.042, 0.058), tattooMat);
    templeTat.position.set(0.062, 0.058, 0.086);
    templeTat.rotation.y = 0.52;
    headGroup.add(templeTat);
  }

  // Sculpted Ears (curved helix + inner shadow) + optional Matte Black Earbuds
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.008, 7, 12, Math.PI * 1.4), skinMat);
    ear.position.set(s * 0.102, 0.012, -0.008);
    ear.rotation.y = s * (Math.PI * 0.42);
    ear.scale.set(0.75, 1.25, 0.85);
    headGroup.add(ear);

    const earLobe = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), skinMat);
    earLobe.position.set(s * 0.101, -0.012, -0.006);
    headGroup.add(earLobe);

    if (accessories.has('earbuds')) {
      const bud = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.016, 4, 7), darkMetalMat);
      bud.position.set(s * 0.106, -0.002, 0.008);
      bud.rotation.z = s * 0.28;
      headGroup.add(bud);
    }
  }

  // Sculpted Eyes (sclera, dark glossy iris, pupil catchlight, upper & lower eyelids!)
  const scleraMat = trackMat(new THREE.MeshStandardMaterial({ color: '#edeae4', roughness: 0.18, metalness: 0.02 }));
  const irisMat = trackMat(new THREE.MeshStandardMaterial({ color: '#24150d', roughness: 0.08, metalness: 0.12 }));
  const catchlightMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ffffff' }));

  for (const s of [-1, 1]) {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(s * 0.036, 0.024, 0.095);
    eyeSocket.rotation.y = s * 0.14;

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.0145, 10, 8), scleraMat);
    sclera.scale.set(1.15, 0.78, 0.72);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0082, 8, 8), irisMat);
    iris.position.set(0, 0.0, 0.0075);
    iris.scale.set(1.0, 1.0, 0.55);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 5, 5), catchlightMat);
    glint.position.set(0.0026, 0.0026, 0.0118);

    // Sculpted upper & lower eyelids framing the eye
    const upperLid = new THREE.Mesh(
      new THREE.TorusGeometry(0.0155, 0.0042, 6, 12, Math.PI),
      skinMat,
    );
    upperLid.position.set(0, 0.002, 0.004);
    upperLid.rotation.x = 0.2;
    const lowerLid = new THREE.Mesh(
      new THREE.TorusGeometry(0.0148, 0.0028, 5, 10, Math.PI),
      skinMat,
    );
    lowerLid.position.set(0, -0.002, 0.003);
    lowerLid.rotation.z = Math.PI;
    eyeSocket.add(sclera, iris, glint, upperLid, lowerLid);
    headGroup.add(eyeSocket);

    // Thick arched masculine dark eyebrows
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.016, 0.049, 0.106),
      new THREE.Vector3(s * 0.036, 0.055, 0.106),
      new THREE.Vector3(s * 0.058, 0.049, 0.095),
    ]);
    const brow = new THREE.Mesh(new THREE.TubeGeometry(browCurve, 6, 0.0052, 6, false), hairMat);
    brow.scale.set(1.0, 0.72, 0.8);
    headGroup.add(brow);
  }

  // Sculpted African Nose (tapered bridge + rounded tip + alae nostril wings)
  const noseBridge = new THREE.Mesh(
    createLoftGeometry(
      [
        { y: -0.018, rx: 0.015, rz: 0.016, oz: 0.018 },
        { y: -0.002, rx: 0.013, rz: 0.015, oz: 0.012 },
        { y: 0.025, rx: 0.010, rz: 0.011, oz: 0.002 },
      ],
      10,
      true,
      true,
    ),
    skinMat,
  );
  noseBridge.position.set(0, 0.006, 0.104);
  noseBridge.rotation.x = -0.18;
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), skinMat);
  noseTip.position.set(0, -0.008, 0.123);
  noseTip.scale.set(1.18, 0.86, 0.96);
  headGroup.add(noseBridge, noseTip);
  for (const s of [-1, 1]) {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 8, 6), skinMat);
    nostril.position.set(s * 0.014, -0.013, 0.114);
    nostril.scale.set(1.1, 0.76, 1.0);
    headGroup.add(nostril);
  }

  // Full Sculpted Upper & Lower Lips with Cupid's Bow (tighter, natural profile)
  const upperLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.024, -0.044, 0.095),
    new THREE.Vector3(-0.010, -0.040, 0.109),
    new THREE.Vector3(0, -0.042, 0.111),
    new THREE.Vector3(0.010, -0.040, 0.109),
    new THREE.Vector3(0.024, -0.044, 0.095),
  ]);
  const upperLip = new THREE.Mesh(new THREE.TubeGeometry(upperLipCurve, 8, 0.0056, 6, false), lipMat);
  const lowerLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.021, -0.048, 0.096),
    new THREE.Vector3(0, -0.055, 0.110),
    new THREE.Vector3(0.021, -0.048, 0.096),
  ]);
  const lowerLip = new THREE.Mesh(new THREE.TubeGeometry(lowerLipCurve, 8, 0.0072, 6, false), lipMat);
  headGroup.add(upperLip, lowerLip);

  // Beard System (`boxed`, `goatee`, `stubble`, `clean`)
  if (beardStyle !== 'clean') {
    const bMat = beardStyle === 'stubble' ? fadeCapMat : hairMat;
    if (beardStyle === 'boxed') {
      const jawCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.086, 0.016, 0.036),
        new THREE.Vector3(-0.072, -0.048, 0.064),
        new THREE.Vector3(-0.038, -0.085, 0.088),
        new THREE.Vector3(0, -0.096, 0.098),
        new THREE.Vector3(0.038, -0.085, 0.088),
        new THREE.Vector3(0.072, -0.048, 0.064),
        new THREE.Vector3(0.086, 0.016, 0.036),
      ]);
      const beardTube = new THREE.Mesh(new THREE.TubeGeometry(jawCurve, 14, 0.019, 7, false), bMat);
      beardTube.scale.set(1.0, 1.0, 0.85);
      headGroup.add(beardTube);

      const chinFill = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), bMat);
      chinFill.position.set(0, -0.084, 0.084);
      chinFill.scale.set(1.22, 0.72, 0.74);
      headGroup.add(chinFill);
    } else if (beardStyle === 'stubble') {
      // Subtle sculpted jaw shadow (matches clean-defined look in Lagos Mall reference)
      const jawCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.078, -0.025, 0.046),
        new THREE.Vector3(-0.056, -0.066, 0.074),
        new THREE.Vector3(0, -0.088, 0.092),
        new THREE.Vector3(0.056, -0.066, 0.074),
        new THREE.Vector3(0.078, -0.025, 0.046),
      ]);
      const stub = new THREE.Mesh(new THREE.TubeGeometry(jawCurve, 12, 0.0082, 6, false), fadeCapMat);
      stub.scale.set(1.0, 0.9, 0.72);
      headGroup.add(stub);
    }

    if (beardStyle === 'boxed' || beardStyle === 'goatee') {
      const stacheCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.032, -0.036, 0.098),
        new THREE.Vector3(-0.014, -0.027, 0.114),
        new THREE.Vector3(0.0, -0.029, 0.116),
        new THREE.Vector3(0.014, -0.027, 0.114),
        new THREE.Vector3(0.032, -0.036, 0.098),
      ]);
      headGroup.add(new THREE.Mesh(new THREE.TubeGeometry(stacheCurve, 8, 0.0072, 6, false), hairMat));
      const soul = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.022, 0.012), hairMat);
      soul.position.set(0, -0.068, 0.104);
      headGroup.add(soul);
    }
    if (beardStyle === 'goatee') {
      const chin = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), hairMat);
      chin.position.set(0, -0.086, 0.088);
      chin.scale.set(1.05, 0.75, 0.65);
      headGroup.add(chin);
    }
  }

  // Hairstyles (Freeform Twists matching Lagos Mall reference, Coiled Fade, Afro, Braids, Locs, Bun)
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.1135, isHero ? 20 : 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),
    config.hairStyle === 'fade' || config.hairStyle === 'twists' ? fadeCapMat : hairMat,
  );
  hairCap.scale.set(0.92, 1.07, 1.04);
  hairCap.position.set(0, 0.022, -0.006);
  headGroup.add(hairCap);

  if (config.hairStyle === 'fade') {
    if (isHero) {
      if (!sharedCoiledHairHero) sharedCoiledHairHero = buildCoiledHairTopGeo(true);
      if (sharedCoiledHairHero) {
        const curls = new THREE.Mesh(sharedCoiledHairHero, hairMat);
        curls.castShadow = castShadow;
        headGroup.add(curls);
      }
    } else {
      if (!sharedCoiledHairNpc) sharedCoiledHairNpc = buildCoiledHairTopGeo(false);
      if (sharedCoiledHairNpc) {
        headGroup.add(new THREE.Mesh(sharedCoiledHairNpc, hairMat));
      }
    }
  } else if (config.hairStyle === 'afro') {
    const afro = new THREE.Mesh(new THREE.IcosahedronGeometry(0.145, 2), hairMat);
    afro.position.set(0, 0.08, -0.015);
    afro.scale.set(1.08, 0.94, 1.05);
    afro.castShadow = castShadow;
    headGroup.add(afro);
  } else if (config.hairStyle === 'twists') {
    if (isHero) {
      if (!sharedTwistsHero) sharedTwistsHero = buildFreeformTwistsGeo(true);
      if (sharedTwistsHero) {
        const twists = new THREE.Mesh(sharedTwistsHero, hairMat);
        twists.castShadow = castShadow;
        headGroup.add(twists);
      }
    } else {
      if (!sharedTwistsNpc) sharedTwistsNpc = buildFreeformTwistsGeo(false);
      if (sharedTwistsNpc) {
        headGroup.add(new THREE.Mesh(sharedTwistsNpc, hairMat));
      }
    }
  } else if (config.hairStyle === 'braids' || config.hairStyle === 'locs') {
    const count = config.hairStyle === 'locs' ? 14 : 10;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 1.55 + Math.PI * 0.72;
      const strand = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.19, 4, 6), hairMat);
      strand.position.set(Math.sin(ang) * 0.105, -0.04, Math.cos(ang) * 0.108);
      strand.rotation.z = Math.sin(ang) * -0.18;
      strand.rotation.x = Math.cos(ang) * 0.16;
      headGroup.add(strand);
    }
  } else if (config.hairStyle === 'bun') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.066, 12, 10), hairMat);
    bun.position.set(0, 0.142, -0.055);
    headGroup.add(bun);
  }

  // =========================================================================
  // 3. ANATOMICAL ARMS, SLEEVES, RIBBED CUFFS, TATTOOS & MULTI-FINGERED HANDS
  // =========================================================================
  const buildArm = (upperBone: THREE.Bone, foreBone: THREE.Bone, handBone: THREE.Bone, side: -1 | 1) => {
    const isLongSleeve = topStyle === 'bomber_hoodie' || topStyle === 'hoodie' || topStyle === 'jacket';

    // Rounded deltoid shoulder cap
    const delt = new THREE.Mesh(new THREE.SphereGeometry(0.072 * limbGirth, 12, 10), sleeveMat);
    delt.scale.set(1.06, 1.12, 1.02);
    delt.castShadow = castShadow;
    upperBone.add(delt);

    // Tapered muscular upper arm / puffed bomber sleeve with natural cloth wrinkles
    const upperGeo = isLongSleeve
      ? createLoftGeometry(
          [
            { y: -0.285, rx: 0.068 * limbGirth, rz: 0.070 * limbGirth, rippleAmp: 0.005, rippleFreq: 4, ripplePhase: side },
            { y: -0.19, rx: 0.076 * limbGirth, rz: 0.078 * limbGirth, rippleAmp: 0.007, rippleFreq: 5, ripplePhase: 1.4 },
            { y: -0.08, rx: 0.074 * limbGirth, rz: 0.074 * limbGirth, rippleAmp: 0.004 },
            { y: 0.01, rx: 0.069 * limbGirth, rz: 0.068 * limbGirth },
          ],
          isHero ? 14 : 10,
        )
      : createLoftGeometry(
          [
            { y: -0.285, rx: 0.044 * limbGirth, rz: 0.044 * limbGirth },
            { y: -0.18, rx: 0.052 * limbGirth, rz: 0.052 * limbGirth },
            { y: -0.08, rx: 0.058 * limbGirth, rz: 0.056 * limbGirth },
            { y: 0.0, rx: 0.060 * limbGirth, rz: 0.058 * limbGirth },
          ],
          isHero ? 12 : 8,
        );
    const upperMesh = new THREE.Mesh(upperGeo, isLongSleeve ? sleeveMat : skinMat);
    upperMesh.castShadow = castShadow;
    upperBone.add(upperMesh);

    if (!isLongSleeve) {
      // Short shirt / tee sleeve ending mid-bicep
      const shortSleeve = new THREE.Mesh(
        createLoftGeometry(
          [
            { y: -0.16, rx: 0.064 * limbGirth, rz: 0.064 * limbGirth },
            { y: -0.06, rx: 0.069 * limbGirth, rz: 0.068 * limbGirth },
            { y: 0.01, rx: 0.066 * limbGirth, rz: 0.066 * limbGirth },
          ],
          12,
        ),
        sleeveMat,
      );
      shortSleeve.castShadow = castShadow;
      upperBone.add(shortSleeve);
    }

    // Bomber left-arm MA-1 utility zip pocket matching reference!
    if (topStyle === 'bomber_hoodie' && side === 1) {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.095, 0.052), ribKnitMat);
      pocket.position.set(0.072 * limbGirth, -0.125, -0.005);
      const pZip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.075, 0.009), brassZipMat);
      pZip.position.set(0.073 * limbGirth, -0.125, 0.008);
      upperBone.add(pocket, pZip);
    }

    // Natural elbow joint rounding
    const elbow = new THREE.Mesh(
      new THREE.SphereGeometry(isLongSleeve ? 0.064 * limbGirth : 0.043 * limbGirth, 10, 8),
      isLongSleeve ? sleeveMat : skinMat,
    );
    foreBone.add(elbow);

    if (isLongSleeve) {
      // Pushed-up bomber sleeve ending at mid-forearm + ribbed knit cuff + bare muscular lower forearm (reference detail!)
      const sleeveFore = new THREE.Mesh(
        createLoftGeometry(
          [
            { y: -0.125, rx: 0.056 * limbGirth, rz: 0.058 * limbGirth, rippleAmp: 0.006, ripplePhase: 0.7 },
            { y: -0.055, rx: 0.068 * limbGirth, rz: 0.068 * limbGirth, rippleAmp: 0.006, ripplePhase: 1.9 },
            { y: 0.01, rx: 0.064 * limbGirth, rz: 0.064 * limbGirth },
          ],
          isHero ? 14 : 10,
        ),
        sleeveMat,
      );
      sleeveFore.castShadow = castShadow;
      const cuff = new THREE.Mesh(
        createLoftGeometry(
          [
            { y: -0.155, rx: 0.046 * limbGirth, rz: 0.044 * limbGirth },
            { y: -0.118, rx: 0.054 * limbGirth, rz: 0.052 * limbGirth },
          ],
          12,
        ),
        ribKnitMat,
      );
      const bareFore = new THREE.Mesh(
        createLoftGeometry(
          [
            { y: -0.255, rx: 0.029 * limbGirth, rz: 0.023 * limbGirth },
            { y: -0.195, rx: 0.036 * limbGirth, rz: 0.031 * limbGirth },
            { y: -0.135, rx: 0.043 * limbGirth, rz: 0.039 * limbGirth },
          ],
          isHero ? 12 : 8,
        ),
        skinMat,
      );
      bareFore.castShadow = castShadow;
      foreBone.add(sleeveFore, cuff, bareFore);
    } else {
      // Full tapered forearm from elbow to wrist
      const foreMesh = new THREE.Mesh(
        createLoftGeometry(
          [
            { y: -0.255, rx: 0.029 * limbGirth, rz: 0.023 * limbGirth },
            { y: -0.16, rx: 0.038 * limbGirth, rz: 0.034 * limbGirth },
            { y: -0.05, rx: 0.045 * limbGirth, rz: 0.042 * limbGirth },
            { y: 0.0, rx: 0.043 * limbGirth, rz: 0.041 * limbGirth },
          ],
          isHero ? 12 : 8,
        ),
        skinMat,
      );
      foreMesh.castShadow = castShadow;
      foreBone.add(foreMesh);
    }

    // Subtle forearm tattoo ink matching reference
    if (accessories.has('tattoo')) {
      const fTat = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.085), tattooMat);
      fTat.position.set(side * 0.038 * limbGirth, -0.185, 0.015);
      fTat.rotation.y = side * 1.25;
      foreBone.add(fTat);
    }

    // Black tactical chronograph watch on left wrist (+1), sleek dark beaded bracelet on right wrist (-1)
    if (accessories.has('watch')) {
      if (side === 1) {
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.032 * limbGirth, 0.0082, 7, 16), darkMetalMat);
        strap.rotation.x = Math.PI / 2;
        strap.scale.set(1.0, 0.85, 1.0);
        strap.position.set(0, -0.228, 0);
        const caseBody = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.013, 14), darkMetalMat);
        caseBody.rotation.z = Math.PI / 2;
        caseBody.position.set(0.031 * limbGirth, -0.228, 0.002);
        const dial = new THREE.Mesh(
          new THREE.CircleGeometry(0.0155, 12),
          trackMat(new THREE.MeshStandardMaterial({ color: '#0b0e14', metalness: 0.55, roughness: 0.14 })),
        );
        dial.rotation.y = Math.PI / 2;
        dial.position.set(0.038 * limbGirth, -0.228, 0.002);
        foreBone.add(strap, caseBody, dial);
      } else {
        const bracelet = new THREE.Mesh(new THREE.TorusGeometry(0.031 * limbGirth, 0.0058, 7, 14), leatherBlackMat);
        bracelet.rotation.x = Math.PI / 2;
        bracelet.scale.set(1.0, 0.85, 1.0);
        bracelet.position.set(0, -0.228, 0);
        foreBone.add(bracelet);
      }
    }

    // Anatomically sculpted hand with 5 individual curled fingers!
    handBone.add(buildSculptedHand(side, skinMat, castShadow, isHero));
  };

  buildArm(leftArm, leftForearm, leftHand, 1);
  buildArm(rightArm, rightForearm, rightHand, -1);

  // =========================================================================
  // 4. TAPERED LEGS (Distressed Jeans w/ Knee Rips, Cargo, Trousers) + FOOTWEAR
  // =========================================================================
  const buildLeg = (thighBone: THREE.Bone, shinBone: THREE.Bone, footBone: THREE.Bone, side: -1 | 1) => {
    const isCargo = bottomStyle === 'cargo';
    const isTrousers = bottomStyle === 'trousers';
    const thighBase = isCargo ? 1.12 : isTrousers ? 1.06 : 1.0;

    // Anatomical quad / thigh loft
    const thighGeo = createLoftGeometry(
      [
        { y: -0.43, rx: 0.062 * limbGirth * thighBase, rz: 0.064 * limbGirth * thighBase },
        { y: -0.32, rx: 0.072 * limbGirth * thighBase, rz: 0.075 * limbGirth * thighBase, rippleAmp: 0.003 },
        { y: -0.18, rx: 0.086 * limbGirth * thighBase, rz: 0.090 * limbGirth * thighBase, frontScale: 1.06 },
        { y: -0.05, rx: 0.094 * limbGirth * thighBase, rz: 0.096 * limbGirth * thighBase, backScale: 1.1 },
        { y: 0.02, rx: 0.092 * limbGirth * thighBase, rz: 0.094 * limbGirth * thighBase },
      ],
      isHero ? 16 : 10,
      false,
      true,
    );
    const thighMesh = new THREE.Mesh(thighGeo, pantsMat);
    thighMesh.castShadow = castShadow;
    thighBone.add(thighMesh);

    if (isCargo) {
      // Sculpted 3D pleated bellows cargo pocket + beveled buttoned flap
      const pocketGroup = new THREE.Group();
      pocketGroup.position.set(side * 0.088 * limbGirth * thighBase, -0.22, 0.004);
      const mainBag = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.145, 0.118), pantsMat);
      mainBag.castShadow = castShadow;
      const pleatCenter = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.135, 0.020), pantsMat);
      pleatCenter.position.set(side * 0.003, -0.002, 0);
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.040, 0.124), pantsMat);
      flap.position.set(side * 0.004, 0.056, 0);
      const snap = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.006, 8), darkMetalMat);
      snap.rotation.z = Math.PI / 2;
      snap.position.set(side * 0.026, 0.048, 0);
      pocketGroup.add(mainBag, pleatCenter, flap, snap);
      thighBone.add(pocketGroup);
    }

    // Smooth knee bend joint
    const kneeMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.061 * limbGirth * thighBase, 10, 8),
      pantsMat,
    );
    shinBone.add(kneeMesh);

    // Distressed knee rip revealing warm skin & frayed threads
    if (bottomStyle === 'distressed_jeans') {
      const ripDecal = new THREE.Mesh(
        new THREE.PlaneGeometry(0.095, 0.052),
        trackMat(
          new THREE.MeshStandardMaterial({
            map: avTex.denimDistressedAlbedo,
            color: '#c8d6e4',
            roughness: 0.9,
            polygonOffset: true,
            polygonOffsetFactor: -1,
          }),
        ),
      );
      ripDecal.position.set(0, -0.015, 0.061 * limbGirth);
      shinBone.add(ripDecal);
    }

    // Tapered calf / stacked cargo denim loft resting naturally over high-top sneaker collar
    const shinGeo = createLoftGeometry(
      isCargo
        ? [
            { y: -0.365, rx: 0.058 * limbGirth, rz: 0.064 * limbGirth, oz: 0.002, rippleAmp: 0.006, rippleFreq: 6, ripplePhase: 0.3 },
            { y: -0.315, rx: 0.065 * limbGirth, rz: 0.068 * limbGirth, rippleAmp: 0.007, rippleFreq: 5, ripplePhase: 1.4 },
            { y: -0.245, rx: 0.060 * limbGirth, rz: 0.064 * limbGirth, rippleAmp: 0.005, rippleFreq: 5, ripplePhase: 2.1 },
            { y: -0.165, rx: 0.069 * limbGirth * thighBase, rz: 0.072 * limbGirth * thighBase, backScale: 1.1 },
            { y: -0.075, rx: 0.064 * limbGirth * thighBase, rz: 0.066 * limbGirth * thighBase, rippleAmp: 0.004 },
            { y: 0.0, rx: 0.062 * limbGirth * thighBase, rz: 0.064 * limbGirth * thighBase },
          ]
        : [
            { y: -0.40, rx: 0.048 * limbGirth, rz: 0.050 * limbGirth, rippleAmp: 0.004, rippleFreq: 6 },
            { y: -0.31, rx: 0.052 * limbGirth * thighBase, rz: 0.054 * limbGirth * thighBase, rippleAmp: 0.003 },
            { y: -0.19, rx: 0.064 * limbGirth * thighBase, rz: 0.067 * limbGirth * thighBase, backScale: 1.12 },
            { y: -0.08, rx: 0.060 * limbGirth * thighBase, rz: 0.062 * limbGirth * thighBase },
            { y: 0.0, rx: 0.061 * limbGirth * thighBase, rz: 0.063 * limbGirth * thighBase },
          ],
      isHero ? 16 : 10,
      true,
      false,
    );
    const shinMesh = new THREE.Mesh(shinGeo, pantsMat);
    shinMesh.castShadow = castShadow;
    shinBone.add(shinMesh);

    if (isCargo) {
      // Soft gathered hem resting directly over sneaker tongue & ankle collar
      const stackRing = new THREE.Mesh(new THREE.TorusGeometry(0.053 * limbGirth, 0.011, 7, 14), pantsMat);
      stackRing.rotation.x = Math.PI / 2;
      stackRing.position.set(0, -0.352, 0.002);
      shinBone.add(stackRing);
    }

    // Grounded sculpted footwear (sole bottom strictly at y = -0.095 -> world y = 0.000!)
    footBone.add(
      buildFootwear({
        style: footwearStyle,
        shoeColor,
        skinMat,
        leatherBump: avTex.leatherBump,
        sneakerPanelAlbedo: avTex.sneakerPanelAlbedo,
        castShadow,
        disposableMats,
      }),
    );
  };

  buildLeg(leftThigh, leftShin, leftFoot, 1);
  buildLeg(rightThigh, rightShin, rightFoot, -1);

  // =========================================================================
  // 5. ACCESSORIES: Silver Cuban Chain + Crossbody Leather Messenger Bag
  // =========================================================================
  if (accessories.has('chain')) {
    const chainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.078, 0.195, 0.02),
      new THREE.Vector3(-0.062, 0.155, 0.105),
      new THREE.Vector3(0, 0.132, 0.132),
      new THREE.Vector3(0.062, 0.155, 0.105),
      new THREE.Vector3(0.078, 0.195, 0.02),
    ]);
    const chain = new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 18, 0.0082, 8, false), silverMetalMat);
    chest.add(chain);
  }

  if (accessories.has('bag')) {
    // Diagonal thick pebble-leather crossbody strap over LEFT shoulder across chest to RIGHT hip pouch!
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.115 * shoulderW, 0.415, 0.015),   // top of left shoulder
      new THREE.Vector3(0.04 * torsoW, 0.27, 0.158),        // upper chest diagonal
      new THREE.Vector3(-0.10 * torsoW, 0.11, 0.154),       // mid abdomen diagonal
      new THREE.Vector3(-0.215 * torsoW, -0.05, 0.055),     // right hip buckle attachment
      new THREE.Vector3(-0.15 * torsoW, 0.12, -0.150),      // wrapping behind right back
      new THREE.Vector3(0.08 * shoulderW, 0.36, -0.125),    // back over left shoulder
      new THREE.Vector3(0.115 * shoulderW, 0.415, 0.015),
    ]);
    const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 28, 0.016, 6, false), leatherBlackMat);
    strap.scale.set(1.0, 1.0, 1.0);
    strap.castShadow = castShadow;
    spine.add(strap);

    // Sleek leather crossbody messenger bag resting against right hip/thigh
    const bagGroup = new THREE.Group();
    bagGroup.position.set(-0.215 * torsoW, -0.14, 0.01);
    bagGroup.rotation.z = -0.05;
    const bagBody = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.25, 0.21), leatherBlackMat);
    bagBody.castShadow = castShadow;
    const bagFlap = new THREE.Mesh(new THREE.BoxGeometry(0.080, 0.11, 0.215), leatherBlackMat);
    bagFlap.position.set(-0.005, 0.072, 0);
    const bagBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.028, 0.028), darkMetalMat);
    bagBuckle.position.set(-0.044, 0.02, 0);
    bagGroup.add(bagBody, bagFlap, bagBuckle);
    spine.add(bagGroup);
  }

  // =========================================================================
  // 6. ANIMATION MIXER, SMOOTH CROSSFADE & ANTI-SLIDE VELOCITY SYNC
  // =========================================================================
  const mixer = new THREE.AnimationMixer(modelRoot);
  const clips = getSharedAvatarClips();
  const actions: Record<AvatarAnimName, THREE.AnimationAction> = {
    idle: mixer.clipAction(clips.idle),
    walk: mixer.clipAction(clips.walk),
    run: mixer.clipAction(clips.run),
    turn: mixer.clipAction(clips.turn),
    jump: mixer.clipAction(clips.jump),
    sit: mixer.clipAction(clips.sit),
    greet: mixer.clipAction(clips.greet),
    wave: mixer.clipAction(clips.wave),
    dance: mixer.clipAction(clips.dance),
    cheer: mixer.clipAction(clips.cheer),
    interact: mixer.clipAction(clips.interact),
  };

  let currentKey: AvatarAnimName = 'idle';
  actions.idle.play();

  const playClip = (clipName: AvatarAnimName) => {
    if (clipName === currentKey) return;
    const prev = actions[currentKey];
    const next = actions[clipName];
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(0.2).play();
    prev.fadeOut(0.2);
    currentKey = clipName;
  };

  const setState = (speed: number, emote: EmoteType, turnRate = 0) => {
    let nextKey: AvatarAnimName = 'idle';
    if (emote !== 'none' && (speed < 0.8 || emote === 'jump')) {
      nextKey = emote;
    } else if (speed >= 5.6) {
      nextKey = 'run';
    } else if (speed >= 0.42) {
      nextKey = 'walk';
    } else if (Math.abs(turnRate) > 1.8) {
      nextKey = 'turn';
    }

    if (nextKey !== currentKey) {
      playClip(nextKey);
    }

    // Scale walk/run cycle playback speed proportionally to real travel speed so feet don't slide
    if (currentKey === 'walk') {
      actions.walk.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / 4.2, 0.55, 1.45));
    } else if (currentKey === 'run') {
      actions.run.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / 8.5, 0.72, 1.35));
    }
  };

  return {
    root,
    mixer,
    skeleton,
    setState,
    playClip,
    update: (dt: number) => mixer.update(dt),
    dispose: () => {
      mixer.stopAllAction();
      modelRoot.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const g = (obj as THREE.Mesh).geometry;
          if (
            g !== sharedCoiledHairHero &&
            g !== sharedCoiledHairNpc &&
            g !== sharedTwistsHero &&
            g !== sharedTwistsNpc
          ) {
            g.dispose();
          }
        }
      });
      disposableMats.forEach((m) => m.dispose());
      avTex.dispose();
    },
  };
}
