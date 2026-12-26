// Protivníci, čtvrti a jejich vlny.
import type { MoveId } from './moves.ts';
import type { Loose } from './things.ts';

export type EnemyKind = 'thug' | 'pipe' | 'brute' | 'biker' | 'fast' | 'boss1' | 'boss2' | 'boss3' | 'boss4' | 'boss5';
export type Weapon = 'pipe' | 'bottle' | 'anchor' | 'cleaver' | 'cane' | 'hand';

export interface EnemyDef {
  name: string; title?: string;
  hp: number; walk: number;
  combos: MoveId[][]; // sekvence, ze kterých vybírá
  phase2?: MoveId[][]; // bossové pod polovinou zdraví
  cool: [number, number];
  guard: number; // jak často se kryje
  evade?: number; // jak často uskočí
  poise: number; // kolik snese, než se zapotácí
  heavy?: boolean; // nejde chytit
  ride?: boolean; boss?: boolean; weapon?: Weapon;
  scale: number; mass: number; score: number;
  drop?: 'pipe' | 'food' | 'coin';
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  thug: { name: 'Mikina', hp: 34, walk: 1.75, combos: [['eJab'], ['eJab', 'eCross'], ['eKick'], ['eJab', 'eCross', 'eKick']], cool: [50, 110], guard: 0.12, poise: 26, scale: 1, mass: 1, score: 100 },
  pipe: { name: 'Trubkař', hp: 40, walk: 1.6, combos: [['ePipe'], ['ePipeS', 'ePipe'], ['ePipeS']], cool: [70, 130], guard: 0.2, poise: 30, weapon: 'pipe', scale: 1.02, mass: 1, score: 150, drop: 'pipe' },
  brute: { name: 'Valibuk', hp: 88, walk: 1.25, combos: [['eHay'], ['eHead', 'eHay'], ['eSlam'], ['eJab', 'eHay']], cool: [70, 130], guard: 0.08, poise: 48, heavy: true, scale: 1.12, mass: 1.7, score: 300, drop: 'food' },
  biker: { name: 'Skútrista', hp: 34, walk: 1.8, combos: [['eCross', 'eKick'], ['eKick'], ['eHead']], cool: [50, 100], guard: 0.15, poise: 28, ride: true, scale: 1, mass: 1, score: 200 },
  fast: { name: 'Mrštík', hp: 30, walk: 2.5, combos: [['eFlurry'], ['eSlide'], ['eFly'], ['eJab', 'eKick']], cool: [40, 90], guard: 0, evade: 0.3, poise: 22, scale: 0.96, mass: 0.85, score: 180 },
  boss1: { name: 'Fousáč', title: 'pán Kamenice', hp: 230, walk: 1.5, combos: [['bCharge'], ['eJab', 'eCross', 'eHay'], ['eHay'], ['eHead', 'eHay']], phase2: [['bCharge'], ['eSlam', 'eHay'], ['eJab', 'eCross', 'eHay'], ['bCharge', 'eHay']], cool: [40, 85], guard: 0.15, poise: 70, heavy: true, boss: true, scale: 1.12, mass: 2, score: 2000 },
  boss2: { name: 'Kapitán Kotva', title: 'zakotvil na náměstí', hp: 270, walk: 1.6, combos: [['bAnchor'], ['bDrop'], ['eKick', 'bAnchor']], phase2: [['bAnchor', 'bDrop'], ['bDrop', 'bDrop'], ['eKick', 'bAnchor']], cool: [45, 85], guard: 0.12, poise: 80, heavy: true, boss: true, weapon: 'anchor', scale: 1.1, mass: 1.8, score: 3000 },
  boss3: { name: 'Řezník Bohouš', title: 'pravidla tržnice píše sekáčkem', hp: 330, walk: 1.35, combos: [['bCleave'], ['bThrow'], ['bBelly'], ['eHay']], phase2: [['bCleave', 'bBelly'], ['bThrow', 'bThrow'], ['eSlam', 'bCleave'], ['bBelly', 'eSlam']], cool: [40, 80], guard: 0.05, poise: 95, heavy: true, boss: true, weapon: 'cleaver', scale: 1.18, mass: 2.4, score: 4000 },
  boss5: { name: 'Hodinář', title: 'chodí na vteřinu přesně', hp: 300, walk: 1.7, combos: [['bThrust'], ['bAnchor'], ['bCane'], ['eKick', 'bThrust']], phase2: [['bAnchor', 'bThrust'], ['bDrop', 'bThrust'], ['bCane'], ['bDrop', 'bAnchor']], cool: [42, 82], guard: 0.18, poise: 80, heavy: true, boss: true, weapon: 'hand', scale: 1.08, mass: 1.7, score: 3500 },
  boss4: { name: 'Baron', title: 'komu patří město', hp: 390, walk: 2.1, combos: [['bCane'], ['bThrust'], ['bDash'], ['bCane', 'bThrust']], phase2: [['bDash', 'bDash'], ['bCane', 'bThrust', 'bDash'], ['bDash', 'bThrust'], ['bCane', 'bCane']], cool: [28, 62], guard: 0.3, evade: 0.15, poise: 75, heavy: true, boss: true, weapon: 'cane', scale: 1.1, mass: 1.4, score: 10000 },
};

