// วงรอบหลักของเกม: ผู้เล่นเป็นไข่ดาวหรือไข่ฟู ออกเดินเล่นเองทั้งหมู่บ้าน
import * as THREE from 'three/webgpu';
import { dot, float, length, mix, pass, screenUV, smoothstep, vec3, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { FRIENDS, HEROES, PLACES, RAIL_Z, WATER_Y, WORLD, clamp, riverDist, speak, staticColliders, terrain } from './layout.js';
import { Journal, angleTo, eggAt, friendAt, heroById, newDog, placeAt, restoreDog, saveKey, stepDog } from './logic.js';
import { TIMES, U, blendTime, glowMaterial, hemi, paintMaterial, sceneFog, sun } from './paint.js';
import { Builder } from './builder.js';
import { buildVillage } from './village.js';
import { bakeGround, dogAt, makeFlowers, makeGrass, makeRice, makeSky, makeSunflowers, makeTerrain, makeTrees, makeWater } from './nature.js';
import { Particles, makeActors } from './actors.js';
import { makeDog } from './dog.js';
import { Sound } from './audio.js';

const $ = id => document.getElementById(id);
const HERO = 'khaidao-hero';
const load = id => { try { return JSON.parse(localStorage.getItem(saveKey(id))) ?? {}; } catch { return {}; } };
const lastHero = () => { try { return localStorage.getItem(HERO); } catch { return null; } };
const store = () => { try { localStorage.setItem(HERO, who.id); localStorage.setItem(saveKey(who.id), JSON.stringify({ journal, x: dog.x, y: dog.y, z: dog.z, time: timeIndex, muted: sound.muted })); } catch { /* บางเบราว์เซอร์ไม่ให้เก็บ เกมยังเล่นต่อได้ */ } };

let who = heroById(lastHero()), saved = load(who.id);
const models = {}, sound = new Sound();
sound.muted = saved.muted === true;
const savedTime = s => (Number.isInteger(s.time) && TIMES[s.time] ? s.time : 0);
let journal = new Journal(saved.journal), timeIndex = savedTime(saved);
let dog, scene, camera, renderer, pipeline, hero, actors, colliders, ground, grass, sky, dust, glowFx;
let playing = false, paused = false;

const nextFrame = () => new Promise(r => setTimeout(r, 0));
async function step(pct, text) { $('bar').style.width = pct + '%'; $('loadText').textContent = text; await nextFrame(); }

async function build() {
  await step(5, `ปลุก${who.name}`);
  renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: location.search === '?webgl' });
  await renderer.init();
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  $('stage').append(renderer.domElement);
  scene = new THREE.Scene(); scene.fogNode = sceneFog();
  camera = new THREE.PerspectiveCamera(48, 1, 0.1, 1800);
  scene.add(sun, sun.target, hemi);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.autoUpdate = false; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 190 });
  blendTime(TIMES[timeIndex], 1);

  await step(15, 'ระบายสีทุ่งหญ้า');
  ground = bakeGround();
  scene.add(makeTerrain(ground));
  await step(40, 'ปลูกบ้าน ปูกระเบื้อง');
  const paint = paintMaterial(), glow = glowMaterial(), b = new Builder(7);
  buildVillage(b);
  colliders = [...staticColliders(), ...makeSunflowers(b)];
  scene.add(b.build(paint, glow));
  await step(60, 'ปลูกต้นไม้ ดำนา');
  const trees = makeTrees(paint); colliders.push(...trees.colliders);
  const small = matchMedia('(pointer: coarse)').matches;
  grass = makeGrass(ground, small ? 130 : 200, small ? 36 : 48);
  scene.add(trees.group, grass, makeRice(), makeFlowers(), makeWater());
  await step(78, 'ปั้นก้อนเมฆ');
  sky = makeSky(); scene.add(sky.group);
  await step(88, 'ชวนเพื่อน ๆ มา');
  actors = makeActors(scene, paint, glow); colliders.push(actors.trainBox);
  hero = models[who.id] = makeDog(who.id); scene.add(hero.root);
  dust = new Particles(500, false); glowFx = new Particles(1600, true); scene.add(dust.mesh, glowFx.mesh);
  for (const e of actors.eggs) e.g.visible = !journal.has('eggs', e.id);

  dog = restoreDog(saved);

  pipeline = new THREE.RenderPipeline(renderer);
  const sp = pass(scene, camera), c = sp.getTextureNode();
  let out = c.rgb.add(bloom(c, 0.16, 0.6, 0.86).rgb);
  out = mix(vec3(dot(out, vec3(0.3, 0.59, 0.11))), out, 1.1);                                     // สีสดขึ้นนิด
  out = out.mul(mix(float(1), float(0.78), smoothstep(0.45, 0.95, length(screenUV.sub(0.5)).mul(1.25)))); // ขอบภาพเข้มแบบแผ่นฟิล์ม
  pipeline.outputNode = vec4(out, 1);
  resize(); addEventListener('resize', resize);
  buildMap(); showHero(); drawJournal(); setTimeLabel(); $('mute').setAttribute('aria-pressed', sound.muted);
  await step(100, 'พร้อมแล้ว');
}

