/** The ground, sky and tunnels, painted once per change of the map. */
import { buildGrid, type Land, type ThemeId } from '../sim/lands';
import { COLS, GROUND_ROW, ROWS, isOpen } from '../sim/world';
import { sky, soil } from './paint';

export const T = 40;
/** The painted ground is stored sharper than one unit per pixel, for big laptop screens. */
export const SHARP = 1.6;

/** Same speckles every time for the same tile. */
const noise = (a: number, b: number): number => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

interface Palette {
  /** Hue and saturation of the earth and of tunnel floors; lightness falls with depth. */
  soil: [number, number, number];
  floor: [number, number, number];
  stone: string;
  crumbs: [string, string];
  clods: [string, string[]];
  ground: string;
  blades: string[];
}

const PALETTES: Record<ThemeId, Palette> = {
  meadow: { soil: [25, 46, 34], floor: [33, 52, 71], stone: '#8d7663', crumbs: ['#5d381c', '#70451f'], clods: ['#5f3a1d', ['#8c5a30', '#a56e3d', '#bd8450']], ground: '#4c9433', blades: ['#7fd157', '#55a63a', '#3f8a2b'] },
  creek: { soil: [14, 34, 34], floor: [26, 34, 70], stone: '#7f9698', crumbs: ['#4a2f26', '#5f4033'], clods: ['#4f332a', ['#7d5848', '#93695a', '#a87d6c']], ground: '#2f8f72', blades: ['#6fd3a8', '#3fae86', '#2a8a6a'] },
  autumn: { soil: [18, 55, 30], floor: [30, 58, 68], stone: '#9a7358', crumbs: ['#552a12', '#6c3818'], clods: ['#5c2f14', ['#8f4d22', '#a9602c', '#c27638']], ground: '#8d5a22', blades: ['#f2a63a', '#d9622b', '#f4cd4c'] },
  desert: { soil: [34, 52, 46], floor: [42, 66, 78], stone: '#b39467', crumbs: ['#8a6230', '#a0763c'], clods: ['#8f6834', ['#bd9150', '#cfa361', '#e0b875']], ground: '#d6a24a', blades: [] },
  fungus: { soil: [282, 24, 30], floor: [312, 26, 72], stone: '#8c7a99', crumbs: ['#3f2650', '#523366'], clods: ['#432956', ['#6b4a82', '#7d5996', '#916bab']], ground: '#5d3f86', blades: ['#b58be0', '#8c63bd', '#6d49a0'] },
  snow: { soil: [215, 22, 46], floor: [212, 40, 84], stone: '#8ea0b8', crumbs: ['#b9cbe0', '#e8f1fb'], clods: ['#6c9cc0', ['#8fbfe0', '#a9d4ee', '#c6e6fa']], ground: '#f4f9ff', blades: [] },
  night: { soil: [245, 24, 27], floor: [228, 30, 68], stone: '#6d7296', crumbs: ['#2a2a4c', '#3b3b66'], clods: ['#2f2f55', ['#50507f', '#5e5e92', '#7070a8']], ground: '#2f6b55', blades: ['#56a887', '#3d8468', '#2b6450'] },
};

/** The painted view above the ground line, repeated mirror-fashion so the joins do not show. */
function backdrop(g: CanvasRenderingContext2D, theme: ThemeId, left: number, width: number, groundY: number): void {
  const img = sky(theme);
  const tall = groundY + 8;
  const wide = (img.width * tall) / img.height;
  g.save();
  g.beginPath();
  g.rect(left, 0, width, tall);
  g.clip();
  for (let i = 0, x = left; x < left + width; i++, x += wide) {
    g.save();
    g.translate(x + (i % 2 ? wide : 0), 0);
    g.scale(i % 2 ? -1 : 1, 1);
    g.drawImage(img, 0, 0, wide + 0.5, tall);
    g.restore();
  }
  g.restore();
}

/** Painted grain over flat colour, so earth and floors have the same hand-made surface as the rest. */
function grain(g: CanvasRenderingContext2D, where: () => void, strength: number): void {
  const tile = soil();
  const size = T * 6;
  g.save();
  g.beginPath();
  where();
  g.clip();
  g.globalCompositeOperation = 'soft-light';
  g.globalAlpha = strength;
  for (let y = GROUND_ROW * T; y < ROWS * T; y += size) for (let x = 0; x < COLS * T; x += size) g.drawImage(tile, x, y, size, size);
  g.restore();
}

