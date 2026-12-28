/** Creatures and food come from the sprite sheet (made in Figma); icons and the later lands' things are painted. */
import type { BugKind, FeatureId, FoodKind } from '../sim/lands';
import { antCell, bugCell, itemCell, queenCell, type AntAction, type AntLook, type Cell } from './atlas';
import { loadPaint, painted, type PaintName } from './paint';

const cache = new Map<string, HTMLCanvasElement>();
let sheet: HTMLImageElement;

export async function loadSheet(): Promise<void> {
  const img = new Image();
  img.src = `${import.meta.env.BASE_URL}art/atlas.png`;
  await Promise.all([img.decode(), loadPaint()]);
  sheet = img;
}

export function drawCell(g: CanvasRenderingContext2D, cell: Cell, x: number, y: number, size: number): void {
  g.drawImage(sheet, cell.x, cell.y, cell.size, cell.size, x, y, size, size);
}

/** One frame on its own canvas, for buttons and panels. */
function cut(key: string, cell: Cell): HTMLCanvasElement {
  let c = cache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = cell.size;
    drawCell(c.getContext('2d')!, cell, 0, 0, cell.size);
    cache.set(key, c);
  }
  return c;
}

export const antSprite = (look: AntLook, action: AntAction = 'idle', frame = 0): HTMLCanvasElement =>
  cut(`ant:${look}:${action}:${frame}`, antCell(look, action, frame));
export const queenSprite = (): HTMLCanvasElement => cut('queen', queenCell(false, 0));
export const eggSprite = (): HTMLCanvasElement => cut('egg', itemCell('egg'));
export const foodSprite = (kind: FoodKind): HTMLCanvasElement => (kind === 'honey' ? painted('honey') : cut(`food:${kind}`, itemCell(kind)));
export const bugSprite = (kind: BugKind): HTMLCanvasElement => cut(`bug:${kind}`, bugCell(kind, false, 0));
export const aphidSprite = (): HTMLCanvasElement => painted('aphids');
export const featureSprite = (id: FeatureId): HTMLCanvasElement => painted(id);

export type IconName = 'food' | 'pebble' | 'ant' | PaintName;

export function icon(name: IconName): HTMLCanvasElement {
  if (name === 'food') return foodSprite('berry');
  if (name === 'ant') return antSprite('forager');
  if (name === 'pebble') return cut('pebble', itemCell('pebble'));
  return painted(name);
}
