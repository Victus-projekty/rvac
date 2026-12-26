// Vzhled postav: postava, oblečení, účes. Vlastní návrhy pro Rváče.
export type Fabric = 'cotton' | 'denim' | 'leather' | 'nylon' | 'wool';
export interface Look {
  height: number; // měřítko výšky
  bulk: number; // svaly a šířka (1 = běžná)
  belly: number; // 0..1
  skin: string; hair: string;
  hairStyle: 'crop' | 'messy' | 'bald' | 'mohawk' | 'cap' | 'pony' | 'helmet' | 'beanie' | 'captain' | 'slick';
  beard?: 'full' | 'stubble' | 'moustache' | 'goatee';
  glasses?: boolean;
  top: 'bomber' | 'hoodie' | 'tank' | 'biker' | 'track' | 'coat' | 'apron' | 'vest';
  topColor: string; topFabric: Fabric; trim: string; under: string;
  pants: string; pantsFabric: Fabric; stripe?: string;
  shoes: string; sole: string;
  wraps?: string; // bandáže nebo rukavice
  tattoo?: number; // 1 pravá, 2 obě ruce
  emblem?: string; // znak na zádech nebo na hrudi (hero / barva)
  shoeCap?: string; shoeMark?: string; laces?: string;
}
export const LOOKS: Record<string, Look> = {
  hero: { height: 1, bulk: 1.04, belly: 0, skin: '#c98d68', hair: '#2c1b10', hairStyle: 'messy', beard: 'stubble', top: 'bomber', topColor: '#1f4f7d', topFabric: 'nylon', trim: '#e08a2e', under: '#e4e0d6', pants: '#23262e', pantsFabric: 'denim', shoes: '#e9e6df', sole: '#f6f4ee', wraps: '#ece6d8', emblem: 'hero', shoeCap: '#d9d3c4', shoeMark: '#d9772a', laces: '#23303c' },
  thug: { height: 0.99, bulk: 1, belly: 0.1, skin: '#c08865', hair: '#1b1512', hairStyle: 'cap', beard: 'stubble', top: 'hoodie', topColor: '#6b2424', topFabric: 'cotton', trim: '#1c1c20', under: '#222', pants: '#2b2f36', pantsFabric: 'cotton', stripe: '#d8d8d8', shoes: '#22242a', sole: '#d8d4ca', emblem: '#d3cdbf', shoeMark: '#a33030' },
  pipe: { height: 1.02, bulk: 0.96, belly: 0, skin: '#b57d58', hair: '#6d3f1c', hairStyle: 'pony', beard: 'goatee', top: 'vest', topColor: '#5a4327', topFabric: 'leather', trim: '#8c8c90', under: '#8b8578', pants: '#3e5068', pantsFabric: 'denim', shoes: '#2a1d14', sole: '#14100c', wraps: '#1c1a19', tattoo: 2, laces: '#7a5a30' },
  brute: { height: 1.1, bulk: 1.42, belly: 0.5, skin: '#c98f6c', hair: '#151515', hairStyle: 'bald', beard: 'full', top: 'tank', topColor: '#26282c', topFabric: 'cotton', trim: '#c98a1c', under: '#222', pants: '#4b4433', pantsFabric: 'cotton', shoes: '#17171a', sole: '#0c0c0d', wraps: '#7a1f1f', tattoo: 2, emblem: '#c98a1c', laces: '#8c2a2a' },
  biker: { height: 1, bulk: 1.03, belly: 0, skin: '#c48a66', hair: '#222', hairStyle: 'helmet', top: 'biker', topColor: '#1b1b1f', topFabric: 'leather', trim: '#e2b71a', under: '#333', pants: '#27355c', pantsFabric: 'denim', shoes: '#141414', sole: '#0c0c0c', wraps: '#141416', emblem: '#e2b71a', laces: '#2a2a2a' },
  fast: { height: 0.96, bulk: 0.88, belly: 0, skin: '#d6a27d', hair: '#d9b33c', hairStyle: 'mohawk', top: 'track', topColor: '#1f7a55', topFabric: 'nylon', trim: '#eef0ea', under: '#eee', pants: '#1c6a4a', pantsFabric: 'nylon', stripe: '#eef0ea', shoes: '#c42a24', sole: '#f0eee8', emblem: '#eef0ea', shoeMark: '#f4f2ea' },
  boss1: { height: 1.1, bulk: 1.38, belly: 0.75, skin: '#bd8460', hair: '#4a2a14', hairStyle: 'crop', beard: 'moustache', top: 'vest', topColor: '#1e3a3a', topFabric: 'nylon', trim: '#e0a020', under: '#d9cfc0', pants: '#26262a', pantsFabric: 'cotton', shoes: '#151515', sole: '#0c0c0c', wraps: '#33291c', tattoo: 1, laces: '#d08a20' },
  boss2: { height: 1.08, bulk: 1.2, belly: 0, skin: '#b87a54', hair: '#8d8a84', hairStyle: 'beanie', beard: 'full', top: 'coat', topColor: '#262b2c', topFabric: 'wool', trim: '#c9561c', under: '#7d8a8c', pants: '#4a5240', pantsFabric: 'cotton', shoes: '#3a2a18', sole: '#0f0c09', wraps: '#8a7a58' },
  boss3: { height: 1.16, bulk: 1.5, belly: 1, skin: '#d59a78', hair: '#8a3517', hairStyle: 'bald', beard: 'moustache', top: 'apron', topColor: '#e6e0d4', topFabric: 'cotton', trim: '#8d1f1f', under: '#3e5f7c', pants: '#2e3038', pantsFabric: 'cotton', shoes: '#e4e0d8', sole: '#c8c2b6', tattoo: 1, laces: '#c0b8a8' },
  boss5: { height: 1.12, bulk: 1.12, belly: 0.25, skin: '#d2a07c', hair: '#c9c4ba', hairStyle: 'slick', beard: 'moustache', glasses: true, top: 'vest', topColor: '#4a3518', topFabric: 'leather', trim: '#d0a03c', under: '#e2dcc8', pants: '#2b2f3a', pantsFabric: 'wool', shoes: '#2a1a12', sole: '#120c08', wraps: '#5a3a1e', laces: '#b08a34' },
  boss4: { height: 1.09, bulk: 1.14, belly: 0, skin: '#c9946f', hair: '#0f0e10', hairStyle: 'slick', beard: 'goatee', glasses: true, top: 'coat', topColor: '#3a1330', topFabric: 'wool', trim: '#c79a3c', under: '#141216', pants: '#131216', pantsFabric: 'wool', shoes: '#1c1310', sole: '#b08a34', wraps: '#0f0d10', laces: '#1c1310', shoeMark: '#b08a34' },
};
