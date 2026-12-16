// Buildings and what surrounds them. generateBlocks() decides what stands on
// every block (buildings, trees, props); buildBuildings() turns the list into meshes.
//
// Facade styles: 0 house, 1 balcony tower, 2 glass curtain tower, 3 masonry commercial, 4 beach shop.
import * as THREE from 'three';
import { N, BLOCK, LOT_Y, blockRect, districtOfCell, isSpecialCell } from './city.js';
import { pick, box, cyl, merge, paint } from './util.js';
import { shingles, grunge, signs, SIGN_COUNT, billboards } from './textures.js';

const HOUSE = [0xe9e1d2, 0xd8c4a8, 0xb9c6cc, 0xcfae9c, 0xc3cbb4, 0xeae6dd, 0xb8a78e];
const ROOF = [0x4a4746, 0x5f4538, 0x7c4636, 0x3d4650, 0x55514c];
const TOWER_RES = [0xd9cebd, 0xe6dfd3, 0xc7bbaa, 0xdcd3c4, 0xb9ad9d];
const TOWER_GLASS = [0x4b7288, 0x5f7f93, 0x50707c, 0x6f8a96, 0x3c5f76, 0x7b8f9a];
const STONE = [0x9b9388, 0xb3a893, 0x8a7f74, 0xbfb29c, 0x9a5a45, 0x84503f];
const BEACH = [0xe9c3bd, 0xa9cfd1, 0xecd9a8, 0xbcd6b4, 0xe9c7a2, 0xd0c8dc, 0xf0ece4];
const AWNING = [0x8e2a22, 0x1b5266, 0x27573c, 0x9c4a1a, 0x2b3642, 0x1c1d20];

