// Rváč – obrazovky, vstup, herní smyčka, ukládání.
import { isMuted, pauseAudio, playMusic, setHeat, setSlow, sfx, toggleMute, unlockAudio } from './audio.ts';
import { continueGame, newGame, update, type Game, type Input } from './game.ts';
import { banner, clearBanner, hudEvent, hudReset, hudUpdate, showHud, tip } from './hud.ts';
import { loadPhysics } from './physics.ts';
import { QUALITY, Renderer } from './render.ts';
import { STAGES } from './stages.ts';

const $ = (id: string) => document.getElementById(id)!;
const canvas = $('screen') as HTMLCanvasElement;
const store = { get: (k: string) => { try { return localStorage.getItem('rvac.' + k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem('rvac.' + k, v); } catch { /* soukromé okno */ } } };
let best = Number(store.get('best') ?? 0), reached = Math.min(STAGES.length - 1, Number(store.get('stage') ?? 0));
if (!store.get('orloj')) { store.set('orloj', '1'); if (reached >= 3) store.set('stage', String(reached = STAGES.length - 1)); } // přibyla třetí čtvrť: uložený postup se posune
let isTouch = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches);
document.body.classList.toggle('touch', isTouch);
// tablet s klávesnicí nebo myší: ovládání se ukáže až po prvním dotyku
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !isTouch) { isTouch = true; document.body.classList.add('touch'); } }, true);

type Screen = 'load' | 'title' | 'play';
let screen: Screen = 'load', game: Game | null = null, paused = false, menuOn = false, demoT = 0;

