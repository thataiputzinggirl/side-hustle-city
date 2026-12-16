// The city: an 8 by 8 grid of blocks split into four districts, plus the
// helpers every other system uses to ask "where is this, and can I drive here?"
import * as THREE from 'three';
import { DISTRICTS } from './config.js';
import { mulberry32, pick, paint, merge, box, cyl, makeLabel } from './util.js';
import { buildCarMesh } from './carmodel.js';
import { uLampNight } from './lamplight.js';
import { asphalt, roadWear, concrete, pavers, grass, sand, waterNormal, billboards } from './textures.js';
import { generateBlocks, buildBuildings } from './buildings.js';
import { buildNature } from './nature.js';
import { buildProps } from './props.js';
import { Signals, signalPoles } from './signals.js';

export const N = 8, S = 60, HALF = 240, RH = 7, WALK = 4, LANE = 3.5;
export const BLOCK = S - 2 * (RH + WALK); // 38
export const EDGE = HALF + RH + WALK - 2; // 249, the drivable edge
export const SIDEWALK_Y = 0.22, LOT_Y = 0.35;

export const roadAt = (k) => -HALF + k * S;
export const cellOf = (v) => Math.floor((v + HALF) / S);
export function blockRect(i, j) {
  const x0 = -HALF + i * S + RH + WALK, z0 = -HALF + j * S + RH + WALK;
  return { x0, x1: x0 + BLOCK, z0, z1: z0 + BLOCK, cx: x0 + BLOCK / 2, cz: z0 + BLOCK / 2 };
}
// District ids: 0 Maple Flats (southwest), 1 Downtown (southeast), 2 Sunbay Strip (northwest), 3 Cedar Hills (northeast).
export function districtOfCell(i, j) { const west = i < 4, north = j < 4; return north ? (west ? 2 : 3) : (west ? 0 : 1); }
export function districtAt(x, z) { return districtOfCell(x < 0 ? 0 : 4, z < 0 ? 0 : 4); }
// The two boulevards through the middle of the city are always open.
export function inBand(x, z) { const b = RH + WALK; return Math.abs(x) < b || Math.abs(z) < b; }
export function isOpenAt(x, z, unlocked) {
  if (Math.abs(x) > EDGE || Math.abs(z) > EDGE) return false;
  if (inBand(x, z)) return true;
  return !!unlocked[districtAt(x, z)];
}
function distToRoad(v) { const r = (((v + HALF) % S) + S) % S; return Math.min(r, S - r); }
export function onRoad(x, z) { return distToRoad(x) < RH || distToRoad(z) < RH; }

// The nearest point on a road's center line, and which grid line that road follows.
export function roadLine(x, z) {
  const kx = Math.max(0, Math.min(N, Math.round((x + HALF) / S))), kz = Math.max(0, Math.min(N, Math.round((z + HALF) / S)));
  const cx = Math.max(-HALF, Math.min(HALF, x)), cz = Math.max(-HALF, Math.min(HALF, z));
  return Math.abs(x - roadAt(kx)) < Math.abs(z - roadAt(kz)) ? { alongZ: true, k: kx, x: roadAt(kx), z: cz } : { alongZ: false, k: kz, x: cx, z: roadAt(kz) };
}
// Shortest street route between two points, staying on open roads. Returns [[x, z], ...].
export function findRoute(from, to, unlocked) {
  const A = roadLine(from.x, from.z), B = roadLine(to.x, to.z), M = N + 1, id = (i, j) => i * M + j;
  const ends = (p) => { const t = ((p.alongZ ? p.z : p.x) + HALF) / S, a = Math.min(N - 1, Math.floor(t)); return [a, a + 1].map((q) => (p.alongZ ? [p.k, q] : [q, p.k])); };
  const len = (p, [i, j]) => Math.abs(p.x - roadAt(i)) + Math.abs(p.z - roadAt(j));
  const tail = [[from.x, from.z], [A.x, A.z]], head = [[B.x, B.z], [to.x, to.z]];
  if (A.alongZ === B.alongZ && A.k === B.k && Math.floor(((A.alongZ ? A.z : A.x) + HALF) / S) === Math.floor(((B.alongZ ? B.z : B.x) + HALF) / S)) return [...tail, ...head];
  const dist = new Float64Array(M * M).fill(Infinity), prev = new Int16Array(M * M).fill(-1), done = new Uint8Array(M * M);
  for (const e of ends(A)) dist[id(...e)] = len(A, e);
  for (let n = 0; n < M * M; n++) {
    let u = -1; for (let k = 0; k < M * M; k++) if (!done[k] && dist[k] < Infinity && (u < 0 || dist[k] < dist[u])) u = k;
    if (u < 0) break; done[u] = 1; const i = Math.floor(u / M), j = u % M;
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      if (a < 0 || b < 0 || a > N || b > N || !isOpenAt((roadAt(i) + roadAt(a)) / 2, (roadAt(j) + roadAt(b)) / 2, unlocked)) continue;
      // Keep going straight when two routes are the same length.
      const p = prev[u], turn = p >= 0 && (Math.floor(p / M) === i) !== (i === a) ? 4 : 0, d = dist[u] + S + turn; if (d < dist[id(a, b)]) { dist[id(a, b)] = d; prev[id(a, b)] = u; }
    }
  }
  const [e1, e2] = ends(B), end = dist[id(...e1)] + len(B, e1) < dist[id(...e2)] + len(B, e2) ? e1 : e2, mid = [];
  for (let u = id(...end); u >= 0; u = prev[u]) mid.unshift([roadAt(Math.floor(u / M)), roadAt(u % M)]);
  return [...tail, ...mid, ...head];
}

