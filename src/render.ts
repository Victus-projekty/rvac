// Rváč – kreslení: postavy z kloubů, čtvrti, rozhraní. Vše procedurálně, bez obrázků.

import { ENEMIES, type Pal, type Theme } from './stages.ts';
import { FLOOR_TOP, H, W, type Fighter, type Game, type Pickup, type Prop } from './game.ts';

export const SCALE = 2; // vnitřní rozlišení plátna = 2× logické

type Ctx = CanvasRenderingContext2D;

// ── pózy ───────────────────────────────────────────────────────────
// Úhly jsou absolutní: 0 = dolů, π/2 = dopředu (ve směru pohledu), π = nahoru.
interface Pose {
  lean: number; // náklon trupu (kladně dopředu)
  bA: [number, number]; fA: [number, number]; // zadní a přední paže: rameno, předloktí
  bL: [number, number]; fL: [number, number]; // zadní a přední noha: stehno, holeň
  drop: number; // pokles boků (pokrčení)
  rot: number; // otočení celého těla (ležení, let)
  headTilt: number;
}

const GUARD_B: [number, number] = [0.35, 2.55];
const GUARD_F: [number, number] = [0.75, 2.2];

function poseOf(f: Fighter, frame: number): Pose {
  const p: Pose = { lean: 0.08, bA: GUARD_B, fA: GUARD_F, bL: [-0.22, -0.12], fL: [0.28, 0.12], drop: 1, rot: 0, headTilt: 0 };
  const a = f.atk;
  const ph = (n: number) => (a ? f.at < a.start ? 0 : f.at < a.start + a.active ? 1 : 2 : 0) === n;
  switch (f.state) {
    case 'idle': {
      const b = Math.sin(frame * 0.08 + f.id) * 0.5;
      p.drop = 1.5 + b;
      break;
    }
    case 'walk': {
      const s = Math.sin(f.walk * 2.2);
      p.bL = [-s * 0.5, -s * 0.5 - 0.25 - Math.max(0, s) * 0.3];
      p.fL = [s * 0.5, s * 0.5 - 0.25 - Math.max(0, -s) * 0.3];
      p.drop = Math.abs(Math.cos(f.walk * 2.2)) * 1.5;
      p.fA = [0.75 + s * 0.15, 2.2]; p.bA = [0.35 - s * 0.15, 2.55];
      break;
    }
    case 'attack':
    case 'grab': {
      if (!a) {
        if (f.state === 'grab') { p.fA = [1.35, 1.55]; p.bA = [1.2, 1.45]; p.lean = 0.25; p.fL = [0.35, 0.1]; }
        break;
      }
      switch (a.pose) {
        case 'punch':
        case 'punch2': {
          const arm: 'fA' | 'bA' = a.pose === 'punch' ? 'fA' : 'bA';
          if (ph(0)) p[arm] = [0.2, 2.9];
          else if (ph(1)) { p[arm] = [1.57, 1.57]; p.lean = 0.25; }
          else p[arm] = [1.1, 1.9];
          if (a.pose === 'punch2' && !ph(0)) p.fA = [0.4, 2.7];
          p.fL = [0.45, 0.2];
          break;
        }
        case 'upper':
          if (ph(0)) { p.fA = [0.1, 1.2]; p.drop = 5; p.lean = 0.3; p.fL = [0.6, 0]; p.bL = [-0.45, -0.1]; }
          else { p.fA = [2.4, 2.9]; p.lean = -0.15; p.drop = 0; p.fL = [0.2, 0.05]; }
          break;
        case 'kick':
          if (ph(0)) { p.fL = [1.3, -0.1]; p.lean = -0.1; }
          else if (ph(1)) { p.fL = [1.6, 1.62]; p.lean = -0.45; p.bL = [-0.12, -0.05]; p.fA = [0.9, 1.9]; p.bA = [-0.6, 0.3]; }
          else { p.fL = [1.0, 0.2]; p.lean = -0.2; }
          break;
        case 'jkick':
          break;
        case 'knee':
          if (!ph(0)) { p.fL = [1.5, 0.3]; p.lean = 0.35; } else p.fL = [0.6, 0.1];
          p.fA = [1.2, 0.9]; p.bA = [1.1, 0.8];
          break;
        case 'swing':
          if (ph(0)) { p.fA = [2.9, 2.6]; p.lean = -0.15; }
          else if (ph(1)) { p.fA = [1.5, 1.6]; p.lean = 0.3; }
          else { p.fA = [0.7, 0.9]; p.lean = 0.25; }
          p.fL = [0.45, 0.15];
          break;
        case 'throw':
          p.fA = [1.9, 2.2]; p.bA = [1.7, 2.0]; p.lean = -0.2; p.fL = [0.5, 0.25];
          break;
      }
      break;
    }
    case 'jump':
      if (a) { p.fL = [1.45, 1.5]; p.bL = [0.5, -0.7]; p.lean = -0.35; p.fA = [0.9, 1.8]; p.bA = [-0.8, -0.2]; }
      else { p.fL = [1.1, -0.3]; p.bL = [0.7, -0.5]; p.fA = [2.4, 2.8]; p.bA = [2.0, 2.6]; p.lean = 0.1; }
      p.drop = 0;
      break;
    case 'hurt':
      p.lean = -0.4; p.fA = [-0.5, -0.1]; p.bA = [-0.8, -0.4]; p.headTilt = -0.4; p.fL = [0.35, 0.1]; p.bL = [-0.35, -0.2];
      break;
    case 'grabbed':
      p.lean = 0.75; p.fA = [0.3, 0.2]; p.bA = [0.1, 0.0]; p.drop = 4; p.fL = [0.2, 0.1]; p.bL = [-0.3, -0.2];
      if (f.t < 8) p.lean = 0.95;
      break;
    case 'fall':
      p.rot = -Math.min(1.5, f.t * 0.09); p.fA = [-1.8, -2.2]; p.bA = [-2.2, -2.5]; p.fL = [0.6, 0.2]; p.bL = [0.2, 0];
      break;
    case 'thrown':
      p.rot = -f.t * 0.22 * (f.vx * f.face < 0 ? 1 : -1); p.fA = [2.4, 2.6]; p.bA = [2.0, 2.3]; p.fL = [0.9, 0.2]; p.bL = [0.4, -0.3];
      break;
    case 'down':
    case 'dead':
      p.rot = -1.57; p.fA = [-2.9, -2.9]; p.bA = [-2.4, -2.0]; p.fL = [0.1, 0.0]; p.bL = [0.25, 0.4]; p.drop = 0;
      break;
    case 'getup':
      if (f.t < 11) { p.rot = -0.9; p.fL = [1.2, -0.3]; p.bL = [0.9, -0.2]; p.fA = [-0.6, -0.4]; }
      else { p.drop = 9; p.lean = 0.5; p.fL = [1.1, -0.2]; p.bL = [-0.6, -0.4]; }
      break;
    case 'ride':
      p.fL = [1.35, 0.35]; p.bL = [1.25, 0.3]; p.fA = [1.2, 1.5]; p.bA = [1.1, 1.4]; p.lean = 0.45; p.drop = 10;
      break;
  }
  return p;
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * k)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * k)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * k)));
  return `rgb(${r},${g},${b})`;
}

