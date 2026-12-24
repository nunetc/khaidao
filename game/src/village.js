// สิ่งปลูกสร้างในหมู่บ้าน วาดลง Builder ทั้งหมด
import { BRIDGE, CAMPHOR, HOUSES, PADDIES, PLATFORM, RAIL_Z, SHRINE, bridgeTop, noise, riverZ, rng, roadEdge, terrain } from './layout.js';

const WOOD = '#6b4a33', DARK = '#47342a', PLASTER = '#f3ead6', PAPER = '#fff3d2', STONE = '#a7a596', VERMILION = '#d9482b';
const TILE = [['#5f7488', '#6d8294', '#566a80'], ['#7a5d50', '#876a5a', '#6e5247'], ['#55807e', '#64908b', '#4c7473']];
const STRAW = ['#b79a62', '#a88b56', '#c4a970'];

function roof(b, w, d, y0, rh, oh, pal, thatch) {
  const W = w + oh * 2, D = d / 2 + oh, prof = t => y0 + rh * ((1 - t) * 0.72 + (1 - t) ** 2 * 0.28) - (thatch ? 0 : 0.02);
  const rows = thatch ? 5 : Math.ceil(Math.hypot(D, rh) / 0.36), cols = thatch ? 80 : Math.ceil(W / 0.17), list = [];
  const R = b.rand;
  for (const s of [1, -1]) for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const t0 = i / rows, t1 = (i + 1) / rows, x0 = -W / 2 + W * j / cols, x1 = -W / 2 + W * (j + 1) / cols;
    const up = thatch ? 0.05 : 0.055, r0 = thatch ? 0 : (j % 2) * 0.06, r1 = thatch ? 0 : ((j + 1) % 2) * 0.06;
    const hex = pal[Math.floor(R() * pal.length)], k = 0.9 + R() * 0.18;
    const P = [[x0, prof(t0) + r0, s * t0 * D], [x0, prof(t1) + r0 + up, s * t1 * D], [x1, prof(t1) + r1 + up, s * t1 * D], [x1, prof(t0) + r1, s * t0 * D]];
    list.push({ p: s > 0 ? P : P.reverse(), hex, k });
  }
  const th = thatch ? 0.5 : 0.16, edge = thatch ? '#8d7345' : DARK;
  for (const s of [1, -1]) {
    // ขอบชายคา ใต้หลังคา และจั่ว
    const ye = prof(1);
    list.push({ p: [[-W / 2, ye + 0.05, s * D], [-W / 2, ye - th, s * (D - 0.05)], [W / 2, ye - th, s * (D - 0.05)], [W / 2, ye + 0.05, s * D]], hex: edge });
    list.push({ p: [[-W / 2, ye - th, s * (D - 0.05)], [-W / 2, prof(0) - th, 0], [W / 2, prof(0) - th, 0], [W / 2, ye - th, s * (D - 0.05)]], hex: edge, k: 0.8 });
    for (let i = 0; i < 8; i++) {
      const t0 = i / 8, t1 = (i + 1) / 8;
      for (const e of [1, -1]) {
        list.push({ p: [[e * W / 2, prof(t0) + 0.08, s * t0 * D], [e * W / 2, prof(t0) - th - 0.06, s * t0 * D], [e * W / 2, prof(t1) - th - 0.06, s * t1 * D], [e * W / 2, prof(t1) + 0.08, s * t1 * D]], hex: edge });
        if (t0 * D < d / 2) { const z1 = Math.min(t1 * D, d / 2); list.push({ p: [[e * w / 2, prof(t0) - 0.05, s * t0 * D], [e * w / 2, y0 - 0.5, s * t0 * D], [e * w / 2, y0 - 0.5, s * z1], [e * w / 2, prof(z1 / D) - 0.05, s * z1]], hex: thatch ? '#c9ab78' : PLASTER, k: 0.95 }); }
      }
    }
  }
  b.quads(list);
  if (thatch) {
    b.box(W + 0.15, 0.24, 0.7, 0, y0 + rh - 0.1, 0, '#7b6238');
    for (let i = 0; i < 6; i++) for (const s of [1, -1]) b.box(0.1, 0.09, 1.2, -W / 2 + 0.6 + i * (W - 1.2) / 5, y0 + rh + 0.02, s * 0.3, WOOD, { rx: s * 40 });
  } else {
    b.box(W + 0.12, 0.24, 0.3, 0, y0 + rh - 0.06, 0, pal[2]);
    b.box(W + 0.3, 0.09, 0.38, 0, y0 + rh + 0.17, 0, pal[1]);
    for (const e of [1, -1]) b.box(0.18, 0.5, 0.42, e * (W / 2 + 0.05), y0 + rh - 0.14, 0, pal[2]);
  }
}

