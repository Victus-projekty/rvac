// 1. čtvrť: Kamenice v Náchodě, pohled na severní stranu od Karlova náměstí. Názvy obchodů jsou vymyšlené.
import * as THREE from 'three';
import { Builder, F, cone, disposer, envScene, floorUV, halo, neon, plate, rng, skyDome, type Junk, type Lamp, type World } from './world.ts';
import { TEX, canvasTex } from './textures.ts';

const Z = -3.3; // líc fasád

/** Písmena bez pozadí. */
export const letters = (s: string, color: string, w = 512, h = 96, thin = false) => canvasTex(w, h, (c) => {
  c.font = thin ? `200 ${h * 0.8}px 'Avenir Next','Helvetica Neue',system-ui,sans-serif` : F(h * 0.72);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(s, w / 2, h / 2, w * 0.96);
});
/** Vzor z bílých kostek vsazený do dlažby. */
const inlay = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => canvasTex(w, h, (c) => {
  draw(c); c.globalCompositeOperation = 'destination-out'; c.fillStyle = 'rgba(0,0,0,.45)';
  for (let x = 0; x < w; x += 11) c.fillRect(x, 0, 2, h); for (let y = 0; y < h; y += 11) c.fillRect(0, y, w, 2);
});
/** Oděvy v patře: figuríny za sklem. */
const fashion = (r: () => number) => canvasTex(640, 290, (c) => {
  const g = c.createLinearGradient(0, 0, 0, 290); g.addColorStop(0, '#8d99a5'); g.addColorStop(1, '#39424c'); c.fillStyle = g; c.fillRect(0, 0, 640, 290);
  c.fillStyle = '#f4f8ff'; for (let i = 0; i < 4; i++) { c.save(); c.translate(60 + i * 155, 16); c.transform(1, 0, -0.6, 1, 0, 0); c.fillRect(0, 0, 74, 9); c.restore(); }
  c.fillStyle = '#20262d'; c.fillRect(0, 150, 640, 5); for (let i = 0; i < 40; i++) { c.fillStyle = `hsl(${r() * 360},${8 + r() * 18}%,${22 + r() * 26}%)`; const x = i * 16 + r() * 5; c.beginPath(); c.moveTo(x, 156); c.lineTo(x + 13, 156); c.lineTo(x + 15, 225 + r() * 22); c.lineTo(x - 2, 228); c.fill(); }
  const dress = ['#9c2f38', '#2c4f78', '#d8cfbd', '#3d6650', '#6a4a6c', '#c08a3a'];
  for (let i = 0; i < 3; i++) {
    const x = 110 + i * 205 + r() * 30; c.fillStyle = '#d9c3ae'; c.beginPath(); c.ellipse(x, 62, 15, 20, 0, 0, 7); c.fill(); c.fillRect(x - 6, 78, 12, 18); c.fillStyle = ['#5a3a22', '#c79a4e', '#2a2220'][i]; c.beginPath(); c.ellipse(x, 54, 18, 17, 0, 3.0, 6.4); c.fill(); c.fillRect(x - 18, 52, 7, 34); c.fillRect(x + 11, 52, 7, 34);
    c.strokeStyle = '#d9c3ae'; c.lineWidth = 11; c.lineCap = 'round'; for (const k of [-1, 1]) { c.beginPath(); c.moveTo(x + k * 28, 108); c.quadraticCurveTo(x + k * 46, 150, x + k * (k > 0 ? 24 : 42), 192); c.stroke(); }
    c.fillStyle = dress[Math.floor(r() * 6)]; c.beginPath(); c.moveTo(x - 32, 100); c.quadraticCurveTo(x, 90, x + 32, 100); c.quadraticCurveTo(x + 22, 140, x + 22, 165); c.lineTo(x + 42, 290); c.lineTo(x - 42, 290); c.lineTo(x - 22, 165); c.quadraticCurveTo(x - 22, 140, x - 32, 100); c.fill();
    c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x - 23, 160, 46, 7); c.fillStyle = 'rgba(255,255,255,.1)'; c.fillRect(x - 12, 170, 8, 120);
  }
  c.fillStyle = 'rgba(210,230,255,.10)'; c.beginPath(); c.moveTo(380, 290); c.lineTo(520, 0); c.lineTo(600, 0); c.lineTo(460, 290); c.fill();
});
/** Výlohy v přízemí, každá podle svého zboží. */
type Goods = 'food' | 'pots' | 'scent' | 'radio' | 'grill' | 'cafe' | 'office';
export const display = (r: () => number, k: Goods) => canvasTex(640, 460, (c) => {
  const cool = k === 'scent' || k === 'radio' || k === 'office', g = c.createLinearGradient(0, 0, 0, 460); g.addColorStop(0, cool ? '#dfe4ea' : '#f0c582'); g.addColorStop(0.6, cool ? '#8c949e' : '#a8703e'); g.addColorStop(1, cool ? '#474d56' : '#4e2c1a'); c.fillStyle = g; c.fillRect(0, 0, 640, 460);
  const disc = (x: number, y: number, a: number, b2: number, f: string) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, a, b2, 0, 0, 7); c.fill(); }, shelf = (y: number, f = '#5a3a26') => { c.fillStyle = f; c.fillRect(0, y, 640, 9); };
  if (k === 'food') { // polepy s ovocem a uzeninou
    c.fillStyle = '#3f6b34'; c.fillRect(0, 0, 640, 250); for (let i = 0; i < 90; i++) disc(r() * 640, 90 + r() * 170, 20 + r() * 16, 20 + r() * 14, ['#c23a28', '#e08a28', '#7fa63c', '#d9b93a', '#a52c3a'][Math.floor(r() * 5)]);
    for (let i = 0; i < 40; i++) disc(r() * 640, 80 + r() * 150, 6, 4, 'rgba(255,255,255,.4)'); c.fillStyle = '#6d1f1c'; c.fillRect(0, 262, 640, 198); for (let i = 0; i < 30; i++) { const x = r() * 640, y = 290 + r() * 150; disc(x, y, 30, 26, '#8f2f2a'); disc(x, y, 25, 21, '#c0645a'); for (let q = 0; q < 6; q++) disc(x - 16 + r() * 32, y - 13 + r() * 26, 3, 3, '#ecc9bd'); }
    c.fillStyle = '#f3efe4'; c.fillRect(0, 250, 640, 14);
  } else if (k === 'pots') { for (const y of [200, 320, 440]) { shelf(y, '#8a8f96'); for (let i = 0; i < 6; i++) { const x = 55 + i * 106, w = 26 + r() * 14, h = 26 + r() * 26, f = ['#b6bcc4', '#8f2c28', '#5c636c', '#d9d4c8'][Math.floor(r() * 4)]; c.fillStyle = f; c.fillRect(x - w, y - h, w * 2, h); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x - w + 6, y - h, 6, h); disc(x, y - h, w, 6, '#e3e6ea'); disc(x, y - h - 9, 6, 5, '#22262b'); c.fillStyle = '#22262b'; c.fillRect(x + w, y - h + 6, 22, 6); } } }
  else if (k === 'scent') { for (const y of [190, 310, 430]) { shelf(y, '#f3f5f7'); for (let i = 0; i < 13; i++) { const x = 20 + i * 48, h = 34 + r() * 32; c.fillStyle = `hsla(${[330, 20, 280, 45, 190][Math.floor(r() * 5)]},38%,58%,.9)`; c.fillRect(x, y - h, 25, h); c.fillStyle = '#ddc27c'; c.fillRect(x + 7, y - h - 12, 11, 12); c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(x + 3, y - h + 4, 4, h - 9); } } }
  else if (k === 'radio') { shelf(250, '#363c44'); shelf(440, '#363c44'); for (let i = 0; i < 3; i++) { const x = 25 + i * 208; c.fillStyle = '#0d1016'; c.fillRect(x, 124, 176, 116); const q = c.createLinearGradient(x, 130, x + 160, 230); q.addColorStop(0, ['#2c5f9a', '#9a4a2c', '#2f7a5a'][i]); q.addColorStop(1, '#d9c79a'); c.fillStyle = q; c.fillRect(x + 7, 131, 162, 100); } for (let i = 0; i < 6; i++) { const x = 20 + i * 104; c.fillStyle = ['#d8dade', '#2a2f36', '#a33a30'][i % 3]; c.fillRect(x, 330, 80, 108); disc(x + 40, 390, 27, 27, '#14171c'); disc(x + 40, 390, 13, 13, '#6f7882'); } }
  else if (k === 'grill') { c.fillStyle = '#5a1f16'; c.fillRect(0, 250, 640, 210); for (let i = 0; i < 12; i++) { const x = 60 + (i % 4) * 175, y = 100 + Math.floor(i / 4) * 62; disc(x, y, 52, 24, '#a8602a'); disc(x - 8, y - 7, 28, 9, '#dc9a52'); disc(x + 48, y + 5, 15, 8, '#a8602a'); } c.fillStyle = '#3a3e44'; for (const y of [104, 166, 228]) c.fillRect(0, y, 640, 5); c.fillStyle = '#f6e6c0'; c.font = F(88); c.textAlign = 'center'; c.fillText('KUŘE', 320, 342, 560); c.fillText('V KŮŽI', 320, 424, 560); }
  else if (k === 'office') { c.fillStyle = '#5c6d86'; c.fillRect(0, 300, 640, 160); c.fillStyle = '#c9b48e'; c.fillRect(110, 270, 420, 34); c.fillStyle = '#1c222b'; c.fillRect(250, 190, 120, 80); c.fillRect(300, 268, 20, 8); }
  else { c.fillStyle = '#6a3a28'; c.fillRect(0, 230, 640, 230); c.fillStyle = '#2c1a12'; c.fillRect(380, 150, 240, 200); for (let y = 0; y < 3; y++) for (let i = 0; i < 11; i++) { c.fillStyle = ['#7f9a5a', '#c08a42', '#a8bcc4', '#7a2c28'][Math.floor(r() * 4)]; c.fillRect(392 + i * 20, 164 + y * 62, 11, 36); } for (const x of [90, 230]) { disc(x, 350, 62, 12, '#c39158'); c.fillStyle = '#2a1a12'; c.fillRect(x - 5, 355, 10, 105); disc(x, 340, 12, 6, '#f2ece0'); for (const e of [-78, 78]) { c.fillStyle = '#2a1a12'; c.fillRect(x + e - 20, 300, 40, 12); c.fillRect(x + e + (e < 0 ? -22 : 14), 262, 8, 198); } } for (const x of [90, 230, 480]) { c.strokeStyle = '#1c120c'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 78); c.stroke(); const q = c.createRadialGradient(x, 100, 4, x, 100, 120); q.addColorStop(0, '#fff2c4'); q.addColorStop(1, 'rgba(255,200,110,0)'); c.fillStyle = q; c.fillRect(x - 120, 0, 240, 230); disc(x, 88, 26, 15, '#b8452c'); } }
  c.fillStyle = 'rgba(215,230,255,.09)'; for (const x of [40, 370]) { c.beginPath(); c.moveTo(x, 460); c.lineTo(x + 180, 0); c.lineTo(x + 250, 0); c.lineTo(x + 70, 460); c.fill(); }
});
/** Čítárna: regály s knihami a žlutá lampa. */
export const library = (r: () => number, lamp: number) => canvasTex(640, 460, (c) => {
  const g = c.createLinearGradient(0, 0, 0, 460); g.addColorStop(0, '#e8c489'); g.addColorStop(1, '#6b4326'); c.fillStyle = g; c.fillRect(0, 0, 640, 460);
  for (let s = 0; s < 4; s++) { let x = 10; const y = 190 + s * 68; while (x < 625) { const w = 6 + r() * 11, h = 34 + r() * 20; c.fillStyle = ['#6b2f28', '#2f4238', '#2c3a52', '#8a6a3c', '#4a2c3c', '#b8a582', '#7c4a2c', '#3c3834'][Math.floor(r() * 8)]; c.fillRect(x, y - h, w, h); x += w + 1; if (r() < 0.05) x += 16; } c.fillStyle = '#4a2c18'; c.fillRect(0, y, 640, 9); }
  c.fillStyle = '#4a2c18'; for (const x of [0, 212, 425, 632]) c.fillRect(x, 130, 9, 330);
  const q = c.createRadialGradient(lamp, 80, 8, lamp, 80, 170); q.addColorStop(0, 'rgba(255,236,150,.95)'); q.addColorStop(1, 'rgba(255,200,90,0)'); c.fillStyle = q; c.fillRect(0, 0, 640, 260); c.fillStyle = '#fff0a0'; c.fillRect(lamp - 24, 40, 48, 66);
});