export interface Spawn { k: EnemyKind; side: 'L' | 'R'; delay: number }
export interface Wave { at: number; spawns: Spawn[] }
export type PropKind = 'bin' | 'crate' | 'barrel';
export type PickupKind = 'food' | 'pipe' | 'coin';
export interface PropDef { x: number; z: number; kind: PropKind; drop: PickupKind | null }
export interface LooseDef { kind: Loose; x: number; y: number; z: number; r?: number }
export type Theme = 'kamenice' | 'hronov' | 'orloj' | 'station' | 'docks' | 'market' | 'roof';
/** Kde místo barelů stojí pivní sudy. */
export const KEGS = new Set<Theme>(['kamenice', 'hronov', 'orloj']);
/** rank = obtížnost (síla ran a kolik soupeřů útočí naráz), nezávislá na pořadí; song = číslo skladby. */
export interface Stage { name: string; sub: string; theme: Theme; rank: number; song: number; length: number; waves: Wave[]; props: PropDef[]; loose: LooseDef[] }

// "2thug R, pipe L@60" = dva Mikiny zprava, pak Trubkař zleva o 60 snímků později
function wave(at: number, spec: string): Wave {
  const spawns: Spawn[] = [];
  let delay = 0;
  for (const part of spec.split(',').map((s) => s.trim())) {
    const q = /^(\d*)([a-z0-9]+) ([LR])(?:@(\d+))?$/.exec(part);
    if (!q) throw new Error('Špatný zápis vlny: ' + part);
    if (q[4]) delay += Number(q[4]);
    for (let i = 0; i < (q[1] ? Number(q[1]) : 1); i++) {
      spawns.push({ k: q[2] as EnemyKind, side: q[3] as 'L' | 'R', delay });
      delay += 25;
    }
  }
  return { at, spawns };
}
const P = (s: string): PropDef[] => s.split(',').map((e) => {
  const [kind, x, z, drop] = e.trim().split(' ');
  return { kind: kind as PropKind, x: Number(x), z: Number(z), drop: drop ? (drop as PickupKind) : null };
});

// "chair 14 .5" = židle na zemi; stoh() naskládá věci na sebe ke zdi
const I = (s: string): LooseDef[] => s.split(',').map((e) => { const [kind, x, z, y, r] = e.trim().split(' '); return { kind: kind as Loose, x: Number(x), z: Number(z), y: Number(y ?? 0.25), r: r ? Number(r) : undefined }; });
const boxes = (xs: number[]) => xs.flatMap((x) => I(`box ${x} -1.95 .2, box ${x + 0.45} -1.85 .2, box ${x + 0.2} -1.9 .62`));

