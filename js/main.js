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
import { setAnisotropy } from './textures.js';
import { setCarNight } from './carmodel.js';
import { loadSave, writeSave, clearSave, hasSave, defaultSave } from './save.js';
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
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(56, 1, 0.3, 2400);
const post = createPost(renderer, scene, camera, quality);

const game = {
  scene, camera, renderer, sound: Sound, mode: 'title', save: loadSave(), saveTimer: 0, shake: 0,
};
window.addEventListener('error', (e) => console.error('[Side Hustle City]', e.message));

game.city = buildCity(scene, quality);
game.player = new PlayerCar(scene);
game.controls = new Controls();
game.traffic = quality === 'low' ? new Traffic(scene, 18, 4, 6) : new Traffic(scene, 28, 4, 22);
game.peds = new Pedestrians(scene, quality === 'low' ? 60 : 170, quality === 'low' ? 8 : 18);
game.sky = new DayNight(scene, game.city, renderer, quality, quality === 'low' ? null : post);
game.hud = new Hud(game);
game.jobs = new Jobs(game);
game.police = new Police(game);
game.shop = new Shop(game);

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
  game.jobs.beacon.visible = false;
  game.jobs.arrowPivot.visible = false;
  game.hud.hideJob();
  game.jobs.ensureMayor();
  game.traffic.spawnAll(s.unlocked, game.player.x, game.player.z);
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
    setTimeout(() => game.toast('Drive into a glowing marker to take your first job.', ''), 3200);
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

let baseFov = 56;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  post.setSize(w, h);
  camera.aspect = w / h;
  baseFov = w < h ? 74 : 56;
  camera.fov = baseFov;
  camera.updateProjectionMatrix();
  game.hud.resize();
  if (game.mode === 'map') game.hud.drawBig();
}
window.addEventListener('resize', resize);
resize();

// Chase camera.
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmp = new THREE.Vector3();
let camInit = false;
function followCamera(dt) {
  const p = game.player, sp = Math.abs(p.speed);
  // Low and close behind the car, like a street-level chase shot; pulls back and widens with speed.
  const dist = 7.2 + sp * 0.08, height = 2.55 + sp * 0.02;
  tmp.set(p.x - p.fx * dist, p.y + height, p.z - p.fz * dist);
  const f = camInit ? 1 - Math.exp(-dt * 6) : 1;
  camPos.lerp(tmp, f);
  const fov = baseFov + Math.min(10, sp * 0.22);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); }
  tmp.set(p.x + p.fx * 12, p.y + 1.35, p.z + p.fz * 12);
  camLook.lerp(tmp, camInit ? 1 - Math.exp(-dt * 8) : 1);
  camInit = true;
  camera.position.copy(camPos);
  if (game.shake > 0) {
    game.shake = Math.max(0, game.shake - dt * 1.5);
    camera.position.x += (Math.random() - 0.5) * game.shake;
    camera.position.y += (Math.random() - 0.5) * game.shake;
  }
  camera.lookAt(camLook);
}

let titleAngle = 0;
const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, clock.getDelta());
  const g = game, p = g.player;
  if (g.mode === 'title') {
    titleAngle += dt * 0.05;
    camera.position.set(Math.cos(titleAngle) * 190 - 60, 70, Math.sin(titleAngle) * 190 - 60);
    camera.lookAt(-60, 10, -60);
    g.traffic.update(dt, p, g.save.unlocked);
    g.peds.update(dt, p);
    g.sky.update(dt * 0.3, 0, 0, null);
  } else if (g.mode === 'play') {
    const input = g.controls.state;
    const ev = p.update(dt, input, g.save.unlocked);
    if (ev.blocked >= 1 && ev.blocked <= 3) g.hud.hint(`${DISTRICTS[ev.blocked].name} opens at ${DISTRICTS[ev.blocked].stars} ★`, 2);
    g.traffic.update(dt, p, g.save.unlocked);
    const hit = g.traffic.collidePlayer(p);
    const impact = Math.max(ev.crash, hit);
    if (impact > 5) g.onCrash(impact);
    else if (hit > 1.5) g.sound.bump();
    g.peds.update(dt, p);
    g.jobs.update(dt);
    g.police.update(dt);
    g.shop.update();
    g.sky.update(dt, p.x, p.z, p);
    followCamera(dt);
    g.hud.frame(dt);
    Sound.engine(clamp(Math.abs(p.speed) / 44, 0, 1), p.throttle, true);
    g.save.playTime += dt;
    g.saveTimer += dt;
    if (g.saveTimer > SAVE_EVERY) { g.saveTimer = 0; g.persist(); }
  } else {
    Sound.engine(0, 0, false);
    if (g.mode === 'shop' || g.mode === 'win') { g.traffic.update(dt, p, g.save.unlocked); g.peds.update(dt, p); followCamera(dt); }
  }
  g.city.update(dt);
  setCarNight(g.sky.night);
  post.render();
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
