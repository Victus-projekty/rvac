// Čtyři čtvrti ve 3D: geometrie, světla, obloha, pohyblivé kulisy.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Theme } from './stages.ts';
import { TEX, canvasTex, softDot, type Maps } from './textures.ts';

export interface Lamp { x: number; y: number; z: number; color: string; power: number; range: number; flick?: number }
export type JunkKind = 'box' | 'can' | 'bottle' | 'cone' | 'tyre' | 'fruit' | 'chair' | 'bag' | 'buoy' | 'pot';
export interface Junk { kind: JunkKind; x: number; y: number; z: number; r?: number }
export interface World {
  group: THREE.Group; lamps: Lamp[]; junk: Junk[];
  key: { dir: THREE.Vector3; color: string; power: number }; rim: { dir: THREE.Vector3; color: string; power: number };
  hemi: { sky: string; ground: string; power: number }; fog: { color: string; near: number; far: number };
  env: THREE.Scene; envPower: number; exposure: number; bloom: number; wet: number; grade: { lift: string; gain: string; sat: number };
  floor: THREE.Mesh; back: number; water: string; update(t: number, dt: number, cam: number): void; rain: boolean; motes: string;
  dispose(): void;
}
type RND = () => number;
const rng = (s: number): RND => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Sbírá tvary podle materiálu a slije je do několika velkých sítí. */
class Builder {
  mats = new Map<string, { m: THREE.Material; g: THREE.BufferGeometry[]; cast: boolean }>();
  group = new THREE.Group();
  mat(id: string, m: () => THREE.Material, cast = true) { if (!this.mats.has(id)) this.mats.set(id, { m: m(), g: [], cast }); return id; }
  surf(id: string, maps: Maps, o: THREE.MeshStandardMaterialParameters = {}, cast = true) { return this.mat(id, () => new THREE.MeshStandardMaterial({ ...maps, vertexColors: true, ...o }), cast); }
  glow(id: string, color: string, k: number) { return this.mat(id, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), vertexColors: true, toneMapped: true }), false); }
  add(id: string, g: THREE.BufferGeometry, tint = '#ffffff', uv = 0) {
    const n = g.toNonIndexed ? (g.index ? g.toNonIndexed() : g) : g;
    const c = new THREE.Color(tint), k = n.attributes.position.count, a = new Float32Array(k * 3);
    for (let i = 0; i < k; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    n.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (uv > 0) { // mapování ve skutečných metrech podle směru plochy
      const p = n.attributes.position, m = n.attributes.normal, u = n.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < k; i++) {
        const ax = Math.abs(m.getX(i)), ay = Math.abs(m.getY(i)), az = Math.abs(m.getZ(i));
        if (ay > ax && ay > az) u.setXY(i, p.getX(i) / uv, p.getZ(i) / uv); else if (ax > az) u.setXY(i, p.getZ(i) / uv, p.getY(i) / uv); else u.setXY(i, p.getX(i) / uv, p.getY(i) / uv);
      }
    }
    for (const key of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(key)) n.deleteAttribute(key);
    this.mats.get(id)!.g.push(n);
  }
  box(id: string, x: number, y: number, z: number, w: number, h: number, d: number, tint = '#fff', uv = 1.6, ry = 0, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (uv > 0) { const b = g.toNonIndexed(); const p = b.attributes.position, m = b.attributes.normal, u = b.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const ax = Math.abs(m.getX(i)), ay = Math.abs(m.getY(i)); const o = x * 0.37 + z; if (ay > 0.5) u.setXY(i, (p.getX(i) + o) / uv, p.getZ(i) / uv); else if (ax > 0.5) u.setXY(i, (p.getZ(i) + o) / uv, (p.getY(i) + y) / uv); else u.setXY(i, (p.getX(i) + o) / uv, (p.getY(i) + y) / uv); } if (rz) b.rotateZ(rz); if (ry) b.rotateY(ry); this.add(id, b.translate(x, y, z), tint); return; }
    if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry);
    this.add(id, g.translate(x, y, z), tint);
  }
  cyl(id: string, x: number, y: number, z: number, r: number, h: number, tint = '#fff', seg = 14, r2 = r, rx = 0, rz = 0) { const g = new THREE.CylinderGeometry(r2, r, h, seg); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); this.add(id, g.translate(x, y, z), tint); }
  sph(id: string, x: number, y: number, z: number, r: number, tint = '#fff', sy = 1) { this.add(id, new THREE.SphereGeometry(r, 14, 10).scale(1, sy, 1).translate(x, y, z), tint); }
  tube(id: string, a: THREE.Vector3, b: THREE.Vector3, sag: number, r: number, tint = '#fff') { const m = a.clone().add(b).multiplyScalar(0.5); m.y -= sag; this.add(id, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 14, r, 5), tint); }
  sign(x: number, y: number, z: number, w: number, h: number, tex: THREE.Texture, glow: number, ry = 0) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow > 0 ? new THREE.MeshBasicMaterial({ map: tex, transparent: true, color: new THREE.Color(glow, glow, glow) }) : new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.7 }));
    m.position.set(x, y, z); m.rotation.y = ry; this.group.add(m); return m;
  }
  done(): THREE.Group {
    for (const { m, g, cast } of this.mats.values()) {
      if (!g.length) continue;
      const mesh = new THREE.Mesh(mergeGeometries(g, false), m);
      mesh.castShadow = cast; mesh.receiveShadow = cast; this.group.add(mesh);
      g.forEach((q) => q.dispose());
    }
    return this.group;
  }
}
const font = "900 %px 'Avenir Next Condensed','Arial Narrow',system-ui,sans-serif";
const F = (n: number) => font.replace('%', String(n));
export const neon = (s: string, color: string, w = 512, h = 128) => canvasTex(w, h, (c) => {
  c.font = F(h * 0.66); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.shadowColor = color; c.shadowBlur = h * 0.16; c.strokeStyle = color; c.lineWidth = h * 0.05; c.strokeText(s, w / 2, h / 2, w * 0.92); c.shadowBlur = 0; c.strokeStyle = '#fff'; c.globalAlpha = 0.75; c.lineWidth = h * 0.014; c.strokeText(s, w / 2, h / 2, w * 0.92);
});
const plate = (s: string, bg: string, fg: string, w = 512, h = 128, sub = '') => canvasTex(w, h, (c) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = fg; c.lineWidth = 4; c.strokeRect(8, 8, w - 16, h - 16); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = F(h * (sub ? 0.46 : 0.6)); c.fillText(s, w / 2, h * (sub ? 0.4 : 0.52), w * 0.9); if (sub) { c.font = F(h * 0.2); c.fillText(sub, w / 2, h * 0.78, w * 0.9); } });
const poster = (r: RND, big: string, small: string, hue: number) => canvasTex(256, 360, (c) => {
  const g = c.createLinearGradient(0, 0, 0, 360); g.addColorStop(0, `hsl(${hue},55%,42%)`); g.addColorStop(1, `hsl(${hue + 40},60%,16%)`); c.fillStyle = g; c.fillRect(0, 0, 256, 360);
  c.fillStyle = `hsla(${hue + 170},70%,62%,.9)`; c.beginPath(); c.arc(80 + r() * 96, 130 + r() * 40, 62, 0, 7); c.fill();
  c.fillStyle = 'rgba(10,8,14,.8)'; for (let i = 0; i < 5; i++) c.fillRect(20 + i * 46, 200 - r() * 70, 34, 160);
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = F(52); c.fillText(big, 128, 268, 230); c.font = F(20); c.fillText(small, 128, 300, 230);
  c.strokeStyle = 'rgba(255,255,255,.12)'; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(r() * 256, 0); c.lineTo(r() * 256, 360); c.stroke(); }
});
/** Pás oken pro vzdálené domy. */
const windows = (r: RND, lit: number, wall: string, cols = 12, rows = 16, warm = true) => canvasTex(512, 512, (c) => {
  c.fillStyle = wall; c.fillRect(0, 0, 512, 512);
  const w = 512 / cols, h = 512 / rows;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const on = r() < lit;
    c.fillStyle = on ? (r() < 0.8 === warm ? `hsl(${32 + r() * 16},85%,${48 + r() * 24}%)` : `hsl(${195 + r() * 20},60%,${55 + r() * 20}%)`) : `rgba(${warm ? '18,24,40' : '40,34,46'},.85)`;
    c.fillRect(x * w + w * 0.24, y * h + h * 0.2, w * 0.52, h * 0.58);
    if (on && r() < 0.4) { c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x * w + w * 0.24, y * h + h * 0.2, w * 0.52, h * (0.15 + r() * 0.25)); }
  }
});
function skyDome(stops: [number, string][], sun?: { x: number; y: number; color: string; size: number }, stars = 0): THREE.Mesh {
  const r = rng(5);
  const t = canvasTex(1024, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512); stops.forEach(([p, k]) => g.addColorStop(p, k)); c.fillStyle = g; c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < stars; i++) { c.fillStyle = `rgba(255,255,255,${r() * 0.7})`; c.fillRect(r() * 1024, r() * 250, 1.3, 1.3); }
    for (let i = 0; i < 46; i++) { const x = r() * 1024, y = 150 + r() * 190, w = 60 + r() * 190; const q = c.createRadialGradient(x, y, 0, x, y, w); q.addColorStop(0, stops[Math.min(stops.length - 1, 2)][1]); q.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = 0.16; c.fillStyle = q; c.save(); c.translate(0, y); c.scale(1, 0.18); c.translate(0, -y); c.fillRect(x - w, y - w, w * 2, w * 2); c.restore(); }
    c.globalAlpha = 1;
    if (sun) { const q = c.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, sun.size * 5); q.addColorStop(0, sun.color); q.addColorStop(0.13, sun.color); q.addColorStop(0.2, 'rgba(255,190,120,.5)'); q.addColorStop(1, 'rgba(255,150,90,0)'); c.fillStyle = q; c.fillRect(0, 0, 1024, 512); }
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(190, 95), new THREE.MeshBasicMaterial({ map: t, fog: false, depthWrite: false }));
  m.position.set(0, 22, -75); m.renderOrder = -10;
  return m;
}
/** Výloha: teplé světlo uvnitř, police se zbožím, lampa, rám a odlesk skla. */
function shopTex(r: RND): THREE.CanvasTexture {
  return canvasTex(640, 460, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 460); g.addColorStop(0, '#ffcf86'); g.addColorStop(0.45, '#c97f3c'); g.addColorStop(1, '#4a2614'); c.fillStyle = g; c.fillRect(0, 0, 640, 460);
    const cols = ['#7a2f22', '#3d5c3a', '#28465e', '#8a6a2a', '#5e2c4a', '#b8593a', '#d8c090'];
    for (let y = 0; y < 3; y++) {
      const by = 170 + y * 100; let x = 14;
      while (x < 620) { const w = 16 + r() * 34, h = 28 + r() * 46; c.fillStyle = cols[Math.floor(r() * cols.length)]; c.globalAlpha = 0.9; if (r() < 0.4) { c.beginPath(); c.ellipse(x + w / 2, by - h / 2, w / 2, h / 2, 0, 0, 7); c.fill(); } else { c.fillRect(x, by - h, w, h); c.fillStyle = 'rgba(255,225,160,.28)'; c.fillRect(x + 2, by - h + 3, 4, h - 6); } x += w + 3 + r() * 14; }
      c.globalAlpha = 1; c.fillStyle = '#3a1e10'; c.fillRect(0, by, 640, 11); c.fillStyle = 'rgba(255,205,130,.35)'; c.fillRect(0, by, 640, 2);
    }
    for (const x of [150, 330, 500]) { c.strokeStyle = '#2a160c'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 46); c.stroke(); const q = c.createRadialGradient(x, 58, 3, x, 58, 90); q.addColorStop(0, '#fff6d8'); q.addColorStop(0.16, 'rgba(255,230,160,.85)'); q.addColorStop(1, 'rgba(255,200,120,0)'); c.fillStyle = q; c.fillRect(x - 90, 0, 180, 150); }
    c.fillStyle = 'rgba(200,220,255,.10)'; for (const x of [60, 380]) { c.beginPath(); c.moveTo(x, 460); c.lineTo(x + 190, 0); c.lineTo(x + 270, 0); c.lineTo(x + 80, 460); c.fill(); }
    c.fillStyle = '#1c0f0a'; for (const x of [0, 315, 630]) c.fillRect(x, 0, 10, 460); c.fillRect(0, 0, 640, 9); c.fillRect(0, 450, 640, 10); c.fillRect(0, 108, 640, 7);
  });
}
function envScene(sky: string, mid: string, ground: string, boxes: [string, number, V3, V3][]): THREE.Scene {
  const s = new THREE.Scene();
  const g = new THREE.SphereGeometry(20, 24, 16), p = g.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color(sky), b = new THREE.Color(mid), d = new THREE.Color(ground), o = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 20; if (y > 0) o.lerpColors(b, a, Math.min(1, y * 1.6)); else o.lerpColors(b, d, Math.min(1, -y * 4)); c[i * 3] = o.r; c[i * 3 + 1] = o.g; c[i * 3 + 2] = o.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const [col, k, pos, size] of boxes) { const m = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k) })); m.position.set(...pos); s.add(m); }
  return s;
}
type V3 = [number, number, number];
/** Měkký kužel světla pod lampou. */
function cone(b: Builder, x: number, y: number, z: number, r: number, color: string, a: number) {
  const g = new THREE.CylinderGeometry(0.1, r, y, 24, 1, true);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) }, a: { value: a } },
    vertexShader: 'varying vec2 u; varying vec3 n; varying vec3 v; void main(){ u=uv; n=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.); v=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
    fragmentShader: 'varying vec2 u; varying vec3 n; varying vec3 v; uniform vec3 c; uniform float a; void main(){ float f=pow(min(1.,abs(dot(n,v))+1e-4),1.6); gl_FragColor=vec4(c, a*f*pow(clamp(u.y,1e-4,1.),1.7)); }' });
  const q = new THREE.Mesh(g, m); q.position.set(x, y / 2, z); b.group.add(q);
}
function halo(b: Builder, x: number, y: number, z: number, s: number, color: string, k = 1) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: new THREE.Color(color).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 })); m.position.set(x, y, z); m.scale.setScalar(s); b.group.add(m); return m; }

