// Zvuky a hudba syntetizované přes Web Audio: vrstvené údery, prostor, dynamická hudba.
let ctx: AudioContext | null = null, master: GainNode, music: GainNode, fxBus: GainNode, verb: ConvolverNode, noiseBuf: AudioBuffer, duck: GainNode, musicLp: BiquadFilterNode;
let muted = typeof localStorage !== 'undefined' && localStorage.getItem('rvac.muted') === '1';

export function unlockAudio(): void {
  if (ctx) { if (ctx.state === 'suspended') void ctx.resume(); return; }
  ctx = new AudioContext();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.75;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.16;
  comp.connect(master).connect(ctx.destination);
  fxBus = ctx.createGain(); fxBus.connect(comp);
  duck = ctx.createGain(); music = ctx.createGain(); music.gain.value = 0.3; musicLp = ctx.createBiquadFilter(); musicLp.type = 'lowpass'; musicLp.frequency.value = 18000; music.connect(musicLp).connect(duck).connect(comp);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const len = ctx.sampleRate * 1.3, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const k = i / len; lp += ((Math.random() * 2 - 1) - lp) * (0.75 - k * 0.6); q[i] = lp * (1 - k) ** 3.2 * (i < 400 ? i / 400 : 1); } }
  verb = ctx.createConvolver(); verb.buffer = ir; const vg = ctx.createGain(); vg.gain.value = 0.55; verb.connect(vg).connect(comp);
}
export const isMuted = () => muted;
export function toggleMute(): boolean { muted = !muted; localStorage.setItem('rvac.muted', muted ? '1' : '0'); if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.75, ctx.currentTime, 0.02); return muted; }
/** Zpomalený záběr: hudba se utlumí jako pod vodou. */
export function setSlow(on: boolean): void { if (ctx) musicLp.frequency.setTargetAtTime(on ? 420 : 18000, ctx.currentTime, on ? 0.05 : 0.18); }

