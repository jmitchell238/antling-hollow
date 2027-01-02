/** Music and recorded effects, each with its own switch. The old synth notes stand in when a recording is missing. */
import clips from '../audio/clips.json';
import { createJukebox } from '../audio/jukebox';
import { PLACES, songFiles } from '../audio/songs';

const OLD_KEY = 'antling-hollow:muted';
const KEYS = { music: 'antling-hollow:music', sounds: 'antling-hollow:sounds' } as const;
export type Switch = keyof typeof KEYS;

/** What the saved settings say. A save from when there was one mute button turns both off if it was muted. */
export function readSwitches(get: (key: string) => string | null): Record<Switch, boolean> {
  const muted = get(OLD_KEY) === '1';
  const read = (which: Switch): boolean => {
    const own = get(KEYS[which]);
    return own === null ? !muted : own !== '0';
  };
  return { music: read('music'), sounds: read('sounds') };
}

function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

const switches = readSwitches(stored);
export const isOn = (which: Switch): boolean => switches[which];

const BASE = import.meta.env.BASE_URL;
export const jukebox = createJukebox({ game: 'antling-hollow', files: songFiles(BASE), places: PLACES, enabled: () => switches.music });

export function setOn(which: Switch, value: boolean): void {
  switches[which] = value;
  try {
    localStorage.setItem(KEYS[which], value ? '1' : '0');
  } catch {
    // private mode: not remembered
  }
  if (which === 'music') jukebox.refresh();
}

export type Sound = keyof typeof clips;

interface Synth { notes: number[]; type: OscillatorType; length: number; volume: number }
const synth = (notes: number[], type: OscillatorType, length: number, volume: number): Synth => ({ notes, type, length, volume });
const deposit = synth([520], 'triangle', 0.08, 0.12);
const egg = synth([523, 659, 784], 'sine', 0.12, 0.16);
const hatch = synth([523, 659, 784, 1047], 'triangle', 0.11, 0.18);
const dug = synth([392, 523, 659, 784], 'triangle', 0.14, 0.2);
const chased = synth([659, 784, 988, 1319], 'sine', 0.13, 0.18);
const SYNTH: Partial<Record<Sound, Synth>> = {
  pickup: synth([660, 880], 'sine', 0.06, 0.12),
  deposit,
  feed: deposit,
  nest: deposit,
  firefly: deposit,
  egg,
  warp: egg,
  hatch,
  boost: hatch,
  dig: synth([140], 'triangle', 0.07, 0.14),
  dug,
  travel: dug,
  hit: synth([220, 180], 'sine', 0.08, 0.14),
  chased,
  treasure: chased,
  buy: synth([784, 1047], 'triangle', 0.1, 0.18),
  no: synth([200], 'sine', 0.12, 0.1),
};

let ctx: AudioContext | null = null;
const buffers = new Map<string, AudioBuffer>();
const lastTime = new Map<Sound, number>();
const lastTake = new Map<Sound, string>();

/** One of the takes that are ready, never the one just played unless it is the only one. */
export function pickTake(ready: readonly string[], last: string | undefined, random: number): string | null {
  const pool = ready.length > 1 ? ready.filter((f) => f !== last) : ready;
  return pool[Math.min(pool.length - 1, Math.floor(random * pool.length))] ?? null;
}

async function loadClips(into: AudioContext): Promise<void> {
  await Promise.all(Object.values(clips).flatMap((c) => c.files).map(async (file) => {
    try {
      const response = await fetch(BASE + file);
      if (response.ok) buffers.set(file, await into.decodeAudioData(await response.arrayBuffer()));
    } catch {
      // the synth stands in
    }
  }));
}

/** Browsers only allow sound after a touch or key press. */
export function unlockAudio(): void {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      void loadClips(ctx);
    }
    if (ctx.state !== 'running' && !document.hidden) void ctx.resume();
  } catch {
    ctx = null;
  }
}

/** `gap`: the least seconds between two of the same sound. `delay`: seconds to hold it back. */
export function play(name: Sound, gap = 0.08, delay = 0): void {
  if (!switches.sounds || !ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  if (now - (lastTime.get(name) ?? -100) < gap) return;
  lastTime.set(name, now);
  const clip = clips[name];
  const take = pickTake(clip.files.filter((f) => buffers.has(f)), lastTake.get(name), Math.random());
  if (!take) return playSynth(ctx, name, now + delay);
  lastTake.set(name, take);
  const source = ctx.createBufferSource();
  const amp = ctx.createGain();
  source.buffer = buffers.get(take)!;
  // A little different each time, so often-heard sounds do not grate.
  source.playbackRate.value = 1 + (Math.random() * 2 - 1) * clip.bend;
  amp.gain.value = clip.gain * (0.9 + Math.random() * 0.2);
  source.connect(amp).connect(ctx.destination);
  source.start(now + delay);
}

function playSynth(into: AudioContext, name: Sound, start: number): void {
  const voice = SYNTH[name];
  if (!voice) return;
  const { notes, type, length, volume } = voice;
  notes.forEach((freq, i) => {
    const osc = into.createOscillator();
    const amp = into.createGain();
    const at = start + i * length * 0.8;
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(volume, at);
    amp.gain.exponentialRampToValueAtTime(0.001, at + length);
    osc.connect(amp).connect(into.destination);
    osc.start(at);
    osc.stop(at + length);
  });
}

/** Browser only: wake on the first tap, sleep when the page is hidden. */
export function installAudio(): void {
  window.addEventListener('pointerdown', unlockAudio, { capture: true });
  window.addEventListener('touchend', unlockAudio, { capture: true });
  window.addEventListener('keydown', unlockAudio);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void ctx?.suspend();
    else void ctx?.resume();
  });
  jukebox.listen();
}
