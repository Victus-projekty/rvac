// Materiály postav: barvy, švy, záhyby a špína se počítají pro každý pixel z klidové polohy na těle.
import * as THREE from 'three';
import type { Fabric } from './looks.ts';

export type MatKind = Fabric | 'skin' | 'hair' | 'rubber';
export type Pat = 'bomber' | 'track' | 'biker' | 'hoodie' | 'coat' | 'tank' | 'vest' | 'apron' | 'under' | 'pants' | 'head' | 'hand' | 'arm' | 'shoe' | 'sole' | 'hat' | 'lock';
/** Přisvícení postav, aby vystoupily z pozadí (nastavuje renderer podle čtvrti). */
export const CHAR_LIGHT = { fill: { value: new THREE.Color(0.5, 0.5, 0.5) }, rim: { value: new THREE.Color(1, 1, 1) } };

/** Hodnoty společné celé postavě; mění je animace a hra. */
export interface BodyU {
  uFlash: { value: number }; uWet: { value: number }; uFade: { value: number };
  uBend: { value: THREE.Vector4 }; // ohnutí loktů a kolen (L, P, L, P)
  uWaist: { value: THREE.Vector2 }; // předklon a zkrut
  uHurt: { value: number }; uDirt: { value: number }; uSweat: { value: number };
  uJs: { value: THREE.Vector2 }; uJe: { value: THREE.Vector2 };
  uLag: { value: THREE.Vector3[] }; // opožděná látka: trup, ruce, nohy
}
/** Jak volně látka visí: [trup a rukávy, nohavice]; null = nehýbe se. */
export function clothOf(kind: MatKind, pat: Pat): [number, number] | null {
  if (pat === 'pants') return [0, kind === 'denim' ? 0.7 : 1];
  if (pat === 'arm' || !['bomber', 'track', 'biker', 'hoodie', 'coat', 'tank', 'vest', 'apron', 'under'].includes(pat)) return null;
  return [kind === 'leather' ? 0.45 : pat === 'under' || pat === 'tank' ? 0.6 : 1, 0];
}
export const bodyUniforms = (): BodyU => ({
  uFlash: { value: 0 }, uWet: { value: 0 }, uFade: { value: 0 }, uBend: { value: new THREE.Vector4(0.2, 0.2, 0.2, 0.2) }, uWaist: { value: new THREE.Vector2() },
  uHurt: { value: 0 }, uDirt: { value: 0 }, uSweat: { value: 0.2 }, uJs: { value: new THREE.Vector2() }, uJe: { value: new THREE.Vector2() }, uLag: { value: Array.from({ length: 5 }, () => new THREE.Vector3()) },
});
export interface Paint { a: string; b?: string; d?: string; e?: string; open?: [number, number]; tex?: THREE.Texture | null; k?: number }

