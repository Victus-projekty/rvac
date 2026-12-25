// Částice, rázové vlny, praskliny v zemi a stopy za údery.
import * as THREE from 'three';
import { canvasTex } from './textures.ts';

const MAX = 900;
interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s0: number; s1: number; r: number; g: number; b: number; a: number; add: number; grav: number; drag: number; shape: number; stretch: number; floor: boolean }
const R = (a: number, b: number) => a + Math.random() * (b - a);
const col = new THREE.Color();

export class Fx {
  group = new THREE.Group();
  ps: P[] = [];
  geo = new THREE.InstancedBufferGeometry();
  aPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); aVel = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); aCol = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); aSh = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2);
  decals: { m: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; t: number }[] = [];
  crack: THREE.Texture;
  rainMesh: THREE.LineSegments | null = null;
  motes: { x: number; y: number; z: number; p: number }[] = Array.from({ length: 46 }, () => ({ x: R(-9, 9), y: R(0.1, 4), z: R(-2.4, 4.5), p: R(0, 6.28) }));
  moteColor = '#fff';

  constructor() {
    const q = new THREE.PlaneGeometry(1, 1);
    this.geo.index = q.index; this.geo.setAttribute('position', q.attributes.position); this.geo.setAttribute('uv', q.attributes.uv);
    for (const [n, a] of [['iPos', this.aPos], ['iVel', this.aVel], ['iCol', this.aCol], ['iSh', this.aSh]] as const) { a.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute(n, a); }
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 iPos; attribute vec4 iVel; attribute vec4 iCol; attribute vec2 iSh; varying vec2 u; varying vec4 c; varying vec2 sh;
        void main(){ u=uv*2.-1.; c=iCol; sh=iSh; vec4 p=viewMatrix*vec4(iPos.xyz,1.); vec2 q=position.xy*iPos.w;
          if(iVel.w>0.){ vec3 v=(viewMatrix*vec4(iVel.xyz,0.)).xyz; float l=length(v.xy); vec2 d=l>.001?v.xy/l:vec2(1,0); q=d*position.x*(iPos.w+l*iVel.w)+vec2(-d.y,d.x)*position.y*iPos.w; }
          else { float a=iVel.x; q=mat2(cos(a),sin(a),-sin(a),cos(a))*q; }
          p.xy+=q; gl_Position=projectionMatrix*p; }`,
      fragmentShader: `varying vec2 u; varying vec4 c; varying vec2 sh;
        void main(){ float r=length(u), a; if(sh.x<.5) a=pow(max(0.,1.-r),1.6); else if(sh.x<1.5) a=smoothstep(1.,.93,r)*smoothstep(.78,.94,r)*.7; else if(sh.x<2.5){ float k=abs(u.x*u.y); a=max(0.,1.-r)*(.012/(k+.012)) + pow(max(0.,1.-r),4.)*1.4; } else a=smoothstep(1.,.7,r);
          a=clamp(a,0.,1.4)*c.a; if(a<.003) discard; gl_FragColor=vec4(c.rgb*a, a*(1.-sh.y)); }`,
    });
    const mesh = new THREE.Mesh(this.geo, m); mesh.frustumCulled = false; mesh.renderOrder = 20; this.group.add(mesh);
    this.crack = canvasTex(512, 512, (c) => {
      c.translate(256, 256); c.strokeStyle = 'rgba(0,0,0,.95)';
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 240); g.addColorStop(0, 'rgba(0,0,0,.65)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(-256, -256, 512, 512);
      for (let i = 0; i < 17; i++) { let a = (i / 17) * 6.283 + R(-0.15, 0.15), r = 8; c.beginPath(); c.moveTo(0, 0); const e = R(110, 245); c.lineWidth = R(2, 6); while (r < e) { r += R(12, 32); a += R(-0.18, 0.18); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); if (Math.random() < 0.3) { c.moveTo(Math.cos(a) * r, Math.sin(a) * r); } } c.stroke(); }
      for (const q of [70, 130, 190]) { c.lineWidth = 2; c.beginPath(); for (let a = 0; a < 6.3; a += 0.25) { const r = q + R(-12, 12); if (Math.random() < 0.3) c.moveTo(Math.cos(a) * r, Math.sin(a) * r); else c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.stroke(); }
    });
  }
  add(o: Partial<P> & { x: number; y: number; z: number }, color: string, k = 1) {
    col.set(color).multiplyScalar(k);
    if (this.ps.length >= MAX - 60) this.ps.shift();
    this.ps.push({ vx: 0, vy: 0, vz: 0, t: 0, life: 0.5, s0: 0.1, s1: 0.1, a: 1, add: 1, grav: 0, drag: 0, shape: 0, stretch: 0, floor: false, r: col.r, g: col.g, b: col.b, ...o });
  }
  sparks(x: number, y: number, z: number, dx: number, dz: number, n: number, color: string, sp = 6) {
    for (let i = 0; i < n; i++) { const v = R(0.3, 1) * sp; this.add({ x, y, z, vx: dx * v * 0.8 + R(-1, 1) * sp * 0.45, vy: R(-0.2, 1) * sp * 0.6, vz: dz * v * 0.6 + R(-0.4, 1) * sp * 0.35, life: R(0.18, 0.5), s0: R(0.018, 0.04), s1: 0.004, grav: 12, drag: 1.5, stretch: 0.028, floor: true }, color, 4); }
  }
  dust(x: number, z: number, n: number, sp: number, color = '#b9b2a8', a = 0.24, y = 0.08) {
    for (let i = 0; i < n; i++) { const an = Math.random() * 6.28, v = R(0.4, 1) * sp; this.add({ x: x + Math.cos(an) * 0.12, y, z: z + Math.sin(an) * 0.1, vx: Math.cos(an) * v, vy: R(0.1, 0.7), vz: Math.sin(an) * v * 0.6, life: R(0.5, 1.25), s0: R(0.12, 0.25), s1: R(0.6, 1.2), a, add: 0, drag: 3.4 }, color, 0.55); }
  }
  hit(x: number, y: number, z: number, dx: number, dz: number, pow: number, metal: boolean) {
    const c = metal ? '#ffe9b0' : '#ffc27a';
    this.add({ x, y, z, life: 0.09, s0: 0.34 + pow * 0.5, s1: 0.55 + pow * 0.75, shape: 2, vx: R(0, 6) }, c, 1.3 + pow * 0.45); // záblesk zvýrazní místo rány, ale nezakryje postavy
    this.add({ x, y, z, life: 0.13, s0: 0.2 + pow * 0.24, s1: 0.08 }, '#fff3dc', 1.2);
    if (pow > 0.55) this.add({ x, y, z, life: 0.26, s0: 0.2, s1: 1.1 + pow * 1.3, shape: 1, a: 0.6 }, c, 1.3);
    this.sparks(x, y, z, dx, dz, Math.round((metal ? 16 : 6) + pow * 12), metal ? '#ffc04a' : '#ffb27a', 4 + pow * 4);
    for (let i = 0; i < 5 + pow * 9; i++) this.add({ x, y, z, vx: dx * R(0.5, 3.4) + R(-1, 1), vy: R(0.4, 3), vz: dz * R(0.4, 2) + R(-1, 1), life: R(0.35, 0.8), s0: R(0.016, 0.036), s1: 0.012, grav: 10, a: 0.75, add: 0.35, stretch: 0.014, floor: true }, '#dfeaf2', 0.9); // kapky potu
  }
  ring(x: number, z: number, s: number, color: string) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })) as unknown as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    m.position.set(x, 0.03, z); m.userData.ring = s; this.group.add(m); this.decals.push({ m, t: 0 });
  }
  cracks(x: number, z: number, s: number) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.crack, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(x, 0.012, z); m.rotation.y = Math.random() * 6; m.scale.setScalar(s); m.renderOrder = 1; this.group.add(m); this.decals.push({ m, t: 0 });
  }
  setRain(on: boolean) {
    if (this.rainMesh) { this.group.remove(this.rainMesh); this.rainMesh.geometry.dispose(); this.rainMesh = null; }
    if (!on) return;
    const n = 420, p = new Float32Array(n * 6), o = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const x = R(-10, 10), y = R(0, 9), z = R(-6, 5); p.set([x, y, z, x + 0.035, y + 0.42, z], i * 6); o[i * 2] = 0; o[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(o, 1));
    this.rainMesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: 'attribute float e; varying float a; uniform float t; void main(){ vec3 p=position; float b=p.y-e*.42; float s=9.+fract(p.x*7.)*4.; float ny=mod(b-t*s,9.); p.y=ny+e*.42; a=(1.-e)*.0+e*.3; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }', fragmentShader: 'varying float a; void main(){ gl_FragColor=vec4(.62,.78,.9,a*.55); }' }));
    this.rainMesh.frustumCulled = false; this.group.add(this.rainMesh);
  }
  update(dt: number, cam: number, time: number) {
    let n = 0;
    const A = this.aPos.array, V = this.aVel.array, K = this.aCol.array, S = this.aSh.array;
    const put = (p: P, q: number) => {
      A[n * 4] = p.x; A[n * 4 + 1] = p.y; A[n * 4 + 2] = p.z; A[n * 4 + 3] = p.s0 + (p.s1 - p.s0) * Math.sqrt(q);
      V[n * 4] = p.vx; V[n * 4 + 1] = p.vy; V[n * 4 + 2] = p.vz; V[n * 4 + 3] = p.stretch;
      K[n * 4] = p.r; K[n * 4 + 1] = p.g; K[n * 4 + 2] = p.b; K[n * 4 + 3] = p.a * (1 - q) * (p.add < 0.1 ? Math.min(1, q * 8) : 1); S[n * 2] = p.shape; S[n * 2 + 1] = p.add; n++;
    };
    this.ps = this.ps.filter((p) => {
      p.t += dt; if (p.t >= p.life) return false;
      if (p.shape !== 2) { const d = Math.exp(-p.drag * dt); p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.floor && p.y < 0.015) { p.y = 0.015; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; } }
      put(p, p.t / p.life); return true;
    });
    col.set(this.moteColor);
    for (const m of this.motes) { // prach ve světle
      const x = cam + ((((m.x + Math.sin(time * 0.2 + m.p) * 0.6 + time * 0.09 - cam) % 18) + 27) % 18) - 9;
      A[n * 4] = x; A[n * 4 + 1] = m.y + Math.sin(time * 0.35 + m.p * 2) * 0.3; A[n * 4 + 2] = m.z; A[n * 4 + 3] = 0.022 + Math.sin(m.p * 5) * 0.008; V[n * 4 + 3] = 0; V[n * 4] = 0;
      K[n * 4] = col.r; K[n * 4 + 1] = col.g; K[n * 4 + 2] = col.b; K[n * 4 + 3] = 0.35 + Math.sin(time * 1.2 + m.p * 3) * 0.25; S[n * 2] = 0; S[n * 2 + 1] = 1; n++;
    }
    this.geo.instanceCount = n;
    for (const a of [this.aPos, this.aVel, this.aCol, this.aSh]) a.needsUpdate = true;
    this.decals = this.decals.filter((d) => {
      d.t += dt; const ring = d.m.userData.ring as number | undefined, life = ring ? 0.5 : 5;
      if (d.t > life) { this.group.remove(d.m); d.m.geometry.dispose(); d.m.material.dispose(); return false; }
      if (ring) { const q = d.t / life; d.m.scale.setScalar(0.3 + ring * (1 - (1 - q) ** 3)); d.m.material.opacity = (1 - q) * 0.8; } else d.m.material.opacity = Math.min(1, (life - d.t) / 1.5) * 0.85;
      return true;
    });
    if (this.rainMesh) { (this.rainMesh.material as THREE.ShaderMaterial).uniforms.t.value += dt; this.rainMesh.position.x = cam; if (Math.random() < dt * 60) for (let i = 0; i < 2; i++) this.add({ x: cam + R(-7, 7), y: 0.02, z: R(-2.4, 2.6), vy: R(0.5, 1.1), life: 0.16, s0: 0.03, s1: 0.09, a: 0.4 }, '#9cc4d4', 0.7); }
  }
}

/** Svítící stopa za pěstí, nohou nebo zbraní. */
export class Trail {
  static N = 16;
  mesh: THREE.Mesh; pos = new Float32Array(Trail.N * 6); al = new Float32Array(Trail.N * 2); pts: { a: THREE.Vector3; b: THREE.Vector3; k: number }[] = [];
  u = { c: { value: new THREE.Color() } };
  constructor() {
    const g = new THREE.BufferGeometry(), idx: number[] = [];
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('al', new THREE.BufferAttribute(this.al, 1));
    const s = new Float32Array(Trail.N * 2); for (let i = 0; i < Trail.N; i++) { s[i * 2] = 0; s[i * 2 + 1] = 1; } g.setAttribute('sd', new THREE.BufferAttribute(s, 1));
    for (let i = 0; i < Trail.N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: this.u, vertexShader: 'attribute float al; attribute float sd; varying float a; varying float s; void main(){ a=al; s=sd; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: 'varying float a; varying float s; uniform vec3 c; void main(){ float e=max(0.,1.-abs(s*2.-1.)); gl_FragColor=vec4(c*(.6+e*1.3), a*a*pow(e,.7)*.75); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 15; this.mesh.visible = false;
  }
  update(on: boolean, a: THREE.Vector3, b: THREE.Vector3, color: string, k: number, dt: number) {
    for (const p of this.pts) p.k -= dt * 6.5;
    if (on) { this.pts.unshift({ a: a.clone(), b: b.clone(), k: 1 }); this.u.c.value.set(color).multiplyScalar(k); }
    this.pts = this.pts.filter((p) => p.k > 0).slice(0, Trail.N);
    this.mesh.visible = this.pts.length > 1;
    if (!this.mesh.visible) return;
    for (let i = 0; i < Trail.N; i++) { const p = this.pts[Math.min(i, this.pts.length - 1)]; this.pos.set([p.a.x, p.a.y, p.a.z, p.b.x, p.b.y, p.b.z], i * 6); this.al[i * 2] = this.al[i * 2 + 1] = i < this.pts.length ? p.k * (1 - i / Trail.N) : 0; }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.al.needsUpdate = true;
  }
}
