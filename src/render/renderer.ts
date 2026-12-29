import { guide } from '../sim/guide';
import type { BugKind } from '../sim/lands';
import { FLOWER_SPOT, HOLE_HOME, fireflyAt, holeFar } from '../sim/extras';
import { has, roomIsOpen, type FoodKind } from '../sim/lands';
import { activeBugs, dugSet, eggCost, gateMissing, landOf, queenHungry } from '../sim/rules';
import { gateCentre, touchesGate } from '../sim/sim';
import type { Ant, GameState, Helper } from '../sim/state';
import { stats } from '../sim/upgrades';
import { BEDS, COLS, GROUND_ROW, PANTRY_SPOT, QUEEN_SPOT, ROWS, type Point } from '../sim/world';
import { cameraBottom, cameraTop } from './camera';
import { antCell, antSideCell, bugCell, itemCell, queenCell, type AntAction, type AntLook, type Cell, type Item } from './atlas';
import { aphidSprite, bugSprite, drawCell, featureSprite, foodSprite, icon } from './sprites';
import { SHARP, T, paintTerrain } from './terrain';

/** A side view's body is longer in its frame than a top view's, so it is drawn a little smaller to match. */
const SIDE_SCALE = 0.92;

/** Height to draw a side view so its feet (86 of 100 in the art) rest on the ground. */
const sideHeight = (size: number): number => GROUND_ROW * T + 3 - size * 0.36 * T;

interface Pose { action: AntAction; toward?: Point }

/** A helper that has arrived is doing its job; show it. */
function helperPose(s: GameState, h: Helper): Pose | null {
  const task = h.task;
  if (!task || h.path.length) return null;
  switch (task.kind) {
    case 'dig': {
      const gate = landOf(s).gates.find((g) => g.id === task.gate)!;
      return { action: 'dig', toward: gateCentre(gate) };
    }
    case 'fight': return { action: 'bite', toward: landOf(s).bugs.find((b) => b.id === task.bug)!.at };
    case 'gather': return { action: 'give', toward: landOf(s).nodes.find((n) => n.id === task.node)!.at };
    case 'deliver': return { action: 'give', toward: task.to === 'queen' ? QUEEN_SPOT : PANTRY_SPOT };
    case 'layEgg': return { action: 'give', toward: BEDS[task.bed]! };
    default: return null;
  }
}

interface Puff { x: number; y: number; vx: number; vy: number; life: number; color: string }
/** Touch devices stay near one megapixel (old tablets); computers can afford a sharp picture. */
const maxPixels = (): number => (window.matchMedia('(pointer: coarse)').matches ? 1_200_000 : 3_000_000);

export class Renderer {
  private g: CanvasRenderingContext2D;
  private terrain = document.createElement('canvas');
  private painted = '';
  private puffs: Puff[] = [];
  private cam = { x: 0, y: 0, set: false };
  /** Where the top buttons end, in screen pixels. */
  barBottom = 0;
  /** Where the bottom buttons start, in screen pixels; 0 until measured. */
  bottomBarTop = 0;
  private width = 1;
  private height = 1;
  private scale = 1;
  private joyRadius = 60;
  /** The way each ant faces; it keeps its last heading while standing still. */
  private headings = new WeakMap<Ant, number>();
  /** Tiles walked, so feet step with the ground instead of sliding. */
  private walked = new WeakMap<Ant, number>();
  /** Which way each ant last went along the surface. */
  private facing = new WeakMap<Ant, 1 | -1>();
  private handling = 0;
  private laying = 0;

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

  /** The scout just picked something up or handed it over. */
  handled(): void {
    this.handling = 0.4;
  }

  laid(): void {
    this.laying = 0.9;
  }

  burst(at: Point, color: string, count = 8): void {
    for (let i = 0; i < count && this.puffs.length < 120; i++) {
      const a = (i / count) * Math.PI * 2;
      this.puffs.push({ x: at.x, y: at.y, vx: Math.cos(a) * (1 + (i % 3)), vy: Math.sin(a) * (1 + (i % 3)) - 1, life: 0.7, color });
    }
  }

