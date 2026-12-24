// วัสดุและแสงแบบภาพวาด: แสงเป็นขั้น เงาอมฟ้า ผิวมีรอยพู่กัน
import * as THREE from 'three/webgpu';
import { rng } from './layout.js';
import {
  attribute, color, float, fog, mix, normalLocal, positionLocal, positionWorld,
  rangeFogFactor, sin, smoothstep, texture, time, uniform, varying, vec2, vec3, vertexColor,
} from 'three/tsl';

const C = hex => new THREE.Color(hex);

// ค่าที่เปลี่ยนตามช่วงเวลาของวัน ใช้ร่วมกันทุก shader
export const U = {
  sunDir: uniform(new THREE.Vector3(0.5, 0.7, 0.3)),
  unlit: uniform(C('#ffffff')), fog: uniform(C('#cfe6ee')),
  skyTop: uniform(C('#2f86d6')), skyLow: uniform(C('#bfe6f2')),
  cloudLit: uniform(C('#ffffff')), cloudShade: uniform(C('#9dbbdd')),
  sunGlow: uniform(C('#fff3c8')), night: uniform(0), wind: uniform(1),
};

// night = ความสว่างของไฟหน้าต่างและโคม
export const TIMES = [
  { id: 'morning', name: 'เช้า', dir: [0.75, 0.42, 0.35], sun: '#ffeccb', sunI: 2.5, sky: '#d8dcf4', ground: '#c2ac8e', hemi: 1.75, unlit: '#f6f4ea', fog: '#d8ebea', top: '#4a9de0', low: '#dff0e6', lit: '#fffaf0', shade: '#a9c4e0', glow: '#fff0c4', night: 0 },
  { id: 'noon', name: 'กลางวัน', dir: [0.42, 0.78, 0.4], sun: '#fff6dc', sunI: 2.75, sky: '#d2daf7', ground: '#bfae92', hemi: 1.75, unlit: '#ffffff', fog: '#c2e2f0', top: '#1f78d1', low: '#b4e2f4', lit: '#ffffff', shade: '#93b7e0', glow: '#fffbe2', night: 0 },
  { id: 'evening', name: 'เย็น', dir: [-0.8, 0.3, 0.3], sun: '#ffb566', sunI: 2.7, sky: '#c7a8d8', ground: '#a07a58', hemi: 1.35, unlit: '#ffd0a0', fog: '#f6c69c', top: '#5a72b8', low: '#ffc88c', lit: '#ffdcae', shade: '#c58aa0', glow: '#ffdf9a', night: 0.55 },
  { id: 'night', name: 'กลางคืน', dir: [-0.4, 0.7, -0.35], sun: '#9fbcff', sunI: 0.75, sky: '#5a78c8', ground: '#2c3a58', hemi: 0.95, unlit: '#3d5488', fog: '#1d2f5c', top: '#0c1a44', low: '#2c4a80', lit: '#6f8cc4', shade: '#2b3f74', glow: '#cfe0ff', night: 1 },
];

export const sun = new THREE.DirectionalLight('#ffffff', 2.7);
export const hemi = new THREE.HemisphereLight('#ffffff', '#ffffff', 1.5);

const cur = {}, tmp = C('#000');
/** เกลี่ยแสงทั้งฉากไปหาช่วงเวลาที่กำหนด k = 1 คือเปลี่ยนทันที */
export function blendTime(t, k) {
  const mixC = (c, hex) => c.lerp(tmp.set(hex), k);
  mixC(sun.color, t.sun); mixC(hemi.color, t.sky); mixC(hemi.groundColor, t.ground);
  mixC(U.unlit.value, t.unlit); mixC(U.fog.value, t.fog); mixC(U.skyTop.value, t.top); mixC(U.skyLow.value, t.low);
  mixC(U.cloudLit.value, t.lit); mixC(U.cloudShade.value, t.shade); mixC(U.sunGlow.value, t.glow);
  sun.intensity += (t.sunI - sun.intensity) * k;
  hemi.intensity += (t.hemi - hemi.intensity) * k;
  U.night.value += (t.night - U.night.value) * k;
  cur.dir ??= new THREE.Vector3(...t.dir);
  U.sunDir.value.copy(cur.dir.lerp(new THREE.Vector3(...t.dir), k)).normalize();
}

// ขั้นแสง 3 ระดับ ขอบนุ่มเล็กน้อย
const ramp = new Uint8Array(64);
for (let i = 0; i < 64; i++) {
  const s = (a, b) => { const t = Math.min(1, Math.max(0, (i / 63 - a) / (b - a))); return t * t * (3 - 2 * t); };
  ramp[i] = 255 * (0.04 + 0.5 * s(0.5, 0.56) + 0.46 * s(0.68, 0.76));
}
export const gradientMap = new THREE.DataTexture(ramp, 64, 1, THREE.RedFormat);
gradientMap.minFilter = gradientMap.magFilter = THREE.LinearFilter;
gradientMap.needsUpdate = true;

