import { describe, expect, it } from 'vitest';
import { guide } from '../src/sim/guide';
import { OFFLINE_CAP_SECONDS, applyOffline } from '../src/sim/offline';
import { findPath } from '../src/sim/path';
import { canTravel, newestLand, travel, unlockProgress, visit } from '../src/sim/colonies';
import { FLOWER_SPOT, HOLE_HOME, fireflyAt, holeFar } from '../src/sim/extras';
import { FEATURES, MAX_HELPERS, buildGrid, has, landFor } from '../src/sim/lands';
import { allDone, colonySize, gateMissing, landOf } from '../src/sim/rules';
import { parseSave, serialize } from '../src/sim/save';
import { STEP, buy, digSpot, gridFor, reassign, step, type GameEvent } from '../src/sim/sim';
import { freshLand, newGame, type GameState, type Role } from '../src/sim/state';
import { UPGRADE_IDS, nextCost, noLevels, stats } from '../src/sim/upgrades';
import { BEDS, COLS, PANTRY_SPOT, QUEEN_SPOT, ROWS, type Point } from '../src/sim/world';

const still = { x: 0, y: 0 };
const HOME = landFor(0);
const { gates: GATES, nodes: NODES, bugs: BUGS, rooms: ROOMS } = HOME;
const run = (s: GameState, seconds: number, events: GameEvent[] = []): GameEvent[] => {
  for (let i = 0; i < seconds / STEP; i++) events.push(...step(s, still));
  return events;
};
const put = (s: GameState, p: Point): void => void Object.assign(s.scout, { x: p.x, y: p.y, px: p.x, py: p.y });
const addHelper = (s: GameState, role: Role): void => {
  s.helpers.push({ id: s.nextId++, role, x: 12.5, y: 10.5, px: 12.5, py: 10.5, face: 1, moving: false, carry: { type: 'none' }, task: null, path: [], wait: 0, turn: 0 });
};

/** A player who simply walks wherever the arrow points. */
function autoplay(s: GameState, seconds: number, until: () => boolean): number {
  let path: Point[] = [];
  let target = '';
  for (let i = 0; i < seconds / STEP; i++) {
    const goal = guide(s);
    const key = goal ? `${goal.x},${goal.y}` : '';
    if (goal && (key !== target || !path.length)) {
      target = key;
      const gate = landOf(s).gates.find((g) => goal.x === g.rect.x + g.rect.w / 2 && goal.y === g.rect.y + g.rect.h / 2);
      const stand = gate ? digSpot(s, gate)! : goal;
      path = findPath(gridFor(s), s.scout, stand) ?? [];
    }
    // Popped out somewhere else (a worm hole): think again from here.
    if (path.length && Math.hypot(path[0]!.x - s.scout.x, path[0]!.y - s.scout.y) > 2) {
      target = '';
      path = [];
      continue;
    }
    while (path.length && Math.hypot(path[0]!.x - s.scout.x, path[0]!.y - s.scout.y) < 0.2) path.shift();
    const next = path[0];
    step(s, next ? { x: (next.x - s.scout.x) * 4, y: (next.y - s.scout.y) * 4 } : still);
    if (until()) return s.time;
  }
  return Infinity;
}

describe('map', () => {
  it('reaches every room, food spot and bed once all gates are dug', () => {
    const grid = buildGrid(HOME, new Set(GATES.map((g) => g.id)));
    const places = [...NODES.map((n) => n.at), ...BUGS.map((b) => b.at), ...BEDS,
      ...Object.values(ROOMS).map((r) => ({ x: r.x + 0.5, y: r.y + 0.5 }))];
    for (const p of places) expect(findPath(grid, QUEEN_SPOT, p), `${p.x},${p.y}`).not.toBeNull();
  });
  it('keeps a room shut until its gate is dug', () => {
    const grid = buildGrid(HOME, new Set<string>());
    expect(findPath(grid, QUEEN_SPOT, { x: 9.5, y: 18.5 })).toBeNull();
    expect(findPath(grid, QUEEN_SPOT, { x: 38.5, y: 4.5 })).toBeNull();
  });
  it('can walk the scout from home to the berries without clipping dirt', () => {
    const s = newGame(0);
    for (const p of findPath(gridFor(s), s.scout, NODES[0]!.at)!) {
      for (let i = 0; i < 60 && Math.hypot(p.x - s.scout.x, p.y - s.scout.y) > 0.2; i++) step(s, { x: (p.x - s.scout.x) * 4, y: (p.y - s.scout.y) * 4 });
    }
    expect(Math.hypot(s.scout.x - 3.5, s.scout.y - 4.5)).toBeLessThan(1);
  });
});

