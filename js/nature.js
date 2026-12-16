// Royal palms, leafy street trees, pines, clipped hedges and flowers. Each kind
// has a few shapes, and every copy in the city is an instance of one of them.
import * as THREE from 'three';
import { bark, palmBark, frond, leaves } from './textures.js';
import { merge, paint, mulberry32 } from './util.js';

const UP = new THREE.Vector3(0, 1, 0);
export const uWind = { value: 0 };

function segment(a, b, r0, r1, sides = 8, v0 = 0, v1 = 1) {
  const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, sides, 1, true);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, v0 + (v1 - v0) * uv.getY(i));
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}
// Point every normal away from a center, so a mass of cards shades like one soft volume.
function puff(g, cx, cy, cz, lift = 0.35) {
  const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.set(p.getX(i) - cx, p.getY(i) - cy, p.getZ(i) - cz).normalize(); v.y += lift; v.normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}

function palmShape(rng, low) {
  const h = 8.6 + rng() * 3.2, lean = 0.02 + rng() * 0.07, segs = low ? 7 : 14, sides = low ? 8 : 14, parts = [];
  const at = (t) => new THREE.Vector3(lean * h * t * t, h * t, 0);
  const rad = (t) => 0.2 + 0.1 * Math.exp(-t * 14) + 0.035 * Math.sin(t * 3.1); // a slight belly, and a flared foot
  for (let i = 0; i < segs; i++) { const t0 = i / segs, t1 = (i + 1) / segs; parts.push(paint(segment(at(t0), at(t1), rad(t0), rad(t1), sides, t0 * 4, t1 * 4), 0xffffff)); }
  const top = at(1), shaft = segment(top, new THREE.Vector3(top.x + lean, top.y + 1.5, 0), 0.2, 0.1, sides); parts.push(paint(shaft, 0x7d9a4e)); // green crownshaft
  const trunk = merge(parts), fronds = [], n = low ? 12 : 19, cy = top.y + 1.35;
  for (let k = 0; k < n; k++) {
    const tier = k / n, L = 3.5 + rng() * 0.9, g = new THREE.PlaneGeometry(1.45, L, 2, low ? 6 : 11), p = g.attributes.position, up = 1.15 - tier * 1.35 + rng() * 0.15, curl = 1.25 + rng() * 0.5;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), t = p.getY(i) / L + 0.5, a = up - t * curl * 0.62; // the frond arcs over as it reaches out
      const r = L * t * Math.cos(up - t * curl * 0.35), y = L * t * Math.sin(a) * 0.92;
      p.setXYZ(i, x, y - Math.abs(x) * (0.34 + 0.5 * t), r);
    }
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    g.rotateY(k * 2.4 + rng() * 0.3); g.translate(top.x + lean, cy, 0); g.computeVertexNormals();
    fronds.push(paint(puff(g, top.x, cy - 1.6, 0, 0.2), tier > 0.93 ? 0xc8b07a : tier > 0.6 ? 0xc6cfa6 : 0xffffff));
  }
  return { trunk, crown: merge(fronds) };
}

// Leafy tree: a forked trunk, and a canopy of many small leafy twigs.
function treeShape(rng, low, tall = 1) {
  const parts = [], fork = new THREE.Vector3(0.05, 2.5 * tall, 0);
  parts.push(paint(segment(new THREE.Vector3(), fork, 0.2, 0.13, 10, 0, 1.4), 0xffffff));
  const blobs = [];
  for (let b = 0; b < 6; b++) {
    const a = (b / 6) * Math.PI * 2 + rng() * 0.6, out = b === 5 ? 0.2 : 1.15 + rng() * 0.7, end = new THREE.Vector3(Math.cos(a) * out, (4.1 + rng() * 1.5 + (b === 5 ? 1 : 0)) * tall, Math.sin(a) * out), mid = fork.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 0.25, 0));
    parts.push(paint(segment(fork, mid, 0.085, 0.06, 6), 0xffffff), paint(segment(mid, end, 0.06, 0.02, 5), 0xffffff));
    blobs.push([end.x, end.y, end.z, 1.15 + rng() * 0.5]);
  }
  const trunk = merge(parts), cards = [], cy = 4.2 * tall;
  blobs.forEach(([bx, by, bz, r]) => {
    for (let k = 0; k < (low ? 9 : 24); k++) {
      const s = (low ? 1.7 : 1.15) + rng() * 0.4, g = new THREE.PlaneGeometry(s, s), d = new THREE.Vector3(rng() - 0.5, rng() - 0.42, rng() - 0.5).normalize().multiplyScalar(r * (0.5 + rng() * 0.55));
      g.rotateX(rng() * Math.PI); g.rotateY(rng() * Math.PI * 2);
      g.translate(bx + d.x, by + d.y * 0.8, bz + d.z);
      const shade = Math.min(1, 0.42 + 0.58 * Math.min(1, Math.max(0, (by + d.y - cy + 1.3) / 3.2)) * (0.75 + 0.35 * Math.hypot(bx + d.x, bz + d.z) / 2)), c = Math.round(255 * shade);
      cards.push(paint(puff(g, 0, cy - 0.4, 0), (c << 16) | (c << 8) | c));
    }
  });
  return { trunk, crown: merge(cards) };
}

