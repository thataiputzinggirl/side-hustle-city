// Street furniture: lamps with glowing heads and light pools, benches, bins,
// hydrants, bus shelters, planters, cafe tables and scooters. All instanced.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { box, cyl, merge, paint } from './util.js';
import { glow } from './textures.js';

const UP = new THREE.Vector3(0, 1, 0);

const P = (g, hex) => paint(g, hex);
const tube = (pts, r, hex, seg = 14, rad = 6) => P(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, rad), hex);
const rb = (w, h, d, r, x, y, z, hex) => P(new RoundedBoxGeometry(w, h, d, 2, r).translate(x, y, z), hex);
const IRON = 0x1e2124, WOOD = 0x6f4a30;

const SHAPES = {
  bench: () => merge([
    ...[-0.17, -0.06, 0.05, 0.16].map((z) => rb(1.8, 0.035, 0.09, 0.012, 0, 0.46, z, WOOD)), ...[0.62, 0.74, 0.86].map((y, i) => rb(1.8, 0.09, 0.035, 0.012, 0, y, -0.24 - i * 0.03, WOOD)),
    ...[-0.8, 0, 0.8].flatMap((x) => [tube([[x, 0, 0.2], [x, 0.3, 0.17], [x, 0.44, 0.14], [x, 0.44, -0.18], [x, 0.6, -0.26], [x, 0.94, -0.35]], 0.022, IRON), tube([[x, 0, -0.26], [x, 0.25, -0.2], [x, 0.43, -0.14]], 0.022, IRON)]),
    ...[-0.8, 0.8].map((x) => tube([[x, 0.44, 0.2], [x, 0.66, 0.2], [x, 0.68, 0.05], [x, 0.66, -0.26]], 0.02, IRON)),
  ]),
  bin: () => { // slatted steel street bin
    const g = [cyl(0.27, 0.25, 0.8, 18, 0, 0.45, 0, 0x14395c)];
    for (let k = 0; k < 20; k++) { const a = (k / 20) * 6.283, s = new THREE.BoxGeometry(0.05, 0.86, 0.018); s.translate(0, 0.47, 0.295); s.rotateY(a); g.push(P(s, 0x1f5e96)); }
    for (const y of [0.08, 0.9]) g.push(P(new THREE.TorusGeometry(0.305, 0.022, 6, 24).rotateX(Math.PI / 2).translate(0, y, 0), 0x1a4f80));
    g.push(P(new THREE.SphereGeometry(0.31, 18, 7, 0, 6.3, 0, 1.2).scale(1, 0.55, 1).translate(0, 0.9, 0), 0x1a4f80), cyl(0.12, 0.12, 0.04, 14, 0, 1.06, 0, 0x0b0c0d));
    return merge(g);
  },
  hydrant: () => { const R = 0xc9a227, g = [cyl(0.17, 0.19, 0.08, 14, 0, 0.04, 0, R), cyl(0.12, 0.13, 0.52, 14, 0, 0.32, 0, R), cyl(0.17, 0.17, 0.05, 14, 0, 0.56, 0, R), P(new THREE.SphereGeometry(0.14, 14, 7, 0, 6.3, 0, 1.6).translate(0, 0.58, 0), 0xd8d5ce), cyl(0.035, 0.04, 0.08, 6, 0, 0.75, 0, R)];
    g.push(P(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 10).rotateZ(Math.PI / 2).translate(0, 0.42, 0), R), P(new THREE.CylinderGeometry(0.08, 0.08, 0.2, 12).rotateX(Math.PI / 2).translate(0, 0.4, 0.12), 0xd8d5ce)); return merge(g); },
  busStop: () => merge([
    rb(3.6, 0.1, 1.6, 0.04, 0, 2.5, 0, 0x34383d), box(3.3, 0.02, 1.3, 0, 2.44, 0, 0xe9edf0),
    ...[[-1.7, -0.66], [1.7, -0.66], [-1.7, 0.62], [1.7, 0.62]].map(([x, z]) => box(0.07, 2.45, 0.07, x, 1.22, z, 0x34383d)),
    box(3.4, 0.05, 0.05, 0, 0.3, -0.66, 0x34383d), rb(2.3, 0.05, 0.38, 0.02, -0.4, 0.5, -0.4, WOOD), box(0.05, 0.5, 0.3, -1.4, 0.25, -0.4, IRON), box(0.05, 0.5, 0.3, 0.6, 0.25, -0.4, IRON),
    box(0.08, 1.9, 1.1, 1.72, 1.35, 0, 0x22262a), box(0.02, 1.7, 0.95, 1.665, 1.35, 0, 0xd9592e), box(0.02, 0.5, 0.8, 1.655, 1.7, 0, 0xf4efe4),
    cyl(0.04, 0.04, 3.2, 8, 2.5, 1.6, 0.6, 0x9aa1a6), rb(0.5, 0.9, 0.05, 0.02, 2.5, 2.8, 0.6, 0x1c57a8), box(0.36, 0.2, 0.06, 2.5, 2.98, 0.6, 0xf4f6f8), box(0.36, 0.05, 0.06, 2.5, 2.74, 0.6, 0xf4f6f8), box(0.36, 0.05, 0.06, 2.5, 2.62, 0.6, 0xf4f6f8),
  ]),
  planter: () => merge([box(1.62, 0.5, 0.95, 0, 0.25, 0, 0x8f877c), box(1.62, 0.07, 1.05, 0, 0.52, 0, 0xa69e92), box(1.5, 0.02, 0.84, 0, 0.56, 0, 0x33271d)]),
  scooter: () => { const C = 0x5b35a8, wheel = (z) => [P(new THREE.TorusGeometry(0.1, 0.032, 8, 20).rotateY(Math.PI / 2).translate(0, 0.13, z), 0x121314), P(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 12).rotateZ(Math.PI / 2).translate(0, 0.13, z), 0x4a4d52)];
    return merge([...wheel(0.48), ...wheel(-0.5), rb(0.16, 0.05, 0.74, 0.02, 0, 0.19, -0.06, 0x1a1b1e), rb(0.17, 0.03, 0.78, 0.012, 0, 0.165, -0.06, C), tube([[0, 0.2, 0.32], [0, 0.34, 0.42], [0, 0.6, 0.39], [0, 1.1, 0.3]], 0.028, C), tube([[0, 0.14, -0.5], [0, 0.26, -0.48], [0, 0.22, -0.3]], 0.025, C), P(new THREE.CylinderGeometry(0.016, 0.016, 0.48, 8).rotateZ(Math.PI / 2).translate(0, 1.12, 0.3), 0x1a1b1e), rb(0.1, 0.08, 0.07, 0.02, 0, 1.14, 0.33, 0x1a1b1e), P(new THREE.TorusGeometry(0.12, 0.016, 5, 12, 2.2).rotateY(Math.PI / 2).translate(0, 0.14, 0.48), C), tube([[0, 0.17, -0.1], [-0.12, 0.08, -0.12], [-0.16, 0.01, -0.12]], 0.012, 0x3a3d42)]); },
  newsbox: () => merge([[-0.32, 0xa32a24], [0.32, 0x1f5e96]].flatMap(([x, c]) => [rb(0.5, 0.62, 0.42, 0.03, x, 0.74, 0, c), box(0.38, 0.32, 0.02, x, 0.84, 0.215, 0xd9dde0), box(0.3, 0.2, 0.01, x, 0.82, 0.23, 0x6b7075), box(0.12, 0.04, 0.05, x, 0.6, 0.23, 0x2b2e32), ...[-0.2, 0.2].map((o) => box(0.04, 0.45, 0.34, x + o, 0.22, 0, 0x2b2e32))])),
  meter: () => merge([cyl(0.03, 0.035, 1.05, 8, 0, 0.52, 0, 0x6c7277), rb(0.17, 0.26, 0.11, 0.04, 0, 1.17, 0, 0x33373b), box(0.1, 0.07, 0.01, 0, 1.22, 0.06, 0x9fb5a8)]),
  table: () => { const g = [cyl(0.36, 0.36, 0.03, 22, 0, 0.73, 0, 0xe6e1d8), cyl(0.03, 0.03, 0.72, 8, 0, 0.36, 0, IRON), cyl(0.22, 0.24, 0.03, 16, 0, 0.02, 0, IRON), cyl(0.02, 0.02, 2.4, 8, 0, 1.2, 0, 0xd9d4ca), P(new THREE.ConeGeometry(1.35, 0.5, 8, 1, true).translate(0, 2.4, 0), 0xb4402f)];
    for (const s of [-1, 1]) g.push(rb(0.42, 0.04, 0.42, 0.015, s * 0.72, 0.45, 0, 0x8d6a48), rb(0.04, 0.4, 0.4, 0.015, s * 0.94, 0.7, 0, 0x8d6a48), ...[[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]].map(([a, b]) => cyl(0.014, 0.014, 0.44, 5, s * 0.72 + a, 0.22, b, IRON))); return merge(g); },
  pole: () => merge([cyl(0.17, 0.2, 0.5, 12, 0, 0.25, 0, 0x3a3e42), cyl(0.065, 0.12, 7.4, 12, 0, 3.9, 0, 0x4a4f54), tube([[0, 7.3, 0], [0, 7.75, 0.25], [0, 7.95, 0.9], [0, 7.95, 1.9]], 0.05, 0x4a4f54, 16, 8), rb(0.34, 0.1, 0.8, 0.04, 0, 7.93, 2.15, 0x35393e), cyl(0.04, 0.04, 0.1, 8, 0, 8.02, 2.1, 0x2b2e32)]),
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
export function buildProps(root, props, quality) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide });
  for (const kind of ['bench', 'bin', 'hydrant', 'busStop', 'planter', 'scooter', 'newsbox', 'meter', 'table']) {
    if (props[kind] && props[kind].length) root.add(instancedFrom(SHAPES[kind](), mat, props[kind]));
  }
  // Lamps: pole and arm, a glowing head, and a soft pool of light on the ground at night.
  root.add(instancedFrom(SHAPES.pole(), mat, props.lamps));
  const headMat = new THREE.MeshBasicMaterial({ color: 0xcfd2d6 });
  const head = new THREE.PlaneGeometry(0.24, 0.6); head.rotateX(Math.PI / 2); head.translate(0, 7.87, 2.15);
  root.add(instancedFrom(head, headMat, props.lamps, false));
  // On High the pool multiplies what is already there, so the road's own texture shows in the light.
  const high = quality !== 'low';
  const poolMat = new THREE.MeshBasicMaterial({ map: glow(), color: high ? new THREE.Color(1, 0.76, 0.46).multiplyScalar(2.1) : 0xffcf92, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4,
    ...(high ? { blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor } : { blending: THREE.AdditiveBlending }), premultipliedAlpha: false });
  if (high) poolMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb *= diffuseColor.a;').replace('#include <fog_fragment>', ''); };
  const pool = new THREE.PlaneGeometry(26, 26); pool.rotateX(-Math.PI / 2); pool.translate(0, 0.02, 2.6);
  root.add(instancedFrom(pool, poolMat, props.lamps, false));
  return { headMat, poolMat, poolPower: high ? 1 : 0.4 };
}
