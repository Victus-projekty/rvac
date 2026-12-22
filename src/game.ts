// Rváč – herní logika. Bez DOM, aby šla spustit i v Node (tools/sim.ts).

import { ENEMIES, HERO_PAL, STAGES, type EnemyKind, type Pal, type Stage } from './stages.ts';

export const W = 480;
export const H = 270;
export const FLOOR_TOP = 180;
export const FLOOR_BOTTOM = 256;
const GRAV = 0.26;

export interface Attack {
  start: number; active: number; recover: number;
  dmg: number; reach: number; push: number;
  ko?: boolean; air?: boolean; heavy?: boolean;
  pose: 'punch' | 'punch2' | 'upper' | 'kick' | 'jkick' | 'knee' | 'swing' | 'throw';
}

export const ATTACKS: Record<string, Attack> = {
  punch: { start: 3, active: 3, recover: 7, dmg: 4, reach: 25, push: 1.5, pose: 'punch' },
  punch2: { start: 3, active: 3, recover: 8, dmg: 5, reach: 25, push: 1.5, pose: 'punch2' },
  upper: { start: 5, active: 4, recover: 15, dmg: 9, reach: 24, push: 3, ko: true, heavy: true, pose: 'upper' },
  kick: { start: 6, active: 4, recover: 12, dmg: 7, reach: 31, push: 3.5, pose: 'kick' },
  jkick: { start: 2, active: 60, recover: 0, dmg: 10, reach: 30, push: 3, ko: true, air: true, heavy: true, pose: 'jkick' },
  knee: { start: 4, active: 2, recover: 10, dmg: 6, reach: 22, push: 0, pose: 'knee' },
  throw: { start: 0, active: 0, recover: 20, dmg: 0, reach: 0, push: 0, pose: 'throw' },
  swing: { start: 6, active: 4, recover: 12, dmg: 12, reach: 38, push: 3, ko: true, heavy: true, pose: 'swing' },
  ePunch: { start: 12, active: 3, recover: 18, dmg: 6, reach: 25, push: 2, pose: 'punch' },
  eKick: { start: 13, active: 4, recover: 18, dmg: 8, reach: 31, push: 3, pose: 'kick' },
  heavy: { start: 20, active: 4, recover: 24, dmg: 14, reach: 29, push: 4, ko: true, heavy: true, pose: 'upper' },
  ePipe: { start: 16, active: 4, recover: 22, dmg: 11, reach: 37, push: 3, ko: true, heavy: true, pose: 'swing' },
  eJkick: { start: 4, active: 60, recover: 0, dmg: 12, reach: 30, push: 3, ko: true, air: true, heavy: true, pose: 'jkick' },
};

export type State =
  | 'idle' | 'walk' | 'attack' | 'jump' | 'hurt' | 'fall' | 'down' | 'getup'
  | 'grab' | 'grabbed' | 'thrown' | 'dead' | 'ride';

export interface Fighter {
  id: number;
  kind: EnemyKind | 'hero';
  name: string;
  hero: boolean;
  boss: boolean;
  pal: Pal;
  scale: number;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  face: 1 | -1;
  hp: number; maxHp: number;
  state: State;
  t: number; // snímky ve stavu
  atk: Attack | null;
  at: number; // snímky od začátku útoku
  atkHit: Set<number>;
  combo: number; comboT: number;
  stun: number; stunT: number;
  hurtDur: number;
  inv: number;
  grabbing: number; grabbedBy: number; knees: number;
  cool: number;
  role: 'attack' | 'wait';
  offX: number; offY: number;
  weapon: number; // zbývající údery trubkou
  walk: number; // fáze chůze pro animaci
  gone: boolean;
  dying: boolean;
  rideDir: 1 | -1; rideWait: number;
  entered: boolean;
  slot: number; // strana, ze které útočí (-1 vlevo, 1 vpravo)
}

export interface Prop { id: number; x: number; y: number; kind: 'bin' | 'crate' | 'barrel'; hp: number; drop: 'food' | 'pipe' | 'coin' | null; broken: boolean; shake: number }
export interface Pickup { x: number; y: number; kind: 'food' | 'pipe' | 'coin'; t: number }
export interface Particle { x: number; y: number; z: number; vx: number; vz: number; t: number; life: number; kind: 'spark' | 'big' | 'debris' | 'dust'; color: string }
export interface FloatText { x: number; y: number; t: number; text: string; color: string }

