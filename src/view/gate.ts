// Lantern Gate: the company, the contracts on offer, the Tithe and the Ledger. Plain DOM.
import { ACT_END, BRANCHES, EVENTS, GATE_EVENTS, TITHE_SCENE, type GateEffect } from '../core/act1';
import { cantStrike, mapOf, gateChoiceOpen, gateWords, strikeTerms, type Leaving, waitingPromotion, treatCost, recruitCost, relicHp, currentSetup, CAMPAIGN, FACTION_NAMES, battleInterest, canTakeContract, chapterOf, eventVars, charterSeals, storyDef, currentBranch, nessLine, currentEvent, currentStep, fielded, recapLines, tithe, tonicCost, trustWords, type CampaignState, type Contract, type Member } from '../core/campaign';
import { TRAITS, WOUNDS, takenAsTithe } from '../core/traits';
import { Grid, gridUrl, spriteUrl } from './pixelArt';
import { ICONS } from './icons';
import { GATE_SCENES, SCENES, chalkDrawing, gateLookKey, sceneGateHub, type GateLook } from './pixelScenes';
import { EVENT_PORTRAIT, PORTRAITS, PORTRAIT_NAMES } from './portraits';
import { debtCard, debtChart, fitScreen } from './screens';
import { gloss, glossPage } from './glossary';
import { gateTip, type Tip } from './tips';
import { ACT_1, STORY_MEMBERS, type ChoiceEffect } from '../core/act1';
import { HOUSE_TALK } from '../core/barks';
import { BACKGROUNDS, DIFFICULTIES, KEEPSAKES, NAME_MAX, type Difficulty } from '../core/opening';
import { limbMap } from './limbMap';
import { BASE_CLASSES, ENEMIES, RULES, SQUAD } from '../core/data';
import { promotionPicker, rankLine, rankMark } from './ranks';
import type { BattleMap } from '../core/scenarios';
import type { EnemyKind, SquadKind } from '../core/types';
import { RANKS } from '../core/growth';

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A row of small dots: filled up to `v`, out of `max`. */
function pips(v: number, max: number, cls: string): string {
  return `<span class="dots ${cls}">${Array.from({ length: max }, (_, i) => `<i class="${i < v ? 'on' : ''}"></i>`).join('')}</span>`;
}

function memberCard(c: CampaignState, m: Member, going: boolean): string {
  const cost = tonicCost(m);
  const canTonic = c.ichor >= cost && m.hp < m.maxHp;
  const t = TRAITS[m.trait];
  const hpPct = Math.max(0, m.hp / m.maxHp) * 100;
  const wounds = m.wounds
    .map((w) => `<div class="wound"><span><b>${WOUNDS[w].name}.</b> ${WOUNDS[w].effect}</span><button class="btn small" type="button" data-treat="${m.id}" data-wound="${w}" ${c.ichor >= treatCost(c) ? '' : 'disabled'}>Have it treated · ${treatCost(c)} Ichor</button></div>`)
    .join('');
  const many = c.members.length > CAMPAIGN.squadSize;
  const hurt = m.hp < m.maxHp || m.wounds.length > 0;
  const promo = promotionPicker(m);
  return `<details class="member ${going ? 'going' : 'resting'}" data-key="m${m.id}" ${promo ? 'open' : ''}>
    <summary>
      <img class="portrait small" src="${spriteUrl(m.kind, m.name)}" alt="" width="36" height="36">
      <span class="who"><b>${esc(m.name)}${rankMark(m)}</b><span class="note">${SQUAD[m.kind].name}</span></span>
      <span class="mini">
        <span class="hp" title="Health ${m.hp}/${m.maxHp}"><i style="width:${hpPct}%"></i></span>
        <span class="mini-dots">${pips(m.dread, RULES.maxDread, 'dread')}${pips(m.quieting, RULES.maxQuieting, 'quiet')}</span>
      </span>
      ${promo ? '<span class="flag promo-dot" title="Promotion waiting"></span>' : hurt ? `<span class="flag" title="${m.wounds.length ? 'Injured' : 'Hurt'}"></span>` : ''}
      ${many ? `<button class="pill ${going ? 'on' : ''}" type="button" data-squad="${m.id}" aria-pressed="${going}">${going ? 'In the squad' : 'At the gate'}</button>` : ''}
    </summary>
    <div class="member-body">
      <div class="vitals">
        <span class="lbl">Health</span><span class="hp"><i style="width:${hpPct}%"></i></span><span class="num">${m.hp}/${m.maxHp}</span>
        <span class="lbl">Dread</span>${pips(m.dread, RULES.maxDread, 'dread')}<span class="num">${m.dread >= RULES.shakenAt ? 'shaken' : ''}</span>
        <span class="lbl">Quieting</span>${pips(m.quieting, RULES.maxQuieting, 'quiet')}<span class="num"></span>
      </div>
      <p class="trait"><b>${esc(t.name)}.</b> ${esc(t.origin)} ${esc(t.effect)}</p>
      ${promo}
      ${rankLine(m)}
      <p class="trait">${m.battles} battle${m.battles === 1 ? '' : 's'} with the Tally.${m.relic ? ` Carries the ${esc(m.relic)} (+${relicHp(c)} HP).` : ''}</p>
      ${wounds}
      ${m.hp < m.maxHp ? `<div class="member-acts"><button class="btn small" type="button" data-tonic="${m.id}" ${canTonic ? '' : 'disabled'}>Tonic: full heal, +1 Quieting · ${cost} Ichor</button></div>` : ''}
      ${strikeBlock(c, m)}
    </div>
  </details>`;
}

/**
 * Letting a member go: offered only when the Tally would still have enough to fight. The first press
 * shows what it costs; the second does it.
 */
function strikeBlock(c: CampaignState, m: Member): string {
  if (cantStrike(c, m)) return '';
  const first = m.name.split(' ')[0];
  const t = strikeTerms(c, m);
  const lead: Record<Leaving, string> = {
    stranger: `${m.name} never fought for the Tally. They walk out of Lantern Gate and hardly anyone notices.`,
    member: `${m.name} walks out of Lantern Gate.`,
    veteran: `${m.name} has fought beside the others for a long time. Letting them go will shake the company.`,
    mercy: `${m.name} is ${m.quieting >= RULES.maxQuieting - 1 ? 'one Ichor from chalk' : 'carrying an injury that won\'t heal'}. Letting them go now is a mercy, and the others will see it as one.`,
  };
  // Those who stay, grouped by how it takes them.
  const groups = new Map<number, string[]>();
  for (const o of c.members) {
    if (o.id === m.id) continue;
    const d = t.dread[o.id] ?? 0;
    const note = o.trait === 'orphan' && d !== CAMPAIGN.strikeDread[t.leaving] ? ' (an Orphan)' : o.trait === 'executioner' && CAMPAIGN.strikeDread[t.leaving] ? ' (a Former Executioner)' : '';
    groups.set(d, [...(groups.get(d) ?? []), `${o.name.split(' ')[0]}${note}`]);
  }
  const join = (n: string[]) => (n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : n[0]);
  const dreadLines = [...groups.entries()]
    .sort((x, y) => y[0] - x[0])
    .map(([d, names]) => `${esc(join(names))}: ${d > 0 ? `<b>+${d} Dread</b>` : d < 0 ? `<b>${-d} Dread less</b>` : 'unmoved'}`);
  return `<div class="strike">
    <button class="btn small quiet-btn" type="button" data-strike-ask="${m.id}">Strike ${esc(first)} from the Ledger</button>
    <div class="strike-confirm" data-strike-box="${m.id}" hidden>
      <p>${esc(lead[t.leaving])}</p>
      <ul>
        <li>Their debt goes back to the Church, and <b>${t.debt} marks</b> of it land on the Tally${t.debtWhy.length > 1 ? ` (${esc(t.debtWhy.join(', '))})` : ''}.</li>
        ${dreadLines.map((l) => `<li>${l}</li>`).join('')}
        ${m.relic ? `<li>They leave the ${esc(m.relic)} behind.</li>` : ''}
      </ul>
      <p>This can't be undone.</p>
      <div class="set-acts"><button class="btn small danger" type="button" data-strike="${m.id}">Strike ${esc(first)}</button><button class="btn small" type="button" data-strike-no="${m.id}">Keep ${esc(first)}</button></div>
    </div>
  </div>`;
}

