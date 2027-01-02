/** Which sound each thing that happens in the colony makes. */
import type { GameEvent } from '../sim/sim';
import type { GameState } from '../sim/state';
import { BEDS, QUEEN_SPOT, type Point } from '../sim/world';
import type { Sound } from './audio';

export interface Cue { name: Sound; gap?: number }

const same = (a: Point, b: Point): boolean => a.x === b.x && a.y === b.y;

export function cueFor(e: GameEvent, s: GameState): Cue | null {
  // Only the scout's own comings and goings make noise; a busy colony would not stop chattering otherwise.
  const mine = Math.hypot(e.at.x - s.scout.x, e.at.y - s.scout.y) < 3;
  const carrying = s.scout.carry.type;
  switch (e.type) {
    case 'pickup': return mine ? { name: same(e.at, s.scout) && carrying === 'pebble' ? 'pebble' : 'pickup' } : null;
    case 'deposit':
      if (!mine) return null;
      if (same(e.at, QUEEN_SPOT)) return { name: 'feed', gap: 0.5 };
      return { name: BEDS.some((bed) => same(e.at, bed)) ? 'nest' : 'deposit' };
    // Reported on every step spent beside a full pantry.
    case 'full': return mine && (carrying === 'food' || carrying === 'pebble') ? { name: 'full', gap: 8 } : null;
    default: return { name: e.type };
  }
}
