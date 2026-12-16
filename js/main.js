// Side Hustle City: wires every system together and runs the game loop.
import * as THREE from 'three';
import { CARS, DISTRICTS, MPH, SAVE_EVERY } from './config.js';
import { buildCity, PLACES } from './city.js';
import { PlayerCar } from './car.js';
import { Controls } from './controls.js';
import { Traffic } from './traffic.js';
import { Pedestrians } from './pedestrians.js';
import { Jobs } from './jobs.js';
import { Police } from './police.js';
import { Shop } from './shop.js';
import { Sound } from './sound.js';
import { Hud } from './hud.js';
import { DayNight } from './daynight.js';
import { createPost } from './post.js';
import { applyLampLight } from './lamplight.js';
import { setAnisotropy, setTextureQuality } from './textures.js';
import { setCarNight } from './carmodel.js';
import { loadSave, writeSave, clearSave, hasSave, defaultSave } from './save.js';
import { uWind } from './nature.js';
import { fmtMoney, clamp } from './util.js';

const $ = (id) => document.getElementById(id);
const mobile = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window || location.search.includes('touch');
if (mobile) document.body.classList.add('touch');

// Graphics quality: high on computers, low on phones, and the player can switch it on the title screen.
const QKEY = 'side-hustle-city-graphics';
const urlQ = (location.search.match(/quality=(high|low)/) || [])[1];
let storedQ = null;
try { storedQ = localStorage.getItem(QKEY); } catch { /* storage blocked */ }
const quality = urlQ || storedQ || (mobile ? 'low' : 'high');

const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: quality === 'low', powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'low' ? 1.5 : 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
setAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
setTextureQuality(quality);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(56, 1, 0.5, 2400);
const post = createPost(renderer, scene, camera, quality);

const game = {
  scene, camera, renderer, sound: Sound, mode: 'title', save: loadSave(), saveTimer: 0, shake: 0,
};
window.addEventListener('error', (e) => console.error('[Side Hustle City]', e.message));

game.city = buildCity(scene, quality);
game.player = new PlayerCar(scene);
game.controls = new Controls();
game.traffic = quality === 'low' ? new Traffic(scene, 22, 6, 6) : new Traffic(scene, 38, 6, 40);
game.peds = new Pedestrians(scene, quality === 'low' ? 60 : 300, quality === 'low' ? 8 : 30, quality);
game.sky = new DayNight(scene, game.city, renderer, quality, quality === 'low' ? null : post);
game.traffic.onHonk = () => game.sound.horn();
game.hud = new Hud(game);
game.jobs = new Jobs(game);
game.police = new Police(game);
game.shop = new Shop(game);
if (quality === 'high') applyLampLight(scene, game.city.lampSpots);

game.toast = (text, kind) => game.hud.toast(text, kind);
game.persist = () => {
  const s = game.save, p = game.player;
  s.pos = { x: p.x, z: p.z, heading: p.heading };
  s.dayT = game.sky.t;
  writeSave(s);
};
game.addMoney = (n, earned) => {
  game.save.money += n;
  if (earned) game.save.earned += n;
  game.hud.update();
  game.persist();
};
game.spend = (n) => {
  const paid = Math.min(n, game.save.money);
  game.save.money -= paid;
  game.hud.update();
  game.persist();
  return paid;
};
game.addStars = (n) => {
  const s = game.save;
  s.stars += n;
  for (const d of [1, 2, 3]) {
    if (!s.unlocked[d] && s.stars >= DISTRICTS[d].stars) {
      s.unlocked[d] = true;
      setTimeout(() => { game.sound.fanfare(); game.hud.banner(`${DISTRICTS[d].name} is open!`); game.toast(`New district unlocked: ${DISTRICTS[d].name}. Better pay out there.`, 'gold'); }, 1400);
    }
  }
  game.city.setUnlocked(s.unlocked);
  const before = game.traffic.police.length;
  if (game.traffic.setPolice(s.unlocked, game.player.x, game.player.z)) setTimeout(() => game.toast(before ? 'More police are on patrol now.' : 'Heads up: police are on patrol now. Speed or run a red light where they can see you and it costs you.', 'bad'), 5200);
  game.hud.rebuildMap();
  game.hud.update();
  if (s.unlocked.every(Boolean) && !s.won && !game.jobs.mayorMarker) {
    game.jobs.ensureMayor();
    setTimeout(() => game.toast('Big news: the mayor needs a ride to the stadium. Find the gold marker at City Hall.', 'gold'), 3600);
  }
  game.hud.defaultHint();
  game.persist();
};
game.onCrash = (impact) => {
  // One bump against a wall can register over several frames; count it once.
  const now = performance.now();
  if (now - (game.lastCrash || 0) < 1000) return;
  game.lastCrash = now;
  game.sound.crash();
  game.shake = Math.min(0.6, impact / 25);
  game.jobs.noteCrash();
  game.police.onCrash();
};
// A light knock: a sound and a nudge, with no ticket and no lost bonus.
game.bump = (v) => { const now = performance.now(); if (now - (game.lastBump || 0) < 350) return; game.lastBump = now; game.sound.bump(); game.shake = Math.max(game.shake, Math.min(0.2, v / 40)); };
game.win = () => {
  const s = game.save;
  s.won = true;
  s.money += 1000; s.earned += 1000;
  game.persist();
  game.sound.fanfare();
  setTimeout(() => game.sound.cash(), 700);
  const mins = Math.round(s.playTime / 60);
  $('winStats').innerHTML = `
    <div><b>${fmtMoney(s.earned)}</b><span>total earnings</span></div>
    <div><b>${s.jobs}</b><span>jobs finished</span></div>
    <div><b>${s.stars} ★</b><span>stars earned</span></div>
    <div><b>${s.tickets}</b><span>tickets (${fmtMoney(s.ticketCost)})</span></div>
    <div><b>${s.owned.length}</b><span>${s.owned.length === 1 ? 'car' : 'cars'} owned</span></div>
    <div><b>${mins} min</b><span>time played</span></div>`;
  game.setMode('win');
  $('win').classList.remove('hidden');
};
game.setMode = (m) => {
  game.mode = m;
  game.controls.enabled = m === 'play';
  const playing = m === 'play' || m === 'shop' || m === 'map' || m === 'win';
  $('hud').classList.toggle('hidden', !playing || m === 'win');
  $('touch').classList.toggle('hidden', !(mobile && m === 'play'));
  if (m !== 'play') game.controls.releaseTouch();
};

