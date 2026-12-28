/** What the helpers got done while the game was closed. Bounded, applied once, never takes anything away. */
import { findPath } from './path';
import { roomIsOpen } from './lands';
import { dugSet, landOf, readyGate } from './rules';
import type { GameState } from './state';
import { gridFor, hatch, digSpot } from './sim';
import { stats } from './upgrades';
import { PANTRY_SPOT } from './world';

export const OFFLINE_CAP_SECONDS = 8 * 3600;
const MIN_SECONDS = 60;
/** Away from the screen the colony works at half pace. */
const PACE = 0.5;

export interface Report { seconds: number; food: number; pebbles: number; hatched: number; dug: string[] }

export function applyOffline(s: GameState, now: number): Report | null {
  const elapsed = (now - s.savedAt) / 1000;
  // Always move the stamp, so the same time can never be paid twice (and a clock set back pays nothing).
  s.savedAt = now;
  if (!Number.isFinite(elapsed) || elapsed < MIN_SECONDS) return null;
  const seconds = Math.min(elapsed, OFFLINE_CAP_SECONDS);
  const report: Report = { seconds, food: 0, pebbles: 0, hatched: 0, dug: [] };
  const st = stats(s.upgrades);

  for (const egg of [...s.eggs]) {
    if (egg.where !== 'bed') continue;
    if (egg.left <= seconds) {
      hatch(s, egg, []);
      report.hatched++;
    } else egg.left -= seconds;
  }

  const dug = dugSet(s);
  const grid = gridFor(s);
  const sources = landOf(s).nodes.filter((n) => roomIsOpen(landOf(s), dug, n.room));
  const rate = (gives: 'food' | 'pebble', workers: number): number => {
    const options = sources.filter((n) => n.gives === gives).map((n) => {
      const path = findPath(grid, PANTRY_SPOT, n.at);
      const trip = path ? (2 * path.length) / (st.speed * st.helperPace) + (st.carry * 0.55) / st.handSpeed : Infinity;
      return { perSecond: st.carry / trip, limit: n.regrow * st.regrowth, value: n.value * (gives === 'food' ? st.foodWorth : st.pebbleWorth) };
    });
    if (!options.length || !workers) return 0;
    // Split the workers over the sources; no source gives more than it regrows.
    return options.reduce((sum, o) => sum + Math.min((o.perSecond * workers) / options.length, o.limit) * o.value, 0);
  };
  const count = (role: string): number => s.helpers.filter((h) => h.role === role).length;

  let diggers = count('digger');
  const gate = diggers ? readyGate(s) : undefined;
  if (gate && digSpot(s, gate)) {
    const g = s.gates[gate.id]!;
    g.work = Math.min(gate.work, g.work + diggers * st.digPerSecond * 0.5 * seconds * PACE);
    if (g.work >= gate.work) {
      g.dug = true;
      report.dug.push(gate.id);
      report.food += Math.round(gate.reward.food * st.loot);
      report.pebbles += Math.round(gate.reward.pebbles * st.loot);
    }
    diggers = 0;
  }
  report.food += Math.floor(rate('food', s.helpers.length - count('digger')) * seconds * PACE);
  report.pebbles += Math.floor(rate('pebble', diggers) * seconds * PACE);

  report.food = Math.max(0, Math.min(report.food, st.pantryMax - s.food));
  s.food += report.food;
  s.pebbles += report.pebbles;
  return report;
}