function skyline(b: Builder, r: RND, L: number, z: number, hMin: number, hMax: number, tex: THREE.Texture[], tint: string, k: number, step = 7) {
  tex.forEach((t, i) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; b.mat('sky' + z + i, () => new THREE.MeshBasicMaterial({ map: t, vertexColors: true, color: new THREE.Color(tint).multiplyScalar(k) }), false); });
  for (let x = -40; x < L + 40; x += step * (0.6 + r() * 0.7)) {
    const w = step * (0.6 + r() * 0.7), h = hMin + r() ** 1.6 * (hMax - hMin), g = new THREE.BoxGeometry(w, h, 5), u = g.attributes.uv as THREE.BufferAttribute;
    const ox = Math.floor(r() * 12) / 12, oy = Math.floor(r() * 16) / 16;
    for (let i = 0; i < u.count; i++) u.setXY(i, ox + (u.getX(i) * Math.max(1, Math.round(w * 1.1))) / 12, oy + (u.getY(i) * Math.max(1, Math.round(h * 0.7))) / 16);
    b.add('sky' + z + Math.floor(r() * tex.length), g.translate(x, h / 2 - 4, z - r() * 6), `hsl(0,0%,${70 + r() * 30}%)`);
  }
}

// ── NÁDRAŽÍ ──────────────────────────────────────────────────────
function station(L: number): World {
  const b = new Builder(), r = rng(11), lamps: Lamp[] = [], junk: Junk[] = [];
  b.surf('steel', TEX.metal(), { metalness: 0.6, roughness: 0.9 }); b.surf('brick', TEX.brick()); b.surf('conc', TEX.concrete()); b.surf('wood', TEX.planks()); b.surf('paint', TEX.metal(), { metalness: 0.15 });
  b.glow('tube', '#cfe6ff', 3.4); b.glow('warm', '#ffc36b', 1.05); b.glow('red', '#ff3520', 3); b.glow('green', '#46ff9a', 2.4);
  b.mat('glass', () => new THREE.MeshStandardMaterial({ color: '#0e1a28', roughness: 0.08, metalness: 0.5, vertexColors: true, transparent: true, opacity: 0.55 }), false);
  b.mat('dark', () => new THREE.MeshStandardMaterial({ color: '#0b0d12', roughness: 1, vertexColors: true }));
  // hrany nástupiště a kolejiště
  b.box('conc', L / 2, -0.55, -3.05, L + 40, 1.1, 0.5, '#8d939c'); b.box('paint', L / 2, 0.006, -2.72, L + 40, 0.02, 0.16, '#e8c02a', 0); b.box('conc', L / 2, -0.55, 3.15, L + 40, 1.1, 0.4, '#8d939c'); b.box('paint', L / 2, 0.006, 2.62, L + 40, 0.02, 0.14, '#e8c02a', 0);
  b.box('dark', L / 2, -1.05, -7, L + 60, 0.1, 8, '#6b6660', 2); b.box('dark', L / 2, -1.05, 7, L + 60, 0.1, 8, '#6b6660', 2);
  for (const z of [-4.6, -6.0, 4.4, 5.8]) b.box('steel', L / 2, -0.86, z, L + 60, 0.14, 0.07, '#b9c0cc', 0);
  for (let x = -14; x < L + 14; x += 0.75) { b.box('wood', x, -0.98, -5.3, 0.24, 0.1, 2.3, '#4a3b30'); if (x % 1.5 < 0.75) b.box('wood', x, -0.98, 5.1, 0.24, 0.1, 2.3, '#4a3b30'); }
  // zastřešení
  for (let x = -6; x < L + 8; x += 6) {
    b.cyl('paint', x, 1.75, -2.35, 0.075, 3.5, '#2f5a50'); b.cyl('paint', x, 0.12, -2.35, 0.13, 0.24, '#244a42'); b.cyl('paint', x, 3.25, -2.35, 0.13, 0.12, '#244a42');
    b.box('paint', x, 3.62, -1.1, 0.12, 0.2, 4.4, '#2f5a50', 0); b.box('paint', x + 0.55, 3.2, -2.35, 0.07, 1.1, 0.07, '#2f5a50', 0, 0, -0.85); b.box('paint', x - 0.55, 3.2, -2.35, 0.07, 1.1, 0.07, '#2f5a50', 0, 0, 0.85);
    b.box('steel', x + 3, 3.42, -1.0, 1.9, 0.07, 0.16, '#49505c', 0);
    const dead = r() < 0.16;
    if (!dead) { b.box('tube', x + 3, 3.37, -1.0, 1.75, 0.05, 0.08, '#fff', 0); lamps.push({ x: x + 3, y: 3.2, z: -0.7, color: '#c9e0ff', power: 15, range: 8, flick: r() < 0.25 ? 1 : 0 }); cone(b, x + 3, 3.4, -1, 2.1, '#a9cdff', 0.055); }
  }
  b.box('paint', L / 2, 3.78, -1.1, L + 30, 0.1, 4.7, '#3b4148', 2); b.box('paint', L / 2, 3.6, 1.25, L + 30, 0.22, 0.08, '#2f5a50', 0); b.box('paint', L / 2, 3.6, -3.4, L + 30, 0.22, 0.08, '#2f5a50', 0);
  // drobné stavby na zadní straně
  const kiosk = (x: number) => {
    b.box('brick', x, 1.4, -2.95, 4.4, 2.8, 0.7, '#c9b3a4'); b.box('conc', x, 2.86, -2.9, 4.7, 0.14, 0.95, '#a7adb4'); b.box('warm', x - 0.9, 1.62, -2.59, 1.7, 0.95, 0.02, '#fff', 0); b.box('dark', x - 0.9, 1.62, -2.57, 0.05, 0.95, 0.03, '#fff', 0); b.box('dark', x - 0.9, 1.62, -2.57, 1.7, 0.05, 0.03, '#fff', 0);
    b.box('wood', x + 1.15, 1.05, -2.58, 0.95, 2.1, 0.06, '#5b6f66', 1); b.box('steel', x - 0.9, 1.1, -2.5, 1.9, 0.05, 0.24, '#8f979f', 0); lamps.push({ x: x - 0.9, y: 1.7, z: -1.5, color: '#ffb35c', power: 4.5, range: 5 });
    b.sign(x, 2.5, -2.57, 2.6, 0.5, neon('BUFET', '#ff7a3c'), 1.9);
  };
  kiosk(9.5); kiosk(33);
  const vend = (x: number, c: string, s: string) => { b.box('paint', x, 0.95, -2.62, 0.92, 1.9, 0.6, c, 1); const t = canvasTex(256, 460, (q) => { q.fillStyle = '#0a1420'; q.fillRect(0, 0, 256, 460); for (let y = 0; y < 5; y++) for (let i = 0; i < 6; i++) { q.fillStyle = `hsl(${(i * 67 + y * 40) % 360},75%,58%)`; q.fillRect(16 + i * 32, 74 + y * 66, 20, 42); } q.fillStyle = '#fff'; q.font = F(44); q.textAlign = 'center'; q.fillText(s, 112, 52, 190); }); b.sign(x - 0.08, 1.05, -2.315, 0.66, 1.5, t, 1.5); lamps.push({ x, y: 1.1, z: -1.7, color: '#6fc4ff', power: 5, range: 4 }); };
  vend(4.6, '#b3222a', 'KOLA'); vend(21.6, '#1d4f9c', 'VODA'); vend(39.2, '#b3222a', 'KOLA');
  const bench = (x: number) => { for (let i = 0; i < 3; i++) b.box('wood', x, 0.46, -2.25 - i * 0.13, 1.8, 0.04, 0.11, '#b98b58'); for (let i = 0; i < 2; i++) b.box('wood', x, 0.68 + i * 0.16, -2.58, 1.8, 0.11, 0.04, '#b98b58'); for (const s of [-0.75, 0.75]) b.box('steel', x + s, 0.23, -2.4, 0.06, 0.46, 0.4, '#30363f', 0); };
  bench(14); bench(17.2); bench(27); bench(45.5);
  // hodiny, tabule, plakáty
  const clock = canvasTex(256, 256, (c) => { c.fillStyle = '#f4f1e6'; c.beginPath(); c.arc(128, 128, 124, 0, 7); c.fill(); c.strokeStyle = '#111'; c.lineWidth = 8; c.stroke(); for (let i = 0; i < 12; i++) { c.save(); c.translate(128, 128); c.rotate((i * Math.PI) / 6); c.fillStyle = '#111'; c.fillRect(-4, -112, 8, 22); c.restore(); } c.lineCap = 'round'; c.lineWidth = 12; c.beginPath(); c.moveTo(128, 128); c.lineTo(126, 62); c.stroke(); c.lineWidth = 7; c.beginPath(); c.moveTo(128, 128); c.lineTo(136, 34); c.stroke(); });
  for (const x of [12.2, 36.2]) { b.sign(x, 3.0, -1.18, 0.72, 0.72, clock, 0.75); b.cyl('steel', x, 3, -1.24, 0.38, 0.1, '#222831', 24, 0.38, Math.PI / 2); b.cyl('steel', x, 3.5, -1.24, 0.02, 0.35, '#222831'); }
  const board = canvasTex(512, 160, (c) => { c.fillStyle = '#070a10'; c.fillRect(0, 0, 512, 160); c.font = "700 27px ui-monospace,Menlo,monospace"; [['23:48', 'KOLÍN', '3'], ['23:59', 'BEROUN', '1'], ['00:12', 'NEJEDE', '-']].forEach(([a, d, e], i) => { c.fillStyle = i === 2 ? '#ff6a4a' : '#ffc64a'; c.fillText(a, 18, 42 + i * 46); c.fillText(d, 150, 42 + i * 46); c.fillText(e, 460, 42 + i * 46); }); });
  for (const x of [6.4, 24, 42]) { b.box('steel', x, 2.86, -1.75, 2.1, 0.7, 0.12, '#20262e', 0); b.sign(x, 2.86, -1.68, 2, 0.62, board, 1.6); }
  const names = [['RVÁČ', 'zápas večera'], ['JARMARK', 'každou sobotu'], ['MOST', 'nový film'], ['OSTRÉ', 'párky v rohlíku']];
  for (let i = 0; i < 9; i++) { const x = 2 + i * 5.4 + r(); if (Math.abs(x - 9.5) < 2.6 || Math.abs(x - 33) < 2.6) continue; b.box('steel', x, 1.55, -2.72, 0.86, 1.2, 0.06, '#3a424c', 0); b.sign(x, 1.55, -2.68, 0.76, 1.08, poster(r, names[i % 4][0], names[i % 4][1], r() * 360), 0.55); b.cyl('steel', x, 0.48, -2.72, 0.035, 0.96, '#3a424c'); }
  b.sign(2.6, 2.75, -1.6, 2.4, 0.5, plate('NÁSTUPIŠTĚ 3', '#17406e', '#ffffff'), 0.75);
  // semafory a sloupy trakce
  for (const x of [-4, 16, 36, 56]) { b.cyl('steel', x, 2.6, -8.2, 0.1, 7.6, '#3c434d'); b.box('steel', x, 5.7, -6.5, 0.08, 0.08, 3.6, '#3c434d', 0); }
  for (const z of [-5.3]) b.tube('dark', new THREE.Vector3(-30, 5.3, z), new THREE.Vector3(L + 30, 5.3, z), 0.1, 0.014);
  for (const [x, id] of [[20.5, 'red'], [44, 'green']] as const) { b.cyl('steel', x, 1.2, -7.3, 0.06, 4.4, '#2b3038'); b.box('dark', x, 3.2, -7.25, 0.34, 0.9, 0.2, '#fff', 0); b.cyl(id, x, 3.4, -7.12, 0.09, 0.03, '#fff', 14, 0.09, Math.PI / 2); halo(b, x, 3.4, -7, 2, id === 'red' ? '#ff4028' : '#3cff96'); }
  // odstavené vagony a město
  skyline(b, r, L, -34, 9, 27, [windows(r, 0.32, '#0c1220'), windows(r, 0.2, '#101626')], '#a6b6dc', 0.85); skyline(b, r, L, -22, 4, 10, [windows(r, 0.26, '#0a0e18', 8, 8)], '#9fb0d6', 0.7, 9);
  b.box('conc', L / 2, 0.4, -10.4, L + 70, 3, 0.3, '#4c5564', 3);
  // projíždějící vlak
  const tb = new Builder(); tb.surf('p', TEX.metal(), { metalness: 0.4, roughness: 0.7 }); tb.glow('w', '#ffd99a', 0.9); tb.glow('h', '#fff2d0', 3); tb.mat('d', () => new THREE.MeshStandardMaterial({ color: '#11141a', roughness: 0.8, vertexColors: true }));
  for (let c = 0; c < 4; c++) { const x = -c * 13.4; tb.box('p', x, 1.35, 0, 13, 2.7, 2.3, '#e7e2d4', 2); tb.box('p', x, 0.75, 1.16, 13, 0.7, 0.03, '#a8262b', 2); tb.box('d', x, -0.35, 0, 12, 0.7, 2, '#fff', 0); tb.box('d', x, 2.78, 0, 12.8, 0.2, 2, '#fff', 0); for (let i = 0; i < 8; i++) { if (i % 4 === 1) { tb.box('d', x - 5.4 + i * 1.55, 1.3, 1.165, 0.95, 2.2, 0.03, '#fff', 0); tb.box('w', x - 5.4 + i * 1.55, 1.85, 1.185, 0.6, 0.75, 0.02, '#fff', 0); } else tb.box('w', x - 5.4 + i * 1.55, 1.8, 1.17, 1.15, 0.85, 0.02, r() < 0.2 ? '#223' : '#fff', 0); } }
  for (const z of [-0.7, 0.7]) tb.sph('h', 6.55, 0.9, z, 0.13);
  const train = tb.done(); train.position.set(-90, -0.5, -5.3); b.group.add(train);
  for (let i = 0; i < 7; i++) junk.push({ kind: (['can', 'bottle', 'can', 'bag'] as const)[i % 4], x: 5 + i * 6.3 + r() * 2, y: 0.1, z: -1.9 + r() * 3.4 });
  for (const x of [11, 31.4]) { junk.push({ kind: 'box', x, y: 0.2, z: -1.95 }, { kind: 'box', x: x + 0.45, y: 0.2, z: -1.8 }, { kind: 'box', x: x + 0.2, y: 0.62, z: -1.9 }, { kind: 'box', x: x + 0.22, y: 1.0, z: -1.88 }); }
  for (const x of [20, 20.8, 41]) junk.push({ kind: 'cone', x, y: 0.2, z: 1.75 });
  const dome = skyDome([[0, '#04060d'], [0.45, '#0b1428'], [0.7, '#1c2c4c'], [1, '#3a3f58']], undefined, 260); b.group.add(dome);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(L + 40, 6.2).rotateX(-Math.PI / 2).translate(L / 2, 0, 0.05)); floorUV(floor, 2.6);
  let next = 5;
  return {
    group: b.done(), lamps, junk, floor, back: -2.35, rain: false, water: '#b8cdf0', motes: '#9fb8dc',
    key: { dir: new THREE.Vector3(-0.35, 1, 0.55), color: '#cfe0ff', power: 1.5 }, rim: { dir: new THREE.Vector3(0.6, 0.55, -1), color: '#5f9bff', power: 2.1 },
    hemi: { sky: '#51648c', ground: '#2b2a30', power: 0.85 }, fog: { color: '#141d31', near: 14, far: 62 }, exposure: 1.15, bloom: 0.42, wet: 0.75, grade: { lift: '#060a16', gain: '#f4f8ff', sat: 1.08 },
    env: envScene('#0a1226', '#24344f', '#15161c', [['#cfe4ff', 9, [-6, 9, 0], [5, 0.4, 1]], ['#cfe4ff', 9, [6, 9, 0], [5, 0.4, 1]], ['#ffb265', 5, [0, 2, -15], [8, 3, 0.4]], ['#6fb4ff', 3, [14, 4, -6], [0.4, 5, 5]]]), envPower: 0.75,
    update(t, dt, cam) { dome.position.x = cam; next -= dt; if (next < 0 && train.position.x > L + 60) { train.position.x = -70; next = 16; } train.position.x += dt * 21; if (train.position.x > L + 75) train.position.x = L + 75; void t; },
    dispose: disposer(b.group),
  };
}
const floorUV = (m: THREE.Mesh, k: number) => { const p = m.geometry.attributes.position, u = m.geometry.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / k, -p.getZ(i) / k); };
const disposer = (g: THREE.Group) => () => g.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); const a = m.material as THREE.Material | undefined; if (a && !Array.isArray(a)) a.dispose(); });

