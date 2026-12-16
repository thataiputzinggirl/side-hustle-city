// Cars built entirely from code. Each body is lofted: a plan-view outline is
// swept from sill to shoulder with real wheel arches, then closed with a hood,
// deck and a separate cabin. Lamps, glass, trim and seams are patches that
// follow the curve of the bodywork. Shapes are cached, so copies are cheap.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { box, cyl, merge, paint, clamp, lerp, smooth } from './util.js';
import { plate, glow, headlamps, taillamps, rearGlass, truckSide, policeLivery } from './textures.js';

// L length, W width, wb wheelbase, wr wheel radius, top: shoulder height along the car as [z, y],
// cab: cabin corners, seen from the side. lamps: which lamp design to use.
const TYPES = {
  sedan: { L: 4.72, W: 1.86, wb: 2.8, wr: 0.345, sill: 0.23, bowF: 0.2, bowR: 0.13, rcF: 0.3, rcR: 0.22, lean: 0.12, crease: 0.8, round: 0.07, crown: 0.05,
    top: [[2.36, 0.7], [2.1, 0.79], [1.4, 0.9], [0.9, 0.95], [-0.4, 0.97], [-1.6, 1.0], [-2.2, 0.99], [-2.36, 0.96]],
    cab: { cf: 1.12, rf: 0.28, rb: -0.92, cb: -1.72, y: 0.93, roof: 1.45, hb: 0.79, hr: 0.6 }, doors: 2, lamps: 0, tail: [0.36, 0.98, 0.76, 0.92], head: [0.4, 0.98, 0.57, 0.72], rim: 'alloy' },
  old: { L: 4.75, W: 1.8, wb: 2.75, wr: 0.335, sill: 0.25, bowF: 0.07, bowR: 0.06, rcF: 0.1, rcR: 0.1, lean: 0.05, crease: 0.82, round: 0.045, crown: 0.025,
    top: [[2.37, 0.8], [2.2, 0.84], [1.2, 0.89], [0.8, 0.91], [-0.6, 0.92], [-1.6, 0.94], [-2.25, 0.93], [-2.37, 0.91]],
    cab: { cf: 0.95, rf: 0.32, rb: -0.95, cb: -1.4, y: 0.89, roof: 1.41, hb: 0.77, hr: 0.64 }, doors: 2, lamps: 1, tail: [0.42, 0.9, 0.62, 0.81], head: [0.42, 0.88, 0.58, 0.75], rim: 'steel', chromeBumper: true },
  coupe: { L: 4.5, W: 1.9, wb: 2.68, wr: 0.36, sill: 0.2, bowF: 0.26, bowR: 0.17, rcF: 0.34, rcR: 0.28, lean: 0.16, crease: 0.8, round: 0.08, crown: 0.05,
    top: [[2.25, 0.63], [2.0, 0.73], [1.35, 0.86], [0.6, 0.89], [-0.5, 0.9], [-1.3, 0.95], [-2.05, 0.96], [-2.25, 0.93]],
    cab: { cf: 0.88, rf: -0.02, rb: -0.85, cb: -1.85, y: 0.87, roof: 1.32, hb: 0.79, hr: 0.57 }, doors: 1, lamps: 2, tail: [0.12, 0.84, 0.76, 0.88], head: [0.46, 1.04, 0.54, 0.66], rim: 'sport' },
  hatch: { L: 3.98, W: 1.78, wb: 2.52, wr: 0.325, sill: 0.23, bowF: 0.22, bowR: 0.1, rcF: 0.3, rcR: 0.18, lean: 0.12, crease: 0.82, round: 0.07, crown: 0.05,
    top: [[1.99, 0.74], [1.75, 0.83], [1.25, 0.93], [0.8, 0.97], [-0.6, 1.0], [-1.6, 1.02], [-1.99, 1.02]],
    cab: { cf: 1.1, rf: 0.36, rb: -1.5, cb: -1.93, y: 0.96, roof: 1.5, hb: 0.76, hr: 0.6 }, doors: 2, lamps: 0, tail: [0.46, 0.86, 0.78, 0.97], head: [0.36, 0.94, 0.62, 0.78], rim: 'alloy' },
  suv: { L: 4.62, W: 1.92, wb: 2.85, wr: 0.42, sill: 0.4, bowF: 0.03, bowR: 0.02, rcF: 0.09, rcR: 0.07, lean: 0.015, crease: 1.02, round: 0.05, crown: 0.02,
    top: [[2.31, 1.15], [2.2, 1.18], [1.2, 1.2], [0.8, 1.21], [-1, 1.21], [-2.31, 1.21]],
    cab: { cf: 0.98, rf: 0.72, rb: -2.16, cb: -2.25, y: 1.18, roof: 1.95, hb: 0.86, hr: 0.78 }, doors: 2, lamps: 3, tail: [0.62, 0.86, 0.6, 0.86], head: [0.5, 0.86, 0.78, 1.06], rim: 'sport', flares: true, boxy: true },
  sports: { L: 4.62, W: 2.04, wb: 2.7, wr: 0.36, sill: 0.16, bowF: 0.34, bowR: 0.1, rcF: 0.34, rcR: 0.16, lean: 0.3, crease: 0.78, round: 0.06, crown: -0.055,
    top: [[2.31, 0.5], [2.0, 0.65], [1.35, 0.83], [0.7, 0.8], [-0.5, 0.84], [-1.35, 0.95], [-2.1, 0.94], [-2.31, 0.9]],
    cab: { cf: 1.12, rf: -0.1, rb: -0.62, cb: -1.95, y: 0.77, roof: 1.14, hb: 0.76, hr: 0.5 }, doors: 1, lamps: 2, tail: [0.34, 0.95, 0.68, 0.83], head: [0.5, 1.08, 0.5, 0.6], rim: 'sport', wide: true, supercar: true },
  convertible: { L: 4.55, W: 1.78, wb: 2.6, wr: 0.33, sill: 0.24, bowF: 0.09, bowR: 0.07, rcF: 0.12, rcR: 0.12, lean: 0.06, crease: 0.8, round: 0.05, crown: 0.035,
    top: [[2.27, 0.79], [2.1, 0.83], [1.2, 0.9], [0.8, 0.92], [-0.6, 0.92], [-1.5, 0.94], [-2.15, 0.93], [-2.27, 0.91]],
    cab: { cf: 0.86, rf: 0.28, rb: 0, cb: -1.22, y: 0.9, roof: 1.36, hb: 0.76, hr: 0.64 }, doors: 1, lamps: 1, tail: [0.36, 0.9, 0.62, 0.8], head: [0.4, 0.86, 0.58, 0.75], rim: 'alloy', open: true },
};

// ---------- Materials ----------
const uDirt = { value: 1 };
const paintCache = new Map();
function paintMat(color, rust) {
  const key = color + (rust ? 'r' : '');
  if (paintCache.has(key)) return paintCache.get(key);
  const c = new THREE.Color(color), hsl = {}; c.getHSL(hsl);
  const light = hsl.l > 0.8;
  const m = new THREE.MeshPhysicalMaterial({
    color, roughness: rust ? 0.62 : 0.42, metalness: rust ? 0.1 : light ? 0.05 : 0.45, clearcoat: rust ? 0.12 : 1, clearcoatRoughness: rust ? 0.5 : 0.035, envMapIntensity: 1.15,
  });
  // Road dust low on the panels, and real rust on the first car.
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDirt = uDirt;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vObj; uniform float uDirt; float dCover;
      float ch(vec3 p) { p = fract(p * vec3(0.1031, 0.103, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float cn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(ch(i), ch(i + vec3(1,0,0)), f.x), mix(ch(i + vec3(0,1,0)), ch(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(ch(i + vec3(0,0,1)), ch(i + vec3(1,0,1)), f.x), mix(ch(i + vec3(0,1,1)), ch(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float n = cn(vObj * 9.0) * 0.6 + cn(vObj * 31.0) * 0.4;
          dCover = (1.0 - smoothstep(0.18, 0.62, vObj.y + n * 0.16)) * 0.5 * uDirt;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.17, 0.14), dCover);
          ${rust ? `float big = cn(vObj * 2.3 + 7.0) * 0.62 + cn(vObj * 8.0) * 0.26 + cn(vObj * 34.0) * 0.12;
          float edge = big + (1.0 - smoothstep(0.25, 0.75, vObj.y)) * 0.16;
          float r = smoothstep(0.585, 0.63, edge);
          diffuseColor.rgb *= 0.82 + 0.3 * cn(vObj * 4.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.16, 0.055, 0.02), vec3(0.36, 0.14, 0.045), cn(vObj * 46.0)), r);
          dCover = max(dCover, r);` : ''}
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.9, dCover);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - dCover;')
      .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>')
      .replace('material.clearcoat = clearcoat;', 'material.clearcoat = clearcoat * (1.0 - dCover);');
  };
  m.customProgramCacheKey = () => (rust ? 'car-rust' : 'car-paint');
  paintCache.set(key, m);
  return m;
}

const lampMat = (tex) => new THREE.MeshPhysicalMaterial({ map: tex.map, emissiveMap: tex.glow, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.25, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02 });
export const CAR_MATS = {
  glass: new THREE.MeshPhysicalMaterial({ color: 0x0b0f13, roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 1.9, specularIntensity: 1 }),
  rear: new THREE.MeshPhysicalMaterial({ map: rearGlass(), roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 1.6 }),
  clear: new THREE.MeshPhysicalMaterial({ color: 0x9fb4b8, roughness: 0.03, transparent: true, opacity: 0.2, clearcoat: 1, envMapIntensity: 2, side: THREE.DoubleSide, depthWrite: false }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.13, metalness: 1, envMapIntensity: 1.3 }),
  rim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.9 }),
  black: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05, side: THREE.DoubleSide }),
  tire: new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.93 }),
  cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66 }),
  head: lampMat(headlamps()),
  tail: lampMat(taillamps()),
  tailBrake: lampMat(taillamps()),
  livery: new THREE.MeshStandardMaterial({ map: policeLivery(), emissiveMap: policeLivery(), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.35, metalness: 0.05 }),
  plate: new THREE.MeshStandardMaterial({ map: plate(), roughness: 0.4, metalness: 0.2 }),
  shadow: new THREE.MeshBasicMaterial({ map: glow(), color: 0x000000, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }),
  beam: new THREE.MeshBasicMaterial({ map: glow(), color: 0xfff0d6, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 }),
};

