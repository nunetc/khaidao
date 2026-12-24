// สิ่งมีชีวิตและของที่ขยับได้: ชาวบ้าน แมว ไก่ รถไฟ ไม้กั้น ปลาคาร์ป กังหัน ไข่ และละอองต่าง ๆ
import * as THREE from 'three/webgpu';
import { attribute, color, float, length, positionLocal, sin, smoothstep, texture, time, uv, vec3, vertexColor } from 'three/tsl';
import { EGGS, FRIENDS, RAIL_Z, clamp, rng, terrain } from './layout.js';
import { angleTo, trainAt } from './logic.js';
import { Builder } from './builder.js';
import { U, characterMaterial, gradientMap, outline } from './paint.js';

const skin = '#f7cda8', DARK = '#3a2a28';
function sculpt(fn, { line = 0.01, glow } = {}) {
  const b = new Builder(3, Infinity); fn(b);
  const m = characterMaterial(); m.side = THREE.DoubleSide;
  const g = b.build(m, glow);
  if (line) for (const c of [...g.children]) if (c.material === m) outline(c, line);
  return g;
}

function person(id) {
  const kid = id === 'mio', old = id === 'hana', g = new THREE.Group();
  const cloth = { hana: '#7d6aa8', ken: '#4f79ab', mio: '#fbf7ec', eki: '#2f4468' }[id], leg = { hana: '#5d4d80', ken: '#6c6350', mio: skin, eki: '#263755' }[id];
  const H = kid ? 0.78 : 1;
  g.add(sculpt(b => {
    for (const s of [1, -1]) { b.cyl(0.075, 0.09, 0.5, s * 0.1, 0.06, 0, leg); b.ball(0.085, 0.06, 0.14, s * 0.1, 0.05, 0.04, id === 'ken' ? '#3f6b55' : kid ? '#c9473c' : DARK); }
    if (old) b.cyl(0.24, 0.19, 0.62, 0, 0.2, 0, cloth, { seg: 16 });
    else if (kid) b.cyl(0.25, 0.14, 0.32, 0, 0.42, 0, '#31507f', { seg: 16 });
    b.cyl(0.19, 0.145, 0.56, 0, 0.56, 0, cloth, { seg: 16 }); b.ball(0.165, 0.09, 0.13, 0, 1.1, 0, cloth);
    if (old) { b.cyl(0.2, 0.18, 0.42, 0, 0.5, 0.035, '#fff4dd', { seg: 16 }); b.ball(0.05, 0.05, 0.03, 0.09, 0.75, 0.2, '#f08aa0'); }
    if (kid) { b.box(0.3, 0.36, 0.17, 0, 0.7, -0.22, '#d8402f'); b.box(0.31, 0.2, 0.18, 0, 0.88, -0.225, '#c23327'); b.box(0.14, 0.12, 0.03, 0, 0.98, 0.14, '#d8402f'); }
    if (id === 'eki') for (let i = 0; i < 3; i++) b.ball(0.02, 0.02, 0.015, 0, 0.75 + i * 0.13, 0.185 - i * 0.012, '#f2c14a');
    if (id === 'ken') b.box(0.5, 0.12, 0.05, 0, 1.05, 0.1, '#fffaf0', { rz: 4 });
  }));
  const head = new THREE.Group(); head.position.y = 1.32; g.add(head);
  head.add(sculpt(b => {
    b.ball(0.185, 0.195, 0.18, 0, 0, 0, skin, { seg: 20, shade: 0.06 }); b.cyl(0.055, 0.055, 0.12, 0, -0.26, 0, skin);
    const hair = { hana: '#d9d6d2', ken: '#5b5350', mio: '#4a3129', eki: '#3a3436' }[id];
    b.ball(0.198, 0.19, 0.19, 0, 0.045, -0.035, hair, { seg: 18 });
    if (old) b.ball(0.09, 0.08, 0.08, 0, 0.23, -0.07, hair);
    if (kid) for (const s of [1, -1]) { b.ball(0.06, 0.13, 0.06, s * 0.2, -0.1, -0.02, hair); b.ball(0.035, 0.03, 0.035, s * 0.19, 0.0, -0.02, '#d8402f'); }
    if (kid) { b.ball(0.2, 0.13, 0.2, 0, 0.11, -0.01, '#ffd23f', { seg: 18 }); b.cyl(0.29, 0.27, 0.025, 0, 0.1, 0, '#ffc928', { seg: 22 }); }
    if (id === 'ken') { b.cyl(0.38, 0.05, 0.2, 0, 0.1, 0, '#e2c273', { seg: 20 }); }
    if (id === 'eki') { b.cyl(0.2, 0.215, 0.11, 0, 0.1, 0, '#2f4468', { seg: 20 }); b.box(0.24, 0.02, 0.13, 0, 0.1, 0.2, '#1d2a42'); b.ball(0.025, 0.025, 0.01, 0, 0.16, 0.215, '#f2c14a'); }
  }));
  head.add(sculpt(b => {
    for (const s of [1, -1]) {
      if (old) b.box(0.05, 0.012, 0.01, s * 0.068, 0.005, 0.176, DARK, { rz: s * -12 });
      else { b.ball(0.02, kid ? 0.034 : 0.026, 0.01, s * 0.068, 0.0, 0.17, DARK, { seg: 10 }); b.ball(0.007, 0.009, 0.006, s * 0.068 + 0.006, 0.012, 0.18, '#ffffff', { seg: 6 }); }
      b.box(0.05, 0.01, 0.01, s * 0.068, 0.055, 0.172, DARK, { rz: s * -8 }); b.ball(0.035, 0.022, 0.008, s * 0.105, -0.05, 0.15, '#f2a08c', { seg: 10, ry: s * 32 });
    }
    b.ball(0.014, 0.014, 0.02, 0, -0.03, 0.182, '#eab08a', { seg: 8 });
    for (let i = -2; i <= 2; i++) b.ball(0.011, 0.007, 0.006, i * 0.014, -0.082 + i * i * 0.0022, 0.166, '#a84f45', { seg: 6 });
  }, { line: 0 }));
  const arms = [1, -1].map(s => {
    const a = new THREE.Group(); a.position.set(s * 0.175, 1.09, 0); g.add(a);
    a.add(sculpt(b => { b.cyl(0.065, 0.06, 0.36, 0, -0.38, 0, cloth); b.ball(0.05, 0.055, 0.05, 0, -0.42, 0, skin); }, { line: 0.008 })); a.rotation.z = s * 0.14;
    return a;
  });
  g.scale.setScalar(H * 1.12);
  return { g, update(t, near, talk) {
    head.rotation.z = Math.sin(t * 0.9) * 0.05; head.rotation.x = near ? 0.28 : 0;
    arms[0].rotation.x = talk ? -0.9 - Math.sin(t * 6) * 0.15 : Math.sin(t * 1.3) * 0.05; arms[1].rotation.x = near && !talk ? -2.4 : -Math.sin(t * 1.3) * 0.05;
    arms[1].rotation.z = near && !talk ? -0.35 + Math.sin(t * 9) * 0.25 : -0.14;
    g.scale.y = H * 1.12 * (1 + Math.sin(t * 2) * 0.006);
  } };
}

