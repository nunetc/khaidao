// ภูมิประเทศ หญ้า ต้นไม้ น้ำ ท้องฟ้า และทิวเขา
import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, cameraPosition, color, cos, dot, float, floor, hash, instanceIndex, length, max, mix, mod,
  mx_noise_float, normalize, positionLocal, positionWorld, pow, sin, smoothstep, step, texture, time,
  transformNormalToView, uniform, uv, varying, vec2, vec3,
} from 'three/tsl';
import { CAMPHOR, EGGS, FRIENDS, PADDIES, PLACES, RAIL_Z, WATER_Y, WORLD, clamp, fbm, noise, paddyInset, riverDist, riverZ, rng, roadEdge, smooth, terrain } from './layout.js';
import { U, blot, brush, gradientMap, lampLight, windAt } from './paint.js';
import { houseDist } from './village.js';

const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mixTo = (a, b, t) => { for (let i = 0; i < 3; i++) a[i] += (b[i] - a[i]) * t; };
const G = Object.fromEntries(Object.entries({ grass: '#86b84a', deep: '#5f9e3f', warm: '#b7cc5c', forest: '#5c9a45', dirt: '#d9c196', dirt2: '#c2a678', yard: '#d6c49c', mud: '#77734a', dike: '#93b150', stone: '#969b86', gravel: '#a79f93', court: '#d8d0b8' }).map(([k, v]) => [k, rgb(v)]));

/** สีพื้นและความหนาแน่นหญ้า ใช้ทั้งพื้นดิน หญ้า และแผนที่ */
function groundAt(x, z, out) {
  const n = fbm(x * 0.09, z * 0.09), f = noise(x * 1.3, z * 1.3), d = Math.hypot(x, z);
  const c = [...G.grass];
  mixTo(c, G.deep, smooth(0.5, 0.72, n)); mixTo(c, G.warm, smooth(0.42, 0.24, n) * 0.8 + (n < 0.42 ? smooth(0.42, 0.24, n) * 0 : 0));
  mixTo(c, G.forest, smooth(80, 100, d) * 0.85);
  let grass = 1;
  const cover = (col, k) => { if (k > 0) { mixTo(c, col, k); grass *= 1 - k; } };
  const hd = houseDist(x, z);
  if (hd < 4) cover(G.yard, smooth(3.2, 1.3, hd + f * 1.6) * 0.95);
  const inset = paddyInset(x, z);
  if (inset > -1.2) { mixTo(c, G.dike, 0.6 * smooth(-1.2, -0.2, inset)); grass *= 1 - 0.45 * smooth(-1.2, -0.1, inset); cover(G.mud, smooth(0, 0.4, inset)); }
  const re = roadEdge(x, z) + (f - 0.5) * 0.7;
  if (re < 0.6) {
    const k = smooth(0.35, -0.35, re);
    const col = [...G.dirt]; mixTo(col, G.dirt2, smooth(0.45, 0.75, noise(x * 0.8 + 9, z * 0.8)) * 0.7);
    cover(col, k);
  }
  const rd = riverDist(x, z);
  if (rd < 4) cover(G.stone, smooth(3.5, 2.3, rd + (f - 0.5) * 0.8));
  const r = Math.abs(z - RAIL_Z);
  if (r < 2.6 && Math.abs(x) < 98) cover(G.gravel, smooth(2.3, 1.6, r + (f - 0.5) * 0.5));
  const court = Math.hypot(x, z + 78);
  if (court < 11) cover(G.court, smooth(10, 8, court + f));
  if (Math.abs(x) < 2.2 && z < -50 && z > -67) cover(G.court, 1);
  if (Math.hypot(x - CAMPHOR.x, z - CAMPHOR.z) < 7) mixTo(c, G.forest, 0.5);
  out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; out[3] = grass * 255;
}

const N = 300, TEX = 768;
export function bakeGround() {
  const data = new Uint8Array(TEX * TEX * 4), px = [0, 0, 0, 0];
  for (let j = 0; j < TEX; j++) for (let i = 0; i < TEX; i++) {
    groundAt(((i + 0.5) / TEX - 0.5) * WORLD, ((j + 0.5) / TEX - 0.5) * WORLD, px);
    data.set(px, (j * TEX + i) * 4);
  }
  const map = new THREE.DataTexture(data, TEX, TEX);
  map.colorSpace = THREE.SRGBColorSpace; map.minFilter = map.magFilter = THREE.LinearFilter; map.needsUpdate = true;

  const M = N + 1, h = new Float32Array(M * M), half = new Uint16Array(M * M);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) half[j * M + i] = THREE.DataUtils.toHalfFloat(h[j * M + i] = terrain((i / N - 0.5) * WORLD, (j / N - 0.5) * WORLD));
  const height = new THREE.DataTexture(half, M, M, THREE.RedFormat, THREE.HalfFloatType);
  height.minFilter = height.magFilter = THREE.LinearFilter; height.needsUpdate = true;
  return { data, size: TEX, map, height, h, M };
}

