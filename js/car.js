// The player's car. Bicycle-model steering with a grip limit, weight transfer,
// a handbrake that lets the back end slide, and solid collisions that let the
// car scrape along a wall instead of sticking to it.
import * as THREE from 'three';
import { buildCarMesh } from './carmodel.js';
import { collideBlocks, collideObstacles, isOpenAt, onRoad, districtAt, EDGE, SIDEWALK_Y } from './city.js';
import { clamp, approach } from './util.js';

const BRAKE = 17; // meters per second squared
const HANDBRAKE = 9;
const STEP = 1 / 120; // physics runs in small fixed slices, so every frame rate drives the same
const CIRCLE = 0.98;

export class PlayerCar {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.x = 0; this.z = 0; this.y = 0;
    this.heading = 0;
    this.speed = 0; // along the nose
    this.lat = 0; // sideways slide, positive to the left
    this.steer = 0; this.yawRate = 0; this.throttle = 0;
    this.roll = 0; this.pitch = 0; this.yf = 0; this.yr = 0;
    this.spot = new THREE.SpotLight(0xfff1dc, 0, 70, 0.36, 1, 1); // aimed down the road, so it does not sweep across the buildings
    this.spot.position.set(0, 0.85, 2.2);
    this.spot.target.position.set(0, -1.6, 22);
    this.group.add(this.spot, this.spot.target);
  }

  setSpec(spec) {
    this.spec = spec;
    if (this.mesh) this.group.remove(this.mesh);
    this.mesh = buildCarMesh({ ...spec, separateWheels: true, ownLights: true, detail: 1, driver: true });
    this.group.add(this.mesh);
    const ud = this.mesh.userData;
    this.half = ud.half; this.wb = ud.wb; this.wr = ud.wr;
    this.tilt = ud.chassis;
    this.wheelSpin = 0;
    this.sync();
  }

  place(x, z, heading) {
    this.x = x; this.z = z; this.heading = heading;
    this.speed = 0; this.lat = 0; this.steer = 0; this.yawRate = 0; this.roll = 0; this.pitch = 0;
    this.yf = this.yr = this.y = onRoad(x, z) ? 0 : SIDEWALK_Y;
    this.sync();
  }

  get fx() { return Math.sin(this.heading); }
  get fz() { return Math.cos(this.heading); }

  // Returns { crash, blocked } for this frame. crash is the hardest impact speed.
  update(dt, input, unlocked) {
    const out = { crash: 0, blocked: -1 };
    const n = Math.max(1, Math.ceil(dt / STEP - 1e-6)), h = dt / n;
    const v0 = this.speed;
    for (let k = 0; k < n; k++) this.step(h, input, unlocked, out);
    // Weight transfer: lean out of turns, squat on the gas, dive on the brakes.
    const along = out.crash ? 0 : (this.speed - v0) / Math.max(dt, 1e-4), side = this.yawRate * this.speed;
    const f = 1 - Math.exp(-dt * 7);
    this.roll += (clamp(side * 0.0042, -0.07, 0.07) - this.roll) * f;
    this.pitch += (clamp(-along * 0.0035, -0.035, 0.055) - this.pitch) * f;
    this.braking = input.brake || (input.back && this.speed > 0.5) || (input.gas && this.speed < -0.5);
    this.reversing = this.speed < -0.3 && input.back;
    this.throttle = approach(this.throttle, input.gas || input.back ? 1 : 0, dt * 4);
    this.sliding = Math.abs(this.lat) > 2.2 || (input.brake && Math.abs(this.speed) > 6);
    this.wheelSpin += input.brake ? 0 : (this.speed * dt) / this.wr;
    const ground = (o) => (onRoad(this.x + this.fx * o, this.z + this.fz * o) ? 0 : SIDEWALK_Y);
    this.yf = approach(this.yf, ground(this.wb / 2), dt * 2.6);
    this.yr = approach(this.yr, ground(-this.wb / 2), dt * 2.6);
    this.y = (this.yf + this.yr) / 2;
    this.sync();
    return out;
  }

  step(h, input, unlocked, out) {
    const s = this.spec, r = clamp(this.speed / s.max, -1, 1), grip = s.grip * 9.2;
    // Engine, brakes and rolling resistance.
    if (input.gas) this.speed += (this.speed < -0.5 ? BRAKE : s.accel * (1 - 0.72 * r * r)) * h;
    if (input.back) this.speed += (this.speed > 0.5 ? -BRAKE : -s.accel * 0.6) * h;
    if (input.brake) this.speed = approach(this.speed, 0, HANDBRAKE * h);
    if (!input.gas && !input.back) this.speed = approach(this.speed, 0, (1.6 + Math.abs(this.speed) * 0.1) * h);
    this.speed = clamp(this.speed, -Math.min(9, s.max * 0.4), s.max);

    // Steering: the wheels turn less as speed builds, and the tires can only hold so much.
    this.steer = approach(this.steer, input.steer, h * (input.steer ? 3.4 : 5.5));
    const sp = Math.abs(this.speed), angle = this.steer * (0.62 / (1 + sp * 0.028));
    const limit = (grip * (input.brake ? 1.5 : 1)) / Math.max(sp, 3);
    const want = clamp((this.speed / this.wb) * Math.tan(angle), -limit, limit);
    this.yawRate += (want - this.yawRate) * Math.min(1, h * 11);
    const d = this.yawRate * h, c = Math.cos(d), sn = Math.sin(d);
    this.heading += d;
    // The car's momentum keeps pointing where it was going; the tires pull it back in line.
    const sv = this.speed * c + this.lat * sn;
    this.lat = this.lat * c - this.speed * sn;
    this.speed = sv;
    this.lat = approach(this.lat, 0, grip * (input.brake ? 0.42 : 1.25) * h);

    // Move, then resolve contacts as world velocity.
    let vx = this.fx * this.speed + this.fz * this.lat, vz = this.fz * this.speed - this.fx * this.lat;
    let nx = this.x + vx * h, nz = this.z + vz * h, touched = false;
    const bounce = (ax, az, rest) => {
      const vn = vx * ax + vz * az;
      if (vn >= 0) return;
      if (-vn > 2.5) out.crash = Math.max(out.crash, -vn);
      const scrub = 1 - Math.min(0.5, -vn * 0.03);
      const tx = vx - ax * vn, tz = vz - az * vn;
      vx = tx * scrub - ax * vn * rest; vz = tz * scrub - az * vn * rest;
      touched = true;
    };
    const o = this.half - CIRCLE;
    for (const off of [o, 0, -o]) {
      const px = nx + this.fx * off, pz = nz + this.fz * off;
      if (!isOpenAt(px, pz, unlocked)) {
        // Work out which way the closed side faces, so the car can slide along it.
        const okX = isOpenAt(this.x, pz, unlocked), okZ = isOpenAt(px, this.z, unlocked);
        out.blocked = Math.abs(px) > EDGE || Math.abs(pz) > EDGE ? 99 : districtAt(px, pz);
        if (okX || !okZ) { nx = this.x; bounce(-Math.sign(px - this.x) || 1, 0, 0.2); }
        if (okZ || !okX) { nz = this.z; bounce(0, -Math.sign(pz - this.z) || 1, 0.2); }
        continue;
      }
      for (const hit of [collideBlocks(px, pz, CIRCLE), collideObstacles(px, pz, CIRCLE)]) {
        if (!hit) continue;
        nx += hit.nx * hit.depth; nz += hit.nz * hit.depth;
        // A hit at the nose or tail turns the car along the wall.
        this.heading += clamp((off * (this.fz * hit.nx - this.fx * hit.nz) * hit.depth) / (off * off + 2), -0.04, 0.04);
        bounce(hit.nx, hit.nz, 0.12);
      }
    }
    this.x = nx; this.z = nz;
    if (touched) {
      this.speed = vx * this.fx + vz * this.fz;
      this.lat = vx * this.fz - vz * this.fx;
      this.speed = approach(this.speed, 0, 3 * h);
    }
  }

  // Take the velocity along a contact normal out of the car (used for car to car hits).
  // Returns how fast the player itself was driving into the other car.
  hitNormal(nx, nz) {
    const vx = this.fx * this.speed + this.fz * this.lat, vz = this.fz * this.speed - this.fx * this.lat;
    const vn = vx * nx + vz * nz;
    if (vn >= 0) return 0;
    const ax = (vx - nx * vn) * 0.9 - nx * vn * 0.1, az = (vz - nz * vn) * 0.9 - nz * vn * 0.1;
    this.speed = ax * this.fx + az * this.fz;
    this.lat = ax * this.fz - az * this.fx;
    return -vn;
  }

  // Headlights and tail lights: brighter at night, tail lights flare when braking.
  setNight(n) {
    this.night = n;
    this.spot.intensity = n * 95;
  }

  sync() {
    const ud = this.mesh && this.mesh.userData;
    if (ud) {
      ud.setLights(this.night || 0, !!this.braking, !!this.reversing);
      for (const w of ud.wheels) {
        w.spin.rotation.x = this.wheelSpin;
        if (w.front) w.group.rotation.y = this.steer * 0.5;
      }
      this.tilt.rotation.set(this.pitch, 0, this.roll);
    }
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.set(Math.asin(clamp((this.yr - this.yf) / (this.wb || 2.7), -0.3, 0.3)), this.heading, 0, 'YXZ');
  }
}