describe('carry, queen and eggs', () => {
  it('takes food one unit at a time and never counts it twice', () => {
    const s = newGame(0);
    s.nodes.berry = 2;
    put(s, NODES[0]!.at);
    run(s, 0.8);
    expect(s.scout.carry).toMatchObject({ type: 'food', units: 2 });
    expect(s.nodes.berry!).toBeLessThan(1.5);
  });
  it('remembers what kind of food is in the jaws', () => {
    const s = newGame(0);
    put(s, NODES[1]!.at);
    run(s, 0.2);
    expect(s.scout.carry).toMatchObject({ type: 'food', kind: 'seed' });
  });
  it('keeps all the food while the scout walks from the entrance to the pantry, even past the queen', () => {
    const s = newGame(0);
    put(s, { x: 12, y: 9.5 });
    s.scout.carry = { type: 'food', units: 3, value: 3, kind: 'berry' };
    for (const goal of [{ x: 13.5, y: 11.5 }, { x: 9.8, y: 10.5 }, { x: 16.5, y: 11.5 }]) {
      for (const p of findPath(gridFor(s), s.scout, goal)!) {
        for (let i = 0; i < 60 && Math.hypot(p.x - s.scout.x, p.y - s.scout.y) > 0.2; i++) step(s, { x: (p.x - s.scout.x) * 4, y: (p.y - s.scout.y) * 4 });
      }
    }
    expect(s.queenFed).toBe(0);
    expect(s.scout.carry).toMatchObject({ units: 3 });
  });
  it('feeds the queen when the scout stops beside her', () => {
    const s = newGame(0);
    put(s, QUEEN_SPOT);
    s.scout.carry = { type: 'food', units: 3, value: 3, kind: 'berry' };
    run(s, 1);
    expect(s.queenFed).toBe(3);
  });
  it('remembers which foods are in the pantry, newest first', () => {
    const s = newGame(0);
    for (const kind of ['berry', 'mushroom', 'berry', 'mushroom'] as const) {
      put(s, PANTRY_SPOT);
      s.scout.carry = { type: 'food', units: 1, value: 1, kind };
      run(s, 0.5);
    }
    expect(s.stocked).toEqual(['mushroom', 'berry']);
  });
  it('turns a fed queen into exactly one egg and one helper', () => {
    const s = newGame(0);
    s.queenFed = 9;
    run(s, 0.2);
    expect(s.eggs).toHaveLength(1);
    put(s, s.eggs[0]!);
    run(s, 0.2);
    expect(s.scout.carry.type).toBe('egg');
    put(s, BEDS[0]!);
    const events = run(s, 60);
    expect(events.filter((e) => e.type === 'hatch')).toHaveLength(1);
    expect(s.helpers).toHaveLength(1);
    expect(s.eggs).toHaveLength(0);
  });
  it('lets the scout set food down for an egg when the food has nowhere to go', () => {
    const s = newGame(0);
    s.food = 150;
    s.queenFed = 9;
    run(s, 0.2);
    s.eggs.push({ ...s.eggs[0]!, id: 99, x: 10.5 });
    s.scout.carry = { type: 'food', units: 3, value: 3 };
    put(s, s.eggs[0]!);
    run(s, 0.2);
    expect(s.scout.carry.type).toBe('egg');
  });
  it('stops laying at the nest limit', () => {
    const s = newGame(0);
    for (let i = 0; i < 4; i++) addHelper(s, 'forager');
    s.queenFed = 500;
    run(s, 1);
    expect(colonySize(s)).toBe(4);
  });
});