function pineShape(rng, low) {
  const trunk = paint(segment(new THREE.Vector3(), new THREE.Vector3(0, 8, 0), 0.22, 0.04, 8, 0, 3), 0xffffff), cards = [];
  for (let k = 0; k < (low ? 26 : 70); k++) {
    const t = k / (low ? 26 : 70), y = 1.7 + t * 6.3, r = 2.2 * (1 - t) + 0.25, g = new THREE.PlaneGeometry(0.9 + r * 0.35, r * 1.25);
    g.translate(0, r * 0.55, 0); g.rotateX(Math.PI / 2 + 0.32); g.rotateY(k * 2.4); g.translate(0, y, 0);
    cards.push(paint(puff(g, 0, y - 1.1, 0), [0x9db59a, 0xb4c7ac, 0x86a288][k % 3]));
  }
  return { trunk, crown: merge(cards) };
}

// A clipped hedge block: a dark core with leafy faces.
function hedgeShape(rng, low) {
  const cards = [];
  for (let k = 0; k < (low ? 9 : 24); k++) {
    const g = new THREE.PlaneGeometry(0.62, 0.62), f = k % 5, a = rng() - 0.5, b = rng();
    g.rotateZ(rng() * 6.28);
    if (f === 4) { g.rotateX(-Math.PI / 2 + (rng() - 0.5) * 0.7); g.translate(a * 0.9, 0.82, (rng() - 0.5) * 0.9); } else { g.rotateX((rng() - 0.5) * 0.6 - 0.2); g.translate(a * 0.8, 0.22 + b * 0.5, 0.44); g.rotateY((f * Math.PI) / 2); }
    const c = Math.round(255 * (0.5 + 0.5 * (f === 4 ? 1 : b) + rng() * 0.05)) & 255;
    cards.push(paint(puff(g, 0, 0.2, 0, 0.5), (Math.min(255, c) << 16) | (Math.min(255, c) << 8) | Math.min(255, c)));
  }
  return merge(cards);
}

// Leaves let light through, so the side facing away from the sun never goes black.
function cardMaterial(tex, sway) {
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.62, envMapIntensity: 0.3 });
  m.color.setScalar(0.62);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = uWind;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      { vec3 o = instanceMatrix[3].xyz; float w = uWind + o.x * 0.21 + o.z * 0.17, k = ${sway.toFixed(3)} * max(0.0, transformed.y - 1.0) * 0.12;
        transformed.x += (sin(w * 1.1) + 0.5 * sin(w * 2.7 + transformed.z * 1.7)) * k; transformed.z += (cos(w * 0.9) + 0.5 * sin(w * 3.1 + transformed.x * 1.9)) * k; }
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        { float back = max(0.0, dot(-normal, directionalLights[0].direction)) * 0.35 + pow(max(0.0, dot(-normalize(vViewPosition), -directionalLights[0].direction)), 3.0) * 0.3;
          reflectedLight.directDiffuse += directionalLights[0].color * back * diffuseColor.rgb * vec3(0.5, 0.62, 0.16); }
        #endif`);
  };
  m.customProgramCacheKey = () => 'leaf' + sway;
  return m;
}
const depthFor = (tex) => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.4, side: THREE.DoubleSide });