let ratio = Math.min(devicePixelRatio || 1, 1.5);
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(ratio); renderer.setSize(w, h);
  camera.aspect = w / h; camera.fov = w < h ? 60 : 48; camera.updateProjectionMatrix();
}

// ---- เลือกตัวละคร ----
function showHero() {
  $('gameName').textContent = `${who.name}เดินเล่น`; $('bookName').textContent = `สมุดบันทึกของ${who.name}`;
  for (const h of HEROES) $('pick-' + h.id).setAttribute('aria-pressed', h.id === who.id);
}
/** สลับตัวละครที่หน้าแรก แต่ละตัวมีสมุด ตำแหน่ง และช่วงเวลาของตัวเอง */
function pickHero(id) {
  if (playing || id === who.id) return;
  who = heroById(id); saved = load(id);
  journal = new Journal(saved.journal); timeIndex = savedTime(saved); dayClock = 0; lineAt = {};
  scene.remove(hero.root); hero = models[id] ??= makeDog(id); scene.add(hero.root);
  Object.assign(dog, restoreDog(saved)); cam.init = false; hero.cheer(1.5);
  for (const e of actors.eggs) e.g.visible = !journal.has('eggs', e.id);
  showHero(); drawJournal(); setTimeLabel();
}
/** กลับหน้าแรกเพื่อเปลี่ยนตัว */
function backToTitle() {
  store(); if (paused) toggleJournal();
  playing = false; hush(); clearTimeout(finaleSay); speech = sniffing = finale = 0; talking = lastPlace = null; dog.speed = 0;
  for (const c of ['speech', 'toast', 'prompt']) $(c).classList.remove('on');
  document.body.classList.remove('playing'); $('start').focus();
}

// ---- การบังคับ ----
const keys = new Set(), stick = { x: 0, y: 0, on: false }, cam = { yaw: Math.PI, pitch: 0.17, dist: 4.3, free: 0, real: 4.3, pos: new THREE.Vector3(), look: new THREE.Vector3(), init: false };
const pressed = { jump: false };
addEventListener('keydown', e => {
  if (e.key === 'Meta') keys.clear(); // macOS ไม่ส่ง keyup ของปุ่มอื่นขณะกด Cmd
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && playing && !paused) e.preventDefault();
  if (!playing) return;
  if (e.repeat) return;
  if (e.code === 'KeyJ' || e.code === 'KeyM' || (e.code === 'Escape' && paused)) { toggleJournal(); return; }
  if (paused) return;
  keys.add(e.code);
  if (e.code === 'Space') pressed.jump = true;
  if (e.code === 'KeyE') talk();
  if (e.code === 'KeyF') bark();
  if (e.code === 'KeyQ') sniff();
  if (e.code === 'KeyT') nextTime();
  if (e.code === 'KeyN') toggleMute();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const hush = () => sound.setPaused(!playing || paused || document.hidden);
addEventListener('visibilitychange', () => { keys.clear(); hush(); });

let drag = null, stickId = null;
$('stage').addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.45 && stickId === null) {
    stickId = e.pointerId; stick.on = true; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = stick.y = 0;
    $('stick').style.cssText = `display:block;left:${e.clientX}px;top:${e.clientY}px`; $('knob').style.transform = '';
  } else if (e.button === 0) drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  try { $('stage').setPointerCapture(e.pointerId); } catch { /* ตัวชี้อาจหายไปแล้ว */ }
});
$('stage').addEventListener('pointermove', e => {
  if (e.pointerId === stickId) {
    let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const l = Math.hypot(dx, dy), k = l > 52 ? 52 / l : 1; dx *= k; dy *= k;
    stick.x = dx / 52; stick.y = -dy / 52; $('knob').style.transform = `translate(${dx}px,${dy}px)`;
  } else if (drag?.id === e.pointerId) {
    if (!e.buttons) { drag = null; return; }
    cam.yaw -= (e.clientX - drag.x) * 0.0055; cam.pitch = clamp(cam.pitch + (e.clientY - drag.y) * 0.004, -0.22, 1.15); cam.free = 2.2; drag.x = e.clientX; drag.y = e.clientY;
  }
});
const release = e => { if (e.pointerId === stickId) { stickId = null; stick.on = false; stick.x = stick.y = 0; $('stick').style.display = 'none'; } if (drag?.id === e.pointerId) drag = null; };
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, release);
$('stage').addEventListener('lostpointercapture', release);
$('stage').addEventListener('wheel', e => { e.preventDefault(); cam.dist = clamp(cam.dist * Math.exp(e.deltaY * 0.001), 2.2, 11); }, { passive: false });