// Solid city blocks. Returns a push-out normal when a circle overlaps one.
export function collideBlocks(x, z, r) {
  const i = cellOf(x), j = cellOf(z);
  if (i < 0 || j < 0 || i >= N || j >= N) return null;
  const b = blockRect(i, j);
  const px = Math.max(b.x0, Math.min(x, b.x1)), pz = Math.max(b.z0, Math.min(z, b.z1));
  const dx = x - px, dz = z - pz, d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return null;
  if (d2 > 1e-6) { const d = Math.sqrt(d2); return { nx: dx / d, nz: dz / d, depth: r - d }; }
  const opts = [[x - b.x0, -1, 0], [b.x1 - x, 1, 0], [z - b.z0, 0, -1], [b.z1 - z, 0, 1]].sort((a, c) => a[0] - c[0]);
  return { nx: opts[0][1], nz: opts[0][2], depth: opts[0][0] + r };
}

// Smaller solid things out on the pavement: signal poles and the planted medians.
export const MEDIAN = 0.8; // half width
export const MEDIAN_ROAD = N / 2; // the two boulevards through the middle
const solids = new Map(), CELL = 12;
function addSolid(o) {
  for (let a = Math.floor((o.x0 - 2) / CELL); a <= Math.floor((o.x1 + 2) / CELL); a++) for (let b = Math.floor((o.z0 - 2) / CELL); b <= Math.floor((o.z1 + 2) / CELL); b++) {
    const k = a + ',' + b; if (!solids.has(k)) solids.set(k, []); solids.get(k).push(o);
  }
}
export function medianSpan(seg) { return [roadAt(seg) + RH + 8, roadAt(seg + 1) - RH - 8]; }
export function collideObstacles(x, z, r) {
  const list = solids.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL));
  if (!list) return null;
  let best = null;
  for (const o of list) {
    const px = Math.max(o.x0, Math.min(x, o.x1)), pz = Math.max(o.z0, Math.min(z, o.z1)), dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
    if (d >= r) continue;
    let hit;
    if (d > 1e-4) hit = { nx: dx / d, nz: dz / d, depth: r - d };
    else { const s = o.x1 - o.x0 < o.z1 - o.z0, c = s ? (o.x0 + o.x1) / 2 : (o.z0 + o.z1) / 2, side = (s ? x : z) >= c ? 1 : -1; hit = { nx: s ? side : 0, nz: s ? 0 : side, depth: r + (s ? (o.x1 - o.x0) / 2 - Math.abs(x - c) : (o.z1 - o.z0) / 2 - Math.abs(z - c)) }; }
    if (!best || hit.depth > best.depth) best = hit;
  }
  return best;
}
export function buildSolids() {
  for (let seg = 0; seg < N; seg++) { const [a, b] = medianSpan(seg), c = roadAt(MEDIAN_ROAD); addSolid({ x0: a, x1: b, z0: c - MEDIAN, z1: c + MEDIAN }); addSolid({ z0: a, z1: b, x0: c - MEDIAN, x1: c + MEDIAN }); }
  for (const p of signalPoles()) addSolid({ x0: p.x - 0.15, x1: p.x + 0.15, z0: p.z - 0.15, z1: p.z + 0.15 });
}

export const SPECIAL = { lot: { i: 1, j: 5 }, hall: { i: 5, j: 5 }, stadium: { i: 6, j: 1 } };
export const isSpecialCell = (i, j) => Object.values(SPECIAL).some((s) => s.i === i && s.j === j);

// A point on the sidewalk next to block (i, j). side: 0 north, 1 south, 2 west, 3 east. t: 0 to 1 along it.
export function curbPoint(i, j, side, t) {
  const b = blockRect(i, j), off = 2.2;
  const along = (v0, v1) => v0 + 5 + (v1 - v0 - 10) * t;
  if (side === 0) return { x: along(b.x0, b.x1), z: b.z0 - off, i, j, side };
  if (side === 1) return { x: along(b.x0, b.x1), z: b.z1 + off, i, j, side };
  if (side === 2) return { x: b.x0 - off, z: along(b.z0, b.z1), i, j, side };
  return { x: b.x1 + off, z: along(b.z0, b.z1), i, j, side };
}
// The same spot moved out to the curb lane, so a car can pull over without climbing the sidewalk.
export const PULL_OVER = 5.2; // from the block's edge; the curb is at 4
export function streetPoint(i, j, side, t) {
  const p = curbPoint(i, j, side, t), o = PULL_OVER - 2.2;
  return { ...p, x: p.x + (side === 2 ? -o : side === 3 ? o : 0), z: p.z + (side === 0 ? -o : side === 1 ? o : 0) };
}
export const parkedSpots = []; // filled in by the traffic, so jobs never land on a parked car
export function cellsOfDistrict(d) {
  const west = d === 0 || d === 2, north = d >= 2, out = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) out.push([west ? i : i + 4, north ? j : j + 4]);
  return out;
}
export function randomCurb(rng, districts) {
  for (let tries = 0; tries < 160; tries++) {
    const d = pick(rng, districts);
    const [i, j] = pick(rng, cellsOfDistrict(d));
    if (isSpecialCell(i, j)) continue;
    const side = Math.floor(rng() * 4), M = MEDIAN_ROAD;
    // Never across a planted median, where the car could not get to it from the other side.
    if ((side === 0 && j === M) || (side === 1 && j === M - 1) || (side === 2 && i === M) || (side === 3 && i === M - 1)) continue;
    const p = streetPoint(i, j, side, rng());
    if (parkedSpots.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 11)) continue;
    p.d = d;
    return p;
  }
  return { ...streetPoint(2, 6, 1, 0.5), d: 0 };
}

export const PLACES = {
  carLot: streetPoint(1, 5, 0, 0.5),
  cityHall: streetPoint(5, 5, 0, 0.5),
  stadium: streetPoint(6, 1, 1, 0.5),
  start: { x: -205, z: roadAt(5) + LANE, heading: Math.PI / 2 },
};


// Give a flat-topped geometry texture coordinates in meters, so textures line up across pieces.
function worldUV(geo, scale) {
  const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) * scale; uv[i * 2 + 1] = p.getZ(i) * scale; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
