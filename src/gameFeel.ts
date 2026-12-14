// What makes the game behave like a game rather than a web page: no browser right-click menu, no text
// selection or image dragging, no page zoom or reload keys on the desktop, fullscreen on F11 or Alt+Enter,
// a soft tick as the pointer crosses a button, and each screen fading in as it opens.
import { sound } from './audio';
import { isDesktop, toggleFullscreen } from './desktop';

export function bindGameFeel(): void {
  // The browser's own right-click menu ("Back", "Reload", "Inspect"): never in the game. Text boxes keep theirs.
  document.addEventListener('contextmenu', (e) => {
    if (!(e.target as HTMLElement).closest?.('input, textarea')) e.preventDefault();
  });
  document.addEventListener('dragstart', (e) => {
    if ((e.target as HTMLElement).tagName === 'IMG') e.preventDefault();
  });

  document.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    // F11 or Alt+Enter: fill the screen, or stop.
    if (k === 'f11' || (k === 'enter' && e.altKey)) {
      e.preventDefault();
      void toggleFullscreen();
      return;
    }
    if (!isDesktop) return;
    // On the desktop the page must not zoom or reload under the player.
    const mod = e.ctrlKey || e.metaKey;
    if ((mod && ['+', '=', '-', '_', '0', 'r'].includes(k)) || k === 'f5') e.preventDefault();
  }, true);
  if (isDesktop)
    window.addEventListener('wheel', (e) => {
      if (e.ctrlKey) e.preventDefault();
    }, { passive: false });

  // A soft tick as a mouse passes over something to press.
  let last: Element | null = null;
  let lastAt = 0;
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const b = (e.target as HTMLElement).closest?.('button:not(:disabled), summary, [data-place]');
    if (!b || b === last) return;
    last = b;
    const now = performance.now();
    if (now - lastAt < 50) return;
    lastAt = now;
    sound.play('tick');
  });

  // Each screen fades in as it opens.
  let screen = document.body.dataset.screen;
  new MutationObserver(() => {
    if (document.body.dataset.screen === screen) return;
    screen = document.body.dataset.screen;
    const wrap = document.querySelector('.wrap');
    if (!wrap) return;
    wrap.classList.remove('screen-in');
    void (wrap as HTMLElement).offsetWidth;
    wrap.classList.add('screen-in');
  }).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
}

/** A moment of the title on a dark screen as the desktop game opens; a click or a key skips it. */
export function showSplash(): Promise<void> {
  return new Promise((done) => {
    const el = document.createElement('div');
    el.className = 'splash';
    el.innerHTML = '<div class="splash-name">Marrow &amp; Tithe</div><div class="splash-sub">A company of debtors. A god that will not die.</div>';
    document.body.appendChild(el);
    let gone = false;
    const end = () => {
      if (gone) return;
      gone = true;
      el.classList.add('out');
      setTimeout(() => el.remove(), 420);
      window.removeEventListener('keydown', end, true);
      done();
    };
    el.addEventListener('pointerdown', end);
    window.addEventListener('keydown', end, true);
    setTimeout(end, 1900);
  });
}
