// On-screen display: cash, stars, speed, the job panel, toasts, the
// rotating minimap and the full city map.
import { DISTRICTS, JOB_TYPES, MPH, SPEED_LIMIT } from './config.js';
import { N, HALF, RH, blockRect, districtOfCell, roadAt, SPECIAL, PLACES, districtAt, inBand, findRoute } from './city.js';
import { fmtMoney, fmtTime, FONT } from './util.js';

const $ = (id) => document.getElementById(id);
const W = 270; // the map shows world x and z from -270 to 270

const ROUTE = '#ff2fa0';

// Draw the whole city once onto a canvas; the minimap and big map reuse it.
function drawCity(ctx, px, unlocked) {
  const k = px / (2 * W), m = (v) => (v + W) * k, L = HALF + 24;
  ctx.fillStyle = '#5f7f92'; ctx.fillRect(0, 0, px, px);
  ctx.fillStyle = '#a39a86'; ctx.fillRect(m(-L - 4), m(-L - 4), (2 * L + 8) * k, (2 * L + 8) * k);
  const LAND = ['#75806a', '#7c8086', '#8f8873', '#69785d'], LOT = ['#828d76', '#8b9096', '#9d967f', '#748467'];
  for (let d = 0; d < 4; d++) { ctx.fillStyle = LAND[d]; ctx.fillRect(m(d === 1 || d === 3 ? 0 : -L), m(d >= 2 ? -L : 0), L * k, L * k); }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const b = blockRect(i, j);
    let col = LOT[districtOfCell(i, j)];
    if (i === SPECIAL.lot.i && j === SPECIAL.lot.j) col = '#8a78d6';
    if (i === SPECIAL.hall.i && j === SPECIAL.hall.j) col = '#c6ab62';
    if (i === SPECIAL.stadium.i && j === SPECIAL.stadium.j) col = '#6a8fc4';
    ctx.fillStyle = col; ctx.fillRect(m(b.x0 - 4), m(b.z0 - 4), (b.x1 - b.x0 + 8) * k, (b.z1 - b.z0 + 8) * k);
  }
  for (let r = 0; r <= N; r++) {
    const c = roadAt(r), w = r === N / 2 ? RH + 2 : RH;
    ctx.fillStyle = '#e9ebed';
    ctx.fillRect(m(-HALF - RH), m(c - w), (2 * HALF + 2 * RH) * k, 2 * w * k);
    ctx.fillRect(m(c - w), m(-HALF - RH), 2 * w * k, (2 * HALF + 2 * RH) * k);
  }
  for (let d = 1; d < 4; d++) {
    if (unlocked[d]) continue;
    const east = d === 1 || d === 3, north = d >= 2;
    const x0 = east ? 11 : -L, z0 = north ? -L : 11, w = L - 11;
    ctx.fillStyle = 'rgba(18,20,26,0.66)'; ctx.fillRect(m(x0), m(z0), w * k, w * k);
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(px / 26)}px ${FONT}`;
    ctx.fillText(`Locked: ${DISTRICTS[d].stars} ★`, m(x0 + w / 2), m(z0 + w / 2));
  }
}

export class Hud {
  constructor(game) {
    this.game = game;
    this.mini = $('minimap');
    this.big = $('bigmapCanvas');
    this.pre = document.createElement('canvas');
    this.pre.width = this.pre.height = 1024;
    this.toastBox = $('toasts');
    this.lastDistrict = -1;
    this.hintTimer = 0;
    this.lastMoney = -1;
    this.resultTimer = 0;
    $('quitJob').addEventListener('click', () => { game.jobs.quit('Job canceled.'); });
    this.resize();
  }

  rebuildMap() { drawCity(this.pre.getContext('2d'), this.pre.width, this.game.save.unlocked); }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = this.mini.clientWidth || 160;
    this.mini.width = Math.round(size * dpr); this.mini.height = Math.round((this.mini.clientHeight || size) * dpr);
  }

  update(force) {
    const s = this.game.save;
    if (force || s.money !== this.lastMoney) { $('money').textContent = fmtMoney(s.money); this.lastMoney = s.money; }
    $('stars').textContent = s.stars;
    const next = [1, 2, 3].find((d) => !s.unlocked[d]);
    $('nextUnlock').textContent = next ? ` / ${DISTRICTS[next].stars} for ${DISTRICTS[next].name.split(' ').pop()}` : ' / every district open';
  }

  frame(dt) {
    const p = this.game.player;
    const mph = Math.round(Math.abs(p.speed) * MPH);
    $('speed').textContent = mph;
    $('speedo').classList.toggle('over', Math.abs(p.speed) > SPEED_LIMIT + 0.9);
    $('clock').textContent = this.game.sky.clockText;
    if (!inBand(p.x, p.z)) {
      const d = districtAt(p.x, p.z);
      if (d !== this.lastDistrict) {
        if (this.lastDistrict !== -1) this.banner(DISTRICTS[d].name);
        this.lastDistrict = d;
        $('districtName').textContent = DISTRICTS[d].name;
      }
    }
    if (this.hintTimer > 0) { this.hintTimer -= dt; if (this.hintTimer <= 0) this.defaultHint(); }
    if (this.resultTimer > 0) { this.resultTimer -= dt; if (this.resultTimer <= 0) $('resultCard').classList.add('hidden'); }
    this.routeTimer = (this.routeTimer || 0) - dt;
    if (this.routeTimer <= 0) { this.routeTimer = 0.25; const t = this.game.jobs.target(); this.route = t ? findRoute(p, t, this.game.save.unlocked) : null; }
    this.drawMini();
  }

  // Street distance left, in miles and feet like a US map app.
  distText() {
    let d = 0; const r = this.route || []; for (let i = 1; i < r.length; i++) d += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]);
    const ft = d * 3.281; return ft < 528 ? `${Math.max(10, Math.round(ft / 10) * 10)} ft` : `${(ft / 5280).toFixed(2)} mi`;
  }

  defaultHint() {
    const g = this.game;
    let t = 'Pull into a glowing marker to start a job';
    if (g.jobs.active) t = '';
    else if (g.jobs.mayorMarker) t = 'The mayor is waiting at City Hall (gold marker)';
    $('hint').textContent = t;
    $('hint').classList.toggle('hidden', !t);
  }

  hint(text, secs = 1.5) { $('hint').textContent = text; $('hint').classList.remove('hidden'); this.hintTimer = secs; }

  banner(text) {
    const el = $('banner');
    el.textContent = text;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }

  toast(text, kind = '') {
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.textContent = text;
    this.toastBox.appendChild(el);
    while (this.toastBox.children.length > 3) this.toastBox.firstChild.remove();
    setTimeout(() => el.classList.add('out'), 2600);
    setTimeout(() => el.remove(), 3100);
  }

  ticket(reason, paid, fine) {
    this.toast(paid > 0 ? `Ticket: ${reason}. -${fmtMoney(paid)}` : `Warning: ${reason}. You're broke, so this one is a warning.`, 'bad');
    $('statCard').classList.remove('flash'); void $('statCard').offsetWidth; $('statCard').classList.add('flash');
  }

  setPolice(on) { $('policeBadge').classList.toggle('hidden', !on); }

  showJob(a, step) {
    const t = JOB_TYPES[a.type];
    $('jobPanel').classList.remove('hidden');
    $('jobPanel').style.setProperty('--job', t.css);
    $('jobType').textContent = t.label;
    $('jobStep').textContent = step;
    this.defaultHint();
  }

  updateJob(a, dist) {
    $('jobTime').textContent = fmtTime(a.left);
    $('jobDist').textContent = this.distText();
    const f = Math.max(0, a.left / a.total);
    $('timerFill').style.width = (f * 100).toFixed(1) + '%';
    $('timerFill').classList.toggle('low', f < 0.25);
  }

  hideJob() { $('jobPanel').classList.add('hidden'); this.defaultHint(); }

  showResult({ title, pay, stars, fast, clean }) {
    const el = $('resultCard');
    el.innerHTML = `<div class="r-title">${title}</div><div class="r-pay">+${fmtMoney(pay)}</div>
      <div class="r-stars">${'★'.repeat(stars)}<span>${'★'.repeat(3 - stars)}</span></div>
      <div class="r-bonus ${fast ? 'yes' : ''}">${fast ? 'Speedy bonus' : 'No speedy bonus'}</div>
      <div class="r-bonus ${clean ? 'yes' : ''}">${clean ? 'Clean driving bonus' : 'No clean driving bonus'}</div>`;
    el.classList.remove('hidden');
    this.resultTimer = 3.2;
  }

  // Minimap turns with the car so "up" is always the way you are facing.
  drawMini() {
    const c = this.mini, ctx = c.getContext('2d'), w = c.width, h = c.height, cx = w / 2, cy = h * 0.66, u = Math.min(w, h) / 160;
    const p = this.game.player, k = Math.min(w, h) / (150 + Math.abs(p.speed) * 2.2), a = p.heading - Math.PI, ps = this.pre.width / (2 * W), f = k / ps;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#5f7f92'; ctx.fillRect(0, 0, w, h);
    const ca = Math.cos(a), sa = Math.sin(a);
    ctx.translate(cx, cy); ctx.rotate(a);
    ctx.drawImage(this.pre, -(p.x + W) * ps * f, -(p.z + W) * ps * f, this.pre.width * f, this.pre.height * f);
    const g = this.game, t = g.jobs.target();
    if (t && this.route) {
      ctx.lineJoin = ctx.lineCap = 'round';
      for (const [col, lw] of [['rgba(90,10,60,0.55)', 9.5], [ROUTE, 6.5]]) { ctx.strokeStyle = col; ctx.lineWidth = lw * u; ctx.beginPath(); this.route.forEach(([x, z], i) => { const q = i ? [x, z] : [p.x, p.z]; ctx[i ? 'lineTo' : 'moveTo']((q[0] - p.x) * k, (q[1] - p.z) * k); }); ctx.stroke(); }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const dot = (x, z, color, r, keep) => {
      const dx = x - p.x, dz = z - p.z; let mx = cx + (dx * ca - dz * sa) * k, my = cy + (dx * sa + dz * ca) * k; const e = r + 4 * u;
      if (mx < e || my < e || mx > w - e || my > h - e) { if (!keep) return; mx = Math.max(e, Math.min(w - e, mx)); my = Math.max(e, Math.min(h - e, my)); }
      ctx.beginPath(); ctx.arc(mx, my, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
      ctx.lineWidth = 1.6 * u; ctx.strokeStyle = '#111317'; ctx.stroke();
    };
    for (const pc of g.traffic.police) dot(pc.x, pc.z, '#3f7dff', 3 * u, false);
    if (!g.jobs.active) for (const m of g.jobs.markers) dot(m.x, m.z, JOB_TYPES[m.type].css, 5 * u, true);
    dot(PLACES.carLot.x, PLACES.carLot.z, '#8a6cff', 4.5 * u, false);
    if (g.jobs.mayorMarker) dot(g.jobs.mayorMarker.x, g.jobs.mayorMarker.z, '#ffd700', 6 * u, true);
    if (t) dot(t.x, t.z, ROUTE, (6 + Math.sin(performance.now() / 180) * 0.7) * u, true);
    // North marker on the frame, and the player, always pointing up.
    const nx = Math.sin(a), ny = -Math.cos(a), far = Math.min(Math.abs(nx) > 1e-3 ? (nx > 0 ? w - cx : cx) / Math.abs(nx) : 1e9, Math.abs(ny) > 1e-3 ? (ny > 0 ? h - cy : cy) / Math.abs(ny) : 1e9) - 11 * u;
    ctx.beginPath(); ctx.arc(cx + nx * far, cy + ny * far, 8 * u, 0, 7); ctx.fillStyle = '#0d0e11'; ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = `800 ${10 * u}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('N', cx + nx * far, cy + ny * far + 0.5 * u);
    ctx.beginPath(); ctx.arc(cx, cy, 10 * u, 0, 7); ctx.fillStyle = '#0d0e11'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx, cy - 7 * u); ctx.lineTo(cx + 5 * u, cy + 5 * u); ctx.lineTo(cx, cy + 2.4 * u); ctx.lineTo(cx - 5 * u, cy + 5 * u); ctx.closePath(); ctx.fillStyle = '#ffffff'; ctx.fill();
    const el = $('mapDist'), txt = t && this.route ? this.distText() : ''; if (el.textContent !== txt) el.textContent = txt;
  }

  // The full city map, north up.
  drawBig() {
    const c = this.big, rect = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(rect.width * dpr); c.height = Math.round(rect.height * dpr);
    const ctx = c.getContext('2d'), sz = Math.min(c.width, c.height), ox = (c.width - sz) / 2, oy = (c.height - sz) / 2;
    ctx.drawImage(this.pre, ox, oy, sz, sz);
    const k = sz / (2 * W), m = (x, z) => [ox + (x + W) * k, oy + (z + W) * k];
    const g = this.game, u = sz / 600;
    if (g.jobs.target()) { const r = findRoute(g.player, g.jobs.target(), g.save.unlocked); ctx.strokeStyle = ROUTE; ctx.lineWidth = 7 * u; ctx.lineJoin = ctx.lineCap = 'round'; ctx.beginPath(); r.forEach(([x, z], i) => ctx[i ? 'lineTo' : 'moveTo'](...m(x, z))); ctx.stroke(); }
    const dot = (x, z, color, r) => { const [a, b] = m(x, z); ctx.beginPath(); ctx.arc(a, b, r * u, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 2 * u; ctx.strokeStyle = '#fff'; ctx.stroke(); };
    ctx.font = `800 ${Math.round(15 * u)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const labels = [[-125, 125, 0], [125, 125, 1], [-125, -125, 2], [125, -125, 3]];
    for (const [x, z, d] of labels) {
      if (!g.save.unlocked[d]) continue;
      const [a, b] = m(x, z - 58); ctx.fillStyle = 'rgba(20,24,48,0.75)';
      const w = ctx.measureText(DISTRICTS[d].name).width + 16 * u;
      ctx.fillRect(a - w / 2, b - 12 * u, w, 24 * u); ctx.fillStyle = '#fff'; ctx.fillText(DISTRICTS[d].name, a, b);
    }
    for (const pc of g.traffic.police) dot(pc.x, pc.z, '#2b59c3', 4);
    if (!g.jobs.active) for (const mk of g.jobs.markers) dot(mk.x, mk.z, JOB_TYPES[mk.type].css, 9);
    dot(PLACES.carLot.x, PLACES.carLot.z, '#7b5cff', 7);
    if (g.jobs.mayorMarker) dot(g.jobs.mayorMarker.x, g.jobs.mayorMarker.z, '#ffd700', 9);
    const t = g.jobs.target();
    if (t) dot(t.x, t.z, ROUTE, 9);
    const p = g.player, [a, b] = m(p.x, p.z);
    ctx.save(); ctx.translate(a, b); ctx.rotate(Math.PI - p.heading);
    ctx.beginPath(); ctx.moveTo(0, -12 * u); ctx.lineTo(9 * u, 10 * u); ctx.lineTo(0, 5 * u); ctx.lineTo(-9 * u, 10 * u); ctx.closePath();
    ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 3 * u; ctx.strokeStyle = '#1b2350'; ctx.stroke();
    ctx.restore();
  }
}
