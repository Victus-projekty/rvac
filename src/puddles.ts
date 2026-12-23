// Kaluže: jedna mapa výšek pro shader podlahy i pro hru, aby šplouchalo přesně tam, kde je voda vidět.
import * as THREE from 'three';
import { noise3 } from './sdf.ts';

const W = 2048, H = 256, Z0 = -3.4, ZL = 6.8;
export class Puddles {
  tex: THREE.DataTexture; private d = new Uint8Array(W * H); private x0: number; private xl: number; lim: number;
  constructor(length: number, wet: number, seed: number) {
    this.x0 = -6; this.xl = length + 12; this.lim = 0.65 - wet * 0.195;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = this.x0 + ((i + 0.5) / W) * this.xl, z = Z0 + ((j + 0.5) / H) * ZL;
      const wx = x + (noise3(x * 1.1 + 40, 7 + seed, z * 1.6 + 40) - 0.5) * 0.9, wz = z + (noise3(x * 1.3 + 90, 3 + seed, z * 1.5 + 90) - 0.5) * 0.6;
      const n = noise3(wx * 0.5 + 20, seed * 5 + 1.5, wz * 0.95 + 20) * 0.7 + noise3(wx * 1.35 + 50, seed * 5 + 9.5, wz * 2.1 + 50) * 0.24 + noise3(x * 5 + 70, 2.5, z * 5 + 70) * 0.06;
      this.d[j * W + i] = Math.max(0, Math.min(255, Math.round(n * 255)));
    }
    this.tex = new THREE.DataTexture(this.d, W, H, THREE.RedFormat); this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.needsUpdate = true;
  }
  get map(): [number, number, number, number] { return [this.x0, Z0, 1 / this.xl, 1 / ZL]; }
  /** Hloubka vody 0..1 v daném místě. */
  at(x: number, z: number): number {
    const i = Math.round(((x - this.x0) / this.xl) * W - 0.5), j = Math.round(((z - Z0) / ZL) * H - 0.5);
    if (i < 0 || j < 0 || i >= W || j >= H) return 0;
    return Math.max(0, Math.min(1, (this.d[j * W + i] / 255 - this.lim) / 0.06));
  }
  dispose() { this.tex.dispose(); }
}