function cat() {
  const g = new THREE.Group(), O = '#eba04a', S = '#c97428', W = '#fff6e8';
  g.add(sculpt(b => {
    b.ball(0.15, 0.2, 0.17, 0, 0.19, -0.05, O); b.ball(0.11, 0.16, 0.09, 0, 0.23, 0.07, W);
    for (const s of [1, -1]) { b.cyl(0.04, 0.045, 0.22, s * 0.055, 0.02, 0.12, O); b.ball(0.045, 0.03, 0.06, s * 0.055, 0.03, 0.15, W); b.ball(0.07, 0.06, 0.1, s * 0.12, 0.06, 0.02, O); }
    for (let i = 0; i < 3; i++) b.ball(0.14, 0.018, 0.1, 0, 0.17 + i * 0.07, -0.125 + i * 0.012, S);
  }, { line: 0.007 }));
  const head = new THREE.Group(); head.position.set(0, 0.45, 0.06); g.add(head);
  head.add(sculpt(b => {
    b.ball(0.135, 0.115, 0.115, 0, 0, 0, O, { seg: 18 }); b.ball(0.06, 0.04, 0.045, 0, -0.04, 0.09, W);
    for (const s of [1, -1]) b.cyl(0.05, 0.005, 0.1, s * 0.08, 0.07, 0, O, { seg: 5, rz: -s * 14 });
    for (const x of [-0.035, 0, 0.035]) b.ball(0.01, 0.035, 0.03, x, 0.095, 0.045, S);
  }, { line: 0.007 }));
  head.add(sculpt(b => { for (const s of [1, -1]) { b.ball(0.022, 0.024, 0.01, s * 0.055, 0.01, 0.103, '#b9d158'); b.ball(0.007, 0.022, 0.006, s * 0.056, 0.01, 0.111, DARK); for (const k of [-1, 1]) b.box(0.1, 0.003, 0.003, s * 0.12, -0.035 + k * 0.012, 0.09, '#fffaf0', { rz: s * k * 8 }); } b.ball(0.012, 0.009, 0.008, 0, -0.022, 0.134, '#e88a86'); }, { line: 0 }));
  const tail = new THREE.Group(); tail.position.set(0.05, 0.07, -0.2); g.add(tail);
  tail.add(sculpt(b => { for (let i = 0; i < 9; i++) b.ball(0.035, 0.035, 0.035, Math.sin(i * 0.35) * 0.12, i * 0.045, -0.05 - Math.sin(i * 0.3) * 0.05, i % 3 === 2 ? S : O, { seg: 8 }); }, { line: 0.006 }));
  g.scale.setScalar(1.15);
  return { g, update(t) { tail.rotation.z = Math.sin(t * 1.6) * 0.3; head.rotation.z = Math.sin(t * 0.6) * 0.1; } };
}

