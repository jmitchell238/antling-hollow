export type UpgradeId = 'carry' | 'speed' | 'dig' | 'hatch' | 'nest' | 'guard' | 'pantry';

export interface Cost { food: number; pebbles: number }

export const UPGRADES: Record<UpgradeId, { name: string; costs: Cost[] }> = {
  carry: { name: 'Carry more', costs: [{ food: 12, pebbles: 0 }, { food: 30, pebbles: 0 }, { food: 60, pebbles: 4 }, { food: 110, pebbles: 10 }] },
  speed: { name: 'Faster legs', costs: [{ food: 15, pebbles: 0 }, { food: 30, pebbles: 0 }, { food: 55, pebbles: 3 }, { food: 90, pebbles: 8 }, { food: 140, pebbles: 15 }] },
  dig: { name: 'Stronger digging', costs: [{ food: 10, pebbles: 0 }, { food: 30, pebbles: 2 }, { food: 60, pebbles: 6 }, { food: 100, pebbles: 12 }, { food: 160, pebbles: 20 }] },
  hatch: { name: 'Quicker hatching', costs: [{ food: 20, pebbles: 0 }, { food: 45, pebbles: 0 }, { food: 80, pebbles: 5 }, { food: 120, pebbles: 10 }, { food: 180, pebbles: 18 }] },
  nest: { name: 'Bigger nest', costs: [{ food: 20, pebbles: 0 }, { food: 50, pebbles: 0 }, { food: 90, pebbles: 6 }, { food: 140, pebbles: 14 }, { food: 220, pebbles: 25 }] },
  guard: { name: 'Brave shell', costs: [{ food: 25, pebbles: 0 }, { food: 50, pebbles: 5 }, { food: 100, pebbles: 12 }, { food: 160, pebbles: 20 }] },
  pantry: { name: 'Bigger pantry', costs: [{ food: 40, pebbles: 0 }, { food: 120, pebbles: 4 }, { food: 220, pebbles: 12 }, { food: 350, pebbles: 25 }] },
};

export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];

export type Levels = Record<UpgradeId, number>;

export const stats = (u: Levels) => ({
  carry: 3 + u.carry,
  speed: 3.6 + 0.35 * u.speed,
  digPerSecond: 3 + 1.4 * u.dig,
  hatchSeconds: 20 - 2.6 * u.hatch,
  maxHelpers: 4 + 3 * u.nest,
  hearts: 3 + u.guard,
  nudge: 2 + u.guard,
  pantryMax: 150 + 150 * u.pantry,
});

export const nextCost = (u: Levels, id: UpgradeId): Cost | null => UPGRADES[id].costs[u[id]] ?? null;