describe('helpers', () => {
  it('forage and deliver on their own', () => {
    const s = newGame(0);
    addHelper(s, 'forager');
    run(s, 40);
    expect(s.food + s.queenFed + s.eggs.length * 9).toBeGreaterThan(3);
  });
  it('nurse carries an egg to a bed', () => {
    const s = newGame(0);
    addHelper(s, 'nurse');
    s.queenFed = 25;
    run(s, 60);
    expect(s.eggs.some((e) => e.where === 'bed') || s.helpers.length > 1).toBe(true);
  });
  it('two nurses never claim the same egg', () => {
    const s = newGame(0);
    addHelper(s, 'nurse');
    addHelper(s, 'nurse');
    s.queenFed = 40;
    run(s, 1);
    const claims = s.helpers.flatMap((h) => (h.task?.kind === 'fetchEgg' ? [h.task.egg] : []));
    expect(new Set(claims).size).toBe(claims.length);
  });
  it('replans when the player takes the egg first', () => {
    const s = newGame(0);
    addHelper(s, 'nurse');
    s.queenFed = 25;
    run(s, 0.3);
    put(s, s.eggs[0]!);
    run(s, 0.3);
    expect(s.scout.carry.type).toBe('egg');
    expect(s.helpers[0]!.task?.kind).not.toBe('fetchEgg');
  });
  it('diggers open a gate and can be reassigned', () => {
    const s = newGame(0);
    addHelper(s, 'forager');
    expect(reassign(s, 'forager', 'digger')).toBe(true);
    run(s, 60);
    expect(s.gates.cellar!.dug).toBe(true);
  });
});

describe('gates, bugs and upgrades', () => {
  it('will not dig a gate before its needs are met', () => {
    const s = newGame(0);
    put(s, { x: 11.5, y: 12.5 });
    run(s, 30);
    expect(s.gates.cellar!.work).toBe(0);
    expect(gateMissing(s, GATES[0]!)).toEqual({ helpers: 1 });
  });
  it('chases the beetle, or sends the scout home with everything kept', () => {
    const s = newGame(0);
    s.gates.cellar!.dug = true;
    s.scout.carry = { type: 'food', units: 2, value: 2 };
    put(s, BUGS[0]!.at);
    const events = run(s, 40);
    expect(events.some((e) => e.type === 'chased' || e.type === 'retreat')).toBe(true);
    expect(s.scout.carry).toMatchObject({ type: 'food', units: 2 });
  });
  it('charges for an upgrade once', () => {
    const s = newGame(0);
    s.food = 12;
    expect(buy(s, 'carry')).toBe(true);
    expect(buy(s, 'carry')).toBe(false);
    expect(s).toMatchObject({ food: 0, upgrades: { carry: 1 } });
  });
});

describe('saving and time away', () => {
  it('round-trips a game in progress', () => {
    const s = newGame(0);
    addHelper(s, 'forager');
    run(s, 10);
    expect(parseSave(serialize(s))).toEqual(s);
  });
  it('brings an ant saved higher up back onto the surface', () => {
    const s = newGame(0);
    Object.assign(s.scout, { x: 5.5, y: 3.4 });
    expect(parseSave(serialize(s))!.scout.y).toBe(4.5);
  });
  it('rejects junk', () => {
    for (const text of ['', '{', '{"schema":1}', 'null', '[]', JSON.stringify({ ...newGame(0), food: -5 })]) expect(parseSave(text)).toBeNull();
  });
  it('pays time away once, capped, and nothing for a clock set back', () => {
    const s = newGame(1_000_000);
    addHelper(s, 'forager');
    const report = applyOffline(s, 1_000_000 + 999 * 3600_000)!;
    expect(report.seconds).toBe(OFFLINE_CAP_SECONDS);
    expect(s.food).toBe(150);
    expect(applyOffline(s, s.savedAt)).toBeNull();
    expect(applyOffline(s, 5)).toBeNull();
    expect(s.food).toBe(150);
  });
});

