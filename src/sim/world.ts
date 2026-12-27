/** The colony map: one tile grid, data-defined rooms and dirt gates. Positions everywhere are in tile units. */
export const COLS = 44;
export const ROWS = 30;
/** Ants walk the surface on row 4; above that is sky, row 5 is the ground line. */
export const GROUND_ROW = 5;
export const MEADOW_EDGE = 24;

export interface Point { x: number; y: number }
export interface Rect { x: number; y: number; w: number; h: number }

export type RoomId = 'surface' | 'queen' | 'nursery' | 'pantry' | 'cellar' | 'den' | 'crystal' | 'frostHall' | 'frostTop' | 'iceCave';

export const ROOMS: Record<RoomId, Rect> = {
  surface: { x: 1, y: 4, w: 22, h: 1 },
  queen: { x: 8, y: 9, w: 8, h: 4 },
  nursery: { x: 1, y: 9, w: 5, h: 5 },
  pantry: { x: 18, y: 9, w: 5, h: 5 },
  cellar: { x: 8, y: 15, w: 8, h: 4 },
  den: { x: 1, y: 15, w: 5, h: 5 },
  crystal: { x: 7, y: 22, w: 10, h: 6 },
  frostHall: { x: 25, y: 21, w: 8, h: 7 },
  frostTop: { x: 25, y: 4, w: 18, h: 1 },
  iceCave: { x: 35, y: 21, w: 8, h: 7 },
};

const TUNNELS: Rect[] = [
  { x: 11, y: 5, w: 2, h: 4 }, // entrance shaft
  { x: 6, y: 11, w: 2, h: 2 }, // to the nursery
  { x: 16, y: 11, w: 2, h: 2 }, // to the pantry
  { x: 28, y: 5, w: 2, h: 16 }, // frost shaft up to the snow
];

export type GateId = 'cellar' | 'den' | 'crystal' | 'frost' | 'iceCave';

export interface GateDef {
  id: GateId;
  rect: Rect;
  /** Digging work needed. */
  work: number;
  opens: RoomId[];
  needs: { helpers?: number; dug?: GateId[]; chased?: BugKind[] };
  reward: { food: number; pebbles: number };
}

export type BugKind = 'beetle' | 'spider' | 'frostbug';

export const GATES: GateDef[] = [
  { id: 'cellar', rect: { x: 11, y: 13, w: 2, h: 2 }, work: 60, opens: ['cellar'], needs: { helpers: 1 }, reward: { food: 10, pebbles: 2 } },
  { id: 'den', rect: { x: 6, y: 16, w: 2, h: 2 }, work: 260, opens: ['den'], needs: { helpers: 4, dug: ['cellar'] }, reward: { food: 25, pebbles: 5 } },
  { id: 'crystal', rect: { x: 11, y: 19, w: 2, h: 3 }, work: 650, opens: ['crystal'], needs: { helpers: 6, dug: ['cellar'] }, reward: { food: 30, pebbles: 10 } },
  { id: 'frost', rect: { x: 17, y: 24, w: 8, h: 2 }, work: 1800, opens: ['frostHall', 'frostTop'], needs: { helpers: 9, dug: ['den', 'crystal'], chased: ['beetle', 'spider'] }, reward: { food: 80, pebbles: 25 } },
  { id: 'iceCave', rect: { x: 33, y: 24, w: 2, h: 2 }, work: 3000, opens: ['iceCave'], needs: { helpers: 13, dug: ['frost'] }, reward: { food: 100, pebbles: 40 } },
];

/** In the upper left corner of her room, off the way to the pantry. */
export const QUEEN_SPOT: Point = { x: 9.8, y: 10.2 };
export const EGG_SPOTS: Point[] = [{ x: 8.5, y: 12.5 }, { x: 9.5, y: 12.5 }, { x: 10.5, y: 12.5 }];
export const PANTRY_SPOT: Point = { x: 20.5, y: 12.5 };
export const BEDS: Point[] = [
  { x: 1.5, y: 13.5 }, { x: 3.5, y: 13.5 }, { x: 1.5, y: 11.5 }, { x: 3.5, y: 11.5 },
  { x: 1.5, y: 9.5 }, { x: 3.5, y: 9.5 },
];
export const SCOUT_HOME: Point = { x: 11.5, y: 10.5 };

