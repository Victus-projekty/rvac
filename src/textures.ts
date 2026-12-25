// Povrchy vypočítané kódem: barva, reliéf a lesk. Všechny se bezešvě opakují.
import * as THREE from 'three';

const hash = (x: number, y: number, s: number) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
/** Šum s periodou p (u, v v rozsahu 0..1). */
export function pn(u: number, v: number, p: number, s = 0, py = p): number {
  const x = u * p, y = v * py, ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const w = (a: number, m: number) => ((a % m) + m) % m;
  const a = hash(w(ix, p), w(iy, py), s), b = hash(w(ix + 1, p), w(iy, py), s), c = hash(w(ix, p), w(iy + 1, py), s), d = hash(w(ix + 1, p), w(iy + 1, py), s);
  return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
}
export const fbm = (u: number, v: number, p: number, s = 0) => pn(u, v, p, s) * 0.5 + pn(u, v, p * 2, s + 1) * 0.27 + pn(u, v, p * 4, s + 2) * 0.15 + pn(u, v, p * 8, s + 3) * 0.08;

export interface Px { h: number; r: number; g: number; b: number; o: number } // výška, barva (sRGB 0..1), drsnost
export interface Maps { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture }
let aniso = 4;
export const setAniso = (n: number) => { aniso = n; };

export function surface(size: number, bump: number, fn: (u: number, v: number, p: Px) => void): Maps {
  const H = new Float32Array(size * size), col = new Uint8Array(size * size * 4), nor = new Uint8Array(size * size * 4), rou = new Uint8Array(size * size * 4);
  const p: Px = { h: 0, r: 0, g: 0, b: 0, o: 1 };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    fn(x / size, y / size, p);
    const i = y * size + x, k = i * 4;
    H[i] = p.h;
    col[k] = Math.max(0, Math.min(255, p.r * 255)); col[k + 1] = Math.max(0, Math.min(255, p.g * 255)); col[k + 2] = Math.max(0, Math.min(255, p.b * 255)); col[k + 3] = 255;
    rou[k] = 255; rou[k + 1] = Math.max(0, Math.min(255, p.o * 255)); rou[k + 2] = 0; rou[k + 3] = 255;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, k = i * 4;
    const dx = (H[y * size + ((x + 1) % size)] - H[y * size + ((x + size - 1) % size)]) * bump, dy = (H[((y + 1) % size) * size + x] - H[((y + size - 1) % size) * size + x]) * bump;
    const l = 1 / Math.hypot(dx, dy, 1);
    nor[k] = (-dx * l * 0.5 + 0.5) * 255; nor[k + 1] = (-dy * l * 0.5 + 0.5) * 255; nor[k + 2] = (l * 0.5 + 0.5) * 255; nor[k + 3] = 255;
  }
  const mk = (d: Uint8Array<ArrayBuffer>, srgb: boolean) => {
    const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: mk(col, true), normalMap: mk(nor, false), roughnessMap: mk(rou, false) };
}
const cache = new Map<string, Maps>();
const memo = (k: string, f: () => Maps) => { let m = cache.get(k); if (!m) { m = f(); cache.set(k, m); } return m; };
const edge = (f: number, w: number) => Math.min(1, Math.min(f, 1 - f) / w); // 0 ve spáře
const set = (p: Px, r: number, g: number, b: number, k: number) => { p.r = r * k; p.g = g * k; p.b = b * k; };

