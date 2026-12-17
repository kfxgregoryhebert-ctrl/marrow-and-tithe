// A chapter's card: when the Tally reaches a new chapter of the act, its drawn scene fills the window,
// dimmed, with the chapter's number and name and one line on where the company stands; the
// Tithe-house bell rings. A click or a key goes on; it goes on by itself after a few seconds.
import { sound } from '../audio';
import { gridUrl } from './pixelArt';
import { SCENES } from './pixelScenes';

export interface Chapter {
  act: string;
  index: number;
  total: number;
  title: string;
  line: string;
  scene: string;
}

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function playChapterCard(ch: Chapter): Promise<void> {
  const root = document.createElement('div');
  root.className = 'chapter-card';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', `Chapter ${ch.index} of ${ch.total}: ${ch.title}. ${ch.line}`);
  const art = SCENES[ch.scene];
  root.innerHTML = `${art ? `<img class="cc-art" src="${gridUrl(`scene-${ch.scene}`, art)}" alt="">` : ''}
    <div class="cc-words">
      <p class="cc-kicker">${esc(ch.act)} · Chapter ${ch.index} of ${ch.total}</p>
      <h2 class="cc-title">${esc(ch.title)}</h2>
      <p class="cc-line">${esc(ch.line)}</p>
    </div>
    <p class="sg-skip">Click or press any key</p>`;
  document.body.append(root);
  sound.play('chapter');
  // The Tally's song, its first phrase, after the bell.
  sound.theme('opening', 1.6);
  let leave: (() => void) | null = null;
  const onPress = (e: Event) => {
    if (e instanceof KeyboardEvent && ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    leave?.();
  };
  const eat = (e: Event) => (e.preventDefault(), e.stopImmediatePropagation());
  return (async () => {
    requestAnimationFrame(() => root.classList.add('in'));
    // A moment before a press counts, so a click that led here doesn't skip it unseen.
    await new Promise((r) => setTimeout(r, 350));
    window.addEventListener('pointerdown', onPress, true);
    window.addEventListener('keydown', onPress, true);
    window.addEventListener('click', eat, true);
    await new Promise<void>((res) => {
      leave = res;
      setTimeout(res, 6000);
    });
    window.removeEventListener('pointerdown', onPress, true);
    window.removeEventListener('keydown', onPress, true);
    root.classList.remove('in');
    root.classList.add('out');
    await new Promise((r) => setTimeout(r, 500));
    window.removeEventListener('click', eat, true);
    root.remove();
  })();
}
