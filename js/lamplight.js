// Street lamp light for the High graphics setting. Instead of a handful of real lights that
// hop from lamp to lamp as you drive (which made buildings flash), every lamp's glow is worked
// out once into a map of the whole city, and walls, streets, cars and people read their light
// from it. It never moves, so nothing can blink.
import * as THREE from 'three';

const SIZE = 1024, SPAN = 560, REACH = 24, HIGH = 8.1; // map pixels, meters covered, lamp reach, lamp height
export const uLampNight = { value: 0 };
const uLampMap = { value: null };

function bake(spots) {
  const dx = new Float32Array(SIZE * SIZE), dz = new Float32Array(SIZE * SIZE), sum = new Float32Array(SIZE * SIZE), cell = SPAN / SIZE, r = Math.ceil(REACH / cell);
  for (const s of spots) {
    const lx = s.x + Math.sin(s.rot) * 2.15, lz = s.z + Math.cos(s.rot) * 2.15, ci = Math.floor((lx + SPAN / 2) / cell), cj = Math.floor((lz + SPAN / 2) / cell);
    for (let j = Math.max(0, cj - r); j <= Math.min(SIZE - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(SIZE - 1, ci + r); i++) {
      const ox = lx - ((i + 0.5) * cell - SPAN / 2), oz = lz - ((j + 0.5) * cell - SPAN / 2), d = Math.hypot(ox, oz, HIGH);
      const cone = THREE.MathUtils.smoothstep(HIGH / d, 0.33, 0.99), edge = Math.max(0, 1 - (d / (REACH + 1)) ** 4) ** 2, f = 11 * d ** -1.1 * cone * edge;
      if (f <= 0) continue;
      const k = j * SIZE + i; sum[k] += f; dx[k] += ox * f; dz[k] += oz * f;
    }
  }
  const data = new Uint16Array(SIZE * SIZE * 4), half = THREE.DataUtils.toHalfFloat;
  for (let k = 0; k < sum.length; k++) { const w = sum[k] || 1; data[k * 4] = half(dx[k] / w); data[k * 4 + 1] = half(dz[k] / w); data[k * 4 + 2] = half(sum[k]); data[k * 4 + 3] = half(1); }
  const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

// Teach every lit material in the scene to read the lamp map.
export function applyLampLight(scene, spots) {
  uLampMap.value = bake(spots);
  const done = new Set();
  scene.traverse((o) => {
    for (const m of [o.material].flat()) {
      if (!m || !m.isMeshStandardMaterial || done.has(m)) continue;
      done.add(m);
      const was = m.onBeforeCompile, key = m.customProgramCacheKey();
      m.customProgramCacheKey = () => `${key}|lamplight`;
      m.onBeforeCompile = function (sh, renderer) {
        was.call(this, sh, renderer);
        sh.uniforms.uLampMap = uLampMap; sh.uniforms.uLampNight = uLampNight;
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uLampMap; uniform float uLampNight;')
          .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
          if (uLampNight > 0.001) {
            vec3 lw = cameraPosition - transpose(mat3(viewMatrix)) * vViewPosition; vec3 lm = texture2D(uLampMap, lw.xz / ${SPAN.toFixed(1)} + 0.5).xyz;
            IncidentLight lampL; lampL.visible = true; lampL.direction = normalize(mat3(viewMatrix) * vec3(lm.x, max(0.6, ${HIGH} - lw.y), lm.y));
            lampL.color = vec3(1.0, 0.584, 0.254) * lm.z * uLampNight * smoothstep(8.0, 4.8, lw.y);
            RE_Direct(lampL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          }`);
      };
      m.needsUpdate = true;
    }
  });
}