function recruitCard(c: CampaignState, open: number): string {
  const can = c.ichor >= recruitCost(c);
  const relic = c.relics[0];
  return `<details class="member slot" data-key="recruits">
    <summary><span class="portrait small empty"></span><span class="who"><b>${open === 1 ? 'An empty place' : `${open} empty places`}</b><span class="note">${c.candidates.length} waiting · ${recruitCost(c)} Ichor to sign</span></span></summary>
    <div class="member-body">
      <p class="trait">Desperate souls wait at the gate.${relic ? ` The next to sign carries the ${esc(relic)}.` : ''}</p>
      <div class="recruits">${c.candidates
        .map((m) => `<div class="candidate"><div class="who-row"><img class="portrait small" src="${spriteUrl(m.kind, m.name)}" alt="" width="36" height="36"><div><b>${esc(m.name)}</b>, ${SQUAD[m.kind].name}${c.unlocked?.includes(m.kind) ? ' <span class="tag-new">New</span>' : ''}<span class="note role-note">${esc(SQUAD[m.kind].role)}</span></div></div><p class="trait"><b>${TRAITS[m.trait].name}.</b> ${esc(TRAITS[m.trait].origin)} ${esc(TRAITS[m.trait].effect)}</p><button class="btn small" type="button" data-recruit="${m.id}" ${can ? '' : 'disabled'}>Sign ${esc(m.name.split(' ')[0])} · ${recruitCost(c)} Ichor</button></div>`)
        .join('')}${c.candidates.length ? '' : '<p>No one else is waiting today.</p>'}</div>
    </div>
  </details>`;
}

/** A warning when no one in the squad can do a job: the classes that can, and what goes missing. */
const ROLE_GAPS: [SquadKind[], string][] = [
  [['leech'], 'No Leechwright: no healing this battle.'],
  [['warden', 'gunner'], 'No one to knock enemies into pits.'],
  [['tithe', 'gunner', 'binder', 'lamplighter'], 'No one to stop an enemy\'s strike from a distance.'],
];

/** Who goes into the next battle: three slots, tap a portrait to take that member out. */
function squadBar(c: CampaignState, notice: string): string {
  const squad = fielded(c);
  const many = c.members.length > CAMPAIGN.squadSize;
  const slots = Array.from({ length: CAMPAIGN.squadSize }, (_, i) => {
    const m = squad[i];
    if (!m) return `<div class="slot-empty" aria-label="Empty place"><span>Empty</span></div>`;
    const inner = `<img src="${spriteUrl(m.kind, m.name)}" alt="" width="48" height="48"><span>${esc(m.name.split(' ')[0])}</span>`;
    return many ? `<button class="slot-full" type="button" data-squad="${m.id}" title="Take ${esc(m.name)} out of the squad">${inner}</button>` : `<div class="slot-full">${inner}</div>`;
  }).join('');
  const gaps = ROLE_GAPS.filter(([ks]) => !squad.some((m) => ks.includes(m.kind))).map(([, t]) => t);
  const waiting = c.members.length - squad.length;
  const lines = [
    notice,
    squad.length < CAMPAIGN.squadSize && waiting > 0 ? `${CAMPAIGN.squadSize - squad.length === 1 ? 'A place is' : 'Places are'} empty. Tap "At the gate" on a member to put them in.` : '',
    ...gaps,
  ].filter(Boolean);
  return `<div class="squad-bar">
    <div class="squad-head"><b>Into the next battle</b>${many ? '<span class="note">Tap a portrait to take someone out; tap "At the gate" on a member to put them in.</span>' : ''}</div>
    <div class="squad-slots">${slots}</div>
    ${lines.map((l, i) => `<p class="${i === 0 && notice ? 'squad-warn shake' : 'squad-note'}">${esc(l)}</p>`).join('')}
  </div>`;
}

/** A small picture of a battle map: floor, walls, pits, and where the people to protect stand. */
export function mapThumb(map: BattleMap, o: Contract): string {
  const make = () => {
    const g = new Grid(map.map[0].length, map.map.length);
    map.map.forEach((row, y) => [...row].forEach((ch, x) => g.set(x, y, ch === '#' ? 'B' : ch === 'O' ? 'o' : (x + y) % 2 ? 'F' : 'h', true)));
    for (const n of o.neutrals ?? []) g.set(n.x, n.y, n.kind === 'statue' ? 'C' : 'G', true);
    if (o.objective?.type === 'valves' || o.objective?.type === 'salvage') for (const v of o.objective.tiles) g.set(v.x, v.y, 'Y', true);
    for (const sq of map.squad) g.set(sq.x, sq.y, 'R', true);
    return g;
  };
  return `<img class="mapthumb" src="${gridUrl(`map-${map.id}-${o.story ?? o.id}`, make)}" alt="" width="${map.map[0].length * 8}" height="${map.map.length * 8}" title="Map: your squad in red${o.neutrals?.length ? ', people to protect in gold' : ''}">`;
}

function enemyRow(list: EnemyKind[]): string {
  const counts = new Map<EnemyKind, number>();
  for (const k of list) counts.set(k, (counts.get(k) ?? 0) + 1);
  return `<div class="foes">${[...counts].map(([k, n]) => `<span class="foe-chip" title="${esc(ENEMIES[k].name)}"><img src="${spriteUrl(k)}" alt="" width="28" height="28">${n > 1 ? `<b>×${n}</b>` : ''}</span>`).join('')}</div>`;
}

/** Who to protect, with repeats counted ("3 barrels"); the Quieted are not anyone's charge. */
function protectSummary(o: Contract): string {
  const names = (o.neutrals ?? []).filter((n) => !n.noPay).map((n) => n.name.split(',')[0]);
  if (!names.length) return '';
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  const words = [...counts].map(([n, k]) => (k > 1 ? `${k} ${n.replace(/^A /, '').toLowerCase()}s` : n));
  return `<span>Protect: <b>${esc(words.join(', '))}</b></span>`;
}


