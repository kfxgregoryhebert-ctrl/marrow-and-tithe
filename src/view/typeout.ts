// Story scenes are told, not dumped: a scene's words write themselves out (quickly), and its choices wait
// until they're done. A click, a tap or a key finishes the writing at once. Off with reduced motion, on
// the Fast speed, and for a page the player has already read (the same scene re-drawn).
import { loadSettings } from '../audio';

const CHARS_PER_SEC = 140;
let lastScene = '';
let finish: (() => void) | null = null;

/** Call after the gate draws a page: starts the writing if it's a new scene. */
export function typeOutScene(root: HTMLElement): void {
  // The same scene drawn again while it was still being told (a re-render) starts telling again.
  const wasTelling = !!finish;
  finish?.();
  const page = root.querySelector<HTMLElement>('.screen.scene-fit');
  const words = page?.querySelector<HTMLElement>('.event');
  // Only a story scene: words and choices, nothing to type into.
  if (!page || !words || !page.querySelector('[data-choice]') || page.querySelector('input')) return;
  const key = (page.querySelector('.event h2, .event h3')?.textContent ?? '') + (words.querySelector('p')?.textContent ?? '').slice(0, 60);
  const settings = loadSettings();
  const calm = document.body.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches || settings.speed === 'fast';
  if ((key === lastScene && !wasTelling) || calm) {
    lastScene = key;
    return;
  }
  lastScene = key;

  // Every text node in the scene's paragraphs, emptied, then filled back in order.
  const nodes: { node: Text; text: string }[] = [];
  for (const p of words.querySelectorAll('p, li')) {
    const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      nodes.push({ node: n as Text, text: n.textContent ?? '' });
      (n as Text).textContent = '';
    }
  }
  const choices = page.querySelector<HTMLElement>('.choices');
  choices?.classList.add('waiting');
  page.classList.add('telling');
  let i = 0;
  let at = 0;
  let raf = 0;
  let t0 = performance.now();
  let budget = 0;
  const done = () => {
    cancelAnimationFrame(raf);
    for (let k = i; k < nodes.length; k++) nodes[k].node.textContent = nodes[k].text;
    i = nodes.length;
    choices?.classList.remove('waiting');
    page.classList.remove('telling');
    page.removeEventListener('pointerdown', skip, true);
    window.removeEventListener('keydown', skip, true);
    finish = null;
  };
  const skip = (e: Event) => {
    // The first press finishes the words; it doesn't also choose.
    if (i < nodes.length) {
      e.preventDefault();
      e.stopPropagation();
      done();
    }
  };
  finish = done;
  page.addEventListener('pointerdown', skip, true);
  window.addEventListener('keydown', skip, true);
  const step = (now: number) => {
    budget += ((now - t0) / 1000) * CHARS_PER_SEC;
    t0 = now;
    while (budget >= 1 && i < nodes.length) {
      const { node, text } = nodes[i];
      const take = Math.min(Math.floor(budget), text.length - at);
      at += take;
      budget -= take;
      node.textContent = text.slice(0, at);
      if (at >= text.length) {
        i++;
        at = 0;
        // A breath between paragraphs.
        if (i < nodes.length && node.parentElement?.closest('p, li') !== nodes[i].node.parentElement?.closest('p, li')) budget -= 14;
      }
    }
    if (i >= nodes.length) return done();
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}