export interface Input { x: number; y: number; punch: boolean; kick: boolean; jump: boolean }

export type Phase = 'intro' | 'play' | 'clear' | 'over' | 'win';

export interface Game {
  stageIdx: number;
  stage: Stage;
  phase: Phase;
  phaseT: number;
  frame: number;
  camX: number;
  camLock: number | null;
  waveIdx: number;
  waveActive: boolean;
  queue: { k: EnemyKind; side: 'L' | 'R'; at: number }[];
  waveT: number;
  fighters: Fighter[];
  hero: Fighter;
  props: Prop[];
  pickups: Pickup[];
  particles: Particle[];
  texts: FloatText[];
  lives: number;
  score: number;
  events: string[];
  hitstop: number;
  shake: number;
  lastHit: { id: number; t: number };
  seed: number;
  nextId: number;
}

// ── náhoda (deterministická, kvůli testům) ──────────────────────
function rnd(g: Game): number {
  g.seed = (g.seed + 0x6d2b79f5) | 0;
  let t = g.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rr = (g: Game, a: number, b: number) => a + rnd(g) * (b - a);
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const sign = (v: number): 1 | -1 => (v < 0 ? -1 : 1);

function newFighter(g: Game, kind: EnemyKind | 'hero', x: number, y: number): Fighter {
  const def = kind === 'hero' ? null : ENEMIES[kind];
  const hp = def ? Math.round(def.hp * (1 + 0.12 * g.stageIdx)) : 100;
  return {
    id: g.nextId++, kind, name: def ? def.name : 'Vojta', hero: !def, boss: !!def?.boss,
    pal: def ? def.pal : HERO_PAL, scale: def ? def.scale : 1,
    x, y, z: 0, vx: 0, vy: 0, vz: 0, face: 1, hp, maxHp: hp,
    state: def?.ride ? 'ride' : 'idle', t: 0, atk: null, at: 0, atkHit: new Set(),
    combo: 0, comboT: 0, stun: 0, stunT: 0, hurtDur: 16, inv: 0,
    grabbing: -1, grabbedBy: -1, knees: 0, cool: 40, role: 'wait',
    offX: 0, offY: 0, weapon: 0, walk: 0, gone: false, dying: false, rideDir: 1, rideWait: 0, entered: false, slot: 1,
  };
}

export function newGame(stageIdx = 0, seed = 12345): Game {
  const g = {
    stageIdx: 0, stage: STAGES[0], phase: 'intro', phaseT: 0, frame: 0, camX: 0, camLock: null,
    waveIdx: 0, waveActive: false, queue: [], waveT: 0, fighters: [], hero: null as unknown as Fighter,
    props: [], pickups: [], particles: [], texts: [], lives: 2, score: 0, events: [], hitstop: 0, shake: 0,
    lastHit: { id: -1, t: 0 }, seed, nextId: 1,
  } as Game;
  startStage(g, stageIdx);
  return g;
}

export function startStage(g: Game, idx: number): void {
  const keepHp = g.hero ? Math.min(100, g.hero.hp + 50) : 100;
  g.stageIdx = idx;
  g.stage = STAGES[idx];
  g.phase = 'intro';
  g.phaseT = 0;
  g.camX = 0;
  g.camLock = null;
  g.waveIdx = 0;
  g.waveActive = false;
  g.queue = [];
  g.fighters = [];
  g.pickups = [];
  g.particles = [];
  g.texts = [];
  g.hero = newFighter(g, 'hero', 60, 220);
  g.hero.hp = keepHp;
  g.fighters.push(g.hero);
  g.props = g.stage.props.map((p) => ({ ...p, id: g.nextId++, hp: 2, broken: false, shake: 0 }));
}

export const dmgMul = (g: Game) => 1 + 0.15 * g.stageIdx;

function setState(f: Fighter, s: State): void {
  f.state = s;
  f.t = 0;
  if (s !== 'attack' && s !== 'jump' && s !== 'grab') f.atk = null;
}

function startAttack(f: Fighter, key: string): void {
  const a = ATTACKS[key];
  f.atk = a;
  f.at = 0;
  f.atkHit = new Set();
  if (!a.air && f.state !== 'grab') setState(f, 'attack');
}

const isAlive = (f: Fighter) => !f.dying && !f.gone && f.hp > 0;
const enemies = (g: Game) => g.fighters.filter((f) => !f.hero && !f.gone);

function hittable(f: Fighter): boolean {
  if (f.inv > 0 || f.gone || f.dying) return false;
  return !['fall', 'down', 'getup', 'thrown', 'dead'].includes(f.state);
}

// ── zásahy ───────────────────────────────────────────────────────
function spark(g: Game, x: number, y: number, z: number, big: boolean): void {
  g.particles.push({ x, y, z, vx: 0, vz: 0, t: 0, life: big ? 14 : 9, kind: big ? 'big' : 'spark', color: '#fff4c2' });
}

function debris(g: Game, x: number, y: number, color: string, n: number): void {
  for (let i = 0; i < n; i++) {
    g.particles.push({ x, y, z: rr(g, 4, 20), vx: rr(g, -2.2, 2.2), vz: rr(g, 1.5, 4), t: 0, life: 50, kind: 'debris', color });
  }
}

function dust(g: Game, x: number, y: number): void {
  for (let i = 0; i < 4; i++) {
    g.particles.push({ x: x + rr(g, -10, 10), y, z: 1, vx: rr(g, -0.7, 0.7), vz: rr(g, 0.2, 0.7), t: 0, life: 22, kind: 'dust', color: '#cfc8b8' });
  }
}

function release(g: Game, f: Fighter): void {
  if (f.grabbing >= 0) {
    const o = g.fighters.find((x) => x.id === f.grabbing);
    if (o && o.state === 'grabbed') { setState(o, 'hurt'); o.hurtDur = 10; o.grabbedBy = -1; }
    f.grabbing = -1;
  }
  if (f.grabbedBy >= 0) {
    const o = g.fighters.find((x) => x.id === f.grabbedBy);
    if (o && o.state === 'grab') { setState(o, 'idle'); o.grabbing = -1; }
    f.grabbedBy = -1;
  }
}

function knockDown(g: Game, f: Fighter, dir: number, push: number): void {
  release(g, f);
  setState(f, 'fall');
  f.vz = 3.1;
  f.vx = dir * push;
  f.vy = 0;
  f.z = Math.max(f.z, 1);
  f.stun = 0;
}

function damage(g: Game, att: Fighter | null, def: Fighter, dmg: number, dir: number, a: Attack | null): void {
  const amount = att && !att.hero ? dmg * dmgMul(g) : dmg;
  def.hp -= amount;
  if (att?.hero || !att) {
    g.score += Math.round(amount) * 10;
    g.lastHit = { id: def.id, t: 200 };
  }
  def.stun++;
  def.stunT = 70;
  const heavy = !!a?.heavy;
  g.events.push(def.hero ? 'ouch' : heavy ? 'heavy' : 'hit');
  g.hitstop = heavy ? 6 : 3;
  if (heavy) g.shake = 5;
  spark(g, def.x - dir * 6 * def.scale, def.y, def.z + 36 * def.scale, heavy);

  if (def.hero) { def.combo = 0; }

  const dead = def.hp <= 0;
  const armored = def.boss && def.state === 'attack' && !!def.atk?.heavy;
  const ko = dead || (a?.ko && (!def.boss || def.stun >= 3)) || (!def.boss && !def.hero && def.stun >= 5) || (def.boss && def.stun >= 5) || (def.hero && def.stun >= 4) || def.state === 'jump';
  if (dead) {
    def.hp = 0;
    if (!def.hero) {
      g.score += ENEMIES[def.kind as EnemyKind].score;
      g.texts.push({ x: def.x, y: def.y, t: 0, text: '+' + ENEMIES[def.kind as EnemyKind].score, color: '#ffd84a' });
      g.events.push(def.boss ? 'bossko' : 'ko');
      if (def.boss) g.hitstop = 24;
    }
  }
  if (ko) {
    knockDown(g, def, dir, heavy ? 3 : 2.4);
  } else if (!armored) {
    release(g, def);
    setState(def, 'hurt');
    def.hurtDur = def.boss ? 9 : 16;
    def.vx = dir * (a?.push ?? 2);
  }
}

function checkHits(g: Game, f: Fighter): void {
  const a = f.atk!;
  const targets = f.hero ? enemies(g) : [g.hero];
  for (const t of targets) {
    if (t === f || f.atkHit.has(t.id) || !hittable(t)) continue;
    if (t.state === 'grabbed') continue;
    const dx = (t.x - f.x) * f.face;
    if (dx < -6 || dx > a.reach * f.scale + 6) continue;
    if (Math.abs(t.y - f.y) > 9) continue;
    if (a.air ? Math.abs(t.z - f.z) > 34 : t.z > 26) continue;
    if (t.state === 'ride') {
      // sraženého skútristu shodíme ze stroje
      t.state = 'idle';
      debris(g, t.x, t.y, '#c9302c', 6);
      g.events.push('crash');
      damage(g, f, t, 4, f.face, { ...a, ko: true });
      f.atkHit.add(t.id);
      continue;
    }
    f.atkHit.add(t.id);
    damage(g, f, t, a.dmg, f.face, a);
    if (f.hero && f.weapon > 0 && a.pose === 'swing') {
      f.weapon--;
      if (f.weapon === 0) { g.texts.push({ x: f.x, y: f.y, t: 0, text: 'trubka praskla', color: '#bbb' }); debris(g, f.x + f.face * 20, f.y, '#9aa0a6', 5); }
    }
    if (!a.air) break;
  }
  if (f.hero) {
    for (const p of g.props) {
      if (p.broken || f.atkHit.has(p.id)) continue;
      const dx = (p.x - f.x) * f.face;
      if (dx < -4 || dx > a.reach + 10 || Math.abs(p.y - f.y) > 10) continue;
      f.atkHit.add(p.id);
      p.hp--;
      p.shake = 8;
      g.events.push('wood');
      if (p.hp <= 0) {
        p.broken = true;
        debris(g, p.x, p.y, p.kind === 'bin' ? '#6c7a6a' : p.kind === 'barrel' ? '#8a4b2a' : '#b48a4e', 9);
        g.events.push('break');
        g.score += 50;
        if (p.drop) g.pickups.push({ x: p.x, y: p.y + 2, kind: p.drop, t: 0 });
      }
    }
  }
}

// ── hrdina ────────────────────────────────────────────────────────
function updateHero(g: Game, h: Fighter, inp: Input): void {
  const canAct = h.state === 'idle' || h.state === 'walk';
  if (h.state === 'grab') {
    const e = g.fighters.find((f) => f.id === h.grabbing);
    if (!e || e.state !== 'grabbed') { h.grabbing = -1; setState(h, 'idle'); return; }
    e.x = h.x + h.face * 17;
    e.y = h.y;
    e.face = (-h.face) as 1 | -1;
    if (h.atk) {
      h.at++;
      if (h.at === h.atk.start) {
        damage(g, h, e, h.atk.dmg, h.face, h.atk);
        if (e.state === 'grabbed') { e.t = 0; }
        h.knees++;
      }
      if (h.at >= h.atk.start + h.atk.active + h.atk.recover) {
        h.atk = null;
        if (h.knees >= 3 && e.state === 'grabbed') doThrow(g, h, e, h.face);
      }
      return;
    }
    if (inp.punch) { startAttack(h, 'knee'); return; }
    if (inp.kick || inp.jump) { doThrow(g, h, e, inp.x !== 0 ? sign(inp.x) : h.face); return; }
    if ((inp.x !== 0 && sign(inp.x) !== h.face) || h.t > 100) {
      release(g, h);
      setState(h, 'idle');
      e.vx = h.face * 2;
    }
    return;
  }

  if (!canAct) return;

  if (inp.jump) {
    setState(h, 'jump');
    h.vz = 4.5;
    h.vx = inp.x * 1.9;
    h.vy = inp.y * 0.9;
    if (inp.x) h.face = sign(inp.x);
    g.events.push('jump');
    return;
  }
  if (inp.punch) {
    if (h.weapon > 0) { startAttack(h, 'swing'); g.events.push('whoosh'); return; }
    h.combo = h.comboT > 0 ? h.combo + 1 : 1;
    h.comboT = 26;
    if (h.combo >= 3) { startAttack(h, 'upper'); h.combo = 0; g.events.push('whoosh'); }
    else startAttack(h, h.combo === 2 ? 'punch2' : 'punch');
    return;
  }
  if (inp.kick) {
    if (inp.x !== 0) h.face = sign(inp.x);
    startAttack(h, 'kick');
    g.events.push('whoosh');
    return;
  }

  // chůze
  const sp = 1.7;
  h.vx = inp.x * sp;
  h.vy = inp.y * sp * 0.62;
  if (inp.x !== 0) h.face = sign(inp.x);
  if (inp.x !== 0 || inp.y !== 0) {
    if (h.state !== 'walk') setState(h, 'walk');
    // chycení otřeseného protivníka
    if (inp.x !== 0) {
      for (const e of enemies(g)) {
        const def = ENEMIES[e.kind as EnemyKind];
        if (!def.grab || !isAlive(e) || e.z > 0) continue;
        const dazed = e.state === 'hurt' || (e.stun >= 2 && (e.state === 'idle' || e.state === 'walk'));
        if (!dazed) continue;
        const dx = (e.x - h.x) * h.face;
        if (dx > 0 && dx < 21 && Math.abs(e.y - h.y) < 7) {
          setState(h, 'grab');
          h.grabbing = e.id;
          h.knees = 0;
          h.atk = null;
          setState(e, 'grabbed');
          e.grabbedBy = h.id;
          e.vx = e.vy = 0;
          g.events.push('grab');
          break;
        }
      }
    }
  } else if (h.state !== 'idle') setState(h, 'idle');
}

function doThrow(g: Game, h: Fighter, e: Fighter, dir: 1 | -1): void {
  h.grabbing = -1;
  e.grabbedBy = -1;
  h.face = dir;
  setState(e, 'thrown');
  e.x = h.x + dir * 6;
  e.z = 14;
  e.vz = 3.4;
  e.vx = dir * 3.6;
  e.vy = 0;
  e.atkHit = new Set();
  startAttack(h, 'throw');
  g.events.push('throw');
}

// ── nepřátelé ────────────────────────────────────────────────────
function assignRoles(g: Game): void {
  const h = g.hero;
  const list = enemies(g).filter((e) => isAlive(e) && e.state !== 'ride');
  list.sort((a, b) => Math.abs(a.x - h.x) + Math.abs(a.y - h.y) * 2 - (Math.abs(b.x - h.x) + Math.abs(b.y - h.y) * 2));
  const max = g.stageIdx >= 2 ? 3 : 2;
  let n = 0;
  const used: Record<number, number> = { [-1]: 0, [1]: 0 };
  for (const e of list) {
    if (e.boss || n < max) {
      e.role = 'attack';
      n++;
      // útočníci si hrdinu rozdělí z obou stran, ať se nemačkají na jednom místě
      let side = e.x < h.x ? -1 : 1;
      if (used[side] >= 1 && used[-side] < used[side]) side = -side;
      e.slot = side;
      used[side]++;
    } else e.role = 'wait';
  }
}

function updateRider(g: Game, e: Fighter): void {
  const h = g.hero;
  if (e.rideWait > 0) {
    e.rideWait--;
    if (e.rideWait === 0) { e.rideDir = (-e.rideDir) as 1 | -1; e.y = clamp(h.y, FLOOR_TOP + 4, FLOOR_BOTTOM - 4); g.events.push('engine'); }
    return;
  }
  e.face = e.rideDir;
  e.x += e.rideDir * 3.3;
  e.walk += 0.4;
  if (hittable(h) && Math.abs(e.x - h.x) < 15 && Math.abs(e.y - h.y) < 8 && h.z < 16) {
    damage(g, e, h, 12, e.rideDir, ATTACKS.heavy);
  }
  if ((e.rideDir > 0 && e.x > g.camX + W + 70) || (e.rideDir < 0 && e.x < g.camX - 70)) e.rideWait = 50;
}

function updateAI(g: Game, e: Fighter): void {
  if (e.state === 'ride') { updateRider(g, e); return; }
  if (e.state !== 'idle' && e.state !== 'walk') return;
  const h = g.hero;
  const def = ENEMIES[e.kind as EnemyKind];
  e.cool--;
  const side = e.x < h.x ? -1 : 1;
  const heroBusy = !hittable(h) || g.phase !== 'play';
  let tx: number, ty: number;
  if (e.role === 'attack' && !heroBusy) {
    tx = h.x + e.slot * def.range * e.scale;
    ty = h.y;
    // na druhou stranu hrdiny obejde s odstupem ve hloubce
    if (Math.sign(e.x - h.x) !== e.slot && Math.abs(e.x - h.x) < 40) ty = clamp(h.y + (e.y < h.y ? -22 : 22), FLOOR_TOP, FLOOR_BOTTOM);
  } else {
    tx = h.x + side * (88 + e.offX);
    ty = clamp(h.y + e.offY, FLOOR_TOP + 4, FLOOR_BOTTOM - 4);
  }
  tx = clamp(tx, g.camX + 14, g.camX + W - 14);
  const dx = tx - e.x;
  const dy = ty - e.y;
  e.face = h.x < e.x ? -1 : 1;
  const adx = Math.abs(h.x - e.x);

  if (e.role === 'attack' && !heroBusy && e.cool <= 0) {
    if (adx < (def.range + 8) * e.scale && Math.abs(h.y - e.y) < 6) {
      const key = def.attacks[Math.floor(rnd(g) * def.attacks.length)];
      startAttack(e, key);
      e.vx = e.vy = 0;
      e.cool = rr(g, def.cool[0], def.cool[1]) / (1 + 0.1 * g.stageIdx);
      return;
    }
    if (def.jumpKick && adx > 55 && adx < 105 && Math.abs(h.y - e.y) < 8 && rnd(g) < 0.03) {
      setState(e, 'jump');
      e.vz = 3.9;
      e.vx = -side * 2.3;
      e.vy = (h.y - e.y) / 30;
      startAttack(e, 'eJkick');
      e.cool = rr(g, def.cool[0], def.cool[1]);
      return;
    }
  }
  if (Math.abs(dx) > 3 || Math.abs(dy) > 2) {
    const sp = def.speed * (e.role === 'wait' ? 0.7 : 1);
    e.vx = clamp(dx, -sp, sp);
    e.vy = clamp(dy, -sp * 0.6, sp * 0.6);
    if (e.state !== 'walk') setState(e, 'walk');
  } else {
    e.vx = e.vy = 0;
    if (e.state !== 'idle') setState(e, 'idle');
    if (e.role === 'wait' && rnd(g) < 0.01) { e.offX = rr(g, -20, 30); e.offY = rr(g, -30, 30); }
  }
}

// ── fyzika a stavy ────────────────────────────────────────────────
function stepFighter(g: Game, f: Fighter): void {
  f.t++;
  if (f.inv > 0) f.inv--;
  if (f.comboT > 0) f.comboT--;
  if (f.stunT > 0) f.stunT--; else f.stun = 0;

  switch (f.state) {
    case 'attack': {
      const a = f.atk!;
      f.at++;
      f.vx *= 0.7; f.vy *= 0.7;
      if (f.at >= a.start && f.at < a.start + a.active) checkHits(g, f);
      if (f.at >= a.start + a.active + a.recover) setState(f, 'idle');
      break;
    }
    case 'jump': {
      f.z += f.vz;
      f.vz -= GRAV;
      if (f.atk) {
        f.at++;
        if (f.at >= f.atk.start) checkHits(g, f);
      }
      if (f.z <= 0) { f.z = 0; f.vx = f.vy = 0; setState(f, 'idle'); f.cool = Math.max(f.cool, 30); dust(g, f.x, f.y); }
      break;
    }
    case 'walk':
      f.walk += Math.hypot(f.vx, f.vy) * 0.16;
      break;
    case 'hurt':
      f.vx *= 0.8; f.vy = 0;
      if (f.t >= f.hurtDur) setState(f, 'idle');
      break;
    case 'fall':
    case 'thrown':
      f.z += f.vz;
      f.vz -= GRAV;
      if (f.state === 'thrown') {
        for (const o of enemies(g)) {
          if (o === f || f.atkHit.has(o.id) || !hittable(o) || o.state === 'grabbed') continue;
          if (Math.abs(o.x - f.x) < 18 && Math.abs(o.y - f.y) < 10) {
            f.atkHit.add(o.id);
            damage(g, null, o, 8, sign(f.vx), ATTACKS.heavy);
          }
        }
      }
      if (f.z <= 0) {
        f.z = 0;
        if (f.state === 'thrown') { damage(g, null, f, 12, sign(f.vx), null); }
        setState(f, 'down');
        f.vx *= 0.4;
        g.events.push('thud');
        g.shake = Math.max(g.shake, f.boss ? 6 : 3);
        dust(g, f.x, f.y);
      }
      break;
    case 'down':
      f.vx *= 0.8;
      if (f.t >= (f.hero ? 40 : 55)) {
        if (f.hp <= 0) setState(f, 'dead');
        else { setState(f, 'getup'); }
      }
      break;
    case 'getup':
      if (f.t >= 22) { setState(f, 'idle'); f.inv = f.hero ? 50 : 20; f.stun = 0; }
      break;
    case 'dead':
      if (f.hero) {
        if (f.t >= 50) heroLost(g);
      } else if (f.t >= 50) {
        f.gone = true;
        const drop = ENEMIES[f.kind as EnemyKind].drop;
        if (drop) g.pickups.push({ x: f.x, y: f.y, kind: drop, t: 0 });
      }
      break;
    case 'grabbed':
      if (f.t > 110) { release(g, f); }
      break;
    default:
      break;
  }

  if (f.state !== 'ride' && f.state !== 'grabbed') {
    f.x += f.vx;
    f.y += f.vy;
    if (f.state === 'idle') { f.vx *= 0.6; f.vy *= 0.6; }
  }
  f.y = clamp(f.y, FLOOR_TOP, FLOOR_BOTTOM);
  if (f.hero) {
    const minX = g.camX + 12;
    const maxX = g.camLock !== null ? g.camLock + W - 12 : Math.min(g.camX + W - 12, g.stage.length - 12);
    f.x = clamp(f.x, minX, maxX);
  } else if (f.state !== 'ride') {
    f.x = clamp(f.x, g.camX - 60, g.camX + W + 60);
    // jakmile je na scéně, zůstane na ní
    if (f.x > g.camX + 10 && f.x < g.camX + W - 10) f.entered = true;
    if (f.entered) f.x = clamp(f.x, g.camX + 10, g.camX + W - 10);
  }
}

function heroLost(g: Game): void {
  g.lives--;
  if (g.lives < 0) {
    g.phase = 'over';
    g.phaseT = 0;
    g.events.push('gameover');
    return;
  }
  const h = g.hero;
  h.hp = h.maxHp;
  h.weapon = 0;
  setState(h, 'getup');
  h.inv = 150;
  g.events.push('respawn');
  for (const e of enemies(g)) {
    if (isAlive(e) && hittable(e) && Math.abs(e.x - h.x) < 70) knockDown(g, e, sign(e.x - h.x), 2.5);
  }
}

// ── vlny a kamera ─────────────────────────────────────────────────
function updateWaves(g: Game): void {
  const st = g.stage;
  const h = g.hero;
  if (!g.waveActive && g.waveIdx < st.waves.length && h.x >= st.waves[g.waveIdx].at) {
    const w = st.waves[g.waveIdx];
    g.waveActive = true;
    g.waveT = 0;
    g.camLock = clamp(Math.round(w.at - W * 0.5), g.camX, st.length - W);
    g.queue = w.spawns.map((s) => ({ ...s, at: s.delay }));
  }
  if (!g.waveActive) return;
  g.waveT++;
  for (const q of g.queue.filter((q) => q.at <= g.waveT)) {
    const lock = g.camLock ?? g.camX;
    const x = q.side === 'L' ? lock - 30 : lock + W + 30;
    const e = newFighter(g, q.k, x, rr(g, FLOOR_TOP + 6, FLOOR_BOTTOM - 6));
    e.face = q.side === 'L' ? 1 : -1;
    e.offX = rr(g, -10, 40);
    e.offY = rr(g, -30, 30);
    e.cool = rr(g, 30, 80);
    if (e.state === 'ride') { e.rideDir = e.face; g.events.push('engine'); }
    if (e.boss) g.events.push('boss');
    g.fighters.push(e);
  }
  g.queue = g.queue.filter((q) => q.at > g.waveT);
  if (g.queue.length === 0 && !enemies(g).some((e) => !e.gone)) {
    g.waveActive = false;
    g.camLock = null;
    g.waveIdx++;
    if (g.waveIdx >= st.waves.length) {
      g.phase = 'clear';
      g.phaseT = 0;
      g.events.push('clear');
    } else g.events.push('go');
  }
}

function updateCamera(g: Game): void {
  const h = g.hero;
  if (g.camLock !== null) {
    g.camX += clamp(g.camLock - g.camX, -3, 3);
  } else {
    const target = clamp(h.x - W * 0.42, 0, g.stage.length - W);
    if (target > g.camX) g.camX += Math.min(target - g.camX, 3);
  }
}

// ── hlavní krok ───────────────────────────────────────────────────
export function update(g: Game, inp: Input): void {
  g.events.length = 0;
  g.frame++;
  g.phaseT++;
  if (g.shake > 0) g.shake *= 0.85;
  if (g.shake < 0.3) g.shake = 0;
  if (g.lastHit.t > 0) g.lastHit.t--;

  if (g.phase === 'intro') {
    if (g.phaseT > 150 || (g.phaseT > 30 && (inp.punch || inp.kick || inp.jump))) { g.phase = 'play'; g.phaseT = 0; }
    stepWorld(g, { x: 0, y: 0, punch: false, kick: false, jump: false });
    return;
  }
  if (g.phase === 'over' || g.phase === 'win') {
    stepParticles(g);
    return;
  }
  if (g.phase === 'clear') {
    // hrdina odchází doprava
    const auto = { x: g.phaseT > 60 ? 1 : 0, y: 0, punch: false, kick: false, jump: false };
    g.camLock = null;
    stepWorld(g, auto);
    if (g.phaseT > 230) {
      if (g.stageIdx + 1 >= STAGES.length) { g.phase = 'win'; g.phaseT = 0; g.events.push('win'); }
      else startStage(g, g.stageIdx + 1);
    }
    return;
  }
  stepWorld(g, inp);
}

function stepWorld(g: Game, inp: Input): void {
  if (g.hitstop > 0) { g.hitstop--; return; }
  const h = g.hero;
  updateHero(g, h, inp);
  assignRoles(g);
  for (const e of enemies(g)) updateAI(g, e);
  for (const f of g.fighters) if (!f.gone) stepFighter(g, f);
  g.fighters = g.fighters.filter((f) => !f.gone);

  // sbírání věcí
  for (const p of g.pickups) {
    p.t++;
    if (h.state !== 'idle' && h.state !== 'walk') continue;
    if (Math.abs(p.x - h.x) < 13 && Math.abs(p.y - h.y) < 9) {
      p.t = -1;
      if (p.kind === 'food') { h.hp = Math.min(h.maxHp, h.hp + 35); g.texts.push({ x: h.x, y: h.y, t: 0, text: '+zdraví', color: '#7fe07f' }); }
      else if (p.kind === 'pipe') { h.weapon = 8; g.texts.push({ x: h.x, y: h.y, t: 0, text: 'trubka', color: '#cfd6dc' }); }
      else { g.score += 500; g.texts.push({ x: h.x, y: h.y, t: 0, text: '+500', color: '#ffd84a' }); }
      g.events.push('pickup');
    }
  }
  g.pickups = g.pickups.filter((p) => p.t >= 0 && p.t < 900);
  for (const p of g.props) if (p.shake > 0) p.shake--;

  if (g.phase === 'play') updateWaves(g);
  updateCamera(g);
  stepParticles(g);
}

function stepParticles(g: Game): void {
  for (const p of g.particles) {
    p.t++;
    if (p.kind === 'debris' || p.kind === 'dust') {
      p.x += p.vx;
      p.z += p.vz;
      p.vz -= p.kind === 'debris' ? 0.22 : 0.01;
      if (p.z < 0) { p.z = 0; p.vx *= 0.5; p.vz = 0; }
    }
  }
  g.particles = g.particles.filter((p) => p.t < p.life);
  for (const t of g.texts) t.t++;
  g.texts = g.texts.filter((t) => t.t < 60);
}

export function continueGame(g: Game): void {
  g.lives = 2;
  g.score = Math.floor(g.score / 2);
  g.hero = null as unknown as Fighter;
  startStage(g, g.stageIdx);
}
