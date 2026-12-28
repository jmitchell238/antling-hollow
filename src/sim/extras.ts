/** Where the new things of later lands are. What they do is in sim.ts. */
import type { Land } from './lands';
import type { Point } from './world';

export interface Extras {
  /** Seconds of flower speed left, and until the flower blooms again. */
  boost: number;
  bloom: number;
  chest: Point | null;
  chestWait: number;
  /** True while the scout is still standing in a worm hole it came out of. */
  inHole: boolean;
  snack: number;
  /** Seconds until each firefly is back. */
  flies: number[];
  buddy: Point;
}

export const newExtras = (): Extras => ({ boost: 0, bloom: 0, chest: null, chestWait: 20, inHole: false, snack: 0, flies: [0, 0, 0], buddy: { x: 12.5, y: 10.5 } });

export const FLOWER_SPOT: Point = { x: 14.5, y: 4.5 };
export const HOLE_HOME: Point = { x: 15.4, y: 9.6 };

/** The far end of the worm hole: the newest room dug out, or out on the grass before any is. */
export function holeFar(land: Land, dug: ReadonlySet<string>): Point {
  const newest = [...land.gates].reverse().find((g) => dug.has(g.id));
  const room = newest && land.rooms[newest.opens[0]!]!;
  return room ? { x: room.x + room.w - 0.6, y: room.y + 0.6 } : { x: 36.5, y: 4.5 };
}

export const fireflyAt = (i: number, time: number): Point => ({ x: 8 + i * 14 + 4 * Math.sin(time * 0.6 + i * 2), y: 4.5 });
