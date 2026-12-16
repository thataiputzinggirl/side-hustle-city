// People on the sidewalks: some walk laps around their block, some stand in
// small groups, sit on planters or check their phones. Bodies are lofted from
// real proportions, and hips, knees, shoulders and elbows bend in the vertex
// shader, so a whole crowd draws in a few calls. Each person watches the car's
// path. If it is about to reach them they take a quick step out of the way, or a
// short jump when it is very close, then catch their balance and walk back.
import * as THREE from 'three';
import { N, blockRect, BLOCK, SIDEWALK_Y, LOT_Y, districtOfCell } from './city.js';
import { paint, merge, mulberry32, pick } from './util.js';

const SKIN = [0xd9a27a, 0xc08a5e, 0xa06a42, 0x744a2e, 0x4e3222, 0xe3b592, 0x8a5836];
const HAIR = [0x14100d, 0x2b1b11, 0x4c2f1b, 0x8a6236, 0xb9975c, 0x0e0d0d, 0x5e2a17, 0x77706a];
const TOPS = [0xe9e6df, 0xd8d4cb, 0x1c1d21, 0xcaa93a, 0x9c3547, 0x2d5f97, 0x4a7d5a, 0xc4692c, 0x8e7bb0, 0x6f7377, 0x23405e, 0x2a2b2f, 0x7c8a92];
const BOTTOMS = [0x27344c, 0x36465f, 0x1b1c20, 0x59654a, 0xb3a48a, 0x6d5842, 0x46545f, 0x55677f];
const SHOES = [0xdedbd4, 0x1a1a1d, 0x6d553c, 0xa83a3a, 0xe9e7e2];
const OFF = 2.2; // sidewalk center line, outside the block edge
const PER = 4 * (BLOCK + 2 * OFF);
const CLEAR = 1.75; // how far to the side of the car's center counts as safe
const uTime = { value: 0 };
// Joint heights: hip, knee, shoulder, elbow.
const HIP = 0.93, KNEE = 0.5, SHO = 1.42, ELB = 1.13;

