/** Questions about the state that the sim, the guide arrow and the screen all ask the same way. */
import type { GameState, Role } from './state';
import { stats } from './upgrades';
import { BEDS, BUGS, GATES, type GateDef, type GateId, roomIsOpen } from './world';

export const dugSet = (s: GameState): Set<GateId> => new Set(GATES.filter((g) => s.gates[g.id].dug).map((g) => g.id));

export const allDone = (s: GameState): boolean => GATES.every((g) => s.gates[g.id].dug) && s.bugs.every((b) => b.chased);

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

export interface Missing { helpers?: number; dug?: GateId[]; chased?: string[] }

/** What still has to happen before a gate can be dug; null when it is ready. */
export function gateMissing(s: GameState, gate: GateDef): Missing | null {
  const out: Missing = {};
  if (gate.needs.helpers && s.helpers.length < gate.needs.helpers) out.helpers = gate.needs.helpers;
  const dug = gate.needs.dug?.filter((id) => !s.gates[id].dug) ?? [];
  if (dug.length) out.dug = dug;
  const chased = gate.needs.chased?.filter((kind) => !s.bugs.find((b) => b.kind === kind)?.chased) ?? [];
  if (chased.length) out.chased = chased;
  return Object.keys(out).length ? out : null;
}

export const readyGate = (s: GameState): GateDef | undefined => GATES.find((g) => !s.gates[g.id].dug && !gateMissing(s, g));

export function activeBugs(s: GameState) {
  const dug = dugSet(s);
  return s.bugs.flatMap((bug) => {
    const def = BUGS.find((d) => d.kind === bug.kind)!;
    return bug.away <= 0 && roomIsOpen(dug, def.room) ? [{ bug, def }] : [];
  });
}

/** The job a newly hatched helper takes, in the order the colony needs them. */
const HATCH_ORDER: Role[] = ['forager', 'nurse', 'forager', 'digger', 'guard', 'forager', 'digger'];
export const roleForHatch = (helpers: number): Role => HATCH_ORDER[helpers % HATCH_ORDER.length]!;
