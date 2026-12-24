// ผังเมือง: ฟังก์ชันล้วน ไม่พึ่ง three.js ใช้ร่วมกันทั้งภาพ ฟิสิกส์ และแผนที่
// หน่วยเป็นเมตร x = ตะวันออก, z = ใต้, y = ขึ้น

export const WORLD = 240;      // ความกว้างพื้นที่ภูมิประเทศ
export const BOUND = 89;       // รัศมีที่ไข่ดาวเดินได้
export const WATER_Y = -0.7;
export const RAIL_Z = 64;

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x, z) {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v);
}
export const fbm = (x, z) => noise(x, z) * 0.55 + noise(x * 2.1 + 7, z * 2.1 + 3) * 0.3 + noise(x * 4.3 + 1, z * 4.3 + 9) * 0.15;

export const ROADS = [
  { w: 1.9, pts: [[0, 82], [0, 40], [2, 30], [4, 20], [3.4, 10], [1, 2], [0, -4], [0, -16], [-1, -28], [0, -40], [0, -51]] },
  { w: 1.6, pts: [[4, 21], [20, 22], [58, 23]] },
  { w: 1.3, pts: [[3.4, 12], [-12, 10], [-40, 9], [-66, 6]] },
  { w: 1.4, pts: [[-1, -28], [20, -31], [58, -34]] },
  { w: 1.2, pts: [[-1, -29], [-25, -32], [-44, -35], [-57, -40]] },
];

function segDist(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
/** ระยะจากขอบถนนที่ใกล้ที่สุด ค่าติดลบคืออยู่บนถนน */
export function roadEdge(x, z) {
  let best = Infinity;
  for (const r of ROADS) for (let i = 1; i < r.pts.length; i++) {
    const a = r.pts[i - 1], b = r.pts[i];
    best = Math.min(best, segDist(x, z, a[0], a[1], b[0], b[1]) - r.w);
  }
  return best;
}

export const riverZ = x => -10 + 5 * Math.sin(x * 0.05);
export const riverDist = (x, z) => Math.abs(z - riverZ(x)) * 0.98;

export const PADDIES = [];
for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) PADDIES.push({ x: -18.5 - 16 * i, z: 24.5 + 16 * j, hx: 7.1, hz: 7.1 });
/** ระยะเข้าไปในแปลงนา ค่าบวกคืออยู่ในแปลง */
export const paddyInset = (x, z) => PADDIES.reduce((m, p) => Math.max(m, Math.min(p.hx - Math.abs(x - p.x), p.hz - Math.abs(z - p.z))), -Infinity);

// ry เป็นองศาที่หน้าบ้านหัน: 0 = ใต้ (+z), 90 = ตะวันออก, 180 = เหนือ, -90 = ตะวันตก
export const HOUSES = [
  { id: 'shop', x: 11.4, z: 12, ry: -90, w: 8, d: 6, h: 2.7, two: true, roof: 'tile', tint: 0 },
  { id: 'h1', x: 25, z: 13, ry: 0, w: 9, d: 6.5, h: 2.7, two: true, roof: 'tile', tint: 1 },
  { id: 'h2', x: 39, z: 13.5, ry: 0, w: 8, d: 6, h: 2.7, roof: 'tile', tint: 2 },
  { id: 'h3', x: 53, z: 13.5, ry: 0, w: 9, d: 6.5, h: 2.7, two: true, roof: 'tile', tint: 0 },
  { id: 'h4', x: 16, z: 32, ry: 180, w: 9, d: 6.5, h: 2.7, roof: 'tile', tint: 2 },
  { id: 'h5', x: 31, z: 33, ry: 180, w: 9, d: 7, h: 2.7, two: true, roof: 'tile', tint: 1 },
  { id: 'h6', x: 47, z: 33, ry: 180, w: 8, d: 6, h: 2.7, roof: 'tile', tint: 0 },
  { id: 'mill', x: 14, z: 0.2, ry: 0, w: 6, d: 5, h: 2.6, roof: 'thatch', tint: 0 },
  { id: 'farm', x: 22, z: -42, ry: 0, w: 11, d: 7, h: 2.6, roof: 'thatch', tint: 0 },
  { id: 'barn', x: 42, z: -43, ry: 0, w: 8, d: 6, h: 2.6, roof: 'thatch', tint: 1 },
  { id: 'station', x: 15, z: 55, ry: 180, w: 9, d: 4, h: 2.7, roof: 'tile', tint: 1 },
];
export const SHRINE = { x: 0, z: -82, w: 7, d: 5.5, h: 2.8 };
export const CAMPHOR = { x: -63, z: -43 };
const PLATEAU = { x: 0, z: -80, h: 9 };

const padDist = (x, z) => HOUSES.reduce((m, h) => Math.min(m, Math.hypot(x - h.x, z - h.z)), Infinity);