function hen(white) {
  const g = new THREE.Group(), body = white ? '#fffaf0' : '#b9652f', wing = white ? '#efe6d6' : '#8d4a24';
  g.add(sculpt(b => {
    b.ball(0.15, 0.14, 0.19, 0, 0.25, 0, body, { seg: 14 }); b.ball(0.08, 0.13, 0.08, 0, 0.4, 0.13, body); b.ball(0.07, 0.07, 0.07, 0, 0.5, 0.15, body);
    b.ball(0.07, 0.13, 0.1, 0, 0.36, -0.19, wing, { rx: -35 }); for (const s of [1, -1]) { b.ball(0.035, 0.08, 0.13, s * 0.14, 0.26, -0.02, wing); b.cyl(0.012, 0.012, 0.15, s * 0.055, 0, 0.0, '#eaa53a', { seg: 5 }); b.ball(0.035, 0.01, 0.045, s * 0.055, 0.01, 0.02, '#eaa53a', { seg: 6 }); }
    for (let i = 0; i < 3; i++) b.ball(0.014, 0.035, 0.026, 0, 0.575 - Math.abs(i - 1) * 0.008, 0.115 + i * 0.035, '#e0402f', { seg: 7 });
    b.ball(0.014, 0.03, 0.014, 0, 0.445, 0.215, '#e0402f', { seg: 6 }); b.cyl(0.022, 0.003, 0.055, 0, 0.465, 0.235, '#f2b134', { rx: 90, seg: 6 }); for (const s of [1, -1]) b.ball(0.01, 0.012, 0.01, s * 0.058, 0.515, 0.185, DARK, { seg: 6 });
  }, { line: 0.007 }));
  return g;
}

