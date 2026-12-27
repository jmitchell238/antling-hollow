import { guide } from '../sim/guide';
import { activeBugs, dugSet, gateMissing } from '../sim/rules';
import type { Ant, GameState } from '../sim/state';
import { stats } from '../sim/upgrades';
import { BEDS, COLS, GATES, NODES, PANTRY_SPOT, QUEEN_SPOT, ROWS, roomIsOpen, type Point } from '../sim/world';
import { antSprite, bedSprite, bugSprite, eggSprite, foodSprite, icon, queenSprite, type AntLook } from './sprites';
import { T, paintTerrain } from './terrain';

interface Puff { x: number; y: number; vx: number; vy: number; life: number; color: string }
/** Touch devices stay near one megapixel (old tablets); computers can afford a sharp picture. */
const maxPixels = (): number => (window.matchMedia('(pointer: coarse)').matches ? 1_200_000 : 3_000_000);

export class Renderer {
  private g: CanvasRenderingContext2D;
  private terrain = document.createElement('canvas');
  private painted = '';
  private puffs: Puff[] = [];
  private cam = { x: 0, y: 0, set: false };
  private width = 1;
  private height = 1;
  private scale = 1;
  private joyRadius = 60;
  /** The way each ant faces; it keeps its last heading while standing still. */
  private headings = new WeakMap<Ant, number>();

  constructor(private canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d', { alpha: false })!;
    this.resize();
  }