// Night makes every car's lamps brighter, which the bloom turns into a glow.
let nightNow = 0;
export function setCarNight(n) {
  nightNow = n;
  CAR_MATS.head.emissiveIntensity = 0.35 + n * 2.6;
  CAR_MATS.tail.emissiveIntensity = 0.1 + n * 1.5;
  CAR_MATS.tailBrake.emissiveIntensity = 2.6 + n * 2.6;
  CAR_MATS.beam.opacity = n * 0.1;
  CAR_MATS.livery.emissiveIntensity = n * 0.22; // reflective lettering
}

// ---------- Lofted bodywork ----------
function curveY(pts, z) {
  if (z >= pts[0][0]) return pts[0][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [z0, y0] = pts[i], [z1, y1] = pts[i + 1];
    if (z <= z0 && z >= z1) {
      const s = (a, b) => (a && b ? (b[1] - a[1]) / (b[0] - a[0]) : 0), m = (y1 - y0) / (z1 - z0);
      const m0 = i ? (s(pts[i - 1], pts[i]) + m) / 2 : m, m1 = i < pts.length - 2 ? (s(pts[i + 1], pts[i + 2]) + m) / 2 : m;
      const h = z1 - z0, t = (z - z0) / h, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m1;
    }
  }
  return pts[pts.length - 1][1];
}

class Body {
  constructor(t, fine) {
    this.t = t;
    const hw = t.W / 2, hl = t.L / 2, pts = [], add = (x, z) => pts.push({ x, z });
    const nf = fine ? 8 : 5, nc = fine ? 9 : 5;
    // Right half of the outline, seen from above: nose, corner, side, corner, tail.
    const zf = (x) => hl - t.bowF * Math.pow(x / hw, 2), zr = (x) => -hl + t.bowR * Math.pow(x / hw, 2);
    for (let i = 0; i < nf; i++) { const x = ((hw - t.rcF) * i) / nf; add(x, zf(x)); }
    const cF = zf(hw - t.rcF) - t.rcF, cR = zr(hw - t.rcR) + t.rcR;
    for (let i = 0; i <= nc; i++) { const a = ((i / nc) * Math.PI) / 2; add(hw - t.rcF + t.rcF * Math.sin(a), cF + t.rcF * Math.cos(a)); }
    const R = (this.R = t.wr + (t.boxy ? 0.085 : 0.055)), h = t.wb / 2, step = fine ? 0.1 : 0.2, zs = [];
    const drop = Math.sqrt(Math.max(0.01, R * R - (t.wr - t.sill) * (t.wr - t.sill)));
    this.drop = drop;
    for (const c of [h, -h]) {
      const n = fine ? 18 : 10;
      for (let i = 0; i <= n; i++) zs.push(c + Math.cos((i / n) * Math.PI) * (drop - 0.001));
      zs.push(c + drop + 0.004, c - drop - 0.004);
    }
    for (let z = cF - step; z > cR + step * 0.5; z -= step) if (Math.abs(Math.abs(z) - h) > drop + 0.03) zs.push(z);
    if (t.open) zs.push(t.cab.cf - 0.22, t.cab.cb);
    zs.filter((z) => z < cF - 0.01 && z > cR + 0.01).sort((a, b) => b - a).forEach((z) => add(hw - 0.02 * Math.pow(Math.abs(z) / hl, 3), z));
    for (let i = nc; i >= 0; i--) { const a = ((i / nc) * Math.PI) / 2; add(hw - t.rcR + t.rcR * Math.sin(a), cR - t.rcR * Math.cos(a)); }
    for (let i = nf - 1; i >= 0; i--) { const x = ((hw - t.rcR) * i) / nf; add(x, zr(x)); }
    // Outward normals and distance along the outline.
    let s = 0;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      p.nx = -tz; p.nz = tx;
      if (i === 0) { p.nx = 0; p.nz = 1; } if (i === pts.length - 1) { p.nx = 0; p.nz = -1; }
      if (i) s += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      p.s = s;
    });
    this.pts = pts; this.len = s; this.cF = cF; this.cR = cR;
  }

  bottom(z, nz) {
    const t = this.t, h = t.wb / 2;
    for (const c of [h, -h]) { const d = Math.abs(z - c); if (d < this.drop + 0.001) return t.wr + Math.sqrt(Math.max(0, this.R * this.R - d * d)); }
    return t.sill + Math.max(0, Math.abs(nz) - 0.2) * 0.03;
  }
  top(z) { return curveY(this.t.top, z); }

  // How far the skin sits inside the outline at height y.
  inset(y, z, nz) {
    const t = this.t, ya = t.wr + this.R;
    let side = y < t.crease ? Math.pow(Math.max(0, t.crease - y), 1.7) * (t.boxy ? 0.03 : 0.2) : (y - t.crease) * (t.boxy ? 0.04 : 0.34) + 0.004;
    if (!t.boxy) side += 0.012 * Math.exp(-Math.pow((y - (t.crease - 0.17)) / 0.06, 2)); // a scooped line along the doors
    for (const c of [t.wb / 2, -t.wb / 2]) { // arches swell outward
      const r = Math.hypot(z - c, y - t.wr);
      side -= (t.supercar ? 0.05 : t.boxy ? 0 : 0.022) * Math.exp(-Math.pow((r - this.R) / 0.13, 2)) * smooth(ya + 0.3, ya - 0.1, y);
    }
    const lo = t.sill + 0.1, hi = t.sill + 0.34;
    let end = y < lo ? (lo - y) * 0.45 : y < hi ? 0 : 0.028 + (y - hi) * t.lean * 1.9;
    if (nz < 0) end = y < lo ? (lo - y) * 0.6 : y < hi ? 0 : 0.03 + (y - hi) * t.lean * 0.5;
    const k = smooth(0.15, 0.85, Math.abs(nz));
    return lerp(side, end, k);
  }

  at(s) { // point on the outline at distance s from the nose
    const p = this.pts; s = clamp(s, 0, this.len);
    let i = 1; while (i < p.length - 1 && p[i].s < s) i++;
    const a = p[i - 1], b = p[i], f = (s - a.s) / (b.s - a.s || 1);
    const nx = lerp(a.nx, b.nx, f), nz = lerp(a.nz, b.nz, f), l = Math.hypot(nx, nz) || 1;
    return { x: lerp(a.x, b.x, f), z: lerp(a.z, b.z, f), nx: nx / l, nz: nz / l };
  }
  sAtZ(z) { const p = this.pts; for (let i = 1; i < p.length; i++) if (p[i].x > this.t.W * 0.4 && p[i].z <= z) { const a = p[i - 1], b = p[i]; return lerp(a.s, b.s, clamp((a.z - z) / (a.z - b.z || 1), 0, 1)); } return this.len; }
  skin(s, y, off, side) {
    const p = this.at(s), t = this.t, yt = this.top(p.z), rs = t.round;
    let ins = this.inset(Math.min(y, yt), p.z, p.nz) - off;
    if (y > yt - rs) { const u = clamp((y - (yt - rs)) / rs, 0, 1); ins += rs * (1 - Math.sqrt(Math.max(0, 1 - u * u))); }
    return [(p.x - p.nx * ins) * side, y, p.z - p.nz * ins];
  }
  // The curved top surface: hood, deck and shoulders.
  lidY(x, z) { const t = this.t, xe = t.W / 2 - t.round - 0.03, f = clamp(Math.abs(x) / xe, 0, 1); return this.top(z) + t.crown * (1 - f * f) + (z > t.cab.cf && !t.boxy ? 0.014 * smooth(0.62, 0.5, f) : 0); }

  shell(fine) {
    const t = this.t, pos = [], idx = [], rows = [], P = this.pts, m = P.length, full = [];
    for (let i = 0; i < m; i++) full.push([P[i], 1]);
    for (let i = m - 2; i > 0; i--) full.push([P[i], -1]);
    const ring = full.length, rs = t.round, lows = fine ? 5 : 3, mids = fine ? 5 : 3, rnd = fine ? 4 : 2;
    const ym = t.wr + this.R + 0.02;
    for (let j = 0; j <= lows + mids + rnd; j++) rows.push(j);
    for (const j of rows) for (const [p, side] of full) {
      const yb = this.bottom(p.z, p.nz), yt = this.top(p.z), yk = Math.min(ym, yt - rs - 0.03);
      let y, extra = 0;
      if (j <= lows) y = lerp(yb, Math.max(yk, yb + 0.005), j / lows);
      else if (j <= lows + mids) y = lerp(Math.max(yk, yb + 0.005), yt - rs, (j - lows) / mids);
      else { const a = (((j - lows - mids) / rnd) * Math.PI) / 2; y = yt - rs + rs * Math.sin(a); extra = rs * (1 - Math.cos(a)); }
      const ins = this.inset(y, p.z, p.nz) + extra;
      pos.push((p.x - p.nx * ins) * side, y, p.z - p.nz * ins);
    }
    const nr = rows.length;
    for (let j = 0; j < nr - 1; j++) for (let i = 0; i < ring; i++) {
      const a = j * ring + i, b = j * ring + ((i + 1) % ring), c = a + ring, d = b + ring;
      idx.push(a, b, c, b, d, c);
    }
    // Close the top from the right edge to the left edge, leaving a cockpit hole in open cars.
    const fr = fine ? [1, 0.93, 0.86, 0.72, 0.55, 0.3, 0] : [1, 0.86, 0.5, 0], nx = fr.length * 2 - 1, top = (nr - 1) * ring, lid = [];
    for (let i = 0; i < m; i++) {
      const R = top + i, L = i === 0 || i === m - 1 ? R : top + ring - i, x1 = pos[R * 3], z = pos[R * 3 + 2], row = [];
      for (let k = 0; k < nx; k++) {
        const f = k < fr.length ? fr[k] : -fr[nx - 1 - k];
        if (k === 0) row.push(R); else if (k === nx - 1) row.push(L);
        else { row.push(pos.length / 3); pos.push(x1 * f, this.lidY(x1 * f, z) + 0.002 * (1 - Math.abs(f)), z); }
      }
      lid.push(row);
    }
    const hole = t.open ? [t.cab.cb - 0.001, t.cab.cf - 0.219] : null;
    for (let i = 0; i < m - 1; i++) for (let k = 0; k < nx - 1; k++) {
      const a = lid[i][k], b = lid[i][k + 1], c = lid[i + 1][k], d = lid[i + 1][k + 1];
      if (hole) { const zm = (pos[a * 3 + 2] + pos[c * 3 + 2]) / 2, f = (Math.abs(k < fr.length ? fr[k] : fr[nx - 1 - k]) + Math.abs(k + 1 < fr.length ? fr[k + 1] : fr[nx - 2 - k])) / 2; if (zm > hole[0] && zm < hole[1] && f < 0.86) continue; }
      idx.push(a, c, b, b, c, d);
    }
    return finish(pos, idx);
  }

  // A patch that hugs the bodywork between two distances along the outline. Right and left copies.
  patch(s0, s1, y0, y1, off, o = {}) {
    const { nu = 6, nv = 2, both = true, uv = null, trim = null } = o, out = [];
    for (const side of both ? [1, -1] : [1]) {
      const pos = [], idx = [], tex = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, s = lerp(s0, s1, u);
        const ya = typeof y0 === 'function' ? y0(u) : y0, yb = typeof y1 === 'function' ? y1(u) : y1;
        pos.push(...this.skin(s, lerp(ya, yb, v), off, side));
        const uu = trim === 'flip' || (trim === 'text' && side < 0) ? 1 - u : u; // 'text' reads left to right on both sides
        tex.push(uv ? lerp(uv[0], uv[1], uu) : u, uv ? lerp(uv[2], uv[3], v) : v);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
        if (side > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
      }
      const n = this.at((s0 + s1) / 2); out.push(finish(pos, idx, tex, [n.nx * side, 0, n.nz]));
    }
    return out;
  }
  // A centered patch across the nose (end = 1) or tail (end = -1).
  face(end, halfW, y0, y1, off, o = {}) {
    const { nu = 10, nv = 2, uv = [0, 1, 0, 1] } = o, pos = [], idx = [], tex = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, x = lerp(-halfW, halfW, u) * end, s = end > 0 ? Math.abs(x) : this.len - Math.abs(x);
      pos.push(...this.skin(s, lerp(y0, y1, j / nv), off, x < 0 ? -1 : 1));
      tex.push(lerp(uv[0], uv[1], u), lerp(uv[2], uv[3], j / nv));
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    return finish(pos, idx, tex, [0, 0, end]);
  }
}

