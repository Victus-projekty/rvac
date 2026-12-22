// Rváč – postavy, nepřátelé a čtyři čtvrti (úrovně).

export interface Pal {
  skin: string;
  hair: string;
  top: string;
  sleeve: string; // barva rukávu; když je stejná jako kůže, postava má tílko
  pants: string;
  shoes: string;
  accent: string;
  hairStyle: 'short' | 'bald' | 'mohawk' | 'cap' | 'long' | 'helmet';
  beard?: boolean;
  belly?: boolean;
  glasses?: boolean;
}

export const HERO_PAL: Pal = {
  skin: '#e6b088', hair: '#5a3418', top: '#2d6db0', sleeve: '#2d6db0', pants: '#33323c',
  shoes: '#ecebe4', accent: '#f2f2f2', hairStyle: 'short',
};

export type EnemyKind =
  | 'thug' | 'pipe' | 'brute' | 'biker' | 'fast'
  | 'boss1' | 'boss2' | 'boss3' | 'boss4';

export interface EnemyDef {
  name: string;
  hp: number;
  speed: number;
  attacks: string[]; // klíče do ATTACKS
  range: number; // odstup, ze kterého útočí
  cool: [number, number]; // pauza mezi útoky (snímky)
  grab: boolean; // dá se chytit a přehodit
  jumpKick?: boolean;
  ride?: boolean;
  boss?: boolean;
  scale: number;
  score: number;
  drop?: 'pipe' | 'food' | 'coin';
  pal: Pal;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  thug: {
    name: 'Mikina', hp: 22, speed: 0.95, attacks: ['ePunch', 'ePunch', 'eKick'], range: 22, cool: [50, 100],
    grab: true, scale: 1, score: 100,
    pal: { skin: '#d9a07a', hair: '#1d1a17', top: '#5b5f66', sleeve: '#5b5f66', pants: '#22252b', shoes: '#111', accent: '#c33', hairStyle: 'cap' },
  },
  pipe: {
    name: 'Trubkař', hp: 26, speed: 0.85, attacks: ['ePipe'], range: 32, cool: [70, 120],
    grab: true, scale: 1, score: 150, drop: 'pipe',
    pal: { skin: '#c98d66', hair: '#7a4b22', top: '#8a5a2b', sleeve: '#c98d66', pants: '#3b4a5c', shoes: '#2a1d14', accent: '#999', hairStyle: 'long' },
  },
  brute: {
    name: 'Valibuk', hp: 46, speed: 0.6, attacks: ['heavy', 'ePunch'], range: 24, cool: [70, 120],
    grab: false, scale: 1.18, score: 250,
    pal: { skin: '#e2a982', hair: '#111', top: '#2b2b2b', sleeve: '#e2a982', pants: '#4a3b2e', shoes: '#111', accent: '#c90', hairStyle: 'bald', belly: true },
  },
  biker: {
    name: 'Skútrista', hp: 18, speed: 1, attacks: ['ePunch', 'eKick'], range: 24, cool: [50, 90],
    grab: true, ride: true, scale: 1, score: 150,
    pal: { skin: '#dba481', hair: '#222', top: '#1e1e22', sleeve: '#1e1e22', pants: '#2d3b6b', shoes: '#111', accent: '#e8c21c', hairStyle: 'helmet' },
  },
  fast: {
    name: 'Mrštík', hp: 20, speed: 1.35, attacks: ['eKick', 'ePunch'], range: 28, cool: [40, 80],
    grab: true, jumpKick: true, scale: 0.95, score: 150,
    pal: { skin: '#e8b996', hair: '#e1c15a', top: '#2f8a5a', sleeve: '#2f8a5a', pants: '#e8e2d2', shoes: '#c22', accent: '#fff', hairStyle: 'mohawk' },
  },
  boss1: {
    name: 'Fousáč', hp: 110, speed: 0.75, attacks: ['heavy', 'ePunch', 'ePunch'], range: 24, cool: [45, 90],
    grab: false, boss: true, scale: 1.25, score: 2000,
    pal: { skin: '#d8a07c', hair: '#4a2c16', top: '#6e2a2a', sleeve: '#6e2a2a', pants: '#232323', shoes: '#111', accent: '#ddd', hairStyle: 'short', beard: true, belly: true },
  },
  boss2: {
    name: 'Kapitán Kotva', hp: 130, speed: 1.15, attacks: ['eKick', 'ePunch', 'eKick'], range: 28, cool: [35, 70],
    grab: false, boss: true, jumpKick: true, scale: 1.15, score: 3000,
    pal: { skin: '#c88a62', hair: '#ddd', top: '#f0f0f0', sleeve: '#1f3a6b', pants: '#1f3a6b', shoes: '#111', accent: '#1f3a6b', hairStyle: 'cap', beard: true },
  },
  boss3: {
    name: 'Řezník Bohouš', hp: 165, speed: 0.7, attacks: ['heavy', 'ePipe', 'ePunch'], range: 28, cool: [40, 80],
    grab: false, boss: true, scale: 1.35, score: 4000,
    pal: { skin: '#eab08e', hair: '#9b3b1b', top: '#f2efe6', sleeve: '#eab08e', pants: '#3a3a44', shoes: '#111', accent: '#b8282b', hairStyle: 'bald', belly: true },
  },
  boss4: {
    name: 'Baron', hp: 220, speed: 1.15, attacks: ['eKick', 'heavy', 'ePunch', 'eKick'], range: 28, cool: [28, 60],
    grab: false, boss: true, jumpKick: true, scale: 1.22, score: 10000,
    pal: { skin: '#e0ad8a', hair: '#141414', top: '#4b1d5e', sleeve: '#4b1d5e', pants: '#151515', shoes: '#9a7b2a', accent: '#d9b44a', hairStyle: 'long', glasses: true },
  },
};

