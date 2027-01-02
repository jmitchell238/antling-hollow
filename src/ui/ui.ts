/** The buttons and panels around the play field: pictures first, big targets. */
import { anyDebug, nextTap, TAPS_NEEDED, type TapRun } from '../debug/debug';
import { SONGS } from '../audio/songs';
import { isOn, play, setOn, type Switch } from '../platform/audio';
import { HUB_URL, detectHub } from '../platform/hub';
import { canTravel, colonyAt, newestLand, unlockProgress } from '../sim/colonies';
import { FEATURES, landFor } from '../sim/lands';
import { artUrl } from '../render/paint';
import { antSprite, bugSprite, featureSprite, foodSprite, icon, type IconName } from '../render/sprites';
import type { Report } from '../sim/offline';
import { allDone, canBuy, landOf, unlocked } from '../sim/rules';
import { parseSave, serialize } from '../sim/save';
import { buy, reassign } from '../sim/sim';
import { ROLES, newGame, type GameState, type Role } from '../sim/state';
import { UPGRADES, UPGRADE_IDS, nextCost, stats, type UpgradeId } from '../sim/upgrades';

import { debugScreen } from './debugScreen';
import { el, type Child } from './dom';

declare const __APP_VERSION__: string;

export interface Host {
  state(): GameState;
  /** Swap in another game (import or start over) and save it. */
  replace(s: GameState): void;
  save(): void;
  /** March to the next land. */
  travel(): void;
  /** Save and go back to the start screen. */
  menu(): void;
  /** Go back to a colony in a land already reached. */
  visit(land: number): void;
}

/** A row of painted stars, or one star and the level once there are more levels than fit. */
function starRow(level: number, first: number): HTMLElement {
  const row = el('div', { className: 'stars' });
  if (level < first && first > 1) {
    for (let i = 0; i < first; i++) row.append(pic(icon('star'), i < level ? 'star' : 'star off'));
  } else row.append(pic(icon('star'), 'star'), `${level}`);
  return row;
}

function pic(source: HTMLCanvasElement, className = 'pic'): HTMLImageElement {
  return el('img', { src: source.toDataURL(), className, alt: '', draggable: false });
}

const UPGRADE_ICON: Record<UpgradeId, () => HTMLCanvasElement> = {
  carry: () => foodSprite('berry'),
  speed: () => antSprite('scout', 'walk', 1),
  dig: () => icon('dig'),
  hatch: () => antSprite('nurse'),
  nest: () => icon('helpers'),
  guard: () => icon('heart'),
  pantry: () => foodSprite('seed'),
  juicy: () => foodSprite('mushroom'),
  grab: () => antSprite('scout', 'give', 1),
  treasure: () => foodSprite('icegem'),
  growth: () => foodSprite('frostberry'),
  shiny: () => foodSprite('crystal'),
};
const ROLE_LABEL: Record<Role, string> = { forager: 'Gather', nurse: 'Eggs', digger: 'Dig', guard: 'Guard' };

export class Ui {
  private hud: Record<'food' | 'pebbles' | 'helpers' | 'land', HTMLSpanElement>;
  private travelButton: HTMLButtonElement;
  private upButton: HTMLButtonElement;
  private sheet = el('div', { className: 'sheet', hidden: true });
  private banner = el('div', { className: 'banner', hidden: true });
  private bannerTimer = 0;
  private start = el('div', { className: 'start', hidden: true });
  private top: HTMLElement;
  private bottom: HTMLElement;
  private lastFood: number | null = null;
  private taps: TapRun = { count: 0, at: 0 };
  private debugBadge = el('div', { className: 'badge', hidden: true }, 'DEBUG');

  constructor(private root: HTMLElement, private host: Host) {
    const chip = (name: IconName): [HTMLElement, HTMLSpanElement] => {
      const text = el('span');
      return [el('div', { className: 'chip' }, pic(icon(name)), text), text];
    };
    const [foodChip, food] = chip('food');
    const [pebbleChip, pebbles] = chip('pebble');
    const [antChip, helpers] = chip('ant');
    const [landChip, land] = chip('land');
    this.hud = { food, pebbles, helpers, land };

    const top = el('div', { className: 'top' }, foodChip, pebbleChip, antChip, landChip, el('div', { className: 'gap' }));
    top.append(this.button('menu', 'Main menu', () => this.host.menu()));
    if (detectHub()) top.append(this.button('home', 'Back to Arcade Hub', () => {
      this.host.save();
      location.href = HUB_URL;
    }));
    const sound = this.soundButton();
    top.append(sound, this.holdButton('gear', 'Grown-ups: press and hold', () => this.grownUps()));

    this.upButton = this.button('up', 'Upgrades', () => this.upgrades());
    this.travelButton = this.button('map', 'Your colonies and the next land', () => this.colonies());
    this.travelButton.classList.add('travel');
    const bottom = el('div', { className: 'bottom' }, this.button('helpers', 'Helpers', () => this.helpers()), this.travelButton, this.upButton);
    this.top = top;
    this.bottom = bottom;
    root.append(top, bottom, this.debugBadge, this.banner, this.sheet, this.start);
    // Every button ticks, except those that make a sound of their own (data-quiet).
    root.addEventListener('click', (e) => {
      const b = (e.target as Element).closest('button');
      if (b && !b.dataset.quiet) play('tap');
    });
  }

