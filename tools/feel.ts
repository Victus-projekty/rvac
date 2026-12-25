// Měření pohybu a odezvy v prohlížeči: skutečná herní smyčka na umělých hodinách, takže jde zkusit libovolný počet snímků za sekundu.
import { B } from '../src/body.ts';
import { NO_INPUT, update, type Fighter, type Game, type Input } from '../src/game.ts';
import type { Renderer } from '../src/render.ts';
import { bot } from './bot.ts';

interface Rvac { g: Game; R: Renderer; robot: ((g: Game) => Input) | null; freeze: boolean; start(i: number): Promise<void>; frame(now: number): void }
const rv = () => (window as unknown as { rvac: Rvac }).rvac;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const pct = (a: number[], p: number) => (a.length ? r3([...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))]) : 0);
type In = Partial<Input>;

/** Spustí `sec` sekund hry při daném FPS. `inp` dostane čas a vrací vstup, `see` se volá po každém snímku. */
let clock = 1e7;
export function play(fps: number, sec: number, inp: (t: number, g: Game) => In, see?: (t: number, g: Game, dt: number) => void) {
  const v = rv(), raf = window.requestAnimationFrame, dt = 1 / fps; let t = 0, once: In = {};
  window.requestAnimationFrame = () => 0; v.freeze = false;
  const draw = v.R.comp.render, refl = (v.R as unknown as { reflect: () => void }).reflect;
  v.R.comp.render = () => { /* měří se pohyb, ne kreslení */ }; (v.R as unknown as { reflect: () => void }).reflect = () => { /* */ };
  v.robot = (g) => { const o = { ...NO_INPUT, ...once }; once = { x: o.x, y: o.y, block: o.block, run: o.run }; void g; return o; };
  try {
    for (let i = 0; i < Math.round(sec * fps); i++) {
      const n = inp(t, v.g); for (const k of ['punch', 'kick', 'jump', 'dodge', 'special'] as const) if (once[k]) n[k] = true; once = n;
      clock += dt * 1000; v.frame(clock); t += dt; see?.(t, v.g, dt);
    }
  } finally { window.requestAnimationFrame = raf; v.R.comp.render = draw; (v.R as unknown as { reflect: () => void }).reflect = refl; v.freeze = true; v.robot = () => NO_INPUT; }
}
/** Prázdná ulice: jen hrdina, žádné vlny. */
export async function empty(stage = 0, x = 4, z = 0) {
  const v = rv(); await v.start(stage); v.freeze = true; const g = v.g;
  g.phase = 'play'; g.waveIdx = 99; g.props = []; g.loose = []; g.fighters = [g.hero]; g.hero.x = x; g.hero.z = z; g.cam = Math.max(4.8, x); v.R.cx = g.cam;
  play(60, 0.6, () => ({})); return g;
}
const bone = (f: Fighter, b: number) => { const e = rv().R.views.get(f.id)!.body.bones[b].matrixWorld.elements; return [e[12], e[13], e[14]] as const; };
export const foe = (g: Game, x: number, z: number, hp = 400) => { // zmrazený soupeř na místě
  const e = { ...structuredClone(g.hero), id: g.nextId++, hero: false, kind: 'thug', def: { name: 'Zkouška', hp, poise: 60, walk: 0, mass: 1, scale: 1, score: 0, combos: [['eJab']], cool: [999, 999], guard: 0 }, name: 'Zkouška', x, z, hp, maxHp: hp, cool: 1e9, alert: 1e9, mode: 'hold', carry: null, weapon: null, yaw: x > g.hero.x ? -Math.PI / 2 : Math.PI / 2, state: 'idle', move: null } as unknown as Fighter;
  e.wantYaw = e.yaw; g.fighters.push(e); return e;
};

