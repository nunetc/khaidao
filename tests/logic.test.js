import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  WALK, RUN, TRAIN_PERIOD, Journal, eggAt, friendAt, groundAt, newDog, placeAt, resolve, stepDog, trainAt,
} from '../game/src/logic.js';
import {
  BOUND, EGGS, FRIENDS, HOUSES, PLACES, PLATFORM, WATER_Y, riverZ, staticColliders, terrain,
} from '../game/src/layout.js';

const COLLIDERS = staticColliders();
const DT = 1 / 60;
const EPS = 1e-6;
const IDLE = { x: 0, z: 0, run: false, jump: false };
const go = (x, z, extra = {}) => ({ ...IDLE, x, z, ...extra });

/** เดินต่อเนื่องตามเวลา เรียก check หลังทุกเฟรม */
function simulate(dog, input, seconds, check = () => {}, dt = DT) {
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    stepDog(dog, typeof input === 'function' ? input(dog, i) : input, dt, COLLIDERS);
    check(dog, i);
  }
  return dog;
}

/** เดินตรงไปหาเป้าหมาย คืน true เมื่อถึงภายในเวลาที่กำหนด */
function walkTo(dog, x, z, seconds, { run = false, check = () => {} } = {}) {
  for (let i = 0; i < seconds / DT; i++) {
    const dx = x - dog.x, dz = z - dog.z, d = Math.hypot(dx, dz);
    if (d < 0.3) return true;
    stepDog(dog, go(dx / d, dz / d, { run }), DT, COLLIDERS);
    check(dog);
  }
  return false;
}

const at = d => `(${d.x.toFixed(2)}, ${d.y.toFixed(2)}, ${d.z.toFixed(2)})`;

/** ขนาดครึ่งหนึ่งของตัวบ้านตามแกนโลก */
const halfSize = h => (Math.abs(h.ry) === 90 ? [h.d / 2, h.w / 2] : [h.w / 2, h.d / 2]);
const insideHouse = d => HOUSES.find(h => {
  const [hx, hz] = halfSize(h);
  return Math.abs(d.x - h.x) < hx - EPS && Math.abs(d.z - h.z) < hz - EPS;
});

function assertSane(d, label = '') {
  for (const k of ['x', 'y', 'z', 'vy', 'yaw', 'speed']) assert.ok(Number.isFinite(d[k]), `${label} ${k}=${d[k]}`);
  assert.ok(Math.hypot(d.x, d.z) <= BOUND + EPS, `${label} ออกนอกขอบเขตที่ ${at(d)}`);
  assert.equal(insideHouse(d)?.id, undefined, `${label} อยู่ในตัวบ้านที่ ${at(d)}`);
  assert.ok(d.y >= terrain(d.x, d.z) - 0.05, `${label} จมดินที่ ${at(d)}`);
}

const isFree = (x, z, y) => {
  const p = resolve(x, z, y, COLLIDERS);
  return Math.hypot(p.x - x, p.z - z) < EPS && Math.hypot(x, z) <= BOUND;
};

