// The side panel, status bar and end screen, rendered as plain DOM from the controller.
import { abilityIcon } from './abilityIcons';
import { unitAt, unitById } from '../core/board';
import { RANKS, UPGRADES } from '../core/growth';
import { rankMark } from './ranks';
import { ABILITIES, ELITE_HP, ELITES, ENEMIES, NEUTRALS, RULES, SQUAD, unitName } from '../core/data';
import { bossOf, enemiesRemaining } from '../core/battle';
import { openPause } from './pause';
import { actionFor, keyFor, keyLabel, type KeyAction } from '../keys';
import { abilityCost, abilityTargets, canEmpower, disengagers } from '../core/battle';
import type { BattleState, EnemyKind, GameEvent, NeutralKind, Pos, SquadKind, Unit } from '../core/types';
import { isHeavy } from '../core/effects';
import type { Controller, Mode } from './controller';

const $ = (id: string) => document.getElementById(id)!;

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function bindPanel(ctl: Controller): void {
  $('tabs').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-unit]');
    if (b) ctl.select(Number(b.dataset.unit));
  });
  for (const id of ['quick', 'acts'])
    $(id).addEventListener('click', (e) => {
      const p = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-power]');
      if (p && !p.disabled) return ctl.togglePower();
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-mode]');
      if (b && !b.disabled) ctl.setMode(b.dataset.mode as Mode);
    });
  $('undo').addEventListener('click', () => ctl.undo());
  $('zone-btn').addEventListener('click', () => ctl.toggleZone());
  // Phones: the selected member's card, every action and the log open in a sheet.
  const info = (open: boolean) => document.body.classList.toggle('info-open', open);
  $('info-btn').addEventListener('click', () => info(true));
  $('info-close').addEventListener('click', () => info(false));
  $('sheet-back').addEventListener('click', () => info(false));
  // Choosing an action in the sheet closes it, so the board is there to aim at.
  $('acts').addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('[data-mode]:not(:disabled)')) info(false);
  });
  $('fore').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-fore]');
    if (b?.dataset.fore === 'go') void ctl.confirm();
    else if (b?.dataset.fore === 'cancel') ctl.cancel();
  });
  $('end-turn').addEventListener('click', () => {
    if (!ctl.hurry()) void ctl.endTurn();
  });
  // A tap on the board while the enemies move hurries them along too.
  $('board').addEventListener('pointerdown', () => void ctl.hurry(), true);
  document.addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).closest?.('input, textarea')) return;
    if (document.body.dataset.screen !== 'battle') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    const squad = ctl.state.units.filter((x) => x.side === 'squad');
    const actsFor = () => {
      const u = ctl.selected !== null ? unitById(ctl.state, ctl.selected) : undefined;
      return u ? (['move', ...SQUAD[u.kind as SquadKind].abilities] as Mode[]) : [];
    };
    const act = actionFor(k);
    if (act === 'endTurn' || k === ' ') {
      e.preventDefault();
      if (!ctl.hurry()) void ctl.endTurn();
    } else if (act === 'undo') ctl.undo();
    else if (act === 'burn') {
      const p = document.querySelector<HTMLButtonElement>('#acts [data-power]');
      if (p && !p.disabled) ctl.togglePower();
    }
    else if (act === 'threats') ctl.toggleZone();
    else if (k === 'escape') {
      if (document.body.classList.contains('info-open')) return document.body.classList.remove('info-open');
      if (!ctl.cancel()) openPause();
    }
    else if (k === 'enter') {
      e.preventDefault();
      void ctl.enter();
    } else if (k.startsWith('arrow')) {
      e.preventDefault();
      const [dx, dy] = k === 'arrowleft' ? [-1, 0] : k === 'arrowright' ? [1, 0] : k === 'arrowup' ? [0, -1] : [0, 1];
      ctl.moveCursor(dx, dy);
    }
    else if (k === 'tab') {
      e.preventDefault();
      const alive = squad.filter((u) => !u.dead);
      const i = alive.findIndex((u) => u.id === ctl.selected);
      const next = alive[(i + (e.shiftKey ? alive.length - 1 : 1)) % alive.length];
      if (next) ctl.select(next.id);
    } else if (['1', '2', '3'].includes(k)) {
      const u = squad[Number(k) - 1];
      if (u) ctl.select(u.id);
    } else if (act && KEY_SLOTS.includes(act)) {
      const m = actsFor()[KEY_SLOTS.indexOf(act)];
      const b = m && document.querySelector<HTMLButtonElement>(`#acts [data-mode="${m}"]`);
      if (b && !b.disabled) ctl.setMode(m);
    }
  });
  ctl.onChange(() => render(ctl));
  // New log lines, read out as they come (gathered for a moment, so a turn's lines arrive together).
  let pending: string[] = [];
  let timer = 0;
  ctl.onLine = (line) => {
    pending.push(line);
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      $('sr-log').textContent = pending.join(' ');
      pending = [];
    }, 250);
  };
}

