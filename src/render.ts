// Vykreslení hry ve 3D: scéna, kamera, postavy, odrazy, závěrečné úpravy obrazu.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { Animator } from './anim.ts';
import { B, CHAR_LIGHT, buildKit, makeBody, type Body } from './body.ts';
import { Fx, Trail } from './fx.ts';
import { HALF, type Ev, type Fighter, type Game, type Prop } from './game.ts';
import { LOOKS } from './looks.ts';
import { KEGS } from './stages.ts';
import { THINGS, type Thing } from './things.ts';
import { setKeg, thingMesh, fragments, junkMesh, pickupMesh, propMesh, scooterMesh, weaponMesh } from './models.ts';
import { MOVES, type Move } from './moves.ts';
import { Puddles } from './puddles.ts';
import { Physics, type Pusher } from './physics.ts';
import { Ragdoll } from './ragdoll.ts';
import type { Weapon } from './stages.ts';
import { setAniso, softDot } from './textures.ts';
import { FLOOR_TEX, buildWorld, type World } from './world.ts';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export interface Quality { name: string; pr: number; shadow: number; refl: number; bloom: boolean; detail: number; msaa: number; lamps: number }
export const QUALITY: Quality[] = [
  { name: 'úsporná', pr: 0.8, shadow: 1024, refl: 0, bloom: false, detail: 0.42, msaa: 0, lamps: 2 },
  { name: 'střední', pr: 1.15, shadow: 1024, refl: 0.35, bloom: true, detail: 0.5, msaa: 2, lamps: 4 },
  { name: 'vysoká', pr: 1.75, shadow: 2048, refl: 0.5, bloom: true, detail: 0.62, msaa: 4, lamps: 5 },
];

interface View {
  body: Body; an: Animator; trail: Trail; weapon: { kind: Weapon; obj: THREE.Object3D; tip: number } | null;
  scooter: { obj: THREE.Group; wheels: THREE.Object3D[] } | null; blob: THREE.Mesh[]; warn: number; red: boolean; seen: boolean; limb: THREE.Vector3;
}
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), q0 = new THREE.Quaternion(), e0 = new THREE.Euler();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();