const cloudShade = (p, lod) => mix(float(0.74), float(1), smoothstep(-0.12, 0.16, blot(vec2(p.x.add(time.mul(1.6)), p.z.add(time.mul(0.5))).mul(0.021), lod).mul(0.7)));

export function makeTerrain(ground) {
  const { M, h } = ground, pos = new Float32Array(M * M * 3), nor = new Float32Array(M * M * 3), idx = [], s = WORLD / N;
  const H = (i, j) => h[clamp(j, 0, N) * M + clamp(i, 0, N)];
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const k = (j * M + i) * 3;
    pos.set([(i / N - 0.5) * WORLD, H(i, j), (j / N - 0.5) * WORLD], k);
    const n = new THREE.Vector3(H(i - 1, j) - H(i + 1, j), 2 * s, H(i, j - 1) - H(i, j + 1)).normalize();
    nor.set([n.x, n.y, n.z], k);
    if (i < N && j < N) { const a = j * M + i; idx.push(a, a + M, a + 1, a + 1, a + M, a + M + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx);
  const m = new THREE.MeshToonNodeMaterial({ gradientMap });
  const t = texture(ground.map, positionWorld.xz.div(WORLD).add(0.5)).rgb;
  m.colorNode = t.mul(brush(0.8, 0.13)).mul(cloudShade(positionWorld));
  m.emissiveNode = t.mul(lampLight());
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  return mesh;
}

function tuft(blades, seed, spread = 0.16, lean = 0.28, width = 0.032) {
  const r = rng(seed), pos = [], uvs = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const a = r() * 6.28, ox = (r() - 0.5) * 2 * spread, oz = (r() - 0.5) * 2 * spread, h = 0.65 + r() * 0.5, l = (0.3 + r()) * lean, w = width * (0.8 + r() * 0.5);
    const cx = Math.cos(a), sz = Math.sin(a), i = pos.length / 3;
    for (const [t, k] of [[0, 1], [0.5, 0.75], [1, 0]]) for (const s of k ? [-1, 1] : [0]) {
      pos.push(ox + cx * s * w * k - sz * l * t * t, h * t, oz + sz * s * w * k + cx * l * t * t); uvs.push(s * 0.5 + 0.5, t);
    }
    idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2, i + 2, i + 3, i + 4);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx);
  return g;
}

export const dogAt = uniform(new THREE.Vector3());
const grassCentre = uniform(new THREE.Vector2());

/** หญ้าเป็นผืนที่เลื่อนตามไข่ดาว สูงต่ำและสีอ่านจากพื้นดินโดยตรง */
export function makeGrass(ground, grid = 190, area = 46) {
  const geo = tuft(5, 5); geo.instanceCount = grid * grid;
  const m = new THREE.MeshToonNodeMaterial({ gradientMap, side: THREE.DoubleSide });
  const id = float(instanceIndex), cell = vec2(mod(id, grid), floor(id.div(grid)));
  const sp = area / grid;
  const rnd = hash(instanceIndex), rnd2 = hash(instanceIndex.add(7919)), rnd3 = hash(instanceIndex.add(104729));
  const base = cell.add(vec2(rnd, rnd2)).mul(sp);
  const w = base.add(floor(grassCentre.sub(base).div(area).add(0.5)).mul(area));
  const st = w.div(WORLD).add(0.5);
  const g = texture(ground.map, st).level(0), h = texture(ground.height, st.mul(N / (N + 1)).add(0.5 / (N + 1))).level(0).r;
  const fade = float(1).sub(smoothstep(area * 0.33, area * 0.49, length(w.sub(grassCentre))));
  const clump = mx_noise_float(w.mul(0.42)).mul(0.5).add(0.95);
  const size = smoothstep(0.3, 0.95, g.a).mul(fade).mul(rnd3.mul(0.24).add(0.17)).mul(clump);
  const a = rnd2.mul(6.283), c = cos(a), s = sin(a), p = positionLocal, t = uv().y;
  const spread = max(size, step(0.001, size).mul(0.2)).mul(1.15);
  const local = vec3(p.x.mul(c).sub(p.z.mul(s)).mul(spread), p.y.mul(size), p.x.mul(s).add(p.z.mul(c)).mul(spread));
  const root = vec3(w.x, h.sub(0.02), w.y);
  // หญ้าลู่ออกเมื่อไข่ดาวเดินผ่าน
  const away = w.sub(dogAt.xz), dist = length(away), near = float(1).sub(smoothstep(0.12, 0.62, dist)).mul(step(h.sub(dogAt.y).abs(), 0.5));
  const push = away.div(max(dist, 0.01)).mul(near).mul(t).mul(0.2);
  m.positionNode = root.add(local.mul(vec3(1, float(1).sub(near.mul(0.6)), 1))).add(windAt(root, t.mul(t).mul(size).mul(0.42))).add(vec3(push.x, 0, push.y));
  m.normalNode = transformNormalToView(vec3(0, 1, 0));
  const tone = varying(g.rgb), shine = varying(rnd3);
  m.colorNode = mix(tone.mul(0.8), tone.mul(1.16).add(vec3(0.035, 0.04, 0)), t).mul(shine.mul(0.16).add(0.92)).mul(varying(cloudShade(root, 0)));
  m.emissiveNode = tone.mul(t.mul(0.5).add(0.6)).mul(lampLight());
  const mesh = new THREE.Mesh(geo, m);
  mesh.frustumCulled = false; mesh.receiveShadow = true;
  mesh.userData.follow = (x, z) => grassCentre.value.set(x, z);
  return mesh;
}

