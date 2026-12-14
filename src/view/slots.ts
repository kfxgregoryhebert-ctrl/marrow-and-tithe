// The three save slots, opened from the title screen: carry on with a company, clear one, or (with all three
// full) choose which to give up for a new company.
import type { SaveData } from '../app';
import { ACT_1 } from '../core/act1';
import { chapterOf, currentSetup } from '../core/campaign';
import { DIFFICULTIES } from '../core/opening';
import { SQUAD } from '../core/data';
import { spriteUrl } from './pixelArt';

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function when(ms?: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function slotCard(n: number, data: SaveData | null, replacing: boolean, asking?: number): string {
  if (!data)
    return `<article class="slot empty"><header><h3>Slot ${n}</h3></header><p class="note">Empty.</p><button class="btn primary" type="button" data-slot-new="${n}">Found a new company here</button></article>`;
  const c = data.campaign;
  const done = c.phase === 'over' || c.phase === 'complete';
  const status = c.phase === 'complete' ? 'Act 1 complete' : c.phase === 'over' ? 'The Tally is gone' : `${chapterOf(c).title} · beat ${Math.min(c.step + 1, ACT_1.length)} of ${ACT_1.length}`;
  const squad = c.members.slice(0, 6).map((m) => `<img src="${spriteUrl(m.kind)}" alt="${esc(SQUAD[m.kind].name)}" title="${esc(m.name)}" width="32" height="32">`).join('');
  const ask = asking === n;
  return `<article class="slot ${done ? 'done' : ''}">
    <header><h3>${currentSetup(c) === 'signing' || !c.founder ? 'A company not yet signed' : `${esc(c.founder)}'s Tally`}</h3><span class="chip">${esc(DIFFICULTIES[c.difficulty ?? 'hard'].name)}</span></header>
    <p class="note">Slot ${n} · ${esc(status)} · day ${c.day} · ${c.members.length} in the company · ${c.debt} marks owed${data.savedAt ? ` · saved ${esc(when(data.savedAt))}` : ''}</p>
    <div class="slot-squad">${squad}</div>
    ${
      ask
        ? `<div class="set-confirm"><p>${replacing ? 'Give up this company for a new one?' : 'Clear this slot?'} ${done ? 'It stays in the Hall of the Fallen.' : 'It goes into the Hall of the Fallen as abandoned.'}</p><div class="set-acts"><button class="btn small danger" type="button" ${replacing ? `data-slot-replace="${n}"` : `data-slot-clear="${n}"`}>${replacing ? 'Yes, start again here' : 'Clear it'}</button><button class="btn small" type="button" data-slot-no>Keep it</button></div></div>`
        : `<div class="set-acts">${replacing ? `<button class="btn" type="button" data-slot-ask="${n}">Replace with a new company</button>` : `<button class="btn primary" type="button" data-slot-play="${n}">${done ? 'Read how it ended' : 'Continue'}</button><button class="btn" type="button" data-slot-ask="${n}">Clear</button>`}</div>`
    }
  </article>`;
}

export function slotsPage(slots: { n: number; data: SaveData | null }[], replacing: boolean, asking?: number): string {
  return `<div class="hall slots">
    <div class="hall-head">
      <div><p class="kicker">Lantern Gate · the Tally's ledgers</p><h2>${replacing ? 'Choose a company to give up' : 'Your companies'}</h2>
      <p class="note">${replacing ? 'All three places are taken. A new company needs one of them.' : 'Three companies can be kept at once. Each saves as you play.'}</p></div>
      <button class="btn" type="button" data-hall-back>Back</button>
    </div>
    <div class="hall-list">${slots.map((s) => slotCard(s.n, s.data, replacing, asking)).join('')}</div>
  </div>`;
}
