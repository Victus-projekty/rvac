// Rváč – zvuky a hudba, vše syntetizované přes Web Audio (vlastní motivy).

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let muted = localStorage.getItem('rvac.muted') === '1';

export function unlockAudio(): void {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return;
  }
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  musicBus = ctx.createGain();
  musicBus.gain.value = 0.32;
  musicBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export const isMuted = () => muted;

export function toggleMute(): boolean {
  muted = !muted;
  localStorage.setItem('rvac.muted', muted ? '1' : '0');
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

interface ToneOpts { type?: OscillatorType; vol?: number; slideTo?: number; at?: number; attack?: number; dest?: AudioNode }

function tone(freq: number, dur: number, o: ToneOpts = {}) {
  if (!ctx || !master) return;
  const t = o.at ?? ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = o.type ?? 'square';
  osc.frequency.setValueAtTime(freq, t);
  if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(o.slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.vol ?? 0.15, t + (o.attack ?? 0.004));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(o.dest ?? master);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function noise(dur: number, o: { cutoff?: number; vol?: number; at?: number; type?: BiquadFilterType; q?: number; sweepTo?: number; dest?: AudioNode } = {}) {
  if (!ctx || !master || !noiseBuf) return;
  const t = o.at ?? ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = o.type ?? 'lowpass';
  f.frequency.setValueAtTime(o.cutoff ?? 2000, t);
  if (o.sweepTo) f.frequency.exponentialRampToValueAtTime(o.sweepTo, t + dur);
  f.Q.value = o.q ?? 1;
  const g = ctx.createGain();
  g.gain.setValueAtTime(o.vol ?? 0.3, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(o.dest ?? master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.05);
}

export function sfx(name: string): void {
  if (!ctx) return;
  switch (name) {
    case 'hit':
      noise(0.07, { cutoff: 1800, vol: 0.45 });
      tone(160, 0.08, { type: 'sine', slideTo: 60, vol: 0.5 });
      break;
    case 'heavy':
      noise(0.14, { cutoff: 1100, vol: 0.6 });
      tone(120, 0.18, { type: 'sine', slideTo: 40, vol: 0.7 });
      break;
    case 'ouch':
      noise(0.09, { cutoff: 1400, vol: 0.45 });
      tone(260, 0.14, { type: 'sawtooth', slideTo: 140, vol: 0.12 });
      break;
    case 'whoosh':
      noise(0.12, { type: 'bandpass', cutoff: 600, sweepTo: 2600, q: 2, vol: 0.25 });
      break;
    case 'jump':
      tone(220, 0.12, { type: 'triangle', slideTo: 440, vol: 0.12 });
      break;
    case 'thud':
      noise(0.16, { cutoff: 400, vol: 0.6 });
      tone(80, 0.15, { type: 'sine', slideTo: 35, vol: 0.5 });
      break;
    case 'grab':
      tone(330, 0.06, { type: 'square', vol: 0.08 });
      break;
    case 'throw':
      noise(0.2, { type: 'bandpass', cutoff: 400, sweepTo: 1800, q: 1.5, vol: 0.3 });
      break;
    case 'ko':
      tone(392, 0.12, { type: 'square', vol: 0.08 });
      tone(294, 0.2, { type: 'square', vol: 0.08, at: ctx.currentTime + 0.1 });
      break;
    case 'bossko':
      for (let i = 0; i < 5; i++) noise(0.3, { cutoff: 900 - i * 120, vol: 0.4, at: ctx.currentTime + i * 0.12 });
      break;
    case 'wood':
      tone(180, 0.06, { type: 'triangle', vol: 0.2 });
      noise(0.05, { cutoff: 3000, vol: 0.15 });
      break;
    case 'break':
      for (let i = 0; i < 4; i++) noise(0.08, { cutoff: 2500, vol: 0.25, at: ctx.currentTime + i * 0.03 });
      break;
    case 'crash':
      noise(0.35, { cutoff: 3000, sweepTo: 300, vol: 0.5 });
      break;
    case 'engine':
      tone(70, 0.6, { type: 'sawtooth', slideTo: 140, vol: 0.08 });
      break;
    case 'pickup':
      [523, 659, 784].forEach((f, i) => tone(f, 0.1, { type: 'square', vol: 0.08, at: ctx!.currentTime + i * 0.06 }));
      break;
    case 'go':
      tone(660, 0.08, { type: 'square', vol: 0.08 });
      tone(880, 0.12, { type: 'square', vol: 0.08, at: ctx.currentTime + 0.1 });
      break;
    case 'boss':
      tone(110, 0.5, { type: 'sawtooth', vol: 0.12 });
      tone(116, 0.5, { type: 'sawtooth', vol: 0.12 });
      break;
    case 'respawn':
      [392, 523, 659].forEach((f, i) => tone(f, 0.12, { type: 'triangle', vol: 0.12, at: ctx!.currentTime + i * 0.08 }));
      break;
    case 'clear':
      [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.16, { type: 'square', vol: 0.09, at: ctx!.currentTime + i * 0.12 }));
      break;
    case 'gameover':
      [392, 349, 311, 262].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.15, at: ctx!.currentTime + i * 0.25 }));
      break;
    case 'win':
      [523, 523, 659, 784, 659, 784, 1046].forEach((f, i) => tone(f, 0.2, { type: 'square', vol: 0.09, at: ctx!.currentTime + i * 0.14 }));
      break;
  }
}