export function makeRice() {
  const r = rng(12), spots = [];
  for (const p of PADDIES) for (let x = -p.hx + 0.7; x < p.hx - 0.4; x += 0.52) for (let z = -p.hz + 0.7; z < p.hz - 0.4; z += 0.46) spots.push([p.x + x + (r() - 0.5) * 0.1, p.z + z + (r() - 0.5) * 0.12]);
  const m = new THREE.MeshToonNodeMaterial({ gradientMap, side: THREE.DoubleSide }), t = uv().y;
  m.positionNode = positionLocal.add(windAt(positionLocal, t.mul(t).mul(0.16)));
  m.normalNode = transformNormalToView(vec3(0, 1, 0));
  m.colorNode = mix(color('#5f9a3a'), color('#c3dc62'), t).mul(varying(cloudShade(positionWorld, 0)));
  const geo = tuft(9, 8, 0.1, 0.34, 0.022); geo.instanceCount = spots.length;
  const mesh = new THREE.InstancedMesh(geo, m, spots.length), o = new THREE.Object3D();
  spots.forEach(([x, z], i) => { o.position.set(x, -0.34, z); o.rotation.y = r() * 6; o.scale.set(1, 0.6 + r() * 0.16, 1); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
  mesh.receiveShadow = true; mesh.frustumCulled = false;
  return mesh;
}

export function makeFlowers() {
  const r = rng(31), spots = [], cols = ['#ffffff', '#ffe066', '#ff9fb8', '#b9a2f0', '#ff8a5c'], px = [0, 0, 0, 0];
  for (let k = 0; k < 9000 && spots.length < 1500; k++) {
    const x = (r() - 0.5) * 176, z = (r() - 0.5) * 176;
    if (noise(x * 0.13 + 50, z * 0.13) < 0.56 || Math.hypot(x, z) > 92) continue;
    groundAt(x, z, px); if (px[3] < 200) continue;
    spots.push([x, z, cols[Math.floor(noise(x * 0.09 + 80, z * 0.09 + 30) * 9 + r()) % 5]]);
  }
  const pos = [], nor = [], idx = [];
  const face = (cx, cy, cz, rad, col) => { const i = pos.length / 3; pos.push(cx, cy + 0.012, cz); nor.push(...col); for (let k = 0; k <= 10; k++) { const a = k / 10 * 6.283, q = rad * (k % 2 ? 1 : 0.55); pos.push(cx + Math.cos(a) * q, cy, cz + Math.sin(a) * q); nor.push(...col); if (k) idx.push(i, i + k + 1, i + k); } };
  const stem = (x0, x1, y) => { const i = pos.length / 3; pos.push(x0 - 0.008, 0, 0, x0 + 0.008, 0, 0, x1, y, 0); nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0); idx.push(i, i + 1, i + 2); };
  stem(0, 0, 0.36); stem(0, 0.1, 0.27); face(0, 0.36, 0, 0.075, [1, 0, 0]); face(0.1, 0.27, 0, 0.06, [1, 0, 0]); face(0, 0.372, 0, 0.026, [0, 0, 1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('kind', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  const inst = new Float32Array(spots.length * 3), c = new THREE.Color(); spots.forEach((s, i) => c.set(s[2]).toArray(inst, i * 3));
  g.setAttribute('petal', new THREE.InstancedBufferAttribute(inst, 3));
  const m = new THREE.MeshToonNodeMaterial({ gradientMap, side: THREE.DoubleSide }), k = attribute('kind');
  m.colorNode = attribute('petal').mul(k.x).add(color('#5b9440').mul(k.y)).add(color('#f7b32e').mul(k.z));
  m.normalNode = transformNormalToView(vec3(0, 1, 0));
  m.positionNode = positionLocal.add(windAt(positionLocal, 0.03));
  const mesh = new THREE.InstancedMesh(g, m, spots.length), o = new THREE.Object3D();
  spots.forEach(([x, z], i) => { o.position.set(x, terrain(x, z) - 0.03, z); o.rotation.y = r() * 6; o.scale.setScalar(0.9 + r() * 0.6); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
  mesh.frustumCulled = false; mesh.receiveShadow = true;
  return mesh;
}

// ---- ต้นไม้พุ่มฟูแบบฉากวาด ----
function leafTexture() {
  const S = 256, c = new OffscreenCanvas(S, S), g = c.getContext('2d'), r = rng(4);
  for (let i = 0; i < 95; i++) {
    const a = r() * 6.283, q = Math.sqrt(r()) * 92, l = 15 + r() * 13, v = 150 + r() * 105;
    g.save(); g.translate(128 + Math.cos(a) * q, 128 + Math.sin(a) * q); g.rotate(a + (r() - 0.5) * 1.6);
    g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * 0.62, l, 0); g.quadraticCurveTo(0, l * 0.62, -l, 0); g.fill(); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  return t;
}

function leafMaterial(tex, shade, mid, lit) {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.45 });
  const dir = attribute('sph'), solid = attribute('solid'), t = texture(tex, uv());
  const lum = mix(t.r, float(0.72), solid);
  const l = dot(normalize(dir), U.sunDir).mul(0.42).add(0.42).add(lum.sub(0.8).mul(0.55)).add(blot(positionWorld.xy.add(positionWorld.z).mul(0.9)).mul(0.07));
  const base = mix(mix(color(shade), color(mid), smoothstep(0.3, 0.42, l)), color(lit), smoothstep(0.6, 0.74, l));
  m.colorNode = base.mul(lum.mul(0.3).add(0.76)).mul(U.unlit);
  const nearCam = smoothstep(1.2, 2.6, length(positionWorld.sub(cameraPosition)));
  m.opacityNode = max(t.a, solid).mul(nearCam);
  m.positionNode = positionLocal.add(windAt(positionLocal, attribute('flex').mul(0.16)));
  return m;
}

// blobs: [x, y, z, rx, ry] คือก้อนใบไม้แต่ละก้อน
function foliage(blobs, cards, seed) {
  const r = rng(seed), pos = [], uvs = [], sph = [], solid = [], flex = [], idx = [];
  const mid = blobs.reduce((a, b) => [a[0] + b[0] / blobs.length, a[1] + b[1] / blobs.length, a[2] + b[2] / blobs.length], [0, 0, 0]);
  const core = new THREE.IcosahedronGeometry(1, 1), cp = core.attributes.position;
  for (const [x, y, z, rx, ry] of blobs) {
    const i0 = pos.length / 3;
    const out = (dx, dy, dz) => { const q = new THREE.Vector3(x + dx * rx - mid[0], y + dy * ry - mid[1], z + dz * rx - mid[2]).normalize(); return new THREE.Vector3(dx, dy, dz).multiplyScalar(0.72).addScaledVector(q, 0.5).normalize(); };
    for (let i = 0; i < cp.count; i++) { const d = [cp.getX(i), cp.getY(i), cp.getZ(i)]; pos.push(x + d[0] * rx * 0.86, y + d[1] * ry * 0.86, z + d[2] * rx * 0.86); uvs.push(0.5, 0.5); sph.push(...out(...d)); solid.push(1); flex.push(0.3); idx.push(i0 + i); }
    for (let c = 0; c < cards; c++) {
      const a = r() * 6.283, cy = r() * 1.7 - 0.7, q = Math.sqrt(Math.max(0, 1 - cy * cy)), d = new THREE.Vector3(Math.cos(a) * q, cy, Math.sin(a) * q);
      const f = d.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.1)).normalize();
      const ux = new THREE.Vector3(0, 1, 0).cross(f).normalize(), vy = f.clone().cross(ux), s = rx * (0.42 + r() * 0.22), k = 0.9 + r() * 0.14, i = pos.length / 3, o = out(d.x, d.y, d.z), tw = r() * 6.28;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const cu = u * Math.cos(tw) - v * Math.sin(tw), cv = u * Math.sin(tw) + v * Math.cos(tw);
        pos.push(x + d.x * rx * k + (ux.x * cu + vy.x * cv) * s, y + d.y * ry * k + (ux.y * cu + vy.y * cv) * s, z + d.z * rx * k + (ux.z * cu + vy.z * cv) * s);
        uvs.push(u / 2 + 0.5, v / 2 + 0.5); sph.push(o.x, o.y, o.z); solid.push(0); flex.push(1);
      }
      idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a, n] of [['position', pos, 3], ['uv', uvs, 2], ['sph', sph, 3], ['normal', sph, 3], ['solid', solid, 1], ['flex', flex, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  g.setIndex(idx);
  return g;
}

function trunkGeometry(h, r0, branches, seed) {
  const r = rng(seed), parts = [], curve = (pts, a, b) => { // ท่อเรียวปลาย
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(c, 7, 1, 8), p = g.attributes.position, q = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { const t = Math.floor(i / 9) / 7; c.getPointAt(t, q); const k = a + (b - a) * Math.pow(t, 0.7); p.setXYZ(i, q.x + (p.getX(i) - q.x) * k, q.y + (p.getY(i) - q.y) * k, q.z + (p.getZ(i) - q.z) * k); }
    parts.push(g);
  };
  curve([[0, -0.4, 0], [0.04 * h, h * 0.3, 0.02 * h], [-0.02 * h, h * 0.65, 0], [0, h, 0]], r0, r0 * 0.45);
  for (let i = 0; i < branches; i++) { const a = i / branches * 6.283 + r(), y = h * (0.45 + r() * 0.3), l = h * 0.42; curve([[0, y, 0], [Math.cos(a) * l * 0.5, y + l * 0.35, Math.sin(a) * l * 0.5], [Math.cos(a) * l, y + l * 0.85, Math.sin(a) * l]], r0 * 0.45, r0 * 0.15); }
  const pos = [], nor = [], col = [], idx = [], c = new THREE.Color('#7a5c42'), d = new THREE.Color('#5a4336');
  for (const g of parts) { const b = pos.length / 3; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) col.push(...c.clone().lerp(d, r() * 0.6 + (g.attributes.position.getY(i) < 0.4 ? 0.3 : 0)).toArray()); for (const i of g.index.array) idx.push(b + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}

function treeSpots() {
  const r = rng(2024), out = [], keep = [...PLACES, ...EGGS, ...FRIENDS];
  for (let k = 0; k < 14000 && out.length < 560; k++) {
    const x = (r() - 0.5) * 236, z = (r() - 0.5) * 236, d = Math.hypot(x, z);
    if (d > 134) continue;
    const slope = Math.hypot(x, z + 80), hill = d > 84 || (slope > 11 && slope < 28);
    const chance = hill ? 0.6 : noise(x * 0.06 + 3, z * 0.06 + 60) > 0.6 ? 0.14 : 0.012;
    if (r() > chance) continue;
    if (roadEdge(x, z) < 2.8 || paddyInset(x, z) > -3 || houseDist(x, z) < 4 || riverDist(x, z) < 5.5 || Math.abs(z - RAIL_Z) < 6) continue;
    if (slope < 11 || (Math.abs(x) < 5 && z < -42) || (Math.abs(x) < 22 && z > 68 && z < 90) || Math.hypot(x - CAMPHOR.x, z - CAMPHOR.z) < 13) continue;
    if (Math.abs(x) < 3 && z > -46 || keep.some(p => Math.hypot(p.x - x, p.z - z) < 3.5)) continue;
    if (out.some(t => Math.hypot(t.x - x, t.z - z) < (hill ? 3.6 : 5))) continue;
    const cedar = hill && noise(x * 0.05 + 11, z * 0.05 + 70) > 0.5;
    out.push({ x, z, kind: cedar ? 3 : Math.floor(r() * 3), s: (hill ? 1.05 : 0.85) + r() * 0.45, a: r(), t: r() });
  }
  return out;
}

export function makeTrees(paint) {
  const group = new THREE.Group(), tex = leafTexture(), spots = treeSpots(), colliders = [];
  const kinds = [
    { blobs: [[0, 4.9, 0, 1.75, 1.45], [1.35, 4.0, 0.5, 1.3, 1.05], [-1.3, 4.1, -0.3, 1.35, 1.1], [0.2, 3.9, -1.25, 1.2, 1.0], [-0.3, 3.8, 1.3, 1.2, 1.0], [0.6, 6.0, -0.1, 1.05, 0.9]], h: 4.2, r: 0.24, c: ['#2f6b45', '#5d9f42', '#a9cf55'] },
    { blobs: [[0, 4.2, 0, 1.9, 1.3], [1.7, 3.5, -0.3, 1.25, 0.9], [-1.6, 3.6, 0.6, 1.3, 0.95], [0, 3.3, 1.5, 1.1, 0.85], [0.3, 5.2, 0.2, 1.2, 0.85]], h: 3.5, r: 0.2, c: ['#377848', '#72b048', '#c3dc62'] },
    { blobs: [[0, 6.4, 0, 1.35, 1.5], [0.7, 5.1, 0.6, 1.3, 1.2], [-0.8, 5.0, -0.4, 1.35, 1.25], [0.1, 4.0, -0.9, 1.15, 0.95], [-0.2, 3.9, 0.95, 1.1, 0.9]], h: 5, r: 0.23, c: ['#2a6248', '#4c9147', '#94c458'] },
    { blobs: [[0, 2.5, 0, 1.45, 0.95], [0, 3.8, 0, 1.25, 1.0], [0, 5.1, 0, 1.02, 1.0], [0, 6.4, 0, 0.78, 0.95], [0, 7.6, 0, 0.5, 0.9]], h: 5, r: 0.2, c: ['#1f5148', '#3b7a4c', '#74a855'] },
  ];
  const o = new THREE.Object3D(), c = new THREE.Color();
  const put = (blobs, cards, k, list) => {
    k.leaf ??= foliage(blobs, cards, 50); k.mat ??= leafMaterial(tex, ...k.c); k.trunk ??= trunkGeometry(k.h, k.r, k.branches ?? 3, 9);
    const leaves = new THREE.InstancedMesh(k.leaf, k.mat, list.length), trunk = new THREE.InstancedMesh(k.trunk, paint, list.length);
    list.forEach((t, i) => {
      o.position.set(t.x, terrain(t.x, t.z), t.z); o.scale.set(t.s * (0.9 + t.a * 0.25), t.s * (0.9 + t.t * 0.3), t.s * (0.9 + t.a * 0.25)); o.updateMatrix();
      leaves.setMatrixAt(i, o.matrix); trunk.setMatrixAt(i, o.matrix);
      leaves.setColorAt(i, c.setRGB(0.88 + t.t * 0.2, 0.92 + t.a * 0.12, 0.86 + t.a * 0.16));
    });
    leaves.castShadow = trunk.castShadow = list.some(t => Math.hypot(t.x, t.z) < 100); // ป่าไกลไม่ต้องทอดเงา
    leaves.computeBoundingSphere(); trunk.computeBoundingSphere();
    group.add(leaves, trunk);
  };
  // แบ่งเป็นช่อง ให้ตัดส่วนที่อยู่นอกจอได้
  kinds.forEach((k, i) => {
    const cells = new Map();
    for (const t of spots) if (t.kind === i) { const c = `${Math.floor((t.x + 120) / 60)},${Math.floor((t.z + 120) / 60)}`; if (!cells.has(c)) cells.set(c, []); cells.get(c).push(t); }
    for (const list of cells.values()) put(k.blobs, 30, k, list);
  });
  for (const t of spots) if (Math.hypot(t.x, t.z) < 91) colliders.push({ x: t.x, z: t.z, r: 0.32 * t.s, top: terrain(t.x, t.z) + 6 });

  // ต้นการบูรยักษ์
  const big = [], r = rng(99);
  for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283, q = 6 + r() * 2.4; big.push([Math.cos(a) * q, 9.5 + r() * 3, Math.sin(a) * q, 3.2 + r() * 0.9, 2.4 + r() * 0.5]); }
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + 0.4, q = 3.6 + r(); big.push([Math.cos(a) * q, 13.4 + r() * 1.6, Math.sin(a) * q, 3.3, 2.6]); }
  big.push([0, 16.6, 0, 3.6, 2.7], [0, 12, 0, 4.2, 3]);
  put(big, 85, { h: 12, r: 2.0, branches: 8, c: ['#2b6844', '#549a42', '#a3cc52'] }, [{ x: CAMPHOR.x, z: CAMPHOR.z, s: 1, a: 0.4, t: 0.33 }]);
  return { group, colliders };
}

export function makeSunflowers(b) {
  const r = rng(6), colliders = [];
  for (let x = -17; x <= 17; x += 1.05) for (let z = 72.5; z <= 86; z += 1.1) {
    const px = x + (r() - 0.5) * 0.5, pz = z + (r() - 0.5) * 0.5;
    if (Math.abs(px) < 3 || Math.hypot(px, pz) > 91 || EGGS.some(e => Math.hypot(e.x - px, e.z - pz) < 1.6)) continue;
    const h = 1.35 + r() * 0.65;
    b.at(px, terrain(px, pz), pz, 180 + (r() - 0.5) * 50, () => {
      b.cyl(0.035, 0.028, h, 0, 0, 0, '#5f9440', { seg: 5 });
      for (let i = 0; i < 3; i++) b.ball(0.2, 0.025, 0.12, (i % 2 ? 1 : -1) * 0.17, h * (0.3 + i * 0.18), 0, '#5f9c42', { rz: (i % 2 ? 1 : -1) * 25, seg: 6 });
      for (let k = 0; k < 2; k++) for (let i = 0; i < 8; i++) { const a = (i + k * 0.5) / 8 * 360, q = a * Math.PI / 180; b.ball(0.13, 0.062, 0.015, Math.cos(q) * 0.2, h + 0.05 + Math.sin(q) * 0.2, 0.07 - k * 0.025, k ? '#ffbe33' : '#ffe04f', { rz: a, seg: 5 }); }
      b.ball(0.14, 0.14, 0.05, 0, h + 0.05, 0.08, '#6b4226', { seg: 10 });
    });
  }
  return colliders;
}

export function makeWater() {
  const group = new THREE.Group();
  const viewUp = normalize(cameraPosition.sub(positionWorld)).y, sky = mix(U.skyLow, U.skyTop, 0.35);
  const river = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const p = positionWorld, off = abs(p.z.sub(sin(p.x.mul(0.05)).mul(5).sub(10)));
  const flow = p.x.sub(time.mul(0.9)), streak = blot(vec2(flow.mul(0.5), p.z.mul(2.6))), fine = blot(vec2(flow.mul(1.7).add(9), p.z.mul(5)));
  const foam = smoothstep(2.0, 2.75, off.add(mx_noise_float(vec3(p.x.mul(1.4), p.z.mul(1.4), time.mul(0.5))).mul(0.55)));
  river.colorNode = mix(mix(color('#2f8c94'), color('#6cc3b4'), smoothstep(0.6, 2.4, off)).mul(U.unlit), sky, pow(float(1).sub(viewUp), 1.6).mul(0.65))
    .add(smoothstep(0.3, 0.36, streak.add(fine.mul(0.35))).mul(0.42).mul(U.cloudLit)).add(foam.mul(0.4).mul(U.cloudLit));
  river.opacityNode = float(0.8);
  const pos = [], idx = [];
  for (let i = 0; i <= 160; i++) { const x = -120 + i * 1.5, z = riverZ(x); pos.push(x, WATER_Y, z - 4.4, x, WATER_Y, z + 4.4); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  group.add(new THREE.Mesh(g, river));

  const paddy = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const rip = mx_noise_float(vec3(p.x.mul(0.8), p.z.mul(1.1), time.mul(0.45)));
  paddy.colorNode = mix(sky, U.cloudLit, smoothstep(0.12, 0.3, rip).mul(0.55)).mul(mix(float(0.72), float(1), float(1).sub(viewUp)));
  paddy.opacityNode = mix(float(0.5), float(0.88), float(1).sub(viewUp));
  for (const f of PADDIES) { const m = new THREE.Mesh(new THREE.PlaneGeometry(f.hx * 2 - 0.1, f.hz * 2 - 0.1).rotateX(-Math.PI / 2), paddy); m.position.set(f.x, -0.17, f.z); group.add(m); }
  return group;
}

// ---- ท้องฟ้า เมฆก้อนใหญ่ และทิวเขา ----
function cloudTexture(seed, tall) {
  const W = 1024, H = 640, c = new OffscreenCanvas(W, H), g = c.getContext('2d'), r = rng(seed), puffs = [];
  const base = H - 90, towers = tall ? 5 : 4;
  for (let t = 0; t < towers; t++) {
    const cx = W * (0.24 + 0.52 * (t + 0.5) / towers) + (r() - 0.5) * 50, top = (tall ? 0.95 : 0.5) * (H - 210) * (1 - Math.abs(t - (towers - 1) / 2) / towers * 1.15) * (0.75 + r() * 0.35);
    for (let i = 0; i < (tall ? 46 : 28); i++) { const u = r(), R = 34 + (1 - u) * 34 + r() * 26; puffs.push([cx + (r() - 0.5) * (110 + (1 - u) * 190), base - u * top, R]); }
  }
  for (let i = 0; i < 46; i++) puffs.push([W * (0.13 + 0.74 * r()), base - r() * 40, 26 + r() * 34]);
  puffs.sort((a, b) => a[1] - b[1]);
  const dot = (x, y, R, k) => {
    const d = g.createRadialGradient(x - R * 0.35, y - R * 0.45, R * 0.1, x, y, R), v = q => `rgb(${q | 0},${q | 0},${q | 0})`;
    d.addColorStop(0, v(255 * k)); d.addColorStop(0.6, v(246 * k)); d.addColorStop(0.9, v(232 * k)); d.addColorStop(1, v(212 * k));
    g.fillStyle = d; g.beginPath(); g.arc(x, y, R, 0, 6.3); g.fill();
  };
  for (const [x, y, R] of puffs) {
    const k = 0.66 + 0.34 * clamp((base - y) / (H * 0.42), 0, 1);
    for (let i = 0; i < 9; i++) { const a = -Math.PI * (r() * 1.1 - 0.05); dot(x + Math.cos(a) * R * 0.82, y + Math.sin(a) * R * 0.82, R * (0.22 + r() * 0.26), k); }
    dot(x, y, R, k);
  }
  g.globalCompositeOperation = 'destination-out';
  const f = g.createLinearGradient(0, base - 40, 0, base + 55); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = f; g.fillRect(0, base - 40, W, H);
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

export function makeSky() {
  const group = new THREE.Group(), clouds = new THREE.Group();
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  const d = normalize(positionLocal), glow = max(dot(d, U.sunDir), 0);
  const grad = mix(U.skyLow, U.skyTop, smoothstep(-0.02, 0.62, d.y.add(mx_noise_float(d.mul(3)).mul(0.03))));
  const cirrus = smoothstep(0.1, 0.55, mx_noise_float(vec2(d.x.div(d.y.add(0.25)).mul(1.3).add(time.mul(0.004)), d.z.div(d.y.add(0.25)).mul(4.5)))).mul(smoothstep(0.15, 0.5, d.y)).mul(0.3);
  m.colorNode = mix(grad, U.cloudLit, cirrus).add(U.sunGlow.mul(pow(glow, 24).mul(0.22).add(smoothstep(0.9988, 0.9992, glow).mul(0.9))));
  group.add(new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), m));

  const r = rng(17), stars = [];
  for (let i = 0; i < 900; i++) { const a = r() * 6.283, y = 0.06 + r() * 0.94, q = Math.sqrt(1 - y * y); stars.push(Math.cos(a) * q * 850, y * 850, Math.sin(a) * q * 850); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(stars, 3));
  const sm = new THREE.PointsNodeMaterial({ transparent: true, depthWrite: false, fog: false }); sm.colorNode = vec3(1, 0.97, 0.88); sm.opacityNode = smoothstep(0.6, 1, U.night).mul(0.9);
  group.add(new THREE.Points(sg, sm));

  const texs = [cloudTexture(3, true), cloudTexture(8, true), cloudTexture(21, false), cloudTexture(34, false)];
  const list = [[0.1, 1, 0, 1.25], [0.62, 0, 2, 0.75], [1.15, 0, 3, 0.8], [1.75, 1, 1, 1.1], [2.5, 0, 2, 0.9], [3.05, 1, 0, 1.0], [3.7, 0, 3, 0.85], [4.3, 1, 1, 1.2], [4.95, 0, 2, 0.7], [5.6, 1, 0, 1.05]];
  for (const [a, kind, ti, s] of list) {
    const cm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false }), t = texture(texs[ti]);
    const haze = smoothstep(0.05, 0.5, uv().y);
    cm.colorNode = mix(mix(U.skyLow, mix(U.cloudShade, U.cloudLit, smoothstep(0.5, 0.95, t.r)), haze.mul(0.45).add(0.55)), U.cloudLit, 0.04);
    cm.opacityNode = t.a.mul(0.97);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(520 * s, 325 * s), cm), R = 720 - kind * 30;
    mesh.position.set(Math.sin(a + Math.PI) * R, 118 + s * 52, Math.cos(a + Math.PI) * R); mesh.lookAt(0, mesh.position.y, 0);
    mesh.renderOrder = 1; clouds.add(mesh);
  }
  group.add(clouds);

  // ทิวเขาซ้อนชั้น ยิ่งไกลยิ่งกลืนกับฟ้า
  [[560, 130, '#7fa9c4', 0.62, 5], [430, 88, '#5f96a0', 0.42, 9], [310, 56, '#4f8f6c', 0.24, 14]].forEach(([R, H, hex, k, f], li) => {
    const pos = [], hs = [], idx = [], seg = 360;
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * 6.283185, nx = Math.cos(a) * f * 0.5 + 30 + li * 9, nz = Math.sin(a) * f * 0.5 + 30;
      const y = H * (0.3 + 0.95 * fbm(nx, nz)) + noise(nx * 9, nz * 9) * H * 0.06 + (li === 2 ? noise(i * 0.9, 3) * 3.5 : 0);
      pos.push(Math.sin(a) * R, -14, Math.cos(a) * R, Math.sin(a) * R, y, Math.cos(a) * R); hs.push(0, 1);
      if (i) { const q = i * 2; idx.push(q - 2, q - 1, q, q, q - 1, q + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('top', new THREE.Float32BufferAttribute(hs, 1)); g.setIndex(idx);
    const mm = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false });
    const blot = mx_noise_float(positionWorld.mul(vec3(0.035, 0.06, 0.035))).mul(0.16).add(mx_noise_float(positionWorld.mul(0.16)).mul(0.07)).add(1);
    mm.colorNode = mix(color(hex).mul(blot).mul(U.unlit), U.fog, float(1).sub(attribute('top')).mul(0.55).add(k).min(0.92));
    group.add(new THREE.Mesh(g, mm));
  });
  group.traverse(o => { o.frustumCulled = false; });
  return { group, update(t) { clouds.rotation.y = t * 0.0012; } };
}
