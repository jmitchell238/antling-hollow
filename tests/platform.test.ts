import { describe, expect, it } from 'vitest';
import { cameFromHub } from '../src/platform/hub';
import { stickVector } from '../src/platform/input';
import { pickSave } from '../src/platform/store';
import { serialize } from '../src/sim/save';
import { newGame } from '../src/sim/state';

describe('platform', () => {
  it('falls back to the backup when the current save is damaged', () => {
    const good = newGame(5);
    expect(pickSave('{broken', serialize(good))).toEqual(good);
    expect(pickSave(serialize(good), undefined)).toEqual(good);
    expect(pickSave(undefined, 'x')).toBeNull();
  });
  it('ignores a thumb resting near the middle of the stick', () => {
    expect(stickVector(0.1, 0.05)).toEqual({ x: 0, y: 0 });
    expect(stickVector(3, 0)).toEqual({ x: 1, y: 0 });
  });
  it('shows the way home only to hub visitors', () => {
    expect(cameFromHub('', '?from=hub', null)).toBe(true);
    expect(cameFromHub('', '', null)).toBe(false);
  });
});
