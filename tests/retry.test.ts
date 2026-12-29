import { describe, expect, it } from 'vitest';
import { retry } from '../src/platform/retry';

describe('retry', () => {
  const flaky = (failures: number) => {
    let calls = 0;
    return async (): Promise<number> => {
      if (++calls <= failures) throw new Error('dropped');
      return calls;
    };
  };
  it('tries again after a dropped load', async () => {
    await expect(retry(flaky(2), 3, 0)).resolves.toBe(3);
  });
  it('gives up in the end, so the player is offered a way out', async () => {
    await expect(retry(flaky(9), 3, 0)).rejects.toThrow('dropped');
  });
});