const on = (id, fn) => $(id).addEventListener('click', e => { fn(); e.currentTarget.blur(); });
on('start', () => { sound.start(); playing = true; hush(); document.body.classList.add('playing'); hero.cheer(1.5); say(who.name, journal.count('places') ? 'กลับมาแล้ว! ไปเดินเล่นต่อกันเถอะ จมูกพร้อม ขาพร้อม' : 'วันนี้ประตูรั้วเปิดอยู่... งั้นเราออกไปเดินเล่นเองเลยแล้วกัน!', 6); });
on('book', () => toggleJournal()); on('closeBook', () => toggleJournal()); on('mute', () => toggleMute()); on('clock', () => nextTime());
// ปุ่มบนจอทำงานทันทีที่แตะ เพราะ click ไม่เกิดเมื่ออีกนิ้วลากจอยอยู่ ส่วน click ที่ detail = 0 มาจากคีย์บอร์ด
for (const [id, fn] of [['bJump', () => { pressed.jump = true; }], ['bBark', bark], ['bSniff', sniff], ['bTalk', talk]]) {
  $(id).addEventListener('pointerdown', e => { e.preventDefault(); if (playing && !paused) fn(); });
  $(id).addEventListener('click', e => { if (e.detail === 0 && !e.pointerType && playing && !paused) fn(); });
}
for (const h of HEROES) $('pick-' + h.id).addEventListener('click', () => pickHero(h.id)); // ไม่ใช้ on เพราะต้องคงโฟกัสไว้ให้คีย์บอร์ด
on('change', backToTitle);
let sure = 0;
on('reset', () => {
  if (Date.now() - sure > 4000) { sure = Date.now(); $('reset').textContent = 'แตะอีกครั้งเพื่อเริ่มวันใหม่'; return; }
  sure = 0; $('reset').textContent = 'เริ่มวันใหม่ตั้งแต่ต้น';
  journal = new Journal(); Object.assign(dog, newDog()); cam.init = false; for (const e of actors.eggs) e.g.visible = true; lastPlace = null; finale = 0; store(); drawJournal(); toggleJournal();
});

// ---- สิ่งที่ไข่ดาวทำได้ ----
let speech = 0, sniffing = 0, barked = 0, talking = null, finale = 0, lastPlace = null, dayClock = 0;
let lineAt = {}, finaleSay = 0;
function say(who, text, sec = 5) { $('who').textContent = who; $('line').textContent = text; $('speech').classList.add('on'); speech = sec; }
function toast(title, text) { $('toastTitle').textContent = title; $('toastText').textContent = text; const t = $('toast'); t.classList.remove('on'); void t.offsetWidth; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 5200); }

function bark() { if (barked > 0.9) return; hero.bark(); sound.play('bark'); barked = 1.2; const p = muzzle(); for (let i = 0; i < 5; i++) dust.emit({ ...p, vx: Math.sin(dog.yaw + (i - 2) * 0.3) * 1.6, vz: Math.cos(dog.yaw + (i - 2) * 0.3) * 1.6, vy: 0.3, drag: 3, size: 0.07, life: 0.4, alpha: 0.8 }); }
const muzzle = () => { const v = new THREE.Vector3(0, 0.05, 0.36); hero.head.localToWorld(v); return { x: v.x, y: v.y, z: v.z }; };

