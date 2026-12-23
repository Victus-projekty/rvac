// Bezvládné tělo: 16 hmotných bodů spojených pevnými vzdálenostmi (Verlet), klouby s omezením.
import * as THREE from 'three';
import { B, type Body } from './body.ts';
import type { Fighter } from './game.ts';
import { REST, basisQuat, type Animator } from './anim.ts';

// 0 pánev, 1 krk, 2 hlava, 3/4 ramena, 5/6 lokty, 7/8 zápěstí, 9/10 kyčle, 11/12 kolena, 13/14 kotníky
const BONE = [B.hips, B.neck, B.head, B.armL, B.armR, B.foreL, B.foreR, B.handL, B.handR, B.thighL, B.thighR, B.shinL, B.shinR, B.footL, B.footR];
const RAD = [0.12, 0.09, 0.105, 0.08, 0.08, 0.05, 0.05, 0.045, 0.045, 0.1, 0.1, 0.065, 0.065, 0.06, 0.06];
const CORE = [0, 1, 2, 9, 10, 11, 12];
const INVM = [0.5, 0.7, 0.9, 0.7, 0.7, 1.4, 1.4, 1.8, 1.8, 0.6, 0.6, 1.1, 1.1, 1.4, 1.4];
const N = 15;
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), v5 = new THREE.Vector3(), v6 = new THREE.Vector3();
const q = new THREE.Quaternion(), qi = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);

export interface Obstacle { x: number; z: number; r: number; h: number }
export class Ragdoll {
  static obstacles: Obstacle[] = [];
  p = new Float32Array(N * 3); o = new Float32Array(N * 3);
  links: [number, number, number, number, number][] = []; // a, b, délka, tuhost, 0 pevná / 1 jen minimum
  acc = 0; settle = 0; belly = 0;
  gq: THREE.Quaternion[] = Array.from({ length: 17 }, () => new THREE.Quaternion());
  s: number;

