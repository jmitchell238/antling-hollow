import { findPath } from './path';
import { FLOWER_SPOT, HOLE_HOME, fireflyAt, holeFar } from './extras';
import { buildGrid, has, roomIsOpen, type BugKind, type GateDef, type NodeDef } from './lands';
import { activeBugs, allDone, canBuy, dugSet, eggCost, freeBed, gateMissing, landOf, queenHungry, readyGate, roleForHatch } from './rules';
import { freshLand, newGame, type Ant, type Egg, type GameState, type Helper, type Role, type Task } from './state';
import { nextCost, stats, type UpgradeId } from './upgrades';
import { BEDS, EGG_SPOTS, PANTRY_SPOT, QUEEN_SPOT, SCOUT_HOME, isOpen, type Grid, type Point } from './world';

export const STEP = 1 / 15;
const RADIUS = 0.3;
const BUG_AWAY_SECONDS = 240;

export type GameEvent =
  | { type: 'pickup' | 'deposit' | 'egg' | 'hatch' | 'hit' | 'retreat' | 'full'; at: Point }
  | { type: 'dug'; at: Point; gate: string }
  | { type: 'boost' | 'warp' | 'firefly' | 'gift'; at: Point }
  | { type: 'treasure'; at: Point; food: number; pebbles: number }
  | { type: 'chased'; at: Point; bug: BugKind; food: number; pebbles: number };

export interface Input { x: number; y: number }

const gridCache = new Map<string, Grid>();
export function gridFor(s: GameState): Grid {
  const dug = dugSet(s);
  const key = `${s.land}:${[...dug].join(',')}`;
  let grid = gridCache.get(key);
  if (!grid) gridCache.set(key, (grid = buildGrid(landOf(s), dug)));
  return grid;
}

const near = (a: Point, b: Point, r: number): boolean => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= r * r;
export const gateCentre = (g: GateDef): Point => ({ x: g.rect.x + g.rect.w / 2, y: g.rect.y + g.rect.h / 2 });
export const touchesGate = (p: Point, g: GateDef, reach = 0.75): boolean => {
  const dx = Math.max(g.rect.x - p.x, 0, p.x - (g.rect.x + g.rect.w));
  const dy = Math.max(g.rect.y - p.y, 0, p.y - (g.rect.y + g.rect.h));
  return dx * dx + dy * dy <= reach * reach;
};

export function step(s: GameState, input: Input, dt = STEP): GameEvent[] {
  const events: GameEvent[] = [];
  s.time += dt;
  for (const ant of [s.scout, ...s.helpers]) {
    ant.px = ant.x;
    ant.py = ant.y;
    ant.moving = false;
  }
  regrow(s, dt);
  moveScout(s, input, dt);
  extrasStep(s, dt, events);
  scoutActions(s, dt, events);
  for (const h of s.helpers) helperStep(s, h, dt, events);
  queenStep(s, events);
  eggStep(s, dt, events);
  bugStep(s, dt, events);
  return events;
}

function regrow(s: GameState, dt: number): void {
  const faster = stats(s.upgrades).regrowth;
  for (const n of landOf(s).nodes) s.nodes[n.id] = Math.min(n.max, (s.nodes[n.id] ?? n.max) + n.regrow * faster * dt);
}

/* ---- the player's scout ------------------------------------------------ */

function fits(grid: Grid, x: number, y: number): boolean {
  return [-RADIUS, RADIUS].every((dx) => [-RADIUS, RADIUS].every((dy) => isOpen(grid, Math.floor(x + dx), Math.floor(y + dy))));
}