function sniff() {
  if (sniffing > 0) return;
  sniffing = 1.5; sound.play('sniff');
  const n = journal.nearest(dog.x, dog.z);
  if (!n) { say(who.name, 'ฟุดฟิด... เจอครบหมดแล้วล่ะ เหลือแต่กลิ่นลมกับกลิ่นข้าว'); return; }
  const dx = (n.x - dog.x) / n.distance, dz = (n.z - dog.z) / n.distance, reach = Math.min(n.distance, 14);
  for (let i = 0; i < 46; i++) { // เส้นกลิ่นสีทองลอยไปทางของที่ยังไม่เจอ
    const s = i / 46 * reach, w = Math.sin(s * 0.9) * 0.45, x = dog.x + dx * s - dz * w, z = dog.z + dz * s + dx * w;
    glowFx.emit({ x, z, y: Math.max(terrain(x, z), WATER_Y, dog.y - 1) + 0.45 + Math.sin(s * 1.4) * 0.12, vx: dx * 0.7, vz: dz * 0.7, vy: 0.08, size: 0.2, life: 2.4 + i * 0.05, age: -i * 0.035, hex: '#ffc94a' });
  }
  const what = { places: 'กลิ่นที่ใหม่ ๆ', friends: 'กลิ่นคนใจดี', eggs: 'กลิ่นไข่' }[n.kind];
  say(who.name, `ฟุดฟิด ฟุดฟิด... ${what} อยู่ห่างไปราว ${Math.max(1, Math.round(n.distance))} เมตร ตามเส้นสีทองไปเลย`, 4);
}

function talk() {
  const f = friendAt(dog.x, dog.z);
  if (!f) return;
  const i = lineAt[f.id] ?? 0; lineAt[f.id] = (i + 1) % f.lines.length;
  talking = f.id; say(f.name, speak(f.lines[i], who), 6); sound.play(f.id === 'tora' ? 'meow' : 'talk'); hero.cheer(2.5);
  dog.yaw = Math.atan2(f.x - dog.x, f.z - dog.z);
  for (let k = 0; k < 7; k++) dust.emit({ x: dog.x + (Math.random() - 0.5) * 0.5, y: dog.y + 0.85, z: dog.z + (Math.random() - 0.5) * 0.5, vy: 0.5 + Math.random() * 0.4, size: 0.11, life: 1.4, hex: '#ff7f98' });
  if (journal.mark('friends', f.id)) { sound.play('place'); toast(`รู้จัก${f.name}แล้ว`, `เพื่อน ${journal.count('friends')} จาก ${journal.total('friends')}`); progress(); }
}

function progress() {
  drawJournal(); store();
  if (journal.claimFinale()) {
    store(); finale = 75; timeIndex = 3; dayClock = 0; setTimeLabel();
    finaleSay = setTimeout(() => say(who.name, 'ครบทุกที่ ทุกคน ทุกฟองแล้ว! เอ๊ะ... เสียงอะไรบนฟ้า สวยจังเลย!', 9), 3500);
  }
}
function nextTime() { timeIndex = (timeIndex + 1) % TIMES.length; dayClock = 0; setTimeLabel(); store(); }
function setTimeLabel() { $('clock').textContent = TIMES[timeIndex].name; $('clock').setAttribute('aria-label', `ช่วงเวลา ${TIMES[timeIndex].name} กดเพื่อเปลี่ยน`); }
function toggleMute() { sound.setMuted(!sound.muted); $('mute').setAttribute('aria-pressed', sound.muted); store(); }
function toggleJournal() { paused = !paused; keys.clear(); hush(); $('journal').classList.toggle('on', paused); $('journal').inert = !paused; if (paused) { drawJournal(); drawBigMap(); $('closeBook').focus(); } }

function drawJournal() {
  for (const [k, id] of [['places', 'nPlaces'], ['eggs', 'nEggs'], ['friends', 'nFriends']]) $(id).textContent = `${journal.count(k)}/${journal.total(k)}`;
  const row = (done, a, b) => { const li = document.createElement('li'); li.className = done ? 'done' : ''; const s = document.createElement('strong'); s.textContent = done ? a : 'ยังไม่เจอ'; const p = document.createElement('span'); p.textContent = b; li.append(s, p); return li; };
  $('listPlaces').replaceChildren(...PLACES.map(p => { const d = journal.has('places', p.id); return row(d, p.name, d ? p.note : 'ลองใช้จมูกดมดูสิ'); }));
  $('listFriends').replaceChildren(...FRIENDS.map(f => { const d = journal.has('friends', f.id); return row(d, f.name, d ? speak(f.lines[0], who) : 'มีใครสักคนรอเล่นด้วยอยู่'); }));
  $('eggNote').textContent = journal.count('eggs') === journal.total('eggs') ? 'เจอไข่ครบทุกฟองแล้ว แม่ไก่ดีใจใหญ่เลย' : `เจอไข่ของแม่ไก่แล้ว ${journal.count('eggs')} ฟอง เหลืออีก ${journal.total('eggs') - journal.count('eggs')} ฟอง`;
}

