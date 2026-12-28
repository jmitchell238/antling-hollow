/** Save text in and out. A damaged or foreign save is rejected whole rather than half-loaded. */
import { SCHEMA, freshLand, newGame, type GameState } from './state';
import { UPGRADES, UPGRADE_IDS } from './upgrades';
import { BEDS, COLS, ROWS } from './world';

export const serialize = (s: GameState): string => JSON.stringify(s);

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const inMap = (p: { x: unknown; y: unknown }): boolean => num(p.x) && num(p.y) && p.x >= 0 && p.x < COLS && p.y >= 0 && p.y < ROWS;

export function parseSave(text: string): GameState | null {
  try {
    const s = JSON.parse(text) as GameState;
    if (s?.schema !== SCHEMA) return null;
    const blank = newGame(0);
    // Saves from before there were more lands are at home, and name their bugs by kind.
    s.land ??= 0;
    if (!Number.isInteger(s.land) || s.land < 0 || s.land > 100000) return null;
    const here = freshLand(s.land);
    if (Array.isArray(s.bugs)) for (const b of s.bugs as (GameState['bugs'][number] & { kind?: string })[]) b.id ??= b.kind!;
    const counts = [s.time, s.savedAt, s.food, s.pebbles, s.queenFed, s.nextId, s.hatched];
    if (!counts.every((v) => num(v) && v >= 0)) return null;
    if (!inMap(s.scout) || !s.scout.carry?.type || !num(s.scout.hearts)) return null;
    if (!Array.isArray(s.helpers) || !s.helpers.every((h) => inMap(h) && h.carry?.type && Array.isArray(h.path) && num(h.id))) return null;
    if (!Array.isArray(s.eggs) || !s.eggs.every((e) => inMap(e) && num(e.left) && num(e.id) && (e.where !== 'bed' || !!BEDS[e.bed]))) return null;
    if (!Object.keys(here.gates).every((id) => num(s.gates?.[id]?.work))) return null;
    // Upgrades added later start at nothing; the first seven have always been there.
    if (!s.upgrades || !UPGRADE_IDS.every((id) => num(UPGRADES[id].unlock ? (s.upgrades[id] ??= 0) : s.upgrades[id]))) return null;
    if (!Array.isArray(s.bugs) || s.bugs.length !== here.bugs.length || !s.bugs.every((b) => here.bugs.some((h) => h.id === b.id) && num(b.courage) && num(b.away))) return null;
    // Saves from before the surface became one row: bring ants down onto it.
    for (const p of [s.scout, ...s.helpers, ...s.helpers.flatMap((h) => h.path)]) if (p.y < 4) p.y = 4.5;
    s.nodes = { ...here.nodes, ...s.nodes };
    if (!Array.isArray(s.stocked)) s.stocked = [];
    return s;
  } catch {
    return null;
  }
}
