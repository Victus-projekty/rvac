// Stavba postavy: kostra, tělo, oblečení, hlava. Vrací SkinnedMesh připravený k animaci.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ell, noise3, polygonize, prim, type Displace, type Hull, type Prim, type V3 } from './sdf.ts';
import type { Look } from './looks.ts';
import { HC, buildLocks } from './locks.ts';
import { bodyDepth, bodyMaterial, bodyUniforms, clothOf, decal, type BodyU, type MatKind, type Paint, type Pat } from './mat.ts';
import { Soft, type ChainDef } from './soft.ts';
export { CHAR_LIGHT } from './mat.ts';

// L = levá strana postavy = +X, postava se dívá do +Z
export const B = {
  hips: 0, spine: 1, chest: 2, neck: 3, head: 4,
  armL: 5, foreL: 6, handL: 7, armR: 8, foreR: 9, handR: 10,
  thighL: 11, shinL: 12, footL: 13, thighR: 14, shinR: 15, footR: 16, jaw: 17, belly: 18,
} as const;
export const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15];
export const UPPER = 0.285, FORE = 0.262, THIGH = 0.43, SHIN = 0.42, ANKLE = 0.085;
const AD: V3 = [0.72, -0.694, 0]; // směr paží ve výchozí póze

export function joints(l: Look): V3[] {
  const w = 0.165 + 0.035 * l.bulk;
  const hx = 0.088 + 0.012 * (l.bulk - 1);
  const sh: V3 = [w, 1.445, -0.012];
  const el: V3 = [sh[0] + AD[0] * UPPER, sh[1] + AD[1] * UPPER, sh[2]];
  const wr: V3 = [el[0] + AD[0] * FORE, el[1] + AD[1] * FORE, el[2]];
  const th: V3 = [hx, 0.935, 0];
  const kn: V3 = [hx + 0.012, 0.935 - THIGH, 0.004];
  const an: V3 = [hx + 0.02, 0.935 - THIGH - SHIN, -0.01];
  const m = (p: V3): V3 => [-p[0], p[1], p[2]];
  return [[0, 0.975, 0], [0, 1.09, -0.004], [0, 1.25, -0.01], [0, 1.5, -0.02], [0, 1.573, -0.004],
    sh, el, wr, m(sh), m(el), m(wr), th, kn, an, m(th), m(kn), m(an)];
}

const mir = (p: Prim[]): Prim[] => p.flatMap((q) => {
  const f = (v: V3): V3 => [-v[0], v[1], v[2]];
  const swap = (b: number) => (b >= 5 && b <= 7) || (b >= 11 && b <= 13) ? b + 3 : b;
  return [q, { ...q, b: swap(q.b), a: f(q.a), c: f(q.c) }];
});
const lerp3 = (a: V3, b: V3, t: number, dx = 0, dy = 0, dz = 0): V3 => [a[0] + (b[0] - a[0]) * t + dx, a[1] + (b[1] - a[1]) * t + dy, a[2] + (b[2] - a[2]) * t + dz];

function torsoPrims(l: Look, o: number, J: V3[]): Prim[] {
  const b = l.bulk, bl = l.belly, m = Math.max(0, b - 1);
  const p: Prim[] = [
    ell(B.hips, [0, 0.965, -0.006], [0.148 * (0.85 + 0.15 * b) + o + bl * 0.02, 0.1 + o, 0.108 * b ** 0.5 + o + bl * 0.02], 0.05),
    ell(B.spine, [0, 1.09, -0.002], [0.127 * (0.7 + 0.3 * b) + o + bl * 0.03, 0.12, 0.094 * b ** 0.5 + o + bl * 0.03], 0.07),
    ell(B.chest, [0, 1.285, -0.012], [0.158 * (0.7 + 0.3 * b) + o, 0.15 + o, 0.106 * b ** 0.6 + o], 0.07),
    prim(B.chest, [-0.11 - 0.02 * m, 1.4, -0.02], [0.11 + 0.02 * m, 1.4, -0.02], 0.074 + o + m * 0.02, 0.074 + o + m * 0.02, 0.06, [1, 0.9, 1]),
    ell(B.neck, [0, 1.475, -0.022], [0.075 + o * 0.6 + m * 0.03, 0.055, 0.062 + o * 0.6], 0.06),
    ...mir([
      ell(B.chest, [0.068, 1.345, 0.062 + m * 0.015], [0.076 + m * 0.02 + o * 0.4, 0.058, 0.042 + m * 0.02 + o * 0.7], 0.045), // prsní sval
      prim(B.chest, [0.06, 1.46, -0.03], [J[5][0] - 0.01, 1.452, -0.018], 0.044 + o * 0.6 + m * 0.03, 0.05 + o * 0.6 + m * 0.02, 0.05), // trapéz
      ell(B.chest, [0.095, 1.27, -0.05], [0.065 + m * 0.03 + o * 0.5, 0.11, 0.05 + o * 0.5], 0.05), // široký sval zádový
      ell(B.hips, [0.068, 0.925, -0.055], [0.078 + o * 0.4, 0.082, 0.074 + o * 0.5], 0.05), // hýždě
    ]),
  ];
  if (bl > 0.05) p.push(ell(B.spine, [0, 1.075, 0.045 * bl], [0.13 + 0.05 * bl + o, 0.13 + o * 0.5, 0.09 + 0.085 * bl + o], 0.07));
  return p;
}

function armPrims(l: Look, o: number, J: V3[], wrist = 1): Prim[] {
  const b = 0.6 + 0.4 * l.bulk, m = Math.max(0, l.bulk - 1);
  const [s, e, w] = [J[5], J[6], J[7]];
  return mir([
    ell(B.armL, lerp3(s, e, 0.08), [0.056 * b + o * 0.8 + m * 0.015, 0.058 * b + o * 0.8 + m * 0.015, 0.056 * b + o * 0.8], 0.045),
    prim(B.armL, lerp3(s, e, 0.1), lerp3(s, e, 0.98), 0.05 * b + o, 0.038 * b + o, 0.03),
    ell(B.armL, lerp3(s, e, 0.52, 0, 0, 0.016), [0.043 * b + o + m * 0.014, 0.05 * b + o, 0.036 * b + o + m * 0.012], 0.04), // biceps
    ell(B.foreL, lerp3(e, w, 0.24), [0.045 * b + o, 0.045 * b + o, 0.043 * b + o], 0.04),
    prim(B.foreL, e, lerp3(e, w, wrist), 0.037 * b + o, 0.026 * b + o * wrist, 0.03),
  ]);
}

