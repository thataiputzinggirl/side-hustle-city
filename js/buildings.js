// Buildings and what surrounds them. generateBlocks() decides what stands on
// every block (buildings, trees, props); buildBuildings() turns the list into meshes.
//
// Facade styles: 0 house, 1 balcony tower, 2 glass curtain tower, 3 stone commercial, 4 beach shop.
import * as THREE from 'three';
import { N, BLOCK, LOT_Y, blockRect, districtOfCell, isSpecialCell } from './city.js';
import { pick } from './util.js';
import { shingles } from './textures.js';

const HOUSE = [0xf3ead9, 0xe9d3b5, 0xcfdde6, 0xe8c7b8, 0xd9e2c9, 0xf6f2ea, 0xd6c3a6];
const ROOF = [0x4a4746, 0x6b4a3a, 0x8e4a36, 0x3d4652, 0x5a5550];
const TOWER_RES = [0xe8dccb, 0xf1ebe1, 0xd9cdbd, 0xece4d6, 0xcfc4b6];
const TOWER_GLASS = [0x4f7f99, 0x6c8ea6, 0x5a7d8c, 0x7d9aa8, 0x3f6a86, 0x8aa0ad];
const STONE = [0x8c8a86, 0xa39c92, 0x7a7774, 0xb5aa98];
const BEACH = [0xf6c3c9, 0xa9e0e6, 0xfbe3a6, 0xc5ecc0, 0xf9cfa8, 0xd8ccf6, 0xffffff];
const AWNING = [0xc0392b, 0x1f6f8b, 0x2e8b57, 0xd35400, 0x34495e, 0x8e44ad];

