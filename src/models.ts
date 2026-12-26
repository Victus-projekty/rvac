// Menší modely: zbraně, bedny, sudy, koše, jídlo, skútr, drobnosti na zemi.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { THINGS, type Thing } from './things.ts';
import type { PickupKind, PropKind, Weapon } from './stages.ts';
import { TEX, canvasTex } from './textures.ts';
import type { JunkKind } from './world.ts';

const mats = new Map<string, THREE.Material>();
const mat = (id: string, f: () => THREE.Material) => { let m = mats.get(id); if (!m) { m = f(); mats.set(id, m); } return m; };
const steel = () => mat('steel', () => new THREE.MeshStandardMaterial({ ...TEX.metal(), metalness: 0.85, color: '#c3c9d2' }));
const dark = () => mat('dark', () => new THREE.MeshStandardMaterial({ color: '#191a1f', roughness: 0.6 }));
const wood = () => mat('wood', () => new THREE.MeshStandardMaterial({ ...TEX.planks(), color: '#ffffff' }));
const gold = () => mat('gold', () => new THREE.MeshStandardMaterial({ color: '#e2ae3c', metalness: 0.95, roughness: 0.24 }));
const paint = (c: string, r = 0.35) => mat('p' + c + r, () => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, clearcoat: 0.7, clearcoatRoughness: 0.2 }));
const matte = (c: string) => mat('m' + c, () => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; return q; };
const grp = (...m: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...m); return g; };
const shadow = (g: THREE.Object3D) => { g.traverse((o) => { o.castShadow = o.receiveShadow = true; }); return g; };

/** Zbraň podél osy +Z, úchop v počátku. tip = kde končí (kvůli stopě). */
export function weaponMesh(w: Weapon): { obj: THREE.Object3D; tip: number } {
  if (w === 'pipe') return { obj: shadow(grp(mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.86, 12).rotateX(Math.PI / 2), steel(), 0, 0, 0.3), mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.07, 12).rotateX(Math.PI / 2), steel(), 0, 0, 0.71), mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.2, 12).rotateX(Math.PI / 2), matte('#241d18'), 0, 0, 0))), tip: 0.75 };
  if (w === 'bottle') { const g = grp(junkMesh('bottle').obj); g.children[0].rotation.x = -Math.PI / 2; g.children[0].position.z = -0.075; g.children[0].rotation.y = 0; return { obj: shadow(g), tip: 0.16 }; }
  if (w === 'cane') return { obj: shadow(grp(mesh(new THREE.CylinderGeometry(0.013, 0.017, 0.98, 12).rotateX(Math.PI / 2), paint('#140d10', 0.2), 0, 0, 0.4), mesh(new THREE.SphereGeometry(0.042, 18, 14), gold(), 0, 0, -0.1), mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.05, 14).rotateX(Math.PI / 2), gold(), 0, 0, -0.05), mesh(new THREE.ConeGeometry(0.018, 0.12, 10).rotateX(Math.PI / 2), steel(), 0, 0, 0.94))), tip: 0.98 };
  if (w === 'hand') { // hodinová ručička z věže
    const s = new THREE.Shape([[-0.03, -0.2], [0.03, -0.2], [0.022, 0.5], [0.1, 0.66], [0.024, 0.8], [0.018, 0.9], [0, 1.08], [-0.018, 0.9], [-0.024, 0.8], [-0.1, 0.66], [-0.022, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)));
    return { obj: shadow(grp(mesh(new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 }).rotateX(Math.PI / 2).translate(0, 0.007, 0), gold()), mesh(new THREE.TorusGeometry(0.07, 0.018, 8, 22).rotateX(Math.PI / 2), gold(), 0, 0, -0.25), mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.2, 12).rotateX(Math.PI / 2), matte('#2c1a10'), 0, 0, 0))), tip: 1.08 };
  }
  if (w === 'cleaver') { const s = new THREE.Shape(); s.moveTo(0, -0.02); s.lineTo(0.3, -0.03); s.lineTo(0.31, 0.12); s.quadraticCurveTo(0.16, 0.15, 0.01, 0.125); s.lineTo(0, -0.02); const g = new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.003, bevelSegments: 1 }).rotateY(-Math.PI / 2).translate(0.004, 0, 0.08); return { obj: shadow(grp(mesh(g, steel()), mesh(new THREE.CapsuleGeometry(0.02, 0.15, 4, 10).rotateX(Math.PI / 2), matte('#3b2314'), 0, 0, 0))), tip: 0.4 }; }
  const g = grp(mesh(new THREE.CylinderGeometry(0.034, 0.034, 1.05, 14).rotateX(Math.PI / 2), steel(), 0, 0, 0.42)); // kotva
  const arc = mesh(new THREE.TorusGeometry(0.3, 0.042, 10, 26, Math.PI).rotateX(Math.PI / 2), steel(), 0, 0, 0.64); g.add(arc);
  for (const s of [-1, 1]) g.add(mesh(new THREE.ConeGeometry(0.085, 0.2, 4).rotateX(-Math.PI / 2), steel(), s * 0.3, 0, 0.58));
  g.add(mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.5, 12).rotateZ(Math.PI / 2), steel(), 0, 0, 0.12), mesh(new THREE.TorusGeometry(0.07, 0.017, 8, 20), steel(), 0, 0, -0.17));
  return { obj: shadow(g), tip: 1.0 };
}