describe('pacing, following only the arrow', () => {
  it('hatches the first helper, opens the cellar and finishes the game', () => {
    const s = newGame(0);
    const first = autoplay(s, 600, () => s.helpers.length >= 1);
    const cellar = autoplay(s, 600, () => s.gates.cellar!.dug);
    console.log(`first helper ${first.toFixed(0)}s, cellar ${cellar.toFixed(0)}s`);
    expect(first).toBeLessThan(180);
    expect(cellar).toBeLessThan(420);
  });
  it('can be finished: every gate dug, with no dead end', () => {
    const s = newGame(0);
    const times: string[] = [];
    let seen = 0;
    const done = autoplay(s, 3 * 3600, () => {
      if (Math.floor(s.time) % 2 === 0) for (const id of ['nest', ...UPGRADE_IDS] as const) buy(s, id);
      const dug = GATES.filter((g) => s.gates[g.id].dug);
      if (dug.length > seen) times.push(`${dug[(seen = dug.length) - 1]!.id} ${(s.time / 60).toFixed(1)}m`);
      return seen === GATES.length;
    });
    console.log(times.join(', '), `| helpers ${s.helpers.length}, food ${Math.floor(s.food)}, pebbles ${s.pebbles}, bugs chased ${s.bugs.filter((b) => b.chased).length}`);
    expect(done).toBeLessThan(2 * 3600);
  }, 120_000);
});

/** A colony as it stands after finishing the home meadow: what an existing player brings. */
function veteran(): GameState {
  const s = newGame(0);
  for (const g of GATES) s.gates[g.id] = { work: g.work, dug: true };
  for (const b of s.bugs) b.chased = true;
  const roles: Role[] = ['forager', 'nurse', 'forager', 'digger', 'guard', 'forager', 'digger'];
  for (let i = 0; i < 19; i++) addHelper(s, roles[i % 7]!);
  s.upgrades = { ...noLevels(), carry: 4, speed: 5, dig: 5, hatch: 5, nest: 5, guard: 4, pantry: 4 };
  Object.assign(s, { food: 500, pebbles: 100 });
  return s;
}

