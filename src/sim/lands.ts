/**
 * Lands. Land 0 is the hand-made home meadow; every land after it is built from its number, so there is
 * no last one and the same number always gives the same map (a save only needs to remember the number).
 */
import { COLS, ROWS, tileIndex, type Grid, type Point, type Rect } from './world';

export type FoodKind = 'berry' | 'seed' | 'mushroom' | 'crystal' | 'frostberry' | 'icegem';
export type BugKind = 'beetle' | 'spider' | 'frostbug';
export type ThemeId = 'meadow' | 'creek' | 'autumn' | 'desert' | 'fungus' | 'snow' | 'night';

export interface NodeDef {
  id: string;
  kind: FoodKind;
  room: string;
  at: Point;
  gives: 'food' | 'pebble';
  /** How much one carried unit is worth. */
  value: number;
  max: number;
  /** Units regrown per second. */
  regrow: number;
}

export interface BugDef {
  id: string;
  kind: BugKind;
  room: string;
  at: Point;
  courage: number;
  reward: { food: number; pebbles: number };
}

export interface GateDef {
  id: string;
  rect: Rect;
  /** Digging work needed. */
  work: number;
  opens: string[];
  needs: { helpers?: number; dug?: string[]; chased?: string[] };
  reward: { food: number; pebbles: number };
  ice?: boolean;
  /** Not shown until the gates it needs are dug, so a big land is not a wall of locks. */
  veiled?: boolean;
}

export interface Land {
  index: number;
  name: string;
  theme: ThemeId;
  rooms: Record<string, Rect>;
  /** Passages that are always open; `needs` names a gate that must be dug first. */
  tunnels: (Rect & { needs?: string })[];
  gates: GateDef[];
  nodes: NodeDef[];
  bugs: BugDef[];
  /** The column where the snowy half starts (only the home land has one). */
  frostFrom: number;
}

/** The most helpers a colony can have, and so the most any gate may ask for. */
export const MAX_HELPERS = 40;

const NEST: Record<string, Rect> = {
  surface: { x: 1, y: 4, w: 22, h: 1 },
  queen: { x: 8, y: 9, w: 8, h: 4 },
  nursery: { x: 1, y: 9, w: 5, h: 5 },
  pantry: { x: 18, y: 9, w: 5, h: 5 },
};

const NEST_TUNNELS: Rect[] = [
  { x: 11, y: 5, w: 2, h: 4 }, // entrance shaft
  { x: 6, y: 11, w: 2, h: 2 }, // to the nursery
  { x: 16, y: 11, w: 2, h: 2 }, // to the pantry
];

const HOME: Land = {
  index: 0,
  name: 'Home Meadow',
  theme: 'meadow',
  frostFrom: 24,
  rooms: {
    ...NEST,
    cellar: { x: 8, y: 15, w: 8, h: 4 },
    den: { x: 1, y: 15, w: 5, h: 5 },
    crystal: { x: 7, y: 22, w: 10, h: 6 },
    frostHall: { x: 25, y: 21, w: 8, h: 7 },
    frostTop: { x: 25, y: 4, w: 18, h: 1 },
    iceCave: { x: 35, y: 21, w: 8, h: 7 },
  },
  tunnels: [...NEST_TUNNELS, { x: 28, y: 5, w: 2, h: 16, needs: 'frost' }],
  gates: [
    { id: 'cellar', rect: { x: 11, y: 13, w: 2, h: 2 }, work: 60, opens: ['cellar'], needs: { helpers: 1 }, reward: { food: 10, pebbles: 2 } },
    { id: 'den', rect: { x: 6, y: 16, w: 2, h: 2 }, work: 260, opens: ['den'], needs: { helpers: 4, dug: ['cellar'] }, reward: { food: 25, pebbles: 5 } },
    { id: 'crystal', rect: { x: 11, y: 19, w: 2, h: 3 }, work: 650, opens: ['crystal'], needs: { helpers: 6, dug: ['cellar'] }, reward: { food: 30, pebbles: 10 } },
    { id: 'frost', rect: { x: 17, y: 24, w: 8, h: 2 }, work: 1800, opens: ['frostHall', 'frostTop'], needs: { helpers: 9, dug: ['den', 'crystal'], chased: ['beetle', 'spider'] }, reward: { food: 80, pebbles: 25 }, ice: true },
    { id: 'iceCave', rect: { x: 33, y: 24, w: 2, h: 2 }, work: 3000, opens: ['iceCave'], needs: { helpers: 13, dug: ['frost'] }, reward: { food: 100, pebbles: 40 }, ice: true },
  ],
  nodes: [
    { id: 'berry', kind: 'berry', room: 'surface', at: { x: 3.5, y: 4.5 }, gives: 'food', value: 1, max: 14, regrow: 0.5 },
    { id: 'seed', kind: 'seed', room: 'surface', at: { x: 20.5, y: 4.5 }, gives: 'food', value: 1, max: 14, regrow: 0.5 },
    { id: 'mushroom', kind: 'mushroom', room: 'cellar', at: { x: 9.5, y: 18.5 }, gives: 'food', value: 2, max: 12, regrow: 0.4 },
    { id: 'crystalW', kind: 'crystal', room: 'crystal', at: { x: 7.5, y: 27.5 }, gives: 'pebble', value: 1, max: 8, regrow: 0.12 },
    { id: 'crystalE', kind: 'crystal', room: 'crystal', at: { x: 15.5, y: 27.5 }, gives: 'pebble', value: 1, max: 8, regrow: 0.12 },
    { id: 'frostberry', kind: 'frostberry', room: 'frostTop', at: { x: 38.5, y: 4.5 }, gives: 'food', value: 4, max: 16, regrow: 0.5 },
    { id: 'icegem', kind: 'icegem', room: 'iceCave', at: { x: 40.5, y: 27.5 }, gives: 'pebble', value: 3, max: 10, regrow: 0.15 },
  ],
  bugs: [
    { id: 'beetle', kind: 'beetle', room: 'cellar', at: { x: 14, y: 17.5 }, courage: 16, reward: { food: 15, pebbles: 2 } },
    { id: 'spider', kind: 'spider', room: 'den', at: { x: 2.5, y: 17.5 }, courage: 45, reward: { food: 40, pebbles: 8 } },
    { id: 'frostbug', kind: 'frostbug', room: 'iceCave', at: { x: 38, y: 24.5 }, courage: 90, reward: { food: 90, pebbles: 25 } },
  ],
};

