// Police only care about traffic: speeding past them, or crashing where they
// can see it, earns a ticket. No chases, ever.
import { SPEED_LIMIT, MPH } from './config.js';

const SEE_SPEEDING = 30; // how close you must pass a police car to get a speeding ticket
const SEE_CRASH = 70;

export class Police {
  constructor(game) {
    this.game = game;
    this.cooldown = 0;
  }

  nearest() {
    const p = this.game.player;
    let best = null, bd = Infinity;
    for (const c of this.game.traffic.police) {
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d < bd) { bd = d; best = c; }
    }
    return { car: best, dist: bd };
  }

  update(dt) {
    this.cooldown -= dt;
    const g = this.game, p = g.player;
    const { car, dist } = this.nearest();
    g.hud.setPolice(dist < 70);
    if (this.cooldown <= 0 && dist < SEE_SPEEDING && Math.abs(p.speed) > SPEED_LIMIT + 0.9) {
      const over = Math.round((Math.abs(p.speed) - SPEED_LIMIT) * MPH);
      this.ticket(car, `Speeding, ${over} mph over the limit`, 20 + over * 2);
    }
  }

  onCrash() {
    const { car, dist } = this.nearest();
    if (this.cooldown <= 0 && dist < SEE_CRASH) this.ticket(car, 'Careless driving', 15);
  }

  ticket(car, reason, fine) {
    const g = this.game;
    this.cooldown = 8;
    if (car) car.flash = 3;
    const paid = g.spend(fine);
    g.save.tickets++;
    g.save.ticketCost += paid;
    g.sound.whistle();
    g.hud.ticket(reason, paid, fine);
  }
}
