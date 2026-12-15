// Traffic cars that follow the road grid, turn at intersections with smooth
// curves, slow down behind other cars, and include patrolling police.
import { N, roadAt, LANE, isOpenAt, curbPoint } from './city.js';
import { buildCarMesh, setLightbar } from './carmodel.js';
import { approach, mulberry32, pick } from './util.js';

const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const right = (d) => [-d[1], d[0]];
// Realistic car colors: lots of white, silver, black and gray, plus a few bright ones.
const COLORS = [0xf2f2f0, 0xf2f2f0, 0xc9ccd1, 0xc9ccd1, 0x1c1d21, 0x1c1d21, 0x55595f, 0x2c3e66, 0x7a1f24, 0xb3202a, 0x2f5fd8, 0x3a4d3a, 0xd9cdb6, 0x4a2a5a];
const TYPES = ['sedan', 'sedan', 'sedan', 'suv', 'suv', 'hatch', 'coupe', 'sports', 'truck', 'convertible'];

function segOpen(gi, gj, di, unlocked) {
  const d = DIRS[di], ni = gi + d[0], nj = gj + d[1];
  if (ni < 0 || nj < 0 || ni > N || nj > N) return false;
  return isOpenAt((roadAt(gi) + roadAt(ni)) / 2, (roadAt(gj) + roadAt(nj)) / 2, unlocked);
}
function entryPt(gi, gj, di) { const d = DIRS[di], r = right(d); return [roadAt(gi) - d[0] * 9 + r[0] * LANE, roadAt(gj) - d[1] * 9 + r[1] * LANE]; }
function exitPt(gi, gj, di) { const d = DIRS[di], r = right(d); return [roadAt(gi) + d[0] * 9 + r[0] * LANE, roadAt(gj) + d[1] * 9 + r[1] * LANE]; }
const line = (a, b) => ({ c: false, a, b, len: Math.hypot(b[0] - a[0], b[1] - a[1]) });
function curve(a, c, b, turn) {
  const len = (Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.hypot(b[0] - c[0], b[1] - c[1]) + Math.hypot(b[0] - a[0], b[1] - a[1])) / 2;
  return { c: true, a, ctl: c, b, len, turn };
}
function evalLeg(L, u, o) {
  if (!L.c) { o.x = L.a[0] + (L.b[0] - L.a[0]) * u; o.z = L.a[1] + (L.b[1] - L.a[1]) * u; o.dx = L.b[0] - L.a[0]; o.dz = L.b[1] - L.a[1]; return; }
  const m = 1 - u;
  o.x = m * m * L.a[0] + 2 * m * u * L.ctl[0] + u * u * L.b[0];
  o.z = m * m * L.a[1] + 2 * m * u * L.ctl[1] + u * u * L.b[1];
  o.dx = 2 * m * (L.ctl[0] - L.a[0]) + 2 * u * (L.b[0] - L.ctl[0]);
  o.dz = 2 * m * (L.ctl[1] - L.a[1]) + 2 * u * (L.b[1] - L.ctl[1]);
}

// Three circles per car (front, middle, back) give a car-shaped collision outline.
function circles(x, z, h, half, out) {
  const fx = Math.sin(h), fz = Math.cos(h), o = Math.max(0.9, half - 1.0);
  out[0] = x + fx * o; out[1] = z + fz * o; out[2] = x; out[3] = z; out[4] = x - fx * o; out[5] = z - fz * o;
  return out;
}