function applySave() {
  const s = game.save;
  const spec = CARS.find((c) => c.id === s.car) || CARS[0];
  game.player.setSpec(spec);
  const pos = s.pos || PLACES.start;
  game.player.place(pos.x, pos.z, pos.heading ?? PLACES.start.heading);
  game.sky.t = s.dayT ?? 0.08;
  game.city.setUnlocked(s.unlocked);
  game.hud.rebuildMap();
  game.jobs.clearMarkers();
  game.jobs.active = null;
  game.jobs.armed = true;
  game.jobs.beacon.visible = false;
  game.jobs.arrowPivot.visible = false;
  game.hud.hideJob();
  game.jobs.ensureMayor();
  game.traffic.spawnAll(s.unlocked, game.player.x, game.player.z);
  camInit = false;
  Sound.setMuted(!!s.muted);
  updateMuteBtn();
  game.hud.update(true);
  game.hud.lastDistrict = -1;
}

function startPlaying() {
  Sound.init();
  Sound.setMuted(!!game.save.muted);
  $('title').classList.add('hidden');
  game.setMode('play');
  game.hud.defaultHint();
  game.hud.resize();
  if (!game.save.jobs && !game.save.pos) {
    setTimeout(() => game.toast('Welcome to Side Hustle City! You have a beat-up car and $0.', 'gold'), 400);
    setTimeout(() => game.toast('Pull into a glowing marker to take your first job.', ''), 3200);
  }
}

function updateMuteBtn() { $('muteBtn').textContent = game.save.muted ? 'Sound off' : 'Sound on'; }

// Title screen.
function showTitle() {
  game.setMode('title');
  $('title').classList.remove('hidden');
  const saved = hasSave();
  $('playBtn').textContent = saved ? 'Continue' : 'Play';
  $('newBtn').classList.toggle('hidden', !saved);
  if (saved) {
    const s = game.save;
    $('saveInfo').textContent = `Saved game: ${fmtMoney(s.money)} cash, ${s.stars} ★, ${s.jobs} ${s.jobs === 1 ? 'job' : 'jobs'} done`;
  } else $('saveInfo').textContent = '';
}
$('playBtn').addEventListener('click', startPlaying);
$('gfxBtn').textContent = `Graphics: ${quality === 'high' ? 'High' : 'Low'}`;
$('gfxBtn').addEventListener('click', () => {
  try { localStorage.setItem(QKEY, quality === 'high' ? 'low' : 'high'); } catch { /* storage blocked */ }
  location.href = location.pathname + location.search.replace(/[?&]quality=(high|low)/, '');
});
$('newBtn').addEventListener('click', () => {
  if (!confirm('Start over? Your saved progress will be erased.')) return;
  clearSave(); game.save = defaultSave(); applySave(); startPlaying();
});
$('keepBtn').addEventListener('click', () => { $('win').classList.add('hidden'); game.setMode('play'); game.hud.defaultHint(); });
$('againBtn').addEventListener('click', () => { $('win').classList.add('hidden'); clearSave(); game.save = defaultSave(); applySave(); startPlaying(); });

