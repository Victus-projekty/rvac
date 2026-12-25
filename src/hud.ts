// Ukazatele, čísla zásahů, nápisy a nápověda nad obrazem.
import type { Ev, Fighter, Game } from './game.ts';
import { rankOf } from './game.ts';
import type { Renderer } from './render.ts';
import { KEGS } from './stages.ts';
import { THINGS, type Thing } from './things.ts';

const $ = (id: string) => document.getElementById(id)!;
const el = { hud: $('hud'), me: $('me'), hp: $('hpBar'), hpg: $('hpGhost'), rage: $('rageBar'), rbox: $('rageBox'), lives: $('lives'), wpn: $('wpn'), pts: $('pts'), stg: $('stg'), foe: $('foe'), foeNm: $('foeNm'), foeB: $('foeBar'), foeG: $('foeGhost'), boss: $('boss'), bNm: $('bossNm'), bSub: $('bossSub'), bB: $('bossBar'), bG: $('bossGhost'), combo: $('combo'), cN: $('cN'), cT: $('cT'), cR: $('cR'), cBar: $('cBar'), go: $('go'), tip: $('tip'), nums: $('nums'), ban: $('banner'), fury: $('t-special') };
const cache = new Map<HTMLElement, string>();
const txt = (e: HTMLElement, s: string) => { if (cache.get(e) !== s) { cache.set(e, s); e.textContent = s; } };
const sx = (e: HTMLElement, k: number) => { const v = `scaleX(${Math.max(0, k).toFixed(3)})`; if (cache.get(e) !== v) { cache.set(e, v); e.style.transform = v; } };
const tog = (e: HTMLElement, c: string, on: boolean) => { if (e.classList.contains(c) !== on) e.classList.toggle(c, on); };

interface Num { e: HTMLSpanElement; x: number; y: number; z: number; t: number; vx: number; on: boolean }
const nums: Num[] = Array.from({ length: 18 }, () => { const e = document.createElement('span'); e.style.display = 'none'; el.nums.append(e); return { e, x: 0, y: 0, z: 0, t: 0, vx: 0, on: false }; });
let ni = 0, foe: Fighter | null = null, foeT = 0, comboWas = 0, tipT = 0;

export function banner(big: string, small = '', over = '', cls = '', dur = 2.2) {
  const d = document.createElement('div'); d.className = 'show ' + cls; d.style.setProperty('--d', dur + 's');
  if (over) { const s = document.createElement('small'); s.textContent = over; d.append(s); }
  const h = document.createElement('h2'); h.textContent = big; d.append(h);
  if (small) { const p = document.createElement('p'); p.textContent = small; d.append(p); }
  el.ban.replaceChildren(d);
}
export const clearBanner = () => el.ban.replaceChildren();
export function tip(html: string, sec = 5) { el.tip.innerHTML = html; el.tip.classList.add('on'); tipT = sec; }
export function showHud(on: boolean) { tog(el.hud, 'on', on); }
export function hudEvent(e: Ev, g: Game) {
  if (e.n === 'dmg') {
    const n = nums[ni++ % nums.length], mine = e.id === g.hero.id;
    n.x = e.x; n.y = e.y; n.z = e.z; n.t = 0; n.on = true; n.vx = (Math.random() - 0.5) * 0.7 + e.dx * 0.5;
    n.e.textContent = String(e.p); n.e.style.display = ''; n.e.style.color = mine ? '#ff5a4a' : e.p >= 12 ? '#ffc23a' : '#f3eee2'; n.e.style.fontSize = `${1.5 + Math.min(1.5, e.p * 0.06)}em`;
    if (!mine) { foe = g.fighters.find((f) => f.id === e.id) ?? foe; foeT = 3; }
  } else if (e.n === 'boss') { const d = g.boss?.def; if (d) banner(d.name.toUpperCase(), d.title, '', 'boss', 2.6); }
}
export function hudUpdate(g: Game, r: Renderer, dt: number) {
  const h = g.hero, hp = h.hp / h.maxHp;
  sx(el.hp, hp); sx(el.hpg, hp); tog(el.me, 'low', hp < 0.28 && hp > 0);
  sx(el.rage, g.rage / 100); tog(el.rbox, 'rdy', g.rage >= 50); tog(el.fury, 'rdy', g.rage >= 50);
  const L = Math.max(0, g.lives); if (el.lives.childElementCount !== Math.min(9, L)) el.lives.replaceChildren(...Array.from({ length: Math.min(9, L) }, () => document.createElement('i')));
  const held = (h.carry?.kind ?? h.weapon) as Thing | null; txt(el.wpn, held && THINGS[held] ? `${held === 'barrel' && KEGS.has(g.stage.theme) ? 'PIVNÍ SUD' : THINGS[held].name} ${'▮'.repeat(Math.max(0, h.carry?.hp ?? h.weaponHp))}` : '');
  txt(el.pts, g.score.toLocaleString('cs-CZ')); txt(el.stg, g.stage.name);
  foeT -= dt; const sf = foeT > 0 && foe && !foe.def?.boss; tog(el.foe, 'on', !!sf);
  if (sf && foe) { txt(el.foeNm, foe.name); sx(el.foeB, foe.hp / foe.maxHp); sx(el.foeG, foe.hp / foe.maxHp); }
  const b = g.boss; tog(el.boss, 'on', !!b && b.hp > 0 && g.phase === 'play'); if (b) { txt(el.bNm, b.name.toUpperCase()); txt(el.bSub, b.def?.title ?? ''); sx(el.bB, b.hp / b.maxHp); sx(el.bG, b.hp / b.maxHp); }
  tog(el.combo, 'on', g.combo >= 2);
  if (g.combo >= 2) { if (g.combo !== comboWas) { txt(el.cN, String(g.combo)); el.cN.classList.remove('hit'); void el.cN.offsetWidth; el.cN.classList.add('hit'); } const k = rankOf(g.combo); txt(el.cR, k); el.cR.className = k; txt(el.cT, g.combo < 5 ? 'ÚDERY' : 'ÚDERŮ'); sx(el.cBar, g.comboT / 130); }
  comboWas = g.combo;
  tog(el.go, 'on', g.go > 0 && g.phase === 'play');
  if (tipT > 0) { tipT -= dt; if (tipT <= 0) el.tip.classList.remove('on'); }
  for (const n of nums) if (n.on) { n.t += dt; if (n.t > 0.8) { n.on = false; n.e.style.display = 'none'; continue; } const q = n.t / 0.8, p = r.project(n.x + n.vx * n.t, n.y + 0.1 + Math.sin(Math.min(1, q * 1.6) * 1.57) * 0.45, n.z); const s = q < 0.12 ? 1.5 - q * 4 : 1; n.e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%) scale(${s.toFixed(2)})`; n.e.style.opacity = String(q > 0.6 ? 1 - (q - 0.6) / 0.4 : 1); }
}
export function hudReset() { foe = null; foeT = 0; tipT = 0; el.tip.classList.remove('on'); for (const n of nums) { n.on = false; n.e.style.display = 'none'; } }
