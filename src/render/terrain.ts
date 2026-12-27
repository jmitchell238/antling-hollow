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

  const dot = (x: number, y: number, rx: number, ry: number, fill: string, turn = 0): void => {
    g.fillStyle = fill;
    g.beginPath();
    g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    g.fill();
  };
  // Earth: darker the deeper it goes, full of grain.
  for (let row = GROUND_ROW; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const frost = col >= MEADOW_EDGE;
      const depth = (row - GROUND_ROW) / (ROWS - GROUND_ROW);
      g.fillStyle = frost ? `hsl(215 22% ${46 - depth * 20}%)` : `hsl(25 46% ${34 - depth * 17}%)`;
      g.fillRect(col * T, row * T, T + 0.5, T + 0.5);
    }
  }
  for (let i = 0; i < 26000; i++) {
    const x = noise(i, 11) * COLS * T, y = groundY + noise(i, 12) * (ROWS * T - groundY);
    const r = 0.6 + noise(i, 13) * 2.2;
    dot(x, y, r, r * 0.8, noise(i, 14) > 0.55 ? 'rgba(255,214,160,0.16)' : 'rgba(20,8,0,0.22)', noise(i, 15) * 3);
  }
  // Buried stones, lit from the top left.
  for (let i = 0; i < 260; i++) {
    const x = noise(i, 21) * COLS * T, y = groundY + 20 + noise(i, 22) * (ROWS * T - groundY - 30);
    const r = 4 + noise(i, 23) * noise(i, 25) * 13;
    const turn = noise(i, 24) * 3;
    dot(x + 2, y + 3, r, r * 0.72, 'rgba(0,0,0,0.3)', turn);
    dot(x, y, r, r * 0.72, x >= snowyFrom ? '#8ea0b8' : '#8d7663', turn);
    dot(x - r * 0.22, y - r * 0.22, r * 0.55, r * 0.34, 'rgba(255,255,255,0.28)', turn);
  }
  // Roots reaching down from the grass.
  g.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    let x = noise(i, 31) * snowyFrom, y = groundY + 4;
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
  // Ground line: grass on the meadow, snow on the frost side.
  g.fillStyle = '#4c9433';
  g.fillRect(0, groundY - 4, snowyFrom, 13);
  g.fillStyle = '#f4f9ff';
  g.fillRect(snowyFrom, groundY - 6, COLS * T - snowyFrom, 18);
  for (let i = 0; i < 900; i++) {
    const x = noise(i, 41) * snowyFrom;
    g.strokeStyle = ['#7fd157', '#55a63a', '#3f8a2b'][i % 3]!;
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
    const frost = col >= MEADOW_EDGE;
    const depth = (row - GROUND_ROW) / (ROWS - GROUND_ROW);
    g.fillStyle = frost ? `hsl(212 40% ${84 - depth * 12}%)` : `hsl(33 52% ${71 - depth * 14}%)`;
    g.fillRect(col * T, row * T, T + 0.5, T + 0.5);
    for (let i = 0; i < 16; i++) {
      const r = 0.6 + noise(i + col, row) * 1.8;
      dot(col * T + noise(col * 7 + i, row) * T, row * T + noise(row * 5 + i, col) * T, r, r * 0.7, i % 2 ? 'rgba(255,255,255,0.22)' : 'rgba(90,50,20,0.22)', i);
    }
  }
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
    const frost = col >= MEADOW_EDGE;
    for (const [dx, dy] of sides) {
      if (isOpen(grid, col + dx, row + dy)) continue;
      for (let i = 0; i < 7; i++) {
        const along = (i + 0.5) / 7;
        const x = (col + (dx ? (dx > 0 ? 1 : 0) : along)) * T, y = (row + (dy ? (dy > 0 ? 1 : 0) : along)) * T;
        const r = 2.5 + noise(col * 13 + i, row * 7 + dx + dy * 3) * 4.5;
        dot(x, y, r, r * 0.85, frost ? (i % 2 ? '#e8f1fb' : '#b9cbe0') : (i % 2 ? '#5d381c' : '#70451f'), i);
      }
    }
  }

  // Loose clods still to be dug: a heap of lumps, each lit from the top left.
  for (const gate of GATES) {
    if (dug.has(gate.id)) continue;
    const { x, y, w, h } = gate.rect;
    const ice = gate.id === 'frost' || gate.id === 'iceCave';
    const tones = ice ? ['#8fbfe0', '#a9d4ee', '#c6e6fa'] : ['#8c5a30', '#a56e3d', '#bd8450'];
    g.fillStyle = ice ? '#6c9cc0' : '#5f3a1d';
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