/** How many empty places the squad has while someone could fill them. */
function shortBy(c: CampaignState): number {
  const n = fielded(c).length;
  return n < CAMPAIGN.squadSize && c.members.length > n ? CAMPAIGN.squadSize - n : 0;
}

function goingLine(c: CampaignState): string {
  const squad = fielded(c);
  const waiting = c.members.filter((m) => !squad.includes(m));
  return `<div class="going-line"><span class="note">Going:</span>${squad.map((m) => `<img src="${spriteUrl(m.kind, m.name)}" alt="" width="28" height="28" title="${esc(m.name)}"><span>${esc(m.name.split(' ')[0])}</span>`).join('')}${shortBy(c) ? `<span class="squad-warn">Only ${squad.length}. ${esc(waiting.map((m) => m.name.split(' ')[0]).join(', '))} ${waiting.length === 1 ? 'waits' : 'wait'} at the gate.</span>` : ''}</div>`;
}

function contractCard(c: CampaignState, o: Contract): string {
  const map = mapOf(o);
  const can = canTakeContract(c);
  const story = o.story ? storyDef(c, o.story) : null;
  const road = o.road ? BRANCHES[o.road.branch].roads[o.road.index] : null;
  return `<article class="contract ${story ? 'story' : ''}">
    <span class="giver">${road ? `A road: ${esc(road.label)}` : story ? 'Story' : `Optional work for the ${FACTION_NAMES[o.giver]}`}</span>
    <h3>${esc(o.title)}</h3>
    ${story ? `<p class="intro">${gloss(story.intro)}</p>` : ''}
    <div class="contract-map">${mapThumb(map, o)}<div><p><b>${esc(map.name)}${map.map[0].length !== 8 ? ` (${map.map[0].length}×${map.map.length})` : ''}.</b> ${esc(map.blurb)}</p>${enemyRow(o.enemies)}</div></div>
    ${story || o.goal ? `<p class="goal"><b>Goal:</b> ${gloss(story?.goal ?? o.goal!)}</p>` : ''}
    <div class="facts">${c.shadowed > 0 ? '<span><b>The inquisitor who follows you</b> joins the enemy</span>' : ''}<span>Reinforcements: <b>${o.spawnRounds.length}</b></span>${protectSummary(o)}<span>Pay: <span class="reward">${o.objective?.type === 'salvage' ? `+1 Ichor a barrel (up to ${o.objective.tiles.length})` : `+${o.reward} Ichor`}</span>, ${CAMPAIGN.debtPaidPerContract} marks off the debt, but ${battleInterest(c)}${story ? '' : ` + ${CAMPAIGN.optionalInterest}`} marks of interest for the time</span></div>
    ${goingLine(c)}
    ${waitingPromotion(c) ? `<p class="squad-warn">${esc(waitingPromotion(c)!.name)} has a promotion waiting: choose an upgrade under The company first.</p>` : ''}
    <div class="go-row">
      <button class="btn primary" type="button" data-brief="${o.id}" ${can ? '' : 'disabled'}>${road ? 'Look down this road' : story ? 'Prepare' : 'Look at the work'}${shortBy(c) ? ` (${fielded(c).length} going)` : ''}</button>
      ${shortBy(c) ? '<button class="btn" type="button" data-fill>Fill the squad first</button>' : ''}
    </div>
  </article>`;
}

