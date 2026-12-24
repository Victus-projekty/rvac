// Údery a kopy jako data. Časy jsou ve snímcích (60 za sekundu), vzdálenosti v metrech.
export type Limb = 'handL' | 'handR' | 'footL' | 'footR' | 'weapon' | 'body';
export interface Move {
  dur: number;
  hits: [number, number][]; // aktivní okna
  reach: number;
  arc: number; // kosinus poloviny úhlu zásahu (−1 = dokola)
  dmg: number;
  stun: number;
  push: number;
  pop?: number; // svislá rychlost: soupeř letí
  limb: Limb;
  at: 'head' | 'body' | 'legs';
  lunge: number; // o kolik se smí dotáhnout k cíli
  cancel: number; // od kdy jde navázat
  heavy?: boolean; // láme kryt
  unblock?: boolean; // nejde vykrýt (červený záblesk)
  low?: boolean; // dá se přeskočit
  armor?: boolean; // útok se nedá přerušit lehkou ranou
  air?: { vy: number; v: number }; // útok ve skoku
  dash?: [number, number, number]; // od, do, rychlost
  shock?: boolean; // ráz do země
  stop: number; // zastavení obrazu při zásahu
}
const m = (dur: number, hits: [number, number][], reach: number, dmg: number, o: Partial<Move>): Move => ({
  dur, hits, reach, dmg, arc: 0.45, stun: 20, push: 1.2, limb: 'handR', at: 'head', lunge: 0.5, cancel: dur - 6, stop: 4, ...o,
});

