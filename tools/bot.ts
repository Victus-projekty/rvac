// Robot, který hru hraje: pro simulaci i pro zkoušku v prohlížeči.
import { NO_INPUT, type Game, type Input } from '../src/game.ts';
import { MOVES, type Move } from '../src/moves.ts';

export function bot(g: Game, f: number): Input {
  const h = g.hero, inp: Input = { ...NO_INPUT };
  if (h.state === 'grab') { if (f % 12 === 0) { if (h.t > 60) inp.kick = true; else inp.punch = true; } return inp; }
  const foes = g.fighters.filter((e) => !e.hero && e.hp > 0);
  const to = (x: number, z: number, near: number) => { const dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz); if (d > near) { inp.x = dx / d; inp.y = dz / d; } return d; };
  const food = g.pickups.find((p) => p.kind === 'food' && h.hp < 75 && Math.abs(p.x - g.cam) < 4.7);
  if (food) { to(food.x, food.z, 0.2); return inp; }
  if (!foes.length) {
    const p = g.props.find((q) => q.x > h.x - 3 && q.x < h.x + 5);
    if (p && !g.waveActive && h.hp < 80) { if (to(p.x, p.z, 1) <= 1.05 && f % 10 === 0) inp.kick = true; return inp; }
    inp.x = 1; inp.run = true; return inp;
  }
  // občas něco sebere a hodí
  if ((h.weapon || h.carry) && h.state === 'idle' && f % 9 === 0 && foes.some((e) => Math.hypot(e.x - h.x, e.z - h.z) < 4.5)) { if (f % 27 === 0) inp.kick = true; else if (foes.some((e) => Math.hypot(e.x - h.x, e.z - h.z) < 1.8)) inp.punch = true; }
  if (g.near && f % 5 === 0) { inp.punch = true; return inp; }
  if (inp.kick || inp.punch) return inp;
  // úhyb nebo kryt, když na něj někdo jde
  for (const e of foes) {
    if (e.state === 'ride' && Math.abs(e.x - h.x) < 2.2 && Math.abs(e.z - h.z) < 0.7) { inp.jump = f % 20 === 0; return inp; }
    if (e.state !== 'attack' || !e.move) continue;
    const mv: Move = MOVES[e.move], tt = (mv.hits[0]?.[0] ?? 40) - e.t;
    if (tt > 0 && tt < 9 && Math.hypot(e.x - h.x, e.z - h.z) < mv.reach + 1.2 && (f * 7 + e.id) % 10 < 7) {
      if (mv.unblock) { inp.dodge = true; inp.y = h.z > 0 ? -1 : 1; } else inp.block = true;
      return inp;
    }
  }
  foes.sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z));
  const e = foes.find((q) => !['down', 'getup'].includes(q.state)) ?? foes[0];
  if (g.rage >= 50 && foes.filter((q) => Math.hypot(q.x - h.x, q.z - h.z) < 2).length > 1) inp.special = true;
  const d = to(e.x, e.z, 1.3);
  if (d < 1.7 && f % 8 === 0) { if (f % 40 === 0) inp.kick = true; else inp.punch = true; }
  return inp;
}