// noise ที่อบไว้เป็น texture ต่อขอบได้ เร็วกว่าคำนวณสดทุกพิกเซลมาก
const NS = 128, nd = new Uint8Array(NS * NS), nr = rng(8), acc = new Float32Array(NS * NS);
for (const [f, a] of [[8, 0.55], [16, 0.3], [32, 0.15]]) {
  const g = Float32Array.from({ length: f * f }, () => nr()), at = (x, y) => g[(y % f) * f + (x % f)], ease = t => t * t * (3 - 2 * t);
  for (let y = 0; y < NS; y++) for (let x = 0; x < NS; x++) {
    const u = x / NS * f, v = y / NS * f, i = Math.floor(u), j = Math.floor(v), s = ease(u - i), t = ease(v - j);
    acc[y * NS + x] += a * ((at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t);
  }
}
for (let i = 0; i < nd.length; i++) nd[i] = Math.min(255, Math.max(0, (acc[i] - 0.5) * 1.7 + 0.5) * 255);
const noiseTex = new THREE.DataTexture(nd, NS, NS, THREE.RedFormat);
noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.needsUpdate = true;
/** ค่า -1..1 โดย p นับเป็นช่อง noise เหมือน mx_noise_float */
export const blot = (p, lod) => { const t = texture(noiseTex, p.div(8)); return (lod === undefined ? t : t.level(lod)).r.mul(2).sub(1); };

// แสงโคมยามค่ำ คิดที่จุดยอดแทนการใช้ไฟจุดจริง
const LAMPS = [[7, 2, 12], [13, 3, 60], [0, 11, -77], [25, 2, 17.5], [31, 2, 28.5], [20, 2, -37.5], [-3.4, 4.5, 33], [-3, 4.5, 1], [-3.4, 4.5, -20], [0, 5, -56]];
export const lampLight = () => varying(LAMPS.reduce((s, l) => { const d = positionWorld.sub(vec3(...l)); return s.add(float(1).div(d.dot(d).mul(0.09).add(1))); }, float(0)).min(1.3)).mul(U.night).mul(vec3(1.0, 0.62, 0.28));

// รอยสีน้ำสองขนาด ทำให้สีพื้นไม่แบน
export const brush = (scale = 1, amount = 0.12) =>
{
  const p = positionWorld, q = vec2(p.x.add(p.y.mul(0.7)), p.z.add(p.y.mul(0.9)));
  return blot(q.mul(0.55 * scale)).mul(amount * 0.8).add(blot(q.mul(3.1 * scale)).mul(amount * 0.5)).add(1);
};

export function paintMaterial({ amount = 0.12, scale = 1, sway = 0 } = {}) {
  const m = new THREE.MeshToonNodeMaterial({ gradientMap, side: THREE.DoubleSide });
  m.colorNode = vertexColor().rgb.mul(brush(scale, amount));
  m.emissiveNode = vertexColor().rgb.mul(lampLight());
  if (sway) m.positionNode = positionLocal.add(windAt(positionLocal, attribute('uv').y.mul(sway)));
  return m;
}

/** ลมพัดเป็นคลื่นข้ามทุ่ง */
export function windAt(p, strength) {
  const wave = sin(time.mul(1.5).add(p.x.mul(0.22)).add(p.z.mul(0.16)));
  const flutter = sin(time.mul(4.1).add(p.x.mul(1.9)).add(p.z.mul(1.3)));
  const s = wave.mul(0.75).add(0.35).add(flutter.mul(0.22)).mul(strength).mul(U.wind);
  return vec3(s, s.abs().mul(-0.22), s.mul(0.45));
}

/** ผิวตัวละคร: สีเรียบกว่าฉาก และรับแสงนุ่มกว่า */
export function characterMaterial(hex) {
  const m = new THREE.MeshToonNodeMaterial({ gradientMap });
  m.colorNode = (hex ? color(hex) : vertexColor().rgb).mul(blot(positionLocal.xy.add(positionLocal.z).mul(22)).mul(0.05).add(1));
  m.emissiveNode = (hex ? color(hex) : vertexColor().rgb).mul(lampLight());
  return m;
}

/** เส้นขอบแบบภาพวาดเซล: พลิกด้านในแล้วขยายตามแนวตั้งฉาก */
export function outline(mesh, width = 0.008, hex = '#3a2620') {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
  m.colorNode = color(hex).mul(U.unlit);
  m.positionNode = positionLocal.add(normalLocal.mul(width));
  const o = new THREE.Mesh(mesh.geometry, m);
  o.castShadow = false;
  mesh.add(o);
  return mesh;
}

/** แสงไฟหน้าต่างและโคม สว่างขึ้นเมื่อมืด */
export function glowMaterial() {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  const day = vertexColor().rgb.mul(U.unlit).mul(0.82);
  m.colorNode = mix(day, vertexColor().rgb.mul(vec3(1.5, 1.02, 0.55)), smoothstep(0.2, 0.9, U.night));
  return m;
}

export const sceneFog = () => fog(U.fog, rangeFogFactor(float(55), float(330)).mul(0.82));
