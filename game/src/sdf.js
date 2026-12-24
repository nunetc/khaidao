// ปั้นรูปทรงเนียนจาก signed distance field แล้วแปลงเป็น mesh ด้วย surface nets
export const len = Math.hypot;
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const ball = (p, x, y, z, r) => len(p[0] - x, p[1] - y, p[2] - z) - r;
export function egg(p, x, y, z, rx, ry, rz) {
  const a = (p[0] - x) / rx, b = (p[1] - y) / ry, c = (p[2] - z) / rz;
  const k0 = len(a, b, c), k1 = len(a / rx, b / ry, c / rz);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
}
export function limb(p, a, b, ra, rb) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = p[0] - a[0], vy = p[1] - a[1], vz = p[2] - a[2];
  const t = Math.min(1, Math.max(0, (vx * ux + vy * uy + vz * uz) / (ux * ux + uy * uy + uz * uz)));
  return len(vx - ux * t, vy - uy * t, vz - uz * t) - (ra + (rb - ra) * t);
}

/** คืน {position, normal, color, index} โดย paint(p, n) คืนสี [r,g,b] */
export function polygonize(sdf, min, max, cell, paint) {
  const n = [0, 1, 2].map(i => Math.ceil((max[i] - min[i]) / cell) + 1);
  const [nx, ny, nz] = n, at = (i, j, k) => i + nx * (j + ny * k);
  const field = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    field[at(i, j, k)] = sdf([min[0] + i * cell, min[1] + j * cell, min[2] + k * cell]);

  const position = [], normal = [], color = [], index = [];
  const ids = new Int32Array(field.length).fill(-1);
  const corners = [];
  for (let c = 0; c < 8; c++) corners.push([c & 1, (c >> 1) & 1, c >> 2]);
  const edges = [];
  for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) edges.push([a, a | bit]);
  const e = cell * 0.5;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = corners.map(c => field[at(i + c[0], j + c[1], k + c[2])]);
    const neg = v.filter(d => d < 0).length;
    if (!neg || neg === 8) continue;
    let s = [0, 0, 0], m = 0;
    for (const [a, b] of edges) if ((v[a] < 0) !== (v[b] < 0)) {
      const t = v[a] / (v[a] - v[b]);
      for (let q = 0; q < 3; q++) s[q] += corners[a][q] + (corners[b][q] - corners[a][q]) * t;
      m++;
    }
    const p = [min[0] + (i + s[0] / m) * cell, min[1] + (j + s[1] / m) * cell, min[2] + (k + s[2] / m) * cell];
    const g = [0, 1, 2].map(q => { const a = [...p], b = [...p]; a[q] += e; b[q] -= e; return sdf(a) - sdf(b); });
    const l = len(...g) || 1;
    const nn = g.map(d => d / l);
    ids[at(i, j, k)] = position.length / 3;
    position.push(...p); normal.push(...nn); color.push(...paint(p, nn));
  }
  const quad = (a, b, c, d, flip) => flip ? index.push(a, c, b, a, d, c) : index.push(a, b, c, a, c, d);
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const f = field[at(i, j, k)] < 0;
    if (f !== field[at(i + 1, j, k)] < 0) quad(ids[at(i, j - 1, k - 1)], ids[at(i, j, k - 1)], ids[at(i, j, k)], ids[at(i, j - 1, k)], !f);
    if (f !== field[at(i, j + 1, k)] < 0) quad(ids[at(i - 1, j, k - 1)], ids[at(i - 1, j, k)], ids[at(i, j, k)], ids[at(i, j, k - 1)], !f);
    if (f !== field[at(i, j, k + 1)] < 0) quad(ids[at(i - 1, j - 1, k)], ids[at(i, j - 1, k)], ids[at(i, j, k)], ids[at(i - 1, j, k)], !f);
  }
  return { position, normal, color, index };
}