/** ความสูงพื้นดิน ไม่รวมสะพานและชานชาลา */
export function terrain(x, z) {
  const d = Math.hypot(x, z), rd = riverDist(x, z);
  const inset = paddyInset(x, z);
  const free = smooth(1, 9, roadEdge(x, z)) * smooth(6, 13, padDist(x, z)) * smooth(-1, -8, inset) * smooth(4, 10, rd) * smooth(4, 9, Math.abs(z - RAIL_Z));
  let h = (fbm(x * 0.06, z * 0.06) - 0.3) * 1.7 * free;
  // เขาโอบเมือง เว้นช่องตามแม่น้ำให้เห็นทิวเขาไกล
  h += smooth(82, 122, d) * 27 * (0.55 + 0.9 * fbm(x * 0.028 + 5, z * 0.028)) * smooth(3, 26, rd);
  h += 4 * (1 - smooth(4, 19, Math.hypot(x - CAMPHOR.x, z - CAMPHOR.z)));
  const plateau = PLATEAU.h * (1 - smooth(14, 27, Math.hypot(x - PLATEAU.x, z - PLATEAU.z)));
  h = Math.max(h, plateau);
  if (z > -66 && z < -40) h = lerp(h, clamp((-51 - z) / 15, 0, 1) * PLATEAU.h, 1 - smooth(2.4, 5, Math.abs(x)));
  // รางรถไฟราบจนถึงปากอุโมงค์
  const rail = (1 - smooth(3.5, 9, Math.abs(z - RAIL_Z))) * (1 - smooth(97, 99, Math.abs(x)));
  h = lerp(h, 0, rail);
  h = lerp(h, -0.32, smooth(0, 0.7, inset));
  return h - 1.6 * (1 - smooth(1.5, 3.8, rd));
}

export const BRIDGE = { x: 0, z: -10, hx: 1.7, hz: 4.8 };
const bridgeTop = (x, z) => 0.08 + 0.75 * Math.cos(clamp((z - BRIDGE.z) / BRIDGE.hz, -1, 1) * Math.PI / 2);
export { bridgeTop };

export const PLATFORM = { x: 15, z: 60.2, hx: 9, hz: 1.5, top: 0.9 };

/** สิ่งกีดขวางถาวร กล่อง {x,z,hx,hz,top} หรือวงกลม {x,z,r,top} ถ้า top ต่ำพอจะกลายเป็นพื้นให้เหยียบ */
export function staticColliders() {
  const out = [];
  const box = (x, z, hx, hz, top) => out.push({ x, z, hx, hz, top });
  const pole = (x, z, r, top = 9) => out.push({ x, z, r, top: terrain(x, z) + top });
  for (const h of HOUSES) {
    const side = Math.abs(h.ry) === 90;
    box(h.x, h.z, (side ? h.d : h.w) / 2, (side ? h.w : h.d) / 2, 7);
    if (h.id === 'mill' || h.id === 'station') continue;
    const a = h.ry * Math.PI / 180, o = h.d / 2 + 0.5; // ระเบียงหน้าบ้าน กระโดดขึ้นไปนั่งได้
    box(h.x + Math.sin(a) * o, h.z + Math.cos(a) * o, side ? 0.5 : h.w / 2 - 0.4, side ? h.w / 2 - 0.4 : 0.5, 0.5);
  }
  box(SHRINE.x, SHRINE.z, SHRINE.w / 2, SHRINE.d / 2, 18);
  out.push({ ...BRIDGE, top: bridgeTop });
  for (const s of [-1, 1]) box(s * 1.68, BRIDGE.z, 0.08, 4.4, 1.7);
  box(PLATFORM.x, PLATFORM.z, PLATFORM.hx, PLATFORM.hz, PLATFORM.top);
  box(5.6, 60.2, 0.4, 1.5, 0.6); box(4.8, 60.2, 0.4, 1.5, 0.3);
  for (const s of [-1, 1]) {
    pole(s * 2.3, -48.5, 0.28); pole(s * 2.0, -68.5, 0.25);
    pole(s * 2.9, -73, 0.5, 1.7);
    pole(s * 2.4, RAIL_Z + s * 2.7, 0.22, 2.6); // เสาไม้กั้นรถไฟ
  }
  pole(CAMPHOR.x, CAMPHOR.z, 2.2, 20);
  box(-4.6, 40, 0.9, 1.7, 2.6); // ศาลารอรถเมล์
  box(7.2, 17.4, 0.45, 0.5, 1.9); // ตู้กดน้ำ
  pole(6.8, 7.3, 0.25, 1.3); // ตู้ไปรษณีย์
  for (const f of FRIENDS) out.push({ x: f.x, z: f.z, r: 0.3, top: terrain(f.x, f.z) + (f.y ?? 0) + 1.4 });
  return out;
}