function moveScout(s: GameState, input: Input, dt: number): void {
  const scout = s.scout;
  const len = Math.hypot(input.x, input.y);
  if (len < 0.01) return;
  const scale = Math.min(1, len) / len;
  const move = stats(s.upgrades).speed * (s.extras.boost > 0 ? 1.6 : 1) * dt * scale;
  const dx = input.x * move, dy = input.y * move;
  const grid = gridFor(s);
  const before = { x: scout.x, y: scout.y };
  if (dx && fits(grid, scout.x + dx, scout.y)) scout.x += dx;
  if (dy && fits(grid, scout.x, scout.y + dy)) scout.y += dy;
  // Corner help: pushing into a wall beside a tunnel mouth slides the ant into the tunnel.
  const stuckX = Math.abs(dx) > Math.abs(dy) && scout.x === before.x;
  const stuckY = Math.abs(dy) > Math.abs(dx) && scout.y === before.y;
  if (stuckX || stuckY) {
    const axis = stuckX ? 'y' : 'x';
    const ahead = stuckX ? Math.sign(dx) : Math.sign(dy);
    for (const off of [-1, 1]) {
      for (let d = 0.2; d <= 1; d += 0.2) {
        const probe = { x: scout.x, y: scout.y };
        probe[axis] += off * d;
        const beyond = { ...probe };
        beyond[stuckX ? 'x' : 'y'] += ahead * 0.5;
        if (!fits(grid, probe.x, probe.y) || !fits(grid, beyond.x, beyond.y)) continue;
        const slide = { x: scout.x, y: scout.y };
        slide[axis] += off * Math.min(d, Math.abs(move));
        if (fits(grid, slide.x, slide.y)) {
          scout.x = slide.x;
          scout.y = slide.y;
        }
        d = 2;
      }
      if (scout.x !== before.x || scout.y !== before.y) break;
    }
  }
  scout.moving = scout.x !== before.x || scout.y !== before.y;
  if (Math.abs(dx) > 0.001) scout.face = dx > 0 ? 1 : -1;
}

/** The things later lands add: flower, worm holes, chests, fireflies and the ladybug. */
function extrasStep(s: GameState, dt: number, events: GameEvent[]): void {
  const x = s.extras;
  const scout = s.scout;
  const here = (): Point => ({ x: scout.x, y: scout.y });

  x.boost = Math.max(0, x.boost - dt);
  x.bloom = Math.max(0, x.bloom - dt);
  if (has(s.land, 'flower') && x.bloom <= 0 && near(scout, FLOWER_SPOT, 0.8)) {
    x.boost = 25;
    x.bloom = 60;
    events.push({ type: 'boost', at: here() });
  }

  if (has(s.land, 'holes')) {
    const far = holeFar(landOf(s), dugSet(s));
    const out = near(scout, HOLE_HOME, 0.6) ? far : near(scout, far, 0.6) ? HOLE_HOME : null;
    if (out && !x.inHole) {
      Object.assign(scout, out, { px: out.x, py: out.y });
      events.push({ type: 'warp', at: here() });
    }
    x.inHole = !!out;
  }

  if (has(s.land, 'chest')) {
    if (x.chest && near(scout, x.chest, 0.9)) {
      const prize = { food: 20 + 3 * s.helpers.length, pebbles: 4 + Math.floor(s.helpers.length / 3) };
      reward(s, prize);
      events.push({ type: 'treasure', at: x.chest, ...prize });
      x.chest = null;
      x.chestWait = 45;
    } else if (!x.chest && (x.chestWait -= dt) <= 0) x.chest = chestSpot(s);
  }

  if (has(s.land, 'fireflies')) {
    x.flies.forEach((wait, i) => {
      x.flies[i] = Math.max(0, wait - dt);
      if (x.flies[i]! > 0 || !near(scout, fireflyAt(i, s.time), 0.8)) return;
      x.flies[i] = 30;
      s.pebbles += Math.round(3 * stats(s.upgrades).loot);
      events.push({ type: 'firefly', at: here() });
    });
  }

  if (has(s.land, 'ladybug')) {
    const bud = x.buddy;
    const dx = scout.x - bud.x, dy = scout.y - bud.y, d = Math.hypot(dx, dy);
    if (d > 1.2) {
      // It flies, so walls do not stop it.
      const step = Math.min(d - 1.2, stats(s.upgrades).speed * 1.1 * dt);
      bud.x += (dx / d) * step;
      bud.y += (dy / d) * step;
    }
    if ((x.snack += dt) >= 12) {
      x.snack = 0;
      reward(s, { food: 3, pebbles: 0 });
      events.push({ type: 'gift', at: { x: bud.x, y: bud.y } });
    }
  }
}

