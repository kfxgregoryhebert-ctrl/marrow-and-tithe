// The pages between battles that tell the story in order: the after-action report, the briefing
// before a fight, a story scene on its own page, the route through the act, and the debt's chart.
import { ACT_1, BRANCHES, EVENTS, STORY, type Step } from '../core/act1';
import { RANKS, rankOf } from '../core/growth';
import { promotionPicker, rankMark } from './ranks';
import { FACTION_NAMES, waitingPromotion, mapOf, CAMPAIGN, battleIchor, debtPaid, jobRate, battleInterest, canTakeContract, chapterOf, currentStep, fielded, storyDef, tithe, type CampaignState, type Contract } from '../core/campaign';
import { ELITE_HP, ELITES, ENEMIES, RULES, SQUAD } from '../core/data';
import type { EnemyKind } from '../core/types';
import { spriteUrl } from './pixelArt';
import { limbMap } from './limbMap';
import { gloss, glossPage } from './glossary';

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---- The route through Act 1 ------------------------------------------------

type NodeKind = 'battle' | 'road' | 'work' | 'tithe' | 'scene';

function nodeOf(st: Step): { kind: NodeKind; label: string } {
  switch (st.kind) {
    case 'story':
      return { kind: 'battle', label: STORY[st.id].title };
    case 'branch':
      return { kind: 'road', label: BRANCHES[st.id].title };
    case 'optional':
      return { kind: 'work', label: 'Work at the gate (optional)' };
    case 'tithe':
      return { kind: 'tithe', label: 'The Tithe' };
    case 'event':
      return { kind: 'scene', label: EVENTS[st.id].title };
    case 'setup':
      return { kind: 'scene', label: 'The opening' };
  }
}

const GLYPH: Record<NodeKind, string> = { battle: '⚔', road: '⑂', work: '◇', tithe: '¤', scene: '' };
const KIND_WORD: Record<NodeKind, string> = { battle: 'A battle', road: 'A choice of roads, then a battle', work: 'Optional work', tithe: 'The Tithe falls due', scene: 'A scene' };

/**
 * The act as a road of nodes, Slay the Spire style: battles, choices of road, optional work and the
 * Tithe as marks, story scenes as small dots, grouped by chapter. What is behind is named; what is
 * ahead shows only what kind of thing waits there.
 */
export function routeMap(c: CampaignState): string {
  const chapters: { title: string; nodes: string[] }[] = [];
  ACT_1.forEach((st, i) => {
    if (st.chapter) chapters.push({ title: st.chapter, nodes: [] });
    if (st.when && !st.when(c.flags)) return;
    const n = nodeOf(st);
    const state = i < c.step || c.phase === 'complete' ? 'done' : i === c.step ? 'now' : 'ahead';
    const named = state !== 'ahead';
    const title = named ? n.label : KIND_WORD[n.kind];
    chapters[chapters.length - 1].nodes.push(
      `<li class="node n-${n.kind} ${state}" title="${esc(title)}"><i>${GLYPH[n.kind]}</i>${state === 'now' && n.kind !== 'scene' ? `<span>${esc(n.label)}</span>` : ''}</li>`,
    );
  });
  const now = chapterOf(c).index - 1;
  return `<ol class="route" aria-label="The road through Act 1">${chapters
    .map((ch, k) => `<li class="leg ${k < now ? 'done' : k === now ? 'now' : 'ahead'}"><b>${esc(ch.title)}</b><ol>${ch.nodes.join('')}</ol></li>`)
    .join('')}</ol>
    <p class="route-key"><span><i class="k">⚔</i> battle</span><span><i class="k">⑂</i> choose a road</span><span><i class="k">◇</i> optional work</span><span><i class="k">¤</i> the Tithe</span><span><i class="k k-scene"></i> story</span></p>`;
}

/** What waits next, in a sentence. */
export function nextLine(c: CampaignState): string {
  if (c.phase === 'over') return 'The Tally is finished.';
  if (c.phase === 'complete') return 'Act 1 is over.';
  if (c.titheDue) return 'The Church\'s collector is waiting at the gate for the Tithe.';
  const st = currentStep(c);
  if (!st) return '';
  switch (st.kind) {
    case 'event':
      return `Back at the gate: ${EVENTS[st.id].title.toLowerCase()}.`;
    case 'story':
      return `Next contract: ${storyDef(c, st.id).title.toLowerCase()}.`;
    case 'branch':
      return `${BRANCHES[st.id].title}: you will choose which road to take.`;
    case 'optional':
      return 'Work is posted at the gate. Take one job, or press on.';
    case 'tithe':
      return 'The Tithe falls due.';
    case 'setup':
      return 'The Ledger is still being opened.';
  }
}