// ประตูหน้าต่างบานโชจิ หันไปทาง +z
function shoji(b, x, y, z, w, h, panes = 2) {
  b.box(w + 0.16, h + 0.16, 0.08, x, y - 0.08, z, DARK);
  b.box(w, h, 0.04, x, y, z + 0.035, PAPER, { glow: true });
  for (let i = 0; i <= panes * 2; i++) b.box(i % 2 ? 0.025 : 0.06, h, 0.04, x - w / 2 + w * i / (panes * 2), y, z + 0.05, WOOD);
  const rows = Math.max(2, Math.round(h / 0.42));
  for (let i = 1; i < rows; i++) b.box(w, 0.025, 0.035, x, y + h * i / rows, z + 0.05, WOOD);
}

function house(b, h) {
  const { w, d, two } = h, thatch = h.roof === 'thatch', pal = thatch ? STRAW : TILE[h.tint], H = h.h + 0.35;
  b.at(h.x, terrain(h.x, h.z), h.z, h.ry, () => {
    b.box(w + 0.3, 0.8, d + 0.3, 0, -0.5, 0, STONE);
    b.box(w, H - 0.3, d, 0, 0.3, 0, thatch ? '#d9bd8c' : PLASTER, { shade: 0.1 });
    // แผ่นไม้ครึ่งล่างและเสา
    b.box(w + 0.06, 0.95, d + 0.06, 0, 0.3, 0, '#7a5a40');
    const n = Math.round(w / 1.6);
    for (let i = 0; i <= n; i++) for (const s of [1, -1]) b.box(0.15, H - 0.3, 0.15, -w / 2 + w * i / n, 0.3, s * d / 2, WOOD);
    for (const s of [1, -1]) { b.box(w + 0.1, 0.16, 0.16, 0, H - 0.3, s * d / 2, WOOD); b.box(0.16, 0.16, d, s * w / 2, H - 0.3, 0, WOOD); b.box(0.1, 0.1, d, s * w / 2, 1.25, 0, WOOD); }
    for (const s of [1, -1]) b.at(s * w / 2, 0, 0, s * 90, () => shoji(b, 0.3, 1.35, 0.06, 1.5, 0.95));
    b.at(0, 0, -d / 2, 180, () => shoji(b, -w / 4, 1.35, 0.07, 1.6, 0.9));
    const z = d / 2 + 0.07;
    if (h.id === 'shop') shopFront(b, w, z);
    else if (h.id === 'station') { shoji(b, -2.6, 1.2, z, 1.6, 1.1); shoji(b, 2.6, 1.2, z, 1.6, 1.1); b.box(1.8, 2.2, 0.06, 0, 0.3, z, '#4a3a30'); }
    else {
      shoji(b, -w / 4, 0.55, z, w * 0.36, 1.95, 3); shoji(b, w / 4, 0.55, z, w * 0.36, 1.95, 3);
    }
    if (h.id !== 'mill' && h.id !== 'station') { // ระเบียงไม้
      b.box(w - 0.8, 0.1, 1.0, 0, 0.4, d / 2 + 0.5, '#a57c54');
      for (let i = 0; i < 7; i++) b.box(0.02, 0.012, 1.0, -w / 2 + 0.9 + i * (w - 1.8) / 6, 0.5, d / 2 + 0.5, DARK);
      for (let i = 0; i < 4; i++) b.box(0.13, 0.42, 0.13, -w / 2 + 0.6 + i * (w - 1.2) / 3, 0, d / 2 + 0.9, WOOD);
    }
    if (two) {
      // ชั้นล่างมีชายคารอบ ชั้นบนย่อลง
      const w2 = w * 0.72, d2 = d * 0.72;
      roof(b, w, d, H - 0.12, 1.0, 0.85, pal);
      b.box(w2, 2.6, d2, 0, H, 0, PLASTER, { shade: 0.08 });
      for (const sx of [1, -1]) for (const sz of [1, -1]) b.box(0.15, 2.6, 0.15, sx * w2 / 2, H, sz * d2 / 2, WOOD);
      for (const s of [1, -1]) { b.box(w2 + 0.1, 0.13, 0.13, 0, H + 2.42, s * d2 / 2, WOOD); b.at(0, 0, s * d2 / 2, s > 0 ? 0 : 180, () => shoji(b, 0, H + 1.2, 0.02, w2 * 0.6, 1.05, 4)); }
      for (const s of [1, -1]) b.at(s * w2 / 2, 0, 0, s * 90, () => shoji(b, 0, H + 1.25, 0.02, 1.3, 0.9));
      roof(b, w2, d2, H + 2.5, 1.35, 0.75, pal);
    } else roof(b, w, d, H - 0.1, thatch ? d * 0.62 : d * 0.32, thatch ? 1.0 : 0.85, pal, thatch);
    if (!thatch && h.id !== 'shop' && h.id !== 'station') { // กระถางและของหน้าบ้าน
      for (let i = 0; i < 3; i++) { const x = w / 2 - 0.2 - i * 0.55; b.cyl(0.14, 0.18, 0.28, x, 0, d / 2 + 1.5, '#b5653f'); b.ball(0.24, 0.24, 0.24, x, 0.45, d / 2 + 1.5, '#5d9a45'); b.ball(0.08, 0.08, 0.08, x + 0.1, 0.62, d / 2 + 1.6, ['#f08aa0', '#ffd64f', '#ffffff'][i]); }
    }
  });
}

