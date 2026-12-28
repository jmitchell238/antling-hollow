import { afterEach, describe, expect, it } from 'vitest';
import { ACTIONS, TAPS_NEEDED, nextTap, switches, withSwitches, type TapRun } from '../src/debug/debug';
import { allDone } from '../src/sim/rules';
import { parseSave, serialize } from '../src/sim/save';
import { STEP, step } from '../src/sim/sim';
import { newGame } from '../src/sim/state';

const act = (name: string) => ACTIONS.find((a) => a.name === name)!.run;
afterEach(() => Object.keys(switches).forEach((k) => (switches[k as keyof typeof switches] = false)));

describe('debug menu', () => {
  it('opens after five quick taps and not after slow ones', () => {
    let run: TapRun = { count: 0, at: 0 };
    for (let i = 0; i < TAPS_NEEDED; i++) run = nextTap(run, i * 300);
    expect(run.count).toBe(TAPS_NEEDED);
    expect(nextTap(run, 60_000).count).toBe(1);
  });
  it('leaves a save that still loads after every action, in any order', () => {
    const s = newGame(Date.now());
    for (const a of [...ACTIONS, ...ACTIONS]) {
      a.run(s);
      expect(parseSave(serialize(s)), a.name).not.toBeNull();
    }
  });
  it('finishes a land and moves on', () => {
    const s = newGame(0);
    act('Finish this land')(s);
    expect(allDone(s)).toBe(true);
    act('Next land')(s);
    expect(s.land).toBe(1);
    act('Previous land')(s);
    expect(s.land).toBe(0);
  });
  it('keeps hearts and supplies topped up while switched on', () => {
    const s = newGame(0);
    switches.cantLose = switches.rich = true;
    s.scout.hearts = 1;
    withSwitches(s, () => step(s, { x: 0, y: 0 }, STEP));
    expect(s).toMatchObject({ food: 150, pebbles: 999, scout: { hearts: 3 } });
  });
});
