import { newExtras, type Extras } from './extras';
import { landFor, type FoodKind } from './lands';
import { noLevels, type Levels } from './upgrades';
import { SCOUT_HOME, type Point } from './world';

export const SCHEMA = 1;
/** Goes up when the generated maps change, so a colony saved on an old map gets the new one. */
export const LAYOUT = 2;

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
  | { kind: 'dig'; gate: string }
  | { kind: 'fight'; bug: string }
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

export interface Bug { id: string; courage: number; away: number; chased: boolean; bump: number }

export interface GameState {
  schema: number;
  time: number;
  savedAt: number;
  /** Which land the colony lives in; 0 is home, and they never run out. */
  land: number;
  layout: number;
  extras: Extras;
  food: number;
  pebbles: number;
  queenFed: number;
  nextId: number;
  scout: Scout;
  helpers: Helper[];
  eggs: Egg[];
  nodes: Record<string, number>;
  gates: Record<string, { work: number; dug: boolean }>;
  bugs: Bug[];
  upgrades: Levels;
  hatched: number;
  /** Kinds of food delivered to the pantry, newest first, for drawing the pile. */
  stocked: FoodKind[];
  /** The colonies in the other lands, by land number. */
  others: Record<string, Colony>;
}

/** The untouched ground, bugs and food of a land. */
export function freshLand(index: number): Pick<GameState, 'land' | 'nodes' | 'gates' | 'bugs'> {
  const land = landFor(index);
  return {
    land: index,
    nodes: Object.fromEntries(land.nodes.map((n) => [n.id, n.max])),
    gates: Object.fromEntries(land.gates.map((g) => [g.id, { work: 0, dug: false }])),
    bugs: land.bugs.map((b) => ({ id: b.id, courage: b.courage, away: 0, chased: false, bump: 0 })),
  };
}

/** One land's colony, as it is put away while another is played. */
export type Colony = Omit<GameState, 'others'>;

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
    ...freshLand(0),
    layout: LAYOUT,
    extras: newExtras(),
    upgrades: noLevels(),
    hatched: 0,
    stocked: [],
    others: {},
  };
}