function titheCard(c: CampaignState): string {
  const amount = tithe(c);
  const canPay = c.ichor >= amount;
  return `<article class="tithe">
    <h3>The Tithe is due</h3>
    <p>${gloss(`The Church's collector waits at the gate for ${amount} Ichor${c.titheDoubled ? ' (doubled, for the last one you deferred)' : ''}. No contract can be taken until it is settled. Ness watches from the foundling-house window.`)}</p>
    <div class="choices">
      <button class="btn primary" type="button" data-tithe="ichor" ${canPay ? '' : 'disabled'}>Pay ${amount} Ichor${canPay ? '' : ` (you have ${c.ichor})`}</button>
      ${c.deferUsed ? '' : `<button class="btn" type="button" data-tithe="defer">Defer once: the next Tithe doubles and an inquisitor follows you for ${CAMPAIGN.shadowBattles} battles</button>`}
      <p>Or pay in blood. The one you give is taken into Church service and not seen again. The Church will not take the Faithless or a Grave-robber.</p>
      <div class="blood">${c.members.map((m) => `<button class="btn" type="button" data-blood="${m.id}" ${!takenAsTithe(m.trait) ? `disabled title="The Church will not take a ${esc(TRAITS[m.trait].name)}"` : ''}>Give ${esc(m.name)}</button>`).join('')}</div>
    </div>
  </article>`;
}

/**
 * The Tithe gets the page to itself: Penn at the gate with the Church's book, and the three ways to settle it,
 * each with what it costs. Giving someone asks again before it is done.
 */
function tithePage(c: CampaignState): string {
  const amount = tithe(c);
  const canPay = c.ichor >= amount;
  const ch = chapterOf(c);
  const head = `<p class="kicker">Act 1 · Chapter ${ch.index} of ${ch.total}: ${esc(ch.title)}</p><p class="purse-line"><span><b>${c.ichor}</b> Ichor</span><span><b>${c.debt}</b> marks owed</span><span>Day <b>${c.day}</b></span></p>`;
  const orphans = (m: Member) => c.members.filter((o) => o.id !== m.id && o.trait === 'orphan').map((o) => o.name.split(' ')[0]);
  const give = c.members
    .map((m) => {
      const no = !takenAsTithe(m.trait);
      const watch = orphans(m);
      const ask = `${TITHE_SCENE.confirm(m.name)}${watch.length ? ` ${TITHE_SCENE.orphan(watch.join(' and '))}` : ''}`;
      return `<button class="give" type="button" data-give="${m.id}" data-ask="${esc(ask)}" ${no ? 'disabled' : ''}>
        <img src="${spriteUrl(m.kind, m.name)}" alt="" width="40" height="40">
        <span><span class="nm"><b>${esc(m.name)}</b>${rankMark(m)}</span><small>${esc(SQUAD[m.kind].name)} · ${m.battles} battle${m.battles === 1 ? '' : 's'} · ${m.hp}/${m.maxHp} HP</small><small class="${no ? 'warn' : ''}">${esc(TRAITS[m.trait].name)}${no ? ': the Church will not take them' : ''}</small></span>
      </button>`;
    })
    .join('');
  const body = `<img class="scene" src="${gridUrl('scene-tithe', SCENES.tithe)}" alt="" width="448" height="224">
    ${eventHeading('arrival', TITHE_SCENE.title)}
    ${TITHE_SCENE.text(amount, !!c.titheDoubled).map((p) => `<p>${gloss(p)}</p>`).join('')}
    <div class="tithe-ways">
      <section class="way">
        <h4>${esc(TITHE_SCENE.ichor)}</h4>
        <p class="cost">${esc(TITHE_SCENE.ichorNote(amount, c.ichor))}</p>
        <button class="btn primary" type="button" data-tithe="ichor" ${canPay ? '' : 'disabled'}>Pay ${amount} Ichor</button>
      </section>
      ${c.deferUsed ? '' : `<section class="way">
        <h4>${esc(TITHE_SCENE.defer)}</h4>
        <p class="cost">${esc(TITHE_SCENE.deferNote(amount * 2, CAMPAIGN.shadowBattles))}</p>
        <button class="btn" type="button" data-tithe="defer">Defer the Tithe</button>
      </section>`}
      <section class="way blood">
        <h4>${esc(TITHE_SCENE.blood)}</h4>
        <p class="cost">${esc(TITHE_SCENE.bloodNote)}</p>
        <div class="gives">${give}</div>
      </section>
    </div>`;
  const foot = `<div class="give-confirm" hidden><p data-ask-text></p><div class="choices"><button class="btn danger" type="button" data-blood="">Give them</button><button class="btn" type="button" data-give-no>Keep them</button></div></div>`;
  return fitScreen('scene-fit tithe-scene', head, [], [{ tab: 0, area: 'auto', cls: 'event', html: body }], foot);
}

/** The scene's title, with a portrait of who it is about. */
function eventHeading(id: string, title: string): string {
  const who = EVENT_PORTRAIT[id];
  if (!who) return `<h3>${esc(title)}</h3>`;
  return `<div class="who-row scene-who"><img class="portrait face" src="${gridUrl(`face-${who}`, PORTRAITS[who])}" alt="${esc(PORTRAIT_NAMES[who])}" width="64" height="64"><div><h3>${esc(title)}</h3><p class="note">${esc(PORTRAIT_NAMES[who])}</p></div></div>`;
}

/**
 * What a choice will certainly do, in a few words, worked out from its effect: Ichor, who joins or
 * leaves, and anything the script notes. Trust is left to the Ledger, so choices stay judgements.
 */
function choiceNote(effect: ChoiceEffect, note?: string): string {
  const bits: string[] = [];
  if (effect.origin) bits.push(`The Church will say she owed about ${effect.origin.debt} marks`);
  if (effect.ichor) bits.push(`+${effect.ichor} Ichor`);
  if (effect.join) bits.push(`${STORY_MEMBERS[effect.join].name.split(' ')[0]} joins the company as a ${STORY_MEMBERS[effect.join].upgrade ? 'Blooded ' : ''}${SQUAD[STORY_MEMBERS[effect.join].kind].name}`);
  if (effect.leave) bits.push(`${STORY_MEMBERS[effect.leave].name.split(' ')[0]} leaves the company`);
  if (note) bits.push(note);
  return bits.length ? `<small>${esc(bits.join(' · '))}</small>` : '';
}

function eventCard(c: CampaignState): string {
  const id = currentEvent(c)!;
  const ev = EVENTS[id];
  const scene = SCENES[id];
  const v = eventVars(c);
  const clues = ev.clues?.(c.flags, v) ?? [];
  return `<article class="event">
    ${scene ? `<img class="scene" src="${gridUrl(`scene-${id}`, scene)}" alt="" width="448" height="224">` : ''}
    ${eventHeading(id, ev.title)}
    ${ev.text(c.flags, v).map((p) => `<p>${gloss(p)}</p>`).join('')}
    ${clues.length ? `<div class="clues"><b>What you've noticed</b><ul>${clues.map((l) => `<li>${gloss(l)}</li>`).join('')}</ul></div>` : ''}
    <div class="choices">${ev.choices.map((ch, i) => ((ch.when && !ch.when(c.flags)) || (ch.shown && !ch.shown(c.flags)) ? '' : `<button class="btn choice ${ev.choices.length === 1 ? 'primary' : ''}" type="button" data-choice="${i}"><span>${esc(ch.label)}</span>${choiceNote(ch.effect, ch.note)}</button>`)).join('')}</div>
  </article>`;
}

/** The founder, and the lasting helps chosen in the opening. */
function founderLine(c: CampaignState): string {
  if (!c.founder && !c.background && !c.keepsake) return '';
  const bits = [
    c.background ? `<span><b>${esc(BACKGROUNDS[c.background].name)}.</b> ${esc(BACKGROUNDS[c.background].effect)}</span>` : '',
    c.keepsake ? `<span><b>${esc(KEEPSAKES[c.keepsake].name)}.</b> ${esc(KEEPSAKES[c.keepsake].effect)}</span>` : '',
    c.difficulty && c.difficulty !== 'hard' ? `<span><b>${DIFFICULTIES[c.difficulty].name}.</b> ${esc(DIFFICULTIES[c.difficulty].effect)}</span>` : '',
  ].filter(Boolean);
  return `<div class="founder-line"><p><b>${esc(c.founder ?? 'The founder')}</b>, founder of the Tally.</p>${bits.length ? `<p class="helps">${bits.join('')}</p>` : ''}</div>`;
}

const ARRIVAL = ACT_1.findIndex((st) => st.kind === 'event' && st.id === 'arrival');

/** Still opening the Ledger: the pages before the arrival at Lantern Gate. */
function inOpening(c: CampaignState): boolean {
  return c.step < ARRIVAL;
}

/** The Ledger's first page as it fills in during the opening: everything written so far, oldest first. */
function ledgerSoFar(c: CampaignState): string {
  const lines = [...c.ledger].reverse().map((e) => `<li>${esc(e.text)}</li>`);
  return `<h3>The Ledger, first page</h3>
    <ol class="first-page">${lines.join('') || '<li class="blank">A clean page.</li>'}</ol>`;
}

/** The opening's kicker: where in the opening the player is. */
function openingHead(c: CampaignState, title: string | null): string {
  return `<p class="kicker">Before the Ledger is signed · ${c.step + 1} of ${ARRIVAL}</p>${title ? `<h2>${esc(title)}</h2>` : ''}`;
}

/** The signing: the founder's name, and how hard the Limb is. */
function signingPage(c: CampaignState): string {
  const d = c.difficulty ?? 'hard';
  const body = `<p>Brother Mattias Penn opens a fresh Ledger, dips his pen and waits. "The name the debt goes under," he says. "Yours, now."</p>
    <label class="name-field"><span>Your name</span><input id="founder-name" type="text" maxlength="${NAME_MAX}" autocomplete="off" spellcheck="false" value="${esc(c.founder ?? '')}"></label>
    <p class="small">The Ledger, Penn, Odile and Ness will call you by it. <button class="link" type="button" data-suggest>Suggest another</button></p>
    <h3>How hard is the Limb?</h3>
    <p class="small">This is your choice, not the founder's. It can't be changed later in this company.</p>
    <div class="diffs" role="radiogroup">${(Object.keys(DIFFICULTIES) as Difficulty[])
      .map((k) => `<button type="button" class="diff ${k === d ? 'on' : ''}" role="radio" aria-checked="${k === d}" data-diff="${k}"><b>${DIFFICULTIES[k].name}</b><span>${esc(DIFFICULTIES[k].blurb)}</span><small>${esc(DIFFICULTIES[k].effect)}</small></button>`)
      .join('')}</div>`;
  const foot = `<span></span><button class="btn primary big" type="button" data-sign>Write it in</button>`;
  return fitScreen('scene-fit opening single', openingHead(c, 'The Ledger'), [], [{ tab: 0, area: 'auto', cls: 'event', html: body }], foot);
}

/** The first three: two debtors of each class wait; the player picks one of each. */
function squadPage(c: CampaignState): string {
  const starters = c.starters ?? [];
  const kinds = [...new Set(starters.map((m) => m.kind))];
  const extra = kinds.some((k) => !BASE_CLASSES.includes(k));
  const rows = kinds
    .map((k) => {
      const two = starters.filter((m) => m.kind === k);
      const on = (i: number) => BASE_CLASSES.includes(k) && i === 0;
      const known = !BASE_CLASSES.includes(k) ? ' <span class="tag-new">From an earlier company</span>' : '';
      return `<fieldset class="starter-row"><legend>${SQUAD[k].name}${known} <span class="note">${esc(SQUAD[k].role)}</span></legend>${two
        .map((m, i) => `<button type="button" class="starter ${on(i) ? 'on' : ''}" aria-pressed="${on(i)}" data-starter="${m.id}" data-kind="${k}"><img src="${spriteUrl(m.kind, m.name)}" alt="" width="40" height="40"><span><b>${esc(m.name)}</b><span class="note">${m.maxHp} HP</span><span class="trait-line"><b>${esc(TRAITS[m.trait].name)}.</b> ${esc(TRAITS[m.trait].effect)}</span></span></button>`)
        .join('')}</fieldset>`;
    })
    .join('');
  const how = extra
    ? `By morning ${starters.length} debtors are waiting at your door, some of a kind the Tally has met before. You can take three, no two of the same kind. Tap a chosen one to let them go.`
    : 'By morning six debtors are waiting at your door. You can take three: one of each.';
  const body = `<p>Word goes round the Rib Quarter that a company is forming under the name ${esc(c.founder ?? 'in the Ledger')}. ${how}</p><p class="note" data-starter-note aria-live="polite"></p>${rows}`;
  const foot = `<span></span><button class="btn primary big" type="button" data-starters>Sign these three</button>`;
  return fitScreen('scene-fit opening', openingHead(c, 'Your first three'), ['The choice', 'The Ledger so far'], [
    { tab: 0, area: 'main', cls: 'event', html: body },
    { tab: 1, area: 'side', cls: 'so-far', html: ledgerSoFar(c) },
  ], foot);
}

/** A story scene on a page of its own that fits the window: the scene scrolls if it must, the choices stay in view. */
function scenePage(c: CampaignState): string {
  const id = currentEvent(c)!;
  const ev = EVENTS[id];
  const scene = SCENES[id];
  const v = eventVars(c);
  const clues = ev.clues?.(c.flags, v) ?? [];
  const ch = chapterOf(c);
  const head = `<p class="kicker">Act 1 · Chapter ${ch.index} of ${ch.total}: ${esc(ch.title)}</p><p class="purse-line"><span><b>${c.ichor}</b> Ichor</span><span><b>${c.debt}</b> marks owed</span><span>Day <b>${c.day}</b></span></p>`;
  const body = `${scene ? `<img class="scene" src="${gridUrl(`scene-${id}`, scene)}" alt="" width="448" height="224">` : ''}
    ${eventHeading(id, ev.title)}
    ${ev.text(c.flags, v).map((p) => `<p>${gloss(p)}</p>`).join('')}
    ${clues.length ? `<div class="clues"><b>What you've noticed</b><ul>${clues.map((l) => `<li>${gloss(l)}</li>`).join('')}</ul></div>` : ''}`;
  const foot = `<div class="choices">${ev.choices.map((x, i) => ((x.when && !x.when(c.flags)) || (x.shown && !x.shown(c.flags)) ? '' : `<button class="btn choice ${ev.choices.length === 1 ? 'primary' : ''}" type="button" data-choice="${i}"><span>${esc(x.label)}</span>${choiceNote(x.effect, x.note)}</button>`)).join('')}</div>`;
  if (inOpening(c))
    return fitScreen('scene-fit opening', openingHead(c, id === 'origin' ? null : ev.title), ['The choice', 'The Ledger so far'], [
      { tab: 0, area: 'main', cls: 'event', html: body.replace(eventHeading(id, ev.title), id === 'origin' ? eventHeading(id, ev.title) : '') + foot + (ev.choices.length > 1 ? '<p class="choose-any"><button class="link" type="button" data-choose-any>Not sure? Choose for me</button></p>' : '') },
      { tab: 1, area: 'side', cls: 'so-far', html: ledgerSoFar(c) },
    ], '');
  return fitScreen('scene-fit', head, [], [{ tab: 0, area: 'auto', cls: 'event', html: body }], foot);
}

/** What a gate choice will do, in a few words: what it costs, and what it does to whom. Trust is left to the Ledger. */
function gateNote(c: CampaignState, e: GateEffect, open: boolean): string {
  const who = gateWords(c, '{who}');
  const bits: string[] = [];
  if (e.ichor) bits.push(`${e.ichor > 0 ? '+' : '−'}${Math.abs(e.ichor)} Ichor`);
  if (e.debt) bits.push(`${e.debt > 0 ? '+' : '−'}${Math.abs(e.debt)} marks of debt`);
  if (e.heal) bits.push('everyone back to full health');
  if (e.dread) bits.push(`everyone ${e.dread > 0 ? '+' : '−'}${Math.abs(e.dread)} Dread`);
  if (e.whoDread) bits.push(`${who} +${e.whoDread} Dread`);
  if (e.whoHurt) bits.push(`${who} −${e.whoHurt} HP`);
  if (e.whoCalm) bits.push(`${who} −${e.whoCalm} Quieting`);
  if (e.relic) bits.push(`the next recruit carries it: +${relicHp(c)} max HP`);
  if (!open && e.ichor) bits.push('not enough Ichor');
  return bits.length ? `<small>${esc(bits.join(' · '))}</small>` : '';
}

/** What the gate's picture shows of the company's story so far. */
function gateLook(c: CampaignState): GateLook {
  return {
    chapter: chapterOf(c).index,
    lamps: c.members.length,
    lanterns: !!(c.flags.lanternsFirst || c.flags.roadRace || c.flags.brannocJoined),
    titheDue: c.titheDue,
    blood: !!c.flags.paidInBlood,
  };
}

/** Something happening at the gate between contracts: a page to itself, one choice. */
function gateEventPage(c: CampaignState): string {
  const g = c.gateEvent!;
  const ev = GATE_EVENTS[g.id];
  const who = c.members.find((m) => m.id === g.who);
  const head = `<p class="kicker">Lantern Gate · between contracts · Day ${c.day}</p><p class="purse-line"><span><b>${c.ichor}</b> Ichor</span><span><b>${c.debt}</b> marks owed</span><span>Day <b>${c.day}</b></span></p>`;
  const heading = who
    ? `<div class="who-row scene-who"><img class="portrait face" src="${spriteUrl(who.kind, who.name)}" alt="" width="64" height="64"><div><h3>${esc(ev.title)}</h3><p class="note">${esc(who.name)}, ${esc(SQUAD[who.kind].name)}</p></div></div>`
    : `<h3>${esc(ev.title)}</h3>`;
  const art = GATE_SCENES[g.id];
  const body = `${art ? `<img class="scene" src="${gridUrl(`gate-${g.id}`, art)}" alt="" width="448" height="224">` : ''}${heading}${ev.text.map((p) => `<p>${gloss(gateWords(c, p))}</p>`).join('')}`;
  const foot = `<div class="choices">${ev.choices
    .map((ch, i) => {
      if (ch.when && !ch.when({ flags: c.flags, ichor: c.ichor, debt: c.debt, background: c.background, members: c.members })) return '';
      const open = gateChoiceOpen(c, i);
      return `<button class="btn choice" type="button" data-gate-choice="${i}" ${open ? '' : 'disabled'}><span>${esc(gateWords(c, ch.label))}</span>${gateNote(c, ch.effect, open)}</button>`;
    })
    .join('')}</div>`;
  return fitScreen('scene-fit gate-event', head, [], [{ tab: 0, area: 'auto', cls: 'event', html: body }], foot);
}

function optionalSection(c: CampaignState): string {
  return `<p class="lead">${gloss(`Two jobs are posted at the gate, one from the Church and one from the Barons. Take one, or press on. Work pays Ichor and earns the giver's trust, but the extra days add ${CAMPAIGN.optionalInterest} marks of interest to the debt.`)}</p>
    ${c.offers.map((o) => contractCard(c, o)).join('')}
    <button class="btn" type="button" data-skip>Press on without taking work</button>`;
}

function branchSection(c: CampaignState): string {
  const b = BRANCHES[currentBranch(c)!];
  const quiet = b.roads.map((r, i) => (r.story ? '' : `<button class="btn choice" type="button" data-road="${i}"><span>${esc(r.label)}</span><small>No battle · can't be undone</small></button>`)).join('');
  const lead = typeof b.lead === 'function' ? b.lead(c.flags) : b.lead;
  return `<p class="lead">${gloss(lead)} Each road is a different battle. The one you take can't be undone, and the others happen without you.</p>
    ${c.offers.map((o) => contractCard(c, o)).join('')}
    ${quiet ? `<div class="choices">${quiet}</div>` : ''}`;
}

