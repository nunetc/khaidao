import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FRIENDS, HEROES, speak } from '../game/src/layout.js';
import { heroById, saveKey } from '../game/src/logic.js';

const html = readFileSync(new URL('../game/index.html', import.meta.url), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const UNKNOWN = [null, undefined, '', 'nobody', 'KHAIFU', ' khaifu', 'toString', '__proto__', 0, 1];
const SAMPLE = { id: 'x', name: 'ชื่อทดสอบ', looks: 'ลักษณะทดสอบ' };

describe('รายชื่อตัวละคร', () => {
  it('มีไข่ดาวและไข่ฟูตามลำดับ', () => {
    assert.deepEqual(HEROES.map(h => [h.id, h.name]), [['khaidao', 'ไข่ดาว'], ['khaifu', 'ไข่ฟู']]);
  });

  it('id และชื่อไม่ซ้ำกัน', () => {
    for (const key of ['id', 'name']) assert.equal(new Set(HEROES.map(h => h[key])).size, HEROES.length, key);
  });
});

describe('heroById', () => {
  it('คืนตัวละครตาม id', () => {
    assert.equal(heroById('khaidao').name, 'ไข่ดาว');
    assert.equal(heroById('khaifu').name, 'ไข่ฟู');
  });

  it('id ที่ไม่รู้จัก null และ undefined ได้ตัวเริ่มต้น', () => {
    for (const id of UNKNOWN) assert.equal(heroById(id)?.id, 'khaidao', `id ${String(id)}`);
  });
});

describe('saveKey', () => {
  it('ไข่ดาวใช้ช่องเซฟเดิม', () => {
    assert.equal(saveKey('khaidao'), 'khaidao-walk-v1');
  });

  it('แต่ละตัวใช้ช่องเซฟไม่ซ้ำกัน', () => {
    const keys = HEROES.map(h => saveKey(h.id));
    for (const k of keys) assert.ok(typeof k === 'string' && k.length > 0, String(k));
    assert.equal(new Set(keys).size, HEROES.length, keys.join(', '));
  });

  it('id ที่ไม่รู้จักได้ช่องของตัวเริ่มต้น', () => {
    for (const id of UNKNOWN) assert.equal(saveKey(id), 'khaidao-walk-v1', `id ${String(id)}`);
  });
});

describe('speak', () => {
  it('แทนชื่อและลักษณะทุกตำแหน่ง', () => {
    assert.equal(speak('{name} {looks} {name}{looks}!', SAMPLE), 'ชื่อทดสอบ ลักษณะทดสอบ ชื่อทดสอบลักษณะทดสอบ!');
  });

  it('ข้อความที่ไม่มีตัวแทนไม่เปลี่ยน', () => {
    for (const text of ['', 'สวัสดี  วันนี้ลมดี\n', 'name looks $& $1']) assert.equal(speak(text, SAMPLE), text);
  });
});

describe('บทพูดของเพื่อน', () => {
  for (const hero of HEROES) it(`พูดกับ${hero.name}ถูกตัวทุกบรรทัด`, () => {
    assert.ok(FRIENDS.length > 0);
    for (const f of FRIENDS) {
      assert.ok(f.lines.length > 0, f.id);
      for (const line of f.lines) {
        const said = speak(line, hero);
        assert.doesNotMatch(said, /[{}]/, f.id);
        for (const other of HEROES) if (other.id !== hero.id) for (const key of ['name', 'looks']) {
          assert.ok(other[key], `${other.id} ไม่มี ${key}`);
          assert.ok(!said.includes(other[key]), `${f.id}: "${said}" มี "${other[key]}"`);
        }
      }
    }
  });
});

describe('หน้าเลือกตัวละคร', () => {
  for (const hero of HEROES) it(`มีปุ่มเลือก${hero.name}ปุ่มเดียว`, () => {
    const buttons = html.match(new RegExp(`<button\\b[^>]*\\sid=["']pick-${hero.id}["']`, 'g')) ?? [];
    assert.equal(buttons.length, 1);
  });
});