// ── PŘÍSTAV ──────────────────────────────────────────────────────
function docks(L: number): World {
  const b = new Builder(), r = rng(23), lamps: Lamp[] = [], junk: Junk[] = [];
  b.surf('cont', TEX.corrugated(), { metalness: 0.25 }); b.surf('steel', TEX.metal(), { metalness: 0.6 }); b.surf('conc', TEX.concrete()); b.surf('wood', TEX.planks());
  b.mat('dark', () => new THREE.MeshStandardMaterial({ color: '#12151a', roughness: 0.9, vertexColors: true })); b.mat('rope', () => new THREE.MeshStandardMaterial({ color: '#a58a5c', roughness: 1, vertexColors: true }));
  b.glow('lamp', '#ffb35a', 5); b.glow('red', '#ff3a22', 4); b.glow('cold', '#c8f0ff', 3.4);
  const cols = ['#a8392e', '#2c6a8f', '#3a7a52', '#c98a2a', '#8a8f96', '#5a3f7a', '#d9d4c6', '#1f4a6b'];
  const names = ['KOTVA', 'VLTAVA', 'LABE', 'MORAVA', 'BARON a.s.', 'ODRA'];
  const cont = (x: number, y: number, z: number, w: number, c: string, lab = true) => {
    b.box('cont', x, y + 1.25, z, w, 2.5, 2.3, c, 2.4); for (const s of [-1, 1]) for (const h of [0.06, 2.44]) b.box('steel', x, y + h, z + s * 1.16, w + 0.04, 0.13, 0.08, c, 0);
    for (const s of [-1, 1]) b.box('steel', x + (s * w) / 2, y + 1.25, z + 1.16, 0.13, 2.5, 0.08, c, 0);
    if (lab) b.sign(x + (r() - 0.5) * w * 0.35, y + 1.6, z + 1.19, 1.9, 0.48, canvasTex(512, 128, (q) => { q.fillStyle = 'rgba(245,240,228,.86)'; q.font = F(92); q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(names[Math.floor(r() * names.length)], 256, 66, 490); q.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 160; i++) { q.globalAlpha = r() * 0.5; q.fillRect(r() * 512, r() * 128, r() * 14, 2); } }), 0);
  };
  for (let x = -8; x < L + 10;) {
    const w = r() < 0.65 ? 6 : 3.4;
    if (r() < 0.16 && x > 6) { x += 3.4; continue; } // průhled k řece
    let c = cols[Math.floor(r() * cols.length)]; cont(x + w / 2, 0, -3.95 - r() * 0.25, w, c);
    if (r() < 0.62) { c = cols[Math.floor(r() * cols.length)]; cont(x + w / 2 + (r() - 0.5) * 0.7, 2.52, -4 - r() * 0.3, w, c); if (r() < 0.3) cont(x + w / 2, 5.04, -4.1, w, cols[Math.floor(r() * cols.length)], false); }
    x += w + 0.14 + r() * 0.25;
  }
  for (let x = 4; x < L + 6; x += 8.4) {
    b.cyl('steel', x, 2.5, -2.42, 0.07, 5, '#3f464f'); b.cyl('conc', x, 0.16, -2.42, 0.2, 0.32, '#b9b4a6'); b.box('steel', x, 4.95, -1.95, 0.07, 0.07, 1.1, '#3f464f', 0); b.box('dark', x, 4.9, -1.45, 0.34, 0.12, 0.5, '#fff', 0); b.box('lamp', x, 4.83, -1.45, 0.26, 0.03, 0.4, '#fff', 0);
    lamps.push({ x, y: 4.4, z: -1.1, color: '#ffa64d', power: 34, range: 11, flick: r() < 0.2 ? 1 : 0 }); cone(b, x, 4.8, -1.4, 2.7, '#ff9d42', 0.09); halo(b, x, 4.8, -1.3, 2.6, '#ffa64d');
  }
  // hrana mola, pacholata, řetězy (v popředí nízko)
  b.box('conc', L / 2, -0.3, 2.95, L + 40, 0.72, 0.5, '#b2afa6', 2); b.box('dark', L / 2, -1.4, 3.3, L + 40, 2, 0.3, '#fff', 0);
  for (let x = 2; x < L; x += 6.2) { b.cyl('steel', x, 0.28, 2.95, 0.12, 0.42, '#23272d', 16, 0.1); b.cyl('steel', x, 0.5, 2.95, 0.18, 0.08, '#23272d', 16); if (r() < 0.7) b.tube('rope', new THREE.Vector3(x, 0.32, 2.95), new THREE.Vector3(x + 6.2, 0.32, 2.95), 0.32, 0.028); }
  for (const x of [11.5, 23, 34, 45, 58.5]) { for (let i = 0; i < 4; i++) b.add('rope', new THREE.TorusGeometry(0.27 - i * 0.012, 0.035, 7, 24).rotateX(Math.PI / 2).translate(x, 0.05 + i * 0.062, -2.05)); }
  for (const x of [17.4, 39]) { for (let i = 0; i < 3; i++) for (let k = 0; k < 2 - (i > 1 ? 1 : 0); k++) b.box('wood', x + k * 0.05, 0.07 + i * 0.14, -2.3, 1.2, 0.11, 0.9, '#c9a26b', 0.9); }
  // řeka, jeřáby, protější břeh
  const water = new THREE.Mesh(new THREE.PlaneGeometry(L + 120, 34).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#0a1b24', roughness: 0.16, metalness: 0.7, normalMap: TEX.asphalt().normalMap, normalScale: new THREE.Vector2(0.5, 0.5) })); water.position.set(L / 2, -1.6, -23); water.material.normalMap = water.material.normalMap!.clone(); water.material.normalMap.repeat.set(24, 5); b.group.add(water);
  for (const [x, h] of [[6, 13], [29, 16], [52, 14]]) {
    for (const s of [-1.6, 1.6]) { b.box('dark', x + s, h / 2 - 2, -13, 0.4, h, 0.4, '#6f8296', 0); b.box('dark', x + s * 0.5, h * 0.3, -13, 0.18, h * 0.55, 0.18, '#6f8296', 0, 0, s * 0.18); }
    b.box('dark', x, h - 2, -13, 4.4, 0.7, 1.2, '#6f8296', 0); b.box('dark', x + 5, h - 1.4, -13, 15, 0.4, 0.5, '#6f8296', 0); b.box('dark', x + 5, h - 0.2, -13, 15, 0.12, 0.12, '#6f8296', 0); for (let i = 0; i < 9; i++) b.box('dark', x - 2 + i * 1.75, h - 0.8, -13, 0.1, 1.5, 0.1, '#6f8296', 0, 0, i % 2 ? 0.6 : -0.6);
    b.box('dark', x + 9, h - 4.4, -13, 0.05, 5.4, 0.05, '#fff', 0); b.sph('red', x + 12.4, h - 0.9, -12.8, 0.12); halo(b, x + 12.4, h - 0.9, -12.6, 1.8, '#ff3a22'); b.sph('cold', x, h - 2.5, -12.2, 0.14); halo(b, x, h - 2.5, -12, 3.4, '#bfe9ff');
  }
  skyline(b, r, L, -46, 6, 20, [windows(r, 0.3, '#0a141c'), windows(r, 0.18, '#0c1820')], '#9cc4cf', 0.8);
  // loď
  b.box('dark', 41, 0.4, -15, 17, 3.2, 3.5, '#7b2f28', 0); b.box('conc', 35.5, 3.1, -15, 4, 2.6, 2.8, '#dcd8cc', 2); for (let i = 0; i < 4; i++) b.box('lamp', 34.2 + i * 0.85, 3.5, -13.58, 0.42, 0.42, 0.03, '#b88', 0);
  for (let i = 0; i < 6; i++) junk.push({ kind: (['can', 'bottle', 'buoy'] as const)[i % 3], x: 6 + i * 9 + r() * 3, y: 0.15, z: -1.6 + r() * 3 });
  for (const x of [10, 28, 33, 50]) { junk.push({ kind: 'tyre', x, y: 0.12, z: -1.95 }, { kind: 'tyre', x: x + 0.05, y: 0.34, z: -1.93 }, { kind: 'tyre', x: x - 0.03, y: 0.56, z: -1.96 }); }
  for (const x of [21.5, 43]) junk.push({ kind: 'box', x, y: 0.2, z: -1.9 }, { kind: 'box', x: x + 0.46, y: 0.2, z: -1.95 }, { kind: 'box', x: x + 0.2, y: 0.62, z: -1.9 });
  const dome = skyDome([[0, '#03090d'], [0.45, '#0a2029'], [0.7, '#1b4450'], [1, '#4a5f5c']], undefined, 60); b.group.add(dome);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(L + 40, 6.4).rotateX(-Math.PI / 2).translate(L / 2, 0, -0.2)); floorUV(floor, 3.4);
  return {
    group: b.done(), lamps, junk, floor, back: -2.65, rain: true, water: '#b4dce4', motes: '#ffb870',
    key: { dir: new THREE.Vector3(0.3, 1, 0.6), color: '#ffcf9a', power: 1.35 }, rim: { dir: new THREE.Vector3(-0.7, 0.5, -1), color: '#4fd0e0', power: 2.3 },
    hemi: { sky: '#3f7480', ground: '#33291e', power: 0.85 }, fog: { color: '#12303a', near: 13, far: 58 }, exposure: 1.15, bloom: 0.5, wet: 1, grade: { lift: '#04100f', gain: '#fff4e4', sat: 1.12 },
    env: envScene('#071920', '#1f454e', '#17120d', [['#ffab55', 14, [-7, 10, 2], [2, 0.4, 2]], ['#ffab55', 14, [7, 10, 2], [2, 0.4, 2]], ['#5fdcf0', 3, [0, 4, -16], [14, 3, 0.4]]]), envPower: 0.85,
    update(t, _dt, cam) { dome.position.x = cam; water.material.normalMap!.offset.set(t * 0.006, t * 0.011); },
    dispose: disposer(b.group),
  };
}

