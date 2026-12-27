/** The ground, sky and tunnels, painted once per change of the map. */
import { COLS, GATES, GROUND_ROW, MEADOW_EDGE, ROWS, buildGrid, isOpen, type GateId } from '../sim/world';

export const T = 40;
/** The painted ground is stored sharper than one unit per pixel, for big laptop screens. */
const SHARP = 1.6;

/** Same speckles every time for the same tile. */
const noise = (a: number, b: number): number => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

export function paintTerrain(dug: ReadonlySet<GateId>, canvas: HTMLCanvasElement): void {
  canvas.width = COLS * T * SHARP;
  canvas.height = ROWS * T * SHARP;
  const g = canvas.getContext('2d')!;
  g.scale(SHARP, SHARP);
  const grid = buildGrid(dug);
  const snowyFrom = MEADOW_EDGE * T;
  const groundY = GROUND_ROW * T;

  for (const [x, w, top, bottom] of [[0, snowyFrom, '#7fcdf5', '#d8f3ff'], [snowyFrom, COLS * T - snowyFrom, '#9fb4dd', '#eef4ff']] as const) {
    const sky = g.createLinearGradient(0, 0, 0, groundY);
    sky.addColorStop(0, top);
    sky.addColorStop(1, bottom);
    g.fillStyle = sky;
    g.fillRect(x, 0, w, groundY);
  }
  for (let i = 0; i < 11; i++) {
    const x = noise(i, 1) * COLS * T, y = 20 + noise(i, 2) * T * 1.6;
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [dx, dy, r] of [[0, 0, 22], [24, -10, 27], [50, 2, 20]] as const) {
      g.beginPath();
      g.arc(x + dx, y + dy, r, 0, Math.PI * 2);
      g.fill();
    }
  }
  for (let i = 0; i < 16; i++) {
    const x = i * 3.1 * T;
    g.fillStyle = x < snowyFrom ? '#a6dc80' : '#d6e4f7';
    g.beginPath();
    g.ellipse(x, groundY, 2.6 * T, (1.1 + noise(i, 3)) * T, 0, Math.PI, 0);
    g.fill();
  }

  // Earth: darker the deeper it goes.
  for (let row = GROUND_ROW; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const frost = col >= MEADOW_EDGE;
      const depth = (row - GROUND_ROW) / (ROWS - GROUND_ROW);
      g.fillStyle = frost ? `hsl(215 22% ${52 - depth * 22}%)` : `hsl(26 48% ${42 - depth * 20}%)`;
      g.fillRect(col * T, row * T, T, T);
      for (let k = 0; k < 3; k++) {
        g.fillStyle = k ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.10)';
        g.beginPath();
        g.arc((col + noise(col + k * 7, row)) * T, (row + noise(col, row + k * 13)) * T, 2 + noise(k, col * row) * 4, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  // Ground line: grass on the meadow, snow on the frost side.
  g.fillStyle = '#5cab3f';
  g.fillRect(0, groundY - 4, snowyFrom, 14);
  g.fillStyle = '#f4f9ff';
  g.fillRect(snowyFrom, groundY - 6, COLS * T - snowyFrom, 18);
  for (let x = 6; x < snowyFrom; x += 13) {
    g.fillStyle = noise(x, 4) > 0.5 ? '#6fc24c' : '#4f9a37';
    g.beginPath();
    g.moveTo(x - 5, groundY);
    g.lineTo(x + noise(x, 5) * 8 - 4, groundY - 8 - noise(x, 6) * 14);
    g.lineTo(x + 5, groundY);
    g.fill();
  }

  // Tunnels and rooms: a soft back wall with a rim where it meets earth.
  for (let row = GROUND_ROW; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (!isOpen(grid, col, row)) continue;
      const frost = col >= MEADOW_EDGE;
      const x = col * T, y = row * T;
      g.fillStyle = frost ? '#c4d8ee' : '#e0b57c';
      g.fillRect(x, y, T, T);
      g.fillStyle = frost ? 'rgba(255,255,255,0.5)' : 'rgba(140,90,45,0.18)';
      g.beginPath();
      g.arc(x + noise(col, row) * T, y + noise(row, col) * T, 2 + noise(col * 3, row) * 3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = frost ? '#f4f9ff' : '#6e4224';
      if (!isOpen(grid, col, row - 1)) g.fillRect(x, y, T, 6);
      if (!isOpen(grid, col - 1, row)) g.fillRect(x, y, 6, T);
      if (!isOpen(grid, col + 1, row)) g.fillRect(x + T - 6, y, 6, T);
      if (!isOpen(grid, col, row + 1)) {
        g.fillStyle = frost ? '#8fa9c9' : '#8a572f';
        g.fillRect(x, y + T - 9, T, 9);
      }
    }
  }

  // Dirt plugs still to be dug.
  for (const gate of GATES) {
    if (dug.has(gate.id)) continue;
    const { x, y, w, h } = gate.rect;
    g.fillStyle = gate.id === 'frost' || gate.id === 'iceCave' ? '#a9d4ee' : '#c98d52';
    g.beginPath();
    g.roundRect(x * T + 2, y * T + 2, w * T - 4, h * T - 4, 12);
    g.fill();
    g.strokeStyle = '#4a2c17';
    g.lineWidth = 4;
    g.stroke();
    for (let i = 0; i < w * h * 3; i++) {
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.beginPath();
      g.arc((x + 0.15 + noise(i, x) * (w - 0.3)) * T, (y + 0.15 + noise(y, i) * (h - 0.3)) * T, 3 + noise(i, i) * 4, 0, Math.PI * 2);
      g.fill();
    }
  }
}