// ---- แผนที่ วาดจากสีพื้นจริง ----
let mapBase;
function buildMap() {
  const S = ground.size; mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = S;
  const g = mapBase.getContext('2d'), im = g.createImageData(S, S);
  for (let i = 0; i < S * S; i++) { const x = (i % S / S - 0.5) * WORLD, z = (Math.floor(i / S) / S - 0.5) * WORLD, wet = riverDist(x, z) < 2.7; for (let c = 0; c < 3; c++) im.data[i * 4 + c] = wet ? [111, 183, 201][c] : ground.data[i * 4 + c] * 0.86 + 34; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0);
  const at = v => (v / WORLD + 0.5) * S;
  g.fillStyle = '#6f625c'; g.fillRect(0, at(RAIL_Z) - 2, S, 4);
  for (const c of staticColliders()) if (c.hx && c.top > 3) { g.fillStyle = '#b5523f'; g.fillRect(at(c.x - c.hx), at(c.z - c.hz), c.hx * 2 / WORLD * S, c.hz * 2 / WORLD * S); }
  for (const c of colliders) if (c.r && c.top > 4 && c.r > 0.26) { g.fillStyle = '#4c8748'; g.beginPath(); g.arc(at(c.x), at(c.z), c.r > 1 ? 24 : 6, 0, 7); g.fill(); }
}
function paintMap(canvas, cx, cz, span) {
  const g = canvas.getContext('2d'), W = canvas.width, S = ground.size, k = W / span, px = v => (v / WORLD + 0.5) * S;
  const X = x => (x - cx + span / 2) * k, Z = z => (z - cz + span / 2) * k;
  g.fillStyle = '#6a9a52'; g.fillRect(0, 0, W, W);
  g.drawImage(mapBase, px(cx - span / 2), px(cz - span / 2), span / WORLD * S, span / WORLD * S, 0, 0, W, W);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const p of PLACES) { const d = journal.has('places', p.id), r = W * 0.03; g.fillStyle = d ? '#ffffff' : '#fff3d0'; g.strokeStyle = '#4a3328'; g.lineWidth = W * 0.007; g.beginPath(); g.arc(X(p.x), Z(p.z), r, 0, 7); g.fill(); g.stroke(); if (d) { g.fillStyle = '#ffb21e'; g.beginPath(); g.arc(X(p.x), Z(p.z), r * 0.5, 0, 7); g.fill(); } else { g.fillStyle = '#4a3328'; g.font = `700 ${r * 1.4}px Mali, sans-serif`; g.fillText('?', X(p.x), Z(p.z) + r * 0.08); } }
  g.save(); g.translate(X(dog.x), Z(dog.z)); g.rotate(Math.PI - dog.yaw); const q = W * 0.034; g.fillStyle = '#d8402f'; g.strokeStyle = '#ffffff'; g.lineWidth = W * 0.012; g.beginPath(); g.moveTo(0, -q * 1.3); g.lineTo(q, q); g.lineTo(0, q * 0.5); g.lineTo(-q, q); g.closePath(); g.stroke(); g.fill(); g.restore();
}
const drawBigMap = () => paintMap($('bigMap'), 0, 0, 200);

// ---- วงรอบเกม ----
const input = { x: 0, z: 0, run: false, jump: false }, want = new THREE.Vector3(), eye = new THREE.Vector3();
let last = 0, clock = 0, trainTime = 58, stepPhase = 0, slow = 0, frames = 0, mapTick = 0, saveTick = 0, ambient = 0, shadowTick = 0;

