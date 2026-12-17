// The Hall of the Fallen, shown from the title screen: every company founded on this browser, how far it got,
// who it lost and how, and what earlier companies have opened for later ones.
import { SQUAD } from '../core/data';
import { DIFFICULTIES } from '../core/opening';
import { RANKS } from '../core/growth';
import { UNLOCKS, hallSummary, type HallEntry } from '../core/hall';
import { DEEDS } from '../core/achievements';
import { spriteUrl } from './pixelArt';

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function entryCard(e: HallEntry): string {
  const lost = e.lost.length
    ? `<ul class="hall-lost">${e.lost
        .map((g) => `<li><img src="${spriteUrl(g.kind, g.name)}" alt="" width="32" height="32"><span><b>${esc(g.name)}</b><small>${esc(SQUAD[g.kind].name)}${g.rank ? `, ${esc(RANKS[g.rank].name)}` : ''} · ${esc(g.how)}, day ${g.day}</small></span></li>`)
        .join('')}</ul>`
    : '<p class="note">It lost no one.</p>';
  const left = e.company.length ? `<p class="hall-left"><b>${e.outcome === 'playing' ? 'Under the Ledger now' : e.outcome === 'complete' ? 'Came through' : 'Left standing'}:</b> ${e.company.map((m) => esc(m.name)).join(', ')}.</p>` : '';
  return `<article class="hall-entry ${e.outcome}">
    <header><h3>${esc(e.founder)}'s Tally</h3><span class="chip">${esc(DIFFICULTIES[e.difficulty]?.name ?? e.difficulty)}</span></header>
    <p class="hall-sum">${esc(hallSummary(e))}${e.debtStart !== undefined ? ` Debt signed at ${e.debtStart} marks; ${e.outcome === 'playing' ? 'owed now' : 'owed at the end'}, ${e.debt}.` : ''}</p>
    ${lost}
    ${left}
  </article>`;
}

export function hallPage(entries: HallEntry[]): string {
  const fell = entries.filter((e) => e.outcome === 'fell').length;
  const lost = entries.reduce((n, e) => n + e.lost.length, 0);
  const earned = new Set(UNLOCKS.filter((u) => u.earned(entries)).map((u) => u.id));
  return `<div class="hall">
    <div class="hall-head">
      <div><p class="kicker">Lantern Gate · the Church's long book</p><h2>The Hall of the Fallen</h2>
      <p class="note">${entries.length ? `${entries.length} compan${entries.length === 1 ? 'y' : 'ies'} founded here · ${fell} fell · ${lost} debtor${lost === 1 ? '' : 's'} lost` : 'No company has been founded here yet.'}</p></div>
      <button class="btn" type="button" data-hall-back>Back</button>
    </div>
    <section class="card-box hall-unlocks">
      <h3>What the dead leave the living</h3>
      <p class="note">What earlier companies did opens things for the ones after them.</p>
      <ul>${UNLOCKS.map((u) => `<li class="${earned.has(u.id) ? 'earned' : ''}"><b>${esc(u.name)}.</b> ${esc(u.opens)} <small>${earned.has(u.id) ? 'Opened.' : `To open: ${esc(u.how)}`}</small></li>`).join('')}</ul>
    </section>
    <section class="card-box hall-unlocks hall-deeds">
      <h3>Deeds</h3>
      <ul>${DEEDS.map((d) => `<li class="${d.earned(entries) ? 'earned' : ''}"><b>${esc(d.name)}.</b> ${esc(d.how)}</li>`).join('')}</ul>
    </section>
    <div class="hall-list">${entries.map(entryCard).join('')}</div>
  </div>`;
}