function train(paint, glow) {
  return sculpt(b => {
    const L = 12.4;
    b.box(L, 1.25, 2.5, 0, 0.75, 0, '#c9452f'); b.box(L, 1.35, 2.5, 0, 2.0, 0, '#fbeccb', { shade: 0.05 }); b.box(L + 0.05, 0.1, 2.54, 0, 1.95, 0, '#fffaf0');
    for (let i = 0; i < 5; i++) b.box(L - 0.1 - i * 0.12, 0.09, 2.5 - i * i * 0.13, 0, 3.35 + i * 0.09, 0, '#8d9aa0'); for (const x of [-3, 0, 3]) b.box(1.3, 0.25, 1.1, x, 3.78, 0, '#7d8a90');
    for (const s of [1, -1]) {
      for (let i = 0; i < 7; i++) b.box(1.0, 0.85, 0.03, -3.9 + i * 1.3, 2.2, s * 1.255, '#ffeebb', { glow: true });
      for (const x of [-5.3, 5.3]) { b.box(0.95, 2.2, 0.04, x, 0.95, s * 1.255, '#e9d8b2'); b.box(0.6, 0.8, 0.05, x, 2.2, s * 1.265, '#ffeebb', { glow: true }); }
      for (const z of [-0.75, 0.75]) b.box(0.03, 0.9, 0.85, s * (L / 2 + 0.01), 2.2, z, '#cfe9ef', { glow: true }); b.box(0.04, 2.0, 0.6, s * (L / 2 + 0.01), 1.0, 0, '#d9c79e');
      for (const z of [-0.85, 0.85]) b.cyl(0.14, 0.14, 0.08, s * (L / 2 + 0.03), 1.35, z, '#fff3c8', { rz: 90, glow: true, seg: 14 });
      b.box(0.05, 0.28, 0.9, s * (L / 2 + 0.02), 3.12, 0, '#fffaf0', { glow: true }); b.box(0.5, 0.3, 2.2, s * (L / 2 - 0.1), 0.45, 0, '#4b4a50');
      for (const x of [-4.6, -3.4, 3.4, 4.6]) b.cyl(0.4, 0.4, 0.14, x, 0.5, s * 0.56, '#4b4a50', { rx: 90, seg: 16 });
    }
    b.box(L - 1, 0.4, 1.8, 0, 0.4, 0, '#4b4a50');
  }, { line: 0, glow });
}

/** ละอองสี่เหลี่ยมหันหากล้อง ใช้กับฝุ่น น้ำกระเซ็น หิ่งห้อย และดอกไม้ไฟ */
export class Particles {
  constructor(max, additive) {
    const g = new THREE.PlaneGeometry(1, 1), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
    if (additive) m.blending = THREE.AdditiveBlending;
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.tint.setUsage(THREE.DynamicDrawUsage); g.setAttribute('tint', this.tint);
    const d = length(uv().sub(0.5)).mul(2), t = attribute('tint');
    m.colorNode = additive ? t.rgb.mul(1.6) : t.rgb.mul(U.unlit);
    m.opacityNode = (additive ? smoothstep(1, 0, d).pow(1.7) : smoothstep(1, 0.75, d)).mul(t.a);
    this.mesh = new THREE.InstancedMesh(g, m, max); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.count = 0;
    this.list = []; this.max = max; this.o = new THREE.Object3D(); this.c = new THREE.Color();
  }
  emit(p) { if (this.list.length < this.max) this.list.push({ vx: 0, vy: 0, vz: 0, g: 0, drag: 0, size: 0.1, life: 1, age: 0, hex: '#ffffff', alpha: 1, ...p }); }
  update(dt, camera) {
    const L = this.list; let n = 0;
    for (const p of L) {
      p.age += dt; if (p.age >= p.life) continue;
      const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k - p.g * dt; p.vz *= k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rgb ??= this.c.set(p.hex).toArray();
      const u = p.age / p.life, s = p.size * (p.grow ? 0.5 + u * p.grow : 1);
      this.o.position.set(p.x, p.y, p.z); this.o.quaternion.copy(camera.quaternion); this.o.scale.set(s, s, s); this.o.updateMatrix();
      this.mesh.setMatrixAt(n, this.o.matrix); this.tint.setXYZW(n, ...p.rgb, p.alpha * Math.min(1, u * 8) * (1 - u) * (p.twinkle ? 0.55 + 0.45 * Math.sin(p.age * p.twinkle) : 1));
      L[n++] = p;
    }
    L.length = n; this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; this.tint.needsUpdate = true;
  }
}