// Build a surface and make sure it faces outward: dir is the way it should face.
function finish(pos, idx, uv, dir) {
  if (dir) {
    let sum = 0;
    for (let i = 0; i < idx.length; i += 3) {
      const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      sum += nx * dir[0] + ny * dir[1] + nz * dir[2];
    }
    if (sum < 0) for (let i = 0; i < idx.length; i += 3) { const k = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = k; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv || new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// The cabin: a tapered shell in body color, with windows laid on top.
class Cabin {
  constructor(c, t) { this.c = c; this.t = t; this.bowF = t.boxy ? 0.03 : 0.16; this.bowR = t.boxy ? 0.02 : 0.12; }
  hw(v) { const c = this.c; return lerp(c.hb, c.hr, v) + Math.sin(v * Math.PI) * (this.t.boxy ? 0 : 0.025); }
  y(v) { const c = this.c; return lerp(c.y, c.roof, v); }
  zf(v, f = 0) { return lerp(this.c.cf, this.c.rf, v) - this.bowF * f * f; }
  zr(v, f = 0) { return lerp(this.c.cb, this.c.rb, v) + this.bowR * f * f; }
  shell(fine) {
    const pos = [], idx = [], nf = fine ? 5 : 3, ns = fine ? 6 : 3, nv = fine ? 6 : 3, nr = fine ? 3 : 2, r = this.t.boxy ? 0.06 : 0.085, half = [];
    for (let i = 0; i <= nf; i++) half.push(['f', (i / nf) * 0.94]);
    half.push(['cf', 0.5]);
    for (let i = 0; i <= ns; i++) half.push(['s', i / ns]);
    half.push(['cr', 0.5]);
    for (let i = nf; i >= 0; i--) half.push(['r', (i / nf) * 0.94]);
    const m = half.length, full = [...half.map((h) => [h, 1]), ...half.slice(1, -1).reverse().map((h) => [h, -1])], ring = full.length;
    const H = this.c.roof - this.c.y, pt = (kind, f, v) => {
      const w = this.hw(v);
      if (kind === 'f') return [w * f, this.zf(v, f)];
      if (kind === 'r') return [w * f, this.zr(v, f)];
      if (kind === 'cf') return [w * 0.985, this.zf(v, 1) - 0.025];
      if (kind === 'cr') return [w * 0.985, this.zr(v, 1) + 0.025];
      return [w, lerp(this.zf(v, 1) - 0.07, this.zr(v, 1) + 0.07, f)];
    };
    const rows = [];
    for (let j = 0; j <= nv; j++) rows.push([(j / nv) * (1 - r / H), 0]);
    for (let j = 1; j <= nr; j++) { const a = ((j / nr) * Math.PI) / 2; rows.push([1 - (r / H) * (1 - Math.sin(a)), r * (1 - Math.cos(a))]); }
    for (const [v, inn] of rows) for (const [[kind, f], side] of full) {
      let [x, z] = pt(kind, f, v);
      const cz = (this.zf(1) + this.zr(1)) / 2, l = Math.max(0.2, Math.abs(z - cz));
      x -= inn * Math.min(1, x / 0.3); z -= Math.sign(z - cz) * inn * (kind === 's' ? Math.max(0, Math.abs(f - 0.5) * 2) : 1) * Math.min(1, l);
      pos.push(x * side, this.y(v), z);
    }
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < ring; i++) { const a = j * ring + i, b = j * ring + ((i + 1) % ring), c = a + ring, d = b + ring; idx.push(a, b, c, b, d, c); }
    const top = (rows.length - 1) * ring, rowsL = [], nx = 4;
    for (let i = 0; i < m; i++) {
      const R = top + i, L = i === 0 || i === m - 1 ? R : top + ring - i, x1 = pos[R * 3], z = pos[R * 3 + 2], row = [R];
      for (let k = 1; k < nx; k++) { const f = 1 - (2 * k) / nx, e = Math.min(1, Math.min(Math.abs(z - this.zf(1)), Math.abs(z - this.zr(1))) / 0.4 + 0.2); row.push(pos.length / 3); pos.push(x1 * f, this.c.roof + 0.035 * (1 - f * f) * e, z); }
      row.push(L); rowsL.push(row);
    }
    for (let i = 0; i < m - 1; i++) for (let k = 0; k < nx; k++) { const a = rowsL[i][k], b = rowsL[i][k + 1], c = rowsL[i + 1][k], d = rowsL[i + 1][k + 1]; idx.push(a, c, b, b, c, d); }
    return finish(pos, idx);
  }
  // Windows on the front (1) or back (-1), given as fractions of the width and height.
  end(dir, f, v0, v1, off) {
    const pos = [], idx = [], uv = [], nu = 8, nv = 3, c = this.c, H = c.roof - c.y, D = dir > 0 ? c.cf - c.rf : c.rb - c.cb, l = Math.hypot(H, D);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const v = lerp(v0, v1, j / nv), u = lerp(-f, f, i / nu) * dir, x = this.hw(v) * u, z = dir > 0 ? this.zf(v, u) : this.zr(v, u);
      pos.push(x, this.y(v) + (off * D) / l, z + (dir * off * H) / l); uv.push(i / nu, j / nv);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, cc = a + nu + 1, d = cc + 1; idx.push(a, b, cc, b, d, cc); }
    return finish(pos, idx, uv);
  }
  // Side windows between two lines that may lean: za and zb are functions of height.
  side(za, zb, v0, v1, off) {
    return [1, -1].map((side) => {
      const pos = [], idx = [], nv = 4;
      for (let j = 0; j <= nv; j++) { const v = lerp(v0, v1, j / nv); for (const z of [za(v), zb(v)]) pos.push((this.hw(v) + off) * side, this.y(v), z); }
      for (let j = 0; j < nv; j++) { const a = j * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d); }
      return finish(pos, idx, null, [side, 0, 0]);
    });
  }
}

