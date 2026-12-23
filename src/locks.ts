// Vlasy, vousy a obočí z jednotlivých pramenů: zploštělé zužující se proužky, které kopírují hlavu.
import { field, type Prim, type V3 } from './sdf.ts';
import type { Look } from './looks.ts';

export const HC = 1.688;
const C0: V3 = [0, HC + 0.022, -0.012], R0: V3 = [0.0755, 0.088, 0.094];
interface Lock { pts: V3[]; n: V3; w: number; flat: number; bone: number }
export interface LockGeo { pos: Float32Array; nor: Float32Array; tan: Float32Array; tip: Float32Array; ao: Float32Array; bone: Uint8Array; idx: Uint32Array }

let seed = 1;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return ((seed >>> 8) & 0xffff) / 65536; };
const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const nrm = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function hairline(z: number): number { let l = mix(-0.07, 0.026, ss(-0.045, -0.028, z)); l = mix(l, -0.012, ss(0, 0.008, z)); return mix(l, 0.064, ss(0.018, 0.055, z)); }

export function buildLocks(l: Look, head: Prim[], detail: number, tailBones: number[]): LockGeo | null {
  seed = 77;
  const F = (p: V3) => field(head, p[0], p[1], p[2]);
  const grad = (p: V3): V3 => { const e = 0.0015; return nrm([F([p[0] + e, p[1], p[2]]) - F([p[0] - e, p[1], p[2]]), F([p[0], p[1] + e, p[2]]) - F([p[0], p[1] - e, p[2]]), F([p[0], p[1], p[2] + e]) - F([p[0], p[1], p[2] - e])]); };
  const onto = (p: V3, off = 0): V3 => { let q = p; for (let i = 0; i < 5; i++) { const d = F(q) - off, g = grad(q); q = [q[0] - g[0] * d, q[1] - g[1] * d, q[2] - g[2] * d]; } return q; };
  const out: Lock[] = [];
  const SEG = detail > 0.55 ? 5 : 4;
  /** Vyroste pramen z kořene; dir říká směr, hug drží pramen u hlavy. */
  const grow = (root: V3, n: V3, dir: (p: V3, n: V3, t: number) => V3, len: number, w: number, flat: number, hug: number, bone = 4) => {
    const pts: V3[] = [[root[0] - n[0] * 0.003, root[1] - n[1] * 0.003, root[2] - n[2] * 0.003]];
    let p = pts[0], pn = n;
    for (let i = 1; i <= SEG; i++) {
      const d = nrm(dir(p, pn, i / SEG)), s = len / SEG;
      p = [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s];
      const f = F(p); if (f < hug) { const g = grad(p); p = [p[0] + g[0] * (hug - f), p[1] + g[1] * (hug - f), p[2] + g[2] * (hug - f)]; pn = g; }
      pts.push(p);
    }
    out.push({ pts, n, w, flat, bone });
  };
  const scalp = (N: number, keep: (p: V3, y: number) => boolean, fn: (p: V3, n: V3, y: number) => void) => {
    for (let i = 0; i < N; i++) {
      const u = 1 - (2 * (i + 0.5)) / N; if (u < -0.92) continue;
      const a = i * 2.39996 + rnd() * 0.25, r = Math.sqrt(1 - u * u), d: V3 = [Math.cos(a) * r, u, Math.sin(a) * r];
      const p: V3 = [C0[0] + d[0] * R0[0], C0[1] + d[1] * R0[1], C0[2] + d[2] * R0[2]], y = p[1] - HC;
      if (y < hairline(p[2]) + 0.002 || (Math.abs(p[0]) > 0.06 && y < 0.026 && p[2] > -0.034 && p[2] < 0.006) || !keep(p, y)) continue;
      const q = onto(p); fn(q, nrm([d[0] / R0[0], d[1] / R0[1], d[2] / R0[2]]), y);
    }
  };
  const k = detail > 0.55 ? 1 : 0.55, jit = (a: number) => (rnd() - 0.5) * a;
  switch (l.hairStyle) {
    case 'messy': scalp(1250 * k, () => true, (p, n, y) => {
      const top = ss(0.03, 0.075, y), fr = ss(-0.02, 0.055, p[2]), jx = jit(0.45), jz = jit(0.3), side = p[0] / 0.075;
      grow(p, n, (_q, m, t) => [ // vršek sčesaný dopředu a na stranu, boky dolů dozadu
        m[0] * 0.25 + (jx + 0.35 + side * 0.35) * top, (1 - top) * -0.75 + top * (0.62 + fr * 0.5 - t * (1.15 + fr * 0.2)) + m[1] * 0.15, m[2] * 0.15 + top * (0.75 + jz - fr * 0.25) - (1 - top) * 0.55,
      ], mix(0.022, 0.044 + 0.02 * fr, top) * (0.75 + rnd() * 0.5) * (Math.abs(p[0]) > 0.058 && y < 0.035 && p[2] > -0.03 ? 0.55 : 1), (top > 0.5 ? 0.0115 : 0.0084) / Math.sqrt(k), 0.38, 0.003 + top * 0.002 * rnd());
    }); break;
    case 'crop': case 'cap': case 'captain': case 'beanie': scalp(1150 * k, (_p, y) => l.hairStyle === 'crop' || y < 0.04, (p, n, y) => {
      const top = ss(0.05, 0.09, y), jx = jit(0.5);
      grow(p, n, (_q, m) => [m[0] * 0.35 + jx, m[1] * 0.35 - (1 - top) * 0.8, m[2] * 0.35 + top * 0.8 - (1 - top) * 0.25], (l.hairStyle === 'crop' ? 0.017 : 0.015) * (0.8 + rnd() * 0.4), 0.0056 / Math.sqrt(k), 0.45, 0.0022);
    }); break;
    case 'slick': scalp(1150 * k, () => true, (p, n, y) => {
      const jx = jit(0.18), low = ss(0.02, -0.05, y);
      grow(p, n, (q, m) => [m[0] * 0.12 + jx - q[0] * 3, -0.18 - low * 0.9 - ss(-0.06, -0.1, q[2]) * 1.6, -1 + low * 0.5 + ss(-0.08, -0.11, q[2]) * 0.9], 0.062 * (0.8 + rnd() * 0.5), 0.0075 / Math.sqrt(k), 0.36, 0.004 + rnd() * 0.004);
    }); break;
    case 'pony': {
      const K: V3 = [0, HC + 0.034, -0.112];
      scalp(950 * k, () => true, (p, n) => { const d = Math.hypot(p[0] - K[0], p[1] - K[1], p[2] - K[2]); grow(p, n, (q) => [K[0] - q[0], K[1] - q[1], K[2] - q[2]], Math.min(d, 0.07 + rnd() * 0.05), 0.0072 / Math.sqrt(k), 0.36, 0.0035 + rnd() * 0.003); });
      for (let i = 0; i < 46 * k; i++) {
        const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 0.017, len = 0.21 + rnd() * 0.07, pts: V3[] = [];
        for (let j = 0; j <= 7; j++) { const t = j / 7, w = 1 + Math.sin(t * 3) * 0.5; pts.push([Math.cos(a) * r * w * (1 - t * 0.3), HC + 0.03 + Math.sin(a) * r * 0.6 * w + 0.012 * Math.sin(t * 3.1) - t * t * len * 0.35 - t * len * 0.6, -0.112 - 0.05 * Math.sin(Math.min(1, t * 2.4) * 1.57) - Math.sin(a) * r * 0.4]); }
        out.push({ pts, n: [Math.cos(a), 0, Math.sin(a)], w: 0.0085, flat: 0.5, bone: -1 });
      }
      for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.28, b = a + 0.75, P = (g: number): V3 => [Math.cos(g) * 0.016, K[1] + Math.sin(g) * 0.016, K[2] - 0.012]; out.push({ pts: [P(a), P((a + b) / 2), P(b)], n: [0, 0, -1], w: 0.008, flat: 0.8, bone: 4 }); }
      break;
    }
    case 'mohawk': for (let i = 0; i < 330 * k; i++) {
      const a = mix(-0.62, 2.5, rnd()), x = jit(0.03), d: V3 = nrm([x / R0[0], Math.cos(a), -Math.sin(a)]);
      const p = onto([C0[0] + d[0] * R0[0], C0[1] + d[1] * R0[1], C0[2] + d[2] * R0[2]]), jz = jit(0.35);
      grow(p, d, (_q, _m, t) => [-x * 9 + jit(0.12), d[1] + 0.15, d[2] - 0.25 - t * 0.35 + jz], (0.05 + 0.03 * Math.sin(Math.max(0, (a + 0.62) / 3.1) * 3.14)) * (0.85 + rnd() * 0.3), 0.0085, 0.45, 0.002);
    } break;
    default: break;
  }
  // obočí
  for (const s of [1, -1]) for (let i = 0; i < 26; i++) {
    const t = rnd(), p = onto([s * mix(0.0115, 0.051, t), HC + 0.018 + Math.sin(t * 2.3) * 0.0075 + jit(0.005) - (t < 0.2 ? 0.0015 : 0), mix(0.092, 0.07, t * t)]);
    grow(p, grad(p), (_q, m) => [s * 0.9 + m[0] * 0.2, 0.3 - t * 0.75, -0.2 - t * 0.5 + m[2] * 0.3], 0.0115, 0.0036, 0.5, 0.0012);
  }
  // vousy
  const tuft = (x: number, y: number, z: number, d: V3, len: number, w = 0.0058, b = 17) => { const p = onto([x, HC + y, z]); grow(p, grad(p), (_q, m, t) => [d[0] + m[0] * 0.35, d[1] - t * 0.3 + m[1] * 0.2, d[2] + m[2] * 0.45], len * (0.8 + rnd() * 0.4), w, 0.5, 0.0025, b); };
  const stache = (droop: number, len: number) => { for (let i = 0; i < 90; i++) { const s = i % 2 ? 1 : -1, t = rnd(); tuft(s * mix(0.002, 0.027, t), -0.0475 - t * 0.006 + jit(0.006), 0.098 - t * 0.012, [s * (0.75 + t * 0.4), -0.55 - t * droop, 0.05], len * (0.6 + t * 0.7), 0.0056, 4); } };
  const chin = (N: number, wide: number, len: number, lo: number) => { for (let i = 0; i < N; i++) { const x = jit(wide * 2), y = mix(-0.083, lo, rnd()); tuft(x, y, 0.09, [-x * 6, -1, 0.12], len * (1 - Math.abs(x) / (wide * 1.8)), 0.0062); } };
  if (l.beard === 'full') {
    for (let i = 0; i < 760 * k; i++) { const s = i % 2 ? 1 : -1, t = rnd(), v = rnd(); const x = mix(0.078, 0.018, t), top = mix(-0.012, -0.05, ss(0, 0.6, t)); const y = mix(top, -0.112, v); if (x < 0.03 && y > -0.079) continue; tuft(s * x, y, mix(0.008, 0.085, t), [s * 0.12, -1, 0.2 * t], mix(0.017, 0.032, t * v), 0.0066, y > -0.05 ? 4 : 17); }
    chin(190 * k, 0.03, 0.036, -0.112); stache(0.5, 0.021);
  } else if (l.beard === 'moustache') stache(0.75, 0.034);
  else if (l.beard === 'goatee') { stache(0.8, 0.017); chin(70, 0.017, 0.034, -0.108); for (let i = 0; i < 30; i++) { const s = i % 2 ? 1 : -1; tuft(s * (0.027 + jit(0.004)), mix(-0.056, -0.09, rnd()), 0.082, [-s * 0.15, -1, 0], 0.014, 0.005); } }
  if (!out.length) return null;

  const SD = 5, pos: number[] = [], nor: number[] = [], tan: number[] = [], tip: number[] = [], ao: number[] = [], bone: number[] = [], idx: number[] = [];
  for (const q of out) {
    const base = pos.length / 3, m = q.pts.length, r = rnd();
    for (let i = 0; i < m; i++) {
      const p = q.pts[i], a = q.pts[Math.max(0, i - 1)], b = q.pts[Math.min(m - 1, i + 1)], t = i / (m - 1);
      const T = nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), S = nrm(cross(T, q.n)), N = cross(S, T);
      const w = q.w * (t < 0.35 ? mix(0.8, 1, t / 0.35) : Math.max(0.06, 1 - ((t - 0.35) / 0.65) ** 1.7)) * 0.5;
      for (let j = 0; j < SD; j++) {
        const g = (j / SD) * 6.2832, c = Math.cos(g), s = Math.sin(g), f = q.flat;
        pos.push(p[0] + S[0] * c * w + N[0] * s * w * f, p[1] + S[1] * c * w + N[1] * s * w * f, p[2] + S[2] * c * w + N[2] * s * w * f);
        // normála se přiklání k povrchu hlavy, ať se účes osvětlí jako celek
        const nn = nrm([S[0] * c * f + N[0] * s + q.n[0] * 0.75, S[1] * c * f + N[1] * s + q.n[1] * 0.75, S[2] * c * f + N[2] * s + q.n[2] * 0.75]);
        nor.push(...nn); tan.push(...T); tip.push(t, r); ao.push(mix(0.5, 1, Math.min(1, t * 1.6)));
        bone.push(q.bone < 0 ? (t < 0.3 ? 4 : t < 0.65 ? tailBones[0] : tailBones[1] ?? tailBones[0]) : q.bone);
      }
      if (i) for (let j = 0; j < SD; j++) { const j2 = (j + 1) % SD, A = base + (i - 1) * SD + j, B = base + (i - 1) * SD + j2, C = A + SD, D = B + SD; idx.push(A, C, B, B, C, D); }
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), tan: new Float32Array(tan), tip: new Float32Array(tip), ao: new Float32Array(ao), bone: new Uint8Array(bone), idx: new Uint32Array(idx) };
}