describe('การเดินและวิ่ง', () => {
  for (const [name, run, max] of [['เดิน', false, WALK], ['วิ่ง', true, RUN]]) {
    it(`${name}เร่งถึงความเร็วสูงสุดและไม่เกิน`, () => {
      const d = newDog();
      let px = d.x, pz = d.z, v = 0;
      simulate(d, go(0, -1, { run }), 2.5, () => {
        v = Math.hypot(d.x - px, d.z - pz) / DT;
        assert.ok(v <= max * 1.001, `ความเร็ว ${v} เกิน ${max}`);
        [px, pz] = [d.x, d.z];
      });
      assert.ok(v > max * 0.95, `ความเร็วสุดท้าย ${v} ไม่ถึง ${max}`);
      assert.ok(d.z < 47 && Math.abs(d.x) < 0.1, `ไปผิดทิศ ${at(d)}`);
    });
  }

  it('กดเฉียงไม่ทำให้เร็วเกินความเร็วเดิน', () => {
    const d = newDog();
    let px = d.x, pz = d.z;
    simulate(d, go(1, 1), 1.5, () => {
      assert.ok(Math.hypot(d.x - px, d.z - pz) / DT <= WALK * 1.001);
      [px, pz] = [d.x, d.z];
    });
    assert.ok(d.x > 1 && d.z > 48);
  });

  it('ปล่อยปุ่มแล้วหยุดนิ่ง', () => {
    const d = simulate(newDog(), go(0, -1, { run: true }), 1.5);
    simulate(d, IDLE, 3);
    const { x, z } = d;
    simulate(d, IDLE, 1);
    assert.ok(Math.hypot(d.x - x, d.z - z) < 0.01);
  });

  for (const [name, run, max] of [['เดิน', false, WALK], ['วิ่ง', true, RUN]]) {
    it(`${name}ในแม่น้ำช้าลงและ wading เป็นจริง`, () => {
      const start = 30;
      const d = newDog(start, riverZ(start));
      assert.ok(terrain(d.x, d.z) < WATER_Y, 'กลางแม่น้ำต้องอยู่ใต้ผิวน้ำ');
      let px, pz, v;
      simulate(d, dog => { // เดินตามแนวกลางแม่น้ำ
        const dz = riverZ(dog.x + 1) - dog.z, l = Math.hypot(1, dz);
        [px, pz] = [dog.x, dog.z];
        return go(1 / l, dz / l, { run });
      }, 2, () => {
        v = Math.hypot(d.x - px, d.z - pz) / DT;
        assert.equal(d.wading, true, `wading ต้องเป็นจริงที่ ${at(d)}`);
      });
      assert.ok(v > 0.1 && v < max * 0.9, `ความเร็วในน้ำ ${v}`);
    });
  }

  it('บนบก wading เป็นเท็จ', () => {
    simulate(newDog(), go(0, -1), 1, d => assert.equal(d.wading, false));
  });
});

describe('การกระโดด', () => {
  const jump = airInput => {
    const d = newDog();
    stepDog(d, go(0, 0, { jump: true }), DT, COLLIDERS);
    assert.equal(d.grounded, false);
    const ys = [d.y];
    for (let i = 0; i < 300 && !d.grounded; i++) {
      stepDog(d, airInput, DT, COLLIDERS);
      ys.push(d.y);
    }
    return { d, ys };
  };

  it('ลอยขึ้นแล้วตกกลับลงพื้น', () => {
    const y0 = newDog().y;
    const { d, ys } = jump(IDLE);
    assert.ok(Math.max(...ys) > y0 + 0.5, 'ต้องสูงพอขึ้นระเบียง 0.5');
    assert.equal(d.grounded, true);
    assert.ok(Math.abs(d.y - y0) < 0.01);
    simulate(d, IDLE, 1, () => assert.equal(d.grounded, true));
  });

  it('กดกระโดดกลางอากาศไม่มีผล', () => {
    const plain = jump(IDLE).ys, spam = jump(go(0, 0, { jump: true })).ys;
    assert.ok(Math.max(...spam) <= Math.max(...plain) + EPS);
    assert.ok(Math.abs(spam.length - plain.length) <= 1);
  });

  it('ลงพื้นแล้วกระโดดใหม่ได้', () => {
    const { d } = jump(IDLE);
    stepDog(d, go(0, 0, { jump: true }), DT, COLLIDERS);
    assert.equal(d.grounded, false);
  });
});

describe('สิ่งกีดขวางและขอบเขต', () => {
  for (const h of HOUSES) {
    it(`วิ่งเข้าบ้าน ${h.id} จากทุกทิศไม่ทะลุ (ทั้งวิ่งและกระโดด)`, () => {
      const [hx, hz] = halfSize(h);
      let tried = 0;
      for (let i = 0; i < 24; i++) for (const jumping of [false, true]) {
        const a = i / 24 * Math.PI * 2, r = Math.hypot(hx, hz) + 1.5;
        const x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r;
        if (!isFree(x, z, terrain(x, z))) continue;
        tried++;
        const input = go(-Math.cos(a), -Math.sin(a), { run: true, jump: jumping });
        simulate(newDog(x, z), input, 4, d => assertSane(d, `ทิศ ${i * 15} องศา`));
      }
      assert.ok(tried >= 12, `จุดเริ่มที่ใช้ได้มีแค่ ${tried}`);
    });
  }

  it('วิ่งออกขอบโลกทุกทิศไม่เกิน BOUND', () => {
    let reached = 0;
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const x = c * (BOUND - 6), z = s * (BOUND - 6);
      if (!isFree(x, z, terrain(x, z))) continue;
      const d = simulate(newDog(x, z), go(c, s, { run: true }), 5, d => assertSane(d, `ทิศ ${i * 5} องศา`));
      if (Math.hypot(d.x, d.z) > BOUND - 1) reached++;
    }
    assert.ok(reached >= 60, `ไปถึงขอบได้แค่ ${reached} ทิศ`);
  });
});

