// A game controller, through the browser's Gamepad API (and so through the desktop build's webview).
// In battle the pad speaks the keyboard's keys, which the panel already understands; elsewhere the
// d-pad moves focus between buttons and A presses the one in focus. Standard mapping (Xbox names):
//   d-pad or left stick  aim over the board / move between buttons
//   A  act on the aimed tile, press a button      B  back out (Esc)
//   X  next squad member      LB  previous member  RB  next action (Move, then each ability)
//   Y  show threats   LT  burn Ichor   Back  undo           Start  end the turn          Right stick click: details

import { keyFor } from './keys';

const BTN = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, back: 8, start: 9, rs: 11, up: 12, down: 13, left: 14, right: 15 } as const;
type Dir = 'up' | 'down' | 'left' | 'right';
const ARROW: Record<Dir, string> = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
const FIRST_REPEAT = 320;
const REPEAT = 130;
const DEAD = 0.5;

/** Buttons held last frame, and when each held direction next repeats. */
let held = new Set<number>();
const nextRepeat: Partial<Record<Dir, number>> = {};
let running = false;
/** Which of the selected member's actions RB last chose (Move is 0). */
let actionIndex = 0;

const inBattle = () => document.body.dataset.screen === 'battle' && !document.querySelector('.settings:not([hidden])') && !document.body.classList.contains('help-open');

function key(k: string, shift = false): void {
  const target = document.activeElement instanceof HTMLElement ? document.activeElement : document.body;
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, shiftKey: shift, bubbles: true, cancelable: true }));
}

/** Everything a pad can move focus to on the page as it stands. */
function focusables(): HTMLElement[] {
  const scope = document.querySelector<HTMLElement>('.settings:not([hidden])') ?? (document.body.classList.contains('help-open') ? document.getElementById('help') : null) ?? document.body;
  return [...scope.querySelectorAll<HTMLElement>('button:not([disabled]), summary, a[href], input, select, [tabindex="0"]')].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  });
}

/** Move focus to the nearest control in a direction, as a person would expect from the layout. */
export function moveFocus(dir: Dir): void {
  const all = focusables();
  if (!all.length) return;
  const cur = document.activeElement as HTMLElement | null;
  if (!cur || !all.includes(cur)) {
    all[0].focus();
    all[0].scrollIntoView({ block: 'nearest' });
    return;
  }
  const c = cur.getBoundingClientRect();
  const cx = c.left + c.width / 2, cy = c.top + c.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of all) {
    if (el === cur) continue;
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const along = dir === 'up' ? cy - y : dir === 'down' ? y - cy : dir === 'left' ? cx - x : x - cx;
    const across = dir === 'up' || dir === 'down' ? Math.abs(x - cx) : Math.abs(y - cy);
    if (along <= 4) continue;
    const score = along + across * 2.5;
    if (score < bestScore) (bestScore = score), (best = el);
  }
  if (best) {
    best.focus();
    best.scrollIntoView({ block: 'nearest' });
  }
}

function pressed(b: number): void {
  document.body.classList.add('pad');
  if (inBattle()) {
    if (b === BTN.x || b === BTN.lb || b === BTN.b) actionIndex = 0;
    if (b === BTN.a) key('Enter');
    else if (b === BTN.b) key('Escape');
    else if (b === BTN.x) key('Tab');
    else if (b === BTN.lb) key('Tab', true);
    else if (b === BTN.rb) {
      // Cycle Move and the member's abilities, skipping any that can't be used now.
      const acts = [...document.querySelectorAll<HTMLButtonElement>('#acts [data-mode]')];
      for (let i = 1; i <= acts.length; i++) {
        const next = acts[(actionIndex + i) % acts.length];
        if (!next.disabled) {
          actionIndex = acts.indexOf(next);
          next.click();
          break;
        }
      }
    } else if (b === BTN.y) key(keyFor('threats'));
    else if (b === BTN.lt) key(keyFor('burn'));
    else if (b === BTN.back) key(keyFor('undo'));
    else if (b === BTN.start) key(keyFor('endTurn'));
    else if (b === BTN.rs) key(keyFor('info'));
    return;
  }
  if (b === BTN.a) (document.activeElement as HTMLElement | null)?.click();
  else if (b === BTN.b) key('Escape');
  else if (b === BTN.start && document.body.dataset.screen === 'title') document.querySelector<HTMLButtonElement>('[data-continue], [data-newrun]')?.click();
}

function direction(d: Dir): void {
  document.body.classList.add('pad');
  if (inBattle()) key(ARROW[d]);
  else moveFocus(d);
}

function frame(now: number): void {
  const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p && p.connected);
  if (!pad) {
    running = false;
    return;
  }
  const down = new Set<number>();
  pad.buttons.forEach((btn, i) => btn.pressed && down.add(i));
  for (const b of down) if (!held.has(b) && b < BTN.up) pressed(b);
  const [ax = 0, ay = 0] = pad.axes;
  const dirs: Record<Dir, boolean> = {
    up: down.has(BTN.up) || ay < -DEAD,
    down: down.has(BTN.down) || ay > DEAD,
    left: down.has(BTN.left) || ax < -DEAD,
    right: down.has(BTN.right) || ax > DEAD,
  };
  for (const d of Object.keys(dirs) as Dir[]) {
    if (!dirs[d]) delete nextRepeat[d];
    else if (nextRepeat[d] === undefined) {
      direction(d);
      nextRepeat[d] = now + FIRST_REPEAT;
    } else if (now >= nextRepeat[d]!) {
      direction(d);
      nextRepeat[d] = now + REPEAT;
    }
  }
  held = down;
  requestAnimationFrame(frame);
}

function start(): void {
  if (running) return;
  running = true;
  requestAnimationFrame(frame);
}

/** Listen for a controller; the poll runs only while one is connected. */
export function bindGamepad(): void {
  window.addEventListener('gamepadconnected', start);
  // A pad already connected before the page loaded shows up once a button is pressed; check now too.
  if ([...(navigator.getGamepads?.() ?? [])].some((p) => p && p.connected)) start();
  // A new member chosen starts the action cycle at Move again.
  document.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest?.('#tabs [data-unit]')) actionIndex = 0;
  });
  // The mouse or a touch puts the pad's focus marks away.
  document.addEventListener('pointerdown', () => document.body.classList.remove('pad'));
}
