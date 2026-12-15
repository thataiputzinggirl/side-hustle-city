// The city: an 8 by 8 grid of blocks split into four districts, plus the
// helpers every other system uses to ask "where is this, and can I drive here?"
import * as THREE from 'three';
import { DISTRICTS } from './config.js';
import { mulberry32, pick, paint, merge, box, cyl, makeLabel } from './util.js';
import { buildCarMesh } from './carmodel.js';
import { asphalt, concrete, pavers, grass, sand, waterNormal, cloud } from './textures.js';
import { generateBlocks, buildBuildings } from './buildings.js';
import { buildNature } from './nature.js';
import { buildProps } from './props.js';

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
export function cellsOfDistrict(d) {
  const west = d === 0 || d === 2, north = d >= 2, out = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) out.push([west ? i : i + 4, north ? j : j + 4]);
  return out;
}
export function randomCurb(rng, districts) {
  for (let tries = 0; tries < 60; tries++) {
    const d = pick(rng, districts);
    const [i, j] = pick(rng, cellsOfDistrict(d));
    if (isSpecialCell(i, j)) continue;
    const p = curbPoint(i, j, Math.floor(rng() * 4), rng());
    p.d = d;
    return p;
  }
  return { ...curbPoint(2, 6, 0, 0.5), d: 0 };
}

