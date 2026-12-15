// Detailed cars built from code. A side profile is extruded with rounded edges
// for the body, a narrower greenhouse becomes the glass, and wheels, lights,
// trim, plates and a soft contact shadow are added on top.
import * as THREE from 'three';
import { box, cyl, merge, paint } from './util.js';
import { plate, glow } from './textures.js';

const TYPES = {
  sedan: { L: 4.7, W: 1.86, wb: 2.8, wr: 0.36, belt: 0.98, hood: 0.86, trunk: 0.97, roof: 1.45, cf: 0.92, rf: 0.12, rb: -0.78, cb: -1.42 },
  coupe: { L: 4.5, W: 1.88, wb: 2.68, wr: 0.36, belt: 0.92, hood: 0.8, trunk: 0.93, roof: 1.33, cf: 0.72, rf: -0.08, rb: -0.82, cb: -1.62 },
  hatch: { L: 3.95, W: 1.78, wb: 2.5, wr: 0.33, belt: 0.98, hood: 0.88, trunk: 1.0, roof: 1.5, cf: 0.92, rf: 0.25, rb: -1.5, cb: -1.84 },
  suv: { L: 4.7, W: 1.96, wb: 2.85, wr: 0.43, belt: 1.24, hood: 1.18, trunk: 1.24, roof: 1.98, cf: 1.15, rf: 0.88, rb: -2.2, cb: -2.3 },
  sports: { L: 4.6, W: 2.02, wb: 2.7, wr: 0.37, belt: 0.82, hood: 0.66, trunk: 0.88, roof: 1.16, cf: 0.5, rf: -0.28, rb: -0.95, cb: -1.95 },
  convertible: { L: 4.55, W: 1.84, wb: 2.7, wr: 0.35, belt: 0.95, hood: 0.84, trunk: 0.95, roof: 1.3, cf: 0.62, rf: 0, rb: 0, cb: -1.4, open: true },
  truck: { L: 7.2, W: 2.2, wb: 4.3, wr: 0.45, belt: 1.35, hood: 1.25, trunk: 1.3, roof: 2.35, cf: 2.6, rf: 2.3, rb: 1.65, cb: 1.6 },
};

const paintCache = new Map();
function paintMat(color, matte) {
  const key = color + (matte ? 'm' : '');
  if (!paintCache.has(key)) {
    paintCache.set(key, new THREE.MeshPhysicalMaterial({
      color, vertexColors: true, roughness: matte ? 0.7 : 0.32, metalness: matte ? 0.05 : 0.25, clearcoat: matte ? 0 : 1, clearcoatRoughness: 0.05,
    }));
  }
  return paintCache.get(key);
}

export const CAR_MATS = {
  // Tinted glass: dark, with sky reflections that grow at glancing angles.
  glass: new THREE.MeshPhysicalMaterial({ color: 0x10161d, roughness: 0.03, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.2 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xd3d7dd, roughness: 0.2, metalness: 1 }),
  black: new THREE.MeshStandardMaterial({ color: 0x151619, roughness: 0.8, metalness: 0.05 }),
  interior: new THREE.MeshStandardMaterial({ color: 0xd8c6a6, roughness: 0.8 }),
  lights: new THREE.MeshBasicMaterial({ vertexColors: true }),
  plate: new THREE.MeshStandardMaterial({ map: plate(), roughness: 0.5 }),
  shadow: new THREE.MeshBasicMaterial({ map: glow(), color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false }),
};
CAR_MATS.chrome.userData.shared = true;

// Night makes every car's lights brighter, which the bloom turns into a glow.
export function setCarNight(n) { CAR_MATS.lights.color.setScalar(1 + n * 2.5); }