// ---------- Wheels ----------
const wheelCache = {};
function wheelGeo(kind, fine) {
  const key = kind + fine;
  if (wheelCache[key]) return wheelCache[key];
  // Radius 1 and half-width 0.36 pointing along x; the outer face is at +x.
  const seg = fine ? 40 : 18, w = 0.34, prof = [[0.69, -w], [0.86, -w * 1.02], [0.965, -w * 0.9], [1, -w * 0.7], [1, -0.16], [0.975, -0.15], [0.975, -0.12], [1, -0.11], [1, 0.11], [0.975, 0.12], [0.975, 0.15], [1, 0.16], [1, w * 0.7], [0.965, w * 0.9], [0.86, w * 1.02], [0.69, w]];
  const use = fine ? prof : [prof[0], prof[1], prof[3], prof[12], prof[14], prof[15]];
  const tire = new THREE.LatheGeometry(use.map(([a, b]) => new THREE.Vector2(a, b)), seg); tire.rotateZ(-Math.PI / 2);
  const parts = [], dark = kind === 'sport' ? 0x26282c : 0xc9ced4, lip = kind === 'sport' ? 0x55585e : 0xe6e9ee;
  const barrel = new THREE.LatheGeometry([[0.71, w], [0.7, w * 0.86], [0.62, w * 0.7], [0.62, -w]].map(([a, b]) => new THREE.Vector2(a, b)), seg); barrel.rotateZ(-Math.PI / 2);
  const bi = barrel.index.array; for (let i = 0; i < bi.length; i += 3) { const k = bi[i]; bi[i] = bi[i + 1]; bi[i + 1] = k; } barrel.computeVertexNormals();
  parts.push(paint(barrel, lip));
  const disc = new THREE.CylinderGeometry(0.5, 0.5, 0.04, fine ? 28 : 12); disc.rotateZ(Math.PI / 2); disc.translate(w * 0.05, 0, 0); parts.push(paint(disc, 0x7d8085));
  const back = new THREE.CircleGeometry(0.66, fine ? 28 : 12); back.rotateY(Math.PI / 2); back.translate(-w * 0.2, 0, 0); parts.push(paint(back, 0x0c0d0e));
  if (kind === 'steel') {
    const dish = new THREE.LatheGeometry([[0.02, 0.8], [0.2, 0.8], [0.26, 0.55], [0.5, 0.5], [0.63, 0.72]].map(([a, b]) => new THREE.Vector2(a, w * b)), seg); dish.rotateZ(-Math.PI / 2); const di = dish.index.array; for (let i = 0; i < di.length; i += 3) { const k = di[i]; di[i] = di[i + 1]; di[i + 1] = k; } dish.computeVertexNormals(); parts.push(paint(dish, 0x8b8f94));
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, h = new THREE.CircleGeometry(0.055, 8); h.rotateY(Math.PI / 2); h.translate(w * 0.56, Math.cos(a) * 0.42, Math.sin(a) * 0.42); parts.push(paint(h, 0x101112)); }
  } else {
    const n = kind === 'sport' ? 10 : 5;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, s = new THREE.Shape(), w0 = kind === 'sport' ? 0.05 : 0.11, w1 = kind === 'sport' ? 0.035 : 0.075;
      s.moveTo(-w0, 0.08); s.lineTo(-w1, 0.64); s.lineTo(w1, 0.64); s.lineTo(w0, 0.08); s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: fine, bevelSize: 0.012, bevelThickness: 0.02, bevelSegments: 1 });
      g.rotateY(Math.PI / 2); g.translate(w * 0.5, 0, 0);
      const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + 0.1 * Math.max(0, 0.3 - p.getY(i)));
      g.rotateX(a); g.computeVertexNormals(); parts.push(paint(g, dark));
    }
    const hub = new THREE.CylinderGeometry(0.11, 0.14, 0.12, 16); hub.rotateZ(-Math.PI / 2); hub.translate(w * 0.66, 0, 0); parts.push(paint(hub, lip));
    const cal = new THREE.BoxGeometry(0.1, 0.3, 0.16); cal.translate(w * 0.12, 0, 0.44); if (kind === 'sport') parts.push(paint(cal, 0xb01818));
  }
  return (wheelCache[key] = { tire, rim: merge(parts) });
}

// Every traffic wheel lives in a few instanced meshes, so they can all spin and steer cheaply.
export class WheelBank {
  constructor(scene, max) {
    this.sets = {};
    for (const kind of ['alloy', 'sport', 'steel']) {
      const g = wheelGeo(kind, false), tire = new THREE.InstancedMesh(g.tire, CAR_MATS.tire, max), rim = new THREE.InstancedMesh(g.rim, CAR_MATS.rim, max);
      for (const m of [tire, rim]) { m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
      tire.castShadow = true;
      this.sets[kind] = { tire, rim };
    }
    this.m = new THREE.Matrix4(); this.a = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.p = new THREE.Vector3(); this.s = new THREE.Vector3();
  }
  register(car, ud) {
    const set = this.sets[ud.rim];
    car.wheelSlots = ud.spots.map((sp) => ({ ...sp, slot: set.tire.count++, set })); set.rim.count = set.tire.count;
    car.wr = ud.wr;
  }
  place(car) {
    this.a.makeRotationY(car.h).setPosition(car.x, 0, car.z);
    for (const w of car.wheelSlots) {
      const flip = w.x < 0;
      this.e.set((car.spin / car.wr) * (flip ? -1 : 1), (flip ? Math.PI : 0) + (w.z > 0 ? car.turn : 0), 0);
      this.m.compose(this.p.set(w.x, car.wr, w.z), this.q.setFromEuler(this.e), this.s.set(car.wr * w.w, car.wr, car.wr)).premultiply(this.a);
      w.set.tire.setMatrixAt(w.slot, this.m); w.set.rim.setMatrixAt(w.slot, this.m);
    }
  }
  commit() { for (const k in this.sets) { this.sets[k].tire.instanceMatrix.needsUpdate = true; this.sets[k].rim.instanceMatrix.needsUpdate = true; } }
}

// ---------- Putting a car together ----------
const at = (g, x, y, z) => { g.translate(x, y, z); return g; };
const rbox = (w, h, d, r, x, y, z, hex) => paint(at(new RoundedBoxGeometry(w, h, d, 3, r), x, y, z), hex);
function ribbon(points, width, hex) { // thin flat strip on a surface, following points
  const pos = [], idx = [];
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
    for (const s of [-1, 1]) pos.push(p[0] + (dz / l) * s * width * 0.5, p[1], p[2] - (dx / l) * s * width * 0.5);
    if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
  });
  return paint(finish(pos, idx), hex);
}