function mainSection(c: CampaignState): { title: string; body: string } {
  const st = currentStep(c);
  if (c.titheDue) return { title: 'The collector', body: titheCard(c) };
  if (st?.kind === 'event') return { title: 'At the gate', body: eventCard(c) };
  if (c.offers[0]?.retake) return { title: 'The fight still waiting', body: `<p class="lead">The Tally was beaten here and limped home. The contract still stands, and the road goes nowhere else until it's done.</p>${c.offers.map((o) => contractCard(c, o)).join('')}` };
  if (st?.kind === 'branch') return { title: BRANCHES[st.id].title, body: branchSection(c) };
  if (st?.kind === 'optional') return { title: 'Work posted at the gate', body: optionalSection(c) };
  return { title: 'The next contract', body: c.offers.map((o) => contractCard(c, o)).join('') };
}

const CHAPTER_SCENE = ['arrival', 'skim', 'motherFate', 'arrival', 'actEnd'];

/** The top of the page: where the company is in the act, and what it holds. */
function banner(c: CampaignState): string {
  const ch = chapterOf(c);
  const scene = CHAPTER_SCENE[ch.index - 1] ?? 'arrival';
  const next = c.titheDue ? '<span class="chip due">The Tithe is due</span>' : '';
  return `<section class="chapter">
    <img class="chapter-art" src="${gridUrl(`scene-${scene}`, SCENES[scene])}" alt="" width="448" height="224">
    <div class="chapter-text">
      <p class="kicker">Act 1, The Debt · Chapter ${ch.index} of ${ch.total}</p>
      <h2>${esc(ch.title)}</h2>
      <div class="purse">
        <span class="chip ichor"><img src="${ICONS.ichor()}" alt="" width="18" height="18"><b>${c.ichor}</b> Ichor</span>
        <span class="chip"><b>${c.debt}</b> marks owed</span>
        <span class="chip">Day <b>${c.day}</b></span>
        ${next}
      </div>
    </div>
  </section>`;
}

