// Rváč – obrazovky, vstup (klávesnice, gamepad, dotyk), herní smyčka, ukládání.

import { isMuted, playMusic, sfx, toggleMute, unlockAudio } from './audio.ts';
import { H, W, continueGame, newGame, update, type Game, type Input } from './game.ts';
import { HERO_PAL, ENEMIES, STAGES } from './stages.ts';
import { FIG, dim, drawBackground, drawFigure, drawHud, drawWorld, idlePose, logo, postFx, renderScale, setHeroPal, setRenderScale, stageBanner, text } from './render.ts';

setHeroPal(HERO_PAL);

const canvas = document.getElementById('screen') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

const BEST_KEY = 'rvac.best';
const STAGE_KEY = 'rvac.stage';
let best = Number(localStorage.getItem(BEST_KEY) ?? 0);
let reached = Number(localStorage.getItem(STAGE_KEY) ?? 0);

type Screen = 'title' | 'play';
let screen: Screen = 'title';
let game: Game | null = null;
let paused = false;
let titleT = 0;
let menuSel = 0;

// ── vstup ─────────────────────────────────────────────────────────
const held = { left: false, right: false, up: false, down: false };
const press = { punch: false, kick: false, jump: false, start: false, pause: false, up: false, down: false };
const touchDir = { x: 0, y: 0 };

const keyDir: Record<string, keyof typeof held> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
};
const keyAct: Record<string, 'punch' | 'kick' | 'jump'> = {
  KeyJ: 'punch', KeyZ: 'punch', KeyY: 'punch',
  KeyK: 'kick', KeyX: 'kick',
  KeyL: 'jump', KeyC: 'jump', Space: 'jump',
};

window.addEventListener('keydown', (e) => {
  unlockAudio();
  const d = keyDir[e.code];
  if (d) {
    if (!held[d] && (d === 'up' || d === 'down')) press[d] = true;
    held[d] = true;
    e.preventDefault();
  }
  if (e.repeat) return;
  const a = keyAct[e.code];
  if (a) { press[a] = true; e.preventDefault(); }
  if (e.code === 'Enter' || e.code === 'NumpadEnter') press.start = true;
  if (e.code === 'Escape' || e.code === 'KeyP') press.pause = true;
  if (e.code === 'KeyM') toggleMute();
});
window.addEventListener('keyup', (e) => {
  const d = keyDir[e.code];
  if (d) held[d] = false;
});
window.addEventListener('blur', () => {
  held.left = held.right = held.up = held.down = false;
  if (screen === 'play') paused = true;
});

// dotyk: levý palec = virtuální páčka, vpravo tři tlačítka
const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
if (isTouch) document.body.classList.add('touch');
const stick = document.getElementById('stick');
const knob = document.getElementById('knob');
if (stick && knob) {
  let pid = -1;
  const move = (e: PointerEvent) => {
    const r = stick.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    knob.style.transform = `translate(${dx * 28}px, ${dy * 28}px)`;
    const prevY = touchDir.y;
    touchDir.x = Math.abs(dx) > 0.35 ? Math.sign(dx) : 0;
    touchDir.y = Math.abs(dy) > 0.4 ? Math.sign(dy) : 0;
    if (touchDir.y !== prevY && touchDir.y < 0) press.up = true;
    if (touchDir.y !== prevY && touchDir.y > 0) press.down = true;
  };
  const end = (e: PointerEvent) => {
    if (e.pointerId !== pid) return;
    pid = -1;
    touchDir.x = touchDir.y = 0;
    knob.style.transform = '';
  };
  stick.addEventListener('pointerdown', (e) => { e.preventDefault(); unlockAudio(); pid = e.pointerId; stick.setPointerCapture(pid); move(e); });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === pid) move(e); });
  stick.addEventListener('pointerup', end);
  stick.addEventListener('pointercancel', end);
}
document.querySelectorAll<HTMLElement>('.tb').forEach((el) => {
  const k = el.dataset.k as 'punch' | 'kick' | 'jump' | 'pause';
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    unlockAudio();
    el.classList.add('on');
    press[k] = true;
    if (screen === 'title' && k !== 'pause') press.start = true;
  });
  const off = (e: Event) => { e.preventDefault(); el.classList.remove('on'); };
  el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off);
  el.addEventListener('pointerleave', off);
});
canvas.addEventListener('pointerdown', () => { unlockAudio(); if (screen !== 'play' || game?.phase === 'over' || game?.phase === 'win') press.start = true; });

