// 3. čtvrť: Horní náměstí v Olomouci. Vlevo měšťanské domy, pak otevřené náměstí se sloupem Nejsvětější Trojice
// a Arionovou kašnou, na konci radnice s orlojem. Velké stavby jsou zmenšené, u sloupu a orloje se kamera zvedne.
// Názvy obchodů jsou vymyšlené.
import * as THREE from 'three';
import { Builder, disposer, envScene, floorUV, halo, plate, rng, skyDome, type Junk, type Lamp, type World } from './world.ts';
import { display, kit, letters, library } from './kamenice.ts';
import { TEX, canvasTex } from './textures.ts';

const Z = -3.3, ZO = -4.2; // líc domů a radnice
const OX = 55.5, OY = 0.45, OW = 2.9, OH = 6.1; // výklenek orloje: střed, pata, šířka, výška
const PX = 300; // bodů mozaiky na metr
type C = CanvasRenderingContext2D;
const V2 = (p: number[][]) => p.map(([a, c]) => new THREE.Vector2(a, c));
const bump = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

/** Obrys lomeného oblouku: šířka w, pata oblouku s, vrchol h. */
const arch = (p: THREE.Shape | THREE.Path, x: number, w: number, y: number, s: number, h: number) => { p.moveTo(x - w / 2, y); p.lineTo(x - w / 2, s); p.bezierCurveTo(x - w / 2, s + (h - s) * 0.62, x - w * 0.24, h - (h - s) * 0.1, x, h); p.bezierCurveTo(x + w * 0.24, h - (h - s) * 0.1, x + w / 2, s + (h - s) * 0.62, x + w / 2, s); p.lineTo(x + w / 2, y); p.closePath(); return p; };

/** Rám oblouku: vnější obrys w×h, uvnitř výřez o t užší. */
const frame = (w: number, s: number, h: number, W: number, H: number) => { const o = arch(new THREE.Shape(), 0, W, 0, s, H).getPoints(14), i = arch(new THREE.Path(), 0, w, 0, s, h).getPoints(14); if (o[0].equals(o[o.length - 1])) o.pop(); if (i[0].equals(i[i.length - 1])) i.pop(); return new THREE.Shape([...o, ...i.reverse()]); };
/** Mozaika: zlatý podklad, jízda králů, průvod dívek, dělník a chemik. */
const mosaic = () => canvasTex(OW * PX, OH * PX, (c) => {
  const W = OW * PX, H = OH * PX, r = rng(77), m = W / 2;
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#a87a34'); g.addColorStop(0.5, '#c4984c'); g.addColorStop(1, '#a67b3c'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.lineCap = c.lineJoin = 'round';
  const oval = (x: number, y: number, a: number, b: number, f: string, rot = 0) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, a, b, rot, 0, 7); c.fill(); };
  const line = (w: number, f: string, ...p: number[]) => { c.strokeStyle = f; c.lineWidth = w; c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
  const poly = (f: string, ...p: number[]) => { c.fillStyle = f; c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill(); c.strokeStyle = 'rgba(40,26,18,.6)'; c.lineWidth = 3; c.stroke(); };
  // medailony měsíců po obvodu
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const y = 330 + i * 235, x = m + s * (W / 2 - 34); oval(x, y, 27, 62, '#3f5f48'); c.strokeStyle = '#7a2f22'; c.lineWidth = 6; c.stroke(); oval(x, y - 22, 9, 11, '#dcb48c'); poly(['#b8452f', '#d9c27a', '#4f7fa0'][(i + (s > 0 ? 1 : 0)) % 3], x - 13, y + 40, x - 8, y - 8, x + 8, y - 8, x + 13, y + 40); }
  // jízda králů
  const horse = (x: number, y: number, k: number, coat: string, robe: string) => {
    for (const [a, q] of [[-62, -14], [-44, 8], [44, -10], [60, 14]]) line(15 * k, coat, x + a * k, y + 20 * k, x + (a + q * 0.4) * k, y + 62 * k, x + (a + q) * k, y + 104 * k);
    oval(x, y, 86 * k, 38 * k, coat); line(34 * k, coat, x + 66 * k, y - 8 * k, x + 104 * k, y - 66 * k); oval(x + 122 * k, y - 66 * k, 31 * k, 15 * k, coat, 0.5); line(13 * k, '#7c5a30', x - 80 * k, y - 8 * k, x - 112 * k, y + 50 * k); line(12 * k, '#7c5a30', x + 58 * k, y - 34 * k, x + 90 * k, y - 82 * k);
    poly(robe, x - 58 * k, y - 26 * k, x + 38 * k, y - 26 * k, x + 32 * k, y + 32 * k, x - 50 * k, y + 32 * k); for (let i = 0; i < 6; i++) oval(x - 46 * k + i * 16 * k, y + 22 * k, 5 * k, 5 * k, '#f0dca0');
    poly(robe, x - 26 * k, y - 26 * k, x - 20 * k, y - 104 * k, x + 20 * k, y - 104 * k, x + 24 * k, y - 26 * k); line(14 * k, robe, x + 14 * k, y - 92 * k, x + 48 * k, y - 58 * k); line(14 * k, robe, x - 14 * k, y - 92 * k, x - 42 * k, y - 130 * k); oval(x, y - 126 * k, 15 * k, 18 * k, '#dcb48c'); poly('#e8c860', x - 17 * k, y - 138 * k, x - 14 * k, y - 160 * k, x, y - 146 * k, x + 14 * k, y - 160 * k, x + 17 * k, y - 138 * k); for (let i = 0; i < 5; i++) line(5 * k, ['#b8322a', '#f0e6d0', '#3f6a94'][i % 3], x, y - 140 * k, x - (20 + i * 9) * k, y - (92 - i * 13) * k);
  };
  horse(m + 105, 480, 1.05, '#e8ded0', '#a8483c'); horse(m - 165, 540, 0.62, '#8a5a3a', '#4f6f8a');
  poly('#54708c', m - 218, 600, m - 196, 402, m - 142, 402, m - 120, 600); oval(m - 169, 370, 19, 23, '#dcb48c'); poly('#b8322a', m - 190, 356, m - 186, 330, m - 152, 330, m - 148, 356); line(17, '#54708c', m - 150, 420, m - 98, 350); line(7, '#7a4a28', m - 98, 420, m - 98, 262); poly('#b8322a', m - 98, 262, m - 28, 280, m - 98, 306);
  // průvod dívek
  c.fillStyle = 'rgba(90,60,28,.5)'; c.fillRect(66, 622, W - 132, 6); c.fillRect(66, 868, W - 132, 6);
  for (let i = 0; i < 9; i++) { const x = 112 + i * 81, y = 700 + (i % 2) * 6, f = ['#c8ccd0', '#b86a5a', '#dcd4c0', '#7f98ac'][i % 4]; poly(f, x - 38, y + 152, x - 13, y + 52, x + 13, y + 52, x + 38, y + 152); poly('#e9e2d2', x - 17, y + 56, x - 21, y + 18, x + 21, y + 18, x + 17, y + 56); poly('#8c3a34', x - 15, y + 128, x - 9, y + 58, x + 9, y + 58, x + 15, y + 128); oval(x, y, 13, 16, '#dcb48c'); oval(x, y - 9, 16, 11, ['#b8322a', '#e8dcc0'][i % 2]); line(9, '#e9e2d2', x + 18, y + 26, x + 42, y + 48, x + 63, y + 26); }
  line(7, '#a8322a', 270, 662, 350, 646, 435, 664, 520, 646, 600, 662);
  // dělník s klíčem a chemik s baňkou
  const man = (x: number, coat: string, s: number, long: boolean) => { const y = 1428; poly('#3e4650', x - 34, y + 300, x - 30, y + 140, x + 30, y + 140, x + 34, y + 300, x + 6, y + 300, x, y + 176, x - 8, y + 300); poly(coat, x - 42, y + (long ? 230 : 156), x - 40, y + 48, x - 14, y + 34, x + 14, y + 34, x + 40, y + 48, x + 42, y + (long ? 230 : 156)); line(3, 'rgba(30,24,20,.6)', x, y + 40, x, y + 150); line(23, coat, x + s * 36, y + 62, x + s * 58, y + 116, x + s * 34, y + (long ? 30 : 156)); line(23, coat, x - s * 36, y + 62, x - s * 50, y + 150); oval(x, y, 21, 27, '#d8a880'); oval(x, y - 15, 23, 15, long ? '#5a3c28' : '#3c4a58'); oval(x - 7, y + 2, 2.5, 3, '#2a1c16'); oval(x + 8, y + 2, 2.5, 3, '#2a1c16'); };
  man(158, '#557390', 1, false); line(11, '#c8ccd0', 196, 1610, 170, 1690); c.strokeStyle = '#c8ccd0'; c.lineWidth = 9; c.beginPath(); c.arc(198, 1594, 15, 1.9, 7.4); c.stroke();
  man(W - 158, '#c9886c', -1, true); oval(W - 196, 1420, 18, 20, '#8cc8b8'); c.fillStyle = '#8cc8b8'; c.fillRect(W - 201, 1382, 10, 30);
  for (const x of [158, W - 158]) { c.strokeStyle = '#6a3020'; c.lineWidth = 7; c.beginPath(); c.arc(x, 1772, 42, 0, 7); c.stroke(); for (let i = 0; i < 6; i++) { const a = i * 1.047; line(5, '#6a3020', x, 1772, x + Math.cos(a) * 42, 1772 + Math.sin(a) * 42); } }
  // jednotlivé kostky skla
  for (let i = 0; i < 15000; i++) { c.fillStyle = r() < 0.5 ? `rgba(255,226,150,${0.06 + r() * 0.2})` : `rgba(50,28,12,${0.05 + r() * 0.17})`; c.fillRect(Math.floor(r() * W / 8) * 8, Math.floor(r() * H / 8) * 8, 7, 7); }
  c.fillStyle = 'rgba(50,30,14,.13)'; for (let x = 0; x < W; x += 8) c.fillRect(x, 0, 1, H); for (let y = 0; y < H; y += 8) c.fillRect(0, y, W, 1);
});
const ring = (c: C, r0: number, f: string, w = 0) => { c.beginPath(); c.arc(256, 256, r0, 0, 7); if (w) { c.strokeStyle = f; c.lineWidth = w; c.stroke(); } else { c.fillStyle = f; c.fill(); } };
const ticks = (c: C, n: number, a: number, z: number, w: number, f: string) => { c.strokeStyle = f; c.lineWidth = w; for (let i = 0; i < n; i++) { const q = (i * Math.PI * 2) / n; c.beginPath(); c.moveTo(256 + Math.sin(q) * a, 256 - Math.cos(q) * a); c.lineTo(256 + Math.sin(q) * z, 256 - Math.cos(q) * z); c.stroke(); } };
/** Hlavní ciferník: dvanáct znamení kolem Slunce. */
const zodiac = () => canvasTex(512, 512, (c) => {
  ring(c, 254, '#d9d5c4'); ring(c, 236, '#4a5248', 5); ticks(c, 72, 240, 252, 3, '#3c4038');
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, x = 256 + Math.sin(a) * 178, y = 256 - Math.cos(a) * 178; c.fillStyle = i % 2 ? '#5c7a5c' : '#8a7a44'; c.beginPath(); c.arc(x, y, 42, 0, 7); c.fill(); c.strokeStyle = '#d8b04a'; c.lineWidth = 5; c.stroke(); c.fillStyle = '#f0e2b4'; c.beginPath(); c.ellipse(x, y + 7, 13, 20, a, 0, 7); c.fill(); c.beginPath(); c.arc(x + (i % 3) * 5 - 5, y - 17, 9, 0, 7); c.fill(); }
  ring(c, 122, '#c8a24a', 4); ring(c, 88, '#9a8a50', 3); ring(c, 54, '#9a8a50', 3); ticks(c, 24, 100, 120, 4, '#9a7a34');
  for (const [d, a, k, f] of [[122, 0.8, 11, '#b8522a'], [88, 2.6, 9, '#4a7a9a'], [54, 4.4, 7, '#c8ccd0'], [122, 3.7, 14, '#d8a040'], [88, 5.6, 8, '#6a8a5a']] as const) { c.fillStyle = f; c.beginPath(); c.arc(256 + Math.sin(a) * d, 256 - Math.cos(a) * d, k, 0, 7); c.fill(); }
  c.fillStyle = '#e8b030'; c.beginPath(); for (let i = 0; i < 32; i++) { const a = (i * Math.PI) / 16, q = i % 2 ? 18 : 40; c.lineTo(256 + Math.sin(a) * q, 256 - Math.cos(a) * q); } c.fill();
});
/** Kalendář: měděnka, soustředné kruhy dnů a čtyřlist uprostřed. */
const calendar = () => canvasTex(512, 512, (c) => {
  ring(c, 254, '#6f9484'); ring(c, 244, '#2c4a40', 4); ticks(c, 122, 206, 240, 2, '#24423a'); ring(c, 202, '#dfe6d4', 3); ticks(c, 61, 172, 198, 3, '#dfe6d4'); ring(c, 166, '#2c4a40', 5); ring(c, 162, '#8fb3a2');
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, x = 256 + Math.sin(a) * 72, y = 256 - Math.cos(a) * 72; c.fillStyle = '#c4d6c4'; c.beginPath(); c.arc(x, y, 56, 0, 7); c.fill(); c.strokeStyle = '#4a7264'; c.lineWidth = 7; c.stroke(); c.fillStyle = '#5a8474'; c.beginPath(); c.arc(x, y, 22, 0, 7); c.fill(); }
  ring(c, 40, '#dcc070'); ring(c, 40, '#4a7264', 6); ticks(c, 8, 10, 32, 6, '#7a5a24');
});
const dial = (kind: number) => canvasTex(512, 512, (c) => {
  if (kind === 3) { ring(c, 254, '#173a9a'); const r = rng(8); for (let i = 0; i < 90; i++) { const a = r() * 7, q = Math.sqrt(r()) * 225; c.fillStyle = `rgba(255,240,190,${0.4 + r() * 0.6})`; c.beginPath(); c.arc(256 + Math.cos(a) * q, 256 + Math.sin(a) * q, 2 + r() * 5, 0, 7); c.fill(); } ring(c, 236, '#d8c070', 7); c.strokeStyle = '#d8c070'; c.lineWidth = 5; c.beginPath(); c.ellipse(276, 236, 150, 120, 0.5, 0, 7); c.stroke(); return; }
  ring(c, 254, '#eae6d8'); ring(c, 234, '#38342c', 6); ticks(c, kind === 1 ? 24 : 12, 186, 226, 13, '#2a2620'); ticks(c, 60, 212, 228, 4, '#4a443a'); ring(c, 120, kind === 2 ? '#a8583a' : '#a08a50', 6); if (kind === 2) { ring(c, 116, '#e4d8b8'); ticks(c, 12, 60, 112, 5, '#a8583a'); }
});