/** Věc se středem v počátku: stejná leží, nese se i letí. */
export function thingMesh(k: Thing, id: number): THREE.Group {
  const g = new THREE.Group();
  if (k === 'pipe') { const p = weaponMesh('pipe').obj; p.position.z = -0.3; g.add(p); } else if (k === 'crate' || k === 'barrel' || k === 'bin') { const m = propMesh(k); m.position.y = -THINGS[k].h; g.add(m); } else g.add(junkMesh(k).obj);
  g.userData.id = id; return g;
}
function crateGeo(): THREE.BufferGeometry {
  const g: THREE.BufferGeometry[] = [], b = (w: number, h: number, d: number, x: number, y: number, z: number, rz = 0) => { const q = new THREE.BoxGeometry(w, h, d); const u = q.attributes.uv as THREE.BufferAttribute; const o = Math.random(); for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 0.55 + o, u.getY(i) * Math.max(0.17, h * 0.9) + Math.round(o * 6) / 6); if (rz) q.rotateZ(rz); g.push(q.translate(x, y, z)); };
  const S = 0.6;
  for (let k = 0; k < 4; k++) for (const [i, y] of [0.075, 0.225, 0.375, 0.525].entries()) { const n = g.length; b(S, 0.138, 0.024, 0, y, S / 2 - 0.02); void i; for (let q = n; q < g.length; q++) g[q].rotateY((k * Math.PI) / 2); }
  for (let k = 0; k < 4; k++) { const n = g.length; b(0.07, S, 0.03, -S / 2 + 0.035, S / 2, S / 2 + 0.004); b(0.07, S, 0.03, S / 2 - 0.035, S / 2, S / 2 + 0.004); b(0.07, 0.7, 0.02, 0, S / 2, S / 2, 0.8); for (let q = n; q < g.length; q++) g[q].rotateY((k * Math.PI) / 2); }
  for (let i = 0; i < 4; i++) b(S, 0.024, 0.138, 0, S - 0.012, -0.225 + i * 0.15);
  return mergeGeometries(g)!;
}
let cg: THREE.BufferGeometry | null = null, keg = false;
/** V Kamenici místo barelů stojí pivní sudy, chovají se stejně. */
export const setKeg = (on: boolean) => { keg = on; };
export function propMesh(k: PropKind): THREE.Object3D {
  if (k === 'crate') return mesh((cg ??= crateGeo()), wood());
  if (k === 'barrel' && keg) {
    const pts = [[0, 0.06], [0.2, 0.06], [0.235, 0], [0.262, 0], [0.262, 0.11], [0.275, 0.15], [0.28, 0.24], [0.292, 0.255], [0.292, 0.29], [0.28, 0.305], [0.28, 0.5], [0.292, 0.515], [0.292, 0.55], [0.28, 0.565], [0.275, 0.65], [0.262, 0.69], [0.262, 0.8], [0.235, 0.8], [0.225, 0.72], [0, 0.74]].map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.Group(), label = canvasTex(1024, 128, (c) => { c.fillStyle = '#a8232a'; c.fillRect(0, 0, 1024, 128); c.fillStyle = '#f4e8c8'; c.font = "900 88px 'Avenir Next Condensed','Arial Narrow',sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let i = 0; i < 4; i++) c.fillText('PIVO', 128 + i * 256, 68); });
    g.add(mesh(new THREE.LatheGeometry(pts, 32), mat('keg', () => new THREE.MeshStandardMaterial({ ...TEX.metal(), color: '#c9ced4', metalness: 0.75 }))), mesh(new THREE.CylinderGeometry(0.284, 0.284, 0.17, 32, 1, true), mat('keglab', () => new THREE.MeshStandardMaterial({ map: label, roughness: 0.6 })), 0, 0.4, 0), mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 14), dark(), 0, 0.76, 0)); return g;
  }
  if (k === 'barrel') {
    const pts = [[0, 0], [0.26, 0], [0.275, 0.02], [0.275, 0.24], [0.292, 0.262], [0.275, 0.285], [0.275, 0.52], [0.292, 0.542], [0.275, 0.565], [0.275, 0.8], [0.262, 0.82], [0.25, 0.8], [0, 0.8]].map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.Group(), body = mesh(new THREE.LatheGeometry(pts, 32), mat('barrel', () => new THREE.MeshStandardMaterial({ ...TEX.corrugated(), normalMap: TEX.metal().normalMap, color: '#d96a28', metalness: 0.35 }))), band = mesh(new THREE.CylinderGeometry(0.277, 0.277, 0.12, 32, 1, true), matte('#e9e2d2'), 0, 0.4, 0);
    g.add(body, band, mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10), steel(), 0.13, 0.81, 0)); return g;
  }
  const g = new THREE.Group(); // odpadkový koš
  g.add(mesh(new THREE.CylinderGeometry(0.27, 0.22, 0.72, 24, 1), mat('bin', () => new THREE.MeshStandardMaterial({ ...TEX.metal(), color: '#5f8a72', metalness: 0.45 })), 0, 0.38, 0), mesh(new THREE.CylinderGeometry(0.19, 0.29, 0.09, 24), mat('binlid', () => new THREE.MeshStandardMaterial({ ...TEX.metal(), color: '#4b6e5b', metalness: 0.5 })), 0, 0.79, 0), mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 14), steel(), 0, 0.85, 0));
  for (const y of [0.2, 0.55]) g.add(mesh(new THREE.TorusGeometry(0.235 + y * 0.055, 0.014, 6, 28).rotateX(Math.PI / 2), steel(), 0, y, 0));
  return g;
}
export function pickupMesh(k: PickupKind): THREE.Object3D {
  if (k === 'pipe') { const g = grp(weaponMesh('pipe').obj); g.children[0].rotation.y = Math.PI / 2; g.children[0].position.set(-0.3, 0.04, 0); return g; }
  if (k === 'coin') { const g = new THREE.Group(); for (let i = 0; i < 5; i++) { const c = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.022, 24), gold(), (i % 2) * 0.016, 0.02 + i * 0.026, (i % 3) * 0.01); g.add(c); } g.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.022, 24).rotateX(1.2), gold(), 0.17, 0.09, 0.04)); return g; }
  // párek v rohlíku na tácku
  const g = new THREE.Group(); const bun = mat('bun', () => new THREE.MeshPhysicalMaterial({ color: '#d08a3e', roughness: 0.55, clearcoat: 0.3 })), sau = mat('sau', () => new THREE.MeshPhysicalMaterial({ color: '#a8341c', roughness: 0.3, clearcoat: 0.8 }));
  g.add(mesh(new RoundedBoxGeometry(0.52, 0.03, 0.26, 2, 0.012), matte('#f2ede0'), 0, 0.02, 0));
  for (const s of [-1, 1]) { const b = mesh(new THREE.CapsuleGeometry(0.052, 0.28, 6, 14).rotateZ(Math.PI / 2), bun, 0, 0.085, s * 0.043); b.rotation.x = s * 0.35; g.add(b); }
  g.add(mesh(new THREE.CapsuleGeometry(0.034, 0.38, 6, 14).rotateZ(Math.PI / 2), sau, 0, 0.125, 0));
  const pts = Array.from({ length: 13 }, (_, i) => new THREE.Vector3(-0.18 + i * 0.03, 0.16, i % 2 ? 0.014 : -0.014)); g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0085, 6), matte('#f0c020')));
  return g;
}
export function scooterMesh(): { obj: THREE.Group; wheels: THREE.Object3D[] } {
  const g = new THREE.Group(), c = paint('#d8b41c', 0.28), wheels: THREE.Object3D[] = []; // čelem k +Z
  const wheel = (z: number) => { const w = grp(mesh(new THREE.TorusGeometry(0.19, 0.065, 12, 26).rotateY(Math.PI / 2), dark()), mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 16).rotateZ(Math.PI / 2), steel())); for (let i = 0; i < 5; i++) { const s = mesh(new THREE.BoxGeometry(0.075, 0.03, 0.2), dark()); s.rotation.x = (i * Math.PI) / 5; w.add(s); } w.position.set(0, 0.25, z); wheels.push(w); g.add(w); };
  wheel(0.62); wheel(-0.52);
  g.add(mesh(new RoundedBoxGeometry(0.32, 0.12, 0.52, 3, 0.05), dark(), 0, 0.27, 0.12));
  const shield = mesh(new RoundedBoxGeometry(0.42, 0.66, 0.09, 4, 0.04), c, 0, 0.6, 0.42); shield.rotation.x = 0.28; g.add(shield);
  g.add(mesh(new THREE.SphereGeometry(0.2, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.62, 0.8, 1.25), c, 0, 0.36, 0.62));
  const tail = mesh(new THREE.SphereGeometry(0.3, 24, 18).scale(0.72, 0.72, 1.35), c, 0, 0.5, -0.4); g.add(tail);
  g.add(mesh(new RoundedBoxGeometry(0.27, 0.1, 0.62, 4, 0.05), matte('#2a1c16'), 0, 0.72, -0.3));
  const col = mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.6, 10), steel(), 0, 0.78, 0.44); col.rotation.x = -0.28; g.add(col);
  g.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.64, 10).rotateZ(Math.PI / 2), steel(), 0, 1.04, 0.36)); for (const s of [-1, 1]) { g.add(mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.12, 10).rotateZ(Math.PI / 2), dark(), s * 0.29, 1.04, 0.36)); g.add(mesh(new THREE.SphereGeometry(0.05, 12, 8).scale(1.2, 0.9, 0.3), steel(), s * 0.27, 1.2, 0.36)); }
  g.add(mesh(new THREE.SphereGeometry(0.11, 18, 14), c, 0, 1.0, 0.42)); g.add(mesh(new THREE.CircleGeometry(0.08, 20), mat('hl', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5, 3.4) })), 0, 1.0, 0.531)); g.add(mesh(new THREE.BoxGeometry(0.16, 0.06, 0.02), mat('tl', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.3, 0.2) })), 0, 0.55, -0.79));
  g.add(mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.4, 10).rotateX(Math.PI / 2), steel(), 0.17, 0.24, -0.55));
  return { obj: g, wheels };
}

