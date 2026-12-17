// Signing the Ledger: the moment the Tally is founded, played over the whole window before the first
// contract. Brother Mattias Penn's quill writes the founder's name, writes a figure, scrapes it out and
// writes the debt over it (as the scene before says he does), writes Ness in as surety; the founder's
// thumb goes into red wax; then he heads the page "The Tally". A click or a key shows it all at once,
// and a second one goes on. With Reduce motion it is shown already written.
import { sound } from '../audio';
import { gridUrl } from './pixelArt';
import { quillSprite, sceneLedgerOpen, thumbSprite } from './pixelScenes';

export interface SigningWords {
  founder: string;
  /** What Penn writes first and scrapes out. */
  first: number;
  /** What he writes over it. */
  debt: number;
}

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The open Ledger is laid out at one size, SHEET_W pixels wide, and the whole picture is scaled to the
 * window. Its writing then shrinks with the book, and a phone that keeps text above a smallest size
 * can't push the words off the page.
 */
export const SHEET_W = 1000;

/** Keeps the book's sheet scaled to the book's width; returns a function that stops. */
export function scaleBook(book: HTMLElement): () => void {
  const sheet = book.querySelector<HTMLElement>('.sg-sheet')!;
  const fit = () => sheet.style.setProperty('--k', String(book.clientWidth / SHEET_W || 1));
  fit();
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
  ro?.observe(book);
  return () => ro?.disconnect();
}

/** Writes each line smaller where it is wider than its room on the sheet, now and once the fonts are in. */
export function fitInk(els: HTMLElement[], room: (el: HTMLElement) => number): void {
  const fit = () => {
    for (const el of els) {
      el.style.fontSize = '';
      const r = room(el);
      if (el.scrollWidth > r) el.style.fontSize = `${((parseFloat(getComputedStyle(el).fontSize) / SHEET_W) * 100 * (r / el.scrollWidth)).toFixed(2)}cqw`;
    }
  };
  fit();
  document.fonts?.ready.then(fit).catch(() => {});
}

/** The quill at the end of what has been written of `el` so far (`t` of it), on the sheet. */
export function quillAt(quill: HTMLElement, el: HTMLElement, t: number, now: number): void {
  quill.style.left = `${el.offsetLeft + el.offsetWidth * t}px`;
  quill.style.top = `${el.offsetTop + el.offsetHeight * 0.78 + Math.sin(now / 45) * 2}px`;
}

