// ไข่ดาว: ลูกหมาขาว หน้าดำน้ำตาล มีแถบขาวกลางหน้า จมูกดำ ปากอมชมพูข้างซ้าย หูพับ
// ไข่ฟู: ลูกหมาดำขนฟู ปากดำ ใต้คางกับกลางอกมีแต้มขาว อุ้งเท้าหน้าซ้ายขาวมีจุดดำ
import * as THREE from 'three/webgpu';
import { ball, egg, limb, polygonize, smax, smin } from './sdf.js';
import { characterMaterial, outline } from './paint.js';
import { noise, rng, smooth } from './layout.js';

const lin = hex => new THREE.Color(hex).toArray();
const WHITE = lin('#fbf6ee'), CREAM = lin('#f1e4d8'), PINK = lin('#e9b9ae'), BLACK = lin('#2a2224'), BROWN = lin('#7c4526'), TAN = lin('#b0713c'), GREY = lin('#8d8686');
const mix3 = (a, b, t) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t);
const wob = (p, s, o = 0) => noise(p[0] * s + 40 + o, p[1] * s + 40 + p[2] * s * 0.7) - 0.5;

// ปอยขนแหลมเล็ก ๆ ปลายลู่ลง ใช้ normal ของผิวเพื่อให้แสงเนียนเป็นผืนเดียวกัน
function addTufts(d, { count, size, where }) {
  const r = rng(count), n = d.position.length / 3;
  for (let k = 0, tries = 0; k < count && tries < count * 20; tries++) {
    const i = Math.floor(r() * n) * 3, p = d.position.slice(i, i + 3), q = d.normal.slice(i, i + 3);
    if (d.color[i] > 0.3 || !where(p, q)) continue; // ขนขาวไม่ใส่ปอย เส้นขอบดำจะกลายเป็นรอยขีด
    const P = new THREE.Vector3(...p), N = new THREE.Vector3(...q), down = new THREE.Vector3((r() - 0.5) * 0.8, -0.75, -0.35).addScaledVector(N, 0.75).normalize();
    const side = N.clone().cross(down).normalize(), l = size * (0.7 + r() * 0.7), w = l * 0.36, base = d.position.length / 3;
    for (const v of [P.clone().addScaledVector(side, w).addScaledVector(N, -0.006), P.clone().addScaledVector(side, -w).addScaledVector(N, -0.006), P.clone().addScaledVector(down, l), P.clone().addScaledVector(N, w * 0.55)]) {
      d.position.push(...v.toArray()); d.normal.push(...q); d.color.push(...d.color.slice(i, i + 3));
    }
    d.index.push(base, base + 3, base + 2, base + 3, base + 1, base + 2, base, base + 2, base + 1);
    k++;
  }
}

