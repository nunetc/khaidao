// รวมชิ้นส่วนฉากจำนวนมากเป็น mesh ไม่กี่ก้อน แบ่งตามช่องแผนที่เพื่อให้ตัดส่วนนอกจอได้
import * as THREE from 'three/webgpu';
import { rng } from './layout.js';

const CELL = 60;
const cache = new Map();
const shared = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(), col = new THREE.Color();
const e = new THREE.Euler(), q = new THREE.Quaternion(), RAD = Math.PI / 180;

export class Builder {
  constructor(seed = 1, cell = CELL) { this.cell = cell; this.parts = new Map(); this.stack = [new THREE.Matrix4()]; this.rand = rng(seed); }
  get matrix() { return this.stack[this.stack.length - 1]; }
  /** วาดในพิกัดท้องถิ่น ry เป็นองศา */
  at(x, y, z, ry, fn, scale = 1) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry * RAD, 0)), new THREE.Vector3(scale, scale, scale));
    this.stack.push(this.matrix.clone().multiply(m)); fn(); this.stack.pop();
  }
  bucket(world, glow) {
    const key = (glow ? 'g' : 'p') + Math.floor(world.x / this.cell) + ',' + Math.floor(world.z / this.cell);
    if (!this.parts.has(key)) this.parts.set(key, { pos: [], nor: [], col: [], idx: [], glow });
    return this.parts.get(key);
  }
  add(geo, hex, local, { glow = false, jitter = 0.05, shade = 0.16 } = {}) {
    const m = this.matrix.clone().multiply(local);
    const b = this.bucket(v.setFromMatrixPosition(m), glow), base = b.pos.length / 3;
    nm.getNormalMatrix(m);
    const p = geo.attributes.position, no = geo.attributes.normal, c = geo.attributes.color;
    geo.boundingBox ?? geo.computeBoundingBox();
    const y0 = geo.boundingBox.min.y, dy = geo.boundingBox.max.y - y0 || 1;
    const j = 1 + (this.rand() - 0.5) * 2 * jitter;
    if (hex) col.set(hex);
    for (let i = 0; i < p.count; i++) {
      const k = glow ? 1 : j * (1 - shade + shade * (p.getY(i) - y0) / dy); // ล่างเข้มกว่าบนเหมือนลงสีไล่
      v.fromBufferAttribute(p, i).applyMatrix4(m); n.fromBufferAttribute(no, i).applyMatrix3(nm).normalize();
      b.pos.push(v.x, v.y, v.z); b.nor.push(n.x, n.y, n.z);
      if (c) b.col.push(c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); else b.col.push(col.r * k, col.g * k, col.b * k);
    }
    if (geo.index) for (const i of geo.index.array) b.idx.push(base + i); else for (let i = 0; i < p.count; i++) b.idx.push(base + i);
  }
  place(geo, hex, x, y, z, sx, sy, sz, o = {}) {
    q.setFromEuler(e.set((o.rx ?? 0) * RAD, (o.ry ?? 0) * RAD, (o.rz ?? 0) * RAD));
    this.add(geo, hex, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz)), o);
  }
  /** กล่อง y คือฐานล่าง */
  box(w, h, d, x, y, z, hex, o) { this.place(shared('box', () => new THREE.BoxGeometry(1, 1, 1)), hex, x, y + h / 2, z, w, h, d, o); }
  /** ทรงกระบอก r1 บน r0 ล่าง */
  cyl(r0, r1, h, x, y, z, hex, o = {}) {
    const s = o.seg ?? 10;
    this.place(shared(`c${s},${(r1 / r0).toFixed(2)}`, () => new THREE.CylinderGeometry(r1 / r0, 1, 1, s)), hex, x, y + h / 2, z, r0, h, r0, o);
  }
  ball(rx, ry, rz, x, y, z, hex, o = {}) { this.place(shared('s' + (o.seg ?? 12), () => new THREE.SphereGeometry(1, o.seg ?? 12, Math.ceil((o.seg ?? 12) * 0.7))), hex, x, y, z, rx, ry, rz, o); }
  rock(r, x, y, z, hex) {
    const g = shared('rock' + Math.floor(this.rand() * 4), () => {
      const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, r = rng(cache.size);
      const seen = new Map();
      for (let i = 0; i < p.count; i++) {
        const k = [p.getX(i), p.getY(i), p.getZ(i)].map(a => a.toFixed(2)).join();
        if (!seen.has(k)) seen.set(k, 0.8 + r() * 0.35);
        const s = seen.get(k); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s);
      }
      const no = g.attributes.normal;
      for (let i = 0; i < p.count; i++) { n.fromBufferAttribute(p, i).normalize(); no.setXYZ(i, n.x, n.y, n.z); }
      return g;
    });
    const s = () => r * (0.8 + this.rand() * 0.45);
    this.place(g, hex, x, y, z, s(), s() * 0.75, s(), { ry: this.rand() * 360, shade: 0.35 });
  }
  /** สายไฟหรือเชือกหย่อนระหว่างสองจุด */
  rope(a, b, sag, r, hex) {
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag * 2, (a[2] + b[2]) / 2];
    const c = new THREE.QuadraticBezierCurve3(...[a, mid, b].map(p => new THREE.Vector3(...p)));
    this.add(new THREE.TubeGeometry(c, 10, r, 4), hex, new THREE.Matrix4(), { shade: 0 });
  }
  /** สี่เหลี่ยมอิสระ ใช้กับหลังคา */
  quads(list) {
    const pos = [], cl = [], idx = [];
    for (const { p, hex, k = 1 } of list) {
      const i = pos.length / 3; col.set(hex);
      for (const c of p) { pos.push(...c); cl.push(col.r * k, col.g * k, col.b * k); }
      idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
    g.setIndex(idx); g.computeVertexNormals();
    this.add(g, null, new THREE.Matrix4(), { shade: 0, jitter: 0 });
  }
  build(paint, glow) {
    const group = new THREE.Group();
    for (const b of this.parts.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      g.setIndex(b.idx);
      const m = new THREE.Mesh(g, b.glow ? glow : paint);
      m.castShadow = !b.glow; m.receiveShadow = !b.glow;
      group.add(m);
    }
    return group;
  }
}