  /** Calls back with where the top buttons end and the bottom ones start, whenever they change size. */
  watchBars(changed: (top: number, bottom: number) => void): void {
    const measure = (): void => changed(this.top.offsetTop + this.top.offsetHeight, this.bottom.offsetTop);
    const watcher = new ResizeObserver(measure);
    watcher.observe(this.top);
    watcher.observe(this.bottom);
    window.addEventListener('resize', measure);
  }

  /** Opens the sound panel; shows the crossed-out speaker when both switches are off. */
  private soundButton(): HTMLButtonElement {
    const b = this.button('sound', 'Music, sounds and credits', () => this.soundPanel());
    b.classList.add('speaker');
    this.showSpeaker(b);
    return b;
  }

  private showSpeaker(b: Element): void {
    b.replaceChildren(pic(icon(isOn('music') || isOn('sounds') ? 'sound' : 'mute')));
  }

  private soundPanel(): void {
    const toggle = (which: Switch, name: string): HTMLButtonElement => {
      const on = isOn(which);
      const b = el('button', { className: `plain switch${on ? ' on' : ''}`, ariaPressed: String(on) }, `${name}: ${on ? 'On' : 'Off'}`);
      b.addEventListener('click', () => {
        setOn(which, !on);
        for (const speaker of this.root.querySelectorAll('.speaker')) this.showSpeaker(speaker);
        this.soundPanel();
      });
      return b;
    };
    const credits = el('button', { className: 'plain switch' }, 'Credits');
    credits.addEventListener('click', () => this.credits());
    this.open('Music and sounds', el('div', { className: 'row' }, toggle('music', 'Music'), toggle('sounds', 'Sounds')), el('div', { className: 'row' }, credits));
  }

  /** Who made what. The words are part of the game, so this works offline; the links need a connection. */
  private credits(): void {
    const link = (text: string, href: string): HTMLAnchorElement => el('a', { href, target: '_blank', rel: 'noopener' }, text);
    this.open('Credits',
      el('p', { className: 'note' }, 'Music'),
      ...SONGS.map((s) => el('p', { className: 'credit' }, `"${s.title}" by ${s.author} (incompetech.com). `,
        link('Source', s.source), ' · ', link(s.license, s.licenseUrl), ` · Changes: ${s.changes}.`)),
      el('p', { className: 'note' }, 'Sound effects were made for this game with ElevenLabs, then trimmed and volume adjusted.'),
      el('p', { className: 'note' }, 'Art is original to this game; the start screen and backdrops were generated with an AI image model.'));
  }

  /** True while a panel is up: the colony waits. */
  get paused(): boolean {
    return !this.sheet.hidden || !this.start.hidden;
  }

  /** The start screen: three saved games, each with its own ant so they can be told apart without reading. */
  mainMenu(slots: (GameState | null)[], pick: (index: number) => void): void {
    const ants = ['scout', 'forager', 'guard'] as const;
    const cards = slots.map((s, i) => {
      const about = s ? `Land ${s.land + 1} · ${s.helpers.length} ants` : 'New game';
      const card = el('button', { className: `slot${s ? '' : ' empty'}`, ariaLabel: `Game ${i + 1}: ${about}` },
        pic(antSprite(ants[i]!), 'big'), el('b', {}, `Game ${i + 1}`), el('span', {}, about), el('span', { className: `play${s ? '' : ' new'}` }, s ? pic(icon('play')) : '+'));
      card.addEventListener('click', () => {
        this.start.hidden = true;
        pick(i);
      });
      return card;
    });
    this.close();
    this.banner.hidden = true;
    const title = el('img', { className: 'logo', src: artUrl('logo'), alt: 'Antling Hollow', draggable: false });
    this.start.style.backgroundImage = `url(${artUrl('title')})`;
    this.start.classList.remove('debugging');
    this.start.replaceChildren(title, el('div', { className: 'slots' }, ...cards));
    if (detectHub()) {
      const home = this.button('home', 'Back to Arcade Hub', () => (location.href = HUB_URL));
      home.classList.add('corner');
      this.start.append(home);
    }
    const sound = this.soundButton();
    sound.classList.add('corner', 'right');
    this.start.append(sound);
    // Five quick taps on the version tag open the debug menu. Nothing on screen says so.
    const tag = el('button', { className: 'version' }, `v${__APP_VERSION__}${anyDebug() ? ' · DEBUG' : ''}`);
    tag.dataset.quiet = '1';
    tag.addEventListener('click', () => {
      this.taps = nextTap(this.taps, performance.now());
      if (this.taps.count < TAPS_NEEDED) return;
      this.taps = { count: 0, at: 0 };
      this.start.classList.add('debugging');
      void debugScreen(this.start, () => void this.host.menu());
    });
    this.start.append(tag);
    this.start.hidden = false;
  }

