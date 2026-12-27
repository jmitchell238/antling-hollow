/** Small synthesized sounds. No music, no files. */
const KEY = 'antling-hollow:muted';

let ctx: AudioContext | null = null;
let muted = read();
const last = new Map<string, number>();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export const isMuted = (): boolean => muted;

export function setMuted(value: boolean): void {
  muted = value;
  try {
    localStorage.setItem(KEY, value ? '1' : '0');
  } catch {
    // private mode: not remembered
  }
}

/** Browsers only allow sound after a touch or key press. */
export function unlockAudio(): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state !== 'running') void ctx.resume();
  } catch {
    ctx = null;
  }
}

export type Sound = 'pickup' | 'deposit' | 'egg' | 'hatch' | 'dig' | 'dug' | 'hit' | 'chased' | 'buy' | 'no';

const NOTES: Record<Sound, { notes: number[]; type: OscillatorType; length: number; volume: number }> = {
  pickup: { notes: [660, 880], type: 'sine', length: 0.06, volume: 0.12 },
  deposit: { notes: [520], type: 'triangle', length: 0.08, volume: 0.12 },
  egg: { notes: [523, 659, 784], type: 'sine', length: 0.12, volume: 0.16 },
  hatch: { notes: [523, 659, 784, 1047], type: 'triangle', length: 0.11, volume: 0.18 },
  dig: { notes: [140], type: 'triangle', length: 0.07, volume: 0.14 },
  dug: { notes: [392, 523, 659, 784], type: 'triangle', length: 0.14, volume: 0.2 },
  hit: { notes: [220, 180], type: 'sine', length: 0.08, volume: 0.14 },
  chased: { notes: [659, 784, 988, 1319], type: 'sine', length: 0.13, volume: 0.18 },
  buy: { notes: [784, 1047], type: 'triangle', length: 0.1, volume: 0.18 },
  no: { notes: [200], type: 'sine', length: 0.12, volume: 0.1 },
};

export function play(name: Sound, gap = 0.08): void {
  if (muted || !ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  if (now - (last.get(name) ?? -1) < gap) return;
  last.set(name, now);
  const { notes, type, length, volume } = NOTES[name];
  notes.forEach((freq, i) => {
    const osc = ctx!.createOscillator();
    const amp = ctx!.createGain();
    const at = now + i * length * 0.8;
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(volume, at);
    amp.gain.exponentialRampToValueAtTime(0.001, at + length);
    osc.connect(amp).connect(ctx!.destination);
    osc.start(at);
    osc.stop(at + length);
  });
}
