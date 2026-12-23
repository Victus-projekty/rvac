// Pohyb postav: kroky s pevně stojícíma nohama, inverzní kinematika, údery, setrvačnost, reakce na rány.
import * as THREE from 'three';
import { B, FORE, SHIN, THIGH, UPPER, type Body } from './body.ts';
import { MOVES, type Move } from './moves.ts';
import type { Fighter } from './game.ts';
import * as P from './poses.ts';
import { Ragdoll } from './ragdoll.ts';
const { C } = P;

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const t1 = V(), t2 = V(), t3 = V(), t4 = V(), q1 = Q(), q2 = Q(), q3 = Q(), e1 = new THREE.Euler(0, 0, 0, 'YXZ');
const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const wrap = (a: number) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Natočení, které převede klidový směr a osu kloubu na aktuální. */
export function basisQuat(out: THREE.Quaternion, rd: THREE.Vector3, rn: THREE.Vector3, d: THREE.Vector3, n: THREE.Vector3): THREE.Quaternion {
  m1.makeBasis(rd, rn, t4.crossVectors(rd, rn)).transpose();
  m2.makeBasis(d, n, t4.crossVectors(d, n)).multiply(m1);
  return out.setFromRotationMatrix(m2);
}
export const REST = {
  armL: { d: new THREE.Vector3(0.72, -0.694, 0).normalize(), n: new THREE.Vector3(-0.694, -0.72, 0).normalize() },
  armR: { d: new THREE.Vector3(-0.72, -0.694, 0).normalize(), n: new THREE.Vector3(-0.694, 0.72, 0).normalize() },
  leg: { d: new THREE.Vector3(0, -1, 0), n: new THREE.Vector3(1, 0, 0) },
};

interface Foot { x: number; y: number; z: number; sx: number; sz: number; tx: number; tz: number; t: number; dur: number; yaw: number; swing: boolean }

export class Animator {
  body: Body;
  cur: P.Pose;
  stance: P.Pose;
  tgt = new Float32Array(C.N);
  gq: THREE.Quaternion[] = Array.from({ length: 17 }, Q); // natočení kostí v prostoru postavy
  gp: THREE.Vector3[] = Array.from({ length: 17 }, V);
  feet: Foot[] = [0, 1].map(() => ({ x: 0, y: 0.085, z: 0, sx: 0, sz: 0, tx: 0, tz: 0, t: 0, dur: 0.2, yaw: 0, swing: false }));
  yaw = 0; time = Math.random() * 10; runPh = 0; speed = 0;
  // pružiny: náklon, otřes, dosednutí
  sp = { px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, dip: 0, vdip: 0, lean: 0, leanS: 0 };
  hurtSeen = 0; lastState = ''; lastMove: string | null = null; lastT = 0;
  rag: Ragdoll | null = null;
  snap: { q: THREE.Quaternion[]; p: THREE.Vector3; t: number } | null = null;
  onStep: ((x: number, z: number, run: boolean) => void) | null = null;
  init = false; phase: number;
  trailA = V(); trailB = V();

  constructor(body: Body, kind: string) {
    this.body = body;
    this.stance = P.STANCES[kind] ?? P.STANCE;
    this.cur = this.stance.slice();
    this.phase = Math.random() * 6.28;
  }

  private mix(o: P.Pose, a: P.Pose, b: P.Pose, t: number) { for (let i = 0; i < C.N; i++) o[i] = a[i] + (b[i] - a[i]) * t; }