describe('เส้นทางที่ต้องเดินได้', () => {
  for (const [name, from, to] of [['ขาไป', -3, -17], ['ขากลับ', -17, -3]]) for (const run of [false, true]) {
    it(`ข้ามสะพาน${name}โดยไม่ตกน้ำ (${run ? 'วิ่ง' : 'เดิน'})`, () => {
      const d = newDog(0, from);
      const check = () => {
        assert.equal(d.wading, false, `ตกน้ำที่ ${at(d)}`);
        assert.ok(d.y > WATER_Y, `ต่ำกว่าผิวน้ำที่ ${at(d)}`);
      };
      assert.ok(walkTo(d, 0, to, 15, { run, check }), `ข้ามไม่ถึง หยุดที่ ${at(d)}`);
    });
  }

  it('ขึ้นชานชาลาทางบันไดฝั่งตะวันตกโดยไม่กระโดด', () => {
    const d = newDog(3.5, 60.2);
    assert.ok(walkTo(d, 10, 60.2, 8), `หยุดที่ ${at(d)}`);
    assert.ok(Math.abs(d.y - PLATFORM.top) < 0.01, `สูง ${d.y}`);
    assert.equal(d.grounded, true);
  });

  // โรงสีและสถานีไม่มีระเบียง
  for (const h of HOUSES.filter(h => h.id !== 'mill' && h.id !== 'station')) {
    it(`กระโดดขึ้นระเบียงบ้าน ${h.id}`, () => {
      const a = h.ry * Math.PI / 180, fx = Math.sin(a), fz = Math.cos(a), r = h.d / 2 + 2.2;
      const d = newDog(h.x + fx * r, h.z + fz * r);
      simulate(d, (dog, i) => go(-fx, -fz, { jump: i === 0 }), 2);
      assert.ok(d.grounded && Math.abs(d.y - 0.5) < 0.01, `จบที่ ${at(d)}`);
    });
  }

  it('เดินขึ้นบันไดศาลเจ้าถึงยอดสูงราว 9 เมตร', () => {
    const d = newDog(0, -45);
    assert.ok(walkTo(d, 0, -76, 30), `หยุดที่ ${at(d)}`);
    assert.ok(Math.abs(d.y - 9) < 0.5, `สูง ${d.y}`);
  });
});

/** จุดทั้งหมดที่เดินถึงจากจุดเริ่มเกมโดยไม่กระโดด (ตาราง 0.5 เมตร) */
let reachableCache;
function reachable() {
  if (reachableCache) return reachableCache;
  const S = 0.5, s = newDog(), seen = new Set(), queue = [{ x: s.x, z: s.z, y: s.y }];
  const key = p => `${Math.round(p.x / S)},${Math.round(p.z / S)},${Math.round(p.y / 0.5)}`;
  seen.add(key(queue[0]));
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i];
    for (const [dx, dz] of [[S, 0], [-S, 0], [0, S], [0, -S]]) {
      const x = p.x + dx, z = p.z + dz;
      if (!isFree(x, z, p.y)) continue;
      const q = { x, z, y: groundAt(x, z, p.y, COLLIDERS) };
      if (seen.has(key(q))) continue;
      seen.add(key(q));
      queue.push(q);
    }
  }
  return (reachableCache = queue);
}

