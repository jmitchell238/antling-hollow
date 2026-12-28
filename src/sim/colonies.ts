/** Every land keeps its own colony. The one being played is the state itself; the rest wait in `others`. */
import { landFor } from './lands';
import { allDone, roleForHatch } from './rules';
import { freshLand, newGame, type Colony, type GameState } from './state';
import { SCOUT_HOME } from './world';

export const newestLand = (s: GameState): number => Math.max(s.land, ...Object.keys(s.others).map(Number));

/** A finished colony for a land whose own one was never kept (saves from before colonies could be revisited). */
function rebuilt(land: number, now: number): Colony {
  const s = { ...newGame(now), ...freshLand(land) };
  for (const g of landFor(land).gates) s.gates[g.id] = { work: g.work, dug: true };
  for (const b of s.bugs) b.chased = true;
  const count = Math.max(...landFor(land).gates.map((g) => g.needs.helpers ?? 0));
  const home = { x: SCOUT_HOME.x, y: SCOUT_HOME.y, px: SCOUT_HOME.x, py: SCOUT_HOME.y };
  for (let i = 0; i < count; i++) {
    s.helpers.push({ id: s.nextId++, role: roleForHatch(i), ...home, face: 1, moving: false, carry: { type: 'none' }, task: null, path: [], wait: (i % 10) * 0.3, turn: 0 });
  }
  Object.assign(s.upgrades, { carry: 3, speed: 3, dig: 3, hatch: 3, nest: Math.ceil((count - 4) / 3), guard: 2, pantry: 2 });
  s.scout.hearts = 5;
  Object.assign(s, { food: 100, pebbles: 30 });
  const { others: _, ...colony } = s;
  return colony;
}

export const colonyAt = (s: GameState, land: number): Colony => (land === s.land ? s : s.others[land] ?? rebuilt(land, s.savedAt));

/** A new land opens once the newest one is all explored, wherever the player happens to be. */
export const canTravel = (s: GameState): boolean => allDone({ ...colonyAt(s, newestLand(s)), others: {} });

/** How far the newest land is toward opening the next one: every dig done and every bug chased. */
export function unlockProgress(s: GameState): { dug: number; digs: number; chased: number; bugs: number } {
  const c = colonyAt(s, newestLand(s));
  const gates = Object.values(c.gates);
  return { dug: gates.filter((g) => g.dug).length, digs: gates.length, chased: c.bugs.filter((b) => b.chased).length, bugs: c.bugs.length };
}

/** Put the current colony away and take up another. */
function swap(s: GameState, next: Colony, now: number): void {
  const { others, ...current } = s;
  others[s.land] = JSON.parse(JSON.stringify({ ...current, savedAt: now })) as Colony;
  delete others[next.land];
  Object.assign(s, next, { others });
}

/** Go back (or forward) to a land already reached. Its helpers are as they were left. */
export function visit(s: GameState, land: number, now: number): boolean {
  if (land === s.land || land < 0 || land > newestLand(s)) return false;
  swap(s, colonyAt(s, land), now);
  return true;
}

/** March on to a brand new land and start a new colony there, with one more thing to play with. */
export function travel(s: GameState, now = s.savedAt): boolean {
  if (!canTravel(s)) return false;
  const { others: _, ...fresh } = { ...newGame(now), ...freshLand(newestLand(s) + 1) };
  swap(s, fresh, now);
  return true;
}
