/** Where each frame sits in public/art/atlas.png (exported from Figma; drawn by tools/sprite-svg.js). */
import type { Role } from '../sim/state';
import type { BugKind, FoodKind } from '../sim/lands';

export type AntLook = 'scout' | Role;
export type AntAction = 'idle' | 'walk' | 'dig' | 'bite' | 'give';
/** Honeydew is drawn in code, not on the sheet. */
export type Item = Exclude<FoodKind, 'honey'> | 'egg' | 'bed' | 'pebble';

export const ANT_LOOKS: AntLook[] = ['scout', 'forager', 'nurse', 'digger', 'guard'];
export const ANT_ACTIONS: Record<AntAction, { from: number; count: number }> = {
  idle: { from: 0, count: 4 }, walk: { from: 4, count: 8 }, dig: { from: 12, count: 4 }, bite: { from: 16, count: 4 }, give: { from: 20, count: 4 },
};
const BUG_ROWS: BugKind[] = ['beetle', 'spider', 'frostbug'];
export const ITEM_CELLS: Item[] = ['berry', 'frostberry', 'seed', 'mushroom', 'crystal', 'icegem', 'egg', 'bed', 'pebble'];

export interface Cell { x: number; y: number; size: number }

const ANT = 144, QUEEN = 256, BUG = 208, ITEM = 144;
const QUEEN_Y = ANT * ANT_LOOKS.length;
const BUG_Y = QUEEN_Y + QUEEN;
const ITEM_Y = BUG_Y + BUG * BUG_ROWS.length;

export const antCell = (look: AntLook, action: AntAction, frame: number): Cell =>
  ({ x: (ANT_ACTIONS[action].from + (frame % ANT_ACTIONS[action].count)) * ANT, y: ANT_LOOKS.indexOf(look) * ANT, size: ANT });
export const queenCell = (laying: boolean, frame: number): Cell => ({ x: ((laying ? 4 : 0) + (frame % 4)) * QUEEN, y: QUEEN_Y, size: QUEEN });
export const bugCell = (kind: BugKind, attacking: boolean, frame: number): Cell =>
  ({ x: ((attacking ? 4 : 0) + (frame % 4)) * BUG, y: BUG_Y + BUG_ROWS.indexOf(kind) * BUG, size: BUG });
export const itemCell = (item: Item): Cell => ({ x: ITEM_CELLS.indexOf(item) * ITEM, y: ITEM_Y, size: ITEM });

/** Side views, used up on the surface. */
export type SideAction = 'idle' | 'walk' | 'give';
export const SIDE_ACTIONS: Record<SideAction, { from: number; count: number }> = { idle: { from: 0, count: 4 }, walk: { from: 4, count: 8 }, give: { from: 12, count: 4 } };
export const antSideCell = (look: AntLook, action: SideAction, frame: number): Cell =>
  ({ x: (SIDE_ACTIONS[action].from + (frame % SIDE_ACTIONS[action].count)) * ANT, y: ITEM_Y + ITEM + ANT_LOOKS.indexOf(look) * ANT, size: ANT });
