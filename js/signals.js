// Traffic signals. Every approach to an intersection gets its own turn, so
// traffic never has to cross another green light. The player is free to go.
import * as THREE from 'three';
import { N, RH, roadAt, SIDEWALK_Y } from './city.js';
import { box, cyl, merge } from './util.js';

export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const MIN_GREEN = 2.5, MAX_GREEN = 7, YELLOW = 1.5, CLEAR = 1.1;

// Which travel directions can arrive at intersection (gi, gj)?
const arrivalsAt = (gi, gj) => [0, 1, 2, 3].filter((k) => { const a = gi - DIRS[k][0], b = gj - DIRS[k][1]; return a >= 0 && b >= 0 && a <= N && b <= N; });

// Each light watches its own intersection: it stays green while nobody else is
// waiting, and gives the next waiting direction its turn when somebody is.
let lights = null;
function setup() {
  lights = [];
  for (let gi = 0; gi <= N; gi++) for (let gj = 0; gj <= N; gj++) {
    const list = arrivalsAt(gi, gj);
    lights.push({ list, k: (gi * 3 + gj) % list.length, next: 0, phase: 'g', t: (gi * 7 + gj * 5) % 6, want: new Set() });
  }
}
export function requestGreen(gi, gj, di) {
  if (!lights) setup();
  lights[gi * (N + 1) + gj].want.add(di);
}
export function stepSignals(dt) {
  if (!lights) setup();
  for (const L of lights) {
    L.t += dt;
    if (L.phase === 'g') {
      const cur = L.list[L.k], others = L.list.some((d) => d !== cur && L.want.has(d));
      if (others && L.t > MIN_GREEN && (!L.want.has(cur) || L.t > MAX_GREEN)) {
        for (let s = 1; s < L.list.length; s++) {
          const k = (L.k + s) % L.list.length;
          if (L.want.has(L.list[k])) { L.next = k; break; }
        }
        L.phase = 'y'; L.t = 0;
      }
    } else if (L.phase === 'y' && L.t > YELLOW) { L.phase = 'r'; L.t = 0; }
    else if (L.phase === 'r' && L.t > CLEAR) { L.phase = 'g'; L.k = L.next; L.t = 0; }
    L.want.clear();
  }
}
// 'g', 'y' or 'r' for cars traveling in direction di into intersection (gi, gj).
export function signalFor(gi, gj, di) {
  if (!lights) setup();
  const L = lights[gi * (N + 1) + gj];
  return L.list[L.k] === di ? L.phase : 'r';
}

// How long the light has been red for this direction, in seconds.
export function redFor(gi, gj, di) {
  const L = lights[gi * (N + 1) + gj];
  return signalFor(gi, gj, di) !== 'r' ? 0 : L.list[L.k] === di ? L.t : 99;
}
// The intersection a car is heading into: which one, from which direction, and how far to its center.
export function approachOf(p) {
  const di = ((Math.round(-p.heading / (Math.PI / 2)) + 1) % 4 + 4) % 4, d = DIRS[di], S = roadAt(1) - roadAt(0);
  const gi = Math.round((p.x + d[0] * 26 - roadAt(0)) / S), gj = Math.round((p.z + d[1] * 26 - roadAt(0)) / S), fi = gi - d[0], fj = gj - d[1];
  if (gi < 0 || gj < 0 || gi > N || gj > N || fi < 0 || fj < 0 || fi > N || fj > N) return null;
  const rx = roadAt(gi) - p.x, rz = roadAt(gj) - p.z;
  if (Math.abs(rx * d[1] - rz * d[0]) > RH + 1) return null; // not on this road
  return { gi, gj, di, left: rx * d[0] + rz * d[1] };
}

// Where each signal pole stands: the far right corner, as a driver sees it.
export function signalPoles() {
  const out = [];
  for (let gi = 0; gi <= N; gi++) for (let gj = 0; gj <= N; gj++) for (const di of arrivalsAt(gi, gj)) {
    const d = DIRS[di], r = [-d[1], d[0]];
    out.push({ gi, gj, di, x: roadAt(gi) + d[0] * (RH + 2.4) + r[0] * (RH + 2.2), z: roadAt(gj) + d[1] * (RH + 2.4) + r[1] * (RH + 2.2), rot: Math.atan2(-d[0], -d[1]) });
  }
  return out;
}

