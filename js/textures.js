// Every surface texture in the game is painted here on a canvas at load time:
// asphalt, concrete, grass, sand, leaves, bark, plates and glows. No image files.
import * as THREE from 'three';
import { mulberry32 } from './util.js';

const cache = {};
let maxAniso = 4;
export function setAnisotropy(n) { maxAniso = n; }

function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function toTex(c, { repeat = true, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}
// Per-pixel noise over a base color, with an optional second scale of blotches.
function noisy(ctx, w, h, base, amp, rng, blotch = 0) {
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  const [r, g, b] = base;
  const cells = 16, grid = [];
  for (let i = 0; i < (cells + 1) * (cells + 1); i++) grid.push(rng() * 2 - 1);
  const smoothAt = (x, y) => {
    const gx = (x / w) * cells, gy = (y / h) * cells, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
    const at = (i, j) => grid[((j % cells) * (cells + 1)) + (i % cells)];
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx, c = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
    return a + (c - a) * fy;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = (rng() * 2 - 1) * amp + (blotch ? smoothAt(x, y) * blotch : 0), i = (y * w + x) * 4;
    d[i] = r + n; d[i + 1] = g + n; d[i + 2] = b + n; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

export function asphalt() {
  if (cache.asphalt) return cache.asphalt;
  const rng = mulberry32(11), S = 512, [c, x] = canvas(S);
  noisy(x, S, S, [104, 98, 95], 16, rng, 9);
  // Aggregate speckles.
  for (let i = 0; i < 2600; i++) { x.fillStyle = rng() < 0.5 ? 'rgba(160,152,146,0.55)' : 'rgba(40,38,38,0.5)'; x.fillRect(rng() * S, rng() * S, 1 + rng() * 2, 1 + rng() * 2); }
  // Repair patches and cracks.
  for (let i = 0; i < 4; i++) { x.fillStyle = `rgba(${55 + rng() * 20},${52 + rng() * 18},${52 + rng() * 15},0.35)`; x.fillRect(rng() * S, rng() * S, 40 + rng() * 120, 30 + rng() * 80); }
  x.strokeStyle = 'rgba(30,28,28,0.55)'; x.lineWidth = 1.3;
  for (let i = 0; i < 9; i++) {
    let px = rng() * S, py = rng() * S; x.beginPath(); x.moveTo(px, py);
    for (let k = 0; k < 14; k++) { px += (rng() - 0.5) * 26; py += (rng() - 0.5) * 26; x.lineTo(px, py); }
    x.stroke();
  }
  return (cache.asphalt = toTex(c));
}

export function concrete() {
  if (cache.concrete) return cache.concrete;
  const rng = mulberry32(12), S = 512, [c, x] = canvas(S);
  noisy(x, S, S, [184, 176, 166], 9, rng, 8);
  x.strokeStyle = 'rgba(120,112,104,0.55)'; x.lineWidth = 2;
  for (let k = 0; k <= S; k += 128) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, S); x.stroke(); x.beginPath(); x.moveTo(0, k); x.lineTo(S, k); x.stroke(); }
  for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(90,84,78,${0.04 + rng() * 0.06})`; x.beginPath(); x.arc(rng() * S, rng() * S, 6 + rng() * 30, 0, 7); x.fill(); }
  return (cache.concrete = toTex(c));
}

export function pavers() {
  if (cache.pavers) return cache.pavers;
  const rng = mulberry32(13), S = 512, [c, x] = canvas(S);
  noisy(x, S, S, [170, 165, 158], 8, rng, 4);
  for (let r = 0; r < 16; r++) for (let k = 0; k < 8; k++) {
    const off = (r % 2) * 32, v = 170 + rng() * 40;
    x.fillStyle = `rgb(${v},${v - 4},${v - 10})`; x.fillRect(k * 64 + off - 64 + 2, r * 32 + 2, 60, 28);
    x.fillRect(k * 64 + off + 2, r * 32 + 2, 60, 28);
  }
  return (cache.pavers = toTex(c));
}

export function grass() {
  if (cache.grass) return cache.grass;
  const rng = mulberry32(14), S = 512, [c, x] = canvas(S);
  noisy(x, S, S, [98, 142, 58], 18, rng, 16);
  for (let i = 0; i < 9000; i++) {
    const gx = rng() * S, gy = rng() * S, l = 3 + rng() * 6, v = rng();
    x.strokeStyle = v < 0.5 ? `rgba(70,${110 + rng() * 40},40,0.6)` : `rgba(${150 + rng() * 40},${170 + rng() * 30},70,0.5)`;
    x.beginPath(); x.moveTo(gx, gy); x.lineTo(gx + (rng() - 0.5) * 3, gy - l); x.stroke();
  }
  return (cache.grass = toTex(c));
}

export function sand() {
  if (cache.sand) return cache.sand;
  const rng = mulberry32(15), S = 512, [c, x] = canvas(S);
  noisy(x, S, S, [232, 210, 162], 14, rng, 10);
  return (cache.sand = toTex(c));
}

export function shingles() {
  if (cache.shingles) return cache.shingles;
  const rng = mulberry32(16), S = 256, [c, x] = canvas(S);
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, S, S);
  for (let r = 0; r < 16; r++) for (let k = 0; k < 9; k++) {
    const v = 200 + rng() * 55;
    x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(k * 32 + (r % 2) * 16 - 16, r * 16, 30, 14);
  }
  return (cache.shingles = toTex(c));
}

export function bark() {
  if (cache.bark) return cache.bark;
  const rng = mulberry32(17), [c, x] = canvas(64, 256);
  noisy(x, 64, 256, [150, 122, 92], 14, rng);
  for (let y = 0; y < 256; y += 14) { x.fillStyle = 'rgba(70,52,36,0.6)'; x.fillRect(0, y, 64, 3); x.fillStyle = 'rgba(210,190,160,0.35)'; x.fillRect(0, y + 3, 64, 2); }
  return (cache.bark = toTex(c));
}

// Palm frond: a central rib with leaflets, transparent background.
export function frond() {
  if (cache.frond) return cache.frond;
  const rng = mulberry32(18), [c, x] = canvas(128, 512);
  x.clearRect(0, 0, 128, 512);
  for (let y = 10; y < 500; y += 5) {
    const t = y / 512, len = Math.sin(t * Math.PI) * 58 + 6;
    for (const s of [-1, 1]) {
      const g = 90 + rng() * 60;
      x.strokeStyle = `rgb(${40 + rng() * 30},${g},${30 + rng() * 20})`; x.lineWidth = 3;
      x.beginPath(); x.moveTo(64, y); x.quadraticCurveTo(64 + s * len * 0.5, y + 6, 64 + s * len, y + 22 + rng() * 8); x.stroke();
    }
  }
  x.strokeStyle = '#7a8a3a'; x.lineWidth = 4; x.beginPath(); x.moveTo(64, 0); x.lineTo(64, 512); x.stroke();
  return (cache.frond = toTex(c, { repeat: false }));
}

// A clump of leaves used on cards that make up tree canopies and bushes.
export function leaves() {
  if (cache.leaves) return cache.leaves;
  const rng = mulberry32(19), S = 256, [c, x] = canvas(S);
  x.clearRect(0, 0, S, S);
  for (let i = 0; i < 220; i++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 105, px = 128 + Math.cos(a) * r, py = 128 + Math.sin(a) * r;
    const v = 0.6 + rng() * 0.4;
    x.fillStyle = `rgb(${Math.round(255 * v)},${Math.round(255 * v)},${Math.round(255 * v)})`;
    x.save(); x.translate(px, py); x.rotate(rng() * Math.PI * 2);
    x.beginPath(); x.ellipse(0, 0, 9 + rng() * 6, 4 + rng() * 3, 0, 0, Math.PI * 2); x.fill(); x.restore();
  }
  return (cache.leaves = toTex(c, { repeat: false }));
}

export function plate() {
  if (cache.plate) return cache.plate;
  const [c, x] = canvas(256, 128);
  x.fillStyle = '#f4f4ef'; x.fillRect(0, 0, 256, 128);
  x.strokeStyle = '#2b3a66'; x.lineWidth = 8; x.strokeRect(4, 4, 248, 120);
  x.fillStyle = '#c23b3b'; x.font = '700 22px system-ui, sans-serif'; x.textAlign = 'center'; x.fillText('SIDE HUSTLE', 128, 34);
  x.fillStyle = '#1b2350'; x.font = '900 60px system-ui, sans-serif'; x.fillText('HSL 726', 128, 100);
  return (cache.plate = toTex(c, { repeat: false }));
}

// Soft round glow (white center to clear edge). Used for lamp light pools and car contact shadows.
export function glow() {
  if (cache.glow) return cache.glow;
  const [c, x] = canvas(128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return (cache.glow = toTex(c, { repeat: false, srgb: false }));
}

export function cloud() {
  if (cache.cloud) return cache.cloud;
  const rng = mulberry32(20), [c, x] = canvas(256, 128);
  for (let i = 0; i < 40; i++) {
    const px = 40 + rng() * 176, py = 50 + rng() * 40, r = 18 + rng() * 30;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
  }
  return (cache.cloud = toTex(c, { repeat: false }));
}

// Normal map for gentle ocean ripples.
export function waterNormal() {
  if (cache.waterN) return cache.waterN;
  const S = 256, [c, x] = canvas(S), img = x.createImageData(S, S), d = img.data;
  const a = (Math.PI * 2) / S; // whole numbers of waves per tile, so the texture repeats without seams
  const h = (px, py) => Math.sin(a * (5 * px + 2 * py)) * 0.6 + Math.sin(a * (2 * px - 6 * py)) * 0.5 + Math.sin(a * (9 * px + 9 * py)) * 0.25;
  for (let y = 0; y < S; y++) for (let k = 0; k < S; k++) {
    const dx = h(k + 1, y) - h(k - 1, y), dy = h(k, y + 1) - h(k, y - 1), i = (y * S + k) * 4;
    d[i] = 128 + dx * 60; d[i + 1] = 128 + dy * 60; d[i + 2] = 255; d[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return (cache.waterN = toTex(c, { srgb: false }));
}
