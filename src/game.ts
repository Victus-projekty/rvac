// Rváč – pravidla hry. Čistá logika bez kreslení: stejná běží v prohlížeči i u testovacího robota.
import { MOVES, type Move, type MoveId } from './moves.ts';
import { THINGS, type Big, type Loose, type Thing } from './things.ts';
import { ENEMIES, STAGES, type EnemyDef, type EnemyKind, type PickupKind, type PropKind, type Stage, type Weapon } from './stages.ts';

export const DT = 1 / 60, ZMIN = -1.75, ZMAX = 1.75, HALF = 5.2, GRAV = 17;
export type State =
  | 'idle' | 'attack' | 'air' | 'dodge' | 'block' | 'hurt' | 'dizzy' | 'grab' | 'grabbed' | 'throw'
  | 'fly' | 'down' | 'getup' | 'dead' | 'ride' | 'pickup' | 'taunt' | 'hurl' | 'put';

export interface Fighter {
  id: number; hero: boolean; kind: EnemyKind | 'hero'; def: EnemyDef | null; name: string;
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  yaw: number; wantYaw: number;
  hp: number; maxHp: number; r: number; scale: number; mass: number;
  state: State; t: number; dur: number;
  move: MoveId | null; hitSet: number[]; hitIdx: number; landed: boolean;
  inv: number; stagger: number; guard: number;
  hx: number; hz: number; hurtAt: 'head' | 'body' | 'legs'; hurtPow: number; hurtN: number; // směr a síla poslední rány
  flash: number; bounces: number; thrownBy: number; juggle: number;
  weapon: Weapon | null; weaponHp: number;
  carry: Held | null; // velká věc v obou rukách
  alert: number; // kolik snímků ještě zůstane ve střehu
  run: boolean; gone: boolean; side: 1 | -1; // ke které straně ulice stál naposledy bokem
  // AI
  mode: 'enter' | 'hold' | 'strike' | 'retreat'; modeT: number; cool: number; token: boolean;
  combo: MoveId[]; ang: number; rad: number; strafe: number; passes: number; phase2: boolean; combosDone: number;
  hitBy: number; mash: number; tx: number; tz: number;
}
export interface Held { id: number; kind: Big; hp: number; drop: PickupKind | null }
/** Věc ležící volně na ulici. V prohlížeči její polohu řídí fyzika předmětů. */
export interface LooseItem { id: number; kind: Loose; x: number; y: number; z: number; r: number; hp: number; vx: number; vy: number; vz: number }
/** Hozená nebo upuštěná věc ve vzduchu. */
export interface Missile { id: number; kind: Thing; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; hp: number; drop: PickupKind | null; harm: boolean; hitSet: number[]; hop?: boolean }
export interface Prop { id: number; kind: PropKind; x: number; y: number; z: number; vx: number; vz: number; vy: number; hp: number; r: number; drop: PickupKind | null; broken: boolean; roll: number; shake: number; hitSet: number[]; hx: number; hz: number; lying?: boolean }
export interface Pickup { id: number; kind: PickupKind; x: number; y: number; z: number; vy: number; vx: number; t: number; hp: number }
export interface Shot { id: number; x: number; y: number; z: number; vx: number; vz: number; t: number; from: number; team: number; dmg: number; dead: boolean }
export interface Ev { n: string; x: number; y: number; z: number; p: number; dx: number; dz: number; id: number }
export interface Input { x: number; y: number; punch: boolean; kick: boolean; jump: boolean; dodge: boolean; block: boolean; special: boolean; run: boolean }
export const NO_INPUT: Input = { x: 0, y: 0, punch: false, kick: false, jump: false, dodge: false, block: false, special: false, run: false };
export type Phase = 'intro' | 'play' | 'clear' | 'over' | 'win';

export interface Game {
  stageIdx: number; stage: Stage; fighters: Fighter[]; hero: Fighter; props: Prop[]; pickups: Pickup[]; shots: Shot[]; loose: LooseItem[]; missiles: Missile[]; near: number;
  wrecks: { x: number; z: number; vx: number; t: number }[];
  events: Ev[]; phase: Phase; phaseT: number; t: number; cam: number;
  waveIdx: number; waveT: number; waveActive: boolean; spawned: number;
  lives: number; score: number; rage: number; combo: number; comboT: number; bestCombo: number;
  stop: number; slow: number; seed: number; nextId: number;
  aim: { x: number; z: number; id: number } | null; // kam poletí věc, kterou hráč drží
  buf: { punch: number; kick: number; jump: number; dodge: number; special: number };
  moving: boolean; tapDir: number; tapT: number; lastX: number; runDir: boolean; chain: string; chainT: number; boss: Fighter | null; go: number; kills: number;
}

