/** Save text in and out. A damaged or foreign save is rejected whole rather than half-loaded. */
import { newExtras } from './extras';
import { LAYOUT, SCHEMA, freshLand, newGame, type Colony, type GameState } from './state';
import { UPGRADES, UPGRADE_IDS } from './upgrades';
import { BEDS, COLS, ROWS, SCOUT_HOME } from './world';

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
    // The map itself has changed since this was saved: same colony, new ground, everyone at home.
    if (s.land > 0 && s.layout !== LAYOUT && s.scout && Array.isArray(s.helpers)) {
      Object.assign(s, freshLand(s.land));
      for (const a of [s.scout, ...s.helpers]) Object.assign(a, SCOUT_HOME, { px: SCOUT_HOME.x, py: SCOUT_HOME.y });
      for (const h of s.helpers) Object.assign(h, { task: null, path: [] });
    }
    s.layout = LAYOUT;
    const x = s.extras;
    if (!x || ![x.boost, x.bloom, x.chestWait, x.snack].every(num) || !Array.isArray(x.flies) || !x.buddy || !inMap(x.buddy)) s.extras = newExtras();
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
    // Each other colony is checked like a save of its own; a damaged one is dropped, not the lot.
    const kept: Record<string, Colony> = {};
    for (const [key, entry] of Object.entries(s.others ?? {})) {
      const read = parseSave(JSON.stringify({ ...entry, others: {} }));
      if (!read || String(read.land) !== key || read.land === s.land) continue;
      const { others: _, ...colony } = read;
      kept[key] = colony;
    }
    s.others = kept;
    return s;
  } catch {
    return null;
  }
}