/** Výloha se syrečky. */
const cheese = () => canvasTex(460, 512, (c) => { const r = rng(12), g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#f3dfae'); g.addColorStop(1, '#8a5a30'); c.fillStyle = g; c.fillRect(0, 0, 460, 512); for (const y of [170, 290, 410, 505]) { c.fillStyle = '#5a3a22'; c.fillRect(0, y, 460, 10); for (let i = 0; i < 6; i++) { const x = 42 + i * 75, n = 2 + Math.floor(r() * 3); for (let k = 0; k < n; k++) { c.fillStyle = ['#d99a2c', '#e4b04a', '#c98624'][k % 3]; c.beginPath(); c.ellipse(x, y - 12 - k * 20, 31, 13, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(255,240,190,.45)'; c.beginPath(); c.ellipse(x - 6, y - 17 - k * 20, 18, 4, 0, 0, 7); c.fill(); } } } c.fillStyle = 'rgba(215,230,255,.1)'; c.beginPath(); c.moveTo(60, 512); c.lineTo(220, 0); c.lineTo(290, 0); c.lineTo(130, 512); c.fill(); });

export function orloj(L: number): World {
  const b = new Builder(), r = rng(63), lamps: Lamp[] = [], junk: Junk[] = [], V = THREE.Vector3;
  b.surf('wall', TEX.render()); b.surf('stone', TEX.render()); b.surf('wood', TEX.planks()); b.surf('steel', TEX.metal(), { metalness: 0.4 }); b.surf('cob', TEX.sett()); b.surf('pave', TEX.pave());
  b.mat('flat', () => new THREE.MeshStandardMaterial({ roughness: 0.6, vertexColors: true })); b.mat('cloth', () => new THREE.MeshStandardMaterial({ roughness: 0.95, vertexColors: true, side: THREE.DoubleSide }));
  b.mat('glass', () => new THREE.MeshStandardMaterial({ color: '#1a2636', roughness: 0.08, metalness: 0.65, vertexColors: true }));
  b.mat('far', () => new THREE.MeshStandardMaterial({ roughness: 0.9, vertexColors: true, emissive: '#6a431c', emissiveIntensity: 0.3 })); // průčelí nasvícená zdola
  b.mat('lit', () => new THREE.MeshStandardMaterial({ roughness: 0.9, vertexColors: true, emissive: '#8a5a22', emissiveIntensity: 0.4 }));
  b.mat('copper', () => new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.25, vertexColors: true, emissive: '#1c3a30', emissiveIntensity: 0.35 }));
  b.mat('gilt', () => new THREE.MeshStandardMaterial({ color: '#e8b444', roughness: 0.28, metalness: 0.85, vertexColors: true, emissive: '#7a4c10', emissiveIntensity: 0.6 }));
  b.glow('win', '#ffbe6e', 0.75); b.glow('bulb', '#ffe2b0', 4.5);
  const { win, shine, board } = kit(b, r, lamps);
  const shape = (id: string, s: THREE.Shape, d: number, x: number, y: number, z: number, c: string, uv = 0) => b.add(id, new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 14 }).translate(x, y, z), c, uv);
  const leaf = (x: number, y: number, z: number, q: number, n: number, cols: string[], fl = 0.9, s = 0.14) => { for (let i = 0; i < n; i++) { const a = r() * 6.28, u = r() * 2 - 1, k = 0.5 + r() * 0.5, w = Math.sqrt(1 - u * u) * q * k; b.add('cloth', new THREE.IcosahedronGeometry(s * (0.7 + r() * 0.7), 0).translate(x + Math.cos(a) * w, y + u * q * k * fl, z + Math.sin(a) * w), cols[i % cols.length]); } };

  // ── renesanční palác: krémové průčelí, tmavě hnědé kamenické obložení, sdružená okna s oblouky
  const A0 = -9, A1 = 4.4, am = (A0 + A1) / 2, brn = '#7d6242', br2 = '#5c452e';
  b.box('wall', am, 4.6, Z - 2.6, A1 - A0, 9.2, 5.2, '#e6dcc0', 3); for (let y = 0.5; y < 3; y += 0.5) b.box('stone', am, y, Z + 0.015, A1 - A0, 0.03, 0.05, '#b8ab8c', 0);
  b.box('stone', am, 0.2, Z + 0.06, A1 - A0, 0.4, 0.14, '#7c6c58', 0); b.box('stone', am, 3.12, Z + 0.12, A1 - A0, 0.2, 0.3, brn, 0); b.box('stone', am, 5.75, Z + 0.1, A1 - A0, 0.16, 0.26, brn, 0);
  const arched = (x: number, y: number, w: number, h: number, on: boolean) => { shape(on ? 'win' : 'glass', arch(new THREE.Shape(), 0, w, 0, h * 0.68, h) as THREE.Shape, 0.04, x, y, Z + 0.02, '#fff'); b.add('stone', new THREE.TorusGeometry(w / 2 + 0.07, 0.07, 6, 18, Math.PI).translate(x, y + h * 0.66, Z + 0.09), brn); for (const k of [-1, 1]) { b.cyl('stone', x + k * (w / 2 + 0.07), y + h * 0.33, Z + 0.1, 0.065, h * 0.66, brn, 10, 0.05); b.sph('stone', x + k * (w / 2 + 0.07), y + h * 0.66, Z + 0.12, 0.1, br2, 0.7); } b.box('flat', x, y + h * 0.42, Z + 0.09, 0.05, h * 0.84, 0.05, '#6a2a1c', 0); b.box('flat', x, y + h * 0.62, Z + 0.09, w, 0.05, 0.05, '#6a2a1c', 0); b.box('stone', x, y - 0.14, Z + 0.12, w + 0.4, 0.22, 0.26, br2, 0); for (let i = 0; i < 4; i++) b.sph('stone', x - w / 2 + (i + 0.5) * (w / 4), y - 0.14, Z + 0.25, 0.06, brn); };
  for (const x of [-4.4, -3.4, -1.7, 0.7, 2.4, 3.4]) arched(x, 3.6, Math.abs(x + 0.5) < 1.5 ? 0.9 : 0.72, 1.55, r() < 0.55);
  // vstupní portál
  const px = -0.5; b.box('stone', px, 1.3, Z + 0.12, 2.1, 2.6, 0.3, brn, 0); b.box('stone', px, 2.76, Z + 0.2, 2.5, 0.2, 0.5, br2, 0); shape('flat', arch(new THREE.Shape(), 0, 1.15, 0, 1.5, 2.15) as THREE.Shape, 0.03, px, 0, Z + 0.28, '#1c1510'); b.box('wood', px, 0.85, Z + 0.32, 1.05, 1.7, 0.05, '#4a2c1c', 1); b.add('win', new THREE.CircleGeometry(0.5, 20, 0, Math.PI).translate(px, 1.62, Z + 0.35), '#d8b890');
  for (const k of [-1, 1]) { b.box('stone', px + k * 0.86, 0.3, Z + 0.34, 0.34, 0.6, 0.3, br2, 0); b.cyl('stone', px + k * 0.86, 1.4, Z + 0.36, 0.12, 1.6, '#93775a', 14, 0.1); b.box('stone', px + k * 0.86, 2.28, Z + 0.36, 0.32, 0.18, 0.32, br2, 0); for (let i = 0; i < 6; i++) b.add('stone', new THREE.TorusGeometry(0.12, 0.022, 5, 14).rotateX(Math.PI / 2).translate(px + k * 0.86, 0.75 + i * 0.24, Z + 0.36), br2); }
  ([[-3.35, 'HODINY A ŠPERKY', '#123a34', 'scent'], [2.55, 'KNIHY POD VĚŽÍ', '#3a1c24', 'books']] as const).forEach(([x, s, bg, k]) => { shape('flat', arch(new THREE.Shape(), 0, 2.5, 0, 1.5, 2.35) as THREE.Shape, 0.06, x, 0.3, Z, br2); b.sign(x, 1.2, Z + 0.09, 2.2, 1.3, k === 'books' ? library(r, 320) : display(r, k), 0.8); b.sign(x, 2.12, Z + 0.1, 1.9, 0.38, plate(s, bg, '#f0dca0', 512, 102), 0.9); b.box('flat', x, 1.2, Z + 0.12, 0.06, 1.3, 0.05, '#2a1c12', 0); shine(x, '#ffe0b0', 5); });

  // ── bílý dům s šedým přízemím a obrysem oblouku na průčelí
  const B0 = 4.4, B1 = 11.2, bm = (B0 + B1) / 2, or = '#c9762c';
  b.box('wall', bm, 4.6, Z - 2.6, B1 - B0, 9.2, 5.2, '#dfe5ea', 3); b.box('stone', bm, 1.45, Z + 0.03, B1 - B0, 2.9, 0.1, '#6c7580', 0); for (let x = B0 + 1.13; x < B1; x += 1.13) b.box('stone', x, 1.45, Z + 0.085, 0.02, 2.9, 0.02, '#555d68', 0); b.box('stone', bm, 2.95, Z + 0.1, B1 - B0, 0.12, 0.22, '#eef1f2', 0);
  b.sign(5.75, 1.25, Z + 0.1, 1.9, 1.5, display(r, 'office'), 0.72); b.sign(9.85, 1.25, Z + 0.1, 1.9, 1.5, display(r, 'radio'), 0.72); for (const x of [5.75, 9.85]) { for (const k of [-0.97, 0, 0.97]) b.box('flat', x + k, 1.25, Z + 0.13, 0.08, 1.62, 0.07, or, 0); for (const y of [0.46, 2.04]) b.box('flat', x, y, Z + 0.13, 2.02, 0.08, 0.07, or, 0); shine(x, '#d8e6ff', 5); }
  b.box('win', bm, 1.1, Z + 0.1, 1.3, 2.2, 0.04, '#7c6248', 0); for (const k of [-0.68, 0, 0.68]) b.box('flat', bm + k, 1.1, Z + 0.14, 0.08, 2.24, 0.07, or, 0); for (const y of [0.1, 1.7, 2.22]) b.box('flat', bm, y, Z + 0.14, 1.44, 0.08, 0.07, or, 0);
  b.sign(bm, 2.58, Z + 0.1, 3.4, 0.4, letters('SPOŘITELNA POD POLŠTÁŘEM', '#ffffff', 900, 106), 1.1);
  b.add('flat', new THREE.TorusGeometry(0.98, 0.03, 6, 26, Math.PI).translate(bm, 5.6, Z + 0.03), '#9fb6cc'); for (const k of [-0.98, 0.98]) b.box('flat', bm + k, 4.3, Z + 0.03, 0.06, 2.6, 0.06, '#9fb6cc', 0);
  for (const x of [5.3, 6.2, 9.4, 10.3]) win(x, 4.1, 0.6, 1.05, { frame: '#f4f6f6', nx: 1, ny: 2, lit: 0.45, sill: '#c4ccd4' }); win(bm, 4.1, 1.4, 1.05, { frame: '#f4f6f6', nx: 3, ny: 2, lit: 0.8, sill: '#c4ccd4' });

  // ── hnědý secesní dům s kavárnou a zahrádkou
  const C0 = 11.2, C1 = 17.6, cm = (C0 + C1) / 2, tan = '#a5927a', dk = '#6e5a46';
  b.box('wall', cm, 4.6, Z - 2.6, C1 - C0, 9.2, 5.2, tan, 3); b.box('stone', cm, 2.95, Z + 0.14, C1 - C0, 0.18, 0.34, dk, 0); for (const x of [C0 + 0.18, cm - 1.05, cm + 1.05, C1 - 0.18]) { b.box('stone', x, 5.4, Z + 0.09, 0.3, 4.8, 0.2, '#b7a48c', 0); b.sph('stone', x, 3.35, Z + 0.22, 0.15, dk, 1.3); }
  b.sign(12.95, 1.25, Z + 0.06, 2.7, 1.75, display(r, 'cafe'), 0.95); b.sign(16.25, 1.25, Z + 0.06, 2.1, 1.75, display(r, 'cafe'), 0.85); b.box('wood', 14.75, 1.1, Z + 0.06, 0.8, 2.2, 0.08, '#2c1c14', 1); b.box('win', 14.75, 1.4, Z + 0.12, 0.5, 1.2, 0.02, '#e0c090', 0); for (const x of [11.55, 14.33, 15.17, 17.33]) b.box('flat', x, 1.25, Z + 0.1, 0.1, 2.3, 0.1, '#241812', 0);
  b.sign(cm, 2.5, Z + 0.1, 5.8, 0.5, plate('KAVÁRNA U SEDMI KAŠEN', '#1c1512', '#f2cf86', 1024, 88), 1); shine(13, '#ffcf90', 6); shine(16.2, '#ffcf90', 5);
  for (const x of [12.35, cm, 16.45]) { win(x, 4.2, 1.15, 1.4, { frame: '#efe6d2', nx: 3, ny: 2, lit: 0.55, sill: '#c2ae92' }); b.add('stone', new THREE.TorusGeometry(0.58, 0.06, 6, 20, Math.PI).scale(1, 0.4, 1).translate(x, 4.98, Z + 0.1), dk); }
  for (const [a, c] of [[11.7, 14.2], [15.4, 17.3]]) { for (const y of [0.3, 0.52, 0.74]) b.box('flat', (a + c) / 2, y, -2.42, c - a, 0.09, 0.04, '#e4e0d6', 0); for (let x = a; x <= c + 0.01; x += (c - a) / 2) b.box('flat', x, 0.42, -2.45, 0.08, 0.84, 0.08, '#e4e0d6', 0); }
  for (const x of [12.9, 16.35]) { b.cyl('steel', x, 1.25, -2.85, 0.025, 2.5, '#3a3632'); for (let i = 0; i < 8; i++) b.add('cloth', new THREE.ConeGeometry(1.25, 0.4, 2, 1, true, (i * Math.PI) / 4, Math.PI / 4).translate(x, 2.28, -2.7), i % 2 ? '#efe4cc' : '#e2d3b4'); b.cyl('steel', x, 0.72, -2.85, 0.28, 0.03, '#23262b', 18); b.sph('bulb', x + 0.12, 0.79, -2.8, 0.03); shine(x, '#ffc27a', 3.5, 1.3); for (const s of [-0.5, 0.5]) { b.box('wood', x + s, 0.45, -2.85, 0.34, 0.03, 0.34, '#7a4a2c', 0); b.box('wood', x + s * 1.33, 0.72, -2.85, 0.03, 0.5, 0.34, '#7a4a2c', 0); } }

  // ── růžový palác s bílými pilastry
  const D0 = 17.6, D1 = 22.4, dm = (D0 + D1) / 2;
  b.box('wall', dm, 4.6, Z - 2.6, D1 - D0, 9.2, 5.2, '#d9b3a0', 3); b.box('stone', dm, 1.4, Z + 0.02, D1 - D0, 2.8, 0.06, '#ebe5da', 0); b.box('stone', dm, 2.88, Z + 0.12, D1 - D0, 0.16, 0.3, '#f0ebe0', 0); for (const x of [D0 + 0.2, dm - 0.75, dm + 0.75, D1 - 0.2]) b.box('stone', x, 5.6, Z + 0.07, 0.28, 5.3, 0.16, '#f0e8dc', 0);
  shape('stone', arch(new THREE.Shape(), 0, 1.65, 0, 1.6, 2.6) as THREE.Shape, 0.2, dm, 0, Z, '#c8a676'); shape('wood', arch(new THREE.Shape(), 0, 1.1, 0, 1.4, 2.15) as THREE.Shape, 0.05, dm, 0, Z + 0.2, '#42281c'); b.box('flat', dm, 1, Z + 0.27, 0.03, 2, 0.02, '#1c100a', 0); b.sph('gilt', dm - 0.1, 1, Z + 0.3, 0.035);
  b.sign(18.55, 1.2, Z + 0.08, 1.35, 1.5, cheese(), 0.8); b.sign(18.55, 2.2, Z + 0.08, 1.5, 0.36, plate('TVARŮŽKÁRNA', '#c89a24', '#2a1a10', 512, 122), 0.95); b.sign(21.45, 1.2, Z + 0.08, 1.35, 1.5, display(r, 'food'), 0.8); b.sign(21.45, 2.2, Z + 0.08, 1.5, 0.36, plate('LAHŮDKY', '#1c4a5c', '#fff', 512, 122), 0.9); shine(18.6, '#fff0c0', 4.5); shine(21.4, '#ffe0b8', 4.5);
  for (const x of [18.6, dm, 21.4]) { win(x, 4.15, 0.8, 1.35, { frame: '#f4efe6', nx: 2, ny: 3, lit: 0.5, sill: '#f0e8dc' }); b.add('stone', new THREE.CylinderGeometry(0.62, 0.62, 0.16, 3).rotateX(Math.PI / 2).scale(1, 0.4, 1).translate(x, 5.05, Z + 0.1), '#f0e8dc'); }

  // ── otevřené náměstí: dlažba, řada domů a divadlo v pozadí
  b.box('cob', 54, -0.06, -16.4, 96, 0.1, 26, '#a9a9a8', 1.7); b.box('pave', 68, -0.003, -3.05, 38, 0.02, 1.4, '#b8b0a2', 3);
  const pane = (x: number, y: number, z: number, w: number, h: number, on: boolean, fr = '#efe8d8') => { b.box(on ? 'win' : 'glass', x, y, z, w, h, 0.04, on && r() < 0.5 ? '#d8b890' : '#fff', 0); b.box('flat', x, y, z + 0.03, 0.03, h, 0.02, fr, 0); b.box('flat', x, y + h * 0.18, z + 0.03, w, 0.03, 0.02, fr, 0); };
  const HZ = -21, rowH = [['#cfc9c6', 4.3, 3], ['#e2c890', 4.6, 4], ['#b9b4b0', 3.9, 3], ['#d9b98c', 3.7, 3], ['#c2d0ac', 4.5, 3], ['#dca070', 4.2, 3], ['#d4d9de', 4.4, 3], ['#e4d2a8', 4.1, 4]] as const;
  const house = (x: number, w: number, k: number) => { const [c, h, n] = rowH[k % 8]; b.box('far', x, h / 2, HZ - 2, w - 0.04, h, 4, c, 0); b.box('far', x, h + 0.04, HZ - 1.9, w + 0.08, 0.14, 4.1, '#efe6d4', 0); b.box('far', x, 1.22, HZ + 0.05, w, 0.08, 0.14, '#efe6d4', 0); b.add('far', new THREE.CylinderGeometry(0.3, 1, 0.9, 4, 1).rotateY(Math.PI / 4).scale(w / 1.42, 1, 2.8).translate(x, h + 0.55, HZ - 2), ['#5a3028', '#3c3f46', '#6e3426'][k % 3]);
    for (let i = 0; i < n; i++) { const X = x - w / 2 + ((i + 0.5) * w) / n; for (const y of [1.8, 2.72, 3.6]) if (y < h - 0.3) { pane(X, y, HZ + 0.03, 0.4, 0.62, r() < 0.32); b.box('far', X, y + 0.4, HZ + 0.06, 0.56, 0.06, 0.1, '#efe6d4', 0); } b.box(r() < 0.75 ? 'win' : 'glass', X, 0.55, HZ + 0.03, (w / n) * 0.7, 0.8, 0.05, ['#ffffff', '#d8b890', '#e8d8c0'][i % 3], 0); } };
  let hx = 15, hk = 0; while (hx < 78) { const w = 3.4 + r() * 1.3; if (hx > 33.5 && hx < 42.5) { hx = 42.6; continue; } house(hx + w / 2, w, hk++); hx += w; }
  // divadlo: štít, pilastry, markýza
  const tx = 38, tz = HZ + 0.3, cr = '#e6d9b4'; b.box('far', tx, 1.95, tz - 2, 8.6, 3.9, 4, cr, 0); b.box('far', tx, 3.95, tz - 1.9, 8.9, 0.16, 4.2, '#f4ead0', 0); b.box('far', tx, 0.66, tz + 0.03, 8.6, 1.3, 0.1, '#cdbd92', 0); b.box('far', tx, 1.4, tz + 0.08, 8.7, 0.1, 0.2, '#f4ead0', 0);
  shape('far', new THREE.Shape(V2([[-2.9, 0], [2.9, 0], [0, 1.05]])), 0.4, tx, 4.02, tz - 0.2, cr); shape('far', new THREE.Shape(V2([[-2.35, 0.14], [2.35, 0.14], [0, 0.88]])), 0.06, tx, 4.02, tz + 0.2, '#f6efda'); b.add('far', new THREE.CylinderGeometry(0.4, 1, 1, 4, 1).rotateY(Math.PI / 4).scale(6, 1, 2.8).translate(tx, 4.5, tz - 2.4), '#36405a');
  for (let i = 0; i < 9; i++) { const x = tx - 3.8 + i * 0.95; pane(x, 2.1, tz + 0.03, 0.46, 0.72, true); pane(x, 3.1, tz + 0.03, 0.42, 0.5, r() < 0.5); if (i < 8) b.box('far', x + 0.475, 2.6, tz + 0.06, 0.16, 2.4, 0.12, '#f4ead0', 0); if (i > 2 && i < 6) b.box('win', x, 0.6, tz + 0.1, 0.6, 1.05, 0.03, '#ffe0b0', 0); else pane(x, 0.75, tz + 0.09, 0.4, 0.6, r() < 0.4); }
  b.box('flat', tx, 1.28, tz + 0.7, 3.6, 0.08, 1.3, '#3a3436', 0); b.sign(tx, 3.68, tz + 0.2, 5.2, 0.34, letters('MORAVSKÉ  DIVADLO', '#4a3420', 1100, 72), 0.85); for (const k of [-1.2, 0, 1.2]) { b.sph('bulb', tx + k, 1.16, tz + 1.1, 0.05); halo(b, tx + k, 1.1, tz + 1.3, 1.6, '#ffcf8c', 0.7); }

  // ── sloup Nejsvětější Trojice: tři patra kaplí a soch, zlaté sousoší nahoře
  const SX = 29.5, SZ = -11.5, sd = '#7d6c56', s2 = '#66573f', s3 = '#9c8a6e';
  const statue = (x: number, y: number, z: number, h: number, id = 'lit', c = s3, a = 0) => {
    const g = new THREE.LatheGeometry(V2([[0, 0], [0.25, 0], [0.22, 0.14], [0.17, 0.34], [0.125, 0.5], [0.165, 0.66], [0.15, 0.76], [0.05, 0.81], [0, 0.81]].map(([q, v]) => [q * h, v * h])), 20), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = Math.atan2(p.getZ(i), p.getX(i)), f = 1 + Math.sin(q * 6 + p.getY(i) * 5) * 0.14 * Math.max(0, 1 - p.getY(i) / h); p.setX(i, p.getX(i) * f + Math.sin((p.getY(i) / h) * 3) * 0.03 * h * (a ? 1 : -1)); p.setZ(i, p.getZ(i) * f * 0.85); } g.computeVertexNormals(); b.add(id, g.translate(x, y, z), c);
    b.sph(id, x, y + 0.9 * h, z + 0.02 * h, 0.075 * h, c, 1.2); const limb = (...q: number[][]) => { for (let i = 1; i < q.length; i++) { const A = new V(...(q[i - 1] as [number, number, number])), B = new V(...(q[i] as [number, number, number])), d = B.clone().sub(A), G = new THREE.CapsuleGeometry(0.048 * h, d.length() * h, 3, 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), d.clone().normalize())); b.add(id, G.translate(x + ((A.x + B.x) / 2) * h, y + ((A.y + B.y) / 2) * h, z + ((A.z + B.z) / 2) * h), c); } };
    if (a) { limb([0.13, 0.72, 0], [0.24, 0.8, 0.06], [0.21, 1.0, 0.08]); limb([-0.13, 0.72, 0], [-0.21, 0.54, 0.05], [-0.06, 0.5, 0.16]); } else { limb([0.13, 0.72, 0], [0.2, 0.52, 0.06], [0.05, 0.6, 0.17]); limb([-0.13, 0.72, 0], [-0.2, 0.52, 0.04], [-0.17, 0.34, 0.12]); }
  };
  const hex = (r0: number, r1: number, y: number, h: number, c: string) => b.add('lit', new THREE.CylinderGeometry(r1, r0, h, 6, 1).rotateY(Math.PI / 6).translate(SX, y + h / 2, SZ), c);
  for (let i = 0; i < 6; i++) b.cyl('lit', SX, 0.06 + i * 0.12, SZ, 3.7 - i * 0.24, 0.12, i % 2 ? '#8c8478' : '#7a7368', 36);
  let ty = 0.7; for (const [q, h] of [[2.05, 1.25], [1.48, 1.02], [0.98, 0.82]] as const) {
    hex(q + 0.14, q + 0.06, ty, 0.14, s2); hex(q * 0.9, q * 0.86, ty + 0.14, h - 0.28, sd); hex(q, q + 0.12, ty + h - 0.16, 0.16, s2);
    for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 + Math.PI / 6, X = SX + Math.sin(a) * (q + 0.16), W = SZ + Math.cos(a) * (q + 0.16); if (Math.cos(a) < -0.4) continue; b.box('lit', X, ty + 0.2, W, 0.36, 0.4, 0.36, s2, 0, a); statue(X, ty + 0.4, W, h * 0.86, 'lit', s3, i % 2); b.sph('gilt', X, ty + 0.4 + h * 0.8, W - 0.06, 0.06); }
    for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3, n = q * 0.77; if (Math.cos(a) < 0.3) continue; // výklenek s reliéfem na každé straně, po bocích voluty
      const put = (id: string, g: THREE.BufferGeometry, x: number, y: number, z: number, c = '#fff') => b.add(id, g.translate(x, y, n + z).rotateY(a).translate(SX, ty, SZ), c), w = q * 0.42;
      put('lit', new THREE.ShapeGeometry(arch(new THREE.Shape(), 0, w, 0.24, h * 0.55, h * 0.78) as THREE.Shape, 10), 0, 0, 0.03, '#3c3226'); put('gilt', new THREE.ExtrudeGeometry(frame(w, h * 0.55 - 0.24, h * 0.78 - 0.24, w + 0.05, h * 0.78 - 0.2), { depth: 0.03, bevelEnabled: false }), 0, 0.24, 0.02);
      for (const k of [-0.24, 0.02, 0.26]) { put('lit', new THREE.CapsuleGeometry(h * 0.055, h * 0.2, 3, 8), k * w * 1.1, 0.24 + h * 0.15, 0.06, s3); put('lit', new THREE.SphereGeometry(h * 0.045, 8, 6), k * w * 1.1, 0.24 + h * 0.33, 0.07, s3); }
      for (const k of [-1, 1]) { put('lit', new THREE.TorusGeometry(h * 0.11, h * 0.035, 6, 16), k * w * 0.82, 0.3, 0.06, s3); put('lit', new THREE.TorusGeometry(h * 0.07, h * 0.03, 6, 14), k * w * 0.78, h * 0.72, 0.06, s3); }
      for (let j = -3; j <= 3; j++) put('lit', new THREE.SphereGeometry(0.05, 8, 6), (j * q * 0.86) / 7, h - 0.03, 0.16 + q * 0.06, s3); }
    ty += h; }
  hex(0.55, 0.42, ty, 0.3, s2); ty -= 0.35; b.cyl('lit', SX, ty + 1.3, SZ, 0.29, 1.4, sd, 18, 0.2); for (let i = 0; i < 9; i++) b.sph('lit', SX + Math.sin(i * 2.4) * 0.24, ty + 0.75 + i * 0.13, SZ + Math.abs(Math.cos(i * 2.4)) * 0.2, 0.075, s3); for (const [a, y] of [[0.5, 0.75], [-0.6, 1.2]]) { b.sph('gilt', SX + Math.sin(a) * 0.3, ty + y, SZ + 0.24, 0.1); for (const s of [-1, 1]) b.add('gilt', new THREE.SphereGeometry(0.12, 8, 6).scale(1.2, 0.5, 0.25).rotateZ(s * 0.6).translate(SX + Math.sin(a) * 0.3 + s * 0.14, ty + y + 0.03, SZ + 0.22)); }
  b.box('lit', SX, ty + 2.04, SZ, 0.5, 0.12, 0.5, s2, 0); b.sph('gilt', SX, ty + 2.2, SZ, 0.17); statue(SX - 0.13, ty + 2.26, SZ, 0.55, 'gilt', '#fff', 1); statue(SX + 0.13, ty + 2.26, SZ + 0.02, 0.5, 'gilt', '#fff'); for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; b.add('gilt', new THREE.ConeGeometry(0.022, 0.24, 5).translate(0, 0.24, 0).rotateZ(a).translate(SX, ty + 2.95, SZ - 0.05)); }
  for (let i = -5; i <= 5; i++) { const a = i * 0.3, X = SX + Math.sin(a) * 4.1, W = SZ + Math.cos(a) * 4.1; b.cyl('stone', X, 0.4, W, 0.17, 0.8, '#8c8070', 10, 0.13); b.sph('stone', X, 0.86, W, 0.15, '#8c8070'); if (i < 5) { const q = a + 0.3; b.tube('steel', new V(X, 0.62, W), new V(SX + Math.sin(q) * 4.1, 0.62, SZ + Math.cos(q) * 4.1), 0.28, 0.025, '#24262a'); } }
  for (const k of [-3.2, 3.2]) { b.box('steel', SX + k, 0.12, SZ + 3.4, 0.4, 0.2, 0.3, '#22262a', 0); b.box('bulb', SX + k, 0.24, SZ + 3.35, 0.3, 0.03, 0.2, '#fff', 0); halo(b, SX + k, 0.4, SZ + 3.4, 1.6, '#ffcf8c', 0.7); }
  halo(b, SX, ty + 2.5, SZ - 0.6, 2.4, '#ffc870', 0.22); lamps.push({ x: SX - 1.6, y: 1.4, z: SZ + 5, color: '#ffc27a', power: 40, range: 10 }, { x: SX + 1.8, y: 3.6, z: SZ + 4.6, color: '#ffd49a', power: 34, range: 9 });

  // ── Arionova kašna a bronzová želva
  const FX = 41, FZ = -7.4, gr = '#4f8f7c', g2 = '#3a6e60';
  b.add('stone', new THREE.LatheGeometry(V2([[2.35, 0], [2.4, 0.4], [2.3, 0.5], [2.05, 0.5], [2, 0.42], [2, 0.1]]), 48).scale(1, 1, 0.85).translate(FX, 0, FZ), '#a59c8c'); const water = new THREE.Mesh(new THREE.CircleGeometry(2.05, 40).rotateX(-Math.PI / 2).scale(1, 1, 0.85), new THREE.MeshStandardMaterial({ color: '#2c7a80', roughness: 0.4, emissive: '#125058', emissiveIntensity: 0.5 })); water.position.set(FX, 0.36, FZ); b.group.add(water);
  for (let i = 0; i < 46; i++) { const y = 0.3 + i * 0.052, a = i * 2.4, q = 0.36 - i * 0.004; b.add('copper', new THREE.IcosahedronGeometry(0.13 + r() * 0.13, 1).scale(0.75, 1.3 + r() * 1.4, 0.75).rotateZ((r() - 0.5) * 0.5).translate(FX - 0.95 + Math.cos(a) * q * 0.7, y, FZ - 0.2 + Math.sin(a) * q * 0.7), i % 3 ? gr : g2); } // skála s chaluhami
  const fig = (x: number, y: number, z: number, h: number, up: number) => { for (const s of [-1, 1]) { b.add('copper', new THREE.CapsuleGeometry(0.075 * h, 0.36 * h, 4, 10).rotateZ(s * 0.12).translate(x + s * 0.07 * h, y + 0.24 * h, z), gr); b.add('copper', new THREE.CapsuleGeometry(0.048 * h, 0.27 * h, 4, 10).rotateZ(s * (s > 0 ? up : 0.6)).translate(x + s * 0.2 * h, y + (s > 0 && up > 1.5 ? 0.92 : 0.66) * h, z + 0.03), gr); } b.add('copper', new THREE.CapsuleGeometry(0.12 * h, 0.2 * h, 5, 12).scale(1.05, 1, 0.75).translate(x, y + 0.64 * h, z), gr); b.sph('copper', x, y + 0.93 * h, z, 0.075 * h, gr, 1.2); };
  const dolphin = (x: number, y: number, z: number, k: number, f: number) => { const p = new THREE.CatmullRomCurve3([[-0.75, 0.6, 0], [-0.4, 0.2, 0], [0, 0.12, 0], [0.42, 0.3, 0], [0.62, 0.52, 0]].map(([a, c, d]) => new V(x + a * k * f, y + c * k, z + d))); for (let i = 0; i <= 14; i++) { const q = p.getPoint(i / 14); b.sph('copper', q.x, q.y, q.z, (0.05 + Math.sin((i / 14) * 2.7) * 0.14) * k, g2); } b.add('copper', new THREE.ConeGeometry(0.17 * k, 0.24 * k, 3).scale(1, 1, 0.3).rotateZ(f * 0.9).translate(x - 0.8 * k * f, y + 0.68 * k, z), g2); };
  b.cyl('stone', FX + 0.75, 0.45, FZ + 0.1, 0.42, 0.3, '#8a8478', 16); dolphin(FX + 0.75, 0.55, FZ + 0.2, 1.05, 1); fig(FX + 0.72, 0.85, FZ + 0.1, 1.3, 2.5); fig(FX - 0.1, 0.4, FZ + 0.9, 0.7, 0.9);
  const jets: THREE.Mesh[] = [], jm = new THREE.MeshBasicMaterial({ color: '#cfe6f4', transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending });
  for (const [x, z, k] of [[1.4, 0.9, 0.7], [-0.4, 1.35, 0.6], [-1.6, 0.5, 0.8], [0.35, 1.3, 0.9]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.02, 1, 8, 1, true).translate(0, 0.5, 0), jm); m.position.set(FX + x, 0.36, FZ + z); m.userData.k = k; b.group.add(m); jets.push(m); halo(b, FX + x, 0.42, FZ + z + 0.05, 0.6, '#bfe0f6', 0.6); }
  lamps.push({ x: FX, y: 1.2, z: FZ + 3, color: '#a8f0e0', power: 8, range: 6 }); for (let i = -3; i <= 3; i++) { const a = i * 0.42; b.cyl('stone', FX + Math.sin(a) * 3.1, 0.3, FZ + Math.cos(a) * 2.75, 0.13, 0.6, '#938a7a', 10); }
  const TX = 45, TZ = -3.5; b.add('copper', new THREE.SphereGeometry(0.62, 20, 10, 0, 7, 0, 1.57).scale(1, 0.72, 0.78).translate(TX, 0.22, TZ), '#6a5c44'); for (let i = 0; i < 26; i++) { const a = i * 2.4, u = Math.sqrt((i + 0.5) / 26); b.add('copper', new THREE.CylinderGeometry(0.075, 0.115, 0.05, 6).rotateX(Math.sin(a) * u * 0.9).rotateZ(-Math.cos(a) * u * 0.9).translate(TX + Math.cos(a) * u * 0.58, 0.22 + 0.46 * Math.sqrt(Math.max(0, 1 - u * u)), TZ + Math.sin(a) * u * 0.45), i % 2 ? '#8a7850' : '#7a6a48'); }
  for (const [x, z] of [[-0.42, 0.38], [0.4, 0.38], [-0.42, -0.36], [0.4, -0.36]]) b.add('copper', new THREE.CapsuleGeometry(0.1, 0.12, 4, 10).rotateZ(x < 0 ? -0.5 : 0.5).translate(TX + x, 0.14, TZ + z), '#6a5c44'); b.add('copper', new THREE.CapsuleGeometry(0.1, 0.24, 4, 10).rotateZ(-1).translate(TX - 0.72, 0.36, TZ + 0.04), '#7a6a48'); b.sph('copper', TX - 0.87, 0.47, TZ + 0.05, 0.125, '#8a7850', 0.9);

  // ── radnice: bílá věžní zeď vlevo od orloje
  const T0 = 47.6, O0 = OX - 1.98, O1 = OX + 1.98, wh = '#e9e5da', oc = '#c2a676', o2 = '#a88c5e', T1 = 82, TH = 10;
  b.box('wall', (T0 + O0) / 2, TH / 2, ZO - 3, O0 - T0, TH, 6, wh, 3); b.box('stone', (T0 + O0) / 2, 0.28, ZO + 0.05, O0 - T0, 0.56, 0.14, '#8a8270', 0); b.box('stone', (T0 + O0) / 2, 3.1, ZO + 0.05, O0 - T0, 0.12, 0.16, o2, 0); b.box('stone', (T0 + O0) / 2, 6.7, ZO + 0.05, O0 - T0, 0.12, 0.16, '#6a5e50', 0);
  for (const x of [T0 + 0.18, O0 - 0.18]) for (let i = 0; i < 24; i++) b.box('stone', x + (i % 2 ? 0 : x < 50 ? 0.08 : -0.08), 0.3 + i * 0.4, ZO + 0.04, i % 2 ? 0.36 : 0.54, 0.38, 0.14, i % 3 ? oc : '#cdb488', 0);
  b.box('stone', 49.4, 1.05, ZO + 0.06, 1.15, 2.1, 0.16, oc, 0); b.box('wood', 49.4, 0.95, ZO + 0.12, 0.8, 1.9, 0.08, '#4a2a1c', 1); b.box('stone', 49.4, 2.18, ZO + 0.1, 1.35, 0.14, 0.28, o2, 0); b.box('stone', 51.9, 1.85, ZO + 0.05, 0.62, 1.35, 0.08, '#55595e', 0); b.sign(51.9, 2.2, ZO + 0.1, 0.5, 0.18, letters('RADNICE', '#e8e2d0', 256, 92), 0.6); for (let i = 0; i < 7; i++) b.box('flat', 51.9, 1.95 - i * 0.1, ZO + 0.095, 0.42 - (i % 3) * 0.05, 0.02, 0.01, '#a8a598', 0);
  b.box('stone', 51.9, 4.1, ZO + 0.07, 0.95, 1.2, 0.16, '#6a2a24', 0); b.box('win', 51.9, 4.1, ZO + 0.12, 0.62, 0.85, 0.08, '#c08a58', 0); for (let i = -2; i <= 2; i++) { b.box('flat', 51.9 + i * 0.155, 4.1, ZO + 0.18, 0.025, 0.9, 0.03, '#2a1816', 0); b.box('flat', 51.9, 4.1 + i * 0.2, ZO + 0.18, 0.66, 0.025, 0.03, '#2a1816', 0); } b.box('glass', 49.4, 5.2, ZO + 0.03, 0.12, 0.5, 0.05, '#fff', 0);

  // ── orloj
  const front = new THREE.Shape(V2([[-1.98, 0], [1.98, 0], [1.98, TH], [-1.98, TH]])); front.holes.push(arch(new THREE.Path(), 0, OW, OY, OY + 4.55, OY + OH) as THREE.Path); shape('wall', front, 0.9, OX, 0, ZO - 0.75, '#e6dcc4', 3);
  b.sign(OX, OY + OH / 2, ZO - 0.62, OW, OH, mosaic(), 0.8).material.transparent = false; b.box('wall', OX, TH / 2, ZO - 3.7, 4, TH, 6, wh, 3); b.box('stone', OX, 0.2, ZO + 0.28, 4.3, 0.4, 0.42, '#b0a48c', 0); b.box('stone', OX, 0.46, ZO + 0.05, OW + 0.1, 0.08, 1.3, '#9a8e78', 0);
  shape('lit', frame(OW, 4.55, OH, OW + 0.34, OH + 0.2), 0.2, OX, OY, ZO + 0.1, '#d8c194');
  for (const k of [-1, 1]) { const x = OX + k * 1.74; b.box('lit', x, 1.05, ZO + 0.22, 0.56, 2, 0.34, oc, 0); b.box('lit', x, 2.1, ZO + 0.24, 0.66, 0.12, 0.42, '#d8c194', 0); b.box('lit', x, 3.55, ZO + 0.19, 0.5, 2.8, 0.26, oc, 0); b.box('wall', x, 3.6, ZO + 0.3, 0.32, 2.5, 0.08, '#efeae0', 0); b.add('lit', new THREE.TorusGeometry(0.17, 0.045, 8, 22).translate(x, 3.6, ZO + 0.36), '#d8c194'); b.box('lit', x, 5.02, ZO + 0.26, 0.76, 0.16, 0.5, '#d8c194', 0); b.box('lit', x, 5.9, ZO + 0.2, 0.34, 1.6, 0.26, oc, 0); b.box('lit', x, 6.76, ZO + 0.24, 0.5, 0.14, 0.4, '#d8c194', 0); b.add('lit', new THREE.ConeGeometry(0.22, 0.9, 4).rotateY(Math.PI / 4).translate(x, 7.26, ZO + 0.24), oc); }
  const zd = ZO - 0.58, disc = (x: number, y: number, q: number, tex: THREE.Texture, glow: number) => { b.add('steel', new THREE.TorusGeometry(q + 0.03, 0.045, 10, 44).translate(x, y, zd + 0.05), '#2c3434'); b.add('gilt', new THREE.TorusGeometry(q - 0.012, 0.012, 6, 44).translate(x, y, zd + 0.09)); b.sign(x, y, zd + 0.05, q * 2, q * 2, tex, glow); };
  const My = OY + 2.02, Cy = OY + 0.98; disc(OX, My, 0.53, zodiac(), 0.92); disc(OX, Cy, 0.5, calendar(), 0.8); [[-0.9, 2.27], [-0.9, 1.72], [0.9, 2.27], [0.9, 1.72]].forEach(([x, y], i) => disc(OX + x, OY + y, 0.23, dial(i), 0.88));
  const hand = (x: number, y: number, len: number, w: number, c: string, a: number) => { const m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(V2([[-w, -len * 0.22], [w, -len * 0.22], [w * 0.5, len * 0.55], [w * 1.6, len * 0.66], [0, len], [-w * 1.6, len * 0.66], [-w * 0.5, len * 0.55]]))), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y, zd + 0.1 + r() * 0.01); m.rotation.z = -a; b.group.add(m); return m; };
  const minute = hand(OX - 0.9, OY + 2.27, 0.2, 0.012, '#1c1a16', -Math.PI / 6), hour = hand(OX - 0.9, OY + 2.27, 0.13, 0.016, '#1c1a16', -0.05), sun = hand(OX, My, 0.46, 0.022, '#d89a24', 0.6), moon = hand(OX, My, 0.36, 0.018, '#6a7a8a', 3.4), sec = hand(OX + 0.9, OY + 2.27, 0.19, 0.008, '#a8301c', 0), week = hand(OX - 0.9, OY + 1.72, 0.18, 0.012, '#8a3a1c', 2.2); hand(OX, Cy, 0.44, 0.012, '#f0d080', 0.02);
  // okénka s figurami řemesel na otočných talířích
  const turn: THREE.Group[] = []; const cols = [['#8a4030', '#d8c8a0', '#3f5f7a'], ['#5a7a4a', '#c8a050', '#7a3a4a'], ['#d8d0c0', '#6a4a30', '#48688a'], ['#c04a34', '#e0d8c8', '#4a5a3a']];
  [[-0.76, 3.13, 0.4, 0.36], [0.76, 3.13, 0.4, 0.36], [-0.82, 2.72, 0.6, 0.38], [0.82, 2.72, 0.6, 0.38]].forEach(([x, y, w, h], i) => {
    const X = OX + x, Y = OY + y; b.box('flat', X, Y, zd + 0.03, w + 0.07, h + 0.07, 0.05, '#6a4a24', 0); b.box('flat', X, Y, zd + 0.06, w, h, 0.03, '#0e0c0c', 0); b.box('gilt', X, Y - h / 2 - 0.02, zd + 0.12, w + 0.08, 0.03, 0.16, '#fff', 0);
    const q = new Builder(); q.mat('p', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: '#8a5a2c', emissiveIntensity: 0.5 })); const n = w > 0.5 ? 6 : 4, R = w * 0.33; for (let j = 0; j < n; j++) { const a = (j * Math.PI * 2) / n, c = cols[i][j % 3], fx = Math.sin(a) * R, fz = Math.cos(a) * R; q.cyl('p', fx, 0.1, fz, 0.05, 0.17, c, 8, 0.035); q.sph('p', fx, 0.215, fz, 0.032, '#e0b48c', 1.15); q.cyl('p', fx, 0.25, fz, 0.034, 0.025, cols[i][(j + 1) % 3], 8); q.box('p', fx, 0.13, fz, 0.13, 0.025, 0.03, c, 0); }
    const g = q.done(); g.scale.z = 0.35; g.position.set(X, Y - h / 2 + 0.01, zd + 0.16); const spin = new THREE.Group(); spin.add(...g.children); g.add(spin); b.group.add(g); turn.push(spin); });
  // zlatý kohout v kole nad ciferníky
  b.cyl('steel', OX, OY + 2.93, zd + 0.06, 0.26, 0.05, '#181614', 28, 0.26, Math.PI / 2); for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8; b.box('gilt', OX + Math.sin(a) * 0.18, OY + 2.93 + Math.cos(a) * 0.18, zd + 0.09, 0.012, 0.13, 0.01, '#8a6a30', 0, 0, -a); } b.add('gilt', new THREE.TorusGeometry(0.265, 0.018, 6, 32).translate(OX, OY + 2.93, zd + 0.09));
  const cock = new THREE.Group(), cq = new Builder(); cq.mat('g', () => new THREE.MeshStandardMaterial({ color: '#ffc850', metalness: 0.7, roughness: 0.3, vertexColors: true, emissive: '#a86a14', emissiveIntensity: 0.9 })); cq.add('g', new THREE.SphereGeometry(0.075, 12, 8).scale(1.15, 0.9, 0.6)); cq.add('g', new THREE.CapsuleGeometry(0.03, 0.1, 3, 8).rotateZ(-0.35).translate(0.07, 0.09, 0)); cq.sph('g', 0.095, 0.165, 0, 0.034); cq.add('g', new THREE.ConeGeometry(0.014, 0.05, 6).rotateZ(-1.57).translate(0.145, 0.165, 0)); for (let i = 0; i < 3; i++) cq.sph('g', 0.075 + i * 0.018, 0.205 - i * 0.004, 0, 0.014, '#ff6a4a'); for (let i = 0; i < 5; i++) cq.add('g', new THREE.TorusGeometry(0.09, 0.011, 5, 12, 1.9).rotateZ(0.7 + i * 0.22).translate(-0.12, 0.02, 0)); for (const s of [-0.02, 0.03]) cq.box('g', s, -0.1, 0, 0.012, 0.09, 0.012, '#fff', 0); cock.add(cq.done()); const wing = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 6).scale(1.3, 0.6, 0.3).translate(-0.04, 0.02, 0), new THREE.MeshBasicMaterial({ color: '#ffdc8a' })); wing.position.set(0.02, 0.02, 0.05); cock.add(wing); cock.position.set(OX - 0.01, OY + 2.9, zd + 0.14); b.group.add(cock);
  // mříž před výklenkem
  for (let i = 0; i <= 28; i++) b.cyl('steel', OX - OW / 2 + (i * OW) / 28, OY + 0.26, ZO + 0.3, 0.011, 0.6, '#1c1e20', 6); for (const y of [0.04, 0.42, 0.55]) b.box('steel', OX, OY + y, ZO + 0.3, OW, 0.025, 0.025, '#1c1e20', 0); b.add('gilt', new THREE.TorusGeometry(0.17, 0.018, 6, 24).translate(OX, OY + 0.3, ZO + 0.33));
  const flood: Lamp = { x: OX, y: 2.6, z: ZO + 2.3, color: '#ffd294', power: 8, range: 7.5 }; lamps.push(flood, { x: OX, y: 5.6, z: ZO + 2, color: '#ffc47a', power: 5, range: 6 });
  const glowO = halo(b, OX, My, zd + 0.3, 3.2, '#ffd080', 0.16);

  // ── průčelí s podloubím vpravo
  b.box('wall', (O1 + T1) / 2, TH / 2, ZO - 3, T1 - O1, TH, 6, wh, 3); b.box('stone', (O1 + T1) / 2, 5.5, ZO + 0.05, T1 - O1, 0.12, 0.18, o2, 0); const AX = 58.6, AW = 2.55, AN = 9, AZ = -3.35;
  const cut: THREE.Vector2[] = []; for (let i = 0; i < AN; i++) { const q = arch(new THREE.Path(), (i + 0.5) * AW, AW - 0.5, 0, 1.55, 2.68).getPoints(14); if (q[0].equals(q[q.length - 1])) q.pop(); cut.push(...q); } shape('wall', new THREE.Shape([new THREE.Vector2(0, 0), ...cut, ...V2([[AN * AW, 0], [AN * AW, 3.2], [0, 3.2]])]), 0.36, AX, 0, AZ - 0.36, '#efebe2', 3);
  b.box('flat', AX + (AN * AW) / 2, 3.24, AZ - 0.4, AN * AW + 0.1, 0.1, 1, o2, 0); b.box('wall', AX + 0.15, 1.6, (AZ + ZO) / 2 - 0.2, 0.3, 3.2, 0.9, '#efebe2', 0);
  for (let i = 0; i < AN; i++) { const x = AX + (i + 0.5) * AW; shape('stone', frame(AW - 0.5, 1.55, 2.68, AW - 0.24, 2.82), 0.07, x, 0, AZ, oc); b.box('stone', x - AW / 2, 0.3, AZ + 0.02, 0.56, 0.6, 0.14, '#a8977c', 0);
    if (i % 2) { b.box('wood', x, 1.15, ZO + 0.03, 1.1, 2.3, 0.06, '#8a4a24', 1); b.box('win', x, 1.35, ZO + 0.08, 0.86, 1.6, 0.03, '#ffe2b4', 0); b.box('flat', x, 1.35, ZO + 0.11, 0.05, 1.6, 0.02, '#7a3e1c', 0); } else { shape('win', arch(new THREE.Shape(), 0, 1.3, 0, 1.2, 2) as THREE.Shape, 0.03, x, 0.35, ZO + 0.02, '#e8c898'); for (const k of [-0.65, 0, 0.65]) b.box('flat', x + k, 1.2, ZO + 0.08, 0.07, 1.7, 0.04, '#8a4a24', 0); } b.sph('bulb', x, 2.35, ZO + 0.5, 0.07); if (i < 6) lamps.push({ x, y: 2.1, z: ZO + 0.75, color: '#ffcf90', power: 6, range: 4.5 });
    if (x < T1) { b.box('stone', x, 4.38, ZO + 0.05, 1.5, 1.75, 0.12, oc, 0); for (const k of [-0.42, 0, 0.42]) { b.box(r() < 0.5 ? 'win' : 'glass', x + k, 4.12, ZO + 0.12, 0.3, 0.95, 0.04, '#fff', 0); b.add('wall', new THREE.TorusGeometry(0.11, 0.035, 6, 14).translate(x + k, 4.86, ZO + 0.12), '#efeae0'); } b.box('stone', x, 5.3, ZO + 0.08, 0.16, 0.34, 0.16, o2, 0); win(x, 6.5, 0.8, 1.1, { frame: '#5a2a1c', nx: 2, ny: 2, z: ZO, lit: 0.5, sill: oc }); }
    if (i % 2) { b.box('stone', x - AW / 2, 5.2, ZO + 0.1, 0.16, 3.8, 0.2, o2, 0); b.add('stone', new THREE.ConeGeometry(0.18, 0.9, 6).translate(x - AW / 2, 7.4, ZO + 0.14), '#4a4a4e'); } }
  for (let i = 0; i < 900; i++) { const x = AX + r() * Math.min(AN * AW, 15); b.add('cloth', new THREE.IcosahedronGeometry(0.05 + r() * 0.03, 0).translate(x, 3.3 + r() * 0.2 - 0.04, AZ - 0.02 + r() * 0.16), i % 3 ? ['#2c5128', '#3a6432'][i % 2] : ['#d8341c', '#e85a2c'][i % 2]); }
  win(57.98, 4.5, 0.55, 1.7, { frame: '#5a2a1c', nx: 2, ny: 3, z: ZO, lit: 1 }); b.box('wood', 58, 1.2, ZO + 0.04, 0.7, 1.4, 0.08, '#a8582a', 1); b.box('win', 58, 1.3, ZO + 0.1, 0.5, 0.95, 0.03, '#fff', 0);
  b.box('steel', 59, 2.86, AZ + 0.36, 0.03, 0.03, 0.7, '#22262a', 0); b.sign(61.15, 2.95, AZ + 0.06, 0.6, 0.36, plate('i', '#1c7a4a', '#ffffff', 256, 154), 1);
  for (const x of [61.15, 63.7]) { b.box('wood', x, 0.26, -2.85, 0.9, 0.5, 0.5, '#a86a34', 0.8); leaf(x, 0.72, -2.85, 0.42, 90, ['#2c5128', '#3f6a34', '#c8481c', '#24431f'], 0.8, 0.09); }

  // ── mobiliář: lampy s kuželovým sklem, oranžové lavičky, koše
  for (const x of [3.9, 11.2, 17.6, 24.2, 34.6, 47, 52.7, 58.9]) { b.cyl('steel', x, 1.9, -2.5, 0.05, 3.8, '#3a4046', 12, 0.04); b.cyl('steel', x, 0.1, -2.5, 0.1, 0.2, '#3a4046'); b.cyl('bulb', x, 3.86, -2.5, 0.05, 0.2, '#fff', 14, 0.13); b.cyl('steel', x, 4, -2.5, 0.24, 0.05, '#2c3136', 20, 0.2); halo(b, x, 3.88, -2.4, 1.9, '#ffd9a0'); lamps.push({ x, y: 3.6, z: -1.4, color: '#ffd4a0', power: 16, range: 9 }); }
  for (const x of [29.5, 41]) lamps.push({ x, y: 3.8, z: -1.3, color: '#ffd4a0', power: 15, range: 9 });
  for (const x of [22.9, 26.6, 37.2, 43]) { for (let i = 0; i < 4; i++) { b.box('flat', x, 0.45, -2.62 - i * 0.12, 1.6, 0.04, 0.1, '#b8501c', 0); if (i) b.box('flat', x, 0.5 + i * 0.12, -3.02 - i * 0.03, 1.6, 0.1, 0.035, '#b8501c', 0); } for (const s of [-0.7, 0.7]) { b.box('steel', x + s, 0.22, -2.65, 0.05, 0.45, 0.05, '#1c1e22', 0); b.box('steel', x + s, 0.45, -3.02, 0.05, 0.9, 0.05, '#1c1e22', 0); } }
  for (const x of [24.8, 38.9, 48.5]) { b.cyl('steel', x, 0.5, -2.6, 0.17, 0.7, '#2c3034', 14, 0.2); b.cyl('steel', x, 0.1, -2.6, 0.05, 0.2, '#2c3034'); }
  board(10.9, '#1c1512', 'KÁVA', 'a věneček'); board(19.6, '#6a4a14', 'SÝR', 'je cítit'); board(35.6, '#2a1b2e', 'OPERA', 'v sobotu');
  for (let i = 0; i < 8; i++) junk.push({ kind: 'can', x: 5 + i * 7 + r() * 2, y: 0.1, z: -1.6 + r() * 3 });

  const dome = skyDome([[0, '#060a1a'], [0.45, '#101b40'], [0.7, '#263463'], [1, '#6a5474']], undefined, 200); b.group.add(dome);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(L + 40, 9).rotateX(-Math.PI / 2).translate(L / 2, 0, 1.2)); floorUV(floor, 1.7);
  let ask = false, t0 = -1e9;
  return {
    group: b.done(), lamps, junk, floor, back: -2.3, rain: false, water: '#d8cbb8', motes: '#ffdcae',
    key: { dir: new V(-0.3, 1, 0.65), color: '#e8dccf', power: 1.55 }, rim: { dir: new V(0.6, 0.55, -1), color: '#8fa4ff', power: 1.8 },
    hemi: { sky: '#6c7488', ground: '#3d3834', power: 1.05 }, fog: { color: '#1c2446', near: 20, far: 90 }, exposure: 1.12, bloom: 0.42, wet: 0.72, grade: { lift: '#070a18', gain: '#fff5e8', sat: 1.1 },
    env: envScene('#101a3a', '#3c4260', '#1b1a1c', [['#ffd4a0', 9, [-6, 9, 0], [4, 0.4, 1]], ['#ffd4a0', 9, [6, 9, 0], [4, 0.4, 1]], ['#ffb265', 4, [0, 2, -15], [14, 3, 0.4]], ['#7fa4ff', 3, [14, 4, -6], [0.4, 5, 5]]]), envPower: 0.78,
    rise: (x) => Math.max(0.95 * bump(1.25 - Math.abs(x - SX) / 7), bump((x - 46) / 6)),
    cue(n) { if (n === 'boss') ask = true; }, // s příchodem šéfa odbije půlnoc
    update(t, _dt, cam) {
      dome.position.x = cam; if (ask) { ask = false; t0 = t; }
      const k = t - t0, on = k < 16, hit = on && k < 10.8 ? Math.exp(-(k % 0.9) * 4) : 0;
      minute.rotation.z = t0 > -1e8 ? (Math.PI / 6) * Math.max(0, 1 - k * 2.5) : Math.PI / 6 - Math.sin(t * Math.PI) * 0.004; hour.rotation.z = t0 > -1e8 ? 0 : 0.05;
      sec.rotation.z = -(Math.floor(t) * Math.PI) / 30; sun.rotation.z = -0.6 - t * 0.01; moon.rotation.z = -3.4 - t * 0.03; week.rotation.z = -2.2;
      turn.forEach((q, i) => { q.rotation.y += _dt * (on ? 1.1 : 0.12) * (i % 2 ? -1 : 1); });
      const crow = on && k > 11 ? Math.abs(Math.sin(k * 11)) * (Math.sin(k * 2.1) > -0.2 ? 1 : 0) : 0; wing.rotation.z = crow * 1.1; cock.position.y = OY + 2.9 + crow * 0.02;
      (glowO.material as THREE.SpriteMaterial).opacity = 0.35 + hit * 0.65; flood.power = 8 + hit * 10;
      for (const [i, j] of jets.entries()) j.scale.set(1, j.userData.k * (1 + Math.sin(t * 1.7 + i * 1.6) * 0.16 + Math.sin(t * 9 + i) * 0.03), 1);
    },
    dispose: disposer(b.group),
  };
}
