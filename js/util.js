// Small shared helpers: math, seeded random, painted geometry and text sprites.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
export const approach = (v, target, step) => (v < target ? Math.min(v + step, target) : Math.max(v - step, target));

export function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = (rng, arr) => arr[Math.floor(rng() * arr.length) % arr.length];

// Give every vertex of a geometry one color, so many parts can share a single material.
export function paint(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}
export function merge(parts) {
  // Mixed indexed and non-indexed pieces (extrusions are non-indexed) must all match before merging.
  if (parts.some((p) => !p.index) && parts.some((p) => p.index)) parts = parts.map((p) => (p.index ? p.toNonIndexed() : p));
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return g;
}
export function box(w, h, d, x, y, z, hex) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return paint(g, hex);
}
export function cyl(rt, rb, h, seg, x, y, z, hex) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.translate(x, y, z);
  return paint(g, hex);
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

// A floating text label drawn on a canvas, so no font or image files are needed.
export function makeLabel(text, opts = {}) {
  const { bg = 'rgba(24,28,48,0.88)', fg = '#ffffff', size = 44, pad = 16, scale = 0.045, accent = null } = opts;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const font = `800 ${size}px ${FONT}`;
  ctx.font = font;
  const lines = String(text).split('\n');
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + pad * 2;
  const h = lines.length * size * 1.18 + pad * 2;
  c.width = Math.ceil(w); c.height = Math.ceil(h);
  ctx.font = font;
  roundRectPath(ctx, 2, 2, c.width - 4, c.height - 4, Math.min(22, c.height / 3));
  ctx.fillStyle = bg; ctx.fill();
  if (accent) { ctx.lineWidth = 5; ctx.strokeStyle = accent; ctx.stroke(); }
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, c.width / 2, pad + size * 0.6 + i * size * 1.18));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const s = new THREE.Sprite(mat);
  s.scale.set(c.width * scale, c.height * scale, 1);
  return s;
}

// Round badge with a simple drawn icon, used above job markers.
export function makeIcon(kind, color) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const x = c.getContext('2d');
  x.beginPath(); x.arc(64, 64, 58, 0, Math.PI * 2);
  x.fillStyle = color; x.fill();
  x.lineWidth = 8; x.strokeStyle = '#ffffff'; x.stroke();
  x.lineJoin = 'round'; x.lineCap = 'round';
  if (kind === 'pizza') {
    x.beginPath(); x.moveTo(64, 100); x.lineTo(30, 34); x.quadraticCurveTo(64, 20, 98, 34); x.closePath();
    x.fillStyle = '#ffd36b'; x.fill(); x.lineWidth = 6; x.strokeStyle = '#a0521d'; x.stroke();
    x.fillStyle = '#d9342b';
    [[58, 48], [74, 52], [64, 70]].forEach(([px, py]) => { x.beginPath(); x.arc(px, py, 7, 0, Math.PI * 2); x.fill(); });
  } else if (kind === 'taxi') {
    x.fillStyle = '#222'; x.fillRect(28, 56, 72, 22); x.fillRect(42, 40, 44, 20);
    x.fillStyle = '#9fd8ff'; x.fillRect(47, 44, 15, 13); x.fillRect(66, 44, 15, 13);
    x.fillStyle = '#ffffff'; x.beginPath(); x.arc(44, 82, 9, 0, 7); x.arc(84, 82, 9, 0, 7); x.fill();
  } else if (kind === 'package') {
    x.fillStyle = '#c98b4b'; x.fillRect(32, 38, 64, 54);
    x.fillStyle = '#f2d39b'; x.fillRect(58, 38, 12, 54);
    x.lineWidth = 5; x.strokeStyle = '#7a4f22'; x.strokeRect(32, 38, 64, 54);
  } else if (kind === 'mayor') {
    x.fillStyle = '#222'; x.fillRect(40, 30, 48, 44); x.fillRect(28, 72, 72, 10);
    x.fillStyle = '#d9342b'; x.fillRect(40, 62, 48, 8);
  } else if (kind === 'shop') {
    x.fillStyle = '#ffffff'; x.font = `900 70px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('$', 64, 68);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(3.4, 3.4, 1);
  return s;
}

export const fmtMoney = (n) => '$' + Math.round(n).toLocaleString('en-US');
export function fmtTime(s) {
  s = Math.max(0, Math.ceil(s));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