// Map and sound buttons.
function toggleMap() {
  if (game.mode === 'play') { game.setMode('map'); $('bigmap').classList.remove('hidden'); game.hud.drawBig(); }
  else if (game.mode === 'map') { $('bigmap').classList.add('hidden'); game.setMode('play'); }
}
$('mapBtn').addEventListener('click', toggleMap);
$('mapClose').addEventListener('click', toggleMap);
game.controls.on('KeyM', toggleMap);
game.controls.on('Escape', () => {
  if (game.mode === 'map') toggleMap();
  else if (game.mode === 'shop') game.shop.close();
});
$('muteBtn').addEventListener('click', () => { game.save.muted = !game.save.muted; Sound.setMuted(game.save.muted); updateMuteBtn(); game.persist(); });
game.controls.bindTouch($('touch'));

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { Sound.suspend(); if (game.mode !== 'title') game.persist(); } else Sound.resume();
});
window.addEventListener('pagehide', () => { if (game.mode !== 'title') game.persist(); });

let baseFov = 56, camInit = false;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  post.setSize(w, h);
  camera.aspect = w / h;
  baseFov = w < h ? 74 : 52;
  camera.fov = baseFov;
  camera.updateProjectionMatrix();
  game.hud.resize();
  if (game.mode === 'map') game.hud.drawBig();
}
window.addEventListener('resize', resize);
resize();

// Chase camera.
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmp = new THREE.Vector3();
let camYaw = 0, camPull = 1;
// How far back from the car can the camera sit before it would be inside a building?
function clearPath(x0, z0, x1, z1, y) {
  let best = 1;
  for (const b of game.city.buildings) {
    if (b.h + 0.4 < y) continue;
    const hx = b.w / 2 + 0.6, hz = b.d / 2 + 0.6, dx = x1 - x0, dz = z1 - z0;
    let t0 = 0, t1 = 1, ok = true;
    for (const [o, d, c, h] of [[x0, dx, b.x, hx], [z0, dz, b.z, hz]]) {
      if (Math.abs(d) < 1e-6) { if (Math.abs(o - c) > h) ok = false; continue; }
      const a = (c - h - o) / d, e = (c + h - o) / d; t0 = Math.max(t0, Math.min(a, e)); t1 = Math.min(t1, Math.max(a, e));
    }
    if (ok && t0 < t1) best = Math.min(best, t0);
  }
  return best;
}
game.clearPath = clearPath;
function followCamera(dt) {
  const p = game.player, sp = Math.abs(p.speed);
  // Low and close behind the car, like a street-level chase shot; pulls back and widens with speed.
  const dist = 6.1 + sp * 0.055, height = 2.25 + sp * 0.012;
  // Swing around behind the car a beat after it turns, leaning toward where a slide is heading.
  const want = p.heading + clamp(p.lat / Math.max(6, sp), -0.5, 0.5) * 0.6;
  camYaw = camInit ? camYaw + Math.atan2(Math.sin(want - camYaw), Math.cos(want - camYaw)) * (1 - Math.exp(-dt * 5.5)) : want;
  const fx = Math.sin(camYaw), fz = Math.cos(camYaw), free = clearPath(p.x, p.z, p.x - fx * dist, p.z - fz * dist, p.y + height);
  camPull = camInit ? Math.min(free, camPull + (free - camPull) * Math.min(1, dt * 4)) : free;
  const d = Math.max(2.6, dist * camPull);
  tmp.set(p.x - fx * d, p.y + height + (1 - camPull) * 0.8, p.z - fz * d);
  camPos.set(tmp.x, camInit ? camPos.y + (tmp.y - camPos.y) * Math.min(1, dt * 8) : tmp.y, tmp.z);
  const fov = baseFov + Math.min(13, sp * 0.3);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * (camInit ? Math.min(1, dt * 3) : 1); camera.updateProjectionMatrix(); }
  camLook.set(p.x + fx * 12, p.y + 1.15, p.z + fz * 12);
  camInit = true;
  camera.position.copy(camPos);
  if (game.shake > 0) {
    game.shake = Math.max(0, game.shake - dt * 1.5);
    camera.position.x += (Math.random() - 0.5) * game.shake;
    camera.position.y += (Math.random() - 0.5) * game.shake;
  }
  camera.lookAt(camLook);
}

// Where the car is on screen, so motion blur can leave it sharp.
const carBox = new THREE.Vector4(), corner = new THREE.Vector3();
function carOnScreen() {
  const p = game.player; let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  camera.updateMatrixWorld();
  for (const a of [-1.1, 1.1]) for (const b of [-p.half, p.half]) for (const y of [0, 1.5]) {
    corner.set(p.x + p.fx * b + p.fz * a, p.y + y, p.z + p.fz * b - p.fx * a).project(camera);
    x0 = Math.min(x0, corner.x); x1 = Math.max(x1, corner.x); y0 = Math.min(y0, corner.y); y1 = Math.max(y1, corner.y);
  }
  return carBox.set((x0 + x1) / 4 + 0.5, (y0 + y1) / 4 + 0.5, (x1 - x0) / 4, (y1 - y0) / 4);
}