export class Signals {
  constructor(root, quality) {
    this.poles = signalPoles();
    // Local space: +z faces the oncoming driver, and the arm reaches left (-x) over the road.
    const steel = 0x4a4f55, dark = 0x1d2023, parts = [
      cyl(0.09, 0.15, 6.1, 10, 0, 3.05, 0, steel), cyl(0.24, 0.26, 0.35, 10, 0, 0.17, 0, steel),
      cyl(0.05, 0.085, 6, 8, 0, 0, 0, steel).rotateZ(Math.PI / 2).translate(-3, 5.9, 0),
      box(0.48, 1.36, 0.26, -5.2, 5.5, 0.06, dark), box(0.8, 1.7, 0.03, -5.2, 5.5, -0.06, 0x0a0b0c),
      box(0.32, 0.95, 0.24, 0.02, 3.1, 0.24, dark), box(0.3, 0.42, 0.2, -0.22, 2.2, 0, 0x2b2e33),
    ];
    for (let k = 0; k < 3; k++) for (const [x, y, z] of [[-5.2, 5.94 - k * 0.44, 0.28], [0.02, 3.4 - k * 0.3, 0.42]]) {
      const hood = new THREE.CylinderGeometry(x < -1 ? 0.2 : 0.14, x < -1 ? 0.2 : 0.14, 0.2, 14, 1, true, Math.PI * 0.5, Math.PI); hood.rotateX(Math.PI / 2); hood.translate(x, y, z);
      parts.push(paintDark(hood, dark));
    }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3, side: THREE.DoubleSide });
    const poleMesh = new THREE.InstancedMesh(merge(parts), mat, this.poles.length);
    poleMesh.castShadow = quality !== 'low'; poleMesh.frustumCulled = false;
    // Six lenses per pole, recolored only when a light changes.
    const lens = new THREE.CircleGeometry(0.18, 22);
    this.lensMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
    this.lenses = new THREE.InstancedMesh(lens, this.lensMat, this.poles.length * 6);
    this.lenses.frustumCulled = false;
    const m = new THREE.Matrix4(), l = new THREE.Matrix4();
    this.poles.forEach((p, k) => {
      m.makeRotationY(p.rot).setPosition(p.x, SIDEWALK_Y, p.z);
      poleMesh.setMatrixAt(k, m);
      for (let i = 0; i < 3; i++) {
        this.lenses.setMatrixAt(k * 6 + i, l.makeTranslation(-5.2, 5.94 - i * 0.44, 0.2).premultiply(m));
        this.lenses.setMatrixAt(k * 6 + 3 + i, l.makeScale(0.7, 0.7, 1).setPosition(0.02, 3.4 - i * 0.3, 0.375).premultiply(m));
      }
      p.state = '';
    });
    root.add(poleMesh, this.lenses);
    // Deep, saturated colors: anything brighter washes out to white in the camera's film curve.
    this.on = { r: new THREE.Color(1.5, 0.0, 0.0), y: new THREE.Color(1.5, 0.62, 0.0), g: new THREE.Color(0.0, 0.85, 0.16) };
    this.off = [new THREE.Color(0x1c0505), new THREE.Color(0x1c1303), new THREE.Color(0x03170f)];
    this.update();
  }

  update() {
    let dirty = false;
    this.poles.forEach((p, k) => {
      const s = signalFor(p.gi, p.gj, p.di);
      if (s === p.state) return;
      p.state = s; dirty = true;
      ['r', 'y', 'g'].forEach((c, i) => { for (const o of [0, 3]) this.lenses.setColorAt(k * 6 + o + i, c === s ? this.on[c] : this.off[i]); });
    });
    if (dirty) this.lenses.instanceColor.needsUpdate = true;
  }
}
function paintDark(g, hex) {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