function moveCamera(dt) {
  const title = !playing;
  if (title) cam.yaw = Math.PI + 0.3 + Math.sin(clock * 0.12) * 0.2;
  else if (cam.free > 0) cam.free -= dt;
  else if (dog.speed > 0.5) { const d = angleTo(cam.yaw, dog.yaw); cam.yaw += d * Math.max(0, Math.cos(d / 2)) * (1 - Math.exp(-dt * 1.5)); cam.pitch += (0.17 - cam.pitch) * (1 - Math.exp(-dt * 0.6)); }
  if (finale > 0 && cam.free <= 0) cam.pitch += (-0.06 - cam.pitch) * (1 - Math.exp(-dt * 1.2)); // เงยดูดอกไม้ไฟ
  const pitch = title ? 0.1 : cam.pitch, dist = title ? (innerWidth < innerHeight ? 3.6 : 2.9) : cam.dist;
  const baseY = Math.max(dog.y, WATER_Y - 0.3);
  want.set(dog.x, baseY + (title ? 0.62 : 0.8), dog.z);
  if (!cam.init) cam.look.copy(want);
  const f = 1 - Math.exp(-dt * 14); cam.look.x += (want.x - cam.look.x) * f; cam.look.z += (want.z - cam.look.z) * f; cam.look.y += (want.y - cam.look.y) * (1 - Math.exp(-dt * 7));
  // หดกล้องเมื่อมีบ้านหรือเนินบัง
  const dx = -Math.sin(cam.yaw) * Math.cos(pitch), dy = Math.sin(pitch), dz = -Math.cos(cam.yaw) * Math.cos(pitch);
  let ok = dist;
  for (let s = 0.5; s <= dist; s += 0.25) {
    const x = cam.look.x + dx * s, y = cam.look.y + dy * s, z = cam.look.z + dz * s;
    if (colliders.some(c => c.hx && typeof c.top === 'number' && c.top > 2 && y < c.top - 1.5 && Math.abs(x - c.x) < c.hx + 0.35 && Math.abs(z - c.z) < c.hz + 0.35)) { ok = Math.max(0.7, s - 0.3); break; }
  }
  cam.real = cam.init ? cam.real + (ok - cam.real) * (1 - Math.exp(-dt * (ok < cam.real ? 16 : 3))) : ok;
  eye.set(cam.look.x + dx * cam.real, cam.look.y + dy * cam.real, cam.look.z + dz * cam.real);
  eye.y = Math.max(eye.y, terrain(eye.x, eye.z) + 0.35, WATER_Y + 0.25);
  camera.position.copy(eye); cam.init = true;
  camera.lookAt(cam.look.x, cam.look.y + (title ? (innerWidth < 760 ? -0.3 : 0.02) : innerWidth < innerHeight * 0.7 ? -0.45 : 0.28), cam.look.z); // จอแนวตั้งยกน้องขึ้นให้พ้นกล่องคำพูด
  if (title && innerWidth > 760) camera.rotateY(0.2); // เว้นที่ด้านซ้ายให้ชื่อเกม
}

function effects(dt) {
  const wet = dog.y < WATER_Y - 0.1, moving = dog.speed > 0.4;
  if (moving && dog.grounded) {
    stepPhase += dt * dog.speed * 1.6;
    if (stepPhase > 1) {
      stepPhase = 0; sound.play(wet ? 'splash' : 'step');
      if (wet) for (let i = 0; i < 6; i++) dust.emit({ x: dog.x + (Math.random() - 0.5) * 0.5, y: WATER_Y + 0.02, z: dog.z + (Math.random() - 0.5) * 0.5, vx: (Math.random() - 0.5) * 1.4, vy: 1 + Math.random() * 1.2, vz: (Math.random() - 0.5) * 1.4, g: 6, size: 0.07, life: 0.55, hex: '#e8fbff' });
      else if (dog.speed > 4) for (let i = 0; i < 2; i++) dust.emit({ x: dog.x - Math.sin(dog.yaw) * 0.35, y: dog.y + 0.08, z: dog.z - Math.cos(dog.yaw) * 0.35, vx: (Math.random() - 0.5) * 0.6, vy: 0.35, vz: (Math.random() - 0.5) * 0.6, drag: 2, size: 0.2, grow: 1.2, life: 0.6, hex: '#f1e4c4', alpha: 0.5 });
    }
  }
  if (dog.jumped) sound.play('jump');
  if (dog.landed) { sound.play(wet ? 'splash' : 'land'); for (let i = 0; i < 6; i++) dust.emit({ x: dog.x, y: dog.y + 0.06, z: dog.z, vx: Math.cos(i * 1.05) * 1.1, vy: 0.25, vz: Math.sin(i * 1.05) * 1.1, drag: 4, size: 0.17, grow: 1.1, life: 0.45, hex: wet ? '#e8fbff' : '#f1e4c4', alpha: 0.6 }); }
  ambient -= dt;
  if (ambient < 0) {
    ambient = 0.13; const a = Math.random() * 6.28, r = 2 + Math.random() * 15, x = dog.x + Math.cos(a) * r, z = dog.z + Math.sin(a) * r, y = Math.max(terrain(x, z), WATER_Y);
    if (U.night.value > 0.6) glowFx.emit({ x, z, y: y + 0.4 + Math.random() * 1.4, vx: (Math.random() - 0.5) * 0.4, vy: 0.1, vz: (Math.random() - 0.5) * 0.4, size: 0.14, life: 5, hex: '#c9f25a', twinkle: 2.4 });
    else if (Math.random() < 0.35) dust.emit({ x: x - 4, z, y: y + 2.5 + Math.random() * 2, vx: 0.9 + Math.random() * 0.5, vy: -0.22, vz: 0.35, size: 0.06, life: 7, hex: Math.random() < 0.5 ? '#cfe07a' : '#fffbe8', alpha: 0.9 });
  }
  if (finale > 0) {
    finale -= dt;
    if (Math.random() < dt * 1.3) firework();
  }
}
function firework() {
  const a = cam.yaw + (Math.random() - 0.5) * 1.0, R = 55 + Math.random() * 25, x = dog.x + Math.sin(a) * R, z = dog.z + Math.cos(a) * R, y = dog.y + 15 + Math.random() * 9;
  const hex = ['#ff6a4d', '#ffd257', '#7fd0ff', '#ff9ac0', '#a6f07a', '#d3a6ff'][Math.floor(Math.random() * 6)];
  sound.play('launch');
  for (let i = 0; i < 9; i++) glowFx.emit({ x, z, y: y - 18, vy: 16.4, size: 0.5 - i * 0.04, life: 1.2, age: -i * 0.03, hex: '#ffe2a0' });
  setTimeout(() => { if (paused) return; sound.play('boom'); for (let i = 0; i < 130; i++) { const u = Math.random() * 2 - 1, q = Math.sqrt(1 - u * u), b = Math.random() * 6.283, v = 13 + Math.random() * 1.6; glowFx.emit({ x, y, z, vx: Math.cos(b) * q * v, vy: u * v, vz: Math.sin(b) * q * v, g: 2.2, drag: 1.25, size: 0.75, life: 2 + Math.random() * 0.9, hex: i % 5 ? hex : '#ffffff', twinkle: 14 }); } }, 1150);
}