describe('endless lands', () => {
  it('builds every land with no unreachable room, spot or bug, and each gate diggable in turn', () => {
    for (let n = 1; n <= 60; n++) {
      const land = landFor(n);
      const dug = new Set<string>();
      for (const gate of land.gates) {
        for (const need of gate.needs.dug ?? []) expect(dug.has(need), `land ${n} ${gate.id}`).toBe(true);
        expect(gate.needs.helpers!).toBeLessThanOrEqual(MAX_HELPERS);
        const s = { ...newGame(0), ...freshLand(n) };
        for (const id of dug) s.gates[id]!.dug = true;
        expect(digSpot(s, gate), `land ${n} ${gate.id}`).not.toBeNull();
        dug.add(gate.id);
      }
      const grid = buildGrid(land, dug);
      const places = [...land.nodes.map((p) => p.at), ...land.bugs.map((b) => b.at), ...BEDS,
        ...Object.values(land.rooms).map((r) => ({ x: r.x + 0.5, y: r.y + 0.5 }))];
      for (const p of places) expect(findPath(grid, QUEEN_SPOT, p), `land ${n} ${p.x},${p.y}`).not.toBeNull();
      for (const r of [...Object.values(land.rooms), ...land.gates.map((g) => g.rect)]) {
        expect(r.x >= 0 && r.y >= 0 && r.w > 0 && r.h > 0 && r.x + r.w <= COLS && r.y + r.h <= ROWS, `land ${n}`).toBe(true);
      }
    }
  });
  it('gives the same land for the same number and a different one for the next', () => {
    expect(JSON.stringify(landFor(7).rooms)).not.toBe(JSON.stringify(landFor(8).rooms));
    expect(landFor(7)).toBe(landFor(7));
    expect(landFor(13).name).not.toBe(landFor(7).name);
  });
  it('only lets the colony move on from a finished land, and starts a new one there', () => {
    expect(travel(newGame(0))).toBe(false);
    const s = veteran();
    expect(travel(s)).toBe(true);
    expect(s).toMatchObject({ land: 1, food: 0, pebbles: 0, queenFed: 0, helpers: [], eggs: [] });
    expect(s.upgrades).toEqual(noLevels());
    expect(allDone(s)).toBe(false);
    expect(parseSave(serialize(s))).toEqual(s);
  });
  it('keeps a colony that was saved on an older version of a later map', () => {
    const old = JSON.parse(serialize(veteran()));
    Object.assign(old, { land: 2, gates: { r1: { work: 5, dug: true } }, bugs: [] });
    delete old.layout;
    delete old.extras;
    const s = parseSave(JSON.stringify(old))!;
    expect(s).toMatchObject({ land: 2, food: 500 });
    expect(s.helpers).toHaveLength(19);
    expect(Object.keys(s.gates)).toEqual(landFor(2).gates.map((g) => g.id));
  });
  it('keeps a saved colony from before there were lands, finished and ready to go', () => {
    const old = JSON.parse(serialize(veteran()));
    delete old.land;
    for (const b of old.bugs) { b.kind = b.id; delete b.id; }
    for (const id of ['juicy', 'grab', 'treasure', 'growth', 'shiny']) delete old.upgrades[id];
    const s = parseSave(JSON.stringify(old))!;
    expect(s).toMatchObject({ land: 0, food: 500, upgrades: { carry: 4, juicy: 0 } });
    expect(travel(s)).toBe(true);
    expect(parseSave(serialize(s))).toEqual(s);
  });
  it('never runs out of upgrades, and the pantry can always grow', () => {
    const u = noLevels();
    for (const id of UPGRADE_IDS) for (u[id] = 0; u[id] < 80; u[id]++) {
      const c = nextCost(u, id);
      expect(c.food).toBeGreaterThan(0);
      if (id === 'pantry') expect(c.food).toBeLessThanOrEqual(stats(u).pantryMax);
    }
    expect(stats(u).hatchSeconds).toBeGreaterThanOrEqual(2);
    expect(stats(u).speed).toBeLessThan(7);
  });
  it('can finish land after land from a brand new colony, following the arrow', () => {
    const s = veteran();
    const times: string[] = [];
    for (let n = 1; n <= 15; n++) {
      expect(travel(s)).toBe(true);
      const start = s.time;
      let tick = 0;
      const done = autoplay(s, 5 * 3600, () => {
        // Cheapest worry first: room for more helpers, then everything else it can afford.
        if (tick++ % 30 === 0) for (const id of ['nest', 'pantry', ...UPGRADE_IDS] as const) buy(s, id);
        return allDone(s);
      });
      expect(done, `land ${n}: h${s.helpers.length} ${landOf(s).gates.filter((g) => !s.gates[g.id]!.dug).map((g) => g.id + ' ' + JSON.stringify(gateMissing(s, g)))}`).toBeLessThan(Infinity);
      times.push(`${n}: ${((done - start) / 60).toFixed(1)}m h${s.helpers.length}`);
      for (const b of s.bugs) b.chased = true;
    }
    console.log(times.join(', '));
  }, 600_000);
});