describe('เข้าถึงได้ทุกอย่าง', () => {
  it('จุดเริ่มเกมไม่ทับสิ่งกีดขวาง', () => {
    const d = newDog();
    assert.ok(isFree(d.x, d.z, d.y));
    const { x, z } = d;
    simulate(d, IDLE, 0.5);
    assert.ok(Math.hypot(d.x - x, d.z - z) < EPS);
    assertSane(d);
  });
  for (const p of PLACES) it(`สถานที่ ${p.id}`, () => {
    assert.ok(reachable().some(q => placeAt(q.x, q.z)?.id === p.id));
  });
  for (const f of FRIENDS) it(`เพื่อน ${f.id}`, () => {
    assert.ok(reachable().some(q => friendAt(q.x, q.z)?.id === f.id));
  });
  for (const e of EGGS) it(`ไข่ ${e.id}`, () => {
    assert.ok(reachable().some(q => eggAt(q.x, q.z, new Journal())?.id === e.id));
  });
  it('ไข่ที่เก็บแล้วไม่ถูกพบอีก และที่ห่างไกลไม่พบอะไร', () => {
    const j = new Journal(), e = EGGS[0];
    assert.equal(eggAt(e.x, e.z, j).id, e.id);
    j.mark('eggs', e.id);
    assert.equal(eggAt(e.x, e.z, j), null);
    assert.equal(placeAt(1000, 1000), null);
    assert.equal(friendAt(1000, 1000), null);
    assert.equal(eggAt(1000, 1000, j), null);
  });
});

const ALL = [...PLACES.map(o => ['places', o]), ...FRIENDS.map(o => ['friends', o]), ...EGGS.map(o => ['eggs', o])];
const fullJournal = () => {
  const j = new Journal();
  for (const [k, o] of ALL) j.mark(k, o.id);
  return j;
};
const reload = j => new Journal(JSON.parse(JSON.stringify(j)));

describe('Journal', () => {
  it('mark คืน true ครั้งแรกเท่านั้น', () => {
    const j = new Journal();
    for (const [k, o] of ALL) {
      assert.equal(j.has(k, o.id), false);
      assert.equal(j.mark(k, o.id), true);
      assert.equal(j.mark(k, o.id), false);
      assert.equal(j.has(k, o.id), true);
    }
  });

  it('mark ปฏิเสธ id ที่ไม่มีจริง', () => {
    const j = new Journal();
    for (const [k, id] of [['places', 'nope'], ['friends', 'shop'], ['eggs', EGGS.length], ['eggs', -1], ['places', undefined], ['eggs', null]]) {
      assert.equal(j.mark(k, id), false);
      assert.equal(j.has(k, id), false);
    }
    assert.equal(j.count('places') + j.count('friends') + j.count('eggs'), 0);
  });

  it('complete เมื่อครบทุกหมวดเท่านั้น', () => {
    for (const [skipKind, skip] of ALL) {
      const j = new Journal();
      for (const [k, o] of ALL) if (o !== skip) j.mark(k, o.id);
      assert.equal(j.complete, false, `ขาด ${skipKind}/${skip.id}`);
      j.mark(skipKind, skip.id);
      assert.equal(j.complete, true);
    }
  });

  it('claimFinale ไม่ได้ก่อนครบ และได้ครั้งเดียวเมื่อครบ', () => {
    assert.equal(new Journal().claimFinale(), false);
    const j = fullJournal();
    assert.equal(j.claimFinale(), true);
    assert.equal(j.claimFinale(), false);
  });

  it('claimFinale ไม่ซ้ำหลังโหลดเซฟ แต่ยังได้ถ้าเซฟก่อนรับ', () => {
    const j = fullJournal(), before = reload(j);
    j.claimFinale();
    assert.equal(reload(j).claimFinale(), false);
    assert.equal(before.claimFinale(), true);
  });

  it('JSON round trip ได้เหมือนเดิม', () => {
    const part = new Journal();
    part.mark('places', 'mill');
    part.mark('friends', 'tora');
    part.mark('eggs', 0);
    part.mark('eggs', 7);
    for (const j of [new Journal(), part, fullJournal()]) {
      const k = reload(j);
      for (const [kind, o] of ALL) assert.equal(k.has(kind, o.id), j.has(kind, o.id));
      assert.equal(k.complete, j.complete);
      assert.deepEqual(JSON.parse(JSON.stringify(k)), JSON.parse(JSON.stringify(j)));
    }
  });

  it('เซฟเสียหายหรือชนิดผิดไม่พัง', () => {
    const bad = [undefined, null, 0, 5, true, '', 'garbage', [], [1, 2], {}, { places: 'shop' }, { places: null, friends: 3, eggs: {} },
      { places: [null, {}, [], 'ghost', 99], friends: [undefined, NaN], eggs: [-1, 1.5, 999, null] }, { finished: 'yes' }];
    for (const s of bad) {
      const j = new Journal(s);
      for (const k of ['places', 'friends', 'eggs']) assert.equal(j.count(k), 0, JSON.stringify(s));
      assert.equal(j.complete, false);
      assert.equal(j.claimFinale(), false);
      assert.equal(j.mark('places', 'shop'), true);
    }
  });

  it('เซฟที่เสียบางส่วนยังเก็บส่วนที่ถูกและไม่นับซ้ำ', () => {
    const j = new Journal({ places: ['shop', 'shop', 'ghost'], friends: 'x', eggs: [2, 999] });
    assert.equal(j.count('places'), 1);
    assert.equal(j.count('eggs'), 1);
    assert.ok(j.has('places', 'shop') && j.has('eggs', 2));
  });

  it('nearest คืนเป้าหมายใกล้สุดที่ยังไม่เสร็จจนครบแล้วเป็น null', () => {
    const j = new Journal(), x = 3, z = 40;
    for (let left = ALL.length; left > 0; left--) {
      const want = Math.min(...ALL.filter(([k, o]) => !j.has(k, o.id)).map(([, o]) => Math.hypot(o.x - x, o.z - z)));
      const n = j.nearest(x, z);
      assert.ok(n);
      assert.ok(Math.abs(Math.hypot(n.x - x, n.z - z) - want) < EPS);
      assert.equal(j.mark(n.kind, n.id), true, 'ต้องเป็นชิ้นที่ยังไม่เสร็จ');
    }
    assert.equal(j.nearest(x, z), null);
  });
});