export class Traffic {
  constructor(scene, count = 26, police = 4, parkedCount = 18) {
    this.scene = scene;
    this.rng = mulberry32(777);
    this.cars = [];
    this.time = 0;
    for (let k = 0; k < count; k++) {
      const isPolice = k < police;
      const taxi = !isPolice && k % 7 === 3;
      const type = isPolice || taxi ? 'sedan' : pick(this.rng, TYPES);
      const spec = isPolice ? { type, color: 0xf4f6fa, police: true } : { type, color: taxi ? 0xffc21a : pick(this.rng, COLORS), taxi, boxColor: pick(this.rng, [0xf2f2f0, 0xf2f2f0, 0xe8e2d0]) };
      const mesh = buildCarMesh(spec);
      scene.add(mesh);
      this.cars.push({ mesh, half: mesh.userData.half, police: isPolice, cruise: isPolice ? 9.5 : type === 'truck' ? 9 : 10 + this.rng() * 3.5, speed: 0, legs: [], li: 0, u: 0, x: 0, z: 0, h: 0, stun: 0, flash: 0, gi: 0, gj: 0, di: 0 });
    }
    // Parked speed-trap police on the shoulder, one per district.
    const spots = [[2, 6, 0, 0.3], [4, 6, 2, 0.6], [2, 2, 1, 0.4], [5, 2, 3, 0.5]];
    spots.forEach(([i, j, side, t]) => {
      // Move from the sidewalk center out onto the road shoulder, 6 units from the road's center line.
      const p = curbPoint(i, j, side, t);
      const horiz = side < 2;
      const x = side === 2 ? p.x - 2.8 : side === 3 ? p.x + 2.8 : p.x;
      const z = side === 0 ? p.z - 2.8 : side === 1 ? p.z + 2.8 : p.z;
      const mesh = buildCarMesh({ type: 'sedan', color: 0xf4f6fa, police: true });
      scene.add(mesh);
      const car = { mesh, half: mesh.userData.half, police: true, parked: true, speed: 0, x, z, h: horiz ? Math.PI / 2 : 0, stun: 0, flash: 0 };
      mesh.position.set(car.x, 0, car.z); mesh.rotation.y = car.h;
      this.cars.push(car);
    });
    // Parked cars along the curb, for a lived-in street.
    for (let k = 0; k < parkedCount; k++) {
      const i = Math.floor(this.rng() * N), j = Math.floor(this.rng() * N), side = Math.floor(this.rng() * 4);
      const p = curbPoint(i, j, side, 0.15 + this.rng() * 0.7), horiz = side < 2;
      const x = side === 2 ? p.x - 2.8 : side === 3 ? p.x + 2.8 : p.x;
      const z = side === 0 ? p.z - 2.8 : side === 1 ? p.z + 2.8 : p.z;
      if (this.cars.some((c) => c.parked && Math.hypot(c.x - x, c.z - z) < 8)) continue;
      const type = pick(this.rng, ['sedan', 'sedan', 'suv', 'hatch', 'coupe', 'suv']);
      const mesh = buildCarMesh({ type, color: pick(this.rng, COLORS) });
      const h = horiz ? (side === 0 ? Math.PI / 2 : -Math.PI / 2) : (side === 2 ? Math.PI : 0); // facing the way traffic flows on that side
      mesh.position.set(x, 0, z); mesh.rotation.y = h;
      scene.add(mesh);
      this.cars.push({ mesh, half: mesh.userData.half, police: false, parked: true, speed: 0, x, z, h, stun: 0, flash: 0 });
    }
    this.tmp = { x: 0, z: 0, dx: 0, dz: 1 };
    this.c1 = [0, 0, 0, 0, 0, 0]; this.c2 = [0, 0, 0, 0, 0, 0];
  }

  spawnAll(unlocked, px, pz) {
    for (const car of this.cars) if (!car.parked) this.spawn(car, unlocked, px, pz);
  }

  spawn(car, unlocked, px, pz) {
    for (let tries = 0; tries < 200; tries++) {
      const gi = Math.floor(this.rng() * (N + 1)), gj = Math.floor(this.rng() * (N + 1)), di = Math.floor(this.rng() * 4);
      if (!segOpen(gi, gj, di, unlocked)) continue;
      const d = DIRS[di], ni = gi + d[0], nj = gj + d[1];
      const leg = line(exitPt(gi, gj, di), entryPt(ni, nj, di));
      const u = 0.1 + this.rng() * 0.8;
      evalLeg(leg, u, this.tmp);
      if (Math.hypot(this.tmp.x - px, this.tmp.z - pz) < 45 && tries < 150) continue;
      if (this.cars.some((o) => o !== car && o.legs && Math.hypot(o.x - this.tmp.x, o.z - this.tmp.z) < 12)) continue;
      Object.assign(car, { legs: [leg], li: 0, u, gi: ni, gj: nj, di, speed: car.cruise * 0.7, x: this.tmp.x, z: this.tmp.z, h: Math.atan2(this.tmp.dx, this.tmp.dz) });
      return;
    }
  }

