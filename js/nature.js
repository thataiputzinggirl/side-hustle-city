// Palms, leafy street trees, pines and bushes. Each kind has a few shapes,
// and every copy in the city is an instance of one of them.
import * as THREE from 'three';
import { bark, frond, leaves } from './textures.js';
import { merge, paint, mulberry32 } from './util.js';

const UP = new THREE.Vector3(0, 1, 0);

function segment(a, b, r0, r1, sides = 8) {
  const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, sides, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

function palmShape(rng) {
  const h = 8.5 + rng() * 3, lean = 0.08 + rng() * 0.12, segs = 10, parts = [];
  const at = (t) => new THREE.Vector3(lean * h * t * t, h * t, 0);
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    parts.push(paint(segment(at(t0), at(t1), 0.34 - 0.16 * t0, 0.34 - 0.16 * t1), 0xffffff));
  }
  const top = at(1);
  const bulb = new THREE.SphereGeometry(0.42, 8, 6); bulb.scale(1, 1.4, 1); bulb.translate(top.x, top.y - 0.1, top.z);
  parts.push(paint(bulb, 0x8a7a4a));
  const trunk = merge(parts);
  const fronds = [], n = 13;
  for (let k = 0; k < n; k++) {
    const g = new THREE.PlaneGeometry(1.15, 4.8, 2, 12);
    const p = g.attributes.position, droop = 2.2 + rng() * 1.2, lift = 0.9 + rng() * 0.6;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), t = (p.getY(i) + 2.4) / 4.8;
      p.setXYZ(i, x, Math.sin(t * 1.3) * lift - t * t * droop - Math.abs(x) * 0.35, t * 4.6);
    }
    g.rotateX(-0.15 + rng() * 0.3);
    g.rotateY((k / n) * Math.PI * 2 + rng() * 0.3);
    g.translate(top.x, top.y + 0.1, top.z);
    g.computeVertexNormals();
    fronds.push(paint(g, k % 5 === 0 ? 0xc9b46a : 0xffffff));
  }
  return { trunk, crown: merge(fronds) };
}

// Leafy tree: a trunk with branches, and a canopy made of many leaf cards.
function treeShape(rng, tall = 1) {
  const parts = [];
  const base = new THREE.Vector3(0, 0, 0), top = new THREE.Vector3(0, 3.4 * tall, 0);
  parts.push(paint(segment(base, top, 0.26, 0.14, 7), 0xffffff));
  for (let b = 0; b < 4; b++) {
    const a = (b / 4) * Math.PI * 2 + rng(), s = new THREE.Vector3(0, (2.2 + rng() * 0.8) * tall, 0);
    parts.push(paint(segment(s, s.clone().add(new THREE.Vector3(Math.cos(a) * 1.5, 1.2, Math.sin(a) * 1.5)), 0.1, 0.05, 5), 0xffffff));
  }
  const trunk = merge(parts);
  const cards = [], blobs = [];
  for (let b = 0; b < 5; b++) blobs.push([(rng() - 0.5) * 2.2, (4.3 + rng() * 1.6) * tall, (rng() - 0.5) * 2.2, 1.5 + rng() * 0.7]);
  blobs.forEach(([bx, by, bz, r]) => {
    for (let k = 0; k < 22; k++) {
      const g = new THREE.PlaneGeometry(1.9, 1.9);
      g.rotateX(rng() * Math.PI); g.rotateY(rng() * Math.PI * 2); g.rotateZ(rng() * Math.PI);
      const d = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize().multiplyScalar(r * (0.55 + rng() * 0.5));
      g.translate(bx + d.x, by + d.y * 0.8, bz + d.z);
      const shade = 0.55 + 0.45 * Math.min(1, Math.max(0, (d.y / r + 1) / 2)); // darker underneath
      const c = Math.round(255 * shade);
      cards.push(paint(g, (c << 16) | (c << 8) | c));
    }
  });
  return { trunk, crown: merge(cards) };
}

function pineShape(rng) {
  const parts = [paint(segment(new THREE.Vector3(), new THREE.Vector3(0, 2.4, 0), 0.24, 0.16, 6), 0x6d4c33)];
  for (let k = 0; k < 4; k++) {
    const g = new THREE.ConeGeometry(2.3 - k * 0.45, 2.6, 9, 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.85 + rng() * 0.3), p.getY(i) + rng() * 0.2, p.getZ(i) * (0.85 + rng() * 0.3));
    g.translate(0, 2.4 + k * 1.45, 0);
    g.computeVertexNormals();
    parts.push(paint(g, [0x2e6b3c, 0x2a6238, 0x347643, 0x3b7f49][k]));
  }
  return merge(parts);
}

function bushShape(rng) {
  const cards = [];
  for (let k = 0; k < 16; k++) {
    const g = new THREE.PlaneGeometry(1.1, 1.1);
    g.rotateX(rng() * Math.PI); g.rotateY(rng() * Math.PI);
    const a = rng() * Math.PI * 2, r = rng() * 0.55;
    g.translate(Math.cos(a) * r, 0.45 + rng() * 0.45, Math.sin(a) * r);
    const c = Math.round(255 * (0.6 + rng() * 0.4));
    cards.push(paint(g, (c << 16) | (c << 8) | c));
  }
  return merge(cards);
}

function cardMaterial(tex) {
  return new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 });
}
function depthFor(tex) {
  return new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.4 });
}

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

const LEAF_TINTS = [0x6fa64a, 0x86b844, 0x5a9a45, 0xa8c24a, 0x7fb04c];

// items: { palms: [], trees: [], pines: [], bushes: [] }, each {x, z, y?, s?, rot?}
export function buildNature(root, items) {
  const rng = mulberry32(99);
  const barkMat = new THREE.MeshStandardMaterial({ map: bark(), vertexColors: true, roughness: 0.9 });
  const frondMat = cardMaterial(frond()), frondDepth = depthFor(frond());
  const leafMat = cardMaterial(leaves()), leafDepth = depthFor(leaves());
  const pineMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const PV = 3, TV = 3;
  const palms = Array.from({ length: PV }, () => palmShape(rng));
  const trees = Array.from({ length: TV }, (_, i) => treeShape(rng, 0.9 + i * 0.12));
  const tint = (i) => LEAF_TINTS[i % LEAF_TINTS.length];
  for (let v = 0; v < PV; v++) {
    const list = items.palms.filter((_, i) => i % PV === v).map((p, i) => ({ ...p, rot: p.rot ?? (i * 2.4), color: 0xffffff }));
    root.add(place(palms[v].trunk, barkMat, list));
    root.add(place(palms[v].crown, frondMat, list.map((p, i) => ({ ...p, color: [0x9fcf6a, 0x8cc25c, 0xb2d873][(i + v) % 3] })), frondDepth));
  }
  for (let v = 0; v < TV; v++) {
    const list = items.trees.filter((_, i) => i % TV === v).map((t, i) => ({ ...t, rot: t.rot ?? i * 1.7 }));
    root.add(place(trees[v].trunk, barkMat, list.map((t) => ({ ...t, color: 0x8a7462 }))));
    root.add(place(trees[v].crown, leafMat, list.map((t, i) => ({ ...t, color: t.color ?? tint(i + v) })), leafDepth));
  }
  root.add(place(pineShape(rng), pineMat, items.pines.map((p, i) => ({ ...p, rot: i * 1.3 }))));
  root.add(place(bushShape(rng), leafMat, items.bushes.map((b, i) => ({ ...b, rot: i * 2.1, color: b.color ?? [0x5f9a3c, 0x6fa842, 0x4f8a38][i % 3] })), leafDepth, false));
}
