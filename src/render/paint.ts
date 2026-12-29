/** The painted art (public/art/paint, cut by tools/cut-art.py): icons, logo, land backdrops and soil. */
import { retry } from '../platform/retry';
import type { ThemeId } from '../sim/lands';

/** In the order they sit on icons.webp, four to a row. */
export const PAINTED = [
  'menu', 'sound', 'mute', 'home',
  'gear', 'helpers', 'up', 'land',
  'heart', 'lock', 'dig', 'treasure',
  'map', 'play', 'star', 'ladybug',
  'aphids', 'chest', 'flower', 'holes',
  'fireflies', 'honey',
] as const;
export type PaintName = (typeof PAINTED)[number];

const CELL = 192;
const THEMES: ThemeId[] = ['meadow', 'creek', 'autumn', 'desert', 'fungus', 'snow', 'night'];

const images = new Map<string, HTMLImageElement>();
export const artUrl = (name: string): string => `${import.meta.env.BASE_URL}art/paint/${name}.webp`;

/** A fresh image for each try: one that has failed stays failed. */
export const loadImage = (src: string): Promise<HTMLImageElement> => retry(async () => {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
});

export async function loadPaint(): Promise<void> {
  await Promise.all(['icons', 'soil', ...THEMES.map((t) => `sky-${t}`)].map(async (name) => {
    images.set(name, await loadImage(artUrl(name)));
  }));
}

export const sky = (theme: ThemeId): HTMLImageElement => images.get(`sky-${theme}`)!;
export const soil = (): HTMLImageElement => images.get('soil')!;

const cut = new Map<PaintName, HTMLCanvasElement>();
export function painted(name: PaintName): HTMLCanvasElement {
  let c = cut.get(name);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = CELL;
    const i = PAINTED.indexOf(name);
    c.getContext('2d')!.drawImage(images.get('icons')!, (i % 4) * CELL, Math.floor(i / 4) * CELL, CELL, CELL, 0, 0, CELL, CELL);
    cut.set(name, c);
  }
  return c;
}
