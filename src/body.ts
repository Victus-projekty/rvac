// Stavba postavy: kostra, tělo, oblečení, hlava. Vrací SkinnedMesh připravený k animaci.
import * as THREE from 'three';
import { ell, noise3, polygonize, prim, type Displace, type Hull, type Prim, type V3 } from './sdf.ts';
import type { Fabric, Look } from './looks.ts';

// L = levá strana postavy = +X, postava se dívá do +Z
export const B = {
  hips: 0, spine: 1, chest: 2, neck: 3, head: 4,
  armL: 5, foreL: 6, handL: 7, armR: 8, foreR: 9, handR: 10,
  thighL: 11, shinL: 12, footL: 13, thighR: 14, shinR: 15, footR: 16,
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
    ell(B.armL, lerp3(s, e, 0.08), [0.062 * b + o + m * 0.015, 0.064 * b + o + m * 0.015, 0.06 * b + o], 0.045),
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

const HC = 1.688; // střed hlavy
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

function hairPrims(l: Look): { p: Prim[]; disp?: Displace; cloth?: boolean } | null {
  const H = B.head, y = HC;
  const cut: Prim[] = [ // vykrojení obličeje a uší
    ell(H, [0, y - 0.05, 0.11], [0.082, 0.105, 0.085], 0.012, -1),
    ell(H, [0.088, y - 0.014, -0.004], [0.028, 0.036, 0.026], 0.006, -1),
    ell(H, [-0.088, y - 0.014, -0.004], [0.028, 0.036, 0.026], 0.006, -1),
    ell(H, [0, y - 0.13, -0.03], [0.14, 0.075, 0.14], 0.01, -1),
  ];
  const shell = (t: number, top = t): Prim[] => [ell(H, [0, y + 0.024 + (top - t) * 0.5, -0.014], [0.077 + t, 0.088 + top, 0.095 + t], 0.01)];
  const strands = (amp: number, f: number): Displace => (px, py, pz) => {
    const a = Math.atan2(px, pz + 0.02);
    return -amp * (noise3(a * f + 40, py * 22, pz * 30 + 9) - 0.5) - amp * 0.7 * (noise3(px * 190 + 50, py * 40, pz * 60 + 50) - 0.5);
  };
  switch (l.hairStyle) {
    case 'crop': return { p: [...shell(0.006, 0.01), ...cut], disp: strands(0.004, 9) };
    case 'messy': return {
      p: [...shell(0.007, 0.02),
        ...[[-0.045, 0.1, 0.055, -0.03], [-0.015, 0.112, 0.068, -0.008], [0.018, 0.112, 0.066, 0.016], [0.048, 0.1, 0.05, 0.034], [0.03, 0.12, 0.01, 0.03], [-0.03, 0.12, 0.012, -0.03], [0, 0.118, -0.04, 0]]
          .map(([x, dy, z, tx]) => prim(H, [x * 0.8, y + dy - 0.02, z - 0.03], [x + tx * 0.5, y + dy + 0.008, z + 0.024], 0.021, 0.008, 0.016)),
        ...cut], disp: strands(0.009, 7),
    };
    case 'slick': return { p: [...shell(0.007, 0.012), prim(H, [0, y + 0.08, 0.05], [0, y + 0.02, -0.115], 0.03, 0.022, 0.03, [2, 1, 1]), prim(B.neck, [0, y - 0.01, -0.1], [0, y - 0.1, -0.09], 0.032, 0.018, 0.02, [1.5, 1, 0.8]), ...cut.slice(0, 3)], disp: strands(0.006, 22) };
    case 'pony': return { p: [...shell(0.007, 0.011), prim(H, [0, y + 0.03, -0.1], [0, y + 0.02, -0.14], 0.02, 0.026, 0.01), prim(B.neck, [0, y + 0.02, -0.14], [0, y - 0.15, -0.125], 0.027, 0.01, 0.02), ...cut], disp: strands(0.006, 16) };
    case 'mohawk': return { p: Array.from({ length: 7 }, (_, i) => { const a = -0.5 + i * 0.42; const sy = Math.cos(a), sz = -Math.sin(a); return prim(H, [0, y + 0.02 + sy * 0.082, -0.012 - sz * -0.09], [0, y + 0.02 + sy * 0.155, -0.02 + sz * 0.16], 0.026, 0.014, 0.02, [0.62, 1, 1]); }), disp: strands(0.012, 20) };
    case 'beanie': return { p: [...shell(0.014, 0.022), prim(H, [0, y + 0.032, -0.012], [0, y + 0.045, -0.012], 0.093, 0.093, 0.004, [0.96, 0.3, 1.1]), ell(H, [0, y - 0.074, 0], [0.2, 0.11, 0.2], 0.004, -1)], cloth: true };
    case 'cap': return { p: [...shell(0.012, 0.018), ell(H, [0, y - 0.075, 0], [0.2, 0.11, 0.2], 0.004, -1), prim(H, [0, y + 0.043, 0.075], [0, y + 0.03, 0.135], 0.062, 0.052, 0.008, [1, 0.09, 1])], cloth: true };
    case 'captain': return { p: [prim(H, [0, y + 0.045, -0.01], [0, y + 0.072, -0.01], 0.09, 0.092, 0.006, [1, 0.35, 1.1]), ell(H, [0, y + 0.115, 0.004], [0.122, 0.028, 0.132], 0.02), prim(H, [0, y + 0.04, 0.08], [0, y + 0.018, 0.125], 0.056, 0.046, 0.006, [1, 0.09, 1])], cloth: true };
    case 'helmet': return { p: [ell(H, [0, y + 0.022, -0.012], [0.112, 0.122, 0.13], 0.01), prim(H, [-0.05, y - 0.07, 0.03], [0.05, y - 0.07, 0.03], 0.062, 0.062, 0.03, [1, 0.8, 1]), ell(H, [0, y - 0.002, 0.13], [0.092, 0.044, 0.09], 0.01, -1), ell(H, [0, y - 0.2, 0], [0.2, 0.09, 0.2], 0.01, -1), ell(H, [0, y - 0.01, 0.01], [0.088, 0.1, 0.1], 0.005, -1)], cloth: true };
    default: return null;
  }
}

function beardPrims(l: Look): Prim[] {
  const H = B.head, y = HC;
  const p: Prim[] = [];
  const mouth = prim(H, [-0.014, y - 0.066, 0.09], [0.014, y - 0.066, 0.09], 0.0085, 0.0085, 0.006, [1.1, 0.9, 2], -1);
  if (l.beard === 'full') {
    p.push(...mir([prim(H, [0.066, y - 0.022, 0.006], [0.046, y - 0.072, 0.03], 0.013, 0.024, 0.02), prim(H, [0.046, y - 0.07, 0.03], [0, y - 0.115, 0.07], 0.024, 0.032, 0.025), prim(H, [0.006, y - 0.049, 0.087], [0.034, y - 0.066, 0.066], 0.009, 0.01, 0.01)]), mouth);
  } else if (l.beard === 'moustache') {
    p.push(...mir([prim(H, [0.004, y - 0.047, 0.0895], [0.034, y - 0.062, 0.076], 0.0095, 0.009, 0.006), prim(H, [0.034, y - 0.062, 0.076], [0.05, y - 0.05, 0.064], 0.008, 0.003, 0.006)]));
  } else if (l.beard === 'goatee') {
    p.push(prim(H, [0, y - 0.088, 0.078], [0, y - 0.12, 0.08], 0.017, 0.008, 0.01), ...mir([prim(H, [0.003, y - 0.0485, 0.0875], [0.026, y - 0.056, 0.0775], 0.0058, 0.005, 0.005), prim(H, [0.026, y - 0.056, 0.0775], [0.02, y - 0.09, 0.074], 0.005, 0.007, 0.005)]), mouth);
  }
  // obočí je vždy
  p.push(...mir([prim(H, [0.012, y + 0.0205, 0.0885], [0.034, y + 0.0265, 0.0835], 0.0056, 0.0052, 0.004), prim(H, [0.034, y + 0.0265, 0.0835], [0.051, y + 0.021, 0.0665], 0.0052, 0.0034, 0.004)]));
  return p;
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
      prim(F, [x, 0.13, a[2] - 0.004], [x, 0.075, a[2] - 0.004], 0.044, 0.045, 0.02),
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

// ── materiály ─────────────────────────────────────────────────────
/** Přisvícení postav, aby vystoupily z pozadí (nastavuje renderer podle čtvrti). */
export const CHAR_LIGHT = { fill: { value: new THREE.Color(0.5, 0.5, 0.5) }, rim: { value: new THREE.Color(1, 1, 1) } };
const NOISE_GLSL = /* glsl */ `
float nh(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
 return mix(mix(mix(nh(i),nh(i+vec3(1,0,0)),f.x),mix(nh(i+vec3(0,1,0)),nh(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(nh(i+vec3(0,0,1)),nh(i+vec3(1,0,1)),f.x),mix(nh(i+vec3(0,1,1)),nh(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm3(vec3 p){ return n3(p)*.5+n3(p*2.03)*.27+n3(p*4.1)*.15+n3(p*8.3)*.08; }
`;
export type MatKind = Fabric | 'skin' | 'hair' | 'rubber';
export const flashUniforms = new WeakMap<THREE.Object3D, { value: number }>();

export function clothMaterial(kind: MatKind, o: { flash: { value: number }; wet: { value: number }; fade: { value: number }; stripe?: string }): THREE.MeshPhysicalMaterial {
  const rough = { cotton: 0.92, denim: 0.88, leather: 0.42, nylon: 0.5, wool: 0.97, skin: 0.55, hair: 0.5, rubber: 0.6 }[kind];
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: rough, metalness: 0 });
  if (kind === 'cotton' || kind === 'wool' || kind === 'denim') { m.sheen = 0.5; m.sheenRoughness = 0.6; m.sheenColor = new THREE.Color('#8a8f9c'); }
  const bump: Record<MatKind, string> = {
    cotton: 'n3(p*vec3(20.,9.,20.))*.9 + n3(p*vec3(46.,20.,46.))*.28 + n3(p*520.)*.03',
    wool: 'n3(p*vec3(15.,7.,15.))*.9 + n3(p*vec3(40.,17.,40.))*.2 + n3(p*380.)*.07',
    denim: 'n3(p*vec3(22.,11.,22.))*.9 + abs(n3(p*vec3(50.,26.,50.))-.5)*.5 + n3(p*600.)*.03',
    leather: 'n3(p*vec3(22.,13.,22.))*.8 + abs(n3(p*vec3(60.,34.,60.))-.5)*.4 + n3(p*260.)*.05',
    nylon: 'n3(p*vec3(16.,30.,16.))*.8 + abs(n3(p*vec3(34.,60.,34.))-.5)*.5',
    skin: 'n3(p*260.)*.12 + n3(p*90.)*.1',
    hair: 'n3(vec3(atan(p.x,p.z+.02)*34.,p.y*30.,p.z*50.))*.9 + n3(p*vec3(420.,60.,420.))*.4',
    rubber: 'n3(p*120.)*.2',
  };
  const strength = { cotton: 0.02, wool: 0.016, denim: 0.02, leather: 0.02, nylon: 0.018, skin: 0.004, hair: 0.013, rubber: 0.006 }[kind];
  m.onBeforeCompile = (s) => {
    s.uniforms.uFlash = o.flash;
    s.uniforms.uWet = o.wet;
    s.uniforms.uFade = o.fade; s.uniforms.uFill = CHAR_LIGHT.fill; s.uniforms.uRim = CHAR_LIGHT.rim;
    s.uniforms.uStripe = { value: new THREE.Color(o.stripe ?? '#ffffff') };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest; attribute float ao; varying float vAo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vAo = ao;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest; varying float vAo; uniform float uFlash; uniform float uWet; uniform float uFade; uniform vec3 uStripe; uniform vec3 uFill; uniform vec3 uRim;\n${NOISE_GLSL}
        float hgt(vec3 p){ return ${bump[kind]}; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float g = fbm3(vRest*14.); diffuseColor.rgb *= mix(.78,1.16,g);
          ${kind === 'denim' ? 'diffuseColor.rgb *= mix(.9,1.18,n3(vRest*vec3(700.,240.,700.)));' : ''}
          ${kind === 'hair' ? 'diffuseColor.rgb *= mix(.5,1.5,n3(vec3(atan(vRest.x,vRest.z+.02)*46.,vRest.y*26.,vRest.z*46.)));' : ''}
          ${o.stripe ? 'float ax=abs(vRest.x); float lim = vRest.y>.93 ? 9. : .115+.052*smoothstep(.1,.95,vRest.y); if(ax>lim && abs(vRest.z+.004)<.016) diffuseColor.rgb = uStripe;' : ''}
          diffuseColor.rgb *= mix(.42,1.,vAo) * mix(1.,.72,uWet); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor*mix(1.,.55,uWet) + (fbm3(vRest*12.)-.5)*.2, .08, 1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 dpx=dFdx(vViewPosition), dpy=dFdy(vViewPosition); float h0=hgt(vRest);
          float hx=hgt(vRest+dFdx(vRest))-h0, hy=hgt(vRest+dFdy(vRest))-h0;
          vec3 r1=cross(dpy,normal), r2=cross(normal,dpx); float det=dot(dpx,r1);
          vec3 gr=sign(det)*(hx*r1+hy*r2)*${strength.toFixed(4)};
          normal = normalize(abs(det)*normal + gr); }`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vAo; reflectedLight.indirectSpecular *= vAo*vAo;')
      .replace('#include <opaque_fragment>', `
        ${kind === 'skin' ? 'outgoingLight += diffuseColor.rgb*vec3(.5,.13,.06)*pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.)*.35*vAo;' : ''}
        { vec3 V=normalize(vViewPosition); float nv=saturate(dot(normal,V)); outgoingLight += diffuseColor.rgb*uFill*(.25+.75*saturate(dot(normal,normalize(vec3(-.35,.5,.8)))))*vAo;
          outgoingLight += uRim*pow(1.-nv,3.)*(.35+.65*saturate(normal.y+.35))*vAo*(diffuseColor.rgb*.7+.12); }
        if (uFade > 0.) { float dn = fbm3(vRest*11.); if (dn < uFade) discard; outgoingLight += vec3(3.4,1.5,.5)*smoothstep(.05,0.,dn-uFade); }
        outgoingLight = mix(outgoingLight, vec3(.95,.8,.66), uFlash*.27);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => kind + (o.stripe ? 's' : '');
  return m;
}

// ── sestavení ────────────────────────────────────────────────────
interface Piece { geo: THREE.BufferGeometry; kind: MatKind; stripe?: string }
type ColorFn = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => THREE.Color;

function toGeo(h: Hull, color: ColorFn): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const n = h.pos.length / 3;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = color(h.pos[i * 3], h.pos[i * 3 + 1], h.pos[i * 3 + 2], h.nor[i * 3], h.nor[i * 3 + 1], h.nor[i * 3 + 2]);
    c[i * 3] = k.r; c[i * 3 + 1] = k.g; c[i * 3 + 2] = k.b;
  }
  g.setAttribute('position', new THREE.BufferAttribute(h.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(h.nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setAttribute('ao', new THREE.BufferAttribute(h.ao, 1));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(h.skinI, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(h.skinW, 4));
  g.setIndex(new THREE.BufferAttribute(h.idx, 1));
  return g;
}

function mirrorHull(h: Hull): Hull {
  const pos = h.pos.slice(), nor = h.nor.slice(), idx = h.idx.slice(), skinI = h.skinI.slice();
  for (let i = 0; i < pos.length; i += 3) { pos[i] *= -1; nor[i] *= -1; }
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; }
  for (let i = 0; i < skinI.length; i++) { const b = skinI[i]; if ((b >= 5 && b <= 7) || (b >= 11 && b <= 13)) skinI[i] = b + 3; }
  return { ...h, pos, nor, idx, skinI };
}

export interface BodyKit { pieces: Piece[]; joints: V3[]; look: Look }
const kits = new Map<string, BodyKit>();

export function buildKit(key: string, l: Look, detail = 1): BodyKit {
  const id = key + detail;
  const old = kits.get(id);
  if (old) return old;
  const J = joints(l);
  const C = (s: string) => new THREE.Color(s);
  const pieces: Piece[] = [];
  const aoF = [...torsoPrims(l, 0.012, J), ...armPrims(l, 0.012, J), ...legPrims(l, 0.012, J, 0.01), ell(B.head, [0, HC, 0], [0.08, 0.11, 0.1], 0.03)];
  const add = (p: Prim[], cell: number, soft: number, kind: MatKind, col: ColorFn, disp?: Displace, stripe?: string, keep?: (x: number, y: number, z: number) => boolean) => {
    const h = polygonize(p, cell / (cell < 0.007 ? Math.max(detail, 0.8) : detail), soft, aoF, disp);
    if (keep) { // zakryté části spodní vrstvy zahodit, ať při ohybu neprosvítají
      const out: number[] = [];
      for (let i = 0; i < h.idx.length; i += 3) if ([0, 1, 2].some((j) => { const v = h.idx[i + j] * 3; return keep(Math.abs(h.pos[v]), h.pos[v + 1], h.pos[v + 2]); })) out.push(h.idx[i], h.idx[i + 1], h.idx[i + 2]);
      h.idx = new Uint32Array(out);
    }
    pieces.push({ geo: toGeo(h, col), kind, stripe });
    return h;
  };
  const addPair = (p: Prim[], cell: number, soft: number, kind: MatKind, col: ColorFn, disp?: Displace) => {
    const h = polygonize(p, cell / detail, soft, aoF, disp);
    pieces.push({ geo: toGeo(h, col), kind }, { geo: toGeo(mirrorHull(h), (x, y, z, a, b, c) => col(-x, y, z, -a, b, c)), kind });
  };

  const tmp = new THREE.Color();
  // hlava a krk
  const skin = C(l.skin), red = C('#a8432f'), blue = C('#4d4a4c'), lip = C('#93463a'), hairC = C(l.hair);
  const g2 = (x: number, y: number, z: number, cx: number, cy: number, cz: number, r: number) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (r * r));
  add(headPrims(l), 0.0046, 0.03, 'skin', (x, y, z) => {
    const ax = Math.abs(x);
    tmp.copy(skin);
    tmp.lerp(red, 0.22 * g2(ax, y, z, 0.042, HC - 0.028, 0.065, 0.028) + 0.24 * g2(ax, y, z, 0, HC - 0.028, 0.105, 0.018) + 0.25 * g2(ax, y, z, 0.083, HC, -0.01, 0.024));
    tmp.lerp(blue, 0.22 * g2(ax, y, z, 0.03, HC - 0.01, 0.075, 0.014));
    const lipK = ax < 0.027 && z > 0.07 ? Math.exp(-(((y - HC + 0.065) / 0.0098) ** 2)) * (1 - (ax / 0.028) ** 2) : 0;
    tmp.lerp(lip, Math.max(0, lipK) * 0.62);
    if (l.beard && y < HC - 0.036 && y > HC - 0.13 && z > -0.02) tmp.lerp(hairC, 0.42 * Math.min(1, (HC - 0.036 - y) / 0.02) * (1 - lipK) * Math.min(1, (z + 0.02) / 0.03));
    if ((l.hairStyle === 'mohawk' || l.hairStyle === 'cap' || l.hairStyle === 'crop' || l.hairStyle === 'bald') && y > HC + 0.012 && z < 0.045) tmp.lerp(hairC, (l.hairStyle === 'bald' ? 0.12 : 0.5) * Math.min(1, (y - HC - 0.012) / 0.03) * Math.min(1, (0.045 - z) / 0.03));
    return tmp;
  });
  const hp = hairPrims(l);
  if (hp) {
    if (hp.cloth) {
      const base = C(l.hairStyle === 'cap' ? l.trim : l.hairStyle === 'captain' ? '#f0eee6' : l.trim);
      const band = C('#15171c');
      add(hp.p, 0.0068, 0.03, l.hairStyle === 'helmet' ? 'rubber' : 'cotton', (x, y, z) => {
        tmp.copy(base);
        if (l.hairStyle === 'captain' && y < HC + 0.088) tmp.copy(z > 0.085 && y < HC + 0.05 ? band : C('#16223c'));
        if (l.hairStyle === 'helmet' && Math.abs(x) < 0.016 && y > HC + 0.05) tmp.copy(band);
        return tmp;
      });
      if (l.hairStyle === 'cap' || l.hairStyle === 'captain') add([ell(B.head, [0, HC + 0.005, -0.03], [0.08, 0.07, 0.083], 0.01), ell(B.head, [0, HC - 0.05, 0.11], [0.09, 0.12, 0.105], 0.012, -1), ell(B.head, [0, HC - 0.13, -0.03], [0.14, 0.08, 0.14], 0.01, -1), ell(B.head, [0.088, HC - 0.014, -0.004], [0.028, 0.036, 0.026], 0.006, -1), ell(B.head, [-0.088, HC - 0.014, -0.004], [0.028, 0.036, 0.026], 0.006, -1)], 0.0068, 0.03, 'hair', () => hairC);
    } else add(hp.p, 0.0056, 0.03, 'hair', () => hairC, hp.disp);
  }
  add(beardPrims(l), l.beard === 'full' ? 0.0046 : 0.0034, 0.03, 'hair', () => hairC, (x, y, z) => -0.004 * (noise3(x * 240 + 90, y * 110 + 90, z * 160 + 90) - 0.5));

  // ruce
  const wrap = l.wraps ? C(l.wraps) : null;
  addPair(handPrims(J, l.bulk), 0.0052, 0.012, 'skin', (x, y) => {
    tmp.copy(skin);
    const t = ((x - J[7][0]) * AD[0] + (y - J[7][1]) * AD[1]);
    if (t > 0.062) tmp.lerp(red, 0.2);
    if (wrap && t < 0.074 && t > -0.05) tmp.copy(wrap).multiplyScalar(0.82 + 0.18 * Math.sign(Math.sin(t * 420 + x * 60)));
    return tmp;
  });

  // trup a rukávy
  const topC = C(l.topColor), trim = C(l.trim), under = C(l.under), dark = topC.clone().multiplyScalar(0.6);
  const fold = (amp: number): Displace => (x, y, z) => {
    const ax = Math.abs(x);
    const waist = Math.exp(-(((y - 1.02) / 0.09) ** 2)) * (ax < 0.24 ? 1 : 0);
    const elbow = Math.exp(-(((ax - J[6][0]) ** 2 + (y - J[6][1]) ** 2) / 0.011));
    const n = noise3(x * 9 + 30, y * 34 + ax * 26 + 30, z * 9 + 30) - 0.5;
    return -amp * n * (0.35 + waist * 1.5 + elbow * 1.6);
  };
  const sleeve = armPrims(l, 0, J);
  const cuffAt = (t: number, r: number): Prim => prim(B.foreL, lerp3(J[6], J[7], t - 0.03), lerp3(J[6], J[7], t + 0.03), r, r, 0.012);
  const isBare = l.top === 'tank' || l.top === 'vest' || l.top === 'apron';
  if (isBare) add(sleeve, 0.0105, 0.022, 'skin', () => skin);
  const front = (w0: number, w1: number): Prim[] => [ // rozepnutý předek
    prim(B.spine, [0, 0.8, 0.2], [0, 1.56, 0.16], w0, w1, 0.012, [1, 1, 3.4], -1)];
  const cloth = l.topFabric;
  const armTrim = (x: number, y: number) => ((Math.abs(x) - J[6][0]) * AD[0] + (y - J[6][1]) * AD[1]) / FORE;

  if (l.top === 'bomber' || l.top === 'track' || l.top === 'biker') {
    const open = l.top !== 'track';
    const p = [...torsoPrims(l, 0.02, J), ...armPrims(l, 0.013, J, 0.98), ...mir([cuffAt(0.93, 0.035)]),
      prim(B.hips, [-0.06, 0.952, 0], [0.06, 0.952, 0], 0.113 + 0.02 * l.bulk, 0.113 + 0.02 * l.bulk, 0.02, [1, 0.3, 1.02]),
      prim(B.neck, [0, 1.492, -0.026], [0, 1.528, -0.03], 0.079, 0.082, 0.014, [1, 0.32, 1]),
      prim(B.neck, [0, 1.52, -0.02], [0, 1.6, -0.016], 0.064, 0.066, 0.008, [1, 0.5, 1], -1),
      prim(B.spine, [-0.4, 0.835, 0], [0.4, 0.835, 0], 0.09, 0.09, 0.01, [1, 1, 5], -1),
      ...(open ? front(0.05, 0.062) : [])];
    add(p, 0.0105, 0.022, cloth, (x, y, z) => {
      tmp.copy(topC);
      if (l.top === 'track') {
        if (Math.abs(x) < 0.006 && z > 0) tmp.copy(trim);
        if (y > 1.36 && y < 1.4 && Math.abs(x) < 0.2) tmp.copy(trim);
      }
      if (y < 0.985 && Math.abs(x) < 0.26) tmp.copy(dark);
      if (y > 1.497 && Math.abs(x) < 0.12) tmp.copy(l.top === 'track' ? trim : dark);
      const t = armTrim(x, y);
      if (Math.abs(x) > J[6][0]) { if (t > 0.84) tmp.copy(dark); else if (l.top === 'biker' && t > 0.3 && t < 0.42) tmp.copy(trim); }
      if (l.top === 'bomber' && Math.abs(x) > J[5][0] + 0.09 && Math.abs(x) < J[5][0] + 0.125) tmp.copy(trim);
      if (l.top === 'biker' && y > 1.29 && y < 1.33 && Math.abs(x) < 0.19) tmp.copy(trim);
      return tmp;
    }, fold(0.019));
    if (open) add(torsoPrims(l, 0.006, J), 0.0125, 0.022, 'cotton', () => under, fold(0.008), undefined, (x, y, z) => (z > 0.04 && x < 0.125) || y > 1.49);
  } else if (l.top === 'hoodie') {
    add([...torsoPrims(l, 0.024, J), ...armPrims(l, 0.017, J, 0.98), ...mir([cuffAt(0.92, 0.036)]),
      prim(B.hips, [-0.06, 0.93, 0], [0.06, 0.93, 0], 0.115 + 0.022 * l.bulk, 0.115 + 0.022 * l.bulk, 0.02, [1, 0.3, 1.02]),
      prim(B.spine, [-0.4, 0.812, 0], [0.4, 0.812, 0], 0.09, 0.09, 0.01, [1, 1, 5], -1),
      prim(B.neck, [-0.06, 1.505, -0.075], [0.06, 1.505, -0.075], 0.052, 0.052, 0.03, [1, 1, 1]), // složená kapuce
      ...mir([prim(B.neck, [0.075, 1.5, -0.06], [0.03, 1.46, 0.062], 0.034, 0.02, 0.025)]),
      prim(B.neck, [0, 1.51, -0.012], [0, 1.6, -0.012], 0.058, 0.07, 0.012, [1, 0.6, 1], -1),
      prim(B.spine, [-0.075, 1.03, 0.115 + l.belly * 0.07], [0.075, 1.03, 0.115 + l.belly * 0.07], 0.045, 0.045, 0.01, [1, 1, 0.42]), // kapsa
    ], 0.0105, 0.022, cloth, (x, y, z) => {
      tmp.copy(topC);
      if ((y < 0.955 && Math.abs(x) < 0.26) || (Math.abs(x) > J[6][0] && armTrim(x, y) > 0.83)) tmp.copy(dark);
      if (z > 0.06 && Math.abs(Math.abs(x) - 0.026) < 0.0045 && y > 1.32 && y < 1.45) tmp.copy(C('#d9d5cc'));
      return tmp;
    }, fold(0.022));
  } else if (l.top === 'coat') {
    const skirt = mir([
      prim(B.thighL, [0.085, 0.94, -0.012], [0.135, 0.5, -0.02], 0.142, 0.165, 0.05, [1, 1, 1]),
    ]);
    add([...torsoPrims(l, 0.026, J), ...armPrims(l, 0.017, J, 0.98), ...mir([cuffAt(0.9, 0.043)]), ...skirt,
      ...mir([prim(B.chest, [0.034, 1.12, 0.128], [0.072, 1.44, 0.082], 0.02, 0.04, 0.012, [1, 1, 0.36])]), // klopy
      prim(B.neck, [0, 1.5, -0.034], [0, 1.545, -0.044], 0.084, 0.09, 0.014, [1, 0.3, 1]),
      prim(B.neck, [0, 1.52, -0.012], [0, 1.6, -0.006], 0.068, 0.076, 0.008, [1, 0.5, 1], -1),
      prim(B.hips, [-0.4, 0.4, 0], [0.4, 0.4, 0], 0.09, 0.09, 0.01, [1, 1, 5], -1),
      prim(B.hips, [0, 0.3, 0.16], [0, 0.92, 0.17], 0.1, 0.03, 0.02, [1, 1, 1.6], -1),
      ...front(0.036, 0.05)], 0.0118, 0.03, cloth, (x, y, z) => {
      tmp.copy(topC);
      const ax = Math.abs(x);
      if (ax > J[6][0] && armTrim(x, y) > 0.82) tmp.copy(trim);
      if (z > 0.05 && y > 1 && y < 1.3 && ax > 0.05 && ax < 0.075 && Math.sin(y * 90) > 0.86) tmp.copy(trim);
      if (y > 1.505 && ax < 0.13) tmp.copy(dark);
      return tmp;
    }, fold(0.018));
    add(torsoPrims(l, 0.006, J), 0.0125, 0.022, 'cotton', (x, _y, z) => (z > 0.05 && Math.abs(x) < 0.017 && l.under !== '#141216' ? trim : under), fold(0.007), undefined, (x, y, z) => (z > 0.03 && x < 0.125) || y > 1.49);
  } else if (l.top === 'tank') {
    add([...torsoPrims(l, 0.008, J),
      ...mir([prim(B.chest, [0.2 + 0.05 * (l.bulk - 1), 1.5, 0], [0.24 + 0.05 * (l.bulk - 1), 1.31, 0], 0.075, 0.07, 0.012, [1, 1, 3], -1)]),
      prim(B.neck, [0, 1.53, 0.02], [0, 1.47, 0.12], 0.075, 0.07, 0.012, [1, 1, 1], -1)], 0.0105, 0.022, cloth, (_x, y) => (y > 1.2 && y < 1.215 ? trim : topC), fold(0.011));
    add(torsoPrims(l, 0, J), 0.0125, 0.022, 'skin', () => skin);
  } else if (l.top === 'vest') {
    add([...torsoPrims(l, 0.02, J),
      ...mir([prim(B.chest, [0.215 + 0.05 * (l.bulk - 1), 1.52, 0], [0.24 + 0.05 * (l.bulk - 1), 1.33, 0], 0.066, 0.06, 0.012, [1, 1, 3], -1)]),
      prim(B.neck, [0, 1.54, 0.0], [0, 1.5, 0.06], 0.075, 0.08, 0.012, [1, 1, 1], -1), ...front(0.045, 0.07)], 0.0105, 0.022, cloth, (x, y) => {
      tmp.copy(topC);
      if (l.topFabric === 'nylon' && ((y > 1.13 && y < 1.17) || (Math.abs(Math.abs(x) - 0.1) < 0.016 && y > 1.17))) tmp.copy(trim);
      return tmp;
    }, fold(0.013));
    add([...torsoPrims(l, 0.006, J), ...armPrims(l, 0.009, J).slice(0, 6), ...mir([prim(B.armL, lerp3(J[5], J[6], 0.78), lerp3(J[5], J[6], 1.3), 0.085, 0.1, 0.008, [1, 1, 1], -1)])], 0.0115, 0.022, 'cotton', () => under, fold(0.01), undefined, (x, y, z) => (z > 0.03 && x < 0.13) || y > 1.46 || x > 0.15);
  } else {
    // zástěra přes košili s vyhrnutými rukávy
    add([...torsoPrims(l, 0.01, J), ...armPrims(l, 0.012, J).slice(0, 6), ...mir([prim(B.armL, lerp3(J[5], J[6], 1.12), lerp3(J[5], J[6], 1.5), 0.085, 0.1, 0.008, [1, 1, 1], -1)])], 0.0115, 0.022, 'cotton', () => under, fold(0.016));
    add([...torsoPrims(l, 0.026, J).map((q) => ({ ...q })), ...mir([prim(B.thighL, [0.07, 0.93, 0.05], [0.1, 0.62, 0.06], 0.1, 0.1, 0.05)]),
      prim(B.spine, [0, 0.3, -0.13], [0, 1.7, -0.13], 0.16, 0.16, 0.012, [4, 1, 1], -1),
      ...mir([prim(B.chest, [0.26, 1.6, 0.05], [0.24, 1.22, 0.05], 0.13, 0.06, 0.012, [1, 1, 3], -1)]),
      prim(B.neck, [0, 1.56, 0.05], [0, 1.52, 0.05], 0.11, 0.1, 0.012, [1.4, 1, 3], -1)], 0.0115, 0.03, cloth, (x, y, z) => {
      tmp.copy(topC);
      const s = noise3(x * 13 + 7, y * 11 + 3, z * 5 + 5);
      if (s > 0.62 && y < 1.35) tmp.lerp(trim, Math.min(0.75, (s - 0.62) * 7));
      return tmp;
    }, fold(0.012));
  }

  // kalhoty
  const pantC = C(l.pants), belt = C('#17130f');
  const loose = l.pantsFabric === 'denim' ? 0.017 : 0.022;
  add([ell(B.hips, [0, 0.955, -0.004], [0.152 * (0.85 + 0.15 * l.bulk) + 0.008 + l.belly * 0.02, 0.092, 0.112 * l.bulk ** 0.5 + 0.008 + l.belly * 0.02], 0.05),
    ...mir([ell(B.hips, [0.068, 0.915, -0.058], [0.084, 0.082, 0.08], 0.05)]),
    ...legPrims(l, 0.013, J, loose)], 0.0112, 0.026, l.pantsFabric, (x, y) => {
    tmp.copy(pantC);
    if (y > 1) tmp.copy(belt);
    else if (l.pantsFabric === 'denim') tmp.multiplyScalar(1 + 0.4 * Math.exp(-(((y - 0.68) / 0.15) ** 2)) * (Math.abs(x) < 0.16 ? 1 : 0));
    if (y < 0.3) tmp.multiplyScalar(0.8 + (y / 0.3) * 0.2);
    return tmp;
  }, (x, y, z) => {
    const ax = Math.abs(x);
    const knee = Math.exp(-(((y - 0.5) / 0.07) ** 2)), ank = Math.exp(-(((y - 0.15) / 0.075) ** 2)), hip = Math.exp(-(((y - 0.84) / 0.07) ** 2));
    return -0.021 * (noise3(ax * 10 + 11, y * 40 + z * 16 + 11, z * 10 + 11) - 0.5) * (0.3 + knee + ank * 1.7 + hip * 0.8);
  }, l.stripe);

  // boty
  const sh = shoePrims(J), shC = C(l.shoes), soC = C(l.sole);
  addPair(sh.up, 0.0072, 0.02, 'leather', (x, y, z) => {
    tmp.copy(shC);
    if (z > 0.02 && z < 0.09 && y > 0.075 && Math.abs(x - J[13][0]) < 0.022) tmp.copy(soC).multiplyScalar(0.85 + 0.15 * Math.sign(Math.sin(z * 420)));
    return tmp;
  });
  addPair(sh.sole, 0.0085, 0.02, 'rubber', () => soC);

  const kit = { pieces, joints: J, look: l };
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
  const root = new THREE.Group();
  root.add(bones[0]);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const flash = { value: 0 }, wet = { value: 0 }, fade = { value: 0 };
  const mats = new Map<string, THREE.Material>();
  const meshes = kit.pieces.map((p) => {
    const mk = p.kind + (p.stripe ?? '');
    let m = mats.get(mk);
    if (!m) { m = clothMaterial(p.kind, { flash, wet, fade, stripe: p.stripe }); mats.set(mk, m); }
    const s = new THREE.SkinnedMesh(p.geo, m);
    s.castShadow = s.receiveShadow = true;
    s.frustumCulled = false;
    s.bind(skeleton, new THREE.Matrix4());
    root.add(s);
    return s;
  });
  // oči
  const eyeM = new THREE.MeshStandardMaterial({ map: eyeTexture(), roughness: 0.12 });
  const eg = new THREE.SphereGeometry(0.0132, 18, 14);
  for (const sx of [1, -1]) {
    const e = new THREE.Mesh(eg, eyeM);
    e.position.set(sx * 0.031, HC - 0.0005 - J[4][1], 0.0665 - J[4][2]);
    bones[B.head].add(e);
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
  return {
    root, bones, skeleton, flash, wet, fade, meshes, joints: J, scale: l.height, look: l,
    dispose() { mats.forEach((m) => m.dispose()); skeleton.dispose(); eyeM.dispose(); },
  };
}
