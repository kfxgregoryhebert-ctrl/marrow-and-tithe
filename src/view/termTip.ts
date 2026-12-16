// A defined word in the story (gold, dotted underline) opens a small note beside itself when clicked,
// tapped, or pressed with Enter or Space. Only on a click, never on hover. A click anywhere else, Esc,
// scrolling or a new page closes it.
let tip: HTMLElement | null = null;
let openOn: HTMLElement | null = null;

function close(): void {
  if (!tip || !openOn) return;
  tip.hidden = true;
  openOn.classList.remove('open');
  openOn.setAttribute('aria-expanded', 'false');
  openOn = null;
}

function open(term: HTMLElement): void {
  tip ??= Object.assign(document.createElement('div'), { id: 'term-tip', role: 'tooltip', hidden: true });
  if (!tip.isConnected) document.body.append(tip);
  close();
  const word = term.textContent ?? '';
  tip.innerHTML = '';
  const b = document.createElement('b');
  b.textContent = word.charAt(0).toUpperCase() + word.slice(1);
  const p = document.createElement('span');
  p.textContent = term.dataset.tip ?? '';
  tip.append(b, p);
  tip.hidden = false;
  openOn = term;
  term.classList.add('open');
  term.setAttribute('aria-expanded', 'true');
  // Beside the word: under it if there's room, else over it; kept inside the window.
  const r = term.getClientRects()[0] ?? term.getBoundingClientRect();
  const w = Math.min(380, window.innerWidth - 24);
  tip.style.width = `${w}px`;
  const h = tip.offsetHeight;
  const left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2));
  const below = r.bottom + 10 + h < window.innerHeight - 8;
  tip.style.left = `${left}px`;
  tip.style.top = `${below ? r.bottom + 10 : Math.max(8, r.top - 10 - h)}px`;
  tip.style.setProperty('--arrow', `${Math.max(14, Math.min(w - 14, r.left + r.width / 2 - left))}px`);
  tip.classList.toggle('above', !below);
}

export function initTermTips(): void {
  document.addEventListener('click', (e) => {
    const term = (e.target as HTMLElement).closest<HTMLElement>('.term');
    if (term) {
      e.preventDefault();
      if (term === openOn) close();
      else open(term);
      return;
    }
    if (!(e.target as HTMLElement).closest('#term-tip')) close();
  });
  document.addEventListener('keydown', (e) => {
    const term = (e.target as HTMLElement).closest?.<HTMLElement>('.term');
    if (term && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      if (term === openOn) close();
      else open(term);
    } else if (e.key === 'Escape' && openOn) {
      e.stopImmediatePropagation();
      close();
    }
  }, true);
  window.addEventListener('scroll', close, true);
  window.addEventListener('resize', close);
  // The page under it was redrawn: the word it belonged to is gone.
  new MutationObserver(() => {
    if (openOn && !openOn.isConnected) close();
  }).observe(document.body, { childList: true, subtree: true });
}