// ── hudba: jednoduchý krokový sekvencer ──────────────────────────
// Každá skladba: tempo, basová linka (půltóny od základu, null = pauza), základ v Hz, melodie.
interface Song { bpm: number; root: number; bass: (number | null)[]; lead: (number | null)[]; wave: OscillatorType }

const SONGS: Song[] = [
  // nádraží – temné, rovnoměrné
  { bpm: 128, root: 55, wave: 'square',
    bass: [0, 0, 12, 0, 0, 0, 10, 0, 0, 0, 12, 0, 3, 0, 5, 7],
    lead: [12, null, null, 15, null, null, 17, null, 15, null, 12, null, 10, null, 12, null] },
  // přístav – rychlejší, houpavé
  { bpm: 140, root: 49, wave: 'sawtooth',
    bass: [0, 12, 0, 12, 5, 17, 5, 17, 3, 15, 3, 15, 7, 19, 7, 19],
    lead: [19, null, 17, null, 15, null, null, null, 15, null, 12, null, 14, 15, null, null] },
  // tržnice – skákavé
  { bpm: 132, root: 62, wave: 'square',
    bass: [0, null, 0, 7, null, 7, 0, null, 5, null, 5, 12, null, 10, 7, null],
    lead: [12, 14, 15, null, 14, 12, null, null, 10, 12, 14, null, 12, null, 7, null] },
  // střechy – vyhrocené
  { bpm: 150, root: 58, wave: 'sawtooth',
    bass: [0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 6, 6, 5, 5],
    lead: [12, null, 13, null, 12, null, 18, 17, null, null, 13, null, 12, null, null, null] },
];

let song: Song | null = null;
let step = 0;
let nextT = 0;
let timer: number | null = null;

const hz = (root: number, semi: number) => root * Math.pow(2, semi / 12);

function schedule() {
  if (!ctx || !song || !musicBus) return;
  const dur = 60 / song.bpm / 2; // osminy
  while (nextT < ctx.currentTime + 0.15) {
    const i = step % 16;
    const b = song.bass[i];
    if (b !== null) tone(hz(song.root, b), dur * 0.9, { type: 'triangle', vol: 0.35, at: nextT, dest: musicBus });
    // melodie hraje jen v každém druhém taktu, ať to neomrzí
    const l = song.lead[i];
    if (l !== null && Math.floor(step / 16) % 2 === 1) tone(hz(song.root * 4, l), dur * 0.8, { type: song.wave, vol: 0.06, at: nextT, dest: musicBus });
    // bicí
    if (i % 4 === 0) tone(110, 0.12, { type: 'sine', slideTo: 40, vol: 0.55, at: nextT, dest: musicBus });
    if (i % 8 === 4) noise(0.1, { cutoff: 2400, vol: 0.28, at: nextT, dest: musicBus });
    noise(0.03, { type: 'highpass', cutoff: 7000, vol: i % 2 ? 0.06 : 0.11, at: nextT, dest: musicBus });
    nextT += dur;
    step++;
  }
}

export function playMusic(idx: number | null): void {
  if (!ctx) return;
  if (idx === null) { song = null; if (timer !== null) { clearInterval(timer); timer = null; } return; }
  if (song === SONGS[idx % SONGS.length] && timer !== null) return;
  song = SONGS[idx % SONGS.length];
  step = 0;
  nextT = ctx.currentTime + 0.05;
  if (timer === null) timer = window.setInterval(schedule, 50);
}
