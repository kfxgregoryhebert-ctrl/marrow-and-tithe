// Story pages are told, not dumped: a page's words write themselves out, and its choices and controls
// wait until they're done. A click anywhere, a tap or a key finishes the writing at once (and that press
// does nothing else, so it can't pick a choice by accident). How fast is the player's own setting, Text
// speed (Settings, Comfort); 'instant' or the game's Reduce motion shows the words at once.
import { loadSettings } from '../audio';

const SPEEDS = { slow: 32, normal: 55 } as const;
let lastScene = '';
let finish: (() => void) | null = null;

/** A new company starts with every page unread. */
export function forgetTold(): void {
  finish?.();
  lastScene = '';
}

/** True while a page is still being written out. */
export const telling = (): boolean => !!finish;

/** Call after the gate draws a page: starts the writing if it's a page not told yet. */
export function typeOutScene(root: HTMLElement): void {
  // The same page drawn again while it was still being told (a re-render) starts telling again.
  const wasTelling = !!finish;
  finish?.();
  const page = root.querySelector<HTMLElement>('.screen.scene-fit');
  const words = page?.querySelector<HTMLElement>('.event');
  if (!page || !words) {
    lastScene = '';
    return;
  }
  const key = (page.querySelector('.screen-head')?.textContent ?? '') + (words.querySelector('p')?.textContent ?? '').slice(0, 80);
  const speed = loadSettings().textSpeed ?? 'normal';
  const calm = document.body.classList.contains('reduce-motion') || speed === 'instant';
  if ((key === lastScene && !wasTelling) || calm) {
    lastScene = key;
    return;
  }
  lastScene = key;
  const perSec = SPEEDS[speed];

  // Every text node in the page's paragraphs (not inside its buttons), emptied, then filled back in order.
  const nodes: { node: Text; text: string }[] = [];
  for (const p of words.querySelectorAll('p, li')) {
    if (p.closest('button, label, .choices, .diffs, fieldset, .who-row')) continue;
    const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.textContent) continue;
      nodes.push({ node: n as Text, text: n.textContent });
      (n as Text).textContent = '';
    }
  }
  if (!nodes.length) return;
  page.classList.add('telling');
  let i = 0;
  let at = 0;
  let raf = 0;
  let t0 = performance.now();
  // A short breath before the first word.
  let budget = -perSec * 0.25;
  const done = () => {
    cancelAnimationFrame(raf);
    for (let k = i; k < nodes.length; k++) nodes[k].node.textContent = nodes[k].text;
    i = nodes.length;
    page.classList.remove('telling');
    window.removeEventListener('pointerdown', skip, true);
    window.removeEventListener('keydown', skip, true);
    finish = null;
  };
  // The click that follows a finishing press is swallowed, so the button now under the pointer isn't pressed.
  const eatClick = (e: Event) => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const skip = (e: Event) => {
    if (i >= nodes.length) return;
    if (e instanceof KeyboardEvent) {
      // Typing into a field, a modifier on its own, or Esc (the menu) doesn't count as "go on".
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea') || ['Shift', 'Control', 'Alt', 'Meta', 'Escape', 'Tab'].includes(e.key)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    } else if ((e.target as HTMLElement | null)?.closest('input, textarea')) {
      done();
      return;
    } else {
      window.addEventListener('click', eatClick, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', eatClick, true), 600);
    }
    done();
  };
  finish = done;
  window.addEventListener('pointerdown', skip, true);
  window.addEventListener('keydown', skip, true);
  const step = (now: number) => {
    budget += ((now - t0) / 1000) * perSec;
    t0 = now;
    while (budget >= 1 && i < nodes.length) {
      const { node, text } = nodes[i];
      const take = Math.min(Math.floor(budget), text.length - at);
      at += take;
      budget -= take;
      node.textContent = text.slice(0, at);
      // A beat after the end of a sentence.
      if (take && /[.!?]["”’]?$/.test(text.slice(0, at)) && at < text.length) budget -= perSec * 0.12;
      if (at >= text.length) {
        i++;
        at = 0;
        // A breath between paragraphs.
        if (i < nodes.length && node.parentElement?.closest('p, li') !== nodes[i].node.parentElement?.closest('p, li')) budget -= perSec * 0.35;
      }
    }
    if (i >= nodes.length) return done();
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}