const out = (pan: number, wet: number): AudioNode => { const p = ctx!.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); p.connect(fxBus); if (wet > 0) { const g = ctx!.createGain(); g.gain.value = wet; p.connect(g).connect(verb); } return p; };
interface T { type?: OscillatorType; v?: number; to?: number; at?: number; a?: number; d?: AudioNode; det?: number }
function tone(f: number, dur: number, o: T = {}) {
  const t = o.at ?? ctx!.currentTime, s = ctx!.createOscillator(), g = ctx!.createGain();
  s.type = o.type ?? 'sine'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + dur); if (o.det) s.detune.value = o.det;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.v ?? 0.2, t + (o.a ?? 0.003)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(g).connect(o.d ?? fxBus); s.start(t); s.stop(t + dur + 0.03);
}
interface N { c?: number; v?: number; at?: number; type?: BiquadFilterType; q?: number; to?: number; d?: AudioNode; a?: number }
function noise(dur: number, o: N = {}) {
  const t = o.at ?? ctx!.currentTime, s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = noiseBuf; f.type = o.type ?? 'lowpass'; f.frequency.setValueAtTime(o.c ?? 2000, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur); f.Q.value = o.q ?? 0.8;
  if (o.a) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.v ?? 0.3, t + o.a); } else g.gain.setValueAtTime(o.v ?? 0.3, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(o.d ?? fxBus); s.start(t, Math.random()); s.stop(t + dur + 0.03);
}
/** Hlasový výdech: pilový tón přes dva formanty. */
function voice(f: number, dur: number, v: number, d: AudioNode, open = 700) {
  const t = ctx!.currentTime, s = ctx!.createOscillator(), g = ctx!.createGain(), a = ctx!.createBiquadFilter(), b = ctx!.createBiquadFilter();
  s.type = 'sawtooth'; s.frequency.setValueAtTime(f * 1.15, t); s.frequency.exponentialRampToValueAtTime(f * 0.68, t + dur); a.type = b.type = 'bandpass'; a.frequency.setValueAtTime(open, t); a.frequency.exponentialRampToValueAtTime(open * 0.6, t + dur); a.Q.value = 5; b.frequency.value = open * 1.9; b.Q.value = 7;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(a).connect(g); s.connect(b).connect(g); g.connect(d); s.start(t); s.stop(t + dur + 0.02);
  noise(dur * 0.8, { type: 'bandpass', c: open * 1.6, q: 1.6, v: v * 0.35, d });
}
const last = new Map<string, number>();
export function sfx(n: string, pan = 0, p = 1): void {
  if (!ctx || muted) return;
  const t = ctx.currentTime; if (t - (last.get(n) ?? -1) < 0.028) return; last.set(n, t);
  const r = 0.92 + Math.random() * 0.16;
  switch (n) {
    case 'hit': { const d = out(pan, 0.12); noise(0.02, { type: 'highpass', c: 2600, v: 0.4, d }); noise(0.075, { c: 1500 * r, to: 300, v: 0.75, d }); tone(170 * r, 0.09, { to: 62, v: 0.7, d }); break; }
    case 'heavy': { const d = out(pan, 0.28); noise(0.03, { type: 'highpass', c: 1900, v: 0.55, d }); noise(0.16, { c: 1200 * r, to: 160, v: 1, d }); tone(125 * r, 0.24, { to: 36, v: 1.1, d }); tone(240 * r, 0.05, { type: 'triangle', to: 90, v: 0.4, d }); bump(0.55); break; }
    case 'clang': { const d = out(pan, 0.35); for (const f of [812, 1213, 1987, 2890]) tone(f * r, 0.34, { type: 'triangle', v: 0.11, d }); noise(0.1, { c: 1700, to: 300, v: 0.75, d }); tone(140, 0.14, { to: 50, v: 0.8, d }); break; }
    case 'guard': { const d = out(pan, 0.15); noise(0.07, { type: 'bandpass', c: 900 * r, q: 1.4, v: 0.6, d }); tone(210 * r, 0.07, { type: 'triangle', to: 120, v: 0.4, d }); break; }
    case 'parry': { const d = out(pan, 0.7); for (const f of [1318, 1976, 2637, 3951]) tone(f, 0.75, { v: 0.12, d }); noise(0.05, { type: 'highpass', c: 4200, v: 0.45, d }); tone(90, 0.3, { to: 40, v: 0.8, d }); bump(0.4); break; }
    case 'guardbreak': { const d = out(pan, 0.4); noise(0.3, { type: 'bandpass', c: 2600, to: 500, q: 1, v: 0.7, d }); tone(200, 0.3, { type: 'sawtooth', to: 60, v: 0.3, d }); break; }
    case 'perfect': { const d = out(pan, 0.8); noise(0.7, { type: 'bandpass', c: 5000, to: 300, q: 2, v: 0.35, d }); tone(880, 0.6, { to: 220, v: 0.16, d }); break; }
    case 'whoosh': noise(0.13, { type: 'bandpass', c: 700 * r, to: 2200 * r, q: 1.6, v: 0.2, a: 0.04, d: out(pan, 0) }); break;
    case 'whooshH': noise(0.22, { type: 'bandpass', c: 380 * r, to: 1500 * r, q: 1.4, v: 0.36, a: 0.09, d: out(pan, 0.05) }); break;
    case 'dodge': noise(0.2, { type: 'bandpass', c: 1500, to: 480, q: 0.9, v: 0.24, a: 0.03, d: out(pan, 0) }); break;
    case 'ouch': voice(150 * r, 0.24, 0.55, out(pan, 0.1), 760); break;
    case 'grunt': if (Math.random() < 0.55) voice((96 + Math.random() * 50) * r, 0.16 + p * 0.1, 0.34, out(pan, 0.1), 520 + Math.random() * 260); break;
    case 'jump': noise(0.1, { type: 'bandpass', c: 500, to: 1200, v: 0.2, a: 0.02, d: out(pan, 0) }); break;
    case 'land': noise(0.07, { c: 420, v: 0.4, d: out(pan, 0) }); break;
    case 'step': noise(0.05, { c: 520 * r, to: 180, v: 0.09 * p, d: out(pan, 0.02) }); break;
    case 'thud': { const d = out(pan, 0.22); noise(0.18, { c: 380, to: 90, v: 0.8 * Math.min(1.2, p), d }); tone(78, 0.2, { to: 32, v: 0.75 * Math.min(1.2, p), d }); noise(0.1, { type: 'bandpass', c: 1400, v: 0.12, d }); break; }
    case 'shock': case 'wall': { const d = out(pan, 0.5); noise(0.6, { c: 900, to: 60, v: 1.1, d }); tone(70, 0.6, { to: 24, v: 1.2, d }); for (let i = 0; i < 7; i++) noise(0.05, { type: 'bandpass', c: 1200 + Math.random() * 2200, q: 3, v: 0.2, at: t + 0.06 + Math.random() * 0.4, d }); bump(0.7); break; }
    case 'grab': noise(0.07, { type: 'bandpass', c: 1100, v: 0.35, d: out(pan, 0) }); break;
    case 'throw': noise(0.26, { type: 'bandpass', c: 420, to: 1700, q: 1.3, v: 0.4, a: 0.06, d: out(pan, 0.1) }); break;
    case 'ko': { const d = out(pan, 0.5); voice(120 * r, 0.5, 0.5, d, 640); tone(60, 0.35, { to: 30, v: 0.8, d }); break; }
    case 'herodown': voice(165, 0.7, 0.6, out(pan, 0.5), 720); break;
    case 'bossko': { const d = out(pan, 0.9); tone(58, 1.6, { to: 22, v: 1.3, d }); noise(1.4, { c: 1400, to: 60, v: 0.9, d }); voice(78, 1.1, 0.8, d, 520); bump(0.9); break; }
    case 'wood': { const d = out(pan, 0.12); tone(210 * r, 0.07, { type: 'triangle', to: 130, v: 0.5, d }); noise(0.05, { type: 'bandpass', c: 1700, v: 0.4, d }); break; }
    case 'metal': { const d = out(pan, 0.3); for (const f of [297, 571, 934]) tone(f * r, 0.4, { type: 'triangle', v: 0.16, d }); noise(0.06, { c: 1800, v: 0.45, d }); break; }
    case 'lift': noise(0.08, { type: 'bandpass', c: p > 1 ? 420 : 900, v: 0.35, d: out(pan, 0.05) }); if (p > 1) voice(120 * r, 0.16, 0.22, out(pan, 0.1), 600); break;
    case 'break': if (p >= 6) { const d = out(pan, 0.3); for (let i = 0; i < 12; i++) tone(2200 + Math.random() * 3600, 0.06 + Math.random() * 0.14, { type: 'triangle', v: 0.09, at: t + i * 0.012 + Math.random() * 0.05, d }); noise(0.16, { type: 'bandpass', c: 5200, q: 0.8, v: 0.4, d }); break; } { const d = out(pan, 0.25); if (p >= 2 && p <= 4) for (const f of [220, 431, 760]) tone(f * r, 0.6, { type: 'triangle', v: 0.17, d }); for (let i = 0; i < 9; i++) noise(0.04 + Math.random() * 0.05, { type: 'bandpass', c: 700 + Math.random() * 2600, q: 2, v: 0.45, at: t + i * 0.016 + Math.random() * 0.02, d }); noise(0.2, { c: 700, to: 120, v: 0.7, d }); for (let i = 0; i < 6; i++) tone(300 + Math.random() * 400, 0.04, { type: 'triangle', v: 0.12, at: t + 0.22 + Math.random() * 0.45, d }); break; }
    case 'crash': { const d = out(pan, 0.4); noise(0.7, { c: 3600, to: 200, v: 0.9, d }); for (const f of [180, 340, 612, 1100]) tone(f * r, 0.7, { type: 'sawtooth', to: f * 0.8, v: 0.07, d }); tone(70, 0.4, { to: 30, v: 1, d }); break; }
    case 'pipebreak': { const d = out(pan, 0.4); for (const f of [700, 1420, 2210]) tone(f, 0.5, { type: 'triangle', to: f * 0.7, v: 0.13, d }); break; }
    case 'engine': { const d = out(pan, 0.2); for (const k of [1, 1.5, 2.02]) tone(82 * k, 1.5, { type: 'sawtooth', to: 150 * k, v: 0.12, a: 0.4, d }); break; }
    case 'warn': tone(990, 0.12, { type: 'triangle', v: 0.1, d: out(pan, 0.3) }); break;
    case 'warnRed': { const d = out(pan, 0.4); tone(1480, 0.3, { type: 'triangle', to: 1240, v: 0.2, d }); tone(740, 0.3, { type: 'triangle', to: 620, v: 0.14, d }); break; }
    case 'dizzy': tone(620, 0.4, { type: 'triangle', to: 380, v: 0.1, d: out(pan, 0.3) }); break;
    case 'fury': { const d = out(pan, 0.5); noise(0.5, { type: 'bandpass', c: 240, to: 2800, q: 1, v: 0.6, a: 0.12, d }); tone(55, 0.6, { type: 'sawtooth', to: 220, v: 0.22, d }); voice(180, 0.45, 0.55, d, 820); break; }
    case 'roar': { const d = out(pan, 0.6); voice(74, 1.1, 1.1, d, 480); voice(59, 1.1, 0.8, d, 360); noise(0.9, { c: 600, v: 0.35, a: 0.1, d }); break; }
    case 'pickup': [659, 880, 1318].forEach((f, i) => tone(f, 0.22, { type: 'triangle', v: 0.16, at: t + i * 0.055, d: out(pan, 0.3) })); break;
    case 'go': tone(740, 0.09, { type: 'triangle', v: 0.18, d: out(0, 0.2) }); tone(988, 0.16, { type: 'triangle', v: 0.18, at: t + 0.09, d: out(0, 0.2) }); break;
    case 'ui': tone(520, 0.06, { type: 'triangle', v: 0.13 }); break;
    case 'boss': { const d = out(0, 0.8); for (const f of [55, 82.4, 110, 164.8]) tone(f, 1.8, { type: 'sawtooth', v: 0.13, d }); noise(1.3, { c: 300, v: 0.5, d }); break; }
    case 'midnight': { const d = out(0, 0.9); for (let i = 0; i < 12; i++) for (const [q, v, l] of [[0.5, 0.05, 2.2], [1, 0.09, 1.8], [1.19, 0.05, 1.2], [1.5, 0.03, 0.9], [2, 0.05, 0.8], [2.74, 0.02, 0.4]]) tone(233 * q, l, { v, at: t + 0.1 + i * 0.9, d }); break; }
    case 'respawn': [392, 523, 784].forEach((f, i) => tone(f, 0.4, { v: 0.16, at: t + i * 0.09, d: out(0, 0.6) })); break;
    case 'clear': [[392, 494, 587], [440, 554, 659], [523, 659, 784]].forEach((c, i) => c.forEach((f) => tone(f, i === 2 ? 1.5 : 0.3, { type: 'sawtooth', v: 0.075, at: t + i * 0.26, d: out(0, 0.6) }))); break;
    case 'gameover': [[220, 261, 330], [196, 233, 294], [165, 196, 247]].forEach((c, i) => c.forEach((f) => tone(f, 0.9, { type: 'triangle', v: 0.15, at: t + i * 0.5, d: out(0, 0.7) }))); break;
    case 'win': [[262, 330, 392], [294, 370, 440], [349, 440, 523], [392, 494, 587, 784]].forEach((c, i) => c.forEach((f) => tone(f, i === 3 ? 2.4 : 0.45, { type: 'sawtooth', v: 0.07, at: t + i * 0.34, d: out(0, 0.7) }))); break;
  }
}
function bump(k: number) { const t = ctx!.currentTime; duck.gain.cancelScheduledValues(t); duck.gain.setValueAtTime(1 - k * 0.6, t); duck.gain.linearRampToValueAtTime(1, t + 0.3); }