export type FoodKind = 'berry' | 'seed' | 'mushroom' | 'crystal' | 'frostberry' | 'icegem';

export interface NodeDef {
  id: string;
  kind: FoodKind;
  room: RoomId;
  at: Point;
  gives: 'food' | 'pebble';
  /** How much one carried unit is worth. */
  value: number;
  max: number;
  /** Units regrown per second. */
  regrow: number;
}

export const NODES: NodeDef[] = [
  { id: 'berry', kind: 'berry', room: 'surface', at: { x: 3.5, y: 4.5 }, gives: 'food', value: 1, max: 14, regrow: 0.5 },
  { id: 'seed', kind: 'seed', room: 'surface', at: { x: 20.5, y: 4.5 }, gives: 'food', value: 1, max: 14, regrow: 0.5 },
  { id: 'mushroom', kind: 'mushroom', room: 'cellar', at: { x: 9.5, y: 18.5 }, gives: 'food', value: 2, max: 12, regrow: 0.4 },
  { id: 'crystalW', kind: 'crystal', room: 'crystal', at: { x: 7.5, y: 27.5 }, gives: 'pebble', value: 1, max: 8, regrow: 0.12 },
  { id: 'crystalE', kind: 'crystal', room: 'crystal', at: { x: 15.5, y: 27.5 }, gives: 'pebble', value: 1, max: 8, regrow: 0.12 },
  { id: 'frostberry', kind: 'frostberry', room: 'frostTop', at: { x: 38.5, y: 4.5 }, gives: 'food', value: 4, max: 16, regrow: 0.5 },
  { id: 'icegem', kind: 'icegem', room: 'iceCave', at: { x: 40.5, y: 27.5 }, gives: 'pebble', value: 3, max: 10, regrow: 0.15 },
];

export interface BugDef { kind: BugKind; room: RoomId; at: Point; courage: number; reward: { food: number; pebbles: number } }

export const BUGS: BugDef[] = [
  { kind: 'beetle', room: 'cellar', at: { x: 14, y: 17.5 }, courage: 16, reward: { food: 15, pebbles: 2 } },
  { kind: 'spider', room: 'den', at: { x: 2.5, y: 17.5 }, courage: 45, reward: { food: 40, pebbles: 8 } },
  { kind: 'frostbug', room: 'iceCave', at: { x: 38, y: 24.5 }, courage: 90, reward: { food: 90, pebbles: 25 } },
];

export function inRect(r: Rect, col: number, row: number): boolean {
  return col >= r.x && col < r.x + r.w && row >= r.y && row < r.y + r.h;
}

export const tileIndex = (col: number, row: number): number => row * COLS + col;

export interface Grid {
  /** 1 = an ant can be here. */
  open: Uint8Array;
}

/** Builds the walkable grid for a set of dug gates. A room behind a gate only exists once the gate is dug. */
export function buildGrid(dug: ReadonlySet<GateId>): Grid {
  const open = new Uint8Array(COLS * ROWS);
  const fill = (r: Rect): void => {
    for (let row = r.y; row < r.y + r.h; row++) for (let col = r.x; col < r.x + r.w; col++) open[tileIndex(col, row)] = 1;
  };
  const hidden = new Set<RoomId>();
  for (const g of GATES) if (!dug.has(g.id)) g.opens.forEach((room) => hidden.add(room));
  for (const [id, rect] of Object.entries(ROOMS)) if (!hidden.has(id as RoomId)) fill(rect);
  for (const t of TUNNELS) if (t.x < MEADOW_EDGE || dug.has('frost')) fill(t);
  for (const g of GATES) if (dug.has(g.id)) fill(g.rect);
  return { open };
}

export function isOpen(grid: Grid, col: number, row: number): boolean {
  return col >= 0 && col < COLS && row >= 0 && row < ROWS && grid.open[tileIndex(col, row)] === 1;
}

export function roomIsOpen(dug: ReadonlySet<GateId>, room: RoomId): boolean {
  return GATES.every((g) => dug.has(g.id) || !g.opens.includes(room));
}
