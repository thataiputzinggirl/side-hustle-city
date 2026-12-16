// Job markers, the active job (pickup, drop-off, timer), pay and stars,
// and the final mayor job that wins the game.
import * as THREE from 'three';
import { JOB_TYPES, DISTRICTS, NAMES } from './config.js';
import { randomCurb, PLACES, districtAt } from './city.js';
import { makeIcon, makeLabel, mulberry32, pick, manhattan } from './util.js';

const TYPE_KEYS = ['pizza', 'taxi', 'package'];

function markerMesh(kind, color, css) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.16, 8, 36), new THREE.MeshBasicMaterial({ color }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.12;
  const col = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 7, 28, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  col.position.y = 3.5;
  const icon = makeIcon(kind, css);
  icon.position.y = 8.2;
  g.add(ring, col, icon);
  g.userData = { ring, col, icon };
  return g;
}

export class Jobs {
  constructor(game) {
    this.game = game;
    this.rng = mulberry32(Date.now() & 0xffff);
    this.markers = [];
    this.active = null;
    this.armed = true; // after a job ends, leave the marker before another can start
    this.spawnTimer = 0;
    this.time = 0;
    this.mayorMarker = null;
    // Target beacon: a tall light column where the player needs to go next.
    this.beacon = new THREE.Group();
    const bmat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const column = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 70, 28, 1, true), bmat);
    column.position.y = 35;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.2, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.12;
    this.beacon.add(column, ring);
    this.beacon.userData = { bmat, ring };
    this.beacon.visible = false;
    game.scene.add(this.beacon);
    // Arrow floating over the player's car, pointing at the target.
    const shape = new THREE.Shape();
    shape.moveTo(0, 1.6); shape.lineTo(1.1, 0); shape.lineTo(0.42, 0); shape.lineTo(0.42, -1.2);
    shape.lineTo(-0.42, -1.2); shape.lineTo(-0.42, 0); shape.lineTo(-1.1, 0); shape.closePath();
    const ag = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: false });
    ag.rotateX(Math.PI / 2); // the tip now points along +z
    this.arrow = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.arrowPivot = new THREE.Group();
    this.arrow.rotation.x = -0.7; // tip tilted up so the chase camera sees its face
    this.arrow.scale.setScalar(0.36);
    this.arrowPivot.add(this.arrow);
    this.arrowPivot.visible = false;
    game.scene.add(this.arrowPivot);
  }

  unlockedList() { return [0, 1, 2, 3].filter((d) => this.game.save.unlocked[d]); }

  spawnMarker() {
    const list = this.unlockedList();
    const newest = list[list.length - 1];
    const p = this.game.player;
    for (let tries = 0; tries < 30; tries++) {
      const pt = randomCurb(this.rng, this.rng() < 0.45 ? [newest] : list);
      if (Math.hypot(pt.x - p.x, pt.z - p.z) < 35) continue;
      if (this.markers.some((m) => Math.hypot(m.x - pt.x, m.z - pt.z) < 50)) continue;
      const type = pick(this.rng, TYPE_KEYS), t = JOB_TYPES[type];
      const mesh = markerMesh(type, t.color, t.css);
      mesh.position.set(pt.x, 0, pt.z);
      this.game.scene.add(mesh);
      this.markers.push({ type, x: pt.x, z: pt.z, d: pt.d, mesh, phase: this.rng() * 6 });
      return;
    }
  }

  clearMarkers() {
    for (const m of this.markers) this.game.scene.remove(m.mesh);
    this.markers = [];
    if (this.mayorMarker) { this.game.scene.remove(this.mayorMarker.mesh); this.mayorMarker = null; }
  }

  ensureMayor() {
    const s = this.game.save;
    const ready = s.unlocked.every(Boolean) && !s.won && !(this.active && this.active.final);
    if (ready && !this.mayorMarker) {
      const t = JOB_TYPES.mayor, pt = PLACES.cityHall;
      const mesh = markerMesh('mayor', t.color, t.css);
      mesh.scale.setScalar(1.3);
      const lab = makeLabel('THE MAYOR NEEDS A RIDE', { bg: '#c9a23c', size: 34, scale: 0.022 });
      lab.position.y = 8.2; mesh.add(lab);
      mesh.position.set(pt.x, 0, pt.z);
      this.game.scene.add(mesh);
      this.mayorMarker = { type: 'mayor', x: pt.x, z: pt.z, mesh, phase: 0 };
    } else if (!ready && this.mayorMarker) {
      this.game.scene.remove(this.mayorMarker.mesh);
      this.mayorMarker = null;
    }
  }

  start(marker) {
    const g = this.game;
    const list = this.unlockedList();
    if (marker.type === 'mayor') {
      const drop = PLACES.stadium;
      const dist = manhattan(marker, drop);
      this.active = { type: 'mayor', final: true, stage: 'drop', who: 'Mayor Bright', pickup: { ...marker }, drop: { ...drop },
        dist, total: Math.round(dist / 12 + 22), crashes: 0 };
      this.active.left = this.active.total;
      g.scene.remove(marker.mesh); this.mayorMarker = null;
      g.toast('Get Mayor Bright to the stadium before kickoff!', 'gold');
    } else {
      let pickup = null, drop = null;
      for (let k = 0; k < 40 && !pickup; k++) { const p = randomCurb(this.rng, list); const d = manhattan(p, marker); if (d > 60 && d < 220) pickup = p; }
      pickup = pickup || randomCurb(this.rng, list);
      for (let k = 0; k < 40 && !drop; k++) { const p = randomCurb(this.rng, list); const d = manhattan(p, pickup); if (d > 140 && d < 420) drop = p; }
      // Nothing in range after 40 tries: take the farthest of a handful, so a trip is never zero blocks long.
      if (!drop) drop = Array.from({ length: 12 }, () => randomCurb(this.rng, list)).sort((u, v) => manhattan(v, pickup) - manhattan(u, pickup))[0];
      const dist = manhattan(marker, pickup) + manhattan(pickup, drop);
      this.active = { type: marker.type, stage: 'pickup', who: pick(this.rng, NAMES), pickup, drop, dist,
        total: Math.round(dist / 10.5 + 18), crashes: 0,
        mult: Math.max(DISTRICTS[pickup.d].pay, DISTRICTS[drop.d].pay) };
      this.active.left = this.active.total;
      this.markers = this.markers.filter((m) => m !== marker);
      g.scene.remove(marker.mesh);
    }
    this.beacon.visible = true;
    this.arrowPivot.visible = true;
    this.showMarkers(false);
    g.sound.start();
    g.hud.showJob(this.active, this.stepText());
  }

  // Other jobs step out of sight while one is under way.
  showMarkers(on) { for (const m of this.markers) m.mesh.visible = on; if (this.mayorMarker) this.mayorMarker.mesh.visible = on; }

  stepText() {
    const a = this.active;
    if (!a) return '';
    if (a.type === 'mayor') return 'Drive Mayor Bright to the stadium';
    if (a.stage === 'pickup') {
      return { pizza: 'Grab the pies at Pie Pilot Pizza', taxi: `Pick up ${a.who}`, package: 'Load up at the Parcel Pals depot' }[a.type];
    }
    return { pizza: `Deliver the pizzas to ${a.who}`, taxi: `Drop ${a.who} off`, package: `Deliver the package to ${a.who}` }[a.type];
  }

  target() { const a = this.active; return a ? (a.stage === 'pickup' ? a.pickup : a.drop) : null; }

  noteCrash() { if (this.active) this.active.crashes++; }

  quit(reason) {
    if (!this.active) return;
    const wasFinal = this.active.final;
    this.active = null; this.armed = false; this.showMarkers(true);
    this.beacon.visible = false;
    this.arrowPivot.visible = false;
    this.game.hud.hideJob();
    this.game.sound.fail();
    this.game.toast(reason, 'bad');
    if (wasFinal) this.ensureMayor();
  }

  complete() {
    const g = this.game, a = this.active;
    this.active = null; this.armed = false; this.showMarkers(true);
    this.beacon.visible = false;
    this.arrowPivot.visible = false;
    g.hud.hideJob();
    if (a.final) { g.win(); return; }
    const fast = a.left / a.total >= 0.35, clean = a.crashes === 0;
    const base = (JOB_TYPES[a.type].base + a.dist * 0.12) * a.mult;
    const pay = Math.round(base * (1 + (fast ? 0.3 : 0) + (clean ? 0.25 : 0)));
    const stars = 1 + (fast ? 1 : 0) + (clean ? 1 : 0);
    g.save.jobs++;
    g.sound.cash();
    g.hud.showResult({ title: `${JOB_TYPES[a.type].label} done!`, pay, stars, fast, clean });
    g.addMoney(pay, true);
    g.addStars(stars);
  }

  update(dt) {
    const g = this.game, p = g.player;
    this.time += dt;
    const all = this.mayorMarker ? [...this.markers, this.mayorMarker] : this.markers;
    for (const m of all) {
      m.phase += dt;
      m.mesh.userData.icon.position.y = 8.2 + Math.sin(m.phase * 2) * 0.35;
      m.mesh.userData.ring.rotation.z += dt;
    }
    if (!this.active) {
      this.spawnTimer -= dt;
      if (this.markers.length < 5 && this.spawnTimer <= 0) { this.spawnMarker(); this.spawnTimer = 1.5; }
      const here = all.find((m) => Math.hypot(m.x - p.x, m.z - p.z) < 5.6);
      if (!here) this.armed = true;
      // Pull over to take a job. Just driving past a marker does not start one.
      else if (this.armed && Math.abs(p.speed) > 7) g.hud.hint('Slow down to take this job');
      else if (this.armed) this.start(here);
      return;
    }
    const a = this.active;
    a.left -= dt;
    const t = this.target();
    this.beacon.position.set(t.x, 0, t.z);
    const col = a.type === 'mayor' ? 0xffd700 : a.stage === 'pickup' ? 0x7dff7a : JOB_TYPES[a.type].color;
    this.beacon.userData.bmat.color.setHex(col);
    this.beacon.userData.ring.material.color.setHex(col);
    this.beacon.userData.ring.scale.setScalar(1 + Math.sin(this.time * 4) * 0.08);
    // Arrow above the car.
    this.arrowPivot.position.set(p.x, p.y + 2.25 + Math.sin(this.time * 3) * 0.05, p.z);
    this.arrowPivot.rotation.y = Math.atan2(t.x - p.x, t.z - p.z);
    this.arrow.material.color.setHex(col);
    const dist = Math.hypot(t.x - p.x, t.z - p.z);
    g.hud.updateJob(a, dist);
    if (a.left <= 0) { this.quit(a.final ? 'Kickoff came and went. The mayor is back at City Hall, try again!' : 'Out of time. The customer found someone else.'); return; }
    if (dist < 6.5) {
      if (Math.abs(p.speed) > 7) { g.hud.hint('Slow down to stop here'); return; }
      if (a.stage === 'pickup') {
        a.stage = 'drop';
        g.sound.pickup();
        g.toast({ pizza: 'Pizzas loaded! Still hot.', taxi: `${a.who} hops in.`, package: 'Package loaded.' }[a.type], 'good');
        g.hud.showJob(a, this.stepText());
      } else {
        this.complete();
      }
    }
  }
}