function legPrims(l: Look, o: number, J: V3[], loose: number): Prim[] {
  const b = 0.7 + 0.3 * l.bulk;
  const [h, k, a] = [J[11], J[12], J[13]];
  return mir([
    prim(B.thighL, lerp3(h, k, 0.02, 0.004), lerp3(h, k, 0.98), 0.09 * b + o, 0.054 * b + o + loose * 0.4, 0.035),
    ell(B.thighL, lerp3(h, k, 0.42, 0.008, 0, 0.018), [0.07 * b + o, 0.14, 0.064 * b + o], 0.045), // stehenní sval
    ell(B.shinL, lerp3(h, k, 1, 0, 0, 0.012), [0.05 * b + o, 0.052, 0.05 * b + o], 0.03), // koleno
    ell(B.shinL, lerp3(k, a, 0.3, 0.003, 0, -0.024), [0.05 * b + o, 0.11, 0.048 * b + o], 0.04), // lýtko
    prim(B.shinL, k, lerp3(k, a, 1.02), 0.05 * b + o, 0.036 * b + o + loose, 0.03),
  ]);
}

/** Střih trupu: látka visí z ramen a prsou rovně dolů, svaly pod ní jen naznačí. waist = projmutí, puff = nabrání nad lemem. */
function shirtPrims(l: Look, o: number, J: V3[], hem = 0.95, waist = 0.97, puff = 0): Prim[] {
  const b = l.bulk, bl = l.belly, m = Math.max(0, b - 1);
  const W = 0.153 * (0.7 + 0.3 * b) + o, D = 0.1 * b ** 0.6 + o, H = 0.15 * (0.85 + 0.15 * b) + o + bl * 0.02, Dh = 0.112 * b ** 0.5 + o + bl * 0.02;
  const w = ((W + H) / 2) * waist, d = ((D + Dh) / 2) * waist, seg = (bn: number, y0: number, y1: number, r0: number, r1: number, z: number, zs: number) => prim(bn, [0, y0, z], [0, y1, z], r0, r1, 0.022, [1, 1, zs]);
  const p: Prim[] = [
    seg(B.chest, 1.305, 1.18, W, (W + w) / 2, -0.01, D / W), seg(B.spine, 1.18, 1.06, (W + w) / 2, w + puff, -0.004, d / w), seg(B.hips, 1.06, hem, w + puff, H, -0.004, Dh / H),
    prim(B.chest, [-0.1 - 0.02 * m, 1.395, -0.02], [0.1 + 0.02 * m, 1.395, -0.02], 0.074 + o + m * 0.02, 0.074 + o + m * 0.02, 0.06, [1, 0.9, 1]),
    ell(B.neck, [0, 1.478, -0.024], [0.074 + o * 0.6 + m * 0.03, 0.058, 0.062 + o * 0.6], 0.06),
    ...mir([
      ell(B.chest, [0.066, 1.34, 0.056 + m * 0.015], [0.078 + m * 0.02 + o * 0.4, 0.066, 0.034 + m * 0.02 + o * 0.7], 0.06),
      prim(B.chest, [0.045, 1.478, -0.03], [J[5][0] - 0.012, 1.443, -0.018], 0.044 + o * 0.6 + m * 0.03, 0.05 + o * 0.6 + m * 0.02, 0.055), // sklon ramen
      ell(B.chest, [0.085, 1.32, -0.056], [0.07 + m * 0.03 + o * 0.5, 0.09, 0.042 + o * 0.5], 0.06), // lopatka
      ell(B.hips, [0.066, 0.935, -0.05], [0.08 + o * 0.4, 0.085, 0.072 + o * 0.6], 0.06),
    ]),
  ];
  if (bl > 0.05) p.push(ell(B.spine, [0, 1.075, 0.045 * bl], [0.13 + 0.05 * bl + o, 0.13 + o * 0.5, 0.09 + 0.085 * bl + o], 0.07));
  return p;
}
/** Rukáv jako trubka látky s klínem v podpaží; wrist < 1 = krátký rukáv. */
function sleevePrims(l: Look, o: number, J: V3[], wrist = 0.94): Prim[] {
  const b = 0.6 + 0.4 * l.bulk, m = Math.max(0, l.bulk - 1), [s, e, w] = [J[5], J[6], J[7]];
  const p = [
    ell(B.armL, lerp3(s, e, 0.07, -0.004, -0.004), [0.053 * b + o * 0.8 + m * 0.015, 0.053 * b + o * 0.8 + m * 0.012, 0.054 * b + o * 0.8], 0.055),
    prim(B.armL, lerp3(s, e, 0.12), lerp3(s, e, 1), 0.053 * b + o + m * 0.012, 0.044 * b + o * 1.1, 0.045),
    prim(B.armL, [J[5][0] - 0.05, 1.352, -0.012], lerp3(s, e, 0.4, 0, -0.01), 0.04 * b + o, 0.044 * b + o, 0.06),
  ];
  if (wrist > 0) p.push(prim(B.foreL, e, lerp3(e, w, wrist), 0.045 * b + o * 1.1, 0.032 * b + o * 1.15, 0.03), ell(B.foreL, lerp3(e, w, 0.2, 0, -0.004), [0.046 * b + o, 0.046 * b + o, 0.046 * b + o], 0.04));
  return mir(p);
}
/** Kalhoty: sed, kyčle, volné koleno, lýtko a konec nohavice podle střihu. */
function trouserPrims(l: Look, J: V3[], ankle: number, ease: number, stack: number): Prim[] {
  const b = 0.7 + 0.3 * l.bulk, B2 = l.bulk, [h, k, a] = [J[11], J[12], J[13]], bl = l.belly;
  return [
    ell(B.hips, [0, 0.965, -0.004], [0.15 * (0.85 + 0.15 * B2) + 0.006 + bl * 0.02, 0.09, 0.11 * B2 ** 0.5 + 0.006 + bl * 0.02], 0.05),
    prim(B.hips, [-0.035, 0.885, -0.012], [0.035, 0.885, -0.012], 0.066, 0.066, 0.05), // klín
    ...mir([
      ell(B.hips, [0.07, 0.918, -0.056], [0.083, 0.084, 0.08], 0.05), ell(B.hips, [0.1 * (0.8 + 0.2 * B2), 0.9, -0.004], [0.068, 0.1, 0.085], 0.06),
      prim(B.thighL, lerp3(h, k, 0.03, 0.004, 0, 0.004), lerp3(h, k, 0.97, 0, 0, 0.004), 0.092 * b + ease, 0.058 * b + ease, 0.04),
      ell(B.thighL, lerp3(h, k, 0.36, 0.006, 0, 0.018), [0.076 * b + ease, 0.16, 0.072 * b + ease], 0.05),
      ell(B.shinL, lerp3(h, k, 1.02, 0, 0, 0.01), [0.056 * b + ease, 0.062, 0.056 * b + ease], 0.04),
      prim(B.shinL, k, lerp3(k, a, 1.0), 0.056 * b + ease, ankle, 0.035),
      ell(B.shinL, lerp3(k, a, 0.32, 0.002, 0, -0.018), [0.052 * b + ease, 0.12, 0.052 * b + ease], 0.045),
      ...(stack ? [ell(B.shinL, lerp3(k, a, 0.86, 0, 0, 0.004), [ankle + stack, 0.045, ankle + stack * 1.15], 0.03)] : []),
    ]),
  ];
}