// Extrude a side profile given as [z, y] points (z forward) across the car's width.
function extrudeProfile(points, width, bevel = 0.06) {
  const s = new THREE.Shape();
  points.forEach(([z, y], i) => (i ? s.lineTo(-z, y) : s.moveTo(-z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(Math.PI / 2);
  return paint(g, 0xffffff);
}

function arch(pts, cz, r, ground) {
  pts.push([cz - r, ground], [cz - r, r * 0.85]);
  for (let a = Math.PI * 0.95; a >= Math.PI * 0.05; a -= Math.PI / 10) pts.push([cz + Math.cos(a) * r, r * 0.85 + Math.sin(a) * r * 0.55]);
  pts.push([cz + r, r * 0.85], [cz + r, ground]);
}

function bodyProfile(t) {
  const f = t.L / 2, r = -t.L / 2, g = 0.24, ar = t.wr + 0.08, h = t.wb / 2;
  const pts = [[r + 0.18, g + 0.04]];
  arch(pts, -h, ar, g);
  arch(pts, h, ar, g);
  pts.push([f - 0.16, g + 0.04], [f, g + 0.3], [f + 0.02, t.hood - 0.22], [f - 0.12, t.hood - 0.04], [f - 0.45, t.hood]);
  pts.push([t.cf, t.belt], [t.cb, t.belt], [r + 0.35, t.trunk], [r + 0.04, t.trunk - 0.1], [r, g + 0.32]);
  return pts;
}

function wheel(t, sides) {
  const r = t.wr, w = sides === 'wide' ? 0.32 : 0.26;
  const prof = [[r * 0.66, -w / 2], [r * 0.95, -w / 2], [r, -w / 2 + 0.05], [r, w / 2 - 0.05], [r * 0.95, w / 2], [r * 0.66, w / 2]].map(([a, b]) => new THREE.Vector2(a, b));
  const tire = new THREE.LatheGeometry(prof, 20); tire.rotateZ(Math.PI / 2);
  const rimParts = [cyl(r * 0.66, r * 0.66, w * 0.7, 18, 0, 0, 0, 0xffffff).rotateZ(Math.PI / 2)]; // built at the origin, so rotating is safe
  const hub = new THREE.CylinderGeometry(r * 0.16, r * 0.16, w * 0.8, 10); hub.rotateZ(Math.PI / 2); rimParts.push(paint(hub, 0x777777));
  for (let k = 0; k < 5; k++) {
    const sp = new THREE.BoxGeometry(w * 0.82, r * 1.1, 0.07); sp.rotateX((k / 5) * Math.PI);
    rimParts.push(paint(sp, 0xbbbbbb));
  }
  return { tire: paint(tire, 0xffffff), rim: merge(rimParts) };
}

export function buildCarMesh(spec) {
  const type = spec.type || 'sedan';
  const t = { ...TYPES[type] };
  if (type === 'truck') return buildTruck(spec, t);
  const W = t.W, L = t.L, body = [], glass = [], chrome = [], black = [], lights = [], inner = [], plates = [];
  const half = W / 2;
  body.push(extrudeProfile(bodyProfile(t), W, 0.08));
  black.push(box(W - 0.5, 0.45, L - 0.7, 0, 0.42, 0, 0x111111)); // chassis fills the wheel wells
  if (t.open) {
    // Convertible: windshield frame, tan seats and a dark dash.
    const ws = new THREE.BoxGeometry(W * 0.86, 0.48, 0.05); ws.rotateX(-0.55); ws.translate(0, t.belt + 0.2, t.cf - 0.14);
    glass.push(ws);
    black.push(box(W - 0.2, 0.02, t.cf - t.cb, 0, t.belt + 0.01, (t.cf + t.cb) / 2, 0x111111));
    black.push(box(W * 0.84, 0.14, 0.4, 0, t.belt + 0.08, t.cf - 0.35, 0x111111));
    // Four tan bucket seats with headrests, sitting down inside the tub.
    for (const z of [-0.2, -1.0]) {
      for (const sx of [-0.4, 0.4]) {
        const back = new THREE.BoxGeometry(0.48, 0.42, 0.12); back.rotateX(-0.22); back.translate(sx, t.belt + 0.14, z - 0.26);
        inner.push(paint(back, 0xffffff));
        inner.push(box(0.26, 0.16, 0.1, sx, t.belt + 0.42, z - 0.33, 0xffffff));
      }
    }
    const sw = new THREE.TorusGeometry(0.18, 0.03, 6, 16); sw.rotateX(-0.5); sw.translate(-0.42, t.belt + 0.28, t.cf - 0.55); black.push(paint(sw, 0x111111));
  } else {
    const wc = W * 0.86;
    const g = extrudeProfile([[t.cf, t.belt], [t.rf, t.roof], [t.rb, t.roof], [t.cb, t.belt]], wc, 0.05);
    // Tumblehome: the glass leans in toward the roof.
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = (p.getY(i) - t.belt) / (t.roof - t.belt); p.setX(i, p.getX(i) * (1 - 0.12 * Math.max(0, k))); }
    g.computeVertexNormals();
    glass.push(g);
    body.push(extrudeProfile([[t.rf - 0.04, t.roof + 0.035], [t.rb + 0.04, t.roof + 0.035], [t.rb + 0.12, t.roof - 0.05], [t.rf - 0.12, t.roof - 0.05]], wc * 0.86, 0.03));
    for (const sx of [-1, 1]) {
      black.push(box(0.04, (t.roof - t.belt) * 0.92, 0.12, sx * (wc / 2 - 0.05) * 0.95, (t.belt + t.roof) / 2, (t.rf + t.rb) / 2 + 0.05, 0x111111));
      chrome.push(box(0.03, 0.03, t.cf - t.cb, sx * (half + 0.01), t.belt - 0.02, (t.cf + t.cb) / 2, 0xffffff));
    }
  }
  // Doors, mirrors, grille, exhaust.
  for (const sx of [-1, 1]) {
    for (const z of type === 'hatch' || type === 'coupe' || type === 'sports' || t.open ? [t.cf - 0.15] : [t.cf - 0.15, (t.cf + t.cb) / 2]) black.push(box(0.012, t.belt - 0.38, 0.012, sx * (half + 0.075), (t.belt + 0.38) / 2 + 0.02, z, 0x111111));
    body.push(box(0.2, 0.12, 0.22, sx * (half + 0.12), t.belt + 0.08, t.cf - 0.15, 0xffffff));
    black.push(box(0.04, 0.07, 0.24, sx * (half + 0.08), t.belt - 0.12, t.cf - 0.4, 0x111111));
  }
  // The rounded body edge sticks out about 0.08 past the profile, so trim sits just beyond it.
  const fe = L / 2 + 0.09, re = -L / 2 - 0.09;
  black.push(box(W * 0.5, 0.18, 0.06, 0, 0.5, fe, 0x111111));
  black.push(box(W * 0.98, 0.16, 0.12, 0, 0.32, fe - 0.02, 0x111111), box(W * 0.98, 0.16, 0.12, 0, 0.32, re + 0.02, 0x111111));
  black.push(box(W * 0.55, 0.06, 0.1, 0, 0.26, re + 0.04, 0x111111));
  black.push(box(W * 0.84, 0.012, 0.03, 0, t.trunk - 0.3, re + 0.005, 0x111111)); // trunk lid gap
  for (const sx of [-1, 1]) black.push(box(0.02, 0.03, L * 0.78, sx * (half + 0.085), t.belt - 0.2, 0, 0x111111)); // side crease
  const pipe = new THREE.CylinderGeometry(0.05, 0.05, 0.22, 8); pipe.rotateX(Math.PI / 2); pipe.translate(W * 0.3, 0.3, re - 0.04);
  chrome.push(paint(pipe, 0xffffff));
  // Head and tail lights.
  const hz = fe + 0.01, tz = re - 0.01;
  if (type === 'sports') {
    lights.push(box(W * 0.8, 0.05, 0.05, 0, t.trunk - 0.12, tz, 0xff2010));
    for (const sx of [-1, 1]) { lights.push(box(0.5, 0.1, 0.05, sx * W * 0.3, t.trunk - 0.22, tz, 0xff3020)); lights.push(box(0.45, 0.06, 0.05, sx * W * 0.32, t.hood - 0.08, hz - 0.08, 0xf4f6ff)); }
    black.push(box(W * 0.9, 0.06, 0.35, 0, t.trunk + 0.3, -L / 2 + 0.25, 0x111111));
    for (const sx of [-0.6, 0.6]) black.push(box(0.06, 0.3, 0.08, sx, t.trunk + 0.15, -L / 2 + 0.3, 0x111111));
    for (let k = 0; k < 5; k++) black.push(box(W * 0.5, 0.015, 0.06, 0, t.trunk + 0.01, -L / 2 + 0.6 + k * 0.14, 0x111111));
  } else {
    for (const sx of [-1, 1]) {
      lights.push(box(0.42, 0.13, 0.05, sx * W * 0.34, t.hood - 0.12, hz, 0xf4f6ff));
      lights.push(box(0.36, type === 'suv' ? 0.3 : 0.15, 0.05, sx * W * 0.36, t.trunk - 0.16, tz, 0xff2a1a));
    }
  }
  plates.push(box(0.52, 0.14, 0.02, 0, 0.47, hz + 0.02, 0xffffff), box(0.52, 0.14, 0.02, 0, t.trunk - 0.42, tz - 0.01, 0xffffff));
  if (type === 'suv') {
    const spare = new THREE.CylinderGeometry(0.4, 0.4, 0.26, 18); spare.rotateX(Math.PI / 2); spare.translate(0, 0.95, re - 0.14); black.push(paint(spare, 0x111111));
    for (const sx of [-1, 1]) { black.push(box(0.06, 0.05, L * 0.6, sx * W * 0.38, t.roof + 0.1, -0.6, 0x111111)); black.push(box(0.12, 0.08, t.wb * 0.55, sx * (half + 0.06), 0.42, 0, 0x111111)); }
  }
  if (spec.taxi) body.push(box(0.9, 0.28, 0.35, 0, t.roof + 0.17, (t.rf + t.rb) / 2, 0xfff07a));
  if (spec.police) {
    body.push(box(W + 0.17, 0.3, L * 0.5, 0, t.belt - 0.35, -0.1, 0x1f4fb8));
    black.push(box(W * 0.72, 0.12, 0.32, 0, t.roof + 0.1, (t.rf + t.rb) / 2, 0x111111));
  }
  if (spec.rust) {
    for (const [x, y, z, w, h, d] of [[half + 0.07, 0.62, 0.9, 0.02, 0.25, 0.6], [-half - 0.07, 0.55, -1.2, 0.02, 0.2, 0.5], [0.3, t.hood + 0.01, 1.6, 0.5, 0.02, 0.4]]) body.push(box(w, h, d, x, y, z, 0x6a4128));
  }

  // Wheels: merged for traffic, separate (so they can spin and steer) for the player.
  const wheelParts = wheel(t, type === 'sports' ? 'wide' : 'normal');
  const grp = new THREE.Group();
  const add = (geos, mat, shadow = true) => { if (!geos.length) return null; const m = new THREE.Mesh(merge(geos), mat); m.castShadow = shadow; m.receiveShadow = true; grp.add(m); return m; };
  const wheelSpots = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => [sx * (half - 0.1), t.wr, sz * t.wb / 2]);
  const wheels = [];
  if (spec.separateWheels) {
    for (const [x, y, z] of wheelSpots) {
      const w = new THREE.Group(); w.position.set(x, y, z);
      const spin = new THREE.Group(); w.add(spin);
      const tm = new THREE.Mesh(wheelParts.tire.clone(), CAR_MATS.black); tm.castShadow = true;
      const rm = new THREE.Mesh(wheelParts.rim.clone(), type === 'sports' ? CAR_MATS.black : CAR_MATS.chrome);
      rm.scale.x = Math.sign(x);
      spin.add(tm, rm); grp.add(w); wheels.push({ group: w, spin, front: z > 0 });
    }
  } else {
    for (const [x, y, z] of wheelSpots) {
      black.push(wheelParts.tire.clone().translate(x, y, z));
      (type === 'sports' ? black : chrome).push(wheelParts.rim.clone().translate(x, y, z));
    }
  }
  wheelParts.tire.dispose(); wheelParts.rim.dispose();
  const bodyMesh = add(body, paintMat(spec.color, spec.rust));
  add(glass, CAR_MATS.glass);
  add(chrome, CAR_MATS.chrome);
  add(black, CAR_MATS.black);
  add(inner, CAR_MATS.interior);
  const lightsMat = spec.ownLights ? CAR_MATS.lights.clone() : CAR_MATS.lights;
  add(lights, lightsMat, false);
  add(plates, CAR_MATS.plate, false);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.9, L + 0.9), CAR_MATS.shadow);
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.04; sh.renderOrder = 1;
  grp.add(sh);
  if (spec.police) addLightbar(grp, t);
  grp.userData = { ...grp.userData, wheels, lightsMat, half: L / 2, body: bodyMesh };
  return grp;
}

