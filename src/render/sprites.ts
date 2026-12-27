/** All art is drawn here in code: original, no downloads, one light direction (top left), one outline colour. */
import type { Role } from '../sim/state';
import type { BugKind, FoodKind } from '../sim/world';

const INK = '#3a2418';
export type Draw = (g: CanvasRenderingContext2D) => void;

const cache = new Map<string, HTMLCanvasElement>();
/** Posters draw the same art several times larger. */
let detail = 1;
export function setDetail(times: number): void {
  detail = times;
  cache.clear();
}
/** A sprite drawn once on a 100x100 board and reused. */
export function sprite(key: string, draw: Draw, size = 128): HTMLCanvasElement {
  let c = cache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = size * detail;
    const g = c.getContext('2d')!;
    g.scale((size * detail) / 100, (size * detail) / 100);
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
const shine = (g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void => oval(g, x, y, rx, ry, 'rgba(255,255,255,0.45)', false, -0.5);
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
const eye = (g: CanvasRenderingContext2D, x: number, y: number, r: number): void => {
  oval(g, x, y, r, r * 1.15, '#fff');
  oval(g, x + r * 0.25, y + r * 0.15, r * 0.55, r * 0.65, INK, false);
  oval(g, x + r * 0.45, y - r * 0.2, r * 0.22, r * 0.22, '#fff', false);
};

export type AntLook = 'scout' | Role;
const BODY: Record<AntLook, string> = { scout: '#e8583c', forager: '#d98a2b', nurse: '#e27aa0', digger: '#9b6a45', guard: '#5b6b9a' };

type G = CanvasRenderingContext2D;

/** Six jointed legs seen from above; the two tripods swing in turn. */
function legs(g: G, frame: number, hips: number[], spread: number, width = 4.5): void {
  const swing = frame === 1 ? 6 : frame === 2 ? -6 : 0;
  hips.forEach((hx, i) => {
    for (const side of [-1, 1]) {
      const s = swing * ((i + (side > 0 ? 1 : 0)) % 2 ? 1 : -1);
      const reach = (i - 1) * 13;
      line(g, [hx, 50 + side * 6, hx + reach * 0.5 + s * 0.5, 50 + side * spread * 0.8, hx + reach + s, 50 + side * spread], INK, width);
    }
  });
}

/** Two eyes on a head that points right. */
function eyes(g: G, x: number, gap: number, r: number): void {
  for (const side of [-1, 1]) eye(g, x, 50 + side * gap, r);
}

/** Seen from above, facing right (the renderer turns it). Each job has its own gear, so it reads without colour. */
export function antSprite(look: AntLook, frame: number): HTMLCanvasElement {
  return sprite(`ant:${look}:${frame}`, (g) => {
    const color = BODY[look];
    legs(g, frame, [44, 51, 58], 35);
    for (const side of [-1, 1]) {
      line(g, [76, 50 + side * 8, 86, 50 + side * 22, 96, 50 + side * 20]);
      oval(g, 96, 50 + side * 20, 3.5, 3.5, INK, false);
    }
    oval(g, 24, 50, 21, 18, color);
    shine(g, 18, 43, 9, 5);
    oval(g, 50, 50, 13, 11, color);
    oval(g, 74, 50, 17, 19, color);
    eyes(g, 80, 9, 6);
    if (look === 'scout') {
      g.beginPath();
      g.moveTo(62, 33);
      g.lineTo(38, 50);
      g.lineTo(62, 67);
      g.closePath();
      g.fillStyle = '#4fae4a';
      g.fill();
      g.stroke();
    } else if (look === 'forager') {
      oval(g, 28, 50, 20, 13, '#66bb4a');
      line(g, [12, 50, 44, 50], '#2f7d32', 2.5);
    } else if (look === 'nurse') {
      oval(g, 66, 50, 10, 13, '#fff');
      line(g, [66, 43, 66, 57], '#e0436c', 4);
      line(g, [61, 50, 71, 50], '#e0436c', 4);
    } else if (look === 'digger') {
      oval(g, 67, 50, 14, 16, '#ffd23c');
      line(g, [55, 50, 80, 50]);
    } else {
      oval(g, 67, 50, 15, 17, '#b7813f');
      line(g, [58, 40, 76, 60], '#7a5227', 2.5);
      line(g, [58, 60, 76, 40], '#7a5227', 2.5);
      line(g, [52, 50, 44, 50]);
    }
  });
}

export const queenSprite = (): HTMLCanvasElement => sprite('queen', (g) => {
  legs(g, 0, [52, 60, 68], 34);
  for (const side of [-1, 1]) line(g, [80, 50 + side * 8, 90, 50 + side * 22, 97, 50 + side * 20]);
  oval(g, 29, 50, 28, 24, '#b25bc4');
  for (const x of [16, 29, 42]) line(g, [x, 30, x + 3, 50, x, 70], '#8e3fa3', 3);
  shine(g, 20, 38, 11, 6);
  oval(g, 59, 50, 13, 13, '#c56ad2');
  oval(g, 78, 50, 17, 19, '#c56ad2');
  eyes(g, 85, 9, 5.5);
  g.beginPath();
  for (const [x, y] of [[54, 36], [72, 36], [64, 43], [76, 50], [64, 57], [72, 64], [54, 64]]) g.lineTo(x!, y!);
  g.closePath();
  g.fillStyle = '#ffd23c';
  g.fill();
  g.stroke();
  oval(g, 60, 50, 3.5, 3.5, "#e8435a", false);
}, 192);

export const eggSprite = (): HTMLCanvasElement => sprite('egg', (g) => {
  oval(g, 50, 56, 26, 34, '#fffaf0');
  oval(g, 40, 62, 5, 5, '#ffe3ad', false);
  oval(g, 62, 46, 4, 4, '#ffe3ad', false);
  shine(g, 39, 40, 7, 12);
});

export const bedSprite = (): HTMLCanvasElement => sprite('bed', (g) => {
  oval(g, 50, 82, 40, 13, '#d9b36c');
  for (let x = 18; x <= 82; x += 16) line(g, [x - 8, 88, x + 8, 76], '#b08a48', 3);
});

export function foodSprite(kind: FoodKind): HTMLCanvasElement {
  return sprite(`food:${kind}`, (g) => {
    if (kind === 'berry' || kind === 'frostberry') {
      const color = kind === 'berry' ? '#e0364f' : '#4aa8e8';
      line(g, [50, 42, 54, 16]);
      oval(g, 68, 22, 16, 8, '#5cb84a', true, -0.4);
      for (const [x, y] of [[33, 63], [66, 61], [50, 78], [49, 47]] as const) {
        oval(g, x, y, 18, 18, color);
        shine(g, x - 6, y - 7, 5, 4);
      }
    } else if (kind === 'seed') {
      for (const [x, y, a] of [[36, 68, -0.6], [64, 68, 0.6], [50, 46, 0]] as const) {
        oval(g, x, y, 14, 22, '#e9b44c', true, a);
        line(g, [x, y - 13, x, y + 13], '#b7822c', 2.5);
        shine(g, x - 5, y - 8, 4, 7);
      }
    } else if (kind === 'mushroom') {
      oval(g, 50, 72, 14, 20, '#f6e8cc');
      g.beginPath();
      g.ellipse(50, 55, 36, 30, 0, Math.PI, 0);
      g.closePath();
      g.fillStyle = '#d9503f';
      g.fill();
      g.stroke();
      for (const [x, y, r] of [[34, 45, 6], [56, 35, 7], [70, 48, 5]] as const) oval(g, x, y, r, r, '#fff', false);
    } else {
      const color = kind === 'crystal' ? '#8fd8ff' : '#c9b6ff';
      for (const [x, h, w] of [[30, 34, 14], [68, 44, 15], [50, 66, 18]] as const) {
        g.beginPath();
        g.moveTo(x, 90 - h);
        g.lineTo(x + w, 90 - h * 0.65);
        g.lineTo(x + w * 0.7, 90);
        g.lineTo(x - w * 0.7, 90);
        g.lineTo(x - w, 90 - h * 0.65);
        g.closePath();
        g.fillStyle = color;
        g.fill();
        g.stroke();
        line(g, [x - w * 0.35, 90 - h * 0.6, x - w * 0.35, 80], '#fff', 4);
      }
    }
  });
}

export function bugSprite(kind: BugKind): HTMLCanvasElement {
  return sprite(`bug:${kind}`, (g) => {
    if (kind === 'spider') {
      for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
        const out = (i - 1.5) * 16;
        line(g, [50, 50 + side * 10, 50 + out * 0.7, 50 + side * 44, 50 + out * 1.4, 50 + side * 38], INK, 4.5);
      }
      oval(g, 36, 50, 26, 26, '#8a5cc0');
      shine(g, 26, 38, 9, 6);
      oval(g, 68, 50, 18, 20, '#9d6fd1');
      eyes(g, 74, 10, 8);
    } else {
      const shell = kind === 'beetle' ? '#2fae7a' : '#9fd6f2';
      legs(g, 0, [34, 48, 62], 40, 5);
      for (const side of [-1, 1]) line(g, [80, 50 + side * 8, 92, 50 + side * 22, 96, 50 + side * 12]);
      oval(g, 40, 50, 33, 29, shell);
      line(g, [8, 50, 72, 50], INK, 2.5);
      shine(g, 28, 36, 11, 6);
      oval(g, 76, 50, 15, 19, kind === 'beetle' ? '#25795a' : '#6cb2da');
      eyes(g, 82, 9, 6.5);
      if (kind === 'frostbug') for (const [x, y] of [[26, 58], [50, 66], [48, 34]] as const) oval(g, x, y, 4, 4, '#fff', false);
    }
  }, 160);
}

export type IconName = 'food' | 'pebble' | 'ant' | 'up' | 'helpers' | 'sound' | 'mute' | 'home' | 'gear' | 'heart' | 'lock' | 'dig';

export function icon(name: IconName): HTMLCanvasElement {
  if (name === 'food') return foodSprite('berry');
  if (name === 'ant') return antSprite('forager', 0);
  return sprite(`icon:${name}`, (g) => {
    g.lineWidth = 6;
    if (name === 'pebble') {
      oval(g, 40, 62, 25, 20, '#8fd8ff');
      oval(g, 66, 48, 20, 18, '#b6e6ff');
    } else if (name === 'up') {
      g.beginPath();
      for (const [x, y] of [[50, 10], [88, 50], [66, 50], [66, 88], [34, 88], [34, 50], [12, 50]]) g.lineTo(x!, y!);
      g.closePath();
      g.fillStyle = '#ffd23c';
      g.fill();
      g.stroke();
    } else if (name === 'helpers') {
      g.drawImage(antSprite('forager', 0), 0, 0, 62, 62);
      g.drawImage(antSprite('digger', 0), 36, 36, 64, 64);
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