export const STAGES: Stage[] = [
  { name: 'Kamenice', sub: 'Náchod, večer po zavíračce', theme: 'kamenice', rank: 0, song: 0, length: 64,
    waves: [wave(8, '2thug R'), wave(20, 'thug L, 2thug R@40'), wave(34, 'pipe R, thug L, thug R@120'), wave(52, 'boss1 R, thug L@420, thug R@420')],
    props: P('bin 12.5 -1.5 coin, crate 15 -1.3, crate 15.7 -1.6 food, bin 25.4 1.3 coin, barrel 28.8 -1.2, bin 40.5 -1.5 food, crate 41.8 1.4 food, barrel 46.2 -1.2, barrel 56.3 -1.3'),
    loose: [...boxes([11, 34.6]), ...I('box 11.2 -1.88 1, pot 21.5 1.5, pot 22.3 1.55, pot 50 1.5, bottle 7.2 -.9, bottle 9.6 1.1, bag 6.2 -1.6, bottle 17.4 .9, chair 26.2 -1.6, bottle 31 -1.2, bag 37.4 1.3, chair 29.9 -1.6 .45 2, bottle 45 -.8, bottle 52 1.2, chair 47 -1.6')] },
  { name: 'Hronov', sub: 'Náměstí, večer před představením', theme: 'hronov', rank: 1, song: 1, length: 64,
    waves: [wave(8.5, 'biker R, thug L@80'), wave(19, '2fast R, thug L@60'), wave(30, 'biker L, biker R@90, pipe R@60'), wave(41, '2thug L, brute R@80'), wave(54, 'boss2 R, fast L@480, thug R@200')],
    props: P('barrel 13 1.2 food, barrel 14 -1.4, crate 15 -1.5, crate 24 -1.4 pipe, crate 24.8 -1.2, barrel 26 0.9 coin, barrel 35 1.3 coin, crate 36 -1.5 food, barrel 37 -0.8, crate 46 -1.3 food, crate 46.8 -1.5 pipe, barrel 47.5 1.1, barrel 57.5 -1.3, crate 51 -1.6 food'),
    loose: [...boxes([21.5, 43]), ...[10, 28, 33, 49.6].flatMap((x) => I(`chair ${x} -1.7 .45, chair ${x + 0.8} -1.6 .45 2.4, pot ${x + 0.4} -1.9 .2`)), ...I('bottle 7.4 .8, pot 9 -1.3, bottle 18 -1, pot 20.4 1.3, bag 18.6 1.2, bottle 29.4 .9, pot 31.6 -1.4, bottle 40 -.9, chair 42.6 1.3 .45 1.2, bottle 52.6 1.1, pot 55.4 -1.2, bag 56 1.2')] },
  { name: 'Orloj', sub: 'Olomouc, Horní náměstí, za pět dvanáct', theme: 'orloj', rank: 1.5, song: 4, length: 64,
    waves: [wave(8.5, '2thug R, pipe L@60'), wave(19, 'fast L, 2fast R@50'), wave(30, 'brute R, thug L@60, thug R@100'), wave(41, 'biker R, biker L@80, pipe R@60, fast L@60'), wave(55, 'boss5 R, thug L@420, fast R@240')],
    props: P('barrel 12.6 -1.4 food, barrel 13.4 1.2, crate 14.8 -1.6, bin 24.2 -1.5 coin, crate 25 1.3 food, crate 25.8 -1.4 pipe, barrel 34.4 1.2 coin, bin 36 -1.5 food, barrel 37 -0.9, crate 45.6 1.3 food, crate 46.4 1.1 pipe, bin 48.2 -1.5 food, barrel 51.4 1.3, crate 58.6 -1.5 food'),
    loose: [...boxes([9.6, 22.8, 47]), ...[11.4, 15.4, 33, 39.8].flatMap((x) => I(`chair ${x} -1.7 .45, chair ${x + 0.8} -1.6 .45 2.4`)), ...I('bottle 7.2 .9, pot 8 -1.5, bottle 14 -1, pot 19.8 -1.6, pot 20.6 -1.7, bottle 21 1.1, bag 27.4 1.3, bottle 30.6 -1, pot 32 1.4, bottle 38.6 1, bag 43.4 -1.6, chair 42 1.3 .45 1.2, bottle 49.8 -1, pot 53.4 1.5, bottle 56.4 1.2, bag 60 1.3')] },
  { name: 'Tržnice', sub: 'Zavírá se, ale obchod jde dál', theme: 'market', rank: 2, song: 2, length: 62,
    waves: [wave(8.5, '2thug R, fast L@60'), wave(19, 'brute R, pipe L@60'), wave(30, '2fast L, 2thug R@40'), wave(41, 'brute L, pipe R@60, thug R@120'), wave(54, 'boss3 R, thug L@420, pipe R@300')],
    props: P('crate 13 -1.4 food, crate 13.8 -1.6, crate 13.4 1.4 coin, bin 24 -1.5 coin, crate 25 1.3 food, crate 25.8 1.1, barrel 35 -1.2, crate 36 -1.5 food, crate 36.6 1.4 pipe, crate 46 1.2 pipe, crate 47 -1.5 food, crate 47.7 -1.4, barrel 50.5 1.3, crate 58 -1.5 food'),
    loose: [...boxes([9.2, 24.6, 36.6, 51.5]), ...[16.5, 32, 44, 56].flatMap((x) => I(`chair ${x} -1.7 .45, chair ${x + 0.9} -1.6 .45 2.4, pot ${x + 0.46} -1.9 .2`)), ...[9.2, 24.6, 36.6, 51.5].flatMap((x) => I(`bag ${x - 0.5} -1.8`)), ...I('chair 7.6 -1.5 .45, bottle 10.4 1.1, pot 19.6 -1.6, bottle 20.6 1, pot 29.2 1.4, bottle 40.4 -1, chair 42 1.4 .45 1.2, pot 53 -1.5, bottle 54.6 1.1')] },
  { name: 'Střechy', sub: 'Svítá. Baron čeká nahoře.', theme: 'roof', rank: 3, song: 3, length: 60,
    waves: [wave(8.5, '2fast R, thug L@40'), wave(19, 'brute L, pipe R, fast R@80'), wave(30, '2thug L, 2fast R@60, pipe L@120'), wave(41, 'brute R, fast L@100, pipe L@60, biker R@60'), wave(52, 'boss4 R, fast L@560, thug R@200')],
    props: P('barrel 13 1.2 food, crate 14 -1.5, crate 24 -1.4 pipe, crate 24.8 1.3 food, barrel 26 -0.8, barrel 35 1.2 food, crate 36 -1.4 coin, barrel 36.8 0.6, crate 46 -1.4 food, crate 46.7 -1.5 food, barrel 47.5 1.2, crate 56.5 -1.5 food'),
    loose: [...boxes([20, 34.6, 50.6]), ...[10.6, 23, 39.4, 46.6].flatMap((x) => I(`pot ${x} -1.85 .2, pot ${x + 0.45} -1.9 .2`)), ...[16.4, 30.6, 54.4].flatMap((x) => I(`chair ${x} -1.65 .45, bottle ${x + 0.5} -1.5 .15, bottle ${x + 0.65} -1.6 .15`)), ...I('chair 7.8 1.3 .45 .8, bottle 9.4 -1, bottle 20 1.2, chair 29 1.3 .45 2, pot 41.8 1.3, bottle 42.4 -1.1, chair 51.4 1.3 .45, pot 53 1.4')] },
];