// ---- The debt ----------------------------------------------------------------

/** The debt over time as a small line chart, with the points labelled on hover. */
export function debtChart(c: CampaignState): string {
  const h = c.debtHistory ?? [];
  if (h.length < 2) return '';
  const w = 320, ht = 90, pad = 8;
  const lo = Math.min(...h.map((p) => p.debt)), hi = Math.max(...h.map((p) => p.debt));
  const span = Math.max(20, hi - lo);
  const mid = (lo + hi) / 2;
  const y = (d: number) => ht / 2 - ((d - mid) / span) * (ht - pad * 3);
  const x = (i: number) => pad + (i / (h.length - 1)) * (w - pad * 2);
  const pts = h.map((p, i) => `${x(i).toFixed(1)},${y(p.debt).toFixed(1)}`).join(' ');
  const dots = h
    .map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.debt).toFixed(1)}" r="${p.why === 'The Tithe' ? 4.5 : 3}" class="${p.why === 'The Tithe' ? 'tithe' : ''}"><title>${esc(p.why)}, day ${p.day}: ${p.debt} marks</title></circle>`)
    .join('');
  return `<figure class="debt-chart">
    <svg viewBox="0 0 ${w} ${ht}" role="img" aria-label="The debt: ${h[0].debt} marks at signing, ${h[h.length - 1].debt} now">
      <line x1="${pad}" x2="${w - pad}" y1="${y(h[0].debt).toFixed(1)}" y2="${y(h[0].debt).toFixed(1)}" class="base"/>
      <polyline points="${pts}"/>${dots}
    </svg>
    <figcaption><span>${h[0].why === 'Signed' ? 'Signed' : 'Before'}: <b>${h[0].debt}</b></span><span>Now: <b>${h[h.length - 1].debt}</b></span></figcaption>
  </figure>`;
}

/** Why the debt doesn't fall, in numbers, for the gate's side column. */
export function debtCard(c: CampaignState): string {
  const per = battleInterest(c);
  const net = per - debtPaid(c);
  return `<section class="card-box debt">
    <h3>The debt: ${c.debt} marks</h3>
    ${debtChart(c)}
    <p>Each job takes <b>${debtPaid(c)}</b> marks off. Interest adds <b>${Math.round(jobRate(c) * 100)} in the hundred</b> for the days worked (${per} marks now) and <b>${Math.round(CAMPAIGN.debtInterest * 100 * (c.flags.pennRewrote ? 0.5 : 1))} in the hundred</b> at every Tithe. Optional work costs ${CAMPAIGN.optionalInterest} more for the time.</p>
    <p class="hint-line">${net >= 0 ? `Each job now leaves the debt ${net === 0 ? 'where it was' : `${net} mark${net === 1 ? '' : 's'} higher`}.` : `Each job brings it down by about ${-net} mark${net === -1 ? '' : 's'}, until the next Tithe.`} At this rate it is never paid.</p>
  </section>`;
}

// ---- The after-action report ----------------------------------------------------

function hpBar(hp: number, max: number): string {
  return `<span class="hp"><i style="width:${Math.max(0, hp / max) * 100}%"></i></span>`;
}

/** One part of a page that fits the window: shown side by side on wide screens, one tab at a time on a phone. */
export interface Pane {
  /** Which tab shows it on a phone; several panes can share one. */
  tab: number;
  /** Where it sits in the page's grid on wide screens. */
  area: string;
  html: string;
  cls?: string;
}

/**
 * A page that fits the window with nothing to scroll: a heading, the panes (each scrolls on its own
 * if it must), and the actions at the foot, always in view.
 */
export function fitScreen(cls: string, head: string, tabs: string[], panes: Pane[], foot: string): string {
  return `<div class="screen fit ${cls}">
    <div class="screen-head">${head}</div>
    ${tabs.length > 1 ? `<nav class="screen-tabs" role="tablist">${tabs.map((t, i) => `<button type="button" class="${i === 0 ? 'on' : ''}" data-pane-tab="${i}" role="tab" aria-selected="${i === 0}">${esc(t)}</button>`).join('')}</nav>` : ''}
    <div class="fit-body">${panes.map((p) => `<section class="card-box pane ${p.cls ?? ''} ${p.tab === 0 ? 'on' : ''}" data-pane="${p.tab}" style="grid-area:${p.area}">${p.html}</section>`).join('')}</div>
    <div class="fit-foot">${foot}</div>
  </div>`;
}