/* ---- generated lands --------------------------------------------------- */

interface Look { name: string; theme: ThemeId; surface: FoodKind[]; below: FoodKind[]; gem: FoodKind }
const LOOKS: Look[] = [
  { name: 'Creek Bank', theme: 'creek', surface: ['seed', 'berry'], below: ['mushroom', 'seed'], gem: 'crystal' },
  { name: 'Autumn Woods', theme: 'autumn', surface: ['seed', 'mushroom'], below: ['berry', 'mushroom'], gem: 'crystal' },
  { name: 'Sandy Desert', theme: 'desert', surface: ['seed', 'seed'], below: ['berry', 'seed'], gem: 'crystal' },
  { name: 'Mushroom Forest', theme: 'fungus', surface: ['mushroom', 'berry'], below: ['mushroom', 'mushroom'], gem: 'crystal' },
  { name: 'Snowy Peak', theme: 'snow', surface: ['frostberry', 'frostberry'], below: ['frostberry', 'mushroom'], gem: 'icegem' },
  { name: 'Starry Night', theme: 'night', surface: ['berry', 'frostberry'], below: ['mushroom', 'frostberry'], gem: 'icegem' },
];
const FOOD_WORTH: Record<FoodKind, number> = { berry: 1, seed: 1, mushroom: 2, frostberry: 3, crystal: 1, icegem: 2 };

