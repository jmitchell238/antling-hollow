/** Poster art for the app icon and the Arcade Hub cover, built from the game's own sprites. Loaded by a browser from the dev server. */
import source from './sprite-svg.js?raw';

interface SheetCell { name: string; svg(): string }
const cells: SheetCell[] = (new Function(`${source}\nreturn sheet();`)() as { cells: SheetCell[] }[]).flatMap((r) => r.cells);
const images = new Map<string, HTMLImageElement>();

async function load(name: string): Promise<void> {
  const img = new Image();
  const svg = cells.find((c) => c.name === name)!.svg().replace('width="100" height="100"', 'width="800" height="800"');
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  images.set(name, img);
}

const art = (name: string): HTMLImageElement => images.get(name)!;
const antSprite = (look: string, frame: number): HTMLImageElement => art(`${look}/walk/${frame}`);
const bugSprite = (kind: string): HTMLImageElement => art(`${kind}/idle/0`);
const eggSprite = (): HTMLImageElement => art('item/egg');
const foodSprite = (kind: string): HTMLImageElement => art(`item/${kind}`);
const queenSprite = (): HTMLImageElement => art('queen/idle/0');
const USED = ['scout/walk/1', 'forager/walk/1', 'nurse/walk/2', 'digger/walk/1', 'guard/walk/2', 'queen/idle/0', 'beetle/idle/0', 'item/egg', 'item/berry', 'item/seed'];

export async function poster(width: number, height: number, kind: 'icon' | 'cover'): Promise<HTMLCanvasElement> {
  await Promise.all(USED.map(load));
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d')!;
  const u = width / 100;
  const h = height / u;
  g.scale(u, u);
  const ground = kind === 'icon' ? 30 : 48;
  const sky = g.createLinearGradient(0, 0, 0, ground);
  sky.addColorStop(0, '#6fc3f3');
  sky.addColorStop(1, '#d8f3ff');
  g.fillStyle = sky;
  g.fillRect(0, 0, 100, ground);
  g.fillStyle = '#a6dc80';
  for (const [x, ry] of [[12, 16], [55, 11], [92, 18]]) {
    g.beginPath();
    g.ellipse(x!, ground, 34, ry!, 0, Math.PI, 0);
    g.fill();
  }
  const dirt = g.createLinearGradient(0, ground, 0, h);
  dirt.addColorStop(0, '#a5683a');
  dirt.addColorStop(1, '#4f2c17');
  g.fillStyle = dirt;
  g.fillRect(0, ground, 100, h - ground);
  g.fillStyle = 'rgba(255,255,255,0.12)';
  for (let i = 0; i < 70; i++) {
    g.beginPath();
    g.arc((i * 37.7) % 100, ground + 4 + ((i * 53.3) % (h - ground - 4)), 0.5 + (i % 3) * 0.5, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#5cab3f';
  g.fillRect(0, ground - 1, 100, 3.5);
  const room = (x: number, y: number, w: number, rh: number): void => {
    g.fillStyle = '#e0b57c';
    g.strokeStyle = '#6e4224';
    g.lineWidth = 1.6;
    g.beginPath();
    g.roundRect(x, y, w, rh, 9);
    g.stroke();
    g.fill();
  };
  const put = (img: HTMLImageElement, x: number, y: number, size: number, turn = 0): void => {
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.drawImage(img, -size / 2, -size / 2, size, size);
    g.restore();
  };

  if (kind === 'icon') {
    room(8, 40, 84, 52);
    put(antSprite('scout', 1), 52, 62, 82, -0.45);
    put(foodSprite('berry'), 22, 42, 28);
    return c;
  }

  room(42, ground, 16, 22);
  room(8, ground + 17, 84, 36);
  room(44, ground + 50, 13, 18);
  room(14, ground + 62, 72, 22);
  put(foodSprite('berry'), 13, ground - 4, 17);
  put(foodSprite('seed'), 88, ground - 3, 14);
  put(antSprite('forager', 1), 32, ground - 3, 17, Math.PI);
  put(foodSprite('berry'), 23, ground - 4, 8);
  put(queenSprite(), 66, ground + 35, 46, Math.PI);
  put(antSprite('scout', 1), 28, ground + 34, 36, 0.25);
  put(antSprite('nurse', 2), 50, ground + 11, 17, Math.PI / 2);
  put(eggSprite(), 20, ground + 47, 11);
  put(eggSprite(), 29, ground + 48, 11);
  put(antSprite('digger', 1), 50, ground + 58, 17, Math.PI / 2);
  put(bugSprite('beetle'), 66, ground + 72, 27, Math.PI);
  put(antSprite('guard', 2), 35, ground + 73, 21);

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.font = '900 17px ui-rounded, "Segoe UI Black", system-ui, sans-serif';
  for (const [text, y] of [['Antling', 13], ['Hollow', 30]] as const) {
    g.strokeStyle = '#3a2418';
    g.lineWidth = 3.5;
    g.strokeText(text, 50, y);
    g.fillStyle = '#ffd23c';
    g.fillText(text, 50, y);
  }
  return c;
}
