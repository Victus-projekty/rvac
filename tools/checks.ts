// Cílené zkoušky pravidel: node tools/checks.ts [složka] – komba, dosah, směr hodu, odložení, dopady.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const dir = resolve(process.argv[2] ?? '.'), { newGame, update, NO_INPUT } = await import(pathToFileURL(dir + '/src/game.ts').href) as typeof import('../src/game.ts');
import type { Fighter, Game, Input } from '../src/game.ts';
let bad = 0; const ok = (n: string, v: boolean, info = '') => { if (!v) bad++; console.log(`${v ? 'ok   ' : 'CHYBA'} ${n}${info ? ': ' + info : ''}`); };
const arena = (z = 0) => { const g = newGame(0, 5); g.phase = 'play'; g.waveIdx = 99; g.props = []; g.loose = []; g.fighters = [g.hero]; g.hero.x = 9; g.hero.z = z; g.cam = 9; return g; };
const foe = (g: Game, x: number, z: number, hp = 900) => { const e = { ...structuredClone(g.hero), id: g.nextId++, hero: false, kind: 'thug', def: { name: 'Z', hp, poise: 1e9, walk: 0, mass: 1, scale: 1, score: 0, combos: [['eJab']], cool: [999, 999], guard: 0 }, x, z, hp, maxHp: hp, cool: 1e9, mode: 'hold', carry: null, weapon: null } as unknown as Fighter; e.yaw = e.wantYaw = x > g.hero.x ? -Math.PI / 2 : Math.PI / 2; g.fighters.push(e); return e; };
const run = (g: Game, n: number, f: (i: number) => Partial<Input> = () => ({}), see?: (i: number) => void) => { for (let i = 0; i < n; i++) { update(g, { ...NO_INPUT, ...f(i) }); see?.(i); } };