export class Renderer {
  r: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(29, 1.6, 0.3, 140);
  q: Quality; qi: number;
  world: World | null = null; phys: Physics | null = null; fx = new Fx();
  key = new THREE.DirectionalLight(); rim = new THREE.DirectionalLight(); hemi = new THREE.HemisphereLight(); pool: THREE.PointLight[] = [];
  views = new Map<number, View>(); propViews = new Map<number, THREE.Object3D>(); picks = new Map<number, THREE.Object3D>(); shots = new Map<number, THREE.Object3D>();
  comp!: EffectComposer; bloom!: UnrealBloomPass; grade!: ShaderPass;
  refl: THREE.WebGLRenderTarget | null = null; reflCam = new THREE.PerspectiveCamera(); reflMat = new THREE.Matrix4();
  floorU = { tR: { value: null as THREE.Texture | null }, mR: { value: this.reflMat }, wet: { value: 0.5 }, rk: { value: 0 }, time: { value: 0 }, rain: { value: 0 }, tP: { value: null as THREE.Texture | null }, mP: { value: new THREE.Vector4() }, lim: { value: 0.5 }, px: { value: new THREE.Vector2(1 / 512, 1 / 512) }, skyC: { value: new THREE.Color() }, rip: { value: Array.from({ length: 14 }, () => new THREE.Vector4(0, 0, -9, 0)) } };
  puddles: Puddles | null = null; private ripI = 0;
  /** Kruhy na vodě, případně i stříkance; mimo kaluž neudělá nic. */
  splash(x: number, z: number, k: number) {
    const d = this.puddles?.at(x, z) ?? 0; if (d <= 0.05 || Math.abs(x - this.cx) > 8) return;
    this.floorU.rip.value[this.ripI++ % 14].set(x, z, this.time, Math.min(1, k)); if (k < 0.3) return;
    const n = Math.round(4 + k * 12), c = this.world!.water;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = (0.35 + Math.random() * 0.9) * (0.7 + k); this.fx.add({ x: x + Math.cos(a) * 0.07, y: 0.03, z: z + Math.sin(a) * 0.06, vx: Math.cos(a) * v, vy: (0.7 + Math.random() * 1.5) * (0.55 + k * 0.7), vz: Math.sin(a) * v * 0.7, life: 0.3 + Math.random() * 0.3, s0: 0.014 + Math.random() * 0.018, s1: 0.008, grav: 9.8, a: 0.7, add: 0.5, stretch: 0.02, floor: true }, c, 0.8); }
  }
  camV = 0; ringM = new THREE.MeshBasicMaterial({ color: '#ffe2b0', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }); landing = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2), this.ringM);
  aimM = new THREE.MeshBasicMaterial({ color: '#ffb84a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }); aimO = new THREE.Mesh(new THREE.RingGeometry(0.84, 1, 40).rotateX(-Math.PI / 2), this.aimM);
  shake = 0; zoom = 0; punch = 0; cx = 5; cy = 1; focus = 0; focusX = 0; time = 0; w = 1; h = 1; pmrem: THREE.PMREMGenerator; kitQ = 0.6;
  avg = 16; slowFrames = 0; auto = true; blobM = new THREE.MeshBasicMaterial({ map: softDot(), color: '#000', transparent: true, depthWrite: false, opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -1 });
  onStep: ((x: number, run: boolean) => void) | null = null;
  introT = 0; times: Record<string, number> = {};

  constructor(canvas: HTMLCanvasElement, qi: number) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: new URLSearchParams(location.search).has('shot') });
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap; this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.info.autoReset = false;
    setAniso(Math.min(8, this.r.capabilities.getMaxAnisotropy()));
    this.pmrem = new THREE.PMREMGenerator(this.r);
    this.qi = qi; this.q = QUALITY[qi]; this.kitQ = this.q.detail;
    this.key.castShadow = true;
    const s = this.key.shadow; s.camera.left = -9; s.camera.right = 9; s.camera.top = 7; s.camera.bottom = -5; s.camera.near = 1; s.camera.far = 34; s.bias = -0.0004; s.normalBias = 0.025; s.radius = 2.5;
    this.scene.add(this.key, this.key.target, this.rim, this.rim.target, this.hemi, this.fx.group);
    for (let i = 0; i < 5; i++) { const p = new THREE.PointLight('#fff', 0, 8, 1.8); this.pool.push(p); this.scene.add(p); }
    this.setQuality(qi);
  }
  setQuality(i: number) {
    this.qi = i; const q = (this.q = QUALITY[i]);
    this.key.shadow.mapSize.set(q.shadow, q.shadow); this.key.shadow.map?.dispose(); this.key.shadow.map = null as unknown as THREE.WebGLRenderTarget;
    this.refl?.dispose(); this.refl = null;
    this.resize(this.w, this.h, true);
  }
  resize(w: number, h: number, force = false) {
    if (!force && w === this.w && h === this.h) return;
    this.w = Math.max(2, w); this.h = Math.max(2, h);
    const pr = Math.min(window.devicePixelRatio || 1, this.q.pr);
    this.r.setPixelRatio(pr); this.r.setSize(this.w, this.h, false);
    this.comp?.renderTarget1.dispose(); this.comp?.renderTarget2.dispose(); this.bloom?.dispose();
    const rt = new THREE.WebGLRenderTarget(this.w * pr, this.h * pr, { type: THREE.HalfFloatType, samples: this.q.msaa });
    this.comp = new EffectComposer(this.r, rt); this.comp.setPixelRatio(pr); this.comp.setSize(this.w, this.h);
    this.comp.addPass(new RenderPass(this.scene, this.cam));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(this.w * pr * 0.5, this.h * pr * 0.5), this.world?.bloom ?? 0.4, 0.62, 1.0); this.bloom.enabled = this.q.bloom; this.comp.addPass(this.bloom);
    this.comp.addPass(new OutputPass());
    this.grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, t: { value: 0 }, ab: { value: 0 }, vig: { value: 1 }, sat: { value: 1.1 }, lift: { value: new THREE.Color() }, gain: { value: new THREE.Color('#fff') }, slow: { value: 0 }, hurt: { value: 0 }, bars: { value: 0 }, asp: { value: w / h } },
      vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; uniform float t,ab,vig,sat,slow,hurt,bars; uniform vec3 lift,gain;
        float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); }
        void main(){ vec2 d=u-.5; float r=dot(d,d); vec2 o=d*(ab+r*.0035);
          vec3 c=vec3(texture2D(tDiffuse,u+o).r, texture2D(tDiffuse,u).g, texture2D(tDiffuse,u-o).b);
          if(ab>.002){ for(int i=1;i<4;i++) c+=texture2D(tDiffuse,u-d*ab*float(i)*1.5).rgb; c/=4.; }
          float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,sat*(1.-slow*.35)); c=c*gain+lift*(1.-c)*.9; c=mix(c,c*c*(3.-2.*c),.32);
          c*=1.-vig*smoothstep(.12,.62,r)*.62; c=mix(c,vec3(.55,.02,.03)*(l+.25),hurt*smoothstep(.1,.5,r));
          c+=(h(u+fract(t))-.5)*.022; if(bars>0. && (u.y<bars||u.y>1.-bars)) c=vec3(0.); gl_FragColor=vec4(c,1.); }` });
    this.comp.addPass(this.grade); this.applyGrade();
    if (this.q.refl > 0) { const k = this.q.refl; this.refl?.dispose(); this.refl = new THREE.WebGLRenderTarget(Math.round(this.w * pr * k), Math.round(this.h * pr * k), { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.floorU.tR.value = this.refl.texture; this.floorU.px.value.set(1 / this.refl.width, 1 / this.refl.height); }
    this.floorU.rk.value = this.q.refl > 0 ? 1 : 0;
  }
  private applyGrade() { const w = this.world; if (!w || !this.grade) return; const u = this.grade.uniforms; u.sat.value = w.grade.sat; (u.lift.value as THREE.Color).set(w.grade.lift).convertLinearToSRGB(); (u.gain.value as THREE.Color).set(w.grade.gain).convertLinearToSRGB(); this.bloom.strength = w.bloom; this.r.toneMappingExposure = w.exposure; }

  /** Připraví čtvrť: geometrie, světla, fyzika, postavy. Volá zpět s postupem 0..1. */
  async load(g: Game, progress: (k: number) => void) {
    const wait = () => new Promise<void>((r) => setTimeout(r, 0)); const T0 = performance.now(); this.times = {}; const mark = (n: string) => { this.times[n] = Math.round(performance.now() - T0); };
    this.clear(); setKeg(KEGS.has(g.stage.theme)); progress(0.05); await wait();
    const w = (this.world = buildWorld(g.stage.theme, g.stage.length)); mark('world'); progress(0.35); await wait();
    const fm = new THREE.MeshStandardMaterial({ ...FLOOR_TEX[g.stage.theme](), roughness: 1, metalness: 0, normalScale: new THREE.Vector2(1, 1).multiplyScalar(g.stage.theme === 'roof' ? 0.32 : 0.55) });
    this.floorShader(fm); w.floor.material = fm; w.floor.receiveShadow = true; this.puddles = new Puddles(g.stage.length, w.wet, ['kamenice', 'hronov', 'market', 'roof', 'orloj'].indexOf(g.stage.theme) + 1); this.floorU.tP.value = this.puddles.tex; this.floorU.mP.value.set(...this.puddles.map); this.floorU.lim.value = this.puddles.lim; this.floorU.skyC.value.set(w.hemi.sky).multiplyScalar(0.16); for (const q of this.floorU.rip.value) q.z = -9; this.floorU.wet.value = w.wet; this.floorU.rain.value = w.rain ? 1 : 0;
    this.scene.add(w.group, w.floor);
    this.scene.fog = new THREE.Fog(w.fog.color, w.fog.near, w.fog.far); this.scene.background = new THREE.Color(w.fog.color);
    this.scene.environment?.dispose(); this.scene.environment = this.pmrem.fromScene(w.env, 0.03).texture; this.scene.environmentIntensity = w.envPower;
    this.key.color.set(w.key.color); this.key.intensity = w.key.power; this.rim.color.set(w.rim.color); this.rim.intensity = w.rim.power; this.hemi.color.set(w.hemi.sky); this.hemi.groundColor.set(w.hemi.ground); this.hemi.intensity = w.hemi.power;
    CHAR_LIGHT.fill.value.set(w.key.color).lerp(new THREE.Color('#fff'), 0.45).multiplyScalar(0.56); CHAR_LIGHT.rim.value.set(w.rim.color).multiplyScalar(1.5); this.fx.setRain(w.rain); this.fx.moteColor = w.motes; this.applyGrade(); progress(0.45); await wait();
    if (Physics.ready()) { this.phys = new Physics(g.stage.length, w.back); this.scene.add(this.phys.group); for (const j of w.junk) this.phys.add(junkMesh(j.kind), j.x, j.y, j.z, { ry: j.r }); for (let i = 0; i < 60; i++) this.phys.step(1 / 60); }
    mark('phys'); const kinds = ['hero', ...new Set(g.stage.waves.flatMap((q) => q.spawns.map((s) => s.k)))];
    for (const [i, k] of kinds.entries()) { buildKit(k, LOOKS[k], this.kitQ); progress(0.5 + (0.4 * (i + 1)) / kinds.length); await wait(); }
    mark('kits'); this.cx = g.cam; this.introT = 0; this.sync(g, 0, false);
    // předem přeložit shadery všech druhů látek
    const warm = kinds.slice(1).map((k) => { const b = makeBody(buildKit(k, LOOKS[k], this.kitQ)); b.root.position.set(g.cam, 0, 0); this.scene.add(b.root); return b; });
    this.place(g, 0); try { await this.r.compileAsync(this.scene, this.cam); } catch { /* starší prohlížeč: přeloží se za běhu */ }
    mark('compile'); this.frame(g, 0); mark('frame'); warm.forEach((b) => { this.scene.remove(b.root); b.dispose(); }); progress(1); await wait();
  }
  clear() {
    for (const [id] of this.views) this.dropView(id);
    for (const m of [this.propViews, this.picks, this.shots]) { m.forEach((o) => this.scene.remove(o)); m.clear(); }
    if (this.world) { this.scene.remove(this.world.group, this.world.floor); this.world.dispose(); this.world = null; }
    this.puddles?.dispose(); this.puddles = null;
    for (const t of this.things.values()) t.o.removeFromParent(); this.things.clear();
    if (this.phys) { this.scene.remove(this.phys.group); this.phys.dispose(); this.phys = null; }
    this.fx.ps = []; for (const d of this.fx.decals) this.fx.group.remove(d.m); this.fx.decals = [];
  }
  private floorShader(m: THREE.MeshStandardMaterial) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.floorU);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 mR; varying vec4 vR; varying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz; vR=mR*vec4(vW,1.);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D tR,tP; uniform float wet,rk,time,rain,lim; uniform vec4 mP,rip[14]; uniform vec2 px; uniform vec3 skyC; varying vec4 vR; varying vec3 vW; float pud,shore; vec2 wav;
        float hh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }
        vec2 drops(vec2 p){ vec2 o=vec2(0.); for(int k=0;k<2;k++){ vec2 q=p*(2.3+float(k)*1.7)+float(k)*7.3, i=floor(q), f=fract(q)-.5; float h=hh(i), t=fract(time*1.3+h*7.); vec2 c=(vec2(hh(i+3.1),hh(i+5.7))-.5)*.5; float d=length(f-c), w=sin((d-t*.5)*42.)*smoothstep(.12,.0,abs(d-t*.5))*(1.-t); o+=normalize(f-c+1e-4)*w; } return o; }
        vec2 rings(vec2 p){ vec2 o=vec2(0.); for(int i=0;i<14;i++){ float t=time-rip[i].z; if(t<0.||t>1.5) continue; vec2 d=p-rip[i].xy; float l=length(d), r=t*.95; if(l>r+.2) continue; o+=d/(l+1e-3)*sin((l-r)*46.)*exp(-pow((l-r)/.13,2.))*rip[i].w*exp(-t*2.4)*smoothstep(0.,.06,t); } return o; }
        vec2 breeze(vec2 p){ float a=vn(p*3.1+time*.35), b=vn(p*3.1+vec2(.12,0.)+time*.35), c=vn(p*3.1+vec2(0.,.12)+time*.35); return vec2(a-b,a-c); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
        { float n=texture2D(tP,(vW.xz-mP.xy)*mP.zw).r+(vn(vW.xz*14.)-.5)*.012, on=step(.01,wet); pud=smoothstep(lim,lim+.028,n)*on; float deep=smoothstep(lim,lim+.17,n)*on, damp=smoothstep(lim-.2,lim+.005,n)*wet; shore=damp*(1.-pud);
          float lum=dot(diffuseColor.rgb,vec3(.33)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*diffuseColor.rgb/max(lum,.02),damp*.25); // mokrý povrch je tmavší a sytější
          diffuseColor.rgb*=mix(1.,.62,damp)*mix(1.,.72,deep); diffuseColor.rgb*=.86+.28*vn(vW.xz*.35);
          wav=(rain>.5?drops(vW.xz)*.5:vec2(0.))+rings(vW.xz)+breeze(vW.xz)*.1; }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor*(1.-shore*.42),.04,pud);')
        .replace('#include <normal_fragment_maps>', `vec3 flatN=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(normal,flatN,max(min(1.,pud*2.)*.985,shore*.35))+(viewMatrix*vec4(wav.x,0.,wav.y,0.)).xyz*(.07+.2*pud)*step(.02,pud+rain*.4));`)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nif(rk>.5) reflectedLight.indirectSpecular*=1.-max(pud*.96,shore*.4);')
        .replace('#include <opaque_fragment>', `outgoingLight=min(outgoingLight,vec3(1.3)); if(rk>.5){
          vec2 base=vR.xy/vR.w, off=(normal.xy-flatN.xy); vec3 V=normalize(vViewPosition); float fr=.035+.965*pow(1.-saturate(dot(V,flatN)),4.);
          if(pud>.01){ // hladina: ostrý obraz, zvlněný jen vodou, s jemným svislým protažením
            vec2 u=base+wav*pud*vec2(.012,.02); float e=(1.-pud)*3.; vec3 rc=texture2D(tR,u,e).rgb*.46+texture2D(tR,u+vec2(0.,px.y*1.5),e).rgb*.2+texture2D(tR,u-vec2(0.,px.y*1.5),e).rgb*.2+texture2D(tR,u+vec2(0.,px.y*5.),e+1.).rgb*.14;
            outgoingLight=mix(outgoingLight,outgoingLight*(1.-fr),pud)+min(rc,vec3(3.))*pud*clamp(.2+fr*1.7,0.,1.); outgoingLight+=pud*fr*skyC; }
          float sh=shore*(1.-pud); if(sh>.01){ // mokrá dlažba: rozmazané šmouhy světel
            vec3 rc=vec3(0.); for(int k=0;k<5;k++){ float o=float(k); rc+=texture2D(tR,base+off*vec2(.05,.1)+vec2((hh(vW.xz*90.+o)-.5)*.004,(o-1.)*.013),3.+o*.35).rgb*.2; }
            outgoingLight+=min(rc,vec3(1.6))*sh*(.1+fr*.85)*mix(vec3(1.),diffuseColor.rgb*4.,.45); } }
          #include <opaque_fragment>`);
    };
  }

  // ── postavy ──
  private view(f: Fighter): View {
    let v = this.views.get(f.id);
    if (v) return v;
    const body = makeBody(buildKit(f.kind, LOOKS[f.kind], this.kitQ)), an = new Animator(body, f.kind), trail = new Trail();
    const blob = Array.from({ length: 3 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.blobM); m.renderOrder = 2; this.scene.add(m); return m; });
    v = { body, an, trail, weapon: null, scooter: null, blob, warn: 0, red: false, seen: false, limb: new THREE.Vector3() };
    if (this.world?.rain) body.wet.value = 0.75; else body.wet.value = 0.1;
    an.onStep = (x, z, run) => { this.splash(x, z, run ? 0.75 : 0.32); if (Math.abs(x - this.cx) < 8) { if (run) this.fx.dust(x, z, 2, 0.5, '#b9b2a8', 0.12); if (f.hero) this.onStep?.(x, run); } };
    this.scene.add(body.root, trail.mesh); this.views.set(f.id, v);
    return v;
  }
  private dropView(id: number) { const v = this.views.get(id); if (!v) return; if (v.an.rag) Ragdoll.all.delete(v.an.rag); this.scene.remove(v.body.root, v.trail.mesh, ...v.blob); if (v.scooter) this.scene.remove(v.scooter.obj); v.body.dispose(); this.views.delete(id); }
  /** Pohled na nejbližšího soupeře a místo, kam má dosednout právě letící rána. */
  private aimAt(f: Fighter, v: View, g: Game) {
    let best: Fighter | null = null, bd = 9;
    for (const e of g.fighters) { if (e.hero === f.hero || e.hp <= 0 || e.state === 'dead' || e.gone) continue; const d = Math.hypot(e.x - f.x, e.z - f.z) + (Math.abs(Math.atan2(Math.sin(Math.atan2(e.x - f.x, e.z - f.z) - f.yaw), Math.cos(Math.atan2(e.x - f.x, e.z - f.z) - f.yaw))) > 1.4 ? 2.5 : 0); if (d < bd) { bd = d; best = e; } }
    const o = best && this.views.get(best.id), an = v.an; an.aim = null;
    if (!best || !o) { an.look = null; return; }
    an.look = (an.look ?? new THREE.Vector3()).setFromMatrixPosition(o.body.bones[B.head].matrixWorld);
    if (f.state !== 'attack' || !f.move || f.move === 'fury') return;
    const mv = MOVES[f.move] as Move; if (mv.limb === 'weapon' || mv.limb === 'body') return;
    const h = mv.hits[Math.min(f.hitIdx, mv.hits.length - 1)] ?? mv.hits[0], w = clamp((f.t - h[0] + 5) / 4, 0, 1) * clamp((h[1] + 6 - f.t) / 5, 0, 1);
    if (w <= 0 || bd > mv.reach * 1.25 + 0.15) return;
    const at = mv.at === 'head' ? B.head : mv.at === 'body' ? B.spine : B.shinL, p = (this.aimP ??= new THREE.Vector3()).setFromMatrixPosition(o.body.bones[at].matrixWorld);
    if (mv.at === 'head') p.y += 0.075 * o.body.scale; const dx = f.x - p.x, dz = f.z - p.z, d = Math.hypot(dx, dz) || 1, off = (mv.at === 'head' ? 0.1 : mv.at === 'body' ? 0.15 : 0.08) * o.body.scale + (mv.limb.startsWith('foot') ? 0.1 : 0.09);
    p.x += (dx / d) * off; p.z += (dz / d) * off; an.aim = { limb: mv.limb, p: p.clone(), w: w * 0.92 };
  }
  private aimP: THREE.Vector3 | null = null;
  private drawFighter(f: Fighter, dt: number, g: Game) {
    const v = this.view(f); v.seen = true;
    if (f.weapon !== (v.weapon?.kind ?? null)) {
      if (v.weapon) v.weapon.obj.removeFromParent();
      v.weapon = null;
      if (f.weapon) { const w = weaponMesh(f.weapon); w.obj.position.set(-0.045, -0.042, 0); v.body.bones[B.handR].add(w.obj); v.weapon = { kind: f.weapon, ...w }; }
    }
    const ride = f.state === 'ride';
    if (ride && !v.scooter) { v.scooter = scooterMesh(); this.scene.add(v.scooter.obj); }
    if (!ride && v.scooter) { this.scene.remove(v.scooter.obj); v.scooter = null; }
    if (v.scooter) { const o = v.scooter.obj; o.position.set(f.x, Math.abs(Math.sin(this.time * 31)) * 0.008, f.z); o.rotation.set(Math.sin(this.time * 21) * 0.008, f.yaw, 0); v.scooter.wheels.forEach((w) => { w.rotation.x += (Math.abs(f.vx) * dt) / 0.25; }); if (Math.random() < dt * 40) this.fx.dust(f.x - Math.sign(f.vx) * 0.8, f.z, 1, 0.3, '#9a9aa2', 0.16, 0.25); }
    this.aimAt(f, v, g);
    v.an.update(f, dt);
    const U = v.body.U; U.uHurt.value += (clamp(1 - f.hp / f.maxHp, 0, 1) - U.uHurt.value) * Math.min(1, dt * 4);
    U.uDirt.value = f.state === 'down' ? Math.min(0.7, U.uDirt.value + dt * 0.4) : Math.max(f.hero ? 0 : 0.12, U.uDirt.value - dt * 0.012);
    const flash = f.flash / 7; v.body.flash.value += (flash - v.body.flash.value) * 0.5;
    v.body.fade.value = f.state === 'dead' && !f.hero ? clamp((f.t - 120) / 80, 0, 1) : 0;
    // stopa za úderem
    const mv = f.state === 'attack' && f.move ? (MOVES[f.move] as Move) : null; let on = false;
    if (mv) {
      const bone = { handL: B.handL, handR: B.handR, footL: B.footL, footR: B.footR, weapon: B.handR, body: B.chest }[mv.limb], bo = v.body.bones[bone];
      if (mv.limb === 'weapon' && v.weapon) { v.weapon.obj.localToWorld(v1.set(0, 0, 0.15)); v.weapon.obj.localToWorld(v2.set(0, 0, v.weapon.tip)); v3.copy(v2); } else {
        bo.getWorldPosition(v3); v2.copy(v3).sub(v.limb); const w = mv.limb.startsWith('foot') ? 0.1 : 0.07; v1.set(-v2.y, v2.x, v2.z * 0.2); if (v1.lengthSq() < 1e-6) v1.set(0, 1, 0); v1.normalize().multiplyScalar(w); v2.copy(v3).add(v1); v1.negate().add(v3);
      }
      on = mv.hits.some(([a, b]) => f.t >= a - 5 && f.t <= b + 2) && mv.limb !== 'body';
      v.limb.copy(v3);
    } else v.body.bones[B.handR].getWorldPosition(v.limb);
    v.trail.update(on && dt > 0, v1, v2, f.hero ? (f.move === 'fury' ? '#ff9a3a' : '#ffd9a0') : mv?.unblock ? '#ff4030' : '#b8ccff', f.hero ? 1.5 : 1, dt);
    // varovný záblesk u nebezpečných úderů
    if (v.warn > 0) { v.warn -= dt; if (v.weapon) v.weapon.obj.localToWorld(v1.set(0, 0, v.weapon.tip * 0.8)); else v.body.bones[B.handR].getWorldPosition(v1); const k = clamp(v.warn / 0.5, 0, 1); this.fx.add({ x: v1.x, y: v1.y, z: v1.z + 0.1, life: 0.04, s0: 0.25 + Math.sin((1 - k) * Math.PI) * 0.75, s1: 0.4, shape: 2, vx: this.time * 3 }, v.red ? '#ff2a18' : '#ffe08a', 2.2); }
    // kontaktní stíny
    [B.footL, B.footR, B.hips].forEach((b, i) => { const m = v.blob[i]; v.body.bones[b].getWorldPosition(v1); const y = Math.max(0, v1.y - (i === 2 ? 0.1 : 0.08)), k = i === 2 ? (f.y > 0.02 ? clamp(0.86 - f.y * 0.24, 0.5, 0.86) : clamp(1.15 - y * 0.8, 0.25, 1)) : clamp(1 - y * 2.6, 0, 1); m.position.set(v1.x + (i < 2 ? Math.sin(f.yaw) * 0.05 : 0), 0.008 + i * 0.001, v1.z + 0.02); m.scale.set((i === 2 ? 1.25 : 0.42) * k + 0.001, 1, (i === 2 ? 0.7 : 0.3) * k + 0.001); m.visible = k > 0.03 && v.body.fade.value < 0.5; });
    if (f.hero) { // kroužek pod skákajícím: kam dopadne a jak je vysoko
      const m = this.landing; if (!m.parent) this.scene.add(m); const on = (f.state === 'air' || (f.state === 'attack' && f.y > 0.02)) ? clamp(f.y * 4, 0, 1) : 0;
      this.ringM.opacity += (on * 0.3 - this.ringM.opacity) * Math.min(1, dt * 22); m.visible = this.ringM.opacity > 0.01; m.position.set(f.x, 0.02, f.z); m.scale.setScalar(0.24 + f.y * 0.26);
    }
    void g;
  }

  // ── události z pravidel hry ──
  event(e: Ev, g: Game) {
    this.world?.cue?.(e.n); const fx = this.fx, z = e.z + 0.18;
    const near = Math.abs(e.x - this.cx) < 9;
    switch (e.n) {
      case 'hit': case 'heavy': case 'clang': {
        const v = this.views.get(e.id); let y = e.y; if (v) { v.body.bones[e.y > 1.4 ? B.head : B.chest].getWorldPosition(v1); y = v1.y + (e.y > 1.4 ? 0.1 : 0); }
        fx.hit(e.x - e.dx * 0.22, y, z, e.dx, e.dz, e.p, e.n === 'clang'); this.shake = Math.max(this.shake, 0.1 + e.p * (e.n === 'heavy' ? 0.42 : 0.2)); if (e.p > 0.6) { this.punch = Math.max(this.punch, e.p * 0.0045); this.zoom = Math.max(this.zoom, e.p * 0.5); } break;
      }
      case 'guard': fx.sparks(e.x - e.dx * 0.35, e.y, z, -e.dx, -e.dz, 9, '#9ad0ff', 4); fx.add({ x: e.x - e.dx * 0.35, y: e.y, z, life: 0.16, s0: 0.3, s1: 0.9, shape: 1 }, '#8ac4ff', 1.6); this.shake = Math.max(this.shake, 0.12); break;
      case 'parry': fx.sparks(e.x + e.dx * 0.4, e.y, z, e.dx, e.dz, 34, '#8ad8ff', 9); for (const s of [1.6, 2.8]) fx.add({ x: e.x + e.dx * 0.4, y: e.y, z, life: 0.34, s0: 0.2, s1: s, shape: 1 }, '#a8e4ff', 2.6); fx.add({ x: e.x + e.dx * 0.4, y: e.y, z, life: 0.22, s0: 1.6, s1: 2.4, shape: 2 }, '#d8f4ff', 3); this.shake = 0.4; this.zoom = 1; this.punch = 0.005; break;
      case 'guardbreak': fx.sparks(e.x, e.y, z, e.dx, e.dz, 26, '#ffd060', 7); this.shake = 0.5; break;
      case 'perfect': for (let i = 0; i < 3; i++) fx.add({ x: e.x, y: 1, z, life: 0.5, s0: 0.4 + i * 0.3, s1: 2.2 + i * 0.8, shape: 1, a: 0.5 }, '#b8f0ff', 1.2); this.zoom = 0.8; break;
      case 'dodge': fx.dust(e.x, e.z, 6, 1.4); break;
      case 'thud': for (let i = 0; i < 5; i++) this.splash(e.x + (Math.random() - 0.5) * 1.1, e.z + (Math.random() - 0.5) * 0.5, 0.6 + e.p * 0.4); fx.dust(e.x, e.z, Math.round(6 + e.p * 9), 1.2 + e.p * 1.5, this.world?.rain ? '#a9bcc2' : '#b9b2a8', 0.26); this.shake = Math.max(this.shake, e.p * 0.3); this.phys?.blast(e.x, 0, e.z, 1.1, e.p * 1.1); break;
      case 'wall': this.shake = 0.3; break;
      case 'land': this.splash(e.x, e.z, 0.9); fx.dust(e.x, e.z, 4, 0.9, '#b9b2a8', 0.16); break;
      case 'shock': fx.cracks(e.x, e.z, 2.7); fx.ring(e.x, e.z, 2.6, '#ff8a4a'); fx.dust(e.x, e.z, 26, 3.8, '#a89c8c', 0.4); fx.sparks(e.x, 0.1, e.z, 0, 0, 24, '#ffb060', 6); for (let i = 0; i < 14; i++) fx.add({ x: e.x, y: 0.1, z: e.z, vx: (Math.random() - 0.5) * 6, vy: 2 + Math.random() * 4, vz: (Math.random() - 0.5) * 4, life: 0.9, s0: 0.05, s1: 0.04, grav: 13, add: 0, a: 1, floor: true, shape: 3 }, '#5a5450', 0.6); this.shake = 0.95; this.punch = 0.007; this.phys?.blast(e.x, 0, e.z, 3.2, 4.2); break;
      case 'fury': fx.ring(e.x, e.z, 2.6, '#ffa040'); fx.add({ x: e.x, y: 1.1, z, life: 0.35, s0: 3, s1: 0.6 }, '#ff9a3a', 1.4); this.zoom = 1; this.shake = 0.35; this.phys?.blast(e.x, 0.3, e.z, 2.6, 3); break;
      case 'roar': for (let i = 0; i < 3; i++) fx.add({ x: e.x, y: e.y, z, life: 0.5 + i * 0.14, s0: 0.3, s1: 3 + i * 1.4, shape: 1, a: 0.55 }, '#ff7a4a', 1.4); fx.dust(e.x, e.z, 16, 3); this.shake = 0.8; this.phys?.blast(e.x, 0.3, e.z, 3.4, 3.2); break;
      case 'warn': case 'warnRed': { const v = this.views.get(e.id); if (v) { v.warn = 0.5; v.red = e.n === 'warnRed'; } break; }
      case 'break': {
        const kind = (['crate', 'barrel', 'bin', 'chair', 'box', 'pot', 'bottle'] as const)[Math.round(e.p) - 1] ?? 'crate'; if (!near) break;
        if (this.phys) for (const d of fragments(kind)) this.phys.add(d, e.x + (Math.random() - 0.5) * 0.4, d.y, e.z + (Math.random() - 0.5) * 0.4, { v: [e.dx * (1.5 + Math.random() * 4) + (Math.random() - 0.5) * 2.6, 1.2 + Math.random() * 3.4, e.dz * 2 + (Math.random() - 0.5) * 2.6], spin: 18, life: 7 + Math.random() * 5, ry: Math.random() * 6 });
        fx.dust(e.x, e.z, 14, 2, kind === 'crate' || kind === 'box' ? '#c9a878' : '#b9b2a8', 0.32, 0.35); if (kind !== 'box' && kind !== 'pot') fx.sparks(e.x, 0.45, z, e.dx, e.dz, kind === 'crate' ? 8 : 20, kind === 'crate' ? '#ffcf90' : '#ffb040', 6); this.shake = Math.max(this.shake, 0.35); break;
      }
      case 'lift': fx.dust(e.x, e.z, 3 * e.p, 0.5, '#b9b2a8', 0.14); break;
      case 'wood': fx.dust(e.x, e.z, 4, 0.8, '#c9a878', 0.25, 0.4); fx.sparks(e.x, 0.5, z, e.dx, e.dz, 5, '#ffcf90', 4); this.shake = Math.max(this.shake, 0.12); break;
      case 'metal': fx.sparks(e.x, 0.5, z, e.dx, e.dz, 10, '#ffc050', 5); this.shake = Math.max(this.shake, 0.12); break;
      case 'crash': if (this.phys) { const s = scooterMesh(), w = g.wrecks[g.wrecks.length - 1]; const o = new THREE.Group(); s.obj.position.y = -0.55; o.add(s.obj); this.phys.add({ obj: o, shape: ['box', 0.22, 0.5, 0.75], mass: 40, y: 0 }, e.x, 0.6, e.z, { v: [(w?.vx ?? 0) * 0.85, 2.2, (Math.random() - 0.5) * 2], spin: 7, life: 14, ry: (w?.vx ?? 1) > 0 ? Math.PI / 2 : -Math.PI / 2 }); } fx.sparks(e.x, 0.4, z, 0, 0, 40, '#ffb040', 8); fx.dust(e.x, e.z, 14, 2.4); this.shake = 0.7; break;
      case 'pickup': for (let i = 0; i < 14; i++) fx.add({ x: e.x + (Math.random() - 0.5) * 0.5, y: 0.2, z, vy: 1 + Math.random() * 2.4, life: 0.7, s0: 0.045, s1: 0.01 }, e.p === 1 ? '#7dff8a' : '#ffd860', 2.2); fx.add({ x: e.x, y: 0.7, z, life: 0.3, s0: 0.3, s1: 1.3, shape: 1 }, e.p === 1 ? '#7dff8a' : '#ffd860', 1.4); break;
      case 'respawn': for (const s of [2, 3.4]) fx.ring(e.x, e.z, s, '#7ac8ff'); fx.add({ x: e.x, y: 1, z, life: 0.5, s0: 3.2, s1: 0.5 }, '#7ac8ff', 1.2); break;
      case 'bossko': this.shake = 1; this.zoom = 1.6; this.punch = 0.012; break;
      case 'boss': this.focus = 1.5; this.focusX = e.x; break;
      default: break;
    }
  }

  // ── věci z ulice: tentýž model leží na zemi, je v ruce i letí ──
  things = new Map<number, { o: THREE.Group; body: ReturnType<Physics['add']> | null; from: THREE.Vector3 | null; k: number }>();
  mark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softDot(), color: '#ffd27a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  private thing(id: number, kind: Thing) {
    let t = this.things.get(id);
    if (!t) { t = { o: thingMesh(kind, id), body: null, from: null, k: 0 }; const old = this.propViews.get(id); if (old) { t.o.position.copy(old.position); t.o.position.y += THINGS[kind].h; } this.scene.add(t.o); this.things.set(id, t); }
    return t;
  }
  private syncThings(g: Game, dt: number, alpha: number) {
    const used = new Set<number>(), P = this.phys, h = g.hero, hv = this.views.get(h.id);
    for (const q of g.loose) {
      used.add(q.id); const t = this.thing(q.id, q.kind);
      if (P && !t.body) { // od téhle chvíle s věcí hýbe fyzika
        const d = junkMesh(q.kind); d.obj = t.o; const seen = t.k > 0;
        t.body = P.add(d, q.x, q.y, q.z, { v: [q.vx, q.vy, q.vz], ry: q.r, spin: q.vx ? 5 : 0 }); if (seen) t.body.setRotation(t.o.quaternion, true); this.scene.remove(t.o); P.group.add(t.o); t.k = 1;
      } else if (P && t.body) { if (!P.has(t.body)) { q.y = -9; continue; } const p = t.body.translation(); q.x = p.x; q.y = p.y; q.z = p.z; } else t.o.position.set(q.x, THINGS[q.kind].h, q.z);
    }
    if (g.loose.some((q) => q.y < -5)) g.loose = g.loose.filter((q) => q.y >= -5);
    const free = (t: { o: THREE.Group; body: ReturnType<Physics['add']> | null }) => { if (t.body) { P?.drop(t.body); t.body = null; this.scene.add(t.o); } };
    if (h.carry && hv) {
      const c = h.carry, d = THINGS[c.kind], t = this.thing(c.id, c.kind), b = hv.body.bones; used.add(c.id); free(t);
      if (h.state === 'pickup' && !t.from) t.from = t.o.position.clone();
      b[B.handL].getWorldPosition(v1); b[B.handR].getWorldPosition(v2); v3.copy(v1).add(v2).multiplyScalar(0.5);
      // naklání se s rukama: osa věci míří od ramen k dlaním
      b[B.armL].getWorldPosition(v1); b[B.armR].getWorldPosition(v2); v1.add(v2).multiplyScalar(0.5); v1.subVectors(v3, v1);
      const yaw = hv.body.root.rotation.y, fw = v1.x * Math.sin(yaw) + v1.z * Math.cos(yaw), tilt = d.over ? clamp(Math.atan2(fw, v1.y), -1, 2.2) : clamp(Math.atan2(fw, v1.y) - 2.25, -2.2, 0.4);
      const up = d.over ? d.h * (c.kind === 'tyre' ? 1 : 0.92) : 0, ahead = d.over ? 0 : 0.04;
      const low = h.state === 'put' ? clamp(h.t / 12, 0, 1) ** 1.5 : 0, lean = tilt * (1 - low); // při odkládání se narovná a dosedne na zem
      v2.set(0, up, ahead).applyAxisAngle(X, lean).applyAxisAngle(Y, yaw).add(v3); q0.setFromEuler(e0.set(lean, yaw, 0, 'YXZ'));
      if (low) v2.lerp(v1.set(h.x + Math.sin(yaw) * 0.52, d.h + 0.03, h.z + Math.cos(yaw) * 0.52), low);
      const k = t.from ? clamp((h.t / Math.max(1, h.dur) - 0.3) / 0.25, 0, 1) : 1;
      if (h.state === 'pickup' && t.from && k < 1) { t.o.position.lerpVectors(t.from, v2, k * k); t.o.quaternion.slerp(q0, k * 0.5); } else { t.from = null; t.o.position.copy(v2); t.o.quaternion.copy(q0); }
      t.k = 1;
    }
    for (const m of g.missiles) {
      const s = this.lerp(m, alpha), t = this.thing(m.id, m.kind); used.add(m.id); free(t); t.from = null;
      const yaw = Math.atan2(m.vx, m.vz), first = t.k < 2; t.k = 2;
      if (first && m.harm) { t.o.userData.yaw = yaw; }
      t.o.position.lerp(v1.set(s.x, s.y, s.z), first ? 0.5 : 1);
      if ((m.kind === 'barrel' || m.kind === 'bin') && m.harm) { q0.setFromEuler(e0.set(Math.PI / 2, 0, -m.t * 0.16 * Math.sign(m.vx || 1), 'ZXY')); t.o.quaternion.slerp(q0, Math.min(1, m.t * 0.1)); } else if (dt > 0 && m.harm) t.o.quaternion.premultiply(q0.setFromAxisAngle(v2.set(Math.cos(t.o.userData.yaw ?? yaw), 0, -Math.sin(t.o.userData.yaw ?? yaw)), dt * (THINGS[m.kind].heavy ? 6 : 13)));
    }
    for (const [id, t] of this.things) if (!used.has(id)) { free(t); this.scene.remove(t.o); this.things.delete(id); }
    // světlo pod věcí, na kterou hráč dosáhne
    const n = g.near ? g.loose.find((q) => q.id === g.near) ?? g.props.find((q) => q.id === g.near) ?? g.pickups.find((q) => q.id === g.near) : null, mm = this.mark.material as THREE.MeshBasicMaterial;
    if (n) { this.mark.position.set(n.x, 0.02, n.z + 0.03); this.mark.scale.setScalar(1.25); }
    mm.opacity += ((n ? 0.5 + Math.sin(this.time * 6) * 0.14 : 0) - mm.opacity) * Math.min(1, dt * 12); this.mark.visible = mm.opacity > 0.01;
    if (!this.mark.parent) this.scene.add(this.mark);
    // kam poletí věc v ruce
    const a = g.aim, am = this.aimM, o = this.aimO; if (!o.parent) this.scene.add(o);
    if (a) { const e = a.id ? g.fighters.find((q) => q.id === a.id) : null, p = e ? this.lerp(e, alpha) : a; v1.set(p.x, 0.022, p.z); if (am.opacity < 0.02) o.position.copy(v1); else o.position.lerp(v1, Math.min(1, dt * 18)); const s = (a.id ? 0.42 : 0.3) + Math.sin(this.time * 7) * 0.02; o.scale.set(s, 1, s * 0.9); }
    am.opacity += ((a ? 0.55 : 0) - am.opacity) * Math.min(1, dt * 14); o.visible = am.opacity > 0.01;
  }
  prev = new Map<number, { x: number; y: number; z: number; yaw: number; state: string; move: string | null; roll: number; t: number }>();
  /** Zapamatuje polohy před krokem simulace; kreslí se plynule mezi kroky. */
  snap(g: Game) {
    this.prev.clear();
    for (const f of g.fighters) this.prev.set(f.id, { x: f.x, y: f.y, z: f.z, yaw: f.yaw, state: f.state, move: f.move, roll: 0, t: f.t });
    for (const p of g.props) this.prev.set(p.id, { x: p.x, y: p.y, z: p.z, yaw: 0, state: '', move: null, roll: p.roll, t: 0 });
    for (const p of [...g.pickups, ...g.shots, ...g.missiles]) this.prev.set(p.id, { x: p.x, y: p.y, z: p.z, yaw: 0, state: '', move: null, roll: 0, t: p.t });
  }
  private lerp<T extends { id: number; x: number; y: number; z: number }>(q: T, a: number): T {
    const p = this.prev.get(q.id);
    if (!p || a >= 1 || Math.abs(p.x - q.x) > 1) return q;
    const o = { ...q, x: p.x + (q.x - p.x) * a, y: p.y + (q.y - p.y) * a, z: p.z + (q.z - p.z) * a } as T & { yaw?: number; t?: number; roll?: number; state?: string; move?: string | null };
    if (o.yaw !== undefined) { let d = o.yaw - p.yaw; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; o.yaw = p.yaw + d * a; if (o.state === p.state && o.move === p.move && o.t! > p.t) o.t = p.t + (o.t! - p.t) * a; }
    if (o.roll !== undefined) o.roll = p.roll + (o.roll - p.roll) * a;
    return o;
  }
  /** Přenese stav hry do scény. dt už zahrnuje zpomalení i zastavení obrazu. */
  sync(g: Game, dt: number, live = true, alpha = 1) {
    this.time += dt;
    for (const v of this.views.values()) v.seen = false;
    Ragdoll.obstacles = g.props.filter((p) => !p.broken).map((p) => ({ x: p.x, z: p.z, r: p.kind === 'crate' ? 0.31 : 0.27, h: p.kind === 'crate' ? 0.6 : 0.8 }));
    Ragdoll.walkers = g.fighters.filter((f) => !f.gone && f.y < 0.3 && !['fly', 'down', 'dead', 'getup', 'ride'].includes(f.state)).map((f) => ({ x: f.x, z: f.z, r: 0.13 * f.scale }));
    for (const f of g.fighters) this.drawFighter(this.lerp(f, alpha), dt, g);
    for (const [id, v] of this.views) if (!v.seen) this.dropView(id);
    this.syncThings(g, dt, alpha); this.syncProps(g, dt, alpha);
    if (this.phys && live && dt > 0) {
      const p: Pusher[] = [];
      for (const f of g.fighters) { const v = this.views.get(f.id); if (!v || v.body.fade.value > 0.3 || Math.abs(f.x - this.cx) > 9) continue; if (f.state === 'ride') { p.push({ x: f.x, y: 0.4, z: f.z, r: 0.42 }, { x: f.x + Math.sign(f.vx) * 0.5, y: 0.35, z: f.z, r: 0.35 }); continue; } for (const [b, r] of [[B.hips, 0.19], [B.chest, 0.2], [B.shinL, 0.09], [B.shinR, 0.09], [B.footL, 0.1], [B.footR, 0.1], [B.head, 0.12]] as const) { v.body.bones[b].getWorldPosition(v1); p.push({ x: v1.x, y: v1.y, z: v1.z, r }); } }
      this.phys.setPushers(p); this.phys.step(dt);
    }
    this.world?.update(this.time, dt, this.cx);
    this.floorU.time.value = this.time;
    this.fx.update(dt, this.cx, this.time);
  }
  private syncProps(g: Game, dt: number, alpha: number) {
    const sync = <T extends { id: number; x: number; y: number; z: number }>(list: T[], map: Map<number, THREE.Object3D>, mk: (t: T) => THREE.Object3D, up: (t: T, o: THREE.Object3D) => void, gone?: (id: number) => void) => {
      const ids = new Set(list.map((q) => q.id));
      for (const [id, o] of map) if (!ids.has(id)) { this.scene.remove(o); map.delete(id); gone?.(id); }
      for (const q of list) { let o = map.get(q.id); if (!o) { o = mk(q); this.scene.add(o); map.set(q.id, o); } up(this.lerp(q, alpha), o); }
    };
    sync<Prop>(g.props, this.propViews, (p) => { const o = new THREE.Group(), m = propMesh(p.kind); m.rotation.y = ((p.id * 37) % 10) * 0.06 - 0.3; if (p.lying) o.userData.tip = 1; o.add(m); return o; }, (p, o) => {
      const roll = p.kind !== 'crate' && (p.lying || (p.kind === 'barrel' && Math.hypot(p.vx, p.vz) > 0.4) || o.userData.tip); const s = (p.shake / 12) * 0.1 * Math.sin(p.shake * 1.7);
      if (roll) { o.userData.tip = Math.min(1, (o.userData.tip ?? 0) + dt * 7); const m = o.children[0], t = o.userData.tip as number; m.position.set(0, -0.4 * t, 0); m.rotation.set(0, 0, 0); o.rotation.set(0, 0, 0); o.position.set(p.x, 0.4 + (0.285 - 0.4) * t + (1 - t) * 0, p.z); o.rotation.order = 'ZXY'; o.rotation.x = (Math.PI / 2) * t; o.rotation.z = -p.roll * t; } else { o.position.set(p.x, p.y, p.z); o.rotation.set(p.hz * s, 0, -p.hx * s); }
      this.phys?.setProp(p.id, p.x, p.z);
    }, (id) => this.phys?.setProp(id, 0, 0, true));
    sync(g.pickups, this.picks, (p) => { const o = new THREE.Group(), m = pickupMesh(p.kind), gl = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softDot(), color: p.kind === 'food' ? '#3cff70' : p.kind === 'coin' ? '#ffc83c' : '#7ab8ff', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })); gl.position.y = 0.015; m.name = 'm'; m.scale.setScalar(1.25); o.add(m, gl); return o; }, (p, o) => { const m = o.getObjectByName('m')!; o.position.set(p.x, 0, p.z); m.position.y = p.y + (p.y <= 0 ? 0.07 + Math.sin(this.time * 3 + p.id) * 0.035 : 0); m.rotation.y = this.time * (p.kind === 'pipe' ? 0.5 : 1.3); });
    sync(g.shots, this.shots, () => { const o = new THREE.Group(), w = weaponMesh('cleaver'); w.obj.position.z = -0.2; o.add(w.obj); return o; }, (s, o) => { o.position.set(s.x, s.y, s.z); o.rotation.set(0, Math.atan2(s.vx, s.vz), 0); o.rotateX(s.t * 0.55); if (dt > 0) this.fx.add({ x: s.x, y: s.y, z: s.z, life: 0.2, s0: 0.22, s1: 0.05, a: 0.4 }, s.team ? '#ff6a4a' : '#8ad8ff', 1); });
  }

  /** Kamera: sleduje dění, při velkých ranách se přiblíží. */
  place(g: Game, dt: number) {
    const asp = this.w / this.h, hf = Math.tan((this.cam.fov * Math.PI) / 360);
    let sx = 0, sw = 0, lo = 1e9, hi = -1e9;
    for (const f of g.fighters) if (f.hp > 0 && Math.abs(f.x - g.cam) < HALF + 0.6) { const w = f.hero ? 2.2 : 1; sx += f.x * w; sw += w; lo = Math.min(lo, f.x); hi = Math.max(hi, f.x); }
    const mid = sw ? sx / sw : g.cam, spread = hi > lo ? hi - lo : 3;
    this.zoom = Math.max(0, this.zoom - dt * 2.4); this.punch *= Math.exp(-dt * 9); this.shake = Math.max(0, this.shake - dt * 2.1);
    if (this.focus > 0) this.focus -= dt;
    // užší záběr v klidu, širší v davu
    const halfW = clamp(3.6 + spread * 0.28, 4.3, HALF + 0.45) - Math.min(this.zoom, 1.4) * 0.55;
    const dist = Math.max(halfW / (hf * asp), 2.05 / hf);
    const room = Math.max(0, HALF + 0.45 - halfW) + (asp > 1 && document.body.classList.contains('touch') ? 2.4 : 1.1);
    const wantX = g.cam + clamp(mid - g.cam, -room, room) + (this.focus > 0 ? clamp(this.focusX - g.cam, -1.4, 1.4) * Math.min(1, this.focus) : 0);
    const k = dt ? 1 - Math.exp(-dt * 4.2) : 1;
    // pohled předvídá: k dohánění se přičte vyhlazená rychlost hrdiny, takže při běhu nezůstává pozadu
    const h = g.hero, go = ['idle', 'air', 'dodge'].includes(h.state) && !g.waveActive ? h.vx : 0; this.camV += (go - this.camV) * (1 - Math.exp(-dt * 6));
    this.cx += (wantX + (this.camV * 1.08) / 4.2 - this.cx) * k;
    let D = (this.cam.userData.d = dt ? (this.cam.userData.d ?? dist) + (dist - (this.cam.userData.d ?? dist)) * k : dist) as number;
    const t = this.time, s = this.shake ** 2 * 0.16;
    const nx = (Math.sin(t * 61) + Math.sin(t * 97 + 2)) * 0.5 * s, ny = (Math.sin(t * 73 + 1) + Math.sin(t * 113)) * 0.5 * s;
    const visH = D * hf * 2; let ty = clamp(visH * 0.31, 0.95, 1.9);
    // u vysokých staveb kamera odstoupí a zvedne pohled; na výšku držený displej je vidí i bez toho
    const up = (this.world?.rise?.(this.cx) ?? 0) * clamp((10 - visH) / 3, 0, 1); D *= 1 + 0.3 * up; ty += 0.9 * up;
    this.cam.aspect = asp; this.cam.position.set(this.cx + nx + Math.sin(t * 0.4) * 0.03, ty + D * 0.135 + ny + Math.sin(t * 0.55) * 0.02, D); this.cam.lookAt(this.cx + nx * 0.6, ty + ny * 0.6, 0); this.cam.rotateZ(nx * 0.05);
    this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    const w = this.world; if (!w) return;
    const c = this.cx; this.key.target.position.set(c, 0, 0); this.key.position.copy(w.key.dir).normalize().multiplyScalar(16).add(this.key.target.position); this.rim.target.position.set(c, 1, 0); this.rim.position.copy(w.rim.dir).normalize().multiplyScalar(12).add(this.rim.target.position);
    const L = [...w.lamps].sort((a, b) => Math.abs(a.x - c) - Math.abs(b.x - c));
    this.pool.forEach((p, i) => { const l = i < this.q.lamps ? L[i] : null; if (!l) { p.intensity = 0; return; } const near = clamp(1.4 - Math.abs(l.x - c) / 9, 0, 1); const fl = l.flick ? (Math.sin(t * 37 + l.x) * Math.sin(t * 13.3) > 0.62 ? 0.25 : 1) : 1; p.position.set(l.x, l.y, l.z); p.color.set(l.color); p.intensity = l.power * near * fl; p.distance = l.range; });
  }
  private reflect() {
    if (!this.refl || !this.world || this.world.wet < 0.05) return;
    const c = this.cam, m = this.reflCam; v1.setFromMatrixPosition(c.matrixWorld);
    v2.set(0, 0, -1).applyQuaternion(c.quaternion).add(v1); m.position.set(v1.x, -v1.y, v1.z); m.up.set(0, 1, 0).applyQuaternion(c.quaternion); m.up.y *= -1; m.lookAt(v2.x, -v2.y, v2.z); m.near = c.near; m.far = c.far; m.updateMatrixWorld(); m.projectionMatrix.copy(c.projectionMatrix);
    this.reflMat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    // šikmá ořezová rovina: v odrazu není nic z prostoru pod zemí
    const pl = P1.set(UP, -0.004).applyMatrix4(m.matrixWorldInverse), cp = V4.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = m.projectionMatrix.elements;
    Q4.x = (Math.sign(cp.x) + e[8]) / e[0]; Q4.y = (Math.sign(cp.y) + e[9]) / e[5]; Q4.z = -1; Q4.w = (1 + e[10]) / e[14]; cp.multiplyScalar(2 / cp.dot(Q4)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w;
    const fl = this.world.floor; fl.visible = false; const au = this.r.shadowMap.autoUpdate; this.r.shadowMap.autoUpdate = false; for (const v of this.views.values()) v.blob.forEach((b) => { b.visible = false; });
    this.r.setRenderTarget(this.refl); this.r.clear(); this.r.render(this.scene, m); this.r.setRenderTarget(null);
    fl.visible = true; this.r.shadowMap.autoUpdate = au; for (const v of this.views.values()) v.blob.forEach((b) => { b.visible = v.body.fade.value < 0.5; });
  }
  frame(g: Game, dt: number, o: { slow?: number; hurt?: number; bars?: number } = {}) {
    this.place(g, dt); this.r.info.reset(); this.reflect();
    const u = this.grade.uniforms; u.t.value = this.time % 10; u.ab.value = this.punch; u.slow.value = o.slow ?? 0; u.hurt.value = o.hurt ?? 0; u.bars.value = o.bars ?? 0;
    this.comp.render(dt);
  }
  /** Když snímky nestíhají, sníží kvalitu; vrací true při změně. */
  adapt(ms: number): boolean {
    if (ms > 250 || document.hidden) return false;
    this.avg += (ms - this.avg) * 0.04;
    if (this.avg > 24) this.slowFrames++; else this.slowFrames = Math.max(0, this.slowFrames - 2);
    if (this.auto && this.slowFrames > 110 && this.qi > 0) { this.setQuality(this.qi - 1); this.slowFrames = 0; this.avg = 16; return true; }
    return false;
  }
  project(x: number, y: number, z: number): { x: number; y: number } { v1.set(x, y, z).project(this.cam); return { x: (v1.x * 0.5 + 0.5) * this.w, y: (-v1.y * 0.5 + 0.5) * this.h }; }
}
const UP = new THREE.Vector3(0, 1, 0), P1 = new THREE.Plane(), V4 = new THREE.Vector4(), Q4 = new THREE.Vector4();