const VERT_PARS = /* glsl */ `
#include <skinning_pars_vertex>
uniform vec4 uBend; uniform vec2 uJs, uJe;
vec4 dqR, dqD; float dqS; mat4 lbs;
vec4 m2q(mat3 m){
  float t=m[0][0]+m[1][1]+m[2][2]; vec4 q;
  if(t>0.){ float s=sqrt(t+1.)*2.; q=vec4((m[1][2]-m[2][1])/s,(m[2][0]-m[0][2])/s,(m[0][1]-m[1][0])/s,.25*s); }
  else if(m[0][0]>m[1][1]&&m[0][0]>m[2][2]){ float s=sqrt(1.+m[0][0]-m[1][1]-m[2][2])*2.; q=vec4(.25*s,(m[1][0]+m[0][1])/s,(m[2][0]+m[0][2])/s,(m[1][2]-m[2][1])/s); }
  else if(m[1][1]>m[2][2]){ float s=sqrt(1.+m[1][1]-m[0][0]-m[2][2])*2.; q=vec4((m[1][0]+m[0][1])/s,.25*s,(m[2][1]+m[1][2])/s,(m[2][0]-m[0][2])/s); }
  else { float s=sqrt(1.+m[2][2]-m[0][0]-m[1][1])*2.; q=vec4((m[2][0]+m[0][2])/s,(m[2][1]+m[1][2])/s,.25*s,(m[0][1]-m[1][0])/s); }
  return q; }
void dqAdd(mat4 m,float w,vec4 q0,vec4 q){ vec3 t=m[3].xyz/dqS; if(dot(q,q0)<0.) q=-q; dqR+=w*q; dqD+=w*.5*vec4(t*q.w+cross(t,q.xyz),-dot(t,q.xyz)); }
vec3 dqRot(vec3 v){ return v+2.*cross(dqR.xyz,cross(dqR.xyz,v)+dqR.w*v); }
vec3 dqPos(vec3 v){ return (dqRot(v)+2.*(dqR.w*dqD.xyz-dqD.w*dqR.xyz+cross(dqR.xyz,dqD.xyz)))*dqS; }
vec3 muscle(vec3 p, vec3 n){ // napnutý biceps, triceps a lýtko
  float sd=step(0.,p.x), be=mix(uBend.y,uBend.x,sd), bk=mix(uBend.w,uBend.z,sd);
  vec2 e=vec2(abs(p.x),p.y)-uJe; float t=dot(e,vec2(.72,-.694));
  float arm=smoothstep(uJs.x+.02,uJs.x+.06,abs(p.x))*step(1.,p.y+.0);
  float d=arm*exp(-pow((t+.135)/.062,2.))*be*(n.z>0.?.013*n.z:.004*-n.z);
  d+=arm*exp(-pow((t-.06)/.05,2.))*be*.004;
  float leg=step(p.y,.9)*step(.03,abs(p.x));
  d+=leg*exp(-pow((p.y-.7)/.12,2.))*bk*.006*max(n.z,0.)+leg*exp(-pow((p.y-.36)/.07,2.))*bk*.005*max(-n.z,0.);
  return p+n*d; }
`;
// Tíha látky: spodní strana rukávu a nohavice se prověsí, horní dosedne na tělo, při pohybu se všechno opozdí.
const DRAPE = /* glsl */ `
uniform vec3 uLag[5];
vec3 drape(vec3 p, vec3 wp, vec3 n){
  float ax=abs(p.x), sg=step(p.x,0.), t=dot(vec2(ax,p.y)-uJe,vec2(.72,-.694)); vec3 d=vec3(0.);
  if(CLOTH.x>0.&&p.y>.9){
    float arm=smoothstep(uJs.x+.02,uJs.x+.08,ax), sl=arm*smoothstep(-.25,-.12,t)*smoothstep(.225,.15,t), bd=(1.-arm)*smoothstep(1.36,1.1,p.y)*smoothstep(.93,.99,p.y);
    vec3 L=sg>.5?uLag[2]:uLag[1]; float w=length(L);
    d+=sl*(vec3(0.,-.019*max(-n.y,0.),0.)-n*.004*max(n.y,0.)+L*.75+n*sin(t*46.+w*160.)*w*.13);
    vec3 T=uLag[0]; float q=length(T); d+=bd*(T*.6+vec3(0.,-.008*max(-n.y,0.),0.)+n*(max(dot(T,n),0.)*.15+sin(p.y*34.+atan(p.x,p.z)*3.+q*130.)*q*.12)); d*=CLOTH.x; }
  if(CLOTH.y>0.&&p.y<.86){
    float lg=smoothstep(.86,.62,p.y)*(.45+.55*smoothstep(.55,.25,p.y))*smoothstep(.09,.15,p.y); vec3 L=sg>.5?uLag[4]:uLag[3]; float w=length(L);
    d+=CLOTH.y*lg*(vec3(0.,-.02*max(-n.y,0.),0.)-n*.003*max(n.y,0.)+L*.7+n*(max(dot(L,n),0.)*.3+sin(p.y*40.+w*150.)*w*.13)); }
  wp+=d; wp.y=max(wp.y,min(.012,wp.y-d.y)); return wp; }
`;
const VERT_BASE = /* glsl */ `
#ifdef USE_SKINNING
{ mat4 a=getBoneMatrix(skinIndex.x), b=getBoneMatrix(skinIndex.y), c=getBoneMatrix(skinIndex.z), d=getBoneMatrix(skinIndex.w);
  dqS=length(a[0].xyz); float i=1./dqS; dqR=vec4(0.); dqD=vec4(0.);
  vec4 q0=m2q(mat3(a)*i); dqAdd(a,skinWeight.x,q0,q0);
  if(skinWeight.y>.001) dqAdd(b,skinWeight.y,q0,m2q(mat3(b)*i));
  if(skinWeight.z>.001) dqAdd(c,skinWeight.z,q0,m2q(mat3(c)*i));
  if(skinWeight.w>.001) dqAdd(d,skinWeight.w,q0,m2q(mat3(d)*i));
  float l=1./length(dqR); dqR*=l; dqD*=l;
  lbs=a*skinWeight.x+b*skinWeight.y+c*skinWeight.z+d*skinWeight.w; }
#endif`;
const VERT_POS = /* glsl */ `
#ifdef USE_SKINNING
  vec3 wP=mix((lbs*vec4(transformed,1.)).xyz,dqPos(transformed),.62);
  #ifdef CLOTH
  wP=drape(position,wP,normalize(dqRot(normal)));
  #endif
  transformed=(bindMatrixInverse*vec4(wP,1.)).xyz;
#endif`;
function patchVertex(s: { vertexShader: string }, extra = '', after = '', cloth: [number, number] | null = null) {
  s.vertexShader = s.vertexShader
    .replace('#include <skinning_pars_vertex>', VERT_PARS + (cloth ? `\n#define CLOTH vec2(${cloth[0].toFixed(2)},${cloth[1].toFixed(2)})\n${DRAPE}` : '') + extra)
    .replace('#include <skinbase_vertex>', VERT_BASE)
    .replace('#include <skinnormal_vertex>', `
#ifdef USE_SKINNING
  objectNormal=(bindMatrixInverse*vec4(dqRot(objectNormal),0.)).xyz;
#endif`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed=muscle(transformed,normal);${after}`)
    .replace('#include <skinning_vertex>', VERT_POS);
}

const NOISE = /* glsl */ `
float nh(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ x+=vec3(20.); vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
 return mix(mix(mix(nh(i),nh(i+vec3(1,0,0)),f.x),mix(nh(i+vec3(0,1,0)),nh(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(nh(i+vec3(0,0,1)),nh(i+vec3(1,0,1)),f.x),mix(nh(i+vec3(0,1,1)),nh(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm3(vec3 p){ return n3(p)*.5+n3(p*2.03)*.27+n3(p*4.1)*.15+n3(p*8.3)*.08; }
#define AD vec2(.72,-.694)
#define HC 1.688
float gFp; // velikost pixelu na látce; jemné vzory se v dálce vyhladí
float lod(float f){ return 1.-smoothstep(.22,.6,gFp*f); }
float aa(float d){ float w=max(fwidth(d),1e-5); return 1.-smoothstep(-w*.7,w*.7,d); }
float band(float v,float a,float b){ return aa(max(a-v,v-b)); }
float ridge(float v,float c,float w){ float w2=max(w,gFp*1.3), x=(v-c)/w2; return exp(-x*x)*w/w2; }
float fw(float x){ float s=.5+.5*sin(x); return s*sqrt(s); }
float armT(vec3 p){ return dot(vec2(abs(p.x),p.y)-uJe,AD); } // vzdálenost od lokte podél paže
float armU(vec3 p){ return dot(vec2(abs(p.x),p.y)-uJs,AD); } // vzdálenost od ramene
float isArm(vec3 p){ return smoothstep(uJs.x+.025,uJs.x+.075,abs(p.x))*step(1.,p.y); }
float opening(vec3 p){ // vzdálenost od okraje rozepnutého předku
  if(uOpen.x<=0.) return 1.; float t=clamp((p.y-.8)/.76,0.,1.), r=mix(uOpen.x,uOpen.y,t), z=(p.z-mix(.2,.16,t))/3.4;
  return max(abs(p.x)-sqrt(max(r*r-z*z,0.)),(.035-p.z)*1.5); }
float rn(vec3 p){ float v=1.-abs(2.*n3(p)-1.); return v*v; } // ostré hřebeny
`;
// Záhyby: tah od podpaží a rozkroku, nabrání v ohybu loktů a kolen, harmonika u manžet a kotníků.
const FOLDS = /* glsl */ `
float fd(float x){ float s=.5+.5*sin(x); return s*s*(3.-2.*s); }
float folds(vec3 p){
  float ax=abs(p.x), sd=step(0.,p.x), be=mix(uBend.y,uBend.x,sd), bk=mix(uBend.w,uBend.z,sd), h=0.;
  vec3 q3=p+vec3(sd*3.1,0.,0.); float w=n3(q3*6.5)-.5, w2=n3(q3*12.+5.)-.5, am=smoothstep(.28,.72,n3(q3*vec3(8.,5.5,8.)+11.));
  float arm=isArm(p);
  if(arm>0.){ float t=armT(p), v=dot(vec2(ax,p.y)-uJe,vec2(.694,.72)), ar=atan(p.z,v), hh;
    hh=fd(atan(t,p.z+.1)*12.+w*9.)*exp(-t*t/.0068)*(.0012+.0062*be)*(.55+.45*am);
    hh+=fd(t*42.+ar+w*13.)*.0034*am*smoothstep(-.2,-.08,t);
    hh+=fd(t*82.+w*13.+w2*5.+sin(ar)*1.3)*.0034*smoothstep(.1,.2,t)*uLoose;
    h+=arm*hh; }
  if(p.y>.93){ float b=1.-arm; vec2 q=vec2(uJs.x-.01-ax,p.y-1.385); float r2=dot(q,q);
    h+=b*fd(dot(q,vec2(.8,.6))*88.+w*8.)*exp(-r2/.017)*smoothstep(.0,.05,length(q))*smoothstep(.03,-.05,q.y)*.0044;
    h+=b*fd(p.y*70.+w*15.+w2*5.+sin(atan(p.x,p.z)*2.)*1.6)*exp(-pow((p.y-1.035)/.05,2.))*(.0034+.006*uWaist.x)*uLoose;
    h+=b*fd(ax*36.+p.y*13.+w*13.)*.0034*am*smoothstep(1.4,1.2,p.y);
    h+=b*fd(p.y*30.+atan(p.x,p.z)*(uWaist.y>0.?2.:-2.)+w*8.)*(.0042*min(abs(uWaist.y),.8))*smoothstep(1.42,1.25,p.y); }
  else { float dy=p.y-.505, an=atan(p.z,ax-.1); vec2 q=vec2(ax,p.y-.875);
    h+=fd(atan(dy,-p.z+.11)*12.+w*9.+sd*2.)*exp(-dy*dy/.0085)*(.0012+.0066*bk)*smoothstep(-.06,.0,.03-p.z);
    h+=fd(dy*50.+w*12.+sin(an)*1.2)*exp(-dy*dy/.006)*.002*smoothstep(-.02,.05,p.z);
    h+=fd(p.y*88.+w*14.+w2*6.+sin(an+sd)*1.7)*smoothstep(.3,.13,p.y)*.0056*uLoose;
    h+=fd(dot(q,vec2(-.55,.83))*92.+w*8.)*exp(-dot(q,q)/.012)*smoothstep(0.,.05,length(q))*(.0038+.003*bk);
    h+=fd(an*2.+p.y*19.+w*13.)*.0036*am*smoothstep(.9,.76,p.y); }
  return h; }
`;
const MICRO: Record<MatKind, string> = {
  cotton: '(sin(p.y*2600.)*sin((p.x+p.z)*2600.))*.00012*lod(800.)+n3(p*300.)*.0004*lod(300.)',
  wool: 'n3(p*230.)*.0011*lod(230.)+n3(p*90.)*.0008*lod(90.)',
  denim: 'sin((p.x+p.z)*1500.+p.y*1900.)*.00016*lod(700.)+n3(p*vec3(420.,150.,420.))*.0004*lod(300.)',
  leather: '(abs(n3(p*vec3(120.,80.,120.))-.5)*.0022*lod(120.)+abs(n3(p*42.)-.5)*.0016*lod(42.))',
  nylon: 'n3(p*vec3(46.,80.,46.))*.0010*lod(80.)',
  skin: 'n3(p*520.)*.00022*lod(500.)+n3(p*170.)*.00022*lod(170.)',
  hair: '0.', rubber: 'n3(p*200.)*.0003*lod(200.)',
};

interface PatDef { seam: string; paint: string }
const ZIP = 'float o=opening(p); h+=ridge(o,.006,.004)*.0022-ridge(o,.021,.0016)*.0011*lod(300.);';
const RIBS = (hem: string) => `float ar=armT(p)/.262; float cu=isArm(p)*smoothstep(.835,.85,ar), he=(1.-isArm(p))*smoothstep(${hem},(${hem})-.006,p.y);
  h+=cu*sin(atan(p.z,dot(vec2(abs(p.x),p.y)-uJe,vec2(.694,.72)))*30.)*.0011*lod(260.)+he*sin(atan(p.x,p.z)*110.)*.0011*lod(260.);
  h-=ridge(ar,.84,.012)*.003*isArm(p)+ridge(p.y,${hem},.004)*.003*(1.-isArm(p));`;
const PATS: Record<Pat, PatDef> = {
  bomber: {
    seam: `${RIBS('.987')}${ZIP} float u=armU(p); h-=ridge(u,.028,.0028)*.0016*step(uJs.x-.03,abs(p.x));`,
    paint: `float ar=armT(p)/.262, u=armU(p), I=isArm(p); float rib=max(I*aa(.84-ar),max((1.-I)*aa(p.y-.987),(1.-I)*aa(1.499-p.y)*step(abs(p.x),.115)));
      c=mix(c,uD,rib); ro=mix(ro,.9,rib);
      float st=I*max(band(u,.088,.112),band(u,.121,.127)); c=mix(c,uB,st);
      c=mix(c,uB,(1.-I)*max(band(p.y,.962,.968),band(p.y,1.512,1.517)*step(abs(p.x),.115))*rib); c=mix(c,uB,I*band(ar,.9,.925));
      float o=opening(p); float z=band(o,.0,.006); c=mix(c,vec3(.55,.57,.6)*(.55+.45*sin(p.y*900.)*lod(200.)),z); me=mix(me,.9,z); ro=mix(ro,.3,z);
      float pk=band(abs(p.x)-(.1+(1.12-p.y)*.35),-.0022,.0022)*band(p.y,1.05,1.15)*step(0.,p.z); c*=1.-.6*pk;`,
  },
  track: {
    seam: `${RIBS('.985')} h+=ridge(p.x,0.,.004)*.002*step(0.,p.z);`,
    paint: `float ar=armT(p)/.262, u=armU(p), I=isArm(p); c=mix(c,uD,max(I*aa(.84-ar),(1.-I)*aa(p.y-.985)));
      float v=abs(p.x); float ch=band(p.y-v*.35*(p.z>0.?1.:-.6),1.32,1.352); c=mix(c,uB,(1.-I)*ch); c=mix(c,uB,(1.-I)*band(p.y-v*.35*(p.z>0.?1.:-.6),1.3,1.309));
      float s=abs(p.z+.012); c=mix(c,uB,step(1.,p.y)*smoothstep(uJs.x-.06,uJs.x-.05,v)*step(0.,dot(vec2(v,p.y)-uJe,vec2(.694,.72)))*max(band(s,-.1,.006),band(s,.014,.021))*aa(ar-.84));
      c=mix(c,uB,(1.-I)*aa(1.497-p.y)*step(abs(p.x),.115)); float z=band(v,-.1,.004)*step(0.,p.z); c=mix(c,vec3(.6),z); me=mix(me,.8,z); ro=mix(ro,.35,z);`,
  },
  biker: {
    seam: `${ZIP} float ar=armT(p)/.262,u=armU(p); h+=isArm(p)*(ridge(fract(u*26.),.5,.3)*.0028*band(u,.03,.17)); h-=ridge(ar,.83,.012)*.003*isArm(p); h-=ridge(abs(p.x),.105,.0024)*.0018*step(p.y,1.4)*(1.-isArm(p)); h-=ridge(p.y,.995,.004)*.0024*(1.-isArm(p));`,
    paint: `float ar=armT(p)/.262, u=armU(p), I=isArm(p); c=mix(c,uB,I*max(band(ar,.3,.4),band(ar,.43,.45))); c=mix(c,uB,(1.-I)*band(p.y,1.292,1.33)); c=mix(c,vec3(.8),(1.-I)*band(p.y,1.336,1.342));
      float o=opening(p), z=band(o,0.,.007); c=mix(c,vec3(.7)*(.55+.45*sin(p.y*900.)*lod(200.)),z); me=mix(me,.95,z); ro=mix(ro,.25,z);
      float w=n3(p*60.)*n3(p*24.); c=mix(c,vec3(.12,.1,.09),smoothstep(.32,.6,w)*.5);`,
  },
  hoodie: {
    seam: `${RIBS('.957')} float u=armU(p); h-=ridge(u,.02,.0028)*.0016*step(uJs.x-.03,abs(p.x)); float kx=abs(p.x)-(.105-max(0.,p.y-1.02)*.55); h-=ridge(kx,0.,.003)*.0025*band(p.y,.985,1.085)*step(0.,p.z);`,
    paint: `float ar=armT(p)/.262, I=isArm(p); c=mix(c,c*.72,max(I*aa(.84-ar),(1.-I)*aa(p.y-.957)));
      float sx=abs(abs(p.x)-.024-.004*sin(p.y*40.+p.x*50.)); float st=step(.05,p.z)*band(p.y,1.325,1.455); c=mix(c,uE,aa(sx-.0032)*st); c=mix(c,vec3(.7),aa(sx-.0038)*st*band(p.y,1.325,1.337));`,
  },
  coat: {
    seam: `${ZIP} float u=armU(p), ar=armT(p)/.262; h-=ridge(u,.02,.003)*.002*step(uJs.x-.03,abs(p.x)); h-=ridge(ar,.8,.012)*.0025*isArm(p); h-=ridge(p.x,0.,.003)*.003*step(p.z,0.)*step(p.y,1.45);
      h+=(1.-smoothstep(.8,.95,p.y))*fw(atan(p.x,p.z)*13.+n3(p*5.)*4.)*.005;`,
    paint: `float ar=armT(p)/.262, ax=abs(p.x), I=isArm(p); c=mix(c,uB,I*max(band(ar,.8,.815),band(ar,.83,.84)));
      float o=opening(p); c=mix(c,uB,band(o,.004,.0075)*uK);
      vec2 b=vec2(ax-.074,mod(p.y,.07)-.035); float bt=aa(length(b)-.0105)*step(.02,p.z)*band(p.y,1.,1.29); c=mix(c,uB,bt); me=mix(me,.9,bt); ro=mix(ro,.3,bt);
      c*=1.-.35*band(o,-.02,.0); c=mix(c,uB,uK*band(p.y,.505,.512)); float bl=(1.-I)*band(p.y,1.0,1.035); c=mix(c,vec3(.05,.035,.03),bl*(1.-uK)); ro=mix(ro,.4,bl*(1.-uK));`,
  },
  tank: {
    seam: 'h+=(ridge(p.y,1.2075,.004))*.0014; h+=sin(atan(p.x,p.z)*120.)*.0005*lod(280.);',
    paint: `c=mix(c,uB,max(band(p.y,1.2,1.214),band(p.y,1.186,1.19))); float s=smoothstep(.35,.75,n3(p*vec3(9.,7.,9.)))*ridge(p.y,1.34,.09)*step(0.,p.z); c*=1.-.4*s; ro-=.25*s;`,
  },
  vest: {
    seam: `${ZIP} h-=ridge(abs(p.x),.112,.0024)*.0022*step(.0,p.z); h-=ridge(p.y,1.33-abs(p.x)*.2,.003)*.002*step(0.,p.z);`,
    paint: `float ax=abs(p.x); float a=uK*max(band(p.y,1.12,1.165),band(abs(ax-.1),-.1,.019)*step(1.165,p.y)); c=mix(c,vec3(.78,.8,.8),a); ro=mix(ro,.22,a); me=mix(me,.35,a); float e=uK*max(band(p.y,1.108,1.12),band(p.y,1.165,1.177)); c=mix(c,uB,e);
      float o=opening(p), z=band(o,0.,.006); c=mix(c,vec3(.5),z*(uK>.5?1.:.0)); if(uK<.5){ float w=n3(p*50.)*n3(p*20.); c=mix(c,c*2.1,smoothstep(.3,.6,w)*.6); vec2 b=vec2(o-.014,mod(p.y,.062)-.031); float bt=aa(length(b)-.0062)*step(0.,p.z); c=mix(c,vec3(.6,.55,.45),bt); me=mix(me,.9,bt); }`,
  },
  apron: {
    seam: 'h+=ridge(p.y,1.4,.004)*.0016; h-=ridge(abs(p.x),.13,.003)*.0014;',
    paint: `float s=fbm3(p*vec3(11.,8.,11.)), s2=n3(p*38.); float k=smoothstep(.52,.6,s+.12*s2)*smoothstep(1.42,1.2,p.y); c=mix(c,uB*(.6+.6*s2),k*.85); ro=mix(ro,.45,k);
      vec3 q=p*26.; float dr=smoothstep(.74,.8,n3(vec3(q.x,p.y*5.,q.z)))*step(p.y,1.15); c=mix(c,uB*.8,dr*.6); c=mix(c,vec3(.55,.5,.42),.35*smoothstep(.5,.8,n3(p*5.+4.)));`,
  },
  under: { seam: '', paint: 'if(uK>.5){ float t=band(abs(p.x)-(1.46-p.y)*.045,-.2,.012)*step(.03,p.z)*step(1.05,p.y); c=mix(c,uB,t); ro=mix(ro,.45,t);} c=mix(c,c*.72,band(abs(length(vec2(p.x*.9,p.y-1.545))-.077),-.1,.0035)*step(0.,p.z));' },
  pants: {
    seam: `float ax=abs(p.x); float so=ax-(p.y>.93?9.:.108+.05*smoothstep(.1,.95,p.y)); h-=ridge(p.z+.004,0.,.0028)*.002*step(0.,so); h+=ridge(p.z+.004,.006,.002)*.0009*step(0.,so)*lod(250.);
      float pk=length(vec2(ax-.155,p.y-1.0))-.075; h-=ridge(pk,0.,.0026)*.0022*step(.01,p.z)*step(p.y,.985); h-=ridge(p.x,0.,.0026)*.002*step(0.,p.z)*step(.88,p.y); h-=ridge(p.y,.115,.003)*.002;
      h-=ridge(max(abs(ax-.075)-.045,abs(p.y-.9)-.052),0.,.0026)*.0024*step(p.z,-.03);`,
    paint: `float ax=abs(p.x), so=ax-(p.y>.93?9.:.115+.052*smoothstep(.1,.95,p.y)), z=p.z+.004;
      if(uK<.5){ float w=ridge(p.y,.7,.13)*smoothstep(.0,.05,p.z)+.8*ridge(p.y,.505,.05)*smoothstep(.02,.06,p.z)+.35*ridge(p.y,.88,.04); w*=.55+.6*n3(p*vec3(60.,18.,60.)); c=mix(c,c*2.1+.035,clamp(w,0.,1.)*.55);
        float st=max(band(z,.006,.0085)*step(0.,so),band(length(vec2(ax-.155,p.y-1.0))-.075,.005,.0075)*step(.01,p.z)*step(p.y,.985)); c=mix(c,vec3(.55,.36,.17),st*lod(260.)*.75*step(.4,fract(p.y*160.)+.2)); }
      if(uK>1.5) c=mix(c,uB,step(0.,so)*max(band(abs(z),-.1,.007),band(abs(z),.013,.019)));
      float bl=aa(.996-p.y); c=mix(c,vec3(.028,.022,.018),bl); ro=mix(ro,.42,bl); float bk=max(abs(p.x)-.026,abs(p.y-1.017)-.019), b2=max(abs(p.x)-.018,abs(p.y-1.017)-.011); float B=aa(bk)*(1.-aa(b2))*step(0.,p.z); c=mix(c,vec3(.72,.68,.6),B); me=mix(me,1.,B); ro=mix(ro,.28,B);
      c*=1.-.35*smoothstep(.16,.09,p.y);`,
  },
  head: {
    seam: `float ax=abs(p.x); h-=ridge(p.y,HC+.052+.004*n3(p*30.),.0022)*.0009*step(.04,p.z)*(1.-smoothstep(.03,.05,ax)); h-=ridge(ax,.0065,.0022)*ridge(p.y,HC+.026,.009)*.0014*step(.06,p.z);
      h-=ridge(ax-.022-(HC-.03-p.y)*.42,0.,.003)*ridge(p.y,HC-.045,.016)*.0015*step(.05,p.z);`,
    paint: `float ax=abs(p.x), y=p.y-HC; vec3 q=vec3(ax,y,p.z);
      #define G(cx,cy,cz,r) exp(-dot(q-vec3(cx,cy,cz),q-vec3(cx,cy,cz))/((r)*(r)))
      vec3 red=vec3(.42,.085,.045); c=mix(c,red,.2*G(.042,-.028,.065,.026)+.24*G(0.,-.028,.105,.017)+.26*G(.083,0.,-.01,.022));
      c=mix(c,vec3(.13,.07,.075),.34*G(.031,-.011,.075,.013)+.3*G(.02,.012,.078,.012));
      float ln=y+.0648+ax*ax*2.2; float lm=step(.06,p.z)*smoothstep(.027,.021,ax);
      float lip=lm*smoothstep(.0135,.0105,abs(ln+.0005)*(ln>0.?1.25:1.)); c=mix(c,mix(c,vec3(.36,.11,.085),.62),lip); ro=mix(ro,.36,lip);
      float mo=lm*aa(abs(ln)-.0012); c=mix(c,vec3(.035,.008,.008),mo); float te=lm*band(ln,.0004,.0009); c=mix(c,vec3(.62,.58,.5),te*step(.0,p.z));
      float hb=hairLine(p); c=mix(c,uE*.75+c*.12,hb*uScalp);
      float sb=smoothstep(-.034,-.05,y)*smoothstep(-.135,-.115,y)*smoothstep(-.03,.0,p.z)+.8*ridge(y,-.05,.006)*smoothstep(.03,.02,ax)*step(.06,p.z); sb=clamp(sb,0.,1.)*(1.-lip); float dt=mix(.5,smoothstep(.35,.7,n3(p*700.)),lod(420.)); c=mix(c,uE*.6+c*.25,sb*uK*(.3+.45*dt));
      float br=G(.033,-.016,.072,.019)*step(0.,p.x)+.8*G(.05,-.035,.05,.02)*step(p.x,0.); c=mix(c,vec3(.13,.03,.075),br*smoothstep(.3,.75,uHurt)*.75);
      float cut=ridge(p.x+.03+(y-.034)*.5,0.,.0022)*ridge(y,.036,.008)*step(.04,p.z)+ridge(p.x-.013,0.,.0022)*ridge(y,-.071,.006)*step(.06,p.z); cut*=smoothstep(.45,.6,uHurt); c=mix(c,vec3(.3,.012,.01),cut); ro=mix(ro,.2,cut);
      ro-=.16*(G(0.,-.0,.1,.022)+G(0.,.05,.08,.04));`,
  },
  hand: {
    seam: 'float t=dot(vec2(abs(p.x),p.y)-uJe,AD)-.262; if(uK>.5) h+=band(t,-.055,.074)*(ridge(fract(t*52.+p.z*9.*sign(p.x)),.5,.42)*.0017);',
    paint: `float t=dot(vec2(abs(p.x),p.y)-uJe,AD)-.262; c=mix(c,vec3(.42,.1,.06),.26*smoothstep(.07,.085,t)); c=mix(c,vec3(.3,.03,.03),.4*smoothstep(.078,.09,t)*uHurt);
      if(uK>.5){ float w=band(t,-.055,.074); float f=fract(t*52.+p.z*9.*sign(p.x)); vec3 wc=uB*(.8+.25*smoothstep(0.,.25,f)); wc=mix(wc,wc*vec3(.75,.62,.5),.5*n3(p*60.)); c=mix(c,wc,w); ro=mix(ro,.92,w); }`,
  },
  arm: {
    seam: 'float t=armT(p); h+=ridge(p.z-.012-.006*sin(t*24.),0.,.0035)*.0011*smoothstep(.02,.08,t)*isArm(p);',
    paint: `float t=armT(p), u=armU(p), I=isArm(p); c=mix(c,vec3(.42,.1,.055),.16*ridge(t,0.,.035)*I);
      if(uK>.5){ float v=atan(p.z,dot(vec2(abs(p.x),p.y)-uJe,vec2(.694,.72))); float s=(p.x>0.?1.:-1.);
        float a=band(u+.013*sin(v*6.),.112,.128)+band(u+.013*sin(v*6.),.138,.143)+band(abs(fract(v*1.91)-.5)*.055+abs(u-.075),-.1,.021)*step(u,.1);
        float f=band(t+.012*abs(sin(v*3.+s)),.07,.082)+band(fract(t*22.+v*.8*s),.35,.6)*band(t,.095,.17);
        c=mix(c,vec3(.03,.045,.055)+c*.18,clamp(a+f*step(0.,s*(uK-1.5)+.6),0.,1.)*I*.86); }`,
  },
  shoe: {
    seam: `float x=abs(p.x)-uFx; h-=ridge(p.z,.105-x*x*22.,.0022)*.0018; h-=ridge(p.y-.075+(p.z)*.18,0.,.0024)*.0016*step(p.z,.03); float la=step(.0,p.z)*step(p.z,.1)*step(abs(x),.019); h+=la*fw(p.z*430.)*.0022*lod(120.);`,
    paint: `float x=abs(p.x)-uFx; float to=aa(.105-x*x*22.-p.z); c=mix(c,uB,to*.55); float la=band(p.z,.012,.098)*aa(abs(x)-.0185)*step(.06,p.y); c=mix(c,uE,la*mix(.6,smoothstep(.35,.6,.5+.5*sin(p.z*430.)),lod(120.)));
      float sw=band(p.y-.03-(p.z+.03)*.42,0.,.011)*band(p.z,-.02,.085)*step(.022,abs(x)); c=mix(c,uD,sw); c=mix(c,uD,band(p.y,.1,.112)*step(p.z,.02)); c*=.72+.28*smoothstep(.018,.04,p.y);`,
  },
  sole: { seam: 'h-=ridge(p.y,.02,.0016)*.0012;h+=sin((p.x+p.z)*700.)*.0006*lod(260.)*step(p.y,.012);', paint: 'c=mix(c,uB,band(p.y,.0185,.0215)); c*=.7+.3*smoothstep(.0,.02,p.y);' },
  hat: {
    seam: 'h+=uK<.5?sin(atan(p.x,p.z+.012)*78.)*.0013*lod(210.)*smoothstep(HC+.1,HC+.07,p.y):0.; h-=uK>.5&&uK<1.5?ridge(abs(fract(atan(p.x,p.z+.012)*.9549)-.5),0.,.02)*.0012*step(HC+.05,p.y):0.;',
    paint: `float y=p.y-HC; if(uK<.5) { c=mix(c,c*.78,aa(y-.045)); c=mix(c,uB,band(y,.052,.058)); } else if(uK<1.5){ float d=length(vec2(p.x,y-.068)); float cr=step(.04,p.z)*max(aa(abs(p.x)-.013)*band(y,.058,.07),aa(abs(abs(p.x)-.0065)-.0028+ (y-.07)*.35)*band(y,.07,.079)); c=mix(c,uE,cr); c=mix(c,c*.6,step(.093,p.z)); }
      else if(uK<2.5){ float bn=aa(y-.088); c=mix(c,vec3(.012,.02,.05),bn); c=mix(c,vec3(.02),bn*step(.085,p.z)*aa(y-.05)); float gd=max(band(y,.06,.064),aa(length(vec2(p.x,y-.09))-.013)*step(.05,p.z)); c=mix(c,vec3(.75,.52,.15),gd); me=mix(me,.9,gd); ro=mix(ro,.3,gd); }
      else { float s=max(band(abs(p.x),-.1,.013),band(abs(p.x),.02,.024))*step(.05,y); c=mix(c,uB,s); ro=.16; }`,
  },
  lock: { seam: '', paint: 'c*=mix(.42,1.25,vTip)*(.72+.56*vRnd); c=mix(c,c*1.35+vec3(.012,.006,.002),smoothstep(.55,1.,vTip)*.5);' },
};

const ROUGH: Record<MatKind, number> = { cotton: 0.9, denim: 0.86, leather: 0.4, nylon: 0.6, wool: 0.96, skin: 0.5, hair: 0.55, rubber: 0.62 };
const FOLD: Record<MatKind, number> = { cotton: 1.9, denim: 1.8, leather: 1.7, nylon: 1.9, wool: 1.6, skin: 0, hair: 0, rubber: 0 };

export function bodyMaterial(kind: MatKind, pat: Pat, o: Paint, U: BodyU, extra: { fx: number; hair: string; scalp: number }): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ roughness: ROUGH[kind], metalness: 0 });
  if (pat === 'lock') m.side = THREE.DoubleSide;
  if (kind === 'cotton' || kind === 'wool' || kind === 'denim') { m.sheen = kind === 'wool' ? 0.7 : 0.4; m.sheenRoughness = 0.55; m.sheenColor = new THREE.Color('#7d828e'); }
  if (kind === 'leather' && pat !== 'shoe') { m.clearcoat = 0.25; m.clearcoatRoughness = 0.4; }
  const C = (s?: string) => ({ value: new THREE.Color(s ?? '#ffffff') });
  const P = PATS[pat], lock = pat === 'lock', cloth = FOLD[kind] > 0 && pat !== 'hat' && pat !== 'shoe', hasTex = !!o.tex;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, {
      uFill: CHAR_LIGHT.fill, uRim: CHAR_LIGHT.rim, uA: C(o.a), uB: C(o.b), uD: C(o.d ?? o.a), uE: C(o.e ?? extra.hair), uOpen: { value: new THREE.Vector2(...(o.open ?? [0, 0])) },
      uK: { value: o.k ?? 0 }, uFx: { value: extra.fx }, uScalp: { value: extra.scalp }, uLoose: { value: kind === 'leather' ? 0.7 : 1 }, uTex: { value: o.tex ?? null },
    });
    patchVertex(s, `varying vec3 vRest; attribute float ao; varying float vAo; ${lock ? 'attribute vec3 tan; attribute vec2 tip; varying vec3 vTan; varying float vTip, vRnd;' : ''}`,
      `vRest=position; vAo=ao; ${lock ? 'vTip=tip.x; vRnd=tip.y; vTan=(modelViewMatrix*bindMatrixInverse*vec4(dqRot(tan),0.)).xyz;' : ''}`, clothOf(kind, pat));
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRest; varying float vAo; ${lock ? 'varying vec3 vTan; varying float vTip, vRnd;' : ''}
        uniform float uFlash,uWet,uFade,uHurt,uDirt,uSweat,uK,uFx,uScalp,uLoose; uniform vec4 uBend; uniform vec2 uWaist,uJs,uJe,uOpen; uniform vec3 uFill,uRim,uA,uB,uD,uE; ${hasTex ? 'uniform sampler2D uTex;' : ''}
        ${NOISE}
        float hairLine(vec3 p){ float y=p.y-HC, z=p.z; float l=mix(-.07,.026,smoothstep(-.045,-.028,z)); l=mix(l,-.012,smoothstep(0.,.008,z)); l=mix(l,.064,smoothstep(.018,.055,z)); return smoothstep(-.006,.008,y-l+(n3(p*120.)-.5)*.006); }
        ${cloth ? FOLDS : ''}
        float hgt(vec3 p){ float h=${cloth ? `folds(p)*${FOLD[kind].toFixed(2)}` : '0.'}; ${P.seam} return h+${MICRO[kind]}; }
        float gH, gRo, gMe;`)
      .replace('#include <color_fragment>', `{ gFp=length(fwidth(vRest)); vec3 p=vRest, c=uA; float ro=${ROUGH[kind].toFixed(2)}, me=0.; gH=${lock ? '0.' : 'hgt(p)'};
          ${P.paint}
          ${hasTex ? 'if(uOpen.x<=0.||p.z<0.){ vec2 uv=vec2(p.x*(p.z>0.?1.:-1.)/.21+.5,(p.y-1.255)/.21+.5); if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.&&(uOpen.x>0.?p.z<-.02:p.z>.02)){ vec4 d=texture2D(uTex,uv); d.a*=.82+.18*n3(p*140.); c=mix(c,d.rgb,d.a); } }' : ''}
          ${lock || pat === 'head' ? '' : 'c*=mix(.86,1.1,fbm3(p*13.));'}
          ${cloth ? 'c*=mix(.74,1.06,smoothstep(-.001,.01,gH));' : ''}
          ${lock ? '' : `float dm=smoothstep(.62-.26*uDirt,.86-.2*uDirt,fbm3(p*vec3(8.,6.,8.)+3.))*step(.02,uDirt); c=mix(c,vec3(.075,.06,.045)*(.7+.6*n3(p*70.)),dm*${kind === 'skin' ? '.3' : '.5'}); ro=mix(ro,.95,dm*.6);`}
          diffuseColor.rgb=c*mix(.5,1.,vAo)*mix(1.,${kind === 'skin' ? '.93' : '.66'},uWet); gRo=ro; gMe=me; }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=clamp(gRo*mix(1.,${kind === 'skin' ? '.72' : '.6'},uWet)${kind === 'skin' ? '-uSweat*.16*n3(vRest*55.)' : ''}+(fbm3(vRest*12.)-.5)*.16,.09,1.);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gMe;')
      .replace('#include <normal_fragment_maps>', lock ? '' : `#include <normal_fragment_maps>
        { vec3 dpx=dFdx(vViewPosition), dpy=dFdy(vViewPosition); float hx=hgt(vRest+dFdx(vRest))-gH, hy=hgt(vRest+dFdy(vRest))-gH;
          vec3 r1=cross(dpy,normal), r2=cross(normal,dpx); float det=dot(dpx,r1); vec3 gr=sign(det)*(hx*r1+hy*r2);
          float gl=length(gr)/max(abs(det),1e-12); gr*=1./(1.+gl*.4); normal=normalize(abs(det)*normal+gr); }`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=vAo; reflectedLight.indirectSpecular*=vAo*vAo;')
      .replace('#include <opaque_fragment>', `{ vec3 V=normalize(vViewPosition); float nv=saturate(dot(normal,V));
        ${kind === 'skin' ? `#if NUM_DIR_LIGHTS > 0
          { float nl=dot(normal,directionalLights[0].direction); float wr=saturate((nl+.45)/1.45)-saturate(nl); outgoingLight+=diffuseColor.rgb*vec3(1.,.28,.16)*directionalLights[0].color*wr*.26*vAo; }
          #endif
          outgoingLight+=diffuseColor.rgb*vec3(.5,.13,.06)*pow(1.-nv,2.)*.3*vAo;` : ''}
        ${lock ? `#if NUM_DIR_LIGHTS > 0
          { vec3 T=normalize(vTan+normal*(vRnd-.5)*.35); for(int i=0;i<NUM_DIR_LIGHTS;i++){ vec3 L=directionalLights[i].direction, H=normalize(L+V); float th=dot(T,H), s=sqrt(max(0.,1.-th*th)); float w=saturate(dot(normal,L)*.6+.4);
            outgoingLight+=directionalLights[i].color*w*vAo*(pow(s,90.)*.035+pow(s,22.)*diffuseColor.rgb*.5); } }
          #endif` : ''}
        outgoingLight+=diffuseColor.rgb*uFill*(.25+.75*saturate(dot(normal,normalize(vec3(-.35,.5,.8)))))*vAo;
        outgoingLight+=uRim*pow(1.-nv,3.)*(.35+.65*saturate(normal.y+.35))*vAo*(diffuseColor.rgb*.75+.07)*${lock ? '.5' : '1.'}; }
        if(uFade>0.){ float dn=fbm3(vRest*11.); if(dn<uFade) discard; outgoingLight+=vec3(3.4,1.5,.5)*smoothstep(.05,0.,dn-uFade); }
        { float nv=saturate(dot(normal,normalize(vViewPosition))); outgoingLight+=uFlash*(vec3(1.5,1.05,.7)*pow(1.-nv,2.6)*.6+diffuseColor.rgb*.25); }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `${kind}-${pat}-${hasTex ? 1 : 0}`;
  return m;
}
/** Stín musí ohýbat síť stejně jako obraz. */
export function bodyDepth(U: BodyU, cloth: [number, number] | null = null): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); patchVertex(s, '', '', cloth); };
  m.customProgramCacheKey = () => `bodydepth${cloth ?? ''}`;
  return m;
}

// znaky na oblečení
const decals = new Map<string, THREE.Texture>();
export function decal(name: string): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const old = decals.get(name); if (old) return old;
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d')!; x.textAlign = 'center';
  if (name === 'hero') {
    x.fillStyle = '#e8912f'; x.beginPath(); x.moveTo(300, 60); x.lineTo(150, 285); x.lineTo(245, 285); x.lineTo(205, 455); x.lineTo(375, 215); x.lineTo(275, 215); x.closePath(); x.fill();
    x.strokeStyle = '#f3ede0'; x.lineWidth = 14; x.beginPath(); x.arc(256, 256, 226, 0, 7); x.stroke();
  } else { // znak Baronova gangu: koruna s kostmi
    x.fillStyle = name; x.beginPath(); x.moveTo(110, 300); x.lineTo(80, 130); x.lineTo(180, 215); x.lineTo(256, 95); x.lineTo(332, 215); x.lineTo(432, 130); x.lineTo(402, 300); x.closePath(); x.fill();
    x.fillRect(110, 318, 292, 34); x.font = '900 96px Impact, sans-serif'; x.fillText('BARON', 256, 450);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; decals.set(name, t); return t;
}
