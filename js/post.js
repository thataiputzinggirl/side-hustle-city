// The camera's finishing touches for the high graphics setting: soft contact
// shadows in corners, motion blur at speed, bloom on lights, and a film-like
// color grade. The low setting renders straight to the screen.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = `uniform sampler2D tDepth; uniform mat4 uInvProj;
  vec3 viewAt(vec2 uv) { float d = texture2D(tDepth, uv).x; vec4 p = uInvProj * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }`;

const AO = `varying vec2 vUv; uniform vec2 uPx; uniform mat4 uProj; ${DEPTH}
  void main() {
    vec3 P = viewAt(vUv); if (P.z < -140.0) { gl_FragColor = vec4(1.0); return; }
    vec3 r = viewAt(vUv + vec2(uPx.x, 0.0)) - P, l = P - viewAt(vUv - vec2(uPx.x, 0.0)), u = viewAt(vUv + vec2(0.0, uPx.y)) - P, b = P - viewAt(vUv - vec2(0.0, uPx.y));
    vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
    float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831, occ = 0.0;
    const int S = 14;
    for (int i = 0; i < S; i++) {
      float f = (float(i) + 0.5) / float(S), a = n + float(i) * 2.39996, R = (i % 3 == 0 ? 1.9 : 0.55) * mix(1.0, 2.2, clamp(-P.z / 70.0, 0.0, 1.0));
      vec2 o = vec2(cos(a), sin(a)) * sqrt(f) * R * vec2(uProj[0][0], uProj[1][1]) * 0.5 / max(0.5, -P.z);
      vec3 v = viewAt(vUv + o) - P; float d = length(v);
      occ += max(0.0, dot(N, v) / (d + 0.001) - 0.12) * smoothstep(R * 1.5, R * 0.3, d);
    }
    float ao = clamp(1.0 - occ / float(S) * 2.5, 0.0, 1.0);
    gl_FragColor = vec4(mix(ao, 1.0, smoothstep(70.0, 140.0, -P.z)), -P.z / 140.0, 0.0, 1.0);
  }`;
const BLUR = `varying vec2 vUv; uniform sampler2D tAO; uniform vec2 uPx;
  void main() { vec2 c = texture2D(tAO, vUv).xy; float s = 0.0, w = 0.0;
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 t = texture2D(tAO, vUv + vec2(float(x), float(y)) * uPx).xy; float k = exp(-abs(t.y - c.y) * 400.0 / (0.3 + c.y * 14.0)); s += t.x * k; w += k; }
    gl_FragColor = vec4(s / w, c.y, 0.0, 1.0); }`;
// Motion blur works out where each pixel was one frame ago and smears along that path.
// The player's car moves with the camera, so it is masked to stay sharp.
const COMBINE = `varying vec2 vUv; uniform sampler2D tScene, tAO; uniform mat4 uPrev, uInvView; uniform float uBlur; uniform vec4 uCar; uniform float uAO; ${DEPTH}
  float carMask(vec2 p) { vec2 q = abs(p - uCar.xy) / uCar.zw; return smoothstep(1.0, 1.25, max(q.x, q.y)); }
  void main() {
    vec3 c = texture2D(tScene, vUv).rgb;
    if (uBlur > 0.01) {
      vec4 wp = uInvView * vec4(viewAt(vUv), 1.0); vec4 pv = uPrev * wp; vec2 vel = (vUv - (pv.xy / pv.w * 0.5 + 0.5)) * uBlur;
      float len = length(vel); vel *= min(1.0, 0.05 / max(len, 1e-5)) * carMask(vUv);
      if (len > 0.0006) { float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5, w = 1.0;
        for (int i = 1; i < 9; i++) { vec2 q = vUv - vel * ((float(i) + n) / 8.0); float k = 0.06 + carMask(q); c += texture2D(tScene, q).rgb * k; w += k; } c /= w; }
    }
    float ao = texture2D(tAO, vUv).x; float l = dot(c, vec3(0.3, 0.6, 0.1));
    c *= mix(1.0, ao, uAO * (1.0 - 0.45 * smoothstep(0.6, 2.0, l)));
    gl_FragColor = vec4(min(c, vec3(7.0)), 1.0);
  }`;
const GRADE = `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uSat, uVignette, uTime, uContrast; uniform vec3 uTint, uLift; uniform vec2 uPx;
  #include <common>
  uniform float uExp;
  vec3 fitCurve(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
  vec3 aces(vec3 c) { const mat3 I = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777)); const mat3 O = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602)); return saturate(O * fitCurve(I * (c * uExp / 0.6))); }
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  void main() {
    vec3 c = texture2D(tDiffuse, vUv).rgb;
    vec3 n = texture2D(tDiffuse, vUv + vec2(uPx.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(uPx.x, 0.0)).rgb + texture2D(tDiffuse, vUv + vec2(0.0, uPx.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, uPx.y)).rgb;
    c = max(c + clamp((c - n * 0.25) * 0.35, -0.12, 0.12), 0.0); // a touch of lens sharpness
    c = aces(c * uTint); c = pow(c, vec3(1.0 / 2.2));
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, uSat);
    c = mix(c, c * c * (3.0 - 2.0 * c), uContrast) + uLift * (1.0 - l) * (1.0 - l);
    vec2 q = vUv - 0.5; c *= 1.0 - uVignette * dot(q, q) * 1.9;
    c += (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.007;
    gl_FragColor = vec4(c, 1.0);
  }`;

export function createPost(renderer, scene, camera, quality) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  if (quality === 'low') return { render() { renderer.render(scene, camera); }, setSize() {}, setLook() {} };
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  const main = rt(size.x, size.y, { samples: 4, depthBuffer: true }); main.depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType);
  const mixRT = rt(size.x, size.y), aoA = rt(size.x >> 1, size.y >> 1), aoB = rt(size.x >> 1, size.y >> 1);
  const mat = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
  const v2 = () => ({ value: new THREE.Vector2() }), m4 = () => ({ value: new THREE.Matrix4() });
  const ao = mat(AO, { tDepth: { value: main.depthTexture }, uInvProj: m4(), uProj: m4(), uPx: v2() }), blur = mat(BLUR, { tAO: { value: aoA.texture }, uPx: v2() });
  const comb = mat(COMBINE, { tScene: { value: main.texture }, tAO: { value: aoB.texture }, tDepth: { value: main.depthTexture }, uInvProj: m4(), uInvView: m4(), uPrev: m4(), uBlur: { value: 0 }, uCar: { value: new THREE.Vector4(-9, -9, 0.1, 0.1) }, uAO: { value: 1 } });
  const grade = mat(GRADE, { tDiffuse: { value: mixRT.texture }, uSat: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) }, uLift: { value: new THREE.Color(0, 0, 0) }, uContrast: { value: 0.25 }, uVignette: { value: 0.42 }, uTime: { value: 0 }, uPx: v2(), uExp: { value: 1 } });
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.35, 0.6, 0.9);
  bloom.highPassUniforms.smoothWidth.value = 0.9; // glow eases in; a hard cutoff makes lit surfaces flicker
  const quad = new FullScreenQuad(), prev = new THREE.Matrix4(), now = new THREE.Matrix4();
  let first = true;
  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); quad.render(renderer); };
  const resize = () => {
    renderer.getDrawingBufferSize(size); const w = size.x, h = size.y, a = Math.max(1, w >> 1), b = Math.max(1, h >> 1);
    main.setSize(w, h); mixRT.setSize(w, h); aoA.setSize(a, b); aoB.setSize(a, b); bloom.setSize(w, h);
    ao.uniforms.uPx.value.set(1 / a, 1 / b); blur.uniforms.uPx.value.set(1 / a, 1 / b); grade.uniforms.uPx.value.set(1 / w, 1 / h);
  };
  resize();
  return {
    // car: where the player's car sits on screen, or null. blur: 0 to 1.
    render(dt = 0.016, car = null, blurAmount = 0) {
      renderer.setRenderTarget(main); renderer.render(scene, camera);
      const auto = renderer.autoClear; renderer.autoClear = false;
      now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      for (const m of [ao, comb]) m.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
      ao.uniforms.uProj.value.copy(camera.projectionMatrix);
      pass(ao, aoA); pass(blur, aoB);
      comb.uniforms.uInvView.value.copy(camera.matrixWorld); comb.uniforms.uPrev.value.copy(first ? now : prev);
      comb.uniforms.uBlur.value = blurAmount * Math.min(1.6, 0.016 / Math.max(dt, 0.004)); // the same smear at any frame rate
      if (car) comb.uniforms.uCar.value.copy(car); else comb.uniforms.uCar.value.set(-9, -9, 0.1, 0.1);
      pass(comb, mixRT); prev.copy(now); first = false;
      bloom.render(renderer, null, mixRT, dt, false);
      grade.uniforms.uTime.value += dt; grade.uniforms.uExp.value = renderer.toneMappingExposure;
      pass(grade, null);
      renderer.autoClear = auto;
    },
    setSize() { resize(); },
    // Bloom and grade follow the time of day: subtle in sun, strong at dusk and night.
    setLook({ bloom: strength, threshold, tint, sat, lift }) {
      bloom.strength = strength; bloom.threshold = threshold;
      grade.uniforms.uTint.value.copy(tint); grade.uniforms.uSat.value = sat; grade.uniforms.uLift.value.copy(lift);
    },
  };
}