function plane(w, d, x, y, z, hex = 0xffffff) {
  const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.translate(x, y, z);
  return paint(g, hex);
}
function texMat(tex, opts = {}) {
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, ...opts });
}
// Ground that never looks tiled: a close-up texture, plus wear at a much larger scale.
// Roads also get darker oil down the middle of each lane and polished tire tracks.
function groundMat({ map, normal = null, bump = 0.8, rough = 0.9, wear = 0.5, road = false, paint = false, tile = 37 }) {
  const m = new THREE.MeshStandardMaterial({ map, normalMap: normal, roughness: rough, vertexColors: paint, transparent: paint });
  if (normal) m.normalScale.set(bump, bump);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWear = { value: roadWear() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround; uniform sampler2D uWear; float gShine;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 w1 = texture2D(uWear, vGround / ${tile.toFixed(1)}).rgb, w2 = texture2D(uWear, vGround.yx / ${(tile * 2.9).toFixed(1)} + 0.37).rgb;
        gShine = 0.0;
        ${paint ? `diffuseColor.a *= smoothstep(0.24, 0.5, w1.g * 0.75 + texture2D(uWear, vGround / 7.0).g * 0.45 - 0.22);
        diffuseColor.rgb *= mix(0.72, 1.0, w2.g);` : `
        diffuseColor.rgb *= mix(vec3(1.0), w1 * 1.32, ${wear.toFixed(2)}) * mix(vec3(1.0), w2 * 1.3, ${(wear * 0.7).toFixed(2)});`}
        ${road ? `{ vec2 r = abs(mod(vGround + ${(HALF + S / 2).toFixed(1)}, ${S.toFixed(1)}) - ${(S / 2).toFixed(1)});
          float l = r.x < ${RH.toFixed(1)} && r.y > ${RH.toFixed(1)} ? r.x : r.y < ${RH.toFixed(1)} && r.x > ${RH.toFixed(1)} ? r.y : 99.0;
          float c = abs(l - ${LANE.toFixed(1)}), oil = exp(-c * c * 9.0), tire = exp(-(c - 0.78) * (c - 0.78) * 14.0);
          diffuseColor.rgb *= 1.0 - 0.26 * oil * (0.45 + w1.g) - 0.1 * tire; gShine = tire * 0.5 + oil * 0.3; }` : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= 1.0 - gShine * 0.28;');
  };
  m.customProgramCacheKey = () => `ground${road}${paint}${wear}${tile}`;
  return m;
}

function buildSpecials(parts) {
  // Lucky Lugnut Motors: parking stripes, a glass showroom (a real facade, added in buildCity) and string lights.
  let b = blockRect(SPECIAL.lot.i, SPECIAL.lot.j);
  parts.push(box(17, 0.5, 12, b.cx - 8, LOT_Y + 6.1, b.cz + 9, 0xe9e9e6), box(17.2, 0.16, 12.2, b.cx - 8, LOT_Y + 5.85, b.cz + 9, 0x5b3fd6), box(15, 1.3, 0.3, b.cx - 8, LOT_Y + 7, b.cz + 4.2, 0x1b1d22));
  for (const x of [-15.5, -0.5]) parts.push(cyl(0.12, 0.12, 5.8, 10, b.cx + x, LOT_Y + 2.9, b.cz + 3.4, 0xc9ccd0));
  for (let k = 0; k < 7; k++) parts.push(box(0.12, 0.02, 5, b.x0 + 4 + k * 5.5, LOT_Y + 0.01, b.z0 + 8, 0xe6e3da));
  for (let k = 0; k < 6; k++) { const x = b.x0 + 3 + k * 6.5; for (const z of [3, 21]) parts.push(cyl(0.05, 0.07, 5.5, 8, x, LOT_Y + 2.75, b.z0 + z, 0x3a3e42)); for (let q = 0; q < 12; q++) parts.push(box(0.09, 0.13, 0.09, x, LOT_Y + 5.4 - Math.sin((q / 11) * Math.PI) * 0.6, b.z0 + 3 + q * 1.63, 0xfff1cf)); }
  // City Hall: steps, columns, pediment and a copper dome on a drum, around a stone facade.
  b = blockRect(SPECIAL.hall.i, SPECIAL.hall.j);
  const ST = 0xcfc5b2, LT = 0xe2dac9;
  for (let k = 0; k < 6; k++) parts.push(box(32 - k * 0.5, 0.2, 24 - k * 0.9, b.cx, LOT_Y + 0.1 + k * 0.2, b.cz + k * 0.45, ST));
  parts.push(box(30.4, 0.5, 17.4, b.cx, LOT_Y + 12.4, b.cz + 2, LT), box(31.2, 0.35, 18.2, b.cx, LOT_Y + 12.8, b.cz + 2, LT), box(29, 1.0, 16, b.cx, LOT_Y + 13.4, b.cz + 2, ST));
  parts.push(box(19, 1.5, 4.6, b.cx, LOT_Y + 12.3, b.z0 + 8.6, LT));
  const tri = new THREE.Shape(); tri.moveTo(-10, 0); tri.lineTo(10, 0); tri.lineTo(0, 3.4); tri.closePath(); const ped = new THREE.ExtrudeGeometry(tri, { depth: 4.8, bevelEnabled: false }); ped.translate(b.cx, LOT_Y + 13.05, b.z0 + 6.2); parts.push(paint(ped, LT));
  const tri2 = new THREE.Shape(); tri2.moveTo(-8.4, 0.35); tri2.lineTo(8.4, 0.35); tri2.lineTo(0, 2.85); tri2.closePath(); const inn = new THREE.ShapeGeometry(tri2); inn.rotateY(Math.PI); inn.translate(b.cx, LOT_Y + 13.05, b.z0 + 6.17); parts.push(paint(inn, 0xa99f8c));
  for (let k = 0; k < 6; k++) { const x = b.cx - 8.5 + k * 3.4, z = b.z0 + 7.4; parts.push(cyl(0.46, 0.58, 9.6, 22, x, LOT_Y + 6.4, z, LT), box(1.5, 0.4, 1.5, x, LOT_Y + 1.4, z, LT), cyl(0.72, 0.5, 0.4, 18, x, LOT_Y + 11.25, z, LT), box(1.5, 0.22, 1.5, x, LOT_Y + 11.5, z, LT)); }
  parts.push(cyl(6.6, 6.9, 1.2, 36, b.cx, LOT_Y + 14.4, b.cz + 3, LT), cyl(5.4, 5.4, 4.2, 36, b.cx, LOT_Y + 17, b.cz + 3, ST), cyl(6.1, 6.1, 0.5, 36, b.cx, LOT_Y + 19.2, b.cz + 3, LT));
  for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; parts.push(cyl(0.24, 0.28, 3.8, 10, b.cx + Math.cos(a) * 5.85, LOT_Y + 17, b.cz + 3 + Math.sin(a) * 5.85, LT)); const w = new THREE.BoxGeometry(0.9, 2.6, 0.2); w.translate(0, LOT_Y + 17, 5.36); w.rotateY(a + 0.196); w.translate(b.cx, 0, b.cz + 3); parts.push(paint(w, 0x1d252b)); }
  const dome = new THREE.SphereGeometry(5.5, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(1, 1.08, 1); dome.translate(b.cx, LOT_Y + 19.4, b.cz + 3); parts.push(paint(dome, 0x6f9c8a));
  for (let k = 0; k < 16; k++) { const rib = new THREE.TorusGeometry(5.52, 0.09, 5, 18, Math.PI / 2); rib.scale(1, 1.08, 1); rib.rotateY((k / 16) * Math.PI * 2); rib.translate(b.cx, LOT_Y + 19.4, b.cz + 3); parts.push(paint(rib, 0x86b09d)); }
  parts.push(cyl(1, 1.1, 2, 16, b.cx, LOT_Y + 26, b.cz + 3, LT), paint(new THREE.ConeGeometry(1.15, 1.7, 16).translate(b.cx, LOT_Y + 27.8, b.cz + 3), 0x6f9c8a), cyl(0.04, 0.06, 2.4, 6, b.cx, LOT_Y + 29.6, b.cz + 3, 0xd9b04a));
  parts.push(cyl(0.07, 0.1, 13, 10, b.x1 - 3, LOT_Y + 6.5, b.z0 + 3, 0xd7dade), box(2.8, 1.7, 0.04, b.x1 - 1.55, LOT_Y + 12, b.z0 + 3, 0x2459a8));
  // The stadium: a bowl of seats, an outer wall and light towers.
  b = blockRect(SPECIAL.stadium.i, SPECIAL.stadium.j);
  const prof = [[11.5, 0.05], [12.5, 0.05], [17.2, 8.5], [18.2, 10.5], [18.8, 10.5], [18.8, 0.05]].map(([x, y]) => new THREE.Vector2(x, y));
  const bowl = new THREE.LatheGeometry(prof, 48); bowl.translate(b.cx, LOT_Y, b.cz); parts.push(paint(bowl, 0xb9b4ab));
  for (let r = 0; r < 12; r++) { const row = new THREE.TorusGeometry(13.1 + r * 0.4, 0.14, 4, 64); row.rotateX(Math.PI / 2); row.translate(b.cx, LOT_Y + 1.1 + r * 0.72, b.cz); parts.push(paint(row, r % 4 === 3 ? 0xd9d6cf : 0x2b5aa6)); }
  for (let k = 0; k < 36; k++) { const a = (k / 36) * Math.PI * 2, p = new THREE.BoxGeometry(0.35, 11.6, 0.9); p.translate(0, LOT_Y + 5.8, 19); p.rotateY(a); p.translate(b.cx, 0, b.cz); parts.push(paint(p, 0xa39d92)); const g = new THREE.BoxGeometry(2.7, 3.4, 0.1); g.translate(0, LOT_Y + 3, 18.86); g.rotateY(a + 0.0873); g.translate(b.cx, 0, b.cz); parts.push(paint(g, 0x20282e)); }
  const ring = new THREE.TorusGeometry(18.5, 0.35, 6, 48); ring.rotateX(Math.PI / 2); ring.translate(b.cx, LOT_Y + 10.6, b.cz); parts.push(paint(ring, 0xf2f2f2));
  const field = new THREE.CylinderGeometry(12, 12, 0.1, 48); field.translate(b.cx, LOT_Y + 0.08, b.cz); parts.push(paint(field, 0x3f9a3a));
  for (let k = -5; k <= 5; k++) parts.push(box(0.15, 0.02, 14, b.cx + k * 2, LOT_Y + 0.15, b.cz, 0x4fae46));
  parts.push(box(22, 0.03, 0.2, b.cx, LOT_Y + 0.17, b.cz, 0xffffff));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => parts.push(box(0.6, 17, 0.6, b.cx + sx * 16.5, LOT_Y + 8.5, b.cz + sz * 16.5, 0x9aa3b2)));
}

