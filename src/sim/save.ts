/** Save text in and out. A damaged or foreign save is rejected whole rather than half-loaded. */
import { SCHEMA, newGame, type GameState } from './state';
import { BEDS, COLS, ROWS } from './world';

export const serialize = (s: GameState): string => JSON.stringify(s);

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const inMap = (p: { x: unknown; y: unknown }): boolean => num(p.x) && num(p.y) && p.x >= 0 && p.x < COLS && p.y >= 0 && p.y < ROWS;

export function parseSave(text: string): GameState | null {
  try {
    const s = JSON.parse(text) as GameState;
    if (s?.schema !== SCHEMA) return null;
    const blank = newGame(0);
    const counts = [s.time, s.savedAt, s.food, s.pebbles, s.queenFed, s.nextId, s.hatched];
    if (!counts.every((v) => num(v) && v >= 0)) return null;
    if (!inMap(s.scout) || !s.scout.carry?.type || !num(s.scout.hearts)) return null;
    if (!Array.isArray(s.helpers) || !s.helpers.every((h) => inMap(h) && h.carry?.type && Array.isArray(h.path) && num(h.id))) return null;
    if (!Array.isArray(s.eggs) || !s.eggs.every((e) => inMap(e) && num(e.left) && num(e.id) && (e.where !== 'bed' || !!BEDS[e.bed]))) return null;
    if (!Object.keys(blank.gates).every((id) => num(s.gates?.[id as keyof GameState['gates']]?.work))) return null;
    if (!Object.keys(blank.upgrades).every((id) => num(s.upgrades?.[id as keyof GameState['upgrades']]))) return null;
    if (!Array.isArray(s.bugs) || s.bugs.length !== blank.bugs.length || !s.bugs.every((b) => num(b.courage) && num(b.away))) return null;
    // Saves from before the surface became one row: bring ants down onto it.
    for (const p of [s.scout, ...s.helpers, ...s.helpers.flatMap((h) => h.path)]) if (p.y < 4) p.y = 4.5;
    s.nodes = { ...blank.nodes, ...s.nodes };
    if (!Array.isArray(s.stocked)) s.stocked = [];
    return s;
  } catch {
    return null;
  }
}