function addLightbar(grp, t) {
  const y = t.roof + 0.2, z = (t.rf + t.rb) / 2;
  const red = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.26), new THREE.MeshBasicMaterial({ color: 0x5a1010 }));
  const blue = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.26), new THREE.MeshBasicMaterial({ color: 0x10205a }));
  red.position.set(-0.24, y, z); blue.position.set(0.24, y, z);
  grp.add(red, blue);
  grp.userData.lightbar = { red, blue };
}

function buildTruck(spec, t) {
  const grp = new THREE.Group(), L = t.L, W = t.W;
  const cab = [], black = [], glass = [], lights = [], chrome = [];
  const cz = L / 2 - 1.1;
  cab.push(box(W, 1.5, 2.2, 0, 1.25, cz, 0xffffff));
  glass.push(box(W * 0.9, 0.7, 0.06, 0, 1.75, cz + 1.11, 0xffffff));
  for (const sx of [-1, 1]) glass.push(box(0.05, 0.6, 1.0, sx * (W / 2 + 0.01), 1.75, cz + 0.4, 0xffffff));
  black.push(box(W - 0.3, 0.5, L - 0.4, 0, 0.6, 0, 0x111111));
  black.push(box(W * 0.8, 0.4, 0.08, 0, 0.9, L / 2 + 0.02, 0x111111));
  const boxColor = spec.boxColor || 0xf2f2f0;
  const cargo = box(W + 0.1, 2.6, L - 2.5, 0, 2.05, -1.15, boxColor);
  for (const sx of [-1, 1]) { lights.push(box(0.35, 0.16, 0.05, sx * W * 0.36, 0.95, L / 2 + 0.02, 0xf4f6ff)); lights.push(box(0.2, 0.3, 0.05, sx * W * 0.42, 1.0, -L / 2 - 0.02, 0xff2a1a)); }
  for (const sx of [-1, 1]) chrome.push(box(0.12, 0.25, 0.08, sx * (W / 2 + 0.15), 1.8, cz + 0.9, 0xffffff));
  const wp = wheel(t, 'normal');
  for (const [x, z] of [[-1, cz - 0.2], [1, cz - 0.2], [-1, -L / 2 + 1.3], [1, -L / 2 + 1.3]]) {
    black.push(wp.tire.clone().translate(x * (W / 2 - 0.15), t.wr, z));
    chrome.push(wp.rim.clone().translate(x * (W / 2 - 0.15), t.wr, z));
  }
  const add = (geos, mat, shadow = true) => { const m = new THREE.Mesh(merge(geos), mat); m.castShadow = shadow; m.receiveShadow = true; grp.add(m); };
  add(cab, paintMat(spec.color, false));
  add([cargo], new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.6 }));
  add(black, CAR_MATS.black); add(glass, CAR_MATS.glass); add(chrome, CAR_MATS.chrome); add(lights, CAR_MATS.lights, false);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(W + 1, L + 1), CAR_MATS.shadow);
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.04; grp.add(sh);
  grp.userData = { wheels: [], lightsMat: CAR_MATS.lights, half: L / 2 };
  return grp;
}

// Turn a police light bar on (flashing) or off.
export function setLightbar(grp, on, time) {
  const lb = grp.userData.lightbar;
  if (!lb) return;
  const phase = Math.floor(time * 8) % 2;
  lb.red.material.color.setHex(on && phase ? 0xff2a2a : 0x5a1010).multiplyScalar(on && phase ? 4 : 1);
  lb.blue.material.color.setHex(on && !phase ? 0x3a6bff : 0x10205a).multiplyScalar(on && !phase ? 4 : 1);
}
