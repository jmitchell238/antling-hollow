import { COLS, type Grid, type Point, isOpen, tileIndex } from './world';

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** Shortest walk between two points as tile centres (breadth-first; the map is small). Null when unreachable. */
export function findPath(grid: Grid, from: Point, to: Point): Point[] | null {
  const sc = Math.floor(from.x), sr = Math.floor(from.y), tc = Math.floor(to.x), tr = Math.floor(to.y);
  if (!isOpen(grid, sc, sr) || !isOpen(grid, tc, tr)) return null;
  const start = tileIndex(sc, sr), goal = tileIndex(tc, tr);
  const came = new Int32Array(grid.open.length).fill(-1);
  came[start] = start;
  const queue = [start];
  for (let head = 0; head < queue.length && came[goal] === -1; head++) {
    const at = queue[head]!;
    const col = at % COLS, row = Math.floor(at / COLS);
    for (const [dx, dy] of STEPS) {
      if (!isOpen(grid, col + dx, row + dy)) continue;
      const next = tileIndex(col + dx, row + dy);
      if (came[next] !== -1) continue;
      came[next] = at;
      queue.push(next);
    }
  }
  if (came[goal] === -1) return null;
  const out: Point[] = [{ x: to.x, y: to.y }];
  for (let at = came[goal]!; at !== start; at = came[at]!) {
    out.push({ x: (at % COLS) + 0.5, y: Math.floor(at / COLS) + 0.5 });
  }
  return out.reverse();
}