  /** Cílová póza podle stavu; vrací rychlost přibližování a zda nohy řídí póza. */
  private target(f: Fighter, dt: number): { k: number; feet: boolean } {
    const T = this.tgt, st = this.stance, s = f.scale;
    const loc = Math.hypot(f.vx, f.vz) / s;
    this.speed += (loc - this.speed) * Math.min(1, dt * 12);
    const breathe = Math.sin(this.time * 2.3 + this.phase);
    switch (f.state) {
      case 'attack': {
        const mv = MOVES[f.move!] as Move, beats = P.BEATS[f.move!];
        const hits = f.move === 'bThrow' ? [[34, 37] as [number, number]] : mv.hits;
        const t = f.t;
        let i = 0;
        while (i < hits.length - 1 && t > hits[i][1] + 1) i++;
        const b = beats[Math.min(i, beats.length - 1)];
        const [a, z] = hits[i];
        const from = i === 0 ? 0 : hits[i - 1][1] + 1;
        const snapF = Math.min(f.hero ? 5 : 6, Math.max(3, (a - from) * 0.4)); // jak rychle rána vystřelí
        const end = i === hits.length - 1 ? f.dur : hits[i + 1][0];
        if (t < a - snapF) {
          const q = clamp((t - from) / Math.max(1, (a - snapF - from) * (f.hero ? 1 : 0.62)), 0, 1);
          this.mix(T, i === 0 ? st : beats[i - 1].f ?? beats[i - 1].s, b.w, smooth(q));
          if (!f.hero) T[C.hip + 1] += Math.sin(t * 1.3) * 0.004 * q; // napětí před úderem
        } else if (t <= a) { const q = clamp((t - a + snapF) / snapF, 0, 1); this.mix(T, b.w, b.s, q * q); }
        else if (t <= z + 2) this.mix(T, b.s, b.f ?? b.s, smooth(clamp((t - a) / (z + 2 - a), 0, 1)) * 0.6);
        else {
          const q = smooth(clamp((t - z - 2) / Math.max(6, Math.min(end - z - 3, 24)), 0, 1));
          const end2 = b.f ?? b.s;
          this.mix(T, end2, st, q);
          // otočky se dokončí dál stejným směrem, ne zpátky
          for (const c of [C.hr + 1, C.yL, C.yR]) { const turn = Math.round((end2[c] - st[c]) / (Math.PI * 2)) * Math.PI * 2; T[c] = end2[c] + (st[c] + turn - end2[c]) * q; }
        }
        if (mv.dash && f.move === 'bCharge' && t >= mv.dash[0] && t < mv.dash[1]) { this.runFeet(T, dt, 6.8 / s, 1); return { k: 40, feet: true }; }
        return { k: t < a - snapF ? 26 : 62, feet: true };
      }
      case 'hurt': {
        const base = f.hurtAt === 'head' ? P.HURT_HI : P.HURT_MID;
        const q = f.t / Math.max(1, f.dur);
        this.mix(T, st, base, (0.35 + f.hurtPow * 0.75) * (q < 0.35 ? 1 : 1 - smooth((q - 0.35) / 0.65)));
        return { k: 34, feet: false };
      }
      case 'dizzy': {
        T.set(P.DIZZY);
        const w = this.time * 2.1;
        T[C.hip] += Math.sin(w) * 0.07; T[C.hip + 2] += Math.cos(w * 0.8) * 0.05; T[C.tr + 2] += Math.sin(w + 0.6) * 0.16; T[C.tr] += Math.cos(w * 0.9) * 0.1; T[C.hd + 2] += Math.sin(w + 1.3) * 0.3; T[C.hd] += Math.cos(w * 1.1) * 0.12;
        return { k: 9, feet: false };
      }
      case 'taunt': if (f.hero) { T.set(P.WIN); return { k: 7, feet: true }; } T.set(P.ROAR); T[C.tr] += Math.sin(f.t * 0.9) * 0.03; return { k: 14, feet: false };
      case 'block': T.set(P.BLOCK); T[C.hip + 1] += breathe * 0.005; return { k: 38, feet: false };
      case 'dodge': {
        const q = f.t / Math.max(1, f.dur);
        this.mix(T, st, P.DUCK, Math.sin(Math.min(1, q * 1.15) * Math.PI) ** 0.6);
        const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw), fw = (f.vx * fx + f.vz * fz) / 6, sd = (f.vx * fz - f.vz * fx) / 6;
        T[C.hr] += fw * 0.5; T[C.hr + 2] -= sd * 0.55;
        T[C.fL] += sd * 0.2; T[C.fR] += sd * 0.2; T[C.fL + 2] += fw * 0.15; T[C.fR + 2] -= fw * 0.1;
        return { k: 30, feet: true };
      }
      case 'air': this.mix(T, P.JUMP_UP, P.JUMP_DN, clamp(0.5 - f.vy * 0.14, 0, 1)); return { k: 20, feet: true };
      case 'grab': {
        const m = f.mash;
        if (m > 14) this.mix(T, P.GRAB, P.KNEE_W, (20 - m) / 6);
        else if (m > 8) this.mix(T, P.KNEE_W, P.KNEE_S, smooth(clamp((14 - m) / 3, 0, 1)));
        else if (m > 0) this.mix(T, P.KNEE_S, P.GRAB, (8 - m) / 8);
        else T.set(P.GRAB);
        T[C.hip + 2] += Math.sin(this.time * 7) * 0.012;
        return { k: 40, feet: true };
      }
      case 'grabbed': T.set(P.HELD); T[C.tr + 1] = Math.sin(this.time * 9) * 0.12; T[C.tr] += f.flash > 0 ? 0.35 : 0; T[C.hip + 1] += f.flash > 0 ? 0.1 : 0; return { k: 26, feet: false };
      case 'throw': this.mix(T, f.t < 7 ? P.THROW_W : P.THROW_S, f.t < 7 ? P.THROW_S : st, f.t < 7 ? (f.t / 7) ** 2 : smooth(clamp((f.t - 12) / 22, 0, 1))); return { k: 45, feet: true };
      case 'pickup': this.mix(T, st, P.PICK, Math.sin((f.t / Math.max(1, f.dur)) * Math.PI)); return { k: 26, feet: false };
      case 'getup': { const q = clamp(f.t / Math.max(1, f.dur), 0, 1); this.mix(T, P.CROUCH, st, smooth(clamp((q - 0.42) / 0.58, 0, 1))); return { k: 24, feet: true }; }
      case 'ride': T.set(P.RIDE); T[C.hip + 1] += Math.sin(this.time * 38) * 0.004; T[C.tr] += Math.sin(this.time * 3) * 0.03; return { k: 20, feet: true };
      default: break;
    }
    // stoj, chůze, běh
    const run = f.run ? clamp((loc - 3) / 1.6, 0, 1) : 0;
    const walk = clamp(loc / 2.2, 0, 1);
    const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
    const fwd = (f.vx * fx + f.vz * fz) / s;
    const free = walk * clamp(fwd / 2.4, 0, 1) * (f.hero ? 0.55 : 0.4);
    this.mix(T, st, P.WALK_UP, free);
    // dýchání a houpání v postoji
    const bounce = f.kind === 'hero' || f.kind === 'fast' ? 0.011 : 0.004;
    T[C.hip + 1] += breathe * 0.005 + Math.sin(this.time * 5.4 + this.phase) * bounce * (1 - walk) - walk * 0.012;
    T[C.hip] += Math.sin(this.time * 1.3 + this.phase) * 0.014 * (1 - walk);
    T[C.tr] += breathe * 0.016; T[C.L + 1] += breathe * 0.008; T[C.R + 1] += Math.sin(this.time * 2.3 + this.phase + 0.7) * 0.008;
    T[C.L + 2] += Math.sin(this.time * 2.7 + this.phase) * 0.014 * (1 - walk); T[C.R + 2] += Math.sin(this.time * 2.7 + 2 + this.phase) * 0.012 * (1 - walk);
    if (run > 0.02) {
      const base = this.cur.slice(0, 0); void base;
      const R = Animator.tmp; R.set(P.RUN_UP);
      this.runFeet(R, dt, loc, run);
      this.mix(T, T, R, smooth(run));
      return { k: 26, feet: run > 0.35 };
    }
    return { k: 16, feet: false };
  }
  static tmp = new Float32Array(C.N);

  /** Běžecký cyklus: opěrná noha se v prostoru postavy vrací přesně rychlostí běhu, takže neklouže. */
  private runFeet(T: P.Pose, dt: number, speed: number, w: number) {
    const stride = 1.55 + speed * 0.17;
    const prev = this.runPh;
    this.runPh = (this.runPh + (speed * dt) / stride) % 1;
    const duty = 0.34, A = (stride * duty) / 2;
    [0, 1].forEach((i) => {
      const o = i === 0 ? C.fL : C.fR;
      const p = (this.runPh + i * 0.5) % 1, pp = (prev + i * 0.5) % 1;
      if (pp > p && w > 0.5) this.stepped(i, true);
      T[o] = i === 0 ? 0.07 : -0.07;
      if (p < duty) { const q = p / duty; T[o + 2] = A - 2 * A * q; T[o + 1] = 0.085 + Math.max(0, q - 0.6) * 0.16; T[C.pL + i] = -0.25 + q * 1.1; } else {
        const q = (p - duty) / (1 - duty);
        T[o + 2] = -A + 2 * A * smooth(q) + Math.sin(q * Math.PI) * 0.1 - Math.sin(Math.min(1, q * 2) * Math.PI) * 0.18;
        T[o + 1] = 0.12 + Math.sin(q * Math.PI) ** 0.8 * (q < 0.5 ? 0.42 : 0.34); T[C.pL + i] = 1.1 - q * 1.5;
      }
      T[C.yL + i] = 0; T[C.kL + i] = 0;
    });
    const c = Math.cos(this.runPh * Math.PI * 2 - duty * Math.PI), s2 = Math.sin(this.runPh * Math.PI * 4 - 0.6);
    T[C.hip + 1] += s2 * 0.032; T[C.hr + 1] = -c * 0.16; T[C.tr + 1] = c * 0.42; T[C.hr + 2] = c * 0.04;
    T[C.L + 2] -= c * 0.24; T[C.R + 2] += c * 0.24; T[C.L + 1] -= c * 0.1; T[C.R + 1] += c * 0.1; T[C.L] -= Math.max(0, -c) * 0.1; T[C.R] += Math.max(0, c) * 0.1;
  }
  private stepped(i: number, run: boolean) { const f = this.feet[i]; this.sp.vdip -= run ? 0.25 : 0.08; this.onStep?.(f.x, f.z, run); }

  update(f: Fighter, dt: number, groundY = 0) {
    this.time += dt;
    const root = this.body.root, s = this.body.scale;
    const limp = f.state === 'fly' || f.state === 'down' || f.state === 'dead';
    if (!this.init) { this.init = true; this.yaw = f.yaw; this.feetHome(f, true); }
    if (limp) {
      if (!this.rag) { this.apply(f); this.rag = new Ragdoll(this, f); }
      this.rag.step(f, dt);
      this.rag.write(this, f);
      this.lastState = f.state; this.snap = null; this.hurtSeen = f.hurtN;
      return;
    }
    if (this.rag) { // z ragdollu zpátky do animace: plynulé prolnutí kostí
      this.yaw = f.yaw;
      root.position.set(f.x, f.y + groundY, f.z); root.rotation.y = this.yaw;
      this.snap = this.rag.snapshot(this, f);
      this.rag = null; this.cur.set(f.state === 'getup' ? P.CROUCH : this.stance); this.feetHome(f, true);
    }
    // přechod mezi stavy: otočky srovnat na základní úhel
    if (f.state !== this.lastState || f.move !== this.lastMove || f.t < this.lastT) {
      for (const c of [C.hr + 1, C.yL, C.yR]) { const w = wrap(this.cur[c]); this.cur[c] = w; }
      if (this.lastState === 'air' || (this.lastState === 'attack' && this.feet.some((q) => q.y > 0.3))) if (f.state === 'idle') this.sp.vdip -= 1.5;
      this.lastState = f.state; this.lastMove = f.move;
    }
    this.lastT = f.t;
    const turned = wrap(f.yaw - this.yaw);
    this.yaw = f.yaw;
    const tg = this.target(f, dt);
    const T = this.tgt;
    // náraz: hrudník a hlava odletí po směru rány a pružně se vrátí
    const S = this.sp;
    if (f.hurtN !== this.hurtSeen) {
      this.hurtSeen = f.hurtN;
      if (f.flash > 0) {
        const lz = f.hx * Math.sin(f.yaw) + f.hz * Math.cos(f.yaw), lx = f.hx * Math.cos(f.yaw) - f.hz * Math.sin(f.yaw);
        const p = (f.hurtPow + 0.25) * (f.hurtAt === 'head' ? 1 : -0.8);
        S.vx += lz * p * 9; S.vz -= lx * p * 7; S.vy += (Math.random() - 0.5) * p * 14;
      }
    }
    const steps = Math.max(1, Math.round(dt * 120)), h = dt / steps;
    for (let i = 0; i < steps; i++) {
      S.vx += (-S.px * 190 - S.vx * 15) * h; S.px += S.vx * h; S.vy += (-S.py * 170 - S.vy * 14) * h; S.py += S.vy * h; S.vz += (-S.pz * 190 - S.vz * 15) * h; S.pz += S.vz * h;
      S.vdip += (-S.dip * 260 - S.vdip * 22) * h; S.dip += S.vdip * h;
    }
    // náklon do pohybu
    const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw), sc = f.state === 'idle' ? 1 : 0;
    S.lean += ((f.vx * fx + f.vz * fz) * 0.035 * sc - S.lean) * Math.min(1, dt * 8);
    S.leanS += ((f.vx * fz - f.vz * fx) * 0.03 * sc + turned * -0.6 * sc - S.leanS) * Math.min(1, dt * 8);
    const cur = this.cur, k = 1 - Math.exp(-tg.k * dt), kh = 1 - Math.exp(-tg.k * 0.8 * dt), kt = 1 - Math.exp(-tg.k * 1.15 * dt);
    for (let i = 0; i < C.N; i++) cur[i] += (T[i] - cur[i]) * (i < C.tr ? kt : i >= C.hd && i < C.L ? kh : k);
    this.moveFeet(f, dt, tg.feet);
    root.position.set(f.x, f.y + groundY, f.z);
    root.rotation.set(0, this.yaw, 0);
    this.apply(f);
    if (this.snap) {
      this.snap.t += dt;
      const q = smooth(clamp(this.snap.t / 0.42, 0, 1));
      if (q >= 1) this.snap = null; else {
        this.body.bones.forEach((b, i) => b.quaternion.slerpQuaternions(this.snap!.q[i], q1.copy(b.quaternion), q));
        this.body.bones[0].position.lerpVectors(this.snap.p, t1.copy(this.body.bones[0].position), q);
      }
    }
    void s;
  }

  private home(f: Fighter, i: number, out: THREE.Vector3) {
    const o = i === 0 ? C.fL : C.fR, s = this.body.scale, st = f.state === 'idle' ? this.stance : this.tgt;
    const w = clamp(this.speed / 2.4, 0, 1) * 0.5;
    const x = (st[o] * (1 - w) + (i ? -0.1 : 0.1) * w) * s, z = st[o + 2] * (1 - w) * s;
    const c = Math.cos(f.yaw), n = Math.sin(f.yaw);
    return out.set(f.x + x * c + z * n, 0, f.z - x * n + z * c);
  }
  private feetHome(f: Fighter, now: boolean) { for (const i of [0, 1]) { this.home(f, i, t1); const q = this.feet[i]; q.x = q.tx = t1.x; q.z = q.tz = t1.z; if (now) { q.y = 0.085 * this.body.scale; q.swing = false; q.yaw = f.yaw + this.stance[C.yL + i]; } } }

  /** Plánovač kroků: noha stojí na místě ve světě, dokud se od ní tělo nevzdálí; pak udělá krok. */
  private moveFeet(f: Fighter, dt: number, driven: boolean) {
    const s = this.body.scale, c = Math.cos(f.yaw), n = Math.sin(f.yaw), cur = this.cur;
    if (driven) {
      for (const i of [0, 1]) {
        const o = i === 0 ? C.fL : C.fR, q = this.feet[i];
        const x = cur[o] * s, z = cur[o + 2] * s;
        q.x = f.x + x * c + z * n; q.z = f.z - x * n + z * c; q.y = cur[o + 1] * s; q.yaw = f.yaw + cur[C.yL + i]; q.swing = false;
      }
      return;
    }
    const sp = Math.hypot(f.vx, f.vz);
    const err = [0, 1].map((i) => { this.home(f, i, t1); const q = this.feet[i]; return Math.hypot(t1.x - q.x, t1.z - q.z); });
    const yawErr = [0, 1].map((i) => Math.abs(wrap(f.yaw + this.stance[C.yL + i] - this.feet[i].yaw)));
    for (const i of [0, 1]) {
      const q = this.feet[i], other = this.feet[1 - i];
      if (!q.swing) {
        const lim = (0.1 + Math.min(sp * 0.085, 0.24)) * s;
        const need = err[i] > lim || yawErr[i] > 0.6 || q.y > 0.12 * s;
        if (need && (!other.swing || err[i] > 0.62 * s) && err[i] + yawErr[i] * 0.2 >= (other.swing ? 0 : err[1 - i] + yawErr[1 - i] * 0.2) - 1e-3) {
          q.swing = true; q.t = 0; q.sx = q.x; q.sz = q.z; q.dur = clamp(0.25 - sp * 0.03, 0.14, 0.25);
        }
      }
      if (q.swing) {
        q.t += dt / q.dur;
        this.home(f, i, t1);
        const lead = q.dur * (1 - Math.min(1, q.t)) + Math.min(0.13, 0.3 / Math.max(1, sp)) * 0.9;
        q.tx = t1.x + f.vx * lead; q.tz = t1.z + f.vz * lead;
        const e = smooth(clamp(q.t, 0, 1));
        q.x = q.sx + (q.tx - q.sx) * e; q.z = q.sz + (q.tz - q.sz) * e;
        q.y = (0.085 + Math.sin(clamp(q.t, 0, 1) * Math.PI) * (0.045 + sp * 0.022)) * s;
        q.yaw += wrap(f.yaw + this.stance[C.yL + i] * (1 - Math.min(0.7, sp * 0.25)) - q.yaw) * Math.min(1, dt * 16);
        if (q.t >= 1) { q.swing = false; q.y = 0.085 * s; this.stepped(i, false); }
      }
      // zpět do prostoru postavy
      const o = i === 0 ? C.fL : C.fR, dx = q.x - f.x, dz = q.z - f.z;
      cur[o] = (dx * c - dz * n) / s; cur[o + 2] = (dx * n + dz * c) / s; cur[o + 1] = q.y / s; cur[C.yL + i] = wrap(q.yaw - f.yaw);
      const back = -(cur[o + 2]) * clamp(sp, 0, 1);
      cur[C.pL + i] = q.swing ? 0.35 - q.t * 0.55 : clamp((back - 0.2) * 2.2, 0, 0.8) + (sp < 0.4 ? this.stance[C.pL + i] : 0);
    }
  }

  /** Póza → kosti. */
  apply(f: Fighter) {
    const c = this.cur, S = this.sp, gq = this.gq, gp = this.gp, bones = this.body.bones, J = this.body.joints;
    const hipY = c[1] + S.dip * 0.5;
    gp[0].set(c[0], hipY, c[2]);
    gq[0].setFromEuler(e1.set(c[3] + S.lean * 0.6 + S.px * 0.25, c[4], c[5] - S.leanS * 0.5 + S.pz * 0.25));
    // když noha nedosáhne, pánev klesne
    let drop = 0;
    for (const i of [0, 1]) {
      const o = i ? C.fR : C.fL, th = i ? B.thighR : B.thighL;
      t1.set(J[th][0], J[th][1] - J[0][1], J[th][2]).applyQuaternion(gq[0]).add(gp[0]);
      const dx = c[o] - t1.x, dz = c[o + 2] - t1.z, reach = (THIGH + SHIN) * 0.997, r2 = reach * reach - dx * dx - dz * dz;
      const need = t1.y - (c[o + 1] + Math.sqrt(Math.max(0.05, r2)));
      if (need > drop && c[o + 1] < 0.4) drop = need;
    }
    gp[0].y -= Math.min(drop, 0.35);
    // páteř: ohyb rozdělený mezi bedra a hrudník
    const tx = c[6] + S.lean * 0.6 + S.px, ty = c[7] + S.py * 0.7, tz = c[8] - S.leanS * 0.6 + S.pz;
    q1.setFromEuler(e1.set(tx * 0.5, ty * 0.5, tz * 0.5));
    gq[1].copy(gq[0]).multiply(q1); gq[2].copy(gq[1]).multiply(q1);
    const child = (i: number, p: number) => gp[i].set(J[i][0] - J[p][0], J[i][1] - J[p][1], J[i][2] - J[p][2]).applyQuaternion(gq[p]).add(gp[p]);
    child(1, 0); child(2, 1); child(3, 2);
    // hlava se dívá dopředu bez ohledu na natočení trupu
    const look = clamp(wrap(-(c[4] + ty)), -1.25, 1.25);
    const pitch = -(c[3] + tx) * 0.72 + c[9] + S.px * 0.6, roll = -(c[5] + tz) * 0.6 + c[11] + S.pz * 0.5;
    q1.setFromEuler(e1.set(pitch * 0.45, look * 0.4, roll * 0.4)); gq[3].copy(gq[2]).multiply(q1);
    child(4, 3);
    q1.setFromEuler(e1.set(pitch * 0.55, look * 0.6, roll * 0.6)); gq[4].copy(gq[3]).multiply(q1);
    // ruce: cíl vůči hrudníku
    q2.setFromEuler(e1.set(c[6] + S.lean * 0.6 + S.px, ty, tz)); q3.copy(gq[0]).multiply(q2);
    t2.set(P.CHEST[0], P.CHEST[1], P.CHEST[2]).applyQuaternion(gq[0]).add(gp[0]);
    for (const i of [0, 1]) {
      const o = i ? C.R : C.L, po = i ? C.eR : C.eL, sh = i ? B.armR : B.armL;
      child(sh, 2);
      t1.set(c[o], c[o + 1], c[o + 2]).applyQuaternion(q3).add(t2);
      t3.set(c[po], c[po + 1], c[po + 2]).applyQuaternion(gq[2]);
      this.ik(sh, t1, t3, UPPER, FORE, i ? REST.armR : REST.armL);
      gq[sh + 2].copy(gq[sh + 1]);
      if (i) { q1.setFromAxisAngle(REST.armR.n, c[C.wr]); gq[sh + 2].multiply(q1); }
    }
    for (const i of [0, 1]) {
      const o = i ? C.fR : C.fL, th = i ? B.thighR : B.thighL;
      child(th, 0);
      t1.set(c[o], c[o + 1], c[o + 2]);
      const ky = (c[4] * 0.55 + c[C.yL + i] * 0.45) + c[C.kL + i];
      t3.set(Math.sin(ky), 0.25, Math.cos(ky));
      if (c[o + 1] > 0.5) t3.set(c[C.kL + i], 0.5, 1).applyQuaternion(gq[0]);
      this.ik(th, t1, t3, THIGH, SHIN, REST.leg);
      gq[th + 2].setFromEuler(e1.set(c[C.pL + i], c[C.yL + i], 0));
      const up = clamp((c[o + 1] - 0.3) / 0.35, 0, 1); // zvednutá noha: chodidlo sleduje holeň
      if (up > 0) gq[th + 2].slerp(q2.copy(gq[th + 1]).multiply(q1.setFromAxisAngle(REST.leg.n, clamp(c[C.pL + i], -0.3, 0.85))), up);
    }
    // lokální natočení
    bones[0].position.copy(gp[0]);
    bones[0].quaternion.copy(gq[0]);
    const PAR = Animator.PAR;
    for (let i = 1; i < 17; i++) bones[i].quaternion.copy(q1.copy(gq[PAR[i]]).invert()).multiply(gq[i]);
    void f;
  }
  static PAR = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15];

  private ik(b: number, target: THREE.Vector3, pole: THREE.Vector3, a: number, l: number, rest: { d: THREE.Vector3; n: THREE.Vector3 }) {
    const s = this.gp[b], dir = V1.copy(target).sub(s);
    let d = dir.length();
    dir.divideScalar(d || 1);
    d = clamp(d, Math.abs(a - l) + 0.06, (a + l) * 0.9985);
    const cosA = clamp((a * a + d * d - l * l) / (2 * a * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
    const pp = V2.copy(pole).addScaledVector(dir, -pole.dot(dir));
    if (pp.lengthSq() < 1e-5) pp.set(0, 0, 1).addScaledVector(dir, -dir.z);
    pp.normalize();
    const n = V3.crossVectors(pp, dir).normalize();
    const up = V4.copy(dir).multiplyScalar(cosA).addScaledVector(pp, sinA).normalize();
    const mid = this.gp[b + 1].copy(s).addScaledVector(up, a);
    basisQuat(this.gq[b], rest.d, rest.n, up, n);
    const lo = V5.copy(s).addScaledVector(dir, d).sub(mid).normalize();
    this.gp[b + 2].copy(mid).addScaledVector(lo, l);
    basisQuat(this.gq[b + 1], rest.d, rest.n, lo, n);
  }
}
const V1 = V(), V2 = V(), V3 = V(), V4 = V(), V5 = V();
