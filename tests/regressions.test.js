import test from 'node:test';
import assert from 'node:assert/strict';
import { BRIDGE, PLATFORM, RAIL_Z, bridgeTop, staticColliders } from '../game/src/layout.js';
import { TRAIN_PERIOD, newDog, restoreDog, stepDog, trainAt } from '../game/src/logic.js';

const still = { x: 0, z: 0 };

test('โหลดเซฟบนสะพานและชานชาลาแล้วยังยืนอยู่ที่เดิม', () => {
  const colliders = staticColliders();
  for (const [x, z, y] of [[0, BRIDGE.z, bridgeTop(0, BRIDGE.z)], [13, 60, PLATFORM.top], [13, 61.5, PLATFORM.top]]) {
    const dog = restoreDog({ x, y, z });
    stepDog(dog, still, 1 / 60, colliders);
    assert.ok(Math.hypot(dog.x - x, dog.z - z) < 0.01 && Math.abs(dog.y - y) < 0.05, `${x},${z} -> ${dog.x},${dog.y},${dog.z}`);
  }
});

test('เซฟตำแหน่งที่เสียหายกลับไปเริ่มที่จุดเริ่มเกม', () => {
  for (const s of [undefined, {}, { x: 'a', z: 1 }, { x: 500, z: 0 }, { x: NaN, z: 0 }]) assert.deepEqual(restoreDog(s), newDog());
  assert.ok(restoreDog({ x: 0, z: 40, y: 900 }).y < 5);
});

test('เซฟตอนยืนชิดขอบแผนที่แล้วโหลดกลับที่เดิม', () => {
  const colliders = staticColliders();
  for (let a = 0; a < 6.28; a += 0.05) {
    const dog = Object.assign(newDog(), { x: Math.cos(a) * 95, z: Math.sin(a) * 95 });
    stepDog(dog, still, 1 / 60, colliders);
    const back = restoreDog(JSON.parse(JSON.stringify(dog)));
    assert.ok(Math.hypot(back.x - dog.x, back.z - dog.z) < 0.01, `มุม ${a}`);
  }
});

test('รถไฟดันไข่ดาวออกข้างราง ไม่ลากไปตามราง', () => {
  for (const x of [0, -40]) for (const dz of [0, 0.5, -0.5]) for (const fps of [30, 60]) {
    const dog = Object.assign(newDog(), { x, z: RAIL_Z + dz });
    const train = { x: 999, z: RAIL_Z, hx: 6.3, hz: 1.35, top: 6, lane: true }, colliders = [...staticColliders(), train];
    for (let t = 0; t < TRAIN_PERIOD; t += 1 / fps) { const s = trainAt(t); train.x = s.visible ? s.x : 999; stepDog(dog, still, 1 / fps, colliders); }
    assert.ok(Math.abs(dog.x - x) < 1, `x ${x} -> ${dog.x}`);
    assert.ok(Math.abs(dog.z - RAIL_Z) >= 1.35, `z ${dog.z}`);
  }
});
