// Day and night: a gradient sky with a sun, light that warms at golden hour and
// turns purple at dusk, reflections taken from the sky, and lamps at night.
import * as THREE from 'three';
import { DAY_LENGTH } from './config.js';
import { clamp } from './util.js';

// Looks keyed by sun elevation. Dusk and twilight follow the purple reference.
const STOPS = [
  { el: -1.0, top: '#04061a', mid: '#0b1134', hor: '#1a2050', sun: '#8ea2ff', sunI: 0.35, sky: '#3a4483', gnd: '#191730', hemiI: 0.45, fog: '#11173a', night: 1, bloom: 0.75, thr: 0.78, tint: '#c9c8ff', sat: 1.08, exp: 1.0 },
  { el: -0.16, top: '#1f1460', mid: '#55309a', hor: '#a64f8c', sun: '#b48cff', sunI: 0.35, sky: '#7d55c2', gnd: '#30203f', hemiI: 0.6, fog: '#55327f', night: 0.95, bloom: 0.75, thr: 0.78, tint: '#e2c8ff', sat: 1.12, exp: 1.0 },
  { el: -0.03, top: '#5a30a8', mid: '#ac6dc7', hor: '#f0857e', sun: '#ff8f8a', sunI: 0.7, sky: '#b27ad2', gnd: '#5a3850', hemiI: 0.8, fog: '#b46fa8', night: 0.6, bloom: 0.65, thr: 0.8, tint: '#f6d6ff', sat: 1.15, exp: 1.0 },
  { el: 0.07, top: '#3e56b4', mid: '#c98aa8', hor: '#ffb27a', sun: '#ffab6b', sunI: 2.4, sky: '#c9b2e0', gnd: '#8a6a5a', hemiI: 0.8, fog: '#e2a690', night: 0.12, bloom: 0.45, thr: 0.86, tint: '#ffeedd', sat: 1.12, exp: 1.0 },
  { el: 0.22, top: '#2f62c8', mid: '#6d9de6', hor: '#bcd6ef', sun: '#fff0d6', sunI: 3.2, sky: '#bad4ff', gnd: '#9a8670', hemiI: 0.85, fog: '#b9d0e8', night: 0, bloom: 0.22, thr: 0.95, tint: '#fff8ef', sat: 1.12, exp: 1.0 },
  { el: 1.0, top: '#285bc6', mid: '#5f95e6', hor: '#b5d2f0', sun: '#ffffff', sunI: 3.4, sky: '#b5d2ff', gnd: '#9a8670', hemiI: 0.85, fog: '#b5cde8', night: 0, bloom: 0.2, thr: 0.95, tint: '#fffaf2', sat: 1.1, exp: 1.0 },
];
const COLOR_KEYS = ['top', 'mid', 'hor', 'sun', 'sky', 'gnd', 'fog', 'tint'];
const NUM_KEYS = ['sunI', 'hemiI', 'night', 'bloom', 'thr', 'sat', 'exp'];
STOPS.forEach((s) => COLOR_KEYS.forEach((k) => { s[k] = new THREE.Color(s[k]); }));

function makeSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() }, uSunVis: { value: 1 },
    },
    vertexShader: `varying vec3 vDir;
      void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 uTop, uMid, uHor, uSunDir, uSunColor; uniform float uSunVis; varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 c;
        if (h > 0.0) {
          float t = pow(h, 0.5);
          c = mix(uHor, uMid, smoothstep(0.0, 0.45, t));
          c = mix(c, uTop, smoothstep(0.45, 1.0, t));
        } else {
          c = mix(uHor, uHor * 0.7, smoothstep(0.0, 0.2, -h));
        }
        float s = max(dot(d, uSunDir), 0.0);
        c += uSunColor * uSunVis * (pow(s, 1400.0) * 30.0 + pow(s, 24.0) * 0.35 + pow(s, 4.0) * 0.12);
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
    const sc = this.sun.shadow.camera;
    const r = quality === 'low' ? 60 : 85;
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = 500;
    const ms = quality === 'low' ? 1024 : 4096;
    this.sun.shadow.mapSize.set(ms, ms);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.35;
    scene.add(this.sun, this.sun.target);
    // Sky dome that follows the camera.
    this.skyMat = makeSkyMaterial();
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), this.skyMat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -1;
    this.dome.onBeforeRender = (r, s, cam) => this.dome.position.copy(cam.position);
    scene.add(this.dome);
    scene.background = null;
    scene.fog = new THREE.Fog(0xffffff, 160, 760);
    // Reflections: a tiny scene with the same sky, baked into an environment map now and then.
    this.envScene = new THREE.Scene();
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), this.skyMat));
    const ground = new THREE.Mesh(new THREE.CircleGeometry(50, 24), new THREE.MeshBasicMaterial({ color: 0x6f6a64 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -2;
    this.envGround = ground;
    this.envScene.add(ground);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envTimer = 0;
    this.envEl = 99;
    // Stars.
    const pts = [];
    for (let k = 0; k < 600; k++) {
      const a = Math.random() * Math.PI * 2, e = 0.1 + Math.random() * 1.4, rr = 1300;
      pts.push(Math.cos(a) * Math.cos(e) * rr, Math.sin(e) * rr, Math.sin(a) * Math.cos(e) * rr);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.stars = new THREE.Points(g, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.onBeforeRender = (r, s, cam) => this.stars.position.copy(cam.position);
    scene.add(this.stars);
    this.night = 0;
    this.sunDir = new THREE.Vector3();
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
    const el = this.elevation(this.t);
    const L = this.sample(el);
    this.night = L.night;
    // Sun travels east to west; below the horizon a cool moon takes over the shadows.
    const az = (this.t / 0.66) * Math.PI;
    if (el > -0.02) this.sunDir.set(Math.cos(az) * 0.85, Math.max(0.06, el), 0.45).normalize();
    else this.sunDir.set(-0.4, 0.75, -0.5).normalize();
    const u = this.skyMat.uniforms;
    u.uTop.value.copy(L.top); u.uMid.value.copy(L.mid); u.uHor.value.copy(L.hor);
    u.uSunColor.value.copy(L.sun);
    u.uSunDir.value.set(Math.cos(az) * 0.85, el, 0.45).normalize();
    u.uSunVis.value = clamp((el + 0.05) * 8, 0, 1);
    this.sun.position.set(fx + this.sunDir.x * 200, this.sunDir.y * 200, fz + this.sunDir.z * 200);
    this.sun.target.position.set(fx, 0, fz);
    this.sun.color.copy(L.sun);
    this.sun.intensity = L.sunI;
    this.hemi.color.copy(L.sky);
    this.hemi.groundColor.copy(L.gnd);
    this.hemi.intensity = L.hemiI;
    this.scene.fog.color.copy(L.fog);
    this.renderer.toneMappingExposure = L.exp;
    this.starMat.opacity = clamp((L.night - 0.5) * 2, 0, 1) * 0.9;
    this.city.setLighting({ night: L.night, sky: L.mid, fog: L.fog });
    if (player) player.setNight(L.night);
    if (this.post) this.post.setLook({ bloom: L.bloom, threshold: L.thr, tint: L.tint, sat: L.sat });
    // Refresh reflections when the sky has changed enough.
    this.envTimer -= dt;
    if (Math.abs(el - this.envEl) > 0.03 || (this.envTimer <= 0 && Math.abs(el - this.envEl) > 0.005)) {
      this.envEl = el; this.envTimer = 2;
      this.envGround.material.color.copy(L.gnd).multiplyScalar(0.8);
      const old = this.envRT;
      this.envRT = this.pmrem.fromScene(this.envScene, 0.02);
      this.scene.environment = this.envRT.texture;
      if (old) old.dispose();
    }
  }
}