  draw(s: GameState, alpha: number, dt: number, stick: { x: number; y: number; dx: number; dy: number } | null): void {
    const g = this.g;
    const land = landOf(s);
    const dug = dugSet(s);
    const key = `${s.land}:${[...dug].join(',')}`;
    if (key !== this.painted) {
      // A different land: look straight at the ant instead of sliding over from where it was.
      if (!this.painted.startsWith(`${s.land}:`)) this.cam.set = false;
      paintTerrain(land, dug, this.terrain);
      this.painted = key;
    }
    // About 12 tiles across the short side of the screen.
    const tile = Math.max(30, Math.min(this.width, this.height) / 12);
    const zoom = tile / T;
    const viewW = this.width / zoom, viewH = this.height / zoom;
    const at = (a: Ant): Point => ({ x: (a.px + (a.x - a.px) * alpha) * T, y: (a.py + (a.y - a.py) * alpha) * T });
    const me = at(s.scout);
    const clamp = (v: number, view: number, size: number, min = 0, past = 0): number => (view >= size ? Math.min(min, (size - view) / 2) : Math.max(min, Math.min(size - view + past, v)));
    const tx = clamp(me.x - viewW / 2, viewW, COLS * T), ty = clamp(me.y - viewH / 2, viewH, ROWS * T, cameraTop(this.barBottom, zoom, T), cameraBottom(this.bottomBarTop ? this.height - this.bottomBarTop : 0, zoom));
    const ease = this.cam.set ? Math.min(1, dt * 6) : 1;
    this.cam = { x: this.cam.x + (tx - this.cam.x) * ease, y: this.cam.y + (ty - this.cam.y) * ease, set: true };

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#4a2c17';
    g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(this.scale * zoom, 0, 0, this.scale * zoom, -this.cam.x * this.scale * zoom, -this.cam.y * this.scale * zoom);
    g.drawImage(this.terrain, 0, 0, COLS * T, ROWS * T);
    // Below the bottom of the world: more of the deepest earth.
    const below = this.cam.y + viewH - ROWS * T;
    // The deepest row is solid earth: mirror it downward, flipping each time so the joins do not show.
    for (let i = 0; i * T < below; i++) {
      g.save();
      g.translate(0, (ROWS + i + (i % 2 ? 0 : 1)) * T);
      g.scale(1, i % 2 ? 1 : -1);
      g.drawImage(this.terrain, 0, (ROWS - 1) * T * SHARP, this.terrain.width, T * SHARP, 0, 0, COLS * T, T);
      g.restore();
    }
    // Above the top of the world: the sky again, mirrored so the join does not show.
    const above = Math.min(-this.cam.y, GROUND_ROW * T);
    if (above > 0) {
      g.save();
      g.scale(1, -1);
      g.drawImage(this.terrain, 0, 0, this.terrain.width, above * SHARP, 0, 0, COLS * T, above);
      g.restore();
    }

    const place = (x: number, y: number, size: number, turn: number, paint: (w: number) => void): void => {
      const w = size * T;
      if (x + w < this.cam.x || x - w > this.cam.x + viewW || y + w < this.cam.y || y - w > this.cam.y + viewH) return;
      g.save();
      g.translate(x, y);
      if (turn) g.rotate(turn);
      paint(w);
      g.restore();
    };
    const put = (img: HTMLCanvasElement, x: number, y: number, size: number): void => place(x, y, size, 0, (w) => g.drawImage(img, -w / 2, -w / 2, w, w));
    const frameOf = (cell: Cell, x: number, y: number, size: number, turn = 0): void => place(x, y, size, turn, (w) => drawCell(g, cell, -w / 2, -w / 2, w));
    const time = s.time;
    const item = (kind: Item | FoodKind, x: number, y: number, size: number): void =>
      kind === 'honey' ? put(foodSprite('honey'), x, y, size * 0.8) : frameOf(itemCell(kind), x, y, size);
    this.handling = Math.max(0, this.handling - dt);
    this.laying = Math.max(0, this.laying - dt);

    // What has been brought in; food from rewards alone is drawn as berries and seeds.
    const pile = s.stocked.length ? s.stocked : (['berry', 'seed'] as const);
    if (s.food > 0) for (let i = 0; i < Math.min(12, Math.ceil(s.food / 15)); i++) item(pile[i % pile.length]!, (PANTRY_SPOT.x - 1.6 + (i % 4) * 0.55) * T, (13.55 - Math.floor(i / 4) * 0.45) * T, 0.75);
    this.pad(PANTRY_SPOT, 'food', time);
    for (const b of BEDS) frameOf(itemCell('bed'), b.x * T, b.y * T, 1.2);
    const laying = this.laying > 0;
    frameOf(queenCell(laying, Math.floor(time * (laying ? 6 : 2.5))), QUEEN_SPOT.x * T, QUEEN_SPOT.y * T, 2.9, Math.PI);

    // How full the queen is, with the egg she is working toward at the end.
    if (queenHungry(s)) {
      const x = QUEEN_SPOT.x * T, y = (QUEEN_SPOT.y - 1.35) * T;
      this.bar(x, y, s.queenFed / eggCost(s), '#ff8fb1');
      frameOf(itemCell('egg'), x + 1.35 * T, y + 4, 1);
    }

    for (const n of land.nodes) {
      if (!roomIsOpen(land, dug, n.room)) continue;
      const fill = (s.nodes[n.id] ?? 0) / n.max;
      if (n.kind === 'honey') {
        put(aphidSprite(), n.at.x * T, (n.at.y - 0.25) * T, 1.3 + fill * 0.6);
        continue;
      }
      frameOf(itemCell(n.kind), n.at.x * T, n.at.y * T - (0.15 + fill * 0.25) * T, 0.8 + fill * 0.9);
    }
    for (const egg of s.eggs) {
      if (egg.where === 'carried') continue;
      const wobble = egg.where === 'bed' && egg.left < 4 ? Math.sin(time * 18) * 0.06 : 0;
      frameOf(itemCell('egg'), (egg.x + wobble) * T, egg.y * T, 0.95);
      if (egg.where === 'bed') this.ring(egg.x * T, egg.y * T, 0.55 * T, 1 - egg.left / stats(s.upgrades).hatchSeconds, '#4fae4a');
    }

    const x = s.extras;
    if (has(s.land, 'holes')) for (const hole of [HOLE_HOME, holeFar(land, dug)]) put(featureSprite('holes'), hole.x * T, hole.y * T, 1.1);
    if (has(s.land, 'flower')) {
      g.globalAlpha = x.bloom > 0 ? 0.35 : 1;
      put(featureSprite('flower'), FLOWER_SPOT.x * T, (GROUND_ROW - 0.8) * T, 1.6 + (x.bloom > 0 ? 0 : Math.sin(time * 4) * 0.08));
      g.globalAlpha = 1;
    }
    if (x.chest) put(featureSprite('chest'), x.chest.x * T, (x.chest.y - 0.1 + Math.sin(time * 5) * 0.07) * T, 1.3);
    if (x.boost > 0 && s.scout.moving && this.puffs.length < 60) this.puffs.push({ x: s.scout.x, y: s.scout.y, vx: 0, vy: -0.6, life: 0.35, color: '#ff8fc4' });

    const bugs = activeBugs(s);
    const drawAnt = (a: Ant, look: AntLook, size: number, pose: Pose | null, seed: number, lane = 0): void => {
      const p = at(a);
      const dx = a.x - a.px, dy = a.y - a.py;
      if (a.moving && Math.hypot(dx, dy) > 0.001) {
        this.headings.set(a, Math.atan2(dy, dx));
        this.walked.set(a, (this.walked.get(a) ?? 0) + Math.hypot(a.x - a.px, a.y - a.py) * dt * 15);
      } else if (pose?.toward) this.headings.set(a, Math.atan2(pose.toward.y - a.y, pose.toward.x - a.x));
      const way = this.headings.get(a) ?? 0;
      // A little to one side, so a busy trail does not stack into one ant.
      p.x -= Math.sin(way) * lane * T;
      p.y += Math.cos(way) * lane * T;
      let action: AntAction = 'idle';
      let frame = Math.floor(time * 3 + seed);
      if (a.moving) {
        action = 'walk';
        // One full stride for every 0.9 tiles.
        frame = Math.floor(((this.walked.get(a) ?? 0) / 0.9) * 8);
      } else if (pose) {
        action = pose.action;
        frame = Math.floor(time * 10 + seed);
      }
      // Up on the surface we look at ants from the side, standing on the ground; below it, from above.
      if (Math.abs(dx) > 0.001) this.facing.set(a, dx > 0 ? 1 : -1);
      const face = this.facing.get(a) ?? 1;
      const jaws = { x: 0, y: 0 };
      if (a.y < GROUND_ROW) {
        const big = size * SIDE_SCALE;
        const y = sideHeight(big);
        place(p.x, y, big, 0, (w) => {
          if (face < 0) g.scale(-1, 1);
          drawCell(g, antSideCell(look, action === 'walk' || action === 'idle' ? action : 'give', frame), -w / 2, -w / 2, w);
        });
        jaws.x = p.x + face * big * 0.42 * T;
        jaws.y = y + big * 0.04 * T;
      } else {
        frameOf(antCell(look, action, frame), p.x, p.y, size, way);
        jaws.x = p.x + Math.cos(way) * size * 0.43 * T;
        jaws.y = p.y + Math.sin(way) * size * 0.43 * T;
      }
      // Loads ride in the jaws, out in front.
      const c = a.carry;
      if (c.type === 'egg') frameOf(itemCell('egg'), jaws.x, jaws.y, 0.6);
      else if (c.type !== 'none') {
        item(c.type === 'pebble' ? 'pebble' : c.kind ?? 'berry', jaws.x, jaws.y, 0.38 + Math.min(c.units, 7) * 0.05);
      }
    };
    for (const h of s.helpers) drawAnt(h, h.role, 1.25, helperPose(s, h), h.id, ((h.id % 3) - 1) * 0.26);
    // A soft light on the ground marks the player's ant.
    if (s.scout.y < GROUND_ROW) me.y = sideHeight(1.55 * SIDE_SCALE);
    g.save();
    g.globalAlpha = 0.55 + Math.sin(time * 3) * 0.1;
    const glow = g.createRadialGradient(me.x, me.y, 0, me.x, me.y, 0.95 * T);
    glow.addColorStop(0, 'rgba(255,240,150,0.9)');
    glow.addColorStop(1, 'rgba(255,240,150,0)');
    g.fillStyle = glow;
    g.fillRect(me.x - T, me.y - T, 2 * T, 2 * T);
    g.restore();
    drawAnt(s.scout, 'scout', 1.55, this.scoutPose(s), 0);

    for (const { bug, def } of bugs) {
      const angry = Math.hypot(s.scout.x - def.at.x, s.scout.y - def.at.y) < 1.5
        || s.helpers.some((h) => h.task?.kind === 'fight' && h.task.bug === def.id && !h.path.length);
      frameOf(bugCell(def.kind, angry, Math.floor(time * (angry ? 9 : 3))), def.at.x * T, (def.at.y - 0.2) * T,
        def.kind === 'beetle' ? 1.9 : 2.3, Math.atan2(s.scout.y - def.at.y, s.scout.x - def.at.x));
      if (bug.courage < def.courage - 0.5) this.bar(def.at.x * T, (def.at.y - 1.5) * T, bug.courage / def.courage, '#f4a63a');
    }
    if (has(s.land, 'ladybug')) {
      const up = x.buddy.y < GROUND_ROW ? 0.45 : 0;
      put(featureSprite('ladybug'), x.buddy.x * T, (x.buddy.y - up + Math.sin(time * 6) * 0.08) * T, 0.9);
    }
    if (has(s.land, 'fireflies')) x.flies.forEach((wait, i) => {
      if (wait > 0) return;
      const fly = fireflyAt(i, time);
      put(featureSprite('fireflies'), fly.x * T, (GROUND_ROW - 0.75 + Math.sin(time * 3 + i) * 0.2) * T, 1.1);
    });
    if (s.scout.hearts < stats(s.upgrades).hearts) {
      const most = stats(s.upgrades).hearts;
      if (most > 8) {
        // Too many to line up: one heart and a number.
        put(icon('heart'), me.x - 0.3 * T, me.y - 1.25 * T, 0.5);
        g.fillStyle = '#fff';
        g.strokeStyle = '#3a2418';
        g.lineWidth = 4;
        g.font = `bold ${0.45 * T}px system-ui, sans-serif`;
        g.textBaseline = 'middle';
        g.strokeText(`${s.scout.hearts}`, me.x, me.y - 1.25 * T);
        g.fillText(`${s.scout.hearts}`, me.x, me.y - 1.25 * T);
      } else {
        for (let i = 0; i < most; i++) {
          g.globalAlpha = i < s.scout.hearts ? 1 : 0.25;
          put(icon('heart'), me.x + (i - (most - 1) / 2) * 0.36 * T, me.y - 1.25 * T, 0.36);
        }
        g.globalAlpha = 1;
      }
    }

    for (const gate of land.gates) {
      if (s.gates[gate.id]!.dug || (gate.veiled && gate.needs.dug?.some((id) => !dug.has(id)))) continue;
      const { x, y, w, h } = gate.rect;
      const cx = (x + w / 2) * T, cy = (y + h / 2) * T;
      const missing = gateMissing(s, gate);
      if (!missing) {
        put(icon('dig'), cx, cy, 1.1);
        if (s.gates[gate.id]!.work > 0) this.bar(cx, cy + 0.8 * T, s.gates[gate.id]!.work / gate.work, '#4fae4a');
      } else if (Math.hypot(s.scout.x - (x + w / 2), s.scout.y - (y + h / 2)) < 5) this.wants(cx, cy, missing, this.cam.y + viewH, (id) => land.bugs.find((b) => b.id === id)!.kind);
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

  /** What the scout is doing when it stands still. */
  private scoutPose(s: GameState): Pose | null {
    const me = s.scout;
    const gate = landOf(s).gates.find((g) => !s.gates[g.id]!.dug && !gateMissing(s, g) && touchesGate(me, g));
    if (gate) return { action: 'dig', toward: gateCentre(gate) };
    const bug = activeBugs(s).find((b) => Math.hypot(me.x - b.def.at.x, me.y - b.def.at.y) < 1.5);
    if (bug) return { action: 'bite', toward: bug.def.at };
    return this.handling > 0 ? { action: 'give' } : null;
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
  private wants(x: number, y: number, missing: NonNullable<ReturnType<typeof gateMissing>>, bottom: number, kindOf: (id: string) => BugKind): void {
    const g = this.g;
    // Below the dirt pile, or above it when that would run off the screen.
    const top = y + 2.7 * T < bottom ? y + 1.3 * T : y - 2.6 * T;
    const items: [HTMLCanvasElement, string][] = [];
    if (missing.helpers) items.push([icon('ant'), `${missing.helpers}`]);
    for (const id of missing.chased ?? []) items.push([bugSprite(kindOf(id)), '']);
    if (missing.dug) items.push([icon('dig'), `${missing.dug.length}`]);
    const w = items.length * 1.5 * T + 0.5 * T;
    g.fillStyle = '#fff';
    g.strokeStyle = '#3a2418';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(x - w / 2, top, w, 1.3 * T, 14);
    g.fill();
    g.stroke();
    g.fillStyle = '#3a2418';
    g.font = `bold ${0.6 * T}px system-ui, sans-serif`;
    g.textBaseline = 'middle';
    items.forEach(([img, text], i) => {
      const left = x - w / 2 + 0.25 * T + i * 1.5 * T;
      g.drawImage(img, left, top + 0.15 * T, T, T);
      g.fillText(text, left + T, top + 0.65 * T);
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
