/** Three saves live in this game's own IndexedDB, each with the previous copy kept as a backup. */
import { parseSave, serialize } from '../sim/save';
import type { GameState } from '../sim/state';

const DB = 'antling-hollow';
const STORE = 'save';
export const SLOTS = [1, 2, 3] as const;
export type Slot = (typeof SLOTS)[number];

/** Slot 1 keeps the names from when there was only one save, so that colony is still there. */
export const slotKeys = (slot: Slot): [string, string] => (slot === 1 ? ['current', 'backup'] : [`current${slot}`, `backup${slot}`]);

export const pickSave = (current: unknown, backup: unknown): GameState | null =>
  (typeof current === 'string' ? parseSave(current) : null) ?? (typeof backup === 'string' ? parseSave(backup) : null);

let db: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  return (db ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}

export async function loadGame(slot: Slot): Promise<GameState | null> {
  try {
    const store = (await open()).transaction(STORE).objectStore(STORE);
    const get = (key: string): Promise<unknown> => new Promise((resolve) => {
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(undefined);
    });
    const [current, backup] = await Promise.all(slotKeys(slot).map(get));
    return pickSave(current, backup);
  } catch {
    return null;
  }
}

export async function saveGame(s: GameState, slot: Slot): Promise<void> {
  const [current, backup] = slotKeys(slot);
  s.savedAt = Date.now();
  const text = serialize(s);
  try {
    const tx = (await open()).transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    // One transaction: the old save becomes the backup only if the new one is written too.
    const old = store.get(current);
    old.onsuccess = () => {
      if (typeof old.result === 'string' && parseSave(old.result)) store.put(old.result, backup);
      store.put(text, current);
    };
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('save failed', err);
  }
}