/** Klouzání stojné nohy, škubnutí pózy a poloha hrdiny v obraze. */
async function gait(fps: number, name: string, inp: (t: number) => In, sec: number, x0 = 4, z0 = 0, prep?: (g: Game) => void) {
  const g = await empty(0, x0, z0); prep?.(g); const slip: number[] = [], jerk: number[] = [], off: number[] = [], sp: number[] = []; let pf: (readonly [number, number, number])[] | null = null, pj: number[][] | null = null, jAt = '';
  play(fps, sec, inp, (t, G, dt) => {
    const h = G.hero, feet = [bone(h, B.footL), bone(h, B.footR)], root = bone(h, B.hips), s = Math.hypot(h.vx, h.vz); sp.push(s);
    const js = [B.head, B.handL, B.handR, B.footL, B.footR].map((b) => { const q = bone(h, b); return [q[0] - root[0], q[1] - root[1], q[2] - root[2]]; });
    if (pf && s > 0.6 && Math.min(feet[0][1], feet[1][1]) < 0.125) slip.push(Math.min(...[0, 1].map((i) => (feet[i][1] < 0.15 ? Math.hypot(feet[i][0] - pf![i][0], feet[i][2] - pf![i][2]) / dt : 9))) / s);
    if (pj) { const m = Math.max(...js.map((q, i) => Math.hypot(q[0] - pj![i][0], q[1] - pj![i][1], q[2] - pj![i][2]))) / dt; if (!jerk.length || m > Math.max(...jerk)) jAt = t.toFixed(2); jerk.push(m); }
    off.push(h.x - rv().R.cx); pf = feet; pj = js;
  });
  return { name, fps, klouže: pct(slip, 0.5), klouže90: pct(slip, 0.9), škub: r3(Math.max(...jerk)), škubV: jAt, kamera: [r3(Math.min(...off)), r3(Math.max(...off))], konec: r3(g.hero.x), max: r3(Math.max(...sp)) };
}
export async function moves(fps = 60) {
  const o = [];
  o.push(await gait(fps, 'klidná chůze', () => ({ x: 1 }), 2));
  o.push(await gait(fps, 'chůze ve střehu', () => ({ x: 1 }), 2, 4, 0, (g) => { g.waveActive = false; g.hero.alert = 1e9; }));
  o.push(await gait(fps, 'chůze do hloubky', () => ({ y: -1 }), 1.3, 4, 1.6));
  o.push(await gait(fps, 'chůze šikmo', () => ({ x: 1, y: -0.7 }), 1.5, 4, 1.6));
  o.push(await gait(fps, 'běh', () => ({ x: 1, run: true }), 2.4));
  o.push(await gait(fps, 'chůze-běh-stop', (t) => ({ x: t < 1.9 ? 1 : 0, run: t > 0.7 && t < 1.9 }), 2.8));
  o.push(await gait(fps, 'běh a obrat', (t) => ({ x: t < 1.2 ? 1 : -1, run: true }), 2.4));
  o.push(await gait(fps, 'chůze a obrat', (t) => ({ x: Math.floor(t / 0.6) % 2 ? -1 : 1 }), 2.4));
  return o;
}
/** Odezva: za jak dlouho se rozjede, zastaví, otočí, skočí. */
export async function response() {
  const g = await empty(0), o: Record<string, number | number[]> = {}; let a = 0;
  const run = (inp: (i: number) => In, stop: (i: number) => boolean, max = 200) => { for (let i = 1; i <= max; i++) { update(g, { ...NO_INPUT, ...inp(i) }); if (stop(i)) return i; } return max; };
  const h = g.hero;
  o['chůze na 90 % (snímky)'] = run(() => ({ x: 1 }), () => h.vx > 2.05 * 0.9); run(() => ({ x: 1 }), (i) => i > 40);
  a = h.x; o['stop z chůze (snímky)'] = run(() => ({}), () => h.vx < 0.1); o['stop z chůze (m)'] = r3(h.x - a);
  o['běh na 90 % (snímky)'] = run(() => ({ x: 1, run: true }), () => h.vx > 5.3 * 0.9); run(() => ({ x: 1, run: true }), (i) => i > 30);
  a = h.x; o['stop z běhu (snímky)'] = run(() => ({}), () => h.vx < 0.1); o['stop z běhu (m)'] = r3(h.x - a);
  run(() => ({ x: 1, run: true }), (i) => i > 40); a = h.x; o['obrat z běhu (snímky)'] = run(() => ({ x: -1, run: true }), () => h.vx < 0); o['otočení čelem (snímky)'] = run(() => ({ x: -1, run: true }), () => Math.sin(h.yaw) < -0.95);
  run(() => ({}), (i) => i > 60);
  for (const [n, d] of [['na místě', {}], ['z chůze', { x: 1 }], ['z běhu', { x: 1, run: true }]] as const) {
    h.x = 5; run(() => d, (i) => i > 30); a = h.x; let top = 0, y1 = 0;
    const T = run((i) => ({ ...d, jump: i === 1 }), (i) => { top = Math.max(top, h.y); if (i === 1) y1 = h.y; return i > 2 && h.y <= 0; }); const v = h.vx; const x1 = h.x; let low = 9; run(() => d, (i) => { low = Math.min(low, Math.abs(h.vx)); return i > 12; });
    o[`skok ${n}: výška, čas, délka, rychlost při dopadu, nejnižší po něm`] = [r3(top), T, r3(x1 - a), r3(v), r3(low)]; void y1;
  }
  return o;
}
/** Kolik skutečného času zabere zpomalení a stání obrazu po poslední ráně. */
export async function finish(fps = 60) {
  const out: Record<string, number[]> = {};
  for (const [n, boss] of [['poslední soupeř', false], ['boss', true]] as const) {
    const g = await empty(0, 5); const e = foe(g, 5.9, 0, 5); e.def = { ...e.def!, boss } as typeof e.def; g.waveIdx = 0; let slow = 0, stop = 0, down = 0, k = 0;
    play(fps, 9, () => ({ kick: k++ === 0 }), (t, G, dt) => { if (G.slow > 0) slow += dt; if (G.stop > 0) stop += dt; if (!down && ['down', 'dead'].includes(e.state)) down = t; });
    out[n + ': zpomalení s, stojí s, dopad těla v s'] = [r3(slow), r3(stop), r3(down)];
  }
  return out;
}
/** Hustota rvačky: jak často se těla překrývají, když hraje robot. */
export async function crowd(stage: number, sec = 60) {
  const v = rv(); await v.start(stage); v.freeze = true; const g = v.g; g.phase = 'play'; g.seed = 11; let n = 0, f = 0;
  const c = { snímků: 0, stojících: 0, 'překryv stojících': 0, 'překryv v letu': 0, 'na ležícím': 0, 'zákryt v obraze': 0 };
  const T: Record<number, readonly [number, number, number]> = {};
  play(60, sec, (_t, G) => { n = 0; return bot(G, f++); }, (_t, G) => {
    void n; const L = G.fighters.filter((q) => q.hp > 0 && q.state !== 'ride' && !['grab', 'grabbed'].includes(q.state) && Math.abs(q.x - G.cam) < 6); if (L.length < 3) return; c.snímků++;
    for (const q of L) T[q.id] = bone(q, B.chest);
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], A = T[a.id], Z = T[b.id], d = Math.hypot(A[0] - Z[0], A[1] - Z[1], A[2] - Z[2]), fly = [a, b].some((q) => q.state === 'fly'), down = [a, b].some((q) => ['down', 'getup'].includes(q.state));
      if (fly) { if (d < 0.42) c['překryv v letu']++; } else if (down) { if (d < 0.5) c['na ležícím']++; } else { c.stojících++; if (d < 0.42) c['překryv stojících']++; if (Math.abs(A[0] - Z[0]) < 0.34) c['zákryt v obraze']++; }
    }
  });
  return { stage, ...c, vln: g.waveIdx };
}
/** Pás obrázků ze hry vedle sebe, aby šel pohyb porovnat. `at` jsou časy v sekundách. */
export async function strip(id: string, at: number[], sec: number, inp: (t: number, g: Game) => In, o: { w?: number; span?: number; cy?: number } = {}) {
  const v = rv(), R = v.R, W = o.w ?? 300, H = Math.round(W * 1.1), c = document.createElement('canvas'); c.width = W * at.length; c.height = H; const x = c.getContext('2d')!; let k = 0;
  const step = async (T0: number, T1: number, last: boolean) => { play(60, T1 - T0, (t, g) => inp(t + T0, g)); if (last) return;
    R.shake = 0; R.frame(v.g, 0); const s = R.r.domElement, px = s.width / R.w, a = R.project(v.g.hero.x + (o.cy ?? 0), 1.05, v.g.hero.z), q = R.project(v.g.hero.x + (o.cy ?? 0) + (o.span ?? 2.6), 1.05, v.g.hero.z), ww = (q.x - a.x) * px, hh = ww * 1.1; x.drawImage(s, a.x * px - ww / 2, a.y * px - hh * 0.58, ww, hh, k++ * W, 0, W, H); x.fillStyle = '#fff'; x.font = '16px sans-serif'; x.fillText(at[k - 1].toFixed(2) + ' s', (k - 1) * W + 8, 20); };
  let t = 0; for (const a of at) { await step(t, a, false); t = a; } if (sec > t) await step(t, sec, true);
  document.getElementById(id)?.remove(); c.id = id; c.style.cssText = 'position:fixed;left:0;top:0;z-index:999;width:100vw;background:#000'; document.body.append(c); return [c.width, c.height];
}
