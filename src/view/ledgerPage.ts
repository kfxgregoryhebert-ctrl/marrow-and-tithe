// Penn writes it in: after a battle (and the story that follows it at the gate), the accounts open as
// a page of the Ledger. Brother Mattias Penn's quill writes the contract, how it went, the pay, the
// debt and the fallen, the same book and quill as the signing. Then: the full accounts, or back to
// the gate. A click or a key writes the rest at once.
import { sound } from '../audio';
import type { CampaignState, Report } from '../core/campaign';
import { gridUrl } from './pixelArt';
import { quillSprite, sceneLedgerOpen } from './pixelScenes';

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The lines Penn writes, each with how it's inked. */
export function pennLines(r: Report): { text: string; red?: boolean; struck?: boolean }[] {
  const out: { text: string; red?: boolean; struck?: boolean }[] = [];
  out.push({ text: r.won ? `Done, in ${r.rounds} rounds.` : r.limped ? 'Failed. Limped home.' : 'Lost.', red: !r.won });
  if (r.pay.total || r.pay.docked) out.push({ text: `Paid ${r.pay.total} Ichor${r.pay.docked ? `, ${r.pay.docked} docked` : ''}.` });
  out.push({ text: `Owed ${r.debt.after} marks${r.debt.after < r.debt.before ? `, down from ${r.debt.before}` : r.debt.after > r.debt.before ? `, up from ${r.debt.before}` : ''}.` });
  for (const f of r.fallen) out.push({ text: f.name, red: true, struck: true });
  for (const n of r.lost) out.push({ text: n.split(',')[0], struck: true });
  if (!r.fallen.length && !r.lost.length && r.won) out.push({ text: 'All returned.' });
  return out.slice(0, 7);
}

/** Resolves 'accounts' (read the full report) or 'gate' (on to the gate). */
export function playLedgerPage(c: CampaignState, r: Report): Promise<'accounts' | 'gate'> {
  const lines = pennLines(r);
  // The right page's ruled lines, top to bottom (as % from the bottom of the art).
  const rows = [70.4, 63.1, 56, 48.8, 41.7, 34.5, 27.4];
  const root = document.createElement('div');
  root.className = 'signing ledger-page';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', `The Ledger: ${r.title}. ${lines.map((l) => l.text).join(' ')}`);
  root.innerHTML = `
    <div class="sg-book">
      <img class="sg-art" src="${gridUrl('ledger-open', sceneLedgerOpen)}" alt="">
      <span class="lp-cover" aria-hidden="true"></span>
      <p class="sg-print sg-church">The Church of the Sleeper<br>Lantern Gate</p>
      <p class="sg-print lp-day">Day ${c.day}</p>
      <p class="sg-ink lp-title" data-ink>${esc(r.title)}</p>
      <p class="sg-print lp-tally">The Tally${c.founder ? `, ${esc(c.founder)}` : ''}</p>
      ${lines.map((l, i) => `<p class="sg-ink lp-line${l.red ? ' red' : ''}${l.struck ? ' struck' : ''}" data-ink style="bottom:${rows[i]}%">${esc(l.text)}</p>`).join('')}
      <img class="sg-quill" src="${gridUrl('quill', quillSprite)}" alt="">
    </div>
    <ul class="lp-read" aria-hidden="true">${lines.map((l) => `<li class="${l.red ? 'red' : ''}${l.struck ? ' struck' : ''}">${esc(l.text)}</li>`).join('')}</ul>
    <div class="lp-btns"><button class="btn big" type="button" data-lp="accounts">The full accounts</button><button class="btn primary big" type="button" data-lp="gate">On to Lantern Gate</button></div>
    <p class="sg-skip">Click or press any key</p>`;
  document.body.append(root);
  const book = root.querySelector<HTMLElement>('.sg-book')!;
  const quill = root.querySelector<HTMLElement>('.sg-quill')!;
  // Lines too long for the page are written smaller.
  for (const el of root.querySelectorAll<HTMLElement>('.lp-line, .lp-title')) {
    const room = book.clientWidth * (el.classList.contains('lp-title') ? 0.33 : 0.31);
    if (el.scrollWidth > room) el.style.fontSize = `${((parseFloat(getComputedStyle(el).fontSize) / book.clientWidth) * 100 * (room / el.scrollWidth)).toFixed(2)}cqw`;
  }

  let hurry = document.body.classList.contains('reduce-motion');
  let wake: (() => void) | null = null;
  const sleep = (ms: number) =>
    hurry ? Promise.resolve() : new Promise<void>((res) => {
      const id = setTimeout(() => ((wake = null), res()), ms);
      wake = () => (clearTimeout(id), (wake = null), res());
    });
  const write = async (el: HTMLElement, ms: number) => {
    if (hurry) return void el.style.setProperty('--shown', '100%');
    quill.classList.add('on');
    const start = performance.now();
    let last = 0;
    await new Promise<void>((res) => {
      const step = (now: number) => {
        const t = hurry ? 1 : Math.min(1, (now - start) / ms);
        el.style.setProperty('--shown', `${(t * 100).toFixed(1)}%`);
        const rr = el.getBoundingClientRect();
        const b = book.getBoundingClientRect();
        quill.style.left = `${rr.left - b.left + rr.width * t}px`;
        quill.style.top = `${rr.top - b.top + rr.height * 0.78 + Math.sin(now / 45) * 2}px`;
        if (now - last > 90 + Math.random() * 60 && t < 1) {
          sound.play('quill');
          last = now;
        }
        if (t < 1) requestAnimationFrame(step);
        else res();
      };
      requestAnimationFrame(step);
    });
  };
  // Presses before the end write the rest at once; the buttons then choose.
  const onPress = (e: Event) => {
    const t = e.target as HTMLElement;
    if (t.closest?.('[data-lp]') && root.classList.contains('done')) return;
    if (e instanceof KeyboardEvent && ['Shift', 'Control', 'Alt', 'Meta', 'Tab', 'Enter', ' '].includes(e.key) && root.classList.contains('done')) return;
    if (root.classList.contains('done')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    hurry = true;
    wake?.();
  };
  window.addEventListener('pointerdown', onPress, true);
  window.addEventListener('keydown', onPress, true);

  return (async () => {
    sound.play('page');
    requestAnimationFrame(() => root.classList.add('in'));
    await sleep(600);
    await write(root.querySelector<HTMLElement>('.lp-title')!, 800);
    for (const el of root.querySelectorAll<HTMLElement>('.lp-line')) {
      await sleep(220);
      await write(el, Math.max(350, (el.textContent?.length ?? 10) * 38));
    }
    quill.classList.remove('on');
    for (const el of root.querySelectorAll<HTMLElement>('[data-ink]')) el.style.setProperty('--shown', '100%');
    root.classList.add('done');
    root.querySelector<HTMLButtonElement>('[data-lp="gate"]')?.focus();
    const pick = await new Promise<'accounts' | 'gate'>((res) => {
      root.addEventListener('click', (e) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('[data-lp]');
        if (b) res(b.dataset.lp as 'accounts' | 'gate');
      });
    });
    window.removeEventListener('pointerdown', onPress, true);
    window.removeEventListener('keydown', onPress, true);
    root.classList.remove('in');
    root.classList.add('out');
    await new Promise((res) => setTimeout(res, 400));
    root.remove();
    return pick;
  })();
}