// ── TRŽNICE ──────────────────────────────────────────────────────
function market(L: number): World {
  const b = new Builder(), r = rng(37), lamps: Lamp[] = [], junk: Junk[] = [];
  b.surf('wall', TEX.plaster()); b.surf('brick', TEX.brick()); b.surf('conc', TEX.concrete()); b.surf('wood', TEX.planks()); b.surf('steel', TEX.metal(), { metalness: 0.6 }); b.surf('tile', TEX.roofTile());
  b.mat('cloth', () => new THREE.MeshStandardMaterial({ roughness: 0.95, vertexColors: true, side: THREE.DoubleSide })); b.mat('fruit', () => new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.4, vertexColors: true })); b.mat('dark', () => new THREE.MeshStandardMaterial({ color: '#14120f', roughness: 0.9, vertexColors: true }));
  b.mat('glass', () => new THREE.MeshStandardMaterial({ color: '#141c2a', roughness: 0.1, metalness: 0.6, vertexColors: true }));
  b.glow('bulb', '#ffcf7a', 5); b.glow('win', '#ffb45a', 0.8); b.glow('lant', '#ff6a3a', 2.6);
  const cols = ['#d8b98a', '#c98d74', '#a9b79a', '#d6cdb8', '#b9a0b0', '#cfa96a', '#9fb3bd'];
  // domy
  for (let x = -9, i = 0; x < L + 9; i++) {
    const w = 5 + r() * 2.6, h = 6.6 + r() * 2.4, c = cols[i % cols.length], cx = x + w / 2;
    b.box('wall', cx, h / 2, -4.4, w, h, 2, c, 3); b.box('conc', cx, 0.35, -3.36, w, 0.7, 0.12, '#8d8478', 2); b.box('conc', cx, 3.05, -3.34, w, 0.16, 0.18, '#e6ddca', 0); b.box('conc', cx, h, -3.3, w + 0.1, 0.22, 0.34, '#e6ddca', 0);
    b.add('tile', new THREE.BoxGeometry(w + 0.2, 0.12, 2.6).rotateX(0.72).translate(cx, h + 0.8, -4.1), '#fff', 1.2);
    const n = Math.floor(w / 1.7);
    for (let f = 0; f < 2; f++) for (let k = 0; k < n; k++) {
      const wx = x + ((k + 0.5) * w) / n, wy = 4.25 + f * 2.1; if (wy > h - 0.7) continue;
      const on = r() < 0.42; b.box('conc', wx, wy, -3.38, 0.98, 1.4, 0.1, '#f0e8d6', 0); b.box(on ? 'win' : 'glass', wx, wy, -3.32, 0.76, 1.18, 0.04, on ? '#fff' : '#aab', 0); b.box('wood', wx, wy, -3.29, 0.05, 1.18, 0.04, '#d8cdb8', 0); b.box('wood', wx, wy + 0.18, -3.29, 0.76, 0.05, 0.04, '#d8cdb8', 0); b.box('conc', wx, wy - 0.76, -3.24, 1.1, 0.08, 0.26, '#e6ddca', 0);
      if (r() < 0.4) for (let q = 0; q < 7; q++) b.sph('fruit', wx - 0.4 + q * 0.13, wy - 0.62 + r() * 0.08, -3.16, 0.06 + r() * 0.04, r() < 0.5 ? '#3f7a34' : ['#d8343a', '#e86ab0', '#f0c030'][Math.floor(r() * 3)]);
    }
    // přízemí: výloha a dveře
    b.box('wood', cx - w * 0.2, 1.35, -3.36, w * 0.46, 2.3, 0.1, '#6b4a36', 1); if (r() < 0.75) b.sign(cx - w * 0.2, 1.42, -3.3, w * 0.4, 1.65, shopTex(r), 1.05); else b.box('glass', cx - w * 0.2, 1.42, -3.3, w * 0.4, 1.65, 0.04, '#e8c8a0', 0); b.box('wood', cx + w * 0.27, 1.15, -3.34, 1.0, 2.3, 0.1, ['#3d5a48', '#5a2e28', '#2e4256'][i % 3], 1);
    x += w;
  }
  const signs: [string, string][] = [['POTRAVINY', '#ff5a3c'], ['HERNA', '#d84aff'], ['PEKÁRNA', '#ffc24a'], ['BISTRO', '#4affc0'], ['PIVNICE', '#ffb020'], ['MASO', '#ff3040'], ['KVĚTINY', '#ff6ac0']];
  signs.forEach(([s, c], i) => { const x = 4 + i * 8.6; b.sign(x, 2.72, -3.18, 2.7, 0.62, neon(s, c), 2.1); lamps.push({ x, y: 2.75, z: -1.7, color: c, power: 6, range: 6, flick: i === 1 ? 1 : 0 }); });
  // stánky
  const stall = (x: number, c1: string, c2: string, goods: string[][]) => {
    const w = 2.7;
    for (const s of [-1, 1]) { b.cyl('wood', x + (s * w) / 2, 1.2, -2.25, 0.035, 2.4, '#8a6a48', 8); b.cyl('wood', x + (s * w) / 2, 1.05, -3, 0.035, 2.1, '#8a6a48', 8); }
    for (let i = 0; i < 9; i++) { const g = new THREE.BoxGeometry(w / 9 + 0.01, 0.025, 1.25).rotateX(0.3).translate(x - w / 2 + ((i + 0.5) * w) / 9, 2.42, -2.5); b.add('cloth', g, i % 2 ? c1 : c2); b.add('cloth', new THREE.CylinderGeometry(w / 18, w / 18, 0.02, 10, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2 * 0).rotateZ(-Math.PI / 2).translate(x - w / 2 + ((i + 0.5) * w) / 9, 2.24, -1.9), i % 2 ? c1 : c2); b.box('cloth', x - w / 2 + ((i + 0.5) * w) / 9, 2.27, -1.9, w / 9, 0.1, 0.02, i % 2 ? c1 : c2, 0); }
    b.box('wood', x, 0.42, -2.62, w - 0.1, 0.84, 0.7, '#a87d52', 1.1);
    goods.forEach((g, i) => { const bx = x - w / 2 + 0.48 + i * 0.86; b.add('wood', new THREE.BoxGeometry(0.78, 0.14, 0.62).rotateX(0.24).translate(bx, 0.93, -2.55), '#c49a64'); for (let k = 0; k < 20; k++) b.sph('fruit', bx - 0.3 + (k % 5) * 0.15 + (r() - 0.5) * 0.03, 1.06 + r() * 0.03 - Math.floor(k / 5) * 0.036, -2.74 + Math.floor(k / 5) * 0.135, 0.068 + r() * 0.012, g[Math.floor(r() * g.length)]); });
    b.sph('bulb', x, 2.08, -2.4, 0.055); lamps.push({ x, y: 2, z: -1.5, color: '#ffbe6a', power: 8, range: 5.5 }); halo(b, x, 2.08, -2.35, 1.3, '#ffbe6a');
  };
  const G = [['#d8402a', '#c43020'], ['#f08c1c', '#f59a2a'], ['#5f9a34', '#77b040'], ['#e8c93a', '#f0d850'], ['#6a2f5a', '#7d3a6a'], ['#c9a06a', '#b88a50']];
  [[6.6, '#c43a30', '#f1e8d6'], [11.2, '#2f6a4a', '#f1e8d6'], [22, '#28588f', '#f1e8d6'], [27.2, '#c98a20', '#f1e8d6'], [34, '#c43a30', '#f1e8d6'], [39, '#2f6a4a', '#f1e8d6'], [49, '#7a3a78', '#f1e8d6'], [60, '#28588f', '#f1e8d6']].forEach(([x, a, c], i) => stall(x as number, a as string, c as string, [G[i % 6], G[(i + 2) % 6], G[(i + 3) % 6]]));
  // girlandy přes ulici
  for (let x = -3; x < L + 4; x += 5.4) { const a = new THREE.Vector3(x, 4.7, -3.2), c = new THREE.Vector3(x + 5.4, 4.9, 1.4), m = a.clone().add(c).multiplyScalar(0.5); m.y -= 1.0; const q = new THREE.QuadraticBezierCurve3(a, m, c); b.add('dark', new THREE.TubeGeometry(q, 18, 0.012, 4)); for (let i = 1; i < 13; i++) { const p = q.getPoint(i / 13); b.sph('bulb', p.x, p.y - 0.06, p.z, 0.042, ['#fff', '#ffd9a0', '#ffb090'][i % 3]); } if (Math.round(x / 5.4) % 2) lamps.push({ x: x + 2.7, y: 3.7, z: -0.4, color: '#ffcf8a', power: 13, range: 8 }); }
  for (let i = 0; i < 9; i++) { const x = 1.5 + i * 7; b.sph('lant', x, 3.55, -2.75, 0.2, '#fff', 1.15); b.cyl('dark', x, 3.8, -2.75, 0.07, 0.05); b.cyl('dark', x, 3.31, -2.75, 0.07, 0.05); halo(b, x, 3.55, -2.6, 1.5, '#ff6a3a'); }
  b.box('conc', L / 2, 0.05, -3, L + 40, 0.14, 1.1, '#9a948a', 1.4); b.box('conc', L / 2, -0.02, 2.75, L + 40, 0.14, 0.35, '#9a948a', 1.2);
  for (const x of [16.5, 32, 44, 56]) { junk.push({ kind: 'chair', x, y: 0.3, z: -1.75 }, { kind: 'chair', x: x + 0.9, y: 0.3, z: -1.65, r: 2.4 }); junk.push({ kind: 'pot', x: x + 0.46, y: 0.2, z: -1.95 }); }
  for (let i = 0; i < 20; i++) junk.push({ kind: 'fruit', x: 6 + r() * 54, y: 0.1, z: -1.8 + r() * 3.4 });
  for (const x of [9.2, 24.6, 36.6, 51.5]) junk.push({ kind: 'box', x, y: 0.2, z: -1.95 }, { kind: 'box', x: x + 0.44, y: 0.2, z: -1.85 }, { kind: 'box', x: x + 0.2, y: 0.62, z: -1.9 }, { kind: 'bag', x: x - 0.5, y: 0.2, z: -1.9 });
  const dome = skyDome([[0, '#0b0a1c'], [0.4, '#2a1838'], [0.68, '#6b3040'], [1, '#b8623a']], undefined, 80); b.group.add(dome);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(L + 40, 6.6).rotateX(-Math.PI / 2).translate(L / 2, 0, 0)); floorUV(floor, 1.7);
  return {
    group: b.done(), lamps, junk, floor, back: -2.25, rain: false, water: '#f0cfa8', motes: '#ffd9a0',
    key: { dir: new THREE.Vector3(-0.3, 1, 0.65), color: '#ffd9ae', power: 1.7 }, rim: { dir: new THREE.Vector3(0.7, 0.5, -1), color: '#c86aff', power: 1.7 },
    hemi: { sky: '#7a5a80', ground: '#4a3424', power: 0.95 }, fog: { color: '#3a1f33', near: 15, far: 60 }, exposure: 1.1, bloom: 0.48, wet: 0.55, grade: { lift: '#0c0612', gain: '#fff2e2', sat: 1.14 },
    env: envScene('#1c1230', '#5a3340', '#2a1c14', [['#ffcf8a', 9, [-6, 8, 1], [4, 0.4, 1]], ['#ffcf8a', 9, [6, 8, 1], [4, 0.4, 1]], ['#ff7a4a', 4, [0, 3, -15], [16, 2, 0.4]], ['#c060ff', 3, [14, 4, -5], [0.4, 3, 5]]]), envPower: 0.8,
    update(_t, _dt, cam) { dome.position.x = cam; },
    dispose: disposer(b.group),
  };
}