export const TEX = {
  asphalt: () => memo('asphalt', () => surface(512, 3.2, (u, v, p) => {
    const g = pn(u, v, 180, 1), n = fbm(u, v, 5, 3), c = Math.abs(fbm(u, v, 4, 9) - 0.5);
    const crack = c < 0.006 ? 1 - c / 0.006 : 0;
    p.h = g * 0.5 + pn(u, v, 90, 2) * 0.4 + n * 0.8 - crack * 1.4;
    set(p, 0.2, 0.205, 0.22, 0.75 + g * 0.35 + (n - 0.5) * 0.5 - crack * 0.4); p.o = 0.93 - n * 0.12;
  })),
  slabs: () => memo('slabs', () => surface(512, 3, (u, v, p) => { // dlaždice nástupiště 4×4
    const x = u * 4, y = v * 4, e = Math.min(edge(x % 1, 0.018), edge(y % 1, 0.018)), id = hash(Math.floor(x), Math.floor(y), 5), n = fbm(u, v, 8, 1), g = pn(u, v, 150, 3);
    p.h = e * 1.6 + g * 0.3 + n * 0.5 + id * 0.3;
    set(p, 0.35, 0.36, 0.385, (0.55 + e * 0.32) * (0.84 + id * 0.24) * (0.8 + n * 0.4) + g * 0.05); p.o = 0.9 - n * 0.2 - e * 0.05;
  })),
  cobble: () => memo('cobble', () => surface(512, 5, (u, v, p) => { // žulové kostky
    const R = 10, y = v * R, row = Math.floor(y), x = u * R + (row % 2) * 0.5, cx = ((Math.floor(x) % R) + R) % R, fx = x - Math.floor(x), fy = y - row;
    const id = hash(cx, row, 7), w = pn(u, v, 40, 3) * 0.12, dx = Math.abs(fx - 0.5) * 2, dy = Math.abs(fy - 0.5) * 2;
    const d = Math.max(0, 1 - (dx ** 5 + dy ** 5) ** 0.2 - w * 0.6), e = Math.min(1, d / 0.16);
    p.h = Math.sqrt(e) * 2.4 + pn(u, v, 120, 2) * 0.35 * e + id * 0.5;
    const k = (0.22 + e * 0.62) * (0.75 + id * 0.42) + (pn(u, v, 140, 5) - 0.5) * 0.12;
    set(p, 0.42, 0.405, 0.4, k); p.o = 0.95 - e * 0.35;
  })),
  sett: () => memo('sett', () => surface(512, 4, (u, v, p) => { // drobné šedé kostky
    const n = 14, y = v * n, row = Math.floor(y), x = u * n + (row % 2) * 0.5 + pn(u, v, 4, 31) * 0.35, ix = ((Math.floor(x) % n) + n) % n, fx = x - Math.floor(x), fy = y - row, id = Math.abs(Math.sin(ix * 12.9 + row * 78.2) * 43758.5) % 1;
    const e = Math.min(fx, 1 - fx, fy, 1 - fy), k = Math.min(1, Math.max(0, (e - 0.05) / 0.13)), g = 0.34 + id * 0.13 + fbm(u, v, 16, 5) * 0.07, d = 0.13;
    p.h = k * (0.75 + id * 0.25); p.r = d + (g - d) * k; p.g = d + (g * 0.985 - d) * k; p.b = d + (g * 0.93 - d) * k; p.o = 0.92 - k * 0.16;
  })),
  pave: () => memo('pave', () => surface(512, 3, (u, v, p) => { // velké žulové desky na vazbu
    const y = v * 8, row = Math.floor(y), x = u * 4 + (row % 2) * 0.5 + hash(row, 3, 11) * 0.3, ix = ((Math.floor(x) % 4) + 4) % 4, e = Math.min(edge(x - Math.floor(x), 0.014), edge(y - row, 0.03)), id = hash(ix, row, 8), n = fbm(u, v, 8, 4), g = pn(u, v, 150, 6);
    p.h = e * 1.5 + g * 0.3 + id * 0.3; set(p, 0.35, 0.375, 0.41, (0.4 + e * 0.46) * (0.8 + id * 0.3) * (0.82 + n * 0.36) + g * 0.05); p.o = 0.9 - n * 0.2 - e * 0.06;
  })),
  render: () => memo('render', () => surface(256, 0.8, (u, v, p) => { // hladká omítka
    const f = fbm(u, v, 5, 41), q = fbm(u, v, 40, 7), g = 0.86 + f * 0.09 + q * 0.03; p.h = q * 0.5; p.r = p.g = p.b = Math.min(1, g); p.o = 0.93;
  })),
  tar: () => memo('tar', () => surface(512, 3, (u, v, p) => { // střešní lepenka s kamínky
    const g = pn(u, v, 200, 1), n = fbm(u, v, 5, 2), s = edge((u * 2) % 1, 0.012), t = pn(u, v, 70, 6);
    p.h = g * 0.8 + n * 0.6 + (1 - s) * 1.2;
    set(p, 0.3, 0.295, 0.3, 0.62 + g * 0.45 + (n - 0.5) * 0.5 + (t > 0.86 ? 0.25 : 0) - (1 - s) * 0.12); p.o = 0.92 - n * 0.1;
  })),
  brick: () => memo('brick', () => surface(512, 4, (u, v, p) => {
    const R = 12, y = v * R, row = Math.floor(y), x = u * 6 + (row % 2) * 0.5, cx = ((Math.floor(x) % 6) + 6) % 6, fx = x - Math.floor(x), fy = y - row;
    const e = Math.min(edge(fx, 0.035), edge(fy, 0.09)), id = hash(cx, row, 3), n = pn(u, v, 80, 2), big = fbm(u, v, 3, 8);
    p.h = e * 2 + n * 0.7 + id * 0.3;
    if (e < 0.6) set(p, 0.42, 0.4, 0.37, 0.7 + n * 0.3); else set(p, 0.5 + id * 0.12, 0.27 + id * 0.05, 0.2 + id * 0.03, 0.62 + n * 0.3 + (big - 0.5) * 0.7);
    p.o = 0.93;
  })),
  plaster: () => memo('plaster', () => surface(512, 2.4, (u, v, p) => {
    const n = fbm(u, v, 4, 1), g = pn(u, v, 120, 2), c = Math.abs(fbm(u, v, 3, 12) - 0.5), k = c < 0.0014 ? 1 : 0, peel = fbm(u, v, 5, 20) > 0.7 ? 1 : 0;
    p.h = g * 0.4 + n * 0.7 - k * 0.5 - peel * 0.45;
    const s = 0.8 + (n - 0.5) * 0.5 + g * 0.08 - k * 0.3 - pn(u, v, 24, 5, 2) * 0.1;
    if (peel) set(p, 0.86, 0.74, 0.66, s * 0.95); else set(p, 0.95, 0.95, 0.95, s); p.o = 0.94;
  })),
  concrete: () => memo('concrete', () => surface(512, 2.4, (u, v, p) => {
    const n = fbm(u, v, 4, 5), g = pn(u, v, 140, 2), hole = pn(u, v, 60, 7) > 0.9 ? 1 : 0, st = pn(u, v, 20, 9, 2);
    p.h = g * 0.4 + n * 0.8 - hole;
    set(p, 0.72, 0.72, 0.72, 0.72 + (n - 0.5) * 0.55 - st * 0.14 + g * 0.07 - hole * 0.15); p.o = 0.92 - n * 0.1;
  })),
  corrugated: () => memo('corrugated', () => surface(512, 7, (u, v, p) => { // stěna kontejneru
    const f = (u * 10) % 1, w = f < 0.35 ? 0 : f < 0.5 ? (f - 0.35) / 0.15 : f < 0.85 ? 1 : (1 - f) / 0.15;
    const n = fbm(u, v, 4, 3), rust = Math.max(0, fbm(u, v, 6, 11) - 0.57) * 5, drip = pn(u, v, 50, 4, 3);
    p.h = w * 3 + n * 0.3 - Math.min(1, rust) * 0.3;
    const k = 0.78 + (n - 0.5) * 0.4 - drip * 0.13, r = Math.min(1, rust * (0.6 + drip * 0.6));
    p.r = k * (1 - r) + 0.36 * r; p.g = k * (1 - r) + 0.2 * r; p.b = k * (1 - r) + 0.12 * r; p.o = 0.55 + r * 0.4 + n * 0.12;
  })),
  metal: () => memo('metal', () => surface(256, 1.2, (u, v, p) => {
    const n = fbm(u, v, 5, 2), s = pn(u, v, 6, 4, 128), sc = pn(u, v, 90, 7);
    p.h = s * 0.4 + n * 0.4; set(p, 0.9, 0.9, 0.92, 0.8 + (n - 0.5) * 0.4 + s * 0.06 - (sc > 0.93 ? 0.25 : 0)); p.o = 0.42 + n * 0.32;
  })),
  planks: () => memo('planks', () => surface(512, 4, (u, v, p) => {
    const y = v * 6, row = Math.floor(y), e = edge(y - row, 0.035), id = hash(row, 1, 3), gr = pn(u, v, 6, 10 + row, 160), n = pn(u, v, 12, 4, 90);
    const nail = Math.hypot(((u * 2) % 1) - 0.06, (y - row - 0.5) * 0.16) < 0.012 ? 1 : 0;
    p.h = e * 1.8 + gr * 0.8 + n * 0.4 + id * 0.5 - nail;
    set(p, 0.62, 0.45, 0.29, (0.35 + e * 0.45) * (0.75 + id * 0.35) + (gr - 0.5) * 0.3 - nail * 0.4); p.o = 0.85 - gr * 0.12;
  })),
  roofTile: () => memo('roofTile', () => surface(256, 5, (u, v, p) => {
    const y = v * 8, row = Math.floor(y), x = u * 8 + (row % 2) * 0.5, fx = x - Math.floor(x), fy = y - row, id = hash(((Math.floor(x) % 8) + 8) % 8, row, 2);
    p.h = Math.sin(fx * Math.PI) * 1.2 + fy * 1.4; set(p, 0.58, 0.27, 0.18, 0.5 + id * 0.3 + fy * 0.25); p.o = 0.85;
  })),
};

/** Kreslená plocha: vývěsní štíty, plakáty, okna. */
export function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}
let soft: THREE.Texture | null = null;
export function softDot(): THREE.Texture {
  soft ??= canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
  return soft;
}
