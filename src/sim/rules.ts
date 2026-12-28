/** Questions about the state that the sim, the guide arrow and the screen all ask the same way. */
import { landFor, roomIsOpen, type GateDef, type Land } from './lands';
import type { GameState, Role } from './state';
import { UPGRADES, nextCost, stats, type UpgradeId } from './upgrades';
import { BEDS } from './world';

export const landOf = (s: GameState): Land => landFor(s.land);

export const dugSet = (s: GameState): Set<string> => new Set(landOf(s).gates.filter((g) => s.gates[g.id]!.dug).map((g) => g.id));

/** Everything here is explored: the way to the next land is open. */
export const allDone = (s: GameState): boolean => landOf(s).gates.every((g) => s.gates[g.id]!.dug) && s.bugs.every((b) => b.chased);

export const unlocked = (s: GameState, id: UpgradeId): boolean => s.land >= UPGRADES[id].unlock;

export const canBuy = (s: GameState, id: UpgradeId): boolean => {
  const cost = nextCost(s.upgrades, id);
  return unlocked(s, id) && s.food >= cost.food && s.pebbles >= cost.pebbles;
};

export const colonySize = (s: GameState): number => s.helpers.length + s.eggs.length;

export const eggCost = (s: GameState): number => {
  const n = colonySize(s);
  return n === 0 ? 9 : 12 + 9 * n;
};

export const queenHungry = (s: GameState): boolean =>
  colonySize(s) < stats(s.upgrades).maxHelpers && s.eggs.filter((e) => e.where === 'floor').length < 2;

export function freeBed(s: GameState): number {
  return BEDS.findIndex((_, i) => !s.eggs.some((e) => e.where === 'bed' && e.bed === i));
}

export interface Missing { helpers?: number; dug?: string[]; chased?: string[] }

/** What still has to happen before a gate can be dug; null when it is ready. */
export function gateMissing(s: GameState, gate: GateDef): Missing | null {
  const out: Missing = {};
  if (gate.needs.helpers && s.helpers.length < gate.needs.helpers) out.helpers = gate.needs.helpers;
  const dug = gate.needs.dug?.filter((id) => !s.gates[id]!.dug) ?? [];
  if (dug.length) out.dug = dug;
  const chased = gate.needs.chased?.filter((id) => !s.bugs.find((b) => b.id === id)?.chased) ?? [];
  if (chased.length) out.chased = chased;
  return Object.keys(out).length ? out : null;
}

export const readyGate = (s: GameState): GateDef | undefined => landOf(s).gates.find((g) => !s.gates[g.id]!.dug && !gateMissing(s, g));

export function activeBugs(s: GameState) {
  const land = landOf(s);
  const dug = dugSet(s);
  return s.bugs.flatMap((bug) => {
    const def = land.bugs.find((d) => d.id === bug.id)!;
    return bug.away <= 0 && roomIsOpen(land, dug, def.room) ? [{ bug, def }] : [];
  });
}

/** The job a newly hatched helper takes, in the order the colony needs them. */
const HATCH_ORDER: Role[] = ['forager', 'nurse', 'forager', 'digger', 'guard', 'forager', 'digger'];
export const roleForHatch = (helpers: number): Role => HATCH_ORDER[helpers % HATCH_ORDER.length]!;