export function makeActors(scene, paint, glow) {
  const people = FRIENDS.map(f => {
    const a = f.id === 'tora' ? cat() : person(f.id);
    a.g.position.set(f.x, terrain(f.x, f.z) + (f.y ?? 0), f.z); a.home = a.g.rotation.y = f.ry * Math.PI / 180; a.f = f; scene.add(a.g);
    return a;
  });

  // ป้ายตัวหนังสือ: ร้านขนม และชื่อสถานี
  const sign = (text, w, h, x, y, z, ry, ink = '#4a2f22') => {
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const g = c.getContext('2d');
    g.font = `700 ${c.height * 0.72}px "Yu Mincho", "Hiragino Mincho ProN", "Noto Serif JP", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(text, 256, c.height * 0.54, 490);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }); m.colorNode = color(ink); m.opacityNode = texture(new THREE.CanvasTexture(c)).a;
    const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.position.set(x, y, z); q.rotation.y = ry; scene.add(q);
  };
  sign('だがしや', 2.9, 0.58, 11.4 - 3.02 - 1.13, 3.62, 12, -Math.PI / 2);
  sign('ひだまり駅', 1.9, 0.46, 8, 2.26, 59.26, 0);

  const r = rng(5), hens = [[27, -36.5, 1], [29.5, -35, 0], [31.5, -37, 1], [26, -34.8, 0]].map(([x, z, w]) => { const g = hen(w); g.position.set(x, 0, z); scene.add(g); return { g, x, z, hx: x, hz: z, tx: x, tz: z, wait: r() * 3, yaw: r() * 6 }; });

  const car = train(paint, glow); car.position.z = RAIL_Z; scene.add(car);
  const trainBox = { x: 999, z: RAIL_Z, hx: 6.3, hz: 1.35, top: 6, lane: true };

  // ไม้กั้นทางรถไฟ
  const lamp = [0, 1].map(() => new THREE.MeshBasicNodeMaterial({ color: '#5a2320' }));
  const gates = [-1, 1].map(s => {
    const g = new THREE.Group(); g.position.set(s * 2.4, 0, RAIL_Z + s * 2.7); scene.add(g);
    g.add(sculpt(b => { b.cyl(0.07, 0.07, 2.7, 0, 0, 0, '#f2c53d'); for (let i = 0; i < 4; i++) b.cyl(0.075, 0.075, 0.28, 0, 0.3 + i * 0.6, 0, '#33302f'); for (const a of [45, -45]) b.box(1.1, 0.16, 0.05, 0, 2.45, s * 0.08, '#f2c53d', { rz: a }); b.box(0.95, 0.24, 0.1, 0, 1.75, s * 0.05, '#33302f'); b.box(0.3, 1.0, 0.3, 0, 0, 0, '#8d8a84'); }, { line: 0 }));
    for (const k of [0, 1]) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.1, 18), lamp[k]); m.material.side = THREE.DoubleSide; m.position.set(k ? 0.3 : -0.3, 1.87, s * 0.115); g.add(m); }
    const arm = new THREE.Group(); arm.position.y = 0.95; g.add(arm);
    arm.add(sculpt(b => { for (let i = 0; i < 9; i++) b.box(0.5, 0.09, 0.06, -s * (0.25 + i * 0.5), -0.045, 0, i % 2 ? '#2f2c2b' : '#f7cf45'); }, { line: 0 }));
    return { arm, s };
  });

  // ธงปลาคาร์ป
  [['#2c3440', 2.7, 8.2], ['#d8402f', 2.2, 7.1], ['#3f7fc2', 1.8, 6.15]].forEach(([hex, L, y]) => {
    const g = new THREE.CylinderGeometry(0.2, 0.34, 1, 16, 24, true).rotateZ(Math.PI / 2), p = g.attributes.position, col = [], c = new THREE.Color(), base = new THREE.Color(hex), w = new THREE.Color('#fffaf0');
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5, a = Math.atan2(p.getZ(i), p.getY(i)), fin = u > 0.85 ? 1 + (u - 0.85) * 5 : 1;
      p.setY(i, p.getY(i) * fin); p.setZ(i, p.getZ(i) * (u > 0.8 ? 0.5 : 1));
      const eye = Math.hypot((u - 0.13) * L, Math.abs(Math.sin(a)) < 0.6 ? 1 : (Math.cos(a) - 0.2) * 0.3);
      c.copy(eye < 0.06 ? new THREE.Color('#1c1a20') : eye < 0.14 || u < 0.03 ? w : base);
      if (u > 0.26 && u < 0.86 && Math.sin(u * 62) * Math.cos(a * 5 + Math.floor(u * 10) * 1.57) > 0.35) c.lerp(w, 0.6);
      if (Math.cos(a) < -0.6) c.lerp(w, 0.75);
      col.push(...c.toArray());
    }
    g.scale(L, 1, 1); g.translate(L / 2, 0, 0); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.MeshToonNodeMaterial({ gradientMap, side: THREE.DoubleSide }), k = positionLocal.x.div(L);
    m.colorNode = vertexColor().rgb;
    const w2 = sin(positionLocal.x.mul(2.4).sub(time.mul(5)).add(y)).mul(k).mul(0.24);
    m.positionNode = positionLocal.add(vec3(0, w2.sub(k.mul(k).mul(0.55)), w2.mul(0.9)));
    const mesh = new THREE.Mesh(g, m); mesh.position.set(35.05, y, 28.2); mesh.rotation.y = -0.35; mesh.castShadow = true; mesh.frustumCulled = false; scene.add(mesh);
  });

  // กังหันน้ำ
  const wheel = sculpt(b => {
    for (const x of [-0.42, 0.42]) for (let i = 0; i < 18; i++) { const a = i / 18 * 360, q = a * Math.PI / 180; b.box(0.09, 0.16, 0.62, x, Math.cos(q) * 1.65 - 0.08, Math.sin(q) * 1.65, '#8a6242', { rx: a }); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * 360, q = a * Math.PI / 180; b.box(0.86, 0.05, 0.42, 0, Math.cos(q) * 1.6, Math.sin(q) * 1.6, '#a5764c', { rx: a + 90 }); if (i % 2) for (const x of [-0.42, 0.42]) b.box(0.08, 0.1, 3.2, x, -0.05, 0, '#6b4a33', { rx: a }); }
    b.cyl(0.13, 0.13, 1.8, 0, -0.9, 0, '#4b3a30', { rz: 90 });
  }, { line: 0 });
  // แกน: ทรงกระบอกถูกหมุนรอบฐาน จึงเลื่อนล้อทั้งชุดไปริมน้ำข้างโรงสี
  wheel.position.set(12.4, 0.75, -4.7); wheel.rotation.order = 'YXZ'; wheel.rotation.y = Math.PI / 2; scene.add(wheel);

  // ไข่ที่หายไป
  const eggGeo = new THREE.SphereGeometry(0.13, 20, 16), ep = eggGeo.attributes.position;
  for (let i = 0; i < ep.count; i++) { const y = ep.getY(i); ep.setY(i, y * (y > 0 ? 1.42 : 1.05)); }
  eggGeo.computeVertexNormals();
  const eggs = EGGS.map(e => {
    const g = new THREE.Group(), y = terrain(e.x, e.z); g.position.set(e.x, y, e.z); scene.add(g);
    const m = outline(new THREE.Mesh(eggGeo, characterMaterial('#fff3e0')), 0.007); m.position.y = 0.24; m.castShadow = true; g.add(m);
    const nm = new THREE.MeshToonNodeMaterial({ gradientMap }); nm.colorNode = color('#d9b45f');
    const nest = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.065, 7, 16).rotateX(Math.PI / 2), nm); nest.position.y = 0.07; g.add(nest);
    const hm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    hm.colorNode = color('#ffd978'); hm.opacityNode = float(1).sub(uv().y).pow(2).mul(sin(time.mul(2)).mul(0.08).add(0.3));
    const halo = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 1.7, 20, 1, true), hm); halo.position.y = 0.87; g.add(halo);
    return { ...e, g, m };
  });

  // ผีเสื้อและนกกระยาง
  const wingGeo = new THREE.BufferGeometry(); wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.5, 0, 0, 0.5, 1, 0, 0.75, 0, 0, -0.5, 1, 0, 0.75, 0.95, 0, -0.55], 3)); wingGeo.computeVertexNormals();
  const flyers = [];
  const flyer = (hex, s, o) => { const g = new THREE.Group(), m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); m.colorNode = color(hex).mul(U.unlit); const w = [1, -1].map(k => { const q = new THREE.Mesh(wingGeo, m); q.scale.set(k * s, s, s * (o.bird ? 0.42 : 1)); g.add(q); return q; }); if (o.bird) { const b = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), m); b.scale.set(s * 0.13, s * 0.12, s * 0.75); g.add(b); } scene.add(g); flyers.push({ g, w, ...o }); };
  const spots = [[6, 27], [-4, 6], [-6, -24], [28, 24], [-50, -34], [4, 74], [-5, 76], [10, -30], [44, 24], [-30, 11], [-52, -40], [2, -44]];
  spots.forEach(([x, z], i) => flyer(['#fff6d8', '#ffd84f', '#9fc6f5', '#ffb0c4'][i % 4], 0.11, { x, z, p: i * 1.7, sp: 1 }));
  for (let i = 0; i < 5; i++) flyer('#ffffff', 0.95, { bird: true, i });

  const state = { train: trainAt(0), trainBox, eggs, people };
  state.update = (dt, t, dog, ctx) => {
    for (const a of people) {
      const dx = dog.x - a.f.x, dz = dog.z - a.f.z, near = Math.hypot(dx, dz) < 5;
      a.g.rotation.y += angleTo(a.g.rotation.y, near ? Math.atan2(dx, dz) : a.home) * (1 - Math.exp(-dt * 4)); a.update(t, near, ctx.talking === a.f.id);
    }
    for (const h of hens) {
      const dx = h.x - dog.x, dz = h.z - dog.z, d = Math.hypot(dx, dz), scared = d < (ctx.barked ? 7 : 1.5);
      if (scared) { h.tx = clamp(h.x + dx / (d || 1) * 3, h.hx - 5, h.hx + 5); h.tz = clamp(h.z + dz / (d || 1) * 3, -38, -33.6); h.run = 1; h.wait = 0; }
      const ex = h.tx - h.x, ez = h.tz - h.z, e = Math.hypot(ex, ez), v = h.run > 0 ? 3 : 0.55; h.run = Math.max(0, (h.run ?? 0) - dt);
      let peck = 0, hop = 0;
      if (e > 0.1) { h.yaw += angleTo(h.yaw, Math.atan2(ex, ez)) * Math.min(1, dt * 9); h.x += ex / e * v * dt; h.z += ez / e * v * dt; hop = Math.abs(Math.sin(t * (h.run ? 22 : 9))) * (h.run ? 0.12 : 0.025); }
      else if ((h.wait -= dt) < 0) { h.wait = 2 + Math.random() * 4; h.tx = h.hx + (Math.random() - 0.5) * 4; h.tz = h.hz + (Math.random() - 0.5) * 2.4; }
      else peck = Math.max(0, Math.sin(t * 5 + h.hx)) * 0.7;
      h.g.position.set(h.x, terrain(h.x, h.z) + hop, h.z); h.g.rotation.set(peck, h.yaw, 0, 'YXZ');
    }
    const tr = state.train = trainAt(ctx.trainTime); car.visible = tr.visible; car.position.x = tr.x; car.position.y = tr.moving ? Math.sin(t * 19) * 0.012 : 0; trainBox.x = tr.visible ? tr.x : 999; trainBox.lane = tr.moving;
    for (const g of gates) { const to = tr.warning ? 0 : g.s * -1.35; g.arm.rotation.z += (to - g.arm.rotation.z) * (1 - Math.exp(-dt * 2)); }
    lamp.forEach((m, i) => m.color.set(tr.warning && Math.floor(t * 2.4) % 2 === i ? '#ff4b32' : '#5a2320'));
    wheel.rotation.x -= dt * 0.55;
    for (const e of eggs) if (e.g.visible) { e.m.position.y = 0.26 + Math.sin(t * 2 + e.id) * 0.03; e.m.rotation.z = Math.sin(t * 3 + e.id) * 0.12; }
    const day = 1 - U.night.value;
    for (const f of flyers) {
      f.g.visible = day > 0.3;
      if (f.bird) { const a = t * 0.045 + f.i * 0.035, R = 62 + f.i * 1.5; f.g.position.set(Math.sin(a) * R, 21 + Math.sin(t * 0.4 + f.i) * 1.2 + f.i * 0.5, Math.cos(a) * R - 6); f.g.rotation.y = a + Math.PI / 2; const w = Math.sin(t * 5 + f.i) * 0.5 * (Math.sin(t * 0.5 + f.i) > -0.2 ? 1 : 0.1); f.w[0].rotation.z = w; f.w[1].rotation.z = -w; continue; }
      const x = f.x + Math.sin(t * 0.5 + f.p) * 2.4 + Math.sin(t * 1.7 + f.p) * 0.4, z = f.z + Math.cos(t * 0.43 + f.p * 2) * 2.2, y = Math.max(terrain(x, z), -0.6) + 0.8 + Math.sin(t * 2.1 + f.p) * 0.28;
      f.g.rotation.y = Math.atan2(x - f.g.position.x, z - f.g.position.z); f.g.position.set(x, y, z); const w = Math.sin(t * 17 + f.p) * 1.05; f.w[0].rotation.z = w; f.w[1].rotation.z = -w;
    }
  };
  return state;
}