// Overhead signs and billboards on the two boulevards.
function buildGantries(root, vmat) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d');
  const board = (row, a, b) => [[a, 0], [b, 1]].forEach(([t, k]) => { const px = k * 512, py = row * 256; x.fillStyle = '#0c5a3c'; x.fillRect(px, py, 512, 256); x.strokeStyle = '#f2f5f2'; x.lineWidth = 8; x.beginPath(); x.roundRect(px + 12, py + 12, 488, 232, 22); x.stroke(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 62px "Helvetica Neue", system-ui, sans-serif'; const [l1, l2, ar] = t; x.fillText(l1, px + 256, py + 72, 450); x.fillText(l2, px + 256, py + 138, 450); x.font = '700 64px system-ui, sans-serif'; x.fillText(ar, px + 256, py + 206); });
  board(0, ['Brightline', 'Downtown', '\u2191'], ['Cedar Hills', 'Stadium', '\u2197']); board(1, ['Sunbay Strip', 'Beaches', '\u2196'], ['Maple Flats', 'Motor Row', '\u2191']);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 });
  const steel = [], faces = [], w = RH + WALK + 0.5;
  for (const [along, row, dir, alongX] of [[-138, 0, 1, true], [138, 1, -1, true], [138, 0, -1, false], [-138, 1, 1, false]]) {
    const g = [], f = [];
    for (const s of [-1, 1]) g.push(cyl(0.16, 0.2, 7.6, 12, s * w, 3.8, 0, 0x8d9398));
    for (const y of [6.5, 7.4]) g.push(box(2 * w, 0.12, 0.12, 0, y, 0, 0x8d9398)); for (let k = -9; k <= 9; k++) { const b = new THREE.BoxGeometry(0.06, 1.25, 0.06); b.rotateZ(k % 2 ? 0.75 : -0.75); b.translate(k * 1.2, 6.95, 0); g.push(paint(b, 0x8d9398)); }
    for (const s of [0, 1]) { const px = s ? -6.2 : -1.6, p = new THREE.PlaneGeometry(4.3, 2.15); p.translate(px, 6.9, -0.22); p.rotateY(0); const uv = p.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (s + 1 - uv.getX(i)) / 2, (1 - row + uv.getY(i)) / 2); const ix = p.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } p.computeVertexNormals(); f.push(p); g.push(box(4.4, 2.25, 0.08, px, 6.9, -0.16, 0x9aa0a4)); }
    const rot = alongX ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : dir > 0 ? 0 : Math.PI;
    for (const q of g) { q.rotateY(rot); q.translate(alongX ? along : 0, 0, alongX ? 0 : along); steel.push(q); } for (const q of f) { q.rotateY(rot); q.translate(alongX ? along : 0, 0, alongX ? 0 : along); faces.push(q); }
  }
  const m = new THREE.Mesh(merge(steel), vmat); m.castShadow = true; root.add(m, new THREE.Mesh(merge(faces), face));
}

