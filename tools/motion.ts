// Zkouška pohybu v prohlížeči: robot hraje, neviditelně se animuje a měří se chyby postav.
import { B } from '../src/body.ts';
import { update, type Game } from '../src/game.ts';
import { MOVES, type Move } from '../src/moves.ts';
import type { Renderer } from '../src/render.ts';
import { bot } from './bot.ts';

export async function motion(g: Game, R: Renderer, steps: number) {
  const o = { steps: 0, bad: 0, far: 0, deep: 0, slip: 0, plant: 0, hits: 0, gap: 0, gapMax: 0, worst: '', ms: 0, stretch: 0, jerk: 0, jerkAt: '', phase: '', log: [] as string[], dl: [] as string[] };
  const last = new Map<string, [number, number, number]>(), head = new Map<number, number[]>(), t0 = performance.now(); let n = 0;
  for (; o.steps < steps && g.phase !== 'clear' && g.phase !== 'win' && g.phase !== 'over'; o.steps++) {
    R.snap(g); update(g, bot(g, n++));
    const ev = g.events.splice(0); for (const e of ev) R.event(e, g);
    R.sync(g, g.stop > 0 ? 0 : 1 / 60);
    for (const f of g.fighters) {
      const v = R.views.get(f.id); if (!v) continue; const b = v.body.bones;
      for (let i = 0; i < b.length; i++) { const e = b[i].matrixWorld.elements; if (!Number.isFinite(e[12] + e[13] + e[14] + e[0])) { o.bad++; o.worst ||= `NaN ${f.kind} ${f.state} ${i}`; } else { if (Math.hypot(e[12] - f.x, e[14] - f.z) > 2.2) { o.far++; if (o.far % 60 === 1) o.log.push(`far ${f.kind} ${f.state} t${f.t} i${i} f(${f.x.toFixed(1)},${f.z.toFixed(1)}) b(${e[12].toFixed(1)},${e[14].toFixed(1)}) y${e[13].toFixed(1)}`); o.worst = `far ${f.kind} ${f.state} ${i}`; } if (e[13] < -0.06) { o.deep++; if (o.deep % 12 === 1) o.dl.push(`deep ${f.kind} ${f.state} ${f.move} t${f.t} i${i} y${e[13].toFixed(2)}`); } } }
      const h = b[B.head].matrixWorld.elements, H = [h[12], h[13], h[14]], ph = head.get(f.id); // trhnutí hlavy mezi snímky
      if (ph && g.stop <= 0) { const d = Math.hypot(H[0] - ph[0], H[1] - ph[1], H[2] - ph[2]); if (d > 0.28) { o.jerk++; const pr = R.prev.get(f.id); if (o.log.length < 26) o.log.push(`${f.kind} ${pr?.state}/${pr?.move}->${f.state}/${f.move} t${f.t} d${d.toFixed(2)} root${pr ? Math.hypot(pr.x - f.x, pr.y - f.y, pr.z - f.z).toFixed(2) : '?'}`); o.jerkAt = `${f.kind} ${f.state} ${f.move} ${f.t} ${d.toFixed(2)}`; } } head.set(f.id, H);
      if (f.state === 'attack' || f.state === 'idle' || f.state === 'hurt') for (const [i, k] of [[0, B.footL], [1, B.footR]] as const) {
        const e = b[k].matrixWorld.elements, id = f.id + ':' + i, p = last.get(id), q = v.an.feet[i]; last.set(id, [e[12], e[13], e[14]]);
        if (!p || q.swing || e[13] > 0.16 || p[1] > 0.16 || Math.hypot(f.vx, f.vz) > 3.2) continue;
        o.plant++; if (Math.hypot(e[12] - p[0], e[14] - p[2]) * 60 > 1.3) o.slip++;
      } else { last.delete(f.id + ':0'); last.delete(f.id + ':1'); }
    }
    for (const e of ev) if (e.n === 'hit' || e.n === 'heavy') {
      const v = g.fighters.find((f) => f.id === e.id), a = v && g.fighters.filter((f) => f.hero !== v.hero && f.state === 'attack' && f.move).sort((x, y) => Math.hypot(x.x - v.x, x.z - v.z) - Math.hypot(y.x - v.x, y.z - v.z))[0];
      const V = v && R.views.get(v.id), A = a && R.views.get(a.id); if (!v || !a || !V || !A) continue;
      const mv = MOVES[a.move!] as Move; if (mv.limb === 'weapon' || mv.limb === 'body' || a.move === 'fury') continue;
      const L = A.body.bones[B[mv.limb]].matrixWorld.elements; let m = 9;
      for (const k of [B.head, B.neck, B.chest, B.spine, B.hips, B.thighL, B.thighR, B.shinL, B.shinR, B.armL, B.armR]) { const T = V.body.bones[k].matrixWorld.elements; m = Math.min(m, Math.hypot(L[12] - T[12], L[13] - T[13], L[14] - T[14])); }
      o.hits++; o.gap += m; if (m > o.gapMax) { o.gapMax = m; o.stretch = m; o.worst = `mezera ${a.move} ${m.toFixed(2)}`; }
    }
    if (o.steps % 200 === 199) await new Promise((r) => setTimeout(r, 0));
  }
  o.phase = g.phase; o.ms = Math.round((performance.now() - t0) / o.steps * 100) / 100; o.gap = Math.round((o.gap / Math.max(1, o.hits)) * 1000) / 1000;
  return o;
}