function place(geo, mat, items, depthMat, castShadow = true) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  items.forEach((it, k) => {
    q.setFromAxisAngle(UP, it.rot ?? 0);
    p.set(it.x, it.y ?? 0, it.z); s.setScalar(it.s ?? 1);
    m.compose(p, q, s);
    mesh.setMatrixAt(k, m);
    mesh.setColorAt(k, c.set(it.color ?? 0xffffff));
  });
  mesh.count = items.length;
  mesh.castShadow = castShadow; mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  if (depthMat) mesh.customDepthMaterial = depthMat;
  return mesh;
}
// Split a list into neighborhoods, so the graphics card can skip the ones out of view.
function placeChunks(root, geo, mat, items, depthMat, shadow) {
  const groups = new Map();
  for (const it of items) { const k = Math.floor(it.x / 120) + ',' + Math.floor(it.z / 120); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(it); }
  for (const list of groups.values()) { const mesh = place(geo, mat, list, depthMat, shadow); mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 2; mesh.frustumCulled = true; root.add(mesh); }
}

const LEAF_TINTS = [0x7c9f3c, 0x8fad38, 0x668c34, 0xa8b034, 0x789e3e, 0xf0c21c];

// items: { palms, trees, pines, hedge, flowers }, each {x, z, y?, s?, rot?}
export function buildNature(root, items, quality) {
  const rng = mulberry32(99), low = quality === 'low';
  const trunkMat = new THREE.MeshStandardMaterial({ map: bark(), vertexColors: true, roughness: 0.95 }), palmMat = new THREE.MeshStandardMaterial({ map: palmBark(), vertexColors: true, roughness: 0.85 });
  const frondMat = cardMaterial(frond(), 0.22), frondDepth = depthFor(frond());
  const leafMat = cardMaterial(leaves(), 0.12), leafDepth = depthFor(leaves()), hedgeMat = cardMaterial(leaves(), 0);
  const PV = 3, TV = 3;
  for (let v = 0; v < PV; v++) {
    const shape = palmShape(rng, low), list = items.palms.filter((_, i) => i % PV === v).map((p, i) => ({ ...p, rot: p.rot ?? i * 2.4, color: 0xffffff }));
    placeChunks(root, shape.trunk, palmMat, list);
    placeChunks(root, shape.crown, frondMat, list.map((p, i) => ({ ...p, color: [0xe6efc6, 0xd2e0b0, 0xf2f0c8][(i + v) % 3] })), frondDepth);
  }
  for (let v = 0; v < TV; v++) {
    const shape = treeShape(rng, low, 0.92 + v * 0.12), list = items.trees.filter((_, i) => i % TV === v).map((t, i) => ({ ...t, rot: t.rot ?? i * 1.7 }));
    placeChunks(root, shape.trunk, trunkMat, list.map((t) => ({ ...t, color: 0xd8cdbf })));
    placeChunks(root, shape.crown, leafMat, list.map((t, i) => ({ ...t, color: t.color ?? LEAF_TINTS[(i * 5 + v) % LEAF_TINTS.length] })), leafDepth);
  }
  const pine = pineShape(rng, low), pines = items.pines.map((p, i) => ({ ...p, rot: i * 1.3 }));
  placeChunks(root, pine.trunk, trunkMat, pines); placeChunks(root, pine.crown, frondMat, pines.map((p) => ({ ...p, color: 0x9fb58e })), frondDepth);
  // Hedges: solid cores under leafy faces.
  const core = new THREE.BoxGeometry(0.86, 0.8, 0.86); core.translate(0, 0.4, 0);
  placeChunks(root, core, new THREE.MeshStandardMaterial({ color: 0x2a3a1a, roughness: 1 }), items.hedge.map((h) => ({ ...h, color: 0xffffff })));
  placeChunks(root, hedgeShape(rng, low), hedgeMat, items.hedge.map((b, i) => ({ ...b, rot: ((i * 7) % 4) * (Math.PI / 2), color: [0x7f9a45, 0x8ca24a, 0x72903f][i % 3] })), leafDepth, false);
  placeChunks(root, hedgeShape(rng, low), hedgeMat, items.flowers.map((b, i) => ({ ...b, rot: i, color: [0xffd23a, 0xf59a2c, 0xff7d9c][i % 3] })), leafDepth, false);
}
