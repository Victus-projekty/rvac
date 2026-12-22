// Rváč – kreslení v současném stylu: stínované postavy s protisvětlem, světla podle čtvrti,
// vrstvená paralaxa (předkreslená do skrytých pláten), déšť, odrazy, efekty zásahů a barevné ladění.
// Vše vlastní a procedurální, bez obrázků.

import type { Pal, Theme } from './stages.ts';
import { FLOOR_BOTTOM, FLOOR_TOP, H, W, type Fighter, type Game, type Pickup, type Prop } from './game.ts';

type Ctx = CanvasRenderingContext2D;

// ── rozlišení ───────────────────────────────────────────────────────
let RS = 2; // pixelů plátna na jeden logický pixel
export const renderScale = () => RS;
export function setRenderScale(s: number) {
  if (Math.abs(s - RS) > 0.01) { RS = s; layers.clear(); }
}

// ── barvy ───────────────────────────────────────────────────────────
const rgbCache = new Map<string, [number, number, number]>();
function rgbOf(c: string): [number, number, number] {
  let v = rgbCache.get(c);
  if (v) return v;
  let h = c.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  rgbCache.set(c, v);
  return v;
}
const mixCache = new Map<string, string>();
function mix(a: string, b: string, t: number): string {
  const k = a + b + t;
  let v = mixCache.get(k);
  if (v) return v;
  const A = rgbOf(a), B = rgbOf(b);
  const c = (i: number) => Math.round(A[i] + (B[i] - A[i]) * t).toString(16).padStart(2, '0');
  v = '#' + c(0) + c(1) + c(2);
  mixCache.set(k, v);
  return v;
}
function rgba(hex: string, a: number): string {
  const [r, g, b] = rgbOf(hex);
  return `rgba(${r},${g},${b},${a})`;
}

// ── světelné nastavení čtvrtí ─────────────────────────────────────
interface Rig {
  key: string; // barva hlavního světla
  rim: string; // protisvětlo
  shadow: string; // barva stínů
  lx: number; // odkud svítí hlavní světlo (-1 zleva, 1 zprava)
  wet: number; // síla odrazů na podlaze (0 = suchá)
  gradeTop: string; gradeBottom: string; gradeA: number;
}
const RIGS: Record<Theme, Rig> = {
  station: { key: '#ffe2a8', rim: '#5fc4ff', shadow: '#141a3c', lx: -1, wet: 0.26, gradeTop: '#3050c0', gradeBottom: '#ff9a40', gradeA: 0.35 },
  docks: { key: '#ffc27a', rim: '#ff6a3a', shadow: '#2a1432', lx: -1, wet: 0.14, gradeTop: '#8a2a9a', gradeBottom: '#ffb050', gradeA: 0.32 },
  market: { key: '#ffd89a', rim: '#ff8a4a', shadow: '#24162a', lx: 1, wet: 0.1, gradeTop: '#3a2a80', gradeBottom: '#ffa040', gradeA: 0.3 },
  roof: { key: '#ffe6cc', rim: '#ff94c0', shadow: '#2a2450', lx: 1, wet: 0.2, gradeTop: '#4a40b0', gradeBottom: '#ffb080', gradeA: 0.3 },
};
let rig: Rig = RIGS.station;
export function useRig(theme: Theme) { rig = RIGS[theme]; }

// ── pózy ────────────────────────────────────────────────────────────
// Úhly jsou absolutní: 0 = dolů, π/2 = dopředu (ve směru pohledu), π = nahoru.
export interface Pose {
  lean: number;
  bA: [number, number]; fA: [number, number];
  bL: [number, number]; fL: [number, number];
  drop: number;
  rot: number;
  headTilt: number;
}

const GUARD_B: [number, number] = [0.35, 2.55];
const GUARD_F: [number, number] = [0.75, 2.2];

export function idlePose(t: number, arm = 0.75): Pose {
  return { lean: 0.1, bA: [0.35, 2.55], fA: [arm, 2.2], bL: [-0.25, -0.12], fL: [0.3, 0.12], drop: 1.5 + Math.sin(t * 0.08), rot: 0, headTilt: 0 };
}

function poseOf(f: Fighter, frame: number): Pose {
  const p: Pose = { lean: 0.08, bA: GUARD_B, fA: GUARD_F, bL: [-0.22, -0.12], fL: [0.28, 0.12], drop: 1, rot: 0, headTilt: 0 };
  const a = f.atk;
  const phase = a ? (f.at < a.start ? 0 : f.at < a.start + a.active ? 1 : 2) : 0;
  switch (f.state) {
    case 'idle': {
      const b = Math.sin(frame * 0.08 + f.id) * 0.6;
      p.drop = 1.5 + b;
      p.fA = [0.75, 2.2 + b * 0.05];
      break;
    }
    case 'walk': {
      const s = Math.sin(f.walk * 2.2);
      p.bL = [-s * 0.5, -s * 0.5 - 0.25 - Math.max(0, s) * 0.35];
      p.fL = [s * 0.5, s * 0.5 - 0.25 - Math.max(0, -s) * 0.35];
      p.drop = Math.abs(Math.cos(f.walk * 2.2)) * 1.6;
      p.fA = [0.75 + s * 0.18, 2.2]; p.bA = [0.35 - s * 0.18, 2.55];
      p.lean = 0.14;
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
          if (phase === 0) p[arm] = [0.2, 2.9];
          else if (phase === 1) { p[arm] = [1.57, 1.57]; p.lean = 0.28; p.bL = [-0.4, -0.2]; }
          else p[arm] = [1.1, 1.9];
          if (a.pose === 'punch2' && phase !== 0) p.fA = [0.4, 2.7];
          p.fL = [0.45, 0.2];
          break;
        }
        case 'upper':
          if (phase === 0) { p.fA = [0.1, 1.2]; p.drop = 5; p.lean = 0.3; p.fL = [0.6, 0]; p.bL = [-0.45, -0.1]; }
          else { p.fA = [2.4, 2.9]; p.lean = -0.15; p.drop = 0; p.fL = [0.2, 0.05]; p.bL = [-0.5, -0.3]; }
          break;
        case 'kick':
          if (phase === 0) { p.fL = [1.3, -0.1]; p.lean = -0.1; }
          else if (phase === 1) { p.fL = [1.6, 1.62]; p.lean = -0.45; p.bL = [-0.12, -0.05]; p.fA = [0.9, 1.9]; p.bA = [-0.6, 0.3]; }
          else { p.fL = [1.0, 0.2]; p.lean = -0.2; }
          break;
        case 'jkick':
          break;
        case 'knee':
          if (phase !== 0) { p.fL = [1.5, 0.3]; p.lean = 0.35; } else p.fL = [0.6, 0.1];
          p.fA = [1.2, 0.9]; p.bA = [1.1, 0.8];
          break;
        case 'swing':
          if (phase === 0) { p.fA = [2.9, 2.6]; p.lean = -0.15; }
          else if (phase === 1) { p.fA = [1.5, 1.6]; p.lean = 0.3; }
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

// ── stínované tvary ────────────────────────────────────────────────
const OUT = '#0b0910';
const OUTW = 1.05;
let flashK = 0; // 0..1, záblesk při zásahu
let farK = 0; // ztmavení vzdálenější strany těla
let LX = -0.45, LY = -0.9; // směr ke světlu v místních souřadnicích postavy

interface Tone { rim: string; dark: string; mid: string; lite: string }
function toneOf(base: string): Tone {
  let b = base;
  if (farK) b = mix(b, rig.shadow, farK);
  if (flashK) b = mix(b, '#ffffff', flashK);
  return { rim: mix(b, rig.rim, 0.62), dark: mix(b, rig.shadow, 0.45), mid: b, lite: mix(b, rig.key, 0.4) };
}

function capsule(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, r1: number, r2: number) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.arc(x1, y1, r1, a + Math.PI / 2, a - Math.PI / 2);
  ctx.arc(x2, y2, r2, a - Math.PI / 2, a + Math.PI / 2);
  ctx.closePath();
}

function limbOut(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, r1: number, r2: number) {
  capsule(ctx, x1, y1, x2, y2, r1 + OUTW, r2 + OUTW);
  ctx.fillStyle = OUT;
  ctx.fill();
}

function limb(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, r1: number, r2: number, base: string) {
  capsule(ctx, x1, y1, x2, y2, r1, r2);
  let nx = -(y2 - y1), ny = x2 - x1;
  const l = Math.hypot(nx, ny) || 1;
  nx /= l; ny /= l;
  if (nx * LX + ny * LY < 0) { nx = -nx; ny = -ny; }
  const r = Math.max(r1, r2);
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const t = toneOf(base);
  const gr = ctx.createLinearGradient(mx - nx * r, my - ny * r, mx + nx * r, my + ny * r);
  gr.addColorStop(0, t.rim);
  gr.addColorStop(0.17, t.dark);
  gr.addColorStop(0.52, t.mid);
  gr.addColorStop(0.86, t.lite);
  gr.addColorStop(1, t.lite);
  ctx.fillStyle = gr;
  ctx.fill();
}

function ball(ctx: Ctx, x: number, y: number, rx: number, ry: number, base: string, outline: boolean) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx + (outline ? OUTW : 0), ry + (outline ? OUTW : 0), 0, 0, Math.PI * 2);
  if (outline) { ctx.fillStyle = OUT; ctx.fill(); return; }
  const t = toneOf(base);
  const r = Math.max(rx, ry);
  const gr = ctx.createRadialGradient(x + LX * r * 0.45, y + LY * r * 0.45, r * 0.08, x, y, r * 1.02);
  gr.addColorStop(0, t.lite);
  gr.addColorStop(0.5, t.mid);
  gr.addColorStop(0.82, t.dark);
  gr.addColorStop(1, t.rim);
  ctx.fillStyle = gr;
  ctx.fill();
}

// ── postava ────────────────────────────────────────────────────────
let HERO_LOOK: Pal | null = null;
export function setHeroPal(p: Pal) { HERO_LOOK = p; }

const THIGH = 11.5, SHIN = 11.5, TORSO = 19, UA = 9.5, FA = 9;

interface Joints { hip: { x: number; y: number }; sh: { x: number; y: number }; fHand: { x: number; y: number }; fFoot: { x: number; y: number }; head: { x: number; y: number } }

