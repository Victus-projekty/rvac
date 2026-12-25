// Pohyb postav: kroky s pevně stojícíma nohama, inverzní kinematika, údery, setrvačnost, reakce na rány.
import * as THREE from 'three';
import { B, FORE, SHIN, THIGH, UPPER, type Body } from './body.ts';
import { MOVES, type Move } from './moves.ts';
import type { Fighter } from './game.ts';
import { THINGS } from './things.ts';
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

/** Pružina ve třech osách pro setrvačnost částí těla. */
class Sp3 {
  p = V(); v = V();
  constructor(private k: number, private c: number) {}
  step(h: number) { this.v.addScaledVector(this.p, -this.k * h).multiplyScalar(Math.max(0, 1 - this.c * h)); this.p.addScaledVector(this.v, h); }
}
/** Kam míří právě letící pěst nebo noha (svět) a jak silně se k cíli přitáhne. */
export interface Aim { limb: 'handL' | 'handR' | 'footL' | 'footR'; p: THREE.Vector3; w: number }

interface Foot { x: number; y: number; z: number; sx: number; sz: number; tx: number; tz: number; t: number; dur: number; yaw: number; swing: boolean }

export class Animator {
  body: Body;
  cur: P.Pose;
  stance: P.Pose; guard: P.Pose; alert = 0; // stance je mezi klidným postojem a střehem
  ph = 0; walking = false; runW = 0; gaitT = 0; swing = [false, false]; // společná fáze chůze a běhu, podíl běhu, jak dlouho už cyklus běží
  tgt = new Float32Array(C.N);
  gq: THREE.Quaternion[] = Array.from({ length: 17 }, Q); // natočení kostí v prostoru postavy
  gp: THREE.Vector3[] = Array.from({ length: 17 }, V);
  feet: Foot[] = [0, 1].map(() => ({ x: 0, y: 0.085, z: 0, sx: 0, sz: 0, tx: 0, tz: 0, t: 0, dur: 0.2, yaw: 0, swing: false }));
  yaw = 0; time = Math.random() * 10; speed = 0;
  // pružiny: náklon, otřes, dosednutí
  sp = { px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, dip: 0, vdip: 0, lean: 0, leanS: 0 };
  vel = new Float32Array(C.N);
  part = { chest: new Sp3(150, 11), head: new Sp3(210, 12), hL: new Sp3(170, 12), hR: new Sp3(170, 12), hip: new Sp3(190, 15) };
  lvx = 0; lvz = 0; ax = 0; az = 0; exert = 0; brPh = Math.random() * 6; landedSeen = false; wasDriven = false;
  gait = { sway: 0, roll: 0, yaw: 0, z: 0 };
  look: THREE.Vector3 | null = null; aim: Aim | null = null; lookY = 0; lookP = 0;
  faceUp = true; yawOff = 0; blink = 2; lid = 0; jaw = 0; hp = 1;
  prevW = new Float32Array(45); prevDt = 0; // polohy kloubů v minulém snímku: z nich tělo při pádu převezme rozběh
  hurtSeen = 0; lastState = ''; lastMove: string | null = null; lastT = 0;
  rag: Ragdoll | null = null;
  snap: { q: THREE.Quaternion[]; p: THREE.Vector3; t: number } | null = null;
  onStep: ((x: number, z: number, run: boolean) => void) | null = null;
  init = false; phase: number;
  trailA = V(); trailB = V();

  constructor(body: Body, kind: string) {
    this.body = body;
    this.guard = P.STANCES[kind] ?? P.STANCE;
    this.stance = (kind === 'hero' ? P.RELAX : this.guard).slice(); if (kind !== 'hero') this.alert = 1;
    this.cur = this.stance.slice();
    this.phase = Math.random() * 6.28;
  }

  private mix(o: P.Pose, a: P.Pose, b: P.Pose, t: number) { for (let i = 0; i < C.N; i++) o[i] = a[i] + (b[i] - a[i]) * t; }

