// กติกาเกมและฟิสิกส์ของไข่ดาว: ฟังก์ชันล้วน ทดสอบได้ด้วย node --test
import { BOUND, EGGS, FRIENDS, HEROES, PLACES, WATER_Y, clamp, lerp, terrain } from './layout.js';

export const STEP = 0.35;        // ความสูงที่ก้าวขึ้นได้เองโดยไม่ต้องกระโดด
export const RADIUS = 0.32;
export const WALK = 2.6, RUN = 6.4, JUMP = 5.4, GRAVITY = 14;

const topOf = (c, x, z) => (typeof c.top === 'function' ? c.top(x, z) : c.top);
const inside = (c, x, z) => (c.r ? Math.hypot(x - c.x, z - c.z) < c.r : Math.abs(x - c.x) < c.hx && Math.abs(z - c.z) < c.hz);

/** ความสูงพื้นที่เหยียบได้จริง ณ จุดนั้น เมื่อเท้าอยู่ที่ระดับ y */
export function groundAt(x, z, y, colliders) {
  let g = terrain(x, z);
  for (const c of colliders) if (inside(c, x, z)) {
    const t = topOf(c, x, z);
    if (t <= y + STEP) g = Math.max(g, t);
  }
  return g;
}

/** ดันตำแหน่งออกจากสิ่งกีดขวางที่สูงเกินก้าว */
export function resolve(x, z, y, colliders, radius = RADIUS) {
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const c of colliders) {
      if (topOf(c, x, z) <= y + STEP) continue;
      if (c.r) {
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), min = c.r + radius;
        if (d >= min) continue;
        if (d < 1e-6) x = c.x + min; else { x = c.x + dx / d * min; z = c.z + dz / d * min; }
        moved = true;
        continue;
      }
      if (c.lane) { // รถไฟ: ดันออกข้างรางเท่านั้น
        if (Math.abs(x - c.x) >= c.hx + radius || Math.abs(z - c.z) >= c.hz + radius) continue;
        z = c.z + (z < c.z ? -1 : 1) * (c.hz + radius);
        moved = true;
        continue;
      }
      const nx = clamp(x, c.x - c.hx, c.x + c.hx), nz = clamp(z, c.z - c.hz, c.z + c.hz);
      const dx = x - nx, dz = z - nz, d = Math.hypot(dx, dz);
      if (d >= radius) continue;
      if (d > 1e-6) { x = nx + dx / d * radius; z = nz + dz / d * radius; }
      else { // อยู่ในกล่อง: ออกทางด้านที่ใกล้ที่สุด
        const px = c.hx + radius - Math.abs(x - c.x), pz = c.hz + radius - Math.abs(z - c.z);
        if (px < pz) x += (x < c.x ? -px : px); else z += (z < c.z ? -pz : pz);
      }
      moved = true;
    }
    if (!moved) break;
  }
  const d = Math.hypot(x, z);
  if (d > BOUND) { x *= BOUND / d; z *= BOUND / d; }
  return { x, z };
}

export const newDog = (x = 0, z = 47) => ({ x, z, y: terrain(x, z), vy: 0, yaw: Math.PI, speed: 0, grounded: true, wading: false });

/** คืนตำแหน่งจากเซฟ ถ้าข้อมูลใช้ไม่ได้ให้เริ่มที่จุดเริ่มเกม */
export function restoreDog(s) {
  if (!Number.isFinite(s?.x) || !Number.isFinite(s?.z) || Math.hypot(s.x, s.z) > BOUND + 0.01) return newDog();
  const dog = newDog(s.x, s.z);
  if (Number.isFinite(s.y)) dog.y = clamp(s.y, dog.y, dog.y + 2.6); // เคยยืนบนสะพานหรือชานชาลา
  return dog;
}

