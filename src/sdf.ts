// Modelování těl: tvary popsané vzdálenostní funkcí (SDF) se převedou na hladkou síť
// metodou „surface nets“. Každý tvar patří kosti, z toho se počítají i váhy pro kostru.

export type V3 = [number, number, number];

export interface Prim {
  b: number; // kost
  a: V3; c: V3; // osa (kapka mezi dvěma body)
  r1: number; r2: number;
  k: number; // měkkost spojení s okolím
  s: V3; // zploštění průřezu
  op: 1 | -1; // přidat / ubrat
}

export function prim(b: number, a: V3, c: V3, r1: number, r2 = r1, k = 0.03, s: V3 = [1, 1, 1], op: 1 | -1 = 1): Prim {
  return { b, a, c, r1, r2, k, s, op };
}
export const ell = (b: number, p: V3, r: V3, k = 0.03, op: 1 | -1 = 1): Prim =>
  prim(b, p, p, r[0], r[0], k, [1, r[1] / r[0], r[2] / r[0]], op);

export function primDist(q: Prim, x: number, y: number, z: number): number {
  const ax = q.a[0], ay = q.a[1], az = q.a[2];
  const bx = q.c[0] - ax, by = q.c[1] - ay, bz = q.c[2] - az;
  const bb = bx * bx + by * by + bz * bz;
  let t = 0;
  if (bb > 1e-9) {
    t = ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / bb;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
  }
  const dx = x - ax - bx * t, dy = y - ay - by * t, dz = z - az - bz * t;
  const r = q.r1 + (q.r2 - q.r1) * t;
  const raw = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const sx = dx / q.s[0], sy = dy / q.s[1], sz = dz / q.s[2];
  const len = Math.sqrt(sx * sx + sy * sy + sz * sz);
  if (len < 1e-6) return -r * Math.min(q.s[0], q.s[1], q.s[2]);
  return raw * (1 - r / len);
}

export function field(prims: Prim[], x: number, y: number, z: number): number {
  let d = 10;
  for (let i = 0; i < prims.length; i++) {
    const q = prims[i];
    const e = primDist(q, x, y, z);
    const k = q.k;
    if (q.op > 0) {
      const h = k - Math.abs(d - e);
      d = Math.min(d, e) - (h > 0 ? (h * h) / (4 * k) : 0);
    } else {
      const h = k - Math.abs(d + e);
      d = Math.max(d, -e) + (h > 0 ? (h * h) / (4 * k) : 0);
    }
  }
  return d;
}

// hladký šum pro záhyby látky a prameny vlasů
function h3(x: number, y: number, z: number): number {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(
    l(l(h3(ix, iy, iz), h3(ix + 1, iy, iz), fx), l(h3(ix, iy + 1, iz), h3(ix + 1, iy + 1, iz), fx), fy),
    l(l(h3(ix, iy, iz + 1), h3(ix + 1, iy, iz + 1), fx), l(h3(ix, iy + 1, iz + 1), h3(ix + 1, iy + 1, iz + 1), fx), fy), fz);
}

export interface Hull { pos: Float32Array; nor: Float32Array; idx: Uint32Array; skinI: Uint16Array; skinW: Float32Array; ao: Float32Array }
export type Displace = (x: number, y: number, z: number) => number;

