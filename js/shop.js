// Lucky Lugnut Motors: the car lot where cash buys faster cars.
import * as THREE from 'three';
import { CARS, MPH } from './config.js';
import { PLACES } from './city.js';
import { makeIcon, fmtMoney } from './util.js';

export class Shop {
  constructor(game) {
    this.game = game;
    this.armed = true;
    this.el = document.getElementById('shop');
    this.list = document.getElementById('shopCars');
    document.getElementById('shopClose').addEventListener('click', () => this.close());
    // A green "$" marker on the sidewalk in front of the lot.
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.22, 8, 32), new THREE.MeshBasicMaterial({ color: 0x7b5cff }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.4;
    const icon = makeIcon('shop', '#7b5cff'); icon.position.y = 6.5;
    g.add(ring, icon);
    g.position.set(PLACES.carLot.x, 0.2, PLACES.carLot.z);
    game.scene.add(g);
    this.marker = g;
  }

  update() {
    const p = this.game.player, d = Math.hypot(PLACES.carLot.x - p.x, PLACES.carLot.z - p.z);
    this.marker.rotation.y += 0.02;
    if (d > 9) this.armed = true;
    if (this.armed && d < 4.6 && Math.abs(p.speed) < 9) this.open();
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
    this.list.innerHTML = '';
    document.getElementById('shopCash').textContent = fmtMoney(s.money);
    for (const c of CARS) {
      const owned = s.owned.includes(c.id), driving = s.car === c.id;
      const card = document.createElement('div');
      card.className = 'car-card' + (driving ? ' current' : '');
      const hex = '#' + c.color.toString(16).padStart(6, '0');
      card.innerHTML = `
        <div class="swatch" style="background:${hex}"></div>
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
