// Věci, které jde na ulici sebrat, praštit s nimi nebo je hodit.
export type Loose = 'bottle' | 'chair' | 'tyre' | 'cone' | 'box' | 'pot' | 'bag' | 'buoy';
export type Big = Exclude<Loose, 'bottle'> | 'crate' | 'barrel' | 'bin';
export type Thing = Loose | Big | 'pipe';
export interface ThingDef {
  name: string;
  hit: number; // síla rány s věcí v ruce
  throwDmg: number;
  hp: number; // kolik ran vydrží
  speed: number; // jak rychle letí
  heavy?: boolean; // s tímhle se neběhá
  over?: boolean; // nosí se nad hlavou
  h: number; // půlka výšky
  w: number; // jak daleko od sebe drží ruce (půlka)
  brk?: number; // druh trosek; bez něj se nerozbije
}
export const THINGS: Record<Thing, ThingDef> = {
  pipe: { name: 'TRUBKA', hit: 11, throwDmg: 14, hp: 9, speed: 11, h: 0.03, w: 0.1 },
  bottle: { name: 'LÁHEV', hit: 12, throwDmg: 12, hp: 1, speed: 11, h: 0.13, w: 0.1, brk: 7 },
  chair: { name: 'ŽIDLE', hit: 14, throwDmg: 16, hp: 3, speed: 8.5, h: 0.44, w: 0.21, brk: 4 },
  tyre: { name: 'PNEUMATIKA', hit: 12, throwDmg: 15, hp: 8, speed: 8, over: true, h: 0.09, w: 0.27 },
  cone: { name: 'KUŽEL', hit: 9, throwDmg: 9, hp: 6, speed: 9.5, h: 0.25, w: 0.13 },
  box: { name: 'KRABICE', hit: 8, throwDmg: 9, hp: 2, speed: 9, h: 0.19, w: 0.2, brk: 5 },
  pot: { name: 'KVĚTINÁČ', hit: 14, throwDmg: 15, hp: 1, speed: 9.5, h: 0.17, w: 0.15, brk: 6 },
  bag: { name: 'PYTEL', hit: 8, throwDmg: 10, hp: 6, speed: 8.5, h: 0.2, w: 0.18 },
  buoy: { name: 'BÓJE', hit: 9, throwDmg: 11, hp: 8, speed: 9.5, h: 0.17, w: 0.17 },
  crate: { name: 'BEDNA', hit: 16, throwDmg: 20, hp: 2, speed: 7.8, heavy: true, over: true, h: 0.3, w: 0.29, brk: 1 },
  barrel: { name: 'BAREL', hit: 18, throwDmg: 22, hp: 6, speed: 7.4, heavy: true, over: true, h: 0.4, w: 0.27, brk: 2 },
  bin: { name: 'POPELNICE', hit: 14, throwDmg: 18, hp: 3, speed: 7.8, heavy: true, over: true, h: 0.4, w: 0.25, brk: 3 },
};
