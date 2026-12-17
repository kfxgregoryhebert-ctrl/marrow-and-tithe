// The Settings dialog: sound, battle speed and art, comfort (text size, motion, fullscreen), the company's
// save file, the tips, and the keys. main.ts opens it and acts on what is picked.
import type { Settings } from '../audio';
import { KEY_ACTIONS, keyFor, keyLabel, type KeyAction } from '../keys';

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Window sizes offered on the desktop (logical pixels); the Steam Deck's screen is the first. */
export const WINDOW_SIZES: [number, number][] = [[1280, 800], [1600, 900], [1920, 1080]];

export interface SettingsView {
  settings: Settings;
  /** The browser allows this page to go fullscreen. */
  canFullscreen: boolean;
  isFullscreen: boolean;
  /** Who the company in play is, for the save buttons; null when there is none. */
  company: string | null;
  /** A line under the save buttons: what just happened, or what went wrong. */
  note?: { text: string; bad?: boolean };
  /** A company read from a file, waiting for the player to confirm it replaces the one in play. */
  pending?: { who: string; replaces: string };
  /** On the desktop: the folder the saves are kept in. */
  savesFolder?: string;
  /** A battle key waiting for the player to press its new key. */
  listening?: KeyAction;
}

/** The battle's keys, also shown in How to play. */
export const KEY_ROWS: [string, string][] = [
  ['1 – 3, Tab', 'Pick a squad member (Shift+Tab goes back)'],
  ['A', 'Move'],
  ['S  D  F', 'The member\'s abilities, in order'],
  ['Arrow keys', 'Move the aim over the board'],
  ['Enter', 'Act on the aimed tile (a second Enter confirms on a forecast)'],
  ['Esc', 'Back out: the forecast, then the ability'],
  ['Z', 'Undo'],
  ['T', 'Show every tile an enemy can strike next round'],
  ['I', 'Everything about the aimed unit'],
  ['Space or E', 'End the turn'],
  ['Q', 'Burn Ichor into the next free ability'],
  ['?', 'This list'],
];

/** The keys that can't be changed, from KEY_ROWS. */
const FIXED_ROWS = ['1 – 3, Tab', 'Arrow keys', 'Enter', 'Esc', '?'];

/** A controller (standard layout, Xbox names), in battle; elsewhere the d-pad moves between buttons and A presses. */
export const PAD_ROWS: [string, string][] = [
  ['D-pad or stick', 'Move the aim over the board'],
  ['A', 'Act on the aimed tile (again to confirm)'],
  ['B', 'Back out'],
  ['X  /  LB', 'Next / previous squad member'],
  ['RB', 'Next action: Move, then each ability'],
  ['Y', 'Show threats'],
  ['LT', 'Burn Ichor into the next free ability'],
  ['Back', 'Undo'],
  ['Start', 'End the turn'],
  ['Right stick (press)', 'Everything about the aimed unit'],
];

function seg(key: string, value: string, options: [string, string][]): string {
  return `<div class="set-seg" role="radiogroup">${options
    .map(([v, label]) => `<button type="button" role="radio" aria-checked="${v === value}" class="${v === value ? 'on' : ''}" data-set="${key}" data-val="${v}">${esc(label)}</button>`)
    .join('')}</div>`;
}