const TILE_WORD: Record<string, string> = { floor: 'open ground', wall: 'wall', pit: 'a pit into the Wound', crack: 'cracked ground, falling away at the next Spasm' };

/** The aimed tile in words, for a screen reader: where, what ground, who stands there, and what is coming for it. */
export function tileWords(ctl: Controller, p: Pos): string {
  const s = ctl.state;
  const bits = [`Column ${p.x + 1}, row ${p.y + 1}: ${TILE_WORD[s.tiles[p.y][p.x]] ?? s.tiles[p.y][p.x]}.`];
  const u = unitAt(s, p);
  if (u) {
    const name = nameOf(ctl, s, u.id);
    if (u.side === 'squad') bits.push(`${name}, yours, ${u.hp} of ${u.maxHp} health, ${u.ap} action${u.ap === 1 ? '' : 's'} left${u.quieting ? `, Quieting ${u.quieting} of ${RULES.maxQuieting}` : ''}${u.dread ? `, Dread ${u.dread}` : ''}.`);
    else if (u.side === 'enemy') {
      const st = s.strikes.find((x) => x.by === u.id);
      const at = st && unitAt(s, st.target);
      bits.push(`${u.elite ? `${ELITES[u.elite].name} ` : ''}${name}, enemy, ${u.hp} of ${u.maxHp} health${st ? `, will ${ENEMIES[u.kind as EnemyKind].reach === 'toll' ? 'toll its bell' : `strike ${at ? nameOf(ctl, s, at.id) : 'an empty tile'}`} next turn` : ''}.`);
    } else bits.push(`${name}, ${u.kind === 'statue' ? 'turned to chalk' : 'to protect'}, ${u.hp} of ${u.maxHp} health.`);
  }
  const dmg = s.strikes.filter((st) => [st.target, ...(st.area ?? [])].some((q) => q.x === p.x && q.y === p.y));
  const hurt = dmg.reduce((n, st) => n + st.damage, 0), q = dmg.reduce((n, st) => n + st.quieting, 0);
  if (hurt || q) bits.push(`Under attack next enemy turn: ${[hurt ? `${hurt} damage` : '', q ? `${q} Quieting` : ''].filter(Boolean).join(' and ')}.`);
  else if (dmg.length) bits.push('A bell\'s toll will push anyone here.');
  if (s.spawns.some((sp) => sp.at.x === p.x && sp.at.y === p.y)) bits.push('Something is clawing up here.');
  const h = ctl.highlights();
  if (ctl.mode && h.tiles.some((t) => t.x === p.x && t.y === p.y)) bits.push(ctl.mode === 'move' ? 'You can move here.' : `${ABILITIES[ctl.mode].name} can target this.`);
  return bits.join(' ');
}

/** Keys for Move and each ability, in the order the panel lists them. */
const KEY_SLOTS: KeyAction[] = ['move', 'ability1', 'ability2', 'ability3'];
const slotKey = (i: number) => (KEY_SLOTS[i] ? keyLabel(keyFor(KEY_SLOTS[i])) : '');

/** A unit's name for the forecast: the member's first name, or the kind. */
function nameOf(ctl: Controller, s: BattleState, id: number): string {
  const u = unitById(s, id)!;
  if (u.memberId !== undefined && ctl.names[u.memberId]) return ctl.names[u.memberId].split(' ')[0];
  return unitName(u.kind);
}

