// People on the sidewalks: some walk laps around their block, some stand in
// small groups outside shops. Legs and arms swing in the vertex shader, so a
// whole crowd draws in a few calls. When the player's car comes close they hop
// up onto the block, out of reach, and step back once it passes.
import * as THREE from 'three';
import { N, blockRect, BLOCK, SIDEWALK_Y, LOT_Y, districtOfCell } from './city.js';
import { paint, merge, mulberry32, pick } from './util.js';

const SKIN = [0xf1c8a4, 0xe0ac7e, 0xc68a5c, 0x8d5a3b, 0x5e3a26, 0xf6d7bd];
const HAIR = [0x1b1410, 0x3a2516, 0x6b4426, 0xb88a4a, 0xd9c08a, 0x101010, 0x8a3b22];
const TOPS = [0xffffff, 0xf2f2f2, 0x1d1d22, 0xe9d64a, 0xd94b6a, 0x3c7fd1, 0x5fb07a, 0xf08a3c, 0xbfa7e8, 0x9a9da3, 0x2c5f8f];
const BOTTOMS = [0x2b3a55, 0x3c4f6e, 0x1d1d22, 0x6d7d55, 0xd9cdb6, 0x8a6f50, 0x4f5f78];
const SHOES = [0xf4f4f4, 0x1d1d22, 0x8a6f50, 0xe94b4b];
const OFF = 2.2; // sidewalk center line, outside the block edge
const PER = 4 * (BLOCK + 2 * OFF);
const uTime = { value: 0 };

function capsule(r, len, x, y, z, color, part) {
  const g = new THREE.CapsuleGeometry(r, len, 3, 8);
  g.translate(x, y, z);
  paint(g, color);
  const a = new Float32Array(g.attributes.position.count).fill(part);
  g.setAttribute('aPart', new THREE.BufferAttribute(a, 1));
  return g;
}
function shape(g, color, part) {
  paint(g, color);
  g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1));
  return g;
}

// One outfit and body: aPart marks 0 body, 1 and 2 legs, 3 and 4 arms.
function personGeo(rng) {
  const female = rng() < 0.5, skin = pick(rng, SKIN), hair = pick(rng, HAIR);
  const top = pick(rng, TOPS), bottom = pick(rng, BOTTOMS), shoes = pick(rng, SHOES);
  const shorts = rng() < 0.5, sleeve = pick(rng, ['tank', 'tee', 'tee', 'long']);
  const sw = female ? 0.2 : 0.235, hw = female ? 0.12 : 0.105, tall = female ? 0.96 : 1.02;
  const p = [];
  for (const [side, part] of [[1, 1], [-1, 2]]) {
    const x = side * hw;
    p.push(capsule(0.085, 0.34, x, 0.72, 0, bottom, part));
    p.push(capsule(0.068, 0.36, x, 0.3, 0, shorts ? skin : bottom, part));
    p.push(shape(new THREE.BoxGeometry(0.12, 0.09, 0.27).translate(x, 0.045, 0.04), shoes, part));
  }
  p.push(capsule(0.16, 0.12, 0, 0.98, 0, bottom, 0).scale(1.0, 1, 0.75));
  const torso = capsule(0.17, 0.36, 0, 1.24, 0, top, 0); torso.scale(sw / 0.17, 1, 0.68);
  p.push(torso);
  if (female) p.push(shape(new THREE.SphereGeometry(0.085, 8, 6).scale(1.6, 0.8, 0.9).translate(0, 1.32, 0.08), top, 0));
  p.push(capsule(0.05, 0.08, 0, 1.52, 0, skin, 0));
  p.push(shape(new THREE.SphereGeometry(0.115, 12, 10).scale(0.95, 1.08, 1).translate(0, 1.66, 0.01), skin, 0));
  const hairStyle = rng();
  if (hairStyle < 0.2) {
    p.push(shape(new THREE.SphereGeometry(0.125, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.68, 0), pick(rng, [0xd9342b, 0x1d1d22, 0xf4f4f4, 0xff6fb0, 0x3c7fd1]), 0));
    p.push(shape(new THREE.BoxGeometry(0.2, 0.02, 0.14).translate(0, 1.7, 0.15), 0x1d1d22, 0));
  } else {
    p.push(shape(new THREE.SphereGeometry(0.122, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55).translate(0, 1.67, -0.01), hair, 0));
    if (female && hairStyle < 0.75) p.push(shape(new THREE.BoxGeometry(0.22, 0.32, 0.08).translate(0, 1.5, -0.09), hair, 0));
  }
  if (rng() < 0.3) p.push(shape(new THREE.BoxGeometry(0.2, 0.045, 0.04).translate(0, 1.68, 0.115), 0x111111, 0)); // sunglasses
  for (const [side, part] of [[1, 3], [-1, 4]]) {
    const x = side * (sw + 0.005);
    p.push(shape(new THREE.SphereGeometry(0.075, 8, 6).translate(x - side * 0.01, 1.42, 0), sleeve === 'tank' ? skin : top, part));
    p.push(capsule(0.052, 0.24, x, 1.3, 0, sleeve === 'tank' ? skin : top, part));
    p.push(capsule(0.045, 0.22, x, 0.98, 0.02, sleeve === 'long' ? top : skin, part));
    p.push(shape(new THREE.SphereGeometry(0.05, 6, 5).translate(x, 0.82, 0.03), skin, part));
  }
  const g = merge(p);
  g.scale(tall, tall, tall);
  return g;
}