function mesh(sdf, min, max, cell, paint, line = 0.008, { tufts, ink } = {}) {
  const d = polygonize(sdf, min, max, cell, paint);
  if (tufts) addTufts(d, tufts);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(d.position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(d.normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(d.color, 3));
  g.setIndex(d.index);
  const m = new THREE.Mesh(g, characterMaterial());
  m.castShadow = true;
  return line ? outline(m, line, ink) : m;
}

// ---- หัว (จุดหมุนอยู่ที่ฐานกะโหลก) ----
const headSdf = p => {
  const q = [Math.abs(p[0]), p[1], p[2]];
  let d = egg(p, 0, 0.115, 0.03, 0.205, 0.185, 0.19);
  d = smin(d, ball(q, 0.1, 0.045, 0.09, 0.108), 0.09);          // แก้มกลม
  d = smin(d, egg(p, 0, 0.03, 0.225, 0.083, 0.066, 0.105), 0.07); // ปากกระบอก
  d = smin(d, egg(q, 0.036, 0.012, 0.262, 0.05, 0.042, 0.058), 0.03); // กระพุ้งปาก
  d = smin(d, egg(p, 0, -0.035, 0.215, 0.05, 0.03, 0.07), 0.03);  // คาง
  d = smax(d, -ball(q, 0.104, 0.112, 0.262, 0.052), 0.05);      // เบ้าตา
  d = smin(d, egg(q, 0.075, 0.185, 0.165, 0.05, 0.03, 0.035), 0.05); // สันคิ้ว
  return d;
};
function headPaint(p) {
  const [x, y, z] = p, ax = Math.abs(x), w = wob(p, 26) * 0.03;
  // แถบขาว: กว้างบนกระหม่อม คอดตรงหว่างตา แล้วบานคลุมปาก
  let blaze = y > 0.13 ? 0.034 + (y - 0.13) * 0.24 : 0.034 + (0.13 - y) * 0.95;
  if (z > 0.2) blaze += (z - 0.2) * 2.4;
  if (z < 0.02) blaze -= (0.02 - z) * 0.4;                        // ท้ายทอยเป็นสีเข้ม
  // ลายฝั่งซ้ายของน้อง (ขวาในรูป) ลากลงถึงแก้ม อีกฝั่งสั้นกว่า
  const low = x > 0 ? -0.045 : 0.0;
  const dark = Math.min(ax - blaze, y - low - Math.max(0, z - 0.12) * 0.75) + w;
  let c = WHITE;
  if (dark > 0) {
    const t = wob(p, 14, 9) * 0.05;
    c = BLACK;
    const brow = Math.hypot(ax - 0.118, (y - 0.192) * 1.25, (z - 0.16) * 0.6) + t;
    if (brow < 0.05) c = mix3(TAN, BROWN, smooth(0.02, 0.05, brow));
    const cheek = Math.hypot(ax - 0.165, y - 0.045, (z - 0.1) * 0.8) + t;
    if (cheek < 0.078) c = mix3(TAN, BROWN, smooth(0.03, 0.075, cheek));
    const crown = Math.hypot(ax - 0.095, (y - 0.275) * 1.4, (z - 0.06) * 0.7) + t;
    if (crown < 0.05) c = BROWN;
    c = mix3(WHITE, c, smooth(0, 0.007, dark));
  } else {
    if (y < 0.05 && z > 0.17) {
      // กระเล็ก ๆ บนดั้งและปาก
      const s = noise(x * 95 + 50, y * 95 + z * 80);
      if (s > 0.8) c = mix3(WHITE, GREY, 0.55);
    }
    if (x > 0.004 && z > 0.265 && y < 0.03) c = mix3(c, PINK, smooth(0.004, 0.02, x) * smooth(0.265, 0.3, z) * 0.9);
    if (y < -0.03) c = mix3(c, CREAM, 0.5);
  }
  return c;
}

const FUR = lin('#4a3f3c'), FUR_DARK = lin('#382f2d'), SHEEN = lin('#62534d'), FROST = lin('#efe8df');
/** ขนดำอมน้ำตาล มีริ้วเงาตามแนวขน */
const blackFur = p => { const s = noise(p[0] * 38 + 70, p[1] * 13 + p[2] * 20 + 70); return s > 0.7 ? mix3(FUR, SHEEN, 0.75) : s < 0.3 ? FUR_DARK : FUR; };

function torsoPaint(p, n) {
  if (n[1] < -0.45) return mix3(WHITE, PINK, 0.3);
  if (p[2] > 0.18 && p[1] < 0.12) return mix3(WHITE, PINK, 0.1);
  if (p[2] < -0.02 && noise(p[0] * 34 + 60, p[2] * 34 + p[1] * 30 + 60) > 0.8) return mix3(WHITE, GREY, 0.45);
  if (p[1] > 0.23 && p[2] < 0.2) return mix3(BLACK, BROWN, 0.35);
  return WHITE;
}

/** ขนหน้าสั้นและเรียบ ไล่สีนุ่ม ๆ ไม่มีริ้ว เพราะริ้วบนหน้าจะดูเป็นลายขีด */
const faceFur = p => mix3(FUR_DARK, FUR, 0.35 + 0.4 * smooth(0.1, 0.3, p[2]) + 0.25 * smooth(0.1, 0.28, p[1]));

/** แต้มขาวกลางอกที่บังเอิญคล้ายหัวใจ: เอียงนิด สองข้างไม่เท่ากัน ขอบรุ่ยตามแนวขน ค่าบวกคืออยู่ในแต้ม */
function chestHeart(p) {
  if (p[2] < 0.12) return -1;
  const size = 0.046, y = (p[1] - 0.008) / size, x = (p[0] - 0.003) / size / 1.22 + y * 0.09, lobe = x < 0 ? 0.1 : 0;
  const d = 1 - Math.hypot(x * (1 + lobe), y * 1.12 + lobe + 0.12 - 1.05 * Math.sqrt(Math.abs(x)));
  return d * size + (noise(p[0] * 150 + 20, p[1] * 45 + 20) - 0.5) * 0.01;
}

const COATS = {
  khaidao: {
    head: headPaint, torso: torsoPaint, rough: 0.008,
    upper: () => WHITE,
    paw: (p, front, s) => (p[1] < -0.155 && p[2] > 0.045 ? mix3(WHITE, GREY, 0.35) : noise(p[0] * 60 + 30 + s, p[1] * 60 + 30) > 0.84 ? mix3(WHITE, GREY, 0.3) : WHITE),
    ear: (u, s, side) => (u < 0.42 && s > 0.38 ? (side > 0 ? mix3(BROWN, TAN, 0.25) : BROWN) : mix3(BLACK, BROWN, s > 0.72 ? 0.5 : 0)),
    tail: ['#fbf6ee', '#f3ebe2'], nose: '#231c1f', lip: '#4a2b29', glint: '#3f5273', collar: '#d8402f', fringe: 0.14,
  },
  khaifu: {
    head: p => { // ปากดำ มีขาวนิดเดียวใต้คาง
      const chin = Math.min(0.036 - Math.abs(p[0]), -0.045 - p[1], p[2] - 0.15) + wob(p, 60) * 0.02;
      return mix3(faceFur(p), FROST, smooth(0, 0.01, chin) * 0.95);
    },
    torso: p => mix3(blackFur(p), FROST, smooth(-0.004, 0.009, chestHeart(p)) * 0.95), torsoCell: 0.0105, // ละเอียดพอให้เห็นทรงหัวใจ
    rough: 0.024,
    upper: p => blackFur(p),
    paw: (p, front, s) => {
      if (front && s > 0 && p[1] < -0.108 + wob(p, 50) * 0.03) return noise(p[0] * 95 + 40, p[2] * 95 + p[1] * 70 + 40) > 0.62 ? mix3(FROST, FUR_DARK, 0.8) : FROST;
      return blackFur(p);
    },
    ear: (u, s) => (s > 0.66 ? mix3(FUR, SHEEN, 0.7) : s < 0.35 ? FUR_DARK : FUR),
    tail: ['#4a3f3c', '#574a46'], nose: '#17110f', lip: '#15100f', glint: '#6d4c3a', rim: '#9a8880', fringe: 0.3, ink: '#140e0d',
    tufts: {
      head: { count: 420, size: 0.034, where: p => p[2] < 0.13 || (p[1] > 0.23 && p[2] < 0.17) || (Math.abs(p[0]) > 0.17 && p[1] < 0.08) },
      torso: { count: 620, size: 0.038, where: p => p[1] < 0.28 && !(p[2] > 0.12 && Math.abs(p[0]) < 0.068 && p[1] > -0.03 && p[1] < 0.1) },
      leg: { count: 60, size: 0.026, where: p => p[1] < 0.04 && p[1] > -0.12 },
    },
  },
};

function makeEar(side, coat) {
  // แผ่นหูยาว ชี้ออกแล้วพับลง ขอบฟูด้วยรอยหยัก
  const path = u => [side * 0.108 * Math.sin(u * 2.0), 0.075 * Math.sin(u * 3.2) - 0.2 * u * u, 0.03 + 0.05 * u];
  const seg = 14, wid = 10, pos = [], col = [], idx = [];
  for (const face of [1, -1]) for (let i = 0; i <= seg; i++) for (let j = 0; j <= wid; j++) {
    const u = i / seg, v = j / wid * 2 - 1, c = path(u), n = path(Math.min(1, u + 0.02)), b = path(Math.max(0, u - 0.02));
    const half = 0.098 * (u < 0.35 ? 0.6 + u * 1.13 : Math.pow(1 - (u - 0.35) / 0.67, 0.72));
    const fringe = 1 + (j === 0 || j === wid ? (i % 2) * coat.fringe : 0);
    let tx = n[0] - b[0], ty = n[1] - b[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const th = 0.014 * Math.sqrt(Math.max(0, 1 - v * v)) * (1 - u * 0.4) * face;
    // หันแผ่นหูเฉียงมาด้านหน้า ให้เห็นเป็นสามเหลี่ยมพับ
    pos.push(c[0] - ty * th * side - side * v * half * fringe * 0.62, c[1] + tx * th * side + 0.012 * (1 - v * v) - v * 0.012, c[2] + v * half * fringe * 0.78 + th);
    const s = noise(i * 0.7 + side * 9 + 20, j * 0.8 + 5);
    col.push(...coat.ear(u, s, side));
  }
  const row = wid + 1, off = (seg + 1) * row;
  for (const f of [0, 1]) for (let i = 0; i < seg; i++) for (let j = 0; j < wid; j++) {
    const a = f * off + i * row + j, q = [a, a + 1, a + row, a + 1, a + row + 1, a + row];
    idx.push(...((side > 0) === !!f ? q : q.reverse()));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, characterMaterial());
  m.material.side = THREE.DoubleSide;
  m.castShadow = true;
  m.position.set(side * 0.128, 0.235, 0.0);
  return m;
}

const part = (geo, hex, parent, x, y, z, sx = 1, sy = sx, sz = sx) => {
  const m = new THREE.Mesh(geo, characterMaterial(hex));
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m);
  return m;
};

export function makeDog(id = 'khaidao') {
  const coat = COATS[id], fluffy = k => ({ tufts: coat.tufts?.[k], ink: coat.ink });
  const root = new THREE.Group(), body = new THREE.Group(), sphere = new THREE.SphereGeometry(1, 24, 18);
  root.add(body);
  body.position.y = 0.36;

  // ลำตัว: อกฟู พุงกลมแบบลูกหมา
  const torso = mesh(p => {
    let d = limb(p, [0, 0.02, -0.2], [0, 0.04, 0.12], 0.148, 0.152);
    d = smin(d, egg(p, 0, 0.0, 0.17, 0.142, 0.155, 0.125), 0.08);
    d = smin(d, limb(p, [0, 0.1, 0.17], [0, 0.25, 0.25], 0.12, 0.1), 0.08);
    d = smin(d, egg(p, 0, -0.045, -0.05, 0.135, 0.12, 0.17), 0.06);
    return d + wob(p, 30) * coat.rough;
  }, [-0.26, -0.26, -0.42], [0.26, 0.42, 0.4], coat.torsoCell ?? 0.017, coat.torso, 0.008, fluffy('torso'));
  body.add(torso);

  // หัว
  const neck = new THREE.Group(); neck.position.set(0, 0.24, 0.23); body.add(neck);
  const head = new THREE.Group(); head.position.set(0, 0.035, 0.02); neck.add(head);
  head.add(mesh(headSdf, [-0.28, -0.12, -0.22], [0.28, 0.36, 0.4], 0.0105, coat.head, 0.008, fluffy('head')));
  const ears = [makeEar(1, coat), makeEar(-1, coat)]; head.add(...ears);
  // จมูก รูจมูก และรอยยิ้ม
  const nose = part(sphere, coat.nose, head, 0, 0.056, 0.322, 0.041, 0.031, 0.026);
  part(sphere, '#8d8792', nose, 0.05, 0.55, 0.66, 0.34, 0.17, 0.2);
  const smile = (...pts) => { // ลากเส้นปากแนบผิวหน้าจริง
    const flat = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0))).getPoints(14);
    for (const p of flat) { let z = 0.42; while (z > 0 && headSdf([p.x, p.y, z]) > 0.001) z -= 0.002; p.z = z + 0.001; }
    const c = new THREE.CatmullRomCurve3(flat);
    head.add(new THREE.Mesh(new THREE.TubeGeometry(c, 20, 0.0036, 5), characterMaterial(coat.lip)));
  };
  for (const s of [1, -1]) smile([0, 0.008], [s * 0.022, -0.006], [s * 0.05, -0.003], [s * 0.074, 0.018], [s * 0.084, 0.032]);
  smile([0, 0.034], [0, 0.02], [0, 0.007]);
  const mouth = part(sphere, '#7a2f33', head, 0, -0.024, 0.272, 0.036, 0.004, 0.04);
  const tongue = part(sphere, '#ef8f94', mouth, 0, -0.35, 0.5, 0.72, 0.6, 0.72);

  // ตาดำกลมโต ประกายฟ้า
  const eyes = [1, -1].map(s => {
    const e = new THREE.Group(); e.position.set(s * 0.1, 0.122, 0.2); e.rotation.y = s * 0.42; head.add(e);
    if (coat.rim) part(sphere, coat.rim, e, 0.002, -0.003, -0.002, 0.0385, 0.0425, 0.017); // ขอบตาอ่อน ให้ตาเด่นบนขนดำ
    part(sphere, '#17131a', e, 0, 0, 0, 0.034, 0.038, 0.019);
    const glint = (hex, x, y, z, r) => {
      const m = new THREE.Mesh(sphere, new THREE.MeshBasicNodeMaterial({ color: hex })); m.position.set(x, y, z); m.scale.set(r, r, 0.004); e.add(m);
    };
    glint(coat.glint, 0.003, -0.015, 0.0155, 0.013);
    glint('#ffffff', 0.009, 0.013, 0.0165, 0.0105);
    glint('#dfeaff', -0.012, -0.012, 0.0165, 0.0045);
    return e;
  });

  // ปลอกคอแดงกับป้ายรูปไข่ดาว มีเฉพาะตัวที่กำหนดสีปลอกคอไว้
  if (coat.collar) {
    const collar = part(new THREE.TorusGeometry(0.113, 0.0135, 10, 36), coat.collar, neck, 0, -0.035, -0.012);
    collar.rotation.x = Math.PI / 2 - 0.42; collar.scale.set(1, 1.02, 1.3);
    const tag = new THREE.Group(); tag.position.set(0, -0.082, 0.142); tag.rotation.x = -0.15; tag.scale.setScalar(1.3); neck.add(tag);
    part(sphere, '#fffdf4', tag, 0, 0, 0, 0.033, 0.029, 0.007);
    part(sphere, '#ffb81f', tag, 0.003, 0.001, 0.006, 0.0145, 0.0145, 0.008);
  }

  // ขา: ท่อนบนกับท่อนล่าง
  const legs = [];
  for (const front of [true, false]) for (const s of [1, -1]) {
    const hip = new THREE.Group(); hip.position.set(s * (front ? 0.083 : 0.09), front ? -0.02 : -0.01, front ? 0.165 : -0.215); body.add(hip);
    const upper = front
      ? mesh(p => limb(p, [0, 0.0, 0], [0, -0.17, 0], 0.07, 0.05), [-0.11, -0.25, -0.11], [0.11, 0.1, 0.11], 0.016, coat.upper, 0.006, fluffy('leg'))
      : mesh(p => smin(egg(p, 0, -0.03, 0.01, 0.068, 0.1, 0.088), limb(p, [0, -0.06, 0.01], [0, -0.17, -0.01], 0.06, 0.044), 0.05), [-0.11, -0.25, -0.12], [0.11, 0.11, 0.13], 0.016, coat.upper, 0.006, fluffy('leg'));
    hip.add(upper);
    const knee = new THREE.Group(); knee.position.y = -0.165; hip.add(knee);
    knee.add(mesh(p => {
      let d = limb(p, [0, 0.0, 0], [0, -0.13, 0.004], 0.049, 0.042);
      for (const x of [-0.026, 0, 0.026]) d = smin(d, egg(p, x, -0.147, 0.034 - Math.abs(x) * 0.35, 0.024, 0.028, 0.045), 0.02);
      return d;
    }, [-0.09, -0.2, -0.08], [0.09, 0.07, 0.11], 0.0115, p => coat.paw(p, front, s), 0.006, { ink: coat.ink }));
    legs.push({ hip, knee, front, s, base: hip.position.clone() });
  }

  // หางขาวฟู ปลายเข้มนิด
  const tail = []; let at = body;
  for (let i = 0; i < 5; i++) {
    const t = new THREE.Group(); t.position.set(0, i ? 0.062 : 0.075, i ? 0 : -0.325); at.add(t);
    const r = [0.036, 0.041, 0.042, 0.038, 0.03][i];
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, 0.062, 6, 14), characterMaterial(coat.tail[i === 1 || i === 2 ? 1 : 0]));
    m.position.y = 0.031; m.castShadow = true; t.add(outline(m, 0.006, coat.ink)); at = t; tail.push(t);
  }

  root.scale.setScalar(0.95);
  const pose = { sit: 0, sniff: 0, bark: 0, tilt: 0, air: 0, phase: 0, blink: 2, idle: 0, happy: 0 };
  const ease = (k, to, rate, dt) => { pose[k] += (to - pose[k]) * (1 - Math.exp(-rate * dt)); };

  /** s = {speed, grounded, vy, sitting, sniffing, look} */
  function update(dt, t, s) {
    const moving = s.speed > 0.15, run = smooth(2.8, 5.8, s.speed);
    pose.idle = moving || !s.grounded ? 0 : pose.idle + dt;
    ease('sit', s.grounded && !moving && !s.sniffing && (s.sitting || pose.idle > 5) ? 1 : 0, 7, dt);
    ease('sniff', s.sniffing ? 1 : 0, 9, dt);
    ease('air', s.grounded ? 0 : 1, 12, dt);
    ease('tilt', pose.sit > 0.8 && Math.sin(t * 0.5) > 0.55 ? 1 : 0, 5, dt);
    pose.bark = Math.max(0, pose.bark - dt * 3.6);
    pose.happy = Math.max(0, pose.happy - dt);
    pose.phase += dt * (moving ? 5.5 + s.speed * 2.1 : 0);
    const amp = moving ? Math.min(1, 0.25 + s.speed * 0.22) : 0, ph = pose.phase, sit = pose.sit;
    const breathe = Math.sin(t * 2.4) * 0.004;

    body.position.y = 0.36 + breathe + Math.abs(Math.sin(ph)) * 0.022 * amp + run * Math.sin(ph) * 0.03 - sit * 0.105 - pose.sniff * 0.03;
    body.position.z = -sit * 0.03;
    body.rotation.x = -sit * 0.62 + run * Math.cos(ph) * 0.12 - pose.air * s.vy * 0.055 + pose.sniff * 0.12;
    body.rotation.z = Math.sin(ph) * 0.03 * amp * (1 - run);
    torso.scale.set(1, 1 + breathe * 2, 1);

    for (const l of legs) {
      const walkPh = ph + (l.front === l.s > 0 ? 0 : Math.PI);                       // วิ่งเหยาะ: ขาทแยงไปพร้อมกัน
      const runPh = ph + (l.front ? 0 : 2.3) + l.s * 0.25;                            // ควบ: คู่หน้าสลับคู่หลัง
      const swing = (Math.sin(walkPh) * (1 - run) * 0.55 + Math.sin(runPh) * run * 0.95) * amp;
      const lift = (Math.max(0, Math.cos(walkPh)) * (1 - run) * 0.75 + Math.max(0, Math.cos(runPh)) * run * 1.1) * amp;
      let hx = -swing, kx = lift * (l.front ? 1 : 1.1);
      hx += pose.air * (l.front ? -0.75 : 0.7); kx += pose.air * (l.front ? 0.7 : 0.35);
      l.hip.position.copy(l.base);
      if (l.front) { hx += sit * 0.62; hx -= pose.sniff * 0.3; l.hip.position.y += sit * -0.02; }
      else { // นั่ง: ขาหลังพับไปข้างหน้า
        hx += sit * -0.72; kx += sit * 1.25 * 0.35; l.hip.position.x += l.s * sit * 0.035; l.hip.position.y += sit * 0.03;
        l.hip.rotation.z = l.s * sit * 0.22;
      }
      l.hip.rotation.x = hx; l.knee.rotation.x = kx;
    }

    const barkKick = Math.sin(Math.min(1, pose.bark) * Math.PI);
    neck.rotation.x = sit * 0.42 + pose.sniff * 0.95 - barkKick * 0.28 - run * 0.1 + Math.sin(ph * 2) * 0.03 * amp;
    head.rotation.x = sit * 0.02 + pose.sniff * (0.25 + Math.sin(t * 15) * 0.06) - pose.air * 0.1;
    head.rotation.z = pose.tilt * 0.3 + Math.sin(ph) * 0.03 * amp;
    head.rotation.y = (s.look ?? 0) * (1 - pose.sniff) + (moving ? 0 : Math.sin(t * 0.7) * 0.14 * (1 - pose.tilt));
    mouth.scale.y = 0.004 + barkKick * 0.03 + (run + (pose.happy > 0 ? 0.8 : 0)) * 0.011;
    mouth.visible = mouth.scale.y > 0.006; tongue.visible = run > 0.3 || pose.happy > 0;

    ears.forEach((e, i) => {
      const sg = i ? -1 : 1, flap = Math.sin(ph * (run > 0.5 ? 1 : 2) + 0.6) * amp * (0.16 + run * 0.3);
      e.rotation.z = sg * (flap + pose.air * THREE.MathUtils.clamp(-s.vy, -4, 4) * 0.14 + barkKick * 0.25 + 0.05 + Math.sin(t * 1.1 + i) * 0.02);
    });
    const wag = pose.happy > 0 ? 17 : moving ? 11 : 7;
    tail.forEach((q, i) => {
      q.rotation.x = i ? 0.27 : -0.75 + sit * 0.1 + run * -0.2;
      q.rotation.z = Math.sin(t * wag - i * 0.5) * (i ? 0.13 : 0.34) * (pose.happy > 0 ? 1.4 : 1);
    });

    pose.blink -= dt; if (pose.blink < 0) pose.blink = 1.6 + Math.random() * 3.6;
    const lid = pose.blink < 0.13 ? 0.08 : pose.happy > 0.4 ? 0.8 : 1;
    eyes.forEach(e => { e.scale.y = lid; });
  }
  return { root, head, update, bark() { pose.bark = 1; pose.idle = 0; }, cheer(sec = 2) { pose.happy = sec; } };
}