/** The forecast in words: what happens to each unit the aimed action touches. */
function forecastText(ctl: Controller, f: { events: GameEvent[]; after: BattleState }): string {
  const s = ctl.state;
  const parts: string[] = [];
  for (const u of s.units) {
    if (u.dead) continue;
    const a = f.after.units.find((x) => x.id === u.id);
    if (!a) continue;
    const bits: string[] = [];
    const d = a.hp - u.hp;
    if (a.dead) bits.push(`<span class="kill">${a.deathCause === 'fell' ? 'falls to its death' : a.deathCause === 'quiet' ? 'turns to chalk' : 'dies'}</span>`);
    else {
      if (d < 0) bits.push(`takes ${-d}`);
      if (d > 0) bits.push(`heals ${d}`);
      if (a.x !== u.x || a.y !== u.y) bits.push('is moved');
      if (a.quieting > u.quieting) bits.push(a.quieting >= RULES.maxQuieting - 1 && u.side === 'squad' ? `<span class="warn">Quieting ${a.quieting}: one more Ichor and they turn to chalk</span>` : `Quieting ${a.quieting}`);
      if (u.side === 'squad' && a.dread >= RULES.shakenAt && u.dread < RULES.shakenAt) bits.push('<span class="warn">is shaken</span>');
      if (a.quieting < u.quieting) bits.push(`sheds Quieting (${a.quieting})`);
      if (a.hushed && !u.hushed) bits.push('is held still');
    }
    if (bits.length) parts.push(`${esc(nameOf(ctl, s, u.id))} ${bits.join(', ')}`);
  }
  const calmer = s.units.filter((u) => !u.dead && u.side === 'squad' && (f.after.units.find((x) => x.id === u.id)?.dread ?? u.dread) < u.dread);
  if (calmer.length > 1) parts.push('the squad steadies (Dread −1)');
  else if (calmer.length) parts.push(`${esc(nameOf(ctl, s, calmer[0].id))} Dread −${calmer[0].dread - f.after.units.find((x) => x.id === calmer[0].id)!.dread}`);
  const cancelled = s.strikes.filter((st) => !f.after.strikes.some((x) => x.by === st.by) && !unitById(f.after, st.by)?.dead).length;
  for (const e of f.events) if (e.type === 'strikeTurned') parts.push(`${esc(nameOf(ctl, s, e.by))}'s strike moves a tile${unitAt(f.after, e.to) ? ` onto ${esc(nameOf(ctl, s, unitAt(f.after, e.to)!.id))}` : ', onto empty ground'}`);
  const snuffed = f.events.filter((e) => e.type === 'snuffed').length;
  if (snuffed) parts.push(snuffed === 1 ? 'a dashed circle is put out' : `${snuffed} dashed circles are put out`);
  if (cancelled) parts.push(`${cancelled === 1 ? 'a strike is' : `${cancelled} strikes are`} cancelled`);
  if (f.after.ichor > s.ichor) parts.push(`<b>+${f.after.ichor - s.ichor} Ichor</b>`);
  if (f.after.phase === 'won') parts.push('<b>the battle is won</b>');
  return parts.join(' · ') || 'Nothing changes.';
}

/** A squad tab's status: a thin health bar, then Quieting and Dread pips. */
function tabStatus(u: Unit): string {
  const pip = (n: number, max: number, cls: string) => Array.from({ length: max }, (_, i) => `<i class="${cls} ${i < n ? 'on' : ''}"></i>`).join('');
  return `<span class="sr-only">, ${u.hp} of ${u.maxHp} health, Quieting ${u.quieting}, Dread ${u.dread}</span><span class="tstat" aria-hidden="true"><span class="thp"><i style="width:${(Math.max(0, u.hp) / u.maxHp) * 100}%"></i></span><span class="tpips" title="Quieting ${u.quieting}/${RULES.maxQuieting}">${pip(u.quieting, RULES.maxQuieting, 'q')}</span><span class="tpips" title="Dread ${u.dread}/${RULES.maxDread}">${pip(u.dread, RULES.maxDread, u.dread >= RULES.shakenAt ? 'd shaken' : 'd')}</span></span>`;
}

