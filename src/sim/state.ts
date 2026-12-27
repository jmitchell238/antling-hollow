import type { Levels } from './upgrades';
import { BUGS, GATES, NODES, SCOUT_HOME, type BugKind, type FoodKind, type GateId, type Point } from './world';

export const SCHEMA = 1;

export type Role = 'forager' | 'nurse' | 'digger' | 'guard';
export const ROLES: Role[] = ['forager', 'nurse', 'digger', 'guard'];

/** What an ant is holding: food/pebble bits (value = what they are worth together) or one egg. */
export type Carry =
  | { type: 'none' }
  /** `kind` is the last thing picked up, so it looks right in the jaws. */
  | { type: 'food' | 'pebble'; units: number; value: number; kind?: FoodKind }
  | { type: 'egg'; egg: number };

export interface Ant extends Point { px: number; py: number; face: 1 | -1; moving: boolean; carry: Carry }

export interface Scout extends Ant { hearts: number; wait: number; rest: number }

export type Task =
  | { kind: 'gather'; node: string }
  | { kind: 'deliver'; to: 'queen' | 'pantry' }
  | { kind: 'fetchEgg'; egg: number }
  | { kind: 'layEgg'; bed: number }
  | { kind: 'dig'; gate: GateId }
  | { kind: 'fight'; bug: BugKind }
  | { kind: 'stroll' };

export interface Helper extends Ant {
  id: number;
  role: Role;
  task: Task | null;
  path: Point[];
  wait: number;
  /** Foragers take turns between the queen and the pantry. */
  turn: number;
}

export interface Egg extends Point { id: number; where: 'floor' | 'carried' | 'bed'; bed: number; left: number }

export interface Bug { kind: BugKind; courage: number; away: number; chased: boolean; bump: number }

export interface GameState {
  schema: number;
  time: number;
  savedAt: number;
  food: number;
  pebbles: number;
  queenFed: number;
  nextId: number;
  scout: Scout;
  helpers: Helper[];
  eggs: Egg[];
  nodes: Record<string, number>;
  gates: Record<GateId, { work: number; dug: boolean }>;
  bugs: Bug[];
  upgrades: Levels;
  hatched: number;
  /** Kinds of food delivered to the pantry, newest first, for drawing the pile. */
  stocked: FoodKind[];
}

export function newGame(now = Date.now()): GameState {
  return {
    schema: SCHEMA,
    time: 0,
    savedAt: now,
    food: 0,
    pebbles: 0,
    queenFed: 0,
    nextId: 1,
    scout: { ...SCOUT_HOME, px: SCOUT_HOME.x, py: SCOUT_HOME.y, face: 1, moving: false, carry: { type: 'none' }, hearts: 3, wait: 0, rest: 0 },
    helpers: [],
    eggs: [],
    nodes: Object.fromEntries(NODES.map((n) => [n.id, n.max])),
    gates: Object.fromEntries(GATES.map((g) => [g.id, { work: 0, dug: false }])) as GameState['gates'],
    bugs: BUGS.map((b) => ({ kind: b.kind, courage: b.courage, away: 0, chased: false, bump: 0 })),
    upgrades: { carry: 0, speed: 0, dig: 0, hatch: 0, nest: 0, guard: 0, pantry: 0 },
    hatched: 0,
    stocked: [],
  };
}
