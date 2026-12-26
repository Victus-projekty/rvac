// Srovnání rvaček dvou verzí: node tools/fights.ts [složka se src] – překryvy postav a obtížnost v mnoha bězích robota.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const dir = resolve(process.argv[2] ?? '.'), N = Number(process.argv[3] ?? 24);
const { newGame, update } = await import(pathToFileURL(dir + '/src/game.ts').href), { bot } = await import(pathToFileURL(dir + '/tools/bot.ts').href);
const { STAGES } = await import(pathToFileURL(dir + '/src/stages.ts').href), only = process.argv[4], stages = STAGES.length;
const c = { pary: 0, zakryt: 0, let: 0, letPrekryv: 0, letHrdina: 0, lezi: 0, leziPrekryv: 0, zran: 0, cas: 0, zivoty: 0, zasahy: 0 };
for (let s = 0; s < stages; s++) for (let seed = 1; seed <= N; seed++) {
  if (only && Number(only) !== s + 1) continue;
  const g = newGame(s, seed * 7919); g.lives = 99; let f = 0, hp = g.hero.hp;
  while (f < 21600 && g.stageIdx === s && g.phase !== 'win') {
    update(g, bot(g, f++)); if (g.hero.hp < hp) c.zran += hp - g.hero.hp; hp = g.hero.hp;
    for (const e of g.events) if (e.n === 'hit' || e.n === 'heavy') c.zasahy++;
    const L = g.fighters.filter((q: any) => q.hp > 0 && !['ride', 'grab', 'grabbed'].includes(q.state) && Math.abs(q.x - g.cam) < 5.6);
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], d = Math.hypot(a.x - b.x, a.z - b.z), fly = [a, b].filter((q: any) => q.state === 'fly'), low = [a, b].filter((q: any) => q.state === 'down');
      if (fly.length === 1 && !low.length) { if (fly[0].y > 1.7) continue; c.let++; if (d < 0.55) { c.letPrekryv++; if (a.hero || b.hero) c.letHrdina++; } }
      else if (low.length === 1 && !fly.length) { c.lezi++; if (d < 0.5) c.leziPrekryv++; }
      else if (!fly.length && !low.length && !a.hero && !b.hero) { c.pary++; if (Math.abs(a.x - b.x) < 0.34 && Math.abs(a.z - b.z) < 1) c.zakryt++; }
    }
  }
  c.cas += f / 60; c.zivoty += 99 - g.lives;
}
const n = (only ? 1 : stages) * N, p = (a: number, b: number) => ((100 * a) / b).toFixed(1) + ' %';
console.log(dir.split('/').pop(), `${n} běhů: zákryt soupeřů ${p(c.zakryt, c.pary)}, letící v někom ${p(c.letPrekryv, c.let)} (z toho v hrdinovi ${p(c.letHrdina, c.let)}), na ležícím ${p(c.leziPrekryv, c.lezi)} | obtížnost: čas ${(c.cas / n).toFixed(1)} s, ztracené zdraví ${(c.zran / n).toFixed(1)}, životy ${(c.zivoty / n).toFixed(2)}, zásahů ${(c.zasahy / n).toFixed(1)}`);