const modelCache = new Map();
function model(type, fine, flags) {
  const key = [type, fine, flags.police, flags.taxi].join();
  if (modelCache.has(key)) return modelCache.get(key);
  const t = TYPES[type], B = new Body(t, fine), C = new Cabin(t.cab, t), c = t.cab, hw = t.W / 2, hl = t.L / 2;
  const P = { body: [], glass: [], rear: [], clear: [], chrome: [], black: [], cloth: [], head: [], tail: [], plate: [], roof: [], white: [], livery: [] };
  const K = (g, hex = 0x0d0e10) => P.black.push(paint(g, hex)), dim = (list, hex) => list.forEach((g) => K(g, hex));
  P.body.push(B.shell(fine));
  K(new THREE.BoxGeometry(t.W - 0.5, 0.44, t.L - 0.34).translate(0, t.sill + 0.2, 0), 0x050506);
  const open = t.open;

  // Cabin and windows.
  if (!open) {
    (flags.police ? P.white : P.body).push(C.shell(fine)); // police cars get a white roof
    K(C.end(1, 0.95, -0.02, 0.955, 0.006)); P.glass.push(C.end(1, 0.91, 0.03, 0.91, 0.012));
    if (type === 'suv') { K(C.end(-1, 0.8, 0.12, 0.88, 0.006)); P.rear.push(C.end(-1, 0.74, 0.17, 0.83, 0.012)); }
    else { K(C.end(-1, 0.93, 0.0, 0.94, 0.006)); P.rear.push(C.end(-1, 0.88, 0.05, 0.9, 0.012)); }
    const A = (v) => C.zf(v, 1) - (t.boxy ? 0.1 : 0.13) - 0.05 * v, Cc = (v) => C.zr(v, 1) + (type === 'suv' ? 0.14 : type === 'hatch' ? 0.3 : type === 'sports' ? 0.62 : 0.34) - 0.06 * v;
    const zB = (c.rf + c.rb) / 2 + (t.doors === 1 ? -0.28 : 0.12), v1 = 0.865;
    dim(C.side((v) => A(v) + 0.03, (v) => Cc(v) - 0.03, 0.0, v1 + 0.035, 0.004));
    P.glass.push(...C.side(A, () => zB + 0.045, 0.045, v1, 0.01), ...C.side(() => zB - 0.045, Cc, 0.045, v1, 0.01));
    if (type === 'suv') dim(C.side(() => -1.22, () => -1.32, 0.04, v1, 0.012));
    if (!t.supercar) for (const side of [1, -1]) { // bright strip under the windows
      const pts = []; for (let i = 0; i <= 8; i++) { const z = lerp(c.cf - 0.1, c.cb + 0.28, i / 8); pts.push([side * (C.hw(0) + 0.018), c.y + 0.012, z]); } const g = ribbon(pts, 0.022, 0xffffff); (type === 'old' || type === 'sedan' ? P.chrome : P.black).push(type === 'old' || type === 'sedan' ? g : paint(g, 0x0d0e10));
    }
    for (const sx of [-0.28, 0.22]) K(new THREE.BoxGeometry(0.5, 0.012, 0.02).rotateZ(0.06).rotateX(-0.7).translate(sx, C.y(0.05) + 0.03, C.zf(0.05, 0.3) + 0.035)); // wipers
    if (type !== 'old' && type !== 'suv') { const fin = new THREE.ConeGeometry(0.05, 0.07, 8); fin.scale(0.45, 1, 1.7); P.body.push(fin.toNonIndexed().translate(0, c.roof + 0.05, c.rb + 0.16)); }
  } else cockpit(P, t, B, C, K, fine);

  // Lamps wrap around the corners.
  const cell = (i) => [i / 5 + 0.004, (i + 1) / 5 - 0.004], flat = [0.89, 0.91, 0.4, 0.6]; // the fifth cell is one plain color
  const [h0, h1, hy0, hy1] = t.head, [r0, r1, ry0, ry1] = t.tail, hc = cell(t.lamps), tc = cell(type === 'sports' ? 2 : type === 'coupe' ? 0 : t.lamps);
  const taper = type === 'old' || open || t.boxy ? 0 : 0.05;
  dim(B.patch(h0 - 0.03, h1 + 0.03, (u) => hy0 - 0.025 + taper * u, hy1 + 0.02, 0.003, { nu: 10, nv: 3 }));
  P.head.push(...B.patch(h0, h1, (u) => hy0 + taper * u, hy1, 0.011, { nu: 10, nv: 3, uv: [...hc, 0, 1] }));
  const e = B.len;
  dim(B.patch(e - r1 - 0.025, e - r0 + 0.025, ry0 - 0.02, ry1 + 0.02, 0.003, { nu: 8, nv: 3 }));
  P.tail.push(...B.patch(e - r1, e - r0, ry0, ry1, 0.012, { nu: 8, nv: 3, uv: [...tc, 0, 1], trim: 'flip' }));
  if (type === 'coupe') P.tail.push(B.face(-1, 0.14, 0.8, 0.84, 0.01, { uv: flat }));
  if (t.supercar) { P.tail.push(B.face(-1, 0.36, 0.845, 0.872, 0.014, { uv: flat })); K(B.face(-1, 0.4, 0.66, 0.85, 0.004)); }
  P.head.push(...B.patch(B.sAtZ(t.wb / 2 - B.R - 0.16), B.sAtZ(t.wb / 2 - B.R - 0.22), t.crease - 0.1, t.crease - 0.075, 0.008, { nu: 1, nv: 1, uv: flat })); // side marker

  // Grille, intakes and bumpers.
  const gw = t.boxy ? 0.46 : type === 'old' || open ? 0.4 : 0.34, gy0 = t.boxy ? 0.8 : type === 'old' || open ? 0.6 : t.sill + 0.16, gy1 = t.boxy ? 1.06 : type === 'old' || open ? 0.74 : t.sill + 0.36;
  K(B.face(1, gw, gy0, gy1, 0.006), 0x060607);
  const slats = t.boxy ? 3 : type === 'old' || open ? 7 : 4;
  for (let k = 0; k < slats; k++) { const y = lerp(gy0 + 0.02, gy1 - 0.02, k / (slats - 1)), g = B.face(1, gw - 0.01, y - (t.boxy ? 0.016 : 0.005), y + (t.boxy ? 0.016 : 0.005), 0.02, { nv: 1 }); if (type === 'old' || open) P.chrome.push(g); else K(g, 0x24262a); }
  if (t.chromeBumper || open) {
    for (const end of [1, -1]) { const s0 = 0, s1 = t.W * 0.5 + 0.3; const L = (a, b, y0, y1, off) => B.patch(end > 0 ? a : e - b, end > 0 ? b : e - a, y0, y1, off, { nu: 14, nv: 3 });
      (t.chromeBumper ? P.chrome : P.body).push(...L(s0, s1, 0.37, 0.52, 0.055)); dim(L(s0, s1, 0.43, 0.46, 0.062)); dim(L(s0, s1, 0.515, 0.545, 0.03), 0x151618); }
  } else {
    K(B.face(1, hw * 0.62, t.sill + 0.02, t.sill + 0.11, 0.008)); // lower intake
    dim(B.patch(hw * 0.66, hw * 0.98, t.sill + 0.06, t.sill + 0.2, 0.006, { nu: 5 }), 0x08090a);
    K(B.face(-1, hw * 0.78, t.sill - 0.005, t.sill + 0.12, 0.01), 0x131416); // rear diffuser
    for (const x of [-0.45, -0.15, 0.15, 0.45]) K(new THREE.BoxGeometry(0.02, 0.1, 0.14).translate(x, t.sill + 0.05, -hl + 0.02));
  }
  // Doors: seams, handles, sills.
  const ds = [c.cf - (t.boxy ? 0.16 : 0.28)]; ds.push((c.rf + c.rb) / 2 + (t.doors === 1 ? -0.34 : 0.1)); if (t.doors === 2) ds.push(Math.max(c.cb + 0.42, -t.wb / 2 + B.drop * 0.82));
  ds.forEach((z, i) => {
    const s = B.sAtZ(z), yt = B.top(z) - 0.005, lo = Math.max(t.sill + 0.09, B.bottom(z, 0) + 0.01);
    dim(B.patch(s - 0.0035, s + 0.0035, lo, yt, 0.0025, { nu: 1, nv: 8 }), 0x020202);
    if (i > 0) { const s2 = B.sAtZ(z + 0.2); for (const g of B.patch(s2 - 0.08, s2 + 0.08, t.crease - 0.015, t.crease + 0.014, 0.022, { nu: 3, nv: 2 })) (type === 'old' ? P.chrome : P.body).push(g); dim(B.patch(s2 - 0.09, s2 + 0.09, t.crease - 0.03, t.crease + 0.026, 0.002, { nu: 2 }), 0x050505); }
  });
  const a0 = B.sAtZ(t.wb / 2 - B.drop - 0.01), a1 = B.sAtZ(-t.wb / 2 + B.drop + 0.01);
  dim(B.patch(a0, a1, t.sill, t.sill + (t.boxy ? 0.13 : 0.07), 0.012, { nu: 8 }), 0x121315);
  dim(B.patch(a0, a1, t.sill + 0.092, t.sill + 0.098, 0.004, { nu: 8, nv: 1 }), 0x020202);
  if (t.boxy || type === 'old') dim(B.patch(a0, a1, t.crease - 0.27, t.crease - 0.22, 0.016, { nu: 8 }), 0x101113); // rub strip
  // Arch lips.
  for (const zc of [t.wb / 2, -t.wb / 2]) for (const side of [1, -1]) {
    const n = fine ? 22 : 12, w = t.flares ? 0.09 : 0.016, out = t.flares ? 0.07 : 0.006, pos = [], idx = [], a00 = Math.asin(clamp((t.sill - t.wr) / B.R, -1, 1));
    for (let i = 0; i <= n; i++) {
      const a = lerp(a00, Math.PI - a00, i / n), dz = Math.cos(a), dy = Math.sin(a), row = t.flares ? [[0, -0.1], [0, out], [0.6, out], [1, 0.0]] : [[-0.4, -0.1], [-0.4, out], [1, out], [1, 0]];
      for (const [f, off] of row) { const r = B.R + f * w, z = zc + dz * r, y = t.wr + dy * r, s = B.sAtZ(z); pos.push(side * (B.skin(s, Math.min(y, B.top(z) - t.round), 0, 1)[0] + off), y, z); }
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const a = i * 4 + k, b = a + 1, cc = a + 4, d = cc + 1; if (side > 0) idx.push(a, b, cc, b, d, cc); else idx.push(a, cc, b, b, cc, d); }
    const g = finish(pos, idx, null, [side, 0, 0]); if (t.flares) K(g, 0x16171a); else P.body.push(g);
  }
  // Hood, trunk and bumper seams.
  const seam = (f) => { const pts = f; P.black.push(ribbon(pts, 0.008, 0x020202)); };
  for (const side of [1, -1]) {
    const hood = []; for (let i = 0; i <= 8; i++) { const z = lerp(c.cf + 0.02, hl - t.bowF * 0.5 - 0.1, i / 8), x = side * (hw - t.round - (t.boxy ? 0.1 : 0.13) - 0.05 * (i / 8)); hood.push([x, B.lidY(x, z) + 0.004, z]); } seam(hood);
    if (!['hatch', 'suv', 'sports'].includes(type)) { const tr = []; for (let i = 0; i <= 5; i++) { const z = lerp(c.cb - 0.03, -hl + 0.12, i / 5), x = side * (hw - t.round - 0.12); tr.push([x, B.lidY(x, z) + 0.004, z]); } seam(tr); }
  }
  { const row = []; for (let i = 0; i <= 10; i++) { const x = lerp(-0.72, 0.72, i / 10) * hw * 1.1, z = hl - t.bowF * Math.pow(x / hw, 2) - 0.15; row.push([x, B.lidY(x, z) + 0.004, z]); } seam(row); }
  K(B.face(-1, hw * 0.8, t.sill + 0.345, t.sill + 0.352, 0.004, { nv: 1 }), 0x020202);
  if (type !== 'old' && !open && !t.boxy) K(B.face(1, hw * 0.75, t.sill + 0.375, t.sill + 0.381, 0.004, { nv: 1 }), 0x020202);

  // Plates, badge, exhaust, mirrors.
  const py = t.supercar ? 0.5 : type === 'suv' ? 0.52 : type === 'old' || open ? 0.7 : type === 'hatch' ? 0.66 : 0.62, sk = B.skin(B.len, py, 0.02, 1);
  const plx = type === 'suv' ? -0.5 : 0;
  P.plate.push(at(new THREE.PlaneGeometry(0.36, 0.18).rotateY(Math.PI), plx, py, sk[2] - 0.012));
  K(at(new THREE.BoxGeometry(0.4, 0.22, 0.02), plx, py, sk[2] + 0.003));
  P.plate.push(at(new THREE.PlaneGeometry(0.34, 0.17), 0, t.sill + 0.2, B.skin(0, t.sill + 0.2, 0.05, 1)[2] + (t.chromeBumper || open ? 0.03 : 0)));
  const badge = new THREE.CylinderGeometry(0.045, 0.045, 0.012, 16); badge.rotateX(Math.PI / 2);
  if (type !== 'suv' && !t.supercar) P.chrome.push(at(badge.clone(), 0, t.tail[3] - 0.03, B.skin(B.len, t.tail[3] - 0.03, 0.01, 1)[2]));
  P.chrome.push(at(badge, 0, Math.min(gy1 + 0.07, t.head[3] - 0.01), B.skin(0, Math.min(gy1 + 0.07, t.head[3] - 0.01), 0.012, 1)[2]));
  const pipes = t.supercar ? [-0.2, 0.2] : type === 'coupe' ? [-0.62, 0.62] : type === 'old' || open ? [-0.52, -0.43] : [0.56];
  for (const x of pipes) { const r = t.supercar ? 0.06 : 0.034, p = new THREE.CylinderGeometry(r, r, 0.2, 14, 1, true); p.rotateX(Math.PI / 2); P.chrome.push(at(p, x, t.sill + (t.supercar ? 0.13 : 0.03), -hl - 0.01)); const k = new THREE.CircleGeometry(r * 0.95, 12); k.rotateY(Math.PI); K(at(k, x, t.sill + (t.supercar ? 0.13 : 0.03), -hl - 0.07), 0x020202); }
  for (const side of [1, -1]) {
    const mz = c.cf - (t.boxy ? 0.2 : 0.42), my = c.y + (t.boxy ? 0.16 : 0.1), mx = hw + 0.1;
    const mir = new RoundedBoxGeometry(0.2, t.boxy ? 0.2 : 0.13, 0.11, 3, 0.045); P.body.push(at(mir, side * mx, my, mz));
    P.chrome.push(at(new THREE.PlaneGeometry(0.16, t.boxy ? 0.16 : 0.095).rotateY(Math.PI), side * mx, my, mz - 0.057));
    K(at(new THREE.BoxGeometry(0.16, 0.03, 0.06), side * (hw - 0.02), my - 0.05, mz + 0.01));
  }
  if (t.supercar) { // wing, vents and engine louvres
    const wing = new THREE.BoxGeometry(1.75, 0.022, 0.3); wing.rotateX(0.1); K(at(wing, 0, 1.13, -hl + 0.22), 0x0b0c0d);
    for (const x of [-0.55, 0.55]) K(at(new THREE.BoxGeometry(0.03, 0.2, 0.16), x, 1.03, -hl + 0.26));
    for (let k = 0; k < 6; k++) { const z = c.cb + 0.86 - k * 0.16, g = new THREE.BoxGeometry(0.78 - k * 0.03, 0.016, 0.1); g.rotateX(-0.12); K(at(g, 0, lerp(1.13, 0.9, (k + 1) / 7) + 0.02, z)); }
    for (const side of [1, -1]) { const s = B.sAtZ(-t.wb / 2 + B.R + 0.2); dim(B.patch(s - 0.22, s + 0.06, (u) => 0.5 + 0.12 * (1 - u), 0.74, 0.004, { nu: 5, both: side > 0 }), 0x040405); break; }
    for (const side of [1, -1]) for (let k = 0; k < 4; k++) { const x = side * 0.74, z = -1.0 - k * 0.12; K(at(new THREE.BoxGeometry(0.2, 0.012, 0.05), x, B.lidY(x, z) + 0.008, z)); }
  }
  if (t.boxy) { // spare wheel, rack, step bars, round lamp bezels
    const sp = wheelGeo('steel', false).tire.clone().scale(0.36 * 0.8, 0.36, 0.36).rotateY(Math.PI / 2); K(at(sp, 0.12, 1.02, -hl - 0.12), 0x141517);
    const cover = new THREE.CylinderGeometry(0.31, 0.34, 0.05, 28); cover.rotateX(Math.PI / 2); P.body.push(at(cover, 0.12, 1.02, -hl - 0.23));
    const rr = new THREE.TorusGeometry(0.3, 0.012, 6, 28); P.chrome.push(at(rr, 0.12, 1.02, -hl - 0.255));
    for (const side of [1, -1]) { K(at(new THREE.BoxGeometry(0.04, 0.04, 2.5), side * 0.66, c.roof + 0.1, -0.75)); K(at(new THREE.CylinderGeometry(0.045, 0.045, t.wb - 1.1, 10).rotateX(Math.PI / 2), side * (hw + 0.03), 0.36, 0)); P.head.push(at(new THREE.BoxGeometry(0.15, 0.05, 0.22), side * (hw - 0.14), 1.24, 1.95)); setUV(P.head[P.head.length - 1], 0.9, 0.5); }
    for (const z of [0.3, -0.5, -1.3, -2.0]) K(at(new THREE.BoxGeometry(1.34, 0.03, 0.05), 0, c.roof + 0.1, z));
  }
  if (flags.taxi) { P.roof.push(rbox(0.78, 0.2, 0.24, 0.05, 0, c.roof + 0.16, (c.rf + c.rb) / 2, 0xfff3c4)); for (const g of B.patch(a0, a1, t.crease - 0.2, t.crease - 0.12, 0.006, { nu: 22, nv: 1 })) { const n = g.attributes.position.count, cols = new Float32Array(n * 3); for (let i = 0; i < n; i++) cols.fill(i % 2 ? 0.01 : 0.85, i * 3, i * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); P.black.push(g); } }
  if (flags.police) { // white doors with POLICE across both, POLICE on the tail, light bar, push bar and spotlights
    const d0 = B.sAtZ(c.cf - 0.22), d1 = B.sAtZ(-t.wb / 2 + B.drop + 0.06);
    P.livery.push(...B.patch(d0, d1, t.sill + 0.08, t.crease + 0.135, 0.0075, { nu: 14, nv: 8, uv: [0, 1, 172 / 512, 1], trim: 'text' }));
    P.livery.push(B.face(-1, 0.6, t.sill + 0.15, t.sill + 0.32, 0.006, { uv: [0.06, 0.94, 0.03, 0.3] }));
    dim(B.patch((d0 + d1) / 2 - 0.004, (d0 + d1) / 2 + 0.004, t.sill + 0.09, t.crease + 0.13, 0.009, { nu: 1, nv: 8 }), 0x30343a);
    K(at(new RoundedBoxGeometry(1.2, 0.05, 0.3, 2, 0.02), 0, c.roof + 0.075, (c.rf + c.rb) / 2));
    for (const x of [-0.34, 0.34]) K(at(new RoundedBoxGeometry(0.07, 0.5, 0.09, 2, 0.02), x, 0.5, hl + 0.09), 0x17181b);
    for (const y of [0.36, 0.52, 0.68]) K(at(new RoundedBoxGeometry(0.86, 0.06, 0.07, 2, 0.02), 0, y, hl + 0.1), 0x17181b);
    for (const sd of [1, -1]) { P.chrome.push(at(new THREE.CylinderGeometry(0.06, 0.045, 0.1, 14).rotateX(Math.PI / 2), sd * (C.hw(0.1) + 0.06), C.y(0.12), C.zf(0.12, 1) - 0.02)); }
    K(at(new THREE.CylinderGeometry(0.006, 0.01, 0.6, 5), 0.4, B.top(-1.95) + 0.32, -1.95));
  }
  const out = { geo: {}, t, spots: [] };
  for (const k in P) if (P[k].length) out.geo[k] = merge(P[k].map(normalize(k)));
  for (const sz of [1, -1]) for (const sx of [1, -1]) out.spots.push({ x: sx * (hw - (t.boxy ? 0.13 : 0.125)), z: (sz * t.wb) / 2, w: t.wide ? 1.12 : 0.92 });
  modelCache.set(key, out);
  return out;
}
const setUV = (g, u, v) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, u, v); };
const COLORED = new Set(['black', 'cloth', 'roof']), TEXTURED = new Set(['head', 'tail', 'plate', 'rear', 'livery']);
// Parts that merge must carry the same attributes.
function normalize(kind) {
  return (g) => {
    if (COLORED.has(kind)) { if (!g.attributes.color) paint(g, 0xffffff); } else g.deleteAttribute('color');
    if (!TEXTURED.has(kind)) g.deleteAttribute('uv'); else if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    return g;
  };
}