export const PLACES = {
  carLot: curbPoint(1, 5, 0, 0.5),
  cityHall: curbPoint(5, 5, 0, 0.5),
  stadium: curbPoint(6, 1, 1, 0.5),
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

function buildSpecials(parts) {
  // Lucky Lugnut Motors: parking stripes and a showroom.
  let b = blockRect(SPECIAL.lot.i, SPECIAL.lot.j);
  parts.push(box(14, 6, 9, b.cx - 8, LOT_Y + 3, b.cz + 10, 0xf2f2f0));
  parts.push(box(14.6, 0.7, 9.6, b.cx - 8, LOT_Y + 6.3, b.cz + 10, 0x7b5cff));
  parts.push(box(12, 3.6, 0.1, b.cx - 8, LOT_Y + 2.3, b.cz + 5.45, 0x1c2a36));
  for (let k = 0; k < 7; k++) parts.push(box(0.15, 0.02, 5, b.x0 + 4 + k * 5.5, LOT_Y + 0.01, b.z0 + 8, 0xffffff));
  for (let k = 0; k < 6; k++) parts.push(box(0.06, 0.06, 18, b.x0 + 3 + k * 6.5, LOT_Y + 5.5, b.z0 + 12, 0xffffff));
  // City Hall: steps, columns, pediment and a gold dome.
  b = blockRect(SPECIAL.hall.i, SPECIAL.hall.j);
  for (let k = 0; k < 4; k++) parts.push(box(32 - k * 0.6, 0.3, 22 - k * 1.2, b.cx, LOT_Y + 0.15 + k * 0.3, b.cz + k * 0.6, 0xe9e3d3));
  parts.push(box(28, 11, 15, b.cx, LOT_Y + 6.7, b.cz + 2, 0xf3eddf));
  parts.push(box(30, 1.2, 17, b.cx, LOT_Y + 12.8, b.cz + 2, 0xe5dcc6));
  const ped = new THREE.CylinderGeometry(1, 1, 1, 3); ped.rotateZ(Math.PI / 2); ped.rotateX(Math.PI / 2); ped.scale(15, 2.6, 1.6); ped.translate(b.cx, LOT_Y + 14.3, b.z0 + 9.2);
  parts.push(paint(ped, 0xece4d0));
  for (let k = 0; k < 8; k++) parts.push(cyl(0.55, 0.65, 10.6, 14, b.cx - 12.25 + k * 3.5, LOT_Y + 6.6, b.z0 + 8.6, 0xfbf8f0));
  parts.push(cyl(6.5, 7, 4, 24, b.cx, LOT_Y + 15.4, b.cz + 3, 0xf3eddf));
  const dome = new THREE.SphereGeometry(6.4, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  dome.translate(b.cx, LOT_Y + 17.4, b.cz + 3); parts.push(paint(dome, 0xd9b04a));
  parts.push(cyl(0.12, 0.12, 12, 6, b.x1 - 3, LOT_Y + 6, b.z0 + 3, 0xdddddd));
  parts.push(box(2.8, 1.7, 0.08, b.x1 - 1.55, LOT_Y + 11, b.z0 + 3, 0x2f6fd1));
  // The stadium: a bowl of seats, an outer wall and light towers.
  b = blockRect(SPECIAL.stadium.i, SPECIAL.stadium.j);
  const prof = [[11.5, 0.05], [12.5, 0.05], [17.2, 8.5], [18.2, 10.5], [18.8, 10.5], [18.8, 0.05]].map(([x, y]) => new THREE.Vector2(x, y));
  const bowl = new THREE.LatheGeometry(prof, 48); bowl.translate(b.cx, LOT_Y, b.cz); parts.push(paint(bowl, 0x2f63c0));
  const ring = new THREE.TorusGeometry(18.5, 0.35, 6, 48); ring.rotateX(Math.PI / 2); ring.translate(b.cx, LOT_Y + 10.6, b.cz); parts.push(paint(ring, 0xf2f2f2));
  const field = new THREE.CylinderGeometry(12, 12, 0.1, 48); field.translate(b.cx, LOT_Y + 0.08, b.cz); parts.push(paint(field, 0x3f9a3a));
  for (let k = -5; k <= 5; k++) parts.push(box(0.15, 0.02, 14, b.cx + k * 2, LOT_Y + 0.15, b.cz, 0x4fae46));
  parts.push(box(22, 0.03, 0.2, b.cx, LOT_Y + 0.17, b.cz, 0xffffff));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => parts.push(box(0.6, 17, 0.6, b.cx + sx * 16.5, LOT_Y + 8.5, b.cz + sz * 16.5, 0x9aa3b2)));
}

export function buildCity(scene, quality = 'high') {
  const rng = mulberry32(20261214);
  const root = new THREE.Group();
  scene.add(root);
  const uniforms = { uNight: { value: 0 } };
  const vmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  const L = HALF + 26;

  // Ocean with moving ripples that reflect the sky.
  const wn = waterNormal(); wn.repeat.set(120, 120);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000),
    new THREE.MeshStandardMaterial({ color: 0x1f7fae, roughness: 0.12, metalness: 0.3, normalMap: wn, normalScale: new THREE.Vector2(0.5, 0.5) }));
  water.rotation.x = -Math.PI / 2; water.position.y = -0.9; water.receiveShadow = true;
  root.add(water);

  // Island base, land and margins.
  const base = new THREE.Mesh(box(2 * L + 10, 1.4, 2 * L + 10, 0, -0.72, 0, 0xe2c896), vmat);
  root.add(base);
  const landMats = [texMat(grass()), texMat(grass()), texMat(sand()), texMat(grass())];
  landMats[1] = texMat(pavers());
  const lotMats = landMats;
  for (let d = 0; d < 4; d++) {
    const sx = d === 1 || d === 3 ? 1 : -1, sz = d >= 2 ? -1 : 1;
    const g = worldUV(plane(L, L, (sx * L) / 2, 0.0, (sz * L) / 2), 0.12);
    const m = new THREE.Mesh(g, d === 1 ? texMat(grass()) : landMats[d]);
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
    roads.push(worldUV(plane(len, 2 * RH, 0, 0.02, c), 0.08), worldUV(plane(2 * RH, len, c, 0.02, 0), 0.08));
  }
  const roadMesh = new THREE.Mesh(merge(roads), texMat(asphalt(), { roughness: 0.92 }));
  roadMesh.receiveShadow = true; root.add(roadMesh);

  // Markings: double yellow center lines, white edge lines, crosswalks and stop lines.
  const mk = [];
  for (let k = 0; k <= N; k++) {
    const c = roadAt(k);
    for (let seg = 0; seg < N; seg++) {
      const a = roadAt(seg) + RH + 3.6, e = roadAt(seg + 1) - RH - 3.6, mid = (a + e) / 2, l = e - a;
      for (const o of [-0.2, 0.2]) { mk.push(plane(l, 0.14, mid, 0.03, c + o, 0xe8b830), plane(0.14, l, c + o, 0.03, mid, 0xe8b830)); }
      for (const o of [-(RH - 0.9), RH - 0.9]) { mk.push(plane(l + 6, 0.14, mid, 0.03, c + o, 0xe8e6e0), plane(0.14, l + 6, c + o, 0.03, mid, 0xe8e6e0)); }
      // Gutters next to the curb.
      for (const o of [-(RH - 0.3), RH - 0.3]) { mk.push(plane(S - 2 * RH, 0.6, mid, 0.025, c + o, 0x57524f), plane(0.6, S - 2 * RH, c + o, 0.025, mid, 0x57524f)); }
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
  const markMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
  const markMesh = new THREE.Mesh(merge(mk), markMat); markMesh.receiveShadow = true; root.add(markMesh);

  // Sidewalks, curbs and lot surfaces.
  const walks = [], curbs = [], lots = [[], [], [], []], special = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const b = blockRect(i, j), d = districtOfCell(i, j), W = BLOCK + 2 * WALK;
    const wg = new THREE.BoxGeometry(W, SIDEWALK_Y, W); wg.translate(b.cx, SIDEWALK_Y / 2, b.cz);
    walks.push(worldUV(wg, 0.25));
    const painted = d === 1 && (i + j) % 2 === 0;
    for (const [w, dd, x, z] of [[W, 0.35, b.cx, b.z0 - WALK], [W, 0.35, b.cx, b.z1 + WALK], [0.35, W, b.x0 - WALK, b.cz], [0.35, W, b.x1 + WALK, b.cz]]) {
      curbs.push(box(w + 0.02, SIDEWALK_Y + 0.04, dd, x, (SIDEWALK_Y + 0.04) / 2, z, 0xcbc4ba));
      if (painted) for (const t of [-1, 1]) curbs.push(box(w > 1 ? 5 : 0.37, SIDEWALK_Y + 0.05, w > 1 ? 0.37 : 5, x + (w > 1 ? t * (W / 2 - 2.5) : 0), (SIDEWALK_Y + 0.05) / 2, z + (w > 1 ? 0 : t * (W / 2 - 2.5)), 0xe3b43c));
    }
    const lg = new THREE.BoxGeometry(BLOCK, LOT_Y, BLOCK); lg.translate(b.cx, LOT_Y / 2, b.cz);
    if (isSpecialCell(i, j)) special.push(paint(lg, i === SPECIAL.lot.i && j === SPECIAL.lot.j ? 0x4f525a : 0xd8d4cc));
    else lots[d].push(worldUV(lg, 0.12));
  }
  const walkMesh = new THREE.Mesh(merge(walks), texMat(concrete(), { roughness: 0.85 })); walkMesh.receiveShadow = true; root.add(walkMesh);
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
  buildBuildings(root, gen, uniforms, rng);
  // Trees and pines on the land outside the city edge.
  for (let k = 0; k < 110; k++) {
    const side = k % 4, along = -HALF + rng() * 2 * HALF, off = HALF + 15 + rng() * 9;
    const x = side === 0 ? along : side === 1 ? off : side === 2 ? along : -off;
    const z = side === 0 ? -off : side === 1 ? along : side === 2 ? off : along;
    const d = districtAt(x, z);
    if (d === 2) continue;
    (d === 3 ? gen.pines : gen.trees).push({ x, z, y: 0, s: 0.9 + rng() * 0.4 });
  }
  buildNature(root, gen);
  const lamps = buildProps(root, gen.props);

  // Display cars at the car lot.
  ['pep', 'comet', 'breeze', 'bolt'].forEach((id, k) => {
    const specs = { pep: { type: 'hatch', color: 0x3fc7a2 }, comet: { type: 'coupe', color: 0x4f7bff }, breeze: { type: 'convertible', color: 0xe8324a }, bolt: { type: 'sports', color: 0xffc42e } };
    const car = buildCarMesh(specs[id]);
    car.position.set(lotB.x0 + 6.75 + k * 5.5, LOT_Y, lotB.z0 + 8);
    root.add(car);
  });

  // Signs.
  const sign = (text, x, y, z, opts) => { const s = makeLabel(text, opts); s.position.set(x, y, z); root.add(s); return s; };
  sign('LUCKY LUGNUT MOTORS', lotB.cx - 8, 9.6, lotB.cz + 5.2, { bg: '#7b5cff', size: 40, scale: 0.05 });
  sign('CITY HALL', hb.cx, 26, hb.cz, { bg: '#c9a23c', size: 44, scale: 0.06 });
  const sb = blockRect(SPECIAL.stadium.i, SPECIAL.stadium.j);
  sign('STADIUM', sb.cx, 22, sb.cz, { bg: '#2f63c0', size: 44, scale: 0.07 });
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

  // Soft clouds high in the sky.
  const cloudMat = new THREE.SpriteMaterial({ map: cloud(), transparent: true, depthWrite: false, fog: false, opacity: 0.85 });
  const clouds = [];
  for (let k = 0; k < 18; k++) {
    const c = new THREE.Sprite(cloudMat);
    const sc = 160 + rng() * 160;
    c.scale.set(sc, sc * 0.45, 1);
    c.position.set(-900 + rng() * 1800, 260 + rng() * 120, -900 + rng() * 1800);
    root.add(c); clouds.push(c);
  }

  const white = new THREE.Color(0xffffff), lampOff = new THREE.Color(0xcfd2d6), lampOn = new THREE.Color(0xfff0d0);
  return {
    root, barriers,
    setUnlocked(unlocked) { for (const d of [1, 2, 3]) barriers[d].visible = !unlocked[d]; },
    setLighting({ night, sky }) {
      uniforms.uNight.value = night;
      lamps.headMat.color.copy(lampOff).lerp(lampOn, night).multiplyScalar(1 + night * 5);
      lamps.poolMat.opacity = night * 0.5;
      cloudMat.color.copy(white).lerp(sky, 0.35 + night * 0.4);
    },
    update(dt) {
      wn.offset.x += dt * 0.004; wn.offset.y += dt * 0.0025;
      for (const c of clouds) { c.position.x += dt * 3; if (c.position.x > 900) c.position.x = -900; }
    },
  };
}