/** Kamenný reliéf na pilíři: postava s mírným vystoupením, světlo zleva shora. */
const relief = (n: number) => canvasTex(300, 610, (c) => {
  c.fillStyle = '#cfc4b0'; c.fillRect(0, 0, 300, 610); const r = rng(70 + n); for (let i = 0; i < 1500; i++) { c.fillStyle = r() < 0.5 ? 'rgba(70,55,40,.07)' : 'rgba(255,250,235,.10)'; c.fillRect(r() * 300, r() * 610, 3, 3); }
  const flip = n % 2 ? -1 : 1; c.translate(150, 0); c.scale(flip, 1);
  const part = (draw: () => void) => { c.save(); c.shadowColor = 'rgba(48,34,24,.75)'; c.shadowBlur = 12; c.shadowOffsetX = 9; c.shadowOffsetY = 9; const g = c.createLinearGradient(-90, 0, 100, 60); g.addColorStop(0, '#f3eadb'); g.addColorStop(0.55, '#d8ccb8'); g.addColorStop(1, '#a89a84'); c.fillStyle = g; c.strokeStyle = g; c.lineCap = c.lineJoin = 'round'; c.beginPath(); draw(); c.restore(); };
  const limb = (w: number, p: number[]) => part(() => { c.lineWidth = w; c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); });
  const robe = n !== 3; part(() => { c.rect(-105, 548, 210, 34); c.fill(); });
  limb(26, n === 0 ? [48, 190, 92, 250, 60, 315] : [48, 190, 88, 130, 66, 66]);
  if (robe) part(() => { c.moveTo(-40, 285); c.bezierCurveTo(-74, 380, -66, 470, -72, 548); c.lineTo(66, 548); c.bezierCurveTo(50, 460, 66, 370, 38, 285); c.fill(); }); else { limb(42, [20, 300, 34, 420, 22, 540]); limb(44, [-18, 300, -36, 415, -30, 540]); }
  part(() => { c.moveTo(-54, 178); c.quadraticCurveTo(0, 156, 54, 178); c.bezierCurveTo(48, 230, 30, 250, 42, 312); c.lineTo(-44, 312); c.bezierCurveTo(-30, 250, -50, 230, -54, 178); c.fill(); });
  limb(22, [2, 165, 4, 140]); part(() => { c.ellipse(6, 108, 27, 35, 0.12, 0, 7); c.fill(); }); part(() => { c.ellipse(-4, 88, 34, 24, -0.25, 2.7, 6.6); c.fill(); });
  limb(25, n === 1 ? [-48, 190, -76, 262, -12, 268] : n === 2 ? [-48, 190, -84, 250, -50, 330] : [-48, 190, -82, 262, -66, 336]);
  if (n === 0) { part(() => { c.arc(58, 330, 34, 0, 7); c.fill(); }); } else if (n === 1) part(() => { c.rect(-46, 236, 62, 46); c.fill(); }); else if (n === 2) { for (const [x, y] of [[-66, 342], [-42, 338], [-54, 322]]) part(() => { c.arc(x, y, 15, 0, 7); c.fill(); }); } else { limb(12, [66, 30, 66, 120]); part(() => { c.rect(40, 14, 54, 26); c.fill(); }); }
  c.lineCap = 'round'; c.lineWidth = 4; if (robe) for (let i = 0; i < 6; i++) { const x = -48 + i * 19; c.strokeStyle = 'rgba(70,52,38,.42)'; c.beginPath(); c.moveTo(x * 0.6, 310); c.quadraticCurveTo(x - 10, 420, x, 540); c.stroke(); c.strokeStyle = 'rgba(255,248,235,.5)'; c.beginPath(); c.moveTo(x * 0.6 - 5, 310); c.quadraticCurveTo(x - 15, 420, x - 5, 540); c.stroke(); }
  c.strokeStyle = 'rgba(70,52,38,.4)'; c.lineWidth = 3; c.beginPath(); c.moveTo(-4, 105); c.lineTo(4, 108); c.moveTo(12, 105); c.lineTo(19, 105); c.moveTo(2, 126); c.lineTo(15, 125); c.stroke();
});