// The open cockpit: tub, dash, wheel, four seats and the windshield frame.
function cockpit(P, t, B, C, K, fine) {
  const c = t.cab, hw = t.W / 2, xi = (hw - t.round) * 0.86 - 0.02, z0 = c.cb, z1 = c.cf - 0.22, y = B.top(0), TAN = 0xc4ab84, TAN2 = 0xa98f68, DARK = 0x17181a;
  const inner = (g, hex) => P.cloth.push(paint(g, hex));
  inner(new THREE.BoxGeometry(xi * 2, 0.04, z1 - z0).translate(0, 0.36, (z0 + z1) / 2), 0x3a322a);
  for (const s of [1, -1]) { inner(new THREE.BoxGeometry(0.05, y - 0.36, z1 - z0).translate(s * xi, (y + 0.34) / 2, (z0 + z1) / 2), TAN2); inner(new RoundedBoxGeometry(0.09, 0.05, z1 - z0 - 0.1, 2, 0.02).translate(s * (xi - 0.01), y + 0.005, (z0 + z1) / 2), DARK); inner(new RoundedBoxGeometry(0.08, 0.07, 0.6, 2, 0.03).translate(s * (xi - 0.06), y - 0.2, 0.1), TAN); }
  inner(new THREE.BoxGeometry(xi * 2, y - 0.34, 0.05).translate(0, (y + 0.34) / 2, z0 + 0.02), TAN2);
  inner(new RoundedBoxGeometry(xi * 2, 0.26, 0.34, 3, 0.07).translate(0, y - 0.05, z1 - 0.05), DARK);
  inner(new RoundedBoxGeometry(0.42, 0.1, 0.2, 2, 0.04).translate(0.36, y + 0.09, z1 - 0.1), DARK);
  inner(new RoundedBoxGeometry(0.2, 0.28, 1.0, 2, 0.04).translate(0, 0.48, 0.0), TAN2);
  const seat = (x, z, w, back) => {
    inner(new RoundedBoxGeometry(w, 0.18, 0.52, 3, 0.06).translate(x, 0.52, z), TAN);
    const b = new RoundedBoxGeometry(w, back, 0.15, 3, 0.06); b.translate(0, back / 2, 0); b.rotateX(-0.2); b.translate(x, 0.56, z - 0.24); inner(b, TAN);
    for (const o of [-1, 1]) { const r = new RoundedBoxGeometry(0.09, back * 0.8, 0.2, 2, 0.035); r.translate(0, back / 2, 0.02); r.rotateX(-0.2); r.translate(x + o * (w / 2 - 0.04), 0.56, z - 0.24); inner(r, TAN2); }
    const h = new RoundedBoxGeometry(0.27, 0.18, 0.1, 3, 0.045); h.rotateX(-0.12); h.translate(x, 0.56 + back + 0.09, z - 0.26 - back * 0.2); inner(h, TAN);
    for (const o of [-0.06, 0.06]) P.chrome.push(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 6).translate(x + o, 0.56 + back + 0.0, z - 0.25 - back * 0.19));
  };
  for (const x of [0.36, -0.36]) { seat(x, 0.02, 0.5, 0.56); seat(x, -0.82, 0.5, 0.46); }
  const sw = new THREE.TorusGeometry(0.175, 0.016, 8, 28); sw.rotateX(-0.42); K(sw.translate(0.36, y + 0.06, z1 - 0.34));
  K(new THREE.BoxGeometry(0.32, 0.03, 0.02).rotateX(-0.42).translate(0.36, y + 0.06, z1 - 0.34)); K(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 8).rotateX(1.15).translate(0.36, y + 0.03, z1 - 0.24));
  // Windshield frame and clear glass.
  P.clear.push(C.end(1, 0.9, 0.04, 0.94, 0.0));
  const rail = (f0, f1, v0, v1, r) => { const a = new THREE.Vector3(C.hw(v0) * f0, C.y(v0), C.zf(v0, f0)), b = new THREE.Vector3(C.hw(v1) * f1, C.y(v1), C.zf(v1, f1)), l = a.distanceTo(b), g = new THREE.CylinderGeometry(r, r, l, 8); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())); K(g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), 0x101113); };
  for (const s of [1, -1]) rail(s * 0.94, s * 0.94, -0.05, 0.97, 0.026);
  for (let i = 0; i < 6; i++) { const a = lerp(-0.94, 0.94, i / 6), b = lerp(-0.94, 0.94, (i + 1) / 6); rail(a, b, 0.97, 0.97, 0.022); }
  K(new RoundedBoxGeometry(0.2, 0.055, 0.03, 2, 0.02).translate(0, c.roof - 0.07, C.zf(0.86) - 0.07));
  inner(new RoundedBoxGeometry(xi * 2 + 0.06, 0.13, 0.34, 3, 0.06).translate(0, y + 0.03, z0 + 0.0), 0x1c1d20); // folded soft top
}