function headPrims(l: Look): Prim[] {
  const H = B.head, m = Math.max(0, l.bulk - 1), jw = 0.047 + m * 0.012;
  return [
    ell(H, [0, HC + 0.022, -0.012], [0.0755, 0.088, 0.094], 0.02),
    ell(H, [0, HC - 0.03, 0.026], [0.06 + m * 0.01, 0.074, 0.062], 0.035),
    prim(H, [-0.028, HC + 0.026, 0.066], [0.028, HC + 0.026, 0.066], 0.019, 0.019, 0.022), // čelo a nadočnice
    ...mir([
      prim(H, [jw + 0.006, HC - 0.05, -0.002], [0.016, HC - 0.094, 0.062], 0.02 + m * 0.006, 0.018, 0.03), // čelist
      ell(H, [0.043, HC - 0.023, 0.05], [0.022, 0.017, 0.022], 0.024), // lícní kost
    ]),
    ell(H, [0, HC - 0.095, 0.067], [0.021 + m * 0.006, 0.016, 0.017], 0.022), // brada
    prim(B.neck, [0, 1.48, -0.026], [0, HC - 0.06, -0.02], 0.059 + m * 0.034, 0.053 + m * 0.03, 0.022),
    prim(B.neck, [0.022, 1.49, 0.018], [0.052, HC - 0.066, -0.016], 0.014, 0.012, 0.025),
    prim(B.neck, [-0.022, 1.49, 0.018], [-0.052, HC - 0.066, -0.016], 0.014, 0.012, 0.025),
    // oční důlky, víčka
    ell(H, [0.031, HC + 0.002, 0.094], [0.02, 0.0135, 0.022], 0.016, -1),
    ell(H, [-0.031, HC + 0.002, 0.094], [0.02, 0.0135, 0.022], 0.016, -1),
    ...mir([
      prim(H, [0.018, HC + 0.0075, 0.0765], [0.044, HC + 0.0055, 0.0715], 0.0062, 0.0055, 0.006), // horní víčko
      prim(H, [0.02, HC - 0.0075, 0.0755], [0.043, HC - 0.0065, 0.0705], 0.0046, 0.0046, 0.007), // spodní víčko
    ]),
    // nos
    prim(H, [0, HC + 0.012, 0.081], [0, HC - 0.028, 0.1005], 0.0085, 0.0115, 0.012),
    ...mir([ell(H, [0.0115, HC - 0.032, 0.0905], [0.0085, 0.0075, 0.0105], 0.008)]),
    // rty
    prim(H, [-0.016, HC - 0.0595, 0.0785], [0.016, HC - 0.0595, 0.0785], 0.0068, 0.0068, 0.009, [1, 0.8, 1.25]),
    prim(H, [-0.013, HC - 0.0705, 0.077], [0.013, HC - 0.0705, 0.077], 0.0068, 0.0068, 0.009, [1, 0.85, 1.2]),
    prim(H, [-0.021, HC - 0.0648, 0.0905], [0.021, HC - 0.0648, 0.0905], 0.0026, 0.0026, 0.006, [1, 1, 3], -1),
    // uši
    ...mir([
      ell(H, [0.0765, HC - 0.002, -0.012], [0.0085, 0.028, 0.018], 0.008),
      ell(H, [0.087, HC + 0.002, -0.008], [0.006, 0.015, 0.009], 0.006, -1),
    ]),
  ];
}

function hatPrims(l: Look): Prim[] | null {
  const H = B.head, y = HC;
  const shell = (t: number, top = t): Prim[] => [ell(H, [0, y + 0.024 + (top - t) * 0.5, -0.014], [0.077 + t, 0.088 + top, 0.095 + t], 0.01)];
  switch (l.hairStyle) {
    case 'beanie': return [...shell(0.014, 0.022), prim(H, [0, y + 0.032, -0.012], [0, y + 0.045, -0.012], 0.093, 0.093, 0.004, [0.96, 0.3, 1.1]), ell(H, [0, y - 0.074, 0], [0.2, 0.11, 0.2], 0.004, -1)];
    case 'cap': return [...shell(0.012, 0.018), ell(H, [0, y - 0.075, 0], [0.2, 0.11, 0.2], 0.004, -1), prim(H, [0, y + 0.043, 0.075], [0, y + 0.03, 0.135], 0.062, 0.052, 0.008, [1, 0.09, 1])];
    case 'captain': return [prim(H, [0, y + 0.045, -0.01], [0, y + 0.072, -0.01], 0.09, 0.092, 0.006, [1, 0.35, 1.1]), ell(H, [0, y + 0.115, 0.004], [0.122, 0.028, 0.132], 0.02), prim(H, [0, y + 0.04, 0.08], [0, y + 0.018, 0.125], 0.056, 0.046, 0.006, [1, 0.09, 1])];
    case 'helmet': return [ell(H, [0, y + 0.022, -0.012], [0.112, 0.122, 0.13], 0.01), prim(H, [-0.05, y - 0.07, 0.03], [0.05, y - 0.07, 0.03], 0.056, 0.056, 0.03, [1, 0.62, 0.98]), ell(H, [0, y - 0.002, 0.13], [0.092, 0.044, 0.09], 0.01, -1), ell(H, [0, y - 0.2, 0], [0.2, 0.09, 0.2], 0.01, -1), ell(H, [0, y - 0.01, 0.01], [0.088, 0.1, 0.1], 0.005, -1)];
    default: return null;
  }
}

