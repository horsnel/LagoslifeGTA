import * as THREE from 'three';

export interface SkyDomeHandle {
  mesh: THREE.Mesh;
  update: (elapsed: number, hourFloat: number, isInterior: boolean) => void;
  dispose: () => void;
}

export function createSkyDome(): SkyDomeHandle {
  const geo = new THREE.SphereGeometry(280, 32, 20);
  const uniforms = {
    uTime: { value: 0 },
    uTopColor: { value: new THREE.Color('#2563eb') },
    uHorizonColor: { value: new THREE.Color('#bae6fd') },
    uSunDir: { value: new THREE.Vector3(0.4, 0.55, -0.7).normalize() },
    uSunColor: { value: new THREE.Color('#fffbeb') },
    uCloudOpacity: { value: 0.72 },
    uNightFactor: { value: 0.0 },
  };

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uCloudOpacity;
      uniform float uNightFactor;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 sky = mix(uHorizonColor, uTopColor, pow(max(h, 0.0001), 0.58));

        // Soft glowing sun disc & atmospheric halo
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        sky += uSunColor * pow(max(sunAmt, 0.0001), 8.0) * 0.25 * (1.0 - uNightFactor);
        sky += uSunColor * smoothstep(0.9965, 0.9992, sunAmt) * 1.4 * (1.0 - uNightFactor);

        // Soft cumulus clouds scrolling gently across upper sky
        if (dir.y > 0.02) {
          vec2 uv = dir.xz / (dir.y + 0.18) * 1.4 + vec2(uTime * 0.008, uTime * 0.003);
          float c = fbm(uv);
          float cloudMask = smoothstep(0.46, 0.72, c) * smoothstep(0.02, 0.25, dir.y);
          vec3 cloudCol = mix(vec3(1.0, 0.99, 0.97), vec3(0.22, 0.27, 0.42), uNightFactor * 0.85);
          sky = mix(sky, cloudCol, cloudMask * uCloudOpacity);
        }

        // Subtle starfield at night
        if (uNightFactor > 0.25 && dir.y > 0.05) {
          float star = smoothstep(0.9965, 0.9995, hash(floor(dir.xz / dir.y * 140.0)));
          sky += vec3(0.95, 0.97, 1.0) * star * (uNightFactor - 0.25) * 1.2;
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  const cTopDay = new THREE.Color('#2563eb');
  const cHorDay = new THREE.Color('#cfe8ff');
  const cTopDusk = new THREE.Color('#312e81');
  const cHorDusk = new THREE.Color('#fb923c');
  const cTopNight = new THREE.Color('#090d1a');
  const cHorNight = new THREE.Color('#1e293b');

  const update = (elapsed: number, hourFloat: number, isInterior: boolean) => {
    mesh.visible = !isInterior;
    if (isInterior) return;
    uniforms.uTime.value = elapsed;

    const sunAngle = ((hourFloat - 6) / 12) * Math.PI;
    const sunElev = Math.sin(sunAngle);
    uniforms.uSunDir.value.set(Math.cos(sunAngle) * 0.7, Math.max(0.08, sunElev * 0.85), -0.65).normalize();

    const nightFactor = THREE.MathUtils.clamp(1 - (sunElev + 0.12) * 1.5, 0, 1);
    const duskFactor = THREE.MathUtils.clamp(1 - Math.abs(sunElev) * 3.2, 0, 1);
    uniforms.uNightFactor.value = nightFactor;
    uniforms.uCloudOpacity.value = THREE.MathUtils.lerp(0.76, 0.25, nightFactor);

    uniforms.uTopColor.value.copy(cTopDay).lerp(cTopNight, nightFactor).lerp(cTopDusk, duskFactor * 0.65);
    uniforms.uHorizonColor.value.copy(cHorDay).lerp(cHorNight, nightFactor).lerp(cHorDusk, duskFactor * 0.85);
  };

  return {
    mesh,
    update,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