/** What the Tally is working toward: the founder's daughter, the charter. */
function workingToward(c: CampaignState): string {
  const seals = charterSeals(c);
  const icon = { held: ICONS.sealHeld(), lost: ICONS.sealLost(), open: ICONS.sealOpen() };
  return `<section class="card-box toward">
    <h3>Working toward</h3>
    <div class="who-row"><img class="portrait face" src="${gridUrl('face-ness', PORTRAITS.ness)}" alt="Ness" width="56" height="56"><p>${esc(nessLine(c))}</p></div>
    ${
      seals.length
        ? `<p class="seal-head"><b>A Free Company charter</b></p><ul class="seals">${seals.map((x) => `<li class="${x.state}"><img src="${icon[x.state]}" alt="" width="28" height="28"><span><b>${esc(x.name)}.</b> ${esc(x.note)}</span></li>`).join('')}</ul>`
        : '<p class="hint-line">Paying the debt is the only way out the Tally knows of. So far.</p>'
    }
  </section>`;
}

function standing(c: CampaignState): string {
  const rows: ['church' | 'barons' | 'pilgrims', string][] = [
    ['church', 'Church'],
    ['barons', 'Barons'],
    ['pilgrims', 'Pilgrims'],
  ];
  return `<section class="card-box standing">
    <h3>Standing</h3>
    ${rows.map(([f, name]) => `<div class="faction"><img src="${ICONS[f]()}" alt="" width="24" height="24"><span><b>${name}.</b> ${esc(trustWords(c, f))}</span></div>`).join('')}
  </section>`;
}