function shopFront(b, w, z) {
  shoji(b, -w / 2 + 1.1, 0.55, z, 1.3, 1.95);
  b.box(5.2, 2.0, 0.05, 1, 0.45, z, '#4d3a2f');
  // ชั้นขนมกับโหลแก้ว
  const candy = ['#f2654e', '#ffd257', '#7fc6a4', '#f79ab5', '#8fb8ea', '#fff2d8'];
  for (let r = 0; r < 3; r++) {
    b.box(4.6, 0.08, 0.5, 1, 0.8 + r * 0.42, z + 0.5 - r * 0.14, '#b98a5a');
    for (let i = 0; i < 12; i++) b.cyl(0.13, 0.13, 0.26, -1.1 + i * 0.38, 0.88 + r * 0.42, z + 0.52 - r * 0.14, candy[(i * 5 + r * 2) % 6], { seg: 8, glow: r === 2 });
  }
  // กันสาดลายทาง ผ้าโนเรน และป้าย
  for (let i = 0; i < 14; i++) b.box(w / 14 + 0.01, 0.05, 1.7, -w / 2 + w * (i + 0.5) / 14, 2.5, z + 0.75, i % 2 ? '#fff6e4' : '#d9503c', { rx: 17 });
  for (let i = 0; i < 5; i++) b.box(0.86, 0.62, 0.03, -0.9 + i * 0.95, 1.86, z + 0.28, '#2f5a8c');
  for (let i = 0; i < 5; i++) b.ball(0.16, 0.16, 0.02, -0.9 + i * 0.95, 2.16, z + 0.3, '#fff6e4');
  b.box(3.4, 0.75, 0.12, 0, 3.25, z + 1.0, '#8a5b38'); b.box(3.2, 0.58, 0.06, 0, 3.33, z + 1.06, '#f6e3b8', { glow: true });
  for (const s of [1, -1]) lantern(b, s * (w / 2 - 0.25), 1.75, z + 1.35);
}

function lantern(b, x, y, z, hex = '#ff7d52') {
  b.ball(0.2, 0.28, 0.2, x, y, z, hex, { glow: true });
  b.cyl(0.11, 0.11, 0.05, x, y + 0.25, z, DARK); b.cyl(0.11, 0.11, 0.05, x, y - 0.3, z, DARK); b.cyl(0.01, 0.01, 0.4, x, y + 0.3, z, DARK);
}

function torii(b, x, z, s) {
  b.at(x, terrain(x, z), z, 0, () => {
    for (const e of [1, -1]) { b.cyl(0.25, 0.2, 4.4, e * 2.3, -0.2, 0, VERMILION, { rz: e * 2, seg: 14 }); b.cyl(0.33, 0.33, 0.45, e * 2.36, -0.15, 0, '#3d3836', { seg: 14 }); }
    b.box(5.6, 0.26, 0.22, 0, 3.2, 0, VERMILION);
    b.box(0.3, 0.7, 0.2, 0, 3.4, 0, VERMILION); b.box(0.5, 0.62, 0.08, 0, 3.42, 0.14, '#2f3f56');
    for (let i = -6; i <= 6; i++) { // คานบนแอ่นปลาย
      const u = i / 6, y = 4.05 + u * u * 0.32;
      b.box(0.56, 0.24, 0.32, u * 3.2, y, 0, VERMILION, { rz: u * 11, jitter: 0 }); b.box(0.58, 0.13, 0.46, u * 3.25, y + 0.24, 0, '#3d3836', { rz: u * 11, jitter: 0 });
    }
  }, s);
}

