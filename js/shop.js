// Lucky Lugnut Motors: the car lot where cash buys faster cars.
import * as THREE from 'three';
import { CARS, MPH } from './config.js';
import { PLACES } from './city.js';
import { buildCarMesh } from './carmodel.js';
import { makeIcon, fmtMoney } from './util.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Small studio photos of each car for the lot's cards, taken once.
let photos = null;
function carPhotos() {
  if (photos) return photos;
  photos = {};
  try {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setSize(480, 250); r.toneMapping = THREE.ACESFilmicToneMapping;
    const pm = new THREE.PMREMGenerator(r), env = pm.fromScene(new RoomEnvironment(), 0.03).texture;
    const cam = new THREE.PerspectiveCamera(15, 480 / 250, 0.1, 50); cam.position.set(-5.6, 2.3, 9.2); cam.lookAt(0, 0.62, 0);
    for (const c of CARS) {
      const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(-4, 6, 5);
      scene.environment = env; scene.add(sun, buildCarMesh({ ...c, separateWheels: true, ownLights: true, detail: 1 }));
      r.render(scene, cam); photos[c.id] = r.domElement.toDataURL('image/png');
    }
    pm.dispose(); r.dispose(); r.forceContextLoss();
  } catch { /* the cards fall back to a color swatch */ }
  return photos;
}

export class Shop {
  constructor(game) {
    this.game = game;
    this.armed = true;
    this.el = document.getElementById('shop');
    this.list = document.getElementById('shopCars');
    document.getElementById('shopClose').addEventListener('click', () => this.close());
    // A green "$" marker at the curb in front of the lot.
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.16, 8, 36), new THREE.MeshBasicMaterial({ color: 0x7b5cff }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.12;
    const icon = makeIcon('shop', '#7b5cff'); icon.position.y = 6.5;
    g.add(ring, icon);
    g.position.set(PLACES.carLot.x, 0, PLACES.carLot.z);
    game.scene.add(g);
    this.marker = g;
  }

  update() {
    const p = this.game.player, d = Math.hypot(PLACES.carLot.x - p.x, PLACES.carLot.z - p.z);
    this.marker.rotation.y += 0.02;
    if (d > 9) this.armed = true;
    // It sits by the driving lane now, so only a car that has nearly stopped goes shopping.
    if (this.armed && d < 4.6) { if (Math.abs(p.speed) < 3) this.open(); else if (Math.abs(p.speed) < 12 && !this.game.jobs.active) this.game.hud.hint('Stop here to visit the car lot'); }
  }

  open() {
    this.armed = false;
    this.game.player.speed = 0;
    this.game.setMode('shop');
    this.render();
    this.el.classList.remove('hidden');
  }

  close() {
    this.el.classList.add('hidden');
    this.game.sound.click();
    this.game.setMode('play');
  }

  render() {
    const s = this.game.save, top = Math.max(...CARS.map((c) => c.max));
    const shots = carPhotos();
    this.list.innerHTML = '';
    document.getElementById('shopCash').textContent = fmtMoney(s.money);
    for (const c of CARS) {
      const owned = s.owned.includes(c.id), driving = s.car === c.id;
      const card = document.createElement('div');
      card.className = 'car-card' + (driving ? ' current' : '');
      const hex = '#' + c.color.toString(16).padStart(6, '0');
      card.innerHTML = `
        ${shots[c.id] ? `<img class="car-photo" src="${shots[c.id]}" alt="${c.name}">` : `<div class="swatch" style="background:${hex}"></div>`}
        <div class="car-name">${c.name}</div>
        <div class="car-blurb">${c.blurb}</div>
        <div class="bar"><span>Top speed</span><i style="width:${(c.max / top) * 100}%"></i><b>${Math.round(c.max * MPH)} mph</b></div>
        <div class="bar"><span>Pickup</span><i style="width:${(c.accel / 16) * 100}%"></i></div>
        <div class="bar"><span>Handling</span><i style="width:${(c.grip / 2.35) * 100}%"></i></div>`;
      const btn = document.createElement('button');
      btn.className = 'buy-btn';
      if (driving) { btn.textContent = 'Driving it'; btn.disabled = true; }
      else if (owned) { btn.textContent = 'Drive this one'; btn.onclick = () => this.choose(c); }
      else {
        btn.textContent = `Buy for ${fmtMoney(c.price)}`;
        if (s.money < c.price) { btn.disabled = true; btn.textContent = `${fmtMoney(c.price)} (need ${fmtMoney(c.price - s.money)} more)`; }
        btn.onclick = () => this.buy(c);
      }
      card.appendChild(btn);
      this.list.appendChild(card);
    }
  }

  buy(c) {
    const s = this.game.save;
    if (s.money < c.price || s.owned.includes(c.id)) return;
    s.money -= c.price;
    s.owned.push(c.id);
    this.game.sound.cash();
    this.game.toast(`You bought the ${c.name}!`, 'good');
    this.choose(c);
  }

  choose(c) {
    this.game.save.car = c.id;
    this.game.player.setSpec(c);
    this.game.sound.click();
    this.game.hud.update(true);
    this.game.persist();
    this.render();
  }
}