  plan(car, unlocked) {
    const opts = [];
    for (const nd of [car.di, (car.di + 1) % 4, (car.di + 3) % 4]) if (segOpen(car.gi, car.gj, nd, unlocked)) opts.push(nd);
    let nd;
    if (opts.length === 0) nd = (car.di + 2) % 4;
    else if (opts.includes(car.di) && this.rng() < 0.5) nd = car.di;
    else nd = pick(this.rng, opts);
    const a = entryPt(car.gi, car.gj, car.di), b = exitPt(car.gi, car.gj, nd);
    let ctl;
    if (nd === car.di) ctl = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    else if (nd === (car.di + 2) % 4) { const d = DIRS[car.di]; ctl = [roadAt(car.gi) + d[0] * 5, roadAt(car.gj) + d[1] * 5]; }
    else { const r1 = right(DIRS[car.di]), r2 = right(DIRS[nd]); ctl = [roadAt(car.gi) + (r1[0] + r2[0]) * LANE, roadAt(car.gj) + (r1[1] + r2[1]) * LANE]; }
    const d = DIRS[nd], ni = car.gi + d[0], nj = car.gj + d[1];
    car.legs = [curve(a, ctl, b, nd !== car.di), line(b, entryPt(ni, nj, nd))];
    car.li = 0;
    car.gi = ni; car.gj = nj; car.di = nd;
  }

  update(dt, player, unlocked) {
    this.time += dt;
    const o = this.tmp;
    for (const car of this.cars) {
      if (car.flash > 0) car.flash -= dt;
      if (car.police) setLightbar(car.mesh, car.flash > 0, this.time);
      if (car.parked) continue;
      let target = car.cruise;
      const L = car.legs[car.li];
      if (L.c && L.turn) target = Math.min(target, 6.5);
      if (car.stun > 0) { car.stun -= dt; target = 0; }
      const fx = Math.sin(car.h), fz = Math.cos(car.h);
      const check = (ox, oz) => {
        const rx = ox - car.x, rz = oz - car.z, ahead = rx * fx + rz * fz;
        if (ahead <= 0 || ahead > 16) return;
        if (Math.abs(rx * fz - rz * fx) < 1.9) target = Math.min(target, Math.max(0, (ahead - 3.5 - (car.half || 2.3)) * 1.6));
      };
      for (const other of this.cars) if (other !== car) check(other.x, other.z);
      check(player.x, player.z);
      car.speed = approach(car.speed, target, (target < car.speed ? 16 : 5) * dt);
      car.u += (car.speed * dt) / Math.max(0.1, L.len);
      while (car.u >= 1) {
        car.u -= 1;
        car.li++;
        if (car.li >= car.legs.length) this.plan(car, unlocked);
      }
      evalLeg(car.legs[car.li], car.u, o);
      car.x = o.x; car.z = o.z;
      if (o.dx * o.dx + o.dz * o.dz > 1e-6) car.h = Math.atan2(o.dx, o.dz);
      car.mesh.position.set(car.x, 0, car.z);
      car.mesh.rotation.y = car.h;
    }
  }

  // Push the player out of any car it overlaps. Returns the hardest impact speed.
  collidePlayer(player) {
    let worst = 0;
    const pc = circles(player.x, player.z, player.heading, 2.3, this.c1);
    for (const car of this.cars) {
      const dx0 = player.x - car.x, dz0 = player.z - car.z;
      if (dx0 * dx0 + dz0 * dz0 > 81) continue;
      const cc = circles(car.x, car.z, car.h, car.half || 2.3, this.c2);
      let best = null;
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
        const dx = pc[a * 2] - cc[b * 2], dz = pc[a * 2 + 1] - cc[b * 2 + 1], d = Math.hypot(dx, dz);
        if (d < 2.1 && (!best || d < best.d)) best = { d, dx, dz };
      }
      if (!best) continue;
      const d = Math.max(best.d, 0.01), nx = best.dx / d, nz = best.dz / d, push = 2.1 - d;
      player.x += nx * push; player.z += nz * push;
      const pvx = Math.sin(player.heading) * player.speed, pvz = Math.cos(player.heading) * player.speed;
      const cvx = Math.sin(car.h) * car.speed, cvz = Math.cos(car.h) * car.speed;
      const vn = (pvx - cvx) * nx + (pvz - cvz) * nz;
      if (vn < 0) {
        worst = Math.max(worst, -vn);
        player.speed *= 0.35;
        car.speed = 0; car.stun = 1.5;
      }
    }
    player.sync();
    return worst;
  }

  get police() { return this.cars.filter((c) => c.police); }
}
