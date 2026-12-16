// Police only care about traffic. If a police car is in the picture while you
// speed, run a red light or crash, you get a ticket and the fine comes straight
// out of your cash. No chases, ever. There are no police in the first district.
import * as THREE from 'three';
import { SPEED_LIMIT, MPH } from './config.js';
import { RH } from './city.js';
import { signalFor, redFor, approachOf } from './signals.js';

const RANGE = 85; // how far away a police car can still see you, in meters
const RED_FINE = 50;

export class Police {
  constructor(game) {
    this.game = game;
    this.cooldown = 0; this.redCooldown = 0;
    this.fast = 0; // how long you have been speeding in view
    this.entry = null; // an intersection entered on red, still being judged
    this.v = new THREE.Vector3();
  }

  // The nearest police car that is on screen, close enough, and not behind a building.
  watcher() {
    const g = this.game, p = g.player;
    let best = null, bd = RANGE;
    for (const c of g.traffic.police) {
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d >= bd) continue;
      this.v.set(c.x, 0.9, c.z).project(g.camera);
      if (this.v.z > 1 || Math.abs(this.v.x) > 1 || Math.abs(this.v.y) > 1.1) continue;
      if (g.clearPath(p.x, p.z, c.x, c.z, 1) < 1) continue;
      bd = d; best = c;
    }
    return best;
  }

  update(dt) {
    this.cooldown -= dt; this.redCooldown -= dt;
    const g = this.game, p = g.player, cop = this.watcher();
    g.hud.setPolice(!!cop);
    // Speeding: a half-second of grace, so a police car coming around a corner is not a trap.
    this.fast = cop && Math.abs(p.speed) > SPEED_LIMIT + 0.9 ? this.fast + dt : 0;
    if (this.fast > 0.5 && this.cooldown <= 0) {
      const over = Math.round((Math.abs(p.speed) - SPEED_LIMIT) * MPH);
      this.cooldown = 8;
      this.ticket(cop, `Speeding, ${over} mph over the limit`, 20 + over * 2);
    }
    this.redLights(dt, cop);
  }

  redLights(dt, cop) {
    const p = this.game.player, a = approachOf(p), nose = a ? a.left - p.half : 0, key = a ? `${a.gi},${a.gj},${a.di}` : '';
    // The nose crosses into the intersection.
    if (a && key === this.lastKey && this.lastNose > RH && nose <= RH && p.speed > 1.5 && signalFor(a.gi, a.gj, a.di) === 'r' && redFor(a.gi, a.gj, a.di) > 0.4) {
      this.entry = { di: a.di, x: p.x, z: p.z, slow: p.speed < 5, t: 0, cop };
    }
    this.lastKey = key; this.lastNose = nose;
    const e = this.entry;
    if (!e) return;
    e.t += dt; e.cop = e.cop || cop;
    // A careful right turn on red is legal, so a slow entry waits to see which way you go.
    const went = ((Math.round(-p.heading / (Math.PI / 2)) + 1) % 4 + 4) % 4, gone = Math.hypot(p.x - e.x, p.z - e.z) > 9;
    if (e.slow && !gone && e.t < 6) return;
    if (e.slow && went === (e.di + 1) % 4) { this.entry = null; return; }
    if (e.cop) { this.entry = null; if (this.redCooldown <= 0) { this.redCooldown = 4; this.ticket(e.cop, 'Ran a red light', RED_FINE); } } else if (e.t > 1.2) this.entry = null;
  }

  onCrash() {
    const cop = this.watcher();
    if (this.cooldown <= 0 && cop) { this.cooldown = 8; this.ticket(cop, 'Careless driving', 25); }
  }

  ticket(car, reason, fine) {
    const g = this.game;
    if (car) car.flash = 3;
    const paid = g.spend(fine);
    g.save.tickets++;
    g.save.ticketCost += paid;
    g.sound.whistle();
    g.hud.ticket(reason, paid, fine);
  }
}
