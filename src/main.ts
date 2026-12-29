import './style.css';
import { switches, withSwitches } from './debug/debug';
import { play, unlockAudio } from './platform/audio';
import { Input } from './platform/input';
import { SLOTS, loadGame, saveGame, type Slot } from './platform/store';
import { startUpdates } from './platform/update';
import { Renderer } from './render/renderer';
import { antSprite, bugSprite, featureSprite, icon, loadSheet } from './render/sprites';
import { applyOffline } from './sim/offline';
import { allDone } from './sim/rules';
import { newestLand, travel, visit } from './sim/colonies';
import { STEP, step, type GameEvent } from './sim/sim';
import { newGame, type GameState } from './sim/state';
import { Ui } from './ui/ui';

declare const __APP_VERSION__: string;

async function start(): Promise<void> {
  await loadSheet();
  const canvas = document.querySelector<HTMLCanvasElement>('#field')!;
  const renderer = new Renderer(canvas);
  const input = new Input(canvas);

  let state: GameState = (await loadGame(1)) ?? newGame();
  /** Which saved game is being played; none while the start screen is up, so nothing gets written. */
  let slot: Slot | null = null;
  const save = (): Promise<void> => (slot ? saveGame(state, slot) : Promise.resolve());
  const ui = new Ui(document.querySelector<HTMLElement>('#ui')!, {
    state: () => state,
    replace: (next) => {
      state = next;
      celebrated = allDone(state);
      void save();
    },
    save: () => void save(),
    menu: () => void mainMenu(),
    travel: () => {
      if (!travel(state, Date.now())) return;
      celebrated = false;
      void save();
      play('dug');
      ui.arrive();
    },
    visit: (land) => {
      if (!visit(state, land, Date.now())) return;
      celebrated = allDone(state);
      play('egg');
      // What the helpers there did meanwhile.
      comeBack();
    },
  });

  let celebrated = false;

  /** Pay out the time away once, then write it down straight away. */
  function comeBack(): void {
    const report = applyOffline(state, Date.now());
    if (report) ui.welcomeBack(report);
    void save();
  }
  async function mainMenu(): Promise<void> {
    await save();
    slot = null;
    input.release(true);
    const games = await Promise.all(SLOTS.map(loadGame));
    ui.mainMenu(games, (i) => {
      state = games[i] ?? newGame();
      slot = SLOTS[i]!;
      celebrated = false;
      comeBack();
      celebrated = allDone(state);
      // A finished land with nothing else to report: offer the way on at once.
      if (celebrated && !ui.paused && state.land === newestLand(state)) ui.party();
    });
  }
  await mainMenu();
  document.getElementById('loading')?.remove();

  const GATE_CHEER: Record<string, string> = {
    cellar: 'A new room!', den: 'A new room!', crystal: 'Crystal cave!', frost: 'A new world: Frost Burrow!', iceCave: 'The ice cave!',
  };

  function react(events: GameEvent[]): void {
    for (const e of events) {
      // Only the scout's own doings make noise; a busy colony would not stop chattering otherwise.
      const mine = Math.hypot(e.at.x - state.scout.x, e.at.y - state.scout.y) < 3;
      if (e.type === 'pickup' && mine) {
        play('pickup');
        renderer.handled();
      }
      else if (e.type === 'deposit') {
        if (mine) {
        play('deposit');
        renderer.handled();
      }
        renderer.burst(e.at, '#ffd23c', 4);
      } else if (e.type === 'egg') {
        play('egg');
      renderer.laid();
        renderer.burst(e.at, '#fff', 10);
      } else if (e.type === 'hatch') {
        play('hatch');
        renderer.burst(e.at, '#ffb347', 14);
        const newest = state.helpers[state.helpers.length - 1];
        if (newest) ui.cheer([antSprite(newest.role)], 'A new helper!');
      } else if (e.type === 'dug') {
        play('dug');
        renderer.burst(e.at, '#c98d52', 24);
        ui.cheer([icon('dig')], GATE_CHEER[e.gate] ?? 'A new room!');
      } else if (e.type === 'boost') {
        play('hatch');
        renderer.burst(e.at, '#ff8fc4', 18);
      } else if (e.type === 'warp') {
        play('egg');
        renderer.burst(e.at, '#b79cff', 18);
      } else if (e.type === 'firefly') {
        play('deposit');
        renderer.burst(e.at, '#eaff7a', 14);
      } else if (e.type === 'gift') renderer.burst(e.at, '#ff8fb1', 8);
      else if (e.type === 'treasure') {
        play('chased');
        renderer.burst(e.at, '#ffd23c', 24);
        ui.cheer([featureSprite('chest'), icon('food'), icon('pebble')], `Treasure! +${e.food} and +${e.pebbles}`);
      } else if (e.type === 'hit') {
        play('hit');
        renderer.burst(e.at, '#ef4d63', 6);
      } else if (e.type === 'retreat') ui.cheer([icon('heart')], 'Home for a rest!');
      else if (e.type === 'chased') {
        play('chased');
        renderer.burst(e.at, '#8fe36b', 24);
        ui.cheer([bugSprite(e.bug), icon('food')], `It ran off! +${e.food}`);
      }
      if ((e.type === 'dug' || e.type === 'chased') && finished()) ui.party();
    }
  }
  /** True once, the moment the last thing is done. */
  function finished(): boolean {
    if (celebrated || !allDone(state)) return false;
    celebrated = true;
    return true;
  }

  let last = performance.now();
  let fps = 60;
  const info = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'info', hidden: true }));
  let owed = 0;
  let digNoise = 0;
  function frame(now: number): void {
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    if (!ui.paused && !document.hidden) {
      owed += dt;
      while (owed >= STEP) {
        const dug = (): number => Object.values(state.gates).reduce((n, g) => n + g.work, 0);
        const work = dug();
        for (let i = 0; i < (switches.fast ? 3 : 1); i++) withSwitches(state, () => react(step(state, input.vector())));
        owed -= STEP;
        digNoise += dug() - work;
      }
      if (digNoise > 2) {
        digNoise = 0;
        play('dig', 0.3);
      }
    } else owed = 0;
    renderer.draw(state, ui.paused ? 1 : owed / STEP, dt, ui.paused ? null : input.stick);
    ui.refresh();
    fps += (1 / Math.max(dt, 0.001) - fps) * 0.05;
    info.hidden = !switches.info || !slot;
    if (!info.hidden) {
      info.textContent = `v${__APP_VERSION__} · ${Math.round(fps)} fps · land ${state.land + 1} · ${state.helpers.length} helpers · ${state.scout.x.toFixed(1)}, ${state.scout.y.toFixed(1)}`;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  setInterval(() => {
    if (!document.hidden) void save();
  }, 5000);
  document.addEventListener('visibilitychange', () => {
    input.release(true);
    if (document.hidden) void save();
    else {
      last = performance.now();
      if (slot) comeBack();
    }
  });
  window.addEventListener('pagehide', () => void save());
  // Rotating an iPad can report the old size first; watching the canvas itself catches the real one.
  new ResizeObserver(() => renderer.resize()).observe(canvas);
  ui.watchBars((top, bottom) => {
    renderer.barBottom = top;
    renderer.bottomBarTop = bottom;
  });
  window.addEventListener('pointerdown', unlockAudio, { capture: true });
  window.addEventListener('keydown', unlockAudio);
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  startUpdates(save);

  if (import.meta.env.DEV) Object.assign(window, { __colony: () => state });
}
start().catch((err) => {
  console.error(err);
  document.getElementById('loading')?.classList.add('stuck');
});
