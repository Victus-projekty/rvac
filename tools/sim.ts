// Odehraje robotem všechny čtvrti a ověří, že jdou dohrát.
import { newGame, update } from '../src/game.ts';
import { STAGES } from '../src/stages.ts';
import { bot } from './bot.ts';

let bad = 0, lifts = 0, breaks = 0;
for (let s = 0; s < STAGES.length; s++) for (const seed of [1, 2, 3, 4]) {
  const g = newGame(s, seed);
  g.lives = 99;
  let f = 0;
  while (f < 60 * 60 * 6 && g.stageIdx === s && g.phase !== 'win') {
    update(g, bot(g, f)); f++;
    for (const e of g.events) { if (e.n === 'lift') lifts++; if (e.n === 'break') breaks++; }
    // každá věc smí být jen na jednom místě: na zemi, v ruce, nebo ve vzduchu
    const ids = [...g.loose, ...g.props, ...g.pickups, ...g.missiles, ...(g.hero.carry ? [g.hero.carry] : [])].map((q) => q.id);
    if (new Set(ids).size !== ids.length) throw new Error('Zdvojená věc');
    if (g.hero.state === 'pickup' && g.hero.t === 1) { const e = g.events.find((q) => q.n === 'lift'); if (e && ids.filter((i) => i === e.id).length > (g.hero.carry ? 1 : 0)) throw new Error('Sebraná věc zůstala na zemi'); }
    for (const q of [...g.missiles, ...g.loose]) if (![q.x, q.y, q.z].every(Number.isFinite)) throw new Error('NaN u ' + q.kind);
    for (const q of g.fighters) if (![q.x, q.y, q.z, q.hp, q.yaw].every(Number.isFinite)) throw new Error('NaN u ' + q.name);
  }
  const ok = g.stageIdx > s || g.phase === 'win';
  if (!ok) bad++;
  console.log(`${s + 1}. ${STAGES[s].name.padEnd(8)} seed ${seed}: ${ok ? 'dohráno' : `NEDOHRÁNO vlna ${g.waveIdx + 1}: ${g.fighters.map((q) => `${q.name}/${q.state}/${q.mode}/${q.x.toFixed(1)}`).join(' ')}`} za ${(f / 60).toFixed(0)} s, ztracené životy ${99 - g.lives}, nejdelší kombo ${g.bestCombo}, skóre ${g.score}`);
}
if (bad) { console.error(`${bad} běhů neprošlo`); process.exit(1); }
console.log(`Sebráno ${lifts} věcí, rozbito ${breaks}.`);
console.log('Vše průchodné.');
