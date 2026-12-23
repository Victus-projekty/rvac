// Vývojová prohlížečka postav (není součástí sestavené hry).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildKit, makeBody } from '../src/body.ts';
import { LOOKS } from '../src/looks.ts';
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(r.domElement);
const errs: string[] = []; r.debug.onShaderError = (gl, p, vs, fs) => { errs.push(((gl.getShaderInfoLog(vs) ?? '') + (gl.getShaderInfoLog(fs) ?? '') + (gl.getProgramInfoLog(p) ?? '')).slice(0, 900)); };
const sc = new THREE.Scene(); sc.background = new THREE.Color('#3a3f4a');
sc.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; sc.environmentIntensity = 0.45;
const key = new THREE.DirectionalLight('#ffe2bd', 3); key.position.set(3, 4, 4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); sc.add(key);
const rim = new THREE.DirectionalLight('#6fb4ff', 3); rim.position.set(-3, 3, -4); sc.add(rim);
const fl = new THREE.Mesh(new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#555a64' })); fl.receiveShadow = true; sc.add(fl);
const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
const V = { errs, sc, r, cam, THREE, bodies: {} as Record<string, ReturnType<typeof makeBody>>, ms: {} as Record<string, number>,
  show(keys: string[], yaw = 0.5, gap = 0.95) {
    Object.values(V.bodies).forEach((b) => sc.remove(b.root)); V.bodies = {};
    keys.forEach((k, i) => { const t = performance.now(); const b = makeBody(buildKit(k, LOOKS[k])); V.ms[k] = Math.round(performance.now() - t); b.root.position.x = (i - (keys.length - 1) / 2) * gap; b.root.rotation.y = yaw; sc.add(b.root); b.root.updateMatrixWorld(true); b.soft.step(0); V.bodies[k] = b; });
    return V.ms;
  },
  look(x: number, y: number, z: number, ty = y, tx = x) { cam.position.set(x, y, z); cam.lookAt(tx, ty, 0); V.draw(); },
  draw() { const w = innerWidth, h = innerHeight; r.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); r.render(sc, cam); },
};
(window as unknown as { V: typeof V }).V = V;
export { V };
// ── zkušebna pohybu: skutečná simulace nebo jeden pohyb rozfázovaný do řady ──
import { Animator } from '../src/anim.ts';
import { NO_INPUT, newGame, update, type Fighter } from '../src/game.ts';
import { MOVES, type MoveId } from '../src/moves.ts';
function dummy(kind = 'hero'): Fighter {
  const g = newGame(0, 1); update(g, NO_INPUT);
  return { ...g.hero, kind: kind as Fighter['kind'], x: 0, z: 0, yaw: Math.PI / 2, wantYaw: Math.PI / 2, state: 'idle', vx: 0, vz: 0 };
}
const A = {
  /** Rozfázuje útok: n postav vedle sebe v různých snímcích. */
  strip(kind: string, mv: MoveId, frames: number[], gap = 1.5, yaw = Math.PI / 2) {
    Object.values(V.bodies).forEach((b) => sc.remove(b.root)); V.bodies = {};
    frames.forEach((fr, i) => {
      const b = makeBody(buildKit(kind, LOOKS[kind], 0.6)); sc.add(b.root); V.bodies[kind + i] = b;
      const an = new Animator(b, kind), f = dummy(kind);
      f.x = (i - (frames.length - 1) / 2) * gap; f.yaw = yaw; f.scale = b.scale; f.hero = kind === 'hero';
      for (let k = 0; k < 20; k++) an.update(f, 1 / 60);
      f.state = 'attack'; f.move = mv; f.dur = MOVES[mv].dur;
      for (let k = 0; k <= fr; k++) { f.t = k; an.update(f, 1 / 60); }
    });
  },
  /** Rozfázuje libovolný děj: setup mění postavu v každém snímku. */
  play(kind: string, frames: number[], tick: (f: Fighter, k: number) => void, gap = 1.5) {
    Object.values(V.bodies).forEach((b) => sc.remove(b.root)); V.bodies = {};
    frames.forEach((fr, i) => {
      const b = makeBody(buildKit(kind, LOOKS[kind], 0.6)); sc.add(b.root); V.bodies[kind + i] = b;
      const an = new Animator(b, kind), f = dummy(kind); f.scale = b.scale; f.hero = kind === 'hero';
      for (let k = 0; k < 20; k++) an.update(f, 1 / 60);
      for (let k = 0; k <= fr; k++) { tick(f, k); an.update(f, 1 / 60); }
      b.root.position.x = (i - (frames.length - 1) / 2) * gap; b.root.position.z = 0;
    });
  },
};
Object.assign(V, { A, MOVES });