/** A new chest goes in one of the open rooms, a different one each time. */
function chestSpot(s: GameState): Point {
  const land = landOf(s);
  const dug = dugSet(s);
  const rooms = Object.entries(land.rooms).filter(([id]) => id !== 'nursery' && id !== 'surface' && roomIsOpen(land, dug, id));
  const spots = [{ x: 26.5, y: 4.5 }, ...rooms.map(([, r]) => ({ x: r.x + Math.floor(r.w / 2) + 0.5, y: r.y + r.h - 1.5 }))];
  return spots[Math.floor(s.time * 7) % spots.length]!;
}

/** Everything the scout does happens by walking up to it: no buttons to press. */
function scoutActions(s: GameState, dt: number, events: GameEvent[]): void {
  const scout = s.scout;
  scout.wait = Math.max(0, scout.wait - dt);
  for (const gate of landOf(s).gates) {
    if (s.gates[gate.id]!.dug || gateMissing(s, gate) || !touchesGate(scout, gate)) continue;
    dig(s, gate, stats(s.upgrades).digPerSecond * dt, events);
  }
  if (scout.wait > 0) return;
  const carry = scout.carry;
  if (carry.type === 'egg') {
    const bed = BEDS.findIndex((b, i) => near(scout, b, 1.1) && !s.eggs.some((e) => e.where === 'bed' && e.bed === i));
    if (bed >= 0) {
      placeEgg(s, carry.egg, bed, events);
      scout.carry = { type: 'none' };
    }
    return;
  }
  if (carry.type !== 'none' && deposit(s, scout, events, !scout.moving)) {
    scout.wait = 0.18 / stats(s.upgrades).handSpeed;
    return;
  }
  // With a full pantry and a queen who is not hungry there is nowhere to put food: an egg comes first.
  const stuck = carry.type === 'food' && !queenHungry(s) && s.food >= stats(s.upgrades).pantryMax;
  if (carry.type === 'none' || stuck) {
    const egg = s.eggs.find((e) => e.where === 'floor' && near(scout, e, 0.9));
    if (egg) {
      takeEgg(s, scout, egg, events);
      return;
    }
  }
  const node = landOf(s).nodes.find((n) => near(scout, n.at, 1.1) && nodeOpen(s, n) && (s.nodes[n.id] ?? 0) >= 1);
  if (node && pickUp(s, scout, node)) {
    scout.wait = 0.3 / stats(s.upgrades).handSpeed;
    events.push({ type: 'pickup', at: { x: scout.x, y: scout.y } });
  }
}

const nodeOpen = (s: GameState, n: NodeDef): boolean => roomIsOpen(landOf(s), dugSet(s), n.room);

/** Take one unit from a node, if the ant has room for it. */
function pickUp(s: GameState, ant: Ant, node: NodeDef): boolean {
  const c = ant.carry;
  if (c.type === 'egg') return false;
  if (c.type !== 'none' && (c.type !== node.gives || c.units >= stats(s.upgrades).carry)) return false;
  if ((s.nodes[node.id] ?? 0) < 1) return false;
  s.nodes[node.id]! -= 1;
  const st = stats(s.upgrades);
  const worth = node.value * (node.gives === 'food' ? st.foodWorth : st.pebbleWorth);
  ant.carry = c.type === 'none'
    ? { type: node.gives, units: 1, value: worth, kind: node.kind }
    : { type: c.type, units: c.units + 1, value: c.value + worth, kind: node.kind };
  return true;
}