function tag(g, color, part) { if (color !== null) paint(g, color); g.deleteAttribute('uv'); g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1)); return g; }
// A tube of ovals. rings: [y, half width, half depth, x, z]; colors can change with height.
function loft(rings, part, color, sides = 12, caps = true) {
  const pos = [], idx = [], cols = [], c = new THREE.Color(), n = rings.length;
  rings.forEach(([y, rx, rz, x = 0, z = 0], j) => { for (let i = 0; i < sides; i++) { const a = (i / sides) * Math.PI * 2; pos.push(x + Math.cos(a) * rx, y, z + Math.sin(a) * rz); c.set(typeof color === 'function' ? color(y, j) : color); cols.push(c.r, c.g, c.b); } });
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < sides; i++) { const a = j * sides + i, b = j * sides + ((i + 1) % sides), d = a + sides, e = b + sides; if (rings[0][0] < rings[n - 1][0]) idx.push(a, d, b, b, d, e); else idx.push(a, b, d, b, e, d); }
  if (caps) for (const j of [0, n - 1]) { const k = pos.length / 3; pos.push(rings[j][3] || 0, rings[j][0], rings[j][4] || 0); cols.push(...cols.slice(j * sides * 3, j * sides * 3 + 3)); const up = (j === 0) === (rings[0][0] > rings[n - 1][0]); for (let i = 0; i < sides; i++) { const a = j * sides + i, b = j * sides + ((i + 1) % sides); idx.push(...(up ? [k, b, a] : [k, a, b])); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  return tag(g, null, part);
}
const ball = (r, sx, sy, sz, x, y, z, color, part, a = 14, b = 10) => tag(new THREE.SphereGeometry(r, a, b).scale(sx, sy, sz).translate(x, y, z), color, part);
const dark = (hex, k) => new THREE.Color(hex).multiplyScalar(k).getHex();

// One outfit and body: aPart marks 0 body, 1 and 2 legs, 3 and 4 arms.
function personGeo(rng, low) {
  const female = rng() < 0.5, skin = pick(rng, SKIN), hair = pick(rng, HAIR), top = pick(rng, TOPS), bottom = pick(rng, BOTTOMS), shoes = pick(rng, SHOES);
  const legs = rng(), shorts = legs < 0.45, dress = female && legs > 0.8, sleeve = pick(rng, female ? ['tank', 'tank', 'tee', 'long'] : ['tank', 'tee', 'tee', 'tee', 'long']);
  const crop = female && shorts && rng() < 0.5, band = rng() < 0.3 ? pick(rng, TOPS) : top, S = low ? 8 : 14, tall = (female ? 0.95 : 1.01) + rng() * 0.04, bulk = 0.95 + rng() * 0.16;
  const sh = (female ? 0.178 : 0.208) * bulk, waist = (female ? 0.118 : 0.15) * bulk, hip = (female ? 0.172 : 0.162) * bulk, hx = 0.092, p = [];
  const hem = shorts ? 0.56 : 0.06, sock = rng() < 0.4 ? 0xe6e3dc : skin, cloth = (y) => (dress ? skin : y > hem ? bottom : y < 0.17 && shorts ? sock : shorts ? skin : bottom), loose = shorts ? 1.16 : 1.1;
  for (const [s, part] of [[1, 1], [-1, 2]]) {
    const x = s * hx, L = (y, r) => (y > hem && !dress ? r * loose : r);
    p.push(loft([[0.95, 0.098, 0.108, x * 0.95], [0.84, L(0.84, 0.093), L(0.84, 0.1), x], [0.7, L(0.7, 0.079), L(0.7, 0.085), x * 1.02], [hem + 0.012, L(0.6, 0.068), L(0.6, 0.073), x * 1.02], ...(shorts ? [[hem, 0.06, 0.064, x * 1.02]] : []), [0.5, shorts || dress ? 0.053 : 0.062, shorts || dress ? 0.058 : 0.066, x * 1.03, 0.005], [0.4, shorts || dress ? 0.051 : 0.06, shorts || dress ? 0.06 : 0.066, x * 1.03, -0.012], [0.3, shorts || dress ? 0.05 : 0.059, shorts || dress ? 0.058 : 0.064, x * 1.03, -0.014], [0.18, shorts || dress ? 0.036 : 0.055, shorts || dress ? 0.04 : 0.06, x * 1.03, -0.01], [0.08, shorts || dress ? 0.035 : 0.056, shorts || dress ? 0.042 : 0.064, x * 1.03, -0.005]].sort((a, b) => b[0] - a[0]), part, cloth, S));
    // Shoe: a shaped upper on a lighter sole.
    const shoe = new THREE.SphereGeometry(0.1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.48, 0.82, 1.36).translate(x * 1.06, 0.028, 0.05); p.push(tag(shoe, shoes, part));
    p.push(tag(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 14).scale(0.5, 1, 1.4).translate(x * 1.06, 0.016, 0.05), shoes === 0x1a1a1d ? 0x2c2c30 : 0xe9e7e2, part));
  }
  const belly = crop ? skin : top, hipC = dress ? top : bottom;
  p.push(loft([[0.86, hip * 0.9, 0.1], [0.92, hip, 0.112], [0.985, hip * 0.96, 0.108], [1.0, (hip + waist) / 2 + (crop ? 0 : 0.014), 0.104], [1.07, waist + (crop ? 0 : 0.012), 0.094], [1.16, waist * 1.08 + 0.004, 0.1], [1.26, sh * 0.86, female ? 0.112 : 0.116, 0, female ? 0.014 : 0.004], [1.34, sh * 0.95, female ? 0.115 : 0.118, 0, female ? 0.012 : 0.002], [1.41, sh * 0.96, 0.094], [1.455, sh * 0.74, 0.07, 0, -0.006], [1.485, 0.074, 0.058, 0, -0.008]], 0, (y) => (y < 0.99 ? hipC : y < 1.15 ? belly : y > 1.2 && y < 1.3 ? band : y > 1.43 && sleeve === 'tank' ? skin : top), S + 4));
  if (dress) p.push(loft([[1.02, waist * 1.12, 0.105], [0.9, hip * 1.12, 0.135], [0.74, hip * 1.26, 0.165], [0.58, hip * 1.36, 0.185]], 0, top, S + 4, false));
  if (!dress && !crop) p.push(tag(new THREE.TorusGeometry(1, 0.06, 5, S + 4).rotateX(Math.PI / 2).scale(hip * 0.97, 0.22, 0.112).translate(0, 0.985, 0), rng() < 0.5 ? 0x2a2019 : dark(top, 0.8), 0));
  // Neck and head: skull, jaw, nose, ears, eyes, brows and mouth.
  p.push(loft([[1.46, 0.062, 0.06, 0, -0.012], [1.52, 0.05, 0.053, 0, -0.004], [1.58, 0.049, 0.055, 0, 0.004]], 0, skin, 10, false));
  const H = 1.665; p.push(ball(0.1, 0.79, 1.1, 0.95, 0, H + 0.02, -0.004, skin, 0, 18, 14), ball(0.074, 0.82, 0.95, 0.95, 0, H - 0.048, 0.024, skin, 0), ball(0.03, 0.62, 0.75, 0.6, 0, H - 0.098, 0.072, skin, 0, 8, 6));
  const nose = new THREE.ConeGeometry(0.0155, 0.046, 7).rotateX(-0.36).translate(0, H - 0.008, 0.097); p.push(tag(nose, dark(skin, 0.94), 0), ball(0.013, 1.25, 0.7, 0.9, 0, H - 0.03, 0.1, dark(skin, 0.92), 0, 8, 6));
  for (const s of [1, -1]) p.push(ball(0.0125, 1.2, 0.75, 0.55, s * 0.031, H + 0.018, 0.087, 0xe9e4dc, 0, 8, 6), ball(0.0068, 1, 1, 0.6, s * 0.031, H + 0.018, 0.0935, 0x1b120c, 0, 6, 5), tag(new THREE.BoxGeometry(0.03, 0.0065, 0.01).rotateZ(s * -0.08).translate(s * 0.032, H + 0.039, 0.091), dark(hair, 0.8), 0), ball(0.023, 0.4, 1, 0.65, s * 0.08, H + 0.002, 0.0, dark(skin, 0.93), 0, 8, 6));
  p.push(tag(new THREE.BoxGeometry(0.036, 0.0085, 0.01).translate(0, H - 0.057, 0.0945), female ? 0x97483f : dark(skin, 0.6), 0));
  // Hair, hats and glasses.
  const cap = rng() < 0.22, style = rng(), hc = cap ? pick(rng, [0x8f2a24, 0x1b1c20, 0xd8d5cd, 0xb0527a, 0x27508a]) : hair;
  p.push(tag(new THREE.SphereGeometry(0.107, 18, 12, 0, Math.PI * 2, 0, Math.PI * (cap ? 0.47 : 0.53)).scale(0.83, 1.12, 1.0).rotateX(cap ? -0.08 : -0.3).translate(0, H + 0.022, -0.008), hc, 0));
  if (cap) { const back = rng() < 0.35 ? -1 : 1; p.push(tag(new THREE.CylinderGeometry(0.075, 0.075, 0.008, 16, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 1.25).translate(0, H + 0.04, 0.055).rotateY(back < 0 ? Math.PI : 0), dark(hc, 0.85), 0)); }
  if (!cap || female) {
    p.push(tag(new THREE.SphereGeometry(0.1, 16, 10, 0, Math.PI * 2, 0.5, 1.5).scale(0.86, 1.12, 0.9).translate(0, H + 0.004, -0.026), hair, 0));
    if (female && style < 0.5) p.push(loft([[H + 0.02, 0.082, 0.05, 0, -0.045], [H - 0.08, 0.084, 0.05, 0, -0.058], [H - 0.17, 0.082, 0.04, 0, -0.074], [H - 0.27, 0.06, 0.026, 0, -0.088], [H - 0.31, 0.03, 0.014, 0, -0.09]], 0, (y) => dark(hair, 0.85 + (y - 1.35) * 0.7), 12));
    else if (female && style < 0.8) p.push(ball(0.04, 1, 1, 1, 0, H + 0.07, -0.1, hair, 0, 10, 8), loft([[H + 0.07, 0.022, 0.02, 0, -0.12], [H - 0.04, 0.03, 0.026, 0, -0.135], [H - 0.16, 0.018, 0.016, 0, -0.12]], 0, hair, 8));
    else if (!female && style < 0.35) p.push(loft([[H - 0.02, 0.079, 0.062, 0, 0.026], [H - 0.06, 0.068, 0.07, 0, 0.026], [H - 0.105, 0.04, 0.046, 0, 0.034]], 0, hair, 12)); // beard
    else if (style > 0.85) p.push(ball(0.135, 1, 0.95, 1, 0, H + 0.055, -0.02, 0x15110e, 0, 12, 10));
  }
  if (rng() < 0.32) { for (const s of [1, -1]) p.push(tag(new THREE.BoxGeometry(0.044, 0.03, 0.008).translate(s * 0.031, H + 0.016, 0.1), 0x08090a, 0), tag(new THREE.BoxGeometry(0.006, 0.008, 0.09).translate(s * 0.08, H + 0.022, 0.055), 0x08090a, 0)); }
  // Arms with elbows and hands.
  const tat = !female && rng() < 0.3 ? 0.72 : 1;
  for (const [s, part] of [[1, 3], [-1, 4]]) {
    const x = s * (sh + 0.012), ac = (y) => (sleeve === 'long' ? (y > 0.9 ? top : skin) : sleeve === 'tee' ? (y > 1.24 ? top : dark(skin, tat)) : y > 1.5 ? top : skin), k = female ? 0.86 : 1.06, sl = sleeve === 'tee' ? 1.2 : sleeve === 'long' ? 1.12 : 1;
    p.push(loft([[1.452, 0.032 * k, 0.04 * k, x - s * 0.035], [1.43, 0.052 * k, 0.056 * k, x - s * 0.014], [1.39, 0.056 * k * sl, 0.06 * k * sl, x], [1.3, 0.048 * k * sl, 0.053 * k * sl, x + s * 0.008], [1.245, 0.045 * k * sl, 0.05 * k * sl, x + s * 0.012], [1.23, 0.041 * k, 0.046 * k, x + s * 0.013], [1.13, 0.035 * k, 0.039 * k, x + s * 0.018], [1.05, 0.037 * k, 0.04 * k, x + s * 0.02, 0.004], [0.96, 0.03 * k, 0.031 * k, x + s * 0.02, 0.01], [0.89, 0.022 * k, 0.026 * k, x + s * 0.018, 0.014]], part, ac, low ? 7 : 10));
    p.push(ball(0.04, 0.5, 1.15, 0.85, x + s * 0.014, 0.835, 0.02, skin, part, 9, 7), tag(new THREE.CapsuleGeometry(0.0095, 0.034, 2, 5).rotateX(-0.5).translate(x - s * 0.004, 0.84, 0.052), skin, part));
    for (let f = 0; f < (low ? 1 : 4); f++) p.push(tag(new THREE.CapsuleGeometry(low ? 0.02 : 0.0088, 0.045, 2, 5).translate(x + s * 0.012, 0.778 + Math.abs(f - 1.5) * 0.004, low ? 0.02 : -0.006 + f * 0.0165), skin, part));
  }
  // Bags and phones.
  const extra = rng();
  if (extra < 0.2) p.push(ball(0.15, 0.85, 1.2, 0.55, 0, 1.24, -0.15, pick(rng, [0x2b2f36, 0x6d3b2a, 0x3b5a48, 0x8a7a5c]), 0, 12, 10)); else if (extra < 0.36 && female) p.push(tag(new THREE.BoxGeometry(0.07, 0.17, 0.22).translate(sh + 0.1, 0.96, 0), pick(rng, [0x6d3b2a, 0xc9b48e, 0x1c1c1f]), 0));
  const g = merge(p); g.scale(tall * (0.98 + bulk * 0.02), tall, tall * bulk);
  return g;
}