describe('the new thing in each land', () => {
  const at = (land: number): GameState => ({ ...newGame(0), ...freshLand(land) });
  it('adds one a land and keeps the ones before', () => {
    expect(FEATURES.map((f) => has(0, f.id))).not.toContain(true);
    FEATURES.forEach((f, i) => {
      expect(has(i, f.id)).toBe(false);
      expect(has(i + 1, f.id)).toBe(true);
    });
  });
  it('has honeydew from aphids', () => {
    const s = at(1);
    put(s, landFor(1).nodes.find((n) => n.id === 'aphids')!.at);
    run(s, 0.2);
    expect(s.scout.carry).toMatchObject({ kind: 'honey', value: 4 });
  });
  it('opens a chest the scout walks into, and brings another later', () => {
    const s = at(2);
    run(s, 25);
    put(s, s.extras.chest!);
    expect(run(s, 0.2).map((e) => e.type)).toContain('treasure');
    expect(s.pebbles).toBeGreaterThan(0);
    expect(s.extras.chest).toBeNull();
  });
  it('speeds the scout up at the flower', () => {
    const s = at(3);
    put(s, FLOWER_SPOT);
    run(s, 0.2);
    expect(s.extras.boost).toBeGreaterThan(20);
  });
  it('jumps through a worm hole once, not back and forth', () => {
    const s = at(4);
    put(s, HOLE_HOME);
    const events = run(s, 2);
    expect(events.filter((e) => e.type === 'warp')).toHaveLength(1);
    expect(s.scout).toMatchObject(holeFar(landFor(4), new Set()));
  });
  it('has a ladybug that follows and finds snacks', () => {
    const s = at(5);
    put(s, { x: 20.5, y: 10.5 });
    run(s, 13);
    expect(Math.hypot(s.extras.buddy.x - 20.5, s.extras.buddy.y - 10.5)).toBeLessThan(1.3);
    expect(s.food).toBe(3);
  });
  it('gives stones for catching a firefly', () => {
    const s = at(6);
    put(s, fireflyAt(0, STEP));
    run(s, 0.1);
    expect(s.pebbles).toBe(3);
  });
});

describe('going back to earlier colonies', () => {
  it('keeps the next land locked until every dig and every bug is done', () => {
    const s = newGame(0);
    expect(unlockProgress(s)).toEqual({ dug: 0, digs: 5, chased: 0, bugs: 3 });
    for (const g of Object.values(s.gates)) g.dug = true;
    for (const b of s.bugs.slice(1)) b.chased = true;
    expect(travel(s, 0)).toBe(false);
    s.bugs[0]!.chased = true;
    expect(travel(s, 0)).toBe(true);
  });
  it('keeps each land its own colony, there and back again', () => {
    const s = veteran();
    travel(s, 1000);
    s.food = 7;
    expect(visit(s, 0, 2000)).toBe(true);
    expect(s).toMatchObject({ land: 0, food: 500, upgrades: { carry: 4 } });
    expect(s.helpers).toHaveLength(19);
    expect(newestLand(s)).toBe(1);
    expect(visit(s, 1, 3000)).toBe(true);
    expect(s).toMatchObject({ land: 1, food: 7 });
    expect(visit(s, 2, 4000)).toBe(false);
    expect(parseSave(serialize(s))).toEqual(s);
  });
  it('only offers a new land once the newest is finished, from wherever the player is', () => {
    const s = veteran();
    travel(s, 1000);
    visit(s, 0, 2000);
    expect(canTravel(s)).toBe(false);
    expect(travel(s, 3000)).toBe(false);
    for (const g of Object.values(s.others['1']!.gates)) g.dug = true;
    for (const b of s.others['1']!.bugs) b.chased = true;
    expect(travel(s, 3000)).toBe(true);
    expect(s).toMatchObject({ land: 2, helpers: [] });
    expect(Object.keys(s.others).sort()).toEqual(['0', '1']);
  });
  it('rebuilds a finished colony for a land whose own was never kept', () => {
    const s: GameState = { ...newGame(0), ...freshLand(3) };
    expect(newestLand(s)).toBe(3);
    expect(visit(s, 0, 1000)).toBe(true);
    expect(allDone(s)).toBe(true);
    expect(s.helpers).toHaveLength(13);
    expect(s.upgrades.nest).toBe(3);
    expect(parseSave(serialize(s))).toEqual(s);
  });
  it('drops a damaged old colony without losing the current one', () => {
    const s = veteran();
    travel(s, 1000);
    s.others['0']!.food = -5;
    const read = parseSave(serialize(s))!;
    expect(read.land).toBe(1);
    expect(read.others).toEqual({});
  });
});
