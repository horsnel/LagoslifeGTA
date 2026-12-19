import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { AvatarConfig } from '../shared/world.ts';
import { createRiggedAvatar, type AvatarAnimName, type RiggedAvatarInstance } from '../game/AvatarRig.ts';
import { detectWebGLSupport } from '../game/webglProbe.ts';

type CameraPreset = 'front' | 'side' | 'back' | 'face';

const CAMERA_PRESETS: Record<CameraPreset, { yaw: number; pitch: number; dist: number; targetY: number }> = {
  front: { yaw: 0.0, pitch: 0.05, dist: 2.85, targetY: 0.96 },
  side: { yaw: Math.PI * 0.5, pitch: 0.04, dist: 2.85, targetY: 0.96 },
  back: { yaw: Math.PI, pitch: 0.06, dist: 2.85, targetY: 0.96 },
  face: { yaw: 0.14, pitch: 0.03, dist: 0.92, targetY: 1.66 },
};

const ANIM_BUTTONS: Array<{ id: AvatarAnimName; label: string }> = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'run', label: 'Run' },
  { id: 'jump', label: 'Jump' },
  { id: 'sit', label: 'Sit' },
  { id: 'greet', label: 'Greet' },
  { id: 'wave', label: 'Wave' },
  { id: 'dance', label: 'Dance' },
];