// gamepad
let padPrev: boolean[] = [];
function readPad(): { x: number; y: number } {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const p = pads && Array.from(pads).find((x) => x);
  if (!p) return { x: 0, y: 0 };
  const b = p.buttons.map((x) => x.pressed);
  const edge = (i: number) => b[i] && !padPrev[i];
  if (edge(2)) press.punch = true; // X / □
  if (edge(3) || edge(1)) press.kick = true; // Y / B
  if (edge(0)) press.jump = true; // A
  if (edge(9)) { press.start = true; if (screen === 'play') press.pause = true; }
  if (edge(12)) press.up = true;
  if (edge(13)) press.down = true;
  padPrev = b;
  const ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0;
  return {
    x: b[14] ? -1 : b[15] ? 1 : Math.abs(ax) > 0.4 ? Math.sign(ax) : 0,
    y: b[12] ? -1 : b[13] ? 1 : Math.abs(ay) > 0.4 ? Math.sign(ay) : 0,
  };
}

function takeInput(): Input {
  const pad = readPad();
  const x = (held.right ? 1 : 0) - (held.left ? 1 : 0) || touchDir.x || pad.x;
  const y = (held.down ? 1 : 0) - (held.up ? 1 : 0) || touchDir.y || pad.y;
  return { x, y, punch: press.punch, kick: press.kick, jump: press.jump };
}

function clearPress() {
  press.punch = press.kick = press.jump = press.start = press.pause = press.up = press.down = false;
}

// ── zvětšení plátna ───────────────────────────────────────────────
function fit() {
  const touchUi = document.body.classList.contains('touch');
  const landscapePhone = touchUi && window.innerWidth > window.innerHeight && window.innerHeight < 520;
  const availW = window.innerWidth - 16;
  const availH = window.innerHeight - (touchUi && !landscapePhone ? 190 : landscapePhone ? 8 : 60);
  const s = Math.max(0.5, Math.min(availW / W, availH / H));
  const cssW = Math.floor(W * s), cssH = Math.floor(H * s);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  // kreslíme v plném rozlišení displeje (strop kvůli výkonu a paměti)
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rs = Math.min(3, (cssW * dpr) / W);
  setRenderScale(rs);
  canvas.width = Math.round(W * rs);
  canvas.height = Math.round(H * rs);
}
window.addEventListener('resize', fit);
fit();

// ── obrazovky ─────────────────────────────────────────────────────
function startGame(stage: number) {
  game = newGame(stage, (Math.random() * 1e9) | 0);
  screen = 'play';
  paused = false;
  playMusic(stage);
}

function saveProgress(g: Game) {
  if (g.score > best) { best = g.score; localStorage.setItem(BEST_KEY, String(best)); }
  if (g.stageIdx > reached) { reached = g.stageIdx; localStorage.setItem(STAGE_KEY, String(reached)); }
}

function tickTitle() {
  titleT++;
  const options = reached > 0 ? 2 : 1;
  if (press.up || press.down) menuSel = (menuSel + 1) % options;
  if (press.start || press.punch) {
    sfx('go');
    startGame(menuSel === 1 ? reached : 0);
  } else if (press.jump && reached > 0 && isTouch) {
    sfx('go');
    startGame(reached);
  }
}

function drawTitle() {
  drawBackground(ctx, 'station', (titleT * 0.5) % 900, titleT, 1500);
  dim(ctx, 0.25);
  logo(ctx, W / 2, 82, titleT);
  text(ctx, 'Baronův gang ovládl čtyři čtvrti. Vojta s tím skončí.', W / 2, 104, 9, '#efe8f6', 'center', '700');

  // hrdina a Baron proti sobě, s odrazem na mokrém nástupišti
  const pair = (alpha: number, flip: number) => {
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.translate(186, 224); ctx.scale(1.5 * FIG, 1.5 * FIG * flip);
    drawFigure(ctx, HERO_PAL, idlePose(titleT, 0.75), { face: 1 }); ctx.restore();
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.translate(296, 224); ctx.scale(-1.72 * FIG, 1.72 * FIG * flip);
    drawFigure(ctx, ENEMIES.boss4.pal, idlePose(titleT + 40, 0.6), { face: -1 }); ctx.restore();
  };
  pair(0.22, -0.8);
  pair(1, 1);
  postFx(ctx);

  const items = reached > 0 ? ['NOVÁ HRA', `POKRAČOVAT · ${reached + 1}. ${STAGES[reached].name.toUpperCase()}`] : ['NOVÁ HRA'];
  items.forEach((s, i) => {
    const sel = i === menuSel;
    const y = 238 + i * 15;
    if (sel) {
      ctx.font = "900 9px system-ui, -apple-system, 'Segoe UI', sans-serif";
      const w = ctx.measureText(s).width + 26;
      const pulse = 0.75 + 0.25 * Math.sin(titleT * 0.12);
      ctx.fillStyle = `rgba(255,194,58,${0.9 * pulse})`;
      ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, y - 9, w, 12.5, 6.25); ctx.fill();
      ctx.fillStyle = '#1a1008';
      ctx.textAlign = 'center';
      ctx.fillText(s, W / 2, y);
      ctx.textAlign = 'left';
    } else text(ctx, s, W / 2, y, 8, '#c8c0d8', 'center', '800');
  });
  if (best > 0) text(ctx, `REKORD ${best}`, W - 8, H - 6, 6.5, '#b8b0c8', 'right', '800');
  text(ctx, isTouch ? 'ťukni na úder' : 'Enter nebo J', 8, H - 6, 6.5, '#b8b0c8', 'left', '700');
}

