// How ranks and upgrades look between battles: a member's rank mark, and the pick of two upgrades.
import { promotionChoices, type Member } from '../core/campaign';
import { RANKS, RANK_HP, UPGRADES, pendingRank, rankOf } from '../core/growth';

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** One or two notches beside a name: the rank held. */
export function rankMark(m: { upgrades?: Member['upgrades'] }): string {
  const r = rankOf(m);
  return r ? `<span class="rank r${r}" title="${RANKS[r].name}">${'<i></i>'.repeat(r)}<span class="sr">${RANKS[r].name}</span></span>` : '';
}

/** The member's rank in words, with the upgrades picked so far. */
export function rankLine(m: Member): string {
  const r = rankOf(m);
  const next = RANKS[r + 1];
  const ups = (m.upgrades ?? []).map((u) => `<b>${esc(UPGRADES[u].name)}:</b> ${esc(UPGRADES[u].effect)}`).join(' ');
  const toGo = next ? ` ${next.name} after ${next.at} battles survived.` : '';
  return `<p class="trait rank-line"><b>${RANKS[r].name}.</b> ${ups}${pendingRank(m) ? '' : toGo}</p>`;
}

/** The two upgrades to pick from, for a member who has reached a rank. Empty if nothing is waiting. */
export function promotionPicker(m: Member): string {
  const choices = promotionChoices(m);
  if (!choices.length) return '';
  const rank = RANKS[pendingRank(m)].name;
  return `<div class="promo" data-key="promo${m.id}">
    <p><b>${esc(m.name)} is ${rank}.</b> Choose one upgrade. Either way: +${RANK_HP} max HP.</p>
    <div class="promo-cards">${choices
      .map((u) => `<button class="promo-card" type="button" data-promote="${m.id}" data-upgrade="${u}"><b>${esc(UPGRADES[u].name)}</b><span>${esc(UPGRADES[u].effect)}</span></button>`)
      .join('')}</div>
  </div>`;
}