/** Everything about one unit, for the card a long press (or right-click) opens on the board. */
export function statusCard(ctl: Controller, id: number): string {
  const s = ctl.state;
  const u = unitById(s, id);
  if (!u || u.dead) return '';
  const row = (label: string, v: number, max: number, cls: string, note: string) =>
    `<div class="srow"><span>${label}</span><span class="spips">${Array.from({ length: max }, (_, i) => `<i class="${cls} ${i < v ? 'on' : ''}"></i>`).join('')}</span><span class="note">${note}</span></div>`;
  const hp = `<div class="srow"><span>Health</span><span class="sbar"><i class="${u.side}" style="width:${(Math.max(0, u.hp) / u.maxHp) * 100}%"></i></span><span class="note">${u.hp}/${u.maxHp}</span></div>`;
  const lines: string[] = [];
  let head = '';
  if (u.side === 'squad') {
    const def = SQUAD[u.kind as SquadKind];
    const name = u.memberId !== undefined && ctl.names[u.memberId] ? ctl.names[u.memberId] : def.name;
    head = `<b>${esc(name)}</b><span class="note">${u.upgrades?.length ? `${RANKS[u.upgrades.length].name} ` : ''}${def.name} · ${u.ap} action${u.ap === 1 ? '' : 's'} left</span>`;
    lines.push(hp);
    lines.push(row('Quieting', u.quieting, RULES.maxQuieting, 'q', u.quieting >= RULES.maxQuieting - 1 ? 'one more Ichor: chalk' : u.quieting >= RULES.quietingBonusAt - (u.mods?.quietEarly ?? 0) ? '+1 damage' : `${u.quieting}/${RULES.maxQuieting}`));
    lines.push(row('Dread', u.dread, RULES.maxDread, u.dread >= RULES.shakenAt ? 'd shaken' : 'd', u.dread >= RULES.shakenAt ? 'shaken' : `shaken at ${RULES.shakenAt}`));
    const extra: string[] = [];
    if (u.memberId !== undefined && ctl.about[u.memberId]) extra.push(esc(ctl.about[u.memberId]));
    for (const k of u.upgrades ?? []) extra.push(`<b>${UPGRADES[k].name}:</b> ${UPGRADES[k].effect}`);
    const wards = (u.mods?.quietWard ?? 0) - (u.wardsUsed ?? (u.wardUsed ? 1 : 0));
    if (wards > 0) extra.push(`<b>Warded:</b> the next ${wards > 1 ? `${wards} Quietings an enemy gives` : 'Quieting an enemy gives'} this battle slide${wards > 1 ? '' : 's'} off.`);
    if (u.grieving) extra.push('<b>Grieving:</b> +1 damage for the rest of this battle.');
    if (u.mods?.chantWard) extra.push('<b>Knows the hymns:</b> a Chanter\'s song can\'t Quiet them.');
    if (u.mods?.fleeMove && u.hp * 2 < u.maxHp) extra.push(`<b>Running scared:</b> moves ${u.mods.fleeMove} tiles further while below half HP.`);
    const aimed = s.strikes.filter((st) => [st.target, ...(st.area ?? [])].some((p) => p.x === u.x && p.y === u.y));
    if (aimed.length) extra.push(`<span class="warn">Under attack: ${aimed.map((st) => (st.damage ? `${st.damage} damage` : `+${st.quieting} Quieting`)).join(' and ')} next enemy turn unless moved or stopped.</span>`);
    lines.push(...extra.map((x) => `<p>${x}</p>`));
  } else if (u.side === 'enemy') {
    const def = ENEMIES[u.kind as EnemyKind];
    const st = s.strikes.find((x) => x.by === u.id);
    const target = st ? unitAt(s, st.target) : undefined;
    head = `<b>${u.elite ? `${ELITES[u.elite].name} ` : ''}${def.name}</b><span class="note">${isHeavy(u) ? 'Heavy: can\'t be pushed or hushed' : u.elite ? 'Elite' : 'Enemy'}</span>`;
    lines.push(hp, `<p>${esc(def.blurb)}</p>`, ...enemyNotes(u).map((x) => `<p>${x}</p>`));
    if (st && def.reach === 'toll') lines.push(`<p><span class="warn">Next enemy turn: tolls its bell. Everyone of yours within ${RULES.tollReach} is pushed a step straight away from it.</span></p>`);
    else lines.push(`<p>${st ? `<span class="warn">Next enemy turn: ${st.damage ? `strikes for ${st.damage}${st.area ? ' (and the tiles around)' : ''}` : `+${st.quieting} Quieting`}${target ? ` on ${esc(nameOf(ctl, s, target.id))}` : ' on an empty tile'}.${st.mark !== undefined && RULES.lunge ? ' It follows them: one tile away is not enough, two clear tiles are.' : ''}</span>` : 'No strike planned yet.'}</p>`);
    if (u.hushed) lines.push('<p><b>Hushed:</b> cannot move next enemy turn.</p>');
  } else {
    const def = NEUTRALS[u.kind as NeutralKind];
    head = `<b>${def.name}</b><span class="note">Protect them</span>`;
    lines.push(hp, `<p>${esc(def.blurb)}</p>`);
  }
  return `<div class="shead">${head}</div>${lines.join('')}`;
}