export function generateBlocks(rng) {
  const out = { b: [], roofs: [], palms: [], trees: [], pines: [], bushes: [], props: { lamps: [], bench: [], bin: [], hydrant: [], busStop: [], planter: [], scooter: [], newsbox: [] }, mounds: [] };
  const bld = (o) => out.b.push(o);
  // Points along one edge of a block, just inside it, with the rotation that faces the street.
  const edge = (b, side, t, inset) => {
    const along = (v0, v1) => v0 + 2 + (v1 - v0 - 4) * t;
    if (side === 0) return { x: along(b.x0, b.x1), z: b.z0 + inset, rot: Math.PI };
    if (side === 1) return { x: along(b.x0, b.x1), z: b.z1 - inset, rot: 0 };
    if (side === 2) return { x: b.x0 + inset, z: along(b.z0, b.z1), rot: -Math.PI / 2 };
    return { x: b.x1 - inset, z: along(b.z0, b.z1), rot: Math.PI / 2 };
  };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const b = blockRect(i, j), d = districtOfCell(i, j), H = BLOCK / 2;
    const urban = d === 1 || d === 2;
    // Lamps on every block, three per side.
    for (let side = 0; side < 4; side++) for (const t of [0.05, 0.5, 0.95]) out.props.lamps.push({ ...edge(b, side, t, 0.35), y: LOT_Y });
    if (isSpecialCell(i, j)) continue;
    const subs = [[b.x0, b.z0], [b.x0 + H, b.z0], [b.x0, b.z0 + H], [b.x0 + H, b.z0 + H]].map(([x, z]) => ({ x: x + H / 2, z: z + H / 2, ox: x, oz: z }));
    // Street furniture and street trees along each side.
    for (let side = 0; side < 4; side++) {
      if (urban) {
        for (const t of [0.27, 0.73]) {
          const p = edge(b, side, t, 1.2);
          if (d === 2) out.palms.push({ x: p.x, z: p.z, y: LOT_Y, s: 0.9 + rng() * 0.25 });
          else out.trees.push({ x: p.x, z: p.z, y: LOT_Y, s: 0.85 + rng() * 0.2 });
        }
        const kinds = ['bench', 'bin', 'hydrant', 'planter', 'scooter', 'newsbox', 'bin'];
        for (const t of [0.15, 0.38, 0.62, 0.85]) {
          if (rng() < 0.45) continue;
          const kind = pick(rng, kinds), p = edge(b, side, t, kind === 'bench' ? 0.6 : 0.5);
          out.props[kind].push({ ...p, y: LOT_Y });
          if (kind === 'planter') out.bushes.push({ x: p.x, z: p.z, y: LOT_Y + 0.5, s: 1.0 });
        }
        if (rng() < 0.18) out.props.busStop.push({ ...edge(b, side, 0.5, 0.9), y: LOT_Y });
      } else {
        // Hedges along the edges of suburban lots.
        for (let t = 0.04; t <= 0.96; t += 0.06) {
          if (Math.abs(t - 0.5) < 0.07) continue; // gap for a path
          const p = edge(b, side, t, 0.7);
          out.bushes.push({ x: p.x, z: p.z, y: LOT_Y, s: 0.95 + rng() * 0.3 });
        }
        if (rng() < 0.3) out.props.hydrant.push({ ...edge(b, side, 0.08, 0.35), y: LOT_Y });
      }
    }
    if (d === 0) {
      subs.forEach((s) => {
        if (rng() < 0.8) {
          const w = 8.5 + rng() * 2.5, dd = 7.5 + rng() * 2.5, h = rng() < 0.5 ? 3.4 : 6.2;
          bld({ x: s.x, z: s.z, w, d: dd, h, style: 0, color: pick(rng, HOUSE), shop: 0 });
          out.roofs.push({ x: s.x, z: s.z, w: w + 0.9, d: dd + 0.9, y: LOT_Y + h, h: 2.2 + rng() * 1.4, color: pick(rng, ROOF) });
          out.trees.push({ x: s.ox + 3, z: s.oz + 3, y: LOT_Y, s: 0.75 + rng() * 0.3 });
        } else {
          bld({ x: s.x, z: s.z, w: 14, d: 12, h: 5 + rng() * 2, style: 4, color: pick(rng, BEACH), shop: 1, awning: pick(rng, AWNING) });
        }
      });
    } else if (d === 1) {
      const core = 1 - Math.min(1, Math.hypot(b.cx - 100, b.cz - 100) / 190);
      const r = rng();
      if (r < 0.35) {
        const w = 22 + rng() * 5, h = 45 + rng() * 30 + core * 40;
        bld({ x: b.cx, z: b.cz, w: BLOCK - 7, d: BLOCK - 7, h: 9, style: 3, color: pick(rng, STONE), shop: 1, awning: pick(rng, AWNING) });
        bld({ x: b.cx, z: b.cz, w, d: w * 0.9, h, style: 2, color: pick(rng, TOWER_GLASS), shop: 0 });
      } else if (r < 0.6) {
        bld({ x: b.cx, z: b.cz, w: 24 + rng() * 4, d: 22 + rng() * 4, h: 30 + rng() * 25 + core * 25, style: 1, color: pick(rng, TOWER_RES), shop: 1, awning: pick(rng, AWNING) });
      } else {
        subs.forEach((s) => {
          const st = rng() < 0.5 ? 3 : 2;
          bld({ x: s.x, z: s.z, w: 13 + rng() * 2, d: 13 + rng() * 2, h: (st === 3 ? 12 : 20) + rng() * 22 + core * 22, style: st, color: st === 3 ? pick(rng, STONE) : pick(rng, TOWER_GLASS), shop: st === 3 ? 1 : 0, awning: pick(rng, AWNING) });
        });
      }
    } else if (d === 2) {
      if (rng() < 0.55) {
        bld({ x: b.cx, z: b.cz, w: 22 + rng() * 4, d: 20 + rng() * 4, h: 26 + rng() * 34, style: 1, color: pick(rng, TOWER_RES), shop: 1, awning: pick(rng, AWNING) });
      } else {
        subs.forEach((s) => bld({ x: s.x, z: s.z, w: 12 + rng() * 2.5, d: 11 + rng() * 2.5, h: 5 + rng() * 5, style: 4, color: pick(rng, BEACH), shop: 1, awning: pick(rng, AWNING) }));
      }
    } else {
      const order = [0, 1, 2, 3].sort(() => rng() - 0.5);
      const houses = rng() < 0.5 ? 1 : 2;
      order.forEach((k, n) => {
        const s = subs[k];
        if (n < houses) {
          const w = 10 + rng() * 2, dd = 9 + rng() * 2;
          bld({ x: s.x, z: s.z, w, d: dd, h: 6.2, style: 0, color: pick(rng, HOUSE), shop: 0 });
          out.roofs.push({ x: s.x, z: s.z, w: w + 0.9, d: dd + 0.9, y: LOT_Y + 6.2, h: 3 + rng(), color: pick(rng, ROOF) });
        } else if (n === houses) {
          out.mounds.push({ x: s.x, z: s.z, r: 7 + rng() * 1.5, h: 2 + rng() * 1.5 });
        } else {
          for (let t = 0; t < 4; t++) {
            const x = s.ox + 3 + rng() * (H - 6), z = s.oz + 3 + rng() * (H - 6);
            if (rng() < 0.6) out.pines.push({ x, z, y: LOT_Y, s: 0.8 + rng() * 0.5 }); else out.trees.push({ x, z, y: LOT_Y, s: 0.8 + rng() * 0.3 });
          }
        }
      });
    }
  }
  return out;
}