export interface Spawn { k: EnemyKind; side: 'L' | 'R'; delay: number }
export interface Wave { at: number; spawns: Spawn[] }
export interface PropDef { x: number; y: number; kind: 'bin' | 'crate' | 'barrel'; drop: 'food' | 'pipe' | 'coin' | null }

export type Theme = 'station' | 'docks' | 'market' | 'roof';

export interface Stage {
  name: string;
  sub: string;
  theme: Theme;
  length: number;
  waves: Wave[];
  props: PropDef[];
}

// Krátký zápis vlny: "2thug R, pipe L@60" = dva Mikiny zprava, pak Trubkař zleva se zpožděním 60 snímků.
function wave(at: number, spec: string): Wave {
  const spawns: Spawn[] = [];
  let delay = 0;
  for (const part of spec.split(',').map((s) => s.trim())) {
    const m = /^(\d*)([a-z0-9]+) ([LR])(?:@(\d+))?$/.exec(part);
    if (!m) throw new Error('Špatný zápis vlny: ' + part);
    const n = m[1] ? Number(m[1]) : 1;
    if (m[4]) delay += Number(m[4]);
    for (let i = 0; i < n; i++) {
      spawns.push({ k: m[2] as EnemyKind, side: m[3] as 'L' | 'R', delay });
      delay += 25;
    }
  }
  return { at, spawns };
}

export const STAGES: Stage[] = [
  {
    name: 'Nádraží', sub: 'Půlnoc na posledním nástupišti', theme: 'station', length: 1500,
    waves: [
      wave(220, '2thug R'),
      wave(520, 'thug L, 2thug R@40'),
      wave(830, 'pipe R, thug L, thug R@120'),
      wave(1240, 'boss1 R, thug L@200, thug R@200'),
    ],
    props: [
      { x: 380, y: 196, kind: 'bin', drop: 'coin' },
      { x: 700, y: 238, kind: 'bin', drop: 'food' },
      { x: 1080, y: 200, kind: 'bin', drop: 'food' },
    ],
  },
  {
    name: 'Přístav', sub: 'Mezi kontejnery u řeky', theme: 'docks', length: 1900,
    waves: [
      wave(240, 'biker R, thug L@80'),
      wave(560, '2fast R, thug L@60'),
      wave(880, 'biker L, biker R@90, pipe R@60'),
      wave(1220, '2thug L, brute R@80'),
      wave(1620, 'boss2 R, fast L@180, biker R@180'),
    ],
    props: [
      { x: 420, y: 230, kind: 'barrel', drop: 'food' },
      { x: 760, y: 192, kind: 'crate', drop: 'pipe' },
      { x: 1100, y: 240, kind: 'barrel', drop: 'coin' },
      { x: 1450, y: 205, kind: 'crate', drop: 'food' },
    ],
  },
  {
    name: 'Tržnice', sub: 'Zavírá se, ale obchod jde dál', theme: 'market', length: 1900,
    waves: [
      wave(240, '2thug R, fast L@60'),
      wave(560, 'brute R, pipe L@60'),
      wave(900, '2fast L, 2thug R@40'),
      wave(1240, 'brute L, brute R@60, pipe R@120'),
      wave(1620, 'boss3 R, thug L@160, pipe R@200'),
    ],
    props: [
      { x: 400, y: 200, kind: 'crate', drop: 'food' },
      { x: 780, y: 236, kind: 'crate', drop: 'coin' },
      { x: 1120, y: 198, kind: 'crate', drop: 'food' },
      { x: 1500, y: 232, kind: 'crate', drop: 'pipe' },
    ],
  },
  {
    name: 'Střechy', sub: 'Svítá. Baron čeká nahoře.', theme: 'roof', length: 1800,
    waves: [
      wave(240, '2fast R, thug L@40'),
      wave(560, 'brute L, pipe R, fast R@80'),
      wave(900, '2thug L, 2fast R@60, brute L@120'),
      wave(1240, 'pipe L, brute R, fast L@100, fast R@60'),
      wave(1520, 'boss4 R, fast L@260, thug R@260'),
    ],
    props: [
      { x: 420, y: 230, kind: 'barrel', drop: 'food' },
      { x: 800, y: 196, kind: 'crate', drop: 'pipe' },
      { x: 1160, y: 236, kind: 'barrel', drop: 'food' },
      { x: 1420, y: 200, kind: 'crate', drop: 'food' },
    ],
  },
];