/** Hand over one unit to the queen or the pantry, whichever the ant is standing at. */
function deposit(s: GameState, ant: Ant, events: GameEvent[], mayFeed = true): boolean {
  const c = ant.carry;
  if (c.type !== 'food' && c.type !== 'pebble') return false;
  // The scout only feeds her by stopping there, so food carried past is never taken.
  const atQueen = mayFeed && c.type === 'food' && near(ant, QUEEN_SPOT, 1.4) && queenHungry(s);
  const atPantry = near(ant, PANTRY_SPOT, 1.6);
  if (!atQueen && !atPantry) return false;
  const each = Math.ceil(c.value / c.units);
  if (atQueen) s.queenFed += each;
  else if (c.type === 'pebble') s.pebbles += each;
  else {
    const max = stats(s.upgrades).pantryMax;
    if (s.food >= max) {
      events.push({ type: 'full', at: PANTRY_SPOT });
      return false;
    }
    s.food = Math.min(max, s.food + each);
    if (c.kind) s.stocked = [c.kind, ...s.stocked.filter((k) => k !== c.kind)];
  }
  ant.carry = c.units <= 1 ? { type: 'none' } : { ...c, units: c.units - 1, value: c.value - each };
  events.push({ type: 'deposit', at: atQueen ? QUEEN_SPOT : PANTRY_SPOT });
  return true;
}

function takeEgg(s: GameState, ant: Ant, egg: Egg, events: GameEvent[]): void {
  egg.where = 'carried';
  ant.carry = { type: 'egg', egg: egg.id };
  events.push({ type: 'pickup', at: { x: ant.x, y: ant.y } });
}

function placeEgg(s: GameState, id: number, bed: number, events: GameEvent[]): void {
  const egg = s.eggs.find((e) => e.id === id);
  if (!egg) return;
  Object.assign(egg, { where: 'bed', bed, x: BEDS[bed]!.x, y: BEDS[bed]!.y, left: stats(s.upgrades).hatchSeconds });
  events.push({ type: 'deposit', at: BEDS[bed]! });
}

/** Food from digging and chasing fills the pantry, never past the top and never taking any away. */
function reward(s: GameState, r: { food: number; pebbles: number }): void {
  const { loot, pantryMax } = stats(s.upgrades);
  s.food = Math.max(s.food, Math.min(pantryMax, s.food + Math.round(r.food * loot)));
  s.pebbles += Math.round(r.pebbles * loot);
}

function dig(s: GameState, gate: GateDef, work: number, events: GameEvent[]): void {
  const g = s.gates[gate.id]!;
  if (g.dug) return;
  g.work += work;
  if (g.work < gate.work) return;
  g.work = gate.work;
  g.dug = true;
  reward(s, gate.reward);
  events.push({ type: 'dug', at: gateCentre(gate), gate: gate.id });
}

/* ---- queen, eggs, hatching --------------------------------------------- */

function queenStep(s: GameState, events: GameEvent[]): void {
  const cost = eggCost(s);
  if (s.queenFed < cost || !queenHungry(s)) return;
  s.queenFed -= cost;
  const spot = EGG_SPOTS.find((p) => !s.eggs.some((e) => e.where === 'floor' && near(e, p, 0.3))) ?? EGG_SPOTS[0]!;
  s.eggs.push({ id: s.nextId++, where: 'floor', bed: -1, x: spot.x, y: spot.y, left: 0 });
  events.push({ type: 'egg', at: spot });
}

function eggStep(s: GameState, dt: number, events: GameEvent[]): void {
  for (const egg of [...s.eggs]) {
    if (egg.where !== 'bed') continue;
    egg.left -= dt;
    if (egg.left <= 0) hatch(s, egg, events);
  }
}