function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016), raw = now - last; last = now;
  if (paused) { pipeline.render(); return; }
  clock += dt; if (playing) { trainTime += dt; dayClock += dt; }

  // ลดความละเอียดเองถ้าเครื่องไม่ไหว
  if (document.visibilityState === 'visible' && raw < 250) { frames++; slow += raw; if (frames === 90) { if (slow / 90 > 27 && ratio > 0.6) { ratio = Math.max(0.6, ratio * 0.8); resize(); } frames = 0; slow = 0; } }
  if (dayClock > 240 && finale <= 0) nextTime();

  let f = 0, s = 0;
  if (playing) {
    f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) + stick.y;
    s = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + stick.x;
  }
  if (sniffing > 0) { sniffing -= dt; f = s = 0; }
  // ขวาของกล้องคือ (-cos, sin) เมื่อกล้องมองไปทาง (sin, cos)
  input.x = Math.sin(cam.yaw) * f - Math.cos(cam.yaw) * s; input.z = Math.cos(cam.yaw) * f + Math.sin(cam.yaw) * s;
  input.run = keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(stick.x, stick.y) > 0.86;
  input.jump = pressed.jump; pressed.jump = false;
  if (!playing) dog.yaw = 0.25;
  stepDog(dog, input, dt, colliders);
  barked = Math.max(0, barked - dt);

  const friend = friendAt(dog.x, dog.z);
  if (talking && friend?.id !== talking) talking = null;
  $('prompt').classList.toggle('on', playing && !!friend && !talking);
  if (friend) $('promptName').textContent = friend.id === 'tora' ? 'ทักแมวโทระ' : `เข้าไปหา${friend.name}`;
  $('bTalk').classList.toggle('on', !!friend);
  if (speech > 0 && (speech -= dt) <= 0) { $('speech').classList.remove('on'); talking = null; }

  if (playing) {
    const e = eggAt(dog.x, dog.z, journal);
    if (e && journal.mark('eggs', e.id)) {
      actors.eggs[e.id].g.visible = false; sound.play('egg'); hero.cheer(1.6);
      for (let i = 0; i < 22; i++) glowFx.emit({ x: e.x, y: terrain(e.x, e.z) + 0.3, z: e.z, vx: (Math.random() - 0.5) * 2.4, vy: 1 + Math.random() * 2, vz: (Math.random() - 0.5) * 2.4, g: 2.4, drag: 1, size: 0.17, life: 1.1, hex: '#ffd257' });
      toast('เจอไข่แล้ว!', `${journal.count('eggs')} จาก ${journal.total('eggs')} ฟอง คาบเบา ๆ นะ เดี๋ยวแตก`); progress();
    }
    const p = placeAt(dog.x, dog.z);
    if (p && p.id !== lastPlace && journal.mark('places', p.id)) { sound.play('place'); hero.cheer(2); toast(p.name, p.note); progress(); }
    lastPlace = p?.id ?? null;
  }

  // ท่าทางของไข่ดาว ในน้ำจะลอยคอว่าย
  const look = friend ? clamp(angleTo(dog.yaw, Math.atan2(friend.x - dog.x, friend.z - dog.z)), -0.9, 0.9) : 0;
  hero.root.position.set(dog.x, Math.max(dog.y, dog.y < WATER_Y - 0.3 ? WATER_Y - 0.36 : -99), dog.z); hero.root.rotation.y = dog.yaw;
  if (dog.grounded && dog.y > WATER_Y) { // เอียงตัวตามพื้นลาด
    const sx = Math.sin(dog.yaw) * 0.3, sz = Math.cos(dog.yaw) * 0.3, tilt = Math.abs(terrain(dog.x, dog.z) - dog.y) < 0.02 ? Math.atan2(terrain(dog.x - sx, dog.z - sz) - terrain(dog.x + sx, dog.z + sz), 0.6) : 0;
    hero.root.rotation.x += (clamp(tilt, -0.6, 0.6) - hero.root.rotation.x) * (1 - Math.exp(-dt * 10));
  } else hero.root.rotation.x *= Math.exp(-dt * 10);
  hero.root.rotation.order = 'YXZ';
  hero.update(dt, clock, { speed: dog.speed, grounded: dog.grounded, vy: dog.vy, sitting: !playing || !!talking, sniffing: sniffing > 0, look });
  dogAt.value.set(dog.x, dog.y, dog.z);

  blendTime(TIMES[timeIndex], 1 - Math.exp(-dt * 0.7));
  moveCamera(dt);
  grass.userData.follow(cam.look.x + Math.sin(cam.yaw) * 13, cam.look.z + Math.cos(cam.yaw) * 13);
  if (!(++shadowTick % 2)) sun.shadow.needsUpdate = true; // เงาอัปเดตเฟรมเว้นเฟรม
  // เงาเดินตามกล้องเป็นช่วง ๆ กันขอบเงาสั่น
  const q = 68 / 2048 * 16, cx = Math.round((dog.x + Math.sin(cam.yaw) * 14) / q) * q, cz = Math.round((dog.z + Math.cos(cam.yaw) * 14) / q) * q;
  sun.target.position.set(cx, 0, cz); sun.position.copy(U.sunDir.value).multiplyScalar(95).add(sun.target.position);
  sky.group.position.set(camera.position.x, 0, camera.position.z); sky.update(clock);
  actors.update(dt, clock, dog, { talking, barked: barked > 0, trainTime });
  effects(dt); dust.update(dt, camera); glowFx.update(dt, camera);

  const tr = actors.train;
  sound.update({ wind: 0.6 + Math.sin(clock * 0.3) * 0.4, river: clamp(1 - riverDist(dog.x, dog.z) / 22, 0, 1), cicada: (1 - U.night.value) * clamp(Math.hypot(dog.x, dog.z) / 80, 0.25, 1), night: U.night.value, train: tr.visible && tr.moving ? clamp(1 - Math.hypot(dog.x - tr.x, dog.z - RAIL_Z) / 70, 0, 1) ** 2 : 0, bell: tr.warning ? clamp(1 - Math.hypot(dog.x, dog.z - RAIL_Z) / 55, 0, 1) ** 1.5 : 0 });
  if (playing && (mapTick -= dt) < 0) { mapTick = 0.1; paintMap($('mini'), dog.x, dog.z, 70); }
  if (playing && (saveTick -= dt) < 0) { saveTick = 5; store(); }
  pipeline.render();
}

build().then(() => {
  document.body.classList.add('ready'); $('start').focus();
  last = performance.now(); renderer.setAnimationLoop(tick);
  window.__game = { dog, cam, get hero() { return who.id; }, get journal() { return journal; }, renderer, get ratio() { return ratio; }, setTime(i) { timeIndex = i; blendTime(TIMES[i], 1); setTimeLabel(); }, progress, colliders, train(t) { trainTime = t; } };
}).catch(err => { console.error(err); $('loadText').textContent = 'เปิดเกมไม่ได้ เบราว์เซอร์นี้อาจไม่รองรับ WebGPU และ WebGL 2 ลองใช้ Chrome หรือ Edge รุ่นล่าสุด'; });