/** 7 → "7th bell". */
function bellWords(n: number): string {
  const th = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${th} bell`;
}

function ledger(c: CampaignState, all = false): string {
  const entry = (e: CampaignState['ledger'][number]) => `<li class="${e.struck ? 'struck' : ''}"><span>Day ${e.day}${e.bell ? `<small>${bellWords(e.bell)}</small>` : ''}</span><span>${esc(e.text)}</span></li>`;
  const recent = c.ledger.slice(0, 6);
  const older = c.ledger.slice(6);
  return `<section class="ledger">
    <h2>The Ledger</h2>
    <ol class="entries">${(all ? c.ledger : recent).map(entry).join('')}</ol>
    ${!all && older.length ? `<details data-key="ledger"><summary>The whole Ledger (${older.length} more)</summary><ol class="entries">${older.map(entry).join('')}</ol></details>` : ''}
  </section>`;
}

/** Keep open whatever the player had opened (details) across a re-render. */
function keepOpen(el: HTMLElement, render: () => void): void {
  const open = new Set([...el.querySelectorAll<HTMLDetailsElement>('details[open]')].map((d) => d.dataset.key));
  render();
  for (const d of el.querySelectorAll<HTMLDetailsElement>('details')) if (open.has(d.dataset.key)) d.open = true;
}

/**
 * The page that closes the act, or the run: what became of the company, who it lost and how, the roads it took,
 * where it stands, the debt, and what comes next. It can be read again from the title screen.
 */
function finalPage(c: CampaignState): string {
  const won = c.phase === 'complete';
  const head = `<p class="kicker">${won ? ACT_END.kicker : ACT_END.lostKicker}</p><h2>${won ? ACT_END.title : ACT_END.lostTitle}</h2>
    <p class="result">${won ? `The Tally survived the Limb: ${c.contractsDone} battles, ${c.day} days.` : `The company fell after ${c.contractsDone} battle${c.contractsDone === 1 ? '' : 's'}, on day ${c.day}.`}</p>`;
  const start = c.debtHistory?.[0]?.debt;
  const end = `${won ? `<img class="scene" src="${gridUrl('scene-actEnd', SCENES.actEnd)}" alt="" width="448" height="224">` : ''}
    <div class="who-row"><img class="portrait face" src="${gridUrl('face-ness', PORTRAITS.ness)}" alt="Ness" width="56" height="56"><p>${esc(nessLine(c))}</p></div>
    <h3>The roads you took</h3>
    <ol class="recap">${recapLines(c).map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
    ${won ? `<section class="next-act"><h3>${esc(ACT_END.next.title)}</h3><p>${gloss(ACT_END.next.text)}</p></section>` : ''}`;
  const standingRow = (m: Member) => `<li><img src="${spriteUrl(m.kind, m.name)}" alt="" width="40" height="40"><span><span class="nm"><b>${esc(m.name)}</b>${rankMark(m)}</span><small>${esc(SQUAD[m.kind].name)} · ${m.battles} battle${m.battles === 1 ? '' : 's'} · ${esc(TRAITS[m.trait].name)}</small></span></li>`;
  const goneRow = (g: NonNullable<CampaignState['gone']>[number]) => `<li class="gone"><img src="${spriteUrl(g.kind, g.name)}" alt="" width="40" height="40"><span><b>${esc(g.name)}</b><small>${esc(SQUAD[g.kind].name)}${g.rank ? `, ${esc(RANKS[g.rank].name)}` : ''} · ${esc(g.how)}, day ${g.day}</small></span></li>`;
  const company = `${c.members.length ? `<h3>${esc(ACT_END.company)}</h3><p class="note">${esc(c.founder ?? 'The founder')} and ${c.members.length} under the Ledger.</p><ul class="roll-end">${c.members.map(standingRow).join('')}</ul>` : ''}
    ${c.gone ? `<h3>${esc(ACT_END.gone)}</h3>${c.gone.length ? `<ul class="roll-end">${c.gone.map(goneRow).join('')}</ul>` : `<p>${esc(ACT_END.noneGone)}</p>`}` : ''}`;
  const debt = `<h3>The debt</h3>
    <p>${start !== undefined ? `Signed at <b>${start}</b> marks. ` : ''}Owed now: <b>${c.debt}</b> marks. Ichor left: <b>${c.ichor}</b>.</p>
    ${debtChart(c)}`;
  const panes = [
    { tab: 0, area: 'end', cls: 'final', html: end },
    { tab: 1, area: 'company', cls: 'final', html: company },
    { tab: 2, area: 'standing', cls: 'final', html: `${debt}${standing(c)}` },
    { tab: 3, area: 'ledger', html: ledger(c, true) },
  ];
  return fitScreen(`final-fit ${won ? 'won' : 'lost'}`, head, [won ? 'The end' : 'How it went', 'The company', 'The debt', 'The Ledger'], panes, '<span></span><button class="btn primary big" type="button" data-new>Found a new company</button>');
}

/**
 * Story scenes that happen at Lantern Gate: the person stands on the gate's picture by that place,
 * and the scene opens when the player goes to them, instead of taking over the page.
 */
export const GATE_VISITS: Partial<Record<string, HubRoom>> = {
  foundling: 'chapel',
  tamAsk: 'road',
  deserter: 'road',
  lanternsFirst: 'board',
  leak: 'house',
  brannocFate: 'house',
  pennLedger: 'ledger',
};

/** Who is waiting at the gate, if anyone (and the scene isn't already open). */
function visitorOf(c: CampaignState, open?: string): { id: string; who: string; at: HubRoom } | null {
  const id = currentEvent(c);
  const at = id ? GATE_VISITS[id] : undefined;
  const who = id ? EVENT_PORTRAIT[id] : undefined;
  return id && at && who && open !== id ? { id, who, at } : null;
}

/** The card at the top of every room while someone waits: who, the first of what they're about, and the way to them. */
function visitCard(c: CampaignState, v: { id: string; who: string }): string {
  const ev = EVENTS[v.id as keyof typeof EVENTS];
  const firstLine = (ev.text(c.flags, eventVars(c)).find(Boolean) ?? '').split(/(?<=[.!?])\s/)[0];
  const name = PORTRAIT_NAMES[v.who].split(',')[0];
  return `<aside class="visit-card"><img class="portrait face" src="${gridUrl(`face-${v.who}`, PORTRAITS[v.who])}" alt="" width="56" height="56"><div><b>${esc(name)} is waiting</b><p>${gloss(firstLine)}</p></div><button class="btn primary" type="button" data-visit="${v.id}">Go to ${esc(name.split(' ')[0] === 'Ness' ? 'Ness' : name)}</button></aside>`;
}

export function renderGate(el: HTMLElement, c: CampaignState, notice = '', visitOpen?: string): void {
  glossPage();
  if (c.phase === 'over' || c.phase === 'complete') {
    el.innerHTML = finalPage(c);
    return;
  }
  // The opening's own pages: the signing and the first three.
  const setup = currentSetup(c);
  if (setup) {
    el.innerHTML = setup === 'signing' ? signingPage(c) : squadPage(c);
    return;
  }
  // The Tithe, and each story scene, gets the page to itself, so it never hides among the gate's business.
  if (c.titheDue) {
    el.innerHTML = tithePage(c);
    return;
  }
  const visitor = visitorOf(c, visitOpen);
  if (currentEvent(c) && !visitor) {
    el.innerHTML = scenePage(c);
    return;
  }
  if (c.gateEvent) {
    el.innerHTML = gateEventPage(c);
    return;
  }
  const open = Math.max(0, CAMPAIGN.rosterSize - c.members.length);
  const main = mainSection(c);
  const squad = new Set(fielded(c).map((m) => m.id));
  // A promotion waiting sends the player to the house first; the board would only say so.
  if (waitingPromotion(c) && room === 'board' && !roomChosen) room = 'house';
  // Someone waiting: the gate opens where they stand.
  if (visitor && !roomChosen) room = visitor.at;
  const r = room;
  keepOpen(el, () => {
    const tip = gateTip(c);
    const rooms: Record<HubRoom, string> = {
      board: `<div class="gate-cols"><section class="now"><h2>${esc(main.title)}</h2><div class="offers">${main.body}</div></section><div class="side">${workingToward(c)}</div></div>`,
      house: `<section class="company-wrap"><h2>The company <span class="note">tap a name for more</span></h2>${houseTalk(c)}${chalkWall(c)}${founderLine(c)}${squadBar(c, notice)}<div class="company">${c.members.map((m) => memberCard(c, m, squad.has(m.id))).join('')}${open ? recruitCard(c, open) : ''}</div></section>
        <section class="abandon">
          <button class="btn small" type="button" data-abandon>Abandon this company</button>
          <div class="confirm" hidden>
            <p>Strike the whole Tally from the Ledger and start again with a new company? This run cannot be recovered.</p>
            <button class="btn small danger" type="button" data-new>Yes, found a new company</button>
            <button class="btn small" type="button" data-cancel>Keep playing</button>
          </div>
        </section>`,
      road: `<section class="map-box"><h2>The Limb <span class="note">where the Tally has been, and where it can go</span></h2>${limbMap(c)}</section>`,
      chapel: `<div class="chapel-cols">${debtCard(c)}${standing(c)}</div>`,
      ledger: ledger(c),
    };
    el.innerHTML = `
    ${banner(c)}
    <div class="hub" data-room="${r}">
      <nav class="hub-scene" aria-label="Lantern Gate">
        <img src="${(() => { const look = gateLook(c); return gridUrl(gateLookKey(look), () => sceneGateHub(look)); })()}" alt="">
        ${HUB_SPOTS.map((s) => {
          // A tip waiting in another place shows on that place's button, not as a banner over everything.
          const note = tip && (tip.room ?? 'board') === s.id && s.id !== r ? { text: tip.title, urgent: true } : spotNote(c, s.id);
          const here = visitor?.at === s.id ? { text: `${PORTRAIT_NAMES[visitor.who].split(',')[0]} is here`, urgent: true } : note;
          return `<button type="button" class="spot ${s.id === r ? 'on' : ''} ${here.urgent ? 'urgent' : ''}" data-room-go="${s.id}" aria-pressed="${s.id === r}" style="left:${s.x}%;top:${s.y}%">${esc(s.name)}${here.text ? `<small>${esc(here.text)}</small>` : ''}</button>`;
        }).join('')}
        ${visitor ? (() => { const at = HUB_SPOTS.find((s) => s.id === visitor.at)!; return `<button type="button" class="visitor" data-visit="${visitor.id}" style="left:${at.x}%;top:${at.y - 30}%" aria-label="${esc(PORTRAIT_NAMES[visitor.who])} is waiting: go to them"><img src="${gridUrl(`face-${visitor.who}`, PORTRAITS[visitor.who])}" alt="" width="48" height="48"></button>`; })() : ''}
      </nav>
      <div class="room room-${r}">${visitor ? visitCard(c, visitor) : ''}${!visitor && tip && (tip.room ?? 'board') === r ? tipNote(tip) : ''}${rooms[r]}</div>
    </div>`;
  });
}

/** The places at Lantern Gate the hub opens, and where their buttons sit on the drawn scene (in %). */
export type HubRoom = 'board' | 'house' | 'road' | 'chapel' | 'ledger';
const HUB_SPOTS: { id: HubRoom; name: string; x: number; y: number }[] = [
  { id: 'board', name: 'Notice board', x: 13, y: 66 },
  { id: 'house', name: 'The Tally\'s house', x: 31, y: 66 },
  { id: 'road', name: 'The road down', x: 50, y: 66 },
  { id: 'chapel', name: 'The Tithe-house', x: 70, y: 66 },
  { id: 'ledger', name: 'The Ledger', x: 88, y: 66 },
];

let room: HubRoom = 'board';
/** The player picked this place themselves (so a waiting promotion doesn't pull them to the house). */
let roomChosen = false;
export const currentRoom = (): HubRoom => room;
/** Go to a place at the gate; `chosen` when the player picked it. */
export function setRoom(r: string, chosen = false): void {
  if (!HUB_SPOTS.some((s) => s.id === r)) return;
  room = r as HubRoom;
  roomChosen = chosen;
}

/**
 * Ness's wall: Agnes says Ness draws the whole Tally in chalk on the foundling-house wall. Once you know,
 * the house shows it: the founder first, then everyone who has signed, the dead struck through. Each
 * drawing tilts its own way, the same every time.
 */
function chalkWall(c: CampaignState): string {
  if (!c.flags.metAgnes) return '';
  const hash = (t: string) => [...t].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const fig = (name: string, kind: string | null, gone: boolean) => {
    const h = hash(name);
    return `<figure class="chalk-fig${gone ? ' gone' : ''}" style="--tilt:${((h % 9) - 4) * 1.2}deg">
      <img src="${gridUrl(`chalk-${kind ?? 'founder'}-${h % 5}`, () => chalkDrawing(kind, h % 5))}" alt="" width="48" height="48">
      <figcaption>${esc(name.split(' ')[0])}</figcaption></figure>`;
  };
  // The dead and the given are crossed out; someone struck from the Ledger is simply not drawn again.
  const gone = (c.gone ?? []).filter((g) => !/struck from the Ledger/.test(g.how));
  const figs = [fig(c.founder ?? 'Mother', null, false), ...c.members.map((m) => fig(m.name, m.kind, false)), ...gone.map((g) => fig(g.name, g.kind, true))];
  return `<section class="chalk-wall" aria-label="Ness's drawings of the Tally"><h3>Ness's wall <span class="note">the foundling house, in chalk. ${gone.length ? 'She crosses them out herself.' : 'She counts you every time you come back.'}</span></h3><div class="chalk-figs">${figs.join('')}</div></section>`;
}

/** The day the Tally comes back from a battle, a line about the house: who is missing, who sleeps. */
function houseTalk(c: CampaignState): string {
  const f = c.lastFight;
  if (!f || f.day !== c.day || !c.members.length) return '';
  const lines = f.fallen.length ? HOUSE_TALK.fallen : f.won ? HOUSE_TALK.won : HOUSE_TALK.lost;
  // Picked by the day, so it stays the same line however often the page is drawn.
  const k = c.day * 7 + c.members.length;
  const me = c.members[k % c.members.length].name.split(' ')[0];
  const fallen = f.fallen[0]?.split(' ')[0] ?? '';
  return `<p class="house-talk">${esc(lines[k % lines.length].replace(/\{me\}/g, me).replace(/\{fallen\}/g, fallen))}</p>`;
}

/** A first-time tip, as a short note at the top of the place it's about. */
function tipNote(t: Tip): string {
  return `<aside class="tip-note" aria-label="Tip: ${esc(t.title)}"><span class="tip-mark" aria-hidden="true">?</span><p><b>${esc(t.title)}.</b> ${gloss(t.text)}</p><button class="tip-x" type="button" data-tip-ok="${t.id}" aria-label="Got it, hide this tip" title="Got it">×</button></aside>`;
}

/** A word under each place: what's waiting there. */
function spotNote(c: CampaignState, id: HubRoom): { text: string; urgent?: boolean } {
  switch (id) {
    case 'board': {
      const st = currentStep(c);
      return st?.kind === 'branch' ? { text: 'Choose the road', urgent: true } : st?.kind === 'optional' ? { text: `${c.offers.length} jobs posted` } : { text: 'The next contract', urgent: true };
    }
    case 'house': {
      const p = waitingPromotion(c);
      if (p) return { text: `${p.name.split(' ')[0]}: promotion`, urgent: true };
      const hurt = c.members.filter((m) => m.hp < m.maxHp).length;
      return { text: `${c.members.length} debtors${hurt ? `, ${hurt} hurt` : ''}` };
    }
    case 'road':
      return { text: 'The map of the Limb' };
    case 'chapel':
      return { text: `${c.debt} marks owed` };
    case 'ledger':
      return { text: `${c.ledger.length} lines` };
  }
}

/** The header's status line at the gate: kept short, since the chapter banner carries the rest. */
export function gateStatus(c: CampaignState): string {
  return c.titheDue ? '<span class="stat"><b style="color:var(--threat)">Tithe due</b></span>' : '';
}
