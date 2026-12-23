// Volné části: šosy kabátu, zástěra, rozepnutá bunda, culík, břicho. Visí na kostře a řídí je setrvačnost,
// gravitace a dotyk s nohama. Počítá se až po animaci nebo pádu, takže platí pro obojí.
import * as THREE from 'three';
import type { V3 } from './sdf.ts';

export interface ChainDef { id: string; parent: number; pts: V3[]; stiff: number; drag: number; legs: -1 | 0 | 1 }
interface Chain { d: ChainDef; bones: THREE.Bone[]; rest: THREE.Vector3[]; dir: THREE.Vector3[]; len: number[]; p: THREE.Vector3[]; v: THREE.Vector3[] }
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), o = new THREE.Vector3(), q = new THREE.Quaternion(), qp = new THREE.Quaternion(), qw = new THREE.Quaternion();

const LAG = [1, 6, 9, 12, 15]; // trup, předloktí, holeně
export class Soft {
  /** O kolik se látka na trupu, rukávech a nohavicích opozdí za tělem (ve světě). */
  lag = LAG.map(() => new THREE.Vector3());
  private lp = LAG.map(() => new THREE.Vector3()); private lv = LAG.map(() => new THREE.Vector3());
  chains: Chain[]; fresh = true;
  belly = { p: new THREE.Vector3(), v: new THREE.Vector3(), rest: new THREE.Vector3() };
  constructor(private root: THREE.Object3D, private bones: THREE.Bone[], defs: ChainDef[], cb: THREE.Bone[][], J: V3[], private s: number) {
    this.belly.rest.copy(bones[18].position);
    this.chains = defs.map((d, i) => {
      const base = J[d.parent], rest = d.pts.map((p) => new THREE.Vector3(p[0] - base[0], p[1] - base[1], p[2] - base[2]));
      return { d, bones: cb[i], rest, dir: rest.slice(1).map((r, j) => r.clone().sub(rest[j]).normalize()), len: rest.slice(1).map((r, j) => r.distanceTo(rest[j])), p: rest.map(() => new THREE.Vector3()), v: rest.map(() => new THREE.Vector3()) };
    });
  }
  /** Volat, když má kostra hotové světové matice. */
  step(dt: number) {
    const s = this.s, bones = this.bones;
    a.setFromMatrixPosition(bones[0].matrixWorld);
    if (this.fresh || a.distanceTo(o0.copy(this.last)) > 1.2) this.reset();
    this.last.copy(a);
    const N = dt > 0 ? Math.max(1, Math.ceil(dt / 0.009)) : 0, h = dt / (N || 1);
    for (const ch of this.chains) {
      const M = bones[ch.d.parent].matrixWorld, m = ch.p.length;
      const from = ch.p[0].clone(), to = c.copy(ch.rest[0]).applyMatrix4(M).clone();
      for (let k = 0; k < N; k++) {
        ch.p[0].lerpVectors(from, to, (k + 1) / N);
        for (let i = 1; i < m; i++) {
          const p = ch.p[i], v = ch.v[i]; a.copy(p);
          v.y -= 9.8 * h; v.multiplyScalar(Math.exp(-ch.d.drag * h)); p.addScaledVector(v, h);
          b.copy(ch.rest[i]).applyMatrix4(M); p.lerp(b, 1 - Math.exp(-ch.d.stiff * (i === 1 ? 1.5 : 0.75) * h));
          push.copy(p); if (ch.d.legs) this.collide(p, ch.d.legs, i); push.subVectors(p, push);
          n.subVectors(p, ch.p[i - 1]).normalize();
          if (ch.d.legs) { // látka se od těla odkloní jen do rozumného úhlu
            dir.copy(ch.dir[i - 1]).transformDirection(M).y -= 0.8; dir.normalize();
            for (let w = 0; w < 4 && n.dot(dir) < 0.72; w++) n.lerp(dir, 0.3).normalize();
          }
          p.copy(ch.p[i - 1]).addScaledVector(n, ch.len[i - 1] * s);
          if (p.y < 0.03) p.y = 0.03;
          v.subVectors(p, a).addScaledVector(push, -0.9).divideScalar(h); if (v.lengthSq() > 36) v.setLength(6);
        }
      }
      if (!N) ch.p[0].copy(to);
      bones[ch.d.parent].getWorldQuaternion(qp); q.copy(qp);
      for (let i = 0; i < ch.bones.length; i++) {
        a.copy(ch.dir[i]).applyQuaternion(qp); b.subVectors(ch.p[i + 1], ch.p[i]).normalize();
        qw.setFromUnitVectors(a, b).multiply(qp);
        ch.bones[i].quaternion.copy(q.invert()).multiply(qw); q.copy(qw);
      }
      ch.bones[0].updateMatrixWorld(true);
    }
    LAG.forEach((bi, i) => { // těžká látka: pružina za kloubem
      a.setFromMatrixPosition(bones[bi].matrixWorld); if (i) a.lerp(b.setFromMatrixPosition(bones[bi + 1].matrixWorld), 0.45);
      const p = this.lp[i], v = this.lv[i], from = b.copy(this.lt[i]); if (from.distanceTo(a) > 0.7) { p.copy(a); v.set(0, 0, 0); from.copy(a); } this.lt[i].copy(a);
      for (let k = 0; k < N; k++) { c.lerpVectors(from, a, (k + 1) / N); n.subVectors(c, p); v.addScaledVector(n, 520 * h).multiplyScalar(Math.exp(-13 * h)); p.addScaledVector(v, h); }
      this.lag[i].subVectors(p, a); const L = this.lag[i].length(), M = 0.05 * s; if (L > 1e-5) this.lag[i].multiplyScalar((M * Math.tanh(L / M)) / L);
    });
    // břicho pruží za tělem
    const B = this.belly; bones[1].getWorldQuaternion(qp);
    c.copy(B.rest).applyMatrix4(bones[1].matrixWorld);
    for (let k = 0; k < N; k++) { a.subVectors(c, B.p); B.v.addScaledVector(a, 420 * h).multiplyScalar(Math.exp(-9 * h)); B.p.addScaledVector(B.v, h); }
    if (!N) B.p.copy(c);
    a.subVectors(B.p, c); if (a.length() > 0.045 * s) { a.setLength(0.045 * s); B.p.copy(c).add(a); }
    bones[18].position.copy(B.rest).add(a.applyQuaternion(qp.invert()).divideScalar(s)); bones[18].updateMatrixWorld(true);
  }
  last = new THREE.Vector3(); private lt = LAG.map(() => new THREE.Vector3(1e3, 0, 0));
  reset() {
    this.fresh = false;
    for (const ch of this.chains) ch.p.forEach((p, i) => { p.copy(ch.rest[i]).applyMatrix4(this.bones[ch.d.parent].matrixWorld); ch.v[i].set(0, 0, 0); });
    this.belly.p.copy(this.belly.rest).applyMatrix4(this.bones[1].matrixWorld); this.belly.v.set(0, 0, 0);
  }
  /** Stehna a holeně látku vytlačí na její stranu. */
  private collide(p: THREE.Vector3, side: number, i: number) {
    const B = this.bones, R = (i === 1 ? 0.118 : 0.1) * this.s;
    o.set(0, 0, side).applyQuaternion(B[0].getWorldQuaternion(qw));
    for (const [u, w] of [[11, 12], [12, 13], [14, 15], [15, 16]] as const) {
      a.setFromMatrixPosition(B[u].matrixWorld); b.setFromMatrixPosition(B[w].matrixWorld).sub(a);
      const t = Math.max(0, Math.min(1, n.subVectors(p, a).dot(b) / (b.lengthSq() || 1)));
      n.copy(p).sub(a).addScaledVector(b, -t); const d = n.length();
      if (d < R) { n.normalize().addScaledVector(o, 0.6).normalize(); p.addScaledVector(n, R - d); }
    }
  }
}
const push = new THREE.Vector3(), dir = new THREE.Vector3();
const o0 = new THREE.Vector3();
