// Traffic cars follow the road grid, obey the traffic signals, turn with smooth
// curves and keep their distance. Patrolling police drive the same way.
import * as THREE from 'three';
import { N, RH, roadAt, LANE, isOpenAt, curbPoint, parkedSpots } from './city.js';
import { buildCarMesh, setLightbar, WheelBank } from './carmodel.js';
import { DIRS, signalFor, requestGreen, stepSignals, approachOf } from './signals.js';
import { approach, mulberry32, pick } from './util.js';

const right = (d) => [-d[1], d[0]];
// Realistic car colors: lots of white, silver, black and gray, plus a few bright ones.
const COLORS = [0xf2f2f0, 0xf2f2f0, 0xb9bdc3, 0xb9bdc3, 0x15161a, 0x15161a, 0x4a4e55, 0x4a4e55, 0x1d2c52, 0x6a151b, 0xa81822, 0x1f4fc0, 0x2a3d2c, 0xcabda0, 0x3a2148, 0x8f959c];
const TYPES = ['sedan', 'sedan', 'sedan', 'suv', 'suv', 'hatch', 'coupe', 'sports', 'truck', 'convertible'];
const POLICE_COLOR = 0x0d0f14;
const PATROL_FROM = [2, 2, 3, 3, 4, 4]; // how many districts must be open before each patrol car shows up
const STOP = RH + 3.9; // a stopped car's nose, measured from the intersection center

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
    this.wheels = new WheelBank(scene, (count + parkedCount + 6) * 4);
    for (let k = 0; k < count; k++) {
      const isPolice = k < police, taxi = !isPolice && k % 7 === 3;
      const type = isPolice || taxi ? 'sedan' : TYPES[(k * 7) % TYPES.length];
      const spec = isPolice ? { type, color: POLICE_COLOR, police: true } : { type, color: taxi ? 0xf7b512 : pick(this.rng, COLORS), taxi, boxColor: pick(this.rng, [0xf2f2f0, 0xf2f2f0, 0xe8e2d0]), driver: type === 'convertible' };
      this.addCar(spec, { police: isPolice, tier: isPolice ? PATROL_FROM[k % PATROL_FROM.length] : 0, cruise: isPolice ? 10 : type === 'truck' ? 9.5 : 11 + this.rng() * 3.5, legs: [], li: 0, u: 0, gi: 0, gj: 0, di: 0, wait: 0 });
    }
    // Parked speed-trap police on the shoulder, one per district.
    const spots = [[2, 6, 1, 0.3, 3], [5, 6, 2, 0.6, 2], [2, 2, 1, 0.4, 3], [5, 2, 3, 0.5, 4]];
    for (const [i, j, side, t, tier] of spots) this.park(i, j, side, t, { type: 'sedan', color: POLICE_COLOR, police: true }, tier);
    // Parked cars along the curb, for a lived-in street.
    for (let k = 0; k < parkedCount; k++) {
      const i = Math.floor(this.rng() * N), j = Math.floor(this.rng() * N), side = Math.floor(this.rng() * 4), t = 0.1 + this.rng() * 0.8;
      this.park(i, j, side, t, { type: pick(this.rng, ['sedan', 'sedan', 'suv', 'hatch', 'coupe', 'suv', 'convertible']), color: pick(this.rng, COLORS) });
    }
    this.tmp = { x: 0, z: 0, dx: 0, dz: 1 };
    this.c1 = [0, 0, 0, 0, 0, 0]; this.c2 = [0, 0, 0, 0, 0, 0];
  }

  addCar(spec, extra) {
    const mesh = buildCarMesh({ ...spec, bankWheels: true });
    this.scene.add(mesh);
    const car = { mesh, half: mesh.userData.half, speed: 0, x: 0, z: 0, h: 0, spin: 0, turn: 0, stun: 0, flash: 0, ...extra };
    this.wheels.register(car, mesh.userData);
    this.cars.push(car);
    return car;
  }

  // Park on the road shoulder, facing the way traffic flows on that side.
  park(i, j, side, t, spec, tier = 0) {
    const p = curbPoint(i, j, side, t), horiz = side < 2, off = 2.85;
    const x = side === 2 ? p.x - off : side === 3 ? p.x + off : p.x;
    const z = side === 0 ? p.z - off : side === 1 ? p.z + off : p.z;
    if (this.cars.some((c) => c.parked && Math.hypot(c.x - x, c.z - z) < 8)) return;
    const h = horiz ? (side === 0 ? Math.PI / 2 : -Math.PI / 2) : (side === 2 ? Math.PI : 0);
    const car = this.addCar(spec, { police: !!spec.police, parked: true, x, z, h, tier, home: [x, z] });
    parkedSpots.push({ x, z });
    car.mesh.position.set(x, 0, z); car.mesh.rotation.y = h;
    this.wheels.place(car);
  }

  spawnAll(unlocked, px, pz) {
    this.setPolice(unlocked, px, pz, true);
    for (const car of this.cars) if (!car.parked && !car.off) this.spawn(car, unlocked, px, pz);
  }

  // No police at all in the first district. More join as each new one opens.
  setPolice(unlocked, px, pz, quiet = false) {
    const open = unlocked.filter(Boolean).length; let joined = 0;
    for (const car of this.cars) {
      if (!car.police) continue;
      const off = open < car.tier;
      if (off === car.off) continue;
      car.off = off; car.mesh.visible = !off; car.flash = 0;
      if (off) { car.x = car.z = 9000; } else { joined++; if (car.parked) [car.x, car.z] = car.home; else if (!quiet) this.spawn(car, unlocked, px, pz); }
      this.wheels.place(car);
    }
    this.wheels.commit();
    return joined;
  }

  spawn(car, unlocked, px, pz) {
    for (let tries = 0; tries < 200; tries++) {
      const gi = Math.floor(this.rng() * (N + 1)), gj = Math.floor(this.rng() * (N + 1)), di = Math.floor(this.rng() * 4);
      if (!segOpen(gi, gj, di, unlocked)) continue;
      const d = DIRS[di], ni = gi + d[0], nj = gj + d[1];
      const leg = line(exitPt(gi, gj, di), entryPt(ni, nj, di));
      const u = 0.05 + this.rng() * 0.6;
      evalLeg(leg, u, this.tmp);
      if (Math.hypot(this.tmp.x - px, this.tmp.z - pz) < 55 && tries < 150) continue;
      if (this.cars.some((o) => o !== car && !o.parked && Math.hypot(o.x - this.tmp.x, o.z - this.tmp.z) < 13)) continue;
      Object.assign(car, { legs: [leg], li: 0, u, gi: ni, gj: nj, di, speed: car.cruise * 0.7, wait: 0, stun: 0, x: this.tmp.x, z: this.tmp.z, h: Math.atan2(this.tmp.dx, this.tmp.dz) });
      car.nd = this.choose(car, unlocked);
      return;
    }
  }

  // Decide the next turn early, so a car knows where it is going before it reaches the light.
  choose(car, unlocked) {
    const opts = [car.di, (car.di + 1) % 4, (car.di + 3) % 4].filter((nd) => segOpen(car.gi, car.gj, nd, unlocked));
    if (!opts.length) return (car.di + 2) % 4;
    if (opts.includes(car.di) && this.rng() < 0.5) return car.di;
    return pick(this.rng, opts);
  }

  plan(car, unlocked) {
    const nd = segOpen(car.gi, car.gj, car.nd, unlocked) ? car.nd : this.choose(car, unlocked);
    const a = entryPt(car.gi, car.gj, car.di), b = exitPt(car.gi, car.gj, nd);
    let ctl;
    if (nd === car.di) ctl = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    else if (nd === (car.di + 2) % 4) { const d = DIRS[car.di]; ctl = [roadAt(car.gi) + d[0] * 5, roadAt(car.gj) + d[1] * 5]; }
    else { const r1 = right(DIRS[car.di]), r2 = right(DIRS[nd]); ctl = [roadAt(car.gi) + (r1[0] + r2[0]) * LANE, roadAt(car.gj) + (r1[1] + r2[1]) * LANE]; }
    const d = DIRS[nd], ni = car.gi + d[0], nj = car.gj + d[1];
    car.legs = [curve(a, ctl, b, nd !== car.di), line(b, entryPt(ni, nj, nd))];
    car.li = 0; car.gi = ni; car.gj = nj; car.di = nd;
    car.nd = this.choose(car, unlocked);
  }

  // Lights also notice the player coming, so they turn green for them too.
  playerAtLight(p) {
    const a = approachOf(p);
    if (a && a.left > STOP - 2) requestGreen(a.gi, a.gj, a.di);
  }

  // Is there room on the far side of the intersection, or would this car block it?
  exitClear(car) {
    const [ex, ez] = exitPt(car.gi, car.gj, car.nd);
    const d = DIRS[car.nd];
    for (const o of this.cars) {
      if (o === car || o.parked || o.speed > 2.5) continue;
      const rx = o.x - ex, rz = o.z - ez, along = rx * d[0] + rz * d[1];
      if (along > -4 && along < car.half + o.half + 3 && Math.abs(rx * d[1] - rz * d[0]) < 2) return false;
    }
    return true;
  }

  update(dt, player, unlocked) {
    this.time += dt;
    const o = this.tmp;
    stepSignals(dt);
    this.playerAtLight(player);
    for (const car of this.cars) {
      if (car.off) continue;
      if (car.flash > 0) car.flash -= dt;
      if (car.police) setLightbar(car.mesh, car.flash > 0, this.time);
      if (car.parked) continue;
      const L = car.legs[car.li];
      if (!L) continue;
      let target = car.cruise;
      if (L.c && L.turn) target = Math.min(target, 5.5);
      if (car.stun > 0) { car.stun -= dt; target = 0; }
      const ease = (gap) => Math.sqrt(2 * 5 * Math.max(0, gap)); // fastest speed that can still stop in this gap
      if (!L.c) {
        const left = L.len * (1 - car.u) + 9; // to the intersection center
        if (car.nd !== car.di) target = Math.min(target, Math.sqrt(5.5 * 5.5 + 2 * 4 * Math.max(0, left - 9)));
        const gap = left - STOP - car.half;
        if (gap > -0.6) {
          const sig = signalFor(car.gi, car.gj, car.di);
          if (gap < 22) requestGreen(car.gi, car.gj, car.di);
          const go = sig === 'g' || (sig === 'y' && gap < (car.speed * car.speed) / 12);
          if (!go || (gap < 3 && !this.exitClear(car))) target = Math.min(target, ease(gap));
        }
      }
      const fx = Math.sin(car.h), fz = Math.cos(car.h);
      for (const other of this.cars) {
        if (other === car) continue;
        const rx = other.x - car.x, rz = other.z - car.z, ahead = rx * fx + rz * fz;
        if (ahead <= 0 || ahead > 34 || Math.abs(rx * fz - rz * fx) > 1.75) continue;
        const same = fx * Math.sin(other.h) + fz * Math.cos(other.h);
        if (same < -0.3 && !other.parked) continue; // oncoming, in its own lane
        if (Math.abs(same) <= 0.3 && ahead > 14) continue;
        target = Math.min(target, ease(ahead - car.half - other.half - 1.5) + (same > 0.3 ? other.speed * 0.6 : 0));
      }
      let blockedByPlayer = false;
      {
        const rx = player.x - car.x, rz = player.z - car.z, ahead = rx * fx + rz * fz;
        if (ahead > 0 && ahead < 30 && Math.abs(rx * fz - rz * fx) < 2.1) {
          const pv = Math.max(0, player.speed * (Math.sin(player.heading) * fx + Math.cos(player.heading) * fz));
          const lim = ease(ahead - car.half - (player.half || 2.3) - 1.6) + pv * 0.6;
          if (lim < target) { target = lim; blockedByPlayer = ahead < 12 && pv < 1; }
        }
      }
      const was = car.speed;
      car.hold = Math.max(0, (car.hold || 0) - dt);
      car.speed = approach(car.speed, target, (target < car.speed ? 11 : 3.4) * dt);
      // Brake lights come on for real braking and stay on a moment, so they never flicker.
      if ((was - car.speed) / Math.max(dt, 1e-4) > 2.5 || car.speed < 0.3) car.hold = 0.6;
      car.brakeLight = car.hold > 0;
      car.mesh.userData.setBrake(car.brakeLight);
      // A short honk if the player is parked in the way.
      car.wait = car.speed < 0.3 ? car.wait + dt : 0;
      if (blockedByPlayer && car.wait > 3.5) { car.wait = -6; this.onHonk && this.onHonk(); }
      // Safety net: a car stuck out of sight for a long time starts over somewhere else.
      if (car.wait > 45 && Math.hypot(player.x - car.x, player.z - car.z) > 90) { this.spawn(car, unlocked, player.x, player.z); continue; }
      car.u += (car.speed * dt) / Math.max(0.1, L.len);
      while (car.u >= 1) {
        const over = (car.u - 1) * car.legs[car.li].len;
        car.li++;
        if (car.li >= car.legs.length) this.plan(car, unlocked);
        car.u = over / car.legs[car.li].len;
      }
      evalLeg(car.legs[car.li], car.u, o);
      car.x = o.x; car.z = o.z;
      if (o.dx * o.dx + o.dz * o.dz > 1e-6) {
        const nh = Math.atan2(o.dx, o.dz), dh = Math.atan2(Math.sin(nh - car.h), Math.cos(nh - car.h));
        car.turn += ((dt > 0 && car.speed > 0.2 ? Math.max(-0.5, Math.min(0.5, (dh / dt) * 2.7 / Math.max(2, car.speed))) : car.turn) - car.turn) * Math.min(1, dt * 8);
        car.h = nh;
      }
      car.spin += car.speed * dt;
      car.mesh.position.set(car.x, 0, car.z);
      car.mesh.rotation.y = car.h;
      this.wheels.place(car);
    }
    this.wheels.commit();
  }

  // Push the player out of any car it overlaps. fault is how fast the player drove
  // into the other car; hit is the total impact, whoever caused it.
  collidePlayer(player) {
    let fault = 0, hit = 0;
    const pc = circles(player.x, player.z, player.heading, player.half || 2.3, this.c1);
    for (const car of this.cars) {
      const dx0 = player.x - car.x, dz0 = player.z - car.z;
      if (dx0 * dx0 + dz0 * dz0 > 81) continue;
      const cc = circles(car.x, car.z, car.h, car.half || 2.3, this.c2);
      let best = null;
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
        const dx = pc[a * 2] - cc[b * 2], dz = pc[a * 2 + 1] - cc[b * 2 + 1], d = Math.hypot(dx, dz);
        if (d < 1.95 && (!best || d < best.d)) best = { d, dx, dz };
      }
      if (!best) continue;
      const d = Math.max(best.d, 0.01), nx = best.dx / d, nz = best.dz / d, push = 1.95 - d;
      player.x += nx * push; player.z += nz * push;
      const theirs = Math.max(0, (Math.sin(car.h) * nx + Math.cos(car.h) * nz) * car.speed);
      const mine = player.hitNormal(nx, nz);
      fault = Math.max(fault, mine); hit = Math.max(hit, mine + theirs);
      if (mine + theirs > 0.5) { car.speed = 0; car.stun = 1.5; }
    }
    player.sync();
    return { fault, hit };
  }

  get police() { return this.cars.filter((c) => c.police && !c.off); }
}
