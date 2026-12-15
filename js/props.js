// Street furniture: lamps with glowing heads and light pools, benches, bins,
// hydrants, bus stops, planters and scooters. All instanced.
import * as THREE from 'three';
import { box, cyl, merge, paint } from './util.js';
import { glow } from './textures.js';

const UP = new THREE.Vector3(0, 1, 0);

const SHAPES = {
  bench: () => merge([
    box(1.8, 0.06, 0.12, 0, 0.48, -0.15, 0x9a6b42), box(1.8, 0.06, 0.12, 0, 0.48, 0, 0x9a6b42), box(1.8, 0.06, 0.12, 0, 0.48, 0.15, 0x9a6b42),
    box(1.8, 0.12, 0.05, 0, 0.75, -0.24, 0x9a6b42), box(1.8, 0.12, 0.05, 0, 0.92, -0.26, 0x9a6b42),
    box(0.08, 0.5, 0.45, -0.8, 0.25, 0, 0x2f3238), box(0.08, 0.5, 0.45, 0.8, 0.25, 0, 0x2f3238),
    box(0.06, 0.55, 0.06, -0.8, 0.72, -0.25, 0x2f3238), box(0.06, 0.55, 0.06, 0.8, 0.72, -0.25, 0x2f3238),
  ]),
  bin: () => merge([cyl(0.3, 0.27, 0.95, 12, 0, 0.475, 0, 0x2f6fd1), cyl(0.33, 0.33, 0.08, 12, 0, 0.98, 0, 0x264f96)]),
  hydrant: () => merge([
    cyl(0.16, 0.18, 0.62, 10, 0, 0.31, 0, 0xd93a2e), cyl(0.2, 0.2, 0.06, 10, 0, 0.62, 0, 0xd93a2e),
    cyl(0.1, 0.16, 0.14, 10, 0, 0.72, 0, 0xe8c23a),
    (() => { const g = new THREE.CylinderGeometry(0.06, 0.06, 0.42, 8); g.rotateZ(Math.PI / 2); g.translate(0, 0.42, 0); return paint(g, 0xd93a2e); })(),
  ]),
  busStop: () => merge([
    box(3.2, 0.1, 1.4, 0, 2.45, 0, 0x2f3238), box(3.2, 2.2, 0.06, 0, 1.3, -0.62, 0x8fb4c8),
    box(0.08, 2.4, 0.08, -1.55, 1.2, -0.62, 0x2f3238), box(0.08, 2.4, 0.08, 1.55, 1.2, -0.62, 0x2f3238),
    box(0.08, 2.4, 0.08, -1.55, 1.2, 0.6, 0x2f3238), box(0.08, 2.4, 0.08, 1.55, 1.2, 0.6, 0x2f3238),
    box(2.4, 0.08, 0.4, 0, 0.5, -0.35, 0x9a6b42),
    box(0.08, 2.9, 0.08, 2.2, 1.45, 0.6, 0x9aa1ab), box(0.55, 0.55, 0.05, 2.2, 2.75, 0.6, 0x2b66c9),
  ]),
  planter: () => merge([box(1.6, 0.55, 1.6, 0, 0.275, 0, 0xcfc6ba), box(1.4, 0.05, 1.4, 0, 0.56, 0, 0x5a4232)]),
  scooter: () => {
    const w1 = new THREE.CylinderGeometry(0.12, 0.12, 0.05, 12); w1.rotateZ(Math.PI / 2); w1.translate(0, 0.12, 0.45);
    const w2 = w1.clone(); w2.translate(0, 0, -0.9);
    const stem = new THREE.BoxGeometry(0.05, 1.0, 0.05); stem.rotateX(-0.25); stem.translate(0, 0.62, 0.38);
    return merge([paint(w1, 0x18181b), paint(w2, 0x18181b), box(0.16, 0.06, 0.9, 0, 0.17, 0, 0x7c4dff), paint(stem, 0x7c4dff), box(0.5, 0.04, 0.04, 0, 1.1, 0.5, 0x18181b)]);
  },
  newsbox: () => merge([box(0.5, 0.9, 0.45, -0.3, 0.45, 0, 0xc93a3a), box(0.5, 0.9, 0.45, 0.3, 0.45, 0, 0x2f6fd1), box(0.4, 0.3, 0.02, -0.3, 0.75, 0.23, 0xe8e8e8)]),
  pole: () => {
    const p = new THREE.CylinderGeometry(0.07, 0.12, 7.6, 8); p.translate(0, 3.8, 0);
    const arm = new THREE.BoxGeometry(0.09, 0.09, 2.2); arm.translate(0, 7.5, 1.0);
    return merge([paint(p, 0x3b3f47), paint(arm, 0x3b3f47), box(0.5, 0.14, 0.9, 0, 7.42, 2.05, 0x2b2e34)]);
  },
};

function instancedFrom(geo, mat, items, shadow = true) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  items.forEach((it, k) => { q.setFromAxisAngle(UP, it.rot || 0); p.set(it.x, it.y || 0, it.z); m.compose(p, q, s); mesh.setMatrixAt(k, m); });
  mesh.count = items.length;
  mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false;
  return mesh;
}

// props: { lamps: [], bench: [], bin: [], ... } with {x, y, z, rot}; rot turns +z toward the street.
export function buildProps(root, props) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 });
  for (const kind of ['bench', 'bin', 'hydrant', 'busStop', 'planter', 'scooter', 'newsbox']) {
    if (props[kind] && props[kind].length) root.add(instancedFrom(SHAPES[kind](), mat, props[kind]));
  }
  // Lamps: pole and arm, a glowing head, and a soft pool of light on the ground at night.
  root.add(instancedFrom(SHAPES.pole(), mat, props.lamps));
  const headMat = new THREE.MeshBasicMaterial({ color: 0xcfd2d6 });
  const head = new THREE.PlaneGeometry(0.42, 0.8); head.rotateX(Math.PI / 2); head.translate(0, 7.34, 2.05);
  root.add(instancedFrom(head, headMat, props.lamps, false));
  const poolMat = new THREE.MeshBasicMaterial({ map: glow(), color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 });
  const pool = new THREE.PlaneGeometry(10, 10); pool.rotateX(-Math.PI / 2); pool.translate(0, 0.3, 2.4);
  root.add(instancedFrom(pool, poolMat, props.lamps, false));
  return { headMat, poolMat };
}
