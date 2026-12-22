// Robot projde všechny čtvrti a ověří, že jdou dohrát a nic nespadne.
// Spuštění: npm run sim

import { newGame, update, type Game, type Input } from '../src/game.ts';
import { STAGES } from '../src/stages.ts';

(globalThis as unknown as { localStorage: unknown }).localStorage = { getItem: () => null, setItem: () => {} };

function bot(g: Game, f: number): Input {
  const h = g.hero;
  const inp: Input = { x: 0, y: 0, punch: false, kick: false, jump: false };
  if (h.state === 'grab') { if (f % 14 === 0) inp.punch = true; return inp; }
  const foes = g.fighters.filter((e) => !e.hero && e.hp > 0 && !['down', 'dead', 'fall', 'thrown', 'getup'].includes(e.state));
  // jídlo, když je potřeba
  const food = g.pickups.find((p) => p.kind === 'food' || p.kind === 'pipe');
  if (food && (h.hp < 70 || food.kind === 'pipe') && foes.length === 0) {
    inp.x = Math.sign(food.x - h.x); inp.y = Math.abs(food.y - h.y) > 3 ? Math.sign(food.y - h.y) : 0;
    return inp;
  }
  const props = g.props.filter((p) => !p.broken && Math.abs(p.x - h.x) < 200);
  if (foes.length === 0) {
    if (props.length && !g.waveActive) {
      const p = props[0];
      const tx = p.x - 22;
      inp.x = Math.abs(tx - h.x) > 3 ? Math.sign(tx - h.x) : 0;
      inp.y = Math.abs(p.y - h.y) > 3 ? Math.sign(p.y - h.y) : 0;
      if (!inp.x && !inp.y) { h.face = 1; if (f % 12 === 0) inp.punch = true; }
      return inp;
    }
    inp.x = 1;
    return inp;
  }
  foes.sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x));
  const e = foes[0];
  const side = h.x < e.x ? -1 : 1;
  const tx = e.x + side * 24;
  const dx = tx - h.x, dy = e.y - h.y;
  if (Math.abs(dy) > 3) inp.y = Math.sign(dy);
  if (Math.abs(dx) > 6) inp.x = Math.sign(dx);
  if (Math.abs(e.x - h.x) < 34 && Math.abs(dy) < 6) {
    inp.x = 0;
    h.face = e.x > h.x ? 1 : -1;
    if (f % 9 === 0) { if (f % 36 === 0) inp.kick = true; else inp.punch = true; }
  }
  return inp;
}

let failures = 0;
for (let s = 0; s < STAGES.length; s++) {
  for (const seed of [1, 2, 3]) {
    const g = newGame(s, seed);
    g.lives = 99; // zkoumáme průchodnost, ne obtížnost
    let f = 0;
    let deaths = 0;
    let lastLives = g.lives;
    const start = s;
    while (f < 60 * 60 * 6 && g.stageIdx === start && g.phase !== 'win' && g.phase !== 'over') {
      update(g, bot(g, f));
      if (g.lives < lastLives) { deaths++; lastLives = g.lives; }
      f++;
    }
    const ok = g.stageIdx > start || g.phase === 'win';
    if (!ok) failures++;
    console.log(`${s + 1}. ${STAGES[s].name.padEnd(9)} seed ${seed}: ${ok ? 'dohráno' : 'NEDOHRÁNO (vlna ' + (g.waveIdx + 1) + ', fáze ' + g.phase + ')'} za ${(f / 60).toFixed(0)} s, ztracené životy ${deaths}, skóre ${g.score}`);
  }
}
if (failures) { console.error(`${failures} běhů neprošlo`); process.exit(1); }
console.log('Vše průchodné.');