export function AvatarPreview({ avatar }: { avatar: AvatarConfig }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<RiggedAvatarInstance | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);

  const [fallback, setFallback] = useState(false);
  const [viewPreset, setViewPreset] = useState<CameraPreset>('front');
  const [activeAnim, setActiveAnim] = useState<AvatarAnimName>('idle');

  const orbitRef = useRef({
    yaw: CAMERA_PRESETS.front.yaw,
    pitch: CAMERA_PRESETS.front.pitch,
    dist: CAMERA_PRESETS.front.dist,
    targetY: CAMERA_PRESETS.front.targetY,
    goalYaw: CAMERA_PRESETS.front.yaw,
    goalPitch: CAMERA_PRESETS.front.pitch,
    goalDist: CAMERA_PRESETS.front.dist,
    goalTargetY: CAMERA_PRESETS.front.targetY,
    dragging: false,
    autoSpin: false,
    lastX: 0,
    lastY: 0,
  });

  const activeAnimRef = useRef<AvatarAnimName>('idle');

  useEffect(() => {
    const preset = CAMERA_PRESETS[viewPreset];
    orbitRef.current.goalYaw = preset.yaw;
    orbitRef.current.goalPitch = preset.pitch;
    orbitRef.current.goalDist = preset.dist;
    orbitRef.current.goalTargetY = preset.targetY;
  }, [viewPreset]);

  useEffect(() => {
    activeAnimRef.current = activeAnim;
    rigRef.current?.playClip(activeAnim);
  }, [activeAnim]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const support = detectWebGLSupport();
    if (!support.supported) {
      setFallback(true);
      return;
    }

    let disposed = false;
    let frameId = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let envTex: THREE.Texture | null = null;
    let resizeObserver: ResizeObserver | null = null;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (!disposed) setFallback(true);
    };

    try {
      const isSoftwareGl = support.isSoftwareGl;
      const w = el.clientWidth || 320;
      const h = el.clientHeight || 340;
      renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, alpha: true, powerPreference: 'high-performance' });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
      el.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      sceneRef.current = scene;

      const pmrem = new THREE.PMREMGenerator(renderer);
      envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(36, w / h, 0.08, 25);

      // 3-point warm/cool/rim studio lighting to separate dark hair & charcoal jacket from backdrop
      const hemi = new THREE.HemisphereLight('#d6eaff', '#302822', 0.85);
      const key = new THREE.DirectionalLight('#fff2df', 2.05);
      key.position.set(2.4, 3.8, 3.2);
      key.castShadow = !isSoftwareGl;
      key.shadow.mapSize.set(512, 512);
      key.shadow.camera.near = 0.5;
      key.shadow.camera.far = 12;
      key.shadow.camera.left = -1.6;
      key.shadow.camera.right = 1.6;
      key.shadow.camera.top = 2.6;
      key.shadow.camera.bottom = -0.5;
      key.shadow.bias = -0.0005;

      const fill = new THREE.DirectionalLight('#b9dcff', 0.85);
      fill.position.set(-2.6, 1.9, 1.4);

      const rim = new THREE.DirectionalLight('#ffd7a8', 1.55);
      rim.position.set(-1.1, 2.8, -3.2);

      // Subtle grounded studio turntable plinth
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.78, 0.08, 36),
        new THREE.MeshStandardMaterial({ color: '#1f2228', roughness: 0.48, metalness: 0.25 }),
      );
      ped.position.y = -0.04;
      ped.receiveShadow = true;

      const pedRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.012, 8, 42),
        new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.35, metalness: 0.6 }),
      );
      pedRing.rotation.x = Math.PI / 2;
      pedRing.position.y = 0.001;

      scene.add(hemi, key, fill, rim, ped, pedRing);

      const initRig = createRiggedAvatar(avatar, undefined, !isSoftwareGl, undefined, 'hero');
      initRig.playClip(activeAnimRef.current);
      scene.add(initRig.root);
      rigRef.current = initRig;

      // Orbit & Zoom controls
      const dom = renderer.domElement;
      const onPointerDown = (e: PointerEvent) => {
        orbitRef.current.dragging = true;
        orbitRef.current.autoSpin = false;
        orbitRef.current.lastX = e.clientX;
        orbitRef.current.lastY = e.clientY;
        dom.setPointerCapture?.(e.pointerId);
      };
      const onPointerMove = (e: PointerEvent) => {
        if (!orbitRef.current.dragging) return;
        const dx = e.clientX - orbitRef.current.lastX;
        const dy = e.clientY - orbitRef.current.lastY;
        orbitRef.current.lastX = e.clientX;
        orbitRef.current.lastY = e.clientY;
        orbitRef.current.goalYaw -= dx * 0.011;
        orbitRef.current.goalPitch = THREE.MathUtils.clamp(orbitRef.current.goalPitch + dy * 0.007, -0.22, 0.55);
      };
      const onPointerUp = (e: PointerEvent) => {
        orbitRef.current.dragging = false;
        dom.releasePointerCapture?.(e.pointerId);
      };
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        orbitRef.current.goalDist = THREE.MathUtils.clamp(orbitRef.current.goalDist + e.deltaY * 0.0022, 0.78, 4.2);
      };

      dom.style.cursor = 'grab';
      dom.addEventListener('pointerdown', onPointerDown);
      dom.addEventListener('pointermove', onPointerMove);
      dom.addEventListener('pointerup', onPointerUp);
      dom.addEventListener('pointercancel', onPointerUp);
      dom.addEventListener('wheel', onWheel, { passive: false });

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          if (!renderer || disposed) return;
          const nw = el.clientWidth || 320;
          const nh = el.clientHeight || 340;
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh);
        });
        resizeObserver.observe(el);
      }

      const clock = new THREE.Clock();
      const activeRenderer = renderer;

      const afterDraw = (cb: () => void) => {
        const gl = activeRenderer.getContext() as WebGL2RenderingContext;
        if (!gl || gl.isContextLost() || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 120);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!sync) {
          frameId = window.setTimeout(cb, 120);
          return;
        }
        gl.flush();
        const poll = () => {
          if (disposed || gl.isContextLost()) return;
          const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const tick = () => {
        if (disposed) return;
        const dt = Math.min(0.08, clock.getDelta() || 0.016);
        const o = orbitRef.current;
        if (o.autoSpin && !o.dragging) {
          o.goalYaw += dt * 0.4;
        }
        const lerp = 1 - Math.exp(-10 * dt);
        o.yaw += (o.goalYaw - o.yaw) * lerp;
        o.pitch += (o.goalPitch - o.pitch) * lerp;
        o.dist += (o.goalDist - o.dist) * lerp;
        o.targetY += (o.goalTargetY - o.targetY) * lerp;

        camera.position.set(
          Math.sin(o.yaw) * Math.cos(o.pitch) * o.dist,
          o.targetY + Math.sin(o.pitch) * o.dist,
          Math.cos(o.yaw) * Math.cos(o.pitch) * o.dist,
        );
        camera.lookAt(0, o.targetY, 0);

        rigRef.current?.update(dt);
        activeRenderer.render(scene, camera);

        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
      };
      tick();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver?.disconnect();
        dom.removeEventListener('pointerdown', onPointerDown);
        dom.removeEventListener('pointermove', onPointerMove);
        dom.removeEventListener('pointerup', onPointerUp);
        dom.removeEventListener('pointercancel', onPointerUp);
        dom.removeEventListener('wheel', onWheel);
        dom.removeEventListener('webglcontextlost', onContextLost, false);
        rigRef.current?.dispose();
        rigRef.current = null;
        sceneRef.current = null;
        envTex?.dispose();
        renderer?.dispose();
        if (dom.parentNode === el) el.removeChild(dom);
      };
    } catch (err) {
      console.warn('AvatarPreview WebGL fallback:', err);
      setFallback(true);
      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver?.disconnect();
        rigRef.current?.dispose();
        rigRef.current = null;
        sceneRef.current = null;
        envTex?.dispose();
        renderer?.dispose();
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      rigRef.current.dispose();
    }
    const rig = createRiggedAvatar(avatar, undefined, true, undefined, 'hero');
    rig.playClip(activeAnimRef.current);
    scene.add(rig.root);
    rigRef.current = rig;
  }, [avatar]);

  if (fallback) {
    return (
      <div className="w-full h-80 sm:h-96 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col items-center justify-center gap-3 p-4">
        <div className="flex flex-col items-center">
          <div className="w-14 h-14 rounded-full border-2 border-zinc-700" style={{ backgroundColor: avatar.skinTone }} />
          <div
            className="w-20 h-20 rounded-t-2xl -mt-1 border border-zinc-700 flex items-center justify-center text-[10px] font-bold text-white uppercase tracking-wider text-center px-1"
            style={{ backgroundColor: avatar.outerColor || avatar.shirtColor }}
          >
            {(avatar.topStyle || avatar.outfit || 'bomber').replace('_', ' ')}
          </div>
          <div className="w-16 h-16 rounded-b-lg border border-zinc-700" style={{ backgroundColor: avatar.pantsColor }} />
        </div>
        <div className="text-[11px] text-zinc-400 capitalize">
          {avatar.hairStyle} · {(avatar.topStyle || avatar.outfit || 'bomber').replace('_', ' ')}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative rounded-xl border border-zinc-800 bg-[radial-gradient(circle_at_50%_38%,#2a2e38_0%,#15171c_62%,#0c0d10_100%)] overflow-hidden">
        <div ref={mountRef} className="w-full h-72 sm:h-80 touch-none" />

        {/* Quick Camera Viewpoints */}
        <div className="absolute top-2 left-2 flex gap-1">
          {(['front', 'side', 'back', 'face'] as CameraPreset[]).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setViewPreset(preset)}
              className={`px-2 py-1 text-[10px] font-semibold uppercase tracking-wider rounded border cursor-pointer transition-colors ${
                viewPreset === preset
                  ? 'bg-amber-500 text-zinc-950 border-amber-400'
                  : 'bg-zinc-950/85 text-zinc-300 border-zinc-700 hover:border-zinc-500'
              }`}
            >
              {preset}
            </button>
          ))}
        </div>

        <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-zinc-950/80 border border-zinc-800 text-[10px] text-zinc-400 pointer-events-none">
          Drag to rotate · Scroll to zoom
        </div>
      </div>

      {/* Live Animation Preview Selector */}
      <div className="flex flex-wrap gap-1">
        {ANIM_BUTTONS.map((btn) => (
          <button
            key={btn.id}
            type="button"
            onClick={() => setActiveAnim(btn.id)}
            className={`px-2 py-1 text-[11px] font-medium rounded border cursor-pointer transition-colors ${
              activeAnim === btn.id
                ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
            }`}
          >
            {btn.label}
          </button>
        ))}
      </div>
    </div>
  );
}