export function paintTerrain(land: Land, dug: ReadonlySet<string>, canvas: HTMLCanvasElement): void {
  canvas.width = COLS * T * SHARP;
  canvas.height = ROWS * T * SHARP;
  const g = canvas.getContext('2d')!;
  g.scale(SHARP, SHARP);
  const grid = buildGrid(land, dug);
  const snowyFrom = land.frostFrom * T;
  const groundY = GROUND_ROW * T;
  const here = PALETTES[land.theme], snow = PALETTES.snow;
  const at = (x: number): Palette => (x >= snowyFrom ? snow : here);
  /** The stretches of different weather across the map, as [left, width, colours]. */
  const bands = ([[0, snowyFrom, here], [snowyFrom, COLS * T - snowyFrom, snow]] as const).filter(([, w]) => w > 0);

  for (const [x, w] of bands) backdrop(g, x >= snowyFrom ? 'snow' : land.theme, x, w, groundY);

  const dot = (x: number, y: number, rx: number, ry: number, fill: string, turn = 0): void => {
    g.fillStyle = fill;
    g.beginPath();
    g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    g.fill();
  };
  // Earth: darker the deeper it goes, full of grain.
  for (let row = GROUND_ROW; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const [h, sat, light] = at(col * T).soil;
      const depth = (row - GROUND_ROW) / (ROWS - GROUND_ROW);
      g.fillStyle = `hsl(${h} ${sat}% ${light - depth * 18}%)`;
      g.fillRect(col * T, row * T, T + 0.5, T + 0.5);
    }
  }
  for (let i = 0; i < 26000; i++) {
    const x = noise(i, 11) * COLS * T, y = groundY + noise(i, 12) * (ROWS * T - groundY);
    const r = 0.6 + noise(i, 13) * 2.2;
    dot(x, y, r, r * 0.8, noise(i, 14) > 0.55 ? 'rgba(255,214,160,0.16)' : 'rgba(20,8,0,0.22)', noise(i, 15) * 3);
  }
  grain(g, () => g.rect(0, groundY, COLS * T, ROWS * T - groundY), 0.9);
  // Buried stones, lit from the top left.
  for (let i = 0; i < 260; i++) {
    const x = noise(i, 21) * COLS * T, y = groundY + 20 + noise(i, 22) * (ROWS * T - groundY - 30);
    const r = 4 + noise(i, 23) * noise(i, 25) * 13;
    const turn = noise(i, 24) * 3;
    dot(x + 2, y + 3, r, r * 0.72, 'rgba(0,0,0,0.3)', turn);
    dot(x, y, r, r * 0.72, at(x).stone, turn);
    dot(x - r * 0.22, y - r * 0.22, r * 0.55, r * 0.34, 'rgba(255,255,255,0.28)', turn);
  }
  // Roots reaching down from the grass.
  g.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    let x = noise(i, 31) * Math.min(snowyFrom || COLS * T, COLS * T), y = groundY + 4;
    let width = 3.5;
    g.strokeStyle = 'rgba(226,190,140,0.5)';
    for (let k = 0; k < 4 + noise(i, 32) * 6; k++) {
      const nx = x + (noise(i, k + 33) - 0.5) * 22, ny = y + 8 + noise(k, i) * 12;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + (noise(k, i + 2) - 0.5) * 20, (y + ny) / 2, nx, ny);
      g.stroke();
      x = nx;
      y = ny;
      width = Math.max(0.6, width * 0.75);
    }
  }
  // Ground line with grass, leaves or whatever this land grows.
  for (const [x, w, p] of bands) {
    g.fillStyle = p.ground;
    g.fillRect(x, groundY - 5, w, 15);
  }
  for (let i = 0; i < 900; i++) {
    const x = noise(i, 41) * COLS * T;
    const blades = at(x).blades;
    if (!blades.length) continue;
    g.strokeStyle = blades[i % blades.length]!;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, groundY + 2);
    g.quadraticCurveTo(x + (noise(i, 42) - 0.5) * 6, groundY - 8, x + (noise(i, 43) - 0.5) * 16, groundY - 6 - noise(i, 44) * 16);
    g.stroke();
  }

  // Tunnels and rooms: packed floor, shade under the walls, and a crumbly edge.
  const open: [number, number][] = [];
  for (let row = GROUND_ROW; row < ROWS; row++) for (let col = 0; col < COLS; col++) if (isOpen(grid, col, row)) open.push([col, row]);
  for (const [col, row] of open) {
    const [h, sat, light] = at(col * T).floor;
    const depth = (row - GROUND_ROW) / (ROWS - GROUND_ROW);
    g.fillStyle = `hsl(${h} ${sat}% ${light - depth * 13}%)`;
    g.fillRect(col * T, row * T, T + 0.5, T + 0.5);
    for (let i = 0; i < 16; i++) {
      const r = 0.6 + noise(i + col, row) * 1.8;
      dot(col * T + noise(col * 7 + i, row) * T, row * T + noise(row * 5 + i, col) * T, r, r * 0.7, i % 2 ? 'rgba(255,255,255,0.22)' : 'rgba(90,50,20,0.22)', i);
    }
  }
  grain(g, () => { for (const [col, row] of open) g.rect(col * T, row * T, T + 0.5, T + 0.5); }, 0.55);
  const sides = [[0, -1, 18], [-1, 0, 12], [1, 0, 12], [0, 1, 8]] as const;
  for (const [col, row] of open) {
    for (const [dx, dy, deep] of sides) {
      if (isOpen(grid, col + dx, row + dy)) continue;
      const x = col * T, y = row * T;
      const from = { x: x + (dx > 0 ? T : 0), y: y + (dy > 0 ? T : 0) };
      const shade = g.createLinearGradient(from.x, from.y, from.x - dx * deep, from.y - dy * deep);
      shade.addColorStop(0, 'rgba(40,18,4,0.5)');
      shade.addColorStop(1, 'rgba(40,18,4,0)');
      g.fillStyle = shade;
      g.fillRect(dx ? from.x - (dx > 0 ? deep : 0) : x, dy ? from.y - (dy > 0 ? deep : 0) : y, dx ? deep : T, dy ? deep : T);
    }
  }
  for (const [col, row] of open) {
    const crumbs = at(col * T).crumbs;
    for (const [dx, dy] of sides) {
      if (isOpen(grid, col + dx, row + dy)) continue;
      for (let i = 0; i < 7; i++) {
        const along = (i + 0.5) / 7;
        const x = (col + (dx ? (dx > 0 ? 1 : 0) : along)) * T, y = (row + (dy ? (dy > 0 ? 1 : 0) : along)) * T;
        const r = 2.5 + noise(col * 13 + i, row * 7 + dx + dy * 3) * 4.5;
        dot(x, y, r, r * 0.85, crumbs[i % 2]!, i);
      }
    }
  }

  // Loose clods still to be dug: a heap of lumps, each lit from the top left.
  for (const gate of land.gates) {
    if (dug.has(gate.id) || (gate.veiled && gate.needs.dug?.some((id) => !dug.has(id)))) continue;
    const { x, y, w, h } = gate.rect;
    const [back, tones] = (gate.ice ? snow : here).clods;
    g.fillStyle = back;
    g.fillRect(x * T, y * T, w * T, h * T);
    for (let i = 0; i < w * h * 9; i++) {
      const r = 5 + noise(i, x + 51) * 8;
      const cx = x * T + r * 0.6 + noise(i, x + 52) * (w * T - r * 1.2);
      const cy = y * T + r * 0.6 + noise(y + 53, i) * (h * T - r * 1.2);
      const turn = noise(i, y + 54) * 3;
      dot(cx + 2, cy + 3, r, r * 0.8, 'rgba(0,0,0,0.35)', turn);
      dot(cx, cy, r, r * 0.8, tones[i % 3]!, turn);
      dot(cx - r * 0.25, cy - r * 0.28, r * 0.45, r * 0.26, 'rgba(255,255,255,0.3)', turn);
    }
  }
}
