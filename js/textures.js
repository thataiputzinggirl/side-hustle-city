// Every surface texture in the game is painted here on a canvas at load time:
// asphalt, concrete, grass, leaves, lamps, signs, plates and glows. No image files.
import * as THREE from 'three';
import { mulberry32 } from './util.js';

const cache = {};
let maxAniso = 4, low = false;
export function setAnisotropy(n) { maxAniso = n; }
export function setTextureQuality(q) { low = q === 'low'; }
const memo = (k, fn) => cache[k] || (cache[k] = fn());

function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; }
function toTex(c, { repeat = true, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  return t;
}

// Tileable smooth noise made of several scales, as an S by S array of 0 to 1.
function fbm(S, cells, rng, gain = 0.5) {
  const out = new Float32Array(S * S); let amp = 1, sum = 0;
  for (const n of cells) {
    const g = new Float32Array(n * n).map(() => rng());
    for (let y = 0; y < S; y++) {
      const gy = (y / S) * n, y0 = gy | 0, fy = gy - y0, sy = fy * fy * (3 - 2 * fy), r0 = (y0 % n) * n, r1 = ((y0 + 1) % n) * n;
      for (let x = 0; x < S; x++) {
        const gx = (x / S) * n, x0 = gx | 0, fx = gx - x0, sx = fx * fx * (3 - 2 * fx), c0 = x0 % n, c1 = (x0 + 1) % n;
        const a = g[r0 + c0] + (g[r0 + c1] - g[r0 + c0]) * sx, b = g[r1 + c0] + (g[r1 + c1] - g[r1 + c0]) * sx;
        out[y * S + x] += (a + (b - a) * sy) * amp;
      }
    }
    sum += amp; amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}
// Turn a height field into a normal map.
function normalFrom(h, S, strength) {
  const [c, x] = canvas(S), img = x.createImageData(S, S), d = img.data;
  for (let y = 0; y < S; y++) for (let k = 0; k < S; k++) {
    const l = h[y * S + ((k + S - 1) % S)], r = h[y * S + ((k + 1) % S)], u = h[((y + S - 1) % S) * S + k], b = h[((y + 1) % S) * S + k];
    const nx = (l - r) * strength, ny = (b - u) * strength, n = 1 / Math.sqrt(nx * nx + ny * ny + 1), i = (y * S + k) * 4;
    d[i] = 127.5 + nx * n * 127.5; d[i + 1] = 127.5 + ny * n * 127.5; d[i + 2] = 127.5 + n * 127.5; d[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return toTex(c, { srgb: false });
}
function grayOf(x, S) { const d = x.getImageData(0, 0, S, S).data, h = new Float32Array(S * S); for (let i = 0; i < h.length; i++) h[i] = d[i * 4] / 255; return h; }
function fillField(x, S, fn) { const img = x.createImageData(S, S), d = img.data; for (let i = 0; i < S * S; i++) { const [r, g, b] = fn(i); d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 255; } x.putImageData(img, 0, 0); }
// Draw a shape at every wrapped position, so it tiles.
function wrapDraw(x, S, px, py, pad, fn) { for (const ox of px < pad ? [0, S] : px > S - pad ? [0, -S] : [0]) for (const oy of py < pad ? [0, S] : py > S - pad ? [0, -S] : [0]) { x.save(); x.translate(px + ox, py + oy); fn(); x.restore(); } }

// Road surface: thousands of small stones set in tar.
export const asphalt = () => memo('asphalt', () => {
  const rng = mulberry32(11), S = low ? 512 : 1024, [c, x] = canvas(S), [hc, hx] = canvas(S), f = fbm(S, [8, 32, 128], rng);
  fillField(x, S, (i) => { const n = (f[i] - 0.5) * 34 + (rng() - 0.5) * 22; return [101 + n, 97 + n, 92 + n]; });
  hx.fillStyle = '#555'; hx.fillRect(0, 0, S, S);
  const n = low ? 9000 : 34000;
  for (let i = 0; i < n; i++) {
    const px = rng() * S, py = rng() * S, r = 0.8 + rng() * rng() * 3.2, a = rng() * 3.14, t = rng(), v = t < 0.16 ? 138 + rng() * 34 : t < 0.46 ? 52 + rng() * 26 : 104 + rng() * 42, warm = rng() * 12;
    x.fillStyle = `rgba(${v + warm},${v + warm * 0.4},${v - warm * 0.5},${0.35 + rng() * 0.5})`; x.beginPath(); x.ellipse(px, py, r, r * (0.55 + rng() * 0.4), a, 0, 7); x.fill();
    const hv = 120 + rng() * 135; hx.fillStyle = `rgb(${hv},${hv},${hv})`; hx.beginPath(); hx.ellipse(px, py, r, r * 0.75, a, 0, 7); hx.fill();
  }
  return { map: toTex(c), normal: normalFrom(grayOf(hx, S), S, 1.5) };
});

// Wear laid over the road at a much larger scale: cracks, tar seams, patches and stains.
// White leaves the road alone; darker multiplies it down.
export const roadWear = () => memo('wear', () => {
  const rng = mulberry32(31), S = low ? 512 : 2048, k = S / 2048, [c, x] = canvas(S), f = fbm(S, [3, 7, 19, 61], rng, 0.6);
  fillField(x, S, (i) => { const v = 196 + (f[i] - 0.5) * 150; return [v + 3, v, v - 4]; });
  for (let i = 0; i < 12; i++) { // rectangular utility patches
    const w = (120 + rng() * 420) * k, h = (90 + rng() * 260) * k, v = rng() < 0.65 ? 84 + rng() * 40 : 214 + rng() * 30;
    wrapDraw(x, S, rng() * S, rng() * S, 400 * k, () => { x.globalAlpha = 0.55; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(0, 0, w, h); x.globalAlpha = 0.6; x.strokeStyle = '#2a2827'; x.lineWidth = 5 * k; x.strokeRect(0, 0, w, h); });
  }
  const crack = (len, wide, alpha, color, wander) => {
    let px = rng() * S, py = rng() * S, a = rng() * 6.28; const pts = [[0, 0]]; let qx = 0, qy = 0;
    for (let s = 0; s < len; s++) { a += (rng() - 0.5) * wander; qx += Math.cos(a) * 13 * k; qy += Math.sin(a) * 13 * k; pts.push([qx + (rng() - 0.5) * 7 * k, qy + (rng() - 0.5) * 7 * k]); }
    const draw = () => { x.strokeStyle = color; x.globalAlpha = alpha; x.lineJoin = 'round'; for (let s = 1; s < pts.length; s++) { x.lineWidth = wide * k * (0.5 + rng()); x.beginPath(); x.moveTo(...pts[s - 1]); x.lineTo(...pts[s]); x.stroke(); } };
    for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) { x.save(); x.translate(px + ox, py + oy); draw(); x.restore(); }
  };
  for (let i = 0; i < 26; i++) crack(30 + rng() * 60, 2.4, 0.75, '#24211f', 0.75);
  for (let i = 0; i < 60; i++) crack(8 + rng() * 16, 1.6, 0.6, '#2c2927', 1.3);
  for (let i = 0; i < 7; i++) crack(50 + rng() * 50, 10, 0.8, '#1c1a1a', 0.35); // sealed with tar
  for (let i = 0; i < 70; i++) { const r = (8 + rng() * 55) * k, v = 40 + rng() * 60; wrapDraw(x, S, rng() * S, rng() * S, 70 * k, () => { const g = x.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, `rgba(${v},${v},${v},${0.18 + rng() * 0.3})`); g.addColorStop(1, 'rgba(60,60,60,0)'); x.fillStyle = g; x.fillRect(-r, -r, 2 * r, 2 * r); }); }
  return toTex(c, { srgb: false });
});

// Sidewalk: scored concrete slabs, each its own tone, with stains and gum.
export const concrete = () => memo('concrete', () => {
  const rng = mulberry32(12), S = low ? 512 : 1024, n = 4, q = S / n, f = fbm(S, [5, 17, 60, 200], rng, 0.62), tone = Array.from({ length: n * n }, () => (rng() - 0.5) * 26);
  const [c, x] = canvas(S), h = new Float32Array(S * S);
  fillField(x, S, (i) => {
    const px = i % S, py = (i / S) | 0, dx = Math.min(px % q, q - (px % q)), dy = Math.min(py % q, q - (py % q)), e = Math.min(dx, dy) / (S / 1024), g = rng();
    const joint = e < 3 ? 0.5 : e < 12 ? 0.94 : 1, v = (186 + tone[((py / q) | 0) * n + ((px / q) | 0)] + (f[i] - 0.5) * 74 + (g - 0.5) * 20) * joint;
    h[i] = (e < 3 ? 0.1 : e < 8 ? 0.62 : 0.7) + (f[i] - 0.5) * 0.14 + (g - 0.5) * 0.12;
    return [v, v * 0.965, v * 0.91];
  });
  for (let i = 0; i < 90; i++) { const r = 2 + rng() * 4; x.fillStyle = `rgba(48,44,42,${0.25 + rng() * 0.4})`; x.beginPath(); x.ellipse(rng() * S, rng() * S, r, r * 0.8, rng() * 3, 0, 7); x.fill(); }
  for (let i = 0; i < 16; i++) { const r = 20 + rng() * 80, px = rng() * S, py = rng() * S, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, `rgba(70,62,54,${0.1 + rng() * 0.14})`); g.addColorStop(1, 'rgba(70,62,54,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, 2 * r, 2 * r); }
  x.strokeStyle = 'rgba(60,54,50,0.55)'; for (let i = 0; i < 5; i++) { let px = rng() * S, py = rng() * S; x.lineWidth = 1 + rng(); x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 16; k++) { px += (rng() - 0.4) * 26; py += (rng() - 0.5) * 26; x.lineTo(px, py); } x.stroke(); }
  return { map: toTex(c), normal: normalFrom(h, S, 3.2) };
});

// Plaza paving around downtown towers.
export const pavers = () => memo('pavers', () => {
  const rng = mulberry32(13), S = low ? 512 : 1024, f = fbm(S, [6, 40, 160], rng), [c, x] = canvas(S), h = new Float32Array(S * S), rows = 8, cols = 4, tone = Array.from({ length: 99 }, () => rng());
  fillField(x, S, (i) => {
    const px = i % S, py = (i / S) | 0, r = ((py / S) * rows) | 0, sx = (px + (r % 2) * (S / cols / 2)) % S, k = ((sx / S) * cols) | 0, cw = S / cols, ch = S / rows;
    const e = Math.min(sx % cw, cw - (sx % cw), py % ch, ch - (py % ch)) * (1024 / S), t = tone[r * cols + k], v = (158 + t * 42 + (f[i] - 0.5) * 50 + (rng() - 0.5) * 14) * (e < 2.5 ? 0.5 : 1);
    h[i] = (e < 3 ? 0.2 : 0.7) + (f[i] - 0.5) * 0.1;
    return [v + (t > 0.7 ? 8 : 0), v - 2, v - 10];
  });
  return { map: toTex(c), normal: normalFrom(h, S, 2.6) };
});

export const grass = () => memo('grass', () => {
  const rng = mulberry32(14), S = low ? 512 : 1024, [c, x] = canvas(S), f = fbm(S, [5, 13, 50], rng);
  fillField(x, S, (i) => { const n = (f[i] - 0.5) * 60; return [66 + n * 0.9, 84 + n, 34 + n * 0.4]; });
  for (let i = 0; i < (low ? 14000 : 60000); i++) {
    const gx = rng() * S, gy = rng() * S, l = 4 + rng() * 9, v = rng(), dry = f[((gy | 0) * S + (gx | 0))] > 0.56;
    x.strokeStyle = dry && v < 0.4 ? `rgba(${128 + rng() * 50},${124 + rng() * 40},66,0.5)` : `rgba(${52 + rng() * 46},${80 + rng() * 60},${22 + rng() * 22},0.6)`;
    x.lineWidth = 0.8 + rng() * 0.9; x.beginPath(); x.moveTo(gx, gy); x.lineTo(gx + (rng() - 0.5) * 8, gy - l); x.stroke();
  }
  return toTex(c);
});

export const sand = () => memo('sand', () => {
  const rng = mulberry32(15), S = 512, [c, x] = canvas(S), f = fbm(S, [6, 20, 90], rng);
  fillField(x, S, (i) => { const n = (f[i] - 0.5) * 46 + (rng() - 0.5) * 26; return [214 + n, 192 + n, 150 + n]; });
  return toTex(c);
});

export const shingles = () => memo('shingles', () => {
  const rng = mulberry32(16), S = 512, [c, x] = canvas(S);
  x.fillStyle = '#777'; x.fillRect(0, 0, S, S);
  for (let r = 0; r < 24; r++) for (let k = -1; k < 13; k++) { const v = 150 + rng() * 95; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(k * 42 + (r % 3) * 14, r * 21.4, 40, 18.5); x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(k * 42 + (r % 3) * 14, r * 21.4 + 17, 40, 3); }
  for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${rng() < 0.5 ? '0,0,0' : '255,255,255'},0.14)`; x.fillRect(rng() * S, rng() * S, 2, 2); }
  return toTex(c);
});

// Grime and weathering for walls: red is soft blotches, green is fine grain, blue is drips.
export const grunge = () => memo('grunge', () => {
  const rng = mulberry32(41), S = low ? 256 : 512, a = fbm(S, [4, 9, 23, 60], rng, 0.6), b = fbm(S, [64, 128], rng), col = fbm(S, [40, 90], rng), [c, x] = canvas(S);
  const streak = new Float32Array(S); for (let k = 0; k < S; k++) streak[k] = rng() < 0.12 ? rng() : 0;
  fillField(x, S, (i) => { const px = i % S, py = (i / S) | 0, d = (streak[px] * 0.6 + streak[(px + 1) % S] * 0.3 + streak[(px + S - 1) % S] * 0.3) * Math.min(1, col[i] * 1.3); return [a[i] * 255, b[i] * 200 + rng() * 55, Math.max(0, 255 - d * 190 - (py / S) * 0)]; });
  return toTex(c, { srgb: false });
});

// Smooth gray royal-palm trunk with old frond rings, and rough tree bark.
export const palmBark = () => memo('palmBark', () => {
  const rng = mulberry32(17), [c, x] = canvas(256, 512), g = x.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, '#a59a8a'); g.addColorStop(0.5, '#b9ae9d'); g.addColorStop(1, '#a59a8a'); x.fillStyle = g; x.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 5000; i++) { const v = 90 + rng() * 110; x.fillStyle = `rgba(${v},${v * 0.94},${v * 0.84},0.2)`; x.fillRect(rng() * 256, rng() * 512, 1 + rng() * 3, 4 + rng() * 22); }
  for (let y = 0; y < 512; y += 26 + rng() * 10) { x.strokeStyle = 'rgba(72,62,50,0.6)'; x.lineWidth = 2 + rng() * 2; x.beginPath(); x.moveTo(0, y); for (let k = 0; k <= 256; k += 16) x.lineTo(k, y + Math.sin(k * 0.049) * 2 + rng() * 2); x.stroke(); x.strokeStyle = 'rgba(214,204,186,0.45)'; x.lineWidth = 2; x.stroke(); }
  return toTex(c);
});
export const bark = () => memo('bark', () => {
  const rng = mulberry32(18), [c, x] = canvas(256, 512); x.fillStyle = '#6f6152'; x.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 1500; i++) { const v = rng(); x.strokeStyle = v < 0.6 ? `rgba(44,36,28,${0.3 + rng() * 0.4})` : `rgba(150,134,112,${0.25 + rng() * 0.35})`; x.lineWidth = 1 + rng() * 4; const px = rng() * 256, py = rng() * 512; x.beginPath(); x.moveTo(px, py); x.bezierCurveTo(px + (rng() - 0.5) * 18, py + 15, px + (rng() - 0.5) * 18, py + 30, px + (rng() - 0.5) * 10, py + 40 + rng() * 30); x.stroke(); }
  return toTex(c);
});

// Palm frond: a rib with two rows of long, pointed leaflets on a clear background.
export const frond = () => memo('frond', () => {
  const rng = mulberry32(19), W = 256, H = 1024, [c, x] = canvas(W, H);
  for (let pass = 0; pass < 2; pass++) for (let y = 24; y < H - 60; y += 8.5) {
    const t = y / H, len = Math.pow(Math.sin(Math.min(1, t * 1.02 + 0.06) * Math.PI), 0.55) * 116 + 8;
    for (const s of [-1, 1]) {
      const v = rng(), L = len * (0.82 + rng() * 0.22), sag = 26 + rng() * 30, b = pass ? 1 : 0.62;
      x.fillStyle = v < 0.06 ? `rgb(${150 * b},${130 * b},${70 * b})` : `rgb(${(62 + rng() * 52) * b},${(92 + rng() * 52) * b},${(36 + rng() * 24) * b})`;
      x.beginPath(); x.moveTo(W / 2, y - 3.4); x.quadraticCurveTo(W / 2 + s * L * 0.5, y + sag * 0.25 - 4, W / 2 + s * L, y + sag); x.quadraticCurveTo(W / 2 + s * L * 0.5, y + sag * 0.3 + 5, W / 2, y + 3.4); x.fill();
      x.strokeStyle = `rgba(190,205,130,${0.2 * b})`; x.lineWidth = 1; x.beginPath(); x.moveTo(W / 2, y); x.quadraticCurveTo(W / 2 + s * L * 0.5, y + sag * 0.27, W / 2 + s * L * 0.95, y + sag * 0.97); x.stroke();
    }
  }
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#a3a463'); g.addColorStop(1, '#69803c'); x.strokeStyle = g; x.lineWidth = 7; x.beginPath(); x.moveTo(W / 2, 0); x.lineTo(W / 2, H - 70); x.stroke();
  return toTex(c, { repeat: false });
});

// A leafy twig, used on the many small cards that make up tree canopies and hedges.
export const leaves = () => memo('leaves', () => {
  const rng = mulberry32(20), S = 512, [c, x] = canvas(S);
  const leaf = (px, py, a, l, b) => { x.save(); x.translate(px, py); x.rotate(a); const v = b * (0.62 + rng() * 0.38), w = l * (0.3 + rng() * 0.12); x.fillStyle = `rgb(${235 * v},${245 * v},${215 * v})`; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(w, l * 0.4, 0, l); x.quadraticCurveTo(-w, l * 0.4, 0, 0); x.fill(); x.strokeStyle = `rgba(255,255,220,${0.3 * b})`; x.lineWidth = 1; x.beginPath(); x.moveTo(0, 2); x.lineTo(0, l * 0.9); x.stroke(); x.restore(); };
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 18; i++) {
    const a = (i / 18) * 6.283 + rng(), r = 70 + rng() * 120; let px = 256, py = 256;
    x.strokeStyle = 'rgba(90,76,52,1)'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(px, py); const ex = 256 + Math.cos(a) * r, ey = 256 + Math.sin(a) * r; x.lineTo(ex, ey); x.stroke();
    for (let k = 0; k < 9; k++) { const t = 0.2 + k / 10; leaf(256 + Math.cos(a) * r * t, 256 + Math.sin(a) * r * t, a - 1.57 + (k % 2 ? 0.9 : -0.9) + (rng() - 0.5) * 0.7, 34 + rng() * 22, [0.55, 0.78, 1][pass]); }
    leaf(ex, ey, a - 1.57, 40, [0.55, 0.78, 1][pass]);
  }
  return toTex(c, { repeat: false });
});

export const plate = () => memo('plate', () => {
  const [c, x] = canvas(512, 256), g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#ffd9a8'); g.addColorStop(0.3, '#fbf7ee'); g.addColorStop(1, '#f4f3ee');
  x.fillStyle = g; x.fillRect(0, 0, 512, 256); x.strokeStyle = '#8f9398'; x.lineWidth = 8; x.strokeRect(4, 4, 504, 248);
  x.textAlign = 'center'; x.fillStyle = '#c1443c'; x.font = '800 38px system-ui, sans-serif'; x.fillText('SIDE HUSTLE', 256, 52);
  x.fillStyle = '#1d2a4d'; x.font = '800 128px "Arial Narrow", system-ui, sans-serif'; x.fillText('HSL 726', 256, 186, 450); x.fillStyle = '#50607a'; x.font = '700 24px system-ui, sans-serif'; x.fillText('CITY OF OPPORTUNITY', 256, 232);
  return toTex(c, { repeat: false });
});

// Lamp designs, five cells wide: 0 modern, 1 classic rectangular, 2 slim LED, 3 round, 4 plain.
// Each returns what the lamp looks like switched off, and which parts glow.
export const headlamps = () => memo('heads', () => {
  const W = 1280, H = 160, [c, x] = canvas(W, H), [gc, g] = canvas(W, H); g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const lens = (cx, cy, r) => { let q = x.createRadialGradient(cx, cy, 0, cx, cy, r); q.addColorStop(0, '#f7fbff'); q.addColorStop(0.45, '#8d99a6'); q.addColorStop(0.75, '#2b3138'); q.addColorStop(0.86, '#e2e7ec'); q.addColorStop(1, '#23272c'); x.fillStyle = q; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); q = g.createRadialGradient(cx, cy, 0, cx, cy, r); q.addColorStop(0, '#fff'); q.addColorStop(0.5, '#b9c4d6'); q.addColorStop(1, '#000'); g.fillStyle = q; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); };
  x.fillStyle = '#15181c'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 4; i++) { const q = x.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#3b4148'); q.addColorStop(1, '#0f1215'); x.fillStyle = q; x.fillRect(i * 256 + 4, 4, 248, H - 8); }
  lens(86, 84, 46); lens(178, 84, 40); x.fillStyle = g.fillStyle = '#f4f8ff'; x.fillRect(16, 132, 224, 12); g.fillRect(16, 132, 224, 12);
  { const q = x.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#f3f6f8'); q.addColorStop(0.5, '#aab4bb'); q.addColorStop(1, '#e8ecef'); x.fillStyle = q; x.fillRect(262, 12, 176, H - 24); x.strokeStyle = 'rgba(70,80,90,0.5)'; x.lineWidth = 2; for (let k = 0; k < 12; k++) { x.beginPath(); x.moveTo(270 + k * 14, 12); x.lineTo(270 + k * 14, H - 12); x.stroke(); } x.fillStyle = '#d9822b'; x.fillRect(444, 12, 62, H - 24); const r = g.createRadialGradient(350, 80, 0, 350, 80, 95); r.addColorStop(0, '#fff'); r.addColorStop(1, '#333'); g.fillStyle = r; g.fillRect(262, 12, 176, H - 24); g.fillStyle = '#3a1c05'; g.fillRect(444, 12, 62, H - 24); }
  for (let k = 0; k < 4; k++) lens(548 + k * 56, 62, 24); x.fillStyle = g.fillStyle = '#eef4ff'; x.fillRect(520, 112, 240, 16); g.fillRect(520, 112, 240, 16);
  x.fillStyle = '#0c0d0f'; x.fillRect(768, 0, 256, H); lens(896, 80, 74); g.strokeStyle = '#fff'; g.lineWidth = 8; g.beginPath(); g.arc(896, 80, 68, 0, 7); g.stroke(); x.strokeStyle = '#e8edf2'; x.lineWidth = 6; x.beginPath(); x.arc(896, 80, 74, 0, 7); x.stroke();
  x.fillStyle = '#e07a1c'; x.fillRect(1024, 0, 256, H); g.fillStyle = '#3d1d05'; g.fillRect(1024, 0, 256, H);
  return { map: toTex(c, { repeat: false }), glow: toTex(gc, { repeat: false }) };
});
export const taillamps = () => memo('tails', () => {
  const W = 1280, H = 160, [c, x] = canvas(W, H), [gc, g] = canvas(W, H); g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  x.fillStyle = '#2a0506'; x.fillRect(0, 0, W, H);
  const both = (a, b, w, h, col, glowCol) => { x.fillStyle = col; x.fillRect(a, b, w, h); g.fillStyle = glowCol; g.fillRect(a, b, w, h); };
  const R = '#b0100f', G = '#ff1a0a';
  both(6, 8, 244, 144, '#6a0a0c', '#1c0000'); both(14, 18, 228, 26, R, G); both(200, 18, 40, 124, R, G); both(14, 104, 178, 36, '#c9c4bd', '#000'); for (let k = 0; k < 14; k++) { x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(14 + k * 16, 18, 2, 26); }
  both(260, 6, 248, 148, '#140304', '#000'); both(266, 14, 64, 132, '#d8d5cf', '#000'); both(336, 14, 168, 80, R, G); both(336, 100, 168, 46, '#a5130f', '#5a0500'); for (let k = 0; k < 14; k++) { x.fillStyle = 'rgba(40,0,0,0.5)'; x.fillRect(266, 14 + k * 10, 238, 2); } x.fillStyle = '#111'; x.fillRect(330, 10, 6, 140);
  x.fillStyle = '#090203'; x.fillRect(512, 0, 256, H); // a grid of small LED cells
  for (let r = 0; r < 5; r++) for (let k = 0; k < 13; k++) { const px = 520 + k * 19 + (r % 2) * 8, py = 10 + r * 29; if (px > 752) continue; const on = r < 1 + k * 0.5; x.fillStyle = on ? '#d31a12' : '#3a0608'; x.beginPath(); x.roundRect(px, py, 15, 20, 5); x.fill(); if (on) { g.fillStyle = k % 3 ? '#ff2010' : '#ff5a2a'; g.beginPath(); g.roundRect(px, py, 15, 20, 5); g.fill(); } }
  both(776, 6, 240, 148, '#1a0304', '#000'); both(784, 12, 224, 62, R, G); both(784, 80, 224, 32, '#c7660f', '#1c0a00'); both(784, 118, 224, 30, '#d8d5cf', '#000');
  both(1024, 0, 256, H, '#c01512', '#ff1c0c');
  return { map: toTex(c, { repeat: false }), glow: toTex(gc, { repeat: false }) };
});
// Police livery. Top: the white doors with big black letters. Bottom: white letters for the tail.
export const policeLivery = () => memo('police', () => {
  const [c, x] = canvas(1024, 512); x.fillStyle = '#f5f6f8'; x.fillRect(0, 0, 1024, 340); x.fillStyle = '#0b0c0f'; x.fillRect(0, 340, 1024, 172);
  x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#0a0d16';
  x.save(); x.translate(512, 232); x.scale(1, 1.18); x.font = '900 228px "Arial Black", "Helvetica Neue", system-ui, sans-serif'; x.fillText('POLICE', 0, 0, 980); x.restore();
  x.fillStyle = '#1d4fb4'; x.fillRect(0, 262, 1024, 22); x.fillStyle = '#c99a2c'; x.fillRect(0, 290, 1024, 7);
  x.fillStyle = '#0a0d16'; x.font = '700 30px "Helvetica Neue", system-ui, sans-serif'; x.fillText('CITY OF SIDE HUSTLE', 512, 330);
  x.fillStyle = '#f5f6f8'; x.font = '900 120px "Arial Black", "Helvetica Neue", system-ui, sans-serif'; x.fillText('POLICE', 512, 470, 900);
  return toTex(c, { repeat: false });
});
// Back window: a hint of seats and daylight behind dark glass.
export const rearGlass = () => memo('rearGlass', () => {
  const [c, x] = canvas(512, 256), g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#15191d'); g.addColorStop(0.45, '#3a434a'); g.addColorStop(1, '#101316'); x.fillStyle = g; x.fillRect(0, 0, 512, 256);
  x.fillStyle = '#0a0c0e'; for (const px of [120, 392]) { x.beginPath(); x.roundRect(px - 34, 92, 68, 50, 16); x.fill(); x.beginPath(); x.roundRect(px - 78, 136, 156, 120, 26); x.fill(); } x.fillStyle = '#090a0c'; x.fillRect(0, 214, 512, 42);
  x.strokeStyle = 'rgba(120,96,70,0.28)'; x.lineWidth = 1.5; for (let k = 0; k < 11; k++) { x.beginPath(); x.moveTo(24, 36 + k * 18); x.lineTo(488, 36 + k * 18); x.stroke(); }
  return toTex(c, { repeat: false });
});
export const truckSide = () => memo('truckSide', () => {
  const [c, x] = canvas(1024, 426); x.clearRect(0, 0, 1024, 426); x.fillStyle = '#1f6fc4'; x.beginPath(); x.moveTo(60, 300); x.lineTo(300, 60); x.lineTo(380, 60); x.lineTo(140, 300); x.fill(); x.fillStyle = '#f2a21c'; x.beginPath(); x.moveTo(160, 300); x.lineTo(400, 60); x.lineTo(430, 60); x.lineTo(190, 300); x.fill();
  x.fillStyle = '#15315c'; x.font = 'italic 900 150px system-ui, sans-serif'; x.fillText('Parcel Pals', 250, 250, 740); x.font = '700 44px system-ui, sans-serif'; x.fillText('Across town before lunch', 330, 325); return toTex(c, { repeat: false });
});

// Storefront signs: 4 columns by 8 rows, all made-up businesses.
export const SIGN_COUNT = 32;
export const signs = () => memo('signs', () => {
  const N = ['Pie Pilot Pizza', 'Parcel Pals', 'Cafe Marisol', 'Brightline Bank', 'Tidewater Books', 'Suds & Socks', 'Palm & Pine', 'Corner Market', 'Golden Hour Deli', 'Nori House', 'City Pharmacy', 'Blue Door Dental', 'Lola Flowers', 'Iron Oak Gym', 'Sunbay Surf', 'Optic Alley', 'The Daily Grind', 'Vela Hotel', 'Mango Social', 'Pixel Repair', 'Harbor Law', 'Casa Verde', 'Bagel Beacon', 'Moonlight Vinyl', 'Juniper Salon', 'Taco Comet', 'Fern & Co', 'Atlas Travel', 'Petal & Stem', 'Noon Kitchen', 'Lucky Shoes', 'Studio Nine'];
  const BG = ['#16181b', '#f1ede4', '#1c3a34', '#17294d', '#f1ede4', '#234a7a', '#16181b', '#8e1f1c', '#f1ede4', '#16181b', '#0f5a3c', '#f4f6f7', '#16181b', '#f1ede4', '#0e6f7e', '#16181b'], FG = ['#f6d9a2', '#23262b', '#f3ead2', '#f2f4f8', '#7a2b20', '#ffffff', '#d8e6cf', '#fff6e0', '#a8671b', '#f4f4f4', '#ffffff', '#1d5fa8', '#f1b8c6', '#20242a', '#fdf6e3', '#e8e8e8'];
  const FN = ['900 72px system-ui, sans-serif', '600 70px Georgia, serif', 'italic 700 74px Georgia, serif', '300 70px "Helvetica Neue", system-ui, sans-serif', '800 64px "Arial Narrow", system-ui, sans-serif'];
  const [c, x] = canvas(2048, 1024);
  N.forEach((n, i) => { const px = (i % 4) * 512, py = Math.floor(i / 4) * 128; x.fillStyle = BG[(i * 5) % 16]; x.fillRect(px, py, 512, 128); x.fillStyle = FG[(i * 5) % 16]; x.font = FN[i % 5]; x.textAlign = 'center'; x.textBaseline = 'middle'; const s = i % 5 === 4 || i % 5 === 0 ? n.toUpperCase() : n; x.fillText(s, px + 256, py + 68, 450); });
  return toTex(c, { repeat: false });
});
// Rooftop and roadside billboards: 2 by 2, also made up.
export const billboards = () => memo('billboards', () => {
  const [c, x] = canvas(2048, 1024), panel = (i, a, b, fn) => { x.save(); x.beginPath(); x.rect((i % 2) * 1024, (i >> 1) * 512, 1024, 512); x.clip(); x.translate((i % 2) * 1024, (i >> 1) * 512); const g = x.createLinearGradient(0, 0, 1024, 512); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, 1024, 512); x.textBaseline = 'middle'; fn(); x.restore(); }, T = (s, px, py, f, col, w) => { x.font = f; x.fillStyle = col; x.fillText(s, px, py, w); };
  panel(0, '#d9361f', '#f28c28', () => { x.fillStyle = '#f7cf6a'; x.beginPath(); x.arc(850, 290, 230, 0, 7); x.fill(); x.fillStyle = '#c23318'; for (const [a, b] of [[760, 220], [880, 180], [820, 330], [930, 310], [740, 380]]) { x.beginPath(); x.arc(a, b, 32, 0, 7); x.fill(); } T('PIE PILOT', 60, 170, '900 130px system-ui, sans-serif', '#fff', 560); T('Landing hot in 20.', 64, 300, '700 62px system-ui, sans-serif', '#ffe9c9', 540); });
  panel(1, '#33206f', '#e45a92', () => { x.fillStyle = '#ffd08a'; x.beginPath(); x.arc(780, 300, 130, 0, 7); x.fill(); x.fillStyle = '#1b1440'; x.fillRect(0, 380, 1024, 140); for (let k = 0; k < 18; k++) x.fillRect(k * 58, 380 - ((k * 37) % 90), 44, 120); T('VELA HOTEL', 60, 130, '300 118px "Helvetica Neue", system-ui, sans-serif', '#fff', 760); T('Stay for the sunset', 66, 230, 'italic 600 58px Georgia, serif', '#ffe3f0', 600); });
  panel(2, '#f4f1ea', '#dfe8ee', () => { x.fillStyle = '#7b5cff'; x.fillRect(0, 420, 1024, 92); T('LUCKY LUGNUT', 60, 130, '900 124px system-ui, sans-serif', '#1a1d24', 900); T('Your next ride is on the lot', 64, 260, '600 64px system-ui, sans-serif', '#4a4f5a', 900); T('Maple Flats, 5th and Main', 64, 468, '700 50px system-ui, sans-serif', '#fff', 900); });
  panel(3, '#073b4c', '#118ab2', () => { T('GAME DAY', 60, 170, '900 170px system-ui, sans-serif', '#ffd166', 900); T('City Stadium. Be there for kickoff.', 66, 330, '600 60px system-ui, sans-serif', '#fff', 900); });
  return toTex(c, { repeat: false });
});

// Soft round glow (white center to clear edge): lamp pools, headlight beams, contact shadows.
export const glow = () => memo('glow', () => {
  const [c, x] = canvas(128), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.72)'); g.addColorStop(0.62, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return toTex(c, { repeat: false, srgb: false });
});

// Tileable noise for the sky's clouds.
export const skyNoise = () => memo('skyNoise', () => {
  const rng = mulberry32(21), S = 512, a = fbm(S, [4, 8, 16, 32, 64, 128], rng, 0.55), b = fbm(S, [7, 15, 31, 63], rng, 0.5), [c, x] = canvas(S);
  fillField(x, S, (i) => [a[i] * 255, b[i] * 255, 0]);
  return toTex(c, { srgb: false });
});

// Normal map for ocean ripples.
export const waterNormal = () => memo('waterN', () => { const rng = mulberry32(22), S = 512; return normalFrom(fbm(S, [6, 12, 25, 50, 100], rng, 0.6), S, 9); });
