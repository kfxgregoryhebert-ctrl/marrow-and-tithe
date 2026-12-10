// Lantern Gate: the company, the contracts on offer, the Tithe and the Ledger. Plain DOM.
import { ACT_1, BRANCHES, EVENTS } from '../core/act1';
import { CAMPAIGN, FACTION_NAMES, battleInterest, canTakeContract, charterLines, storyDef, currentBranch, nessLine, currentEvent, currentStep, fielded, tithe, tonicCost, trustWords, type CampaignState, type Contract, type Member } from '../core/campaign';
import { TRAITS, WOUNDS } from '../core/traits';
import { gridUrl, spriteUrl } from './pixelArt';
import { SCENES } from './pixelScenes';
import { EVENT_PORTRAIT, PORTRAITS, PORTRAIT_NAMES } from './portraits';
import { ENEMIES, RULES, SQUAD } from '../core/data';
import { MAPS } from '../core/scenarios';
import type { EnemyKind } from '../core/types';

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function meter(label: string, v: number, max: number, color: string, note: string) {
  return `<div class="meter"><span>${label}</span><div class="bar"><i style="width:${(Math.max(0, v) / max) * 100}%;background:${color}"></i></div><span class="note">${note}</span></div>`;
}

function traitLine(m: Member): string {
  const t = TRAITS[m.trait];
  return `<p class="trait"><b>${t.name}.</b> ${esc(t.origin)} ${esc(t.effect)}</p>`;
}

function memberCard(c: CampaignState, m: Member): string {
  const cost = tonicCost(m);
  const canTonic = c.ichor >= cost && m.hp < m.maxHp;
  const wounds = m.wounds
    .map((w) => `<div class="wound"><span><b>${WOUNDS[w].name}.</b> ${WOUNDS[w].effect}</span><button class="btn small" type="button" data-treat="${m.id}" data-wound="${w}" ${c.ichor >= CAMPAIGN.treatCost ? '' : 'disabled'}>Treat (${CAMPAIGN.treatCost} Ichor)</button></div>`)
    .join('');
  return `<article class="member">
    <div class="who-row"><img class="portrait" src="${spriteUrl(m.kind)}" alt="" width="48" height="48"><div><h3>${esc(m.name)}</h3><p class="note role">${SQUAD[m.kind].name} · ${m.battles} battle${m.battles === 1 ? '' : 's'}</p></div></div>
    ${traitLine(m)}
    ${meter('Health', m.hp, m.maxHp, 'var(--bone)', `${m.hp}/${m.maxHp}`)}
    ${meter('Dread', m.dread, RULES.maxDread, '#9a6fa0', m.dread >= RULES.shakenAt ? 'shaken' : `${m.dread}/${RULES.maxDread}`)}
    ${meter('Quieting', m.quieting, RULES.maxQuieting, 'var(--ichor)', `${m.quieting}/4`)}
    ${wounds}
    ${m.relic ? `<div class="relic">Carries the ${esc(m.relic)} (+${CAMPAIGN.relicHp} HP)</div>` : ''}
    <button class="btn small" type="button" data-tonic="${m.id}" ${canTonic ? '' : 'disabled'}>Ichor tonic: full heal, +1 Quieting (${cost} Ichor)</button>
    ${restControl(c, m)}
  </article>`;
}

/** With more members than a squad holds, choose who goes into the next battle. */
function restControl(c: CampaignState, m: Member): string {
  if (c.members.length <= 3) return '';
  const squad = fielded(c);
  const going = squad.some((x) => x.id === m.id);
  const swap = squad[squad.length - 1];
  return `<p class="note going">${going ? 'Goes into the next battle.' : 'Stays at the gate next battle.'}</p>
    <button class="btn small" type="button" data-rest="${m.id}">${going ? 'Hold back from the next battle' : `Send into the next battle, in place of ${esc(swap.name.split(' ')[0])}`}</button>`;
}

function emptySlot(c: CampaignState, open: number): string {
  const can = c.ichor >= CAMPAIGN.recruitCost;
  const relic = c.relics[0];
  return `<article class="slot">
    <h3>${open === 1 ? 'An empty place' : `${open} empty places`}</h3>
    <p>Desperate souls wait at the gate. Signing one costs ${CAMPAIGN.recruitCost} Ichor.${relic ? ` The next to sign will carry the ${esc(relic)}.` : ''}</p>
    <div class="recruits">${c.candidates
      .map((m) => `<div class="candidate"><div class="who-row"><img class="portrait small" src="${spriteUrl(m.kind)}" alt="" width="36" height="36"><div><b>${esc(m.name)}</b>, ${SQUAD[m.kind].name}</div></div>${traitLine(m)}<button class="btn small" type="button" data-recruit="${m.id}" ${can ? '' : 'disabled'}>Sign ${esc(m.name)}</button></div>`)
      .join('')}${c.candidates.length ? '' : '<p>No one else is waiting today.</p>'}</div>
  </article>`;
}