export function playSigning(w: SigningWords): Promise<void> {
  const root = document.createElement('div');
  root.className = 'signing';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', `The Ledger is signed: ${w.founder}, owing ${w.debt} marks. The Tally is founded.`);
  root.innerHTML = `
    <div class="sg-book"><div class="sg-sheet">
      <img class="sg-art" src="${gridUrl('ledger-open', sceneLedgerOpen)}" alt="">
      <p class="sg-print sg-church">The Church of the Sleeper<br>Lantern Gate</p>
      <p class="sg-ink sg-company" data-ink>The Tally</p>
      <p class="sg-print sg-l-debtor">Debtor</p>
      <p class="sg-ink sg-name" data-ink>${esc(w.founder)}</p>
      <img class="sg-thumb" src="${gridUrl('thumb', thumbSprite)}" alt="">
      <p class="sg-print sg-l-owing">Owing, in marks</p>
      <p class="sg-ink sg-first" data-ink>${w.first}</p>
      <span class="sg-scrape"></span>
      <p class="sg-ink sg-debt" data-ink>${w.debt}</p>
      <p class="sg-print sg-l-surety">Held as surety</p>
      <p class="sg-ink sg-surety" data-ink>Ness, aged nine</p>
      <img class="sg-quill" src="${gridUrl('quill', quillSprite)}" alt="">
    </div></div>
    <p class="sg-caption">The Tally is founded.</p>
    <p class="sg-skip">Click or press any key</p>`;
  document.body.append(root);
  const book = root.querySelector<HTMLElement>('.sg-book')!;
  const quill = root.querySelector<HTMLElement>('.sg-quill')!;
  const q = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;

  const unscale = scaleBook(book);
  // A long name is written smaller, to leave room for the thumb.
  const name = q('.sg-name');
  fitInk([name], () => SHEET_W * 0.205);

  let hurry = document.body.classList.contains('reduce-motion');
  let wake: (() => void) | null = null;
  let leave: (() => void) | null = null;
  const sleep = (ms: number) =>
    hurry ? Promise.resolve() : new Promise<void>((res) => {
      const id = setTimeout(() => ((wake = null), res()), ms);
      wake = () => (clearTimeout(id), (wake = null), res());
    });

  /** The quill writes one line of ink, left to right, over `ms`. */
  const write = async (el: HTMLElement, ms: number, scratch = true) => {
    el.classList.add('on');
    if (hurry) return void el.style.setProperty('--shown', '100%');
    quill.classList.add('on');
    const start = performance.now();
    let lastScratch = 0;
    await new Promise<void>((res) => {
      const step = (now: number) => {
        const t = hurry ? 1 : Math.min(1, (now - start) / ms);
        el.style.setProperty('--shown', `${(t * 100).toFixed(1)}%`);
        quillAt(quill, el, t, now);
        if (scratch && now - lastScratch > 70 + Math.random() * 60 && t < 1) {
          sound.play('quill');
          lastScratch = now;
        }
        if (t < 1) requestAnimationFrame(step);
        else res();
      };
      requestAnimationFrame(step);
    });
  };

  const onPress = (e: Event) => {
    if (e instanceof KeyboardEvent && ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (leave) return leave();
    hurry = true;
    wake?.();
  };
  window.addEventListener('pointerdown', onPress, true);
  window.addEventListener('keydown', onPress, true);
  // The click after the pointerdown is the overlay's, not the page's underneath.
  const eat = (e: Event) => (e.preventDefault(), e.stopImmediatePropagation());
  window.addEventListener('click', eat, true);

  return (async () => {
    sound.play('page');
    requestAnimationFrame(() => root.classList.add('in'));
    await sleep(700);
    await write(q('.sg-name'), Math.max(900, w.founder.length * 85));
    await sleep(350);
    await write(q('.sg-first'), 450);
    await sleep(450);
    if (!hurry) sound.play('scrape');
    q('.sg-scrape').classList.add('on');
    await sleep(500);
    await write(q('.sg-debt'), 500);
    await sleep(400);
    await write(q('.sg-surety'), 900);
    quill.classList.remove('on');
    await sleep(500);
    if (!hurry) sound.play('seal');
    q('.sg-thumb').classList.add('on');
    root.classList.add('pressed');
    await sleep(900);
    quill.classList.add('on');
    await write(q('.sg-company'), 900);
    quill.classList.remove('on');
    // Everything written, however it got there.
    for (const el of root.querySelectorAll<HTMLElement>('[data-ink]')) el.classList.add('on'), el.style.setProperty('--shown', '100%');
    q('.sg-scrape').classList.add('on');
    q('.sg-thumb').classList.add('on');
    quill.classList.remove('on');
    root.classList.add('done');
    // The Tally's song, whole, the first time it is heard in the game.
    sound.theme('whole', 0.3);
    // Held a moment, or until the next press.
    hurry = false;
    await new Promise<void>((res) => {
      leave = res;
      setTimeout(res, document.body.classList.contains('reduce-motion') ? 1600 : 3200);
    });
    window.removeEventListener('pointerdown', onPress, true);
    window.removeEventListener('keydown', onPress, true);
    root.classList.remove('in');
    root.classList.add('out');
    await new Promise((res) => setTimeout(res, 450));
    window.removeEventListener('click', eat, true);
    unscale();
    root.remove();
  })();
}
