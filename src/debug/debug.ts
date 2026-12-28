/**
 * The grown-up's test tools, the same way as the other arcade games: five quick taps on the version tag of the
 * start screen. The switches live in memory only (gone when the page closes); the actions change a saved game.
 */
import { newestLand, travel, visit } from '../sim/colonies';
import { applyOffline } from '../sim/offline';
import { allDone, colonySize, eggCost, landOf } from '../sim/rules';
import { hatch } from '../sim/sim';
import type { GameState } from '../sim/state';
import { MAX_HELPERS } from '../sim/lands';
import { UPGRADE_IDS, noLevels, stats } from '../sim/upgrades';
import { SCOUT_HOME } from '../sim/world';

export const TAP_WINDOW_MS = 1500;
export const TAPS_NEEDED = 5;
export interface TapRun { count: number; at: number }
/** The tap run after one more tap at time `now`. A slow tap starts the count over. */
export const nextTap = (run: TapRun, now: number): TapRun =>
  ({ count: run.count > 0 && now - run.at <= TAP_WINDOW_MS ? run.count + 1 : 1, at: now });

export const SWITCHES = {
  cantLose: "Can't lose hearts",
  rich: 'Endless food and stones',
  superDig: 'Dig 10x faster',
  fast: 'Game 3x faster',
  info: 'Show game info',
} as const;
export type Switch = keyof typeof SWITCHES;
export const switches: Record<Switch, boolean> = { cantLose: false, rich: false, superDig: false, fast: false, info: false };
export const anyDebug = (): boolean => Object.values(switches).some(Boolean);

const dugWork = (s: GameState): Record<string, number> => Object.fromEntries(Object.entries(s.gates).map(([id, g]) => [id, g.work]));

/** Run one game step with the switches applied. */
export function withSwitches(s: GameState, stepOnce: () => void): void {
  const before = switches.superDig ? dugWork(s) : null;
  stepOnce();
  if (before) {
    for (const [id, g] of Object.entries(s.gates)) {
      if (!g.dug && g.work > before[id]!) g.work += (g.work - before[id]!) * 9;
    }
  }
  if (switches.cantLose) s.scout.hearts = stats(s.upgrades).hearts;
  if (switches.rich) {
    s.food = stats(s.upgrades).pantryMax;
    s.pebbles = Math.max(s.pebbles, 999);
  }
}

function addHelpers(s: GameState, n: number): void {
  for (let i = 0; i < n && s.helpers.length < MAX_HELPERS; i++) {
    while (colonySize(s) >= stats(s.upgrades).maxHelpers) s.upgrades.nest++;
    const egg = { id: s.nextId++, where: 'floor' as const, bed: -1, x: SCOUT_HOME.x, y: SCOUT_HOME.y, left: 0 };
    s.eggs.push(egg);
    hatch(s, egg, []);
  }
}

function openGates(s: GameState, all: boolean): void {
  for (const g of landOf(s).gates) {
    if (s.gates[g.id]!.dug) continue;
    s.gates[g.id] = { work: g.work, dug: true };
    if (!all) return;
  }
}

function finish(s: GameState): void {
  openGates(s, true);
  for (const b of s.bugs) b.chased = true;
}

export interface Action { group: string; name: string; run(s: GameState): void }

export const ACTIONS: Action[] = [
  { group: 'Stuff', name: 'Food +500', run: (s) => {
    while (stats(s.upgrades).pantryMax < s.food + 500) s.upgrades.pantry++;
    s.food += 500;
  } },
  { group: 'Stuff', name: 'Stones +500', run: (s) => void (s.pebbles += 500) },
  { group: 'Ants', name: 'Helpers +5', run: (s) => addHelpers(s, 5) },
  { group: 'Ants', name: 'Queen lays egg', run: (s) => void (s.queenFed += eggCost(s)) },
  { group: 'Ants', name: 'Hatch all eggs', run: (s) => [...s.eggs].forEach((e) => hatch(s, e, [])) },
  { group: 'Map', name: 'Open next dig', run: (s) => openGates(s, false) },
  { group: 'Map', name: 'Dig everything', run: (s) => openGates(s, true) },
  { group: 'Map', name: 'Chase all bugs', run: (s) => s.bugs.forEach((b) => (b.chased = true)) },
  { group: 'Map', name: 'Finish this land', run: finish },
  { group: 'Lands', name: 'Previous land', run: (s) => void visit(s, s.land - 1, Date.now()) },
  { group: 'Lands', name: 'Next land', run: (s) => {
    const now = Date.now();
    if (s.land < newestLand(s)) return void visit(s, s.land + 1, now);
    if (!allDone(s)) finish(s);
    travel(s, now);
  } },
  { group: 'Upgrades', name: 'All upgrades +1', run: (s) => UPGRADE_IDS.forEach((id) => s.upgrades[id]++) },
  { group: 'Upgrades', name: 'Upgrades to zero', run: (s) => void (s.upgrades = noLevels()) },
  { group: 'New things', name: 'Chest now', run: (s) => void Object.assign(s.extras, { chest: null, chestWait: 0 }) },
  { group: 'New things', name: 'Flower ready', run: (s) => void (s.extras.bloom = 0) },
  { group: 'New things', name: 'Fireflies back', run: (s) => void (s.extras.flies = [0, 0, 0]) },
  { group: 'Time', name: 'Away 8 hours', run: (s) => {
    const now = Date.now();
    s.savedAt = now - 8 * 3600_000;
    applyOffline(s, now);
  } },
];
