/** Creatures and food come from the sprite sheet; the interface icons are small drawings made here. */
import type { BugKind, FeatureId, FoodKind } from '../sim/lands';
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
export const foodSprite = (kind: FoodKind): HTMLCanvasElement => (kind === 'honey' ? honey() : cut(`food:${kind}`, itemCell(kind)));
export const bugSprite = (kind: BugKind): HTMLCanvasElement => cut(`bug:${kind}`, bugCell(kind, false, 0));

export type IconName = 'food' | 'pebble' | 'ant' | 'up' | 'helpers' | 'sound' | 'mute' | 'home' | 'gear' | 'heart' | 'lock' | 'dig' | 'land' | 'menu';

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
    } else if (name === 'menu') {
      for (const y of [24, 50, 76]) line(g, [20, y, 80, y], INK, 13);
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

/* ---- the new things of later lands ------------------------------------- */

/** A rounded, lit ball: light from the top left, like the rest of the art. */
function ball(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, light: string, dark: string, turn = 0): void {
  const shade = g.createRadialGradient(x - rx * 0.35, y - ry * 0.4, 1, x, y, Math.max(rx, ry) * 1.1);
  shade.addColorStop(0, light);
  shade.addColorStop(1, dark);
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  g.fillStyle = shade;
  g.fill();
  g.stroke();
}

const honey = (): HTMLCanvasElement => sprite('honey', (g) => {
  for (const [x, y, r] of [[38, 62, 22], [66, 58, 19], [53, 34, 17]] as const) {
    ball(g, x, y, r, r, '#fff3b0', '#e89a12');
    oval(g, x - r * 0.35, y - r * 0.4, r * 0.22, r * 0.16, 'rgba(255,255,255,0.9)', false);
  }
});

export const aphidSprite = (): HTMLCanvasElement => sprite('aphids', (g) => {
  ball(g, 50, 80, 46, 14, '#9be06a', '#3f8a2b', -0.06);
  for (const [x, y, r] of [[28, 62, 15], [72, 60, 16], [50, 42, 18]] as const) {
    for (const side of [-1, 1]) line(g, [x + side * 4, y + r * 0.5, x + side * r, y + r * 1.25], INK, 3);
    ball(g, x, y, r, r * 0.82, '#e4ffb8', '#69b52e');
    ball(g, x + r * 0.9, y - r * 0.25, r * 0.45, r * 0.42, '#d2f79c', '#4f9a22');
    oval(g, x + r * 1.05, y - r * 0.38, 2.6, 2.6, INK, false);
  }
}, 160);

export function featureSprite(id: FeatureId): HTMLCanvasElement {
  if (id === 'aphids') return aphidSprite();
  return sprite(`feature:${id}`, (g) => {
    if (id === 'chest') {
      ball(g, 50, 46, 38, 24, '#d99a52', '#8a5324');
      g.fillStyle = '#9c612c';
      g.fillRect(12, 48, 76, 38);
      g.strokeRect(12, 48, 76, 38);
      for (const x of [24, 70]) {
        g.fillStyle = '#ffd23c';
        g.fillRect(x, 28, 8, 58);
        g.strokeRect(x, 28, 8, 58);
      }
      ball(g, 50, 54, 9, 11, '#fff2a8', '#d99a12');
    } else if (id === 'flower') {
      line(g, [50, 96, 50, 52], '#3f8a2b', 9);
      ball(g, 34, 80, 17, 8, '#9be06a', '#3f8a2b', -0.5);
      for (let i = 0; i < 7; i++) {
        const a = (i * Math.PI * 2) / 7;
        ball(g, 50 + 23 * Math.cos(a), 36 + 23 * Math.sin(a), 18, 12, '#ffd0e6', '#e0468c', a);
      }
      ball(g, 50, 36, 14, 14, '#fff3a0', '#f0a514');
    } else if (id === 'holes') {
      ball(g, 50, 54, 46, 40, '#c99462', '#6b4222');
      ball(g, 50, 56, 32, 27, '#3a2418', '#0d0603');
      for (const r of [20, 10]) {
        g.strokeStyle = 'rgba(190,150,255,0.8)';
        g.beginPath();
        g.arc(50, 56, r, r / 6, r / 6 + 4.2);
        g.stroke();
        g.strokeStyle = INK;
      }
    } else if (id === 'ladybug') {
      for (const side of [-1, 1]) for (const at of [34, 52, 70]) line(g, [50 + side * 24, at, 50 + side * 46, at + 8], INK, 5);
      ball(g, 50, 26, 19, 16, '#5a5a66', '#14141c');
      for (const side of [-1, 1]) oval(g, 50 + side * 9, 20, 4.5, 4.5, '#fff', false);
      ball(g, 50, 58, 35, 34, '#ff7a63', '#c01f1f');
      line(g, [50, 26, 50, 90]);
      for (const [x, y] of [[33, 46], [67, 46], [30, 70], [70, 70], [42, 80], [60, 58]] as const) oval(g, x, y, 6.5, 6.5, INK, false);
    } else {
      const glow = g.createRadialGradient(50, 62, 4, 50, 62, 44);
      glow.addColorStop(0, 'rgba(240,255,130,0.95)');
      glow.addColorStop(1, 'rgba(240,255,130,0)');
      g.fillStyle = glow;
      g.fillRect(0, 0, 100, 100);
      for (const side of [-1, 1]) ball(g, 50 + side * 18, 34, 18, 9, 'rgba(255,255,255,0.95)', 'rgba(180,210,255,0.6)', side * 0.6);
      ball(g, 50, 62, 13, 17, '#fffbb0', '#c9d61c');
      ball(g, 50, 40, 11, 11, '#6a5a48', '#2a1c10');
    }
  }, 160);
}