// The facade shader: windows, storefronts, floor lines, roofs and night lights,
// all worked out per pixel from each building's size and style.
function facadeMaterial(uniforms) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = uniforms.uNight;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aSize; attribute vec4 aStyle;
        varying vec3 vL; varying vec3 vN; varying vec3 vS; varying vec4 vSt; varying vec3 vWP;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vL = vec3((position.x + 0.5) * aSize.x, position.y * aSize.y, (position.z + 0.5) * aSize.z);
        vN = normal; vS = aSize; vSt = aStyle;
        vWP = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vL; varying vec3 vN; varying vec3 vS; varying vec4 vSt; varying vec3 vWP;
        uniform float uNight;
        float fGlass; vec3 fEmit; float fRough;
        float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        fGlass = 0.0; fEmit = vec3(0.0); fRough = -1.0;
        {
          float style = vSt.x, fh = vSt.y, seed = vSt.z, shop = vSt.w;
          vec3 wall = diffuseColor.rgb;
          if (vN.y > 0.5) {
            float n = vnoise(vWP.xz * 1.7) * 0.5 + h21(floor(vWP.xz * 9.0)) * 0.5;
            diffuseColor.rgb = vec3(0.36, 0.35, 0.34) * (0.75 + 0.35 * n);
            fRough = 0.95;
          } else {
            bool xf = abs(vN.x) > 0.5;
            float u = xf ? vL.z : vL.x;
            float fw = xf ? vS.z : vS.x;
            float y = vL.y;
            float fs = seed + (xf ? (vN.x > 0.0 ? 1.0 : 2.0) : (vN.z > 0.0 ? 3.0 : 4.0));
            float grime = vnoise(vec2(u * 0.3 + fs, y * 0.12));
            diffuseColor.rgb = wall * (0.9 + 0.14 * grime) * mix(0.7, 1.0, smoothstep(0.0, 2.2, y));
            float shopH = shop > 0.5 ? 4.4 : 0.0;
            float top = step(vS.y - 0.8, y);
            if (y < shopH) {
              float pw = 2.6, fx = fract(u / pw);
              float g = step(0.05, fx) * step(fx, 0.95) * step(0.4, y) * step(y, shopH - 0.6);
              g *= step(0.7, u) * step(u, fw - 0.7);
              fGlass = g;
              vec3 band = vec3(0.07, 0.07, 0.08);
              diffuseColor.rgb = mix(mix(diffuseColor.rgb * 0.8, band, step(shopH - 0.6, y)), vec3(0.04, 0.06, 0.08), g);
              float lit = h21(vec2(floor(u / pw), fs));
              fEmit = g * vec3(1.0, 0.85, 0.62) * (0.04 + 0.2 * lit + 0.55 * uNight * step(0.25, lit));
            } else {
              float yy = y - shopH, row = floor(yy / fh), fy = fract(yy / fh);
              float cw = 3.4, gx0 = 0.3, gx1 = 0.7, gy0 = 0.3, gy1 = 0.78;
              if (style > 0.5 && style < 1.5) { cw = 3.6; gx0 = 0.05; gx1 = 0.95; gy0 = 0.04; gy1 = 0.9; }
              else if (style > 1.5 && style < 2.5) { cw = 1.55; gx0 = 0.035; gx1 = 0.965; gy0 = 0.0; gy1 = 1.0; }
              else if (style > 2.5 && style < 3.5) { cw = 2.4; gx0 = 0.26; gx1 = 0.74; gy0 = 0.24; gy1 = 0.8; }
              else if (style > 3.5) { cw = 3.0; gx0 = 0.22; gx1 = 0.78; gy0 = 0.3; gy1 = 0.76; }
              float n = max(1.0, floor((fw - 1.0) / cw));
              float uu = u - (fw - n * cw) * 0.5;
              float col = floor(uu / cw), fx = fract(uu / cw);
              float inside = step(0.0, uu) * step(uu, n * cw) * (1.0 - top);
              float win = inside * step(gx0, fx) * step(fx, gx1) * step(gy0, fy) * step(fy, gy1);
              float rnd = h21(vec2(col + fs * 17.0, row));
              vec3 glassC = mix(vec3(0.05, 0.07, 0.1), vec3(0.11, 0.14, 0.17), rnd);
              if (style > 1.5 && style < 2.5) {
                float spandrel = step(0.8, fy);
                glassC = mix(wall * 0.35, wall * 0.22, spandrel);
                diffuseColor.rgb = mix(diffuseColor.rgb * 0.55, glassC, win);
              } else {
                // a lighter frame around each window
                float frame = inside * step(gx0 - 0.04, fx) * step(fx, gx1 + 0.04) * step(gy0 - 0.05, fy) * step(fy, gy1 + 0.05);
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93), frame * 0.6 * (1.0 - win));
                diffuseColor.rgb = mix(diffuseColor.rgb, glassC, win);
                if (style > 0.5 && style < 3.5) diffuseColor.rgb *= 1.0 - 0.2 * step(0.96, fy) * (1.0 - win);
              }
              fGlass = win;
              float lr = h21(vec2(col * 3.1 + fs, row * 7.7));
              float lit = step(0.62, lr);
              fEmit = win * lit * mix(vec3(1.0, 0.78, 0.5), vec3(0.8, 0.88, 1.0), step(0.9, lr)) * (0.3 + 0.35 * fract(lr * 13.0)) * uNight;
            }
          }
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = fRough > 0.0 ? fRough : mix(roughnessFactor, 0.05, fGlass);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.9, fGlass);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += fEmit;`);
  };
  return m;
}

function instanced(geo, mat, n) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  return mesh;
}

export function buildBuildings(root, gen, uniforms, rng) {
  const list = gen.b;
  const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
  const size = new Float32Array(list.length * 3), style = new Float32Array(list.length * 4);
  const mesh = instanced(geo, facadeMaterial(uniforms), list.length);
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), c = new THREE.Color();
  const FLOOR = [2.9, 3.2, 3.7, 3.4, 3.2];
  list.forEach((b, k) => {
    m.compose(p.set(b.x, LOT_Y, b.z), q.identity(), s.set(b.w, b.h, b.d));
    mesh.setMatrixAt(k, m);
    mesh.setColorAt(k, c.set(b.color));
    size.set([b.w, b.h, b.d], k * 3);
    style.set([b.style, FLOOR[b.style], rng() * 50, b.shop], k * 4);
  });
  geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 3));
  geo.setAttribute('aStyle', new THREE.InstancedBufferAttribute(style, 4));
  root.add(mesh);

  // Balconies on residential towers: a slab and a glass rail on every floor of every face.
  const slabs = [], rails = [], caps = [], units = [], awnings = [];
  list.forEach((b) => {
    const flat = b.style !== 0;
    if (flat) caps.push({ x: b.x, z: b.z, y: LOT_Y + b.h, w: b.w + 0.5, d: b.d + 0.5, h: 0.7, color: b.style === 2 ? 0x9aa6b0 : 0xd9d2c6 });
    if (b.h > 15) for (let k = 0; k < 2 + Math.floor(rng() * 3); k++) units.push({ x: b.x + (rng() - 0.5) * b.w * 0.6, z: b.z + (rng() - 0.5) * b.d * 0.6, y: LOT_Y + b.h, w: 2 + rng() * 3, d: 2 + rng() * 3, h: 1.2 + rng() * 1.8, color: 0xa9adb2 });
    const faces = [[0, 1, b.w], [0, -1, b.w], [1, 0, b.d], [-1, 0, b.d]];
    if (b.style === 1) {
      const fh = FLOOR[1], start = b.shop ? 4.4 : 0;
      for (let y = start + fh; y < b.h - 1.5; y += fh) {
        for (const [nx, nz, len] of faces) {
          const ox = b.x + nx * (b.w / 2 + 0.65), oz = b.z + nz * (b.d / 2 + 0.65);
          const along = len * 0.9;
          slabs.push({ x: ox, z: oz, y: LOT_Y + y, w: nx ? 1.3 : along, d: nx ? along : 1.3, h: 0.22, color: 0xf2eee6 });
          rails.push({ x: b.x + nx * (b.w / 2 + 1.27), z: b.z + nz * (b.d / 2 + 1.27), y: LOT_Y + y + 0.22, w: nx ? 0.05 : along, d: nx ? along : 0.05, h: 1.0, color: 0xffffff });
        }
      }
    }
    if (b.shop && b.awning) {
      for (const [nx, nz, len] of faces) {
        awnings.push({ x: b.x + nx * (b.w / 2 + 0.8), z: b.z + nz * (b.d / 2 + 0.8), y: LOT_Y + 3.9, w: nx ? 1.6 : len * 0.8, d: nx ? len * 0.8 : 1.6, h: 0.12, nx, nz, color: b.awning });
      }
    }
  });
  const boxGeo = new THREE.BoxGeometry(1, 1, 1); boxGeo.translate(0, 0.5, 0);
  const concrete = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  const fill = (items, mat, tilt) => {
    const im = instanced(boxGeo, mat, items.length);
    items.forEach((it, k) => {
      if (tilt) q.setFromEuler(new THREE.Euler(it.nz * 0.35, 0, -it.nx * 0.35)); else q.identity();
      m.compose(p.set(it.x, it.y, it.z), q, s.set(it.w, it.h, it.d));
      im.setMatrixAt(k, m); im.setColorAt(k, c.set(it.color));
    });
    im.count = items.length;
    root.add(im);
    return im;
  };
  fill(slabs, concrete);
  const railMat = new THREE.MeshStandardMaterial({ color: 0xa8c8d8, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.45, depthWrite: false });
  fill(rails, railMat).castShadow = false;
  fill(caps, concrete);
  fill(units, concrete);
  fill(awnings, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide }), true);

  // Pitched shingle roofs on houses.
  const rGeo = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1); rGeo.rotateY(Math.PI / 4); rGeo.translate(0, 0.5, 0);
  const roofMat = new THREE.MeshStandardMaterial({ map: shingles(), roughness: 0.85, flatShading: true });
  roofMat.map.repeat.set(3, 3);
  const roofs = instanced(rGeo, roofMat, gen.roofs.length);
  gen.roofs.forEach((r, k) => { m.compose(p.set(r.x, r.y, r.z), q.identity(), s.set(r.w, r.h, r.d)); roofs.setMatrixAt(k, m); roofs.setColorAt(k, c.set(r.color)); });
  roofs.count = gen.roofs.length;
  root.add(roofs);
  // Chimneys.
  fill(gen.roofs.filter((_, i) => i % 2 === 0).map((r) => ({ x: r.x + r.w * 0.22, z: r.z, y: r.y, w: 0.8, d: 0.8, h: r.h * 0.75, color: 0x9a5a48 })), concrete);
  // Grassy mounds in Cedar Hills.
  const mGeo = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const mounds = instanced(mGeo, new THREE.MeshStandardMaterial({ color: 0x6aa84a, roughness: 0.95 }), gen.mounds.length);
  gen.mounds.forEach((r, k) => { m.compose(p.set(r.x, LOT_Y - 0.05, r.z), q.identity(), s.set(r.r, r.h, r.r)); mounds.setMatrixAt(k, m); });
  mounds.count = gen.mounds.length;
  mounds.castShadow = false;
  root.add(mounds);
}