export const MOVES = {
  // ── Vojta ──
  jab: m(19, [[5, 7]], 1.02, 4, { limb: 'handL', stun: 20, push: 0.9, lunge: 1.1, cancel: 8, stop: 3 }),
  cross: m(23, [[6, 8]], 1.08, 5, { stun: 22, push: 1, lunge: 0.9, cancel: 11 }),
  hook: m(27, [[8, 10]], 1.02, 7, { limb: 'handL', stun: 28, push: 1.1, lunge: 0.8, cancel: 14, stop: 5 }),
  overhand: m(42, [[13, 16]], 1.15, 13, { stun: 40, push: 5.2, pop: 3.2, lunge: 1, heavy: true, stop: 9 }),
  kick: m(29, [[8, 11]], 1.3, 7, { limb: 'footR', at: 'body', stun: 24, push: 2.6, lunge: 1, cancel: 15, heavy: true, stop: 5 }),
  round: m(35, [[11, 14]], 1.32, 9, { limb: 'footL', stun: 30, push: 1.8, lunge: 0.9, cancel: 20, heavy: true, stop: 6, arc: 0.2 }),
  spin: m(50, [[18, 22]], 1.45, 15, { limb: 'footR', push: 6.6, pop: 3.4, lunge: 1, heavy: true, stop: 10, arc: -0.2 }),
  sweep: m(38, [[11, 15]], 1.35, 6, { limb: 'footR', at: 'legs', push: 1.2, pop: 1.9, lunge: 0.7, low: true, arc: -0.1, stop: 5 }),
  upper: m(42, [[9, 12]], 1.05, 9, { push: 0.7, pop: 6.3, lunge: 0.9, heavy: true, cancel: 24, stop: 8 }),
  side: m(43, [[13, 16]], 1.5, 16, { limb: 'footR', at: 'body', push: 8.5, pop: 2.6, lunge: 1.1, heavy: true, stop: 11 }),
  shoulder: m(38, [[4, 16]], 0.95, 10, { limb: 'body', at: 'body', push: 5.5, pop: 2.8, lunge: 0, dash: [0, 14, 6.4], heavy: true, stop: 8 }),
  flying: m(60, [[5, 40]], 1.15, 13, { limb: 'footR', at: 'body', push: 7, pop: 3, lunge: 0, air: { vy: 3.9, v: 7 }, heavy: true, stop: 9 }),
  airPunch: m(24, [[4, 12]], 1.1, 6, { stun: 26, push: 0.8, pop: 3.6, lunge: 0, stop: 5 }),
  airKick: m(60, [[5, 40]], 1.15, 10, { limb: 'footR', push: 4.5, pop: 2.2, lunge: 0, heavy: true, stop: 7 }),
  fury: m(66, [[13, 17], [25, 29], [40, 45]], 2.3, 11, { limb: 'footR', arc: -1, push: 3, stun: 40, pop: 2.6, lunge: 0, armor: true, heavy: true, stop: 7 }),
  pipeA: m(31, [[10, 14]], 1.62, 11, { limb: 'weapon', stun: 34, push: 2.2, lunge: 0.7, cancel: 18, heavy: true, stop: 7, arc: 0 }),
  pipeB: m(41, [[14, 18]], 1.68, 15, { limb: 'weapon', push: 6.5, pop: 3.6, lunge: 0.8, heavy: true, stop: 10, arc: 0 }),
  smash: m(44, [[15, 19]], 1.45, 14, { limb: 'body', push: 6, pop: 3.4, lunge: 0.8, heavy: true, stop: 9, arc: 0 }),
  // ── běžní nepřátelé ──
  eJab: m(46, [[23, 25]], 1.02, 5, { limb: 'handL', lunge: 0.6, stun: 18, cancel: 32 }),
  eCross: m(44, [[20, 23]], 1.08, 6, { lunge: 0.6, stun: 20, cancel: 32 }),
  eKick: m(56, [[29, 32]], 1.35, 8, { limb: 'footR', at: 'body', push: 2.8, lunge: 0.7, stun: 24, cancel: 44 }),
  eHay: m(76, [[41, 45]], 1.2, 14, { heavy: true, push: 5, pop: 2.8, lunge: 1, armor: true, stop: 9 }),
  eHead: m(52, [[27, 30]], 0.98, 9, { limb: 'body', push: 2, lunge: 0.8, stun: 34, armor: true, stop: 7 }),
  eSlam: m(98, [[52, 55]], 2.0, 15, { limb: 'body', arc: -1, at: 'legs', push: 3.4, pop: 4, lunge: 0.5, unblock: true, low: true, armor: true, shock: true, stop: 8 }),
  ePipe: m(66, [[34, 38]], 1.65, 11, { limb: 'weapon', heavy: true, stun: 30, push: 2, lunge: 0.5, stop: 7 }),
  ePipeS: m(60, [[31, 35]], 1.7, 10, { limb: 'weapon', stun: 28, push: 3, lunge: 0.5, arc: 0, at: 'body', stop: 6, cancel: 46 }),
  eSlide: m(58, [[19, 38]], 0.95, 8, { limb: 'footR', at: 'legs', low: true, push: 1.5, pop: 2, lunge: 0, dash: [18, 36, 6.6], stop: 6 }),
  eFly: m(70, [[26, 60]], 1.1, 10, { limb: 'footR', at: 'body', push: 5, pop: 2.6, lunge: 0, air: { vy: 3.9, v: 5.8 }, stop: 7 }),
  eFlurry: m(66, [[20, 21], [28, 29], [36, 37], [47, 49]], 1.05, 4, { stun: 16, push: 0.9, lunge: 0.7, stop: 3 }),
  // ── bossové ──
  bCharge: m(104, [[42, 88]], 0.95, 15, { limb: 'body', at: 'body', unblock: true, armor: true, push: 7, pop: 3.6, lunge: 0, dash: [40, 86, 6.8], stop: 11 }),
  bAnchor: m(92, [[43, 60]], 2.25, 14, { limb: 'weapon', arc: -1, at: 'body', heavy: true, armor: true, push: 5.5, pop: 3, lunge: 0.4, stop: 9 }),
  bDrop: m(96, [[50, 54]], 2.45, 17, { limb: 'weapon', arc: 0.2, at: 'legs', unblock: true, armor: true, push: 3, pop: 4.4, lunge: 0.6, shock: true, stop: 10 }),
  bCleave: m(88, [[27, 30], [44, 47], [65, 69]], 1.5, 8, { limb: 'weapon', push: 2, stun: 24, lunge: 0.9, armor: true, stop: 6 }),
  bThrow: m(66, [], 9, 11, { limb: 'weapon', lunge: 0, stop: 6 }),
  bBelly: m(70, [[34, 42]], 1.2, 13, { limb: 'body', at: 'body', heavy: true, armor: true, push: 8, pop: 3, lunge: 0, dash: [30, 42, 4.6], stop: 9 }),
  bCane: m(72, [[20, 22], [34, 36], [52, 55]], 1.55, 7, { limb: 'weapon', push: 1.6, stun: 22, lunge: 0.9, arc: 0.1, stop: 5 }),
  bThrust: m(58, [[28, 32]], 2.0, 14, { limb: 'weapon', at: 'body', heavy: true, push: 6, pop: 2.6, lunge: 1.1, arc: 0.8, stop: 9 }),
  bDash: m(72, [[30, 46]], 1.35, 15, { limb: 'weapon', at: 'body', unblock: true, armor: true, push: 5, pop: 4, lunge: 0, dash: [28, 46, 10.5], arc: -0.3, stop: 11 }),
} satisfies Record<string, Move>;
export type MoveId = keyof typeof MOVES;
export const move = (id: MoveId): Move => MOVES[id];