  resize(): void {
    this.width = this.canvas.clientWidth || window.innerWidth;
    this.height = this.canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, Math.sqrt(maxPixels() / (this.width * this.height)));
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.scale = dpr;
  }

  burst(at: Point, color: string, count = 8): void {
    for (let i = 0; i < count && this.puffs.length < 120; i++) {
      const a = (i / count) * Math.PI * 2;
      this.puffs.push({ x: at.x, y: at.y, vx: Math.cos(a) * (1 + (i % 3)), vy: Math.sin(a) * (1 + (i % 3)) - 1, life: 0.7, color });
    }
  }

  draw(s: GameState, alpha: number, dt: number, stick: { x: number; y: number; dx: number; dy: number } | null): void {
    const g = this.g;
    const dug = dugSet(s);
    const key = [...dug].join(',') || 'none';
    if (key !== this.painted) {
      paintTerrain(dug, this.terrain);
      this.painted = key;
    }
    // About 12 tiles across the short side of the screen.
    const tile = Math.max(30, Math.min(this.width, this.height) / 12);
    const zoom = tile / T;
    const viewW = this.width / zoom, viewH = this.height / zoom;
    const at = (a: Ant): Point => ({ x: (a.px + (a.x - a.px) * alpha) * T, y: (a.py + (a.y - a.py) * alpha) * T });
    const me = at(s.scout);
    const clamp = (v: number, view: number, size: number): number => (view >= size ? (size - view) / 2 : Math.max(0, Math.min(size - view, v)));
    const tx = clamp(me.x - viewW / 2, viewW, COLS * T), ty = clamp(me.y - viewH / 2, viewH, ROWS * T);
    const ease = this.cam.set ? Math.min(1, dt * 6) : 1;
    this.cam = { x: this.cam.x + (tx - this.cam.x) * ease, y: this.cam.y + (ty - this.cam.y) * ease, set: true };

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#4a2c17';
    g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(this.scale * zoom, 0, 0, this.scale * zoom, -this.cam.x * this.scale * zoom, -this.cam.y * this.scale * zoom);
    g.drawImage(this.terrain, 0, 0, COLS * T, ROWS * T);

    const put = (img: HTMLCanvasElement, x: number, y: number, size: number, turn = 0): void => {
      const w = size * T;
      if (x + w < this.cam.x || x - w > this.cam.x + viewW || y + w < this.cam.y || y - w > this.cam.y + viewH) return;
      g.save();
      g.translate(x, y);
      if (turn) g.rotate(turn);
      g.drawImage(img, -w / 2, -w / 2, w, w);
      g.restore();
    };
    const time = s.time;

    if (s.food > 0) for (let i = 0; i < Math.min(12, Math.ceil(s.food / 15)); i++) put(foodSprite(i % 2 ? 'seed' : 'berry'), (PANTRY_SPOT.x - 1.6 + (i % 4) * 0.55) * T, (13.55 - Math.floor(i / 4) * 0.45) * T, 0.75);
    this.pad(PANTRY_SPOT, 'food', time);
    put(queenSprite(), QUEEN_SPOT.x * T, (QUEEN_SPOT.y - 0.05 + Math.sin(time * 2) * 0.04) * T, 2.7, Math.PI);
    for (const b of BEDS) put(bedSprite(), b.x * T, b.y * T, 1.2);

    for (const n of NODES) {
      if (!roomIsOpen(dug, n.room)) continue;
      const fill = (s.nodes[n.id] ?? 0) / n.max;
      put(foodSprite(n.kind), n.at.x * T, n.at.y * T - (0.15 + fill * 0.25) * T, 0.8 + fill * 0.9);
    }
    for (const egg of s.eggs) {
      if (egg.where === 'carried') continue;
      const wobble = egg.where === 'bed' && egg.left < 4 ? Math.sin(time * 18) * 0.06 : 0;
      put(eggSprite(), (egg.x + wobble) * T, egg.y * T, 0.95);
      if (egg.where === 'bed') this.ring(egg.x * T, egg.y * T, 0.55 * T, 1 - egg.left / stats(s.upgrades).hatchSeconds, '#4fae4a');
    }

    const drawAnt = (a: Ant, look: AntLook, size: number, lane = 0): void => {
      const p = at(a);
      const dx = a.x - a.px, dy = a.y - a.py;
      if (Math.hypot(dx, dy) > 0.001) this.headings.set(a, Math.atan2(dy, dx));
      const way = this.headings.get(a) ?? 0;
      // A little to one side, so a busy trail does not stack into one ant.
      p.x -= Math.sin(way) * lane * T;
      p.y += Math.cos(way) * lane * T;
      const frame = a.moving ? 1 + (Math.floor(time * 8) % 2) : 0;
      put(antSprite(look, frame), p.x, p.y, size, way);
      // Loads ride in the jaws, out in front.
      const c = a.carry;
      const jaws = { x: p.x + Math.cos(way) * size * 0.5 * T, y: p.y + Math.sin(way) * size * 0.5 * T };
      if (c.type === 'egg') put(eggSprite(), jaws.x, jaws.y, 0.6);
      else if (c.type !== 'none') {
        const img = c.type === 'pebble' ? icon('pebble') : foodSprite(c.value / c.units >= 4 ? 'frostberry' : 'berry');
        put(img, jaws.x, jaws.y, 0.38 + Math.min(c.units, 7) * 0.05);
      }
    };
    for (const h of s.helpers) drawAnt(h, h.role, 1.1, ((h.id % 3) - 1) * 0.26);
    drawAnt(s.scout, 'scout', 1.45);

    for (const { bug, def } of activeBugs(s)) {
      put(bugSprite(def.kind), def.at.x * T, (def.at.y - 0.2 + Math.sin(time * 3) * 0.06) * T, def.kind === 'beetle' ? 1.7 : 2.1, Math.atan2(s.scout.y - def.at.y, s.scout.x - def.at.x));
      if (bug.courage < def.courage - 0.5) this.bar(def.at.x * T, (def.at.y - 1.4) * T, bug.courage / def.courage, '#f4a63a');
    }
    if (s.scout.hearts < stats(s.upgrades).hearts) {
      for (let i = 0; i < stats(s.upgrades).hearts; i++) {
        g.globalAlpha = i < s.scout.hearts ? 1 : 0.25;
        put(icon('heart'), me.x + (i - (stats(s.upgrades).hearts - 1) / 2) * 0.36 * T, me.y - 1.25 * T, 0.36);
      }
      g.globalAlpha = 1;
    }

    for (const gate of GATES) {
      if (s.gates[gate.id].dug) continue;
      const { x, y, w, h } = gate.rect;
      const cx = (x + w / 2) * T, cy = (y + h / 2) * T;
      const missing = gateMissing(s, gate);
      if (!missing) {
        put(icon('dig'), cx, cy, 1.1);
        if (s.gates[gate.id].work > 0) this.bar(cx, cy + 0.8 * T, s.gates[gate.id].work / gate.work, '#4fae4a');
      } else if (Math.hypot(s.scout.x - (x + w / 2), s.scout.y - (y + h / 2)) < 5) this.wants(cx, cy, missing);
      else put(icon('lock'), cx, cy, 0.9);
    }

    this.puffs = this.puffs.filter((p) => (p.life -= dt) > 0);
    for (const p of this.puffs) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 4 * dt;
      g.globalAlpha = Math.min(1, p.life * 2);
      g.fillStyle = p.color;
      g.beginPath();
      g.arc(p.x * T, p.y * T, 4, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;

    const target = guide(s);
    g.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    if (target) this.arrow((target.x * T - this.cam.x) * zoom, (target.y * T - this.cam.y) * zoom, time, tile);
    if (stick) {
      g.globalAlpha = 0.45;
      this.disc(stick.x, stick.y, this.joyRadius, '#fff');
      g.globalAlpha = 0.85;
      this.disc(stick.x + stick.dx * this.joyRadius, stick.y + stick.dy * this.joyRadius, this.joyRadius * 0.45, '#fff');
      g.globalAlpha = 1;
    }
  }

  private disc(x: number, y: number, r: number, color: string): void {
    this.g.fillStyle = color;
    this.g.beginPath();
    this.g.arc(x, y, r, 0, Math.PI * 2);
    this.g.fill();
  }

  private ring(x: number, y: number, r: number, part: number, color: string): void {
    const g = this.g;
    g.strokeStyle = color;
    g.lineWidth = 5;
    g.beginPath();
    g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, part)));
    g.stroke();
  }

  private pad(at: Point, name: 'food', time: number): void {
    const g = this.g;
    g.globalAlpha = 0.35 + Math.sin(time * 3) * 0.08;
    g.fillStyle = '#fff6c0';
    g.beginPath();
    g.ellipse(at.x * T, (at.y + 0.3) * T, T, 0.35 * T, 0, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
    g.drawImage(icon(name), (at.x - 0.4) * T, (at.y - 2.9) * T, 0.8 * T, 0.8 * T);
  }

  private bar(x: number, y: number, part: number, color: string): void {
    const g = this.g;
    g.fillStyle = 'rgba(58,36,24,0.75)';
    g.fillRect(x - T, y, 2 * T, 9);
    g.fillStyle = color;
    g.fillRect(x - T + 1.5, y + 1.5, (2 * T - 3) * Math.max(0, Math.min(1, part)), 6);
  }

  /** A speech bubble of pictures: what a shut gate is waiting for. */
  private wants(x: number, y: number, missing: NonNullable<ReturnType<typeof gateMissing>>): void {
    const g = this.g;
    const items: [HTMLCanvasElement, string][] = [];
    if (missing.helpers) items.push([icon('ant'), `${missing.helpers}`]);
    for (const kind of missing.chased ?? []) items.push([bugSprite(kind as 'beetle'), '']);
    if (missing.dug) items.push([icon('dig'), `${missing.dug.length}`]);
    const w = items.length * 1.5 * T + 0.5 * T;
    g.fillStyle = '#fff';
    g.strokeStyle = '#3a2418';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(x - w / 2, y + 1.3 * T, w, 1.3 * T, 14);
    g.fill();
    g.stroke();
    g.fillStyle = '#3a2418';
    g.font = `bold ${0.6 * T}px system-ui, sans-serif`;
    g.textBaseline = 'middle';
    items.forEach(([img, text], i) => {
      const left = x - w / 2 + 0.25 * T + i * 1.5 * T;
      g.drawImage(img, left, y + 1.45 * T, T, T);
      g.fillText(text, left + T, y + 1.95 * T);
    });
    g.drawImage(icon('lock'), x - 0.45 * T, y - 0.45 * T, 0.9 * T, 0.9 * T);
  }

  /** Bounces over the goal, or sits at the screen edge pointing to it. */
  private arrow(x: number, y: number, time: number, tile: number): void {
    const g = this.g;
    const m = 60;
    const off = x < m || x > this.width - m || y < m + 60 || y > this.height - m - 90;
    let angle = Math.PI / 2;
    let px = x, py = y - tile * 1.5 + Math.sin(time * 6) * 6;
    if (off) {
      px = Math.max(m, Math.min(this.width - m, x));
      py = Math.max(m + 60, Math.min(this.height - m - 90, y));
      angle = Math.atan2(y - py, x - px);
    }
    g.save();
    g.translate(px, py);
    g.rotate(angle);
    const s = tile * 0.45;
    g.beginPath();
    g.moveTo(s, 0);
    g.lineTo(-s * 0.3, -s * 0.8);
    g.lineTo(-s * 0.3, -s * 0.3);
    g.lineTo(-s, -s * 0.3);
    g.lineTo(-s, s * 0.3);
    g.lineTo(-s * 0.3, s * 0.3);
    g.lineTo(-s * 0.3, s * 0.8);
    g.closePath();
    g.fillStyle = '#ffd23c';
    g.strokeStyle = '#3a2418';
    g.lineWidth = 3;
    g.fill();
    g.stroke();
    g.restore();
  }
}