function handPrims(J: V3[], bulk: number, grow = 0): Prim[] {
  // sevřená pěst na konci předloktí
  const w = J[7], n = AD, s = 0.92 + 0.12 * bulk;
  const along = (t: number, up: number, side: number): V3 => [w[0] + n[0] * t * s + 0.694 * up * s, w[1] + n[1] * t * s + 0.72 * up * s, w[2] + side * s];
  const H = B.handL;
  const p: Prim[] = [
    prim(B.foreL, along(-0.06, 0, 0), along(0, 0, 0), 0.028 * s + grow, 0.027 * s + grow, 0.02),
    prim(H, along(0.012, 0.004, 0), along(0.06, 0.006, 0), 0.028 * s + grow, 0.034 * s + grow, 0.02, [1, 1, 1.12]),
  ];
  for (let i = 0; i < 4; i++) {
    const z = 0.03 - i * 0.0195;
    p.push(prim(H, along(0.078, 0.02, z), along(0.094 - i * 0.002, 0.006, z), 0.0118 * s + grow, 0.0115 * s + grow, 0.006));
    p.push(prim(H, along(0.094 - i * 0.002, 0.006, z), along(0.07, -0.024, z), 0.0115 * s + grow, 0.0105 * s + grow, 0.005));
  }
  p.push(prim(H, along(0.03, -0.014, 0.03), along(0.072, -0.034, 0.024), 0.0135 * s + grow, 0.0112 * s + grow, 0.008));
  p.push(prim(H, along(0.072, -0.034, 0.024), along(0.084, -0.034, -0.004), 0.0112 * s + grow, 0.01 * s + grow, 0.006));
  return p;
}

function shoePrims(J: V3[]): { up: Prim[]; sole: Prim[] } {
  const a = J[13], F = B.footL, x = a[0];
  return {
    up: [
      prim(F, [x, 0.112, a[2] + 0.002], [x, 0.072, a[2] - 0.002], 0.04, 0.044, 0.02),
      prim(F, [x, 0.058, a[2] - 0.018], [x + 0.008, 0.044, a[2] + 0.135], 0.043, 0.036, 0.03, [0.94, 1, 1]),
      ell(F, [x + 0.008, 0.04, a[2] + 0.15], [0.043, 0.033, 0.047], 0.03),
      prim(F, [x, 0.1, a[2] + 0.03], [x + 0.004, 0.07, a[2] + 0.085], 0.027, 0.022, 0.02),
      prim(F, [x - 0.2, -0.032, a[2]], [x + 0.2, -0.032, a[2]], 0.05, 0.05, 0.004, [1, 1, 8], -1),
    ],
    sole: [
      prim(F, [x, 0.018, a[2] - 0.02], [x + 0.008, 0.018, a[2] + 0.15], 0.048, 0.049, 0.01, [1, 0.38, 1]),
      prim(F, [x - 0.2, -0.05, a[2]], [x + 0.2, -0.05, a[2]], 0.05, 0.05, 0.003, [1, 1, 8], -1),
    ],
  };
}

// ── sestavení ────────────────────────────────────────────────────
interface Piece { geo: THREE.BufferGeometry; kind: MatKind; pat: Pat; paint: Paint }
type Reskin = (x: number, y: number, z: number) => [number, number][] | null; // [kost, podíl]
const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function toGeo(h: Hull): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(h.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(h.nor, 3));
  g.setAttribute('ao', new THREE.BufferAttribute(h.ao, 1));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(h.skinI, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(h.skinW, 4));
  g.setIndex(new THREE.BufferAttribute(h.idx, 1));
  return g;
}
/** Přidá váhy volných kostí (čelist, břicho, šosy) k vahám kostry. */
function reskin(h: Hull, fn: Reskin) {
  for (let i = 0; i < h.pos.length / 3; i++) {
    const add = fn(h.pos[i * 3], h.pos[i * 3 + 1], h.pos[i * 3 + 2]);
    if (!add) continue;
    const sum = Math.min(1, add.reduce((s, a) => s + a[1], 0));
    if (sum < 0.004) continue;
    const all: [number, number][] = add.map((a) => [a[0], a[1]]);
    for (let j = 0; j < 4; j++) all.push([h.skinI[i * 4 + j], h.skinW[i * 4 + j] * (1 - sum)]);
    all.sort((a, b) => b[1] - a[1]); const top = all.slice(0, 4), t = top.reduce((s, a) => s + a[1], 0);
    for (let j = 0; j < 4; j++) { h.skinI[i * 4 + j] = top[j][0]; h.skinW[i * 4 + j] = top[j][1] / t; }
  }
}
function mirrorHull(h: Hull): Hull {
  const pos = h.pos.slice(), nor = h.nor.slice(), idx = h.idx.slice(), skinI = h.skinI.slice();
  for (let i = 0; i < pos.length; i += 3) { pos[i] *= -1; nor[i] *= -1; }
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; }
  for (let i = 0; i < skinI.length; i++) { const b = skinI[i]; if ((b >= 5 && b <= 7) || (b >= 11 && b <= 13)) skinI[i] = b + 3; }
  return { ...h, pos, nor, idx, skinI };
}

/** Volné části oblečení a vlasů: řetízky, které po animaci dopočítá fyzika. */
function chainDefs(l: Look): ChainDef[] {
  const w = 0.7 + 0.3 * l.bulk, out: ChainDef[] = [];
  const two = (d: ChainDef) => { out.push(d, { ...d, pts: d.pts.map((p): V3 => [-p[0], p[1], p[2]]) }); };
  if (l.top === 'coat') {
    two({ id: 'front', parent: B.hips, pts: [[0.085 * w, 0.94, 0.12], [0.1 * w, 0.72, 0.145], [0.12 * w, 0.49, 0.16]], stiff: 9, drag: 1.6, legs: 1 });
    two({ id: 'back', parent: B.hips, pts: [[0.08 * w, 0.94, -0.12], [0.095 * w, 0.72, -0.15], [0.11 * w, 0.49, -0.17]], stiff: 7, drag: 1.6, legs: -1 });
  }
  if (l.top === 'apron') out.push({ id: 'front', parent: B.hips, pts: [[0, 0.96, 0.16], [0, 0.78, 0.17], [0, 0.56, 0.17]], stiff: 8, drag: 2, legs: 1 });
  if (l.top === 'bomber' || l.top === 'biker' || l.top === 'vest') two({ id: 'flap', parent: B.chest, pts: [[0.085 * w, 1.36, 0.1], [0.095 * w, 0.99, 0.12]], stiff: 26, drag: 3, legs: 0 });
  if (l.hairStyle === 'pony') out.push({ id: 'tail', parent: B.head, pts: [[0, HC + 0.03, -0.12], [0, HC - 0.05, -0.158], [0, HC - 0.19, -0.155]], stiff: 5, drag: 1.4, legs: 0 });
  return out;
}