// ── STŘECHY ──────────────────────────────────────────────────────
function roof(L: number): World {
  const b = new Builder(), r = rng(53), lamps: Lamp[] = [], junk: Junk[] = [];
  b.surf('brick', TEX.brick()); b.surf('conc', TEX.concrete()); b.surf('steel', TEX.metal(), { metalness: 0.65 }); b.surf('paint', TEX.metal(), { metalness: 0.2 }); b.surf('wood', TEX.planks()); b.surf('tile', TEX.roofTile()); b.surf('corr', TEX.corrugated(), { metalness: 0.4 });
  b.mat('dark', () => new THREE.MeshStandardMaterial({ color: '#17151a', roughness: 0.9, vertexColors: true })); b.mat('cloth', () => new THREE.MeshStandardMaterial({ roughness: 0.95, vertexColors: true, side: THREE.DoubleSide })); b.glow('red', '#ff3a22', 4); b.glow('warm', '#ffb866', 1.1);
  b.box('brick', L / 2, 0.36, -2.75, L + 40, 0.72, 0.28, '#d9c2b4', 1.8); b.box('conc', L / 2, 0.76, -2.75, L + 40, 0.1, 0.42, '#d8d2c8', 1.4); b.box('brick', L / 2, -1.1, 3.0, L + 40, 2.3, 0.3, '#b9a294', 1.8); b.box('conc', L / 2, 0.07, 3.0, L + 40, 0.1, 0.44, '#d8d2c8', 1.4);
  const ac = (x: number) => { b.box('paint', x, 0.55, -2.15, 1.3, 0.9, 0.7, '#c6cbd0', 1.2); b.cyl('dark', x - 0.28, 0.58, -1.79, 0.31, 0.03, '#fff', 24, 0.31, Math.PI / 2); for (let i = 0; i < 5; i++) b.add('steel', new THREE.TorusGeometry(0.07 + i * 0.055, 0.008, 4, 20).translate(x - 0.28, 0.58, -1.76), '#cfd4d9'); for (let i = 0; i < 6; i++) b.box('dark', x + 0.36, 0.3 + i * 0.1, -1.795, 0.42, 0.04, 0.02, '#fff', 0); b.box('steel', x, 0.06, -2.15, 1.2, 0.12, 0.5, '#5a5f66', 0); };
  const chim = (x: number, h: number) => { b.box('brick', x, h / 2, -3.4, 1, h, 0.8, '#d8b8a6', 1.6); b.box('conc', x, h + 0.05, -3.4, 1.16, 0.12, 0.96, '#bdb6aa', 0); for (const s of [-0.26, 0.26]) b.cyl('tile', x + s, h + 0.3, -3.4, 0.13, 0.42, '#d08060', 12, 0.11); };
  const vent = (x: number) => { b.cyl('steel', x, 0.5, -2.3, 0.16, 1, '#b3bac2', 16); b.sph('steel', x, 1.08, -2.3, 0.24, '#c9d0d8', 0.75); };
  [5, 21.5, 33, 48.5].forEach(ac); [[2.6, 2.6], [12, 3.1], [26.5, 2.4], [38, 3.2], [55.5, 2.8]].forEach(([x, h]) => chim(x, h)); [8.4, 17.6, 29.8, 43.4, 51.6].forEach(vent);
  // strojovna výtahu, dveře, vodojem
  const shed = (x: number) => { b.box('brick', x, 1.5, -4.0, 4.2, 3, 2.2, '#cdb09f', 1.9); b.box('conc', x, 3.08, -4.0, 4.5, 0.18, 2.5, '#c9c3b9', 1.6); b.box('paint', x - 0.8, 1.1, -2.87, 1, 2.1, 0.08, '#7a3128', 1.4); b.box('warm', x + 0.95, 1.8, -2.88, 0.8, 0.7, 0.03, '#fff', 0); b.cyl('dark', x - 0.8, 2.42, -2.75, 0.13, 0.12); b.sph('warm', x - 0.8, 2.35, -2.75, 0.07); lamps.push({ x: x - 0.8, y: 2.2, z: -2.1, color: '#ffb866', power: 6, range: 5 }); };
  shed(15); shed(45.7);
  const tank = (x: number) => { for (const a of [-0.8, 0.8]) for (const c of [-0.6, 0.6]) b.box('steel', x + a, 1.4, -5.2 + c, 0.12, 2.8, 0.12, '#6a5a50', 0); b.cyl('wood', x, 3.9, -5.2, 1.35, 2.3, '#9a7458', 24); for (const h of [3, 3.8, 4.6]) b.add('steel', new THREE.TorusGeometry(1.37, 0.025, 5, 32).rotateX(Math.PI / 2).translate(x, h, -5.2), '#4a4a50'); b.cyl('tile', x, 5.5, -5.2, 1.5, 0.9, '#7a5a50', 24, 0.06); };
  tank(35.5); tank(58);
  // antény, satelity, prádlo
  for (const x of [10, 24, 40.5, 53.5]) { b.cyl('steel', x, 2.3, -3.1, 0.03, 3.4, '#a7a9ae', 8); for (let i = 0; i < 5; i++) b.cyl('steel', x, 3.2 + i * 0.17, -3.1, 0.012, 1 - i * 0.12, '#c9ccd2', 5, 0.012, 0, Math.PI / 2); b.sph('red', x, 4.04, -3.1, 0.05); halo(b, x, 4.04, -3, 1.0, '#ff3a22'); }
  for (const x of [19.4, 31.4]) b.add('paint', new THREE.SphereGeometry(0.5, 20, 10, 0, Math.PI * 2, 0, 0.9).rotateX(1.1).rotateY(0.6).translate(x, 1.25, -2.9), '#dfe2e6');
  const clothes: THREE.Mesh[] = [];
  for (const x0 of [26.8, 50]) { for (const s of [0, 4]) b.cyl('steel', x0 + s, 1.25, -2.4, 0.03, 2.5, '#8a8d93', 8); b.tube('dark', new THREE.Vector3(x0, 2.42, -2.4), new THREE.Vector3(x0 + 4, 2.42, -2.4), 0.12, 0.008); ['#e8e2d6', '#c8453a', '#4a78a8', '#e8c060', '#e8e2d6'].forEach((c, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.85, 6, 8).translate(0, -0.42, 0), new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, side: THREE.DoubleSide })); m.position.set(x0 + 0.5 + i * 0.75, 2.34, -2.4); m.castShadow = true; clothes.push(m); b.group.add(m); }); }
  // město v rozbřesku
  skyline(b, r, L, -52, 14, 40, [windows(r, 0.12, '#7a5a68', 12, 16, false)], '#ffc9a4', 0.95, 9); skyline(b, r, L, -34, 8, 20, [windows(r, 0.1, '#4d3a4c', 12, 16, false), windows(r, 0.16, '#58404e', 10, 12, false)], '#f0b49a', 0.8, 8); skyline(b, r, L, -17, 2, 5.5, [windows(r, 0.1, '#2c2433', 8, 8, false)], '#d89a92', 0.7, 7);
  for (let i = 0; i < 12; i++) { const x = -6 + i * 6.4 + r() * 2; b.add('tile', new THREE.ConeGeometry(3.4, 2, 4, 1).rotateY(Math.PI / 4).scale(1.2, 0.8, 0.7).translate(x, -0.4 + r(), -11 - r() * 2), '#a87870'); }
  for (const [x, h] of [[14, 15], [47, 18]]) { b.box('dark', x, h / 2 - 3, -26, 2.4, h, 2.4, '#8a6a76', 0); b.add('dark', new THREE.ConeGeometry(1.9, 7, 4).rotateY(Math.PI / 4).translate(x, h + 0.4, -26), '#6a5464'); }
  // holubi
  const birds = new THREE.InstancedMesh(new THREE.ConeGeometry(0.05, 0.32, 3).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#3a2a34', side: THREE.DoubleSide }), 26); birds.frustumCulled = false; b.group.add(birds);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  for (const x of [10.6, 23, 39.4, 46.6]) junk.push({ kind: 'pot', x, y: 0.2, z: -2.0 }, { kind: 'pot', x: x + 0.45, y: 0.2, z: -2.05 });
  for (const x of [16.4, 30.6, 54.4]) junk.push({ kind: 'chair', x, y: 0.3, z: -1.7 }, { kind: 'bottle', x: x + 0.5, y: 0.1, z: -1.6 }, { kind: 'bottle', x: x + 0.65, y: 0.1, z: -1.7 }, { kind: 'can', x: x + 0.3, y: 0.1, z: -1.4 });
  for (const x of [20, 34.6, 50.6]) junk.push({ kind: 'box', x, y: 0.2, z: -1.95 }, { kind: 'box', x: x + 0.44, y: 0.2, z: -1.9 }, { kind: 'box', x: x + 0.22, y: 0.62, z: -1.92 });
  for (let i = 0; i < 6; i++) junk.push({ kind: 'can', x: 6 + i * 9 + r() * 3, y: 0.1, z: -1.2 + r() * 2.6 });
  const dome = skyDome([[0, '#2a3a6a'], [0.35, '#7a5a86'], [0.58, '#e0805e'], [0.7, '#ffb45e'], [1, '#ffd89a']], { x: 650, y: 318, color: '#fff3d0', size: 30 }); b.group.add(dome);
  const sun = halo(b, 0, 7, -60, 42, '#ffb060', 0.9);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(L + 40, 5.8).rotateX(-Math.PI / 2).translate(L / 2, 0, 0)); floorUV(floor, 3);
  return {
    group: b.done(), lamps, junk, floor, back: -2.6, rain: false, water: '#f4c4ac', motes: '#ffe0b0',
    key: { dir: new THREE.Vector3(0.75, 0.62, 0.35), color: '#ffc48a', power: 3.1 }, rim: { dir: new THREE.Vector3(0.45, 0.4, -1), color: '#ff9a5a', power: 3.2 },
    hemi: { sky: '#8c86c0', ground: '#6a4a40', power: 1.1 }, fog: { color: '#d08a72', near: 20, far: 95 }, exposure: 1.0, bloom: 0.36, wet: 0.35, grade: { lift: '#100818', gain: '#fff0e0', sat: 1.1 },
    env: envScene('#4a5a96', '#d88a6a', '#4a3430', [['#ffd9a0', 12, [9, 5, -14], [5, 4, 0.4]], ['#8a9ae0', 2, [-8, 9, 6], [6, 0.4, 5]]]), envPower: 0.85,
    update(t, _dt, cam) {
      dome.position.x = cam; sun.position.x = cam + 26;
      clothes.forEach((m, i) => { const p = m.geometry.attributes.position as THREE.BufferAttribute; for (let k = 0; k < p.count; k++) { const y = p.getY(k), d = -y; p.setZ(k, Math.sin(t * 2.4 + i * 1.3 + d * 2.2 + p.getX(k) * 3) * 0.13 * d + d * d * 0.12); } p.needsUpdate = true; });
      for (let i = 0; i < 26; i++) { const a = t * 0.35 + i * 0.13, x = cam + Math.sin(a) * 15 + Math.sin(i * 7) * 2, y = 7 + Math.sin(a * 1.7 + i) * 1.4, z = -18 + Math.cos(a) * 6 + Math.cos(i * 5) * 1.5; Q.setFromEuler(E.set(Math.sin(t * 13 + i * 2) * 1.1, a, 0)); M.compose(new THREE.Vector3(x, y, z), Q, new THREE.Vector3(1.6, 1, 3.2)); birds.setMatrixAt(i, M); } birds.instanceMatrix.needsUpdate = true;
    },
    dispose: disposer(b.group),
  };
}
export const FLOOR_TEX: Record<Theme, () => Maps> = { station: TEX.slabs, docks: TEX.asphalt, market: TEX.cobble, roof: TEX.tar };
export function buildWorld(theme: Theme, L: number): World { return { station, docks, market, roof }[theme](L); }