export interface JunkDef { obj: THREE.Object3D; shape: ['box', number, number, number] | ['ball', number] | ['cyl', number, number]; mass: number; y: number }
const cardboard = () => mat('card', () => new THREE.MeshStandardMaterial({ roughness: 0.95, map: canvasTex(256, 256, (c) => { c.fillStyle = '#a97c4e'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '60,38,18' : '230,190,140'},.07)`; c.fillRect(Math.random() * 256, 0, 1.5, 256); } c.fillStyle = 'rgba(206,176,128,.9)'; c.fillRect(0, 112, 256, 32); c.strokeStyle = 'rgba(50,30,14,.6)'; c.strokeRect(3, 3, 250, 250); c.fillStyle = 'rgba(50,30,14,.75)'; c.font = '900 30px sans-serif'; c.fillText('↑↑ KŘEHKÉ', 26, 206); }) }));
export function junkMesh(k: JunkKind): JunkDef {
  switch (k) {
    case 'box': { const s = 0.36 + Math.random() * 0.07; return { obj: mesh(new THREE.BoxGeometry(s, s * 0.95, s), cardboard()), shape: ['box', s / 2, s * 0.475, s / 2], mass: 1.4, y: 0 }; }
    case 'can': return { obj: mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.12, 14), Math.random() < 0.5 ? paint('#c22a2a') : paint('#2a62b4')), shape: ['cyl', 0.06, 0.034], mass: 0.1, y: 0 };
    case 'bottle': { const g = new THREE.LatheGeometry([[0, 0], [0.036, 0], [0.038, 0.14], [0.03, 0.18], [0.014, 0.21], [0.014, 0.27], [0, 0.27]].map(([x, y]) => new THREE.Vector2(x, y - 0.135)), 16); return { obj: mesh(g, mat('gl', () => new THREE.MeshPhysicalMaterial({ color: '#2f6a34', roughness: 0.08, transparent: true, opacity: 0.8, clearcoat: 1 }))), shape: ['cyl', 0.13, 0.036], mass: 0.3, y: 0 }; }
    case 'cone': return { obj: shadow(grp(mesh(new THREE.ConeGeometry(0.14, 0.5, 18), matte('#e8591c'), 0, 0.02, 0), mesh(new THREE.CylinderGeometry(0.062, 0.092, 0.1, 18), matte('#f4f0e6'), 0, 0.04, 0), mesh(new THREE.BoxGeometry(0.36, 0.03, 0.36), matte('#e8591c'), 0, -0.23, 0))), shape: ['cyl', 0.24, 0.16], mass: 0.9, y: 0 };
    case 'tyre': return { obj: mesh(new THREE.TorusGeometry(0.24, 0.09, 12, 28).rotateX(Math.PI / 2), dark()), shape: ['cyl', 0.09, 0.33], mass: 5, y: 0 };
    case 'fruit': { const c = ['#d8402a', '#f08c1c', '#7fae34', '#e8c93a'][Math.floor(Math.random() * 4)]; return { obj: mesh(new THREE.SphereGeometry(0.055, 14, 10), paint(c, 0.4)), shape: ['ball', 0.055], mass: 0.2, y: 0 }; }
    case 'chair': { const g = new THREE.Group(), m = paint('#b8402e', 0.5); g.add(mesh(new RoundedBoxGeometry(0.4, 0.035, 0.4, 2, 0.015), m, 0, 0.03, 0), mesh(new RoundedBoxGeometry(0.4, 0.22, 0.03, 2, 0.012), m, 0, 0.36, -0.19)); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(mesh(new THREE.CylinderGeometry(0.013, 0.013, z < 0 ? 0.92 : 0.45, 8), steel(), x * 0.17, z < 0 ? 0.0 : -0.2, z * 0.17)); return { obj: g, shape: ['box', 0.2, 0.43, 0.2], mass: 3, y: 0.0 }; }
    case 'bag': { const g = new THREE.IcosahedronGeometry(0.22, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const n = 1 + Math.sin(p.getX(i) * 31) * Math.cos(p.getZ(i) * 27) * 0.09; p.setXYZ(i, p.getX(i) * n, p.getY(i) * n * 0.9 + (p.getY(i) > 0.17 ? 0.07 : 0), p.getZ(i) * n); } g.computeVertexNormals(); return { obj: mesh(g, paint('#15161b', 0.42)), shape: ['ball', 0.2], mass: 1.6, y: 0 }; }
    case 'buoy': return { obj: shadow(grp(mesh(new THREE.SphereGeometry(0.17, 20, 14), paint('#d8461e')), mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.06, 24), matte('#f2ede0')))), shape: ['ball', 0.17], mass: 0.8, y: 0 };
    default: return { obj: shadow(grp(mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.24, 18), mat('terra', () => new THREE.MeshStandardMaterial({ color: '#b5613a', roughness: 0.85 })), 0, -0.05, 0), mesh(new THREE.IcosahedronGeometry(0.17, 1).scale(1, 0.85, 1), mat('leaf', () => new THREE.MeshStandardMaterial({ color: '#4c7a36', roughness: 0.8, flatShading: true })), 0, 0.17, 0))), shape: ['cyl', 0.17, 0.14], mass: 2, y: 0 };
  }
}
/** Úlomky po rozbití. */
export function fragments(k: PropKind | 'chair' | 'box' | 'pot' | 'bottle'): JunkDef[] {
  const out: JunkDef[] = [], R = Math.random;
  if (k === 'bottle') { for (let i = 0; i < 9; i++) { const s = 0.015 + R() * 0.03; out.push({ obj: mesh(new THREE.TetrahedronGeometry(s), mat('shard', () => new THREE.MeshPhysicalMaterial({ color: '#2f6a34', roughness: 0.08, clearcoat: 1 }))), shape: ['box', s * 0.6, s * 0.3, s * 0.6], mass: 0.05, y: 0.9 + R() * 0.4 }); } return out; }
  if (k === 'pot') { for (let i = 0; i < 9; i++) { const g = new THREE.CylinderGeometry(0.15, 0.12, 0.1 + R() * 0.08, 4, 1, true, 0, 0.9).translate(-0.05, 0, -0.12); out.push({ obj: mesh(g, mat('terra2', () => new THREE.MeshStandardMaterial({ color: '#b5613a', roughness: 0.85, side: THREE.DoubleSide }))), shape: ['box', 0.05, 0.05, 0.012], mass: 0.2, y: 0.3 + R() * 0.4 }); } out.push({ obj: mesh(new THREE.IcosahedronGeometry(0.15, 1).scale(1, 0.85, 1), mat('leaf', () => new THREE.MeshStandardMaterial({ color: '#4c7a36', roughness: 0.8, flatShading: true }))), shape: ['ball', 0.13], mass: 0.3, y: 0.6 }); return out; }
  if (k === 'box') { for (let i = 0; i < 6; i++) { const w = 0.18 + R() * 0.16; out.push({ obj: mesh(new THREE.BoxGeometry(w, 0.008, w), cardboard()), shape: ['box', w / 2, 0.006, w / 2], mass: 0.1, y: 0.3 + R() * 0.4 }); } return out; }
  if (k === 'chair') { const m = paint('#b8402e', 0.5); out.push({ obj: mesh(new RoundedBoxGeometry(0.4, 0.035, 0.4, 2, 0.015), m), shape: ['box', 0.2, 0.018, 0.2], mass: 1, y: 0.6 }, { obj: mesh(new RoundedBoxGeometry(0.4, 0.22, 0.03, 2, 0.012), m), shape: ['box', 0.2, 0.11, 0.016], mass: 0.6, y: 0.8 }); for (let i = 0; i < 4; i++) out.push({ obj: mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.45, 8), steel()), shape: ['cyl', 0.225, 0.014], mass: 0.3, y: 0.4 + R() * 0.4 }); return out; }
  if (k === 'crate') for (let i = 0; i < 15; i++) { const l = 0.2 + R() * 0.36, w = 0.05 + R() * 0.08, g = new THREE.BoxGeometry(l, 0.022, w), u = g.attributes.uv as THREE.BufferAttribute; for (let q = 0; q < u.count; q++) u.setXY(q, u.getX(q) * l + i, u.getY(q) * 0.15 + (i % 6) / 6); out.push({ obj: mesh(g, wood()), shape: ['box', l / 2, 0.012, w / 2], mass: 0.4, y: 0.05 + R() * 0.5 }); }
  else if (k === 'barrel') { for (let i = 0; i < 9; i++) { const g = new THREE.CylinderGeometry(0.275, 0.275, 0.24 + R() * 0.3, 8, 1, true, 0, 0.7).translate(-0.09, 0, -0.25); out.push({ obj: mesh(g, mat(keg ? 'kfr' : 'bfr', () => new THREE.MeshStandardMaterial({ ...TEX.metal(), color: keg ? '#c9ced4' : '#d96a28', metalness: 0.4, side: THREE.DoubleSide }))), shape: ['box', 0.1, 0.16, 0.02], mass: 0.7, y: 0.1 + R() * 0.6 }); } out.push({ obj: mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.02, 24), steel()), shape: ['cyl', 0.012, 0.27], mass: 1, y: 0.8 }); } else {
    out.push({ obj: mesh(new THREE.CylinderGeometry(0.19, 0.29, 0.09, 24), mat('binlid', () => new THREE.MeshStandardMaterial({ ...TEX.metal(), color: '#4b6e5b', metalness: 0.5 }))), shape: ['cyl', 0.045, 0.27], mass: 1, y: 0.8 }, { obj: mesh(new THREE.CylinderGeometry(0.27, 0.22, 0.7, 24, 1, true), mat('binb', () => new THREE.MeshStandardMaterial({ ...TEX.metal(), color: '#5f8a72', metalness: 0.45, side: THREE.DoubleSide }))), shape: ['cyl', 0.35, 0.25], mass: 3, y: 0.38 });
    for (let i = 0; i < 9; i++) { const j = junkMesh((['can', 'bottle', 'fruit'] as const)[i % 3]); j.y = 0.3 + R() * 0.5; out.push(j); }
  }
  return out;
}