const OUT = '#120f14';

function seg(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, w: number, color: string, outline: boolean) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineWidth = outline ? w + 2 : w;
  ctx.strokeStyle = outline ? OUT : color;
  ctx.stroke();
}

// Nakreslí postavu s chodidly v bodě (0,0), dívá se doprava.
export function drawFigure(ctx: Ctx, pal: Pal, pose: Pose, opts: { weapon?: boolean; flash?: boolean } = {}) {
  const THIGH = 11, SHIN = 11, TORSO = 18, UA = 9, FA = 8.5;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (pose.rot) {
    // při ležení se točíme kolem boků, tělo leží na zemi
    ctx.translate(0, -4);
    ctx.rotate(pose.rot);
    ctx.translate(0, -(THIGH + SHIN) * Math.cos(pose.rot) * 0.15);
  }
  const hipY = -(THIGH + SHIN) + pose.drop;
  const hip = { x: 0, y: hipY };
  const legEnd = (l: [number, number]) => {
    const kx = hip.x + Math.sin(l[0]) * THIGH, ky = hip.y + Math.cos(l[0]) * THIGH;
    return { kx, ky, fx: kx + Math.sin(l[1]) * SHIN, fy: ky + Math.cos(l[1]) * SHIN };
  };
  const neck = { x: hip.x + Math.sin(pose.lean) * TORSO, y: hip.y - Math.cos(pose.lean) * TORSO };
  const sh = { x: neck.x - Math.sin(pose.lean) * 2, y: neck.y + Math.cos(pose.lean) * 2 };
  const armEnd = (a: [number, number], off: number) => {
    const sx = sh.x + off, sy = sh.y;
    const ex = sx + Math.sin(a[0]) * UA, ey = sy + Math.cos(a[0]) * UA;
    return { sx, sy, ex, ey, hx: ex + Math.sin(a[1]) * FA, hy: ey + Math.cos(a[1]) * FA };
  };
  const bl = legEnd(pose.bL), fl = legEnd(pose.fL);
  const ba = armEnd(pose.bA, -1.5), fa = armEnd(pose.fA, 1.5);
  const head = { x: neck.x + Math.sin(pose.lean + pose.headTilt) * 5.5, y: neck.y - Math.cos(pose.lean + pose.headTilt) * 5.5 };
  const flash = opts.flash;
  const col = (c: string, k = 1) => (flash ? '#ffffff' : k === 1 ? c : shade(c, k));
  const tank = pal.sleeve === pal.skin;

  const drawLeg = (l: ReturnType<typeof legEnd>, k: number, outline: boolean) => {
    seg(ctx, hip.x, hip.y, l.kx, l.ky, 6.5, col(pal.pants, k), outline);
    seg(ctx, l.kx, l.ky, l.fx, l.fy, 5.5, col(pal.pants, k), outline);
    // bota
    const dir = Math.sin(pose.fL === undefined ? 0 : 1) >= 0 ? 1 : 1;
    seg(ctx, l.fx - 1 * dir, l.fy, l.fx + 3.5 * dir, l.fy + 0.3, 4, col(pal.shoes, k), outline);
  };
  const drawArm = (a: ReturnType<typeof armEnd>, k: number, outline: boolean, front: boolean) => {
    seg(ctx, a.sx, a.sy, a.ex, a.ey, 5, col(tank ? pal.skin : pal.sleeve, k), outline);
    seg(ctx, a.ex, a.ey, a.hx, a.hy, 4.2, col(pal.skin, k), outline);
    if (!outline) {
      ctx.fillStyle = col(pal.skin, k * 0.95);
      ctx.beginPath(); ctx.arc(a.hx, a.hy, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    if (front && opts.weapon) {
      const ang = Math.atan2(a.hy - a.ey, a.hx - a.ex);
      seg(ctx, a.hx - Math.cos(ang) * 3, a.hy - Math.sin(ang) * 3, a.hx + Math.cos(ang) * 17, a.hy + Math.sin(ang) * 17, 2.6, flash ? '#fff' : '#a9b2ba', outline);
    }
  };
  const drawTorso = (outline: boolean) => {
    const w = pal.belly ? 12 : 10;
    seg(ctx, hip.x, hip.y - 1, sh.x, sh.y + 1, w, col(pal.top), outline);
    if (!outline) {
      if (pal.belly) {
        ctx.fillStyle = col(pal.top, 1.08);
        ctx.beginPath(); ctx.ellipse(hip.x + 3, hip.y - 6, 5, 6, pose.lean, 0, Math.PI * 2); ctx.fill();
      }
      // opasek
      seg(ctx, hip.x - 4, hip.y, hip.x + 4, hip.y, 2, col(shade(pal.pants, 0.6)), false);
      if (tank) {
        ctx.fillStyle = col(pal.skin);
        ctx.beginPath(); ctx.arc(sh.x, sh.y, 3, 0, Math.PI * 2); ctx.fill();
      }
      if (pal.accent && !tank && pal.hairStyle !== 'helmet') {
        seg(ctx, sh.x + 1.5, sh.y, hip.x + 2.5, hip.y - 3, 1.4, col(pal.accent, 0.9), false);
      }
    }
  };
  const drawHead = (outline: boolean) => {
    const r = 5.6;
    if (outline) {
      ctx.fillStyle = OUT;
      ctx.beginPath(); ctx.arc(head.x, head.y, r + 1, 0, Math.PI * 2); ctx.fill();
      return;
    }
    ctx.fillStyle = col(pal.skin);
    ctx.beginPath(); ctx.arc(head.x, head.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = col(pal.hair);
    const hs = pal.hairStyle;
    if (hs === 'short') { ctx.beginPath(); ctx.arc(head.x - 0.8, head.y - 0.8, r, Math.PI * 0.95, Math.PI * 2.1); ctx.fill(); }
    if (hs === 'long') { ctx.beginPath(); ctx.arc(head.x - 1, head.y - 0.5, r + 0.6, Math.PI * 0.75, Math.PI * 2.05); ctx.fill(); ctx.fillRect(head.x - r - 0.5, head.y - 1, 3.5, 8); }
    if (hs === 'mohawk') { ctx.fillRect(head.x - 3, head.y - r - 3.5, 6, 4); }
    if (hs === 'cap') {
      ctx.fillStyle = col(pal.accent);
      ctx.beginPath(); ctx.arc(head.x, head.y - 1, r, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillRect(head.x, head.y - 2.2, r + 4, 2);
    }
    if (hs === 'helmet') {
      ctx.fillStyle = col(pal.accent);
      ctx.beginPath(); ctx.arc(head.x, head.y - 0.5, r + 1.2, Math.PI * 0.85, Math.PI * 2.15); ctx.fill();
      ctx.fillStyle = col('#222');
      ctx.fillRect(head.x + 1, head.y - 2, r, 2.4);
    }
    if (hs === 'bald') { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(head.x + 1, head.y - 3, 1.6, 0, Math.PI * 2); ctx.fill(); }
    // čelenka hrdiny
    if (pal === HERO_LOOK) { ctx.fillStyle = col(pal.accent); ctx.fillRect(head.x - r, head.y - 3.2, r * 2, 1.8); }
    if (pal.beard) { ctx.fillStyle = col(pal.hair); ctx.beginPath(); ctx.arc(head.x + 1.5, head.y + 2.5, 3.6, 0, Math.PI); ctx.fill(); }
    ctx.fillStyle = OUT;
    if (pal.glasses) { ctx.fillRect(head.x + 1, head.y - 1.6, r - 0.4, 2); }
    else ctx.fillRect(head.x + 2.6, head.y - 1.2, 1.4, 1.6);
  };

  // obrys
  drawLeg(bl, 0.72, true); drawArm(ba, 0.72, true, false); drawTorso(true); drawLeg(fl, 1, true); drawHead(true); drawArm(fa, 1, true, true);
  // barvy
  drawLeg(bl, 0.72, false); drawArm(ba, 0.72, false, false); drawTorso(false); drawLeg(fl, 1, false); drawHead(false); drawArm(fa, 1, false, true);
  ctx.restore();
}

let HERO_LOOK: Pal | null = null;
export function setHeroPal(p: Pal) { HERO_LOOK = p; }

function drawScooter(ctx: Ctx, wheel: number) {
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUT;
  ctx.fillStyle = '#c9302c';
  ctx.beginPath();
  ctx.moveTo(-14, -10); ctx.lineTo(8, -10); ctx.lineTo(14, -22); ctx.lineTo(17, -22); ctx.lineTo(12, -6); ctx.lineTo(-16, -6); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e8e2d2';
  ctx.fillRect(-12, -14, 12, 4);
  for (const wx of [-12, 12]) {
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath(); ctx.arc(wx, -4, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#888';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(wx, -4); ctx.lineTo(wx + Math.cos(wheel) * 3.5, -4 + Math.sin(wheel) * 3.5); ctx.stroke();
  }
  ctx.fillStyle = '#ffe38a';
  ctx.fillRect(15, -21, 3, 3);
  ctx.restore();
}

export function drawFighter(ctx: Ctx, g: Game, f: Fighter) {
  const sx = f.x - g.camX;
  if (sx < -60 || sx > W + 60) return;
  // stín
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(sx, f.y, 11 * f.scale * (f.state === 'down' || f.state === 'dead' ? 2 : 1) / (1 + f.z * 0.02), 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  if (f.state === 'dead' && f.t > 20 && Math.floor(f.t / 3) % 2 === 0) return;
  if (f.inv > 0 && f.hero && f.state !== 'getup' && Math.floor(f.inv / 3) % 2 === 0) return;
  ctx.save();
  ctx.translate(sx, f.y - f.z);
  ctx.scale(f.face * f.scale, f.scale);
  if (f.state === 'ride') drawScooter(ctx, f.walk);
  const flash = (f.state === 'hurt' && f.t < 3) || (f.state === 'grabbed' && f.t < 3);
  drawFigure(ctx, f.pal, poseOf(f, g.frame), { weapon: f.hero && f.weapon > 0, flash });
  ctx.restore();
}

// ── kulisy ────────────────────────────────────────────────────────
function hash(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

function skyline(ctx: Ctx, camX: number, par: number, base: number, minH: number, maxH: number, color: string, win: string | null, seed: number, spires = false) {
  const off = camX * par;
  const bw = 34;
  const first = Math.floor(off / bw) - 1;
  for (let i = first; i < first + W / bw + 3; i++) {
    const r = hash(i * 7 + seed);
    const h = minH + r * (maxH - minH);
    const x = i * bw - off;
    const w = bw - 2 - hash(i + seed) * 8;
    ctx.fillStyle = color;
    ctx.fillRect(x, base - h, w, h);
    if (spires && r > 0.72) {
      ctx.beginPath(); ctx.moveTo(x + w / 2 - 6, base - h); ctx.lineTo(x + w / 2, base - h - 26 - r * 10); ctx.lineTo(x + w / 2 + 6, base - h); ctx.fill();
    }
    if (spires && r < 0.15) {
      ctx.beginPath(); ctx.arc(x + w / 2, base - h, w / 2 - 2, Math.PI, 0); ctx.fill();
    }
    if (win) {
      for (let wy = base - h + 5; wy < base - 6; wy += 8) {
        for (let wx = x + 4; wx < x + w - 4; wx += 6) {
          if (hash(Math.floor(wx + off) * 13 + Math.floor(wy) * 7 + seed) > 0.62) {
            ctx.fillStyle = win;
            ctx.fillRect(wx, wy, 3, 4);
          }
        }
      }
    }
  }
}

function gradient(ctx: Ctx, stops: [number, string][], y0: number, y1: number) {
  const gr = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  ctx.fillStyle = gr;
  ctx.fillRect(0, y0, W, y1 - y0);
}

function repeatEvery(camX: number, par: number, step: number, fn: (x: number, i: number) => void) {
  const off = camX * par;
  const first = Math.floor(off / step) - 1;
  for (let i = first; i < first + W / step + 3; i++) fn(i * step - off, i);
}

function bgStation(ctx: Ctx, camX: number, frame: number) {
  gradient(ctx, [[0, '#070a1c'], [1, '#1b2448']], 0, FLOOR_TOP);
  ctx.fillStyle = '#e9e4c8';
  ctx.beginPath(); ctx.arc(400 - camX * 0.02, 34, 11, 0, Math.PI * 2); ctx.fill();
  skyline(ctx, camX, 0.15, 120, 20, 60, '#121a36', '#e8c86a', 3);
  // vlak na zadní koleji
  const trainX = -camX * 0.7 + ((frame * 0.0) % 2000);
  repeatEvery(camX, 0.7, 120, (x, i) => {
    if (hash(i * 3) < 0.15) return;
    ctx.fillStyle = '#5b6d72';
    ctx.fillRect(x + 2, 104, 116, 42);
    ctx.fillStyle = '#8a1f24';
    ctx.fillRect(x + 2, 132, 116, 6);
    ctx.fillStyle = '#f6e7a6';
    for (let k = 0; k < 5; k++) ctx.fillRect(x + 10 + k * 21, 112, 14, 12);
    ctx.fillStyle = '#2a3034';
    ctx.fillRect(x + 2, 146, 116, 6);
  });
  void trainX;
  // střecha nástupiště a sloupy
  ctx.fillStyle = '#20252e';
  ctx.fillRect(0, 0, W, 22);
  ctx.fillStyle = '#323946';
  ctx.fillRect(0, 22, W, 5);
  repeatEvery(camX, 1, 160, (x, i) => {
    ctx.fillStyle = '#2c323d';
    ctx.fillRect(x, 27, 10, FLOOR_TOP - 27);
    ctx.fillStyle = '#3d4554';
    ctx.fillRect(x + 1, 27, 3, FLOOR_TOP - 27);
    // lampa
    ctx.fillStyle = '#c9c2a2';
    ctx.fillRect(x + 50, 27, 1, 14);
    ctx.fillStyle = i % 4 === 1 ? (frame % 50 < 4 ? '#333' : '#fff2b0') : '#fff2b0';
    ctx.fillRect(x + 45, 41, 11, 4);
    ctx.fillStyle = 'rgba(255,240,170,0.08)';
    ctx.beginPath(); ctx.moveTo(x + 45, 45); ctx.lineTo(x + 20, FLOOR_TOP + 40); ctx.lineTo(x + 82, FLOOR_TOP + 40); ctx.lineTo(x + 56, 45); ctx.fill();
    if (i % 3 === 0) {
      // cedule nástupiště
      ctx.fillStyle = '#1d4f8f';
      ctx.fillRect(x + 90, 50, 46, 14);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 8px system-ui, sans-serif';
      ctx.fillText(`${(i % 5) + 1}. nást.`, x + 95, 60);
    }
  });
  // nástupiště
  gradient(ctx, [[0, '#5d5f63'], [1, '#3b3d42']], FLOOR_TOP - 8, H);
  ctx.fillStyle = '#d8b62a';
  ctx.fillRect(0, FLOOR_TOP - 8, W, 3);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  repeatEvery(camX, 1, 32, (x) => { ctx.beginPath(); ctx.moveTo(x, FLOOR_TOP - 5); ctx.lineTo(x - 14, H); ctx.stroke(); });
  for (const y of [200, 226, 252]) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
}

function bgDocks(ctx: Ctx, camX: number, frame: number) {
  gradient(ctx, [[0, '#2a1b3d'], [0.55, '#c8543a'], [1, '#f2a65a']], 0, 120);
  ctx.fillStyle = '#ffd08a';
  ctx.beginPath(); ctx.arc(120 - camX * 0.03, 106, 18, 0, Math.PI * 2); ctx.fill();
  skyline(ctx, camX, 0.12, 118, 10, 40, '#4a2a3a', null, 9, true);
  // řeka
  gradient(ctx, [[0, '#7a3c3e'], [1, '#26243c']], 118, 150);
  ctx.fillStyle = 'rgba(255,200,140,0.35)';
  for (let i = 0; i < 9; i++) {
    const y = 122 + i * 3;
    const x = ((i * 53 + frame * (0.2 + i * 0.03) - camX * 0.3) % 520 + 520) % 520 - 20;
    ctx.fillRect(x, y, 24 - i, 1);
  }
  // jeřáby
  repeatEvery(camX, 0.35, 260, (x) => {
    ctx.strokeStyle = '#3b2230';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, 150); ctx.lineTo(x, 40); ctx.lineTo(x + 90, 40); ctx.moveTo(x - 30, 40); ctx.lineTo(x, 40); ctx.moveTo(x, 60); ctx.lineTo(x + 30, 40); ctx.stroke();
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 70, 40); ctx.lineTo(x + 70, 90); ctx.stroke();
    ctx.fillStyle = '#3b2230';
    ctx.fillRect(x + 64, 90, 12, 8);
  });
  // kontejnery
  const cols = ['#2f6b8a', '#a8432f', '#3f7a3b', '#c48a2c', '#6a3f7a'];
  repeatEvery(camX, 0.8, 70, (x, i) => {
    const h = hash(i * 11);
    const stack = 1 + Math.floor(h * 2.5);
    for (let s = 0; s < stack; s++) {
      const c = cols[Math.floor(hash(i * 5 + s) * cols.length)];
      const y = FLOOR_TOP - 10 - (s + 1) * 26;
      ctx.fillStyle = c;
      ctx.fillRect(x, y, 66, 25);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let k = 4; k < 64; k += 6) ctx.fillRect(x + k, y + 2, 2, 21);
    }
  });
  // nábřeží
  gradient(ctx, [[0, '#7d7a74'], [1, '#55524d']], FLOOR_TOP - 10, H);
  ctx.fillStyle = '#3c3a37';
  ctx.fillRect(0, FLOOR_TOP - 10, W, 4);
  repeatEvery(camX, 1, 140, (x) => {
    ctx.fillStyle = '#2b2a2a';
    ctx.fillRect(x, FLOOR_TOP - 16, 8, 10);
    ctx.fillRect(x - 2, FLOOR_TOP - 18, 12, 3);
  });
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  repeatEvery(camX, 1, 48, (x, i) => { ctx.fillRect(x, 190 + (i % 3) * 22, 30, 2); });
}

function bgMarket(ctx: Ctx, camX: number, frame: number) {
  gradient(ctx, [[0, '#24304d'], [1, '#6c5a73']], 0, 80);
  // cihlové domy
  const signs = ['ZELENINA', 'MASO', 'PEČIVO', 'TABÁK', 'KVĚTINY', 'RYBY', 'SÝRY', 'OVOCE'];
  repeatEvery(camX, 0.9, 120, (x, i) => {
    const c = ['#7a3d2e', '#8a5a3a', '#6d4c5a', '#5d6a4a'][((i % 4) + 4) % 4];
    ctx.fillStyle = c;
    ctx.fillRect(x, 20, 120, FLOOR_TOP - 20);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let y = 24; y < FLOOR_TOP; y += 6) ctx.fillRect(x, y, 120, 1);
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = hash(i * 9 + k) > 0.4 ? '#f0d48a' : '#2a2430';
      ctx.fillRect(x + 14 + k * 36, 34, 18, 24);
      ctx.fillStyle = '#3a2a24';
      ctx.fillRect(x + 12 + k * 36, 58, 22, 3);
    }
    // markýza
    const aw = ['#b8282b', '#2b6bb8', '#2b8a4a', '#d89a2a'][((i % 4) + 4) % 4];
    for (let k = 0; k < 10; k++) {
      ctx.fillStyle = k % 2 ? '#f2efe6' : aw;
      ctx.beginPath(); ctx.moveTo(x + 4 + k * 11, 92); ctx.lineTo(x + 15 + k * 11, 92); ctx.lineTo(x + 17 + k * 11, 108); ctx.lineTo(x + 2 + k * 11, 108); ctx.fill();
    }
    ctx.fillStyle = '#1c1816';
    ctx.fillRect(x + 10, 70, 100, 16);
    ctx.fillStyle = '#f2efe6';
    ctx.font = 'bold 10px system-ui, sans-serif';
    const s = signs[((i % signs.length) + signs.length) % signs.length];
    ctx.fillText(s, x + 60 - ctx.measureText(s).width / 2, 82);
    // pult se zbožím
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(x + 8, 140, 104, FLOOR_TOP - 146);
    for (let k = 0; k < 8; k++) {
      ctx.fillStyle = ['#d33', '#e83', '#7b3', '#dd4', '#a4c'][(k + i * 3 + 50) % 5];
      ctx.beginPath(); ctx.arc(x + 16 + k * 12, 138, 5, 0, Math.PI * 2); ctx.fill();
    }
  });
  // lampy se mihotají
  repeatEvery(camX, 1, 200, (x) => {
    ctx.fillStyle = '#2a2622';
    ctx.fillRect(x, 60, 3, FLOOR_TOP - 60);
    ctx.fillStyle = frame % 90 < 2 ? '#665' : '#ffe9a8';
    ctx.fillRect(x - 4, 56, 11, 6);
  });
  // dlažba
  ctx.fillStyle = '#4b4650';
  ctx.fillRect(0, FLOOR_TOP - 6, W, H);
  ctx.fillStyle = '#5a5560';
  for (let row = 0; row < 12; row++) {
    const y = FLOOR_TOP - 4 + row * 7;
    const off = (camX + (row % 2) * 6) % 12;
    for (let x = -off; x < W; x += 12) ctx.fillRect(x, y, 10, 5);
  }
}

function bgRoof(ctx: Ctx, camX: number, frame: number) {
  gradient(ctx, [[0, '#3a3a6e'], [0.5, '#c67a8e'], [1, '#f6c28b']], 0, 150);
  ctx.fillStyle = 'rgba(255,240,210,0.6)';
  repeatEvery(camX, 0.05, 140, (x, i) => { ctx.fillRect(x, 30 + hash(i) * 40, 50 + hash(i + 3) * 40, 3); });
  skyline(ctx, camX, 0.18, 140, 20, 55, '#5a4060', '#ffe4a8', 21, true);
  skyline(ctx, camX, 0.45, 150, 10, 40, '#3e2c48', null, 33, true);
  // komíny a antény
  repeatEvery(camX, 0.9, 110, (x, i) => {
    ctx.fillStyle = '#7a4636';
    ctx.fillRect(x, FLOOR_TOP - 46, 16, 36);
    ctx.fillStyle = '#5a3226';
    ctx.fillRect(x - 2, FLOOR_TOP - 48, 20, 4);
    if (hash(i * 2) > 0.5) {
      ctx.strokeStyle = '#2a2230';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + 60, FLOOR_TOP - 10); ctx.lineTo(x + 60, FLOOR_TOP - 70);
      for (let k = 0; k < 4; k++) { ctx.moveTo(x + 52 + k, FLOOR_TOP - 64 + k * 6); ctx.lineTo(x + 68 - k, FLOOR_TOP - 64 + k * 6); }
      ctx.stroke();
    }
    // kouř
    const s = (frame * 0.3 + i * 17) % 40;
    ctx.fillStyle = `rgba(230,220,220,${0.3 - s / 140})`;
    ctx.beginPath(); ctx.arc(x + 8 + s * 0.4, FLOOR_TOP - 52 - s, 4 + s * 0.15, 0, Math.PI * 2); ctx.fill();
  });
  // zábradlí
  ctx.strokeStyle = '#2b2533';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, FLOOR_TOP - 22); ctx.lineTo(W, FLOOR_TOP - 22); ctx.stroke();
  ctx.lineWidth = 1;
  repeatEvery(camX, 1, 16, (x) => { ctx.beginPath(); ctx.moveTo(x, FLOOR_TOP - 22); ctx.lineTo(x, FLOOR_TOP - 8); ctx.stroke(); });
  // plochá střecha s lepenkou
  gradient(ctx, [[0, '#4a4452'], [1, '#2e2a35']], FLOOR_TOP - 8, H);
  repeatEvery(camX, 1, 210, (x) => {
    ctx.fillStyle = '#7fa6c6';
    ctx.fillRect(x + 30, 214, 40, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x + 32, 216, 12, 3);
    ctx.strokeStyle = '#1e1b24';
    ctx.strokeRect(x + 30, 214, 40, 12);
  });
}