export function settingsHtml(v: SettingsView): string {
  const s = v.settings;
  const vol = s.volume ?? 80;
  return `
    <button class="btn small help-close" type="button" data-set-close>Close</button>
    <h2>Settings</h2>
    <section>
      <h3>Sound</h3>
      <div class="set-row"><span>Sound</span>${seg('sound', s.sound ? 'on' : 'off', [['on', 'On'], ['off', 'Off']])}</div>
      <div class="set-row"><label for="set-volume">Volume</label><span class="range"><input id="set-volume" type="range" min="0" max="100" step="5" value="${vol}" data-set-volume="volume" ${s.sound ? '' : 'disabled'}><output>${vol}</output></span></div>
      <div class="set-row"><label for="set-music">Music</label><span class="range"><input id="set-music" type="range" min="0" max="100" step="5" value="${s.music ?? 100}" data-set-volume="music" ${s.sound ? '' : 'disabled'}><output>${s.music ?? 100}</output></span></div>
      <div class="set-row"><label for="set-effects">Effects</label><span class="range"><input id="set-effects" type="range" min="0" max="100" step="5" value="${s.effects ?? 100}" data-set-volume="effects" ${s.sound ? '' : 'disabled'}><output>${s.effects ?? 100}</output></span></div>
    </section>
    <section>
      <h3>Battles</h3>
      <div class="set-row"><span>Animation speed</span>${seg('speed', s.speed ?? 'normal', [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']])}</div>
      <div class="set-row"><span>Art</span>${seg('art', s.art ?? 'pixel', [['pixel', 'Pixel'], ['classic', 'The old drawn art']])}</div>
    </section>
    <section>
      <h3>Comfort</h3>
      <div class="set-row"><span>Text size</span>${seg('textSize', s.textSize ?? 'normal', [['normal', 'Normal'], ['large', 'Large'], ['larger', 'Larger']])}</div>
      <div class="set-row"><span>Company chatter</span>${seg('chatter', s.chatter ?? 'on', [['on', 'On'], ['less', 'Less'], ['off', 'Off']])}</div>
      <div class="set-row"><span>Story text</span>${seg('textSpeed', s.textSpeed ?? 'normal', [['slow', 'Slow'], ['normal', 'Normal'], ['instant', 'All at once']])}</div>
      <div class="set-row"><span>Motion</span>${seg('motion', s.motion ?? 'system', [['system', 'Follow this device'], ['reduce', 'Reduce']])}</div>
      <div class="set-row"><span>Fullscreen <kbd>F11</kbd></span>${
        v.canFullscreen
          ? `<button class="btn small" type="button" data-set-fullscreen>${v.isFullscreen ? 'Leave fullscreen' : 'Go fullscreen'}</button>`
          : '<span class="set-help">Not offered here. In a browser tab, F11 (or Ctrl+Cmd+F on a Mac) works.</span>'
      }</div>
      ${v.savesFolder ? `<div class="set-row"><span>Window size</span><div class="set-seg">${WINDOW_SIZES.map(([w, h]) => `<button type="button" data-set-window="${w}x${h}">${w}×${h}</button>`).join('')}</div></div>` : ''}
    </section>
    <section>
      <h3>Your company</h3>
      <p class="set-help">${v.savesFolder ? `The game keeps your company, settings and Hall as files in <code>${esc(v.savesFolder)}</code>. You can also save the company to a file of your own, to carry it to another computer.` : 'The game keeps your company in this browser. Save it to a file to keep it safe from a cleared browser, or to carry it to another device.'}</p>
      <div class="set-acts">
        <button class="btn small" type="button" data-set-export ${v.company ? '' : 'disabled'}>Save ${v.company ? esc(v.company) : 'the company'} to a file</button>
        <button class="btn small" type="button" data-set-import>Open a company from a file</button>
        <input type="file" accept=".json,application/json" data-set-file hidden>
        ${v.savesFolder ? '<button class="btn small" type="button" data-set-saves-folder>Open the saves folder</button>' : ''}
      </div>
      ${v.pending ? `<div class="set-confirm"><p>Open ${esc(v.pending.who)}? It replaces ${esc(v.pending.replaces)}, which is lost unless you saved it.</p><div class="set-acts"><button class="btn small danger" type="button" data-set-import-yes>Open it</button><button class="btn small" type="button" data-set-import-no>Keep playing mine</button></div></div>` : ''}
      ${v.note ? `<p class="set-note ${v.note.bad ? 'bad' : ''}" role="status">${esc(v.note.text)}</p>` : ''}
    </section>
    <section>
      <h3>Tips</h3>
      <div class="set-acts"><button class="btn small" type="button" data-set-tips>Show the tips and the first-battle guide again</button></div>
    </section>
    <section class="set-keys">
      <h3>Keys in battle</h3>
      <p class="set-help">Choose a key to change it: press Change, then the new key. A key another action has swaps with it.</p>
      <dl class="set-binds">${KEY_ACTIONS.map((a) => `<dt><kbd>${esc(keyLabel(keyFor(a.id)))}</kbd></dt><dd>${esc(a.what)} <button class="btn small" type="button" data-set-key="${a.id}">${v.listening === a.id ? 'Press a key… (Esc to keep)' : 'Change'}</button></dd>`).join('')}</dl>
      <div class="set-acts"><button class="btn small" type="button" data-set-keys-reset>Put the keys back as they were</button></div>
      <dl>${KEY_ROWS.filter(([k]) => FIXED_ROWS.includes(k)).map(([k, what]) => `<dt>${esc(k)}</dt><dd>${esc(what)}</dd>`).join('')}</dl>
      <h3>With a controller</h3>
      <dl>${PAD_ROWS.map(([k, what]) => `<dt>${esc(k)}</dt><dd>${esc(what)}</dd>`).join('')}</dl>
    </section>`;
}