export const PLACES = [
  { id: 'shop', x: 6.4, z: 12, r: 3.2, name: 'ร้านขนมดากาชิ', note: 'กลิ่นเซมเบ้ลอยมาเลย จมูกฟุดฟิดไม่หยุด' },
  { id: 'bus', x: -2.6, z: 40, r: 3, name: 'ป้ายรถเมล์ริมนา', note: 'นั่งรอรถเมล์กับสายลม ไม่ได้จะไปไหนหรอก' },
  { id: 'paddy', x: -26.5, z: 12, r: 4, name: 'หุ่นไล่กาชายนา', note: 'คนตัวแข็งคนนี้ไม่ยอมลูบหัวเราสักที' },
  { id: 'mill', x: 8.6, z: -2.6, r: 3.4, name: 'กังหันน้ำเก่า', note: 'ล้อไม้หมุนตุ้บ ๆ น้ำกระเซ็นใส่จมูกเย็นเจี๊ยบ' },
  { id: 'camphor', x: -58.5, z: -40, r: 4.5, name: 'ต้นการบูรยักษ์', note: 'ต้นไม้ใหญ่ที่สุดในโลก ใต้ใบไม้มีเสียงกระซิบ' },
  { id: 'shrine', x: 0, z: -76, r: 4, name: 'ศาลเจ้าบนเนิน', note: 'ปีนบันไดมาจนถึงยอด มองเห็นทั้งหมู่บ้านเลย' },
  { id: 'station', x: 13, z: 60, r: 5, name: 'สถานีรถไฟเล็ก ๆ', note: 'รถไฟคันเดียวแล่นมา เสียงกึงกังเหมือนหัวใจเต้น' },
  { id: 'sunflower', x: 0, z: 78, r: 4.5, name: 'ทุ่งทานตะวัน', note: 'ดอกไม้สูงกว่าเราตั้งเยอะ หน้ากลมเหมือนไข่ดาวเลย' },
];

/** ตัวละครที่เลือกเล่นได้ ตัวแรกคือค่าเริ่มต้น */
export const HEROES = [
  { id: 'khaidao', name: 'ไข่ดาว', looks: 'หน้าลาย' },
  { id: 'khaifu', name: 'ไข่ฟู', looks: 'ขนฟู' },
];
/** เติมชื่อและลักษณะของตัวละครลงในบทพูด */
export const speak = (text, hero) => text.replaceAll('{name}', hero.name).replaceAll('{looks}', hero.looks);

export const FRIENDS = [
  { id: 'hana', x: 6.9, z: 9.6, ry: -90, name: 'ยายฮานะ', lines: ['อ้าว {name} ออกมาเดินเล่นคนเดียวอีกแล้วเหรอ เก่งจริง ๆ', 'แม่ไก่ที่ฟาร์มทำไข่หายไป 10 ฟอง ถ้าหนูดมเจอก็ช่วยเก็บหน่อยนะ'] },
  { id: 'ken', x: -24, z: 13.2, ry: 180, name: 'ลุงเคน', lines: ['ข้าวปีนี้งามดีนะ{name} ลมพัดทีเหมือนทะเลสีเขียว', 'ลงไปลุยน้ำได้ แต่อย่าเหยียบต้นข้าวของลุงล่ะ'] },
  { id: 'mio', x: -3.0, z: 37.4, ry: 90, name: 'มิโอะ', lines: ['{name}! มานั่งรอรถเมล์เป็นเพื่อนเราหน่อยสิ', 'รู้ไหม ใต้ต้นการบูรยักษ์ฝั่งโน้น เขาว่ามีเทพเจ้าป่าอยู่นะ'] },
  { id: 'eki', x: 20.5, z: 60.1, ry: -90, name: 'นายสถานีโมริ', y: 0.9, lines: ['ตรงเวลาเป๊ะเลยนะ {name} ผู้โดยสารคนโปรดของผม', 'ได้ยินเสียงระฆังเมื่อไร ให้ถอยห่างจากรางนะ'] },
  { id: 'tora', x: 5.4, z: -23.5, ry: -60, name: 'แมวโทระ', lines: ['เมี้ยว... เจ้าเด็ก{looks} วันนี้มาถึงถิ่นข้าเลยเหรอ', 'ขึ้นบันไดหินไปสิ ข้างบนนั้นลมดีที่สุดในหมู่บ้าน'] },
];

export const EGGS = [
  [16.5, -33.5], [30, -37], [50.5, -30.5], [-10.4, -26], [-33, -37.5],
  [-50, 13.5], [-9.6, 32.5], [36, 26.5], [58, 18], [-7, 72],
].map(([x, z], id) => ({ id, x, z }));