function rnd(g: Game): number {
  g.seed = (g.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(g.seed ^ (g.seed >>> 15), 1 | g.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rr = (g: Game, a: number, b: number) => a + (b - a) * rnd(g);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const angDiff = (a: number, b: number) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const ev = (g: Game, n: string, a: { x: number; y?: number; z: number }, p = 1, dx = 0, dz = 0, id = 0, h = 0) => g.events.push({ n, x: a.x, y: (a.y ?? 0) + h, z: a.z, p, dx, dz, id });
const yawTo = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.atan2(b.x - a.x, b.z - a.z);

function mk(g: Game, kind: EnemyKind | 'hero', x: number, z: number): Fighter {
  const d = kind === 'hero' ? null : ENEMIES[kind];
  const s = d?.scale ?? 1;
  return {
    id: g.nextId++, hero: kind === 'hero', kind, def: d, name: d?.name ?? 'Vojta', x, y: 0, z, vx: 0, vy: 0, vz: 0,
    yaw: kind === 'hero' ? Math.PI / 2 : -Math.PI / 2, wantYaw: kind === 'hero' ? Math.PI / 2 : -Math.PI / 2,
    hp: d?.hp ?? 100, maxHp: d?.hp ?? 100, r: 0.3 * s * (d ? d.mass ** 0.25 : 1), scale: s, mass: d?.mass ?? 1,
    state: 'idle', t: 0, dur: 0, move: null, hitSet: [], hitIdx: -1, landed: false, inv: 0, stagger: 0, guard: 100,
    hx: 1, hz: 0, hurtAt: 'head', hurtPow: 0, hurtN: 0, flash: 0, bounces: 0, thrownBy: 0, juggle: 0,
    weapon: d?.weapon ?? null, weaponHp: 99, carry: null, alert: d ? 1e9 : 0, run: false, gone: false, side: kind === 'hero' ? 1 : -1,
    mode: 'enter', modeT: 0, cool: 40, token: false, combo: [], ang: 0, rad: 2.3, strafe: 1, passes: 0, phase2: false, combosDone: 0, hitBy: 0, mash: 0, tx: 0, tz: 0,
  };
}
const set = (f: Fighter, s: State, dur = 0) => { f.state = s; f.t = 0; f.dur = dur; if (s !== 'attack') f.move = null; };

export function newGame(stageIdx: number, seed: number): Game {
  const g = {
    stageIdx, stage: STAGES[stageIdx], fighters: [], props: [], pickups: [], shots: [], loose: [], missiles: [], near: 0, aim: null, wrecks: [], events: [], phase: 'intro', phaseT: 0, t: 0, cam: 5,
    waveIdx: 0, waveT: 0, waveActive: false, spawned: 0, lives: 2, score: 0, rage: 0, combo: 0, comboT: 0, bestCombo: 0, stop: 0, slow: 0, seed, nextId: 1,
    buf: { punch: 0, kick: 0, jump: 0, dodge: 0, special: 0 }, moving: false, tapDir: 0, tapT: 0, lastX: 0, runDir: false, chain: '', chainT: 0, boss: null, go: 0, kills: 0,
  } as unknown as Game;
  startStage(g, stageIdx);
  return g;
}
export function startStage(g: Game, i: number): void {
  const hp = g.hero && g.hero.hp > 0 ? Math.min(100, g.hero.hp + 50) : 100;
  g.stageIdx = i; g.stage = STAGES[i];
  g.hero = mk(g, 'hero', 1.2, 0.2);
  g.hero.hp = hp;
  g.fighters = [g.hero]; g.pickups = []; g.shots = []; g.missiles = []; g.near = 0; g.aim = null; g.wrecks = []; g.boss = null;
  g.loose = g.stage.loose.map((p) => ({ id: g.nextId++, kind: p.kind, x: p.x, y: p.y, z: p.z, r: p.r ?? 0, hp: THINGS[p.kind].hp, vx: 0, vy: 0, vz: 0 }));
  g.props = g.stage.props.map((p) => ({ id: g.nextId++, kind: p.kind, x: p.x, y: 0, z: p.z, vx: 0, vz: 0, vy: 0, hp: p.kind === 'barrel' ? 30 : p.kind === 'crate' ? 9 : 14, r: 0.34, drop: p.drop, broken: false, roll: 0, shake: 0, hitSet: [], hx: 0, hz: 0 }));
  g.phase = 'intro'; g.phaseT = 0; g.cam = HALF; g.waveIdx = 0; g.waveT = 0; g.waveActive = false; g.spawned = 0; g.combo = 0; g.comboT = 0; g.go = 0;
}
export function continueGame(g: Game): void {
  g.score = Math.floor(g.score / 2); g.lives = 2; g.rage = 0;
  startStage(g, g.stageIdx);
}
export const rankOf = (c: number) => (c >= 40 ? 'S' : c >= 25 ? 'A' : c >= 15 ? 'B' : c >= 8 ? 'C' : c >= 4 ? 'D' : '');

const alive = (f: Fighter) => f.hp > 0 && f.state !== 'dead' && !f.gone;
const standing = (f: Fighter) => alive(f) && !['fly', 'down', 'getup', 'grabbed'].includes(f.state);
const free = (f: Fighter) => f.state === 'idle' || f.state === 'block';
const foesOf = (g: Game, f: Fighter) => (f.hero ? g.fighters.filter((e) => !e.hero && alive(e)) : alive(g.hero) ? [g.hero] : []);

// ── útoky ────────────────────────────────────────────────────────
function pickTarget(g: Game, f: Fighter, ix: number, iz: number, max: number): Fighter | null {
  let best: Fighter | null = null, bs = 1e9;
  for (const e of foesOf(g, f)) {
    if (e.state === 'down' || e.state === 'getup' || (e.inv > 0 && e.state !== 'fly')) continue;
    const d = dist(f, e);
    if (d > max) continue;
    const a = yawTo(f, e);
    const pref = ix || iz ? Math.atan2(ix, iz) : f.yaw;
    const s = d + Math.abs(angDiff(a, pref)) * (ix || iz ? 1.1 : 0.55);
    if (s < bs) { bs = s; best = e; }
  }
  return best;
}
function propAhead(g: Game, f: Fighter, max: number): Prop | null {
  let best: Prop | null = null, bd = max;
  for (const p of g.props) {
    if (p.broken) continue;
    const d = dist(f, p);
    if (d < bd && Math.abs(angDiff(yawTo(f, p), f.yaw)) < 1.3) { bd = d; best = p; }
  }
  return best;
}
function attack(g: Game, f: Fighter, id: MoveId, ix = 0, iz = 0): void {
  const mv: Move = MOVES[id];
  set(f, 'attack', mv.dur);
  f.move = id; f.hitSet = []; f.hitIdx = -1; f.landed = false; f.run = false;
  const tgt = pickTarget(g, f, ix, iz, mv.reach + mv.lunge + 0.9);
  f.tx = 0;
  if (tgt) {
    f.yaw = f.wantYaw = yawTo(f, tgt);
    f.hitBy = tgt.id;
    if (mv.lunge > 0 && mv.hits.length) {
      const need = clamp(dist(f, tgt) - (f.hero ? 0.82 : 0.86) * ((tgt.scale + f.scale) / 2) - (mv.reach > 1.4 ? mv.reach - 1.25 : 0), -0.12, mv.lunge);
      f.tx = need / (mv.hits[0][0] * DT);
    }
  } else {
    const p = f.hero ? propAhead(g, f, 1.7) : null;
    if (p) { f.yaw = f.wantYaw = yawTo(f, p); if (mv.lunge) f.tx = clamp(dist(f, p) - 0.85, 0, mv.lunge) / (mv.hits[0][0] * DT); }
    else { if (ix || iz) f.yaw = f.wantYaw = Math.atan2(ix, iz); if (mv.lunge > 0 && mv.hits.length) f.tx = 0.22 / (mv.hits[0][0] * DT); }
  }
  if (mv.air && f.hero) { f.vy = mv.air.vy; f.y = 0.01; f.vx = Math.sin(f.yaw) * mv.air.v; f.vz = Math.cos(f.yaw) * mv.air.v; }
  ev(g, mv.heavy ? 'whooshH' : 'whoosh', f, 1, 0, 0, f.id, 1.2);
  if (!f.hero && (mv.unblock || mv.armor)) ev(g, mv.unblock ? 'warnRed' : 'warn', f, 1, 0, 0, f.id, 1.7 * f.scale);
}

export function hurt(g: Game, a: Fighter | null, v: Fighter, mv: Move, dx: number, dz: number, dmgMul = 1, last = true): void {
  const pow = clamp(mv.dmg / 14, 0.2, 1.3);
  // úhyb na poslední chvíli
  if (v.state === 'dodge' && v.t < 17) {
    if (v.hero && v.t < 12 && v.hurtN !== -1) { v.hurtN = -1; g.slow = 50; g.rage = Math.min(100, g.rage + 18); v.inv = 30; ev(g, 'perfect', v, 1, 0, 0, v.id, 1.2); }
    return;
  }
  if (v.inv > 0) return;
  // kryt
  if (v.state === 'block' && !mv.unblock) {
    const front = Math.sin(v.yaw) * -dx + Math.cos(v.yaw) * -dz;
    if (front > 0.1) {
      if (v.hero && v.t <= 9) {
        ev(g, 'parry', v, 1, -dx, -dz, v.id, 1.35);
        g.slow = 26; g.stop = 8; g.rage = Math.min(100, g.rage + 15); v.t = 4; v.guard = 100;
        if (a && dist(a, v) < 2.6) { a.stagger += 26; stun(g, a, a.def?.boss ? 60 : 85, -dx, -dz); }
        return;
      }
      v.guard -= mv.dmg * (mv.heavy ? 3.4 : 1.8) * (v.hero ? 1 : 1.6);
      v.vx += dx * (1 + mv.push * 0.35); v.vz += dz * (1 + mv.push * 0.35);
      const chip = v.hero ? Math.ceil(mv.dmg * 0.12) : 1;
      v.hp = Math.max(1, v.hp - chip);
      g.stop = 3; v.dur = Math.max(v.dur, v.t + 16);
      ev(g, 'guard', v, pow, dx, dz, v.id, 1.3);
      if (v.guard <= 0) { v.guard = 60; ev(g, 'guardbreak', v, 1, dx, dz, v.id, 1.3); set(v, 'dizzy', v.hero ? 55 : 110); }
      return;
    }
  }
  const dmg = Math.max(1, Math.round(mv.dmg * dmgMul));
  v.hp -= dmg; v.flash = 7; v.hx = dx; v.hz = dz; v.hurtAt = mv.at; v.hurtPow = pow; v.hurtN = (v.hurtN + 1) % 1000;
  g.stop = Math.max(g.stop, mv.stop);
  ev(g, mv.limb === 'weapon' ? 'clang' : mv.stop >= 7 ? 'heavy' : 'hit', v, pow, dx, dz, v.id, mv.at === 'head' ? 1.55 * v.scale : mv.at === 'body' ? 1.15 * v.scale : 0.35);
  ev(g, 'dmg', v, dmg, dx, dz, v.id, 1.95 * v.scale);
  if (v.hero) { g.combo = 0; g.comboT = 0; ev(g, 'ouch', v, pow); g.rage = Math.min(100, g.rage + dmg * 0.5); } else if (a?.hero || v.thrownBy) {
    g.combo++; g.comboT = 130; g.bestCombo = Math.max(g.bestCombo, g.combo);
    g.score += Math.round(dmg * 5 * (1 + Math.min(g.combo, 40) * 0.05));
    if (a?.move !== 'fury') g.rage = Math.min(100, g.rage + dmg * 0.55);
    ev(g, 'grunt', v, pow, 0, 0, v.id);
  }
  v.token = false;
  const wasAir = v.y > 0.05 || v.state === 'fly';
  if (v.state === 'grabbed' || v.state === 'grab') releaseGrab(g, v);
  if (v.state === 'ride') { g.wrecks.push({ x: v.x, z: v.z, vx: v.vx, t: 0 }); ev(g, 'crash', v, 1.4); knock(g, v, dx * 0.4 + Math.sign(v.vx) * 0.6, dz, 4.5, 4); return; }
  if (v.hp <= 0) {
    knock(g, v, dx, dz, Math.max(mv.push, 3.2) / v.mass ** 0.5, Math.max(mv.pop ?? 0, 2.8) / v.mass ** 0.35);
    if (!v.hero) {
      g.kills++; g.score += v.def!.score;
      ev(g, v.def!.boss ? 'bossko' : 'ko', v, 1, dx, dz, v.id, 1);
      const left = g.fighters.some((e) => !e.hero && e !== v && e.hp > 0) || (g.waveActive && g.spawned < g.stage.waves[g.waveIdx].spawns.length);
      if (v.def!.boss || !left) { g.stop = v.def!.boss ? 12 : 9; g.slow = g.stop + (v.def!.boss ? 28 : 13); } // zpomalené kroky trvají asi třikrát déle: necelá sekunda, u bosse necelé dvě
      if (v.def!.drop || rnd(g) < 0.12) spawnPickup(g, v.weapon === 'pipe' ? 'pipe' : v.def!.drop && v.def!.drop !== 'pipe' ? v.def!.drop : 'coin', v.x, v.z);
      if (v.weapon === 'pipe') v.weapon = null;
      if (v.def!.boss) for (const e of g.fighters) if (!e.hero && e !== v && e.hp > 0) { e.hp = 0; knock(g, e, rnd(g) < 0.5 ? 1 : -1, 0, 2.5, 3); }
    } else ev(g, 'herodown', v);
    return;
  }
  // výdrž: těžcí soupeři lehkou ránu při útoku ustojí
  const armored = !v.hero && v.state === 'attack' && v.move && (MOVES[v.move] as Move).armor && !wasAir;
  v.stagger += dmg * (mv.heavy ? 1.5 : 1) + 2;
  const limit = v.def?.poise ?? 60;
  if (mv.pop !== undefined && last && (!v.def?.heavy || v.stagger >= limit * 0.75 || v.state === 'dizzy' || wasAir)) {
    v.juggle++;
    const k = v.mass ** 0.4 * (1 + Math.max(0, v.juggle - 2) * 0.22);
    knock(g, v, dx, dz, mv.push / v.mass ** 0.5, mv.pop / k);
    if (v.def?.heavy) v.stagger = 0;
    return;
  }
  if (wasAir) { v.juggle++; v.vy = Math.max(2.6 - v.juggle * 0.25, 0.6); v.vx = dx * 1.2; v.vz = dz * 1.2; set(v, 'fly'); return; }
  if (armored && v.stagger < limit) return;
  if (v.state === 'dizzy' && v.t < v.dur - 12) { v.dur = Math.max(v.dur - 6, v.t + 14); v.vx = dx * 1.2; v.vz = dz * 1.2; return; }
  if (v.stagger >= limit) { v.stagger = 0; set(v, 'dizzy', v.def?.boss ? 120 : v.hero ? 45 : 130); v.vx = dx * mv.push; v.vz = dz * mv.push; ev(g, 'dizzy', v, 1, 0, 0, v.id, 1.9); return; }
  if (v.def?.heavy && !mv.heavy && v.state !== 'hurt' && rnd(g) < 0.45) return; // lehká rána je jen rozhodí
  set(v, 'hurt', Math.round(mv.stun * (v.hero ? 0.85 : v.def?.heavy ? 0.7 : 1)));
  v.vx = (dx * mv.push * 1.6) / v.mass; v.vz = (dz * mv.push * 1.6) / v.mass;
}
function stun(g: Game, f: Fighter, dur: number, dx: number, dz: number) {
  if (f.carry) letGo(g, f);
  f.token = false; f.combo = []; f.hx = dx; f.hz = dz; f.hurtPow = 0.7; f.hurtAt = 'head'; f.hurtN++;
  set(f, 'dizzy', dur); f.vx = dx * 1.6; f.vz = dz * 1.6;
  ev(g, 'dizzy', f, 1, 0, 0, f.id, 1.9);
}
function knock(g: Game, v: Fighter, dx: number, dz: number, push: number, pop: number) {
  if (v.carry) letGo(g, v);
  set(v, 'fly'); v.token = false; v.combo = [];
  v.vx = dx * push; v.vz = dz * push * 0.7; v.vy = pop; v.y = Math.max(v.y, 0.02); v.bounces = 0; v.run = false;
  void g;
}
function releaseGrab(g: Game, f: Fighter) {
  const o = g.fighters.find((e) => e.id === f.hitBy && (e.state === 'grab' || e.state === 'grabbed'));
  if (o) { set(o, 'idle'); o.hitBy = 0; }
}
function spawnPickup(g: Game, kind: PickupKind, x: number, z: number, hp = 9) {
  g.pickups.push({ id: g.nextId++, kind, x: clamp(x, 0.6, g.stage.length - 0.6), y: 0.6, z: clamp(z, ZMIN + 0.15, ZMAX - 0.15), vy: 3.4, vx: rr(g, -0.8, 0.8), t: 0, hp });
}
function hitProp(g: Game, p: Prop, mv: Move, dx: number, dz: number) {
  p.hp -= mv.dmg; p.shake = 12; p.hx = dx; p.hz = dz; g.stop = Math.max(g.stop, 3);
  ev(g, p.kind === 'crate' ? 'wood' : 'metal', p, 1, dx, dz, p.id, 0.6);
  if (p.kind === 'barrel') { const l = Math.hypot(dx, dz) || 1; p.vx = (dx / l) * (3.2 + mv.push * 0.75); p.vz = (dz / l) * (1 + mv.push * 0.2); p.hitSet = [g.hero.id]; }
  if (p.hp <= 0) breakProp(g, p, dx, dz);
}
function breakProp(g: Game, p: Prop, dx: number, dz: number) {
  if (p.broken) return;
  p.broken = true; g.score += 20; p.hx = dx; p.hz = dz;
  ev(g, 'break', p, p.kind === 'crate' ? 1 : p.kind === 'barrel' ? 2 : 3, dx, dz, p.id, 0.45);
  if (p.drop) spawnPickup(g, p.drop, p.x, p.z);
}

function runAttack(g: Game, f: Fighter) {
  const mv: Move = MOVES[f.move!];
  const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
  const first = mv.hits[0]?.[0] ?? 20;
  if (!mv.air && f.y <= 0) {
    if (f.t <= first && f.tx) { f.vx = fx * f.tx; f.vz = fz * f.tx; }
    else if (mv.dash && f.t >= mv.dash[0] && f.t < mv.dash[1]) { f.vx = fx * mv.dash[2]; f.vz = fz * mv.dash[2]; } else { f.vx *= 0.8; f.vz *= 0.8; }
  }
  // soupeř během nápřahu ještě dotáčí
  if (!f.hero && f.t < first - 9) {
    f.wantYaw = yawTo(f, g.hero);
    if (mv.dash || mv.air || f.move === 'bThrow') f.yaw += clamp(angDiff(f.wantYaw, f.yaw), -0.07, 0.07);
    else f.yaw += clamp(angDiff(f.wantYaw, f.yaw), -0.045, 0.045);
  }
  if (!f.hero && mv.air && f.t === first - 8) { f.vy = mv.air.vy; f.y = 0.01; f.vx = fx * mv.air.v; f.vz = fz * mv.air.v; }
  if (f.move === 'bThrow' && f.t === 34) {
    const a = yawTo(f, g.hero);
    g.shots.push({ id: g.nextId++, x: f.x + fx * 0.6, y: 1.35, z: f.z + fz * 0.6, vx: Math.sin(a) * 8, vz: Math.cos(a) * 8, t: 0, from: f.id, team: 1, dmg: mv.dmg, dead: false });
    ev(g, 'throw', f, 1, 0, 0, f.id, 1.4);
  }
  const w = mv.hits.findIndex(([a, b]) => f.t >= a && f.t <= b);
  if (w >= 0) {
    if (w !== f.hitIdx) { f.hitIdx = w; f.hitSet = []; if (mv.shock) { ev(g, 'shock', { x: f.x + fx * (mv.arc > -1 ? mv.reach * 0.7 : 0), z: f.z + fz * (mv.arc > -1 ? mv.reach * 0.7 : 0) }, 1); } else if (w > 0) ev(g, 'whoosh', f, 1, 0, 0, f.id, 1.2); }
    const lastHit = w === mv.hits.length - 1;
    for (const e of g.fighters) {
      if (e === f || e.hero === f.hero || !alive(e) || f.hitSet.includes(e.id)) continue;
      if (e.state === 'down' || e.state === 'getup' || e.state === 'grabbed') continue;
      const dx = e.x - f.x, dz = e.z - f.z, d = Math.hypot(dx, dz) || 0.01;
      if (d - e.r * 0.6 > mv.reach * (f.hero ? 1 : 0.5 + f.scale * 0.5)) continue;
      if (mv.arc > -1 && d > 0.35 && (dx * fx + dz * fz) / d < mv.arc) continue;
      const lo = mv.at === 'legs' ? 0.35 : 1.75;
      if (e.y - f.y > lo || f.y - e.y > 1.7) continue;
      f.hitSet.push(e.id); f.landed = true;
      const nx = mv.arc === -1 ? dx / d : fx * 0.75 + (dx / d) * 0.25, nz = mv.arc === -1 ? dz / d : fz * 0.75 + (dz / d) * 0.25;
      const mul = f.hero ? 1 : 1 + g.stage.rank * 0.08;
      if (mv.dash && f.dur - f.t > 24 && f.move !== 'bDash') { f.vx *= 0.3; f.vz *= 0.3; f.t = Math.max(f.t, mv.dash[1]); }
      hurt(g, f, e, mv, nx, nz, f.move === 'smash' && f.carry ? THINGS[f.carry.kind].hit / mv.dmg : mul, lastHit);
      if (f.move === 'smash' && f.carry) { f.carry.hp--; if (f.carry.hp <= 0 && THINGS[f.carry.kind].brk) { const c = f.carry; f.carry = null; shatter(g, c.kind, c.drop, { x: f.x + fx * 0.8, z: f.z + fz * 0.8, y: 0.6 }, fx, fz, c.id); } }
      if (f.hero && f.weapon && mv.limb === 'weapon' && --f.weaponHp <= 0) { if (f.weapon === 'bottle') shatter(g, 'bottle', null, { x: e.x - nx * 0.25, z: e.z - nz * 0.25, y: 1.3 }, fx, fz, 0); else ev(g, 'pipebreak', f, 1, fx, fz, f.id, 1.2); f.weapon = null; }
      if (f.state !== 'attack') return;
    }
    if (f.hero || mv.dash) for (const p of g.props) {
      if (p.broken || f.hitSet.includes(p.id)) continue;
      const dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz) || 0.01;
      if (d - p.r > mv.reach - 0.12 || f.y > 0.95 || (mv.arc > -1 && d > 0.3 && (dx * fx + dz * fz) / d < Math.min(mv.arc, 0.5))) continue;
      f.hitSet.push(p.id);
      hitProp(g, p, f.hero ? mv : { ...mv, dmg: 40 }, fx * 0.7 + (dx / d) * 0.3, fz * 0.7 + (dz / d) * 0.3);
    }
  }
  // boss, který při rozběhu mine a narazí na kraj, se omráčí
  if (f.move === 'bCharge' && f.t > 44 && f.t < 86 && !f.landed && (f.x > g.cam + HALF - 0.45 || f.x < g.cam - HALF + 0.45)) {
    ev(g, 'heavy', f, 1.4, -fx, -fz, f.id, 1); g.stop = 8; f.hx = -fx; f.hz = -fz;
    stun(g, f, 140, -fx, -fz); return;
  }
  if ((mv.air || f.move === 'airKick' || f.move === 'airPunch') && f.y <= 0 && f.t > first + 2) { set(f, 'idle'); f.vx *= 0.4; f.vz *= 0.4; ev(g, 'land', f); return; }
  if (f.t >= f.dur) set(f, f.y > 0 ? 'air' : 'idle');
}

// ── věci z ulice ─────────────────────────────────────────────────
function shatter(g: Game, kind: Thing, drop: PickupKind | null, at: { x: number; y: number; z: number }, dx: number, dz: number, id: number) {
  ev(g, 'break', at, THINGS[kind].brk ?? 1, dx, dz, id); g.score += 20;
  if (drop) spawnPickup(g, drop, at.x, at.z);
}
interface Near { d: number; id: number; kind: Thing; x: number; y: number; z: number; hp: number; drop: PickupKind | null; from: 'pickup' | 'loose' | 'prop' }
/** Nejbližší věc, na kterou hráč dosáhne; přednost má to, k čemu je otočený. */
function reachable(g: Game, f: Fighter): Near | null {
  let best: Near | null = null;
  const see = (q: { id: number; x: number; y: number; z: number; hp: number }, kind: Thing, from: Near['from'], max: number, drop: PickupKind | null = null) => {
    const d = dist(q, f), a = Math.abs(angDiff(yawTo(f, q), f.yaw));
    if (d > max || (a > 1.7 && d > 0.45)) return;
    const s = d + a * 0.25;
    if (!best || s < best.d) best = { d: s, id: q.id, kind, x: q.x, y: q.y, z: q.z, hp: q.hp, drop, from };
  };
  for (const p of g.pickups) if (p.kind === 'pipe' && p.t > 20 && p.y <= 0.02) see(p, 'pipe', 'pickup', 0.85);
  for (const p of g.loose) if (p.y < 1.4) see(p, p.kind, 'loose', 0.9);
  for (const p of g.props) if (!p.broken && Math.hypot(p.vx, p.vz) < 1.2) see({ ...p, hp: THINGS[p.kind].hp }, p.kind, 'prop', 1.05, p.drop);
  return best;
}
function lift(g: Game, f: Fighter, n: Near) {
  // co je v ruce, nesmí zůstat ležet na zemi
  if (n.from === 'pickup') g.pickups = g.pickups.filter((p) => p.id !== n.id); else if (n.from === 'loose') g.loose = g.loose.filter((p) => p.id !== n.id); else g.props = g.props.filter((p) => p.id !== n.id);
  if (n.kind === 'pipe' || n.kind === 'bottle') { f.weapon = n.kind; f.weaponHp = n.hp; } else f.carry = { id: n.id, kind: n.kind, hp: n.hp, drop: n.drop };
  f.yaw = f.wantYaw = yawTo(f, n); f.vx = f.vz = 0; g.chain = '';
  set(f, 'pickup', f.carry ? 30 : 22);
  ev(g, 'lift', n, THINGS[n.kind].heavy ? 2 : 1, 0, 0, n.id);
}
const release = (g: Game, f: Fighter, v: { vx: number; vy: number; vz: number }, y: number, ahead: number, harm: boolean) => {
  const c = f.carry, kind: Thing = c?.kind ?? (f.weapon as 'pipe' | 'bottle');
  g.missiles.push({ id: c?.id ?? g.nextId++, kind, x: f.x + Math.sin(f.yaw) * ahead, y: f.y + y, z: clamp(f.z + Math.cos(f.yaw) * ahead, ZMIN, ZMAX), ...v, t: 0, hp: c?.hp ?? f.weaponHp, drop: c?.drop ?? null, harm, hitSet: [f.id] });
  f.carry = null; if (!c) f.weapon = null;
};
/** Upustí věc před sebe, nikomu tím neublíží. */
function putDown(g: Game, f: Fighter) { set(f, 'put', 24); f.vx = f.vz = 0; f.run = false; g.chain = ''; }
const PUT_AT = 13;
function letGo(g: Game, f: Fighter) { if (f.carry) release(g, f, { vx: Math.sin(f.yaw) * 1.1, vy: 0.4, vz: Math.cos(f.yaw) * 0.6 }, THINGS[f.carry.kind].over ? 1.6 : 1, 0.4, false); }
const HURL_AT = 11;
/** Kam věc poletí: soupeř na té straně, kam hráč míří (jinak kam stojí bokem). Bez směru se bere i soupeř za zády. */
function throwAim(g: Game, f: Fighter, ix: number, iz: number): { t: Fighter | null; yaw: number } {
  const told = Math.abs(ix) > 0.3, s = told ? Math.sign(ix) : Math.abs(Math.sin(f.yaw)) > 0.5 ? Math.sign(Math.sin(f.yaw)) : f.side, pref = Math.atan2(s, iz * 0.5);
  let t: Fighter | null = null, bs = 1e9, back: Fighter | null = null, bb = 1e9;
  for (const e of foesOf(g, f)) {
    if (e.state === 'down' || e.state === 'getup' || (e.inv > 0 && e.state !== 'fly')) continue;
    const d = dist(f, e), a = Math.abs(angDiff(yawTo(f, e), pref)); if (d > 7) continue;
    if (a < 1.35) { const q = d + a * 1.2; if (q < bs) { bs = q; t = e; } } else if (d < bb) { bb = d; back = e; }
  }
  return { t: t ?? (told ? null : back), yaw: pref };
}
function throwArc(f: Fighter, kind: Thing, t: Fighter | null) {
  const d = THINGS[kind], y0 = 1.62, T = t ? Math.max(0.12, (dist(f, t) - 0.5) / d.speed) : 0.55;
  return { y0, v: d.speed, vy: t ? clamp((1.1 - y0 + 7 * T * T) / T, -1.5, 4.2) : 2.2 };
}
/** Značka na zemi: soupeř, který to schytá, nebo místo dopadu. */
function aimMark(g: Game, f: Fighter, ix: number, iz: number) {
  const kind: Thing | null = f.carry?.kind ?? f.weapon as Thing | null; g.aim = null;
  if (!kind || !(kind in THINGS) || !['idle', 'hurl'].includes(f.state)) return;
  const a = f.state === 'hurl' ? { t: g.fighters.find((e) => e.id === f.hitBy && alive(e)) ?? null, yaw: f.wantYaw } : throwAim(g, f, ix, iz);
  if (!f.carry && (!a.t || dist(a.t, f) < 1.8)) return; // s trubkou v ruce na blízko značka jen překáží
  if (a.t) { g.aim = { x: a.t.x, z: a.t.z, id: a.t.id }; return; }
  const { y0, v, vy } = throwArc(f, kind, null), T = (vy + Math.sqrt(vy * vy + 28 * (y0 - THINGS[kind].h))) / 14;
  g.aim = { x: clamp(f.x + Math.sin(a.yaw) * (0.5 + v * T), 0.5, g.stage.length - 0.5), z: clamp(f.z + Math.cos(a.yaw) * (0.5 + v * T), ZMIN, ZMAX), id: 0 };
}
function hurl(g: Game, f: Fighter, ix: number, iz: number) {
  const { t, yaw } = throwAim(g, f, ix, iz);
  f.wantYaw = t ? yawTo(f, t) : yaw; // dotočí se během nápřahu
  f.hitBy = t?.id ?? 0; f.run = false; g.chain = ''; set(f, 'hurl', 34); ev(g, 'whooshH', f, 1, 0, 0, f.id, 1.4);
}
function hurlNow(g: Game, f: Fighter) {
  if (!f.carry && !f.weapon) return;
  const d = THINGS[f.carry?.kind ?? (f.weapon as Thing)], t = g.fighters.find((e) => e.id === f.hitBy && alive(e)) ?? null;
  f.yaw = f.wantYaw = t ? yawTo(f, t) : f.wantYaw;
  const { y0, vy } = throwArc(f, f.carry?.kind ?? (f.weapon as Thing), t);
  release(g, f, { vx: Math.sin(f.yaw) * d.speed, vy, vz: Math.cos(f.yaw) * d.speed }, y0, 0.5, true);
  ev(g, 'throw', f, 1, Math.sin(f.yaw), Math.cos(f.yaw), f.id, 1.4);
}
function stepMissiles(g: Game) {
  const out: Missile[] = [];
  for (const s of g.missiles) {
    const d = THINGS[s.kind];
    s.t++; s.vy -= 14 * DT; s.x += s.vx * DT; s.y += s.vy * DT; s.z += s.vz * DT;
    if (s.z < ZMIN || s.z > ZMAX) { s.z = clamp(s.z, ZMIN, ZMAX); s.vz *= -0.3; }
    if (s.x < 0.5 || s.x > g.stage.length - 0.5) { s.x = clamp(s.x, 0.5, g.stage.length - 0.5); s.vx *= -0.3; }
    let gone = false; const sp = Math.hypot(s.vx, s.vz) || 1, nx = s.vx / sp, nz = s.vz / sp;
    if (s.harm && sp > 2) {
      for (const e of g.fighters) {
        if (gone || e.hero || !standing(e) || e.state === 'ride' || s.hitSet.includes(e.id) || dist(e, s) > e.r + d.w + 0.12 || s.y > e.y + 1.95 * e.scale || s.y < e.y) continue;
        s.hitSet.push(e.id);
        hurt(g, g.hero, e, { ...MOVES.overhand, limb: 'body', at: s.y > 1.3 ? 'head' : 'body', dmg: d.throwDmg, push: d.heavy ? 5.5 : 3.6, pop: d.heavy ? 3.2 : 2.4, stop: d.heavy ? 9 : 6 }, nx, nz);
        s.hp--; s.vx *= d.heavy ? 0.4 : -0.2; s.vz *= 0.3; s.vy = 1.6;
        if (d.brk && (s.hp <= 0 || s.kind === 'crate')) { shatter(g, s.kind, s.drop, s, nx, nz, s.id); gone = true; }
      }
      for (const p of g.props) if (!gone && !p.broken && !s.hitSet.includes(p.id) && s.y < 0.95 && dist(p, s) < p.r + d.w) { s.hitSet.push(p.id); hitProp(g, p, { ...MOVES.overhand, dmg: d.throwDmg }, nx, nz); s.vx *= 0.3; }
    }
    const rest = s.kind === 'barrel' ? 0.28 : d.h;
    const whole = !d.brk || !s.harm || !(s.hp <= 1 || s.kind === 'crate' || s.kind === 'pot');
    if (!gone && s.y <= rest && s.vy < -3 && !s.hop && s.harm && whole && (s.kind === 'barrel' || s.kind === 'bin')) { // těžká věc se jednou odrazí a pak se kutálí
      s.hop = true; s.y = rest; s.vy *= -0.3; s.vx *= 0.72; s.vz *= 0.6; ev(g, 'metal', s, 1, nx, nz, s.id);
    } else if (!gone && s.y <= rest && s.vy < 0) { // dopad
      gone = true;
      if (s.harm) s.hp--;
      if (d.brk && s.harm && (s.hp <= 0 || s.kind === 'crate' || s.kind === 'pot')) shatter(g, s.kind, s.drop, s, nx, nz, s.id);
      else {
        ev(g, d.heavy || s.kind === 'pipe' ? 'metal' : 'land', s, 1, nx, nz, s.id);
        if (s.kind === 'pipe') { if (s.hp > 0) spawnPickup(g, 'pipe', s.x, s.z, s.hp); } else if (s.kind === 'crate' || s.kind === 'barrel' || s.kind === 'bin') {
          const roll = s.kind !== 'crate' && s.harm;
          g.props.push({ id: s.id, kind: s.kind, x: s.x, y: 0, z: s.z, vx: roll ? (s.kind === 'bin' ? clamp(s.vx, -1.6, 1.6) : s.vx * 0.8) : 0, vz: roll ? s.vz * 0.4 : 0, /* popelnice se jen dokutálí, sráží pouze barel */ vy: 0, hp: s.kind === 'barrel' ? 30 : s.kind === 'crate' ? 9 : 14, r: 0.34, drop: s.drop, broken: false, roll: 0, shake: 8, hitSet: s.hitSet.slice(), hx: nx, hz: nz, lying: roll });
        } else g.loose.push({ id: s.id, kind: s.kind, x: s.x, y: s.y, z: s.z, r: 0, hp: Math.max(1, s.hp), vx: s.vx * 0.6, vy: Math.min(2, -s.vy * 0.3), vz: s.vz * 0.6 });
      }
    }
    if (!gone) out.push(s);
  }
  g.missiles = out;
}

// ── hráč ─────────────────────────────────────────────────────────
const LIGHT = ['jab', 'cross', 'hook', 'overhand'] as const;
const HEAVY = ['kick', 'round', 'spin'] as const;
function nextMove(g: Game, k: 'L' | 'H', f: Fighter): MoveId {
  if (f.weapon) { const n = g.chain.length; g.chain += k; return n % 2 || k === 'H' ? 'pipeB' : 'pipeA'; }
  const c = g.chain;
  g.chain += k;
  if (k === 'L') return c.endsWith('H') ? 'cross' : LIGHT[Math.min(3, c.length)];
  if (c === 'L') return 'sweep';
  if (c === 'LL') return 'upper';
  if (c === 'LLL') return 'side';
  const h = c.replace(/[^H]/g, '').length;
  return HEAVY[Math.min(2, h)];
}
function controlHero(g: Game, inp: Input) {
  const f = g.hero, b = g.buf;
  const len = Math.hypot(inp.x, inp.y);
  const ix = len > 1 ? inp.x / len : inp.x, iz = len > 1 ? inp.y / len : inp.y;
  g.moving = len > 0.3; if (Math.abs(Math.sin(f.yaw)) > 0.5) f.side = Math.sin(f.yaw) > 0 ? 1 : -1;
  for (const k of ['punch', 'kick', 'jump', 'dodge', 'special'] as const) b[k] = inp[k] ? (k === 'punch' || k === 'kick' ? 18 : 11) : Math.max(0, b[k] - 1);
  // dvojí ťuknutí = běh
  const sx = Math.abs(inp.x) > 0.5 ? Math.sign(inp.x) : 0;
  if (g.tapT > 0) g.tapT--;
  if (sx && !g.lastX) { if (g.tapT > 0 && g.tapDir === sx) g.runDir = true; g.tapDir = sx; g.tapT = 15; }
  if (!sx && len < 0.3) g.runDir = false;
  g.lastX = sx;
  if (g.chainT > 0) g.chainT--; else g.chain = '';
  if (f.state !== 'block') f.guard = Math.min(100, f.guard + 0.35);
  f.stagger = Math.max(0, f.stagger - 0.4);

  if (f.state === 'down' && (inp.punch || inp.kick || inp.jump || inp.dodge)) f.mash += 6;
  if (f.state === 'grab') { grabControl(g, f, ix, iz); return; }
  const mv = f.state === 'attack' ? (MOVES[f.move!] as Move) : null;
  const inCancel = !!mv && f.t >= mv.cancel && !mv.air && f.y <= 0;
  const early = !!mv && f.t < (mv.hits[0]?.[0] ?? 0) - 2 && f.y <= 0 && !mv.air && f.move !== 'fury';
  const can = free(f) || inCancel;

  if (b.special && g.rage >= 50 && (can || f.state === 'hurt' || mv && f.move !== 'fury') && f.y <= 0) {
    if (f.carry) letGo(g, f);
    g.rage -= 50; b.special = 0; g.chain = ''; attack(g, f, 'fury'); f.inv = 66; ev(g, 'fury', f, 1, 0, 0, f.id, 1); g.slow = 14; return;
  }
  if (b.dodge && (can || early || (mv && f.landed && !mv.air && f.y <= 0)) && f.y <= 0) {
    b.dodge = 0; b.punch = b.kick = 0; if (f.carry) letGo(g, f);
    let dx = ix, dz = iz;
    if (!dx && !dz) { dx = -Math.sin(f.yaw); dz = -Math.cos(f.yaw); }
    const l = Math.hypot(dx, dz);
    set(f, 'dodge', 26); f.vx = (dx / l) * 6.2; f.vz = (dz / l) * 6.2; f.hurtN = Math.abs(f.hurtN); g.chain = '';
    const t = pickTarget(g, f, 0, 0, 3);
    if (t) f.wantYaw = yawTo(f, t); else f.yaw = f.wantYaw = Math.atan2(dx, dz);
    ev(g, 'dodge', f, 1, dx, dz, f.id, 0.4);
    return;
  }
  if (f.state === 'dodge' && f.t > 13 && len > 0.3) { // drží směr: úhyb přejde do chůze nebo běhu bez zastavení
    const run = (g.runDir || inp.run) && Math.abs(ix) > 0.2, sp = run ? 5.3 : 2.75; f.run = run;
    f.vx += (ix * sp - f.vx) * 0.24; f.vz += (iz * (run ? 3 : 2.3) - f.vz) * 0.24; return;
  }
  if (f.state === 'air') {
    f.vx += (ix * (f.run ? 5 : 3.6) - f.vx) * 0.05; f.vz += (iz * 2.4 - f.vz) * 0.05;
    if (f.carry) return;
    if (b.punch) { b.punch = 0; attack(g, f, 'airPunch', ix, iz); } else if (b.kick) { b.kick = 0; attack(g, f, 'airKick', ix, iz); f.vx = Math.sin(f.yaw) * 5.2; f.vz = Math.cos(f.yaw) * 3; f.vy = Math.min(f.vy, 1.2); }
    return;
  }
  if (can) {
    if (b.jump) { b.jump = 0; set(f, 'air'); f.vy = 5.7; f.y = 0.01; f.vx = ix * (f.run ? 5 : 3.4); f.vz = iz * 2.2; if (len > 0.3 && !pickTarget(g, f, 0, 0, 2.6)) f.wantYaw = Math.atan2(ix, iz * 0.8); g.chain = ''; ev(g, 'jump', f); return; }
    if (b.punch || b.kick) {
      // dřívější stisk má přednost, pozdější počká na další ránu: rychlé J J K dá opravdu J J K
      const k = !b.kick || (b.punch && b.punch <= b.kick) ? 'L' : 'H', later = k === 'L' ? b.kick : b.punch, twice = later === (k === 'L' ? b.punch : b.kick);
      b.punch = b.kick = 0;
      if (k === 'H' && (f.weapon || f.carry)) { hurl(g, f, ix, iz); return; }
      if (f.carry) { attack(g, f, 'smash', ix, iz); g.chain = ''; return; }
      if (f.run && Math.hypot(f.vx, f.vz) > 3.6) { attack(g, f, k === 'L' ? 'shoulder' : 'flying', ix, iz); g.chain = ''; return; }
      // chycení: soupeř je otřesený, nebo držíš kryt
      if (k === 'L') {
        const t = pickTarget(g, f, ix, iz, 1.25);
        if (t && !t.def?.heavy && t.y <= 0 && !g.chain && (t.state === 'dizzy' || (inp.block && t.state !== 'attack'))) {
          set(f, 'grab', 130); set(t, 'grabbed'); f.hitBy = t.id; t.hitBy = f.id; f.combosDone = 0; f.yaw = f.wantYaw = yawTo(f, t); t.token = false; ev(g, 'grab', f, 1, 0, 0, f.id, 1.2); return;
        }
        if (!f.weapon && !g.chain && (inp.block ? !t : !pickTarget(g, f, 0, 0, 1.6))) { const n = reachable(g, f); if (n) { lift(g, f, n); return; } }
      }
      attack(g, f, nextMove(g, k, f), ix, iz);
      if (!twice) { if (k === 'L') b.kick = later; else b.punch = later; }
      g.chainT = 52;
      return;
    }
    if (inp.block && f.carry) { putDown(g, f); return; }
    if (inp.block) { if (f.state !== 'block') set(f, 'block'); f.vx *= 0.75; f.vz *= 0.75; const t = pickTarget(g, f, ix, iz, 4); if (t) f.wantYaw = yawTo(f, t); else if (len) f.wantYaw = Math.atan2(ix, iz); return; }
    if (f.state === 'block') { if (f.t > 7) set(f, 'idle'); else return; }
    if (inCancel) { if (len < 0.2 && f.t < f.dur) return; if (f.t < mv!.cancel + 6) return; set(f, 'idle'); }
    // chůze a běh
    f.run = len > 0.3 && (g.runDir || inp.run) && Math.abs(ix) > 0.2 && !(f.carry && THINGS[f.carry.kind].heavy);
    const sp = f.run ? 5.3 : f.carry && THINGS[f.carry.kind].heavy ? 1.8 : f.alert > 0 || g.waveActive ? 2.75 : 2.05;
    const calm = sp < 2.75, tvx = ix * sp, tvz = iz * (f.run ? 3 : calm ? sp * 0.9 : 2.3);
    const acc = len ? 0.2 : 0.24;
    f.vx += (tvx - f.vx) * acc; f.vz += (tvz - f.vz) * acc;
    const t = f.run ? null : pickTarget(g, f, 0, 0, 2.6);
    if (t && (!len || (ix * (t.x - f.x) + iz * (t.z - f.z)) / dist(f, t) > -0.35)) f.wantYaw = yawTo(f, t);
    else if (len > 0.2) f.wantYaw = (f.carry || f.weapon) && Math.abs(ix) < 0.2 ? Math.atan2(f.side * 0.6, iz) : Math.atan2(tvx, tvz); // s věcí v ruce zůstává natočený ke straně, kam ji hodí
    else if (f.carry || f.weapon) { const a = throwAim(g, f, 0, 0); f.wantYaw = a.t ? yawTo(f, a.t) : a.yaw; } // stojí čelem tam, kam by hodil
  }
}
function grabControl(g: Game, f: Fighter, ix: number, iz: number) {
  const v = g.fighters.find((e) => e.id === f.hitBy);
  if (!v || v.state !== 'grabbed') { set(f, 'idle'); return; }
  const b = g.buf;
  f.vx = f.vz = 0;
  if (f.mash > 0) f.mash--; // běží koleno
  if (b.punch && f.mash === 0) { b.punch = 0; f.mash = 20; f.combosDone++; ev(g, 'whoosh', f, 1, 0, 0, f.id, 1); }
  if (f.mash === 11) {
    v.hp -= 6; v.flash = 7; v.hurtN++; v.hurtPow = 0.6; v.hurtAt = 'body'; v.hx = Math.sin(f.yaw); v.hz = Math.cos(f.yaw);
    g.stop = 5; g.combo++; g.comboT = 130; g.rage = Math.min(100, g.rage + 4); g.score += 30;
    ev(g, 'heavy', v, 0.6, v.hx, v.hz, v.id, 1); ev(g, 'dmg', v, 6, v.hx, v.hz, v.id, 1.95);
    if (v.hp <= 0) { v.hp = 1; doThrow(g, f, v, 0, 0, 6); return; }
  }
  if (b.kick || (f.combosDone >= 4 && f.mash === 0) || (b.punch && Math.abs(ix) > 0.5 && f.combosDone > 2)) { b.kick = 0; doThrow(g, f, v, ix, iz, 12); return; }
  if (f.t > f.dur) { set(v, 'hurt', 24); set(f, 'idle'); }
}
function doThrow(g: Game, f: Fighter, v: Fighter, ix: number, iz: number, dmg: number) {
  const a = ix || iz ? Math.atan2(ix, iz * 0.5) : f.yaw;
  f.yaw = f.wantYaw = a; f.mash = 0;
  set(f, 'throw', 34);
  v.x = f.x + Math.sin(a) * 0.5; v.z = f.z + Math.cos(a) * 0.5;
  v.hp -= dmg;
  knock(g, v, Math.sin(a), Math.cos(a), 7.2, 4.2); v.thrownBy = f.id; v.hitSet = [v.id]; v.y = 0.7; v.hx = Math.sin(a); v.hz = Math.cos(a); v.hurtPow = 1; v.hurtN++;
  ev(g, 'throw', f, 1, Math.sin(a), Math.cos(a), f.id, 1.2); ev(g, 'dmg', v, dmg, v.hx, v.hz, v.id, 1.6);
  if (v.hp <= 0) { g.kills++; g.score += v.def!.score; ev(g, 'ko', v, 1, v.hx, v.hz, v.id, 1); }
}
function take(g: Game, p: Pickup) {
  const h = g.hero;
  p.t = -9; // vyřadí se na konci kroku
  if (p.kind === 'food') h.hp = Math.min(h.maxHp, h.hp + 40);
  else g.score += 500;
  ev(g, 'pickup', p, p.kind === 'food' ? 1 : 2, 0, 0, h.id, 0.6);
}

// ── soupeři ──────────────────────────────────────────────────────
function walkTo(f: Fighter, x: number, z: number, sp: number): number {
  const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz);
  const s = Math.min(sp, d * 4);
  const tx = d > 0.02 ? (dx / d) * s : 0, tz = d > 0.02 ? (dz / d) * s : 0;
  f.vx += (tx - f.vx) * 0.14; f.vz += (tz - f.vz) * 0.14;
  return d;
}
function think(g: Game, f: Fighter) {
  const h = g.hero, d = f.def!;
  f.guard = Math.min(100, f.guard + 0.2);
  f.stagger = Math.max(0, f.stagger - (d.boss ? 0.12 : 0.1));
  if (f.cool > 0) f.cool--;
  if (f.state === 'block') { f.vx *= 0.8; f.vz *= 0.8; f.wantYaw = yawTo(f, h); if (f.t >= f.dur) set(f, 'idle'); return; }
  if (f.state === 'attack' && f.combo.length && f.t >= (MOVES[f.move!] as Move).cancel && alive(h)) { attack(g, f, f.combo.shift()!); return; }
  if (f.state !== 'idle') return;
  if (f.mode === 'strike' && (!f.token || (f.combo.length === 0 && f.modeT < 0))) { f.token = false; f.mode = 'retreat'; f.modeT = Math.round(rr(g, 26, 60)); f.cool = Math.round(rr(g, ...d.cool) * (f.phase2 ? 0.7 : 1)); f.ang = rnd(g) < 0.5 ? -1 : 1; }
  f.modeT++;
  const dx = h.x - f.x, dd = dist(f, h);
  if (d.boss && !f.phase2 && f.hp < f.maxHp / 2) {
    f.phase2 = true; f.stagger = 0; set(f, 'taunt', 70); f.inv = 70; ev(g, 'roar', f, 1, 0, 0, f.id, 1.6); f.cool = 10; f.token = false; f.mode = 'hold';
    if (dd < 2.6 && h.state !== 'dodge') { h.vx += Math.sign(-dx || 1) * -7; }
    return;
  }
  f.wantYaw = yawTo(f, h);
  if (!alive(h) || h.state === 'down' || h.state === 'getup' || h.state === 'fly') { // nechá hráče vstát
    f.token = false; if (f.mode === 'strike') f.mode = 'hold';
    if (dd < 1.9) walkTo(f, f.x - Math.sign(dx || 1) * 1.2, f.z, d.walk * 0.7); else walkTo(f, f.x, f.z, 0.1);
    return;
  }
  // reakce na hráčův útok
  if (h.state === 'attack' && h.t === 3 && dd < 1.9 && Math.abs(angDiff(yawTo(h, f), h.yaw)) < 0.8) {
    const q = rnd(g);
    if (d.evade && q < d.evade) { set(f, 'dodge', 24); const s = Math.sign(f.x - h.x || 1); f.vx = s * 5.4; f.vz = rr(g, -1.5, 1.5); ev(g, 'dodge', f, 1, s, 0, f.id, 0.4); return; }
    if (q < d.guard + (d.evade ?? 0)) { set(f, 'block', 44); return; }
  }
  if (f.mode === 'enter') {
    if (Math.abs(f.x - g.cam) < HALF - 0.7) { f.mode = 'hold'; f.modeT = 0; f.ang = Math.sign(f.x - h.x || 1); f.rad = rr(g, 1.9, 2.8); }
    else walkTo(f, g.cam + Math.sign(f.x - g.cam) * (HALF - 1), clamp(f.z, ZMIN + 0.3, ZMAX - 0.3), d.walk * 1.35);
    return;
  }
  if (f.mode === 'retreat') {
    walkTo(f, h.x - Math.sign(dx || 1) * (f.rad + 0.4), f.z + f.ang * 0.5, d.walk * 0.85);
    if (f.modeT > 0 && f.modeT > 46) { f.mode = 'hold'; f.modeT = 0; }
    return;
  }
  if (f.mode === 'hold') {
    // krouží v uctivé vzdálenosti, každý na svém místě kolem hráče
    if (f.modeT % 90 === 0) { f.strafe = rr(g, -1.3, 1.3); f.rad = rr(g, 1.8, 2.9) * (d.boss ? 0.95 : 1); }
    const others = g.fighters.filter((e) => !e.hero && e !== f && alive(e) && e.mode !== 'enter');
    const same = others.filter((e) => Math.sign(e.x - h.x) === f.ang).length, opp = others.length - same;
    if (same > opp + 1 && f.modeT % 60 === 30 && rnd(g) < 0.6) f.ang = -f.ang;
    if (h.x + f.ang * f.rad > g.cam + HALF - 0.3 || h.x + f.ang * f.rad < g.cam - HALF + 0.3) f.rad = 1.7;
    walkTo(f, clamp(h.x + f.ang * f.rad, g.cam - HALF + 0.4, g.cam + HALF - 0.4), clamp(h.z + f.strafe, ZMIN + 0.1, ZMAX - 0.1), d.walk * (Math.abs(f.x - h.x) > 3.4 ? 1.1 : 0.62));
    const used = g.fighters.filter((e) => e.token && e !== f).length;
    const max = 1 + (g.stage.rank >= 1 ? 1 : 0) + (g.stage.rank >= 3 ? 1 : 0);
    if (f.cool <= 0 && (used < max || d.boss) && Math.abs(f.x - g.cam) < HALF) {
      f.token = true; f.mode = 'strike'; f.modeT = 0;
      const list = f.phase2 && d.phase2 ? d.phase2 : d.combos;
      f.combo = [...list[Math.floor(rnd(g) * list.length)]];
    }
    return;
  }
  // strike: dojít na dosah a zaútočit
  if (!f.combo.length) { f.modeT = -9; return; }
  const mv: Move = MOVES[f.combo[0]];
  const ranged = f.combo[0] === 'bThrow', rush = !!mv.dash || !!mv.air;
  const want = ranged ? 3.4 : rush ? (f.combo[0] === 'bBelly' ? 1.3 : 2.5) : mv.arc === -1 ? 1.1 : mv.reach * 0.86;
  const side = Math.sign(f.x - h.x || 1);
  walkTo(f, clamp(h.x + side * want, g.cam - HALF + 0.3, g.cam + HALF - 0.3), h.z, d.walk * 1.2);
  const reachNow = rush || ranged ? dd < want + 1.6 && dd > want * 0.55 && Math.abs(h.z - f.z) < 0.5 : dd < mv.reach + mv.lunge * 0.7 && Math.abs(h.z - f.z) < 0.6;
  if (reachNow || (f.modeT > 100 && dd < mv.reach + mv.lunge + 0.4)) { attack(g, f, f.combo.shift()!); f.modeT = f.combo.length ? 0 : -9; } else if (f.modeT > 200) { f.token = false; f.combo = []; f.mode = 'hold'; f.cool = 30; f.modeT = 0; }
}

function spawn(g: Game) {
  const w = g.stage.waves[g.waveIdx];
  while (g.spawned < w.spawns.length && (g.waveT >= w.spawns[g.spawned].delay || (g.spawned > 0 && !g.fighters.some((e) => !e.hero && e.hp > 0)))) {
    const s = w.spawns[g.spawned++];
    const sd = s.side === 'L' ? -1 : 1;
    const f = mk(g, s.k, g.cam + sd * (HALF + 1.5), rr(g, -1.2, 1.2));
    f.yaw = f.wantYaw = -sd * Math.PI / 2; f.ang = sd;
    if (f.def!.ride) { set(f, 'ride'); f.x = g.cam + sd * (HALF + 6); f.vx = -sd * 7.4; f.passes = 2; f.z = clamp(g.hero.z, -1, 1); ev(g, 'engine', f, 1, -sd, 0, f.id); }
    if (f.def!.boss) { g.boss = f; ev(g, 'boss', f, 1, 0, 0, f.id); f.cool = 90; }
    g.fighters.push(f);
  }
}
function rideStep(g: Game, f: Fighter) {
  f.t++;
  f.yaw = f.wantYaw = f.vx > 0 ? Math.PI / 2 : -Math.PI / 2;
  f.x += f.vx * DT;
  const h = g.hero;
  if (Math.abs(f.x - h.x) > 2.5 && Math.sign(h.x - f.x) === Math.sign(f.vx)) f.z += clamp(h.z - f.z, -0.6, 0.6) * DT * 0.8;
  for (const e of g.fighters) {
    if (e === f || !alive(e) || f.hitSet.includes(e.id) || ['down', 'fly', 'getup', 'grabbed', 'ride'].includes(e.state)) continue;
    if (Math.abs(e.x - f.x) < 0.75 && Math.abs(e.z - f.z) < 0.5 && e.y < 0.7) {
      f.hitSet.push(e.id);
      hurt(g, f, e, { ...MOVES.eKick, dmg: 13, push: 5, pop: 4, unblock: true, heavy: true, stop: 9 }, Math.sign(f.vx), Math.sign(e.z - f.z) * 0.4);
    }
  }
  for (const p of g.props) if (!p.broken && Math.abs(p.x - f.x) < 0.7 && Math.abs(p.z - f.z) < 0.55) breakProp(g, p, Math.sign(f.vx), 0);
  if (Math.sign(f.vx) * (f.x - g.cam) > HALF + 4) {
    if (--f.passes > 0) { f.vx = -f.vx; f.hitSet = []; f.z = clamp(h.z + rr(g, -0.4, 0.4), -1.2, 1.2); ev(g, 'engine', f, 1, Math.sign(f.vx), 0, f.id); } else { set(f, 'idle'); f.vx = 0; f.x = g.cam + Math.sign(f.x - g.cam) * (HALF + 1.2); f.mode = 'enter'; f.ang = Math.sign(f.x - g.cam); }
  }
}

// ── krok fyziky postavy ──────────────────────────────────────────
function stepBody(g: Game, f: Fighter) {
  f.t++;
  if (f.inv > 0) f.inv--;
  if (f.flash > 0) f.flash--;
  const air = f.y > 0 || f.vy > 0;
  if (air) {
    f.vy -= GRAV * DT * (f.state === 'fly' ? 0.82 : f.state === 'air' && f.vy < 0 ? 1.18 : 1); // dolů padá o něco rychleji, skok má váhu
    f.y += f.vy * DT;
    if (f.y <= 0) {
      f.y = 0;
      if (f.state === 'fly') {
        const hard = -f.vy;
        ev(g, 'thud', f, clamp(hard / 6, 0.3, 1.5), f.vx, f.vz, f.id);
        if (f.bounces < 1 && hard > 3.6) { f.bounces++; f.vy = hard * 0.34; f.y = 0.01; f.vx *= 0.62; f.vz *= 0.62; } else { f.vy = 0; set(f, 'down', f.hero ? 60 : Math.round(rr(g, 50, 85))); f.juggle = 0; f.thrownBy = 0; f.mash = 0; }
      } else { f.vy = 0; if (f.state === 'air') { set(f, 'idle'); ev(g, 'land', f); const k = g.moving ? 0.94 : 0.45; f.vx *= k; f.vz *= k; /* kdo drží směr, plynule běží dál */ } }
    }
  }
  switch (f.state) {
    case 'attack': runAttack(g, f); break;
    case 'hurt': f.vx *= 0.86; f.vz *= 0.86; if (f.t >= f.dur) set(f, 'idle'); break;
    case 'dizzy': case 'taunt': f.vx *= 0.88; f.vz *= 0.88; if (f.t >= f.dur) { set(f, 'idle'); f.stagger = 0; } break;
    case 'dodge': if (f.t > 11) { f.vx *= 0.86; f.vz *= 0.86; } if (f.t >= f.dur) set(f, 'idle'); break;
    case 'throw': case 'pickup': f.vx *= 0.8; f.vz *= 0.8; if (f.t >= f.dur) set(f, 'idle'); break;
    case 'put': f.vx *= 0.8; f.vz *= 0.8; if (f.t === PUT_AT && f.carry) { const d = THINGS[f.carry.kind]; release(g, f, { vx: 0, vy: 0, vz: 0 }, (f.carry.kind === 'barrel' ? 0.28 : d.h) + 0.06, 0.52, false); } if (f.t >= f.dur) set(f, 'idle'); break;
    case 'hurl': f.vx *= 0.8; f.vz *= 0.8; if (f.t === HURL_AT) hurlNow(g, f); if (f.t >= f.dur) set(f, 'idle'); break;
    case 'down':
      f.vx *= 0.9; f.vz *= 0.9; f.inv = 2;
      if (f.hp <= 0) { set(f, 'dead', 150); break; }
      if (f.t + f.mash >= f.dur) { set(f, 'getup', f.hero ? 32 : 40); f.stagger = 0; }
      break;
    case 'getup': f.vx = f.vz = 0; f.inv = Math.max(f.inv, 3); if (f.t >= f.dur) { set(f, 'idle'); f.inv = f.hero ? 45 : 8; f.mode = 'hold'; f.modeT = 1; f.cool = Math.max(f.cool, 30); } break;
    case 'dead':
      f.vx *= 0.9; f.vz *= 0.9;
      if (f.hero) break;
      if (f.t > 210) f.gone = true;
      break;
    case 'grabbed': {
      const o = g.fighters.find((e) => e.id === f.hitBy);
      if (!o || o.state !== 'grab') { set(f, 'idle'); break; }
      const k = 0.35;
      f.x += (o.x + Math.sin(o.yaw) * 0.62 - f.x) * k; f.z += (o.z + Math.cos(o.yaw) * 0.62 - f.z) * k; f.yaw = f.wantYaw = o.yaw + Math.PI; f.vx = f.vz = 0;
      break;
    }
    default: break;
  }
  // hozené tělo sráží ostatní
  if (f.state === 'fly' && f.thrownBy && Math.hypot(f.vx, f.vz) > 2) {
    for (const e of g.fighters) {
      if (e.hero || e === f || !standing(e) || f.hitSet.includes(e.id) || dist(e, f) > 0.75 || f.y > 1.5) continue;
      f.hitSet.push(e.id);
      const l = Math.hypot(f.vx, f.vz);
      hurt(g, g.hero, e, { ...MOVES.overhand, dmg: 12, push: 4 }, f.vx / l, f.vz / l); f.vx *= 0.6;
    }
    for (const p of g.props) if (!p.broken && dist(p, f) < 0.7 && f.y < 1) { const l = Math.hypot(f.vx, f.vz) || 1; hitProp(g, p, { ...MOVES.overhand, dmg: 30 }, f.vx / l, f.vz / l); }
  }
  f.x += f.vx * DT; f.z += f.vz * DT;
  if (f.z < ZMIN || f.z > ZMAX) { f.z = clamp(f.z, ZMIN, ZMAX); if (f.state === 'fly') f.vz *= -0.4; else f.vz = 0; }
  const lim = f.hero ? 0.35 : f.mode === 'enter' && f.state !== 'fly' ? -9 : 0.2;
  if ((g.waveActive && (f.hp > 0 || f.state === 'fly')) || f.hero) { // poražený zůstane ležet, kde padl
    const a = Math.max(0.4, g.cam - HALF + lim), b = Math.min(g.stage.length + (g.phase === 'clear' ? 9 : -0.4), g.cam + HALF - lim);
    if (f.x < a || f.x > b) { f.x = clamp(f.x, a, b); if (f.state === 'fly') { if (Math.abs(f.vx) > 4) ev(g, 'wall', f, 1, f.vx, 0, f.id, 1); f.vx *= -0.35; } else f.vx = 0; }
  }
  const turn = f.state === 'idle' || f.state === 'block' || f.state === 'dodge' ? 0.2 : f.state === 'air' ? 0.14 : f.state === 'hurl' && f.t < HURL_AT ? 0.34 : 0;
  if (turn) f.yaw += angDiff(f.wantYaw, f.yaw) * turn;
}

/** Čitelnost davu: kdo zrovna neútočí, ustoupí letícím, ležícím i sousedům v zákrytu. Rozhodování soupeřů se nemění. */
function spread(g: Game) {
  const h = g.hero, calm = g.fighters.filter((f) => !f.hero && alive(f) && f.state === 'idle' && f.y <= 0 && !f.token && f.mode !== 'enter');
  const nudge = (f: Fighter, x: number, z: number, k: number) => { f.x += x * k; f.z = clamp(f.z + z * k, ZMIN, ZMAX); };
  for (const [i, a] of calm.entries()) for (const b of calm.slice(i + 1)) { // vedle sebe, ne za sebou
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz * 0.6); if (d > 0.95) continue;
    const s = Math.abs(dx) > 0.04 ? Math.sign(dx) : a.id < b.id ? 1 : -1, k = (0.95 - d) * 0.045; nudge(a, -s, -Math.sign(dz) * 0.5, k); nudge(b, s, Math.sign(dz) * 0.5, k);
  }
  for (const v of g.fighters) {
    if (v.gone || (v.state !== 'fly' && v.state !== 'down')) continue;
    const l = Math.hypot(v.hx, v.hz) || 1, half = v.state === 'down' ? 0.6 * v.scale : 0; // ležící zabírá místo od hlavy k patě
    for (const e of calm) { const al = clamp(((e.x - v.x) * v.hx + (e.z - v.z) * v.hz) / l, -half, half), dx = e.x - v.x - (v.hx / l) * al, dz = e.z - v.z - (v.hz / l) * al || 0.01, d = Math.hypot(dx, dz) || 0.01, m = v.state === 'fly' ? 0.95 : 0.62; if (e !== v && d < m) nudge(e, dx / d, dz / d, Math.min(0.045, (m - d) * 0.14)); }
    if (v.hero || v.state !== 'fly' || v.thrownBy || v.y > 1.7) continue; // letící tělo nepadá hráči do náruče
    const dx = v.x - h.x, dz = v.z - h.z, d = Math.hypot(dx, dz) || 0.01; if (d < 0.95) nudge(v, dx / d, dz / d, Math.min(0.03, (0.95 - d) * 0.13));
  }
}
function separate(g: Game) {
  spread(g);
  const L = g.fighters.filter((f) => standing(f) && f.state !== 'ride' && f.y < 0.6);
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j];
    if (a.state === 'grab' || b.state === 'grab' || a.move === 'bDash' || b.move === 'bDash') continue;
    const extra = !a.hero && !b.hero ? 0.14 : 0.04;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, m = a.r + b.r + extra;
    if (d >= m) continue;
    const p = (m - d) * 0.35, ma = b.mass / (a.mass + b.mass);
    a.x -= (dx / d) * p * ma; a.z -= (dz / d) * p * ma; b.x += (dx / d) * p * (1 - ma); b.z += (dz / d) * p * (1 - ma);
  }
  for (const f of L) for (const p of g.props) {
    if (p.broken || f.y > 0.75) continue;
    const dx = f.x - p.x, dz = f.z - p.z, d = Math.hypot(dx, dz) || 0.01, m = f.r + p.r - 0.04;
    if (d < m && f.state === 'idle' && Math.abs(f.vx) > 0.5 && f.vx * dx < 0 && Math.abs(f.vz) < Math.abs(f.vx)) {
      // jde proti překážce: sám ji obejde tou stranou, kde je místo
      let side = dz >= 0 ? 1 : -1;
      if (side < 0 && p.z - m < ZMIN) side = 1; else if (side > 0 && p.z + m > ZMAX) side = -1;
      f.z += side * 0.035; f.x += Math.sign(dx) * Math.min(0.05, Math.max(0, Math.sqrt(Math.max(0, m * m - dz * dz)) - Math.abs(dx)));
    } else if (d < m) { const k = Math.min(f.y > 0 ? 0.05 : 0.1, (m - d) * 0.6); f.x += (dx / d) * k; f.z += (dz / d) * k + (Math.abs(dz) < 0.05 ? 0.01 : 0); // ze vzduchu sklouzne, neodskočí
      if (p.kind === 'barrel') p.vx -= (dx / d) * 0.12; }
  }
}
function stepProps(g: Game) {
  for (const p of g.props) {
    if (p.broken) continue;
    if (p.shake > 0) p.shake--;
    const sp = Math.hypot(p.vx, p.vz);
    if (sp < 0.03) { p.vx = p.vz = 0; continue; }
    p.x += p.vx * DT; p.z += p.vz * DT; p.roll += p.vx * DT / 0.29;
    p.vx *= p.kind === 'bin' ? 0.965 : 0.991; p.vz *= p.kind === 'bin' ? 0.95 : 0.97;
    if (p.z < ZMIN || p.z > ZMAX) { p.z = clamp(p.z, ZMIN, ZMAX); p.vz *= -0.5; }
    if (p.x < 0.5 || p.x > g.stage.length - 0.5) { p.vx *= -0.5; p.x = clamp(p.x, 0.5, g.stage.length - 0.5); }
    if (sp > 1.8) {
      for (const e of g.fighters) {
        if (e.hero || !standing(e) || p.hitSet.includes(e.id) || dist(e, p) > p.r + e.r + 0.05 || e.state === 'ride') continue;
        p.hitSet.push(e.id);
        hurt(g, g.hero, e, { ...MOVES.sweep, dmg: 14, push: 2.5, pop: 3.4, heavy: true, stop: 6 }, p.vx / sp, p.vz / sp); p.vx *= 0.75;
      }
      for (const q of g.props) if (q !== p && !q.broken && dist(p, q) < p.r + q.r) { if (q.kind === 'barrel') { q.vx = p.vx * 0.8; q.hitSet = []; p.vx *= -0.2; ev(g, 'metal', q, 1, p.vx, 0, q.id, 0.5); q.x += Math.sign(q.vx) * 0.05; } else breakProp(g, q, p.vx / sp, p.vz / sp); }
    }
  }
  g.props = g.props.filter((p) => !p.broken);
}