function enemySummary(list: EnemyKind[]): string {
  const counts = new Map<EnemyKind, number>();
  for (const k of list) counts.set(k, (counts.get(k) ?? 0) + 1);
  const plural = (w: string) => (w.endsWith('man') ? `${w.slice(0, -3)}men` : `${w}s`);
  return [...counts].map(([k, n]) => `${n} ${n > 1 ? plural(ENEMIES[k].name) : ENEMIES[k].name}`).join(', ');
}

function contractCard(c: CampaignState, o: Contract): string {
  const map = MAPS.find((m) => m.id === o.mapId) ?? MAPS[0];
  const can = canTakeContract(c);
  const story = o.story ? storyDef(c, o.story) : null;
  const road = o.road ? BRANCHES[o.road.branch].roads[o.road.index] : null;
  return `<article class="contract ${story ? 'story' : ''}">
    <span class="giver">${road ? `A road: ${esc(road.label)}` : story ? 'Story' : `Optional work for the ${FACTION_NAMES[o.giver]}`}</span>
    <h3>${esc(o.title)}</h3>
    ${story ? `<p class="intro">${esc(story.intro)}</p>` : ''}
    <p>${esc(map.name)}: ${esc(map.blurb)}</p>
    ${story ? `<p class="goal"><b>Goal:</b> ${esc(story.goal)}</p>` : ''}
    <div class="facts"><span>Enemies: <b>${enemySummary(o.enemies)}</b>${c.shadowed > 0 ? ', and the inquisitor who follows you' : ''}</span><span>Reinforcement waves: <b>${o.spawnRounds.length}</b></span>${o.neutrals?.length ? `<span>Protect: <b>${o.neutrals.map((n) => esc(n.name.split(',')[0])).join(', ')}</b></span>` : ''}<span>Pay: <span class="reward">+${o.reward} Ichor</span>, ${CAMPAIGN.debtPaidPerContract} marks off the debt, but ${battleInterest(c)}${story ? '' : ` + ${CAMPAIGN.optionalInterest}`} marks of interest for the time</span></div>
    <button class="btn primary" type="button" data-contract="${o.id}" ${can ? '' : 'disabled'}>${road ? 'Take this road' : story ? 'Go' : 'Take the work'}</button>
  </article>`;
}

function titheCard(c: CampaignState): string {
  const amount = tithe(c);
  const canPay = c.ichor >= amount;
  return `<article class="tithe">
    <h3>The Tithe is due</h3>
    <p>The Church's collector waits at the gate for ${amount} Ichor${c.titheDoubled ? ' (doubled, for the last one you deferred)' : ''}. No contract can be taken until it is settled. Ness watches from the foundling-house window.</p>
    <div class="choices">
      <button class="btn primary" type="button" data-tithe="ichor" ${canPay ? '' : 'disabled'}>Pay ${amount} Ichor${canPay ? '' : ` (you have ${c.ichor})`}</button>
      ${c.deferUsed ? '' : `<button class="btn" type="button" data-tithe="defer">Defer once: the next Tithe doubles and an inquisitor follows you for ${CAMPAIGN.shadowBattles} battles</button>`}
      <p>Or pay in blood. The one you give is taken into Church service and not seen again.</p>
      <div class="blood">${c.members.map((m) => `<button class="btn" type="button" data-blood="${m.id}">Give ${esc(m.name)}</button>`).join('')}</div>
    </div>
  </article>`;
}

/** The scene's title, with a portrait of who it is about. */
function eventHeading(id: string, title: string): string {
  const who = EVENT_PORTRAIT[id];
  if (!who) return `<h3>${esc(title)}</h3>`;
  return `<div class="who-row scene-who"><img class="portrait face" src="${gridUrl(`face-${who}`, PORTRAITS[who])}" alt="${esc(PORTRAIT_NAMES[who])}" width="64" height="64"><div><h3>${esc(title)}</h3><p class="note">${esc(PORTRAIT_NAMES[who])}</p></div></div>`;
}

function eventCard(c: CampaignState): string {
  const id = currentEvent(c)!;
  const ev = EVENTS[id];
  const scene = SCENES[id];
  return `<article class="event">
    ${scene ? `<img class="scene" src="${gridUrl(`scene-${id}`, scene)}" alt="" width="448" height="224">` : ''}
    ${eventHeading(id, ev.title)}
    ${ev.text(c.flags).map((p) => `<p>${esc(p)}</p>`).join('')}
    <div class="choices">${ev.choices.map((ch, i) => (ch.when && !ch.when(c.flags) ? '' : `<button class="btn ${ev.choices.length === 1 ? 'primary' : ''}" type="button" data-choice="${i}">${esc(ch.label)}</button>`)).join('')}</div>
  </article>`;
}

function optionalSection(c: CampaignState): string {
  return `<p class="lead">Two jobs are posted at the gate, one from each side of the Limb. Take one, or press on. Work pays, but the debt keeps growing while you do it.</p>
    ${c.offers.map((o) => contractCard(c, o)).join('')}
    <button class="btn" type="button" data-skip>Press on without taking work</button>`;
}