const stoneLantern = (b, x, z) => b.at(x, terrain(x, z), z, 0, () => {
  b.cyl(0.32, 0.26, 0.22, 0, 0, 0, STONE, { seg: 6 }); b.cyl(0.13, 0.13, 0.75, 0, 0.2, 0, STONE); b.cyl(0.26, 0.3, 0.14, 0, 0.92, 0, STONE, { seg: 6 });
  b.box(0.3, 0.3, 0.3, 0, 1.05, 0, '#ffd98a', { glow: true });
  for (const x of [1, -1]) for (const z of [1, -1]) b.box(0.07, 0.3, 0.07, x * 0.15, 1.05, z * 0.15, STONE);
  b.cyl(0.42, 0.08, 0.28, 0, 1.34, 0, '#8f8e80', { seg: 6 }); b.ball(0.08, 0.1, 0.08, 0, 1.68, 0, STONE);
});

function shrine(b) {
  const { x, z, w, d, h } = SHRINE;
  b.at(x, terrain(x, z), z, 0, () => {
    b.box(w + 1.6, 0.9, d + 1.6, 0, -0.5, 0, STONE); b.box(w + 0.8, 0.16, d + 0.8, 0, 0.7, 0, '#a57c54');
    for (let i = 0; i < 3; i++) b.box(2.4, 0.2, 0.4, 0, i * 0.2 - 0.02, d / 2 + 1.6 - i * 0.36, STONE);
    b.box(w - 1, h, d - 1.2, 0, 0.85, 0, PLASTER);
    for (const e of [-1, -0.36, 0.36, 1]) for (const s of [1, -1]) b.cyl(0.14, 0.14, h, e * (w / 2 - 0.3), 0.85, s * (d / 2 - 0.4), VERMILION);
    for (const s of [1, -1]) b.box(w - 0.2, 0.22, 0.22, 0, h + 0.5, s * (d / 2 - 0.4), VERMILION);
    shoji(b, 0, 0.95, d / 2 - 0.58, 2.2, 2.0, 3); for (const s of [1, -1]) shoji(b, s * 2.1, 1.4, d / 2 - 0.58, 1.1, 1.3);
    roof(b, w - 0.4, d, h + 0.75, 2.5, 1.2, TILE[2]);
    const top = h + 0.75 + 2.5;
    for (const e of [1, -1]) for (const s of [1, -1]) b.box(0.13, 1.5, 0.16, e * (w / 2 + 0.7), top - 0.1, s * 0.32, '#c79a4a', { rx: s * 34 });
    for (let i = -2; i <= 2; i++) b.cyl(0.14, 0.14, 0.95, i * 1.3, top - 0.18, 0, '#c79a4a', { rx: 90 });
    // เชือกชิเมะ กระดิ่ง และกล่องบริจาค
    b.rope([-1.7, 3.3, d / 2 - 0.25], [1.7, 3.3, d / 2 - 0.25], 0.22, 0.1, '#d9c48a');
    for (const e of [-1, -0.33, 0.33, 1]) b.box(0.13, 0.4, 0.02, e, 2.65, d / 2 - 0.22, '#fffdf2');
    b.ball(0.17, 0.17, 0.17, 0, 2.9, d / 2 + 0.3, '#e0b548'); b.rope([0, 2.8, d / 2 + 0.3], [0, 1.4, d / 2 + 0.35], 0, 0.04, '#d9482b');
    b.box(1.3, 0.55, 0.55, 0, 0.86, d / 2 + 0.15, '#7a5a40');
    for (const s of [1, -1]) lantern(b, s * 2.9, 2.4, d / 2 + 0.7, '#fff0c0');
  });
  // จิ้งจอกหินสองข้าง
  for (const s of [1, -1]) b.at(s * 2.9, terrain(s * 2.9, -73), -73, -s * 25, () => {
    b.box(0.8, 0.8, 0.9, 0, -0.1, 0, STONE); b.ball(0.2, 0.32, 0.26, 0, 1.0, -0.05, '#dcdad0'); b.ball(0.15, 0.24, 0.15, 0, 1.18, 0.12, '#dcdad0');
    b.ball(0.17, 0.15, 0.17, 0, 1.46, 0.16, '#dcdad0'); b.cyl(0.08, 0.03, 0.2, 0, 1.33, 0.34, '#dcdad0', { rx: 90 });
    for (const e of [1, -1]) b.cyl(0.05, 0.01, 0.18, e * 0.09, 1.55, 0.13, '#dcdad0', { seg: 5 });
    b.ball(0.09, 0.32, 0.11, 0, 1.15, -0.3, '#dcdad0', { rx: -15 }); b.box(0.3, 0.2, 0.05, 0, 1.18, 0.27, VERMILION);
  });
  torii(b, 0, -48.5, 1); torii(b, 0, -68.5, 0.87);
  for (let i = 0; i < 30; i++) { const z0 = -51 - i * 0.5; b.box(4 + (i % 2) * 0.12, 0.6, 0.54, 0, (i + 1) * 0.3 - 0.6, z0 - 0.25, i % 3 ? '#b2b0a1' : '#a3a392'); }
  for (let i = 0; i < 5; i++) for (const s of [1, -1]) stoneLantern(b, s * 2.75, -52 - i * 3.6);
  for (let i = 0; i < 8; i++) b.box(1.6, 0.06, 0.8, (i % 2) * 0.12 - 0.06, terrain(0, -69.4 - i) + 0.0, -69.4 - i, '#bdbaa9');
}

