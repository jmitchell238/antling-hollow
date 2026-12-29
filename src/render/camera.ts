import { GROUND_ROW } from '../sim/world';

/**
 * The highest the camera may look, in world pixels (0 is the top of the world, negative is above it).
 * On a narrow portrait screen the top buttons wrap to two rows and would cover the ants on the surface,
 * so the camera looks higher to bring them out from underneath.
 */
export function cameraTop(barBottom: number, zoom: number, tile: number): number {
  // The hearts over a surface ant reach up to about row 3.
  const over = 3 * tile - (barBottom + 4) / zoom;
  // No higher than the sky we have to mirror.
  return Math.max(-GROUND_ROW * tile, Math.min(0, over));
}

/** How far past the bottom of the world the camera may look, so deep ants clear the bottom buttons. */
export function cameraBottom(covered: number, zoom: number): number {
  return covered / zoom;
}