/** Auto; lights = rozsvícená světla. */
export const car = (color: string, lights = true) => { const q = new Builder(); q.mat('b', () => new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.8, vertexColors: true })); q.mat('g', () => new THREE.MeshStandardMaterial({ color: '#141c26', roughness: 0.1, metalness: 0.6, vertexColors: true })); q.mat('k', () => new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.9, vertexColors: true })); q.glow('w', '#fff0cc', 4); q.glow('r', '#ff2a18', 2.5);
    q.box('b', 0, 0.58, 0, 3.9, 0.55, 1.6, color, 0); const cab = new THREE.CylinderGeometry(0.86, 1.32, 0.56, 4, 1).rotateY(Math.PI / 4).scale(1.05, 1, 0.8).translate(-0.2, 1.12, 0); q.add('g', cab); q.box('b', -0.2, 1.41, 0, 1.3, 0.05, 1, color, 0);
    for (const x of [-1.2, 1.2]) for (const z of [-0.72, 0.72]) { q.cyl('k', x, 0.32, z, 0.32, 0.22, '#fff', 18, 0.32, Math.PI / 2); q.cyl('b', x, 0.32, z * 1.16, 0.17, 0.03, '#b8bcc2', 14, 0.17, Math.PI / 2); } for (const z of [-0.55, 0.55]) { if (lights) { q.box('w', 1.95, 0.64, z, 0.04, 0.14, 0.3, '#fff', 0); q.box('r', -1.95, 0.66, z, 0.04, 0.13, 0.28, '#fff', 0); } } const g = q.done(); return g; };

/** Pomůcky společné pro místní čtvrti: vzor v dlažbě, okno, světlo z výlohy, stojan. */
export function kit(b: Builder, r: () => number, lamps: Lamp[]) {
  const ground = (tex: THREE.Texture, x: number, z: number, w: number, d: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(x, 0.006, z); m.receiveShadow = true; b.group.add(m);
  };
  const win = (x: number, y: number, w: number, h: number, o: { frame?: string; nx?: number; ny?: number; lit?: number; z?: number; sill?: string } = {}) => {
    const z = o.z ?? Z, fr = o.frame ?? '#5a3424', nx = o.nx ?? 2, ny = o.ny ?? 2, on = r() < (o.lit ?? 0.35);
    b.box(on ? 'win' : 'glass', x, y, z + 0.02, w, h, 0.05, on ? (r() < 0.5 ? '#fff' : '#d8b890') : '#fff', 0);
    for (let i = 0; i <= nx; i++) b.box('flat', x - w / 2 + (i * w) / nx, y, z + 0.06, i % nx ? 0.045 : 0.075, h + 0.07, 0.06, fr, 0);
    for (let i = 0; i <= ny; i++) b.box('flat', x, y - h / 2 + (i * h) / ny, z + 0.06, w + 0.07, i % ny ? 0.04 : 0.075, 0.06, fr, 0);
    if (o.sill) b.box('stone', x, y - h / 2 - 0.08, z + 0.1, w + 0.24, 0.08, 0.24, o.sill, 0);
  };
  const shine = (x: number, color: string, power = 6, y = 1.8) => lamps.push({ x, y, z: -1.9, color, power, range: 5.5 });
  const board = (x: number, bg: string, a: string, c2: string) => { const t = canvasTex(256, 380, (c) => { c.fillStyle = '#6a4326'; c.fillRect(0, 0, 256, 380); c.fillStyle = bg; c.fillRect(14, 14, 228, 340); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = F(50); c.fillText(a, 128, 110, 205); c.font = F(34); c.fillStyle = '#ffe08a'; c.fillText(c2, 128, 190, 205); c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 3; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(60, 240 + i * 32); c.lineTo(196, 240 + i * 32); c.stroke(); } }); const m = b.sign(x, 0.45, -2.5, 0.56, 0.86, t, 0); m.rotation.set(-0.2, 0.12, 0); b.box('wood', x, 0.42, -2.66, 0.5, 0.82, 0.03, '#6a4326', 0); };
  return { ground, win, shine, board };
}