export function generateBlocks(rng) {
  const out = { b: [], roofs: [], palms: [], trees: [], pines: [], bushes: [], hedge: [], flowers: [], porches: [], props: { lamps: [], bench: [], bin: [], hydrant: [], busStop: [], planter: [], scooter: [], newsbox: [], meter: [], table: [] }, mounds: [] };
  const bld = (o) => out.b.push(o);
  // Points along one edge of a block, just inside it, with the rotation that faces the street.
  const edge = (b, side, t, inset) => {
    const along = (v0, v1) => v0 + 2 + (v1 - v0 - 4) * t;
    if (side === 0) return { x: along(b.x0, b.x1), z: b.z0 + inset, rot: Math.PI };
    if (side === 1) return { x: along(b.x0, b.x1), z: b.z1 - inset, rot: 0 };
    if (side === 2) return { x: b.x0 + inset, z: along(b.z0, b.z1), rot: -Math.PI / 2 };
    return { x: b.x1 - inset, z: along(b.z0, b.z1), rot: Math.PI / 2 };
  };
  // A planter box with a clipped hedge, the length of a storefront.
  const bed = (b, side, t0, t1, inset) => { const n = Math.round(((t1 - t0) * (BLOCK - 4)) / 1.6); for (let k = 0; k <= n; k++) { const p = edge(b, side, t0 + ((t1 - t0) * k) / n, inset); out.props.planter.push({ ...p, y: LOT_Y }); for (const o of [-0.4, 0.4]) { const h = side < 2; out.hedge.push({ x: p.x + (h ? o : 0), z: p.z + (h ? 0 : o), y: LOT_Y + 0.5, s: 0.78 }); } if (rng() < 0.5) out.flowers.push({ x: p.x, z: p.z, y: LOT_Y + 0.5, s: 0.9 + rng() * 0.3 }); } };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const b = blockRect(i, j), d = districtOfCell(i, j), H = BLOCK / 2;
    const urban = d === 1 || d === 2;
    // Lamps on every block, three per side.
    for (let side = 0; side < 4; side++) for (const t of [0.05, 0.5, 0.95]) out.props.lamps.push({ ...edge(b, side, t, 0.35), y: LOT_Y });
    if (isSpecialCell(i, j)) continue;
    const subs = [[b.x0, b.z0], [b.x0 + H, b.z0], [b.x0, b.z0 + H], [b.x0 + H, b.z0 + H]].map(([x, z]) => ({ x: x + H / 2, z: z + H / 2, ox: x, oz: z }));
    for (let side = 0; side < 4; side++) {
      if (urban) {
        for (const t of [0.27, 0.73]) {
          const p = edge(b, side, t, 1.2);
          if (d === 2 || (side + i + j) % 3 === 0) out.palms.push({ x: p.x, z: p.z, y: LOT_Y, s: 0.95 + rng() * 0.25 });
          else out.trees.push({ x: p.x, z: p.z, y: LOT_Y, s: 0.95 + rng() * 0.25 });
        }
        if (rng() < 0.6) bed(b, side, 0.32, 0.44, 0.95);
        if (rng() < 0.6) bed(b, side, 0.56, 0.68, 0.95);
        const kinds = ['bench', 'bin', 'hydrant', 'scooter', 'scooter', 'newsbox', 'bin', 'bench'];
        for (const t of [0.12, 0.2, 0.8, 0.88]) {
          if (rng() < 0.3) continue;
          const kind = pick(rng, kinds);
          out.props[kind].push({ ...edge(b, side, t, kind === 'bench' ? 0.6 : 0.5), y: LOT_Y });
        }
        for (let t = 0.1; t < 0.95; t += 0.19) if (rng() < 0.7) out.props.meter.push({ ...edge(b, side, t, 0.14), y: LOT_Y });
        if (rng() < 0.22) out.props.busStop.push({ ...edge(b, side, 0.5, 0.9), y: LOT_Y });
        else if (rng() < 0.3) for (const t of [0.47, 0.53]) out.props.table.push({ ...edge(b, side, t, 1.5), y: LOT_Y });
      } else {
        // Hedges along the edges of suburban lots.
        for (let t = 0.04; t <= 0.96; t += 0.026) {
          if (Math.abs(t - 0.5) < 0.07 || (d === 3 && rng() < 0.2)) continue; // gap for a path
          const p = edge(b, side, t, 0.8);
          out.hedge.push({ x: p.x, z: p.z, y: LOT_Y, s: 0.85 + rng() * 0.2 });
        }
        if (rng() < 0.4) out.palms.push({ ...edge(b, side, 0.2 + rng() * 0.6, 2), y: LOT_Y, s: 0.85 + rng() * 0.3 });
        if (rng() < 0.3) out.props.hydrant.push({ ...edge(b, side, 0.08, 0.35), y: LOT_Y });
      }
    }
    const house = (s, w, dd, h) => {
      bld({ x: s.x, z: s.z, w, d: dd, h, style: 0, color: pick(rng, HOUSE), shop: 0 });
      out.roofs.push({ x: s.x, z: s.z, w: w + 1.1, d: dd + 1.1, y: LOT_Y + h, h: 2 + rng() * 1.2, color: pick(rng, ROOF) });
      out.porches.push({ x: s.x, z: s.z + (s.z > b.cz ? 1 : -1) * (dd / 2), dir: s.z > b.cz ? 1 : -1, w: 3.4 + rng() * 1.6, edge: s.z > b.cz ? b.z1 : b.z0 });
    };
    if (d === 0) {
      subs.forEach((s) => {
        if (rng() < 0.8) {
          house(s, 8.5 + rng() * 2.5, 7.5 + rng() * 2.5, rng() < 0.5 ? 3.4 : 6.2);
          out.trees.push({ x: s.ox + 3, z: s.oz + 3, y: LOT_Y, s: 0.85 + rng() * 0.35 });
        } else bld({ x: s.x, z: s.z, w: 14, d: 12, h: 5 + rng() * 2, style: 4, color: pick(rng, BEACH), shop: 1, awning: pick(rng, AWNING) });
      });
    } else if (d === 1) {
      const core = 1 - Math.min(1, Math.hypot(b.cx - 100, b.cz - 100) / 190);
      const r = rng();
      if (r < 0.35) {
        const w = 22 + rng() * 5, h = 45 + rng() * 30 + core * 40;
        bld({ x: b.cx, z: b.cz, w: BLOCK - 7, d: BLOCK - 7, h: 9, style: 3, color: pick(rng, STONE), shop: 1, awning: 0, portico: true });
        bld({ x: b.cx, z: b.cz, w, d: w * 0.9, h, style: 2, color: pick(rng, TOWER_GLASS), shop: 0 });
      } else if (r < 0.6) {
        bld({ x: b.cx, z: b.cz, w: 24 + rng() * 4, d: 22 + rng() * 4, h: 30 + rng() * 25 + core * 25, style: 1, color: pick(rng, TOWER_RES), shop: 1, awning: pick(rng, AWNING), portico: rng() < 0.5 });
      } else {
        subs.forEach((s) => {
          const st = rng() < 0.6 ? 3 : 2;
          bld({ x: s.x, z: s.z, w: 13 + rng() * 2, d: 13 + rng() * 2, h: (st === 3 ? 12 : 20) + rng() * 22 + core * 22, style: st, color: st === 3 ? pick(rng, STONE) : pick(rng, TOWER_GLASS), shop: st === 3 ? 1 : 0, awning: pick(rng, AWNING) });
        });
      }
    } else if (d === 2) {
      if (rng() < 0.55) bld({ x: b.cx, z: b.cz, w: 22 + rng() * 4, d: 20 + rng() * 4, h: 26 + rng() * 34, style: 1, color: pick(rng, TOWER_RES), shop: 1, awning: pick(rng, AWNING), portico: rng() < 0.6 });
      else subs.forEach((s) => bld({ x: s.x, z: s.z, w: 12 + rng() * 2.5, d: 11 + rng() * 2.5, h: 5 + rng() * 5, style: 4, color: pick(rng, BEACH), shop: 1, awning: pick(rng, AWNING) }));
    } else {
      const order = [0, 1, 2, 3].sort(() => rng() - 0.5);
      const houses = rng() < 0.5 ? 1 : 2;
      order.forEach((k, n) => {
        const s = subs[k];
        if (n < houses) house(s, 10 + rng() * 2, 9 + rng() * 2, 6.2);
        else if (n === houses) out.mounds.push({ x: s.x, z: s.z, r: 7 + rng() * 1.5, h: 2 + rng() * 1.5 });
        else for (let t = 0; t < 4; t++) {
          const x = s.ox + 3 + rng() * (H - 6), z = s.oz + 3 + rng() * (H - 6);
          if (rng() < 0.6) out.pines.push({ x, z, y: LOT_Y, s: 0.8 + rng() * 0.5 }); else out.trees.push({ x, z, y: LOT_Y, s: 0.9 + rng() * 0.3 });
        }
      });
    }
  }
  return out;
}