  refresh(): void {
    const s = this.host.state();
    const st = stats(s.upgrades);
    const set = (node: HTMLElement, text: string): void => {
      if (node.textContent !== text) node.textContent = text;
    };
    this.debugBadge.hidden = !anyDebug();
    set(this.hud.food, `${Math.floor(s.food)}/${st.pantryMax}`);
    // A little hop when food arrives, so it is clear where it went.
    const food = Math.floor(s.food);
    if (this.lastFood !== null && food > this.lastFood) {
      this.hud.food.parentElement!.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25)', background: '#ffe680' }, { transform: 'scale(1)' }], 260);
    }
    this.lastFood = food;
    set(this.hud.pebbles, `${s.pebbles}`);
    set(this.hud.helpers, `${s.helpers.length}/${st.maxHelpers}`);
    set(this.hud.land, `${s.land + 1}`);
    // The map is always there; it only jumps about when there is somewhere new to go.
    this.travelButton.classList.toggle('ready', s.land === newestLand(s) && allDone(s));
    this.upButton.classList.toggle('ready', UPGRADE_IDS.some((id) => canBuy(s, id)));
  }

  cheer(pictures: HTMLCanvasElement[], text: string): void {
    this.banner.replaceChildren(...pictures.map((p) => pic(p, 'big')), el('b', {}, text));
    this.banner.hidden = false;
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => (this.banner.hidden = true), 3000);
  }

  welcomeBack(report: Report): void {
    const row = (name: IconName, n: number): Child => el('div', { className: 'row' }, pic(icon(name), 'big'), el('b', {}, `+${n}`));
    const rows: Child[] = [];
    if (report.food) rows.push(row('food', report.food));
    if (report.pebbles) rows.push(row('pebble', report.pebbles));
    if (report.hatched) rows.push(row('ant', report.hatched));
    if (report.dug.length) rows.push(row('dig', report.dug.length));
    if (!rows.length) return;
    this.open('Your helpers kept busy!', ...rows);
    play('buy', 0.08, 0.2);
  }

  private button(name: IconName, label: string, action: () => void): HTMLButtonElement {
    const b = el('button', { className: 'round', title: label, ariaLabel: label }, pic(icon(name)));
    b.addEventListener('click', action);
    return b;
  }

  /** Needs a long press, so little fingers do not wander into the settings. */
  private holdButton(name: IconName, label: string, action: () => void): HTMLButtonElement {
    const b = el('button', { className: 'round small', title: label, ariaLabel: label }, pic(icon(name)));
    let timer = 0;
    const cancel = (): void => {
      clearTimeout(timer);
      timer = 0;
      b.classList.remove('holding');
    };
    b.addEventListener('pointerdown', () => {
      b.classList.add('holding');
      timer = window.setTimeout(() => {
        cancel();
        action();
      }, 1500);
    });
    // A quick tap says what to do instead of doing nothing.
    b.addEventListener('pointerup', () => {
      if (timer) this.cheer([icon(name)], 'Grown-ups: press and hold the gear');
      cancel();
    });
    for (const e of ['pointerleave', 'pointercancel']) b.addEventListener(e, cancel);
    return b;
  }

  private open(title: string, ...body: Child[]): void {
    const close = el('button', { className: 'go', ariaLabel: 'Keep playing' }, pic(icon('play')));
    close.addEventListener('click', () => this.close());
    this.sheet.replaceChildren(el('div', { className: 'card' }, el('h2', {}, title), ...body, close));
    this.sheet.hidden = false;
  }

  close(): void {
    this.sheet.hidden = true;
  }

  private upgrades(): void {
    const s = this.host.state();
    // Everything open now, plus the next one to look forward to.
    const next = UPGRADE_IDS.find((id) => !unlocked(s, id));
    const tiles = UPGRADE_IDS.filter((id) => unlocked(s, id)).map((id) => {
      const cost = nextCost(s.upgrades, id);
      const level = s.upgrades[id];
      const first = UPGRADES[id].costs.length;
      const stars = starRow(level, first);
      const price = el('div', { className: 'price' });
      price.append(pic(icon('food')), `${cost.food}`);
      if (cost.pebbles) price.append(pic(icon('pebble')), `${cost.pebbles}`);
      // Costs more than the pantry holds: show that a bigger one comes first.
      if (cost.food > stats(s.upgrades).pantryMax) price.append(pic(icon('lock')));
      const ok = canBuy(s, id);
      const b = el('button', { className: `tile${ok ? ' ready' : ''}`, ariaLabel: UPGRADES[id].name },
        pic(UPGRADE_ICON[id](), 'big'), el('span', {}, UPGRADES[id].name), stars, price);
      b.dataset.quiet = '1';
      b.addEventListener('click', () => {
        if (!buy(this.host.state(), id)) return play('no');
        play('buy');
        this.host.save();
        this.upgrades();
      });
      return b;
    });
    if (next) {
      tiles.push(el('button', { className: 'tile locked', disabled: true, ariaLabel: `${UPGRADES[next].name}, in land ${UPGRADES[next].unlock + 1}` },
        pic(icon('lock'), 'big'), el('span', {}, UPGRADES[next].name), el('div', { className: 'price' }, pic(icon('land')), `${UPGRADES[next].unlock + 1}`)));
    }
    const have = el('div', { className: 'row' }, pic(icon('food')), el('b', {}, `${Math.floor(s.food)}`), pic(icon('pebble')), el('b', {}, `${s.pebbles}`));
    this.open('Make the colony better', have, el('div', { className: 'grid' }, ...tiles));
  }

  private helpers(): void {
    const s = this.host.state();
    if (!s.helpers.length) return this.open('No helpers yet', el('div', { className: 'row' }, pic(foodSprite('berry'), 'big'), '➜', pic(antSprite('nurse'), 'big')));
    const rows = ROLES.map((role) => {
      const count = s.helpers.filter((h) => h.role === role).length;
      const move = (from: Role | undefined, to: Role | undefined, sign: string): HTMLButtonElement => {
        const b = el('button', { className: 'step', ariaLabel: `${sign} ${ROLE_LABEL[role]}`, disabled: !from || !to }, sign);
        b.dataset.quiet = '1';
        b.addEventListener('click', () => {
          if (from && to && reassign(this.host.state(), from, to)) {
            play('deposit');
            this.host.save();
          }
          this.helpers();
        });
        return b;
      };
      // Plus takes from the busiest other job; minus hands to gathering (or eggs).
      const busiest = ROLES.filter((r) => r !== role)
        .map((r) => [r, s.helpers.filter((h) => h.role === r).length] as const)
        .sort((a, b) => b[1] - a[1])[0]!;
      const spare: Role = role === 'forager' ? 'nurse' : 'forager';
      return el('div', { className: 'row' },
        pic(antSprite(role), 'big'), el('span', { className: 'name' }, ROLE_LABEL[role]),
        move(count ? role : undefined, spare, '−'), el('b', {}, `${count}`), move(busiest[1] ? busiest[0] : undefined, role, '+'));
    });
    this.open('Who does what?', ...rows);
  }

  private grownUps(): void {
    const s = this.host.state();
    const box = el('textarea', { rows: 4, placeholder: 'Paste a saved colony here, then press Load' });
    const note = el('p', { className: 'note' });
    const copy = el('button', { className: 'plain' }, 'Copy save');
    copy.addEventListener('click', () => {
      box.value = serialize(s);
      box.select();
      void navigator.clipboard?.writeText(box.value).then(() => (note.textContent = 'Copied.'), () => (note.textContent = 'Select the text and copy it.'));
    });
    const load = el('button', { className: 'plain' }, 'Load');
    load.addEventListener('click', () => {
      const next = parseSave(box.value.trim());
      if (!next) return void (note.textContent = 'That is not a saved colony. Nothing changed.');
      next.savedAt = Date.now();
      this.host.replace(next);
      this.close();
    });
    let armed = false;
    const reset = el('button', { className: 'plain danger' }, 'Start over');
    reset.addEventListener('click', () => {
      if (!armed) {
        armed = true;
        reset.textContent = 'Press again to erase this whole saved game';
        return;
      }
      this.host.replace(newGame());
      this.close();
    });
    this.open('For grown-ups',
      el('p', { className: 'note' }, 'Drag anywhere (or WASD / arrows) to move. Food goes to the queen for eggs, or to the pantry to spend. Eggs go to the leaf beds. The yellow arrow always shows the next thing to do.'),
      el('p', { className: 'note' }, 'No ads, purchases, accounts or tracking. The colony is saved on this device only.'),
      box, el('div', { className: 'row' }, copy, load, reset), note,
      el('p', { className: 'note' }, `Version ${__APP_VERSION__}`));
  }

  /** Every land reached so far, and the way on to a new one. */
  colonies(): void {
    const s = this.host.state();
    const tile = (label: string, picture: HTMLCanvasElement, under: string, className: string, action: () => void): HTMLButtonElement => {
      const b = el('button', { className: `tile ${className}`, ariaLabel: `${label}, ${under}` }, pic(picture, 'big'), el('span', {}, label), el('div', { className: 'price' }, under));
      b.addEventListener('click', action);
      return b;
    };
    const tiles: HTMLButtonElement[] = [];
    for (let n = 0; n <= newestLand(s); n++) {
      const colony = colonyAt(s, n);
      const here = n === s.land;
      const done = allDone({ ...colony, others: {} });
      tiles.push(tile(landFor(n).name, antSprite(here ? 'scout' : 'forager'), `${done ? '✔ ' : ''}${here ? 'You are here' : `Land ${n + 1}`}`, here ? 'here' : '', () => {
        this.close();
        if (!here) this.host.visit(n);
      }));
    }
    if (canTravel(s)) {
      const fresh = FEATURES[newestLand(s)];
      tiles.push(tile('New land', fresh ? featureSprite(fresh.id) : icon('land'), fresh ? `NEW: ${fresh.name}` : 'A new map', 'ready', () => {
        this.close();
        this.host.travel();
      }));
    }
    // The lands still ahead, padlocked: at least the next one, and as far as there are new things to look forward to.
    const first = newestLand(s) + (canTravel(s) ? 2 : 1);
    for (let n = first; n <= Math.max(first, FEATURES.length); n++) {
      const after = `Finish Land ${n}`;
      const b = el('button', { className: 'tile locked', disabled: true, ariaLabel: `${landFor(n).name}, locked. ${after}` },
        pic(icon('lock'), 'big'), el('span', {}, landFor(n).name), el('div', { className: 'price' }, after));
      if (n === newestLand(s) + 1) {
        // The very next one says how close it is.
        const p = unlockProgress(s);
        b.classList.add('next-up');
        b.append(el('div', { className: 'price' }, pic(icon('dig')), `${p.dug}/${p.digs}`, ...(p.bugs ? [pic(bugSprite('beetle')), `${p.chased}/${p.bugs}`] : [])));
      }
      tiles.push(b);
    }
    this.open('Your colonies', el('div', { className: 'grid' }, ...tiles));
  }

  /** A land is all explored: a path to the next one. */
  party(): void {
    const s = this.host.state();
    // The land after this one brings FEATURES[s.land], while there are new ones left.
    const fresh = FEATURES[s.land];
    const go = el('button', { className: 'tile ready next', ariaLabel: 'Go to the next land' }, pic(icon('land'), 'big'), el('span', {}, 'Go to the next land'));
    go.dataset.quiet = '1';
    // After the sound of the last dig or bug.
    play('party', 1, 1.2);
    go.addEventListener('click', () => {
      this.close();
      this.host.travel();
    });
    this.open(`${landOf(s).name} is all explored!`,
      el('p', { className: 'note' }, 'A path to a new land! You start a brand new colony there.'),
      fresh ? el('div', { className: 'row' }, el('b', {}, 'NEW'), pic(featureSprite(fresh.id), 'big'), el('b', {}, fresh.name))
        : el('div', { className: 'row' }, pic(antSprite('scout'), 'big'), el('b', {}, 'A new map to explore')),
      go);
  }

  /** Just got to a new land: what is new here. */
  arrive(): void {
    const s = this.host.state();
    const fresh = FEATURES[s.land - 1];
    const title = `Land ${s.land + 1}: ${landOf(s).name}`;
    if (!fresh) return this.open(title, el('div', { className: 'row' }, pic(antSprite('scout'), 'big'), pic(foodSprite('berry'), 'big')));
    this.open(title, el('div', { className: 'row' }, pic(featureSprite(fresh.id), 'big'), el('b', {}, fresh.name)),
      el('p', { className: 'note' }, fresh.what));
  }
}