// aAnim: x phase, y walking 0 to 1 (more is a run), z pose (0 stand, 1 phone, 2 sit, 3 hands on hips), w bracing 0 to 1.
function patch(shader, withNormal) {
  shader.uniforms.uTime = uTime;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      attribute float aPart; attribute vec4 aAnim; uniform float uTime;
      void bend(inout vec3 p, inout vec3 n, float piv, float pz, float a) { float c = cos(a), s = sin(a), y = p.y - piv, z = p.z - pz; p.yz = vec2(piv + y * c - z * s, pz + y * s + z * c); n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c); }
      void bendSide(inout vec3 p, inout vec3 n, float piv, float px, float a) { float c = cos(a), s = sin(a), y = p.y - piv, x = p.x - px; p.xy = vec2(px + x * c - y * s, piv + x * s + y * c); n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c); }
      void pose(inout vec3 p, inout vec3 n) {
        float ph = uTime * 6.6 + aAnim.x, wk = aAnim.y, br = aAnim.w, kind = floor(aAnim.z + 0.5), idle = sin(uTime * 1.1 + aAnim.x);
        if (aPart > 0.5 && aPart < 2.5) {
          float sd = aPart < 1.5 ? 1.0 : -1.0, sw = sin(ph) * sd, hip = -sw * 0.46 * wk, knee = (0.14 + 0.72 * max(0.0, cos(ph) * sd)) * wk;
          if (kind == 2.0) { hip = -1.45; knee = 1.4; }
          hip -= br * (sd > 0.0 ? 0.75 : 0.35); knee += br * (sd > 0.0 ? 1.15 : 0.85); // bent knees, one foot ahead
          bend(p, n, ${KNEE.toFixed(2)}, 0.0, knee * smoothstep(${(KNEE + 0.07).toFixed(2)}, ${(KNEE - 0.07).toFixed(2)}, position.y));
          bend(p, n, ${HIP.toFixed(2)}, 0.0, hip * smoothstep(${(HIP + 0.03).toFixed(2)}, ${(HIP - 0.1).toFixed(2)}, position.y));
        } else if (aPart > 2.5) {
          float sd = aPart < 3.5 ? 1.0 : -1.0, arm = sin(ph) * sd * 0.4 * wk + (1.0 - wk) * 0.03 * idle, elbow = -(0.22 + 0.3 * max(0.0, -sin(ph) * sd)) * wk - 0.12, out1 = 0.05, inn = 0.0;
          if (kind == 1.0 && sd > 0.0) { arm = -0.75 + 0.03 * idle; elbow = -1.55; inn = -0.25; }
          if (kind == 2.0) { arm = -0.45; elbow = -0.65; }
          if (kind == 3.0) { arm = 0.25; elbow = -0.2; out1 = 0.62; inn = -1.5; }
          arm -= br * 0.55; elbow -= br * 0.75; out1 += br * 0.5; // arms come up for balance
          float lower = smoothstep(${(ELB + 0.05).toFixed(2)}, ${(ELB - 0.05).toFixed(2)}, position.y), px = sd * 0.215;
          bend(p, n, ${ELB.toFixed(2)}, 0.0, elbow * lower); bendSide(p, n, ${ELB.toFixed(2)}, px, sd * inn * lower);
          bend(p, n, ${SHO.toFixed(2)}, 0.0, arm); bendSide(p, n, ${SHO.toFixed(2)}, px, sd * out1);
        } else { float up = smoothstep(0.95, 1.5, p.y); bendSide(p, n, 0.95, 0.0, (sin(ph) * 0.03 * wk + idle * 0.012 * (1.0 - wk)) * up); if (kind == 1.0) bend(p, n, 1.52, 0.0, 0.32 * smoothstep(1.5, 1.6, position.y)); if (kind == 2.0) bend(p, n, 0.93, 0.0, 0.1 * up); bend(p, n, 0.95, 0.0, 0.24 * br * up); }
        p.y += (0.5 - 0.5 * cos(ph * 2.0)) * 0.028 * wk - (kind == 2.0 ? 0.42 : 0.0) - br * 0.11;
      }`)
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 posed = position; pose(posed, objectNormal);')
    .replace('#include <begin_vertex>', withNormal ? 'vec3 transformed = posed;' : 'vec3 transformed = position; { vec3 nn = vec3(0.0); pose(transformed, nn); }');
}

export class Pedestrians {
  constructor(scene, count = 80, variants = 14, quality = 'high') {
    const rng = mulberry32(4242);
    this.peds = [];
    this.meshes = [];
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, envMapIntensity: 0.7 });
    mat.onBeforeCompile = (sh) => {
      patch(sh, true);
      // Folds and weave, so clothes do not look like plastic.
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCloth;').replace('#include <project_vertex>', '#include <project_vertex>\nvCloth = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCloth;').replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 q = vCloth; float body = step(q.y, 1.46), f = sin(q.y * 31.0 + sin(q.x * 17.0) * 2.2 + q.z * 9.0) * sin(q.x * 23.0 + q.y * 11.0 + sin(q.z * 19.0) * 1.7);
          diffuseColor.rgb *= 1.0 + body * (0.13 * f + 0.05 * sin(q.y * 900.0) * sin(q.x * 900.0)); }`);
    };
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = (sh) => patch(sh, false);
    const perVariant = Math.ceil(count / variants) + 1;
    for (let v = 0; v < variants; v++) {
      const geo = personGeo(rng, quality === 'low');
      const anim = new THREE.InstancedBufferAttribute(new Float32Array(perVariant * 4), 4);
      anim.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aAnim', anim);
      const mesh = new THREE.InstancedMesh(geo, mat, perVariant);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.customDepthMaterial = depth;
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      this.meshes.push({ mesh, anim });
    }
    const stands = [0, 1, 1, 3, 0];
    for (let k = 0; k < count; k++) {
      const v = k % variants;
      // Standers gather on busier streets (downtown and the beach strip).
      const stand = rng() < 0.15; // about a third of people end up in small standing groups
      // Most people are out on the busy streets of Downtown and Sunbay Strip.
      let i, j;
      do { i = Math.floor(rng() * N); j = Math.floor(rng() * N); } while ([0, 3].includes(districtOfCell(i, j)) && rng() < 0.75);
      const p = { v, b: blockRect(i, j), s: rng() * PER, dir: rng() < 0.5 ? 1 : -1, speed: 1.15 + rng() * 0.4, side: (rng() - 0.5) * 1.5,
        ox: 0, oz: 0, wary: 0, brace: 0, lean: 0, react: 0.75 + rng() * 0.45, phase: rng() * 10, stand, pose: stand ? pick(rng, stands) : 0, face: rng() * Math.PI * 2, size: 0.96 + rng() * 0.08, near: 0 };
      this.peds.push(p);
      // Put a friend or two next to each stander so they read as a group chatting.
      if (stand) {
        const friends = 1 + Math.floor(rng() * 2);
        for (let f = 0; f < friends && k + 1 < count; f++) { k++; this.peds.push({ ...p, v: k % variants, s: p.s + (f + 1) * 0.85, phase: rng() * 10, react: 0.75 + rng() * 0.45, pose: pick(rng, stands), size: 0.96 + rng() * 0.08, face: p.face + Math.PI * (0.7 + f * 0.6) }); }
      }
    }
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.tilt = new THREE.Quaternion(); this.axis = new THREE.Vector3(); this.pos = new THREE.Vector3(); this.scale = new THREE.Vector3(1, 1, 1);
    this.time = 0; this.reach = quality === 'low' ? 110 : 190; this.o = {};
  }

  // Position on the loop around the block, plus the inward direction toward the block.
  at(p, s, o) {
    // The lap shrinks or grows with how far in they walk, so corners join up smoothly.
    const b = p.b, w = BLOCK + 2 * OFF, inner = p.inner || 0;
    s = ((s % PER) + PER) % PER;
    const side = Math.min(3, Math.floor(s / w)), lo = -OFF + inner, hi = BLOCK + OFF - inner, k = lo + ((s - side * w) / w) * (hi - lo);
    if (side === 0) { o.x = b.x0 + k; o.z = b.z0 + lo; o.ix = 0; o.iz = 1; o.h = Math.PI / 2; }
    else if (side === 1) { o.x = b.x0 + hi; o.z = b.z0 + k; o.ix = -1; o.iz = 0; o.h = 0; }
    else if (side === 2) { o.x = b.x0 + BLOCK - k; o.z = b.z0 + hi; o.ix = 0; o.iz = -1; o.h = -Math.PI / 2; }
    else { o.x = b.x0 + lo; o.z = b.z0 + BLOCK - k; o.ix = 1; o.iz = 0; o.h = Math.PI; }
    return o;
  }

  // Is the car about to reach this person? Returns how soon, or -1. Also notes which side of the car's path they are on.
  threat(p, x, z, car) {
    const dx = x - car.x, dz = z - car.z, go = car.speed < 0 ? -1 : 1, v = Math.abs(car.speed);
    p.side1 = dx * car.fz - dz * car.fx; // meters to the car's side
    const gap = (dx * car.fx + dz * car.fz) * go - car.half;
    if (v < 1.2 || Math.abs(p.side1) > CLEAR || gap < -2 * car.half - 0.3) return -1;
    const soon = Math.max(0, gap) / v;
    return soon < p.react + (CLEAR - Math.abs(p.side1)) * 0.25 ? soon : -1; // farther to go means starting sooner
  }

  // Choose where to go: sideways out of the car's path, toward the nearer side that has room.
  dodge(p, o, car, soon) {
    const px = car.fz, pz = -car.fx; let dir = Math.abs(p.side1) < 0.12 ? (px * o.ix + pz * o.iz >= 0 ? 1 : -1) : Math.sign(p.side1);
    const depth = (d, len) => (p.ox + px * d * len) * o.ix + (p.oz + pz * d * len) * o.iz + p.inner; // how far in from the sidewalk's center line
    const room = (d, len) => { const k = depth(d, len); return k < 2.35 && k > -2.3; };
    let len = CLEAR + 0.12 - Math.abs(p.side1);
    if (!room(dir, len) && room(-dir, CLEAR + 0.12 + Math.abs(p.side1))) { dir = -dir; len = CLEAR + 0.12 + Math.abs(p.side1); }
    len = Math.max(0.5, len);
    const jump = soon < 0.5 && Math.abs(car.speed) > 5;
    p.move = { x: px * dir, z: pz * dir, len, t: 0, dur: jump ? Math.max(0.26, Math.min(0.46, len / 4.6)) : len / 2.9, done: 0, jump, hop: jump ? 0.07 + Math.min(0.11, len * 0.05) : 0 };
    p.wary = 1 + p.react;
  }

  // view: where the camera is, so only people close enough to see get drawn.
  update(dt, player, view = player) {
    this.time += dt;
    uTime.value = this.time;
    const o = this.o;
    for (const { mesh } of this.meshes) mesh.count = 0;
    for (const p of this.peds) {
      // Standers wait on the inner half of the sidewalk, near the shop fronts.
      p.inner = p.stand ? 1.3 : p.side * 0.8;
      this.at(p, p.s, o);
      let x = o.x + p.ox, z = o.z + p.oz, lift = 0, run = 0, face = null;
      const dx = x - player.x, dz = z - player.z, near = dx * dx + dz * dz, close = near < 3600;
      if (close && !p.move) { const soon = this.threat(p, x, z, player); if (soon >= 0) this.dodge(p, o, player, soon); }
      let brace = 0, lean = 0;
      if (p.move) {
        // Push off quickly, then ease into the landing.
        const m = p.move; m.t = Math.min(1, m.t + dt / m.dur);
        const e = m.jump ? 1 - (1 - m.t) ** 1.7 : m.t * m.t * (3 - 2 * m.t), step = (e - m.done) * m.len; m.done = e;
        p.ox += m.x * step; p.oz += m.z * step; face = Math.atan2(m.x, m.z);
        lift = m.hop * 4 * m.t * (1 - m.t); run = m.jump ? 0.5 : 1.15; brace = m.jump ? 0.55 + 0.45 * m.t : 0.15; lean = (m.jump ? 0.3 : 0.12) * Math.sin(Math.min(1, m.t * 1.15) * Math.PI);
        p.lx = m.x; p.lz = m.z;
        if (m.t >= 1) p.move = null;
      } else if (p.wary > 0) { p.wary -= dt; if (near < 900) face = Math.atan2(-dx, -dz); } // get their balance back and watch the car go
      else if (p.ox || p.oz) {
        const d = Math.hypot(p.ox, p.oz), go = Math.min(d, 1.35 * dt);
        const nx = x - (p.ox / d) * go * 8, nz = z - (p.oz / d) * go * 8;
        // Walk back, unless the car is sitting in the way.
        if (Math.hypot(nx - player.x, nz - player.z) > player.half + 1) { p.ox -= (p.ox / d) * go; p.oz -= (p.oz / d) * go; if (d > 0.25) face = Math.atan2(-p.ox, -p.oz); run = 1; if (d - go < 0.01) p.ox = p.oz = 0; }
      }
      // Whatever happens, nobody ever ends up inside the car: they get edged around it.
      let blocked = false;
      if (close) {
        x = o.x + p.ox; z = o.z + p.oz;
        const ex = x - player.x, ez = z - player.z, a = ex * player.fx + ez * player.fz, l = ex * player.fz - ez * player.fx, over = 1.28 - Math.abs(l);
        if (over > 0 && Math.abs(a) < player.half + 0.3) {
          const push = Math.min(over, (2.2 + Math.abs(player.speed) * 1.2) * dt) * (l < 0 ? -1 : 1);
          p.ox += player.fz * push; p.oz -= player.fx * push; blocked = true; run = Math.max(run, 0.8); p.wary = Math.max(p.wary, 0.4);
        }
      }
      const walking = !p.stand && !p.move && !blocked && p.wary <= 0 && Math.abs(p.ox) + Math.abs(p.oz) < 0.35;
      if (walking) { p.s += p.dir * p.speed * dt; run = 1; face = null; }
      x = o.x + p.ox; z = o.z + p.oz;
      const vx = x - view.x, vz = z - view.z;
      const want = face !== null ? face : p.stand ? p.face : o.h + (p.dir < 0 ? Math.PI : 0);
      // Turn toward the new heading instead of snapping to it.
      if (p.yaw === undefined) p.yaw = want;
      p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * Math.min(1, dt * (p.move ? 11 : 6));
      p.walk = (p.walk || 0) + (run - (p.walk || 0)) * Math.min(1, dt * (p.move ? 14 : 6));
      p.brace += (brace - p.brace) * Math.min(1, dt * (brace > p.brace ? 16 : 5));
      p.lean += (lean - p.lean) * Math.min(1, dt * 14);
      if (p.move) p.phase += dt * 7; // quicker steps
      if (vx * vx + vz * vz > this.reach * this.reach) continue;
      // How far in from the curb decides the ground height: street, sidewalk or lot.
      const deep = p.inner + p.ox * o.ix + p.oz * o.iz, floor = deep > 2.2 ? LOT_Y : deep < -1.8 ? 0 : SIDEWALK_Y;
      p.y = p.y === undefined ? floor : p.y + (floor - p.y) * Math.min(1, dt * 12);
      this.pos.set(x, p.y + lift, z);
      this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, p.yaw);
      if (p.lean > 0.004) this.q.premultiply(this.tilt.setFromAxisAngle(this.axis.set(p.lz, 0, -p.lx), p.lean)); // lean into the move
      this.m4.compose(this.pos, this.q, this.scale.setScalar(p.size));
      const { mesh, anim } = this.meshes[p.v], slot = mesh.count++;
      mesh.setMatrixAt(slot, this.m4);
      anim.setXYZW(slot, p.phase, p.walk, p.move || blocked || p.walk > 0.3 || p.brace > 0.1 ? 0 : p.pose, p.brace);
    }
    for (const { mesh, anim } of this.meshes) { mesh.instanceMatrix.needsUpdate = true; anim.needsUpdate = true; }
  }
}