  /** Cílová póza podle stavu; vrací rychlost přibližování a zda nohy řídí póza. */
  private target(f: Fighter, dt: number): { k: number; feet: boolean } {
    const T = this.tgt, st = this.stance, s = f.scale;
    const loc = Math.hypot(f.vx, f.vz) / s;
    this.speed += (loc - this.speed) * Math.min(1, dt * 12);
    const breathe = Math.sin(this.brPh) * (1 + this.exert * 1.8), tired = 1 - clamp(this.hp / 0.35, 0, 1);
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
          this.mix(T, i === 0 ? this.armed(f) : beats[i - 1].f ?? beats[i - 1].s, b.w, smooth(q));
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
        if (mv.dash && f.move === 'bCharge' && t >= mv.dash[0] && t < mv.dash[1]) { const v = 6.8 / s, len = Animator.runLen(v), was = this.ph; this.ph = (was + (v * dt) / len) % 1; this.runFeet(T, v, len, was, 1, v * 0.028); return { k: 40, feet: true }; }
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
      case 'air': { // odraz ze špiček, sbalení, natažení nohou k zemi
        if (f.t < 7 && f.vy > 0) this.mix(T, P.JUMP_OFF, P.JUMP_UP, smooth(f.t / 7)); else this.mix(T, P.JUMP_UP, P.JUMP_DN, smooth(clamp(0.5 - f.vy * 0.14, 0, 1)));
        if (f.vy < 0) for (const o of [C.fL, C.fR]) T[o + 1] = 0.085 + (T[o + 1] - 0.085) * clamp(f.y / s / 0.45 - 0.15, 0, 1); // nohy potkají zem přesně při dopadu
        if (f.carry) this.hold(T, f, 1);
        return { k: f.t < 5 ? 34 : 24, feet: true };
      }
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
      case 'pickup': {
        const q = clamp(f.t / Math.max(1, f.dur), 0, 1);
        if (f.carry) { this.mix(T, st, P.PICK, q < 0.4 ? smooth(q / 0.4) : 1 - smooth((q - 0.4) / 0.6)); if (q < 0.4) this.hold(T, f, 0); else this.hold(T, f, smooth((q - 0.4) / 0.6)); } else this.mix(T, st, P.PICK, Math.sin(q * Math.PI));
        return { k: 26, feet: false };
      }
      case 'put': { // odložení: dřep, věc na zem, narovnání
        const q = clamp(f.t / Math.max(1, f.dur), 0, 1);
        this.mix(T, st, P.PICK, q < 0.54 ? smooth(q / 0.54) : 1 - smooth((q - 0.54) / 0.46)); if (f.carry) this.hold(T, f, 1 - smooth(clamp(q / 0.5, 0, 1)));
        return { k: 30, feet: false };
      }
      case 'hurl': {
        const two = this.two, W = two ? P.HURL2_W : P.HURL1_W, Z = two ? P.HURL2_S : P.HURL1_S;
        if (f.t < 8) this.mix(T, this.armed(f), W, smooth(f.t / 8)); else if (f.t < 13) this.mix(T, W, Z, ((f.t - 8) / 5) ** 1.5); else this.mix(T, Z, st, smooth(clamp((f.t - 17) / 16, 0, 1)));
        if (two && f.carry) this.grip(T, f);
        return { k: f.t < 8 ? 30 : 50, feet: true };
      }
      case 'getup': { // ze zad přes posed, z břicha přes vzpor
        const q = clamp(f.t / Math.max(1, f.dur), 0, 1), low = this.faceUp ? P.SIT : P.PRONE;
        if (q < 0.6) this.mix(T, low, P.CROUCH, smooth(clamp((q - 0.26) / 0.3, 0, 1))); else this.mix(T, P.CROUCH, st, smooth((q - 0.6) / 0.4));
        return { k: 20, feet: true };
      }
      case 'ride': T.set(P.RIDE); T[C.hip + 1] += Math.sin(this.time * 38) * 0.004; T[C.tr] += Math.sin(this.time * 3) * 0.03; return { k: 20, feet: true };
      default: break;
    }
    // stoj, chůze, běh
    // běh se do chůze i do zastavení rozplývá podle skutečné rychlosti, ne podle stisku
    const wantRun = f.run || this.runW > 0.02 ? clamp((loc - 2.7) / 1.5, 0, 1) : 0; this.runW += clamp(wantRun - this.runW, -dt * 7, dt * 8); const run = this.runW;
    const walk = clamp(loc / 2.2, 0, 1);
    const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
    const fwd = (f.vx * fx + f.vz * fz) / s;
    const al = this.alert, free = walk * clamp(fwd / 2.4, 0, 1) * (f.hero ? 0.55 : 0.4) * al;
    this.mix(T, st, P.WALK_UP, free);
    // dýchání a houpání v postoji
    const bounce = f.kind === 'hero' || f.kind === 'fast' ? 0.011 : 0.004;
    T[C.hip + 1] += breathe * 0.005 + Math.sin(this.time * 5.4 + this.phase) * bounce * (1 - walk) * al - walk * 0.012 * al;
    T[C.hip] += Math.sin(this.time * 1.3 + this.phase) * 0.014 * (1 - walk);
    T[C.tr] += breathe * 0.016 + tired * 0.13; T[C.hip + 1] -= tired * 0.025; T[C.hd] += tired * 0.08; T[C.L + 1] -= tired * 0.06; T[C.R + 1] -= tired * 0.075; T[C.L + 1] += breathe * 0.008; T[C.R + 1] += Math.sin(this.time * 2.3 + this.phase + 0.7) * 0.008;
    if (f.carry) this.hold(T, f, 1);
    if (al > 0.5) T[C.L + 2] += Math.sin(this.time * 2.7 + this.phase) * 0.014 * (1 - walk); if (al > 0.5) T[C.R + 2] += Math.sin(this.time * 2.7 + 2 + this.phase) * 0.012 * (1 - walk);
    // souvislý krok, když jde za nosem; chůze i běh mají jednu fázi a délku kroku, takže se nohy při rozběhu nepřehodí
    const straight = fwd > loc * (f.carry ? 0.72 : 0.86), facing = Math.abs(wrap(f.wantYaw - f.yaw)) < 0.3, walks = f.hero && al < 0.6 && straight && facing && loc > (this.walking ? 0.3 : 0.5);
    const ahead = fwd > loc * 0.45 || !f.hero; // při obratu nohy drží na místě a tělo se přes ně přetočí
    if ((run > 0.02 && ahead) || walks) {
      if (!this.walking) { this.walking = true; this.gaitT = 0; this.ph = this.cur[C.fL + 2] >= this.cur[C.fR + 2] ? 0.3 : 0.8; } // vykročí noha, která je víc vzadu
      this.gaitT += dt; const gk = this.gaitK, len = Animator.walkLen(loc) * (1 - run) + Animator.runLen(loc) * run, was = this.ph;
      this.ph = (was + (loc * dt) / len) % 1;
      const lead = loc * (2 / (26 * 1.8 * gk)), lat = clamp((f.vx * fz - f.vz * fx) / s / Math.max(0.6, fwd), -0.7, 0.7); // pružiny pózy se zpožďují, chodidla proto míří o kousek napřed
      if (walks || run < 0.98) this.walkFeet(T, loc, len, was, lead, !!f.carry, !!f.weapon, run < 0.5);
      if (run > 0.02) {
        const R = Animator.tmp; R.set(P.RUN_UP); this.runFeet(R, loc, len, was, run, lead);
        if (f.carry) this.hold(R, f, 1); else if (f.weapon) R[C.wr] = 0.2;
        this.mix(T, T, R, smooth(run));
      }
      for (const o of [C.fL, C.fR]) T[o] += (T[o + 2] - lead) * lat; // krok míří tam, kam se tělo opravdu pohybuje
      return { k: 26, feet: true };
    }
    this.walking = false;
    if (run > 0.02) this.mix(T, T, P.RUN_UP, run * 0.7);
    return { k: 16, feet: false };
  }
  /** Chodidla v cyklu sledují cíl těsněji než zbytek těla; tuhost naběhne až po vykročení. */
  private get gaitK() { return 1 + 1.6 * smooth(clamp(this.gaitT / 0.18, 0, 1)); }
  static walkLen = (v: number) => clamp(0.36 + v * 0.17, 0.4, 0.8) * 2;
  static runLen = (v: number) => 1.55 + v * 0.17;
  two = false;
  /** Výchozí postoj úderu: s věcí v rukou se začíná z nosné polohy, ne od pasu. */
  private armed(f: Fighter): P.Pose { if (!f.carry) return this.stance; Animator.tmp.set(this.stance); this.hold(Animator.tmp, f, 1); return Animator.tmp; }
  /** Ruce drží velkou věc; k = 0 dole na zemi, 1 v nosné poloze. */
  private hold(T: P.Pose, f: Fighter, k: number) {
    const src = THINGS[f.carry!.kind].over ? P.CARRY_UP : P.CARRY_LOW;
    for (let i = C.L; i < C.fL; i++) T[i] += (src[i] - T[i]) * k;
    if (THINGS[f.carry!.kind].heavy) T[C.tr] -= 0.05 * k;
    this.grip(T, f);
  }
  private grip(T: P.Pose, f: Fighter) { const w = THINGS[f.carry!.kind].w; T[C.L] = w; T[C.R] = -w; }

  /** Chůze: pata došlápne, váha se převalí přes chodidlo, špička se odrazí; pánev a ramena jdou proti sobě. */
  private walkFeet(T: P.Pose, speed: number, stride: number, prev: number, lead: number, carry: boolean, armed: boolean, sound: boolean) {
    const duty = 0.6, A = (stride * duty) / 2, TAU = Math.PI * 2;
    for (const i of [0, 1]) {
      const o = i ? C.fR : C.fL, p = (this.ph + i * 0.5) % 1, pp = (prev + i * 0.5) % 1, sg = i ? -1 : 1;
      if (pp > p && sound) this.stepped(i, false);
      T[o] = sg * 0.082; T[C.yL + i] = sg * 0.1; T[C.kL + i] = 0; this.swing[i] = p >= duty;
      if (p < duty) {
        const q = p / duty; T[o + 2] = A - 2 * A * q + lead; T[o + 1] = 0.085;
        T[C.pL + i] = q < 0.16 ? -0.3 * (1 - q / 0.16) : q > 0.58 ? 0.72 * ((q - 0.58) / 0.42) ** 1.4 : 0;
      } else {
        const q = (p - duty) / (1 - duty), v = (2 * A * (1 - duty)) / duty; // navazuje na rychlost stojné nohy, ať pohyb necukne
        const h1 = q * (1 - q) * (1 - q), h2 = q * q * (q - 1), s = smooth(q);
        T[o + 2] = -A + 2 * A * s - v * h1 - v * h2 + lead;
        T[o + 1] = 0.085 + Math.sin(Math.PI * Math.min(1, q * 1.12)) * 0.05 + Math.sin(Math.PI * Math.min(1, q * 1.7)) * 0.05;
        T[C.pL + i] = q < 0.55 ? 0.72 * (1 - smooth(q / 0.55)) - 0.12 * smooth(q / 0.55) : -0.12 - 0.18 * smooth((q - 0.55) / 0.45);
      }
    }
    const amp = clamp(speed / 1.8, 0.35, 1.15), c = Math.cos(this.ph * TAU), m = Math.cos((this.ph - duty / 2) * TAU), b = Math.cos((this.ph - duty / 2) * TAU * 2);
    T[C.hip + 1] += (b * 0.017 - 0.014) * amp; T[C.hip] += m * 0.022;
    T[C.hr + 1] -= c * 0.1 * amp; T[C.hr + 2] += m * 0.03 * amp;
    T[C.tr + 1] += c * 0.2 * amp; T[C.tr + 2] -= m * 0.035 * amp; T[C.tr] += 0.02;
    if (carry) return;
    for (const [o, s] of [[C.L, -1], [C.R, 1]] as const) { // ruka jde proti noze, vpředu se loket lehce pokrčí
      const w = c * s * amp * (armed && o === C.R ? 0.45 : 1);
      T[o + 2] += w * 0.19 + 0.02; T[o + 1] += Math.max(0, w) * 0.07 + Math.max(0, -w) * 0.03; T[o] -= (o === C.L ? 1 : -1) * Math.max(0, w) * 0.05;
    }
  }
  static tmp = new Float32Array(C.N);

  /** Běžecký cyklus: opěrná noha se v prostoru postavy vrací přesně rychlostí běhu, takže neklouže. */
  private runFeet(T: P.Pose, speed: number, stride: number, prev: number, w: number, lead: number) {
    void speed; const duty = 0.34, A = (stride * duty) / 2, v = ((2 * A * (1 - duty)) / duty) * 0.8;
    for (const i of [0, 1]) {
      const o = i === 0 ? C.fL : C.fR, p = (this.ph + i * 0.5) % 1, pp = (prev + i * 0.5) % 1;
      if (pp > p && w >= 0.5) this.stepped(i, true);
      T[o] = i === 0 ? 0.07 : -0.07;
      if (p < duty) { const q = p / duty; T[o + 2] = A - 2 * A * q + lead; T[o + 1] = 0.085 + Math.max(0, q - 0.75) * 0.12; T[C.pL + i] = -0.12 + 0.95 * q * q; } else { // noha se skrčí dozadu, švihne dopředu a před došlapem se už vrací
        const q = (p - duty) / (1 - duty), h1 = q * (1 - q) * (1 - q), h2 = q * q * (q - 1);
        T[o + 2] = -A + 2 * A * smooth(q) - v * h1 - v * h2 + lead;
        T[o + 1] = 0.115 - 0.03 * q + Math.sin(q * Math.PI) ** 0.8 * (q < 0.5 ? 0.42 : 0.34); T[C.pL + i] = 0.95 - 1.07 * smooth(q);
      }
      T[C.yL + i] = 0; T[C.kL + i] = 0;
    }
    const c = Math.cos(this.ph * Math.PI * 2 - duty * Math.PI), s2 = Math.sin(this.ph * Math.PI * 4 - 0.6);
    T[C.hip + 1] += s2 * 0.032; T[C.hr + 1] = -c * 0.16; T[C.tr + 1] = c * 0.42; T[C.hr + 2] = c * 0.04;
    T[C.L + 2] -= c * 0.24; T[C.R + 2] += c * 0.24; T[C.L + 1] -= c * 0.1; T[C.R + 1] += c * 0.1; T[C.L] -= Math.max(0, -c) * 0.1; T[C.R] += Math.max(0, c) * 0.1;
  }
  private stepped(i: number, run: boolean) { const f = this.feet[i]; this.sp.vdip -= run ? 0.25 : 0.08; this.onStep?.(f.x, f.z, run); }

  update(f: Fighter, dt: number, groundY = 0) {
    this.time += dt; this.brPh += dt * (2.1 + this.exert * 2.6);
    this.hp = f.hp / Math.max(1, f.maxHp);
    if (f.carry) this.two = true; else if (f.weapon) this.two = false;
    if (f.hero) { // klid ↔ střeh
      const want = f.alert > 0 ? 1 : 0; this.alert += clamp(want - this.alert, -dt * 1.9, dt * 5);
      this.mix(this.stance, P.RELAX, this.guard, smooth(this.alert)); if (f.weapon) this.stance[C.wr] = -1.15 + this.alert * 0.9;
    }
    const busy = f.state === 'attack' || f.state === 'hurt' || f.state === 'dodge' || (f.run && this.speed > 3);
    this.exert = clamp(this.exert + dt * (busy ? 0.3 : -0.09), 0, 1);
    const root = this.body.root, s = this.body.scale;
    const limp = f.state === 'fly' || f.state === 'down' || f.state === 'dead';
    if (!this.init) { this.init = true; this.yaw = f.yaw; this.feetHome(f, true); }
    if (limp) {
      if (!this.rag) { this.apply(f); this.rag = new Ragdoll(this, f, this.prevW, this.prevDt); }
      this.rag.step(f, dt);
      this.rag.write(this, f);
      this.face(f, dt, true); this.finish(dt);
      this.lastState = f.state; this.snap = null; this.hurtSeen = f.hurtN;
      return;
    }
    if (this.rag) { // z ragdollu zpátky do animace: plynulé prolnutí kostí
      this.yaw = f.yaw;
      root.position.set(f.x, f.y + groundY, f.z); root.rotation.y = this.yaw;
      const lie = this.rag.lying(); this.faceUp = lie.up;
      this.yawOff = f.state === 'getup' ? wrap(lie.yaw - f.yaw) : 0;
      this.snap = this.rag.snapshot(this, f, f.yaw + this.yawOff);
      this.rag = null; this.cur.set(f.state === 'getup' ? (lie.up ? P.SIT : P.PRONE) : this.stance); this.vel.fill(0); this.feetHome(f, true);
    }
    // přechod mezi stavy: otočky srovnat na základní úhel
    if (f.state !== 'idle' && f.state !== 'dodge') this.runW = Math.max(0, this.runW - dt * 5); if (f.state !== 'idle') this.walking = false;
    if (f.state !== this.lastState || f.move !== this.lastMove || f.t < this.lastT) {
      for (const c of [C.hr + 1, C.yL, C.yR]) { const w = wrap(this.cur[c]); this.cur[c] = w; }
      if (this.lastState === 'air' || (this.lastState === 'attack' && this.feet.some((q) => q.y > 0.3))) if (f.state === 'idle' || (this.lastState === 'air' && f.y <= 0)) { // dopad: nohy už stojí, kolena a trup pohltí náraz
        this.sp.vdip -= 3.4; this.part.chest.v.x += 2.2; this.part.head.v.x += 1.6; for (const q of [this.part.hL, this.part.hR]) q.v.y -= 1.1;
        for (const q of this.feet) if (q.y < 0.26 * s) { q.y = 0.085 * s; q.swing = false; }
      }
      this.lastState = f.state; this.lastMove = f.move;
    }
    this.lastT = f.t;
    const turned = wrap(f.yaw - this.yaw);
    this.yaw = f.yaw;
    if (Math.abs(turned) > 0.3) this.yawOff = wrap(this.yawOff - turned); // prudké otočení k soupeři: tělo se dotočí během pár snímků
    const tg = this.target(f, dt);
    const T = this.tgt;
    // náraz: hrudník a hlava odletí po směru rány a pružně se vrátí
    const S = this.sp;
    if (f.hurtN !== this.hurtSeen) {
      this.hurtSeen = f.hurtN;
      if (f.flash > 0) {
        const lz = f.hx * Math.sin(f.yaw) + f.hz * Math.cos(f.yaw), lx = f.hx * Math.cos(f.yaw) - f.hz * Math.sin(f.yaw);
        const pw = f.hurtPow + 0.3, tw = (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 0.6), A = this.part, head = f.hurtAt === 'head';
        // zasažená část vystřelí první, zbytek těla se za ní zpozdí a dožene ji
        A.head.v.x += lz * pw * (head ? 15 : -7); A.head.v.z -= lx * pw * (head ? 12 : 4); A.head.v.y += tw * pw * (head ? 13 : 3);
        A.chest.v.x += lz * pw * (head ? 4.5 : f.hurtAt === 'legs' ? -3 : -8); A.chest.v.z -= lx * pw * 5; A.chest.v.y += tw * pw * (head ? 6 : 4);
        A.hip.v.z += lz * pw * (head ? 0.5 : 1.5); A.hip.v.x += lx * pw * 1.1; A.hip.v.y -= pw * (head ? 0.25 : 0.7);
        for (const [q, sg] of [[A.hL, 1], [A.hR, -1]] as const) { q.v.x += (-lx * 1.6 + sg * 0.9 * (0.6 + Math.random() * 0.7)) * pw; q.v.y += (head ? 0.9 : -0.8) * pw * (0.6 + Math.random() * 0.7); q.v.z += -lz * pw * (head ? 1.7 : 0.8); }
      }
    }
    // náraz vlastní rány zpátky do ramene
    if (f.state === 'attack' && f.landed && !this.landedSeen) { const mv = MOVES[f.move!] as Move, w = mv.heavy ? 1 : 0.55, A = this.part; A.chest.v.x -= 1.6 * w; A.head.v.x += 2 * w; if (mv.limb === 'handL') A.hL.v.z -= 2.4 * w; else if (mv.limb === 'handR' || mv.limb === 'weapon') A.hR.v.z -= 2.4 * w; else A.hip.v.z -= 0.9 * w; }
    this.landedSeen = f.state === 'attack' && f.landed;
    // zrychlení těla: hlava, hrudník a ruce zaostávají
    if (dt > 1e-4) {
      const cy = Math.cos(f.yaw), sy = Math.sin(f.yaw), vz = f.vx * sy + f.vz * cy, vx = f.vx * cy - f.vz * sy;
      const dvx = clamp(vx - this.lvx, -2.5, 2.5), dvz = clamp(vz - this.lvz, -2.5, 2.5), A = this.part; this.lvx = vx; this.lvz = vz;
      A.chest.v.x -= dvz * 0.5; A.chest.v.z += dvx * 0.45; A.head.v.x -= dvz * 0.7; A.head.v.z += dvx * 0.6;
      for (const q of [A.hL, A.hR]) { q.v.x -= dvx * 0.2; q.v.z -= dvz * 0.24; }
      const a = 1 - Math.exp(-9 * dt); this.ax += (dvx / dt - this.ax) * a; this.az += (dvz / dt - this.az) * a;
    }
    const steps = Math.max(1, Math.ceil(dt * 240)), h = dt / steps;
    for (let i = 0; i < steps; i++) {
      S.vx += (-S.px * 190 - S.vx * 15) * h; S.px += S.vx * h; S.vy += (-S.py * 170 - S.vy * 14) * h; S.py += S.vy * h; S.vz += (-S.pz * 190 - S.vz * 15) * h; S.pz += S.vz * h;
      for (const q of Object.values(this.part)) q.step(h);
      S.vdip += (-S.dip * 260 - S.vdip * 22) * h; S.dip += S.vdip * h;
    }
    // náklon do pohybu
    const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw), sc = f.state === 'idle' ? 1 : 0;
    S.lean += (((f.vx * fx + f.vz * fz) * 0.026 + clamp(this.az, -14, 14) * 0.011) * sc - S.lean) * Math.min(1, dt * 8);
    S.leanS += (((f.vx * fz - f.vz * fx) * 0.022 + clamp(this.ax, -14, 14) * 0.009) * sc + turned * -0.6 * sc - S.leanS) * Math.min(1, dt * 8);
    // každá část pózy je pružina: rozjede se, lehce přejede a dosedne
    const gk = this.walking ? this.gaitK : 1, cur = this.cur, vel = this.vel, n2 = Math.max(1, Math.ceil(dt / 0.0035)), h2 = dt / n2;
    for (let i = 0; i < C.N; i++) {
      const hit = tg.k > 50 ? 0.82 : 1, w = tg.k * (i < C.tr ? 1.75 * hit : i < C.hd ? 1.7 * hit : i < C.L ? 1.35 : i < C.eL ? 1.75 : i >= C.fL && i < C.yL ? 1.8 * gk : 1.8), z = i < C.tr ? 0.86 : i < C.L ? 0.74 : i < C.eL ? 0.76 : 1;
      const vm = i < 3 ? 5.5 : i === 4 ? 1e3 : i < C.hd ? 13 : i < C.L ? 16 : 1e3; let x = cur[i], v = vel[i]; // trup a hlava mají strop rychlosti, ať sebou neškubnou
      for (let s2 = 0; s2 < n2; s2++) { v += (w * w * (T[i] - x) - 2 * z * w * v) * h2; v = v > vm ? vm : v < -vm ? -vm : v; x += v * h2; }
      cur[i] = x; vel[i] = v;
    }
    if (f.state === 'getup') this.yawOff *= Math.exp(-dt * (f.t < f.dur * 0.3 ? 1 : 9)); else this.yawOff *= Math.exp(-dt * 21);
    this.moveFeet(f, dt, !tg.feet ? 0 : (f.state === 'attack' && Math.hypot(f.vx, f.vz) < 3.2 && f.y < 0.02) || f.state === 'grab' || f.state === 'throw' || f.state === 'taunt' ? 1 : 2);
    this.pickLook(f, dt);
    { // natažení za ranou nabíhá i mizí plynule, i když soupeř mezitím odletí
      const n = this.aim, s2 = this.aimS; if (n) { if (s2.w < 0.02 || s2.limb !== n.limb) { s2.p.copy(n.p); s2.w = s2.limb === n.limb ? s2.w : 0; } else s2.p.lerp(n.p, Math.min(1, dt * 30)); s2.limb = n.limb; }
      s2.w += clamp((n ? n.w : 0) - s2.w, -dt * 9, dt * 17);
      const d = Math.hypot(s2.p.x - f.x, s2.p.z - f.z) / this.body.scale, want = clamp(d - (s2.limb.startsWith('foot') ? 1.08 : 0.88), 0, 0.32) * s2.w;
      this.reach += clamp(want - this.reach, -dt * 3.2, dt * 5);
    }
    root.position.set(f.x, f.y + groundY, f.z);
    root.rotation.set(0, this.yaw + this.yawOff, 0);
    this.apply(f);
    if (this.snap) {
      this.snap.t += dt;
      const q = smooth(clamp(this.snap.t / 0.34, 0, 1));
      if (q >= 1) this.snap = null; else {
        this.body.bones.forEach((b, i) => b.quaternion.slerpQuaternions(this.snap!.q[i], q1.copy(b.quaternion), q));
        this.body.bones[0].position.lerpVectors(this.snap.p, t1.copy(this.body.bones[0].position), q);
      }
    }
    void s;
    this.face(f, dt, false); this.finish(dt);
  }

  /** Světové matice, volné části oblečení, ohnutí kloubů pro záhyby látky. */
  private finish(dt: number) {
    const bones = this.body.bones, U = this.body.U, w = this.prevW;
    const root = this.body.root; root.updateMatrixWorld(true);
    if (this.lastState === 'getup' || this.snap) { // při vstávání se nic nezaboří do země
      let low = 0; for (const [i, r] of [[B.handL, 0.05], [B.handR, 0.05], [B.footL, 0.07], [B.footR, 0.07], [B.shinL, 0.07], [B.shinR, 0.07], [B.hips, 0.12]] as const) low = Math.max(low, r * this.body.scale - bones[i].matrixWorld.elements[13]);
      if (low > 0) { root.position.y += Math.min(low, 0.4); root.updateMatrixWorld(true); }
    }
    this.body.soft.step(dt);
    const ang = (i: number) => clamp((2 * Math.acos(Math.min(1, Math.abs(bones[i].quaternion.w)))) / 2.1, 0, 1);
    U.uBend.value.set(ang(B.foreL), ang(B.foreR), ang(B.shinL), ang(B.shinR));
    const q = bones[B.spine].quaternion, q4 = bones[B.chest].quaternion;
    U.uWaist.value.set(clamp((q.x + q4.x) * 2.2, 0, 1), clamp((q.y + q4.y) * 2, -1, 1));
    U.uSweat.value += (0.25 + this.exert * 0.75 - U.uSweat.value) * Math.min(1, dt * 0.8);
    if (dt > 1e-4) { Ragdoll.sample(this.body, w); this.prevDt = dt; }
  }
  /** Mrkání, bolest, křik a výdech při úderu. */
  private face(f: Fighter, dt: number, limp: boolean) {
    this.blink -= dt; if (this.blink < -0.13) this.blink = 1.4 + Math.random() * 3.6;
    const out = limp && (f.state === 'dead' || f.hp <= 0 || f.state === 'down'), hurt = f.state === 'hurt' || f.state === 'fly', atk = f.state === 'attack' && f.move ? (MOVES[f.move] as Move) : null;
    const strike = atk ? atk.hits.some(([p, z]) => f.t > p - 5 && f.t < z + 7) : false;
    const L = out ? 1 : hurt ? 0.8 : f.state === 'dizzy' ? 0.5 : strike ? 0.32 : this.blink < 0 ? 1 : 0.12 + this.exert * 0.12;
    const Jw = out ? 0.3 : f.state === 'taunt' && !f.hero ? 1 : hurt ? 0.75 : strike ? (atk!.heavy ? 0.65 : 0.3) : 0.04 + Math.max(0, Math.sin(this.brPh)) * this.exert * 0.32;
    this.lid += (L - this.lid) * Math.min(1, dt * 26); this.jaw += (Jw - this.jaw) * Math.min(1, dt * 20);
    for (const l of this.body.lids) l.rotation.x = -0.42 + this.lid * 1.5;
    for (const e of this.body.eyes) { e.rotation.y = clamp(this.lookY * 0.35, -0.4, 0.4); e.rotation.x = clamp(this.lookP * 0.3, -0.25, 0.25); }
    this.body.bones[B.jaw].rotation.x = this.jaw * 0.34;
  }
  /** Oči a hlava sledují soupeře. */
  private pickLook(f: Fighter, dt: number) {
    let y = 0, p = 0;
    if (this.look && f.state !== 'dizzy' && f.state !== 'getup') {
      const dx = this.look.x - f.x, dz = this.look.z - f.z, d = Math.hypot(dx, dz);
      y = wrap(Math.atan2(dx, dz) - f.yaw); if (Math.abs(y) > 2.1) y = 0; y = clamp(y, -1.15, 1.15);
      p = clamp(Math.atan2(1.6 * this.body.scale - this.look.y, Math.max(0.5, d)), -0.5, 0.6);
    }
    const a = 1 - Math.exp(-dt * 9); this.lookY += (y - this.lookY) * a; this.lookP += (p - this.lookP) * a;
  }

  private home(f: Fighter, i: number, out: THREE.Vector3) {
    const o = i === 0 ? C.fL : C.fR, s = this.body.scale, st = f.state === 'idle' ? this.stance : this.tgt;
    const w = clamp(this.speed / 2.4, 0, 1) * 0.5;
    const x = (st[o] * (1 - w) + (i ? -0.1 : 0.1) * w) * s, z = st[o + 2] * (1 - w) * s;
    const c = Math.cos((this.yaw + this.yawOff)), n = Math.sin((this.yaw + this.yawOff));
    return out.set(f.x + x * c + z * n, 0, f.z - x * n + z * c);
  }
  private feetHome(f: Fighter, now: boolean) { for (const i of [0, 1]) { this.home(f, i, t1); const q = this.feet[i]; q.x = q.tx = t1.x; q.z = q.tz = t1.z; if (now) { q.y = 0.085 * this.body.scale; q.swing = false; q.yaw = (this.yaw + this.yawOff) + this.stance[C.yL + i]; } } }

  /** Plánovač kroků: noha stojí na místě ve světě, dokud se od ní tělo nevzdálí; pak udělá krok. */
  private moveFeet(f: Fighter, dt: number, mode: 0 | 1 | 2) { // 0 plánovač kroků, 1 póza s pevným došlapem, 2 přímo póza
    const s = this.body.scale, c = Math.cos((this.yaw + this.yawOff)), n = Math.sin((this.yaw + this.yawOff)), cur = this.cur, T = this.tgt, g = this.gait;
    const back = (i: number, q: Foot) => { const o = i === 0 ? C.fL : C.fR, dx = q.x - f.x, dz = q.z - f.z; cur[o] = (dx * c - dz * n) / s; cur[o + 2] = (dx * n + dz * c) / s; cur[o + 1] = q.y / s; cur[C.yL + i] = q.yaw - (this.yaw + this.yawOff) - Math.round((q.yaw - (this.yaw + this.yawOff) - cur[C.yL + i]) / (Math.PI * 2)) * Math.PI * 2; for (let k = 0; k < 3; k++) this.vel[o + k] = 0; };
    const settle = (sway: number, roll: number, yaw: number, z: number, r = 9) => { const a = 1 - Math.exp(-dt * r); g.sway += (sway - g.sway) * a; g.roll += (roll - g.roll) * a; g.yaw += (yaw - g.yaw) * a; g.z += (z - g.z) * a; };
    if (mode) {
      settle(0, 0, 0, 0, 14);
      for (const i of [0, 1]) {
        const o = i === 0 ? C.fL : C.fR, q = this.feet[i], other = this.feet[1 - i];
        if (mode === 1 && T[o + 1] < 0.13 && q.y < 0.15 * s) { // stojná noha drží na místě, jinam se dostane jen krokem
          const x = T[o] * s, z = T[o + 2] * s, wx = f.x + x * c + z * n, wz = f.z - x * n + z * c, e = Math.hypot(wx - q.x, wz - q.z), wy = (this.yaw + this.yawOff) + T[C.yL + i];
          if (!q.swing && e > 0.075 * s && (!other.swing || e > 0.3)) { q.swing = true; q.t = 0; q.sx = q.x; q.sz = q.z; q.dur = clamp(0.07 + e * 0.13, 0.08, 0.17); }
          if (q.swing) {
            q.t = Math.min(1, q.t + dt / q.dur); const k = smooth(q.t);
            q.x = q.sx + (wx - q.sx) * k; q.z = q.sz + (wz - q.sz) * k; q.y = (T[o + 1] + Math.sin(q.t * Math.PI) * Math.min(0.07, 0.02 + e * 0.12)) * s;
            if (q.t >= 1) { q.swing = false; this.stepped(i, false); }
          } else q.y += (T[o + 1] * s - q.y) * Math.min(1, dt * 24);
          q.yaw += (wy - Math.round((wy - q.yaw) / (Math.PI * 2)) * Math.PI * 2 - q.yaw) * Math.min(1, dt * 20); // pata se dotočí na špičce
          back(i, q); continue;
        }
        const x = cur[o] * s, z = cur[o + 2] * s;
        q.x = f.x + x * c + z * n; q.z = f.z - x * n + z * c; q.y = cur[o + 1] * s; q.yaw = (this.yaw + this.yawOff) + cur[C.yL + i]; q.swing = this.walking && this.swing[i]; if (q.swing) { q.t = 0.35; q.dur = 0.22; q.sx = q.x; q.sz = q.z; }
      }
      return;
    }
    const sp = Math.hypot(f.vx, f.vz);
    const err = [0, 1].map((i) => { this.home(f, i, t1); const q = this.feet[i]; return Math.hypot(t1.x - q.x, t1.z - q.z); });
    const yawErr = [0, 1].map((i) => Math.abs(wrap((this.yaw + this.yawOff) + this.stance[C.yL + i] - this.feet[i].yaw)));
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
        q.y += ((0.085 + Math.sin(clamp(q.t, 0, 1) * Math.PI) * (0.045 + sp * 0.022)) * s - q.y) * Math.min(1, dt * 40);
        q.yaw += wrap((this.yaw + this.yawOff) + this.stance[C.yL + i] * (1 - Math.min(0.7, sp * 0.25)) - q.yaw) * Math.min(1, dt * 16);
        if (q.t >= 1) { q.swing = false; q.y = 0.085 * s; this.stepped(i, false); }
      }
      // zpět do prostoru postavy
      const o = i === 0 ? C.fL : C.fR, dx = q.x - f.x, dz = q.z - f.z;
      cur[o] = (dx * c - dz * n) / s; cur[o + 2] = (dx * n + dz * c) / s; cur[o + 1] = q.y / s; cur[C.yL + i] = wrap(q.yaw - (this.yaw + this.yawOff));
      this.vel[o] = this.vel[o + 1] = this.vel[o + 2] = 0;
      const back = -(cur[o + 2]) * clamp(sp, 0, 1);
      cur[C.pL + i] = q.swing ? 0.35 - q.t * 0.55 : clamp((back - 0.2) * 2.2, 0, 0.8) + (sp < 0.4 ? this.stance[C.pL + i] : 0);
    }
    // váha přechází nad stojnou nohu, pánev jde za krokem, ramena a ruce proti ní
    const [l, r] = this.feet, mv = clamp(sp / 1.6, 0, 1), dz = cur[C.fL + 2] - cur[C.fR + 2] - (this.stance[C.fL + 2] - this.stance[C.fR + 2]) * (1 - mv * 0.5);
    const up = l.swing && !r.swing ? 1 : r.swing && !l.swing ? -1 : 0;
    settle(-up * 0.034, -up * 0.05 * (0.4 + mv * 0.6), clamp(-dz * 0.42, -0.3, 0.3) * mv, clamp(dz, -0.6, 0.6) * mv, 13);
  }

  /** Póza → kosti. */
  apply(f: Fighter) {
    const c = this.cur, S = this.sp, gq = this.gq, gp = this.gp, bones = this.body.bones, J = this.body.joints;
    const G = this.gait, A = this.part;
    const hipY = c[1] + S.dip * 0.5 + clamp(A.hip.p.y, -0.12, 0.05) - Math.abs(G.z) * 0.035;
    gp[0].set(c[0] + G.sway + clamp(A.hip.p.x, -0.12, 0.12), hipY, c[2] + clamp(A.hip.p.z, -0.16, 0.12));
    gq[0].setFromEuler(e1.set(c[3] + S.lean * 0.6 + S.px * 0.25, c[4] + G.yaw, c[5] - S.leanS * 0.5 + S.pz * 0.25 + G.roll));
    // na dálku se tělo za ranou natáhne
    gp[0].z += this.reach;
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
    const cp = A.chest.p, tx = c[6] + S.lean * 0.6 + clamp(cp.x, -0.65, 0.75), ty = c[7] + clamp(cp.y, -0.6, 0.6) - G.yaw * 1.7, tz = c[8] - S.leanS * 0.6 + clamp(cp.z, -0.5, 0.5) - G.roll * 1.5;
    q1.setFromEuler(e1.set(tx * 0.5, ty * 0.5, tz * 0.5));
    gq[1].copy(gq[0]).multiply(q1); gq[2].copy(gq[1]).multiply(q1);
    const child = (i: number, p: number) => gp[i].set(J[i][0] - J[p][0], J[i][1] - J[p][1], J[i][2] - J[p][2]).applyQuaternion(gq[p]).add(gp[p]);
    child(1, 0); child(2, 1); child(3, 2);
    // hlava se dívá dopředu bez ohledu na natočení trupu
    const look = clamp(wrap(this.lookY - (c[4] + G.yaw + ty)), -1.3, 1.3), hs = A.head.p;
    const pitch = -(c[3] + tx) * 0.72 + c[9] + this.lookP * 0.6 + clamp(hs.x, -0.7, 0.6), roll = -(c[5] + tz) * 0.6 + c[11] + clamp(hs.z, -0.6, 0.6), hy = clamp(hs.y, -0.8, 0.8);
    q1.setFromEuler(e1.set(pitch * 0.45, look * 0.4 + hy * 0.4, roll * 0.4)); gq[3].copy(gq[2]).multiply(q1);
    child(4, 3);
    q1.setFromEuler(e1.set(pitch * 0.55, look * 0.6 + hy * 0.6, roll * 0.6)); gq[4].copy(gq[3]).multiply(q1);
    // ruce: cíl vůči hrudníku
    q2.setFromEuler(e1.set(tx, ty, tz)); q3.copy(gq[0]).multiply(q2);
    t2.set(P.CHEST[0], P.CHEST[1], P.CHEST[2]).applyQuaternion(gq[0]).add(gp[0]);
    for (const i of [0, 1]) {
      const o = i ? C.R : C.L, po = i ? C.eR : C.eL, sh = i ? B.armR : B.armL;
      child(sh, 2);
      const hs2 = i ? A.hR.p : A.hL.p, arm = -G.z * 0.34 * (i ? -1 : 1);
      t1.set(c[o] + clamp(hs2.x, -0.3, 0.3), c[o + 1] + clamp(hs2.y, -0.25, 0.3), c[o + 2] + clamp(hs2.z, -0.35, 0.3) + arm).applyQuaternion(q3).add(t2);
      this.pull(f, i ? 'handR' : 'handL', t1);
      // lopatka: rameno jde za rukou nahoru a dopředu
      t3.copy(t1).sub(gp[sh]).applyQuaternion(q1.copy(gq[2]).invert()); const dl = t3.length() || 1, far = clamp((dl - 0.25) / 0.3, 0, 1);
      const o2 = this.shOff[i].set((i ? 1 : -1) * 0.018 * Math.max(0, t3.z / dl) * far, 0.034 * clamp(t3.y / dl + 0.15, -0.3, 1) * far, 0.05 * clamp(t3.z / dl, -0.5, 1) * far);
      gp[sh].add(t3.copy(o2).applyQuaternion(gq[2])); bones[sh].position.set(J[sh][0] - J[2][0] + o2.x, J[sh][1] - J[2][1] + o2.y, J[sh][2] - J[2][2] + o2.z);
      t3.set(c[po], c[po + 1], c[po + 2]).applyQuaternion(gq[2]);
      this.ik(sh, t1, t3, UPPER, FORE, i ? REST.armR : REST.armL);
      gq[sh + 2].copy(gq[sh + 1]);
      if (i) { q1.setFromAxisAngle(REST.armR.n, c[C.wr]); gq[sh + 2].multiply(q1); }
    }
    for (const i of [0, 1]) {
      const o = i ? C.fR : C.fL, th = i ? B.thighR : B.thighL;
      child(th, 0);
      // zvednutá pata: noha se opírá o špičku, kotník jde nahoru
      const pt = c[C.pL + i], onG = clamp((0.2 - c[o + 1]) / 0.1, 0, 1), sy = c[C.yL + i];
      t1.set(c[o], c[o + 1] + (pt > 0 ? Math.sin(pt) * 0.125 - (1 - Math.cos(pt)) * 0.06 : -Math.sin(pt) * 0.05) * onG, c[o + 2]);
      this.pull(f, i ? 'footR' : 'footL', t1);
      if (pt > 0) { const bk = (1 - Math.cos(pt)) * 0.12 * onG; t1.x += Math.sin(sy) * bk; t1.z += Math.cos(sy) * bk; }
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
  shOff = [V(), V()]; reach = 0; aimS: Aim = { limb: 'handR', p: V(), w: 0 };
  /** Přitáhne letící končetinu k místu zásahu, ať rána opravdu dosedne. */
  private pull(f: Fighter, limb: Aim['limb'], t: THREE.Vector3) {
    const a = this.aimS; if (a.limb !== limb || a.w <= 0.001) return;
    const s = this.body.scale, dx = a.p.x - f.x, dz = a.p.z - f.z, c = Math.cos(this.yaw + this.yawOff), n = Math.sin(this.yaw + this.yawOff);
    V1.set((dx * c - dz * n) / s, (a.p.y - f.y) / s, (dx * n + dz * c) / s).sub(t);
    if (V1.length() > 0.5) V1.setLength(0.5); t.addScaledVector(V1, a.w);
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