export interface BodyKit { pieces: Piece[]; joints: V3[]; look: Look; chains: ChainDef[] }
const kits = new Map<string, BodyKit>();

export function buildKit(key: string, l: Look, detail = 1): BodyKit {
  const id = key + detail;
  const old = kits.get(id);
  if (old) return old;
  const J = joints(l), chains = chainDefs(l);
  const raw: Piece[] = [];
  const cb: number[] = []; { let b = 19; for (const c of chains) { cb.push(b); b += c.pts.length - 1; } } // první kost každého řetízku
  const chain = (name: string) => chains.map((c, i) => (c.id === name ? cb[i] : -1)).filter((i) => i >= 0);
  const aoF = [...torsoPrims(l, 0.012, J), ...armPrims(l, 0.012, J), ...legPrims(l, 0.012, J, 0.01), ell(B.head, [0, HC, 0], [0.08, 0.11, 0.1], 0.03)];
  interface Opt { disp?: Displace; keep?: (x: number, y: number, z: number) => boolean; skin?: Reskin; pair?: boolean }
  const add = (p: Prim[], cell: number, soft: number, kind: MatKind, pat: Pat, paint: Paint, o: Opt = {}) => {
    const h = polygonize(p, cell / (cell < 0.007 ? Math.max(detail, 0.8) : detail), soft, aoF, o.disp);
    if (o.keep) { // zakryté části spodní vrstvy zahodit, ať při ohybu neprosvítají
      const out: number[] = [];
      for (let i = 0; i < h.idx.length; i += 3) if ([0, 1, 2].some((j) => { const v = h.idx[i + j] * 3; return o.keep!(Math.abs(h.pos[v]), h.pos[v + 1], h.pos[v + 2]); })) out.push(h.idx[i], h.idx[i + 1], h.idx[i + 2]);
      h.idx = new Uint32Array(out);
    }
    if (o.skin) reskin(h, o.skin);
    raw.push({ geo: toGeo(h), kind, pat, paint });
    if (o.pair) raw.push({ geo: toGeo(mirrorHull(h)), kind, pat, paint });
  };
  const belly = (x: number, y: number, z: number): number => (l.belly > 0.3 ? 0.75 * l.belly ** 0.5 * Math.exp(-(((y - 1.06) / 0.1) ** 2) - (x / 0.16) ** 2) * ss(-0.02, 0.09, z) : 0);
  const flaps = chain('flap'), fronts = chain('front'), backs = chain('back');
  const torsoSkin: Reskin = (x, y, z) => {
    const ax = Math.abs(x), out: [number, number][] = [], b = belly(x, y, z);
    if (b > 0.01) out.push([B.belly, b]);
    if (flaps.length && ax < 0.17) { const f = ss(1.34, 1.04, y) * ss(0.02, 0.075, z) * ss(0.17, 0.1, ax) * 0.8 * (1 - b); if (f > 0.01) out.push([flaps[x > 0 ? 0 : 1], f]); }
    if (fronts.length && y < 0.96 && ax < 0.34) {
      const s = ss(0.955, 0.86, y), lo = ss(0.78, 0.64, y);
      if (l.top === 'apron') out.push([fronts[0], s * (1 - lo)], [fronts[0] + 1, s * lo]);
      else { const f = ss(-0.07, 0.07, z), r = ss(-0.05, 0.05, x); for (const [cs, k] of [[fronts, f], [backs, 1 - f]] as const) for (const i of [0, 1]) { const w = s * k * (i ? 1 - r : r); if (w > 0.01) out.push([cs[i], w * (1 - lo)], [cs[i] + 1, w * lo]); } }
    }
    if (!fronts.length && y < 1.02) { const s = ss(1.02, 0.93, y) * 0.42, r = ss(-0.06, 0.06, x); out.push([B.thighL, s * r], [B.thighR, s * (1 - r)]); } // lem jde za stehny
    return out.length ? out : null;
  };
  const jaw: Reskin = (x, y, z) => { const yy = y - HC + x * x * 2.2; const w = ss(-0.0642, -0.0668, yy) * ss(-0.137, -0.108, y - HC) * ss(-0.012, 0.035, z); return w > 0.01 ? [[B.jaw, w]] : null; };

  // hlava, vlasy, pokrývka
  const hp = headPrims(l);
  add(hp, 0.0044, 0.03, 'skin', 'head', { a: l.skin, e: l.hair, k: l.beard ? (l.beard === 'stubble' ? 0.8 : 0.55) : 0.12 }, { skin: jaw });
  const hat = hatPrims(l);
  if (hat) {
    const st = l.hairStyle;
    add(hat, 0.0062, 0.03, st === 'helmet' ? 'rubber' : st === 'beanie' ? 'wool' : 'cotton', 'hat', { a: st === 'captain' ? '#e9e5da' : l.trim, b: st === 'beanie' ? l.topColor : l.under, e: '#b9b4a8', k: st === 'beanie' ? 0 : st === 'cap' ? 1 : st === 'captain' ? 2 : 3 });
  }
  const tails = chain('tail').flatMap((i) => [i, i + 1]);
  const lk = buildLocks(l, hp, detail, tails);
  if (lk) {
    const g = new THREE.BufferGeometry(), n = lk.bone.length, sI = new Uint16Array(n * 4), sW = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { sI[i * 4] = lk.bone[i]; sW[i * 4] = 1; }
    for (const [name, arr, size] of [['position', lk.pos, 3], ['normal', lk.nor, 3], ['tan', lk.tan, 3], ['tip', lk.tip, 2], ['ao', lk.ao, 1], ['skinIndex', sI, 4], ['skinWeight', sW, 4]] as const) g.setAttribute(name, new THREE.BufferAttribute(arr, size));
    g.setIndex(new THREE.BufferAttribute(lk.idx, 1));
    raw.push({ geo: g, kind: 'hair', pat: 'lock', paint: { a: l.hair } });
  }

  // ruce
  add(handPrims(J, l.bulk), 0.0052, 0.012, 'skin', 'hand', { a: l.skin, b: l.wraps, k: l.wraps ? 1 : 0 }, { pair: true });

  // trup a rukávy; drobné záhyby dělá materiál, síť jen celkové prověšení látky
  const sag = (amp: number): Displace => (x, y, z) => {
    const ax = Math.abs(x), elbow = Math.exp(-(((ax - J[6][0]) ** 2 + (y - J[6][1]) ** 2) / 0.012));
    return -amp * (noise3(x * 8 + 30, y * 17 + ax * 12 + 30, z * 8 + 30) - 0.5) * (1.2 + elbow * 1.4 + Math.exp(-(((y - 1.03) / 0.06) ** 2)) * 1.2);
  };
  const T = l.top, cloth = l.topFabric;
  const cuffAt = (t: number, r: number): Prim => prim(B.foreL, lerp3(J[6], J[7], t - 0.03), lerp3(J[6], J[7], t + 0.03), r, r, 0.012);
  const puff = (r: number): Prim[] => mir([ell(B.foreL, lerp3(J[6], J[7], 0.74), [r, r, r], 0.03)]); // rukáv nad manžetou
  if (T === 'tank' || T === 'vest' || T === 'apron') add(armPrims(l, 0, J), 0.0092, 0.022, 'skin', 'arm', { a: l.skin, k: l.tattoo ?? 0 });
  const front = (w0: number, w1: number): Prim[] => [ // rozepnutý předek
    prim(B.spine, [0, 0.8, 0.2], [0, 1.56, 0.16], w0, w1, 0.012, [1, 1, 3.4], -1)];
  const under = (o: number, k = 0, b?: string) => add(shirtPrims(l, o, J, 0.93, 0.95), 0.0115, 0.022, 'cotton', 'under', { a: l.under, b, k }, { keep: (x, y, z) => y > 0.955 && ((z > 0.03 && x < 0.1) || (y > 1.49 && x < 0.1)), skin: (x, y, z) => { const b2 = belly(x, y, z); return b2 > 0.01 ? [[B.belly, b2]] : null; } });
  const main = (p: Prim[], cell: number, soft: number, paint: Omit<Paint, 'a'>, amp: number) => add(p, cell, soft, cloth, T as Pat, { a: l.topColor, b: l.trim, ...paint }, { disp: sag(amp), skin: torsoSkin });
  const emblem = l.emblem ? decal(l.emblem) : null;

  if (T === 'bomber' || T === 'track' || T === 'biker') {
    const open = T !== 'track';
    main([...shirtPrims(l, 0.021, J, 0.95, 0.97, T === 'biker' ? 0 : 0.012), ...sleevePrims(l, T === 'biker' ? 0.011 : 0.016, J), ...mir([cuffAt(0.93, 0.035)]), ...(T === 'biker' ? [] : puff(0.043)),
      prim(B.hips, [-0.06, 0.952, 0], [0.06, 0.952, 0], 0.119 + 0.02 * l.bulk, 0.119 + 0.02 * l.bulk, 0.02, [1, 0.3, 1.02]),
      prim(B.neck, [0, 1.492, -0.026], [0, 1.528, -0.03], 0.079, 0.082, 0.014, [1, 0.32, 1]),
      prim(B.neck, [0, 1.52, -0.02], [0, 1.6, -0.016], 0.064, 0.066, 0.008, [1, 0.5, 1], -1),
      prim(B.spine, [-0.4, 0.835, 0], [0.4, 0.835, 0], 0.09, 0.09, 0.01, [1, 1, 5], -1),
      ...(open ? front(0.05, 0.062) : [])], 0.0098, 0.022, { d: T === 'bomber' ? '#16283b' : l.trim === '#eef0ea' ? '#164d38' : l.topColor, open: open ? [0.05, 0.062] : undefined, tex: emblem }, 0.006);
    if (open) under(0.006);
  } else if (T === 'hoodie') {
    main([...shirtPrims(l, 0.027, J, 0.93, 0.96, 0.008), ...sleevePrims(l, 0.021, J), ...mir([cuffAt(0.92, 0.036)]), ...puff(0.047),
      prim(B.hips, [-0.06, 0.93, 0], [0.06, 0.93, 0], 0.121 + 0.022 * l.bulk, 0.121 + 0.022 * l.bulk, 0.02, [1, 0.3, 1.02]),
      prim(B.spine, [-0.4, 0.812, 0], [0.4, 0.812, 0], 0.09, 0.09, 0.01, [1, 1, 5], -1),
      prim(B.neck, [-0.06, 1.505, -0.075], [0.06, 1.505, -0.075], 0.052, 0.052, 0.03, [1, 1, 1]), // složená kapuce
      ...mir([prim(B.neck, [0.075, 1.5, -0.06], [0.03, 1.46, 0.062], 0.034, 0.02, 0.025)]),
      prim(B.neck, [0, 1.51, -0.012], [0, 1.6, -0.012], 0.058, 0.07, 0.012, [1, 0.6, 1], -1),
      prim(B.spine, [-0.075, 1.03, 0.115 + l.belly * 0.07], [0.075, 1.03, 0.115 + l.belly * 0.07], 0.045, 0.045, 0.01, [1, 1, 0.42]), // kapsa
    ], 0.0098, 0.022, { e: '#d9d5cc', tex: emblem }, 0.008);
  } else if (T === 'coat') {
    main([...shirtPrims(l, 0.028, J, 0.95, 0.94), ...sleevePrims(l, 0.018, J, 0.98), ...mir([cuffAt(0.9, 0.043)]), prim(B.spine, [-0.045 * l.bulk, 1.17, 0], [0.045 * l.bulk, 0.98, 0], 0.115, 0.125, 0.06), prim(B.spine, [0.045 * l.bulk, 1.17, 0], [-0.045 * l.bulk, 0.98, 0], 0.115, 0.125, 0.06),
      ...mir([prim(B.hips, [0.085, 0.94, -0.012], [0.118, 0.5, -0.02], 0.132, 0.158, 0.05)]),
      ...mir([prim(B.chest, [0.034, 1.12, 0.128], [0.072, 1.44, 0.082], 0.02, 0.04, 0.012, [1, 1, 0.36])]), // klopy
      prim(B.neck, [0, 1.5, -0.034], [0, 1.545, -0.044], 0.084, 0.09, 0.014, [1, 0.3, 1]),
      prim(B.neck, [0, 1.52, -0.012], [0, 1.6, -0.006], 0.068, 0.076, 0.008, [1, 0.5, 1], -1),
      prim(B.hips, [-0.4, 0.4, 0], [0.4, 0.4, 0], 0.09, 0.09, 0.01, [1, 1, 5], -1),
      prim(B.hips, [0, 0.3, 0.16], [0, 0.92, 0.17], 0.1, 0.03, 0.02, [1, 1, 1.6], -1),
      ...front(0.036, 0.05)], 0.0108, 0.03, { open: [0.036, 0.05], k: l.trim === '#c79a3c' ? 1 : 0 }, 0.006);
    under(0.006, l.under === '#141216' ? 0 : 1, l.trim);
  } else if (T === 'tank') {
    main([...shirtPrims(l, 0.014, J, 0.95, 0.96), prim(B.spine, [-0.4, 0.84, 0], [0.4, 0.84, 0], 0.09, 0.09, 0.008, [1, 1, 5], -1),
      ...mir([prim(B.chest, [0.2 + 0.05 * (l.bulk - 1), 1.5, 0], [0.24 + 0.05 * (l.bulk - 1), 1.31, 0], 0.075, 0.07, 0.012, [1, 1, 3], -1)]),
      prim(B.neck, [0, 1.53, 0.02], [0, 1.47, 0.12], 0.075, 0.07, 0.012, [1, 1, 1], -1)], 0.0098, 0.022, { tex: emblem }, 0.003);
    add(torsoPrims(l, -0.003, J), 0.0115, 0.022, 'skin', 'arm', { a: l.skin }, { keep: (x, y) => y > 1.3 + Math.max(0, 0.12 - x) * 0.5 });
  } else if (T === 'vest') {
    main([...shirtPrims(l, 0.024, J, 0.95, 0.96), prim(B.spine, [-0.4, 0.862, 0], [0.4, 0.862, 0], 0.09, 0.09, 0.008, [1, 1, 5], -1),
      ...mir([prim(B.chest, [0.215 + 0.05 * (l.bulk - 1), 1.52, 0], [0.24 + 0.05 * (l.bulk - 1), 1.33, 0], 0.066, 0.06, 0.012, [1, 1, 3], -1)]),
      prim(B.neck, [0, 1.54, 0.0], [0, 1.5, 0.06], 0.075, 0.08, 0.012, [1, 1, 1], -1), ...front(0.045, 0.07)], 0.0098, 0.022, { open: [0.045, 0.07], k: l.topFabric === 'nylon' ? 1 : 0 }, 0.004);
    add([...shirtPrims(l, 0.009, J, 0.93, 0.95), ...sleevePrims(l, 0.014, J, 0), ...mir([prim(B.armL, lerp3(J[5], J[6], 0.78), lerp3(J[5], J[6], 1.3), 0.085, 0.1, 0.016, [1, 1, 1], -1)])], 0.009, 0.022, 'cotton', 'under', { a: l.under }, { keep: (x, y, z) => y > (z > 0 ? 0.985 : 0.955) && ((z > 0.03 && x < 0.13) || y > 1.46 || x > 0.15), skin: (x, y, z) => { const b2 = belly(x, y, z); return b2 > 0.01 ? [[B.belly, b2]] : null; } });
  } else {
    // zástěra přes košili s vyhrnutými rukávy
    add([...shirtPrims(l, 0.012, J, 0.93, 0.96), prim(B.spine, [-0.4, 0.852, 0], [0.4, 0.852, 0], 0.09, 0.09, 0.008, [1, 1, 5], -1), ...sleevePrims(l, 0.016, J, 0), ...mir([ell(B.armL, lerp3(J[5], J[6], 1.04), [0.05 + 0.02 * l.bulk, 0.05 + 0.02 * l.bulk, 0.045 + 0.02 * l.bulk], 0.014), prim(B.armL, lerp3(J[5], J[6], 1.18), lerp3(J[5], J[6], 1.56), 0.09, 0.105, 0.008, [1, 1, 1], -1)])], 0.0105, 0.022, 'cotton', 'under', { a: l.under }, { disp: sag(0.006), skin: (x, y, z) => { const b2 = belly(x, y, z); return b2 > 0.01 ? [[B.belly, b2]] : null; } });
    main([...shirtPrims(l, 0.028, J, 0.93, 0.98), prim(B.hips, [-0.07, 0.86, 0.04], [0.07, 0.86, 0.04], 0.135, 0.135, 0.05, [1, 1.1, 1]), prim(B.hips, [-0.09, 0.66, 0.045], [0.09, 0.66, 0.045], 0.12, 0.12, 0.08, [1, 1.5, 1]),
      prim(B.hips, [-0.4, 0.48, 0], [0.4, 0.48, 0], 0.09, 0.09, 0.008, [1, 1, 5], -1),
      prim(B.spine, [0, 0.3, -0.13], [0, 1.7, -0.13], 0.16, 0.16, 0.012, [4, 1, 1], -1),
      ...mir([prim(B.chest, [0.26, 1.6, 0.05], [0.24, 1.22, 0.05], 0.13, 0.06, 0.012, [1, 1, 3], -1)]),
      prim(B.neck, [0, 1.56, 0.05], [0, 1.52, 0.05], 0.11, 0.1, 0.012, [1.4, 1, 3], -1)], 0.0105, 0.03, {}, 0.004);
  }

  // kalhoty
  const jog = l.pantsFabric !== 'denim' && !!l.stripe, k0 = 0.7 + 0.3 * l.bulk; // tepláky se u kotníku sbíhají do gumy
  add(trouserPrims(l, J, jog ? 0.047 * k0 : 0.056 * k0 + 0.004, l.pantsFabric === 'denim' ? 0.008 : 0.013, jog ? 0.017 : 0.007), 0.0104, 0.026, l.pantsFabric, 'pants', { a: l.pants, b: l.stripe, k: l.stripe ? 2 : l.pantsFabric === 'denim' ? 0 : 1 },
  { keep: T === 'tank' || T === 'vest' || T === 'apron' ? undefined : (x, y, z) => y < 0.942 || (x < 0.07 && z > 0 && T !== 'hoodie' && T !== 'track'), disp: (x, y, z) => -0.007 * (noise3(Math.abs(x) * 8 + 11, y * 13 + 11, z * 8 + 11) - 0.5) * (0.6 + Math.exp(-(((y - 0.16) / 0.08) ** 2))) });

  // boty
  const sh = shoePrims(J);
  add(sh.up, 0.0066, 0.02, 'leather', 'shoe', { a: l.shoes, b: l.shoeCap ?? l.shoes, d: l.shoeMark ?? l.sole, e: l.laces ?? '#e8e4da' }, { pair: true });
  add(sh.sole, 0.008, 0.02, 'rubber', 'sole', { a: l.sole, b: l.shoeMark ?? l.sole }, { pair: true });

  // stejné materiály spojit, ať se kreslí najednou
  const pieces: Piece[] = [];
  for (const p of raw) {
    const same = pieces.find((q) => q.kind === p.kind && q.pat === p.pat && JSON.stringify(q.paint) === JSON.stringify(p.paint));
    if (same) same.geo = mergeGeometries([same.geo, p.geo])!; else pieces.push({ ...p });
  }
  const kit = { pieces, joints: J, look: l, chains };
  kits.set(id, kit);
  return kit;
}

