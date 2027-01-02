/** The songs (credits in tracks.json, written by games-refresh/tools/get_music.py) and which of them play where. */
import type { ThemeId } from '../sim/lands';
import type { Place } from './jukebox';
import tracks from './tracks.json';

export const SONGS: readonly { id: string; file: string; title: string; author: string; source: string; license: string; licenseUrl: string; changes: string }[] = tracks;

/** `day` is also the start screen's. The dim lands (fungus, snow, night) get the calmer pieces. */
export const PLACES: Record<'day' | 'calm', Place> = {
  day: { ids: ['marty-gots-a-plan', 'industrious-ferret', 'allada', 'ave-marimba', 'bumba-crossing', 'slow-heat'], gap: [20, 60] },
  calm: { ids: ['kalimba-relaxation-music', 'slow-heat', 'groove-grove', 'bumba-crossing'], gap: [20, 60] },
};

const CALM: ReadonlySet<ThemeId> = new Set<ThemeId>(['fungus', 'snow', 'night']);
export const placeFor = (theme: ThemeId): 'day' | 'calm' => (CALM.has(theme) ? 'calm' : 'day');

export const songFiles = (base: string): Record<string, string> => Object.fromEntries(SONGS.map((s) => [s.id, base + s.file]));