const BG: Record<Theme, (ctx: Ctx, camX: number, frame: number) => void> = {
  station: bgStation, docks: bgDocks, market: bgMarket, roof: bgRoof,
};

export function drawBackground(ctx: Ctx, theme: Theme, camX: number, frame: number) {
  BG[theme](ctx, Math.round(camX), frame);
}

function drawProp(ctx: Ctx, g: Game, p: Prop) {
  const x = p.x - g.camX + (p.shake ? Math.sin(p.shake * 2) * 2 : 0);
  if (x < -40 || x > W + 40) return;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x, p.y, 12, 3, 0, 0, Math.PI * 2); ctx.fill();
  if (p.broken) {
    ctx.fillStyle = p.kind === 'bin' ? '#4c564b' : p.kind === 'barrel' ? '#5a2f1a' : '#7a5a2e';
    ctx.fillRect(x - 10, p.y - 4, 20, 4);
    return;
  }
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 1.5;
  if (p.kind === 'bin') {
    ctx.fillStyle = '#6c7a6a';
    ctx.fillRect(x - 9, p.y - 24, 18, 24);
    ctx.strokeRect(x - 9, p.y - 24, 18, 24);
    ctx.fillStyle = '#8a9a88';
    ctx.fillRect(x - 11, p.y - 27, 22, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    for (let k = -6; k < 8; k += 5) ctx.fillRect(x + k, p.y - 22, 2, 20);
  } else if (p.kind === 'barrel') {
    ctx.fillStyle = '#8a4b2a';
    ctx.beginPath(); ctx.ellipse(x, p.y - 13, 10, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3a3a3a';
    ctx.fillRect(x - 10, p.y - 19, 20, 2);
    ctx.fillRect(x - 10, p.y - 8, 20, 2);
  } else {
    ctx.fillStyle = '#b48a4e';
    ctx.fillRect(x - 11, p.y - 20, 22, 20);
    ctx.strokeRect(x - 11, p.y - 20, 22, 20);
    ctx.strokeStyle = '#7a5a2e';
    ctx.beginPath(); ctx.moveTo(x - 11, p.y - 20); ctx.lineTo(x + 11, p.y); ctx.moveTo(x + 11, p.y - 20); ctx.lineTo(x - 11, p.y); ctx.stroke();
  }
}

function drawPickup(ctx: Ctx, g: Game, p: Pickup) {
  const x = p.x - g.camX;
  if (p.t > 720 && Math.floor(p.t / 4) % 2 === 0) return;
  const bob = Math.sin(p.t * 0.12) * 1.5;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x, p.y, 7, 2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(x, p.y - 6 + bob);
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 1.2;
  if (p.kind === 'food') {
    // párek v rohlíku
    ctx.fillStyle = '#d9a35a';
    ctx.beginPath(); ctx.ellipse(0, 0, 9, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#b8452e';
    ctx.beginPath(); ctx.ellipse(0, -1.5, 10.5, 2.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#f2d23a';
    ctx.beginPath(); ctx.moveTo(-7, -2); for (let k = -6; k <= 7; k += 2) ctx.lineTo(k, k % 4 ? -3 : -1); ctx.stroke();
  } else if (p.kind === 'pipe') {
    ctx.rotate(-0.3);
    ctx.fillStyle = '#a9b2ba';
    ctx.fillRect(-11, -2, 22, 4);
    ctx.strokeRect(-11, -2, 22, 4);
    ctx.fillStyle = '#6c757d';
    ctx.fillRect(-12, -3, 3, 6);
  } else {
    ctx.fillStyle = '#e8c547';
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#a8861a';
    ctx.font = 'bold 7px system-ui, sans-serif';
    ctx.fillText('K', -2.3, 2.5);
  }
  ctx.restore();
}

// ── scéna ─────────────────────────────────────────────────────────
export function drawWorld(ctx: Ctx, g: Game) {
  ctx.save();
  if (g.shake) ctx.translate((Math.random() - 0.5) * g.shake, (Math.random() - 0.5) * g.shake);
  drawBackground(ctx, g.stage.theme, g.camX, g.frame);
  type Item = { y: number; draw: () => void };
  const items: Item[] = [];
  for (const p of g.props) items.push({ y: p.y - (p.broken ? 40 : 0), draw: () => drawProp(ctx, g, p) });
  for (const p of g.pickups) items.push({ y: p.y - 30, draw: () => drawPickup(ctx, g, p) });
  for (const f of g.fighters) items.push({ y: f.y + (f.state === 'down' || f.state === 'dead' ? -20 : 0), draw: () => drawFighter(ctx, g, f) });
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();

  for (const p of g.particles) {
    const x = p.x - g.camX, y = p.y - p.z;
    const k = 1 - p.t / p.life;
    if (p.kind === 'spark' || p.kind === 'big') {
      const r = (p.kind === 'big' ? 13 : 8) * (0.5 + p.t / p.life);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(p.t * 0.3);
      ctx.fillStyle = `rgba(255,244,194,${k})`;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rr = i % 2 ? r * 0.35 : r;
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.fill();
      ctx.restore();
    } else if (p.kind === 'debris') {
      ctx.fillStyle = p.color;
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    } else {
      ctx.fillStyle = `rgba(210,200,185,${k * 0.5})`;
      ctx.beginPath(); ctx.arc(x, y, 3 + p.t * 0.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.font = 'bold 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const t of g.texts) {
    ctx.fillStyle = OUT;
    ctx.fillText(t.text, t.x - g.camX + 1, t.y - 62 - t.t * 0.4 + 1);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x - g.camX, t.y - 62 - t.t * 0.4);
  }
  ctx.textAlign = 'left';
  ctx.restore();
}

// ── rozhraní ─────────────────────────────────────────────────────
export function text(ctx: Ctx, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', weight = '800') {
  ctx.font = `${weight} ${size}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = 'rgba(0,0,0,0.75)';
  ctx.fillText(s, x + 1, y + 1);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
  ctx.textAlign = 'left';
}

function bar(ctx: Ctx, x: number, y: number, w: number, v: number, max: number, color: string, rtl = false) {
  ctx.fillStyle = '#0b0a0d';
  ctx.fillRect(x - 1, y - 1, w + 2, 8);
  ctx.fillStyle = '#3a1416';
  ctx.fillRect(x, y, w, 6);
  const fw = Math.max(0, Math.min(1, v / max)) * w;
  ctx.fillStyle = color;
  ctx.fillRect(rtl ? x + w - fw : x, y, fw, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fillRect(rtl ? x + w - fw : x, y, fw, 2);
}

export function drawHud(ctx: Ctx, g: Game, best: number) {
  const h = g.hero;
  ctx.fillStyle = 'rgba(8,7,12,0.55)';
  ctx.fillRect(0, 0, W, 26);
  text(ctx, 'VOJTA', 6, 10, 8, '#f2f2f2');
  bar(ctx, 6, 14, 110, h.hp, h.maxHp, h.hp < 30 ? '#e8493a' : '#f2c84a');
  for (let i = 0; i < g.lives; i++) {
    ctx.fillStyle = '#e6b088';
    ctx.beginPath(); ctx.arc(126 + i * 9, 17, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2f2f2';
    ctx.fillRect(123 + i * 9, 15, 6, 1.5);
  }
  if (h.weapon > 0) text(ctx, `trubka ×${h.weapon}`, 126, 10, 7, '#cfd6dc', 'left', '700');
  text(ctx, String(g.score).padStart(7, '0'), W / 2, 12, 10, '#fff');
  text(ctx, `${g.stageIdx + 1}. ${g.stage.name}`, W / 2, 22, 7, '#b9b3c6', 'center', '600');
  if (best > 0) text(ctx, `rekord ${best}`, W / 2 + 34, 12, 6, '#8c8698', 'left', '600');

  const boss = g.fighters.find((f) => f.boss && !f.gone);
  const last = boss ?? g.fighters.find((f) => f.id === g.lastHit.id && !f.gone && g.lastHit.t > 0);
  if (last && !last.hero) {
    text(ctx, last.name.toUpperCase(), W - 6, 10, 8, last.boss ? '#ff8a6a' : '#f2f2f2', 'right');
    bar(ctx, W - 116, 14, 110, last.hp, last.maxHp, last.boss ? '#e8493a' : '#d98a3a', true);
  }
  // šipka dál
  if (g.phase === 'play' && !g.waveActive && g.waveIdx < g.stage.waves.length && Math.floor(g.frame / 20) % 2 === 0) {
    text(ctx, 'DÁL ▶', W - 14, 70, 16, '#ffd84a', 'right', '900');
  }
}

export function vignette(ctx: Ctx, alpha: number) {
  ctx.fillStyle = `rgba(6,5,10,${alpha})`;
  ctx.fillRect(0, 0, W, H);
}

export function enemyName(kind: string) {
  return (ENEMIES as Record<string, { name: string }>)[kind]?.name ?? kind;
}
