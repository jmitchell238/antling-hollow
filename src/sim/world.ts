/** The map grid and the nest every land shares. Positions everywhere are in tile units. What fills a land is in lands.ts. */
export const COLS = 44;
export const ROWS = 30;
/** Ants walk the surface on row 4; above that is sky, row 5 is the ground line. */
export const GROUND_ROW = 5;

export interface Point { x: number; y: number }
export interface Rect { x: number; y: number; w: number; h: number }

/** In the upper left corner of her room, off the way to the pantry. */
export const QUEEN_SPOT: Point = { x: 9.8, y: 10.2 };
export const EGG_SPOTS: Point[] = [{ x: 8.5, y: 12.5 }, { x: 9.5, y: 12.5 }, { x: 10.5, y: 12.5 }];
export const PANTRY_SPOT: Point = { x: 20.5, y: 12.5 };
export const BEDS: Point[] = [
  { x: 1.5, y: 13.5 }, { x: 3.5, y: 13.5 }, { x: 1.5, y: 11.5 }, { x: 3.5, y: 11.5 },
  { x: 1.5, y: 9.5 }, { x: 3.5, y: 9.5 },
];
export const SCOUT_HOME: Point = { x: 11.5, y: 10.5 };

export function inRect(r: Rect, col: number, row: number): boolean {
  return col >= r.x && col < r.x + r.w && row >= r.y && row < r.y + r.h;
}

export const tileIndex = (col: number, row: number): number => row * COLS + col;

export interface Grid {
  /** 1 = an ant can be here. */
  open: Uint8Array;
}

export function isOpen(grid: Grid, col: number, row: number): boolean {
  return col >= 0 && col < COLS && row >= 0 && row < ROWS && grid.open[tileIndex(col, row)] === 1;
}
