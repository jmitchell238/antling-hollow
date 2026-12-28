/** Where the arrow points: the one next useful thing for a player who cannot read yet. */
import { roomIsOpen } from './lands';
import { activeBugs, dugSet, freeBed, landOf, queenHungry, readyGate } from './rules';
import type { GameState } from './state';
import { stats } from './upgrades';
import { BEDS, PANTRY_SPOT, QUEEN_SPOT, type Point } from './world';

export function guide(s: GameState): Point | null {
  const c = s.scout.carry;
  if (c.type === 'egg') return BEDS[freeBed(s)] ?? null;
  if (c.type === 'pebble') return PANTRY_SPOT;
  if (c.type === 'food') {
    const to = queenHungry(s) ? QUEEN_SPOT : PANTRY_SPOT;
    // Head home with a full load, and stay until the last piece is handed over.
    const unloading = Math.hypot(to.x - s.scout.x, to.y - s.scout.y) < 3;
    if (unloading || c.units >= stats(s.upgrades).carry || nearestFood(s) === null) return to;
  }
  const egg = s.eggs.find((e) => e.where === 'floor');
  if (egg && c.type === 'none' && !s.helpers.some((h) => h.role === 'nurse')) return egg;
  if (c.type === 'none') {
    const gate = readyGate(s);
    if (gate) return { x: gate.rect.x + gate.rect.w / 2, y: gate.rect.y + gate.rect.h / 2 };
    const bug = activeBugs(s).find((b) => !b.bug.chased);
    if (bug) return bug.def.at;
    if (s.extras.chest) return s.extras.chest;
  }
  return nearestFood(s);
}

function nearestFood(s: GameState): Point | null {
  const dug = dugSet(s);
  let best: Point | null = null;
  let dist = Infinity;
  const land = landOf(s);
  for (const n of land.nodes) {
    if (n.gives !== 'food' || !roomIsOpen(land, dug, n.room) || (s.nodes[n.id] ?? 0) < 1) continue;
    const d = Math.abs(n.at.x - s.scout.x) + Math.abs(n.at.y - s.scout.y);
    if (d < dist) {
      dist = d;
      best = n.at;
    }
  }
  return best;
}