/** A small repeatable random number maker. */
function dice(seed: number): () => number {
  let a = (seed * 0x9e3779b1) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Places a room can go: a row of two beside the pantry and two rows of five below the nest. */
const SLOT_X = [1, 10, 19, 28, 37];
type Slot = `${'A' | 'B' | 'C'}${number}`;
const SLOTS: Slot[] = ['A3', 'A4', 'B0', 'B1', 'B2', 'B3', 'B4', 'C0', 'C1', 'C2', 'C3', 'C4'];
const slotY = (s: Slot): number => (s[0] === 'A' ? 9 : s[0] === 'B' ? 15 : 23);

/** Which slots touch, and the three doors that lead out of the nest. */
function neighbours(s: Slot): Slot[] {
  const row = s[0] as 'A' | 'B' | 'C', col = Number(s.slice(1));
  const all: Slot[] = [`${row}${col - 1}`, `${row}${col + 1}`];
  if (row === 'A') all.push(`B${col}`);
  if (row === 'B') all.push(`A${col}`, `C${col}`);
  if (row === 'C') all.push(`B${col}`);
  return all.filter((n) => SLOTS.includes(n));
}
const DOORS: Partial<Record<Slot, Rect>> = {
  B1: { x: 11, y: 13, w: 2, h: 2 }, // below the queen
  B0: { x: 2, y: 14, w: 2, h: 1 }, // below the nursery
  A3: { x: 23, y: 11, w: 5, h: 2 }, // beside the pantry
};

function doorBetween(a: Rect, b: Rect): Rect {
  if (a.y === b.y) {
    const [left, right] = a.x < b.x ? [a, b] : [b, a];
    return { x: left.x + left.w, y: a.y + 1, w: right.x - left.x - left.w, h: 2 };
  }
  const [top, low] = a.y < b.y ? [a, b] : [b, a];
  return { x: a.x + 1, y: top.y + top.h, w: 2, h: low.y - top.y - top.h };
}

function generate(n: number): Land {
  const roll = dice(n);
  const pick = <V>(list: V[]): V => list[Math.floor(roll() * list.length)]!;
  const look = LOOKS[(n - 1) % LOOKS.length]!;
  const count = Math.min(SLOTS.length, 6 + n);

  const rooms: Record<string, Rect> = { ...NEST, surface: { x: 1, y: 4, w: 42, h: 1 } };
  const gates: GateDef[] = [];
  const used = new Map<Slot, { id: string; depth: number }>();
  const made: { id: string; rect: Rect; depth: number }[] = [];

  for (let i = 0; i < count; i++) {
    // Grow the burrow outward: any empty slot touching the nest or a room already there.
    const edges: { to: Slot; from?: Slot }[] = [];
    for (const to of Object.keys(DOORS) as Slot[]) if (!used.has(to)) edges.push({ to });
    for (const from of used.keys()) for (const to of neighbours(from)) if (!used.has(to)) edges.push({ to, from });
    const { to, from } = pick(edges);
    const id = `r${i + 1}`;
    const parent = from ? used.get(from)! : undefined;
    const depth = parent ? parent.depth + 1 : 0;
    const rect: Rect = { x: SLOT_X[Number(to.slice(1))]!, y: slotY(to), w: 5 + Math.floor(roll() * 3), h: 5 };
    used.set(to, { id, depth });
    made.push({ id, rect, depth });
    rooms[id] = rect;
    gates.push({
      id,
      rect: from ? doorBetween(rooms[parent!.id]!, rect) : DOORS[to]!,
      work: Math.round(2400 * (1 + 0.45 * depth) * (1 + 0.5 * (n - 1))),
      opens: [id],
      needs: { helpers: Math.min(MAX_HELPERS, 6 + 3 * n + 2 * depth), ...(parent ? { dug: [parent.id] } : {}) },
      reward: { food: 30 + 12 * n + 10 * depth, pebbles: 8 + 3 * n + 2 * depth },
      veiled: !!parent,
      ice: look.theme === 'snow',
    });
  }

  const richer = 1 + 0.25 * (n - 1);
  const node = (id: string, kind: FoodKind, room: string, at: Point, gives: 'food' | 'pebble'): NodeDef => ({
    id, kind, room, at, gives,
    value: Math.ceil(FOOD_WORTH[kind] * richer),
    max: Math.round((gives === 'food' ? 16 : 9) * richer),
    regrow: (gives === 'food' ? 0.55 : 0.15) * richer,
  });
  const nodes: NodeDef[] = [
    node('topWest', look.surface[0]!, 'surface', { x: 3.5, y: 4.5 }, 'food'),
    node('topMid', look.surface[1]!, 'surface', { x: 20.5, y: 4.5 }, 'food'),
    node('topEast', look.surface[0]!, 'surface', { x: 40.5, y: 4.5 }, 'food'),
  ];
  const bugs: BugDef[] = [];
  const bugRooms = Math.min(count - 2, 2 + Math.floor(n / 2));
  // Two rooms of stones first, then bugs in the deeper rooms; every room but the bug ones grows something.
  const order = [...made].sort(() => roll() - 0.5);
  order.forEach((room, i) => {
    const { x, y, w, h } = room.rect;
    const corner: Point = { x: x + 1.5, y: y + h - 0.5 };
    if (i < 2) nodes.push(node(`${room.id}g`, look.gem, room.id, corner, 'pebble'));
    else if (i < 2 + bugRooms) {
      const kind = (['beetle', 'spider', 'frostbug'] as const)[(i + n) % 3]!;
      bugs.push({
        id: `${room.id}b`, kind, room: room.id, at: { x: x + w - 1.5, y: y + h - 2.5 },
        courage: Math.round(30 + 14 * n + 8 * room.depth),
        reward: { food: 40 + 15 * n, pebbles: 10 + 4 * n },
      });
    } else nodes.push(node(`${room.id}f`, pick(look.below), room.id, corner, 'food'));
  });

  return {
    index: n,
    name: n > LOOKS.length ? `${look.name} ${Math.ceil(n / LOOKS.length)}` : look.name,
    theme: look.theme,
    rooms,
    tunnels: NEST_TUNNELS,
    gates,
    nodes,
    bugs,
    frostFrom: look.theme === 'snow' ? 0 : COLS,
  };
}

const built = new Map<number, Land>([[0, HOME]]);
export function landFor(index: number): Land {
  let land = built.get(index);
  if (!land) built.set(index, (land = generate(index)));
  return land;
}

/** Builds the walkable grid for a set of dug gates. A room behind a gate only exists once the gate is dug. */
export function buildGrid(land: Land, dug: ReadonlySet<string>): Grid {
  const open = new Uint8Array(COLS * ROWS);
  const fill = (r: Rect): void => {
    for (let row = r.y; row < r.y + r.h; row++) for (let col = r.x; col < r.x + r.w; col++) open[tileIndex(col, row)] = 1;
  };
  for (const [id, rect] of Object.entries(land.rooms)) if (roomIsOpen(land, dug, id)) fill(rect);
  for (const t of land.tunnels) if (!t.needs || dug.has(t.needs)) fill(t);
  for (const g of land.gates) if (dug.has(g.id)) fill(g.rect);
  return { open };
}

export function roomIsOpen(land: Land, dug: ReadonlySet<string>, room: string): boolean {
  return land.gates.every((g) => dug.has(g.id) || !g.opens.includes(room));
}