// A seated driver, seen from behind in open cars.
function driverGeo() {
  const g = [], skin = 0xa9714b, shirt = 0xe9e6df, S = (r, x, y, z, sx, sy, sz, c) => g.push(paint(new THREE.SphereGeometry(r, 16, 12).scale(sx, sy, sz).translate(x, y, z), c));
  const limb = (a, b, r, c) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = A.distanceTo(B), m = new THREE.CapsuleGeometry(r, l, 4, 10); m.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); m.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); g.push(paint(m, c)); };
  limb([0.36, 0.7, -0.08], [0.36, 1.0, -0.14], 0.155, shirt); S(0.1, 0.36, 1.11, -0.13, 2.1, 0.7, 0.95, shirt);
  limb([0.36, 1.12, -0.12], [0.36, 1.22, -0.1], 0.052, skin); S(0.1, 0.36, 1.33, -0.07, 0.86, 1.18, 1.0, skin); S(0.106, 0.36, 1.355, -0.083, 0.9, 1.08, 0.98, 0x2a1b12);
  for (const s of [1, -1]) { limb([0.36 + s * 0.2, 1.08, -0.12], [0.36 + s * 0.25, 0.86, 0.1], 0.048, shirt); limb([0.36 + s * 0.25, 0.86, 0.1], [0.36 + s * 0.14, 0.95, 0.3], 0.038, skin); }
  return merge(g);
}
let driverCache = null;

export function buildCarMesh(spec) {
  const type = spec.rust ? 'old' : spec.type || 'sedan';
  if (type === 'truck') return buildTruck(spec);
  const fine = !!spec.detail, { geo, t, spots } = model(type, fine, spec), grp = new THREE.Group(), chassis = new THREE.Group();
  grp.add(chassis);
  const add = (k, mat, shadow = true) => { if (!geo[k]) return null; const m = new THREE.Mesh(geo[k], mat); m.castShadow = shadow; m.receiveShadow = true; chassis.add(m); return m; };
  add('body', paintMat(spec.color, spec.rust));
  add('glass', CAR_MATS.glass, false); add('rear', CAR_MATS.rear, false); add('chrome', CAR_MATS.chrome, false); add('black', CAR_MATS.black); add('cloth', CAR_MATS.cloth); add('plate', CAR_MATS.plate, false);
  add('white', paintMat(0xf4f6fa)); add('livery', CAR_MATS.livery, false);
  const cl = add('clear', CAR_MATS.clear, false); if (cl) cl.renderOrder = 3;
  if (geo.roof) { const r = add('roof', new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffd76a, emissiveIntensity: 0.35, roughness: 0.4 }), false); r.receiveShadow = false; }
  const own = spec.ownLights, headMat = own ? CAR_MATS.head.clone() : CAR_MATS.head, tailMat = own ? CAR_MATS.tail.clone() : CAR_MATS.tail;
  add('head', headMat, false); const tail = add('tail', tailMat, false);
  if (spec.driver && t.open) { driverCache = driverCache || driverGeo(); const d = new THREE.Mesh(driverCache, CAR_MATS.cloth); d.castShadow = true; chassis.add(d); }
  // Wheels: their own spinning groups for the player, shared instances for everyone else.
  const wheels = [];
  if (!spec.bankWheels) {
    const wg = wheelGeo(t.rim, fine);
    for (const { x, z, w } of spots) {
      const g = new THREE.Group(), spin = new THREE.Group(), face = new THREE.Group(); g.position.set(x, t.wr, z);
      face.rotation.y = x < 0 ? Math.PI : 0; face.scale.set(t.wr * w, t.wr, t.wr);
      const tm = new THREE.Mesh(wg.tire, CAR_MATS.tire), rm = new THREE.Mesh(wg.rim, CAR_MATS.rim); tm.castShadow = true; tm.receiveShadow = rm.receiveShadow = true;
      face.add(tm, rm); spin.add(face); g.add(spin); grp.add(g); wheels.push({ group: g, spin, front: z > 0 });
    }
  }
  addGround(grp, t.W, t.L);
  grp.userData = { wheels, half: t.L / 2 + 0.02, wb: t.wb, wr: t.wr, chassis, rim: spec.police ? 'steel' : t.rim, spots,
    setBrake(on) { const m = on ? CAR_MATS.tailBrake : CAR_MATS.tail; if (tail.material !== m) tail.material = m; },
    setLights(n, braking) { headMat.emissiveIntensity = 0.35 + n * 2.6; tailMat.emissiveIntensity = braking ? 3 + n * 2 : 0.1 + n * 1.3; } };
  if (spec.police) addLightbar(chassis, grp, t);
  return grp;
}