// If the computer cannot keep up, draw slightly fewer pixels; if it can, go back up.
const maxRatio = renderer.getPixelRatio(); let ratio = maxRatio, slow = 0, fast = 0, frames = 0;
function tuneResolution(raw) {
  if (++frames < 90 || raw > 0.25 || game.fixedRatio) return; // let it warm up, and ignore tab switches
  slow = raw > 1 / 42 ? slow + raw : Math.max(0, slow - raw * 0.5); fast = raw < 1 / 56 ? fast + raw : 0;
  const next = slow > 1.2 ? Math.max(0.7, ratio - 0.2) : fast > 12 ? Math.min(maxRatio, ratio + 0.1) : ratio;
  if (next !== ratio) { ratio = next; renderer.setPixelRatio(ratio); resize(); }
  if (slow > 1.2) { slow = 0; fast = -20; } if (fast > 12) fast = 0;
}

let titleAngle = 0;
const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  const raw = clock.getDelta(), dt = Math.min(0.05, raw);
  tuneResolution(raw);
  let car = null, blur = 0;
  const g = game, p = g.player;
  if (g.mode === 'title') {
    titleAngle += dt * 0.05;
    // Glide slowly along the palm boulevard, looking toward the sunset end.
    const tx = -10 + Math.sin(titleAngle * 1.4) * 80;
    camera.position.set(tx, 7.4, 6.6);
    camera.lookAt(tx - 60, 8.5, -3);
    g.traffic.update(dt, p, g.save.unlocked);
    g.peds.update(dt, p, camera.position);
    g.sky.update(dt * 0.3, camera.position.x * 0.4, camera.position.z * 0.4, null);
  } else if (g.mode === 'play') {
    const input = g.controls.state;
    const ev = p.update(dt, input, g.save.unlocked);
    if (ev.blocked >= 1 && ev.blocked <= 3) g.hud.hint(`${DISTRICTS[ev.blocked].name} opens at ${DISTRICTS[ev.blocked].stars} ★`, 2);
    g.traffic.update(dt, p, g.save.unlocked);
    const hit = g.traffic.collidePlayer(p);
    // Only crashes the player caused count against them.
    const impact = Math.max(ev.crash, hit.fault);
    if (impact > 6.5) g.onCrash(impact);
    else if (Math.max(impact, hit.hit) > 1.5) g.bump(Math.max(impact, hit.hit));
    g.peds.update(dt, p);
    g.jobs.update(dt);
    g.police.update(dt);
    g.shop.update();
    g.sky.update(dt, p.x, p.z, p);
    followCamera(dt); g.city.setPace(clamp((Math.abs(p.speed) - 3) / 9, 0, 1));
    car = carOnScreen(); blur = clamp((Math.abs(p.speed) - 6) / 22, 0, 1) * 1.1;
    g.hud.frame(dt);
    Sound.engine(clamp(Math.abs(p.speed) / 44, 0, 1), p.throttle, true);
    Sound.skid(p.sliding && Math.abs(p.speed) > 4 ? Math.min(1, Math.abs(p.lat) / 6 + 0.25) : 0);
    g.save.playTime += dt;
    g.saveTimer += dt;
    if (g.saveTimer > SAVE_EVERY) { g.saveTimer = 0; g.persist(); }
  } else {
    Sound.engine(0, 0, false); Sound.skid(0);
    if (g.mode === 'shop' || g.mode === 'win') { g.traffic.update(dt, p, g.save.unlocked); g.peds.update(dt, p); followCamera(dt); }
  }
  uWind.value += dt;
  g.city.update(dt);
  setCarNight(g.sky.night);
  post.render(Math.max(raw, 0.004), car, blur);
}

applySave();
showTitle();
$('loading').classList.add('hidden');
window.__shcReady = true;
loop();

// Test hooks, only when the page is opened with ?dev in the address.
if (location.search.includes('dev')) {
  window.__shc = {
    game,
    teleport(x, z, heading = 0) { game.player.place(x, z, heading); },
    goTarget() { const t = game.jobs.target(); if (t) game.player.place(t.x, t.z, game.player.heading); },
    goMarker(type) {
      const m = type === 'mayor' ? game.jobs.mayorMarker : game.jobs.markers.find((k) => !type || k.type === type);
      if (m) game.player.place(m.x, m.z, game.player.heading);
      return !!m;
    },
    stars(n) { game.addStars(n); },
    money(n) { game.addMoney(n, false); },
    time(t) { game.sky.t = t; },
    mph: () => Math.round(Math.abs(game.player.speed) * MPH),
  };
}