describe('trainAt', () => {
  const H = 0.01;
  const samples = Array.from({ length: Math.round(TRAIN_PERIOD * 2 / H) + 1 }, (_, i) => ({ t: i * H, ...trainAt(i * H) }));

  it('ตำแหน่งต่อเนื่องตลอดช่วงที่มองเห็น', () => {
    assert.ok(samples.some(s => s.visible));
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1], b = samples[i];
      if (a.visible && b.visible) assert.ok(Math.abs(b.x - a.x) < 0.5, `กระโดดที่ t=${b.t}: ${a.x} -> ${b.x}`);
    }
  });

  it('จอดนิ่งที่สถานี x=15', () => {
    const stopped = samples.filter(s => s.visible && !s.moving);
    assert.ok(stopped.length * H / 2 >= 2, 'ต้องจอดอย่างน้อย 2 วินาทีต่อรอบ');
    for (const s of stopped) assert.ok(Math.abs(s.x - 15) < 1e-3, `t=${s.t} x=${s.x}`);
  });

  it('เตือนก่อนและระหว่างรถผ่านทางข้าม x=0', () => {
    let crossings = 0;
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1], b = samples[i];
      if (!a.visible || !b.visible || a.x > 0 === b.x > 0) continue;
      crossings++;
      for (const s of samples) if (s.t >= b.t - 3 && s.t <= b.t + 0.5) assert.equal(s.warning, true, `ไม่เตือนที่ t=${s.t}`);
    }
    assert.equal(crossings, 2, 'สองรอบต้องผ่านสองครั้ง');
  });

  it('มีช่วงที่ไม่เตือน', () => assert.ok(samples.some(s => !s.warning)));
});

describe('dt ใหญ่ผิดปกติ', () => {
  for (const dt of [0.5, 5, 1000, Infinity]) it(`dt=${dt}`, () => {
    for (const h of HOUSES) {
      const [, hz] = halfSize(h), z = h.z + hz + 1.5; // เริ่มติดบ้านแล้ววิ่งเข้าใส่
      const d = newDog(h.x, z);
      if (!isFree(d.x, d.z, d.y)) continue;
      for (let i = 0; i < 100; i++) {
        stepDog(d, go(0, -1, { run: true, jump: i % 7 === 0 }), dt, COLLIDERS);
        assertSane(d, `${h.id} เฟรม ${i}`);
      }
    }
    const d = newDog();
    stepDog(d, go(0, 0, { jump: true }), dt, COLLIDERS);
    for (let i = 0; i < 300; i++) stepDog(d, IDLE, dt, COLLIDERS);
    assert.equal(d.grounded, true);
    assert.ok(Math.abs(d.y - newDog().y) < 0.01);
    const e = newDog(0, -(BOUND - 6));
    for (let i = 0; i < 200; i++) { stepDog(e, go(1, 0, { run: true }), dt, COLLIDERS); assertSane(e, 'ขอบโลก'); }
  });
});