// Nakreslí postavu s chodidly v bodě (0,0), dívá se doprava. face = skutečný směr pohledu na obrazovce
// (kvůli správné straně světla).
export function drawFigure(ctx: Ctx, pal: Pal, pose: Pose, opts: { weapon?: boolean; flash?: boolean; face?: number } = {}): Joints {
  const face = opts.face ?? 1;
  const ln = Math.hypot(rig.lx, 1.6);
  LX = (rig.lx * face) / ln;
  LY = -1.6 / ln;
  flashK = opts.flash ? 0.72 : 0;

  ctx.save();
  if (pose.rot) {
    ctx.translate(0, -4);
    ctx.rotate(pose.rot);
    ctx.translate(0, -(THIGH + SHIN) * Math.cos(pose.rot) * 0.15);
    // při ležení se světlo otáčí s tělem
    const c = Math.cos(-pose.rot), s = Math.sin(-pose.rot);
    const lx = LX * c - LY * s, ly = LX * s + LY * c;
    LX = lx; LY = ly;
  }
  const hip = { x: 0, y: -(THIGH + SHIN) + pose.drop };
  const leg = (l: [number, number]) => {
    const kx = hip.x + Math.sin(l[0]) * THIGH, ky = hip.y + Math.cos(l[0]) * THIGH;
    const fx = kx + Math.sin(l[1]) * SHIN, fy = ky + Math.cos(l[1]) * SHIN;
    // chodidlo míří kolmo na holeň dopředu
    const dx = Math.cos(l[1]), dy = -Math.sin(l[1]);
    return { kx, ky, fx, fy, hx: fx - dx * 2.2, hy: fy - dy * 2.2, tx: fx + dx * 5.2, ty: fy + dy * 5.2, dx, dy };
  };
  const neck = { x: hip.x + Math.sin(pose.lean) * TORSO, y: hip.y - Math.cos(pose.lean) * TORSO };
  const chest = { x: hip.x + Math.sin(pose.lean) * (TORSO - 4), y: hip.y - Math.cos(pose.lean) * (TORSO - 4) };
  const sh = { x: neck.x - Math.sin(pose.lean) * 2.5, y: neck.y + Math.cos(pose.lean) * 2.5 };
  const arm = (a: [number, number], off: number) => {
    const sx = sh.x + off, sy = sh.y;
    const ex = sx + Math.sin(a[0]) * UA, ey = sy + Math.cos(a[0]) * UA;
    return { sx, sy, ex, ey, hx: ex + Math.sin(a[1]) * FA, hy: ey + Math.cos(a[1]) * FA };
  };
  const bl = leg(pose.bL), fl = leg(pose.fL);
  const ba = arm(pose.bA, -1.8), fa = arm(pose.fA, 1.6);
  const tilt = pose.lean + pose.headTilt;
  const head = { x: neck.x + Math.sin(tilt) * 6, y: neck.y - Math.cos(tilt) * 6 };
  const tank = pal.sleeve === pal.skin;
  const sleeve = tank ? pal.skin : pal.sleeve;
  const hero = pal === HERO_LOOK;
  const chestR = pal.belly ? 6.6 : 6.2;

  const drawLeg = (l: ReturnType<typeof leg>, out: boolean) => {
    if (out) {
      limbOut(ctx, hip.x, hip.y, l.kx, l.ky, 3.8, 3.1);
      limbOut(ctx, l.kx, l.ky, l.fx, l.fy, 3.0, 2.3);
      limbOut(ctx, l.hx, l.hy, l.tx, l.ty, 2.5, 2.2);
      return;
    }
    limb(ctx, hip.x, hip.y, l.kx, l.ky, 3.8, 3.1, pal.pants);
    limb(ctx, l.kx, l.ky, l.fx, l.fy, 3.0, 2.3, pal.pants);
    // bota s podrážkou
    limb(ctx, l.hx, l.hy, l.tx, l.ty, 2.5, 2.2, pal.shoes);
    const sole = mix(pal.shoes, '#f4f0e6', 0.7);
    const nx = -l.dy, ny = l.dx; // dolů vůči chodidlu
    ctx.strokeStyle = flashK ? '#ffffff' : farK ? mix(sole, rig.shadow, farK) : sole;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(l.hx + nx * 2, l.hy + ny * 2);
    ctx.lineTo(l.tx + nx * 1.8, l.ty + ny * 1.8);
    ctx.stroke();
  };
  const drawArm = (a: ReturnType<typeof arm>, out: boolean, front: boolean) => {
    if (out) {
      limbOut(ctx, a.sx, a.sy, a.ex, a.ey, 3.0, 2.5);
      limbOut(ctx, a.ex, a.ey, a.hx, a.hy, 2.5, 2.2);
      ball(ctx, a.hx, a.hy, 3, 3, pal.skin, true);
      if (front && opts.weapon) pipeShape(a, true);
      return;
    }
    limb(ctx, a.sx, a.sy, a.ex, a.ey, 3.0, 2.5, sleeve);
    limb(ctx, a.ex, a.ey, a.hx, a.hy, 2.5, 2.2, tank ? pal.skin : sleeve);
    ball(ctx, a.hx, a.hy, 3, 3, pal.skin, false);
    if (front && opts.weapon) pipeShape(a, false);
  };
  const pipeShape = (a: ReturnType<typeof arm>, out: boolean) => {
    const ang = Math.atan2(a.hy - a.ey, a.hx - a.ex);
    const x1 = a.hx - Math.cos(ang) * 3, y1 = a.hy - Math.sin(ang) * 3;
    const x2 = a.hx + Math.cos(ang) * 19, y2 = a.hy + Math.sin(ang) * 19;
    if (out) limbOut(ctx, x1, y1, x2, y2, 1.5, 1.5);
    else limb(ctx, x1, y1, x2, y2, 1.5, 1.5, '#a8b4be');
  };
  const drawTorso = (out: boolean) => {
    if (out) {
      limbOut(ctx, hip.x, hip.y - 1, chest.x, chest.y, 5, chestR);
      if (pal.belly) ball(ctx, hip.x + 3.2, hip.y - 6.5, 5.6, 6.2, pal.top, true);
      limbOut(ctx, neck.x, neck.y + 1, head.x, head.y, 2.4, 2.4);
      return;
    }
    // krk
    limb(ctx, neck.x, neck.y + 1, head.x, head.y, 2.4, 2.4, pal.skin);
    limb(ctx, hip.x, hip.y - 1, chest.x, chest.y, 5, chestR, pal.top);
    if (pal.belly) ball(ctx, hip.x + 3.2, hip.y - 6.5, 5.6, 6.2, pal.top, false);
    const fx = Math.cos(pose.lean), fy = Math.sin(pose.lean); // dopředu kolmo na trup
    if (hero) {
      // rozepnutá bunda, pod ní bílé triko
      ctx.save();
      capsule(ctx, hip.x, hip.y - 1, chest.x, chest.y, 5, chestR);
      ctx.clip();
      limb(ctx, hip.x + fx * 4.6, hip.y - 1 + fy * 4.6, chest.x + fx * 5.6, chest.y + fy * 5.6, 2.2, 2.6, '#f1efe8');
      ctx.restore();
      // límec
      limb(ctx, neck.x - 2.6, neck.y + 2.2, neck.x + 2.2, neck.y + 2.8, 1.6, 1.4, mix(pal.top, '#000000', 0.15));
    } else if (tank) {
      ball(ctx, sh.x, sh.y + 0.5, 3.2, 3.2, pal.skin, false);
      limb(ctx, chest.x - 1, chest.y - 1, chest.x + 2.5, chest.y + 1, 2.2, 2.2, pal.skin);
    } else if (pal.hairStyle !== 'helmet') {
      // zip nebo knoflíky
      ctx.strokeStyle = flashK ? '#fff' : rgba(pal.accent, 0.8);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(chest.x + fx * 5.4, chest.y + fy * 5.4);
      ctx.lineTo(hip.x + fx * 4.3, hip.y - 2 + fy * 4.3);
      ctx.stroke();
    } else {
      // motorkářská bunda: pruh přes hruď
      limb(ctx, chest.x - 1, chest.y + 3, chest.x + 4.5, chest.y + 4, 1.4, 1.4, pal.accent);
    }
    // opasek
    limb(ctx, hip.x - 4.3, hip.y - 0.5, hip.x + 4.3, hip.y - 0.5, 1.3, 1.3, mix(pal.pants, '#000000', 0.45));
  };
  const drawHead = (out: boolean) => {
    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.rotate(tilt);
    if (out) {
      ball(ctx, 0, 0, 5.4, 6.1, pal.skin, true);
      ball(ctx, 2, 3.4, 3.6, 2.8, pal.skin, true);
      if (pal.hairStyle === 'long') limbOut(ctx, -3.5, -1, -4.2, 8, 3, 2.4);
      if (pal.hairStyle === 'helmet') ball(ctx, -0.2, -1, 6.6, 6.2, pal.accent, true);
      ctx.restore();
      return;
    }
    const sx = flashK ? mix(pal.skin, '#ffffff', flashK) : pal.skin;
    if (pal.hairStyle === 'long') limb(ctx, -3.5, -1, -4.2, 8, 3, 2.4, pal.hair);
    ball(ctx, 0, 0, 5.4, 6.1, pal.skin, false);
    ball(ctx, 2, 3.4, 3.6, 2.8, pal.skin, false); // čelist
    // ucho
    ctx.fillStyle = mix(sx, rig.shadow, 0.35);
    ctx.beginPath(); ctx.ellipse(-0.8, 0.6, 1.3, 1.8, 0, 0, Math.PI * 2); ctx.fill();
    // nos
    ctx.fillStyle = mix(sx, rig.shadow, 0.15);
    ctx.beginPath(); ctx.moveTo(5.1, -0.8); ctx.lineTo(6.6, 1.6); ctx.lineTo(4.8, 1.9); ctx.fill();
    // oko a obočí
    ctx.fillStyle = '#f4efe8';
    ctx.beginPath(); ctx.ellipse(3.4, -0.9, 1.25, 0.95, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = OUT;
    ctx.beginPath(); ctx.ellipse(3.9, -0.85, 0.6, 0.85, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = mix(pal.hair === pal.skin ? '#3a2a20' : pal.hair, '#000000', 0.25);
    ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(2, -2.6); ctx.lineTo(5, -2.2); ctx.stroke();
    // ústa
    ctx.strokeStyle = mix(sx, '#5a1a1a', 0.5);
    ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(3.4, 3.6); ctx.lineTo(5.2, 3.4); ctx.stroke();

    const hair = pal.hair;
    const hs = pal.hairStyle;
    const hairShape = (draw: () => void, base: string) => {
      draw();
      const t = toneOf(base);
      const gr = ctx.createLinearGradient(-5, -7, 3, 2);
      gr.addColorStop(0, t.lite);
      gr.addColorStop(0.45, t.mid);
      gr.addColorStop(1, t.dark);
      ctx.fillStyle = gr;
      ctx.fill();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 0.8;
      ctx.stroke();
    };
    if (hs === 'short' || hs === 'long') {
      hairShape(() => {
        ctx.beginPath();
        ctx.moveTo(-5.4, 1.5);
        ctx.quadraticCurveTo(-6.4, -6.5, 0, -7);
        ctx.quadraticCurveTo(5.6, -7, 6, -2.6);
        ctx.quadraticCurveTo(3.6, -4.2, 1.6, -3.2);
        ctx.quadraticCurveTo(-1.5, -3.2, -2.2, 1.5);
        ctx.closePath();
      }, hair);
      ctx.strokeStyle = rgba(rig.key, 0.55);
      ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(-3.6, -4.6); ctx.quadraticCurveTo(-1, -6.4, 2.6, -5.8); ctx.stroke();
    }
    if (hs === 'mohawk') {
      hairShape(() => {
        ctx.beginPath();
        ctx.moveTo(-4.6, -3);
        for (let i = 0; i < 5; i++) { ctx.lineTo(-4 + i * 2, -9.5 - (i % 2) * 1.2); ctx.lineTo(-3 + i * 2, -5.4); }
        ctx.lineTo(4.4, -4.6);
        ctx.closePath();
      }, hair);
    }
    if (hs === 'cap') {
      hairShape(() => {
        ctx.beginPath();
        ctx.moveTo(-5.6, -0.6);
        ctx.quadraticCurveTo(-5.6, -7.6, 0.4, -7.4);
        ctx.quadraticCurveTo(5.8, -7, 5.6, -2);
        ctx.lineTo(10, -1.6);
        ctx.quadraticCurveTo(9.4, -0.4, 5.2, -0.6);
        ctx.closePath();
      }, pal.accent);
    }
    if (hs === 'helmet') {
      ball(ctx, -0.2, -1, 6.6, 6.2, pal.accent, false);
      ctx.fillStyle = '#16161c';
      ctx.beginPath(); ctx.ellipse(3.6, -0.6, 3.2, 2.2, 0.1, -1.4, 1.6); ctx.fill();
      ctx.strokeStyle = rgba(rig.rim, 0.8);
      ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.ellipse(3.6, -0.6, 2.5, 1.6, 0.1, -1.1, 0.2); ctx.stroke();
    }
    if (hs === 'bald') {
      ctx.fillStyle = rgba('#ffffff', 0.4);
      ctx.beginPath(); ctx.ellipse(LX > 0 ? 2 : -1.5, -4.2, 1.8, 1, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (hero) {
      // bílá čelenka s cípy
      limb(ctx, -5.4, -2.8, 5.4, -3.6, 1, 1, pal.accent);
      limb(ctx, -5.2, -2.6, -9, 0.6, 0.8, 0.5, pal.accent);
      limb(ctx, -5.2, -2.6, -8.4, 2.6, 0.7, 0.4, pal.accent);
    }
    if (pal.beard) {
      hairShape(() => {
        ctx.beginPath();
        ctx.moveTo(-1.4, 1);
        ctx.quadraticCurveTo(-0.6, 7.6, 4, 7.2);
        ctx.quadraticCurveTo(6.6, 6.4, 6.2, 2.6);
        ctx.quadraticCurveTo(4.4, 4, 3, 2.8);
        ctx.quadraticCurveTo(1, 2, -1.4, 1);
        ctx.closePath();
      }, hair);
    }
    if (pal.glasses) {
      ctx.fillStyle = '#121218';
      ctx.beginPath(); ctx.roundRect(1.6, -2.4, 5, 2.6, 0.9); ctx.fill();
      ctx.strokeStyle = rgba(rig.rim, 0.9);
      ctx.lineWidth = 0.5;
      ctx.beginPath(); ctx.moveTo(2.4, -1.9); ctx.lineTo(4.4, -1.9); ctx.stroke();
      ctx.strokeStyle = '#121218';
      ctx.beginPath(); ctx.moveTo(1.6, -1.6); ctx.lineTo(-1.2, -1); ctx.stroke();
    }
    ctx.restore();
  };

  // 1) společný obrys celé siluety, 2) barvy odzadu dopředu
  drawLeg(bl, true); drawArm(ba, true, false); drawTorso(true); drawLeg(fl, true); drawHead(true); drawArm(fa, true, true);
  farK = 0.32; drawLeg(bl, false); drawArm(ba, false, false); farK = 0;
  drawTorso(false); drawLeg(fl, false); drawHead(false); drawArm(fa, false, true);
  ctx.restore();
  flashK = 0;
  return { hip, sh, fHand: { x: fa.hx, y: fa.hy }, fFoot: { x: fl.tx, y: fl.ty }, head };
}

function drawScooter(ctx: Ctx, wheel: number) {
  const body = '#c9302c';
  // kola
  for (const wx of [-13, 13]) {
    ball(ctx, wx, -4.6, 5, 5, '#1c1c22', true);
    ball(ctx, wx, -4.6, 5, 5, '#26262e', false);
    ball(ctx, wx, -4.6, 2, 2, '#9aa4ad', false);
    ctx.strokeStyle = '#5a6068';
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(wx, -4.6); ctx.lineTo(wx + Math.cos(wheel) * 4, -4.6 + Math.sin(wheel) * 4); ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-17, -9); ctx.quadraticCurveTo(-16, -16, -6, -15); ctx.lineTo(6, -11); ctx.lineTo(12, -24); ctx.lineTo(16, -24);
  ctx.lineTo(13, -9); ctx.quadraticCurveTo(0, -5, -17, -9);
  ctx.closePath();
  ctx.fillStyle = OUT; ctx.lineWidth = 2.2; ctx.strokeStyle = OUT; ctx.stroke();
  const gr = ctx.createLinearGradient(0, -24, 0, -6);
  gr.addColorStop(0, mix(body, rig.key, 0.45)); gr.addColorStop(0.5, body); gr.addColorStop(1, mix(body, rig.shadow, 0.5));
  ctx.fillStyle = gr; ctx.fill();
  ctx.strokeStyle = rgba(rig.rim, 0.8); ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(-16, -11); ctx.quadraticCurveTo(-14, -15, -6, -14.4); ctx.stroke();
  // sedlo a světlo
  limb(ctx, -14, -16, -3, -15.4, 1.8, 1.6, '#1e1e24');
  limb(ctx, 14, -24, 18, -25, 1.2, 1.2, '#2a2a30');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const lg = ctx.createRadialGradient(17, -21, 0, 17, -21, 9);
  lg.addColorStop(0, 'rgba(255,240,180,0.9)'); lg.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = lg; ctx.fillRect(8, -30, 18, 18);
  ctx.restore();
}

// šmouha pohybu při úderu
function smear(ctx: Ctx, f: Fighter, j: Joints) {
  const a = f.atk;
  if (!a || f.at < a.start || f.at >= a.start + Math.min(a.active, 8)) return;
  const k = 1 - (f.at - a.start) / Math.min(a.active, 8);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  const col = (al: number) => `rgba(255,236,200,${al * k})`;
  const arc = (cx: number, cy: number, r: number, a0: number, a1: number, ccw: boolean) => {
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = col(0.32 - i * 0.09);
      ctx.lineWidth = 5 - i * 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, r - i * 1.5, a0, a1, ccw); ctx.stroke();
    }
  };
  switch (a.pose) {
    case 'kick': arc(j.hip.x, j.hip.y, THIGH + SHIN + 3, 1.3, 0.05, true); break;
    case 'jkick': arc(j.hip.x, j.hip.y, THIGH + SHIN + 3, 0.9, 0.1, true); break;
    case 'upper': arc(j.sh.x, j.sh.y, UA + FA, 1.2, -1.1, true); break;
    case 'swing': arc(j.sh.x, j.sh.y, UA + FA + 14, -1.5, 0.3, false); break;
    case 'punch':
    case 'punch2': {
      const g = ctx.createLinearGradient(j.sh.x, 0, j.fHand.x + 6, 0);
      g.addColorStop(0, col(0)); g.addColorStop(1, col(0.45));
      ctx.strokeStyle = g;
      for (const dy of [-1.8, 0, 1.8]) {
        ctx.lineWidth = dy ? 1 : 2.2;
        ctx.beginPath(); ctx.moveTo(j.sh.x - 4, j.sh.y + dy); ctx.lineTo(j.sh.x + UA + FA + 4, j.sh.y + dy); ctx.stroke();
      }
      break;
    }
  }
  ctx.restore();
}

export const FIG = 1.14; // zvětšení postav proti hernímu měřítku

function shadowBlob(ctx: Ctx, x: number, y: number, r: number, a: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.3);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, `rgba(0,0,0,${a})`);
  g.addColorStop(0.6, `rgba(0,0,0,${a * 0.6})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function fighterVisible(f: Fighter, frame: number) {
  if (f.state === 'dead' && f.t > 20 && Math.floor(f.t / 3) % 2 === 0) return false;
  if (f.inv > 0 && f.hero && f.state !== 'getup' && Math.floor(f.inv / 3) % 2 === 0) return false;
  void frame;
  return true;
}

export function drawFighter(ctx: Ctx, g: Game, f: Fighter, reflect = false) {
  const sx = f.x - g.camX;
  if (sx < -70 || sx > W + 70) return;
  const lying = f.state === 'down' || f.state === 'dead';
  const s = f.scale * FIG;
  if (!reflect) shadowBlob(ctx, sx, f.y, 15 * s * (lying ? 1.9 : 1) / (1 + f.z * 0.025), 0.55 / (1 + f.z * 0.03));
  if (!fighterVisible(f, g.frame)) return;
  ctx.save();
  if (reflect) {
    ctx.translate(sx, f.y + f.z);
    ctx.scale(f.face * s, -s * 0.85);
  } else {
    ctx.translate(sx, f.y - f.z);
    ctx.scale(f.face * s, s);
  }
  if (f.state === 'ride') drawScooter(ctx, f.walk);
  const flash = (f.state === 'hurt' && f.t < 4) || (f.state === 'grabbed' && f.t < 3);
  const j = drawFigure(ctx, f.pal, poseOf(f, g.frame), { weapon: f.hero && f.weapon > 0, flash, face: f.face });
  if (!reflect) smear(ctx, f, j);
  ctx.restore();
}

// ── předkreslené vrstvy kulis ─────────────────────────────────────
interface Layer { c: HTMLCanvasElement; par: number; y0: number; h: number }
const layers = new Map<string, Layer>();
let layerTheme = '';
const PAD = 40;

function layer(key: string, par: number, y0: number, h: number, len: number, draw: (c: Ctx, w: number) => void): Layer {
  const k = `${key}|${len}`;
  let L = layers.get(k);
  if (L) return L;
  const w = Math.ceil(len * par + W + PAD * 2);
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * RS);
  c.height = Math.ceil(h * RS);
  const cx = c.getContext('2d')!;
  cx.setTransform(RS, 0, 0, RS, PAD * RS, -y0 * RS);
  cx.lineCap = 'round';
  cx.lineJoin = 'round';
  draw(cx, w - PAD);
  L = { c, par, y0, h };
  layers.set(k, L);
  return L;
}

function blit(ctx: Ctx, L: Layer, camX: number) {
  const sx = (camX * L.par + PAD) * RS;
  ctx.drawImage(L.c, sx, 0, W * RS, L.h * RS, 0, L.y0, W, L.h);
}

function hash(n: number): number {
  let x = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

function vgrad(c: Ctx, y0: number, y1: number, stops: [number, string][]) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  for (const [o, col] of stops) g.addColorStop(o, col);
  return g;
}

function glow(c: Ctx, x: number, y: number, r: number, color: string, a: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, a));
  g.addColorStop(0.4, rgba(color, a * 0.35));
  g.addColorStop(1, rgba(color, 0));
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

interface CityOpts {
  base: number; minH: number; maxH: number; bw: [number, number];
  color: string; haze: string; hazeA: number; seed: number;
  win: string[]; winP: number; spires?: boolean; rimColor?: string; rimSide?: number; neon?: string[];
}

function city(c: Ctx, w: number, o: CityOpts) {
  let x = -PAD;
  let i = 0;
  while (x < w + PAD) {
    const r = hash(i * 7 + o.seed);
    const bw = o.bw[0] + hash(i * 3 + o.seed) * (o.bw[1] - o.bw[0]);
    const h = o.minH + r * (o.maxH - o.minH);
    const top = o.base - h;
    c.fillStyle = mix(o.color, o.haze, hash(i * 5 + o.seed) * 0.18);
    c.fillRect(x, top, bw - 1, h + 2);
    // střecha: věž, kopule, anténa nebo vodojem
    const roofKind = hash(i * 11 + o.seed);
    c.fillStyle = c.fillStyle as string;
    if (o.spires && roofKind > 0.74) {
      c.beginPath(); c.moveTo(x + bw / 2 - 7, top); c.lineTo(x + bw / 2, top - 30 - r * 16); c.lineTo(x + bw / 2 + 7, top); c.fill();
      c.fillRect(x + bw / 2 - 0.6, top - 38 - r * 16, 1.2, 9);
    } else if (o.spires && roofKind < 0.14) {
      c.beginPath(); c.arc(x + bw / 2, top, bw / 2 - 3, Math.PI, 0); c.fill();
      c.fillRect(x + bw / 2 - 0.7, top - bw / 2 - 6, 1.4, 6);
    } else if (roofKind < 0.3) {
      c.fillRect(x + bw * 0.6, top - 14, 1, 14);
      c.fillRect(x + bw * 0.6 - 3, top - 10, 7, 1);
    } else if (roofKind < 0.42) {
      c.fillRect(x + 4, top - 8, 10, 8);
      c.beginPath(); c.moveTo(x + 3, top - 8); c.lineTo(x + 9, top - 12); c.lineTo(x + 15, top - 8); c.fill();
    }
    // protisvětlo na hraně
    if (o.rimColor) {
      c.fillStyle = rgba(o.rimColor, 0.5);
      const ex = o.rimSide && o.rimSide > 0 ? x + bw - 2 : x;
      c.fillRect(ex, top, 1.2, h);
      c.fillRect(x, top, bw - 1, 0.8);
    }
    // okna
    if (o.win.length) {
      c.save();
      for (let wy = top + 5; wy < o.base - 5; wy += 7) {
        for (let wx = x + 3; wx < x + bw - 5; wx += 5) {
          const hv = hash(Math.floor(wx * 3.1) * 13 + Math.floor(wy) * 7 + o.seed);
          if (hv < o.winP) {
            const col = o.win[Math.floor(hv * 1000) % o.win.length];
            c.shadowColor = col;
            c.shadowBlur = 3;
            c.fillStyle = col;
            c.fillRect(wx, wy, 2.4, 3.4);
          }
        }
      }
      c.restore();
    }
    // neon
    if (o.neon && hash(i * 17 + o.seed) > 0.6 && h > 40) {
      const col = o.neon[i % o.neon.length];
      const words = ['HOTEL', 'BAR', 'NONSTOP', 'KINO', 'HERNA', 'PIVO'];
      const word = words[Math.floor(hash(i * 23) * words.length)];
      c.save();
      c.font = '800 7px system-ui, sans-serif';
      c.textAlign = 'center';
      c.shadowColor = col;
      c.shadowBlur = 8;
      c.fillStyle = mix(col, '#ffffff', 0.55);
      c.translate(x + bw / 2, top + 14);
      if (hash(i * 29) > 0.5) {
        c.rotate(Math.PI / 2);
        c.fillText(word, 0, 2);
      } else c.fillText(word, 0, 2);
      c.restore();
    }
    x += bw;
    i++;
  }
  // opar u země
  const g = c.createLinearGradient(0, o.base - (o.maxH * 0.7), 0, o.base);
  g.addColorStop(0, rgba(o.haze, 0));
  g.addColorStop(1, rgba(o.haze, o.hazeA));
  c.fillStyle = g;
  c.fillRect(-PAD, o.base - o.maxH, w + PAD * 2, o.maxH + 2);
}

// ── Nádraží (noc, déšť, mokré nástupiště) ─────────────────────────
function drawStation(ctx: Ctx, camX: number, fr: number, len: number) {
  ctx.fillStyle = vgrad(ctx, 0, 160, [[0, '#04061a'], [0.6, '#151d4a'], [1, '#33306a']]);
  ctx.fillRect(0, 0, W, 160);
  // hvězdy a měsíc
  for (let i = 0; i < 40; i++) {
    const x = ((hash(i) * 900 - camX * 0.02) % 520 + 520) % 520 - 20;
    ctx.fillStyle = `rgba(220,230,255,${0.3 + 0.4 * Math.abs(Math.sin(fr * 0.02 + i))})`;
    ctx.fillRect(x, hash(i + 99) * 70 + 26, 0.8, 0.8);
  }
  const mx = 390 - camX * 0.015;
  glow(ctx, mx, 46, 50, '#b8c8ff', 0.35);
  ctx.fillStyle = '#ecedf6';
  ctx.beginPath(); ctx.arc(mx, 46, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(160,170,200,0.35)';
  ctx.beginPath(); ctx.arc(mx - 3, 44, 2.5, 0, Math.PI * 2); ctx.arc(mx + 3, 49, 1.8, 0, Math.PI * 2); ctx.fill();

  blit(ctx, layer('st-far', 0.1, 30, 130, len, (c, w) => city(c, w, {
    base: 150, minH: 30, maxH: 90, bw: [16, 34], color: '#1a2252', haze: '#3a3a7a', hazeA: 0.9, seed: 3,
    win: ['#ffd98a', '#ffe9b8', '#9fd8ff'], winP: 0.22, spires: true,
  })), camX);
  blit(ctx, layer('st-mid', 0.28, 20, 140, len, (c, w) => city(c, w, {
    base: 152, minH: 50, maxH: 120, bw: [26, 46], color: '#0d1232', haze: '#2a2c66', hazeA: 0.7, seed: 7,
    win: ['#ffcf7a', '#ffe2a8'], winP: 0.16, neon: ['#ff4fa0', '#40e0ff', '#ffb040', '#9a6bff'], rimColor: '#5fc4ff', rimSide: 1,
  })), camX);
  // mlha nad kolejištěm
  ctx.fillStyle = vgrad(ctx, 100, 160, [[0, 'rgba(70,80,150,0)'], [1, 'rgba(90,100,170,0.45)']]);
  ctx.fillRect(0, 100, W, 60);

  blit(ctx, layer('st-train', 0.68, 92, 70, len, (c, w) => {
    for (let x = -PAD; x < w; x += 158) {
      const y = 100;
      // vagón
      c.fillStyle = vgrad(c, y, y + 44, [[0, '#a9bcc4'], [0.15, '#7f939c'], [0.8, '#56676f'], [1, '#2f3a40']]);
      c.beginPath(); c.roundRect(x, y, 152, 46, 5); c.fill();
      // okna se světlem uvnitř
      c.fillStyle = '#20262c';
      c.fillRect(x + 4, y + 9, 144, 17);
      for (let k = 0; k < 6; k++) {
        const wx = x + 8 + k * 24;
        c.fillStyle = vgrad(c, y + 10, y + 25, [[0, '#ffeec0'], [1, '#e0a860']]);
        c.fillRect(wx, y + 10, 18, 15);
        if (hash(x * 3 + k) > 0.55) {
          // silueta cestujícího
          c.fillStyle = 'rgba(40,30,30,0.7)';
          c.beginPath(); c.arc(wx + 9, y + 17, 2.6, 0, Math.PI * 2); c.fill();
          c.fillRect(wx + 5.5, y + 19.5, 7, 6);
        }
        c.fillStyle = 'rgba(255,255,255,0.25)';
        c.beginPath(); c.moveTo(wx + 2, y + 10); c.lineTo(wx + 8, y + 10); c.lineTo(wx + 2, y + 18); c.fill();
      }
      c.fillStyle = '#b8282b';
      c.fillRect(x, y + 30, 152, 4);
      c.fillStyle = '#e8e4da';
      c.fillRect(x, y + 34, 152, 1);
      // dveře
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(x + 72, y + 6, 1, 38); c.fillRect(x + 80, y + 6, 1, 38);
      // podvozek
      c.fillStyle = '#14181c';
      c.fillRect(x + 6, y + 46, 140, 6);
      for (const bx of [x + 22, x + 122]) { c.beginPath(); c.arc(bx - 8, y + 52, 4.5, 0, Math.PI * 2); c.arc(bx + 8, y + 52, 4.5, 0, Math.PI * 2); c.fill(); }
      // odlesk na střeše
      c.fillStyle = 'rgba(200,220,255,0.35)';
      c.fillRect(x + 3, y + 1, 146, 1.2);
    }
  }), camX);

  // déšť za nástupištěm
  ctx.strokeStyle = 'rgba(170,190,255,0.28)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (let i = 0; i < 110; i++) {
    const x = (hash(i) * 520 + fr * 1.2 - camX * 0.6) % 520;
    const y = (hash(i + 500) * 160 + fr * 7.5) % 150 + 22;
    const xx = ((x % 520) + 520) % 520 - 20;
    ctx.moveTo(xx, y); ctx.lineTo(xx - 1.6, y + 7);
  }
  ctx.stroke();

  // konstrukce nástupiště: střecha, sloupy, lampy, cedule
  blit(ctx, layer('st-struct', 1, 0, FLOOR_TOP, len, (c, w) => {
    c.fillStyle = vgrad(c, 0, 26, [[0, '#0c0e14'], [1, '#232834']]);
    c.fillRect(-PAD, 0, w + PAD * 2, 26);
    c.fillStyle = '#353c4a';
    c.fillRect(-PAD, 26, w + PAD * 2, 3);
    c.strokeStyle = '#2a303c';
    c.lineWidth = 1.4;
    c.beginPath();
    for (let x = -PAD; x < w + PAD; x += 20) { c.moveTo(x, 26); c.lineTo(x + 10, 8); c.lineTo(x + 20, 26); }
    c.moveTo(-PAD, 8); c.lineTo(w + PAD, 8);
    c.stroke();
    for (let x = 0; x < w; x += 160) {
      // válcový sloup
      const g = c.createLinearGradient(x, 0, x + 11, 0);
      g.addColorStop(0, '#59c0ff'); g.addColorStop(0.12, '#1a1e28'); g.addColorStop(0.5, '#3a4252'); g.addColorStop(0.8, '#5a6272'); g.addColorStop(1, '#2a303c');
      c.fillStyle = g;
      c.fillRect(x, 29, 11, FLOOR_TOP - 37);
      c.fillStyle = '#20242e';
      c.fillRect(x - 3, FLOOR_TOP - 12, 17, 5);
      c.fillRect(x - 2, 29, 15, 4);
      // lampa
      c.fillStyle = '#1a1d24';
      c.fillRect(x + 54, 29, 1.2, 13);
      c.fillStyle = vgrad(c, 41, 46, [[0, '#2a2e38'], [1, '#0e1016']]);
      c.beginPath(); c.moveTo(x + 46, 46); c.lineTo(x + 49, 41); c.lineTo(x + 60, 41); c.lineTo(x + 63, 46); c.fill();
      c.fillStyle = '#fff4cc';
      c.fillRect(x + 48, 45.5, 13, 1.5);
      const n = Math.round(x / 160);
      if (n % 3 === 0) {
        c.fillStyle = '#0f3d7a';
        c.beginPath(); c.roundRect(x + 86, 48, 54, 15, 2); c.fill();
        c.strokeStyle = '#e8eef8'; c.lineWidth = 0.8; c.stroke();
        c.fillStyle = '#ffffff';
        c.font = '700 7.5px system-ui, sans-serif';
        c.fillText(`Nástupiště ${(n % 5 + 5) % 5 + 1}`, x + 91, 58.5);
      } else if (n % 3 === 1) {
        // hodiny
        c.fillStyle = '#0c0e14';
        c.fillRect(x + 4.6, 48, 1.6, 8);
        c.beginPath(); c.arc(x + 5.5, 62, 7.5, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#f4f2ea';
        c.beginPath(); c.arc(x + 5.5, 62, 6.2, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#111'; c.lineWidth = 0.9;
        c.beginPath(); c.moveTo(x + 5.5, 62); c.lineTo(x + 5.5, 57.5); c.moveTo(x + 5.5, 62); c.lineTo(x + 8.6, 63); c.stroke();
      }
    }
  }), camX);

  // světelné kužely lamp
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const first = Math.floor((camX - 80) / 160);
  for (let i = first; i < first + 5; i++) {
    const lx = i * 160 + 54.5 - camX;
    const flick = i % 4 === 1 && fr % 70 < 3 ? 0.2 : 1;
    const g = ctx.createLinearGradient(0, 46, 0, FLOOR_TOP + 50);
    g.addColorStop(0, `rgba(255,226,160,${0.2 * flick})`);
    g.addColorStop(1, 'rgba(255,226,160,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(lx - 7, 46); ctx.lineTo(lx - 46, FLOOR_TOP + 50); ctx.lineTo(lx + 46, FLOOR_TOP + 50); ctx.lineTo(lx + 7, 46); ctx.fill();
    glow(ctx, lx, 46, 22, '#ffe2a0', 0.7 * flick);
  }
  ctx.restore();

  blit(ctx, layer('st-floor', 1, FLOOR_TOP - 12, H - FLOOR_TOP + 12, len, (c, w) => {
    c.fillStyle = vgrad(c, FLOOR_TOP - 12, H, [[0, '#4a4e5a'], [0.15, '#3a3e4a'], [1, '#22252e']]);
    c.fillRect(-PAD, FLOOR_TOP - 12, w + PAD * 2, H);
    // hrana nástupiště s varovným pruhem
    c.fillStyle = '#6a6e78';
    c.fillRect(-PAD, FLOOR_TOP - 12, w + PAD * 2, 2);
    c.fillStyle = '#e0b82a';
    c.fillRect(-PAD, FLOOR_TOP - 8, w + PAD * 2, 4);
    c.fillStyle = 'rgba(0,0,0,0.25)';
    for (let x = -PAD; x < w + PAD; x += 3) c.fillRect(x, FLOOR_TOP - 7, 1.2, 1.2);
    // dlaždice
    for (let row = 0; row < 7; row++) {
      const y = FLOOR_TOP - 2 + row * 12;
      for (let x = -PAD + (row % 2) * 16; x < w + PAD; x += 32) {
        const v = hash(Math.floor(x) * 7 + row * 131);
        c.fillStyle = `rgba(255,255,255,${0.02 + v * 0.04})`;
        c.fillRect(x + 0.6, y + 0.6, 31, 11);
      }
      c.fillStyle = 'rgba(0,0,0,0.3)';
      c.fillRect(-PAD, y, w + PAD * 2, 0.7);
    }
    // louže
    for (let i = 0; i < w / 90; i++) {
      const x = hash(i * 41) * w, y = FLOOR_TOP + 10 + hash(i * 43) * 60;
      c.fillStyle = 'rgba(30,40,90,0.35)';
      c.beginPath(); c.ellipse(x, y, 14 + hash(i) * 20, 3 + hash(i + 1) * 3, 0, 0, Math.PI * 2); c.fill();
    }
  }), camX);

  // odrazy lamp a neonů na mokré podlaze
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = first; i < first + 5; i++) {
    const lx = i * 160 + 54.5 - camX;
    const g = ctx.createLinearGradient(0, FLOOR_TOP, 0, H);
    g.addColorStop(0, 'rgba(255,220,150,0.22)');
    g.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = g;
    ctx.fillRect(lx - 4 + Math.sin(fr * 0.05 + i) * 0.6, FLOOR_TOP, 8, H - FLOOR_TOP);
    ctx.fillStyle = 'rgba(255,220,150,0.08)';
    ctx.beginPath(); ctx.ellipse(lx, FLOOR_TOP + 40, 40, 9, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ── Přístav (západ slunce nad řekou) ───────────────────────────────
function drawDocks(ctx: Ctx, camX: number, fr: number, len: number) {
  ctx.fillStyle = vgrad(ctx, 0, 122, [[0, '#1c1034'], [0.35, '#5a2660'], [0.65, '#c8484c'], [0.88, '#f59048'], [1, '#ffd07a']]);
  ctx.fillRect(0, 0, W, 122);
  const sunX = 130 - camX * 0.025;
  glow(ctx, sunX, 104, 120, '#ffb060', 0.55);
  glow(ctx, sunX, 104, 40, '#fff0c0', 0.9);
  ctx.fillStyle = '#fff2c8';
  ctx.beginPath(); ctx.arc(sunX, 104, 17, 0, Math.PI * 2); ctx.fill();
  blit(ctx, layer('dk-clouds', 0.04, 0, 100, len, (c, w) => {
    for (let i = 0; i < w / 60; i++) {
      const x = hash(i * 3) * w, y = 18 + hash(i * 5) * 60, cw = 40 + hash(i * 7) * 80;
      c.fillStyle = vgrad(c, y - 4, y + 4, [[0, 'rgba(120,50,110,0.65)'], [1, 'rgba(255,150,100,0.7)']]);
      c.beginPath(); c.ellipse(x, y, cw, 3 + hash(i) * 3, 0, 0, Math.PI * 2); c.fill();
    }
  }), camX);
  blit(ctx, layer('dk-shore', 0.1, 40, 82, len, (c, w) => city(c, w, {
    base: 120, minH: 12, maxH: 46, bw: [14, 30], color: '#7a3a66', haze: '#e07a64', hazeA: 0.85, seed: 9,
    win: ['#ffd080'], winP: 0.05, spires: true,
  })), camX);
  // řeka
  ctx.fillStyle = vgrad(ctx, 119, 152, [[0, '#d86a56'], [0.3, '#8a3e5a'], [1, '#2a1c3c']]);
  ctx.fillRect(0, 119, W, 34);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const y = 121 + i * 1.2;
    const wv = 28 - i * 0.8;
    const ox = Math.sin(fr * 0.05 + i * 1.7) * (2 + i * 0.3);
    ctx.fillStyle = `rgba(255,210,140,${0.5 - i * 0.017})`;
    ctx.fillRect(sunX - wv / 2 + ox, y, wv * (0.4 + hash(i) * 0.6), 0.7);
  }
  ctx.fillStyle = 'rgba(255,190,150,0.18)';
  for (let i = 0; i < 30; i++) {
    const x = ((hash(i) * 600 + fr * 0.3 * (1 + hash(i + 3)) - camX * 0.3) % 520 + 520) % 520 - 20;
    ctx.fillRect(x, 125 + hash(i + 9) * 26, 8 + hash(i) * 10, 0.6);
  }
  ctx.restore();

  blit(ctx, layer('dk-cranes', 0.32, 0, 152, len, (c, w) => {
    for (let x = 30; x < w; x += 250) {
      const col = '#2e1a2e';
      c.fillStyle = col;
      c.strokeStyle = col;
      // nohy portálu
      c.fillRect(x, 70, 5, 82); c.fillRect(x + 38, 70, 5, 82);
      c.lineWidth = 1.2;
      c.beginPath();
      for (let y = 76; y < 150; y += 14) { c.moveTo(x + 5, y); c.lineTo(x + 38, y + 12); c.moveTo(x + 38, y); c.lineTo(x + 5, y + 12); }
      c.stroke();
      // výložník
      c.fillRect(x - 40, 60, 150, 6);
      c.lineWidth = 0.8;
      c.beginPath();
      for (let k = -40; k < 110; k += 8) { c.moveTo(x + k, 60); c.lineTo(x + k + 4, 54); c.lineTo(x + k + 8, 60); }
      c.moveTo(x + 20, 30); c.lineTo(x - 40, 54); c.moveTo(x + 20, 30); c.lineTo(x + 108, 54);
      c.stroke();
      c.fillRect(x + 17, 28, 6, 32);
      // kabina se světlem
      c.fillRect(x + 8, 66, 22, 12);
      c.fillStyle = '#ffcf7a';
      c.fillRect(x + 11, 68, 7, 5);
      // lano s hákem
      c.strokeStyle = col;
      c.beginPath(); c.moveTo(x + 88, 66); c.lineTo(x + 88, 104); c.stroke();
      c.fillStyle = col;
      c.fillRect(x + 82, 104, 12, 6);
      // protisvětlo od slunce
      c.fillStyle = 'rgba(255,130,80,0.55)';
      c.fillRect(x, 70, 1, 82); c.fillRect(x - 40, 60, 150, 0.8);
      c.save(); c.shadowColor = '#ff3030'; c.shadowBlur = 5; c.fillStyle = '#ff4a3a';
      c.beginPath(); c.arc(x + 20, 27, 1.4, 0, Math.PI * 2); c.fill(); c.restore();
    }
  }), camX);

  blit(ctx, layer('dk-boxes', 0.82, 50, FLOOR_TOP - 50, len, (c, w) => {
    const cols = ['#2f6b8a', '#a8432f', '#3f7a3b', '#c48a2c', '#6a3f7a', '#2a4a7a'];
    const names = ['KOTVA', 'VLTAVA', 'LABE·LINE', 'MORAVA', 'ODRA'];
    for (let x = -PAD, i = 0; x < w + PAD; x += 74, i++) {
      const stack = 1 + Math.floor(hash(i * 11) * 3);
      for (let s = 0; s < stack; s++) {
        const base = cols[Math.floor(hash(i * 5 + s) * cols.length)];
        const y = FLOOR_TOP - 14 - (s + 1) * 27;
        c.fillStyle = vgrad(c, y, y + 26, [[0, mix(base, '#ffb070', 0.35)], [0.25, base], [1, mix(base, '#1a0c20', 0.45)]]);
        c.fillRect(x, y, 71, 26);
        // vlnitý plech
        for (let k = 3; k < 69; k += 4) {
          c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(x + k, y + 2, 1.2, 22);
          c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(x + k + 1.6, y + 2, 1.2, 22);
        }
        c.strokeStyle = mix(base, '#000000', 0.5);
        c.lineWidth = 1.2;
        c.strokeRect(x + 0.6, y + 0.6, 69.8, 24.8);
        // rez
        for (let k = 0; k < 3; k++) {
          c.fillStyle = 'rgba(120,50,20,0.35)';
          c.fillRect(x + hash(i * 9 + s * 3 + k) * 66, y + 3, 1.5, 6 + hash(i + k) * 14);
        }
        if (hash(i * 13 + s) > 0.5) {
          c.fillStyle = 'rgba(255,255,255,0.55)';
          c.font = '800 6px system-ui, sans-serif';
          c.fillText(names[(i + s) % names.length], x + 8, y + 15);
        }
        // hrana nasvícená zapadajícím sluncem
        c.fillStyle = 'rgba(255,160,90,0.6)';
        c.fillRect(x, y, 71, 0.9);
      }
    }
  }), camX);

  blit(ctx, layer('dk-floor', 1, FLOOR_TOP - 16, H - FLOOR_TOP + 16, len, (c, w) => {
    c.fillStyle = vgrad(c, FLOOR_TOP - 16, H, [[0, '#8a7a76'], [0.2, '#6a605e'], [1, '#3a3438']]);
    c.fillRect(-PAD, FLOOR_TOP - 16, w + PAD * 2, H);
    c.fillStyle = '#4a4040';
    c.fillRect(-PAD, FLOOR_TOP - 16, w + PAD * 2, 3);
    // spáry a skvrny od oleje
    c.fillStyle = 'rgba(0,0,0,0.25)';
    for (let x = -PAD; x < w + PAD; x += 64) { c.beginPath(); c.moveTo(x, FLOOR_TOP - 13); c.lineTo(x - 18, H); c.lineTo(x - 17, H); c.lineTo(x + 1, FLOOR_TOP - 13); c.fill(); }
    for (let i = 0; i < w / 50; i++) {
      c.fillStyle = `rgba(20,10,20,${0.15 + hash(i) * 0.15})`;
      c.beginPath(); c.ellipse(hash(i * 3) * w, FLOOR_TOP + hash(i * 5) * 70, 6 + hash(i * 7) * 12, 2 + hash(i) * 2, 0, 0, Math.PI * 2); c.fill();
    }
    // žluté čáry
    c.fillStyle = 'rgba(230,190,50,0.75)';
    c.fillRect(-PAD, FLOOR_TOP + 2, w + PAD * 2, 1.5);
    // louže odrážející nebe
    for (let i = 0; i < w / 120; i++) {
      const x = hash(i * 17) * w, y = FLOOR_TOP + 16 + hash(i * 19) * 56;
      c.fillStyle = vgrad(c, y - 4, y + 4, [[0, 'rgba(255,150,100,0.45)'], [1, 'rgba(120,50,110,0.4)']]);
      c.beginPath(); c.ellipse(x, y, 16 + hash(i) * 18, 3.5, 0, 0, Math.PI * 2); c.fill();
    }
    // úvazové sloupky s lanem
    for (let x = 40; x < w; x += 140) {
      c.fillStyle = vgrad(c, FLOOR_TOP - 24, FLOOR_TOP - 12, [[0, '#4a4248'], [1, '#1e1a1e']]);
      c.beginPath(); c.roundRect(x, FLOOR_TOP - 24, 9, 12, 2); c.fill();
      c.fillRect(x - 2, FLOOR_TOP - 25, 13, 3);
      c.fillStyle = 'rgba(255,150,90,0.6)';
      c.fillRect(x, FLOOR_TOP - 24, 1, 11);
      c.strokeStyle = '#8a6a4a'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(x + 4.5, FLOOR_TOP - 20); c.quadraticCurveTo(x + 40, FLOOR_TOP - 8, x + 70, FLOOR_TOP - 17); c.stroke();
    }
  }), camX);

  // racci
  ctx.strokeStyle = '#2a1a2a';
  ctx.lineWidth = 0.9;
  for (let i = 0; i < 4; i++) {
    const x = ((i * 140 + fr * (0.4 + i * 0.1) - camX * 0.2) % 560 + 560) % 560 - 40;
    const y = 40 + i * 13 + Math.sin(fr * 0.03 + i) * 4;
    const fl = Math.sin(fr * 0.25 + i) * 2.4;
    ctx.beginPath(); ctx.moveTo(x - 5, y - fl); ctx.quadraticCurveTo(x - 2, y - 2, x, y); ctx.quadraticCurveTo(x + 2, y - 2, x + 5, y - fl); ctx.stroke();
  }
  // sluneční paprsky (jen nad hladinou)
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, W, 119); ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const a = -0.1 + i * 0.12 + Math.sin(fr * 0.004 + i) * 0.03;
    const g = ctx.createLinearGradient(sunX, 104, sunX + 400, 104 + 400 * Math.sin(a));
    g.addColorStop(0, 'rgba(255,190,120,0.12)');
    g.addColorStop(1, 'rgba(255,190,120,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(sunX, 104); ctx.lineTo(sunX + 500, 104 + 500 * Math.tan(a - 0.03)); ctx.lineTo(sunX + 500, 104 + 500 * Math.tan(a + 0.03)); ctx.fill();
  }
  ctx.restore();
}

// ── Tržnice (večer, řetězy žárovek) ─────────────────────────────────
function drawMarket(ctx: Ctx, camX: number, fr: number, len: number) {
  ctx.fillStyle = vgrad(ctx, 0, 40, [[0, '#141634'], [1, '#4a2e58']]);
  ctx.fillRect(0, 0, W, 40);
  blit(ctx, layer('mk-houses', 0.94, 0, FLOOR_TOP, len, (c, w) => {
    const signs = ['ZELENINA', 'MASO', 'PEČIVO', 'TABÁK', 'KVĚTINY', 'RYBY', 'SÝRY', 'OVOCE', 'KÁVA'];
    const bricks = ['#7a3d2e', '#8a5a3a', '#6d4c5a', '#5d6a4a', '#7a5a6a'];
    for (let x = -PAD, i = 0; x < w + PAD; x += 132, i++) {
      const bc = bricks[i % bricks.length];
      c.fillStyle = vgrad(c, 8, FLOOR_TOP, [[0, mix(bc, '#1a1430', 0.3)], [1, mix(bc, '#1a1020', 0.15)]]);
      c.fillRect(x, 8 + (i % 2) * 6, 132, FLOOR_TOP);
      // cihly
      for (let y = 12 + (i % 2) * 6; y < 92; y += 4) {
        for (let bx = x + ((y / 4) % 2) * 5; bx < x + 130; bx += 10) {
          const v = hash(Math.floor(bx) * 3 + y * 7);
          c.fillStyle = v > 0.5 ? 'rgba(255,200,160,0.07)' : 'rgba(0,0,0,0.12)';
          c.fillRect(bx, y, 9, 3.2);
        }
      }
      // římsa
      c.fillStyle = mix(bc, '#e8d8c8', 0.45);
      c.fillRect(x, 8 + (i % 2) * 6, 132, 3);
      c.fillRect(x, 62, 132, 2.5);
      // okna s teplým světlem
      for (let k = 0; k < 3; k++) {
        const wx = x + 14 + k * 38, wy = 24;
        const lit = hash(i * 9 + k) > 0.35;
        c.fillStyle = '#2a1e1c';
        c.fillRect(wx - 2, wy - 2, 24, 31);
        c.save();
        if (lit) { c.shadowColor = '#ffb060'; c.shadowBlur = 10; }
        c.fillStyle = lit ? vgrad(c, wy, wy + 27, [[0, '#ffe0a0'], [1, '#e8904a']]) : vgrad(c, wy, wy + 27, [[0, '#3a3a5a'], [1, '#1a1a2a']]);
        c.fillRect(wx, wy, 20, 27);
        c.restore();
        c.fillStyle = '#2a1e1c';
        c.fillRect(wx + 9.3, wy, 1.4, 27); c.fillRect(wx, wy + 12, 20, 1.4);
        if (lit) { c.fillStyle = 'rgba(170,40,50,0.55)'; c.fillRect(wx, wy, 5, 27); c.fillRect(wx + 15, wy, 5, 27); }
        // truhlík s květinami
        c.fillStyle = '#4a2a1a';
        c.fillRect(wx - 2, wy + 29, 24, 3);
        for (let f = 0; f < 6; f++) { c.fillStyle = ['#e84a6a', '#f2d24a', '#e86a2a'][f % 3]; c.beginPath(); c.arc(wx + f * 4, wy + 28, 1.6, 0, Math.PI * 2); c.fill(); }
      }
      // cedule obchodu se září
      const s = signs[((i % signs.length) + signs.length) % signs.length];
      c.fillStyle = '#18120f';
      c.beginPath(); c.roundRect(x + 12, 68, 108, 16, 2); c.fill();
      c.save();
      c.font = '900 10px system-ui, sans-serif';
      c.textAlign = 'center';
      c.shadowColor = '#ffc860';
      c.shadowBlur = 6;
      c.fillStyle = '#fff2d0';
      c.fillText(s, x + 66, 80);
      c.restore();
      // markýza se zvlněným okrajem
      const aw = ['#b8282b', '#2b6bb8', '#2b8a4a', '#d89a2a', '#8a2b8a'][i % 5];
      for (let k = 0; k < 12; k++) {
        const ax = x + 2 + k * 10.7;
        c.fillStyle = vgrad(c, 88, 108, [[0, k % 2 ? '#f6f0e4' : aw], [1, k % 2 ? '#b8b0a4' : mix(aw, '#100810', 0.4)]]);
        c.beginPath(); c.moveTo(ax + 1, 88); c.lineTo(ax + 10.7, 88); c.lineTo(ax + 12, 106); c.lineTo(ax, 106); c.fill();
        c.beginPath(); c.arc(ax + 6, 106, 6, 0, Math.PI); c.fill();
      }
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.fillRect(x, 112, 132, 4);
      // vnitřek krámku
      c.fillStyle = vgrad(c, 112, FLOOR_TOP, [[0, '#4a2a1a'], [1, '#1a0e0a']]);
      c.fillRect(x + 4, 112, 124, FLOOR_TOP - 116);
      c.save(); c.globalCompositeOperation = 'lighter'; glow(c, x + 66, 118, 60, '#ffa040', 0.35); c.restore();
      // pult se zbožím
      c.fillStyle = vgrad(c, 140, FLOOR_TOP - 8, [[0, '#8a5a32'], [1, '#3a200e']]);
      c.fillRect(x + 8, 140, 116, FLOOR_TOP - 148);
      c.fillStyle = '#b07a44';
      c.fillRect(x + 6, 138, 120, 3);
      for (let k = 0; k < 18; k++) {
        const fx = x + 12 + (k % 9) * 12.5 + (k > 8 ? 6 : 0), fy = k > 8 ? 130 : 135;
        const fc = ['#d8302a', '#e8822a', '#7ab83a', '#e8d43a', '#a04ac8', '#f2a0a0'][(k * 7 + i * 3) % 6];
        const gr = c.createRadialGradient(fx - 1.5, fy - 1.5, 0.4, fx, fy, 4.6);
        gr.addColorStop(0, mix(fc, '#ffffff', 0.5)); gr.addColorStop(0.6, fc); gr.addColorStop(1, mix(fc, '#100810', 0.55));
        c.fillStyle = gr;
        c.beginPath(); c.arc(fx, fy, 4.6, 0, Math.PI * 2); c.fill();
      }
      // cenovka
      c.fillStyle = '#f2eadc';
      c.fillRect(x + 50, 143, 14, 8);
      c.fillStyle = '#222';
      c.font = '700 5px system-ui, sans-serif';
      c.fillText(`${(i % 7) * 5 + 19} Kč`, x + 51, 149);
    }
  }), camX);

  blit(ctx, layer('mk-floor', 1, FLOOR_TOP - 8, H - FLOOR_TOP + 8, len, (c, w) => {
    c.fillStyle = '#1c1a22';
    c.fillRect(-PAD, FLOOR_TOP - 8, w + PAD * 2, H);
    c.fillStyle = '#5a5058';
    c.fillRect(-PAD, FLOOR_TOP - 8, w + PAD * 2, 3);
    for (let row = 0; row < 14; row++) {
      const y = FLOOR_TOP - 3 + row * 6;
      for (let x = -PAD + (row % 2) * 5; x < w + PAD; x += 10) {
        const v = hash(Math.floor(x) * 31 + row * 17);
        const base = v > 0.66 ? '#6a6070' : v > 0.33 ? '#5a5462' : '#4e4a58';
        const gr = c.createRadialGradient(x + 3, y + 1.4, 0.3, x + 4.5, y + 2.5, 6);
        gr.addColorStop(0, mix(base, '#ffd8a0', 0.3)); gr.addColorStop(0.6, base); gr.addColorStop(1, mix(base, '#000000', 0.4));
        c.fillStyle = gr;
        c.beginPath(); c.roundRect(x + 0.5, y + 0.4, 9, 5.2, 2); c.fill();
      }
    }
  }), camX);

  // lucerny a řetězy žárovek
  ctx.save();
  const first = Math.floor((camX - 60) / 200);
  for (let i = first; i < first + 4; i++) {
    const px = i * 200 + 100 - camX;
    ctx.fillStyle = vgrad(ctx, 50, FLOOR_TOP, [[0, '#2a2632'], [1, '#121016']]);
    ctx.fillRect(px - 1.5, 54, 3, FLOOR_TOP - 54);
    ctx.fillRect(px - 4, FLOOR_TOP - 8, 8, 6);
    ctx.fillStyle = '#121016';
    ctx.beginPath(); ctx.moveTo(px - 6, 46); ctx.lineTo(px + 6, 46); ctx.lineTo(px + 4, 56); ctx.lineTo(px - 4, 56); ctx.fill();
    ctx.fillStyle = '#ffe8b0';
    ctx.fillRect(px - 3.6, 47.5, 7.2, 7);
    // řetěz do další lucerny
    ctx.strokeStyle = '#18141c';
    ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(px, 46); ctx.quadraticCurveTo(px + 100, 74, px + 200, 46); ctx.stroke();
  }
  ctx.globalCompositeOperation = 'lighter';
  for (let i = first; i < first + 4; i++) {
    const px = i * 200 + 100 - camX;
    glow(ctx, px, 51, 30, '#ffd080', 0.75);
    const g = ctx.createRadialGradient(px, FLOOR_TOP + 30, 0, px, FLOOR_TOP + 30, 70);
    g.addColorStop(0, 'rgba(255,190,110,0.16)'); g.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - 70, FLOOR_TOP - 20, 140, 100);
    for (let k = 1; k < 20; k++) {
      const t = k / 20;
      const bx = px + t * 200;
      const by = (1 - t) * (1 - t) * 46 + 2 * (1 - t) * t * 74 + t * t * 46 + 2;
      const tw = 0.6 + 0.4 * Math.sin(fr * 0.08 + k * 1.3 + i);
      const col = ['#ffd27a', '#ff9a6a', '#ffe8b0', '#9ae0ff'][k % 4];
      glow(ctx, bx, by, 6, col, 0.6 * tw);
      ctx.fillStyle = rgba(mix(col, '#ffffff', 0.6), 0.9);
      ctx.beginPath(); ctx.arc(bx, by, 1, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

// ── Střechy (svítání nad městem) ───────────────────────────────────
function drawRoof(ctx: Ctx, camX: number, fr: number, len: number) {
  ctx.fillStyle = vgrad(ctx, 0, 160, [[0, '#262862'], [0.4, '#6e4c8c'], [0.72, '#e2809a'], [1, '#ffc89a']]);
  ctx.fillRect(0, 0, W, 160);
  const sunX = 360 - camX * 0.02;
  glow(ctx, sunX, 140, 150, '#ffb890', 0.5);
  glow(ctx, sunX, 140, 34, '#fff4dc', 0.95);
  blit(ctx, layer('rf-clouds', 0.04, 0, 120, len, (c, w) => {
    for (let i = 0; i < w / 45; i++) {
      const x = hash(i * 3 + 1) * w, y = 16 + hash(i * 5 + 1) * 80;
      for (let k = 0; k < 4; k++) {
        const cx = x + k * 9 - 14, cy = y - (k % 2) * 4, r = 7 + hash(i + k) * 8;
        const g = c.createRadialGradient(cx, cy - r * 0.4, 1, cx, cy, r);
        g.addColorStop(0, 'rgba(255,220,220,0.55)'); g.addColorStop(0.7, 'rgba(230,150,180,0.35)'); g.addColorStop(1, 'rgba(160,110,170,0)');
        c.fillStyle = g;
        c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
      }
    }
  }), camX);
  blit(ctx, layer('rf-far', 0.08, 60, 92, len, (c, w) => city(c, w, {
    base: 150, minH: 18, maxH: 56, bw: [14, 28], color: '#b882a8', haze: '#f2a8a8', hazeA: 0.8, seed: 21, win: [], winP: 0, spires: true,
  })), camX);
  blit(ctx, layer('rf-mid', 0.2, 50, 108, len, (c, w) => city(c, w, {
    base: 156, minH: 20, maxH: 70, bw: [18, 34], color: '#86588a', haze: '#d88aa0', hazeA: 0.6, seed: 33,
    win: ['#ffe2a8'], winP: 0.05, spires: true, rimColor: '#ffd0b0', rimSide: 1,
  })), camX);
  blit(ctx, layer('rf-near', 0.45, 40, 124, len, (c, w) => city(c, w, {
    base: 162, minH: 24, maxH: 86, bw: [24, 44], color: '#4e3462', haze: '#a8608a', hazeA: 0.5, seed: 45,
    win: ['#ffd08a', '#ffe8c0'], winP: 0.12, spires: true, rimColor: '#ffb0a0', rimSide: 1,
  })), camX);
  // ptáci
  ctx.strokeStyle = '#3a2848';
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 6; i++) {
    const x = ((i * 90 - fr * (0.5 + i * 0.05) - camX * 0.1) % 560 + 560) % 560 - 40;
    const y = 50 + (i % 3) * 12 + Math.sin(fr * 0.02 + i) * 6;
    const fl = Math.sin(fr * 0.3 + i * 2) * 2;
    ctx.beginPath(); ctx.moveTo(x - 4, y - fl); ctx.lineTo(x, y); ctx.lineTo(x + 4, y - fl); ctx.stroke();
  }
  blit(ctx, layer('rf-props', 0.9, 40, FLOOR_TOP - 40, len, (c, w) => {
    for (let x = -PAD, i = 0; x < w + PAD; x += 116, i++) {
      // komín
      const ch = 34 + hash(i) * 20;
      c.fillStyle = vgrad(c, FLOOR_TOP - ch, FLOOR_TOP, [[0, '#8a4a3a'], [1, '#4a2420']]);
      c.fillRect(x, FLOOR_TOP - 10 - ch, 18, ch);
      for (let y = FLOOR_TOP - 10 - ch; y < FLOOR_TOP - 10; y += 4) {
        c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(x, y, 18, 0.7);
      }
      c.fillStyle = 'rgba(255,190,160,0.55)';
      c.fillRect(x + 16.8, FLOOR_TOP - 10 - ch, 1.2, ch);
      c.fillStyle = '#3a1e1a';
      c.fillRect(x - 2, FLOOR_TOP - 13 - ch, 22, 4);
      // anténa nebo vodojem nebo klimatizace
      const k = hash(i * 7);
      if (k > 0.66) {
        c.strokeStyle = '#2a2034'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(x + 64, FLOOR_TOP - 10); c.lineTo(x + 64, FLOOR_TOP - 84);
        for (let j = 0; j < 5; j++) { c.moveTo(x + 55 + j, FLOOR_TOP - 78 + j * 6); c.lineTo(x + 73 - j, FLOOR_TOP - 78 + j * 6); }
        c.stroke();
        c.save(); c.shadowColor = '#ff3030'; c.shadowBlur = 5; c.fillStyle = '#ff5040';
        c.beginPath(); c.arc(x + 64, FLOOR_TOP - 85, 1.3, 0, Math.PI * 2); c.fill(); c.restore();
      } else if (k > 0.33) {
        c.fillStyle = '#3a2a3a';
        c.fillRect(x + 50, FLOOR_TOP - 40, 2, 30); c.fillRect(x + 74, FLOOR_TOP - 40, 2, 30);
        c.fillStyle = vgrad(c, FLOOR_TOP - 70, FLOOR_TOP - 40, [[0, '#6a5060'], [1, '#3a2838']]);
        c.beginPath(); c.roundRect(x + 46, FLOOR_TOP - 70, 34, 30, 3); c.fill();
        c.beginPath(); c.moveTo(x + 44, FLOOR_TOP - 70); c.lineTo(x + 63, FLOOR_TOP - 80); c.lineTo(x + 82, FLOOR_TOP - 70); c.fill();
        c.fillStyle = 'rgba(255,180,160,0.45)'; c.fillRect(x + 79, FLOOR_TOP - 70, 1, 30);
      } else {
        c.fillStyle = vgrad(c, FLOOR_TOP - 30, FLOOR_TOP - 10, [[0, '#9a9aa8'], [1, '#55556a']]);
        c.fillRect(x + 50, FLOOR_TOP - 30, 30, 20);
        c.fillStyle = '#3a3a4a';
        c.beginPath(); c.arc(x + 65, FLOOR_TOP - 20, 7, 0, Math.PI * 2); c.fill();
      }
    }
    // zábradlí
    c.strokeStyle = '#2a2234';
    c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(-PAD, FLOOR_TOP - 24); c.lineTo(w + PAD, FLOOR_TOP - 24); c.stroke();
    c.lineWidth = 0.9;
    c.beginPath();
    for (let x = -PAD; x < w + PAD; x += 12) { c.moveTo(x, FLOOR_TOP - 24); c.lineTo(x, FLOOR_TOP - 9); }
    c.stroke();
    c.strokeStyle = 'rgba(255,190,170,0.55)';
    c.lineWidth = 0.5;
    c.beginPath(); c.moveTo(-PAD, FLOOR_TOP - 24.8); c.lineTo(w + PAD, FLOOR_TOP - 24.8); c.stroke();
  }), camX);
  // kouř z komínů
  for (let i = Math.floor((camX * 0.9 - 40) / 116); i < Math.floor((camX * 0.9 - 40) / 116) + 6; i++) {
    const x = i * 116 - PAD - camX * 0.9 + 9;
    const ch = 34 + hash(i) * 20;
    for (let k = 0; k < 4; k++) {
      const s = (fr * 0.25 + k * 12 + i * 17) % 48;
      ctx.fillStyle = `rgba(235,215,225,${0.32 - s / 160})`;
      ctx.beginPath(); ctx.arc(x + s * 0.5, FLOOR_TOP - 16 - ch - s, 3 + s * 0.18, 0, Math.PI * 2); ctx.fill();
    }
  }
  blit(ctx, layer('rf-floor', 1, FLOOR_TOP - 10, H - FLOOR_TOP + 10, len, (c, w) => {
    c.fillStyle = vgrad(c, FLOOR_TOP - 10, H, [[0, '#5e5468'], [0.2, '#463e52'], [1, '#26222e']]);
    c.fillRect(-PAD, FLOOR_TOP - 10, w + PAD * 2, H);
    c.fillStyle = 'rgba(0,0,0,0.25)';
    for (let y = FLOOR_TOP; y < H; y += 16) c.fillRect(-PAD, y, w + PAD * 2, 0.8);
    for (let i = 0; i < w / 100; i++) {
      const x = hash(i * 17 + 5) * w, y = FLOOR_TOP + 14 + hash(i * 19 + 5) * 60;
      c.fillStyle = vgrad(c, y - 4, y + 4, [[0, 'rgba(255,190,170,0.45)'], [1, 'rgba(120,90,170,0.4)']]);
      c.beginPath(); c.ellipse(x, y, 14 + hash(i) * 22, 3.6, 0, 0, Math.PI * 2); c.fill();
    }
    // světlíky
    for (let x = 30; x < w; x += 210) {
      c.fillStyle = '#1e1a26';
      c.fillRect(x - 2, 210, 48, 18);
      c.fillStyle = vgrad(c, 212, 226, [[0, '#ffd8c0'], [0.5, '#a088b8'], [1, '#4a3a6a']]);
      c.fillRect(x, 212, 44, 14);
      c.fillStyle = '#1e1a26';
      c.fillRect(x + 21, 212, 2, 14);
      c.fillStyle = 'rgba(255,255,255,0.45)';
      c.beginPath(); c.moveTo(x + 2, 212); c.lineTo(x + 10, 212); c.lineTo(x + 4, 226); c.lineTo(x, 226); c.fill();
    }
  }), camX);
}

const BG: Record<Theme, (ctx: Ctx, camX: number, frame: number, len: number) => void> = {
  station: drawStation, docks: drawDocks, market: drawMarket, roof: drawRoof,
};

export function drawBackground(ctx: Ctx, theme: Theme, camX: number, frame: number, len = 2000) {
  if (layerTheme !== theme) { layers.clear(); layerTheme = theme; }
  useRig(theme);
  BG[theme](ctx, Math.round(camX * RS) / RS, frame, len);
}

// ── předměty ──────────────────────────────────────────────────────
function drawProp(ctx: Ctx, g: Game, p: Prop) {
  const x = p.x - g.camX + (p.shake ? Math.sin(p.shake * 2) * 2 : 0);
  if (x < -40 || x > W + 40) return;
  shadowBlob(ctx, x, p.y, 16, 0.5);
  if (p.broken) {
    ctx.fillStyle = p.kind === 'bin' ? '#3c4a40' : p.kind === 'barrel' ? '#5a2f1a' : '#7a5a2e';
    ctx.beginPath(); ctx.ellipse(x, p.y - 1, 11, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    return;
  }
  const L = rig.lx;
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = OUT;
  if (p.kind === 'bin') {
    const g2 = ctx.createLinearGradient(x - 10, 0, x + 10, 0);
    const base = '#5e7a66';
    g2.addColorStop(0, L < 0 ? mix(base, rig.key, 0.35) : mix(base, rig.rim, 0.5));
    g2.addColorStop(0.2, base); g2.addColorStop(0.7, mix(base, rig.shadow, 0.45));
    g2.addColorStop(1, L < 0 ? mix(base, rig.rim, 0.5) : mix(base, rig.key, 0.35));
    ctx.fillStyle = g2;
    ctx.beginPath(); ctx.moveTo(x - 10, p.y - 26); ctx.lineTo(x + 10, p.y - 26); ctx.lineTo(x + 8.5, p.y); ctx.lineTo(x - 8.5, p.y); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let k = -6; k <= 6; k += 4) ctx.fillRect(x + k, p.y - 23, 1.4, 20);
    ctx.fillStyle = vgrad(ctx, p.y - 30, p.y - 25, [[0, mix('#7a9a84', rig.key, 0.3)], [1, '#3a4a40']]);
    ctx.beginPath(); ctx.roundRect(x - 12, p.y - 30, 24, 5, 2); ctx.fill(); ctx.stroke();
  } else if (p.kind === 'barrel') {
    const base = '#8a4a2a';
    const g2 = ctx.createLinearGradient(x - 11, 0, x + 11, 0);
    g2.addColorStop(0, mix(base, L < 0 ? rig.key : rig.rim, 0.4)); g2.addColorStop(0.3, base);
    g2.addColorStop(0.75, mix(base, rig.shadow, 0.5)); g2.addColorStop(1, mix(base, L < 0 ? rig.rim : rig.key, 0.4));
    ctx.fillStyle = g2;
    ctx.beginPath(); ctx.roundRect(x - 11, p.y - 28, 22, 28, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2e2a2a';
    ctx.fillRect(x - 11, p.y - 21, 22, 2.2); ctx.fillRect(x - 11, p.y - 8, 22, 2.2);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(x - 11, p.y - 21, 22, 0.6); ctx.fillRect(x - 11, p.y - 8, 22, 0.6);
  } else {
    const base = '#b48a4e';
    ctx.fillStyle = vgrad(ctx, p.y - 22, p.y, [[0, mix(base, rig.key, 0.35)], [1, mix(base, rig.shadow, 0.4)]]);
    ctx.beginPath(); ctx.roundRect(x - 12, p.y - 22, 24, 22, 1.5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    for (let k = 1; k < 4; k++) ctx.fillRect(x - 12, p.y - 22 + k * 5.5, 24, 0.7);
    ctx.strokeStyle = mix(base, '#000000', 0.45);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - 10, p.y - 20); ctx.lineTo(x + 10, p.y - 2); ctx.stroke();
    ctx.fillStyle = 'rgba(30,20,10,0.6)';
    ctx.font = '800 5px system-ui, sans-serif';
    ctx.fillText('KŘEHKÉ', x - 9, p.y - 15);
  }
}

function drawPickup(ctx: Ctx, g: Game, p: Pickup) {
  const x = p.x - g.camX;
  if (p.t > 720 && Math.floor(p.t / 4) % 2 === 0) return;
  const bob = Math.sin(p.t * 0.12) * 1.6;
  shadowBlob(ctx, x, p.y, 10, 0.45);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, x, p.y - 7 + bob, 14, p.kind === 'food' ? '#ffb060' : p.kind === 'pipe' ? '#a0d0ff' : '#ffe070', 0.35 + 0.15 * Math.sin(p.t * 0.15));
  ctx.restore();
  ctx.save();
  ctx.translate(x, p.y - 7 + bob);
  LX = -0.4; LY = -0.9;
  if (p.kind === 'food') {
    limbOut(ctx, -9, 0, 9, 0, 3.6, 3.6);
    limb(ctx, -9, 0, 9, 0, 3.6, 3.6, '#d49a52');
    limb(ctx, -11, -1.6, 11, -1.6, 2, 2, '#b8402a');
    ctx.strokeStyle = '#f2d23a';
    ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(-8, -2.4); for (let k = -7; k <= 8; k += 2) ctx.lineTo(k, k % 4 ? -3.6 : -1.8); ctx.stroke();
  } else if (p.kind === 'pipe') {
    ctx.rotate(-0.3);
    limbOut(ctx, -12, 0, 12, 0, 1.8, 1.8);
    limb(ctx, -12, 0, 12, 0, 1.8, 1.8, '#a8b4be');
    limb(ctx, -13, 0, -10, 0, 2.6, 2.6, '#5a646e');
  } else {
    ctx.scale(Math.cos(p.t * 0.08), 1);
    ball(ctx, 0, 0, 5.5, 5.5, '#e8c547', true);
    ball(ctx, 0, 0, 5.5, 5.5, '#e8c547', false);
    ctx.fillStyle = '#8a6a10';
    ctx.font = '900 6.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('K', 0, 2.4);
  }
  ctx.restore();
}

// ── efekty ─────────────────────────────────────────────────────────
function drawParticles(ctx: Ctx, g: Game) {
  ctx.save();
  for (const p of g.particles) {
    const x = p.x - g.camX, y = p.y - p.z;
    const k = 1 - p.t / p.life;
    if (p.kind === 'spark' || p.kind === 'big') {
      const big = p.kind === 'big';
      const r = (big ? 16 : 10) * (0.45 + (p.t / p.life) * 0.9);
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, x, y, r * 2.2, '#ffcf80', 0.7 * k);
      // hvězdice zásahu
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(hash(Math.floor(p.x)) * 3);
      ctx.fillStyle = `rgba(255,250,230,${k})`;
      ctx.beginPath();
      const n = big ? 10 : 8;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const rr = i % 2 ? r * 0.28 : r * (0.8 + hash(i + Math.floor(p.x)) * 0.5);
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.fill();
      // rozpínající se prstenec
      ctx.strokeStyle = `rgba(255,220,160,${k * 0.8})`;
      ctx.lineWidth = big ? 1.6 : 1;
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.5, r * 1.1, 0, 0, Math.PI * 2); ctx.stroke();
      // rychlostní čáry
      if (big) {
        ctx.strokeStyle = `rgba(255,255,255,${k * 0.7})`;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + 0.3;
          ctx.moveTo(Math.cos(a) * r * 1.2, Math.sin(a) * r * 1.2);
          ctx.lineTo(Math.cos(a) * r * 2.2, Math.sin(a) * r * 2.2);
        }
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
    } else if (p.kind === 'debris') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(p.t * 0.3 + p.x);
      ctx.fillStyle = mix(p.color, rig.key, 0.2);
      ctx.fillRect(-2, -1.2, 4, 2.4);
      ctx.fillStyle = mix(p.color, rig.shadow, 0.5);
      ctx.fillRect(-2, 0.4, 4, 0.8);
      ctx.restore();
    } else {
      const r = 3 + p.t * 0.25;
      const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(220,210,200,${k * 0.4})`);
      gr.addColorStop(1, 'rgba(220,210,200,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

// barevné ladění a vinětace přes celý obraz
export function postFx(ctx: Ctx, flash = 0) {
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  ctx.globalAlpha = rig.gradeA;
  ctx.fillStyle = vgrad(ctx, 0, H, [[0, rig.gradeTop], [1, rig.gradeBottom]]);
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  const v = ctx.createRadialGradient(W / 2, H * 0.55, H * 0.35, W / 2, H * 0.55, W * 0.68);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,4,0.55)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,245,230,${flash})`;
    ctx.fillRect(0, 0, W, H);
  }
}

// ── scéna ──────────────────────────────────────────────────────────
export function drawWorld(ctx: Ctx, g: Game) {
  ctx.save();
  if (g.shake) ctx.translate((Math.random() - 0.5) * g.shake, (Math.random() - 0.5) * g.shake);
  drawBackground(ctx, g.stage.theme, g.camX, g.frame, g.stage.length);

  // odrazy na mokré podlaze
  if (rig.wet > 0) {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, FLOOR_TOP - 6, W, H); ctx.clip();
    ctx.globalAlpha = rig.wet;
    for (const f of g.fighters) drawFighter(ctx, g, f, true);
    ctx.restore();
  }

  type Item = { y: number; draw: () => void };
  const items: Item[] = [];
  for (const p of g.props) items.push({ y: p.y - (p.broken ? 40 : 0), draw: () => drawProp(ctx, g, p) });
  for (const p of g.pickups) items.push({ y: p.y - 30, draw: () => drawPickup(ctx, g, p) });
  for (const f of g.fighters) items.push({ y: f.y + (f.state === 'down' || f.state === 'dead' ? -20 : 0), draw: () => drawFighter(ctx, g, f) });
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();

  drawParticles(ctx, g);

  // plovoucí nápisy
  ctx.textAlign = 'center';
  for (const t of g.texts) {
    const a = Math.min(1, (60 - t.t) / 15);
    const y = t.y - 66 - t.t * 0.45;
    const s = 1 + Math.max(0, 6 - t.t) * 0.06;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(t.x - g.camX, y);
    ctx.scale(s, s);
    ctx.font = "900 9px system-ui, -apple-system, 'Segoe UI', sans-serif";
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = OUT;
    ctx.strokeText(t.text, 0, 0);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, 0, 0);
    ctx.restore();
  }
  ctx.textAlign = 'left';

  // přední plán: sloupy nádraží, lucerny tržnice
  foreground(ctx, g);
  ctx.restore();
  postFx(ctx, g.hitstop > 4 ? 0.12 : 0);
}

function foreground(ctx: Ctx, g: Game) {
  const t = g.stage.theme;
  if (t !== 'station' && t !== 'market') return;
  const par = 1.35, step = 520;
  const off = g.camX * par;
  const first = Math.floor(off / step);
  for (let i = first; i < first + 3; i++) {
    const x = i * step + 300 - off;
    if (x < -30 || x > W + 30) continue;
    ctx.save();
    // když je za sloupem postava, sloup zprůhlední
    const behind = g.fighters.some((f) => Math.abs(f.x - g.camX - (x + 10)) < 34);
    ctx.globalAlpha = behind ? 0.3 : 0.92;
    if (t === 'station') {
      const gr = ctx.createLinearGradient(x, 0, x + 20, 0);
      gr.addColorStop(0, '#08090e'); gr.addColorStop(0.5, '#1a1e28'); gr.addColorStop(0.85, '#0c0e14'); gr.addColorStop(1, rgba(rig.rim, 0.6));
      ctx.fillStyle = gr;
      ctx.fillRect(x, 0, 20, H);
    } else {
      ctx.fillStyle = '#0c0a10';
      ctx.fillRect(x + 6, 40, 5, H);
      ctx.fillRect(x + 1, 30, 15, 14);
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, x + 8.5, 37, 26, '#ffc070', 0.6);
    }
    ctx.restore();
  }
}

// ── rozhraní ──────────────────────────────────────────────────────
const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";

export function text(ctx: Ctx, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', weight = '800') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1.6, size * 0.22);
  ctx.strokeStyle = 'rgba(6,5,10,0.85)';
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
  ctx.textAlign = 'left';
}

export function dim(ctx: Ctx, alpha: number) {
  ctx.fillStyle = `rgba(6,5,12,${alpha})`;
  ctx.fillRect(0, 0, W, H);
}
export const vignette = dim;

const trails = new Map<number, number>();
function trailOf(id: number, hp: number) {
  let t = trails.get(id) ?? hp;
  if (t < hp) t = hp; else t = Math.max(hp, t - 0.35);
  trails.set(id, t);
  return t;
}

// zkosený ukazatel zdraví s dobíhající stopou poškození
function slantBar(ctx: Ctx, x: number, y: number, w: number, h: number, v: number, trail: number, max: number, c1: string, c2: string, rtl = false) {
  const sk = h * 0.8;
  const shape = (x0: number, ww: number) => {
    ctx.beginPath();
    ctx.moveTo(x0 + sk, y); ctx.lineTo(x0 + ww + sk, y); ctx.lineTo(x0 + ww, y + h); ctx.lineTo(x0, y + h); ctx.closePath();
  };
  shape(x - 1.5, w + 3);
  ctx.fillStyle = 'rgba(6,5,10,0.8)';
  ctx.fill();
  shape(x, w);
  ctx.fillStyle = '#2a0c12';
  ctx.fill();
  const part = (val: number, fill: string | CanvasGradient) => {
    const fw = Math.max(0, Math.min(1, val / max)) * w;
    if (fw <= 0) return;
    shape(rtl ? x + w - fw : x, fw);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  part(trail, '#ffe8e0');
  const gr = ctx.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, mix(c1, '#ffffff', 0.35)); gr.addColorStop(0.45, c1); gr.addColorStop(1, c2);
  part(v, gr);
  // lesk
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(x + sk, y + 0.6, w - 1, h * 0.28);
}

function portrait(ctx: Ctx, x: number, y: number, r: number, pal: Pal) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = vgrad(ctx, y - r, y + r, [[0, '#2a2a4a'], [1, '#0c0c18']]);
  ctx.fill();
  ctx.clip();
  ctx.translate(x - 5, y + 79);
  ctx.scale(1.65, 1.65);
  drawFigure(ctx, pal, idlePose(0, 0.9));
  ctx.restore();
  ctx.lineWidth = 1.6;
  const ring = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  ring.addColorStop(0, '#ffe7a0'); ring.addColorStop(1, '#b8782a');
  ctx.strokeStyle = ring;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
}

export function drawHud(ctx: Ctx, g: Game, best: number) {
  const h = g.hero;
  // levý horní panel s hrdinou
  const pg = ctx.createLinearGradient(0, 0, 190, 0);
  pg.addColorStop(0, 'rgba(6,5,12,0.7)'); pg.addColorStop(1, 'rgba(6,5,12,0)');
  ctx.fillStyle = pg;
  ctx.fillRect(0, 0, 200, 40);
  portrait(ctx, 20, 20, 14, h.pal);
  text(ctx, 'VOJTA', 40, 13, 8, '#ffffff', 'left', '900');
  slantBar(ctx, 40, 17, 118, 7, h.hp, trailOf(h.id, h.hp), h.maxHp, h.hp < 30 ? '#ff4a3a' : '#ffc23a', h.hp < 30 ? '#a01818' : '#d0601a');
  text(ctx, `×${Math.max(0, g.lives)}`, 74, 13, 7, '#ffe7a0', 'left', '800');
  if (h.weapon > 0) {
    ctx.save(); ctx.translate(96, 10); LX = -0.4; LY = -0.9;
    limb(ctx, -6, 0, 6, 0, 1.3, 1.3, '#a8b4be'); ctx.restore();
    text(ctx, `${h.weapon}`, 105, 13, 7, '#cfe0ec', 'left', '800');
  }

  // protivník, kterého jsme naposled trefili
  const boss = g.fighters.find((f) => f.boss && !f.gone);
  const last = g.fighters.find((f) => f.id === g.lastHit.id && !f.gone && g.lastHit.t > 0 && !f.boss);
  if (last) {
    text(ctx, last.name.toUpperCase(), 44, 36, 6.5, '#e8e2f0', 'left', '800');
    slantBar(ctx, 80, 31, 70, 4.5, last.hp, trailOf(last.id, last.hp), last.maxHp, '#ff9a3a', '#a03a10');
  }

  // skóre vpravo nahoře
  const sg = ctx.createLinearGradient(W - 160, 0, W, 0);
  sg.addColorStop(0, 'rgba(6,5,12,0)'); sg.addColorStop(1, 'rgba(6,5,12,0.7)');
  ctx.fillStyle = sg;
  ctx.fillRect(W - 170, 0, 170, 34);
  text(ctx, 'SKÓRE', W - 8, 10, 6, '#bdb6cc', 'right', '800');
  text(ctx, String(g.score).padStart(7, '0'), W - 8, 23, 13, '#ffffff', 'right', '900');
  text(ctx, `${g.stageIdx + 1} · ${g.stage.name.toUpperCase()}${best > 0 ? `   REKORD ${best}` : ''}`, W - 8, 31, 5.5, '#9c96ac', 'right', '700');

  // boss: velký ukazatel dole uprostřed
  if (boss) {
    const bw = 260, bx = (W - bw) / 2, by = H - 18;
    const bg = ctx.createLinearGradient(0, H - 34, 0, H);
    bg.addColorStop(0, 'rgba(6,5,12,0)'); bg.addColorStop(1, 'rgba(6,5,12,0.75)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, H - 34, W, 34);
    text(ctx, boss.name.toUpperCase(), bx + 6, by - 4, 9, '#ffb08a', 'left', '900');
    text(ctx, 'BOSS', bx + bw, by - 4, 6, '#ff6a4a', 'right', '900');
    slantBar(ctx, bx, by, bw, 7, boss.hp, trailOf(boss.id, boss.hp), boss.maxHp, '#ff4a3a', '#8a1010');
  }

  // výzva pokračovat
  if (g.phase === 'play' && !g.waveActive && g.waveIdx < g.stage.waves.length) {
    const t = g.frame;
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const a = 0.25 + 0.75 * Math.max(0, Math.sin(t * 0.12 - i * 0.7));
      ctx.fillStyle = `rgba(255,216,74,${a})`;
      const x = W - 46 + i * 11, y = 110;
      ctx.beginPath(); ctx.moveTo(x, y - 10); ctx.lineTo(x + 8, y); ctx.lineTo(x, y + 10); ctx.lineTo(x + 3, y); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    text(ctx, 'DÁL', W - 34, 128, 8, '#ffd84a', 'center', '900');
  }
}

// úvodní pruh čtvrti
export function stageBanner(ctx: Ctx, num: number, name: string, sub: string, t: number) {
  const inK = Math.min(1, t / 18), outK = Math.min(1, Math.max(0, (150 - t) / 18));
  const k = Math.min(inK, outK);
  const e = 1 - Math.pow(1 - k, 3);
  ctx.save();
  ctx.globalAlpha = k;
  const y = 104;
  const slide = (1 - e) * 120;
  ctx.fillStyle = 'rgba(8,6,14,0.82)';
  ctx.beginPath(); ctx.moveTo(-10 - slide, y); ctx.lineTo(W + 10 - slide, y - 8); ctx.lineTo(W + 10 - slide, y + 46); ctx.lineTo(-10 - slide, y + 54); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffc23a';
  ctx.beginPath(); ctx.moveTo(-10 - slide, y - 2); ctx.lineTo(W + 10 - slide, y - 10); ctx.lineTo(W + 10 - slide, y - 8); ctx.lineTo(-10 - slide, y); ctx.closePath(); ctx.fill();
  ctx.font = `900 46px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.strokeStyle = 'rgba(255,194,58,0.55)';
  ctx.lineWidth = 1.2;
  ctx.strokeText(String(num).padStart(2, '0'), W / 2 - 34 + slide, y + 42);
  ctx.textAlign = 'left';
  text(ctx, name.toUpperCase(), W / 2 - 22 + slide * 0.6, y + 26, 22, '#ffffff', 'left', '900');
  text(ctx, sub, W / 2 - 21 + slide * 0.4, y + 40, 8.5, '#ffd88a', 'left', '600');
  ctx.restore();
}

export function logo(ctx: Ctx, x: number, y: number, t: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.05);
  ctx.font = `900 72px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(255,90,40,0.7)';
  ctx.shadowBlur = 24;
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#0b0910';
  ctx.strokeText('RVÁČ', 0, 0);
  ctx.shadowBlur = 0;
  const gr = ctx.createLinearGradient(0, -56, 0, 4);
  gr.addColorStop(0, '#fff6c8');
  gr.addColorStop(0.4, '#ffc23a');
  gr.addColorStop(1, '#e83a2a');
  ctx.fillStyle = gr;
  ctx.fillText('RVÁČ', 0, 0);
  // přejíždějící odlesk
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const sx = ((t * 3) % 400) - 200;
  const sh = ctx.createLinearGradient(sx - 20, 0, sx + 20, 0);
  sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,0.6)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sh;
  ctx.fillRect(-140, -60, 280, 70);
  ctx.restore();
  ctx.restore();
}

export { FLOOR_BOTTOM };
