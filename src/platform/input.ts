/** A joystick that appears where the finger lands, plus WASD and the arrow keys. */
export interface Stick { x: number; y: number; dx: number; dy: number }

const REACH = 60;
const DEAD = 0.18;
const KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

export function stickVector(dx: number, dy: number): { x: number; y: number } {
  const len = Math.hypot(dx, dy);
  return len < DEAD ? { x: 0, y: 0 } : { x: dx / Math.max(1, len), y: dy / Math.max(1, len) };
}

export class Input {
  stick: Stick | null = null;
  private pointer: number | null = null;
  private keys = new Set<string>();

  constructor(target: HTMLElement) {
    target.addEventListener('pointerdown', (e) => {
      if (this.pointer !== null) return;
      this.pointer = e.pointerId;
      this.stick = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      target.setPointerCapture?.(e.pointerId);
    });
    target.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.pointer || !this.stick) return;
      let dx = (e.clientX - this.stick.x) / REACH, dy = (e.clientY - this.stick.y) / REACH;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        // The base follows a finger that drifts far, so turning back is immediate.
        this.stick.x += (dx - dx / len) * REACH;
        this.stick.y += (dy - dy / len) * REACH;
        dx /= len;
        dy /= len;
      }
      this.stick.dx = dx;
      this.stick.dy = dy;
    });
    const end = (e: PointerEvent): void => {
      if (e.pointerId === this.pointer) this.release();
    };
    target.addEventListener('pointerup', end);
    target.addEventListener('pointercancel', end);
    target.addEventListener('lostpointercapture', end);
    window.addEventListener('keydown', (e) => {
      if (!(e.code in KEYS) || (e.target as HTMLElement).tagName === 'TEXTAREA') return;
      e.preventDefault();
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    for (const name of ['blur', 'resize', 'orientationchange']) window.addEventListener(name, () => this.release(true));
  }

  release(keys = false): void {
    this.pointer = null;
    this.stick = null;
    if (keys) this.keys.clear();
  }

  vector(): { x: number; y: number } {
    if (this.stick) return stickVector(this.stick.dx, this.stick.dy);
    let x = 0, y = 0;
    for (const k of this.keys) {
      x += KEYS[k]![0];
      y += KEYS[k]![1];
    }
    const len = Math.hypot(x, y) || 1;
    return { x: x / len, y: y / len };
  }
}