function branchSection(c: CampaignState): string {
  const b = BRANCHES[currentBranch(c)!];
  const quiet = b.roads.map((r, i) => (r.story ? '' : `<button class="btn" type="button" data-road="${i}">${esc(r.label)}</button>`)).join('');
  const lead = typeof b.lead === 'function' ? b.lead(c.flags) : b.lead;
  return `<p class="lead">${esc(lead)} The road you take can't be undone.</p>
    ${c.offers.map((o) => contractCard(c, o)).join('')}
    ${quiet ? `<div class="choices">${quiet}</div>` : ''}`;
}

function mainSection(c: CampaignState): { title: string; body: string } {
  const st = currentStep(c);
  if (c.titheDue) return { title: 'The collector', body: titheCard(c) };
  if (st?.kind === 'event') return { title: 'At the gate', body: eventCard(c) };
  if (st?.kind === 'branch') return { title: BRANCHES[st.id].title, body: branchSection(c) };
  if (st?.kind === 'optional') return { title: 'Work posted at the gate', body: optionalSection(c) };
  return { title: 'The next contract', body: c.offers.map((o) => contractCard(c, o)).join('') };
}

/** What the Tally is working toward: the founder's daughter, the charter, the debt. */
function workingToward(c: CampaignState): string {
  const seals = charterLines(c);
  return `<div class="toward">
    <h3>What the Tally is working toward</h3>
    <p><b>Ness:</b> ${esc(nessLine(c))}</p>
    ${seals.length ? `<p><b>A Free Company charter:</b></p><ul>${seals.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
    <p><b>The debt:</b> ${c.debt} marks.</p>
  </div>`;
}

function ledger(c: CampaignState): string {
  return `<section class="ledger">
    <h2>The Ledger</h2>
    ${workingToward(c)}
    <div class="standing"><span><b>Church:</b> ${trustWords(c, 'church')}</span><span><b>Barons:</b> ${trustWords(c, 'barons')}</span><span><b>Pilgrims:</b> ${trustWords(c, 'pilgrims')}</span></div>
    <ol class="entries">${c.ledger.map((e) => `<li class="${e.struck ? 'struck' : ''}"><span>Day ${e.day}</span><span>${esc(e.text)}</span></li>`).join('')}</ol>
  </section>`;
}

export function renderGate(el: HTMLElement, c: CampaignState): void {
  if (c.phase === 'over' || c.phase === 'complete') {
    const won = c.phase === 'complete';
    el.innerHTML = `<div class="gate-cols">
      <section class="final">
        <h2>${won ? 'End of Act 1: The Debt' : 'The Tally is gone'}</h2>
        <p>${esc(nessLine(c))}</p>
        <p>${won ? `The Tally survived the Limb: ${c.contractsDone} battles, ${c.day} days. Act 2, the Gut and the Church's lie, comes in a later build.` : `The company fell after ${c.contractsDone} battle${c.contractsDone === 1 ? '' : 's'}, on day ${c.day}.`}</p>
        <p>Debt at the end: ${c.debt} marks. Ichor left: ${c.ichor}. Members standing: ${c.members.length}.</p>
        <button class="btn primary" type="button" data-new>Found a new company</button>
      </section>
      ${ledger(c)}
    </div>`;
    return;
  }
  const open = Math.max(0, CAMPAIGN.rosterSize - c.members.length);
  const slots = open ? emptySlot(c, open) : '';
  const main = mainSection(c);
  el.innerHTML = `
    <section><h2>The company</h2><div class="company">${c.members.map((m) => memberCard(c, m)).join('')}${slots}</div></section>
    <div class="gate-cols">
      <section><h2>${main.title}</h2><div class="offers">${main.body}</div></section>
      ${ledger(c)}
    </div>
    <section class="abandon">
      <button class="btn small" type="button" data-abandon>Abandon this company</button>
      <div class="confirm" hidden>
        <p>Strike the whole Tally from the Ledger and start again with a new company? This run cannot be recovered.</p>
        <button class="btn small danger" type="button" data-new>Yes, found a new company</button>
        <button class="btn small" type="button" data-cancel>Keep playing</button>
      </div>
    </section>`;
}

export function gateStatus(c: CampaignState): string {
  const beat = Math.min(c.step + 1, ACT_1.length);
  return (
    `<span class="stat">Act 1 <b>${beat}</b> of ${ACT_1.length}</span>` +
    `<span class="stat">Day <b>${c.day}</b></span>` +
    `<span class="stat">Ichor <b style="color:var(--ichor)">${c.ichor}</b></span>` +
    `<span class="stat">Debt <b>${c.debt}</b> marks</span>` +
    (c.titheDue ? '<span class="stat"><b style="color:var(--threat)">Tithe due</b></span>' : '')
  );
}