/** Převede pole na síť. cell = velikost buňky v metrech, soft = šířka přechodu mezi kostmi. */
export function polygonize(prims: Prim[], cell: number, soft: number, aoField: Prim[], disp?: Displace): Hull {
  const lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const q of prims) {
    if (q.op < 0) continue;
    for (let i = 0; i < 3; i++) {
      const r = Math.max(q.r1, q.r2) * Math.max(q.s[i], 0.2) + cell * 2 + q.k * 0.3 + 0.006;
      lo[i] = Math.min(lo[i], q.a[i] - r, q.c[i] - r);
      hi[i] = Math.max(hi[i], q.a[i] + r, q.c[i] + r);
    }
  }
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1;
  const near = (list: Prim[], x: number, y: number, z: number, R: number): Prim[] => { // tvary, které v okruhu R mohou ovlivnit povrch
    const e = list.map((q) => primDist(q, x, y, z)); let c = 10; list.forEach((q, i) => { if (q.op > 0 && e[i] < c) c = e[i]; });
    return list.filter((q, i) => Math.min(q.s[0], q.s[1], q.s[2]) < 0.6 || Math.max(q.s[0], q.s[1], q.s[2]) > 1.7 || (q.op > 0 ? e[i] < c + 2.6 * R + q.k + 0.02 : e[i] < 2.6 * R + q.k + 0.02 + Math.abs(c)));
  };
  const g = new Float32Array(nx * ny * nz);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  // hrubý průchod: prázdné kusy prostoru se přeskočí
  const B = 4, blocks = new Map<number, Prim[]>(), aoB = new Map<number, Prim[]>();
  const bk = (i: number, j: number, k: number) => (i >> 2) + 4096 * ((j >> 2) + 4096 * (k >> 2));
  const own: number[] = [];
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const mx = lo[0] + (i0 + B / 2) * cell, my = lo[1] + (j0 + B / 2) * cell, mz = lo[2] + (k0 + B / 2) * cell;
    const c = field(prims, mx, my, mz) + (disp ? disp(mx, my, mz) : 0);
    const far = Math.abs(c) > cell * B * 1.9 + 0.01;
    const L = far ? prims : near(prims, mx, my, mz, cell * B);
    if (!far) blocks.set(bk(i0, j0, k0), L);
    const F = (x: number, y: number, z: number) => field(L, x, y, z) + (disp ? disp(x, y, z) : 0);
    for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i < Math.min(nx, i0 + B); i++) {
      g[at(i, j, k)] = far ? c : F(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
    }
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [];
  const idx: number[] = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0;
    for (let c = 0; c < 8; c++) {
      v[c] = g[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))];
      if (v[c] < 0) m |= 1 << c;
    }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [p, q] of E) {
      if ((v[p] < 0) === (v[q] < 0)) continue;
      const t = v[p] / (v[p] - v[q]);
      sx += (p & 1) + ((q & 1) - (p & 1)) * t;
      sy += ((p >> 1) & 1) + (((q >> 1) & 1) - ((p >> 1) & 1)) * t;
      sz += (p >> 2) + ((q >> 2) - (p >> 2)) * t;
      n++;
    }
    vid[at(i, j, k)] = pos.length / 3; own.push(bk(i, j, k));
    pos.push(lo[0] + (i + sx / n) * cell, lo[1] + (j + sy / n) * cell, lo[2] + (k + sz / n) * cell);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = g[at(i, j, k)] < 0;
    if (s !== g[at(i + 1, j, k)] < 0) quad(vid[at(i, j - 1, k - 1)], vid[at(i, j, k - 1)], vid[at(i, j, k)], vid[at(i, j - 1, k)], !s);
    if (s !== g[at(i, j + 1, k)] < 0) quad(vid[at(i - 1, j, k - 1)], vid[at(i - 1, j, k)], vid[at(i, j, k)], vid[at(i, j, k - 1)], !s);
    if (s !== g[at(i, j, k + 1)] < 0) quad(vid[at(i - 1, j - 1, k)], vid[at(i, j - 1, k)], vid[at(i, j, k)], vid[at(i - 1, j, k)], !s);
  }
  const N = pos.length / 3;
  const P = new Float32Array(pos), nor = new Float32Array(N * 3), ao = new Float32Array(N);
  const skinI = new Uint16Array(N * 4), skinW = new Float32Array(N * 4);
  const e = cell * 0.5;
  const bones = new Map<number, number>();
  for (let i = 0; i < N; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    const L = blocks.get(own[i]) ?? prims;
    const F = (a: number, b: number, c: number) => field(L, a, b, c) + (disp ? disp(a, b, c) : 0);
    let A = aoB.get(own[i]); if (!A) { A = aoField.filter((q) => primDist(q, x, y, z) < 0.2 + cell * B * 2); aoB.set(own[i], A); }
    let gx = F(x + e, y, z) - F(x - e, y, z), gy = F(x, y + e, z) - F(x, y - e, z), gz = F(x, y, z + e) - F(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1;
    gx /= l; gy /= l; gz /= l;
    nor[i * 3] = gx; nor[i * 3 + 1] = gy; nor[i * 3 + 2] = gz;
    let o = 1;
    for (const h of [0.025, 0.06, 0.12]) o -= Math.max(0, h - field(A, x + gx * h, y + gy * h, z + gz * h)) / h * 0.3;
    ao[i] = Math.max(0.25, Math.min(1, o));
    bones.clear();
    let best = 9;
    for (const q of L) {
      if (q.op < 0) continue;
      const d = primDist(q, x, y, z);
      if (d < (bones.get(q.b) ?? 9)) bones.set(q.b, d);
      if (d < best) best = d;
    }
    const top = [...bones.entries()].map(([b, d]) => [b, Math.exp(-(d - best) / soft)] as [number, number]).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((s, t) => s + t[1], 0);
    top.forEach(([b, w], j) => { skinI[i * 4 + j] = b; skinW[i * 4 + j] = w / sum; });
  }
  return { pos: P, nor, idx: new Uint32Array(idx), skinI, skinW, ao };
}