function bridge(b) {
  const n = 22;
  for (let i = 0; i < n; i++) {
    const z = BRIDGE.z - BRIDGE.hz + (i + 0.5) * BRIDGE.hz * 2 / n;
    b.box(3.5, 0.12, 0.42, 0, bridgeTop(0, z) - 0.12, z, '#a8794f', { rx: Math.sin((z - BRIDGE.z) / BRIDGE.hz * 1.57) * 13, jitter: 0.12 });
  }
  for (const s of [1, -1]) {
    for (let i = 0; i <= 6; i++) { const z = BRIDGE.z - 4.4 + i * 8.8 / 6; b.cyl(0.09, 0.08, 1.05, s * 1.68, bridgeTop(0, z) - 0.15, z, VERMILION); b.ball(0.11, 0.13, 0.11, s * 1.68, bridgeTop(0, z) + 0.95, z, '#3d3836'); }
    for (let i = 0; i < 12; i++) { const z = BRIDGE.z - 4.4 + (i + 0.5) * 8.8 / 12, r = Math.sin((z - BRIDGE.z) / BRIDGE.hz * 1.57) * 14; for (const h of [0.4, 0.72]) b.box(0.08, 0.09, 0.78, s * 1.68, bridgeTop(0, z) + h, z, VERMILION, { rx: r, jitter: 0 }); }
    for (const z of [-2, 2]) b.cyl(0.14, 0.14, 2.8, s * 1.4, -2.2, BRIDGE.z + z, WOOD);
  }
}

function railway(b) {
  for (let x = -100; x < 100; x += 0.75) b.box(0.24, 0.12, 2.1, x, 0.0, RAIL_Z, '#6e5a4a', { jitter: 0.14 });
  for (const s of [1, -1]) for (let i = 0; i < 10; i++) b.box(20, 0.12, 0.09, -90 + i * 20, 0.12, RAIL_Z + s * 0.55, '#9d8f88', { jitter: 0 });
  for (const s of [1, -1]) { // ปากอุโมงค์
    b.box(1.2, 6.4, 7.2, s * 97.6, -0.4, RAIL_Z, STONE); b.box(0.2, 4.2, 3.6, s * 96.95, 0, RAIL_Z, '#231f28', { shade: 0 }); b.cyl(1.8, 1.8, 0.2, s * 96.95, 4.1, RAIL_Z, '#231f28', { rz: 90, seg: 24, shade: 0 });
  }
  // ทางข้าม: แผ่นไม้และเสาสัญญาณ (ไม้กั้นขยับได้อยู่ใน actors)
  for (let i = 0; i < 5; i++) b.box(3.7, 0.16, 0.5, 0, 0.02, RAIL_Z - 1.1 + i * 0.55, '#8d6b4c');
  // ชานชาลา
  const p = PLATFORM;
  b.box(p.hx * 2, p.top, p.hz * 2, p.x, 0, p.z, '#b9b4a4'); b.box(p.hx * 2, 0.04, 0.3, p.x, p.top, p.z + p.hz - 0.3, '#f2cf4a');
  b.box(0.8, 0.6, 3, 5.6, 0, 60.2, '#aaa595'); b.box(0.8, 0.3, 3, 4.8, 0, 60.2, '#aaa595');
  for (const x of [10, 14, 18, 22]) b.box(0.16, 2.6, 0.16, x, p.top, 59.0, WOOD);
  for (let i = 0; i < 13; i++) b.box(1.04, 0.07, 2.7, 9.8 + i * 1.04, 3.5, 59.9, i % 2 ? '#64908b' : '#5a8581', { rx: 7 });
  b.box(2.4, 0.09, 0.5, 13, 1.35, 59.2, '#a57c54'); for (const s of [1, -1]) b.box(0.08, 0.45, 0.4, 13 + s, 0.9, 59.2, DARK);
  for (const s of [1, -1]) b.box(0.09, 1.5, 0.09, 8 + s * 0.8, 0.9, 59.2, DARK);
  b.box(2.2, 0.8, 0.09, 8, 1.75, 59.2, '#fffaf0', { glow: true }); b.box(2.2, 0.16, 0.1, 8, 1.85, 59.21, '#3f8f6b');
}

