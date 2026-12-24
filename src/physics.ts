// Tuhá tělesa (Rapier): volné věci na ulici, plechovky, trosky, převržené skútry. Pravidla hry z nich čtou jen polohu volných věcí.
import type * as RT from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { JunkDef } from './models.ts';

type Rapier = typeof RT;
let RAPIER: Rapier | null = null;
export async function loadPhysics(): Promise<void> { if (RAPIER) return; const m = await import('@dimforge/rapier3d-compat'); const r = ((m as unknown as { default?: Rapier }).default ?? m) as Rapier; await r.init(); RAPIER = r; }

interface Item { b: RT.RigidBody; o: THREE.Object3D; t: number; life: number }
export interface Pusher { x: number; y: number; z: number; r: number }
export class Physics {
  w: RT.World; items: Item[] = []; group = new THREE.Group(); acc = 0;
  push: RT.RigidBody[] = []; props = new Map<number, RT.RigidBody>();
  static ready = () => !!RAPIER;
  constructor(length: number, back: number) {
    const R = RAPIER!;
    this.w = new R.World({ x: 0, y: -13, z: 0 });
    this.w.createCollider(R.ColliderDesc.cuboid(length, 0.5, 3.1).setTranslation(length / 2, -0.5, -0.1).setFriction(0.9).setRestitution(0.18));
    this.w.createCollider(R.ColliderDesc.cuboid(length, 3, 0.2).setTranslation(length / 2, 3, back - 0.2));
  }
  add(d: JunkDef, x: number, y: number, z: number, o: { v?: [number, number, number]; spin?: number; life?: number; ry?: number } = {}): RT.RigidBody {
    const R = RAPIER!, s = d.shape;
    const h = s[0] === 'box' ? s[2] : s[1];
    const bd = R.RigidBodyDesc.dynamic().setTranslation(x, Math.max(y, h + 0.005), z).setLinearDamping(0.25).setAngularDamping(0.7).setCcdEnabled(true);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.ry ?? Math.random() * 0.6 - 0.3); bd.setRotation(q);
    const b = this.w.createRigidBody(bd);
    const c = s[0] === 'box' ? R.ColliderDesc.cuboid(s[1], s[2], s[3]) : s[0] === 'ball' ? R.ColliderDesc.ball(s[1]) : R.ColliderDesc.cylinder(s[1], s[2]);
    this.w.createCollider(c.setMass(d.mass).setFriction(0.75).setRestitution(0.25), b);
    if (o.v) b.setLinvel({ x: o.v[0], y: o.v[1], z: o.v[2] }, true);
    if (o.spin) b.setAngvel({ x: (Math.random() - 0.5) * o.spin, y: (Math.random() - 0.5) * o.spin, z: (Math.random() - 0.5) * o.spin }, true);
    this.group.add(d.obj); this.items.push({ b, o: d.obj, t: 0, life: o.life ?? 1e9 });
    const extra = this.items.filter((i) => i.life < 1e8);
    if (extra.length > 80) extra[0].t = Math.max(extra[0].t, extra[0].life - 0.4);
    return b;
  }
  has(b: RT.RigidBody) { return this.items.some((i) => i.b === b); }
  /** Vyjme těleso ze simulace (věc někdo sebral). */
  drop(b: RT.RigidBody) { const i = this.items.findIndex((q) => q.b === b); if (i < 0) return; this.group.remove(this.items[i].o); this.items.splice(i, 1); this.w.removeRigidBody(b); }
  /** Výbuch / ráz: odhodí všechno kolem. */
  blast(x: number, y: number, z: number, r: number, k: number, dx = 0, dz = 0) {
    for (const i of this.items) { const p = i.b.translation(), ex = p.x - x, ey = p.y - y, ez = p.z - z, d = Math.hypot(ex, ey, ez); if (d > r) continue; const f = (1 - d / r) * k * i.b.mass(), n = d || 1; i.b.applyImpulse({ x: (ex / n) * f + dx * f, y: f * 0.7, z: (ez / n) * f + dz * f }, true); i.b.applyTorqueImpulse({ x: (Math.random() - 0.5) * f * 0.1, y: (Math.random() - 0.5) * f * 0.1, z: (Math.random() - 0.5) * f * 0.1 }, true); }
  }
  setPushers(p: Pusher[]) {
    const R = RAPIER!;
    while (this.push.length < p.length) { const b = this.w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -20, 0)); this.w.createCollider(R.ColliderDesc.ball(1).setFriction(0.3), b); this.push.push(b); }
    this.push.forEach((b, i) => { const q = p[i]; if (!q) { b.setTranslation({ x: 0, y: -20 - i, z: 0 }, false); return; } const c = b.collider(0); if (Math.abs(c.radius() - q.r) > 0.01) c.setRadius(q.r); const o = b.translation(); if (Math.hypot(o.x - q.x, o.y - q.y, o.z - q.z) > 1.5) b.setTranslation(q, false); else b.setNextKinematicTranslation(q); });
  }
  setProp(id: number, x: number, z: number, gone = false) {
    const R = RAPIER!; let b = this.props.get(id);
    if (gone) { if (b) { this.w.removeRigidBody(b); this.props.delete(id); } return; }
    if (!b) { b = this.w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, 0.35, z)); this.w.createCollider(R.ColliderDesc.cylinder(0.35, 0.29), b); this.props.set(id, b); } else b.setNextKinematicTranslation({ x, y: 0.35, z });
  }
  step(dt: number) {
    this.acc = Math.min(this.acc + dt, 0.05);
    let n = 0;
    while (this.acc >= 1 / 60 - 1e-5) { this.acc -= 1 / 60; this.w.step(); n++; }
    this.items = this.items.filter((i) => {
      i.t += dt;
      const p = i.b.translation();
      if (i.t > i.life || p.y < -6) { this.w.removeRigidBody(i.b); this.group.remove(i.o); return false; }
      if (n && !i.b.isSleeping()) { i.o.position.set(p.x, p.y, p.z); i.o.quaternion.copy(i.b.rotation() as THREE.Quaternion); } else if (i.t <= dt * 1.5) i.o.position.set(p.x, p.y, p.z);
      if (i.life - i.t < 0.4) i.o.scale.setScalar(Math.max(0.01, (i.life - i.t) / 0.4));
      return true;
    });
  }
  dispose() { this.w.free(); }
}