let lastMusicStage = -1;
function tickGame() {
  const g = game!;
  if (press.pause && (g.phase === 'play' || g.phase === 'intro')) { paused = !paused; sfx('grab'); }
  if (paused) {
    if (press.start) paused = false;
    return;
  }
  if (g.phase === 'over' && g.phaseT > 60) {
    if (press.start || press.punch) { saveProgress(g); continueGame(g); playMusic(g.stageIdx); lastMusicStage = g.stageIdx; return; }
    if (press.kick) { saveProgress(g); screen = 'title'; playMusic(null); return; }
  }
  if (g.phase === 'win' && g.phaseT > 120 && (press.start || press.punch)) {
    saveProgress(g);
    reached = 0;
    localStorage.setItem(STAGE_KEY, '0');
    screen = 'title';
    playMusic(null);
    return;
  }
  update(g, takeInput());
  for (const e of g.events) {
    sfx(e);
    if (e === 'clear' || e === 'gameover' || e === 'win') playMusic(null);
  }
  if (g.phase === 'intro' && lastMusicStage !== g.stageIdx) { lastMusicStage = g.stageIdx; playMusic(g.stageIdx); saveProgress(g); }
}

function drawGame() {
  const g = game!;
  drawWorld(ctx, g);
  drawHud(ctx, g, best);
  if (g.phase === 'intro') stageBanner(ctx, g.stageIdx + 1, g.stage.name, g.stage.sub, g.phaseT);
  if (g.phase === 'clear' && g.phaseT > 20) {
    text(ctx, 'ČTVRŤ VYČIŠTĚNA', W / 2, 120, 22, '#ffd84a', 'center', '900');
    text(ctx, `skóre ${g.score}`, W / 2, 138, 10, '#fff', 'center');
  }
  if (g.phase === 'over') {
    dim(ctx, Math.min(0.7, g.phaseT / 60));
    text(ctx, 'KONEC HRY', W / 2, 118, 26, '#e8493a', 'center', '900');
    if (g.phaseT > 60) {
      text(ctx, isTouch ? 'Úder = pokračovat od této čtvrti · Kop = menu' : 'Enter = pokračovat od této čtvrti · K = menu', W / 2, 140, 9, '#e9e4d8', 'center', '600');
      text(ctx, '(skóre se při pokračování půlí)', W / 2, 153, 7, '#a8a2b4', 'center', '600');
    }
  }
  if (g.phase === 'win') {
    dim(ctx, Math.min(0.6, g.phaseT / 80));
    text(ctx, 'BARON PADL', W / 2, 104, 26, '#ffd84a', 'center', '900');
    text(ctx, 'Ulice jsou zase klidné. Aspoň do zítřka.', W / 2, 124, 10, '#e9e4d8', 'center', '600');
    text(ctx, `Konečné skóre ${g.score}${g.score >= best ? ' – nový rekord!' : ''}`, W / 2, 142, 11, '#fff', 'center');
  }
  if (paused) {
    dim(ctx, 0.55);
    text(ctx, 'PAUZA', W / 2, 120, 24, '#fff', 'center', '900');
    text(ctx, isTouch ? 'Ťukni na ❚❚' : 'Esc pokračovat · M zvuk ' + (isMuted() ? 'vypnutý' : 'zapnutý'), W / 2, 140, 9, '#e9e4d8', 'center', '600');
  }
}

// ── smyčka ────────────────────────────────────────────────────────
const STEP = 1000 / 60;
let acc = 0;
let last = performance.now();
function frame(now: number) {
  acc += Math.min(100, now - last);
  last = now;
  while (acc >= STEP) {
    if (screen === 'title') tickTitle(); else tickGame();
    clearPress();
    acc -= STEP;
  }
  const rs = renderScale();
  ctx.setTransform(rs, 0, 0, rs, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  if (screen === 'title') drawTitle(); else drawGame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// pro ladění v konzoli
(window as unknown as { rvac: () => Game | null }).rvac = () => game;