// 1. rychlost mačkání komba J J K a J J J K
for (const [name, keys, want] of [['J J K', 'LLH', 'upper'], ['J K', 'LH', 'sweep'], ['J J J K', 'LLLH', 'side']] as const) {
  const good: number[] = []; for (let gap = 2; gap <= 30; gap++) { const g = arena(); foe(g, 9.85, 0); const did: string[] = []; let last = ''; run(g, 170, (i) => { const k = i % gap === 0 ? keys[i / gap] : ''; return { punch: k === 'L', kick: k === 'H' }; }, () => { const m = g.hero.state === 'attack' ? g.hero.move! : ''; if (m && (m !== last || g.hero.t === 1)) did.push(m); last = m; }); if (did.at(-1) === want && did.length === keys.length) good.push(gap); }
  ok(`kombo ${name}`, good.length > 0, `vyjde při rozestupu stisků ${good.map((q) => Math.round(q * 16.7)).filter((_, i, a) => i === 0 || i === a.length - 1).join('–')} ms (${good.length} z 29 rychlostí)`);
}
{ const g = arena(); foe(g, 9.85, 0); let n = 0; run(g, 200, (i) => ({ punch: i < 30 && i % 4 === 0 }), () => { if (g.hero.state === 'attack' && g.hero.t === 1) n++; }); ok('bušení do J 0,5 s nespustí útoky samo', n <= 4, `${n} úderů`); }
// 2. dosah do stran a do hloubky
for (const side of [1, -1]) { let row = ''; for (const dz of [0, 0.4, 0.8, 1.2]) { let far = 0; for (let d = 0.5; d < 3; d += 0.05) { const g = arena(); g.hero.yaw = g.hero.wantYaw = (side * Math.PI) / 2; const e = foe(g, 9 + side * d, dz); run(g, 25, (i) => ({ punch: i === 0 })); if (e.hp < e.maxHp) far = d; } row += ` ${dz}→${far.toFixed(2)}`; } ok(`dosah úderu ${side > 0 ? 'vpravo' : 'vlevo'} (hloubka→vzdálenost)`, true, row); }
// 3. hod po pohybu do hloubky
const carry = (g: Game, kind: string) => { g.hero.carry = { id: g.nextId++, kind, hp: 6, drop: null } as Fighter['carry']; };
for (const side of [1, -1]) for (const up of [-1, 1]) {
  const g = arena(-up); g.hero.yaw = g.hero.wantYaw = (side * Math.PI) / 2; g.hero.side = side as 1; carry(g, 'bin'); run(g, 30, () => ({ x: side * 0.4 })); run(g, 35, () => ({ y: up })); run(g, 25); const face = Math.sin(g.hero.yaw) * side; run(g, 14, (i) => ({ kick: i === 0 })); const m = g.missiles[0];
  ok(`hod po chůzi ${up < 0 ? 'dozadu' : 'dopředu'}, bokem ${side > 0 ? 'vpravo' : 'vlevo'}`, !!m && Math.sign(m.vx) === side && Math.abs(m.vx) > Math.abs(m.vz) && face > 0.9, `letí ${m?.vx.toFixed(1)}/${m?.vz.toFixed(1)}, natočení před hodem ${face.toFixed(2)}`);
}
{ const g = arena(); carry(g, 'crate'); foe(g, 11.5, 0.5); run(g, 14, (i) => ({ kick: i === 0, x: -1 })); ok('hod se směrem doleva neletí na soupeře vpravo', (g.missiles[0]?.vx ?? 1) < 0); }
{ const g = arena(); carry(g, 'crate'); foe(g, 6.8, 0.5); run(g, 14, (i) => ({ kick: i === 0 })); ok('bez směru trefí i soupeře za zády', (g.missiles[0]?.vx ?? 1) < 0); }
for (const d of [-6, -3, 3, 6]) { const g = arena(); carry(g, 'crate'); foe(g, 9 + d, 0.6); run(g, 30); ok(`stojí čelem k cíli hodu ${d} m`, Math.sin(g.hero.yaw) * Math.sign(d) > 0.9); }
for (const kind of ['barrel', 'bin', 'crate', 'chair', 'tyre']) for (const [d, z] of [[1.4, 0], [3, 0.9], [5, -1.2]]) { const g = arena(); carry(g, kind); const e = foe(g, 9 + d, z); run(g, 70, (i) => ({ kick: i === 0 })); if (e.hp === e.maxHp) ok(`hod ${kind} na ${d} m, hloubka ${z}`, false, 'minul'); }
// 4. odložení, přednost úderu
for (const kind of ['barrel', 'bin', 'crate', 'chair']) { const g = arena(); carry(g, kind); const e = foe(g, 9.9, 0); run(g, 60, (i) => ({ block: i < 3 })); const p = g.props[0] ?? g.loose[0]; ok(`odložení ${kind}`, !!p && !g.hero.carry && !g.missiles.length && e.hp === e.maxHp && Math.abs(p.x - 9) < 0.9 && !p.x !== undefined, p ? `leží ${(p.x - 9).toFixed(2)} m před hrdinou` : 'zmizelo'); }
{ const g = arena(); g.props = [{ id: 77, kind: 'crate', x: 9.6, y: 0, z: 0.3, vx: 0, vz: 0, vy: 0, hp: 9, r: 0.34, drop: null, broken: false, roll: 0, shake: 0, hitSet: [], hx: 0, hz: 0 }]; const e = foe(g, 10, -0.2); run(g, 14, (i) => ({ punch: i === 0 })); ok('soupeř u věci má přednost', !g.hero.carry && e.hp < e.maxHp); }
// 5. dopad na překážku a mezi soupeře bez skoku do strany
for (const what of ['barel', 'soupeř']) { let worst = 0; for (let x = 1.4; x < 3.4; x += 0.1) { const g = arena(); if (what === 'barel') g.props = [{ id: 77, kind: 'barrel', x: 9 + x, y: 0, z: 0.05, vx: 0, vz: 0, vy: 0, hp: 30, r: 0.34, drop: null, broken: false, roll: 0, shake: 0, hitSet: [], hx: 0, hz: 0 }]; else foe(g, 9 + x, 0.05); let px = 9, pz = 0; run(g, 60, (i) => ({ jump: i === 0, x: 1 }), () => { worst = Math.max(worst, Math.hypot(g.hero.x - px - g.hero.vx / 60, g.hero.z - pz - g.hero.vz / 60)); px = g.hero.x; pz = g.hero.z; }); } ok(`dopad na ${what}: nejvyšší odskok za snímek`, worst < 0.12, `${(worst * 100).toFixed(1)} cm`); }
// 6. navázání skoku, úhybu, útoku
{ const g = arena(); let stuck = 0, air = 0; run(g, 400, (i) => ({ x: Math.sin(i / 37) > 0 ? 1 : -1, run: i % 90 > 40, jump: i % 47 === 0, punch: i % 47 === 12, kick: i % 94 === 60, dodge: i % 131 === 100 }), () => { const h = g.hero; if (h.y > 0) air++; else air = 0; if (air > 70 || (h.state !== 'idle' && h.t > 90)) stuck++; }); ok('střídání skoku, úderu, úhybu a běhu se nezasekne', stuck === 0); }
console.log(bad ? `${bad} chyb` : 'Vše v pořádku.'); if (bad) process.exitCode = 1;
