/** Creatures and food come from the sprite sheet; the interface icons are small drawings made here. */
import type { BugKind, FoodKind } from '../sim/lands';
import { antCell, bugCell, itemCell, queenCell, type AntAction, type AntLook, type Cell } from './atlas';

const INK = '#3a2418';
export type Draw = (g: CanvasRenderingContext2D) => void;

const cache = new Map<string, HTMLCanvasElement>();
/** A sprite drawn once on a 100x100 board and reused. */
export function sprite(key: string, draw: Draw, size = 128): HTMLCanvasElement {
  let c = cache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!;
    g.scale(size / 100, size / 100);
    g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = INK;
    g.lineWidth = 3.5;
    draw(g);
    cache.set(key, c);
  }
  return c;
}

const oval = (g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, outline = true, turn = 0): void => {
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (outline) g.stroke();
};
const line = (g: CanvasRenderingContext2D, pts: number[], color = INK, width = 3.5): void => {
  g.beginPath();
  g.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
  g.strokeStyle = INK;
  g.lineWidth = 3.5;
};
let sheet: HTMLImageElement;

export async function loadSheet(): Promise<void> {
  const img = new Image();
  img.src = `${import.meta.env.BASE_URL}art/atlas.png`;
  await img.decode();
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
export const foodSprite = (kind: FoodKind): HTMLCanvasElement => cut(`food:${kind}`, itemCell(kind));
export const bugSprite = (kind: BugKind): HTMLCanvasElement => cut(`bug:${kind}`, bugCell(kind, false, 0));

export type IconName = 'food' | 'pebble' | 'ant' | 'up' | 'helpers' | 'sound' | 'mute' | 'home' | 'gear' | 'heart' | 'lock' | 'dig' | 'land';

export function icon(name: IconName): HTMLCanvasElement {
  if (name === 'food') return foodSprite('berry');
  if (name === 'ant') return antSprite('forager');
  if (name === 'pebble') return cut('pebble', itemCell('pebble'));
  return sprite(`icon:${name}`, (g) => {
    g.lineWidth = 6;
    if (name === 'up') {
      g.beginPath();
      for (const [x, y] of [[50, 10], [88, 50], [66, 50], [66, 88], [34, 88], [34, 50], [12, 50]]) g.lineTo(x!, y!);
      g.closePath();
      g.fillStyle = '#ffd23c';
      g.fill();
      g.stroke();
    } else if (name === 'helpers') {
      g.drawImage(antSprite('forager'), 0, 0, 66, 66);
      g.drawImage(antSprite('digger'), 34, 34, 68, 68);
    } else if (name === 'sound' || name === 'mute') {
      g.beginPath();
      for (const [x, y] of [[12, 38], [28, 38], [50, 18], [50, 82], [28, 62], [12, 62]]) g.lineTo(x!, y!);
      g.closePath();
      g.fillStyle = '#fff';
      g.fill();
      g.stroke();
      if (name === 'sound') for (const r of [16, 30]) { g.beginPath(); g.arc(54, 50, r, -0.8, 0.8); g.stroke(); }
      else { line(g, [62, 36, 90, 64], '#d9364f', 9); line(g, [90, 36, 62, 64], '#d9364f', 9); }
    } else if (name === 'home') {
      g.beginPath();
      for (const [x, y] of [[50, 12], [92, 50], [80, 50], [80, 88], [20, 88], [20, 50], [8, 50]]) g.lineTo(x!, y!);
      g.closePath();
      g.fillStyle = '#ffd9a0';
      g.fill();
      g.stroke();
      oval(g, 50, 70, 12, 18, '#8a5a34');
    } else if (name === 'gear') {
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        line(g, [50 + 24 * Math.cos(a), 50 + 24 * Math.sin(a), 50 + 40 * Math.cos(a), 50 + 40 * Math.sin(a)], INK, 14);
      }
      oval(g, 50, 50, 28, 28, '#d9d2c5');
      oval(g, 50, 50, 11, 11, INK, false);
    } else if (name === 'land') {
      line(g, [50, 92, 50, 20], '#8a5a34', 11);
      g.beginPath();
      for (const [x, y] of [[18, 14], [70, 14], [92, 30], [70, 46], [18, 46]]) g.lineTo(x!, y!);
      g.closePath();
      g.fillStyle = '#ffd23c';
      g.fill();
      g.stroke();
      line(g, [34, 30, 62, 30], INK, 6);
    } else if (name === 'heart') {
      g.beginPath();
      g.moveTo(50, 86);
      g.bezierCurveTo(-8, 46, 18, 2, 50, 30);
      g.bezierCurveTo(82, 2, 108, 46, 50, 86);
      g.fillStyle = '#ef4d63';
      g.fill();
      g.stroke();
    } else if (name === 'lock') {
      g.beginPath();
      g.arc(50, 42, 20, Math.PI, 0);
      g.stroke();
      g.fillStyle = '#ffd23c';
      g.fillRect(20, 42, 60, 46);
      g.strokeRect(20, 42, 60, 46);
      oval(g, 50, 63, 7, 9, INK, false);
    } else {
      line(g, [24, 84, 66, 34], '#9b6a45', 12);
      g.beginPath();
      g.moveTo(40, 14);
      g.quadraticCurveTo(80, 14, 88, 58);
      g.quadraticCurveTo(70, 34, 40, 14);
      g.fillStyle = '#b9c2cc';
      g.fill();
      g.stroke();
    }
  });
}