export function update(g: Game, inp: Input): void {
  g.events = [];
  if (g.slow > 0) g.slow--;
  g.phaseT++;
  if (g.stop > 0) { // zastavený obraz: jen si zapamatuj stisky
    g.stop--;
    for (const k of ['punch', 'kick', 'jump', 'dodge', 'special'] as const) if (inp[k]) g.buf[k] = k === 'punch' || k === 'kick' ? 18 : 11;
    return;
  }
  g.t++;
  const h = g.hero;
  if (h.alert > 0) h.alert--;
  if (['attack', 'block', 'hurt', 'dizzy', 'grab', 'throw'].includes(h.state) || g.fighters.some((e) => !e.hero && alive(e) && dist(e, h) < 3.6)) h.alert = 70;
  g.near = g.phase === 'play' && h.state === 'idle' && !h.weapon && !h.carry && !pickTarget(g, h, 0, 0, 1.6) ? reachable(g, h)?.id ?? 0 : 0;
  { const l = Math.hypot(inp.x, inp.y) || 1; if (g.phase === 'play') aimMark(g, h, inp.x / Math.max(1, l), inp.y / Math.max(1, l)); else g.aim = null; }
  if (g.phase === 'over' || g.phase === 'win') { for (const f of g.fighters) stepBody(g, f); return; }
  if (g.phase === 'intro' && (inp.x || inp.y || inp.punch || inp.kick || inp.jump || inp.dodge || inp.special)) g.phase = 'play'; // hráč nečeká na konec úvodu
  if (g.phase === 'intro') {
    h.vx = h.x < 2.6 ? 1.7 : h.vx * 0.85; h.wantYaw = Math.PI / 2;
    if (g.phaseT > 130) g.phase = 'play';
  } else if (g.phase === 'clear') {
    if (h.state === 'idle') { h.run = g.phaseT > 60; h.vx = g.phaseT > 60 ? 4.6 : h.vx * 0.85; h.vz *= 0.8; h.wantYaw = Math.PI / 2; }
    if (g.phaseT > 210) {
      if (g.stageIdx + 1 >= STAGES.length) { g.phase = 'win'; g.phaseT = 0; h.vx = 0; h.run = false; set(h, 'taunt', 1e9); ev(g, 'win', h); } else startStage(g, g.stageIdx + 1);
      return;
    }
  } else {
    controlHero(g, inp);
    const w = g.stage.waves[g.waveIdx];
    if (w && !g.waveActive && h.x >= w.at - 0.3) { g.waveActive = true; g.waveT = 0; g.spawned = 0; g.go = 0; }
    if (w && g.waveActive) {
      g.waveT++;
      spawn(g);
      if (g.spawned >= w.spawns.length && !g.fighters.some((e) => !e.hero && e.hp > 0)) {
        g.waveActive = false; g.waveIdx++; g.boss = null;
        if (g.waveIdx >= g.stage.waves.length) { g.phase = 'clear'; g.phaseT = 0; g.score += 1000 + h.hp * 10; ev(g, 'clear', h); } else { g.go = 180; ev(g, 'go', h); }
      }
    }
    for (const f of g.fighters) if (!f.hero && alive(f) && f.state !== 'ride') think(g, f);
  }
  if (g.go > 0) g.go--;
  if (g.comboT > 0 && --g.comboT === 0) g.combo = 0;
  for (const f of g.fighters) { if (f.state === 'ride') { if (f.flash > 0) f.flash--; rideStep(g, f); } else stepBody(g, f); }
  separate(g);
  stepProps(g);
  stepMissiles(g);
  for (const p of g.pickups) {
    p.t++; p.vy -= 14 * DT; p.y += p.vy * DT; p.x += p.vx * DT;
    if (p.y <= 0) { p.y = 0; p.vy = p.vy < -1.5 ? -p.vy * 0.35 : 0; p.vx *= 0.6; }
    if (p.t > 20 && h.hp > 0 && dist(p, h) < 0.6 && h.y < 0.5 && (p.kind === 'coin' || (p.kind === 'food' && h.hp < h.maxHp))) take(g, p);
  }
  g.pickups = g.pickups.filter((p) => p.t >= 0);
  for (const s of g.shots) {
    s.t++; s.x += s.vx * DT; s.z += s.vz * DT;
    for (const e of g.fighters) {
      if ((s.team === 1) !== e.hero || !alive(e) || ['down', 'getup'].includes(e.state) || dist(e, s) > 0.45 || e.y > 1.1) continue;
      const l = Math.hypot(s.vx, s.vz);
      if (e.hero && e.state === 'block' && e.t <= 12) { s.vx *= -1.5; s.vz *= -1.5; s.team = 0; s.dmg = 34; e.t = 2; g.stop = 8; g.slow = 24; ev(g, 'parry', e, 1, -s.vx, 0, e.id, 1.35); } else {
        hurt(g, null, e, { ...MOVES.eCross, dmg: s.dmg, push: 2, limb: 'weapon', heavy: s.team === 0, stop: 7 }, s.vx / l, s.vz / l);
        if (e.state !== 'dodge') s.dead = true;
      }
    }
    if (s.t > 150) s.dead = true;
  }
  g.shots = g.shots.filter((s) => !s.dead);
  for (const w of g.wrecks) { w.t++; w.x += w.vx * DT; w.vx *= 0.965; }
  g.fighters = g.fighters.filter((f) => !f.gone);
  // smrt hráče
  if (h.state === 'dead' && h.t === 90) {
    if (g.lives > 0) {
      g.lives--; h.hp = h.maxHp; set(h, 'getup', 40); h.inv = 150; g.rage = Math.max(g.rage, 50); h.weapon = null; h.carry = null; ev(g, 'respawn', h, 1, 0, 0, h.id, 1);
      for (const e of g.fighters) if (!e.hero && standing(e) && dist(e, h) < 3.2 && e.state !== 'ride') { const l = dist(e, h) || 1; e.token = false; knock(g, e, (e.x - h.x) / l, (e.z - h.z) / l, 5, 3); }
    } else { g.phase = 'over'; g.phaseT = 0; ev(g, 'gameover', h); }
  }
  // kamera
  const w = g.stage.waves[g.waveIdx];
  const lock = g.waveActive && w ? w.at : null;
  const want = lock ?? clamp(h.x + Math.sin(h.yaw) * 0.5 + h.vx * 0.12, HALF - 0.4, g.stage.length - HALF + 0.4);
  const k = lock !== null ? 0.06 : 0.07;
  if (!(g.phase === 'clear' && g.phaseT > 60)) g.cam += (want - g.cam) * k;
}