// An easter egg on the boulevard in Maple Flats: the billboard of the person who prompted this city.
function buildMyBillboard(root) {
  const g = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0x2b2e32, roughness: 0.6, metalness: 0.4 });
  const frame = new THREE.Mesh(merge([box(12.4, 6.4, 0.3, 0, 0, 0, 0xffffff), box(0.75, 15, 0.75, 0, -7.4, -0.5, 0xffffff), box(12.2, 0.12, 1, 0, -3.3, 0.45, 0xffffff)]), steel);
  frame.castShadow = true;
  const face = new THREE.MeshStandardMaterial({ color: 0x1a1a1f, roughness: 0.6 }), panel = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), face);
  panel.position.z = 0.17; g.add(frame, panel); g.position.set(-14.5, 14.8, 150); g.rotation.y = Math.PI - 0.3; root.add(g);
  new THREE.TextureLoader().load(new URL('../img/billboard.jpg', import.meta.url).href, (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    face.map = face.emissiveMap = t; face.color.set(0xffffff); face.emissive.set(0xffffff); face.needsUpdate = true;
  });
  return (night) => { face.emissiveIntensity = face.map ? 0.12 + night * 0.65 : 0; }; // lit up after dark
}

export function buildCity(scene, quality = 'high') {
  const rng = mulberry32(20261214);
  const root = new THREE.Group();
  scene.add(root);
  const uniforms = { uNight: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunOn: { value: 1 }, uPace: { value: 0 } };
  const vmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  const L = HALF + 26;

  // Ocean with moving ripples that reflect the sky.
  const wn = waterNormal(); wn.repeat.set(260, 260);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000),
    new THREE.MeshStandardMaterial({ color: 0x14566f, roughness: 0.1, metalness: 0.2, normalMap: wn, normalScale: new THREE.Vector2(0.45, 0.45) }));
  water.rotation.x = -Math.PI / 2; water.position.y = -0.9; water.receiveShadow = true;
  root.add(water);

  // Island base, land and margins.
  const base = new THREE.Mesh(box(2 * L + 10, 1.4, 2 * L + 10, 0, -0.72, 0, 0xe2c896), vmat);
  root.add(base);
  const G = groundMat({ map: grass(), wear: 0.35, rough: 0.95, tile: 23 }), pv = pavers(), cc = concrete(), asp = asphalt();
  const landMats = [G, groundMat({ map: pv.map, normal: pv.normal, bump: 0.7, rough: 0.78, wear: 0.45, tile: 29 }), groundMat({ map: pv.map, normal: pv.normal, bump: 0.6, rough: 0.8, wear: 0.35, tile: 31 }), G];
  const lotMats = landMats;
  for (let d = 0; d < 4; d++) {
    const sx = d === 1 || d === 3 ? 1 : -1, sz = d >= 2 ? -1 : 1;
    const g = worldUV(plane(L, L, (sx * L) / 2, 0.0, (sz * L) / 2), 0.12);
    const m = new THREE.Mesh(g, d === 2 ? texMat(sand()) : G);
    m.receiveShadow = true; root.add(m);
  }
  // Sand beach around Sunbay Strip's outer edges.
  const beachSand = new THREE.Mesh(merge([
    worldUV(plane(L, 14, -L / 2, 0.01, -L + 7), 0.12), worldUV(plane(14, L, -L + 7, 0.011, -L / 2), 0.12),
  ]), texMat(sand()));
  beachSand.receiveShadow = true; root.add(beachSand);

  // Roads: asphalt with a gutter along each curb.
  const len = 2 * HALF + 2 * RH, roads = [];
  for (let k = 0; k <= N; k++) {
    const c = roadAt(k);
    roads.push(worldUV(plane(len, 2 * RH, 0, 0.02, c), 0.21), worldUV(plane(2 * RH, len, c, 0.02, 0), 0.21));
  }
  const roadMesh = new THREE.Mesh(merge(roads), groundMat({ map: asp.map, normal: asp.normal, bump: 0.9, rough: 0.86, wear: 0.72, road: true }));
  roadMesh.receiveShadow = true; root.add(roadMesh);

  // Markings: double yellow center lines, white edge lines, crosswalks and stop lines.
  const mk = [], studs = [], covers = [], median = [], medianHedge = [], medianPalms = [];
  for (let k = 0; k <= N; k++) {
    const c = roadAt(k);
    for (let seg = 0; seg < N; seg++) {
      const a = roadAt(seg) + RH + 3.6, e = roadAt(seg + 1) - RH - 3.6, mid = (a + e) / 2, l = e - a;
      const boulevard = k === MEDIAN_ROAD, [ma, mb] = medianSpan(seg);
      for (const o of boulevard ? [-(MEDIAN + 0.28), MEDIAN + 0.28] : [-0.17, 0.17]) { mk.push(plane(l, 0.14, mid, 0.03, c + o, 0xd9a326), plane(0.14, l, c + o, 0.03, mid, 0xd9a326)); }
      for (const o of [-(RH - 0.9), RH - 0.9]) { mk.push(plane(l + 6, 0.14, mid, 0.03, c + o, 0xe8e6e0), plane(0.14, l + 6, c + o, 0.03, mid, 0xe8e6e0)); }
      // Raised reflectors along the center line and parking ticks by the curb.
      for (let r = a + 3; r < e - 2; r += 9) { const o = boulevard ? MEDIAN + 0.55 : 0; studs.push(box(0.11, 0.025, 0.11, r, 0.035, c + o, 0xe0b23c), box(0.11, 0.025, 0.11, c + o, 0.035, r, 0xe0b23c)); }
      for (let r = a + 4; r < e - 3; r += 6.4) for (const o of [-(RH - 1.1), RH - 1.1]) mk.push(plane(0.1, 0.9, r, 0.031, c + o, 0xe8e6e0), plane(0.9, 0.1, c + o, 0.031, r, 0xe8e6e0));
      if ((seg * 3 + k) % 4 < 2) { const g = new THREE.CircleGeometry(0.36, 22); g.rotateX(-Math.PI / 2); g.translate(mid + 5, 0.032, c + 1.9); covers.push(paint(g, 0x3a3735)); const g2 = g.clone(); g2.translate(c - 1.9 - mid - 5, 0, mid - 7 - c - 1.9); covers.push(g2); }
      if (boulevard) for (const alongX of [true, false]) {
        const ln = mb - ma, mm = (ma + mb) / 2, P = (w, h, d, x, y, z, col) => (alongX ? box(w, h, d, x, y, z, col) : box(d, h, w, z, y, x, col));
        median.push(P(ln, 0.24, 2 * MEDIAN, mm, 0.12, c, 0xbdb6ab), P(ln - 0.5, 0.06, 2 * MEDIAN - 0.4, mm, 0.25, c, 0x3d2f24));
        for (const t of [ma, mb]) { const cap = new THREE.CylinderGeometry(MEDIAN, MEDIAN, 0.24, 18); cap.translate(alongX ? t : c, 0.12, alongX ? c : t); median.push(paint(cap, 0xbdb6ab)); }
        for (let r = ma + 0.7; r < mb - 0.4; r += 0.82) medianHedge.push(alongX ? { x: r, z: c, y: 0.24, s: 0.82 } : { x: c, z: r, y: 0.24, s: 0.82 });
        for (let r = ma + 3; r < mb - 1; r += 9.2) medianPalms.push(alongX ? { x: r, z: c, y: 0.2, s: 1.12 } : { x: c, z: r, y: 0.2, s: 1.12 });
      }
      // Gutters next to the curb.
      for (const o of [-(RH - 0.3), RH - 0.3]) { mk.push(plane(S - 2 * RH, 0.6, mid, 0.025, c + o, 0xa8a196), plane(0.6, S - 2 * RH, c + o, 0.025, mid, 0xa8a196)); }
    }
  }
  for (let gi = 0; gi <= N; gi++) for (let gj = 0; gj <= N; gj++) {
    const nx = roadAt(gi), nz = roadAt(gj);
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => {
      if (gi + dx < 0 || gi + dx > N || gj + dz < 0 || gj + dz > N) return;
      for (let t = -5.6; t <= 5.6; t += 1.4) {
        if (dx) mk.push(plane(2.8, 0.7, nx + dx * (RH + 1.6), 0.031, nz + t, 0xf2f0ea));
        else mk.push(plane(0.7, 2.8, nx + t, 0.031, nz + dz * (RH + 1.6), 0xf2f0ea));
      }
      // Stop line across the lane coming into the intersection (traffic drives on the right).
      if (dx) mk.push(plane(0.45, RH - 0.3, nx + dx * (RH + 3.4), 0.031, nz - dx * (RH / 2), 0xf2f0ea));
      else mk.push(plane(RH - 0.3, 0.45, nx + dz * (RH / 2), 0.031, nz + dz * (RH + 3.4), 0xf2f0ea));
    });
  }
  const markMat = groundMat({ map: null, rough: 0.62, paint: true }); markMat.polygonOffset = true; markMat.polygonOffsetFactor = -2; markMat.depthWrite = false;
  const extras = new THREE.Mesh(merge([...studs, ...covers, ...median]), vmat); extras.receiveShadow = true; extras.castShadow = true; root.add(extras);
  const markMesh = new THREE.Mesh(merge(mk), markMat); markMesh.receiveShadow = true; root.add(markMesh);

  // Sidewalks, curbs and lot surfaces.
  const walks = [], curbs = [], lots = [[], [], [], []], special = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const b = blockRect(i, j), d = districtOfCell(i, j), W = BLOCK + 2 * WALK;
    const wg = new THREE.BoxGeometry(W, SIDEWALK_Y, W); wg.translate(b.cx, SIDEWALK_Y / 2, b.cz);
    walks.push(worldUV(wg, 0.166));
    const painted = d === 1 || (i + j) % 3 === 0;
    for (const [w, dd, x, z] of [[W, 0.35, b.cx, b.z0 - WALK], [W, 0.35, b.cx, b.z1 + WALK], [0.35, W, b.x0 - WALK, b.cz], [0.35, W, b.x1 + WALK, b.cz]]) {
      curbs.push(box(w + 0.02, SIDEWALK_Y + 0.04, dd, x, (SIDEWALK_Y + 0.04) / 2, z, 0xb9b2a7));
      if (painted) for (const t of [-1, 1]) curbs.push(box(w > 1 ? 5 : 0.37, SIDEWALK_Y + 0.05, w > 1 ? 0.37 : 5, x + (w > 1 ? t * (W / 2 - 2.5) : 0), (SIDEWALK_Y + 0.05) / 2, z + (w > 1 ? 0 : t * (W / 2 - 2.5)), 0xd29c25));
    }
    const lg = new THREE.BoxGeometry(BLOCK, LOT_Y, BLOCK); lg.translate(b.cx, LOT_Y / 2, b.cz);
    if (i === SPECIAL.lot.i && j === SPECIAL.lot.j) special.push(paint(lg, 0x4a4c50)); else if (isSpecialCell(i, j)) lots[1].push(worldUV(lg, 0.2));
    else lots[d].push(worldUV(lg, d === 1 || d === 2 ? 0.2 : 0.14));
  }
  const walkMesh = new THREE.Mesh(merge(walks), groundMat({ map: cc.map, normal: cc.normal, bump: 0.8, rough: 0.82, wear: 0.42, tile: 27 })); walkMesh.receiveShadow = true; root.add(walkMesh);
  const curbMesh = new THREE.Mesh(merge(curbs), vmat); curbMesh.receiveShadow = true; root.add(curbMesh);
  lots.forEach((list, d) => { const lm = new THREE.Mesh(merge(list), lotMats[d]); lm.receiveShadow = true; root.add(lm); });
  buildSpecials(special);
  // Edge rail around the island.
  const R = HALF + RH + WALK + 0.6;
  special.push(box(2 * R, 0.9, 0.3, 0, 0.45, R, 0xe9e9e9), box(2 * R, 0.9, 0.3, 0, 0.45, -R, 0xe9e9e9));
  special.push(box(0.3, 0.9, 2 * R, R, 0.45, 0, 0xe9e9e9), box(0.3, 0.9, 2 * R, -R, 0.45, 0, 0xe9e9e9));
  // Beach umbrellas and towels on the sand.
  for (let k = 0; k < 26; k++) {
    const along = -HALF + rng() * HALF;
    const [x, z] = k % 2 ? [-HALF - 16 - rng() * 6, along] : [along, -HALF - 16 - rng() * 6];
    special.push(cyl(0.05, 0.05, 2.6, 6, x, 1.3, z, 0xf4f4f4));
    const top = new THREE.ConeGeometry(1.7, 0.6, 12); top.translate(x, 2.75, z);
    special.push(paint(top, pick(rng, [0xff5c7a, 0x2fb4ff, 0xffd23d, 0x5ce08a, 0xffffff])));
    special.push(box(0.9, 0.02, 1.8, x + 1.4, 0.03, z, pick(rng, [0xff5c7a, 0x2fb4ff, 0xffd23d, 0xffffff])));
  }
  const specialMesh = new THREE.Mesh(merge(special), vmat);
  specialMesh.castShadow = true; specialMesh.receiveShadow = true; root.add(specialMesh);

  // Buildings, trees, palms, bushes and street furniture.
  const gen = generateBlocks(rng);
  const lotB = blockRect(SPECIAL.lot.i, SPECIAL.lot.j);
  [[lotB.x0 + 6, lotB.z0 + 8], [lotB.x1 - 6, lotB.z0 + 8], [lotB.x0 + 6, lotB.z1 - 6], [lotB.x1 - 6, lotB.z1 - 6]].forEach(([x, z]) => gen.palms.push({ x, z, y: LOT_Y, s: 0.9 }));
  const hb = blockRect(SPECIAL.hall.i, SPECIAL.hall.j);
  for (const t of [0.15, 0.85]) { gen.trees.push({ x: hb.x0 + BLOCK * t, z: hb.z0 + 4, y: LOT_Y, s: 0.9 }); gen.trees.push({ x: hb.x0 + BLOCK * t, z: hb.z1 - 4, y: LOT_Y, s: 0.9 }); }
  gen.b.push({ x: lotB.cx - 8, z: lotB.cz + 9.5, w: 14, d: 9, h: 5.9, style: 3, color: 0xd9d6cf, shop: 1, awning: 0, portico: true, plain: true });
  gen.b.push({ x: hb.cx, z: hb.cz + 2, w: 28, d: 15, h: 12.2, style: 3, color: 0xcfc5b2, shop: 0, plain: true });
  buildBuildings(root, gen, uniforms, rng);
  { const sb0 = blockRect(SPECIAL.stadium.i, SPECIAL.stadium.j); gen.b.push({ x: sb0.cx, z: sb0.cz, w: 34, d: 34, h: 11 }); } // keeps the camera out
  // Trees and pines on the land outside the city edge.
  for (let k = 0; k < 110; k++) {
    const side = k % 4, along = -HALF + rng() * 2 * HALF, off = HALF + 15 + rng() * 9;
    const x = side === 0 ? along : side === 1 ? off : side === 2 ? along : -off;
    const z = side === 0 ? -off : side === 1 ? along : side === 2 ? off : along;
    const d = districtAt(x, z);
    if (d === 2) continue;
    (d === 3 ? gen.pines : gen.trees).push({ x, z, y: 0, s: 0.9 + rng() * 0.4 });
  }
  gen.palms.push(...medianPalms); gen.hedge.push(...medianHedge);
  buildNature(root, gen, quality);
  const lamps = buildProps(root, gen.props, quality);
  buildSolids();
  const signals = new Signals(root, quality);
  buildGantries(root, vmat);
  const lightMyBillboard = buildMyBillboard(root);

  // Display cars at the car lot.
  ['pep', 'comet', 'breeze', 'bolt'].forEach((id, k) => {
    const specs = { pep: { type: 'hatch', color: 0x3fc7a2 }, comet: { type: 'coupe', color: 0x4f7bff }, breeze: { type: 'convertible', color: 0xe8324a }, bolt: { type: 'sports', color: 0xffc42e } };
    const car = buildCarMesh(specs[id]);
    car.position.set(lotB.x0 + 6.75 + k * 5.5, LOT_Y, lotB.z0 + 8);
    root.add(car);
  });

  // Signs, mounted on the buildings themselves.
  const sign = (text, w, h, x, y, z, rot, bg, fg, glow = 0.5) => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round((1024 * h) / w); const g = c.getContext('2d');
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); } g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${Math.round(c.height * 0.66)}px "Helvetica Neue", system-ui, sans-serif`; g.fillText(text, 512, c.height * 0.54, 960);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: !bg, roughness: 0.5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: glow })); m.position.set(x, y, z); m.rotation.y = rot; root.add(m);
  };
  const sb = blockRect(SPECIAL.stadium.i, SPECIAL.stadium.j);
  sign('LUCKY LUGNUT MOTORS', 14.4, 1.1, lotB.cx - 8, LOT_Y + 7, lotB.cz + 4.03, Math.PI, '#1b1d22', '#cbbcff', 0.9);
  sign('CITY HALL', 9, 1.1, hb.cx, LOT_Y + 12.3, hb.z0 + 6.27, Math.PI, null, '#4b4235', 0);
  for (const [r, dx, dz] of [[0, 0, 1], [Math.PI, 0, -1], [Math.PI / 2, 1, 0], [-Math.PI / 2, -1, 0]]) sign('CITY STADIUM', 11, 1.5, sb.cx + dx * 19.6, LOT_Y + 8.6, sb.cz + dz * 19.6, r, '#14305f', '#ffffff', 0.5);
  const stadiumHeads = new THREE.Group();
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
    const h = new THREE.Mesh(new THREE.BoxGeometry(3, 1.6, 0.4), lamps.headMat);
    h.position.set(sb.cx + sx * 16.5, LOT_Y + 17.5, sb.cz + sz * 16.5); h.lookAt(sb.cx, LOT_Y + 6, sb.cz);
    stadiumHeads.add(h);
  });
  root.add(stadiumHeads);

  // Barricades closing each locked district.
  const barriers = [null];
  for (const d of [1, 2, 3]) {
    const east = d === 1 || d === 3, north = d >= 2;
    const g = new THREE.Group(), parts = [];
    const put = (x, z, alongX) => {
      for (let k = 0; k < 6; k++) {
        const o = -6.25 + k * 2.5, col = k % 2 ? 0xffffff : 0xe8413a;
        parts.push(alongX ? box(2.5, 0.55, 0.5, x + o, 1.1, z, col) : box(0.5, 0.55, 2.5, x, 1.1, z + o, col));
      }
      for (const o of [-7, 7]) parts.push(alongX ? box(0.3, 1.5, 0.3, x + o, 0.75, z, 0x30333c) : box(0.3, 1.5, 0.3, x, 0.75, z + o, 0x30333c));
      for (const o of [-4, 0, 4]) {
        const cone = new THREE.ConeGeometry(0.3, 0.8, 10); cone.translate(alongX ? x + o : x - 1.5, 0.4, alongX ? z - 1.5 : z + o);
        parts.push(paint(cone, 0xff7a1a));
      }
      const lab = makeLabel(`${DISTRICTS[d].name}\nopens at ${DISTRICTS[d].stars} ★`, { bg: 'rgba(232,65,58,0.92)', size: 34, scale: 0.045 });
      lab.position.set(x, 4, z); g.add(lab);
    };
    const bx = east ? 13 : -13, bz = north ? -13 : 13;
    for (const gj of north ? [0, 1, 2, 3] : [5, 6, 7, 8]) put(bx, roadAt(gj), false);
    for (const gi of east ? [5, 6, 7, 8] : [0, 1, 2, 3]) put(roadAt(gi), bz, true);
    const m = new THREE.Mesh(merge(parts), vmat); m.castShadow = true; g.add(m);
    root.add(g); barriers.push(g);
  }

  const lampOff = new THREE.Color(0xcfd2d6), lampOn = new THREE.Color(0xfff0d0);
  return {
    root, barriers, signals, lampSpots: gen.props.lamps, buildings: gen.b,
    setUnlocked(unlocked) { for (const d of [1, 2, 3]) barriers[d].visible = !unlocked[d]; },
    // How fast the player is going, 0 to 1. Shelves behind shop windows soften at speed instead of strobing.
    setPace(v) { uniforms.uPace.value = v; },
    setSea(tex) { water.material.envMap = tex; },
    setLighting({ night, sunDir, sunOn }) {
      uniforms.uNight.value = night; uniforms.uSunOn.value = sunOn; uLampNight.value = night; lightMyBillboard(night); uniforms.onNight(night); uniforms.uSun.value.copy(sunDir);
      lamps.headMat.color.copy(lampOff).lerp(lampOn, night).multiplyScalar(1 + night * 3);
      lamps.poolMat.opacity = night * lamps.poolPower;
    },
    update(dt) {
      signals.update();
      wn.offset.x += dt * 0.004; wn.offset.y += dt * 0.0025;
    },
  };
}
