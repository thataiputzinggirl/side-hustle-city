// Day and night: a sky with drifting clouds and a sun, light that warms at golden
// hour and turns purple at dusk, reflections taken from the sky and a skyline,
// and street lamps that really light the cars and people under them at night.
import * as THREE from 'three';
import { DAY_LENGTH } from './config.js';
import { clamp, smooth, mulberry32 } from './util.js';
import { skyNoise } from './textures.js';

// Wider, smoother shadow edges: the average of a 4 by 4 pixel box that slides smoothly,
// so an edge can creep along with the sun without stair-steps crawling over it.
{
  const s = THREE.ShaderChunk.shadowmap_pars_fragment, a = s.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'), b = s.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )');
  if (a > 0 && b > a) {
    THREE.ShaderChunk.shadowmap_pars_fragment = `${s.slice(0, a)}#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
      vec2 sp = shadowCoord.xy * shadowMapSize, sf = fract(sp), s0 = floor(sp) - 1.5; shadow = 0.0;
      for (int j = 0; j < 5; j++) for (int i = 0; i < 5; i++) {
        float wx = i == 0 ? 1.0 - sf.x : i == 4 ? sf.x : 1.0, wy = j == 0 ? 1.0 - sf.y : j == 4 ? sf.y : 1.0;
        shadow += wx * wy * texture2DCompare(shadowMap, (s0 + vec2(float(i), float(j))) / shadowMapSize, shadowCoord.z);
      }
      shadow /= 16.0;
    ${s.slice(b)}`;
  }
}

// Looks keyed by sun elevation. Dusk and twilight follow the purple reference.
const STOPS = [
  { el: -1.0, top: '#070a24', mid: '#121845', hor: '#33306e', sun: '#9fb0ff', sunI: 0.5, sky: '#4a55a0', gnd: '#2a2444', hemiI: 0.75, fog: '#1c1f4a', night: 1, bloom: 0.42, thr: 1.0, tint: '#e4e0ff', sat: 1.12, exp: 1.05, lift: '#05040e', cloud: '#2b2c5c', cover: 0.35 },
  { el: -0.16, top: '#2a1a86', mid: '#6a35b4', hor: '#c0568f', sun: '#b48cff', sunI: 0.5, sky: '#7f5ac8', gnd: '#3a2648', hemiI: 0.85, fog: '#6f3f94', night: 0.95, bloom: 0.45, thr: 1.0, tint: '#efdcff', sat: 1.16, exp: 1.02, lift: '#0a0418', cloud: '#7a3f9a', cover: 0.42 },
  { el: -0.03, top: '#3f27a6', mid: '#9a50cc', hor: '#ff8467', sun: '#ff8f7a', sunI: 0.9, sky: '#a674d8', gnd: '#5a3850', hemiI: 0.85, fog: '#c06a9c', night: 0.6, bloom: 0.42, thr: 1.0, tint: '#f8dcff', sat: 1.18, exp: 1.0, lift: '#0b0418', cloud: '#e0719c', cover: 0.45 },
  { el: 0.07, top: '#3a56b8', mid: '#b884b4', hor: '#ffb277', sun: '#ff9d58', sunI: 3.8, sky: '#c9bcd8', gnd: '#8a6a5a', hemiI: 0.7, fog: '#e6ab92', night: 0.1, bloom: 0.3, thr: 1.1, tint: '#fff0e2', sat: 1.14, exp: 0.98, lift: '#050208', cloud: '#ffd2b0', cover: 0.4 },
  { el: 0.24, top: '#1d56ba', mid: '#4b8adf', hor: '#aecbe8', sun: '#ffe6bf', sunI: 4.9, sky: '#cfdcec', gnd: '#a08f7c', hemiI: 0.85, fog: '#b2cbe4', night: 0, bloom: 0.14, thr: 1.35, tint: '#fffaf2', sat: 1.12, exp: 1.02, lift: '#000000', cloud: '#ffffff', cover: 0.3 },
  { el: 1.0, top: '#164ca8', mid: '#3d7cd6', hor: '#a5c5e6', sun: '#fff4e2', sunI: 5.2, sky: '#d2deec', gnd: '#a08f7c', hemiI: 0.85, fog: '#aac6e2', night: 0, bloom: 0.12, thr: 1.4, tint: '#fffcf6', sat: 1.12, exp: 1.0, lift: '#000000', cloud: '#ffffff', cover: 0.3 },
];
const COLOR_KEYS = ['top', 'mid', 'hor', 'sun', 'sky', 'gnd', 'fog', 'tint', 'lift', 'cloud'];
const NUM_KEYS = ['sunI', 'hemiI', 'night', 'bloom', 'thr', 'sat', 'exp', 'cover'];
STOPS.forEach((s) => COLOR_KEYS.forEach((k) => { s[k] = new THREE.Color(s[k]); }));

function makeSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uCloud: { value: new THREE.Color() }, uCover: { value: 0.3 }, uTime: { value: 0 }, uNoise: { value: skyNoise() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() }, uSunVis: { value: 1 },
    },
    vertexShader: `varying vec3 vDir;
      void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 uTop, uMid, uHor, uSunDir, uSunColor, uCloud; uniform float uSunVis, uCover, uTime; uniform sampler2D uNoise; varying vec3 vDir;
      float puff(vec2 p) { float a = texture2D(uNoise, p).r, b = texture2D(uNoise, p * 2.7 + 0.3).g, w = texture2D(uNoise, p * 0.31 + 0.6).r; return a * 0.62 + b * 0.22 + w * 0.36 - 0.1; }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y, s = max(dot(d, uSunDir), 0.0);
        vec3 c;
        if (h > 0.0) {
          float t = pow(h, 0.55);
          c = mix(uHor, uMid, smoothstep(0.0, 0.42, t));
          c = mix(c, uTop, smoothstep(0.38, 0.95, t));
        } else c = mix(uHor, uHor * 0.7, smoothstep(0.0, 0.2, -h));
        c += uSunColor * uSunVis * (pow(s, 18.0) * 0.28 + pow(s, 3.5) * 0.1);
        float veil = 0.0;
        if (h > 0.015) {
          vec2 p = d.xz / (h + 0.16) * 0.085 + vec2(uTime * 0.0006, uTime * 0.0003);
          float n = puff(p), cut = 0.7 - uCover * 0.42, a = smoothstep(cut, cut + 0.2, n) * smoothstep(0.015, 0.16, h);
          float lit = clamp((n - puff(p + normalize(uSunDir.xz + 0.001) * 0.011)) * 5.0 + 0.62, 0.0, 1.0);
          vec3 cl = mix(mix(uMid, uCloud, 0.35), uCloud, lit) * mix(0.86, 1.12, lit) + uSunColor * pow(s, 8.0) * 0.35 * uSunVis;
          c = mix(c, cl, a * 0.88); veil = a;
        }
        // The sun itself. It is drawn a little below the horizon too, so the water line is what
        // cuts it off as it rises and sets. Low sun is deeper and more orange.
        if (h > -0.03) c += mix(uSunColor * vec3(1.0, 0.62, 0.4) * 7.0, uSunColor * 26.0, smoothstep(0.02, 0.3, uSunDir.y)) * smoothstep(0.99972, 0.99985, s) * (1.0 - veil);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export class DayNight {
  constructor(scene, city, renderer, quality, post) {
    this.scene = scene; this.city = city; this.renderer = renderer; this.post = post;
    this.t = 0.12;
    this.look = {};
    COLOR_KEYS.forEach((k) => { this.look[k] = new THREE.Color(); });
    this.hemi = new THREE.HemisphereLight(0xbad4ff, 0x9a8670, 0.85);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera, low = quality === 'low';
    this.range = low ? 55 : 78;
    sc.left = -this.range; sc.right = this.range; sc.top = this.range; sc.bottom = -this.range; sc.near = 1; sc.far = 520;
    this.mapSize = low ? 1024 : 4096;
    this.sun.shadow.mapSize.set(this.mapSize, this.mapSize);
    this.sun.shadow.bias = -0.00025;
    this.sun.shadow.normalBias = low ? 0.35 : 0.09;
    this.sun.shadow.radius = 1.6;
    scene.add(this.sun, this.sun.target);
    // Sky dome that follows the camera.
    this.skyMat = makeSkyMaterial();
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), this.skyMat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -1;
    this.dome.onBeforeRender = (r, s, cam) => { this.dome.position.copy(cam.position); this.dome.updateMatrixWorld(); this.dome.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, this.dome.matrixWorld); };
    scene.add(this.dome);
    scene.background = null;
    scene.fog = new THREE.Fog(0xffffff, 130, 900);
    // Reflections: a tiny scene with the same sky and a ring of buildings, baked now and then.
    this.envScene = new THREE.Scene();
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), this.skyMat));
    const ground = new THREE.Mesh(new THREE.CircleGeometry(50, 24), new THREE.MeshBasicMaterial({ color: 0x6f6a64 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -1.6;
    this.envGround = ground; this.envScene.add(ground);
    this.envWall = new THREE.MeshBasicMaterial({ color: 0x777777 }); this.envShade = new THREE.MeshBasicMaterial({ color: 0x444444 });
    const rng = mulberry32(5);
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * Math.PI * 2, h = 3 + rng() * rng() * 17, w = 5 + rng() * 5, b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 4), k % 2 ? this.envWall : this.envShade);
      if (k % 6 === 0) continue; // gaps where streets run out to the horizon
      b.position.set(Math.cos(a) * 34, h / 2 - 1.6, Math.sin(a) * 34); b.lookAt(0, b.position.y, 0); this.envScene.add(b);
    }
    // The ocean reflects open sky only, with no buildings in it.
    this.seaScene = new THREE.Scene(); this.seaScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), this.skyMat));
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envTimer = 0;
    this.envEl = 99;
    // Stars.
    const pts = [];
    for (let k = 0; k < 900; k++) {
      const a = rng() * Math.PI * 2, e = 0.1 + rng() * 1.4, rr = 1300;
      pts.push(Math.cos(a) * Math.cos(e) * rr, Math.sin(e) * rr, Math.sin(a) * Math.cos(e) * rr);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.stars = new THREE.Points(g, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.onBeforeRender = (r, s, cam) => this.stars.position.copy(cam.position);
    scene.add(this.stars);
    this.night = 0; this.clock = 0;
    this.sunDir = new THREE.Vector3();
    this.gray = new THREE.Color(); this.right = new THREE.Vector3(); this.up = new THREE.Vector3(); this.focus = new THREE.Vector3(); this.anchor = new THREE.Vector3(); this.gap = new THREE.Vector3();
  }

  // Long day (t 0 to 0.66), shorter night.
  elevation(t) { return t < 0.66 ? Math.sin((t / 0.66) * Math.PI) : -Math.sin(((t - 0.66) / 0.34) * Math.PI); }

  get clockText() {
    const hours = this.t < 0.66 ? 6 + (this.t / 0.66) * 14 : 20 + ((this.t - 0.66) / 0.34) * 10;
    const h24 = Math.floor(hours) % 24, m = Math.floor(((hours % 1) * 60) / 15) * 15;
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${String(m).padStart(2, '0')}${h24 < 12 ? 'am' : 'pm'}`;
  }

  sample(el) {
    let i = 0;
    while (i < STOPS.length - 2 && el > STOPS[i + 1].el) i++;
    const a = STOPS[i], b = STOPS[i + 1], f = clamp((el - a.el) / (b.el - a.el), 0, 1);
    COLOR_KEYS.forEach((k) => this.look[k].copy(a[k]).lerp(b[k], f));
    NUM_KEYS.forEach((k) => { this.look[k] = a[k] + (b[k] - a[k]) * f; });
    return this.look;
  }

  update(dt, fx, fz, player) {
    this.t = (this.t + dt / DAY_LENGTH) % 1;
    this.clock += dt;
    const el = this.elevation(this.t);
    const L = this.sample(el);
    this.night = L.night;
    // Sun travels east to west; below the horizon a cool moon takes over the shadows.
    // The light that casts shadows never drops quite as low as the sun you see, because a sun right
    // on the horizon would throw shadows hundreds of meters long that race across the streets.
    const az = this.t > 0.83 ? 0 : Math.min(1, this.t / 0.66) * Math.PI, up = Math.max(0, el);
    if (el > -0.02) this.sunDir.set(Math.cos(az) * 0.85, Math.sqrt(up * up + 0.0225 * (1 - smooth(0, 0.5, up))), 0.45).normalize();
    else this.sunDir.set(-0.4, 0.75, -0.5).normalize();
    const u = this.skyMat.uniforms;
    u.uTop.value.copy(L.top); u.uMid.value.copy(L.mid); u.uHor.value.copy(L.hor); u.uCloud.value.copy(L.cloud); u.uCover.value = L.cover; u.uTime.value = this.clock;
    u.uSunColor.value.copy(L.sun);
    u.uSunDir.value.set(Math.cos((this.t / 0.66) * Math.PI) * 0.85, el, 0.45).normalize();
    u.uSunVis.value = clamp((el + 0.05) * 8, 0, 1);
    // Center the shadow map ahead of the car, moving it only by whole shadow pixels, measured from where
    // it was last frame. The pixels near the car then stay put while the sun turns, so nothing shimmers.
    const ahead = player ? this.range * 0.5 : 0; this.focus.set(fx + (player ? player.fx * ahead : 0), 0, fz + (player ? player.fz * ahead : 0));
    this.right.set(0, 1, 0).cross(this.sunDir).normalize(); this.up.crossVectors(this.sunDir, this.right);
    const texel = (2 * this.range) / this.mapSize, A = this.anchor, gap = this.gap.subVectors(this.focus, A), a = gap.dot(this.right), b = gap.dot(this.up);
    A.addScaledVector(this.right, Math.round(a / texel) * texel).addScaledVector(this.up, Math.round(b / texel) * texel);
    A.addScaledVector(this.sunDir, -A.y / this.sunDir.y); this.focus.copy(A); // back to street level along the light, which changes nothing in the map
    this.sun.position.copy(this.focus).addScaledVector(this.sunDir, 240);
    this.sun.target.position.copy(this.focus);
    this.sun.color.copy(L.sun);
    // Fade to nothing right at the hand-over, so nobody sees the light change direction.
    const handOver = smooth(0.0, 0.07, Math.abs(el + 0.02)); this.sun.intensity = L.sunI * handOver;
    this.hemi.color.copy(L.sky);
    this.hemi.groundColor.copy(L.gnd);
    this.hemi.intensity = L.hemiI;
    this.scene.fog.color.copy(L.fog);
    this.renderer.toneMappingExposure = L.exp;
    this.starMat.opacity = clamp((L.night - 0.5) * 2, 0, 1) * 0.9;
    this.city.setLighting({ night: L.night, sunDir: this.sunDir, sunOn: handOver });
    if (player) player.setNight(L.night);
    if (this.post) this.post.setLook({ bloom: L.bloom, threshold: L.thr, tint: L.tint, sat: L.sat, lift: L.lift });
    // Refresh reflections when the sky has changed enough.
    this.envTimer -= dt;
    // Around sunrise and sunset the sky changes fast, so it refreshes in much smaller steps.
    const moved = Math.abs(el - this.envEl);
    if (moved > (Math.abs(el) < 0.3 ? 0.0022 : 0.02) || (this.envTimer <= 0 && moved > 0.005)) {
      this.envEl = el; this.envTimer = 2;
      const day = 1 - L.night * 0.8;
      this.envGround.material.color.copy(L.gnd).multiplyScalar(0.75);
      this.envWall.color.copy(L.hor).lerp(L.sun, 0.4).multiplyScalar(0.5 * day); this.envShade.color.copy(L.sky).multiplyScalar(0.22 * day);
      // Reflected skylight is softer and grayer than the sky itself, as it is on a real street.
      const keep = ['uTop', 'uMid', 'uHor'].map((k) => [u[k].value, u[k].value.clone()]), gray = L.night > 0.3 ? 0.15 : 0.5;
      keep.forEach(([v]) => { const l = v.r * 0.3 + v.g * 0.6 + v.b * 0.1; v.lerp(this.gray.setRGB(l * 1.25, l * 1.22, l * 1.15), gray).multiplyScalar(1.15); });
      const old = this.envRT, oldSea = this.seaRT;
      this.envRT = this.pmrem.fromScene(this.envScene, 0.004);
      this.scene.environment = this.envRT.texture;
      keep.forEach(([v, was]) => v.copy(was));
      this.seaRT = this.pmrem.fromScene(this.seaScene, 0.004); this.city.setSea(this.seaRT.texture);
      if (old) old.dispose(); if (oldSea) oldSea.dispose();
    }
  }
}