/** What sets this enemy apart from others of its kind: its elite gift, stolen Ichor, a rallied Mother. */
function enemyNotes(u: Unit): string[] {
  const out: string[] = [];
  if (u.elite) out.push(`<b>Elite, ${ELITES[u.elite].name}:</b> ${ELITES[u.elite].effect} (+${ELITE_HP} HP)`);
  if (u.stolen) out.push(`<b>Carrying ${u.stolen} stolen Ichor:</b> it bleeds back when this one dies.`);
  if (u.rallied) out.push('<b>Rallied:</b> she has called a Chanter to her side.');
  return out;
}

/** The battle's win condition, in a few words for the status bar. */
function goal(s: Controller['state']): string {
  const o = s.objective;
  if (o.type === 'survive') return `Survive: round ${Math.min(s.round, o.rounds)} of ${o.rounds}`;
  if (o.type === 'boss') {
    const b = bossOf(s);
    return b ? `Boss: ${ENEMIES[b.kind as EnemyKind].name} ${Math.max(0, b.hp)}/${b.maxHp}` : 'Bring down the boss';
  }
  if (o.type === 'escort') {
    const cart = s.units.find((u) => u.kind === 'cart' && !u.dead);
    return cart ? `Wren's cart: ${o.toX - cart.x} tiles to go` : `The cart is lost. Survive: round ${Math.min(s.round, o.rounds)} of ${o.rounds}`;
  }
  if (o.type === 'valves') return `Valves shut: ${s.shut?.length ?? 0} of ${o.tiles.length}`;
  if (o.type === 'salvage') {
    const lost = s.lostBarrels?.length ?? 0;
    return `Barrels taken: ${s.salvaged?.length ?? 0} of ${o.tiles.length}${lost ? `, ${lost} lost` : ''}`;
  }
  if (o.type === 'reach') {
    const squad = s.units.filter((u) => u.side === 'squad' && !u.dead);
    return `At the far edge: ${squad.filter((u) => u.y === o.row).length} of ${squad.length}`;
  }
  return 'Kill every enemy';
}

/** The selected unit has a gold ability it can use right now. */
function ichorReady(ctl: Controller): boolean {
  const u = ctl.selected !== null ? unitById(ctl.state, ctl.selected) : undefined;
  if (!u || u.dead || ctl.state.phase !== 'player') return false;
  return SQUAD[u.kind as SquadKind].abilities.some((id) => ABILITIES[id].ichor > 0 && abilityTargets(ctl.state, u.id, id).length > 0);
}

let lastAim = '';