// ── hudba: šestnáctinový sekvencer, vrstvy přibývají s napětím ──
interface Song { bpm: number; root: number; chords: number[][]; bass: string; kick: string; snare: string; hat: string; lead: (number | null)[]; cut: number }
const SONGS: Song[] = [
  { bpm: 104, root: 55, chords: [[0, 3, 7, 10], [-4, 0, 3, 7], [-2, 2, 5, 9], [-5, -1, 2, 7]], bass: 'x..x..x.x..x.xx.', kick: 'x.....x.x..x....', snare: '....x.......x..x', hat: 'x.xxx.x.x.xxx.xx', lead: [12, null, null, 15, null, 14, null, null, 10, null, null, 7, null, null, 10, null], cut: 900 },
  { bpm: 116, root: 49, chords: [[0, 3, 7, 14], [5, 8, 12, 15], [-2, 3, 5, 10], [-4, 0, 3, 8]], bass: 'x.xx.xx.x.xx.x.x', kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...xx', lead: [null, null, 19, null, 17, null, 15, null, null, null, 14, null, 15, null, 10, null], cut: 1100 },
  { bpm: 98, root: 58, chords: [[0, 4, 7, 10], [5, 9, 12, 15], [-2, 2, 5, 8], [0, 3, 7, 10]], bass: 'x..xx...x..x.xx.', kick: 'x..x....x.x.....', snare: '....x..x....x...', hat: 'xxxxx.xxxxxxx.xx', lead: [12, null, 15, 16, null, null, 19, null, null, 17, null, 15, null, 12, null, null], cut: 1300 },
  { bpm: 126, root: 52, chords: [[0, 3, 7, 12], [1, 5, 8, 12], [-4, 0, 3, 8], [-1, 3, 6, 11]], bass: 'xxxxxxxxxxxxxxxx', kick: 'x..x..x.x..x..x.', snare: '....x.......x.x.', hat: 'x.x.x.x.x.x.x.xx', lead: [12, null, null, 13, null, null, 15, null, 19, null, 18, null, 15, null, 13, null], cut: 1500 },
  // orloj: tikající hi-hat a melodie jako zvonkohra
  { bpm: 120, root: 53, chords: [[0, 3, 7, 12], [-4, 0, 3, 8], [-7, -4, 0, 5], [-5, -1, 2, 7]], bass: 'x...x.x.x...x.xx', kick: 'x...x...x...x..x', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.x.', lead: [24, null, 19, null, 15, null, 19, null, 20, null, 19, null, 14, null, 15, null], cut: 1200 },
];
let song: Song | null = null, step = 0, nextT = 0, timer: number | null = null, heat = 0;
export const setHeat = (h: number) => { heat = h; };
const hz = (r: number, s: number) => r * 2 ** (s / 12);
function synth(f: number, t: number, dur: number, v: number, cut: number, type: OscillatorType, d: AudioNode, det = 7) {
  const g = ctx!.createGain(), lp = ctx!.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 5; lp.frequency.setValueAtTime(cut * 2.2, t); lp.frequency.exponentialRampToValueAtTime(cut * 0.5, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.008); g.gain.setValueAtTime(v, t + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); lp.connect(g).connect(d);
  for (const e of [-det, det]) { const o = ctx!.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = e; o.connect(lp); o.start(t); o.stop(t + dur + 0.02); }
}
function schedule() {
  if (!ctx || !song) return;
  const d = 60 / song.bpm / 4;
  while (nextT < ctx.currentTime + 0.16) {
    const i = step % 16, bar = Math.floor(step / 16), c = song.chords[bar % 4], t = nextT + (i % 2 ? d * 0.12 : 0);
    if (song.kick[i] === 'x') { tone(150, 0.17, { to: 42, v: 1, at: t, d: music }); noise(0.012, { type: 'highpass', c: 3000, v: 0.25, at: t, d: music }); }
    if (song.snare[i] === 'x') { noise(0.17, { type: 'bandpass', c: 1900, q: 0.6, v: 0.62, at: t, d: music }); tone(210, 0.09, { type: 'triangle', to: 150, v: 0.4, at: t, d: music }); }
    if (song.hat[i] === 'x' && (heat > 0 || i % 2 === 0)) noise(i % 4 === 2 ? 0.08 : 0.028, { type: 'highpass', c: 8200, v: i % 4 ? 0.1 : 0.17, at: t, d: music });
    if (song.bass[i] === 'x') synth(hz(song.root, c[0]), t, d * 1.25, 0.34, song.cut * (heat > 1 ? 1.5 : 0.8), 'sawtooth', music, 5);
    if (i === 0) for (const n of c.slice(1)) synth(hz(song.root * 4, n), t, d * 15, 0.038, song.cut * 0.8, 'sawtooth', music, 11);
    if (heat > 0 && (i === 3 || i === 6 || i === 11)) for (const n of c.slice(1)) synth(hz(song.root * 4, n), t, d * 0.9, 0.06, song.cut * 2, 'square', music, 6);
    const l = song.lead[i]; if (l !== null && (heat > 1 || bar % 4 >= 2)) { synth(hz(song.root * 4, l), t, d * 2, heat > 1 ? 0.11 : 0.07, 2400, heat > 1 ? 'sawtooth' : 'triangle', music, 4); }
    nextT += d; step++;
  }
}
export function playMusic(i: number | null): void {
  if (!ctx) return;
  if (i === null) { song = null; if (timer !== null) { clearInterval(timer); timer = null; } return; }
  if (song === SONGS[i % SONGS.length] && timer !== null) return;
  song = SONGS[i % SONGS.length]; step = 0; nextT = ctx.currentTime + 0.06; timer ??= window.setInterval(schedule, 45);
}
export function pauseAudio(p: boolean): void { if (ctx) music.gain.setTargetAtTime(p ? 0.08 : 0.3, ctx.currentTime, 0.05); }
