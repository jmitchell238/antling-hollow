import { MAX_HELPERS } from './lands';

export type UpgradeId = 'carry' | 'speed' | 'dig' | 'hatch' | 'nest' | 'guard' | 'pantry'
  | 'juicy' | 'grab' | 'treasure' | 'growth' | 'shiny';

export interface Cost { food: number; pebbles: number }

/** `costs` are the first levels; after them the price keeps climbing, so no upgrade ever runs out. */
export interface UpgradeDef { name: string; costs: Cost[]; unlock: number }

const c = (food: number, pebbles = 0): Cost => ({ food, pebbles });

export const UPGRADES: Record<UpgradeId, UpgradeDef> = {
  carry: { name: 'Carry more', unlock: 0, costs: [c(12), c(30), c(60, 4), c(110, 10)] },
  speed: { name: 'Faster legs', unlock: 0, costs: [c(15), c(30), c(55, 3), c(90, 8), c(140, 15)] },
  dig: { name: 'Stronger digging', unlock: 0, costs: [c(10), c(30, 2), c(60, 6), c(100, 12), c(160, 20)] },
  hatch: { name: 'Quicker hatching', unlock: 0, costs: [c(20), c(45), c(80, 5), c(120, 10), c(180, 18)] },
  nest: { name: 'Bigger nest', unlock: 0, costs: [c(20), c(50), c(90, 6), c(140, 14), c(220, 25)] },
  guard: { name: 'Brave shell', unlock: 0, costs: [c(25), c(50, 5), c(100, 12), c(160, 20)] },
  pantry: { name: 'Bigger pantry', unlock: 0, costs: [c(40), c(120, 4), c(220, 12), c(350, 25)] },
  juicy: { name: 'Juicier food', unlock: 1, costs: [c(150, 15)] },
  grab: { name: 'Quick jaws', unlock: 2, costs: [c(200, 20)] },
  treasure: { name: 'Treasure finder', unlock: 3, costs: [c(260, 25)] },
  growth: { name: 'Richer gardens', unlock: 4, costs: [c(320, 30)] },
  shiny: { name: 'Shiny stones', unlock: 5, costs: [c(400, 35)] },
};

export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];

export type Levels = Record<UpgradeId, number>;

export const noLevels = (): Levels => Object.fromEntries(UPGRADE_IDS.map((id) => [id, 0])) as Levels;

export const stats = (u: Levels) => {
  const fast = Math.max(0, u.speed - 5);
  return {
    carry: 3 + u.carry,
    // Past level 5 legs and hatching improve by smaller and smaller steps, so the game stays playable.
    speed: 3.6 + 0.35 * Math.min(u.speed, 5) + (1.2 * fast) / (fast + 10),
    digPerSecond: 3 + 1.4 * u.dig,
    hatchSeconds: u.hatch <= 5 ? 20 - 2.6 * u.hatch : Math.max(2, 70 / (5 + u.hatch)),
    maxHelpers: Math.min(MAX_HELPERS, 4 + 3 * u.nest),
    /** Once the nest is as full as it gets, a bigger nest makes helpers quicker. */
    helperPace: 0.8 * (1 + 0.04 * Math.max(0, u.nest - 12)),
    hearts: 3 + u.guard,
    nudge: 2 + u.guard,
    pantryMax: 150 + 150 * u.pantry,
    foodWorth: 1 + 0.25 * u.juicy,
    handSpeed: 1 + 0.2 * u.grab,
    loot: 1 + 0.25 * u.treasure,
    regrowth: 1 + 0.2 * u.growth,
    pebbleWorth: 1 + 0.25 * u.shiny,
  };
};

export function nextCost(u: Levels, id: UpgradeId): Cost {
  const { costs } = UPGRADES[id];
  const level = u[id];
  const listed = costs[level];
  if (listed) return listed;
  const last = costs[costs.length - 1]!;
  const over = level - costs.length + 1;
  // The pantry can always hold the price of its own next level, so it can never get stuck.
  const food = id === 'pantry' ? 150 * level : Math.round(last.food * (1 + 0.3 * over));
  return { food, pebbles: Math.round(last.pebbles * (1 + 0.3 * over)) };
}