  static all = new Set<Ragdoll>();
  static walkers: { x: number; z: number; r: number }[] = []; // stojící postavy, o které se těla zastaví
  /** Světové polohy kloubů postavy v pořadí bodů. */
  static sample(body: Body, out: Float32Array) {
    for (let i = 0; i < N; i++) { const e = body.bones[BONE[i]].matrixWorld.elements; const k = i === 2 ? 0.11 : 0; out[i * 3] = e[12] + e[4] * k; out[i * 3 + 1] = e[13] + e[5] * k; out[i * 3 + 2] = e[14] + e[6] * k; }
  }
  constructor(an: Animator, f: Fighter, prev?: Float32Array, prevDt = 0) {
    const body = an.body, s = (this.s = body.scale); this.belly = 0.085 * body.look.belly;
    body.root.position.set(f.x, f.y, f.z); body.root.rotation.set(0, an.yaw, 0);
    body.root.updateMatrixWorld(true);
    for (let i = 0; i < N; i++) {
      body.bones[BONE[i]].getWorldPosition(v1);
      if (i === 2) { v2.set(0, 0.11, 0.01).applyMatrix4(body.bones[B.head].matrixWorld); v1.copy(v2); }
      this.p[i * 3] = v1.x; this.p[i * 3 + 1] = Math.max(v1.y, RAD[i] * s); this.p[i * 3 + 2] = v1.z;
    }
    const J = body.joints; Ragdoll.all.add(this);
    const L = (a: number, b: number, k = 1, kind = 0, len?: number) => {
      const A = J[BONE[a]], C = J[BONE[b]];
      const ay = a === 2 ? A[1] + 0.11 : A[1], by = b === 2 ? C[1] + 0.11 : C[1];
      this.links.push([a, b, (len ?? Math.hypot(A[0] - C[0], ay - by, A[2] - C[2])) * s, k, kind]);
    };
    L(0, 9); L(0, 10); L(9, 10); L(1, 3); L(1, 4); L(3, 4); // pánev, ramena
    L(0, 1, 0.8); L(9, 3, 0.35); L(10, 4, 0.35); L(9, 4, 0.35); L(10, 3, 0.35); L(9, 1, 0.5); L(10, 1, 0.5); L(0, 3, 0.5); L(0, 4, 0.5);
    L(1, 2); L(2, 3, 0.35); L(2, 4, 0.35); L(2, 0, 0.12); L(2, 0, 1, 1, 0.6);
    L(3, 5); L(5, 7); L(4, 6); L(6, 8); L(9, 11); L(11, 13); L(10, 12); L(12, 14);
    // meze ohybu a dotyku
    L(3, 7, 1, 1, 0.24); L(4, 8, 1, 1, 0.24); L(9, 13, 1, 1, 0.36); L(10, 14, 1, 1, 0.36); L(11, 12, 1, 1, 0.17); L(13, 14, 1, 1, 0.13);
    L(1, 11, 1, 1, 0.42); L(1, 12, 1, 1, 0.42); L(0, 5, 1, 1, 0.24); L(0, 6, 1, 1, 0.24); L(0, 7, 1, 1, 0.2); L(0, 8, 1, 1, 0.2); L(1, 7, 1, 1, 0.17); L(1, 8, 1, 1, 0.17); L(2, 7, 1, 1, 0.16); L(2, 8, 1, 1, 0.16);
    // počáteční rychlosti: let + rotace podle místa zásahu
    const pw = 0.6 + f.hurtPow, dt = 1 / 60;
    const dl = Math.hypot(f.vx, f.vz) || 1, dx = f.vx / dl, dz = f.vz / dl;
    const spin = (f.hurtAt === 'legs' ? -1.7 : f.hurtAt === 'head' ? 0.9 : 0.2) * pw * (f.vy > 5 ? 0.9 : 1), cy = this.p[1];
    const tw = (Math.random() - 0.5) * 5 * pw;
    for (let i = 0; i < N; i++) {
      const h = this.p[i * 3 + 1] - cy, rx = this.p[i * 3] - f.x, rz = this.p[i * 3 + 2] - f.z;
      const j = 0.25 * pw;
      const vx = f.vx + dx * spin * h + tw * rz + (Math.random() - 0.5) * j * 4, vy = f.vy * 1 - (rx * dx + rz * dz) * spin + (Math.random() - 0.5) * j * 2, vz = f.vz + dz * spin * h - tw * rx + (Math.random() - 0.5) * j * 4;
      // místo zásahu vyletí první, vzdálené končetiny se zpozdí a tělo je teprve strhne; k tomu rozběh z animace
      const hit = f.hurtAt === 'head' ? (i === 2 ? 1.5 : i === 1 || i === 3 || i === 4 ? 1.15 : i >= 11 ? 0.45 : i >= 5 && i <= 8 ? 0.6 : 0.9) : f.hurtAt === 'legs' ? (i >= 13 ? 1.7 : i >= 11 ? 1.4 : i === 2 ? 0.45 : 0.85) : i === 0 || i === 1 || i === 9 || i === 10 ? 1.2 : i === 2 ? 0.6 : i >= 13 || i === 7 || i === 8 ? 0.4 : 0.75;
      const mx = (k: number) => (prev && prevDt > 1e-4 ? Math.max(-6, Math.min(6, (this.p[i * 3 + k] - prev[i * 3 + k]) / prevDt)) * 0.35 : 0);
      this.o[i * 3] = this.p[i * 3] - (vx * hit + mx(0)) * dt; this.o[i * 3 + 1] = this.p[i * 3 + 1] - (vy * (0.6 + hit * 0.4) + mx(1)) * dt; this.o[i * 3 + 2] = this.p[i * 3 + 2] - (vz * hit + mx(2)) * dt;
    }
  }

