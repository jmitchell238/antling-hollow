/** The debug menu's screen. Plain words, since it is for a grown-up. */
import { ACTIONS, SWITCHES, switches, type Switch } from '../debug/debug';
import { SLOTS, loadGame, saveGame, type Slot } from '../platform/store';
import { landOf } from '../sim/rules';
import { newGame, type GameState } from '../sim/state';
import { el } from './dom';

declare const __APP_VERSION__: string;
const RESET_HOLD_MS = 1500;

export async function debugScreen(root: HTMLElement, done: () => void, slot: Slot = 1, note = ''): Promise<void> {
  const s: GameState = (await loadGame(slot)) ?? newGame();
  const again = (which: Slot, say = ''): void => void debugScreen(root, done, which, say);
  const button = (text: string, className: string, action: () => void): HTMLButtonElement => {
    const b = el('button', { className: `plain ${className}` }, text);
    b.addEventListener('click', action);
    return b;
  };
  const change = async (name: string, run: (s: GameState) => void): Promise<void> => {
    run(s);
    await saveGame(s, slot);
    again(slot, `${name}: done`);
  };

  const tabs = SLOTS.map((n) => button(`Game ${n}`, n === slot ? 'on' : '', () => again(n)));
  const about = `Land ${s.land + 1} (${landOf(s).name}) · food ${Math.floor(s.food)} · stones ${s.pebbles} · helpers ${s.helpers.length} · dug ${Object.values(s.gates).filter((g) => g.dug).length}/${Object.keys(s.gates).length}`;

  const toggles = (Object.keys(SWITCHES) as Switch[]).map((id) => {
    const b = button(`${SWITCHES[id]}: ${switches[id] ? 'ON' : 'off'}`, switches[id] ? 'on' : '', () => {
      switches[id] = !switches[id];
      again(slot);
    });
    return b;
  });

  const groups = [...new Set(ACTIONS.map((a) => a.group))].map((group) => el('div', { className: 'debug-group' },
    el('b', {}, group),
    ...ACTIONS.filter((a) => a.group === group).map((a) => button(a.name, '', () => void change(a.name, a.run)))));

  // Held, not tapped, so it cannot happen by accident.
  const reset = el('button', { className: 'plain danger' }, `Hold to erase Game ${slot}`);
  let timer = 0;
  const cancel = (): void => {
    clearTimeout(timer);
    reset.classList.remove('holding');
  };
  reset.addEventListener('pointerdown', () => {
    reset.classList.add('holding');
    timer = window.setTimeout(() => void change('Erase', (old) => Object.assign(old, newGame())), RESET_HOLD_MS);
  });
  for (const e of ['pointerup', 'pointerleave', 'pointercancel']) reset.addEventListener(e, cancel);

  root.replaceChildren(el('div', { className: 'card debug' },
    el('h2', {}, 'Debug'),
    el('div', { className: 'row' }, ...tabs),
    el('p', { className: 'note' }, about),
    el('p', { className: 'note said' }, note),
    el('div', { className: 'debug-group' }, el('b', {}, 'Switches (until the game is closed)'), ...toggles),
    ...groups,
    el('div', { className: 'row' }, reset, button('Close', 'on', done)),
    el('p', { className: 'note' }, `Version ${__APP_VERSION__}`)));
}