function addGround(grp, W, L) {
  const sh = new THREE.Mesh(shadowPlane(W + 0.75, L + 0.8), CAR_MATS.shadow); sh.position.y = 0.035; sh.renderOrder = 1; grp.add(sh);
  const beam = new THREE.Mesh(shadowPlane(7, 15), CAR_MATS.beam); beam.position.set(0, 0.04, L / 2 + 7); beam.renderOrder = 2; grp.add(beam);
}
const planes = {};
function shadowPlane(w, l) { const k = w + '_' + l; if (!planes[k]) { planes[k] = new THREE.PlaneGeometry(w, l); planes[k].rotateX(-Math.PI / 2); } return planes[k]; }

function addLightbar(chassis, grp, t) {
  const y = t.cab.roof + 0.13, z = (t.cab.rf + t.cab.rb) / 2, g = new RoundedBoxGeometry(0.52, 0.12, 0.26, 2, 0.045);
  const red = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x9c1414 })), blue = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x1436a8 }));
  red.position.set(-0.31, y + 0.03, z); blue.position.set(0.31, y + 0.03, z);
  chassis.add(red, blue);
  grp.userData.lightbar = { red, blue };
}

const truckCache = {};
function buildTruck(spec) {
  const W = 2.15, L = 7.1, wr = 0.44, hl = L / 2, grp = new THREE.Group(), chassis = new THREE.Group(); grp.add(chassis);
  if (!truckCache.geo) {
    const P = { body: [], black: [], glass: [], chrome: [], head: [], tail: [], cargo: [], side: [], plate: [] }, K = (g, hex = 0x101113) => P.black.push(paint(g, hex)), cz = hl - 1.0;
    const cab = new RoundedBoxGeometry(W, 1.75, 2.0, 5, 0.14); const p = cab.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0.05) { const k = (y - 0.05) / 0.82; p.setZ(i, p.getZ(i) - (p.getZ(i) > 0 ? k * 0.34 : 0)); p.setX(i, p.getX(i) * (1 - 0.07 * k)); } } cab.computeVertexNormals();
    P.body.push(cab.translate(0, 1.38, cz));
    const ws = new THREE.PlaneGeometry(W * 0.86, 0.74); ws.rotateX(-0.385); K(ws.clone().scale(1.04, 1.06, 1).translate(0, 1.78 - 0.02, hl - 0.135)); P.glass.push(ws.translate(0, 1.78, hl - 0.125));
    for (const s of [1, -1]) { P.glass.push(new THREE.PlaneGeometry(0.86, 0.56).rotateY((s * Math.PI) / 2).translate(s * (W / 2 - 0.012), 1.78, cz + 0.06)); K(new THREE.BoxGeometry(0.1, 0.36, 0.06).translate(s * (W / 2 + 0.16), 1.75, cz + 0.72)); K(new THREE.BoxGeometry(0.008, 1.1, 0.008).translate(s * (W / 2 + 0.002), 1.3, cz - 0.5)); K(new THREE.BoxGeometry(0.03, 0.03, 0.16).translate(s * (W / 2 + 0.01), 1.32, cz - 0.34)); K(new THREE.BoxGeometry(0.4, 0.3, 1.1).translate(s * 0.85, 0.66, 0.3), 0x2a2c2f); }
    K(new THREE.BoxGeometry(W * 0.9, 0.34, 0.1).translate(0, 1.04, hl + 0.0)); for (let k = 0; k < 4; k++) P.chrome.push(new THREE.BoxGeometry(W * 0.5, 0.02, 0.03).translate(0, 0.93 + k * 0.075, hl + 0.06));
    K(new RoundedBoxGeometry(W + 0.06, 0.3, 0.3, 3, 0.06).translate(0, 0.62, hl - 0.02), 0x1b1c1f); K(new THREE.BoxGeometry(0.9, 0.26, L - 0.8).translate(0, 0.66, -0.2)); K(new THREE.BoxGeometry(W, 0.12, 0.14).translate(0, 0.55, -hl + 0.05));
    P.cargo.push(new THREE.BoxGeometry(W + 0.16, 2.5, L - 2.35).translate(0, 2.06, -1.08));
    for (const s of [1, -1]) { for (let k = 0; k < 9; k++) K(new THREE.BoxGeometry(0.02, 2.4, 0.03).translate(s * (W / 2 + 0.085), 2.06, -3.3 + k * 0.56), 0xc9ccd0); P.side.push(new THREE.PlaneGeometry(3.6, 1.5).rotateY((s * Math.PI) / 2).translate(s * (W / 2 + 0.1), 2.15, -1.08)); P.chrome.push(new THREE.BoxGeometry(0.05, 0.05, L - 2.3).translate(s * (W / 2 + 0.07), 3.31, -1.08), new THREE.BoxGeometry(0.05, 0.07, L - 2.3).translate(s * (W / 2 + 0.07), 0.84, -1.08)); }
    for (let k = 0; k < 8; k++) K(new THREE.BoxGeometry(W - 0.1, 0.012, 0.02).translate(0, 1.0 + k * 0.29, -hl - 0.0), 0x9a9da2);
    for (const s of [1, -1]) { const h = new THREE.PlaneGeometry(0.42, 0.22).translate(s * 0.8, 1.0, hl + 0.056), tl = new THREE.PlaneGeometry(0.3, 0.16).rotateY(Math.PI).translate(s * 0.9, 0.74, -hl - 0.03); cellUV(h, 1); cellUV(tl, 1); P.head.push(h); P.tail.push(tl); }
    P.plate.push(new THREE.PlaneGeometry(0.36, 0.18).rotateY(Math.PI).translate(0, 0.55, -hl - 0.03));
    truckCache.geo = {}; for (const k in P) truckCache.geo[k] = merge(P[k].map((g) => { if (k === 'black') { if (!g.attributes.color) paint(g, 0xffffff); } else g.deleteAttribute('color'); if (!['head', 'tail', 'side', 'plate'].includes(k)) g.deleteAttribute('uv'); return g; }));
    truckCache.side = new THREE.MeshStandardMaterial({ map: truckSide(), transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -1 });
  }
  const G = truckCache.geo, add = (k, mat, sh = true) => { const m = new THREE.Mesh(G[k], mat); m.castShadow = sh; m.receiveShadow = true; chassis.add(m); return m; };
  add('body', paintMat(spec.color === 0x15161a ? 0xf2f2f0 : spec.color)); add('cargo', new THREE.MeshStandardMaterial({ color: spec.boxColor || 0xf2f2f0, roughness: 0.45, metalness: 0.1 })); add('black', CAR_MATS.black); add('glass', CAR_MATS.glass, false); add('chrome', CAR_MATS.chrome, false); add('head', CAR_MATS.head, false); add('side', truckCache.side, false); add('plate', CAR_MATS.plate, false);
  const tail = add('tail', CAR_MATS.tail, false);
  addGround(grp, W, L);
  const spots = [[1, hl - 1.15], [-1, hl - 1.15], [1, -hl + 1.35], [-1, -hl + 1.35]].map(([s, z]) => ({ x: s * (W / 2 - 0.16), z, w: 0.95 }));
  grp.userData = { wheels: [], half: hl, wb: 4.6, wr, chassis, rim: 'steel', spots, setLights() {}, setBrake(on) { const m = on ? CAR_MATS.tailBrake : CAR_MATS.tail; if (tail.material !== m) tail.material = m; } };
  return grp;
}
function cellUV(g, i) { const a = g.attributes.uv; for (let k = 0; k < a.count; k++) a.setX(k, (i + 0.02 + a.getX(k) * 0.96) / 5); }

// Turn a police light bar on (flashing) or off.
export function setLightbar(grp, on, time) {
  const lb = grp.userData.lightbar;
  if (!lb) return;
  const phase = Math.floor(time * 8) % 2;
  lb.red.material.color.setHex(on && phase ? 0xff2a2a : 0x9c1414).multiplyScalar(on && phase ? 4 : 1);
  lb.blue.material.color.setHex(on && !phase ? 0x3a6bff : 0x1436a8).multiplyScalar(on && !phase ? 4 : 1);
}