export function angleTo(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** ขยับไข่ดาวหนึ่งเฟรม input = {x, z ทิศในโลก ขนาด 0..1, run, jump} */
export function stepDog(dog, input, dt, colliders) {
  dt = Math.min(dt, 0.05);
  const mag = Math.min(1, Math.hypot(input.x, input.z));
  const water = terrain(dog.x, dog.z) < WATER_Y - 0.12 && dog.y < WATER_Y + 0.05;
  let target = mag * (input.run ? RUN : WALK);
  if (water) target *= 0.55;
  dog.speed = lerp(dog.speed, target, 1 - Math.exp(-dt * (target > dog.speed ? 7 : 10)));
  if (dog.speed < 0.02 && !mag) dog.speed = 0;
  if (mag > 0.05) dog.yaw += angleTo(dog.yaw, Math.atan2(input.x, input.z)) * (1 - Math.exp(-dt * 11));

  const p = resolve(dog.x + Math.sin(dog.yaw) * dog.speed * dt, dog.z + Math.cos(dog.yaw) * dog.speed * dt, dog.y, colliders);
  dog.x = p.x; dog.z = p.z;

  dog.jumped = false; dog.landed = false;
  if (input.jump && dog.grounded) { dog.vy = JUMP; dog.grounded = false; dog.jumped = true; }
  const g = groundAt(dog.x, dog.z, dog.y, colliders);
  if (dog.grounded) {
    if (g < dog.y - 0.45) { dog.grounded = false; dog.vy = 0; } // ตกจากขอบ
    else dog.y = g;
  }
  if (!dog.grounded) {
    dog.vy -= GRAVITY * dt;
    dog.y += dog.vy * dt;
    if (dog.y <= g && dog.vy <= 0) { dog.y = g; dog.vy = 0; dog.grounded = true; dog.landed = true; }
  }
  dog.wading = dog.grounded && terrain(dog.x, dog.z) < WATER_Y - 0.12 && dog.y < WATER_Y;
  return dog;
}

export const heroById = id => HEROES.find(h => h.id === id) ?? HEROES[0];
/** แต่ละตัวมีเซฟของตัวเอง ไข่ดาวใช้ชื่อเดิมเพื่อให้เซฟเก่ายังโหลดได้ */
export const saveKey = id => (heroById(id) === HEROES[0] ? 'khaidao-walk-v1' : `khaidao-walk-v1-${id}`);

const KINDS = { places: PLACES, friends: FRIENDS, eggs: EGGS };

/** สมุดบันทึกการเดินเล่นของไข่ดาว */
export class Journal {
  constructor(saved) {
    this.done = {};
    for (const k in KINDS) {
      const ids = new Set(KINDS[k].map(o => o.id));
      this.done[k] = new Set((Array.isArray(saved?.[k]) ? saved[k] : []).filter(id => ids.has(id)));
    }
    this.finished = saved?.finished === true && this.complete; // เซฟที่เก็บไม่ครบยังต้องได้เห็นฉากจบ
  }
  has(kind, id) { return this.done[kind].has(id); }
  /** คืน true เมื่อเป็นครั้งแรก */
  mark(kind, id) {
    if (!KINDS[kind].some(o => o.id === id) || this.done[kind].has(id)) return false;
    this.done[kind].add(id);
    return true;
  }
  count(kind) { return this.done[kind].size; }
  total(kind) { return KINDS[kind].length; }
  get complete() { return Object.keys(KINDS).every(k => this.count(k) === this.total(k)); }
  /** คืน true ครั้งเดียวเมื่อเก็บครบทุกอย่าง ใช้เริ่มฉากดอกไม้ไฟ */
  claimFinale() {
    if (!this.complete || this.finished) return false;
    return (this.finished = true);
  }
  /** สิ่งที่ยังไม่เจอที่ใกล้ที่สุด ใช้กับการดมกลิ่น */
  nearest(x, z) {
    let best = null, bd = Infinity;
    for (const kind in KINDS) for (const o of KINDS[kind]) {
      if (this.done[kind].has(o.id)) continue;
      const d = Math.hypot(o.x - x, o.z - z);
      if (d < bd) { bd = d; best = { kind, id: o.id, x: o.x, z: o.z, distance: d }; }
    }
    return best;
  }
  toJSON() {
    const o = { finished: this.finished };
    for (const k in this.done) o[k] = [...this.done[k]];
    return o;
  }
}

/** สถานที่และไข่ที่อยู่ในระยะตอนนี้ */
export const placeAt = (x, z) => PLACES.find(p => Math.hypot(p.x - x, p.z - z) < p.r) ?? null;
export const eggAt = (x, z, journal) => EGGS.find(e => !journal.has('eggs', e.id) && Math.hypot(e.x - x, e.z - z) < 0.9) ?? null;
export const friendAt = (x, z) => {
  let best = null, bd = 2.2;
  for (const f of FRIENDS) { const d = Math.hypot(f.x - x, f.z - z); if (d < bd) { bd = d; best = f; } }
  return best;
};

/** รถไฟหนึ่งรอบ: วิ่งเข้าจากตะวันตก จอดที่ชานชาลา แล้วออกไปทางตะวันออก */
export const TRAIN_PERIOD = 75;
export function trainAt(time) {
  const t = ((time % TRAIN_PERIOD) + TRAIN_PERIOD) % TRAIN_PERIOD;
  const stop = 15, far = 125;
  let x;
  if (t < 12) { const u = 1 - t / 12; x = stop - (stop + far) * u * u; }
  else if (t < 20) x = stop;
  else if (t < 32) { const u = (t - 20) / 12; x = stop + (far - stop) * u * u; }
  else return { x: far, visible: false, moving: false, warning: t > TRAIN_PERIOD - 3 };
  return { x, visible: true, moving: t < 12 || t >= 20, warning: t < 13 || (t >= 18 && t < 25) };
}