// ── vstup ──
const held = new Set<string>();
const edge = { punch: false, kick: false, jump: false, dodge: false, special: false };
type Act = keyof typeof edge;
const stickDir = { x: 0, y: 0 };
const hold = { block: false, dodge: false, run: false };
const DIR: Record<string, string> = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' };
const ACT: Record<string, Act | 'block'> = { KeyJ: 'punch', KeyZ: 'punch', KeyY: 'punch', KeyK: 'kick', KeyX: 'kick', Space: 'jump', KeyC: 'jump', ShiftLeft: 'dodge', ShiftRight: 'dodge', KeyL: 'block', KeyV: 'block', KeyI: 'special', KeyF: 'special' };
addEventListener('keydown', (e) => {
  unlockAudio();
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const d = DIR[e.code], a = ACT[e.code];
  if (d || a) e.preventDefault();
  if (menuOn) { if (!e.repeat || d) { if (d === 'u') menuMove(-1); if (d === 'd') menuMove(1); } if (!e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter' || a === 'punch' || a === 'jump')) { e.preventDefault(); menuPick(); } if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) menuBack(); if (d) held.add(d); if (e.code === 'KeyM') toggleMute(); return; }
  if (d) held.add(d);
  if (e.repeat) return;
  if (a === 'block') hold.block = true; else if (a) { edge[a] = true; if (a === 'dodge') hold.dodge = true; }
  if (e.code === 'Escape' || e.code === 'KeyP') pause();
  if (e.code === 'KeyM') toggleMute();
});
addEventListener('keyup', (e) => { const d = DIR[e.code], a = ACT[e.code]; if (d) held.delete(d); if (a === 'block') hold.block = false; if (a === 'dodge') hold.dodge = false; });
const release = () => { held.clear(); hold.block = hold.dodge = false; dropTouch(); };
addEventListener('blur', () => { release(); if (!robot && screen === 'play' && !menuOn) pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && screen === 'play' && !menuOn) pause(); });
// Dotyk: Safari na iPadu zákaz zvětšování ze stránky nebere, dva prsty se proto zachytí tady.
{
  const no = { passive: false } as const, stop = (e: Event) => { if (e.cancelable) e.preventDefault(); };
  for (const n of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(n, stop, no);
  for (const n of ['touchstart', 'touchmove', 'touchend'] as const) document.addEventListener(n, (e) => { if (e.touches.length > 1 || !menuOn) stop(e); }, no);
}
let dropTouch = () => { /* doplní se níž */ };
{
  const st = $('stick'), kn = $('knob'); let id = -1, cx = 0, cy = 0, rad = 60;
  // joystick vznikne tam, kde palec dopadne; přetažením za okraj se běží
  const move = (x: number, y: number) => {
    let dx = (x - cx) / rad, dy = (y - cy) / rad; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    kn.style.transform = `translate(${dx * rad * 0.62}px,${dy * rad * 0.62}px)`; stickDir.x = l > 0.2 ? dx : 0; stickDir.y = l > 0.2 ? dy : 0;
    hold.run = l > (hold.run ? 1.25 : 1.5); st.classList.toggle('run', hold.run);
  };
  const drop = () => { id = -1; stickDir.x = stickDir.y = 0; hold.run = false; kn.style.transform = st.style.transform = ''; st.classList.remove('on', 'run'); };
  $('zoneL').addEventListener('pointerdown', (e) => {
    e.preventDefault(); unlockAudio(); if (id !== -1) return; id = e.pointerId; st.style.transform = '';
    const r = st.getBoundingClientRect(), ox = r.left + r.width / 2, oy = r.top + r.height / 2; rad = r.width / 2;
    cx = Math.max(rad * 0.75, e.clientX); cy = Math.min(innerHeight - rad * 0.75, e.clientY); st.style.transform = `translate(${cx - ox}px,${cy - oy}px)`; st.classList.add('on'); move(e.clientX, e.clientY);
  });
  // tlačítka: platí i dotyk těsně vedle a palec může přejet z jednoho na druhé
  const pads = Array.from(document.querySelectorAll<HTMLElement>('#pads .tb')), down = new Map<number, HTMLElement>();
  const find = (x: number, y: number, k: number) => { let best: HTMLElement | null = null, bd = k; for (const b of pads) { const r = b.getBoundingClientRect(), d = Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) / (r.width / 2); if (d < bd) { bd = d; best = b; } } return best; };
  const sync = () => { const on = new Set(down.values()); for (const b of pads) b.classList.toggle('on', on.has(b)); hold.block = on.has($('t-block')); hold.dodge = on.has($('t-dodge')); };
  const press = (p: number, b: HTMLElement) => { down.set(p, b); const k = b.dataset.k!; if (k !== 'block') edge[k as Act] = true; sync(); };
  $('zoneR').addEventListener('pointerdown', (e) => { e.preventDefault(); unlockAudio(); const b = find(e.clientX, e.clientY, 1.6); if (b) press(e.pointerId, b); });
  addEventListener('pointermove', (e) => {
    if (e.pointerId === id) { move(e.clientX, e.clientY); return; }
    const cur = down.get(e.pointerId); if (!cur) return; const b = find(e.clientX, e.clientY, 0.95); if (b && b !== cur) press(e.pointerId, b);
  });
  const up = (e: PointerEvent) => { if (e.pointerId === id) drop(); if (down.delete(e.pointerId)) sync(); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  dropTouch = () => { drop(); down.clear(); sync(); };
  $('t-pause').addEventListener('pointerdown', (e) => { e.preventDefault(); unlockAudio(); pause(); });
  $('touch').addEventListener('contextmenu', (e) => e.preventDefault());
}
canvas.addEventListener('pointerdown', () => unlockAudio());
let padPrev: boolean[] = [], padHold = { block: false, dodge: false }, padDir = { x: 0, y: 0 };
function readPad() {
  const p = Array.from(navigator.getGamepads?.() ?? []).find((q) => q); padDir = { x: 0, y: 0 }; padHold = { block: false, dodge: false }; if (!p) return;
  const b = p.buttons.map((q) => q.pressed), hit = (i: number) => b[i] && !padPrev[i], ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0;
  padDir = { x: b[14] ? -1 : b[15] ? 1 : Math.abs(ax) > 0.22 ? ax : 0, y: b[12] ? -1 : b[13] ? 1 : Math.abs(ay) > 0.22 ? ay : 0 };
  if (menuOn) { if (hit(12)) menuMove(-1); if (hit(13)) menuMove(1); if (hit(0) || hit(9)) menuPick(); else if (hit(1)) menuBack(); } else { if (hit(2)) edge.punch = true; if (hit(3)) edge.kick = true; if (hit(0)) edge.jump = true; if (hit(1) || hit(7)) edge.dodge = true; if (hit(5)) edge.special = true; if (hit(9)) pause(); padHold = { block: !!(b[4] || b[6]), dodge: !!(b[1] || b[7]) }; }
  padPrev = b;
}
let frozenDbg = false;
let robot: ((g: Game) => Input) | null = null;
function takeInput(): Input {
  if (robot && game) return robot(game);
  const x = (held.has('r') ? 1 : 0) - (held.has('l') ? 1 : 0) || stickDir.x || padDir.x, y = (held.has('d') ? 1 : 0) - (held.has('u') ? 1 : 0) || stickDir.y || padDir.y;
  const i: Input = { x, y, ...edge, block: hold.block || padHold.block, run: hold.dodge || hold.run || padHold.dodge };
  edge.punch = edge.kick = edge.jump = edge.dodge = edge.special = false;
  return i;
}

// ── nabídky ──
interface Item { t: string; s?: string; f: () => void }
let items: Item[] = [], sel = 0, back: (() => void) | null = null;
function menu(html: string, list: Item[], o: { full?: boolean; back?: () => void; keep?: number } = {}) {
  const m = $('menu'); items = list; sel = Math.min(o.keep ?? 0, list.length - 1); back = o.back ?? null; menuOn = true;
  m.className = 'on' + (o.full ? ' full' : ''); m.innerHTML = html; const n = document.createElement('nav');
  list.forEach((it, i) => { const b = document.createElement('button'); b.textContent = it.t; if (it.s) { const s = document.createElement('small'); s.textContent = it.s; b.append(s); } b.addEventListener('pointerenter', () => { sel = i; mark(); }); b.addEventListener('click', () => { unlockAudio(); sel = i; menuPick(); }); n.append(b); });
  m.append(n); mark(); document.body.classList.remove('play');
}
const mark = () => $('menu').querySelectorAll('nav button').forEach((b, i) => b.classList.toggle('sel', i === sel));
function menuMove(d: number) { sel = (sel + d + items.length) % items.length; mark(); sfx('ui'); }
function menuPick() { sfx('ui'); items[sel]?.f(); }
function menuBack() { back?.(); }
function closeMenu() { menuOn = false; $('menu').className = ''; if (screen === 'play') document.body.classList.add('play'); }

const MOVES_HTML = () => `<ul class="moves">${(isTouch
  ? [['ÚDER ×4', 'řada úderů'], ['KOP ×3', 'řada kopů'], ['ÚDER, KOP', 'podmet'], ['ÚDER ×2, KOP', 'zvedák do vzduchu'], ['ÚDER ×3, KOP', 'kop stranou'], ['ÚHYB', 'na poslední chvíli zpomalí čas'], ['JOYSTICK za okraj', 'běh, z něj výpad nebo skokový kop'], ['KRYT', 'těsně před ranou ji odrazí'], ['KRYT + ÚDER', 'chytit, pak ÚDER koleno, KOP hod'], ['ÚDER u věci', 'zvednout, pak ÚDER praští, KOP hodí, KRYT odloží'], ['FURIE', 'stojí půl žlutého ukazatele']]
  : [['<kbd>J</kbd> ×4', 'řada úderů'], ['<kbd>K</kbd> ×3', 'řada kopů'], ['<kbd>J</kbd> <kbd>K</kbd>', 'podmet'], ['<kbd>J</kbd> <kbd>J</kbd> <kbd>K</kbd>', 'zvedák do vzduchu'], ['<kbd>J</kbd> <kbd>J</kbd> <kbd>J</kbd> <kbd>K</kbd>', 'kop stranou'], ['<kbd>mezerník</kbd>', 'skok, ve vzduchu úder nebo kop'], ['<kbd>Shift</kbd>', 'úhyb, na poslední chvíli zpomalí čas'], ['<kbd>Shift</kbd> podržet', 'běh, z něj výpad nebo skokový kop'], ['<kbd>L</kbd>', 'kryt, těsně před ranou ji odrazí'], ['<kbd>L</kbd> + <kbd>J</kbd>', 'chytit, pak <kbd>J</kbd> koleno, <kbd>K</kbd> hod'], ['<kbd>J</kbd> u věci', 'zvednout, pak <kbd>J</kbd> praští, <kbd>K</kbd> hodí, <kbd>L</kbd> odloží'], ['<kbd>I</kbd>', 'furie, stojí půl žlutého ukazatele'], ['<kbd>M</kbd> <kbd>Esc</kbd>', 'zvuk, pauza']]
).map(([a, b]) => `<li><b>${a}</b> ${b}</li>`).join('')}</ul>`;
const optItems = (again: (k: number) => void, at: number): Item[] => [
  { t: 'Zvuk', s: isMuted() ? 'vypnutý' : 'zapnutý', f: () => { toggleMute(); again(at); } },
  { t: 'Grafika', s: QUALITY[R.qi].name, f: () => { R.auto = false; R.setQuality((R.qi + 1) % 3); store.set('q', String(R.qi)); again(at + 1); } },
];
function titleMenu(keep = 0) {
  const list: Item[] = [{ t: 'Nová hra', f: () => void start(0) }];
  if (reached > 0) list.unshift({ t: 'Pokračovat', s: `${reached + 1}. ${STAGES[reached].name}`, f: () => void start(reached) });
  list.push({ t: 'Ovládání', f: () => menu(`<h2>Ovládání</h2>${MOVES_HTML()}`, [{ t: 'Zpět', f: () => titleMenu() }], { full: true, back: () => titleMenu() }) });
  menu(`<h1>RVÁ<em>Č</em></h1><p>Baronův gang ovládl pět čtvrtí. Vojta s tím dnes v noci skončí.</p>${best ? `<div class="best">Rekord ${best.toLocaleString('cs-CZ')}</div>` : ''}`, [...list, ...optItems(titleMenu, list.length)], { keep });
}
function pause(keep = 0) {
  if (!game || screen !== 'play' || (game.phase !== 'play' && game.phase !== 'intro')) return;
  paused = true; release(); pauseAudio(true);
  const go = () => { paused = false; pauseAudio(false); closeMenu(); };
  menu(`<h2>Pauza</h2>${MOVES_HTML()}`, [{ t: 'Pokračovat', f: go }, ...optItems((k) => pause(k), 1), { t: 'Do nabídky', f: () => void toTitle() }], { full: true, back: go, keep });
}
function overMenu() { const g = game!; menu(`<h2>Konec hry</h2><p>Skóre ${g.score.toLocaleString('cs-CZ')}. Můžeš pokračovat od začátku čtvrti ${g.stage.name}, skóre se tím půlí.</p>`, [{ t: 'Pokračovat', f: () => { save(); continueGame(g); void enter(g); } }, { t: 'Do nabídky', f: () => void toTitle() }], { full: true }); }
function winMenu() { const g = game!, rec = g.score > best; save(); reached = 0; store.set('stage', '0'); menu(`<h2>Baron padl</h2><p>Ulice jsou zase klidné. Aspoň do zítřka.</p><p>Konečné skóre ${g.score.toLocaleString('cs-CZ')}${rec ? ', nový rekord' : ''}. Nejdelší kombo ${g.bestCombo}.</p>`, [{ t: 'Do nabídky', f: () => void toTitle() }], { full: true }); }
function save() { const g = game!; if (g.score > best) { best = g.score; store.set('best', String(best)); } if (g.stageIdx > reached) { reached = g.stageIdx; store.set('stage', String(reached)); } }

// ── průběh ──
const q0 = store.get('q');
const R = new Renderer(canvas, q0 !== null ? Number(q0) : isTouch ? 1 : 2);
R.auto = q0 === null;
R.onStep = (x, run) => sfx('step', (x - R.cx) / 7, run ? 1.6 : 0.8);
const TIPS = ['Úhyb na poslední chvíli zpomalí čas.', 'Kryt těsně před ranou ji odrazí a soupeře otřese.', 'Kopnutý sud srazí každého, kdo mu stojí v cestě.', 'Červený záblesk: tuhle ránu nevykryješ, uhni.', 'Otřeseného soupeře chytíš úderem. Hoď ho mezi ostatní.', 'Fousáč se rozběhne a sám se omráčí o kraj arény.', 'Hodinář se rozmáchne dokola. Buď blízko, nebo daleko, hlavně ne na konci ručičky.', 'Sekáček jde odrazit zpátky na Řezníka.'];
let loading = false;
async function load(g: Game) {
  loading = true; const L = $('load'); L.classList.remove('off'); $('loadTip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)]; $('loadBar').style.width = '0';
  await new Promise((r) => setTimeout(r, 30));
  await R.load(g, (k) => { $('loadBar').style.width = `${k * 100}%`; }); L.classList.add('off'); loading = false; last = performance.now(); acc = 0;
}
async function enter(g: Game) {
  game = g; screen = 'play'; paused = false; closeMenu(); clearBanner(); hudReset(); showHud(false); playMusic(null);
  await load(g); shown = g.stageIdx; showHud(true); document.body.classList.add('play'); pauseAudio(false); playMusic(g.stage.song);
  banner(g.stage.name.toUpperCase(), g.stage.sub, `${g.stageIdx + 1}. čtvrť`);
}
async function start(i: number) { sfx('go'); hints = new Set(); await enter(newGame(i, (Math.random() * 1e9) | 0)); }
async function toTitle() { if (game && screen === 'play') save(); showHud(false); clearBanner(); hudReset(); playMusic(null); closeMenu(); document.body.classList.remove('play'); game = newGame(reached, 7); paused = false; screen = 'load'; await load(game); demoT = 0; screen = 'title'; titleMenu(); }
let shown = -1, hints = new Set<string>();
function hint(k: string, h: string, s = 5) { if (hints.has(k) || store.get('hint.' + k)) return; hints.add(k); store.set('hint.' + k, '1'); tip(h, s); }
function tutorial(g: Game) {
  if (g.stageIdx > 1 || g.phase !== 'play') return;
  const K = (a: string, b: string) => (isTouch ? `<kbd>${b}</kbd>` : `<kbd>${a}</kbd>`);
  if (g.waveActive && g.waveIdx === 0 && g.waveT > 60) hint('hit', `${K('J', 'ÚDER')} úder, ${K('K', 'KOP')} kop. Kombinuj je.`, 6);
  if (g.waveIdx === 1 && !g.waveActive) hint('run', isTouch ? 'Přetáhni joystick za okraj a poběžíš.' : 'Podrž <kbd>Shift</kbd> a běž.', 5);
  if (g.waveActive && g.waveIdx === 1 && g.waveT > 80) hint('dodge', `${K('Shift', 'ÚHYB')} úhyb, ${K('L', 'KRYT')} kryt.`, 6);
  if (g.fighters.some((f) => !f.hero && f.state === 'dizzy' && !f.def?.heavy)) hint('grab', `Otřeseného soupeře chytíš: ${K('J', 'ÚDER')}, pak ${K('K', 'KOP')} hod.`, 5);
  if (g.near) hint('lift', `${K('J', 'ÚDER')} zvedne věc, na kterou dosáhneš.`, 5);
  if (g.hero.carry || g.hero.weapon) hint('hurl', `${K('J', 'ÚDER')} s ní praští, ${K('K', 'KOP')} ji hodí.`, 5);
  if (g.rage >= 50) hint('fury', `Furie je připravená: ${K('I', 'FURIE')}.`, 5);
  if (g.events.some((e) => e.n === 'warnRed')) hint('red', 'Červený záblesk nevykryješ. Uhni.', 5);
}
const QUIET = new Set(['dmg', 'dizzyx']);
function tick(g: Game) {
  R.snap(g); update(g, takeInput());
  for (const e of g.events) { if (!QUIET.has(e.n)) sfx(e.n, (e.x - R.cx) / 6.5, e.p); R.event(e, g); if (e.n === 'boss' && g.stage.theme === 'orloj') sfx('midnight'); hudEvent(e, g); if (e.n === 'clear') { playMusic(null); banner('VYČIŠTĚNO', `Skóre ${g.score.toLocaleString('cs-CZ')}`, g.stage.name, '', 3); } if (e.n === 'gameover' || e.n === 'win') playMusic(null); }
  setHeat(g.boss ? 2 : g.waveActive ? 1 : 0); tutorial(g);
}

let last = performance.now(), acc = 0, slowK = 0, hurtK = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const ms = now - last; last = now;
  readPad();
  if (loading || !game) return;
  const g = game, real = Math.min(0.1, ms / 1000);
  R.resize(innerWidth, innerHeight);
  if (screen === 'title') { demoT += real; R.sync(g, real); g.hero.x = 2.6; g.cam = 4.4; R.frame(g, real); return; }
  if (paused || frozenDbg) { R.frame(g, 0); return; }
  const slow = g.slow > 0; slowK += ((slow ? 1 : 0) - slowK) * Math.min(1, real * 14); setSlow(slow);
  const scale = g.stop > 0 ? 1 : 1 - slowK * 0.68; acc += real * scale;
  const STEP = 1 / 60; let n = 0;
  while (acc >= STEP && n < 6 && !loading) { acc -= STEP; tick(g); n++; if (g.stageIdx !== shown) { save(); void enter(g); return; } }
  if (n >= 6) acc = 0;
  const frozen = g.stop > 0;
  R.sync(g, real * scale * (frozen ? 0.06 : 1), true, frozen ? 1 : acc / STEP);
  hurtK += ((g.hero.flash > 0 ? 1 : g.hero.hp < 28 && g.hero.hp > 0 ? 0.35 + Math.sin(now / 160) * 0.12 : 0) - hurtK) * Math.min(1, real * 10);
  R.frame(g, real, { slow: slowK, hurt: hurtK }); hudUpdate(g, R, real * scale);
  if (R.adapt(ms)) store.set('q', String(R.qi));
  if (!menuOn) { if (g.phase === 'over' && g.phaseT > 70) overMenu(); if (g.phase === 'win' && g.phaseT > 150) winMenu(); }
}
async function boot() {
  try { await loadPhysics(); } catch (e) { console.warn('Fyzika předmětů se nenačetla, hra poběží bez ní.', e); }
  const t0 = performance.now(); game = newGame(reached, 7); await load(game); screen = 'title'; titleMenu(); booted = Math.round(performance.now() - t0);
}
let booted = 0;
(window as unknown as { rvac: object }).rvac = { get g() { return game; }, set robot(f: typeof robot) { robot = f; }, set freeze(v: boolean) { frozenDbg = v; }, R, start, frame, tick, takeInput, get booted() { return booted; }, get acc() { return acc; } };
try { void boot(); requestAnimationFrame(frame); } catch (e) { $('loadTip').textContent = 'Prohlížeč nepodporuje WebGL 2, hra v něm neběží.'; console.error(e); }