  step(f: Fighter, dt: number) {
    this.acc = Math.min(this.acc + dt, 0.08);
    while (this.acc >= 1 / 60 - 1e-6) { this.acc -= 1 / 60; this.tick(f); }
  }
  private tick(f: Fighter) {
    const p = this.p, o = this.o, s = this.s, g = f.state === 'fly' ? 13.9 : 17, dt2 = 1 / 3600;
    this.settle = f.state === 'fly' ? 0 : this.settle + 1;
    const drag = this.settle > 60 ? 0.93 : 0.992;
    // celé tělo následuje herní polohu; vnitřní pohyb zůstává volný
    const k = f.state === 'fly' ? 0.3 : 0.07;
    let cx = 0, cz = 0, cy = 0;
    for (const i of [0, 9, 10, 1]) { cx += p[i * 3] / 4; cy += p[i * 3 + 1] / 4; cz += p[i * 3 + 2] / 4; }
    const ex = (f.x - cx) * k, ez = (f.z - cz) * k, ey = f.state === 'fly' && f.y > 0.15 ? (f.y + 0.75 * s - cy) * 0.12 : 0;
    for (let i = 0; i < N; i++) {
      const a = i * 3;
      for (let c = 0; c < 3; c++) {
        const v = (p[a + c] - o[a + c]) * drag;
        o[a + c] = p[a + c];
        p[a + c] += v - (c === 1 ? g * dt2 : 0);
      }
      p[a] += ex; p[a + 2] += ez; p[a + 1] += ey; o[a] += ex * 0.8; o[a + 2] += ez * 0.8; o[a + 1] += ey * 0.7;
    }
    this.frame(9, 10, 0, 1, v6, v5); const bel = this.belly * Math.max(0, -v6.y); // velké břicho drží ležícího výš
    for (let it = 0; it < 14; it++) {
      for (const [a, b, len, st, kind] of this.links) {
        const A = a * 3, Bb = b * 3;
        const dx = p[Bb] - p[A], dy = p[Bb + 1] - p[A + 1], dz = p[Bb + 2] - p[A + 2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5;
        if (kind && d >= len) continue;
        const wa = INVM[a], wb = INVM[b], c = ((d - len) / d) * st / (wa + wb);
        p[A] += dx * c * wa; p[A + 1] += dy * c * wa; p[A + 2] += dz * c * wa; p[Bb] -= dx * c * wb; p[Bb + 1] -= dy * c * wb; p[Bb + 2] -= dz * c * wb;
      }
      if (it % 4 === 1) this.joints();
      if (it % 7 === 3) this.bodies(f);
      for (let i = 0; i < N; i++) {
        const a = i * 3, r = (RAD[i] + (i === 0 || i === 9 || i === 10 ? bel : 0)) * s;
        if (p[a + 1] < r) {
          p[a + 1] = r;
          if (it === 0) { const fr = this.settle > 8 ? 0.42 : 0.24; o[a] += (p[a] - o[a]) * fr; o[a + 2] += (p[a + 2] - o[a + 2]) * fr; const vy = p[a + 1] - o[a + 1]; if (vy < 0) o[a + 1] = p[a + 1] + vy * 0.22; }
        }
        if (p[a + 2] < -2.45) p[a + 2] = -2.45;
        if (it % 5 === 0) for (const q2 of Ragdoll.obstacles) {
          const dx = p[a] - q2.x, dz = p[a + 2] - q2.z, d = Math.hypot(dx, dz), m = q2.r + r;
          if (d < m && p[a + 1] < q2.h + r) { if (q2.h + r - p[a + 1] < 0.12) p[a + 1] = q2.h + r; else { p[a] += (dx / (d || 1)) * (m - d); p[a + 2] += (dz / (d || 1)) * (m - d); } }
        }
      }
    }
  }
  /** Těla se o sebe opřou a stojící je nohama odstrčí. */
  private bodies(f: Fighter) {
    const p = this.p, s = this.s;
    if (this.settle > 0 || f.t > 14) for (const w of Ragdoll.walkers) for (let i = 0; i < N; i++) {
      const a = i * 3, dx = p[a] - w.x, dz = p[a + 2] - w.z, d = Math.hypot(dx, dz), m = w.r + RAD[i] * s;
      if (d < m && p[a + 1] < 1.3) { const c = ((m - d) / (d || 1)) * 0.35; p[a] += dx * c; p[a + 2] += dz * c; }
    }
    for (const r of Ragdoll.all) {
      if (r === this || Math.abs(r.p[0] - p[0]) > 2 || Math.abs(r.p[2] - p[2]) > 2) continue;
      for (const i of CORE) for (const j of CORE) {
        const a = i * 3, b = j * 3, dx = p[a] - r.p[b], dy = p[a + 1] - r.p[b + 1], dz = p[a + 2] - r.p[b + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-4, m = (RAD[i] * s + RAD[j] * r.s) * 0.95;
        if (d < m) { const c = ((m - d) / d) * 0.5; p[a] += dx * c; p[a + 1] += dy * c + 0.0005; p[a + 2] += dz * c; }
      }
    }
  }
  /** Jak tělo leží: na zádech nebo na břiše a kam by z té polohy vstalo čelem. */
  lying(): { up: boolean; yaw: number } {
    this.frame(9, 10, 0, 1, v6, v5); const up = v6.y > 0, sg = up ? -1 : 1;
    return { up, yaw: Math.atan2(v5.x * sg, v5.z * sg) };
  }
  private get(i: number, out: THREE.Vector3) { return out.set(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]); }
  /** Kolena a lokty se nesmí ohnout na druhou stranu. */
  private joints() {
    this.frame(9, 10, 0, 1, v6, v5); // v6 = dopředu
    // stehno se neohne daleko dozadu ani do strany
    for (const [h, k, sd] of [[9, 11, 1], [10, 12, -1]] as const) {
      this.get(h, v1); this.get(k, v2); v3.subVectors(v2, v1); const back = v3.dot(v6) + 0.13 * this.s;
      v4.crossVectors(v5, v6).multiplyScalar(sd); const side = v3.dot(v4) - 0.27 * this.s, inn = v3.dot(v4) + 0.1 * this.s;
      if (back < 0) for (let c = 0; c < 3; c++) this.p[k * 3 + c] -= v6.getComponent(c) * back * 0.6;
      if (side > 0) for (let c = 0; c < 3; c++) this.p[k * 3 + c] -= v4.getComponent(c) * side * 0.6;
      if (inn < 0) for (let c = 0; c < 3; c++) this.p[k * 3 + c] -= v4.getComponent(c) * inn * 0.6;
    }
    for (const [a, m, c, sg] of [[9, 11, 13, 1], [10, 12, 14, 1], [3, 5, 7, -1], [4, 6, 8, -1]] as const) {
      this.get(a, v1); this.get(m, v2); this.get(c, v3);
      v4.copy(v1).add(v3).multiplyScalar(0.5);
      v4.subVectors(v2, v4);
      const w = v4.dot(v6) * sg;
      if (w < -0.004) {
        const c2 = -w * 0.5 * sg;
        for (const [i, k] of [[m, 1], [a, -0.5], [c, -0.5]] as const) { this.p[i * 3] += v6.x * c2 * k; this.p[i * 3 + 1] += v6.y * c2 * k; this.p[i * 3 + 2] += v6.z * c2 * k; }
      }
    }
  }
  /** Osa dopředu a nahoru z dvojice bodů vlevo/vpravo a dole/nahoře. */
  private frame(l: number, r: number, lo: number, hi: number, fwd: THREE.Vector3, up: THREE.Vector3) {
    const p = this.p;
    const rx = p[l * 3] - p[r * 3], ry = p[l * 3 + 1] - p[r * 3 + 1], rz = p[l * 3 + 2] - p[r * 3 + 2];
    up.set(p[hi * 3] - p[lo * 3], p[hi * 3 + 1] - p[lo * 3 + 1], p[hi * 3 + 2] - p[lo * 3 + 2]).normalize();
    fwd.set(rx, ry, rz).cross(up).normalize();
  }
  private solve() {
    const g = this.gq, set = (i: number, l: number, r: number) => {
      this.frame(l, r, 0, 1, v6, v5);
      v4.crossVectors(v5, v6).normalize();
      M.makeBasis(v4, v5, v6); g[i].setFromRotationMatrix(M);
    };
    set(0, 9, 10); set(2, 3, 4); g[1].slerpQuaternions(g[0], g[2], 0.5);
    // hlava
    this.get(1, v1); this.get(2, v2); v3.subVectors(v2, v1).normalize();
    v4.set(1, 0, 0).applyQuaternion(g[2]); v5.crossVectors(v4, v3).normalize(); v4.crossVectors(v3, v5).normalize();
    M.makeBasis(v4, v3, v5); g[4].setFromRotationMatrix(M); g[3].slerpQuaternions(g[2], g[4], 0.5);
    for (const [a, m, c, b, rest, par, sg] of [[3, 5, 7, B.armL, REST.armL, 2, -1], [4, 6, 8, B.armR, REST.armR, 2, -1], [9, 11, 13, B.thighL, REST.leg, 0, 1], [10, 12, 14, B.thighR, REST.leg, 0, 1]] as const) {
      this.get(a, v1); this.get(m, v2); this.get(c, v3);
      const up = v4.subVectors(v2, v1).normalize(), lo = v5.subVectors(v3, v2).normalize();
      const n = v6.crossVectors(up, lo); // osa kloubu
      const bend = n.length();
      v1.set(0, 0, sg).applyQuaternion(g[par]); v2.crossVectors(v1, up);
      if (v2.lengthSq() < 0.02) v2.set(sg, 0, 0).applyQuaternion(g[par]).addScaledVector(up, -v2.dot(up));
      v2.normalize();
      const w = Math.min(1, bend * 3);
      n.normalize(); if (n.dot(v2) < 0) n.negate();
      n.multiplyScalar(w).addScaledVector(v2, 1 - w);
      v1.copy(n).addScaledVector(up, -n.dot(up)).normalize(); basisQuat(g[b], rest.d, rest.n, up, v1);
      v1.copy(n).addScaledVector(lo, -n.dot(lo)).normalize(); basisQuat(g[b + 1], rest.d, rest.n, lo, v1);
      g[b + 2].copy(g[b + 1]);
      if (b >= B.thighL) g[b + 2].multiply(q.setFromAxisAngle(X, 0.55));
    }
    // nohy nezapadnou špičkou do země
    for (const [i, b] of [[13, B.footL], [14, B.footR]] as const) {
      v1.set(0, -0.4, 1).normalize().applyQuaternion(g[b]);
      const y = this.p[i * 3 + 1] / this.s + v1.y * 0.17;
      if (y < 0.03) { v2.set(1, 0, 0).applyQuaternion(g[b]); q.setFromUnitVectors(v1, v3.copy(v1).addScaledVector(Y, (0.03 - y) / 0.17).normalize()); g[b].premultiply(q); }
    }
  }
  /** Zapíše kosti; kořen je v herní poloze bez natočení. */
  write(an: Animator, f: Fighter) {
    this.solve();
    const body = an.body;
    body.root.position.set(f.x, 0, f.z); body.root.rotation.set(0, 0, 0);
    this.local(body, 0);
  }
  private local(body: Body, yaw: number) {
    const g = this.gq, PAR = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15];
    qi.setFromAxisAngle(Y, -yaw);
    const r = body.root.position;
    // pánev je mezi kyčlemi o kus výš
    this.get(9, v1); this.get(10, v2); v1.add(v2).multiplyScalar(0.5); v2.set(0, 0.04 * this.s, 0).applyQuaternion(g[0]); v1.add(v2).sub(r).applyQuaternion(qi).divideScalar(this.s);
    body.bones[0].position.copy(v1);
    body.bones[0].quaternion.copy(qi).multiply(g[0]);
    for (let i = 1; i < 17; i++) body.bones[i].quaternion.copy(q.copy(g[PAR[i]]).invert()).multiply(g[i]);
  }
  snapshot(an: Animator, f: Fighter, yaw = f.yaw) {
    Ragdoll.all.delete(this);
    this.solve();
    an.body.root.position.set(f.x, 0, f.z);
    this.local(an.body, yaw);
    return { q: an.body.bones.map((b) => b.quaternion.clone()), p: an.body.bones[0].position.clone(), t: 0 };
  }
}
const M = new THREE.Matrix4();