/** Members promoted by this battle who still have an upgrade to pick, with the pick. */
function promotions(c: CampaignState): string {
  const ids = (c.report?.promoted ?? []).map((p) => p.id);
  const ms = c.members.filter((m) => ids.includes(m.id));
  // One choice at a time, so three promotions at once don't crowd the pane.
  const waiting = ms.filter((m) => promotionPicker(m));
  const open = waiting.length
    ? promotionPicker(waiting[0]) + (waiting.length > 1 ? `<p class="small">Then ${waiting.slice(1).map((m) => esc(m.name.split(' ')[0])).join(' and ')}.</p>` : '')
    : '';
  const done = ms.filter((m) => !promotionPicker(m)).map((m) => `<p class="promo-done">${rankMark(m)} <b>${esc(m.name)}</b> is ${RANKS[rankOf(m)].name}.</p>`).join('');
  return open || done ? `<h3>Promotion</h3>${done}${open}` : '';
}

export function renderReport(el: HTMLElement, c: CampaignState): void {
  glossPage();
  const r = c.report!;
  const d = r.debt;
  const net = d.after - d.before;
  const p = r.pay;
  const squad = [
    ...r.back.map((m) => {
      const w = r.wounded.find((x) => x.name === m.name);
      const mem = c.members.find((x) => x.name === m.name);
      const up = r.promoted?.find((x) => x.name === m.name);
      return `<li><img src="${spriteUrl(m.kind, m.name)}" alt="" width="40" height="40"><span class="who"><b>${esc(m.name)}${mem ? rankMark(mem) : ''}</b><span class="note">${up ? `<b class="promoted">${up.rank}</b> ` : ''}${SQUAD[m.kind].name}</span></span><span class="cond">${hpBar(m.hp, m.maxHp)}<span class="note">${m.hp}/${m.maxHp} HP${m.dread >= RULES.shakenAt ? ' · shaken' : m.dread ? ` · Dread ${m.dread}` : ''}${m.quieting ? ` · <span class="q-note">Quieting ${m.quieting} of ${RULES.maxQuieting}</span>` : ''}</span>${w ? `<span class="wound-line">Injured: <b>${esc(w.wound)}.</b> ${esc(w.effect)}</span>` : ''}</span></li>`;
    }),
    ...r.fallen.map((m) => `<li class="fallen"><img src="${spriteUrl(m.kind, m.name)}" alt="" width="40" height="40"><span class="who"><b>${esc(m.name)}</b><span class="note">${SQUAD[m.kind].name}</span></span><span class="cond">${esc(m.how)}</span></li>`),
  ].join('');
  const panes: Pane[] = [
    {
      tab: 0,
      area: 'squad',
      html: `<h3>The squad</h3><ul class="report-squad">${squad}</ul>${r.calmed?.length ? `<p class="hint-line calmed">Rested at the gate: ${r.calmed.map((m) => `<b>${esc(m.name.split(' ')[0])}</b> (Quieting down to ${m.quieting})`).join(', ')}.</p>` : ''}${r.won ? `<p class="hint-line">Back at the gate everyone rests: half their health back, and 1 Dread less. Quieting stays; whoever sits the next battle out rests ${CAMPAIGN.benchCalm} off.</p>` : ''}`,
    },
    { tab: r.won ? 2 : 1, area: 'ledger', cls: 'ledger-lines', html: `<h3>Written in the Ledger</h3><ol>${r.lines.map((l) => `<li>${gloss(l)}</li>`).join('')}</ol>` },
    { tab: r.won ? 3 : 2, area: 'road', cls: 'onward', html: `<h3>The road</h3>${limbMap(c)}<p class="next">${esc(nextLine(c))}</p>` },
  ];
  if (r.won)
    panes.push(
      {
        tab: 1,
        area: 'pay',
        html: `${promotions(c)}<h3>Pay</h3>
        <table class="statement">
          <tr><td>The contract pays</td><td>+${p.base} Ichor</td></tr>
          ${p.bonus ? `<tr><td>Bonus</td><td>+${p.bonus} Ichor</td></tr>` : ''}
          ${p.bottled ? `<tr><td>Unspent battle Ichor, bottled</td><td>+${p.bottled} Ichor</td></tr>` : ''}
          ${(r.dice ?? []).map((d) => `<tr><td>${esc(d.name.split(' ')[0])}'s dice</td><td class="${d.ichor < 0 ? 'bad' : ''}">${d.ichor > 0 ? '+' : d.ichor < 0 ? '−' : '±'}${Math.abs(d.ichor)} Ichor</td></tr>`).join('')}
          ${p.docked ? `<tr><td>Docked: ${esc(r.lost.join(', '))} lost</td><td class="bad">−${p.docked} Ichor</td></tr>` : r.lost.length ? `<tr><td>${esc(r.lost.join(', '))} lost</td><td></td></tr>` : ''}
          <tr class="sum"><td>Company stock</td><td>${r.ichor.before} → <b>${r.ichor.after}</b> Ichor</td></tr>
        </table>
        <p class="hint-line">The Ichor used in the fight was the battle's own; the stock is only for the gate: the Tithe, tonics, treating injuries and signing recruits.</p>`,
      },
      {
        tab: 1,
        area: 'debt',
        html: `<h3>The debt</h3>
        <table class="statement">
          <tr><td>Owed before</td><td>${d.before}</td></tr>
          <tr><td>Paid off by the job</td><td class="good">−${d.paid}</td></tr>
          <tr><td>Interest for the days worked</td><td class="bad">+${d.interest}</td></tr>
          ${d.extra ? `<tr><td>Interest for the optional work's time</td><td class="bad">+${d.extra}</td></tr>` : ''}
          <tr class="sum"><td>Owed now</td><td><b>${d.after}</b> marks (${net > 0 ? `+${net}` : net < 0 ? `−${-net}` : 'no change'})</td></tr>
        </table>
        ${debtChart(c)}
        <p class="hint-line">${net >= 0 ? 'The interest ate the whole payment.' : 'The interest ate most of the payment.'} The Tithe adds ${Math.round(CAMPAIGN.debtInterest * 100)} in the hundred on top.</p>`,
      },
    );
  const head = `<p class="kicker">After the battle · Day ${c.day}</p>
      <h2>${esc(r.title)}</h2>
      <p class="result ${r.won ? 'won' : 'lost'}">${r.won ? `Won in ${r.rounds} round${r.rounds === 1 ? '' : 's'}.` : 'Lost.'} ${r.line ? esc(r.line) : r.fallen.length ? `${r.fallen.length === 1 ? 'One' : r.fallen.length} of the Tally did not come back.` : r.won ? 'Everyone came back.' : ''}</p>`;
  const promo = c.members.some((m) => r.promoted?.some((x) => x.id === m.id) && promotionPicker(m));
  const tabs = r.won ? ['Squad', promo ? 'Promotion ●' : 'Pay & debt', 'Ledger', 'The road'] : ['Squad', 'Ledger', 'The road'];
  const limp = r.limped
    ? `<p class="limped"><b>Beaten, not finished.</b> The ${esc(FACTION_NAMES[r.limped.giver])} charge ${r.limped.debt} marks for the failed contract, and trust the Tally a little less. ${r.fallen.length ? 'The fallen stay fallen. ' : ''}The same fight waits at the gate.${r.canRetry ? ' On Gentle you can also fight it again from the start, as if it never happened.' : c.difficulty === 'hard' ? ' <b>Lose another battle in this chapter and the Church ends the Tally.</b>' : ''}</p>`
    : '';
  const foot = `${limp || `<p class="next-line">${esc(nextLine(c))}</p>`}<span class="foot-btns">${r.canRetry ? '<button class="btn big" type="button" data-retry>Fight it again</button>' : ''}<button class="btn primary big" type="button" data-onward>${c.phase === 'over' ? 'Read the end' : c.phase === 'complete' ? 'Continue' : r.limped ? 'Limp home to Lantern Gate' : 'Back to Lantern Gate'}</button></span>`;
  el.innerHTML = fitScreen(`report ${r.won ? (promo ? 'promoting' : '') : 'lost'}`, head, tabs, panes, foot);
}

// ---- The briefing before a battle ------------------------------------------------

export function renderBriefing(el: HTMLElement, c: CampaignState, o: Contract, mapThumb: string): void {
  glossPage();
  const map = mapOf(o);
  const story = o.story ? storyDef(c, o.story) : null;
  const road = o.road ? BRANCHES[o.road.branch].roads[o.road.index] : null;
  const counts = new Map<EnemyKind, number>();
  for (const k of [...o.enemies, ...(c.shadowed > 0 ? (['inquisitor'] as EnemyKind[]) : [])]) counts.set(k, (counts.get(k) ?? 0) + 1);
  const squad = fielded(c);
  const can = canTakeContract(c);
  const head = `<p class="kicker">${road ? 'The road you are choosing' : story ? 'Before the battle' : 'Optional work'} · Day ${c.day}</p>
      <h2>${esc(o.title)}</h2>
      ${story ? `<p class="intro">${gloss(story.intro)}</p>` : ''}`;
  const panes: Pane[] = [
    {
      tab: 0,
      area: 'goal',
      html: `<h3>The goal</h3>
        <p class="goal">${gloss(story?.goal ?? o.goal ?? 'Kill every enemy.')}</p>
        ${!story && o.neutrals?.filter((n) => !n.noPay).length ? `<p><b>Protect:</b> ${esc(o.neutrals.filter((n) => !n.noPay).map((n) => n.name.split(',')[0]).join(', '))}. Each one lost costs 1 Ichor of the pay.</p>` : ''}
        <h3>Against you</h3>
        <ul class="brief-foes">${[...counts].map(([k, n]) => `<li><img src="${spriteUrl(k)}" alt="" width="36" height="36"><span><b>${esc(ENEMIES[k].name)}${n > 1 ? ` ×${n}` : ''}.</b> ${esc(ENEMIES[k].blurb)}</span></li>`).join('')}</ul>
        ${o.elites?.length ? `<p><b>Elite${o.elites.length > 1 ? 's' : ''}:</b> ${o.elites.map((e) => `${ELITES[e.kind].name} ${esc(ENEMIES[o.enemies[e.at]].name)} (${ELITES[e.kind].effect.replace(/\.$/, '').toLowerCase()}, +${ELITE_HP} HP)`).join('; ')}. Ringed in colour on the board.</p>` : ''}
        <p class="small">${o.spawnRounds.length ? `Reinforcements: ${o.spawnRounds.length}, arriving from round ${Math.min(...o.spawnRounds)}.` : 'No reinforcements.'} The battle starts with ${battleIchor(c)} Ichor of its own, +1 for each kill.</p>`,
    },
    {
      tab: 1,
      area: 'map',
      cls: 'brief-map',
      html: `${mapThumb}
        <p><b>${esc(map.name)}.</b> ${esc(map.blurb)}</p>
        <p class="small">On the map: your squad in red${o.neutrals?.length ? ', people to protect in gold' : ''}${o.objective?.type === 'valves' ? ', valves in yellow' : o.objective?.type === 'salvage' ? ', barrels in yellow' : ''}.</p>`,
    },
    {
      tab: 2,
      area: 'going',
      html: `<h3>Going</h3>
        <ul class="report-squad">${squad.map((m) => `<li><img src="${spriteUrl(m.kind, m.name)}" alt="" width="40" height="40"><span class="who"><b>${esc(m.name)}${rankMark(m)}</b><span class="note">${SQUAD[m.kind].name}</span></span><span class="cond">${hpBar(m.hp, m.maxHp)}<span class="note">${m.hp}/${m.maxHp} HP${m.quieting ? ` · <span class="q-note">Quieting ${m.quieting} of ${RULES.maxQuieting}</span>` : ''}${m.wounds.length ? ` · ${m.wounds.length} ${m.wounds.length > 1 ? 'injuries' : 'injury'}` : ''}</span></span></li>`).join('')}</ul>
        <p class="hint-line"><b>Quieting lasts.</b> It stays after the battle; at ${RULES.maxQuieting} a member turns to chalk for good. Gold abilities and Burn add it, and so do purple enemy strikes. A member who sits a battle out at the gate rests ${CAMPAIGN.benchCalm} off.</p>${squad.map(promotionPicker).join('')}
        <h3>What it pays</h3>
        <p>+${o.reward} Ichor to the stock, ${debtPaid(c)} marks off the debt; the days add about ${battleInterest(c)}${story ? '' : ` + ${CAMPAIGN.optionalInterest}`} marks of interest.</p>`,
    },
  ];
  const note = c.titheDue ? `<p class="squad-warn">The Tithe of ${tithe(c)} Ichor must be settled first.</p>` : waitingPromotion(c) ? `<p class="squad-warn">Choose ${esc(waitingPromotion(c)!.name.split(' ')[0])}'s upgrade first.</p>` : road ? '<p class="small">Taking this road can\'t be undone: the other contract goes to someone else.</p>' : '<span></span>';
  const foot = `${note}<button class="btn" type="button" data-back>Back to the gate</button><button class="btn primary big" type="button" data-contract="${o.id}" ${can && squad.length ? '' : 'disabled'}>${road ? 'Take this road and fight' : 'Begin the battle'}</button>`;
  el.innerHTML = fitScreen('briefing', head, ['The goal', 'The map', 'Going'], panes, foot);
}
