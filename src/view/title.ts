// The title screen: a drawn scene of Lantern Gate under the Sleeper's ribs, and the way in.
import type { CampaignState } from '../core/campaign';
import { ACT_1 } from '../core/act1';

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Seeded random for the scene, so it draws the same every time. */
function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** The Sleeper's ribcage rising out of the dark, the Wound glowing gold, and Lantern Gate at its mouth. */
function scene(): string {
  const r = rng(11);
  const ribs = Array.from({ length: 9 }, (_, i) => {
    const x = 120 + i * 118;
    const h = 260 + Math.sin(i / 1.6) * 70;
    const lean = (i - 4) * 9;
    return `<path d="M${x} 560 C ${x - 40 + lean} ${560 - h * 0.55}, ${x + 50 + lean} ${560 - h * 0.95}, ${x + 120 + lean} ${560 - h}" fill="none" stroke="url(#bone)" stroke-width="${22 - Math.abs(i - 4) * 1.6}" stroke-linecap="round"/>`;
  }).join('');
  const motes = Array.from({ length: 40 }, () => `<circle cx="${(r() * 1200).toFixed(0)}" cy="${(220 + r() * 300).toFixed(0)}" r="${(0.8 + r() * 2).toFixed(1)}" fill="#f0b72f" opacity="${(0.15 + r() * 0.5).toFixed(2)}"/>`).join('');
  const drips = Array.from({ length: 7 }, (_, i) => {
    const x = 470 + i * 42 + r() * 20;
    const len = 18 + r() * 40;
    return `<path d="M${x.toFixed(0)} 520 q3 ${len / 2} 0 ${len.toFixed(0)}" stroke="#f0b72f" stroke-width="3" fill="none" opacity="0.7"/>`;
  }).join('');
  return `<svg class="title-art" viewBox="0 0 1200 600" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b0706"/><stop offset="1" stop-color="#2a1612"/></linearGradient>
      <linearGradient id="bone" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#5c4d40"/><stop offset="1" stop-color="#d9cbb4"/></linearGradient>
      <radialGradient id="glow" cx="0.5" cy="1" r="0.6"><stop offset="0" stop-color="#f0b72f" stop-opacity="0.55"/><stop offset="1" stop-color="#f0b72f" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="1200" height="600" fill="url(#sky)"/>
    <ellipse cx="600" cy="560" rx="420" ry="190" fill="url(#glow)"/>
    <path d="M60 300 C 320 180, 880 170, 1160 290" fill="none" stroke="#3a2d26" stroke-width="34" stroke-linecap="round"/>
    ${ribs}
    ${motes}
    <path d="M0 560 C 200 530, 400 548, 600 520 C 800 548, 1000 530, 1200 560 L1200 600 L0 600 Z" fill="#160d0b"/>
    <path d="M420 560 C 500 505, 700 505, 780 560 Z" fill="#3b1d12"/>
    <path d="M460 560 C 530 520, 670 520, 740 560 Z" fill="#f0b72f" opacity="0.35"/>
    ${drips}
    <g transform="translate(560 440)">
      <rect x="0" y="20" width="80" height="100" fill="#120a08" stroke="#5c4d40" stroke-width="3"/>
      <path d="M-10 24 L40 -14 L90 24 Z" fill="#120a08" stroke="#5c4d40" stroke-width="3"/>
      <rect x="28" y="62" width="24" height="58" fill="#2a1612"/>
      <line x1="40" y1="-14" x2="40" y2="-40" stroke="#5c4d40" stroke-width="3"/>
      <circle cx="40" cy="-46" r="7" fill="#f0b72f"/>
      <circle cx="40" cy="-46" r="22" fill="#f0b72f" opacity="0.18"/>
    </g>
  </svg>`;
}

export function renderTitle(el: HTMLElement, saved: CampaignState | null, soundOn: boolean): void {
  const resume = saved && saved.phase !== 'over' && saved.phase !== 'complete';
  const where = saved
    ? saved.phase === 'complete'
      ? 'Act 1 complete'
      : saved.phase === 'over'
        ? 'The Tally is gone'
        : `Act 1, beat ${Math.min(saved.step + 1, ACT_1.length)} of ${ACT_1.length} · day ${saved.day} · ${saved.members.length} in the company`
    : '';
  el.innerHTML = `
    <div class="title-band">
      ${scene()}
      <div class="title-copy">
        <h1 class="title-name">Marrow &amp; Tithe</h1>
        <p class="tagline">A company of debtors, working off a blood tax on the corpse of a dying god.</p>
      </div>
    </div>
    <div class="title-menu">
      ${resume ? `<button class="btn primary" type="button" data-continue>Continue the Tally<small>${esc(where)}</small></button>` : ''}
      <button class="btn ${resume ? '' : 'primary'}" type="button" data-newrun>Found a new company${saved && resume ? '<small>Your current company will be lost</small>' : ''}</button>
      <div class="confirm" hidden>
        <p>Strike your current company from the Ledger and start again?</p>
        <button class="btn danger" type="button" data-newrun-yes>Yes, start again</button>
        <button class="btn" type="button" data-newrun-no>Keep it</button>
      </div>
      <button class="btn" type="button" data-sound>Sound: ${soundOn ? 'on' : 'off'}</button>
    </div>
    <section class="title-about">
      <p><b>How it plays.</b> Lead three debtors through turn-based battles on an 8×8 grid. Every enemy shows its next strike a turn ahead: step aside, shove it into a pit, or take the hit. Between battles, rest at Lantern Gate, sign new recruits, and pay the Church's Tithe: in Ichor, or in blood.</p>
      <p><b>This build</b> is Act 1, The Debt: four story battles, two hard choices and the first Tithe. Phase 1 vertical slice, build 0.5. Art and sound are early placeholders.</p>
    </section>`;
}