// Swing legs from the hip and arms from the shoulder; bob a little while walking.
function patch(shader, withNormal) {
  shader.uniforms.uTime = uTime;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      attribute float aPart; attribute vec2 aAnim; uniform float uTime;
      vec2 pedSwing() {
        float ph = uTime * 7.5 + aAnim.x, wk = aAnim.y;
        if (aPart > 0.5 && aPart < 2.5) return vec2(sin(ph) * 0.5 * wk * (aPart < 1.5 ? 1.0 : -1.0), 0.9);
        if (aPart > 2.5) return vec2(-sin(ph) * 0.42 * wk * (aPart < 3.5 ? 1.0 : -1.0) + (1.0 - wk) * 0.04 * sin(uTime * 1.3 + aAnim.x), 1.42);
        return vec2(0.0, 0.0);
      }`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        vec2 sw = pedSwing(); float c = cos(sw.x), s = sin(sw.x), yy = transformed.y - sw.y;
        transformed.yz = vec2(sw.y + yy * c - transformed.z * s, yy * s + transformed.z * c);
        transformed.y += abs(sin(uTime * 7.5 + aAnim.x)) * 0.035 * aAnim.y;
      }`);
  if (withNormal) {
    shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      { vec2 sw = pedSwing(); float c = cos(sw.x), s = sin(sw.x); objectNormal.yz = vec2(objectNormal.y * c - objectNormal.z * s, objectNormal.y * s + objectNormal.z * c); }`);
  }
}

export class Pedestrians {
  constructor(scene, count = 80, variants = 14) {
    const rng = mulberry32(4242);
    this.peds = [];
    this.meshes = [];
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
    mat.onBeforeCompile = (sh) => patch(sh, true);
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = (sh) => patch(sh, false);
    const perVariant = Math.ceil(count / variants);
    for (let v = 0; v < variants; v++) {
      const geo = personGeo(rng);
      const anim = new THREE.InstancedBufferAttribute(new Float32Array(perVariant * 2), 2);
      anim.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aAnim', anim);
      const mesh = new THREE.InstancedMesh(geo, mat, perVariant);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.customDepthMaterial = depth;
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      this.meshes.push({ mesh, anim });
    }
    for (let k = 0; k < count; k++) {
      const v = k % variants, slot = this.meshes[v].mesh.count++;
      // Standers gather on busier streets (downtown and the beach strip).
      const stand = rng() < 0.12; // about a third of people end up in small standing groups
      // Most people are out on the busy streets of Downtown and Sunbay Strip.
      let i, j;
      do { i = Math.floor(rng() * N); j = Math.floor(rng() * N); } while ([0, 3].includes(districtOfCell(i, j)) && rng() < 0.75);
      const p = { v, slot, b: blockRect(i, j), s: rng() * PER, dir: rng() < 0.5 ? 1 : -1, speed: 1.1 + rng() * 0.5,
        out: 0, hold: 0, phase: rng() * 10, stand, face: rng() * Math.PI * 2 };
      this.peds.push(p);
      // Put a friend or two next to each stander so they read as a group chatting.
      if (stand && k + 1 < count) {
        const friends = 1 + Math.floor(rng() * 2);
        for (let f = 0; f < friends && k + 1 < count; f++) {
          k++;
          const fv = k % variants, fslot = this.meshes[fv].mesh.count++;
          this.peds.push({ ...p, v: fv, slot: fslot, s: p.s + (f + 1) * 0.9, phase: rng() * 10, face: p.face + Math.PI * (0.7 + f * 0.6) });
        }
      }
    }
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.pos = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1);
    this.time = 0;
  }

  // Position on the loop around the block, plus the inward direction toward the block.
  at(p, s, o) {
    const b = p.b, w = BLOCK + 2 * OFF;
    s = ((s % PER) + PER) % PER;
    const x0 = b.x0 - OFF, z0 = b.z0 - OFF;
    if (s < w) { o.x = x0 + s; o.z = z0; o.ix = 0; o.iz = 1; o.h = Math.PI / 2; }
    else if (s < 2 * w) { o.x = x0 + w; o.z = z0 + (s - w); o.ix = -1; o.iz = 0; o.h = 0; }
    else if (s < 3 * w) { o.x = x0 + w - (s - 2 * w); o.z = z0 + w; o.ix = 0; o.iz = -1; o.h = -Math.PI / 2; }
    else { o.x = x0; o.z = z0 + w - (s - 3 * w); o.ix = 1; o.iz = 0; o.h = Math.PI; }
    return o;
  }

  update(dt, player) {
    this.time += dt;
    uTime.value = this.time;
    const o = {};
    const moving = Math.abs(player.speed) > 1.5;
    const reach = 8 + Math.abs(player.speed) * 0.3; // faster car, earlier hop
    for (const p of this.peds) {
      this.at(p, p.s, o);
      // Standers wait on the inner half of the sidewalk, near the shop fronts.
      const inner = p.stand ? 1.3 : 0;
      o.x += o.ix * inner; o.z += o.iz * inner;
      const dx = o.x - player.x, dz = o.z - player.z, near = dx * dx + dz * dz;
      if ((near < reach * reach && moving) || near < 25) p.hold = 1.2;
      else p.hold -= dt;
      const want = p.hold > 0 ? 1 : 0;
      p.out += (want - p.out) * Math.min(1, dt * (want ? 9 : 2.5));
      const walking = !p.stand && want === 0 && p.out < 0.02;
      if (walking) p.s += p.dir * p.speed * dt;
      // Hop inward: from the sidewalk to just inside the block edge, out of the car's reach.
      const hopDist = 2.8 - inner;
      const lift = Math.sin(Math.min(1, p.out) * Math.PI) * 0.55;
      this.pos.set(o.x + o.ix * hopDist * p.out, SIDEWALK_Y + (LOT_Y - SIDEWALK_Y) * p.out + lift, o.z + o.iz * hopDist * p.out);
      const heading = p.out > 0.3 ? Math.atan2(-dx, -dz) : p.stand ? p.face : o.h + (p.dir < 0 ? Math.PI : 0);
      this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, heading);
      this.m4.compose(this.pos, this.q, this.one);
      const { mesh, anim } = this.meshes[p.v];
      mesh.setMatrixAt(p.slot, this.m4);
      anim.setXY(p.slot, p.phase, walking ? 1 : 0);
    }
    for (const { mesh, anim } of this.meshes) { mesh.instanceMatrix.needsUpdate = true; anim.needsUpdate = true; }
  }
}