export function hatch(s: GameState, egg: Egg, events: GameEvent[]): void {
  const at = s.eggs.indexOf(egg);
  if (at < 0) return;
  s.eggs.splice(at, 1);
  s.helpers.push({
    id: s.nextId++, role: roleForHatch(s.helpers.length), x: egg.x, y: egg.y, px: egg.x, py: egg.y,
    face: 1, moving: false, carry: { type: 'none' }, task: null, path: [], wait: 0, turn: 0,
  });
  s.hatched++;
  events.push({ type: 'hatch', at: { x: egg.x, y: egg.y } });
}

/* ---- helpers ----------------------------------------------------------- */

function goalOf(s: GameState, h: Helper, task: Task): Point | null {
  switch (task.kind) {
    case 'gather': return landOf(s).nodes.find((n) => n.id === task.node)!.at;
    case 'deliver': return task.to === 'queen' ? QUEEN_SPOT : PANTRY_SPOT;
    case 'fetchEgg': return s.eggs.find((e) => e.id === task.egg && e.where === 'floor') ?? null;
    case 'layEgg': return BEDS[task.bed]!;
    case 'dig': {
      const gate = landOf(s).gates.find((g) => g.id === task.gate)!;
      return s.gates[gate.id]!.dug ? null : digSpot(s, gate);
    }
    case 'fight': return activeBugs(s).find((b) => b.def.id === task.bug)?.def.at ?? null;
    case 'stroll': {
      const spots = [PANTRY_SPOT, QUEEN_SPOT, SCOUT_HOME];
      return spots[h.id % spots.length]!;
    }
  }
}

/** An open tile beside a gate for a digger to stand on. */
export function digSpot(s: GameState, gate: GateDef): Point | null {
  const grid = gridFor(s);
  const r = gate.rect;
  for (let row = r.y - 1; row <= r.y + r.h; row++) {
    for (let col = r.x - 1; col <= r.x + r.w; col++) {
      const edge = (row < r.y || row >= r.y + r.h) !== (col < r.x || col >= r.x + r.w);
      if (edge && isOpen(grid, col, row)) return { x: col + 0.5, y: row + 0.5 };
    }
  }
  return null;
}

/** Food on the way or already claimed, so two helpers never walk to the same last berry. */
const claimed = (s: GameState, node: string): number =>
  s.helpers.filter((h) => h.task?.kind === 'gather' && h.task.node === node).length * stats(s.upgrades).carry;

function pickNode(s: GameState, h: Helper, gives: 'food' | 'pebble'): NodeDef | undefined {
  const grid = gridFor(s);
  let best: NodeDef | undefined;
  let score = -Infinity;
  for (const n of landOf(s).nodes) {
    if (n.gives !== gives || !nodeOpen(s, n)) continue;
    const spare = (s.nodes[n.id] ?? 0) - claimed(s, n.id);
    if (spare < 1) continue;
    const path = findPath(grid, h, n.at);
    if (!path) continue;
    const value = (Math.min(spare, stats(s.upgrades).carry) * n.value) / (path.length + 6);
    if (value > score) {
      score = value;
      best = n;
    }
  }
  return best;
}

function chooseTask(s: GameState, h: Helper): Task {
  if (h.carry.type === 'egg') {
    const bed = freeBed(s);
    return bed >= 0 ? { kind: 'layEgg', bed } : { kind: 'stroll' };
  }
  if (h.carry.type === 'pebble') return { kind: 'deliver', to: 'pantry' };
  if (h.carry.type === 'food') {
    const wantsQueen = queenHungry(s);
    const full = s.food >= stats(s.upgrades).pantryMax;
    if (wantsQueen && (full || h.turn % 2 === 0)) return { kind: 'deliver', to: 'queen' };
    return full ? { kind: 'stroll' } : { kind: 'deliver', to: 'pantry' };
  }
  const forage = (): Task => {
    if (!queenHungry(s) && s.food >= stats(s.upgrades).pantryMax) return { kind: 'stroll' };
    const node = pickNode(s, h, 'food');
    return node ? { kind: 'gather', node: node.id } : { kind: 'stroll' };
  };
  const jobs: Record<Role, () => Task> = {
    forager: forage,
    nurse: () => {
      const egg = s.eggs.find((e) => e.where === 'floor'
        && !s.helpers.some((o) => o !== h && o.task?.kind === 'fetchEgg' && o.task.egg === e.id));
      return egg && freeBed(s) >= 0 ? { kind: 'fetchEgg', egg: egg.id } : forage();
    },
    digger: () => {
      const gate = readyGate(s);
      if (gate) return { kind: 'dig', gate: gate.id };
      const node = pickNode(s, h, 'pebble');
      return node ? { kind: 'gather', node: node.id } : forage();
    },
    guard: () => {
      const bug = activeBugs(s)[0];
      return bug ? { kind: 'fight', bug: bug.def.id } : forage();
    },
  };
  return jobs[h.role]();
}