// The facade shader. For every pixel it traces the view ray into the wall, so
// windows sit back inside real reveals, panes have frames, and rooms, curtains
// and shop shelves show behind the glass. All from one box per building.
function facadeMaterial(uniforms) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = uniforms.uNight; sh.uniforms.uSun = uniforms.uSun; sh.uniforms.uSunOn = uniforms.uSunOn; sh.uniforms.uPace = uniforms.uPace; sh.uniforms.uGrunge = { value: grunge() };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aSize; attribute vec4 aStyle;
        varying vec3 vL; flat varying vec3 vN; flat varying vec3 vS; flat varying vec4 vSt; varying vec3 vWP;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vL = vec3((position.x + 0.5) * aSize.x, position.y * aSize.y, (position.z + 0.5) * aSize.z);
        vN = normal; vS = aSize; vSt = aStyle;
        vWP = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vL; flat varying vec3 vN; flat varying vec3 vS; flat varying vec4 vSt; varying vec3 vWP; // flat: the window dice must roll the same on every pixel and every frame
        uniform float uNight, uSunOn, uPace; uniform vec3 uSun; uniform sampler2D uGrunge;
        float fGlass, fRough, fHgt, fMetal, fNear; vec3 fEmit; vec2 fTilt;
        float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float inBox(vec2 p, vec2 a, vec2 b) { vec2 s = step(a, p) * step(p, b); return s.x * s.y; }
        // Trace into a room behind the glass and return what the eye lands on.
        vec3 room(vec2 p, vec2 dir, vec2 size, float depth, float seed, float shopLike) {
          vec3 d = vec3(dir, 1.0), inv = 1.0 / (abs(d) + 1e-4) * sign(d + 1e-5);
          vec2 t2 = (step(0.0, d.xy) * size - p) * inv.xy; float tb = depth, t = min(min(t2.x, t2.y), tb);
          vec3 h = vec3(p + dir * t, t); float r = h21(vec2(seed, 3.1)), fall = 1.0 - 0.55 * h.z / depth; vec3 c;
          vec3 wallC = mix(vec3(0.62, 0.55, 0.46), mix(vec3(0.5, 0.56, 0.6), vec3(0.66, 0.62, 0.55), r), step(0.4, r));
          if (t == tb) { c = wallC;
            if (shopLike > 0.5) { vec2 g = vec2(h.x * 2.6, h.y * 2.4), id = floor(g), f = fract(g); float k = h21(id + seed); c = mix(vec3(0.34, 0.27, 0.2), mix(vec3(0.2, 0.14, 0.1), mix(vec3(0.75, 0.35, 0.2), mix(vec3(0.25, 0.45, 0.55), vec3(0.85, 0.75, 0.5), step(0.6, k)), step(0.3, k)), step(0.12, f.x) * step(0.18, f.y) * step(f.y, 0.3 + 0.6 * k)), fNear); }
            else c *= 1.0 - 0.5 * inBox(h.xy / size, vec2(0.3 + 0.2 * r, 0.36), vec2(0.62 + 0.2 * r, 0.7)); }
          else if (t == t2.y) c = d.y > 0.0 ? vec3(0.8) + mix(0.12, 1.4 * inBox(fract(h.xz * vec2(0.5, 0.45)), vec2(0.3, 0.2), vec2(0.7, 0.42)), fNear) : vec3(0.3, 0.22, 0.16) * (0.8 + 0.3 * step(0.5, fract(h.x * 1.5)));
          else c = wallC * 0.75;
          return c * fall;
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        fGlass = 0.0; fEmit = vec3(0.0); fRough = -1.0; fHgt = 0.0; fMetal = 0.0; fTilt = vec2(0.0);
        {
          float style = vSt.x, fh = vSt.y, seed = vSt.z, shop = vSt.w;
          vec3 wall = diffuseColor.rgb;
          if (vN.y > 0.5) {
            vec3 gr = texture2D(uGrunge, vWP.xz * 0.06).rgb;
            diffuseColor.rgb = vec3(0.34, 0.33, 0.31) * (0.6 + 0.7 * gr.r) * (0.85 + 0.2 * gr.g);
            fRough = 0.95;
          } else {
            bool xf = abs(vN.x) > 0.5;
            float u = xf ? vL.z : vL.x, fw = xf ? vS.z : vS.x, y = vL.y;
            float fs = seed + (xf ? (vN.x > 0.0 ? 1.0 : 2.0) : (vN.z > 0.0 ? 3.0 : 4.0));
            vec3 T = xf ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
            vec3 D = normalize(vWP - cameraPosition); float dn = max(0.06, -dot(D, vN));
            vec2 ray = vec2(dot(D, T), D.y) / dn;
            float sn = dot(uSun, vN); vec2 sunRay = vec2(dot(uSun, T), uSun.y) / max(sn, 0.12);
            float px = length(fwidth(vec2(u, y))); fNear = smoothstep(0.2, 0.05, px) * (1.0 - 0.9 * uPace); // fine detail fades out at speed, and before it gets too small to draw steadily
            // Wall surface: weathered plaster, concrete panels, brick or siding.
            vec2 gu = vec2(u + fs * 7.3, y);
            vec3 g1 = texture2D(uGrunge, gu * vec2(0.045, 0.045)).rgb, g2 = texture2D(uGrunge, gu * 0.31).rgb;
            float drip = texture2D(uGrunge, vec2(gu.x * 0.07, y * 0.012)).b;
            wall *= (0.74 + 0.44 * g1.r) * (0.9 + 0.2 * g2.g) * mix(1.0, drip, 0.55);
            wall *= mix(0.62, 1.0, smoothstep(0.0, 1.6, y)) * mix(0.8, 1.0, smoothstep(0.0, 1.2, vS.y - y));
            fHgt = g2.g * 0.004;
            bool brick = style > 2.5 && style < 3.5 && diffuseColor.r > diffuseColor.b * 1.75;
            if (brick) {
              vec2 bk = vec2(u / 0.24, y / 0.085); bk.x += mod(floor(bk.y), 2.0) * 0.5; vec2 id = floor(bk), f = fract(bk);
              float mortar = 1.0 - inBox(f, vec2(0.05, 0.13), vec2(0.95, 0.87)), fade = smoothstep(0.06, 0.015, px);
              wall = mix(wall, mix(wall * (0.72 + 0.5 * h21(id)), vec3(0.42, 0.39, 0.35), mortar), fade); fHgt += (1.0 - mortar) * 0.008 * fade;
            } else if (style < 0.5) {
              float l = fract(y / 0.2), fade = smoothstep(0.12, 0.03, px); wall *= 1.0 - 0.3 * smoothstep(0.16, 0.0, l) * fade; fHgt += l * 0.015 * fade;
            } else if (style > 0.5) {
              vec2 pn = vec2(u / 3.4, y / fh), f = abs(fract(pn) - 0.5); float j = max(smoothstep(0.494, 0.498, f.x), smoothstep(0.492, 0.497, f.y)) * smoothstep(0.2, 0.04, px);
              wall *= (0.94 + 0.1 * h21(floor(pn) + fs)) * (1.0 - 0.4 * j); fHgt -= j * 0.01;
            }
            diffuseColor.rgb = wall;
            float shopH = shop > 0.5 ? 4.4 : 0.0;
            float cw, rows, depth = 0.22, bars = 1.0, rail = 0.0; vec2 a, b; float row, yy;
            bool isShop = y < shopH;
            if (isShop) { cw = 3.3; fh = 4.4; a = vec2(0.28, 0.45); b = vec2(cw - 0.28, 3.45); depth = 0.45; yy = y; bars = 2.0; rail = 2.75; }
            else {
              yy = y - shopH;
              if (style < 0.5) { cw = 3.1; a = vec2(0.95, 0.95); b = vec2(2.15, 2.3); depth = 0.1; bars = 2.0; rail = 1.62; }
              else if (style < 1.5) { cw = 3.6; a = vec2(0.14, 0.08); b = vec2(cw - 0.14, fh - 0.45); depth = 0.5; bars = 3.0; }
              else if (style < 2.5) { cw = 1.55; a = vec2(0.035, 0.0); b = vec2(cw - 0.035, fh - 0.95); depth = 0.06; }
              else if (style < 3.5) { cw = 2.5; a = vec2(0.6, 0.85); b = vec2(1.9, fh - 0.5); depth = 0.3; bars = 2.0; rail = 1.75; }
              else { cw = 3.2; a = vec2(0.7, 0.9); b = vec2(2.5, fh - 0.6); depth = 0.22; bars = 2.0; }
            }
            row = floor(yy / fh);
            float n = max(1.0, floor((fw - 1.0) / cw)), uu = u - (fw - n * cw) * 0.5, col = floor(uu / cw);
            bool ok = uu > 0.0 && uu < n * cw && (isShop || shopH + (row + 1.0) * fh < vS.y - 0.5);
            vec2 p = vec2(uu - col * cw, yy - row * fh);
            float rnd = h21(vec2(col + fs * 17.0, row + 0.5)), lr = h21(vec2(col * 3.1 + fs, row * 7.7));
            if (style > 1.5 && style < 2.5 && ok) { // curtain wall: metal fins and opaque bands between floors
              float band = step(fh - 0.95, p.y); diffuseColor.rgb = mix(vec3(0.16, 0.17, 0.18), diffuseColor.rgb * 0.45, band); fMetal = 0.75; fRough = mix(0.4, 0.16, band);
              fTilt = (vec2(rnd, lr) - 0.5) * 0.012;
            }
            if (ok && inBox(p, a, b) > 0.5) {
              vec2 q = p + ray * depth;
              if (inBox(q, a, b) < 0.5) { // the side, sill or head of the window opening
                vec2 over = max(a - q, q - b); bool side = over.x > over.y;
                diffuseColor.rgb = wall * (side ? 0.62 : (ray.y > 0.0 ? 0.42 : 0.95)); fMetal = 0.0; fRough = 0.9; fHgt = 0.0;
              } else {
                vec2 e = min(q - a, b - q); float w = b.x - a.x, fr = isShop ? 0.07 : 0.055, aa = px * 0.7;
                float m = 1.0 - smoothstep(fr - aa, fr + aa, min(e.x, e.y));
                float bx = abs(fract((q.x - a.x) / w * bars + 0.5) - 0.5) * w / bars; if (bars > 1.5) m = max(m, 1.0 - smoothstep(0.03 - aa, 0.03 + aa, bx));
                if (rail > 0.1) m = max(m, 1.0 - smoothstep(0.03 - aa, 0.03 + aa, abs(q.y - rail)));
                float lit = isShop ? step(0.15, lr) : step(style > 1.5 && style < 2.5 ? 0.5 : 0.58, lr);
                vec2 sh = q + sunRay * depth; float sunOn = sn > 0.0 ? inBox(sh, a, b) * uSunOn : 0.0;
                float shopLike = isShop ? 1.0 : 0.0;
                vec3 inside = room(isShop ? vec2(uu + ray.x * depth, q.y) : q, ray, vec2(isShop ? n * cw : cw, fh), isShop ? 4.5 : 4.2, (isShop ? 0.4 : rnd) * 31.0 + fs, shopLike);
                // Curtains and blinds, pulled different amounts in every window.
                float cv = h21(vec2(lr * 91.0, rnd)), cur = 0.0; vec2 k = (q - a) / (b - a);
                if (!isShop && style < 4.5 && !(style > 1.5 && style < 2.5)) { cur = cv < 0.35 ? step(k.x, 0.16 + 0.2 * rnd) + step(0.84 - 0.2 * rnd, k.x) : cv < 0.62 ? step(1.0 - 0.75 * lr, k.y) : 0.0; cur = min(cur, 1.0); }
                vec3 cloth = mix(vec3(0.72, 0.68, 0.6), vec3(0.5, 0.52, 0.55), step(0.5, rnd)) * (0.8 + 0.2 * sin(q.x * 46.0));
                vec3 warm = mix(vec3(1.0, 0.76, 0.46), vec3(0.82, 0.9, 1.0), step(0.86, lr));
                float dayIn = isShop ? 0.2 : 0.07, power = (dayIn + uNight * lit * (isShop ? 1.3 : 0.75 + 0.5 * rnd)) * (1.0 - 0.75 * uNight * (1.0 - lit));
                fEmit = (1.0 - m) * mix(inside * warm, cloth * warm * 0.55, cur * 0.85) * power;
                diffuseColor.rgb = mix(mix(vec3(0.025, 0.032, 0.036), cloth * (0.14 + 0.34 * sunOn), cur), isShop || style > 1.5 && style < 3.5 ? vec3(0.07, 0.072, 0.075) : vec3(0.72, 0.71, 0.68) * (0.55 + 0.45 * sunOn), m);
                fGlass = 1.0 - m; fHgt = 0.0; fMetal = 0.0;
                if (style > 1.5 && style < 2.5) { diffuseColor.rgb = mix(diffuseColor.rgb, wall * 0.5, 0.75 * fGlass); fMetal = 0.82 * fGlass; fEmit *= 0.8; }
                fRough = mix(0.5, 0.035, fGlass);
                fTilt = (vec2(rnd, lr) - 0.5) * 0.022 * fGlass;
              }
            }
            // Far away, or seen nearly edge-on, whole windows get smaller than a pixel. Blend them into the
            // wall's average glow, or each one would blink on and off as the car moves.
            if (ok) { vec2 sz = b - a; fEmit = mix(fEmit, vec3(1.0, 0.8, 0.54) * (sz.x * sz.y / (cw * fh)) * (isShop ? 0.3 : 0.13) * uNight, smoothstep(0.3, 1.1, px)); }
            if (ok && !isShop && style < 4.5 && inBox(p, a, b) < 0.5) { // sills and trims catch the light
              vec2 ta = a - vec2(0.12), tb = b + vec2(0.12); float tr = inBox(p, ta, tb);
              if (style < 0.5 || style > 2.5) { diffuseColor.rgb = mix(diffuseColor.rgb, brick ? vec3(0.6, 0.55, 0.47) : vec3(0.8, 0.78, 0.73) * (0.8 + 0.2 * g1.r), tr * (brick ? step(p.y, a.y) + step(b.y, p.y) : 1.0)); fHgt += tr * 0.02; }
            }
          }
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = fRough > 0.0 ? fRough : roughnessFactor;`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = max(metalnessFactor, fMetal);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          vec2 dh = clamp(vec2(dFdx(fHgt), dFdy(fHgt)), -0.02, 0.02); vec3 gr = sign(det) * (dh.x * r1 + dh.y * r2);
          if (fGlass < 0.5 && abs(det) > 1e-9) normal = normalize(abs(det) * normal - gr);
          normal = normalize(normal + vec3(fTilt, 0.0)); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += fEmit;`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.specularColor = mix(material.specularColor, max(material.specularColor, vec3(0.13)), fGlass);`);
  };
  return m;
}

function instanced(geo, mat, n) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  return mesh;
}

// A roof with a ridge and four slopes, in a 1 by 1 by 1 box.
function hipRoof() {
  const A = [-0.5, 0, -0.5], B = [0.5, 0, -0.5], C = [0.5, 0, 0.5], D = [-0.5, 0, 0.5], E = [-0.2, 1, 0], F = [0.2, 1, 0], pos = [], uv = [];
  const tri = (a, b, c, ax) => { for (const p of [a, b, c]) { pos.push(...p); uv.push((ax ? p[2] : p[0]) * 2, p[1] * 1.1); } };
  tri(D, C, F); tri(D, F, E); tri(B, A, E); tri(B, E, F); tri(A, D, E, 1); tri(C, B, F, 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  return g;
}

export function buildBuildings(root, gen, uniforms, rng) {
  const list = gen.b;
  const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
  const size = new Float32Array(list.length * 3), style = new Float32Array(list.length * 4);
  const mesh = instanced(geo, facadeMaterial(uniforms), list.length);
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), c = new THREE.Color(), UP = THREE.Object3D.DEFAULT_UP;
  const FLOOR = [3.1, 3.2, 3.7, 3.5, 3.3];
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

  // Balconies, ledges, columns, awnings, signs and everything that sits on the roofs.
  const slabs = [], rails = [], tops = [], caps = [], units = [], awnings = [], frames = [], posts = [], fins = [], signList = [], dishes = [], walls = [];
  list.forEach((b, bi) => {
    const faces = [[0, 1, b.w], [0, -1, b.w], [1, 0, b.d], [-1, 0, b.d]];
    const on = (nx, nz, out, along) => ({ x: b.x + nx * ((nx ? b.w : 0) / 2 + out) + (nz ? along : 0), z: b.z + nz * ((nz ? b.d : 0) / 2 + out) + (nx ? along : 0) });
    const slab = (arr, nx, nz, out, along, y, len, h, thick, color, extra = {}) => arr.push({ ...on(nx, nz, out, along), y: LOT_Y + y, w: nx ? thick : len, d: nx ? len : thick, h, nx, nz, color, ...extra });
    if (b.style !== 0 && !b.plain) {
      const cc = b.style === 2 ? 0x8d979e : c.set(b.color).lerp(new THREE.Color(0xffffff), 0.12).getHex();
      for (const [nx, nz, len] of faces) slab(caps, nx, nz, -0.1, 0, b.h - 0.35, len + 0.5, 1.15, 0.45, cc); // parapet
    }
    if (b.h > 9 && !b.portico && !b.plain) {
      for (let k = 0; k < 2 + Math.floor(rng() * 4); k++) units.push({ x: b.x + (rng() - 0.5) * b.w * 0.6, z: b.z + (rng() - 0.5) * b.d * 0.6, y: LOT_Y + b.h, w: 1.6 + rng() * 2.6, d: 1.6 + rng() * 2.6, h: 1 + rng() * 1.6, color: 0x8f9396 });
      if (b.h > 26) { units.push({ x: b.x, z: b.z, y: LOT_Y + b.h, w: b.w * 0.45, d: b.d * 0.4, h: 4.2, color: 0xa7a196 }); dishes.push({ x: b.x + b.w * 0.1, z: b.z, y: LOT_Y + b.h + 4.2, s: 1 + rng() }); }
    }
    if (b.style === 1) {
      const fh = FLOOR[1], start = b.shop ? 4.4 : 0;
      for (let y = start + fh; y < b.h - 1.5; y += fh) for (const [nx, nz, len] of faces) {
        // Split into bays so towers are not one long shelf.
        const bays = bi % 2 ? [[-0.25, 0.4], [0.25, 0.4]] : [[0, 0.92]];
        for (const [o, f] of bays) {
          slab(slabs, nx, nz, 0.7, o * len, y - 0.1, len * f, 0.24, 1.5, 0xd8d1c6);
          slab(rails, nx, nz, 1.4, o * len, y + 0.16, len * f, 0.95, 0.03, 0xffffff);
          slab(tops, nx, nz, 1.4, o * len, y + 1.1, len * f, 0.05, 0.07, 0x55595d);
          for (const e of [-1, 1]) slab(walls, nx, nz, 0.7, (o + (e * f) / 2) * len, y, 0.14, fh - 0.05, 1.4, 0xcdc5b8);
        }
      }
    }
    if (b.style === 3 && b.h > 10 && !b.plain) {
      for (const [nx, nz, len] of faces) { slab(caps, nx, nz, 0.12, 0, 4.4, len + 0.5, 0.42, 0.5, 0xb8ad9b); slab(caps, nx, nz, 0.2, 0, b.h - 1.1, len + 0.8, 0.5, 0.7, 0xb8ad9b); }
    }
    if (b.style === 2) for (const [nx, nz, len] of faces) if ((bi + (nx ? 1 : 0)) % 2) { const n = Math.floor((len - 1) / 1.55); for (let k = 0; k <= n; k += 2) slab(fins, nx, nz, 0.12, (k - n / 2) * 1.55, 0, 0.09, b.h - 0.4, 0.26, 0x9ba3a8); }
    if (b.plain || !b.shop) return;
    for (const [nx, nz, len] of faces) {
      const n = Math.max(1, Math.floor((len - 1) / 3.3));
      for (let k = 0; k <= n; k++) slab(frames, nx, nz, 0.1, (k - n / 2) * 3.3, 0, 0.46, 4.3, 0.3, b.style === 4 ? 0xe9e4da : 0x8b8275); // pilasters
      slab(frames, nx, nz, 0.14, 0, 3.55, len + 0.2, 0.8, 0.3, b.style === 4 ? 0xe9e4da : 0x34363a); // sign band
      for (let k = 0; k < n; k += 2) {
        const al = (k - n / 2 + 0.5) * 3.3 + (n > 1 ? 1.65 : 0); if (Math.abs(al) > len / 2 - 1.7) continue;
        signList.push({ ...on(nx, nz, 0.31, al), y: LOT_Y + 3.95, rot: Math.atan2(nx, nz), id: Math.floor(rng() * SIGN_COUNT) });
        if (b.awning && !b.portico && rng() < 0.75) awnings.push({ ...on(nx, nz, 0.85, al), y: LOT_Y + 3.15, w: 2.9, rot: Math.atan2(nx, nz), color: b.awning });
      }
      if (b.portico) { // deep covered walkway on square columns, like a plaza tower
        slab(caps, nx, nz, 1.3, 0, 4.5, len + 5.2, 0.7, 2.6, 0xa9a194);
        for (let k = 0; k <= Math.floor(len / 5.2); k++) slab(posts, nx, nz, 2.2, (k - Math.floor(len / 5.2) / 2) * 5.2, 0, 0.8, 4.5, 0.8, 0x9b9387);
      }
    }
  });
  const boxGeo = new THREE.BoxGeometry(1, 1, 1); boxGeo.translate(0, 0.5, 0);
  const concrete = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  concrete.onBeforeCompile = (sh) => { // the same weathering as the walls
    sh.uniforms.uGrunge = { value: grunge() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_INSTANCING\nvW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D uGrunge;').replace('#include <color_fragment>', '#include <color_fragment>\n{ vec2 g = vec2(vW.x + vW.z, vW.y); diffuseColor.rgb *= (0.72 + 0.46 * texture2D(uGrunge, g * 0.07).r) * (0.88 + 0.22 * texture2D(uGrunge, g * 0.4).g) * mix(1.0, texture2D(uGrunge, vec2(g.x * 0.09, g.y * 0.02)).b, 0.4); }');
  };
  const fill = (items, mat, shadow = true) => {
    const im = instanced(boxGeo, mat, items.length);
    items.forEach((it, k) => { m.compose(p.set(it.x, it.y, it.z), q.identity(), s.set(it.w, it.h, it.d)); im.setMatrixAt(k, m); im.setColorAt(k, c.set(it.color)); });
    im.count = items.length; im.castShadow = shadow;
    root.add(im);
    return im;
  };
  fill([...slabs, ...caps, ...units, ...frames, ...posts, ...walls], concrete);
  fill([...fins, ...tops], new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.6 }), false);
  fill(rails, new THREE.MeshStandardMaterial({ color: 0x9fb9bd, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.34, depthWrite: false, envMapIntensity: 1.4 }), false);
  // Sloped canvas awnings with a hanging front edge.
  const aw = merge([0, 1].map((k) => { const g = new THREE.PlaneGeometry(1, k ? 0.28 : 1.5, 8, 1); if (k) g.translate(0, -0.14 - 0.0, 0.67); else { g.rotateX(-1.1); g.translate(0, 0.34, 0); } const a = g.attributes.position; for (let i = 0; i < a.count; i++) if (k && a.getY(i) < -0.2) a.setY(i, a.getY(i) + (i % 2) * 0.05); return g.toNonIndexed(); })); aw.computeVertexNormals();
  const awMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide }), awMesh = instanced(aw, awMat, awnings.length);
  awnings.forEach((a, k) => { m.compose(p.set(a.x, a.y, a.z), q.setFromAxisAngle(UP, a.rot), s.set(a.w, 1, 1)); awMesh.setMatrixAt(k, m); awMesh.setColorAt(k, c.set(a.color)); });
  awMesh.count = awnings.length; root.add(awMesh);

  // Shop signs from one painted sheet, lit up at night.
  const sg = new THREE.PlaneGeometry(2.9, 0.62), ids = new Float32Array(signList.length * 2), sMat = new THREE.MeshStandardMaterial({ map: signs(), emissiveMap: signs(), emissive: 0xffffff, emissiveIntensity: 0.05, roughness: 0.5 });
  sMat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (uv + aCell) / vec2(4.0, 8.0); vEmissiveMapUv = vMapUv;'); };
  const sm = new THREE.InstancedMesh(sg, sMat, Math.max(1, signList.length));
  signList.forEach((t, k) => { m.compose(p.set(t.x, t.y, t.z), q.setFromAxisAngle(UP, t.rot), s.set(1, 1, 1)); sm.setMatrixAt(k, m); ids.set([t.id % 4, 7 - Math.floor(t.id / 4)], k * 2); });
  sg.setAttribute('aCell', new THREE.InstancedBufferAttribute(ids, 2)); sm.frustumCulled = false; sm.receiveShadow = true; root.add(sm);

  // Billboards on some of the lower roofs.
  const bGeo = [], bFrame = [], low = list.filter((b) => b.style >= 3 && b.h < 16 && !b.portico);
  low.filter((_, i) => i % 4 === 0).forEach((b, i) => {
    const rot = (Math.abs(b.x) < Math.abs(b.z) ? (b.x > 0 ? -1 : 1) * Math.PI / 2 : b.z > 0 ? Math.PI : 0), y = LOT_Y + b.h + 3.6, g = new THREE.PlaneGeometry(9, 4.5), uv = g.attributes.uv, id = i % 4;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) + (id % 2)) / 2, (uv.getY(k) + 1 - (id >> 1)) / 2);
    g.translate(0, 0, 0.2); g.rotateY(rot); g.translate(b.x, y, b.z); bGeo.push(g);
    for (const part of [box(9.3, 4.8, 0.22, 0, 0, 0.05, 0x2b2e32), ...[-3.4, 0, 3.4].map((x) => box(0.16, 2.6, 0.16, x, -3.1, -0.1, 0x3d4146)), box(9.2, 0.1, 0.8, 0, -2.5, 0.5, 0x3d4146)]) { part.rotateY(rot); part.translate(b.x, y, b.z); bFrame.push(part); }
  });
  const bMat = new THREE.MeshStandardMaterial({ map: billboards(), emissiveMap: billboards(), emissive: 0xffffff, emissiveIntensity: 0.05, roughness: 0.6 });
  if (bGeo.length) { root.add(new THREE.Mesh(merge(bGeo), bMat)); const f = new THREE.Mesh(merge(bFrame), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 })); f.castShadow = true; root.add(f); }
  uniforms.onNight = (n) => { sMat.emissiveIntensity = 0.04 + n * 0.95; bMat.emissiveIntensity = 0.04 + n * 1.25; };

  // Pitched shingle roofs, chimneys, porches and front paths on houses.
  const roofMat = new THREE.MeshStandardMaterial({ map: shingles(), roughness: 0.9 }); roofMat.map.repeat.set(1.6, 1.6);
  const roofs = instanced(hipRoof(), roofMat, gen.roofs.length);
  gen.roofs.forEach((r, k) => { const turn = r.d > r.w; m.compose(p.set(r.x, r.y - 0.05, r.z), q.setFromAxisAngle(UP, turn ? Math.PI / 2 : 0), s.set(turn ? r.d : r.w, r.h, turn ? r.w : r.d)); roofs.setMatrixAt(k, m); roofs.setColorAt(k, c.set(r.color).multiplyScalar(1.5)); });
  roofs.count = gen.roofs.length; root.add(roofs);
  fill([...gen.roofs.map((r) => ({ x: r.x, z: r.z, y: r.y - 0.2, w: r.w, d: r.d, h: 0.18, color: 0xe6e1d6 })), ...gen.roofs.filter((_, i) => i % 2 === 0).map((r) => ({ x: r.x + r.w * 0.22, z: r.z + r.d * 0.12, y: r.y, w: 0.7, d: 0.7, h: r.h * 0.95, color: 0x8a5444 })),
    ...gen.porches.flatMap((o) => { const z = o.z + o.dir * 1.1; return [{ x: o.x, z, y: LOT_Y, w: o.w, d: 2.2, h: 0.22, color: 0xb9b2a6 }, { x: o.x, z, y: LOT_Y + 2.6, w: o.w + 0.4, d: 2.5, h: 0.2, color: 0xe9e4da }, ...[-1, 1].map((e) => ({ x: o.x + e * (o.w / 2 - 0.15), z: o.z + o.dir * 2, y: LOT_Y + 0.2, w: 0.18, d: 0.18, h: 2.45, color: 0xf0ece3 })), { x: o.x, z: o.z + o.dir * 0.04, y: LOT_Y + 0.22, w: 1.02, d: 0.1, h: 2.15, color: 0x5a3527 }, { x: o.x, z: (z + o.edge) / 2, y: LOT_Y - 0.02, w: 1.3, d: Math.abs(o.edge - z), h: 0.05, color: 0xb9b2a6 }]; })], concrete);
  // Rooftop dishes and masts.
  if (dishes.length) { const dg = merge([cyl(0.05, 0.08, 7, 6, 0, 3.5, 0, 0x8c9196), cyl(0.03, 0.03, 4, 5, 0.9, 2, 0.4, 0x8c9196), paint(new THREE.SphereGeometry(0.8, 12, 6, 0, 6.3, 0, 1).rotateX(0.9).translate(-1, 0.9, 0), 0xc9ccd0)]), dm = instanced(dg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }), dishes.length); dishes.forEach((o, k) => { m.compose(p.set(o.x, o.y, o.z), q.identity(), s.setScalar(o.s)); dm.setMatrixAt(k, m); }); root.add(dm); }
  // Grassy mounds in Cedar Hills.
  const mounds = instanced(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x56733a, roughness: 0.95 }), gen.mounds.length);
  gen.mounds.forEach((r, k) => { m.compose(p.set(r.x, LOT_Y - 0.05, r.z), q.identity(), s.set(r.r, r.h, r.r)); mounds.setMatrixAt(k, m); });
  mounds.count = gen.mounds.length; mounds.castShadow = false; root.add(mounds);
}