function render(ctl: Controller): void {
  const s = ctl.state;
  const playing = s.phase === 'player' && !ctl.busy;

  const pips = (n: number, on: number, cls: string) => Array.from({ length: n }, (_, i) => `<span class="${cls} ${i < on ? 'on' : ''}"></span>`).join('');
  $('status').innerHTML =
    `<span class="stat">Round <b>${s.round}</b>${s.round > RULES.lastRound - 5 && s.objective.type !== 'survive' ? ` <b style="color:var(--crack)">of ${RULES.lastRound}</b>` : ''}</span>` +
    `<span class="stat ${ichorReady(ctl) ? 'ready' : ''}" title="Battle Ichor: 2 at the start, +1 for every kill. It is this battle's own and never comes out of the company's stock.">Ichor <span class="pips" aria-hidden="true">${pips(RULES.ichorPool, s.ichor, 'pip')}</span><span class="sr-only">${s.ichor} of ${RULES.ichorPool}</span>${s.ichor < RULES.ichorPool ? '<span class="note"> +1 a kill</span>' : ''}</span>` +
    `<span class="stat">Spasm <span class="pips" aria-hidden="true">${pips(s.spasmInterval, s.spasmInterval - s.spasmIn, 'seg')}</span><span class="sr-only">in ${s.spasmIn} round${s.spasmIn === 1 ? '' : 's'}</span>${s.spasmIn === 1 ? ' <b style="color:var(--crack)">next</b>' : ''}</span>` +
    `<span class="stat">Enemies <b>${enemiesRemaining(s)}</b></span>` +
    `<span class="stat objective">${goal(s)}</span>`;

  $('tabs').innerHTML = s.units
    .filter((u) => u.side === 'squad')
    .map((u) => {
      const brink = !u.dead && u.quieting >= RULES.maxQuieting - 1;
      const note = u.dead ? (u.deathCause === 'quiet' ? 'Quiet' : 'lost') : brink ? 'one Ichor from chalk' : `${u.ap} action${u.ap === 1 ? '' : 's'}${u.dread >= RULES.shakenAt ? ', shaken' : ''}`;
      return `<button type="button" class="tab ${u.id === ctl.selected ? 'on' : ''} ${brink ? 'brink' : ''}" data-unit="${u.id}" aria-pressed="${u.id === ctl.selected}" ${u.dead ? 'disabled' : ''}>${esc(u.memberId !== undefined && ctl.names[u.memberId] ? ctl.names[u.memberId].split(' ')[0] : SQUAD[u.kind as SquadKind].name)}${rankMark(u)}<small>${note}</small>${u.dead ? '' : tabStatus(u)}</button>`;
    })
    .join('');

  const u = ctl.selected !== null ? unitById(s, ctl.selected) : undefined;
  if (!u || u.dead) {
    $('card').innerHTML = '<p class="note">Select a unit.</p>';
    $('acts').innerHTML = '';
    $('quick').innerHTML = '';
  } else {
    const def = SQUAD[u.kind as SquadKind];
    const meter = (label: string, v: number, max: number, color: string, note: string) =>
      `<div class="meter"><span>${label}</span><div class="bar"><i style="width:${(Math.max(0, v) / max) * 100}%;background:${color}"></i></div><span class="note">${note}</span></div>`;
    $('card').innerHTML =
      (u.memberId !== undefined && ctl.names[u.memberId] ? `<h3>${esc(ctl.names[u.memberId])}</h3><p class="note role">${u.upgrades?.length ? `${RANKS[u.upgrades.length].name} ` : ''}${def.name}</p>${ctl.about[u.memberId] ? `<p class="about">${esc(ctl.about[u.memberId])}</p>` : ''}` : `<h3>${def.name}</h3>`) +
      meter('Health', u.hp, u.maxHp, 'var(--bone)', `${u.hp}/${u.maxHp}`) +
      meter('Dread', u.dread, RULES.maxDread, '#9a6fa0', u.dread >= RULES.shakenAt ? 'shaken' : `${u.dread}/${RULES.maxDread}`) +
      meter('Quieting', u.quieting, RULES.maxQuieting, 'var(--ichor)', u.quieting >= RULES.quietingBonusAt ? `${u.quieting}/4, +1 dmg` : `${u.quieting}/4`);
    const off = !playing || u.ap < 1;
    const grazers = RULES.disengageDamage ? disengagers(s, u) : [];
    let html = `<button type="button" class="act ${ctl.mode === 'move' ? 'on' : ''}" data-mode="move" aria-pressed="${ctl.mode === 'move'}" ${off ? 'disabled' : ''}><b>${abilityIcon('move')}Move</b><span class="cost">1 action<kbd>${slotKey(0)}</kbd></span><span class="desc">Up to ${Math.max(1, def.move + (u.mods?.move ?? 0))} tiles. Gold squares show where.${grazers.length ? ` <span class="warn">Next to ${grazers.length > 1 ? `${grazers.length} enemies` : nameOf(ctl, s, grazers[0].id)}: walking away costs ${grazers.length * RULES.disengageDamage} HP.</span>` : ''}</span></button>`;
    // The same choices as compact chips for the phone's pinned bar.
    let quick = `<button type="button" class="chip ${ctl.mode === 'move' ? 'on' : ''}" data-mode="move" aria-pressed="${ctl.mode === 'move'}" ${off ? 'disabled' : ''}>${abilityIcon('move')}Move</button>`;
    // Burning Ichor into the next free ability.
    const pw = ctl.power;
    const canBurn = playing && !off && !(u.acted && RULES.oneAbilityPerRound) && s.ichor >= RULES.empowerCost && def.abilities.some((id) => canEmpower(id));
    const burnChalks = u.quieting >= RULES.maxQuieting - 1;
    html = `<button type="button" class="act burn ${pw ? 'on' : ''}" data-power aria-pressed="${pw}" ${canBurn || pw ? '' : 'disabled'}><b>${abilityIcon('burn')}Burn Ichor${pw ? ': on' : ''}</b><span class="cost ich">+${RULES.empowerCost} Ichor, +1 Quieting<kbd>${keyLabel(keyFor('burn'))}</kbd></span><span class="desc">${pw ? 'The next free ability below is burnt: read its gold line. Press again to take it back.' : 'Burn Ichor into a free ability: it hits harder or reaches further.'}${burnChalks ? ' <span class="warn">Burning it turns them to chalk.</span>' : ''}${s.ichor < RULES.empowerCost ? ' No Ichor left.' : ''}</span></button>` + html;
    quick = `<button type="button" class="chip ich burn ${pw ? 'on' : ''}" data-power aria-pressed="${pw}" title="Burn Ichor into the next free ability (Q)" ${canBurn || pw ? '' : 'disabled'}>${abilityIcon('burn')}Burn</button>` + quick;
    for (const [i, id] of def.abilities.entries()) {
      const a = ABILITIES[id];
      const burnt = pw && canEmpower(id);
      const noIchor = abilityCost(id, burnt) > s.ichor;
      const acted = !off && !!u.acted && RULES.oneAbilityPerRound;
      const noForm = pw && !canEmpower(id);
      const none = !off && !acted && !noIchor && !noForm && abilityTargets(s, u.id, id, burnt).length === 0;
      const chalks = (!!a.ichor || burnt) && u.quieting >= RULES.maxQuieting - 1;
      quick += `<button type="button" class="chip ${a.ichor ? 'ich' : ''} ${chalks ? 'chalks' : ''} ${ctl.mode === id ? 'on' : ''}" data-mode="${id}" aria-pressed="${ctl.mode === id}" title="${esc(a.description)}${a.ichor ? ' Costs 1 Ichor and gives the user 1 Quieting.' : ''}" ${off || acted || none || noIchor || noForm ? 'disabled' : ''}>${abilityIcon(id)}${a.name}</button>`;
      html += `<button type="button" class="act ${ctl.mode === id ? 'on' : ''}" data-mode="${id}" aria-pressed="${ctl.mode === id}" ${off || acted || none || noIchor || noForm ? 'disabled' : ''}><b>${abilityIcon(id)}${a.name}</b><span class="cost ${a.ichor || burnt ? 'ich' : ''}">1 action${a.ichor || burnt ? ` + ${abilityCost(id, burnt)} Ichor, +1 Quieting` : ''}<kbd>${slotKey(i + 1)}</kbd></span><span class="desc">${a.description}${burnt ? ` <span class="burnt">${esc(a.empowered!)}</span>` : ''}${noForm ? ' Has no burnt form: it already runs on Ichor.' : ''}${(u.upgrades ?? []).filter((k) => UPGRADES[k].ability === id).map((k) => ` <span class="up">${UPGRADES[k].name}: ${UPGRADES[k].effect}</span>`).join('')}${chalks ? ' <span class="warn">Using it turns them to chalk.</span>' : ''}${acted ? ' Already used an ability this round.' : ''}${none ? ' No target in reach.' : ''}${noIchor ? ' No Ichor left.' : ''}</span></button>`;
    }
    const done = playing && ctl.ready().length === 0;
    $('acts').innerHTML = (done ? '<p class="hint">Everyone has acted this round. End the turn.</p>' : '') + html;
    const who = u.memberId !== undefined && ctl.names[u.memberId] ? ctl.names[u.memberId].split(' ')[0] : def.name;
    $('quick').innerHTML = `<span class="who">${esc(who)} · ${u.ap} action${u.ap === 1 ? '' : 's'}</span>${quick}`;
  }

  const fore = $('fore');
  const f = playing ? ctl.forecast() : null;
  if (f && ctl.mode && ctl.mode !== 'move') {
    fore.hidden = false;
    // Keep the bar clear of the target: at the top of the board when aiming low, at the foot when aiming high.
    fore.classList.toggle('top', !!ctl.aim && ctl.aim.y >= s.height / 2);
    fore.innerHTML = `<span class="what"><b>${ABILITIES[ctl.mode].name}:</b> ${forecastText(ctl, f)}</span>` + (ctl.armed ? `<span class="fore-btns"><button class="btn" type="button" data-fore="cancel">Cancel</button>${ctl.chalksSelf() ? '<button class="btn danger" type="button" data-fore="go">Turn to chalk</button>' : '<button class="btn primary" type="button" data-fore="go">Do it</button>'}</span>` : '');
  } else if (playing && ctl.armed && ctl.mode === 'move' && ctl.aim) {
    fore.hidden = false;
    fore.classList.toggle('top', ctl.aim.y >= s.height / 2);
    const mover = unitById(s, ctl.selected!);
    const aim = ctl.aim;
    const cost = mover ? disengagers(s, mover).filter((e) => Math.abs(e.x - aim.x) + Math.abs(e.y - aim.y) > 1).length * RULES.disengageDamage : 0;
    fore.innerHTML = `<span class="what"><b>Move:</b> walk here.${cost ? ` <span class="warn">Stepping away costs ${cost} HP.</span>` : ''} Tap the square again, or Do it.</span><span class="fore-btns"><button class="btn" type="button" data-fore="cancel">Cancel</button><button class="btn primary" type="button" data-fore="go">Do it</button></span>`;
  } else fore.hidden = true;
  $('zone-btn').classList.toggle('on', ctl.showZone);

  ($('undo') as HTMLButtonElement).disabled = !ctl.canUndo();
  // On a phone the enemy card floats just above the squad tabs and buttons, whatever their height.
  const panelEl = document.querySelector<HTMLElement>('#battle .panel');
  if (panelEl) document.body.style.setProperty('--panel-h', `${panelEl.offsetHeight}px`);
  // While the enemies take their turn, the button hurries them along instead.
  const moving = ctl.busy && s.phase !== 'won' && s.phase !== 'lost';
  ($('end-turn') as HTMLButtonElement).disabled = !playing && !moving;
  $('end-turn').textContent = moving ? 'Hurry ⏩' : 'End turn';
  $('end-turn').classList.toggle('hurry', moving);
  $('end-turn').classList.toggle('pulse', playing && ctl.ready().length === 0);
  $('log').innerHTML = ctl.log.map((l) => `<li>${esc(l)}</li>`).join('');
  // The keyboard's aim, read out when it moves.
  const aimKey = ctl.cursor ? `${ctl.cursor.x},${ctl.cursor.y},${ctl.mode}` : '';
  if (aimKey !== lastAim) {
    lastAim = aimKey;
    if (ctl.cursor) $('sr-aim').textContent = tileWords(ctl, ctl.cursor);
  }

  const foe = ctl.inspected !== null ? unitById(s, ctl.inspected) : undefined;
  if (foe && !foe.dead && foe.side === 'neutral') {
    const def = NEUTRALS[foe.kind as NeutralKind];
    const threat = s.strikes.filter((st) => st.target.x === foe.x && st.target.y === foe.y).reduce((n, st) => n + st.damage, 0);
    $('foe').innerHTML = `<div class="foe"><b>${def.name}</b> · ${foe.hp}/${foe.maxHp} HP<br>${def.blurb}<br>${threat ? `Will take ${threat} next turn unless you stop it.` : 'Not threatened this turn.'}</div>`;
  } else if (foe && !foe.dead) {
    const def = ENEMIES[foe.kind as EnemyKind];
    const strike = s.strikes.find((st) => st.by === foe.id);
    const notes = enemyNotes(foe);
    $('foe').innerHTML = `<div class="foe"><b>${foe.elite ? `${ELITES[foe.elite].name} ` : ''}${def.name}</b> · ${foe.hp}/${foe.maxHp} HP<br>${def.blurb}<br>${notes.length ? `${notes.join('<br>')}<br>` : ''}${strike ? (def.reach === 'toll' ? `Will toll next turn: everyone within ${RULES.tollReach} is pushed a step away.` : `Will strike for ${strike.damage} next turn.`) : 'No strike planned.'}</div>`;
  } else $('foe').innerHTML = '';

  // The end of the battle is played by the aftermath (aftermath.ts); during play the card stays hidden.
  if (s.phase === 'player') $('end').hidden = true;
}
