// 2. čtvrť: náměstí v Hronově. Vlevo domy západní strany, pak otevřené náměstí s výhledem na divadlo a školu s věží.
// Vzdálené stavby jsou zmenšené, aby se i s věží vešly do záběru. Názvy obchodů jsou vymyšlené.
import * as THREE from 'three';
import { Builder, F, disposer, envScene, floorUV, halo, plate, rng, skyDome, type Junk, type Lamp, type World } from './world.ts';
import { car, display, kit, letters } from './kamenice.ts';
import { TEX, canvasTex } from './textures.ts';

const Z = -3.3; // líc blízkých domů

export function hronov(L: number): World {
  const b = new Builder(), r = rng(41), lamps: Lamp[] = [], junk: Junk[] = [], V = THREE.Vector3;
  b.surf('wall', TEX.render()); b.surf('stone', TEX.render()); b.surf('wood', TEX.planks()); b.surf('steel', TEX.metal(), { metalness: 0.4 }); b.surf('pave', TEX.pave()); b.surf('brick', TEX.brick());
  b.mat('flat', () => new THREE.MeshStandardMaterial({ roughness: 0.6, vertexColors: true })); b.mat('cloth', () => new THREE.MeshStandardMaterial({ roughness: 0.95, vertexColors: true, side: THREE.DoubleSide }));
  b.mat('glass', () => new THREE.MeshStandardMaterial({ color: '#1a2636', roughness: 0.08, metalness: 0.65, vertexColors: true }));
  // nasvícené průčelí v dálce: trochu vlastního teplého světla
  b.mat('far', () => new THREE.MeshStandardMaterial({ roughness: 0.9, vertexColors: true, emissive: '#6a431c', emissiveIntensity: 0.34 }));
  b.glow('win', '#ffbe6e', 0.75); b.glow('bulb', '#ffe2b0', 4.5); b.glow('gold', '#ffc24a', 0.95);
  const { win, shine, board } = kit(b, r, lamps);

  // ── řeznictví: okrový dům s cihlovou střechou
  const A0 = -9, A1 = 3.7, och = '#cf8f45', am = (A0 + A1) / 2;
  b.box('wall', am, 4.4, Z - 2.6, A1 - A0, 8.8, 5.2, och, 3); b.box('wall', am, 1.3, Z + 0.02, A1 - A0, 2.6, 0.08, '#cdb594', 3); b.box('stone', am, 0.22, Z + 0.06, A1 - A0, 0.44, 0.14, '#6d5c50', 0);
  b.sign(0.7, 2.85, Z + 0.06, 5.2, 0.62, letters('ŘEZNICTVÍ', '#5b2a1c', 1024, 122), 0.95); b.box('stone', am, 3.3, Z + 0.1, A1 - A0, 0.14, 0.26, '#e2b06c', 0);
  for (const x of [-3.4, -1.35, 2.75]) { b.add('win', new THREE.CircleGeometry(0.48, 20, 0, Math.PI).translate(x, 1.7, Z + 0.09)); b.box('win', x, 1.2, Z + 0.07, 0.96, 1, 0.05, '#fff', 0); for (const k of [-0.48, 0, 0.48]) b.box('flat', x + k, 1.25, Z + 0.12, 0.06, 1.1, 0.06, '#5a2c1a', 0); for (const y of [0.7, 1.7]) b.box('flat', x, y, Z + 0.12, 1.02, 0.06, 0.06, '#5a2c1a', 0); b.add('flat', new THREE.TorusGeometry(0.48, 0.045, 6, 20, Math.PI).translate(x, 1.7, Z + 0.12), '#5a2c1a'); }
  b.box('wood', 0.7, 1.05, Z + 0.09, 1.15, 2.1, 0.08, '#6d3a20', 1); b.add('win', new THREE.CircleGeometry(0.56, 22, 0, Math.PI).translate(0.7, 2.1, Z + 0.1), '#d8b890'); b.add('flat', new THREE.TorusGeometry(0.57, 0.06, 6, 22, Math.PI).translate(0.7, 2.1, Z + 0.12), '#5a2c1a');
  for (const x of [-3.4, -1.35, 0.7, 2.75]) win(x, 4.25, 0.95, 1.3, { frame: '#5a3020', nx: 2, ny: 2, lit: 0.5, sill: '#e2b06c' }); shine(0.7, '#ffcf90', 6);

  // ── průchod se zahradou a továrním komínem
  b.surf('cob', TEX.sett()); b.box('cob', 5, -0.06, -12, 6, 0.1, 17.4, '#a7a39c', 1.7);
  b.cyl('brick', 5.75, 2.9, -24, 0.46, 5.8, '#a86a52', 18, 0.3); b.cyl('brick', 5.75, 5.55, -24, 0.42, 0.24, '#8d5440', 18);
  const leaf = (x: number, y: number, z: number, q: number, n: number, cols = ['#2d5129', '#3a6432', '#24431f'], fl = 0.9, s = 0.14) => { for (let i = 0; i < n; i++) { const a = r() * 6.28, u = r() * 2 - 1, k = 0.5 + r() * 0.5, w = Math.sqrt(1 - u * u) * q * k; b.add('cloth', new THREE.IcosahedronGeometry(s * (0.7 + r() * 0.7), 0).translate(x + Math.cos(a) * w, y + u * q * k * fl, z + Math.sin(a) * w), cols[i % 3]); } };
  const dark = ['#1f3a24', '#28482b', '#1a3020']; leaf(4.3, 2, -13, 1.6, 90, dark, 1, 0.34); leaf(6.4, 1.6, -15, 1.7, 90, dark, 1, 0.34);
  b.box('stone', 5, 0.55, -10, 3, 1.1, 0.25, '#8f8375', 0);

  // ── cihlově růžový dům s potravinami
  const B0 = 6, B1 = 13.8, pk = '#c0957c', bm = (B0 + B1) / 2, red = '#b8241f';
  b.box('wall', bm, 4.4, Z - 2.6, B1 - B0, 8.8, 5.2, pk, 3); b.box('stone', bm, 0.16, Z + 0.05, B1 - B0, 0.32, 0.12, '#7c6a60', 0); b.box('stone', bm, 3.12, Z + 0.07, B1 - B0, 0.1, 0.18, '#d8b49c', 0);
  ([[7.05, 1.75, 'VEČERKA', 'scent'], [9.7, 2.5, 'POTRAVINY U LÍPY', 'food'], [12.4, 1.9, 'LAHŮDKY', 'cafe']] as const).forEach(([x, w, s, g]) => {
    b.box('flat', x, 1.4, Z + 0.03, w + 0.2, 2.6, 0.08, red, 0); b.sign(x, 1.22, Z + 0.09, w, 1.62, display(r, g), 0.75); b.sign(x, 2.38, Z + 0.09, w, 0.46, plate(s, red, '#ffffff', 512, Math.round((512 * 0.46) / w)), 0.85); b.box('flat', x, 1.22, Z + 0.12, 0.06, 1.62, 0.05, red, 0); shine(x, '#ffe0c0', 5);
  });
  for (const x of [6.9, 8.4, 9.9, 11.4, 12.9]) win(x, 4.1, 0.85, 1.35, { frame: '#5a2c22', nx: 2, ny: 2, lit: 0.45, sill: '#a87c66' });

  // ── mátový dům s bílou štukou
  const C0 = 13.8, C1 = 18.4, mint = '#a9cbb6', teal = '#5f937e', cm = (C0 + C1) / 2;
  b.box('wall', cm, 4.4, Z - 2.6, C1 - C0, 8.8, 5.2, mint, 3); b.box('stone', cm, 0.24, Z + 0.05, C1 - C0, 0.48, 0.12, '#a08a5c', 0);
  for (const x of [C0 + 0.2, C1 - 0.2]) for (let y = 0.7; y < 7; y += 0.42) b.box('stone', x, y, Z + 0.06, 0.4, 0.34, 0.12, teal, 0);
  b.box('stone', cm, 2.72, Z + 0.12, C1 - C0, 0.14, 0.26, teal, 0); b.box('stone', cm, 3.24, Z + 0.1, C1 - C0, 0.1, 0.22, '#b98a4e', 0);
  for (const x of [14.85, 17.35]) { win(x, 1.6, 0.9, 1.5, { frame: '#f2f0e8', nx: 2, ny: 2, lit: 0.7, sill: teal }); b.box('stone', x, 2.45, Z + 0.09, 1.15, 0.1, 0.18, '#e9efe6', 0); }
  b.box('wood', 16.1, 1.15, Z + 0.05, 1.05, 2.3, 0.08, '#3c2a22', 1); b.box('win', 16.1, 2.42, Z + 0.06, 0.95, 0.22, 0.05, '#fff', 0); for (const k of [-0.6, 0.6]) b.box('stone', 16.1 + k, 1.3, Z + 0.09, 0.14, 2.6, 0.16, '#e9efe6', 0);
  for (const x of [14.85, 16.1, 17.35]) { win(x, 4.15, 0.8, 1.3, { frame: '#f2f0e8', nx: 2, ny: 2, lit: 0.4 }); for (const k of [-0.52, 0.52]) b.box('stone', x + k, 4.15, Z + 0.09, 0.12, 1.5, 0.14, teal, 0); b.add('stone', new THREE.CylinderGeometry(0.72, 0.72, 0.16, 3).rotateX(Math.PI / 2).scale(1, 0.35, 1).translate(x, 5.05, Z + 0.12), teal); b.add('stone', new THREE.TorusGeometry(0.13, 0.045, 6, 16).translate(x, 2.98, Z + 0.06), teal); }
  b.sign(17.35, 0.62, Z + 0.08, 0.7, 0.24, plate('KROUŽKY', '#f4f1e6', '#2c5a48', 256, 88), 0.6); shine(16.1, '#ffe6c0', 4.5);

  // ── béžový dům s kamenným přízemím a hnědou stříškou
  const D0 = 18.4, D1 = 23.4, dm = (D0 + D1) / 2, rust = '#7a3820';
  b.box('wall', dm, 4.4, Z - 2.6, D1 - D0, 8.8, 5.2, '#cdb59a', 3); b.cyl('steel', D0 + 0.12, 4, Z + 0.1, 0.06, 8, '#a8351f', 10);
  for (let y = 0; y < 5; y++) for (let i = 0; i < 6; i++) b.box('stone', D0 + 0.62 + i * 0.83, 0.3 + y * 0.56, Z + 0.03, 0.815, 0.545, 0.1, ['#c9a78e', '#c2a088', '#d0b098'][Math.floor(r() * 3)], 0);
  b.box('stone', dm, 2.92, Z + 0.1, D1 - D0, 0.08, 0.2, '#6a5348', 0); b.box('flat', dm, 2.12, Z + 0.34, 4.2, 0.07, 0.62, '#39444a', 0);
  for (const x of [19.35, 21.6, 22.65]) { win(x, 1.4, 0.8, 1.05, { frame: rust, nx: 2, ny: 1, lit: 0.8, z: Z + 0.08 }); win(x, 2.42, 0.8, 0.38, { frame: rust, nx: 1, ny: 1, lit: 0.8, z: Z + 0.08 }); }
  b.box('win', 20.45, 1.05, Z + 0.1, 0.9, 2.05, 0.05, '#d8b890', 0); for (const k of [-0.45, 0, 0.45]) b.box('flat', 20.45 + k, 1.05, Z + 0.14, 0.09, 2.1, 0.06, rust, 0); for (const y of [0.1, 0.6, 1.1, 1.6, 2.05]) b.box('flat', 20.45, y, Z + 0.14, 0.9, 0.07, 0.05, rust, 0); win(20.45, 2.42, 0.9, 0.38, { frame: rust, nx: 1, ny: 1, lit: 0.8, z: Z + 0.08 });
  for (const x of [19.75, 22.05]) win(x, 4.1, 1.65, 1.15, { frame: '#e9e2d4', nx: 3, ny: 1, lit: 0.6, sill: rust }); shine(20.8, '#ffd8a4', 5.5);

  // ── otevřené náměstí
  b.box('pave', 58, -0.06, -14.4, 70, 0.1, 22, '#c9c5bd', 3); b.box('stone', 58, -0.005, Z - 0.05, 70, 0.03, 0.34, '#8f8b84', 0);
  const pane = (x: number, y: number, z: number, w: number, h: number, lit: number, nx = 2, ny = 2, fr = '#efe8d8') => { b.box(r() < lit ? 'win' : 'glass', x, y, z, w, h, 0.04, '#fff', 0); for (let i = 0; i <= nx; i++) b.box('flat', x - w / 2 + (i * w) / nx, y, z + 0.03, 0.035, h, 0.03, fr, 0); for (let i = 0; i <= ny; i++) b.box('flat', x, y - h / 2 + (i * h) / ny, z + 0.03, w + 0.03, 0.035, 0.03, fr, 0); };
  const basic = (color: string) => new THREE.MeshBasicMaterial({ color, fog: false });
  for (const [x, y, z, sx, sy, c] of [[22, -3, -58, 34, 9.6, '#16262f'], [62, -3, -60, 40, 10.6, '#14232c'], [98, -3, -56, 28, 9, '#16262f']] as const) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24).scale(sx, sy, 8), basic(c)); m.position.set(x, y, z); b.group.add(m); }
  for (let i = 0; i < 60; i++) leaf(20 + i * 1.25, 0.7 + r() * 0.8, -23 - r() * 3, 1.1 + r() * 0.8, 9, ['#1a2f24', '#22392a', '#162820'], 1, 0.75);

  // bílý dům kultury na schodech
  const kx = 28.6, kz = -15.5;
  for (let i = 0; i < 7; i++) b.box('far', kx + 1.2, 0.06 + i * 0.12, kz + 2.6 - i * 0.16, 13 - i * 0.24, 0.12, 5, i % 2 ? '#8d8b88' : '#7b7976', 0);
  b.box('far', kx, 2.5, kz - 2, 8, 3.4, 4, '#dcd8ce', 0); b.box('far', kx + 6, 2.15, kz - 3, 4.2, 2.7, 4, '#cfc3ae', 0); b.box('far', kx, 4.25, kz - 2, 8.1, 0.1, 4.1, '#8c877e', 0);
  for (const x of [-1.6, 0.3, 2.2]) b.box('far', kx + x, 2.5, kz + 0.08, 0.22, 3.4, 0.24, '#e8e4da', 0);
  for (let i = 0; i < 4; i++) { b.box('far', kx - 3.7 + i * 0.5, 2.6, kz + 0.06, 0.34, 3, 0.12, '#6a2a22', 0); for (const y of [1.7, 2.6, 3.5]) b.box('win', kx - 3.7 + i * 0.5, y, kz + 0.13, 0.24, 0.5, 0.02, '#c89a70', 0); }
  for (const x of [-0.6, 1.25, 3.1]) for (const y of [2, 3.4]) if (x !== 1.25 || y > 3) pane(kx + x, y, kz + 0.04, 0.5, 0.6, 0.6, 1, 2, '#3a3632'); b.box('wood', kx + 1.25, 1.5, kz + 0.06, 1.2, 1.35, 0.06, '#c0622c', 1);
  for (let i = 0; i < 5; i++) pane(kx + 4.7 + i * 0.5, 2.7, kz - 0.96, 0.46, 0.5, 0.75, 1, 1, '#3a3632'); b.box('far', kx + 5.8, 1.98, kz - 0.6, 2.8, 0.08, 0.9, '#4a4744', 0);
  for (let i = 0; i < 5; i++) b.box('far', kx - 0.4 + i * 1.05, 1.03, kz + 1.35, 0.85, 0.42, 0.5, '#c8c5bf', 0);
  b.cyl('wood', 36.2, 1.4, -17.5, 0.16, 2.8, '#3a2c22', 8); leaf(36.2, 3.2, -17.5, 1.9, 190, ['#152c22', '#1c3829', '#11231b'], 1.25, 0.34);

  // Jiráskovo divadlo: čtyři sloupy, lucerny, červené dveře
  const tx = 42, tz = -13, cr = '#dcc296', cr2 = '#c8aa7c';
  for (let i = 0; i < 4; i++) b.box('far', tx, 0.06 + i * 0.12, tz + 0.55 - i * 0.16, 8 - i * 0.2, 0.12, 2.4, i % 2 ? '#a59c8e' : '#8e867a', 0);
  b.box('far', tx, 2.3, tz - 3, 9.4, 3.9, 3.4, cr2, 0); b.box('far', tx, 4.28, tz - 3, 9.6, 0.12, 3.6, '#7f6a4c', 0); b.box('far', tx, 2.4, tz - 1.3, 7.4, 3.9, 0.5, cr, 0);
  b.box('far', tx, 4.62, tz - 1.1, 8, 0.66, 2.9, cr, 0); b.box('far', tx, 5, tz - 1.05, 8.3, 0.12, 3.1, '#e8d4ac', 0); b.box('brick', tx, 5.3, tz - 1.2, 7.7, 0.5, 2.6, '#a88a68', 1.4); b.box('far', tx, 5.6, tz - 1.2, 7.9, 0.1, 2.8, '#5c6a5c', 0);
  for (const x of [-3.62, -1.22, 1.22, 3.62]) { b.cyl('far', tx + x, 2.42, tz + 0.05, 0.27, 3.76, '#e2cba2', 22, 0.24); b.box('far', tx + x, 4.26, tz + 0.05, 0.62, 0.1, 0.62, '#e8d4ac', 0); }
  for (const x of [-2.42, 0, 2.42]) { pane(tx + x, 3.3, tz - 1.02, 1.15, 0.95, 1, 5, 4); if (x) { pane(tx + x, 1.95, tz - 1.02, 1.15, 0.6, 1, 5, 2); } b.cyl('steel', tx + x, 3.75, tz + 0.1, 0.012, 1, '#3a342c'); b.sph('bulb', tx + x, 3.2, tz + 0.1, 0.09); halo(b, tx + x, 3.2, tz + 0.25, 2.3, '#ffcf8c', 0.8); }
  b.sign(tx, 2.55, tz - 0.96, 1.05, 0.72, canvasTex(420, 288, (c) => { c.fillStyle = '#b3201c'; c.fillRect(0, 0, 420, 288); c.fillStyle = '#1a1214'; c.fillRect(0, 0, 170, 288); c.fillStyle = '#f3e6cc'; c.beginPath(); c.arc(98, 132, 62, 0, 7); c.fill(); c.fillStyle = '#1a1214'; for (const k of [-24, 24]) { c.beginPath(); c.arc(98 + k, 120, 11, 0, 7); c.fill(); } c.lineWidth = 9; c.strokeStyle = '#1a1214'; c.beginPath(); c.arc(98, 140, 32, 0.3, 2.84); c.stroke(); c.fillStyle = '#fff'; c.font = F(58); c.fillText('DNES', 200, 120, 200); c.fillText('HRAJEME', 200, 190, 200); }), 0.95);
  for (let i = 0; i < 4; i++) { b.box('far', tx - 0.63 + i * 0.42, 1.18, tz - 0.98, 0.39, 1.3, 0.08, '#b0481c', 0); b.add('bulb', new THREE.CircleGeometry(0.075, 14).translate(tx - 0.63 + i * 0.42, 1.42, tz - 0.93), '#c89a60'); }
  for (const k of [-1, 1]) { b.box('far', tx + k * 4.15, 0.95, tz - 1.25, 0.55, 0.9, 0.1, '#a5521f', 0); pane(tx + k * 4.15, 2.75, tz - 1.27, 0.5, 2.3, 1, 2, 9); b.box('far', tx + k * 4.1, 0.62, tz + 0.4, 0.5, 0.26, 0.5, '#6a5c4c', 0); leaf(tx + k * 4.1, 0.86, tz + 0.4, 0.26, 26, ['#c8342c', '#d6588c', '#3a6432'], 0.7, 0.09); }
  b.sign(tx, 4.62, tz + 0.37, 5.4, 0.42, canvasTex(1400, 109, (c) => { c.fillStyle = '#3a2614'; c.font = F(80); c.textAlign = 'center'; c.textBaseline = 'middle'; const s = 'JIRÁSKOVO  DIVADLO'; [...s].forEach((q, i) => c.fillText(q, 700 + (i - (s.length - 1) / 2) * 76, 58)); }), 0.8);
  const flags: THREE.Mesh[] = []; for (const [i, c] of ['#b8322a', '#e0b23c', '#2f6a9a'].entries()) { const x = 34.6 + i * 0.95; b.cyl('steel', x, 3, -9.6 - i * 0.6, 0.035, 6, '#c9ced2', 10, 0.022); const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.5, 6, 8), new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.DoubleSide })); m.position.set(x + 0.34, 4, -9.6 - i * 0.6); b.group.add(m); flags.push(m); }

  // škola s hodinovou věží
  const wx = 55.4, sz = -14, ye = '#dcb469', yo = '#c99a4c', cream = '#ecd6a4', cop = '#4f8f7a', S1 = 80;
  b.box('far', (wx + S1) / 2, 1.75, sz - 2, S1 - wx, 3.5, 4, ye, 0); b.box('far', (wx + S1) / 2, 0.68, sz + 0.03, S1 - wx, 1.36, 0.08, yo, 0); for (let y = 0.3; y < 1.3; y += 0.2) b.box('far', (wx + S1) / 2, y, sz + 0.075, S1 - wx, 0.03, 0.03, '#a87c3a', 0);
  for (const [y, h] of [[1.42, 0.09], [2.42, 0.05], [3.42, 0.12]] as const) b.box('far', (wx + S1) / 2, y, sz + 0.1, S1 - wx, h, 0.22, cream, 0); b.add('far', new THREE.CylinderGeometry(0.4, 2.3, 0.75, 4, 1).rotateY(Math.PI / 4).scale(7.4, 1, 1).translate((wx + S1) / 2, 3.84, sz - 2), '#4a3430');
  for (let x = wx + 1.35; x < S1; x += 0.72) { pane(x, 0.86, sz + 0.1, 0.36, 0.62, 0.3, 2, 2, '#8a2f28'); b.add('glass', new THREE.CircleGeometry(0.18, 14, 0, Math.PI).translate(x, 1.17, sz + 0.13)); pane(x, 1.92, sz + 0.03, 0.36, 0.62, 0.4); pane(x, 2.92, sz + 0.03, 0.36, 0.66, 0.3); b.box('far', x, 2.32, sz + 0.05, 0.46, 0.06, 0.1, '#b0553a', 0); }
  for (const x of [59.27, 70.07]) { // štíty
    b.box('far', x, 1.8, sz + 0.1, 0.16, 3.4, 0.2, cream, 0); b.add('far', new THREE.ExtrudeGeometry(new THREE.Shape([[-1.5, 0], [1.5, 0], [1.42, 0.3], [0.95, 0.42], [0.85, 0.9], [0.5, 1.02], [0.4, 1.3], [0, 1.55], [-0.4, 1.3], [-0.5, 1.02], [-0.85, 0.9], [-0.95, 0.42], [-1.42, 0.3]].map(([a, c]) => new THREE.Vector2(a, c))), { depth: 0.3, bevelEnabled: false }).translate(x, 3.45, sz - 0.2), ye);
    for (const k of [-0.32, 0, 0.32]) b.box('glass', x + k, 3.98, sz + 0.12, 0.16, 0.42, 0.04, '#fff', 0); b.box('far', x, 3.82 - 0.13, sz + 0.14, 2.6, 0.06, 0.12, cream, 0); b.box('far', x, 4.42, sz + 0.14, 1.6, 0.06, 0.12, cream, 0); b.sph('far', x, 5.08, sz, 0.09, '#7a6a4c');
  }
  const oct = (rad: number, r2: number, y: number, h: number, id: string, c: string) => b.add(id, new THREE.CylinderGeometry(r2, rad, h, 8, 1).rotateY(Math.PI / 8).translate(wx, y + h / 2, sz - 0.5), c);
  oct(1.02, 1.02, 0, 4.2, 'far', ye); oct(1.07, 1.07, 0, 1.36, 'far', yo); for (const y of [1.38, 2.4, 3.4]) oct(1.12, 1.12, y, 0.09, 'far', cream); oct(1.1, 1.22, 4.04, 0.16, 'far', '#7a5a34'); oct(1.22, 1.22, 4.2, 0.07, 'far', cream);
  oct(0.95, 0.36, 4.27, 0.55, 'far', cop); oct(0.4, 0.4, 4.82, 0.05, 'far', '#2f5a4c'); oct(0.2, 0.2, 4.87, 0.17, 'far', '#3c6e5e'); oct(0.32, 0.03, 5.02, 0.36, 'far', cop); b.cyl('steel', wx, 5.45, sz - 0.5, 0.018, 0.22, '#c9a24a');
  const clock = canvasTex(256, 256, (c) => { c.fillStyle = '#fff4d8'; c.beginPath(); c.arc(128, 128, 122, 0, 7); c.fill(); c.strokeStyle = '#2a4a5a'; c.lineWidth = 12; c.beginPath(); c.arc(128, 128, 116, 0, 7); c.stroke(); c.lineCap = 'round'; for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; c.lineWidth = i % 3 ? 7 : 12; c.beginPath(); c.moveTo(128 + Math.sin(a) * 84, 128 - Math.cos(a) * 84); c.lineTo(128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100); c.stroke(); } c.strokeStyle = '#1c1c20'; c.lineWidth = 13; c.beginPath(); c.moveTo(128, 128); c.lineTo(86, 92); c.stroke(); c.lineWidth = 8; c.beginPath(); c.moveTo(128, 128); c.lineTo(176, 62); c.stroke(); });
  for (let k = -1; k <= 1; k++) { const a = (k * Math.PI) / 4, q = 0.945, X = wx + Math.sin(a) * (q + 0.02), W = sz - 0.5 + Math.cos(a) * (q + 0.02); // tři viditelné strany věže
    b.sign(X, 3.72, W, 0.52, 0.52, clock, 0.8, a); for (const [y, h] of [[0.86, 0.62], [1.92, 0.62], [2.88, 0.62]]) { const o = y < 1 ? 0.06 : 0, X = wx + Math.sin(a) * (q + 0.02 + o), W = sz - 0.5 + Math.cos(a) * (q + 0.02 + o); b.add(r() < 0.4 ? 'win' : 'glass', new THREE.PlaneGeometry(0.34, h).rotateY(a).translate(X, y, W)); b.add('flat', new THREE.BoxGeometry(0.03, h, 0.03).rotateY(a).translate(X, y, W), '#efe8d8'); b.add('flat', new THREE.BoxGeometry(0.36, 0.03, 0.03).rotateY(a).translate(X, y + 0.08, W), '#efe8d8'); }
    b.add('far', new THREE.CylinderGeometry(0.3, 0.3, 0.1, 3).rotateX(Math.PI / 2).rotateY(a).translate(wx + Math.sin(a) * 1.02, 4.38, sz - 0.5 + Math.cos(a) * 1.02), cream); }
  halo(b, wx, 3.72, sz + 0.7, 1.7, '#ffe0a8', 0.35);
  for (const [x, c] of [[58.2, '#2c57a0'], [61, '#8c2a26'], [63.6, '#c4c8cc'], [67, '#2f5a48']] as const) { const m = car(c, false); m.scale.setScalar(0.52); m.position.set(x, 0, sz + 1.5); b.group.add(m); }
  for (const [x, z] of [[49, -17], [51.6, -19], [47.6, -20]]) { b.cyl('wood', x, 0.8, z, 0.08, 1.6, '#3a2c22', 6); leaf(x, 2.2, z, 1.2, 80, dark, 1, 0.24); }
  for (const [x, z] of [[24.5, -10], [48.6, -12], [52.2, -16], [64.6, -11.4]]) { b.cyl('steel', x, 1.7, z, 0.035, 3.4, '#7d868c'); b.sph('bulb', x, 3.42, z, 0.08); halo(b, x, 3.4, z + 0.1, 2.2, '#ffd9a0', 0.8); }

  // ── kašna: vodotrysky přímo z dlažby
  const jets: THREE.Mesh[] = [], jm = new THREE.MeshBasicMaterial({ color: '#cfe6f4', transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending }), sprays: THREE.Sprite[] = [];
  b.box('stone', 28.2, 0.005, -5.5, 5.4, 0.03, 2.6, '#5d6064', 0); for (const x of [25.7, 30.7]) { b.box('steel', x, 0.55, -5.2, 0.34, 1.1, 0.34, '#8b9196', 0); b.box('bulb', x, 0.98, -5.02, 0.22, 0.05, 0.02, '#bcd8f0', 0); }
  for (let i = 0; i < 5; i++) { const x = 26.6 + i * 0.8, g = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.022, 1, 8, 1, true).translate(0, 0.5, 0), jm); g.position.set(x, 0.02, -5.5); b.group.add(g); jets.push(g); sprays.push(halo(b, x, 1.4, -5.45, 0.8, '#bfe0f6', 0.8)); b.cyl('bulb', x, 0.03, -5.5, 0.07, 0.02, '#9fd0f0'); }
  lamps.push({ x: 28.2, y: 0.9, z: -4.6, color: '#9fd4ff', power: 7, range: 6 });

  // ── morový sloup se zlatou sochou
  const mx = 50, mz = -6.2, sand = '#8a7660', sd2 = '#75634f';
  for (let i = 0; i < 3; i++) b.box('stone', mx, 0.07 + i * 0.14, mz, 4 - i * 0.36, 0.14, 3 - i * 0.36, i % 2 ? '#8f8577' : '#7f7668', 0);
  for (const s of [-1, 1]) { b.box('stone', mx + s * 1.05, 0.48, mz + 1.02, 0.95, 0.08, 0.2, sand, 0); b.box('stone', mx + s * 1.05, 0.98, mz + 1.02, 1, 0.09, 0.24, sand, 0); for (let q = 0; q < 4; q++) { b.cyl('stone', mx + s * 1.05 - 0.33 + q * 0.22, 0.73, mz + 1.02, 0.05, 0.44, sand, 8, 0.035); b.sph('stone', mx + s * 1.05 - 0.33 + q * 0.22, 0.65, mz + 1.02, 0.075, sand, 1.2); } for (const k of [0.5, 1.6]) { b.box('stone', mx + s * k, 0.76, mz + 1.02, 0.24, 0.68, 0.28, sd2, 0); b.sph('stone', mx + s * k, 1.18, mz + 1.02, 0.1, sand); } b.box('stone', mx + s * 1.6, 0.74, mz, 0.18, 0.6, 2, sd2, 0); }
  b.box('stone', mx, 1.1, mz, 1.1, 1.4, 1.1, sand, 0); b.box('stone', mx, 1.12, mz + 0.56, 0.72, 0.8, 0.05, sd2, 0); b.box('stone', mx, 1.84, mz, 1.32, 0.12, 1.32, sd2, 0); b.box('stone', mx, 2.02, mz, 0.7, 0.28, 0.7, sand, 0);
  const statue = (x: number, y: number, z: number, h: number, id: string, c: string) => { b.add(id, new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.17, 0.22], [0.13, 0.5], [0.15, 0.66], [0.13, 0.76], [0.045, 0.8], [0, 0.8]].map(([a, q]) => new THREE.Vector2(a * h, q * h)), 14).translate(x, y, z), c); b.sph(id, x + 0.01, y + 0.89 * h, z, 0.075 * h, c, 1.2); for (const s of [-1, 1]) b.add(id, new THREE.CapsuleGeometry(0.035 * h, 0.24 * h, 3, 8).rotateZ(s * 0.75).rotateX(-0.5).translate(x + s * 0.14 * h, y + 0.58 * h, z + 0.09 * h), c); };
  for (const s of [-1, 1]) statue(mx + s * 0.78, 1.18, mz + 0.5, 0.85, 'stone', '#a08c74');
  b.cyl('stone', mx, 3.02, mz, 0.17, 1.75, sand, 18, 0.14); b.box('stone', mx, 3.95, mz, 0.42, 0.13, 0.42, sd2, 0); b.sph('gold', mx, 4.08, mz, 0.12, '#d8a040'); statue(mx, 4.14, mz, 0.62, 'gold', '#e8b04a'); b.add('gold', new THREE.TorusGeometry(0.11, 0.012, 6, 20).translate(mx, 4.72, mz - 0.03), '#fff0b0');
  lamps.push({ x: mx, y: 1.5, z: mz + 2.2, color: '#ffcf90', power: 13, range: 6 });

  // ── mobiliář: třešně v mřížích, lavičky, sloupkové koše, truhlíky, světla
  for (const x of [24.7, 37.6, 46.4, 62.2]) {
    const z = -4.4; b.box('steel', x, 0.012, z, 1.5, 0.03, 1.3, '#3c4144', 0); b.add('steel', new THREE.TorusGeometry(0.2, 0.025, 6, 20).rotateX(Math.PI / 2).translate(x, 0.04, z), '#9aa0a4'); b.cyl('wood', x, 1.4, z, 0.075, 2.8, '#5a4030', 9, 0.05);
    for (const [dx, y] of [[-0.5, 3.4], [0.45, 3.5], [0.05, 3.9]]) b.tube('wood', new V(x, 2.3, z), new V(x + dx, y, z), 0, 0.028, '#5a4030');
    leaf(x, 3.7, z, 1.15, 330, ['#2f5a2c', '#437236', '#264a24'], 0.72, 0.1);
  }
  const bench = (x: number) => { for (let i = 0; i < 4; i++) b.box('wood', x, 0.47, -2.86 + i * 0.12, 1.7, 0.045, 0.095, '#8a5a38', 0.6); for (const s of [-0.68, 0.68]) for (const z of [-0.9, 0.9]) b.box('steel', x + s, 0.22, -2.68 + z * 0.2, 0.06, 0.46, 0.07, '#5b6468', 0, 0, 0); };
  for (const x of [5.2, 15, 39.6, 53.4]) bench(x);
  for (const x of [3.3, 19, 26.2, 40.9, 54.7]) { b.box('steel', x, 0.52, -2.62, 0.24, 1.04, 0.24, '#7d878c', 0); b.add('flat', new THREE.CircleGeometry(0.075, 18).translate(x, 0.84, -2.495), '#0c0e10'); }
  const pots = ['#c81f3c', '#e0588c', '#e88cb0'];
  for (const x of [11, 31.8, 44.2, 57.6]) { b.box('stone', x, 0.26, -2.84, 1.5, 0.52, 0.62, '#8f8f8c', 0);
    for (let i = 0; i < 420; i++) { const a = r() * 6.28, q = Math.sqrt(r()); b.add('cloth', new THREE.IcosahedronGeometry(i % 3 ? 0.05 : 0.055, 0).translate(x + Math.cos(a) * q * 0.85, 0.5 + r() * 0.26 * (1.25 - q * q) - (q > 0.85 ? r() * 0.18 : 0), -2.82 + Math.sin(a) * q * 0.38), i % 3 ? pots[i % 7 % 3] : '#2c5128'); }
    for (const k of [-0.32, 0.3]) { for (let i = 0; i < 7; i++) b.add('cloth', new THREE.SphereGeometry(0.11, 8, 6).scale(0.75, 2.2, 0.16).translate(0, 0.24, 0).rotateZ((i - 3) * 0.33).translate(x + k, 0.62 + (i % 2) * 0.12, -2.9 + (i % 3) * 0.04), i % 2 ? '#3a2430' : '#2f4a2c'); for (let i = 0; i < 5; i++) b.add('cloth', new THREE.IcosahedronGeometry(0.055, 0).translate(x + k + (r() - 0.5) * 0.14, 1.25 + r() * 0.16, -2.88), i % 2 ? '#e8431c' : '#f0862a'); } }
  for (const x of [4.25, 13.8, 18.4, 32.9, 38.4, 47.7, 52.4, 60]) { // vysoké lampy s šikmým panelem
    b.cyl('steel', x, 2.15, -2.5, 0.05, 4.3, '#7a8389', 12, 0.042); b.cyl('steel', x, 0.06, -2.5, 0.1, 0.12, '#5b6468'); b.box('steel', x, 4.24, -2.1, 0.5, 0.05, 0.95, '#7a8389', 0); b.box('bulb', x, 4.2, -2.05, 0.4, 0.03, 0.75, '#fff', 0); halo(b, x, 4.16, -1.9, 2.2, '#ffe0b0');
    lamps.push({ x, y: 3.8, z: -1.3, color: '#ffdcae', power: 17, range: 9 });
  }
  for (const x of [25.5, 43]) lamps.push({ x, y: 3.8, z: -1.3, color: '#ffdcae', power: 15, range: 9 });
  board(2, '#4a1c18', 'DNES', 'jitrnice'); board(13.2, '#1e3b2a', 'AKCE', 'rohlíky'); board(41.8, '#1a1214', 'DIVADLO', 'vyprodáno');
  for (let i = 0; i < 8; i++) junk.push({ kind: 'can', x: 5 + i * 7 + r() * 2, y: 0.1, z: -1.6 + r() * 3 });

  const dome = skyDome([[0, '#0a1230'], [0.42, '#263462'], [0.62, '#6b5480'], [0.76, '#c47a68'], [1, '#e8a868']], undefined, 110); b.group.add(dome);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(L + 40, 9).rotateX(-Math.PI / 2).translate(L / 2, 0, 1.2)); floorUV(floor, 3);
  return {
    group: b.done(), lamps, junk, floor, back: -2.3, rain: false, water: '#dcc8bc', motes: '#ffdcae',
    key: { dir: new V(0.4, 1, 0.65), color: '#f0dccc', power: 1.6 }, rim: { dir: new V(-0.6, 0.5, -1), color: '#b9bccb', power: 1.6 },
    hemi: { sky: '#78828c', ground: '#403a33', power: 1.05 }, fog: { color: '#4a4468', near: 20, far: 95 }, exposure: 1.1, bloom: 0.4, wet: 0.72, grade: { lift: '#0b0a18', gain: '#fff4e8', sat: 1.1 },
    env: envScene('#1c2650', '#7a5a70', '#1d1a1a', [['#ffdcae', 9, [-6, 9, 0], [4, 0.4, 1]], ['#ffdcae', 9, [6, 9, 0], [4, 0.4, 1]], ['#ff9c68', 4, [0, 2, -15], [16, 2.4, 0.4]], ['#7fa4ff', 2.5, [14, 4, -6], [0.4, 5, 5]]]), envPower: 0.78,
    update(t, _dt, cam) {
      dome.position.x = cam;
      jets.forEach((j, i) => { const h = 1.15 + Math.sin(t * 1.3 + i * 0.9) * 0.45 + Math.sin(t * 9 + i * 2) * 0.03; j.scale.set(1, h, 1); sprays[i].position.y = h; });
      flags.forEach((m, k) => { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 0.31; p.setZ(i, Math.sin(t * 2.4 + k + x * 5 + p.getY(i) * 1.6) * 0.1 * x); } p.needsUpdate = true; });
    },
    dispose: disposer(b.group),
  };
}