function smallThings(b) {
  const r = rng(77);
  // เสาไฟฟ้าและสายไฟเลียบถนน
  const lines = [[[-3.3, 58], [-3.4, 33], [-0.4, 17], [-3, 1], [-3.4, -20], [-4.4, -38]], [[8, 25.4], [23.5, 25.6], [39, 25.8], [55, 26]]];
  for (const line of lines) {
    const tops = line.map(([x, z], i) => {
      const y = terrain(x, z), nx = line[Math.min(i + 1, line.length - 1)], pv = line[Math.max(i - 1, 0)], a = Math.atan2(nx[0] - pv[0], nx[1] - pv[1]) * 180 / Math.PI;
      b.at(x, y, z, a, () => { b.cyl(0.15, 0.1, 7.6, 0, -0.3, 0, '#8b7d6c'); b.box(1.7, 0.12, 0.12, 0, 6.5, 0, WOOD); b.box(1.2, 0.1, 0.1, 0, 5.9, 0, WOOD); for (const s of [-0.75, 0, 0.75]) b.cyl(0.05, 0.04, 0.16, s, 6.6, 0, '#eee8dc'); if (i % 2) b.cyl(0.24, 0.24, 0.6, 0.34, 5.2, 0, '#9aa3a3'); b.box(0.06, 0.06, 0.7, 0, 4.6, 0.35, DARK); b.ball(0.14, 0.1, 0.14, 0, 4.52, 0.7, '#ffe2a0', { glow: true }); });
      const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180);
      return [-0.75, 0, 0.75].map(o => [x + c * o, y + 6.75, z - s * o]);
    });
    for (let i = 1; i < tops.length; i++) for (let k = 0; k < 3; k++) b.rope(tops[i - 1][k], tops[i][k], 0.55, 0.014, '#4b4a55');
  }
  // ศาลารอรถเมล์
  b.at(-4.6, terrain(-4.6, 40), 40, 90, () => {
    for (const x of [-1.6, 1.6]) for (const z of [-0.8, 0.8]) b.box(0.12, 2.4, 0.12, x, 0, z, WOOD);
    b.box(3.3, 1.7, 0.07, 0, 0.4, -0.82, '#8f6a48'); b.box(2.9, 0.08, 0.5, 0, 0.48, -0.5, '#b98a5a');
    for (let i = 0; i < 9; i++) b.box(0.44, 0.06, 2.4, -1.76 + i * 0.44, 2.42 + (i % 2) * 0.02, 0.1, i % 2 ? '#a5604a' : '#97543f', { rx: 8 });
    b.cyl(0.05, 0.05, 2.2, 2.3, 0, 1.2, '#e8e2d2'); b.cyl(0.32, 0.32, 0.06, 2.3, 2.05, 1.2, '#e2553d', { rx: 90, seg: 20 }); b.box(0.5, 0.65, 0.05, 2.3, 1.1, 1.2, '#fffaf0');
  });
  // ตู้กดน้ำและตู้ไปรษณีย์
  b.at(7.2, 0, 17.4, -90, () => { b.box(1.0, 1.85, 0.8, 0, 0, 0, '#e8463a'); b.box(0.84, 0.95, 0.03, 0, 0.8, 0.41, '#eaf7ff', { glow: true }); for (let i = 0; i < 10; i++) b.cyl(0.055, 0.055, 0.2, -0.32 + (i % 5) * 0.16, 1.36 - Math.floor(i / 5) * 0.38, 0.45, ['#3f9d6b', '#f2b134', '#d94b8a', '#3f78c9', '#7a5a40'][(i * 3) % 5]); b.box(0.6, 0.2, 0.03, 0, 0.25, 0.41, '#33302f'); });
  b.at(6.8, 0, 7.3, -90, () => { b.cyl(0.2, 0.2, 1.05, 0, 0, 0, '#d63c2e', { seg: 18 }); b.ball(0.25, 0.14, 0.25, 0, 1.1, 0, '#d63c2e', { seg: 18 }); b.cyl(0.25, 0.25, 0.06, 0, 1.03, 0, '#c23327', { seg: 18 }); b.box(0.22, 0.04, 0.03, 0, 0.86, 0.19, '#2b2422'); b.box(0.16, 0.2, 0.02, 0, 0.55, 0.195, '#fff6e4'); });
  // หุ่นไล่กา
  b.at(-27, 0, 15.8, 180, () => { b.cyl(0.05, 0.05, 1.9, 0, 0, 0, WOOD); b.box(1.7, 0.07, 0.07, 0, 1.25, 0, WOOD); b.cyl(0.36, 0.2, 0.8, 0, 0.65, 0, '#b5523f'); for (const s of [1, -1]) b.cyl(0.12, 0.09, 0.6, s * 0.42, 1.0, 0, '#b5523f', { rz: 90 }); b.ball(0.2, 0.22, 0.2, 0, 1.68, 0, '#f0dfb8'); b.cyl(0.42, 0.03, 0.3, 0, 1.78, 0, '#d9b45f', { seg: 16 }); for (const s of [1, -1]) b.ball(0.025, 0.03, 0.02, s * 0.07, 1.7, 0.19, DARK); b.box(0.12, 0.02, 0.02, 0, 1.59, 0.185, DARK); });
  // เชือกศักดิ์สิทธิ์รอบต้นการบูร และศาลเล็ก
  b.at(CAMPHOR.x, terrain(CAMPHOR.x, CAMPHOR.z), CAMPHOR.z, 0, () => {
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; b.ball(0.32, 0.17, 0.17, Math.cos(a) * 2.02, 2.1 - Math.abs(Math.sin(a * 2)) * 0.08, Math.sin(a) * 2.02, '#dcc78c', { ry: 90 - a * 180 / Math.PI, seg: 8 }); }
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; b.box(0.2, 0.55, 0.02, Math.cos(a) * 2.2, 1.45, Math.sin(a) * 2.2, '#fffdf2', { ry: 90 - a * 180 / Math.PI }); }
  });
  // ราวตากผ้า
  for (const [x, z] of [[31, 9.2], [46, 38.5]]) b.at(x, terrain(x, z), z, 0, () => { for (const s of [2, -2]) b.cyl(0.05, 0.05, 2, s, 0, 0, '#c9b98e'); b.cyl(0.03, 0.03, 4.4, 0, -0.3, 0, '#c9b98e', { rz: 90 }); b.cyl(0.03, 0.03, 4.3, 0, -0.3, 0, '#c9b98e', { rz: 90 }); b.box(4.3, 0.04, 0.04, 0, 1.9, 0, '#c9b98e'); ['#fffaf0', '#9ec3e6', '#fffaf0', '#f2b9a8', '#f5df9a'].forEach((c, i) => b.box(0.66, 0.9 + (i % 2) * 0.25, 0.03, -1.55 + i * 0.77, 0.98 - (i % 2) * 0.25, 0, c, { rx: 4 })); });
  // กำแพงหินเตี้ยและพุ่มไฮเดรนเยีย
  const bush = (x, z, flower) => { const y = terrain(x, z); for (let i = 0; i < 4; i++) b.ball(0.4, 0.34, 0.4, x + (r() - 0.5) * 0.7, y + 0.28, z + (r() - 0.5) * 0.7, i % 2 ? '#4f8f45' : '#5f9f4c', { seg: 9 }); for (let i = 0; i < 9; i++) { const a = r() * 6.3, q = 0.2 + r() * 0.42; b.ball(0.13, 0.11, 0.13, x + Math.cos(a) * q, y + 0.66 - q * 0.5, z + Math.sin(a) * q, flower[Math.floor(r() * flower.length)], { seg: 7 }); } };
  const blue = ['#7f9be8', '#a58be0', '#9fc0f2', '#c79be0'], pink = ['#f2a0bd', '#e884b0', '#f7c3d2'];
  for (let i = 0; i < 9; i++) bush(-2.6 - r() * 0.4, -14.5 - i * 1.5, blue);
  for (let i = 0; i < 6; i++) { bush(3.0 + r() * 0.5, -36 - i * 1.6, i % 2 ? pink : blue); bush(-3.2 - r() * 0.5, -36 - i * 1.6, blue); }
  for (const [x0, x1, z] of [[18.5, 29, 19.2], [33.5, 43, 19.4], [47, 58, 19.8], [21.5, 26, 26.5], [36.5, 42.5, 26.8]]) {
    if (z > 25) { for (let x = x0; x < x1; x += 1.3) bush(x, z, pink); continue; }
    for (let x = x0; x < x1; x += 0.52) for (let k = 0; k < 2; k++) if (Math.abs(x - (x0 + x1) / 2) > 1.2) b.rock(0.33, x + k * 0.2, terrain(x, z) + 0.14 + k * 0.34, z, ['#a7a596', '#96978a', '#b5b1a0'][Math.floor(r() * 3)]);
  }
  // หินริมลำธาร
  for (let i = 0; i < 260; i++) { const x = -88 + r() * 176; if (Math.abs(x) < 2.6) continue; const s = r() < 0.5 ? -1 : 1, z = riverZ(x) + s * (2.3 + r() * 1.5); b.rock(0.14 + r() ** 3 * 0.34, x, terrain(x, z) + 0.05, z, ['#a9aa9d', '#8f9489', '#bcb8a8'][i % 3]); }
  // เสาธงปลาคาร์ป (ตัวปลาอยู่ใน actors)
  b.cyl(0.07, 0.05, 9, 35, 0, 28.2, '#e8e2d2'); b.ball(0.2, 0.2, 0.2, 35, 9.1, 28.2, '#f2c14a');
  // จิโซหินริมทาง
  for (let i = 0; i < 3; i++) b.at(-3.4 - i * 0.62, terrain(-3.4, -31.2), -31.2, 0, () => { b.cyl(0.18, 0.14, 0.5, 0, 0, 0, '#b3b1a4'); b.ball(0.15, 0.16, 0.15, 0, 0.62, 0, '#c2c0b3'); b.cyl(0.19, 0.13, 0.17, 0, 0.34, 0.02, VERMILION); b.ball(0.16, 0.08, 0.16, 0, 0.72, 0, VERMILION); });
  // เล้าไก่
  b.at(31, terrain(31, -41), -41, 0, () => { b.box(2, 1.1, 1.5, 0, 0.35, 0, '#a5764c'); b.box(0.5, 0.6, 0.05, 0, 0.4, 0.76, DARK); for (const s of [1, -1]) b.box(2.4, 0.08, 1.15, 0, 1.5, s * 0.45, '#8a4b38', { rx: s * 32 }); b.box(0.5, 0.05, 1.1, 0, 0.12, 1.2, '#b98a5a', { rx: 22 }); for (const x of [-0.8, 0.8]) for (const z of [-0.6, 0.6]) b.box(0.1, 0.4, 0.1, x, 0, z, WOOD); });
  // กองฟืนข้างโรงนา ฟางมัด
  for (let r0 = 0; r0 < 4; r0++) for (let i = 0; i < 8 - r0; i++) b.cyl(0.13, 0.13, 0.8, 36.4, terrain(36.4, -40) + 0.02 + r0 * 0.23 - 0.27, -42 + i * 0.27 + r0 * 0.13, '#c79a66', { rz: 90, seg: 7 });
  for (const [x, z] of [[47.5, -39], [48.9, -38.4], [48.2, -39.9]]) b.cyl(0.6, 0.6, 0.9, x, terrain(x, z), z, '#dcbc66', { seg: 14 });
  // คันนามีหลักไม้
  for (const p of PADDIES) for (const s of [1, -1]) b.cyl(0.05, 0.04, 0.8, p.x + s * p.hx, -0.1, p.z - p.hz, WOOD);
}

export function buildVillage(b) {
  HOUSES.forEach(h => house(b, h));
  shrine(b); bridge(b); railway(b); smallThings(b);
}

/** ระยะจากผนังอาคารที่ใกล้ที่สุด */
export function houseDist(x, z) {
  let m = Infinity;
  for (const h of [...HOUSES, { ...SHRINE, ry: 0 }]) {
    const side = Math.abs(h.ry) === 90, hx = (side ? h.d : h.w) / 2, hz = (side ? h.w : h.d) / 2;
    m = Math.min(m, Math.hypot(Math.max(0, Math.abs(x - h.x) - hx), Math.max(0, Math.abs(z - h.z) - hz)));
  }
  return m;
}
export { roadEdge, noise };