/** Still worth doing? The player may have taken the egg, finished the gate or chased the bug. */
function stillValid(s: GameState, h: Helper, task: Task): boolean {
  switch (task.kind) {
    case 'gather': return (s.nodes[task.node] ?? 0) >= 1;
    case 'deliver': return (h.carry.type === 'food' || h.carry.type === 'pebble')
      && (task.to === 'queen' ? queenHungry(s) : h.carry.type === 'pebble' || s.food < stats(s.upgrades).pantryMax);
    case 'fetchEgg': return h.carry.type === 'none' && s.eggs.some((e) => e.id === task.egg && e.where === 'floor');
    case 'layEgg': return h.carry.type === 'egg' && !s.eggs.some((e) => e.where === 'bed' && e.bed === task.bed);
    case 'dig': return !s.gates[task.gate]!.dug;
    case 'fight': return activeBugs(s).some((b) => b.def.id === task.bug);
    case 'stroll': return true;
  }
}

function helperStep(s: GameState, h: Helper, dt: number, events: GameEvent[]): void {
  h.wait = Math.max(0, h.wait - dt);
  if (h.task && !stillValid(s, h, h.task)) {
    h.task = null;
    h.path = [];
  }
  if (!h.task) {
    if (h.wait > 0) return;
    const task = chooseTask(s, h);
    const goal = goalOf(s, h, task);
    const path = goal && findPath(gridFor(s), h, goal);
    if (!path) {
      h.wait = 1;
      return;
    }
    h.task = task;
    h.path = path;
  }
  if (h.path.length) {
    walk(s, h, dt);
    return;
  }
  if (h.wait > 0) return;
  act(s, h, h.task, dt, events);
}

function walk(s: GameState, h: Helper, dt: number): void {
  const st = stats(s.upgrades);
  let left = st.speed * st.helperPace * dt;
  while (left > 0 && h.path.length) {
    const next = h.path[0]!;
    const dx = next.x - h.x, dy = next.y - h.y;
    const d = Math.hypot(dx, dy);
    if (Math.abs(dx) > 0.01) h.face = dx > 0 ? 1 : -1;
    if (d <= left) {
      h.x = next.x;
      h.y = next.y;
      left -= d;
      h.path.shift();
    } else {
      h.x += (dx / d) * left;
      h.y += (dy / d) * left;
      left = 0;
    }
    h.moving = true;
  }
}

