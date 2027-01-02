import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import clips from '../src/audio/clips.json';
import { createJukebox, createShuffle } from '../src/audio/jukebox';
import { PLACES, SONGS, placeFor, songFiles } from '../src/audio/songs';
import { pickTake, readSwitches } from '../src/platform/audio';
import { cueFor } from '../src/platform/cues';
import { newGame } from '../src/sim/state';
import { BEDS, PANTRY_SPOT, QUEEN_SPOT } from '../src/sim/world';

// Song names only (they are big); the effects whole, to weigh them.
const songs = Object.keys(import.meta.glob('../public/audio/music/*.mp3'));
const effects = import.meta.glob<string>('../public/audio/sfx/*.mp3', { eager: true, query: '?inline', import: 'default' });
const credits = import.meta.glob<string>('../CREDITS.md', { eager: true, query: '?raw', import: 'default' })['../CREDITS.md']!;
const bytes = (file: string): number => Math.floor((effects[`../public/${file}`]!.split(',')[1]!.length * 3) / 4);

describe('songs and recordings', () => {
  it('has every song file, credited, and playing somewhere', () => {
    const placed = new Set(Object.values(PLACES).flatMap((p) => p.ids));
    expect(SONGS).toHaveLength(8);
    for (const s of SONGS) {
      expect(songs, s.file).toContain(`../public/${s.file}`);
      expect(placed.has(s.id), s.id).toBe(true);
      expect(s.licenseUrl).toContain('creativecommons.org/licenses/by/4.0');
      expect(credits).toContain(`"${s.title}"`);
    }
    for (const id of placed) expect(SONGS.some((s) => s.id === id), id).toBe(true);
    expect([placeFor('meadow'), placeFor('night')]).toEqual(['day', 'calm']);
  });
  it('has small effect files, with three or more takes of the common ones', () => {
    for (const c of Object.values(clips)) for (const f of c.files) expect(bytes(f), f).toBeLessThan(40_000);
    for (const name of ['tap', 'pickup', 'pebble', 'step', 'grass', 'deposit', 'dig'] as const) expect(clips[name].files.length).toBeGreaterThanOrEqual(3);
  });
  it('never repeats a take', () => {
    expect(pickTake(['a', 'b'], 'a', 0)).toBe('b');
    expect(pickTake(['a'], 'a', 0.9)).toBe('a');
    expect(pickTake([], undefined, 0)).toBeNull();
  });
});

describe('switches', () => {
  const from = (saved: Record<string, string>) => readSwitches((k) => saved[k] ?? null);
  it('turns both off for a save that was muted, and on otherwise', () => {
    expect(from({ 'antling-hollow:muted': '1' })).toEqual({ music: false, sounds: false });
    expect(from({})).toEqual({ music: true, sounds: true });
  });
  it('lets the new switches overrule the old mute', () => {
    expect(from({ 'antling-hollow:muted': '1', 'antling-hollow:music': '1' })).toEqual({ music: true, sounds: false });
    expect(from({ 'antling-hollow:sounds': '0' })).toEqual({ music: true, sounds: false });
  });
});

describe('cues', () => {
  const s = newGame(0);
  const put = (p: { x: number; y: number }): void => void Object.assign(s.scout, p);
  it('tells the queen, the leaf beds and the pantry apart', () => {
    put(QUEEN_SPOT);
    expect(cueFor({ type: 'deposit', at: QUEEN_SPOT }, s)?.name).toBe('feed');
    put(BEDS[0]!);
    expect(cueFor({ type: 'deposit', at: BEDS[0]! }, s)?.name).toBe('nest');
    put(PANTRY_SPOT);
    expect(cueFor({ type: 'deposit', at: PANTRY_SPOT }, s)?.name).toBe('deposit');
  });
  it('keeps quiet about helpers far away, and about a full pantry when carrying nothing', () => {
    put({ x: 30, y: 4.5 });
    expect(cueFor({ type: 'pickup', at: { x: 2, y: 20 } }, s)).toBeNull();
    put(PANTRY_SPOT);
    expect(cueFor({ type: 'full', at: PANTRY_SPOT }, s)).toBeNull();
    s.scout.carry = { type: 'food', units: 1, value: 1 };
    expect(cueFor({ type: 'full', at: PANTRY_SPOT }, s)).toEqual({ name: 'full', gap: 8 });
  });
});

describe('shuffle', () => {
  it('plays every song before any repeats, never the same twice running', () => {
    const ids = [...PLACES.day.ids];
    const shuffle = createShuffle(ids, null);
    const played: string[] = [];
    for (let i = 0; i < 36; i++) {
      const id = shuffle.pick(ids, played.at(-1))!;
      shuffle.take(id);
      expect(id).not.toBe(played.at(-1));
      played.push(id);
    }
    for (let i = 0; i < 36; i += ids.length) expect(new Set(played.slice(i, i + ids.length)).size).toBe(ids.length);
  });
});

class FakeAudio {
  static all: FakeAudio[] = [];
  src = '';
  volume = 1;
  paused = true;
  currentTime = 0;
  private handlers: Record<string, () => void> = {};
  constructor() { FakeAudio.all.push(this); }
  addEventListener(type: string, fn: () => void): void { this.handlers[type] = fn; }
  play(): Promise<void> { this.paused = false; return Promise.resolve(); }
  pause(): void { this.paused = true; }
  end(): void { this.paused = true; this.handlers['ended']?.(); }
}

describe('music player', () => {
  const cache = new Map<string, string>();
  let on = true;
  const make = () => createJukebox({ game: 'antling-hollow', files: songFiles('/g/'), places: PLACES, enabled: () => on, random: () => 0.1 });
  const settle = (ms = 2000) => vi.advanceTimersByTimeAsync(ms);
  const sounding = () => FakeAudio.all.filter((a) => !a.paused && a.src.startsWith('blob:song'));

  beforeEach(() => {
    vi.useFakeTimers();
    FakeAudio.all = [];
    cache.clear();
    on = true;
    vi.stubGlobal('Audio', FakeAudio);
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    vi.stubGlobal('caches', {
      open: async () => ({
        match: async (url: string) => (cache.has(url) ? { blob: async () => cache.get(url) } : undefined),
        put: async (url: string) => void cache.set(url, url),
        keys: async () => [...cache.keys()].map((url) => ({ url })),
        delete: async (r: { url: string }) => cache.delete(r.url),
      }),
    });
    vi.stubGlobal('fetch', async (url: string) => ({ ok: true, status: 200, clone: () => ({}), blob: async () => url }));
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => (typeof b === 'string' ? `blob:song:${b}` : 'blob:silence'));
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('starts at the first tap, fetches all the songs, rests 20 to 60 seconds and goes on with another', async () => {
    const box = make();
    expect(box.status().current).toBeNull();
    box.unlock();
    await settle();
    const first = box.status().current!;
    expect(PLACES.day.ids).toContain(first);
    expect(cache.size).toBe(8);
    (sounding()[0] as FakeAudio).end();
    await settle(19_000);
    expect(box.status().current).toBeNull();
    await settle(42_000);
    expect(box.status().current).not.toBe(first);
    expect(box.status().current).not.toBeNull();
  });
  it('stops for the Music switch', async () => {
    const box = make();
    box.unlock();
    await settle();
    on = false;
    box.refresh();
    expect(box.status().current).toBeNull();
    expect(sounding()).toHaveLength(0);
  });
});
