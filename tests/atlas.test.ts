import source from '../tools/sprite-svg.js?raw';
import { describe, expect, it } from 'vitest';
import { ANT_ACTIONS, ANT_LOOKS, ITEM_CELLS, SIDE_ACTIONS, antCell, antSideCell, bugCell, itemCell, queenCell, type AntAction, type Cell, type SideAction } from '../src/render/atlas';

interface Row { size: number; y: number; cells: { name: string; svg(): string }[] }
const rows = new Function(`${source}\nreturn sheet();`)() as Row[];
const where = new Map<string, Cell>(rows.flatMap((r) => r.cells.map((c, i) => [c.name, { x: i * r.size, y: r.y, size: r.size }] as const)));

describe('sprite sheet layout', () => {
  it('matches the generator for every frame the game asks for', () => {
    for (const look of ANT_LOOKS) for (const [action, { count }] of Object.entries(ANT_ACTIONS)) {
      for (let f = 0; f < count; f++) expect(antCell(look, action as AntAction, f), `${look}/${action}/${f}`).toEqual(where.get(`${look}/${action}/${f}`));
    }
    for (let f = 0; f < 4; f++) {
      expect(queenCell(false, f)).toEqual(where.get(`queen/idle/${f}`));
      expect(queenCell(true, f)).toEqual(where.get(`queen/lay/${f}`));
      for (const kind of ['beetle', 'spider', 'frostbug'] as const) expect(bugCell(kind, true, f)).toEqual(where.get(`${kind}/attack/${f}`));
    }
    for (const item of ITEM_CELLS) expect(itemCell(item)).toEqual(where.get(`item/${item}`));
  });
  it('has side views of every job for the surface', () => {
    for (const look of ANT_LOOKS) for (const [action, { count }] of Object.entries(SIDE_ACTIONS)) {
      for (let f = 0; f < count; f++) expect(antSideCell(look, action as SideAction, f), `${look}-side/${action}/${f}`).toEqual(where.get(`${look}-side/${action}/${f}`));
    }
  });
  it('gives each walking frame its own pose', () => {
    const walk = rows[0]!.cells.filter((c) => c.name.startsWith('scout/walk/')).map((c) => c.svg().replace(/g\d+/g, 'g'));
    expect(new Set(walk).size).toBe(8);
  });
});