export function kamenice(L: number): World {
  const b = new Builder(), r = rng(19), lamps: Lamp[] = [], junk: Junk[] = [];
  b.surf('wall', TEX.render()); b.surf('stone', TEX.render()); b.surf('wood', TEX.planks()); b.surf('steel', TEX.metal(), { metalness: 0.5 }); b.surf('tile', TEX.roofTile()); b.surf('cob', TEX.sett());
  b.surf('gran', TEX.render(), { roughness: 0.5 });
  b.mat('flat', () => new THREE.MeshStandardMaterial({ roughness: 0.55, vertexColors: true })); b.mat('cloth', () => new THREE.MeshStandardMaterial({ roughness: 0.95, vertexColors: true, side: THREE.DoubleSide }));
  b.mat('glass', () => new THREE.MeshStandardMaterial({ color: '#1a2636', roughness: 0.08, metalness: 0.65, vertexColors: true }));
  b.glow('win', '#ffbe6e', 0.7); b.glow('bulb', '#ffd79a', 5);

  const { ground, win, shine, board } = kit(b, r, lamps);

  // ── Karlovo náměstí: volný prostor vlevo, vzadu zámek nad městem
  b.box('cob', -13.1, -0.06, -14, 33.6, 0.1, 21.4, '#9aa0a8', 1.7);
  for (let i = 0; i < 46; i++) { const x = -30 + i * 0.9 + r() * 0.5, h = 1.2 + r() * 1.5; b.add('cloth', new THREE.IcosahedronGeometry(0.9 + r() * 0.5, 1).scale(1, 1.05, 0.8).translate(x, h, -21 - r() * 3), ['#1f3326', '#2a4430', '#24382c'][i % 3]); if (i % 3 === 0) b.cyl('wood', x, h / 2, -21, 0.1, h, '#3a2c22', 6); }
  b.box('stone', -13, 0.25, -19.4, 34, 0.5, 0.35, '#a7a196', 0);
  for (const x of [-9.5, -3.2, 1]) { b.cyl('steel', x, 1.3, -15, 0.05, 2.6, '#20262c'); b.sph('bulb', x, 2.6, -15, 0.15); halo(b, x, 2.6, -14.8, 2, '#ffc47a'); }
  const far = (color: string) => new THREE.MeshBasicMaterial({ color, fog: false });
  const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); b.group.add(o); return o; };
  const hill = far('#10201f'), lit = far('#d8b27c'), dim = far('#8c6d4c'), top = far('#4a2a26'), hole = far('#2a2026');
  const zamek = new THREE.Group(), cz = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => zamek.add(put(g, m, x, y, z));
  put(new THREE.SphereGeometry(1, 40, 20).scale(30, 5.6, 9), hill, -13, -2.6, -56);
  for (const [x, w, h, m] of [[-7.5, 6, 2.5, dim], [-2, 5.4, 3.1, lit], [3.6, 6, 2.4, dim]] as const) {
    cz(new THREE.BoxGeometry(w, h, 2), m, x, h / 2, 0); cz(new THREE.CylinderGeometry(0.5, 1.2, 0.95, 4, 1).rotateY(Math.PI / 4).scale(w / 1.7, 1, 1.3), top, x, h + 0.47, 0);
    for (let k = 0; k < Math.floor(w / 0.9); k++) for (let f = 0; f < 2; f++) cz(new THREE.PlaneGeometry(0.28, 0.44), hole, x - w / 2 + 0.6 + k * 0.9, 0.7 + f * 0.95, 1.03);
  }
  cz(new THREE.CylinderGeometry(1, 1.05, 5.4, 20), lit, 0.6, 2.7, 0.6); cz(new THREE.CylinderGeometry(1.28, 1.2, 0.55, 20), lit, 0.6, 5.3, 0.6); cz(new THREE.CylinderGeometry(0.85, 0.95, 0.8, 20), dim, 0.6, 5.95, 0.6); cz(new THREE.SphereGeometry(1, 20, 10, 0, 7, 0, 1.57), top, 0.6, 6.3, 0.6); cz(new THREE.CylinderGeometry(0.03, 0.2, 1.1, 8), top, 0.6, 7.6, 0.6);
  zamek.position.set(-12.5, 2.6, -50); zamek.scale.setScalar(0.66); b.group.add(zamek);

  // ── červený nárožní dům s prosklenými patry
  const beige = '#dccba6', orange = '#d9822b', A = 3.6, B = 14.5, M = 10.2;
  b.box('wall', (A + B) / 2, 4.5, Z - 1.6, B - A, 9, 3, beige, 3);
  const shops: [number, string, string, string, string, Goods][] = [[A + 0.05, 'NÁŠ KRÁMEK', '#5d8f40', '#ffffff', 'dobré, čerstvé, blízko', 'food'], [6.6, 'HRNEC A PÁNEV', '#b8322a', '#ffffff', 'domácí potřeby', 'pots'], [9, 'VONĚNKA', '#ebe5de', '#8d2140', '', 'scent'], [10.7, 'ELEKTRO JEŽEK', '#a82a28', '#ffffff', '', 'radio'], [12.95, 'GRIL', '#d9a23a', '#3a1a10', '', 'grill']];
  shops.forEach(([x0, s, bg, fg, sub, kind], i) => {
    const x1 = i < 4 ? shops[i + 1][0] : B - 0.05, w = x1 - x0, x = (x0 + x1) / 2;
    b.sign(x, 1.06, Z + 0.03, w - 0.1, 1.6, display(r, kind), 0.72); b.sign(x, 2.13, Z + 0.05, w - 0.12, 0.42, plate(s, bg, fg, 512, Math.round((512 * 0.42) / w), sub), 0.8);
    b.box('flat', x0, 1.2, Z + 0.06, 0.08, 2.4, 0.1, orange, 0); b.box('flat', x, 1.89, Z + 0.06, w, 0.055, 0.08, orange, 0); b.box('flat', x + w * 0.12, 1.06, Z + 0.05, 0.05, 1.6, 0.05, '#2a2c30', 0); shine(x, ['#e6ffcc', '#ffc4a0', '#ffe0e8', '#dce8ff', '#ffc070'][i], 4.5);
  });
  b.box('gran', (A + B) / 2, 0.13, Z + 0.04, B - A, 0.26, 0.12, '#4a4a4e', 0); b.box('stone', (A + B) / 2, 2.5, Z + 0.2, B - A + 0.2, 0.2, 0.6, '#e8dab8', 0);
  const bays = 5, bw = (B - A) / bays; for (let i = 0; i < bays; i++) { b.sign(A + (i + 0.5) * bw, 3.09, Z + 0.03, bw - 0.05, 0.99, fashion(r), 0.72); b.box('flat', A + i * bw, 3.09, Z + 0.07, 0.06, 1.04, 0.08, '#22262c', 0); }
  b.box('flat', (A + B) / 2, 3.6, Z + 0.07, B - A, 0.06, 0.12, orange, 0); b.box('steel', (A + B) / 2, 2.84, Z + 0.12, B - A, 0.035, 0.04, '#aab2ba', 0); b.box('stone', (A + B) / 2, 3.73, Z + 0.18, B - A + 0.2, 0.18, 0.56, '#e8dab8', 0);
  // rohový arkýř ze skla, červený obklad
  b.box('glass', A + 0.9, 6.4, Z + 0.1, 1.8, 5.1, 0.4, '#fff', 0); for (let i = 0; i <= 3; i++) b.box('flat', A + i * 0.6, 6.4, Z + 0.33, 0.05, 5.1, 0.06, '#20242a', 0); for (const y of [4.6, 5.8, 7]) b.box('flat', A + 0.9, y, Z + 0.33, 1.8, 0.06, 0.06, '#20242a', 0);
  b.box('flat', (A + 1.8 + M) / 2, 6.4, Z + 0.04, M - A - 1.8, 5.1, 0.08, '#6a1218', 0);
  for (let y = 4.06; y < 8.8; y += 0.44) for (let x = A + 1.82; x < M - 0.2; x += 1.2) { const w = Math.min(1.18, M - x); b.box('flat', x + w / 2, y, Z + 0.08, w, 0.42, 0.12, r() < 0.3 ? '#a81d26' : '#b7252e', 0); }
  for (const y of [4.65, 6.9]) for (const x of [6.7, 8.9]) win(x, y, 1.35, 0.95, { frame: '#8697a8', ny: 1, z: Z + 0.14, lit: 0.6 });
  b.box('wall', 11.9, 4.75, Z + 0.3, 2.9, 1.7, 0.7, '#cfbd98', 3); for (let i = 0; i < 5; i++) win(10.84 + i * 0.53, 4.55, 0.5, 0.8, { frame: '#e8ecef', nx: 1, ny: 1, z: Z + 0.66, lit: 0.4 });
  for (const y of [4.7, 7]) { win(13.95, y, 0.8, 1.05, { frame: '#e8ecef', nx: 1, ny: 1 }); b.box('glass', 13.95, y - 0.4, Z + 0.3, 1, 0.5, 0.03, '#c8e0e4', 0); }

  // ── knihovna: pískovec, reliéfy na pilířích, černý arkýř
  const K0 = 14.5, K1 = 24.7, sand = '#c4b59d', bronze = '#4d3a28', pil = [14.95, 18.1, 21.25, 24.25];
  b.box('stone', (K0 + K1) / 2, 6.1, Z - 1.5, K1 - K0, 6, 3.2, sand, 3); b.box('stone', (K0 + K1) / 2, 9.2, Z - 1.35, K1 - K0 + 0.2, 0.3, 3.6, '#d0bb98', 0); b.box('flat', (K0 + K1) / 2, 1.6, Z - 0.7, K1 - K0, 3.2, 0.1, '#17120f', 0);
  for (const x of pil) {
    b.box('stone', x, 4.6, Z + 0.08, 0.72, 9.2, 0.46, '#cdbfa8', 2.2);
    b.box('stone', x, 2.05, Z + 0.35, 0.86, 1.75, 0.12, '#d9cfbd', 0); const m = b.sign(x, 2.05, Z + 0.415, 0.86, 1.75, relief(pil.indexOf(x)), 0); (m.material as THREE.MeshStandardMaterial).roughness = 0.95; m.receiveShadow = true;
  }
  for (let i = 0; i < 3; i++) {
    const a = pil[i] + 0.36, c = pil[i + 1] - 0.36, w = c - a, x = (a + c) / 2;
    b.sign(x, 1.12, Z - 0.08, w, 1.95, library(r, i === 0 ? 480 : 220 + i * 90), 0.95); b.box('glass', x, 2.6, Z - 0.1, w, 0.92, 0.06, '#cfd8e0', 0);
    for (const y of [0.1, 2.12, 3.08]) b.box('flat', x, y, Z, w, y < 1 ? 0.2 : 0.09, 0.16, bronze, 0);
    for (let k = 0; k <= (i ? 2 : 3); k++) b.box('flat', a + (k * w) / (i ? 2 : 3), 1.6, Z, 0.07, 3.05, 0.14, bronze, 0);
    b.box('stone', x, 3.24, Z + 0.14, w, 0.24, 0.4, '#d0bb98', 0); if (i !== 1) win(x, 4.35, 1.75, 1.2, { frame: '#8c4f26', nx: 4, ny: 3, lit: 0.45, sill: '#d0bb98' }); win(x, 8, 1.6, 1.1, { frame: '#8c4f26', nx: 4, ny: 3 }); shine(x, '#ffdcae', 4.5);
  }
  b.sign((pil[0] + pil[1]) / 2, 2.62, Z + 0.13, 2.1, 0.5, letters('K N I H O V N A', '#ffffff', 512, 122, true), 1.35);
  b.box('flat', 19.68, 4.5, Z + 0.62, 3.7, 1.75, 1, '#17181c', 0); for (let i = 0; i < 4; i++) b.box(i === 1 || i === 2 ? 'win' : 'glass', 18.32 + i * 0.9, 4.72, Z + 1.13, 0.82, 0.86, 0.03, '#fff', 0); for (let i = 0; i < 7; i++) b.box('flat', 18.1 + i * 0.527, 3.92, Z + 1.13, 0.4, 0.3, 0.05, '#26282e', 0);
  b.box('steel', 15.9, 0.55, Z + 0.42, 0.72, 1.1, 0.5, '#8e959b', 0); // schránka na vrácené knihy
  b.sign(15.9, 0.72, Z + 0.68, 0.6, 0.2, letters('VRACENÍ KNIH', '#20262c', 256, 86), 0.2);
  b.sign(14.95, 3.36, Z + 0.33, 0.66, 0.2, plate('KAMENICE', '#1d3f94', '#ffffff', 256, 78), 0.8);
  ground(inlay(880, 440, (c) => { c.fillStyle = '#d9d6cc'; for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) c.fillRect(x * 110, y * 110, 110, 110); }), 20.9, -0.35, 4.4, 2.2);
  ground(inlay(660, 220, (c) => { c.fillStyle = '#d9d6cc'; c.font = F(210); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('LIBRI', 330, 118, 640); }), 16.6, -0.35, 3.1, 1.05);

  // ── kavárna s předzahrádkou
  const C0 = 24.7, C1 = 30.4, cx = (C0 + C1) / 2;
  b.box('wall', cx, 3.4, Z - 1.6, C1 - C0, 6.8, 3, '#f0e2bc', 3); b.box('wall', cx, 1.6, Z, C1 - C0, 3.2, 0.12, '#b0957e', 3); b.box('stone', cx, 3.24, Z + 0.1, C1 - C0, 0.12, 0.26, '#8d705a', 0); b.box('stone', cx, 6.75, Z + 0.1, C1 - C0 + 0.1, 0.2, 0.5, '#d8c79c', 0); b.box('stone', cx, 5.6, Z + 0.02, C1 - C0 - 0.6, 0.07, 0.14, '#d8c79c', 0);
  for (const x of [cx - 1.4, cx + 1.4]) win(x, 4.4, 1.6, 1.35, { frame: '#5b3322', nx: 4, ny: 1, lit: 0.7, sill: '#a98c74' }); for (const k of [-1.9, -0.7, 0.7, 1.9]) b.box('flat', cx + k, 6.15, Z + 0.01, 0.24, 0.24, 0.08, '#2a2420', 0);
  b.sign(cx - 0.75, 1.3, Z + 0.09, 2.9, 1.65, display(r, 'cafe'), 0.95); b.box('wood', C1 - 0.95, 1.1, Z + 0.09, 1, 2.2, 0.1, '#5b3322', 1); b.box('win', C1 - 0.95, 1.45, Z + 0.15, 0.66, 1.1, 0.03, '#fff', 0);
  b.sign(cx - 0.2, 2.62, Z + 0.09, 4.5, 0.52, canvasTex(1024, 118, (c) => { c.fillStyle = '#e6cfa6'; c.fillRect(0, 0, 1024, 118); c.fillStyle = '#3a2a22'; c.font = "300 86px 'Avenir Next','Futura',system-ui,sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('U ČERNÉ KOČKY', 512, 62, 960); }), 0.85);
  b.sign(cx + 0.6, 3.02, Z + 0.17, 0.95, 0.42, canvasTex(256, 112, (c) => { c.fillStyle = '#15110f'; c.strokeStyle = '#15110f'; c.lineCap = 'round'; c.beginPath(); c.ellipse(118, 54, 62, 17, -0.05, 0, 7); c.fill(); c.beginPath(); c.arc(192, 40, 17, 0, 7); c.fill(); for (const e of [181, 201]) { c.beginPath(); c.moveTo(e - 7, 32); c.lineTo(e, 12); c.lineTo(e + 7, 30); c.fill(); } c.lineWidth = 10; for (const [x, d] of [[72, -10], [88, 8], [150, -8], [168, 12]]) { c.beginPath(); c.moveTo(x, 62); c.lineTo(x + d, 106); c.stroke(); } c.lineWidth = 8; c.beginPath(); c.moveTo(58, 50); c.quadraticCurveTo(24, 48, 14, 14); c.stroke(); }), 0);
  for (let x = C0 + 0.35; x < C1 - 1.7; x += 0.115) b.box('flat', x, 0.42, -2.42, 0.085, 0.78 + (r() - 0.5) * 0.03, 0.03, '#b5652f', 0); for (const y of [0.24, 0.62]) b.box('flat', (C0 + C1 - 1.35) / 2, y, -2.45, C1 - C0 - 2.05, 0.07, 0.03, '#94501f', 0);
  for (const x of [C0 + 1.2, C0 + 2.9]) {
    b.cyl('steel', x, 0.72, -2.86, 0.3, 0.03, '#23262b', 18); b.cyl('steel', x, 0.36, -2.86, 0.03, 0.72, '#23262b'); b.sph('bulb', x + 0.1, 0.78, -2.8, 0.025);
    for (const s of [-0.48, 0.48]) { b.box('flat', x + s, 0.45, -2.86, 0.34, 0.03, 0.34, '#1d1f24', 0); b.box('flat', x + s * 1.33, 0.72, -2.86, 0.03, 0.5, 0.34, '#1d1f24', 0); }
  }
  const px = C0 + 2.05; b.cyl('steel', px, 1.17, -2.8, 0.025, 2.34, '#d9d9d9');
  for (let i = 0; i < 8; i++) b.add('cloth', new THREE.ConeGeometry(1.3, 0.42, 2, 1, true, (i * Math.PI) / 4, Math.PI / 4).translate(px, 2.1, -2.66), i % 2 ? '#f2dfe0' : '#d57f96');
  shine(px, '#ffc27a', 3.5, 1.3);

  // ── bílý dům s průchodem na parkoviště
  const D0 = 30.4, D1 = 37, dx = (D0 + D1) / 2, g0 = 31.3, g1 = 33;
  b.box('wall', dx, 5.6, Z - 1.6, D1 - D0, 5, 3, '#e9e7e0', 3); for (const [a, c] of [[D0, g0], [g1, D1]]) b.box('gran', (a + c) / 2, 1.55, Z - 0.7, c - a, 3.1, 1.5, '#5c5254', 2); b.box('gran', (g0 + g1) / 2, 2.82, Z - 0.7, g1 - g0, 0.56, 1.5, '#5c5254', 2); b.box('gran', dx, 3.12, Z + 0.09, D1 - D0, 0.1, 0.18, '#7a6f70', 0);
  for (const x of [dx - 1.7, dx + 1.7]) { win(x, 4.55, 1.7, 1.45, { frame: '#5f2c22', nx: 3, ny: 1, lit: 0.5, sill: '#d2cfc6' }); win(x, 6.9, 1.7, 1.3, { frame: '#5f2c22', nx: 3, ny: 1 }); }
  b.box('cob', (g0 + g1) / 2, -0.04, -7.5, g1 - g0, 0.1, 8.5, '#888', 1.7); for (const x of [g0 - 0.05, g1 + 0.05]) b.box('wall', x, 1.3, -7.4, 0.1, 2.7, 6.8, '#b7ab98', 3); b.box('wall', (g0 + g1) / 2, 2.62, -7.4, g1 - g0, 0.1, 6.8, '#a59b8c', 3);
  b.sign((g0 + g1) / 2, 1.3, -9.8, 1.7, 2.6, canvasTex(256, 300, (c) => { const g = c.createLinearGradient(0, 0, 0, 300); g.addColorStop(0, '#16233c'); g.addColorStop(0.6, '#3c4c66'); g.addColorStop(1, '#2a2c33'); c.fillStyle = g; c.fillRect(0, 0, 256, 300); c.fillStyle = '#ffca80'; for (let i = 0; i < 14; i++) c.fillRect(20 + (i % 7) * 32, 90 + Math.floor(i / 7) * 34, 13, 17); for (const [x, k] of [[24, '#a8262b'], [140, '#c9ced4']] as const) { c.fillStyle = k; c.fillRect(x, 222, 92, 26); c.fillRect(x + 18, 202, 54, 24); c.fillStyle = '#ffeab0'; c.fillRect(x + 84, 228, 9, 8); } }), 0.8);
  b.sph('bulb', (g0 + g1) / 2, 2.45, -5.5, 0.07); lamps.push({ x: (g0 + g1) / 2, y: 2.2, z: -4.4, color: '#ffd9a0', power: 7, range: 6 }); b.sign((g0 + g1) / 2, 2.8, Z + 0.07, 1.25, 0.34, plate('POTRAVINY', '#c42b22', '#ffffff', 256, 70, 'průchodem vlevo'), 1);
  b.sign(35.1, 1.2, Z + 0.09, 1.9, 2.2, display(r, 'office'), 0.8); for (const x of [34.15, 35.1, 36.05]) b.box('flat', x, 1.25, Z + 0.11, 0.07, 2.4, 0.08, '#dfe3e6', 0); b.box('flat', 35.1, 2.05, Z + 0.11, 1.95, 0.06, 0.08, '#dfe3e6', 0); b.sign(34.9, 2.72, Z + 0.08, 2.9, 0.38, letters('POJIŠŤOVNA KLID', '#f4f6f8', 512, 68), 1.1);
  b.box('flat', 33.55, 1.35, Z + 0.15, 0.5, 0.72, 0.16, '#24272c', 0); shine(35, '#cfe0ff', 7);

  // ── knihkupectví: žlutý štít, nad ním balustráda a sloupy
  const E0 = 37, E1 = 43, ex = (E0 + E1) / 2, och = '#d3ab72', blue = '#24509a';
  b.box('wall', ex, 5.4, Z - 1.6, E1 - E0, 6, 3, och, 3); b.box('wall', ex, 1.35, Z - 0.7, E1 - E0, 2.7, 1.4, '#ddd8cc', 3); b.box('gran', ex, 0.24, Z + 0.03, E1 - E0, 0.48, 0.1, '#7d5240', 0);
  b.sign(ex, 2.36, Z + 0.09, 5, 0.6, canvasTex(1024, 123, (c) => { c.fillStyle = '#efa92c'; c.fillRect(0, 0, 1024, 123); c.strokeStyle = blue; c.lineWidth = 9; c.strokeRect(4, 4, 1016, 115); c.fillStyle = '#1b2458'; c.font = F(92); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('KNIHY ZA PÁR KAČEK', 512, 66, 960); }), 0.8);
  for (const [x, w] of [[ex - 1.65, 1.7], [ex + 0.05, 1.6], [ex + 1.7, 1.6]] as const) { b.sign(x, 1.2, Z + 0.04, w, 1.58, library(r, 320), 0.85); for (const k of [-1, 1]) b.box('flat', x + (k * w) / 2, 1.2, Z + 0.08, 0.07, 1.7, 0.08, blue, 0); for (const y of [0.42, 2]) b.box('flat', x, y, Z + 0.08, w, 0.06, 0.08, blue, 0); }
  b.box('flat', ex + 0.05, 0.98, Z + 0.09, 0.05, 1.95, 0.08, blue, 0); shine(ex, '#ffdca6', 6);
  b.box('stone', ex, 2.86, Z + 0.14, E1 - E0, 0.16, 0.4, '#8b7a64', 0); b.box('stone', ex, 3.47, Z + 0.2, E1 - E0 - 0.3, 0.1, 0.34, '#a8937a', 0);
  for (let k = 0; k < 5; k++) { const x = E0 + 0.55 + k * 1.225; b.box('stone', x, 3.18, Z + 0.18, 0.34, 0.6, 0.34, '#c99a62', 0); b.cyl('stone', x, 4.5, Z + 0.2, 0.12, 2, '#eee6d6', 14, 0.105); b.cyl('stone', x, 3.58, Z + 0.2, 0.17, 0.14, '#eee6d6', 14); b.box('stone', x, 5.55, Z + 0.2, 0.34, 0.16, 0.34, '#eee6d6', 0);
    if (k < 4) { for (let q = 0; q < 5; q++) { b.cyl('stone', x + 0.29 + q * 0.16, 3.18, Z + 0.22, 0.032, 0.46, '#d8c6a8', 8, 0.032); b.sph('stone', x + 0.29 + q * 0.16, 3.12, Z + 0.22, 0.055, '#d8c6a8', 1.3); } win(x + 0.61, 4.5, 0.72, 1.75, { frame: '#ece5d6', nx: 2, ny: 2, lit: 0.45 }); } }
  b.box('stone', ex, 5.75, Z + 0.24, E1 - E0, 0.22, 0.5, '#d9bd92', 0); for (let k = 0; k < 4; k++) win(E0 + 1.16 + k * 1.225, 7, 0.75, 1.3, { frame: '#ece5d6' });

  // ── hnědý dům se secesním portálem a bistrem
  const H0 = 43, H1 = 47.2, br = '#a08a72', ax = 44;
  b.box('wall', (H0 + H1) / 2, 4.2, Z - 1.6, H1 - H0, 8.4, 3, br, 3); b.box('wood', ax, 1.2, Z + 0.03, 1.15, 2.4, 0.08, '#4c2c1e', 1); b.box('win', ax, 2.5, Z + 0.05, 0.98, 0.3, 0.05, '#cfa878', 0);
  b.add('stone', new THREE.TorusGeometry(0.72, 0.13, 10, 26, Math.PI).translate(ax, 2.35, Z + 0.1), '#c4b193'); for (const k of [-1, 1]) { b.box('stone', ax + k * 0.72, 1.18, Z + 0.1, 0.26, 2.36, 0.26, '#c4b193', 0); for (let q = 0; q < 7; q++) b.sph('stone', ax + k * 0.72, 0.5 + q * 0.3, Z + 0.24, 0.06, '#d6c6aa'); }
  for (let q = 0; q < 9; q++) { const a = (q + 0.5) * Math.PI / 9; b.sph('stone', ax + Math.cos(a) * 0.72, 2.35 + Math.sin(a) * 0.72, Z + 0.24, 0.06, '#d6c6aa'); } b.sph('stone', ax, 3.17, Z + 0.16, 0.13, '#d6c6aa', 1.2);
  b.sign(46, 1.22, Z + 0.04, 1.95, 1.7, display(r, 'grill'), 0.72); b.sign(46, 2.72, Z + 0.1, 1.95, 0.46, plate('BISTRO U VĚŽE', '#1d1b1c', '#ffcf5a', 512, 120), 0.95);
  for (let i = 0; i < 8; i++) b.add('cloth', new THREE.BoxGeometry(0.25, 0.025, 0.75).rotateX(0.42).translate(45.13 + i * 0.25, 2.28, Z + 0.36), i % 2 ? '#e9dfd0' : '#c2452c'); shine(46, '#ffb672', 5);
  for (const x of [44, 46]) { win(x, 4.55, 1.15, 1.5, { frame: '#e9e4d8', nx: 3, ny: 2, lit: 0.6, sill: '#c4b193' }); b.box('stone', x, 5.45, Z + 0.1, 1.5, 0.14, 0.24, '#c4b193', 0); win(x, 6.9, 1.1, 1.3, { frame: '#e9e4d8' }); }

  // ── pasáž: oblý arkýř nad vchodem, kruhy v dlažbě
  const P0 = 47.2, P1 = 54.2, pc = 50.7, cream = '#ece0c4';
  b.box('wall', pc, 6, Z - 1.6, P1 - P0, 6.4, 3, cream, 3); for (const k of [-1, 1]) b.box('flat', pc + k * 2.5, 1.4, Z - 0.6, 2, 2.8, 1.2, '#2a2826', 0);
  b.sign(pc, 1.36, Z - 1.35, 3, 2.75, canvasTex(512, 470, (c) => { const g = c.createLinearGradient(0, 0, 0, 470); g.addColorStop(0, '#f3dcae'); g.addColorStop(1, '#8d6a48'); c.fillStyle = g; c.fillRect(0, 0, 512, 470); for (let i = 0; i < 5; i++) { const k = 1 - i * 0.17; c.fillStyle = ['#c98f56', '#e0c08c', '#b97f50', '#e8cc9c', '#6d5a4c'][i]; c.fillRect(256 - 256 * k, 235 - 200 * k, 512 * k, 400 * k); c.fillStyle = '#fff4d4'; c.fillRect(256 - 60 * k, 235 - 200 * k, 120 * k, 9 * k); for (const e of [-1, 1]) { c.fillStyle = e < 0 ? '#9fc4d8' : '#e8b0a0'; c.fillRect(256 + e * 215 * k - 26 * k, 235 - 90 * k, 52 * k, 190 * k); } } }), 0.85);
  for (const k of [-1, 1]) { b.box('flat', pc + k * 1.42, 1.4, Z - 0.5, 0.12, 2.8, 1.6, '#e6e1d4', 0); b.cyl('stone', pc + k * 1.55, 1.4, Z + 0.02, 0.19, 2.8, '#eee9dc', 18); b.box('flat', pc + k * 0.5, 1.25, Z - 1.1, 0.05, 2.5, 0.05, '#3a3632', 0); }
  b.sign(pc - 2.58, 1.28, Z + 0.04, 1.72, 1.75, fashion(r), 0.78); b.sign(pc + 2.58, 1.28, Z + 0.04, 1.72, 1.75, display(r, 'scent'), 0.74);
  b.sign(pc - 2.58, 2.4, Z + 0.06, 1.72, 0.38, plate('MÓDA VĚRA', '#2a2f5c', '#ffffff', 512, 112), 0.85); b.sign(pc + 2.58, 2.4, Z + 0.06, 1.72, 0.38, plate('DROGERIE', '#1c1a1c', '#f0d9c0', 512, 112), 0.85);
  for (const k of [-1, 1]) { b.box('gran', pc + k * 2.58, 0.2, Z + 0.05, 1.86, 0.4, 0.12, '#565254', 0); b.box('stone', pc + k * 2.5, 2.8, Z + 0.24, 2, 0.32, 0.7, '#e3dccb', 0); shine(pc + k * 2.5, k < 0 ? '#e4ecff' : '#ffe2e8', 4.5); }
  b.box('cob', pc, -0.05, Z - 0.9, 3.2, 0.1, 2, '#c8b8a4', 1.7);
  const half = (rad: number, y: number, h: number, id: string, tint: string) => b.add(id, new THREE.CylinderGeometry(rad, rad, h, 28, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 0.55).translate(pc, y, Z), tint);
  half(1.55, 3.1, 0.8, 'wall', cream); half(1.6, 3.53, 0.08, 'stone', '#d9ccb0'); half(1.46, 4.1, 1.1, 'glass', '#ffffff'); half(1.6, 4.68, 0.08, 'stone', '#d9ccb0'); half(1.55, 5.3, 1.2, 'wall', cream); half(1.46, 6.45, 1.1, 'glass', '#ffffff'); half(1.55, 7.5, 1, 'wall', cream);
  for (let i = 0; i <= 6; i++) { const a = (i * Math.PI) / 6; for (const y of [4.1, 6.45]) b.box(i > 0 && i < 6 ? 'flat' : 'stone', pc + Math.cos(a) * 1.5, y, Z + Math.sin(a) * 0.83, 0.07, 1.1, 0.07, '#efe9da', 0); }
  b.sign(pc, 3.02, Z + 0.93, 2, 0.46, letters('PASÁŽ', '#b06a12', 512, 118), 0.9); b.sph('bulb', pc, 2.62, Z - 0.3, 0.07); lamps.push({ x: pc, y: 2.3, z: -2.3, color: '#ffdca4', power: 7, range: 6 });
  for (const x of [48.1, 53.3]) for (const y of [4.1, 6.45]) win(x, y, 1.15, 1.05, { frame: '#efe9da', nx: 3, ny: 1, lit: 0.6, sill: '#d9ccb0' });
  ground(inlay(520, 260, (c) => { c.strokeStyle = '#d9d6cc'; for (const k of [250, 185, 120]) { c.lineWidth = 26; c.beginPath(); c.ellipse(260, 10, k, k * 0.86, 0, 0, Math.PI); c.stroke(); } c.fillStyle = '#d9d6cc'; c.beginPath(); c.arc(260, 10, 56, 0, Math.PI); c.fill(); }), pc, -2.12, 3.9, 1.95);

  // ── herna
  const N0 = 54.2, N1 = 58.2, nx = (N0 + N1) / 2;
  b.box('wall', nx, 4.4, Z - 1.6, N1 - N0, 8.8, 3, '#cbc4be', 3); b.box('stone', nx, 2.98, Z + 0.12, N1 - N0, 0.12, 0.3, '#8d8378', 0);
  b.sign(nx, 2.55, Z + 0.06, N1 - N0 - 0.2, 0.62, canvasTex(1024, 167, (c) => { c.fillStyle = '#b8ab98'; c.fillRect(0, 0, 1024, 167); for (let i = 0; i < 60; i++) { c.fillStyle = 'rgba(40,34,28,.08)'; c.fillRect(r() * 1024, 0, 3 + r() * 8, 40 + r() * 100); } c.fillStyle = '#2c3878'; c.font = F(112); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('HERNA ČTYŘLÍSTEK', 512, 88, 960); }), 0.75);
  const clover = (x: number) => b.sign(x, 1.22, Z + 0.05, 1.2, 1.7, canvasTex(256, 362, (c) => { const g = c.createLinearGradient(0, 0, 0, 362); g.addColorStop(0, '#cfe6da'); g.addColorStop(0.72, '#a9cdb8'); g.addColorStop(0.73, '#c79a3a'); g.addColorStop(1, '#8a6420'); c.fillStyle = g; c.fillRect(0, 0, 256, 362); c.fillStyle = '#3c7a48'; for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + 0.78; c.beginPath(); c.arc(128 + Math.cos(a) * 36, 130 + Math.sin(a) * 36, 34, 0, 7); c.fill(); } c.fillRect(124, 150, 8, 110); }), 0.85);
  clover(nx - 1.25); clover(nx + 1.25); b.box('flat', nx, 1.1, Z + 0.03, 1.05, 2.2, 0.06, '#1b1a22', 0); b.sign(nx, 1.15, Z + 0.08, 0.78, 1.8, neon('24', '#b06aff', 128, 256), 1.1);
  for (const k of [-1, 1]) b.sign(nx + k * 0.59, 1.2, Z + 0.09, 0.16, 1.7, canvasTex(40, 400, (c) => { c.fillStyle = '#e2bb4a'; c.fillRect(0, 0, 40, 400); c.fillStyle = '#1c2458'; c.font = F(42); c.textAlign = 'center'; [...'NONSTOP'].forEach((q, i) => c.fillText(q, 20, 48 + i * 54)); }), 0.85);
  shine(nx, '#c8a0ff', 6); lamps[lamps.length - 1].flick = 1; for (const x of [nx - 1.1, nx + 1.1]) { win(x, 4.4, 1, 1.35, { frame: '#f0ece4', nx: 3, ny: 1, lit: 0.4 }); win(x, 6.8, 1, 1.35, { frame: '#f0ece4', nx: 3, ny: 1 }); }
  b.add('flat', new THREE.SphereGeometry(0.3, 16, 8, 0, 7, 0, 0.9).rotateX(1.3).translate(nx, 4.1, Z + 0.12), '#8f9296'); b.cyl('steel', nx, 3.95, Z + 0.1, 0.015, 0.5, '#8a8f94');

  // ── šedé nároží s cihlovou hranou, za ním kruhový objezd
  const R0 = 58.2, R1 = 61;
  b.box('wall', (R0 + R1) / 2, 4.6, Z - 1.6, R1 - R0, 9.2, 3, '#8f8d86', 3); b.surf('brick', TEX.brick()); b.box('brick', R1 - 0.16, 4.6, Z - 1.55, 0.4, 9.2, 3.2, '#d88a62', 1.6);
  b.sign(59.45, 1.25, Z + 0.05, 2.15, 1.9, fashion(r), 0.8); b.sign(59.45, 2.5, Z + 0.08, 2.3, 0.5, canvasTex(512, 111, (c) => { c.fillStyle = '#17181c'; c.fillRect(0, 0, 512, 111); c.fillStyle = '#c8322c'; c.fillRect(20, 52, 90, 8); c.fillStyle = '#fff'; c.font = F(84); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('NA ROHU', 310, 60, 370); }), 0.95);
  for (const x of [R0 + 0.1, 59.45, 60.55]) b.box('flat', x, 1.25, Z + 0.09, 0.06, 2, 0.06, '#3a3d42', 0); shine(59.4, '#e8ecff', 5); for (const y of [4.3, 6.8]) win(59.5, y, 1.3, 1.5, { frame: '#e6e4de', nx: 2, ny: 2, lit: 0.6, sill: '#a7a59d' });
  b.surf('road', TEX.asphalt()); b.box('road', 82, -0.05, -14.5, 42.2, 0.1, 22.4, '#9298a0', 3); b.box('stone', 82, 0.03, -3.5, 42, 0.14, 0.24, '#b5b0a5', 0);
  const gx = 68, gz = -15; b.cyl('stone', gx, 0.1, gz, 4.6, 0.24, '#b9b3a6', 40); b.cyl('cloth', gx, 0.22, gz, 4.3, 0.24, '#2f5230', 40, 3.9); b.cyl('cloth', gx, 0.4, gz, 2.2, 0.24, '#35603a', 30, 1.7);
  for (let i = 0; i < 150; i++) { const a = r() * 6.28, q = 1.9 + r() * 1.9; b.add('cloth', new THREE.IcosahedronGeometry(0.09 + r() * 0.05, 0).translate(gx + Math.cos(a) * q, 0.42 + r() * 0.08, gz + Math.sin(a) * q), ['#c8342c', '#e6c23a', '#e8e2d6', '#b8468a'][i % 4]); }
  for (let i = 0; i < 40; i++) { const x = 58 + i * 1.15 + r() * 0.6; b.add('cloth', new THREE.IcosahedronGeometry(1.2 + r() * 0.9, 1).translate(x, 1.5 + r() * 1.6, -30 - r() * 4), ['#1f3326', '#2a4430', '#24382c'][i % 3]); }
  for (const [x, z] of [[65.5, -9], [73, -23], [82, -10]]) { b.cyl('steel', x, 2.6, z, 0.06, 5.2, '#59626a'); b.box('steel', x - 0.6, 5.2, z, 1.3, 0.05, 0.08, '#59626a', 0); b.box('bulb', x - 1.1, 5.16, z, 0.4, 0.05, 0.14, '#fff', 0); halo(b, x - 1.1, 5.1, z, 3, '#ffc98a'); }
  b.cyl('steel', 63.6, 1.5, -5.6, 0.035, 3, '#9aa0a6'); b.add('flat', new THREE.CylinderGeometry(0.42, 0.42, 0.03, 3).rotateX(Math.PI / 2).translate(63.6, 2.85, -5.56), '#c62a26'); b.add('flat', new THREE.CylinderGeometry(0.27, 0.27, 0.03, 3).rotateX(Math.PI / 2).translate(63.6, 2.85, -5.54), '#f4f1ea');
  b.add('flat', new THREE.CylinderGeometry(0.34, 0.34, 0.03, 24).rotateX(Math.PI / 2).translate(63.6, 2.12, -5.56), '#2453a8'); for (let i = 0; i < 3; i++) { const a = i * 2.09 + 0.5; b.box('flat', 63.6 + Math.cos(a) * 0.17, 2.12 + Math.sin(a) * 0.17, -5.53, 0.2, 0.05, 0.02, '#fff', 0, 0, a + 1.57); }
  for (let i = 0; i < 6; i++) { const z = -2.6 - i * 0.02, x = 61.5 + i * 1.3; b.cyl('steel', x, 0.45, z, 0.06, 0.9, '#22282c', 12); b.sph('steel', x, 0.92, z, 0.07, '#22282c'); }
  // velký kornout před nárožím
  b.cyl('flat', 60.6, 0.06, -2.62, 0.2, 0.12, '#33363a', 18); b.cyl('flat', 60.6, 0.62, -2.62, 0.07, 1, '#d29a4e', 18, 0.21); for (const [y, q] of [[1.16, 0.23], [1.34, 0.18], [1.49, 0.12], [1.6, 0.06]]) b.sph('flat', 60.6, y, -2.62, q, '#3b2620', 0.75);
  const parked = car('#b9bec4'); parked.position.set(66.5, 0, -25); parked.rotation.y = 0.25; const cars = [car('#a8282c'), car('#2c57a0')]; b.group.add(parked, ...cars);

  // ── mobiliář: rámy v dlažbě, lampy s muškáty, koše, stojany
  const frame = inlay(440, 180, (c) => { c.strokeStyle = '#d9d6cc'; c.lineWidth = 26; c.beginPath(); c.moveTo(70, 18); c.lineTo(422, 18); c.lineTo(370, 162); c.lineTo(18, 162); c.closePath(); c.stroke(); });
  for (let x = -6; x < 60; x += 2.35) if (Math.abs(x - pc) > 2.4) ground(frame, x, -2.05, 2.15, 0.88);
  for (const x of [3.75, 12.9, 24.6, 30.75, 36.95, 43, 54.75, 58.2]) {
    b.cyl('steel', x, 1.9, -2.42, 0.045, 3.8, '#1f2a2c'); b.cyl('steel', x, 0.25, -2.42, 0.1, 0.5, '#1f2a2c', 12, 0.075); b.cyl('steel', x, 0.55, -2.42, 0.075, 0.1, '#1f2a2c');
    b.tube('steel', new THREE.Vector3(x, 3.75, -2.42), new THREE.Vector3(x, 3.82, -1.7), -0.3, 0.025, '#1f2a2c'); b.cyl('steel', x, 3.76, -1.7, 0.23, 0.12, '#1f2a2c', 18, 0.08); b.sph('bulb', x, 3.68, -1.7, 0.1); halo(b, x, 3.66, -1.65, 1.9, '#ffc98a'); cone(b, x, 3.68, -1.7, 1.7, '#ffcf96', 0.05);
    lamps.push({ x, y: 3.45, z: -1.3, color: '#ffcb8c', power: 15, range: 8.5 });
    for (let i = 0; i < 120; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * 0.36, y = 2.72 + r() * 0.36 - q * 0.35, f = r() < 0.42; b.add('cloth', new THREE.IcosahedronGeometry(f ? 0.032 : 0.06, 0).translate(x + Math.cos(a) * q, y, -2.42 + Math.sin(a) * q), f ? '#c4281f' : ['#22401f', '#2e5528', '#1b341b'][i % 3]); }
  }
  for (const x of [3.2, 14.2, 23.9, 38, 45, 57.6]) { b.cyl('steel', x, 0.55, -2.5, 0.15, 0.5, '#22272b', 14, 0.17); b.cyl('steel', x, 0.18, -2.5, 0.03, 0.36, '#22272b'); }
  for (const x of [47.6, 53.8]) { // stromky v záhonu před pasáží
    b.box('stone', x, 0.16, -2.72, 1.1, 0.32, 0.6, '#a39c8f', 0); b.cyl('wood', x, 1.8, -2.72, 0.055, 3.2, '#4a382a', 8, 0.035);
    for (let i = 0; i < 150; i++) { const a = r() * 6.28, u = r() * 2 - 1, k = 0.55 + r() * 0.45, q = Math.sqrt(1 - u * u) * 0.72 * k, y = 3.75 + u * 0.72 * k; b.add('cloth', new THREE.IcosahedronGeometry(0.09 + r() * 0.06, 0).translate(x + Math.cos(a) * q, y, -2.75 + Math.sin(a) * q * 0.6), ['#2d5129', '#3a6432', '#24431f'][i % 3]); }
    for (let i = 0; i < 16; i++) b.add('cloth', new THREE.IcosahedronGeometry(0.1, 0).translate(x + (r() - 0.5) * 0.9, 0.38, -2.72 + (r() - 0.5) * 0.4), i % 3 ? '#2d5129' : '#8a5a9a');
  }
  board(41.9, '#1b2458', 'KNIHY', 'od 20 Kč'); board(55.1, '#2a1b2e', 'BAR', 'pivo 39');
  board(7.2, '#1e3b2a', 'AKCE', 'rohlíky'); board(19.4, '#17301f', 'ČTENÍ', 've čtvrtek'); board(30, '#1b1b1e', 'KÁVA', 'a štrúdl');
  for (const x of [22.7]) { for (let i = 0; i < 4; i++) b.box('flat', x, 0.46, -2.75 + i * 0.11, 1.5, 0.03, 0.08, '#22262c', 0); for (let i = 0; i < 3; i++) b.box('flat', x, 0.58 + i * 0.12, -2.84 - i * 0.03, 1.5, 0.08, 0.03, '#22262c', 0); for (const s of [-0.66, 0.66]) b.box('stone', x + s, 0.22, -2.62, 0.12, 0.44, 0.44, '#a9a294', 0); }
  for (let i = 0; i < 8; i++) junk.push({ kind: 'can', x: 5 + i * 7 + r() * 2, y: 0.1, z: -1.6 + r() * 3 });

  const dome = skyDome([[0, '#070b1c'], [0.45, '#142044'], [0.7, '#33406c'], [1, '#7a5c70']], undefined, 170); b.group.add(dome);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(L + 40, 9).rotateX(-Math.PI / 2).translate(L / 2, 0, 1.2)); floorUV(floor, 1.45);
  return {
    group: b.done(), lamps, junk, floor, back: -2.3, rain: false, water: '#d8cbb8', motes: '#ffdcae',
    key: { dir: new THREE.Vector3(-0.35, 1, 0.6), color: '#e6dcd6', power: 1.55 }, rim: { dir: new THREE.Vector3(0.6, 0.55, -1), color: '#7f9cff', power: 1.9 },
    hemi: { sky: '#6c7480', ground: '#3b3633', power: 1.05 }, fog: { color: '#1a2340', near: 16, far: 70 }, exposure: 1.12, bloom: 0.42, wet: 0.7, grade: { lift: '#070a16', gain: '#fff6ea', sat: 1.1 },
    env: envScene('#101a38', '#38405c', '#1b1a1c', [['#ffcf96', 9, [-6, 9, 0], [4, 0.4, 1]], ['#ffcf96', 9, [6, 9, 0], [4, 0.4, 1]], ['#ffb265', 4, [0, 2, -15], [14, 3, 0.4]], ['#7fa4ff', 3, [14, 4, -6], [0.4, 5, 5]]]), envPower: 0.78,
    update(t, _dt, cam) { dome.position.x = cam; cars.forEach((c, i) => { const k = ((t * (i ? 5.2 : 6) + i * 37) % 74) / 74; c.position.set(i ? 98 - k * 48 : 50 + k * 48, 0, i ? -7.4 : -21.5); c.rotation.y = i ? Math.PI : 0; }); },
    dispose: disposer(b.group),
  };
}