function act(s: GameState, h: Helper, task: Task, dt: number, events: GameEvent[]): void {
  const done = (wait = 0.3): void => {
    h.task = null;
    h.wait = wait;
  };
  switch (task.kind) {
    case 'gather': {
      if (pickUp(s, h, landOf(s).nodes.find((n) => n.id === task.node)!)) h.wait = 0.35 / stats(s.upgrades).handSpeed;
      else done();
      return;
    }
    case 'deliver': {
      if (deposit(s, h, events)) h.wait = 0.2 / stats(s.upgrades).handSpeed;
      if (h.carry.type === 'none') {
        h.turn++;
        done();
      } else if (h.wait === 0) done();
      return;
    }
    case 'fetchEgg': {
      const egg = s.eggs.find((e) => e.id === task.egg && e.where === 'floor');
      if (egg) takeEgg(s, h, egg, events);
      done(0);
      return;
    }
    case 'layEgg': {
      if (h.carry.type === 'egg') {
        placeEgg(s, h.carry.egg, task.bed, events);
        h.carry = { type: 'none' };
      }
      done();
      return;
    }
    case 'dig': {
      const gate = landOf(s).gates.find((g) => g.id === task.gate)!;
      dig(s, gate, stats(s.upgrades).digPerSecond * 0.5 * dt, events);
      if (s.gates[gate.id]!.dug) done();
      return;
    }
    case 'fight': return; // bugStep counts the guards standing by the bug
    case 'stroll': {
      done(1.5);
      return;
    }
  }
}

/* ---- bugs -------------------------------------------------------------- */

function bugStep(s: GameState, dt: number, events: GameEvent[]): void {
  const st = stats(s.upgrades);
  const scout = s.scout;
  let engaged = false;
  for (const bug of s.bugs) if (bug.away > 0 && (bug.away -= dt) <= 0) bug.courage = landOf(s).bugs.find((d) => d.id === bug.id)!.courage;
  for (const { bug, def } of activeBugs(s)) {
    const playerHere = near(scout, def.at, 1.5);
    const guards = s.helpers.filter((h) => h.task?.kind === 'fight' && h.task.bug === bug.id && near(h, def.at, 1.5)).length;
    if (!playerHere && !guards) {
      bug.courage = Math.min(def.courage, bug.courage + 2 * dt);
      bug.bump = 0;
      continue;
    }
    const mine = st.nudge * (has(s.land, 'ladybug') ? 1.6 : 1);
    bug.courage -= (mine * (playerHere ? 1 : 0) + st.nudge * 0.5 * guards) * dt;
    if (playerHere) {
      engaged = true;
      bug.bump += dt;
      if (bug.bump >= 2) {
        bug.bump = 0;
        scout.hearts--;
        events.push({ type: 'hit', at: { x: scout.x, y: scout.y } });
      }
    }
    if (bug.courage <= 0) {
      bug.away = BUG_AWAY_SECONDS;
      bug.chased = true;
      reward(s, def.reward);
      events.push({ type: 'chased', at: def.at, bug: def.kind, ...def.reward });
    }
  }
  if (scout.hearts <= 0) {
    // Back home to rest. Nothing is taken away.
    events.push({ type: 'retreat', at: { x: scout.x, y: scout.y } });
    Object.assign(scout, SCOUT_HOME, { px: SCOUT_HOME.x, py: SCOUT_HOME.y, hearts: st.hearts, rest: 0 });
  }
  if (engaged || scout.hearts >= st.hearts) scout.rest = 0;
  else if ((scout.rest += dt) >= 3) {
    scout.rest = 0;
    scout.hearts++;
  }
}

/* ---- menu actions ------------------------------------------------------ */

/** March to the next land and start a new colony there, with one more thing to play with. */
export function travel(s: GameState): boolean {
  if (!allDone(s)) return false;
  Object.assign(s, newGame(s.savedAt), freshLand(s.land + 1), { time: s.time });
  return true;
}

export function buy(s: GameState, id: UpgradeId): boolean {
  const cost = nextCost(s.upgrades, id);
  if (!canBuy(s, id)) return false;
  s.food -= cost.food;
  s.pebbles -= cost.pebbles;
  s.upgrades[id]++;
  if (id === 'guard') s.scout.hearts = stats(s.upgrades).hearts;
  return true;
}

/** Move one helper from one job to another. */
export function reassign(s: GameState, from: Role, to: Role): boolean {
  const h = [...s.helpers].reverse().find((x) => x.role === from && x.carry.type !== 'egg');
  if (!h || from === to) return false;
  h.role = to;
  h.task = null;
  h.path = [];
  return true;
}