export interface Body {
  root: THREE.Group;
  bones: THREE.Bone[];
  skeleton: THREE.Skeleton;
  flash: { value: number };
  wet: { value: number };
  fade: { value: number };
  meshes: THREE.SkinnedMesh[];
  joints: V3[];
  scale: number;
  look: Look;
  U: BodyU;
  soft: Soft;
  lids: THREE.Object3D[];
  eyes: THREE.Object3D[];
  dispose(): void;
}

let eyeTex: THREE.CanvasTexture | null = null;
function eyeTexture(): THREE.CanvasTexture {
  if (eyeTex) return eyeTex;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#d9d2c9'; x.fillRect(0, 0, 256, 128);
  const cx = 64, cy = 64; // střed duhovky míří do +Z
  const gr = x.createRadialGradient(cx, cy, 4, cx, cy, 19);
  gr.addColorStop(0, '#5a4228'); gr.addColorStop(0.75, '#3c2a18'); gr.addColorStop(1, '#17100a');
  x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, 18, 0, 7); x.fill();
  x.fillStyle = '#050404'; x.beginPath(); x.arc(cx, cy, 8, 0, 7); x.fill();
  x.fillStyle = '#ffffff'; x.beginPath(); x.arc(cx + 5, cy - 6, 2.6, 0, 7); x.fill();
  eyeTex = new THREE.CanvasTexture(c);
  eyeTex.colorSpace = THREE.SRGBColorSpace;
  return eyeTex;
}

