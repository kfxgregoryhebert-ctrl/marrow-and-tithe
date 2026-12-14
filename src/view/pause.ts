// The game's menu, on Esc (or the Menu button, or B on a controller when there is nothing to back out of):
// Resume, Settings, How to play, back to the title, and on the desktop, quit. The game saves as it goes.
import { isDesktop, quitGame } from '../desktop';
import { sound } from '../audio';

let opener: HTMLElement | null = null;

const el = () => document.getElementById('pause')!;
export const pauseOpen = () => !el().hidden;

export function openPause(): void {
  const where = document.body.dataset.screen;
  if (where === 'title' && !isDesktop) return;
  opener = document.activeElement as HTMLElement | null;
  el().innerHTML = `
    <div class="pause-card">
      <h2>Marrow &amp; Tithe</h2>
      <p class="note">The game saves as you go.</p>
      <div class="pause-list">
        <button class="btn primary" type="button" data-pause-resume>Resume</button>
        <button class="btn" type="button" data-pause-settings>Settings</button>
        <button class="btn" type="button" data-pause-help>How to play</button>
        ${where !== 'title' ? '<button class="btn" type="button" data-pause-title>Quit to the title screen</button>' : ''}
        ${isDesktop ? '<button class="btn" type="button" data-pause-quit>Quit to the desktop</button>' : ''}
      </div>
    </div>`;
  el().hidden = false;
  document.body.classList.add('paused');
  sound.play('page');
  el().querySelector<HTMLElement>('[data-pause-resume]')?.focus();
}

export function closePause(): void {
  if (el().hidden) return;
  el().hidden = true;
  document.body.classList.remove('paused');
  opener?.focus?.();
}

/** Wire the menu: `toTitle` leaves for the title screen. */
export function bindPause(toTitle: () => void): void {
  el().addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (e.target === el()) return closePause();
    if (!t) return;
    const d = t.dataset;
    sound.play('ui');
    if (d.pauseResume !== undefined) closePause();
    else if (d.pauseSettings !== undefined) {
      closePause();
      document.getElementById('settings-btn')?.click();
    } else if (d.pauseHelp !== undefined) {
      closePause();
      document.getElementById('help-btn')?.click();
    } else if (d.pauseTitle !== undefined) {
      closePause();
      toTitle();
    } else if (d.pauseQuit !== undefined) quitGame();
  });
  document.getElementById('pause-btn')?.addEventListener('click', () => openPause());
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (pauseOpen()) {
      e.stopImmediatePropagation();
      closePause();
      return;
    }
    // On the Hall or the slots page, Esc goes back to the title.
    if (document.body.classList.contains('hall-open') && document.getElementById('settings')!.hidden) {
      e.stopImmediatePropagation();
      document.querySelector<HTMLButtonElement>('[data-hall-back]')?.click();
      return;
    }
    // Away from battle (where Esc first backs out of an aim), Esc opens the menu when nothing else is open.
    const busy = !document.getElementById('settings')!.hidden || document.body.classList.contains('help-open') || document.body.classList.contains('hall-open') || !!document.querySelector('.pop:not([hidden])');
    const typing = (e.target as HTMLElement).closest?.('input, textarea');
    if (document.body.dataset.screen !== 'battle' && !busy && !typing) {
      e.stopImmediatePropagation();
      openPause();
    }
  }, true);
}
