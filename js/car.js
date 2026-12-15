// The player's car: arcade driving physics, collisions with blocks and
// locked districts, and a headlight that switches on at night.
import * as THREE from 'three';
import { buildCarMesh } from './carmodel.js';
import { collideBlocks, isOpenAt, onRoad, districtAt, SIDEWALK_Y } from './city.js';
import { clamp, approach } from './util.js';

const RADIUS = 1.9;
const BRAKE = 24;

export class PlayerCar {
  constructor(scene) {
    this.group = new THREE.Group();
    this.tilt = new THREE.Group();
    this.group.add(this.tilt);
    scene.add(this.group);
    this.x = 0; this.z = 0; this.y = 0;
    this.heading = 0; this.speed = 0; this.steer = 0; this.yawRate = 0; this.throttle = 0;
    this.spot = new THREE.SpotLight(0xfff1dc, 0, 80, 0.6, 0.6, 1);
    this.spot.position.set(0, 0.9, 2.3);
    this.spot.target.position.set(0, 0, 18);
    this.group.add(this.spot, this.spot.target);
  }

  setSpec(spec) {
    this.spec = spec;
    if (this.mesh) { this.tilt.remove(this.mesh); }
    this.mesh = buildCarMesh({ ...spec, separateWheels: true, ownLights: true });
    this.tilt.add(this.mesh);
    this.wheelSpin = 0;
  }

  place(x, z, heading) {
    this.x = x; this.z = z; this.heading = heading; this.speed = 0; this.steer = 0;
    this.sync();
  }

  get fx() { return Math.sin(this.heading); }
  get fz() { return Math.cos(this.heading); }

  // Returns { crash, blocked } for this frame.
  update(dt, input, unlocked) {
    const s = this.spec;
    const out = { crash: 0, blocked: -1 };
    let acc = 0;
    if (input.gas) acc = this.speed < -0.5 ? BRAKE : s.accel * (1 - Math.max(0, this.speed) / s.max * 0.55);
    if (input.back) acc = this.speed > 0.5 ? -BRAKE : -s.accel * 0.6;
    this.speed += acc * dt;
    if (input.brake) this.speed = approach(this.speed, 0, BRAKE * 1.25 * dt);
    if (!input.gas && !input.back) this.speed = approach(this.speed, 0, (2.2 + Math.abs(this.speed) * 0.12) * dt);
    this.speed = clamp(this.speed, -s.max * 0.4, s.max);
    this.throttle = approach(this.throttle, input.gas || input.back ? 1 : 0, dt * 4);

    this.steer = approach(this.steer, input.steer, dt * (input.steer ? 3.5 : 6));
    const sp = Math.abs(this.speed);
    const grip = s.grip * Math.min(1, sp / 5) * (1 - Math.min(0.4, (sp / s.max) * 0.4));
    this.yawRate = this.steer * grip * (this.speed >= 0 ? 1 : -1);
    this.heading += this.yawRate * dt;

    let nx = this.x + this.fx * this.speed * dt;
    let nz = this.z + this.fz * this.speed * dt;

    if (!isOpenAt(nx, nz, unlocked)) {
      out.blocked = Math.abs(nx) > 240 || Math.abs(nz) > 240 ? 99 : districtAt(nx, nz);
      if (Math.abs(this.speed) > 6) out.crash = Math.abs(this.speed) * 0.6;
      this.speed = -this.speed * 0.25;
      nx = this.x; nz = this.z;
    }
    const hit = collideBlocks(nx, nz, RADIUS);
    if (hit) {
      nx += hit.nx * hit.depth; nz += hit.nz * hit.depth;
      const into = -(this.fx * hit.nx + this.fz * hit.nz) * this.speed;
      if (into > 0) {
        if (into > 5) out.crash = Math.max(out.crash, into);
        this.speed *= into > 5 ? 0.3 : 1 - 0.6 * Math.min(1, into / 5);
      }
    }
    this.x = nx; this.z = nz;
    this.wheelSpin += (this.speed * dt) / 0.36;
    this.braking = input.brake || (input.back && this.speed > 0.5) || (input.gas && this.speed < -0.5);
    this.y = approach(this.y, onRoad(this.x, this.z) ? 0 : SIDEWALK_Y, dt * 3);
    this.sync();
    return out;
  }

  // Headlights and tail lights: brighter at night, tail lights flare when braking.
  setNight(n) {
    this.night = n;
    this.spot.intensity = n * 90;
  }

  sync() {
    const ud = this.mesh && this.mesh.userData;
    if (ud) {
      const braking = this.braking ? 1 : 0;
      ud.lightsMat.color.setScalar(1 + (this.night || 0) * 2.5 + braking * 2.5);
      for (const w of ud.wheels) {
        w.spin.rotation.x = this.wheelSpin;
        if (w.front) w.group.rotation.y = this.steer * 0.45;
      }
    }
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.heading;
    this.tilt.rotation.z = clamp(-this.yawRate * this.speed * 0.006, -0.08, 0.08);
    this.tilt.rotation.x = clamp(-this.throttle * 0.02 + (this.speed < 0 ? 0.01 : 0), -0.05, 0.05);
  }
}
