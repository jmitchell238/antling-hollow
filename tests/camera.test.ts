import { describe, expect, it } from 'vitest';
import { cameraTop } from '../src/render/camera';

const T = 48;
/** Highest thing over a surface ant (its hearts), in world pixels. */
const HEAD = 3 * T;
const screenY = (worldY: number, camY: number, zoom: number): number => (worldY - camY) * zoom;

describe('camera top', () => {
  it('keeps a surface ant below a two-row top bar on a portrait phone', () => {
    const zoom = 32.5 / T, bar = 166;
    expect(screenY(HEAD, cameraTop(bar, zoom, T), zoom)).toBeGreaterThanOrEqual(bar);
  });
  it('stays at the top of the world when the bar is already clear of the ant', () => {
    expect(cameraTop(66, 32.5 / T, T)).toBe(0);
  });
  it('never looks further up than the painted sky reaches', () => {
    expect(cameraTop(2000, 1, T)).toBe(-5 * T);
  });
});