export function makeBody(kit: BodyKit): Body {
  const J = kit.joints, l = kit.look;
  const bones = J.map((p, i) => {
    const b = new THREE.Bone();
    const q = PARENT[i] < 0 ? [0, 0, 0] : J[PARENT[i]];
    b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    return b;
  });
  PARENT.forEach((p, i) => { if (p >= 0) bones[p].add(bones[i]); });
  const extra = (parent: THREE.Bone, at: V3, from: V3) => { const b = new THREE.Bone(); b.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]); parent.add(b); bones.push(b); return b; };
  extra(bones[B.head], [0, HC - 0.028, 0.004], J[B.head]); // čelist
  extra(bones[B.spine], [0, 1.06, 0.06], J[B.spine]); // břicho
  const chainBones = kit.chains.map((c) => { let p = bones[c.parent], from = J[c.parent]; return c.pts.slice(0, -1).map((q) => { p = extra(p, q, from); from = q; return p; }); });
  const root = new THREE.Group();
  root.add(bones[0]);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const U = bodyUniforms(); U.uJs.value.set(J[5][0], J[5][1]); U.uJe.value.set(J[6][0], J[6][1]);
  const depth = bodyDepth(U), depths = new Map<string, THREE.Material>();
  const ex = { fx: J[13][0], hair: l.hair, scalp: l.hairStyle === 'bald' ? 0.12 : l.hairStyle === 'mohawk' ? 0.45 : l.hairStyle === 'helmet' ? 0 : 0.92 };
  const mats: THREE.Material[] = [depth];
  const meshes = kit.pieces.map((p) => {
    const m = bodyMaterial(p.kind, p.pat, p.paint, U, ex);
    mats.push(m);
    const s = new THREE.SkinnedMesh(p.geo, m);
    s.castShadow = s.receiveShadow = true;
    const cl = clothOf(p.kind, p.pat); let dm: THREE.Material = depth;
    if (cl) { const id = cl.join(); dm = depths.get(id) ?? bodyDepth(U, cl); if (!depths.has(id)) { depths.set(id, dm); mats.push(dm); } }
    s.customDepthMaterial = dm;
    s.frustumCulled = false;
    s.bind(skeleton, new THREE.Matrix4());
    root.add(s);
    return s;
  });
  // oči
  const eyeM = new THREE.MeshStandardMaterial({ map: eyeTexture(), roughness: 0.12 });
  const eg = new THREE.SphereGeometry(0.0132, 18, 14);
  const lids: THREE.Object3D[] = [], eyes: THREE.Object3D[] = [], lidM = new THREE.MeshStandardMaterial({ color: new THREE.Color(l.skin).multiplyScalar(0.72), roughness: 0.55 });
  mats.push(lidM);
  for (const sx of [1, -1]) {
    const e = new THREE.Mesh(eg, eyeM);
    e.position.set(sx * 0.031, HC - 0.0005 - J[4][1], 0.0665 - J[4][2]);
    bones[B.head].add(e); eyes.push(e);
    const lid = new THREE.Mesh(LID, lidM); lid.position.copy(e.position); lid.rotation.x = -0.3; bones[B.head].add(lid); lids.push(lid);
  }
  if (l.glasses || l.hairStyle === 'helmet') {
    const gm = new THREE.MeshPhysicalMaterial({ color: '#0a0a0e', roughness: 0.06, metalness: 0.4, clearcoat: 1, transparent: l.hairStyle === 'helmet', opacity: l.hairStyle === 'helmet' ? 0.72 : 1 });
    if (l.glasses) {
      for (const sx of [1, -1]) {
        const g = new THREE.Mesh(new THREE.SphereGeometry(0.0225, 20, 14).scale(1, 0.78, 0.3), gm);
        g.position.set(sx * 0.032, HC + 0.001 - J[4][1], 0.0905 - J[4][2]); g.rotation.y = sx * 0.28;
        const t = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.004, 0.086), gm);
        t.position.set(sx * 0.0675, HC + 0.006 - J[4][1], 0.036 - J[4][2]); t.rotation.y = sx * -0.25;
        bones[B.head].add(g, t);
      }
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.004, 0.004), gm);
      br.position.set(0, HC + 0.006 - J[4][1], 0.0965 - J[4][2]);
      bones[B.head].add(br);
    } else {
      const v = new THREE.Mesh(new THREE.SphereGeometry(0.122, 28, 16, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.34, Math.PI * 0.27), gm);
      v.position.set(0, HC + 0.004 - J[4][1], 0.004 - J[4][2]);
      bones[B.head].add(v);
    }
  }
  root.scale.setScalar(l.height);
  const soft = new Soft(root, bones, kit.chains, chainBones, J, l.height); U.uLag.value = soft.lag;
  return {
    root, bones, skeleton, flash: U.uFlash, wet: U.uWet, fade: U.uFade, meshes, joints: J, scale: l.height, look: l, U, soft, lids, eyes,
    dispose() { mats.forEach((m) => m.dispose()); skeleton.dispose(); eyeM.dispose(); },
  };
}
const LID = new THREE.SphereGeometry(0.0141, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
