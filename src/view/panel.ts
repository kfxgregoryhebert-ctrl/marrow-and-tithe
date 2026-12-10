// The side panel, status bar and end screen, rendered as plain DOM from the controller.
import { unitById } from '../core/board';
import { ABILITIES, ENEMIES, NEUTRALS, RULES, SQUAD } from '../core/data';
import { bossOf, enemiesRemaining } from '../core/battle';
import { abilityTargets } from '../core/battle';
import type { EnemyKind, NeutralKind, SquadKind } from '../core/types';
import type { Controller, Mode } from './controller';

const $ = (id: string) => document.getElementById(id)!;

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function bindPanel(ctl: Controller, onReturn: () => void): void {
  $('tabs').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-unit]');
    if (b) ctl.select(Number(b.dataset.unit));
  });
  $('quick').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-mode]');
    if (b && !b.disabled) ctl.setMode(b.dataset.mode as Mode);
  });
  $('acts').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-mode]');
    if (b && !b.disabled) ctl.setMode(b.dataset.mode as Mode);
  });
  $('undo').addEventListener('click', () => ctl.undo());
  $('end-turn').addEventListener('click', () => void ctl.endTurn());
  $('end').addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('[data-return]')) onReturn();
  });
  document.addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).closest?.('input, textarea')) return;
    if (document.body.dataset.screen !== 'battle') return;
    const k = e.key.toLowerCase();
    if (k === 'e') void ctl.endTurn();
    else if (k === 'z') ctl.undo();
    else if (['1', '2', '3'].includes(k)) {
      const u = ctl.state.units.filter((x) => x.side === 'squad')[Number(k) - 1];
      if (u) ctl.select(u.id);
    }
  });
  ctl.onChange(() => render(ctl));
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
  if (o.type === 'reach') {
    const squad = s.units.filter((u) => u.side === 'squad' && !u.dead);
    return `At the far edge: ${squad.filter((u) => u.y === o.row).length} of ${squad.length}`;
  }
  return 'Kill every enemy';
}

function render(ctl: Controller): void {
  const s = ctl.state;
  const playing = s.phase === 'player' && !ctl.busy;

  const pips = (n: number, on: number, cls: string) => Array.from({ length: n }, (_, i) => `<span class="${cls} ${i < on ? 'on' : ''}"></span>`).join('');
  $('status').innerHTML =
    `<span class="stat">Round <b>${s.round}</b>${s.round > RULES.lastRound - 5 && s.objective.type !== 'survive' ? ` <b style="color:var(--crack)">of ${RULES.lastRound}</b>` : ''}</span>` +
    `<span class="stat" title="Battle Ichor: 2 at the start, +1 for every kill. It is this battle's own and never comes out of the company's stock.">Ichor <span class="pips">${pips(RULES.ichorPool, s.ichor, 'pip')}</span>${s.ichor < RULES.ichorPool ? '<span class="note"> +1 a kill</span>' : ''}</span>` +
    `<span class="stat">Spasm <span class="pips">${pips(s.spasmInterval, s.spasmInterval - s.spasmIn, 'seg')}</span>${s.spasmIn === 1 ? ' <b style="color:var(--crack)">next</b>' : ''}</span>` +
    `<span class="stat">Enemies <b>${enemiesRemaining(s)}</b></span>` +
    `<span class="stat objective">${goal(s)}</span>`;

  $('tabs').innerHTML = s.units
    .filter((u) => u.side === 'squad')
    .map((u) => `<button type="button" class="tab ${u.id === ctl.selected ? 'on' : ''}" data-unit="${u.id}" ${u.dead ? 'disabled' : ''}>${esc(u.memberId !== undefined && ctl.names[u.memberId] ? ctl.names[u.memberId].split(' ')[0] : SQUAD[u.kind as SquadKind].name)}<small>${u.dead ? (u.deathCause === 'quiet' ? 'Quiet' : 'lost') : `${u.ap} action${u.ap === 1 ? '' : 's'}${u.dread >= RULES.shakenAt ? ', shaken' : ''}`}</small></button>`)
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
      (u.memberId !== undefined && ctl.names[u.memberId] ? `<h3>${esc(ctl.names[u.memberId])}</h3><p class="note role">${def.name}</p>${ctl.about[u.memberId] ? `<p class="about">${esc(ctl.about[u.memberId])}</p>` : ''}` : `<h3>${def.name}</h3>`) +
      meter('Health', u.hp, u.maxHp, 'var(--bone)', `${u.hp}/${u.maxHp}`) +
      meter('Dread', u.dread, RULES.maxDread, '#9a6fa0', u.dread >= RULES.shakenAt ? 'shaken' : `${u.dread}/${RULES.maxDread}`) +
      meter('Quieting', u.quieting, RULES.maxQuieting, 'var(--ichor)', u.quieting >= RULES.quietingBonusAt ? `${u.quieting}/4, +1 dmg` : `${u.quieting}/4`);
    const off = !playing || u.ap < 1;
    let html = `<button type="button" class="act ${ctl.mode === 'move' ? 'on' : ''}" data-mode="move" ${off ? 'disabled' : ''}><b>Move</b><span class="cost">1 action</span><span class="desc">Up to ${def.move} tiles. Gold squares show where.</span></button>`;
    // The same choices as compact chips for the phone's pinned bar.
    let quick = `<button type="button" class="chip ${ctl.mode === 'move' ? 'on' : ''}" data-mode="move" ${off ? 'disabled' : ''}>Move</button>`;
    for (const id of def.abilities) {
      const a = ABILITIES[id];
      const noIchor = a.ichor > s.ichor;
      const none = !off && !noIchor && abilityTargets(s, u.id, id).length === 0;
      quick += `<button type="button" class="chip ${a.ichor ? 'ich' : ''} ${ctl.mode === id ? 'on' : ''}" data-mode="${id}" ${off || none || noIchor ? 'disabled' : ''}>${a.name}</button>`;
      html += `<button type="button" class="act ${ctl.mode === id ? 'on' : ''}" data-mode="${id}" ${off || none || noIchor ? 'disabled' : ''}><b>${a.name}</b><span class="cost ${a.ichor ? 'ich' : ''}">1 action${a.ichor ? ' + 1 Ichor' : ''}</span><span class="desc">${a.description}${none ? ' No target in reach.' : ''}${noIchor ? ' No Ichor left.' : ''}</span></button>`;
    }
    const done = playing && ctl.ready().length === 0;
    $('acts').innerHTML = (done ? '<p class="hint">Everyone has acted this round. End the turn.</p>' : '') + html;
    const who = u.memberId !== undefined && ctl.names[u.memberId] ? ctl.names[u.memberId].split(' ')[0] : def.name;
    $('quick').innerHTML = `<span class="who">${esc(who)} · ${u.ap} action${u.ap === 1 ? '' : 's'}</span>${quick}`;
  }

  ($('undo') as HTMLButtonElement).disabled = !ctl.canUndo();
  ($('end-turn') as HTMLButtonElement).disabled = !playing;
  $('end-turn').classList.toggle('pulse', playing && ctl.ready().length === 0);
  $('log').innerHTML = ctl.log.map((l) => `<li>${esc(l)}</li>`).join('');

  const foe = ctl.inspected !== null ? unitById(s, ctl.inspected) : undefined;
  if (foe && !foe.dead && foe.side === 'neutral') {
    const def = NEUTRALS[foe.kind as NeutralKind];
    const threat = s.strikes.filter((st) => st.target.x === foe.x && st.target.y === foe.y).reduce((n, st) => n + st.damage, 0);
    $('foe').innerHTML = `<div class="foe"><b>${def.name}</b> · ${foe.hp}/${foe.maxHp} HP<br>${def.blurb}<br>${threat ? `Will take ${threat} next turn unless you stop it.` : 'Not threatened this turn.'}</div>`;
  } else if (foe && !foe.dead) {
    const def = ENEMIES[foe.kind as EnemyKind];
    const strike = s.strikes.find((st) => st.by === foe.id);
    $('foe').innerHTML = `<div class="foe"><b>${def.name}</b> · ${foe.hp}/${foe.maxHp} HP<br>${def.blurb}<br>${strike ? `Will strike for ${strike.damage} next turn.` : 'No strike planned.'}</div>`;
  } else $('foe').innerHTML = '';

  const end = $('end');
  if (s.phase === 'player' || ctl.busy) end.hidden = true;
  else {
    const alive = s.units.filter((x) => x.side === 'squad' && !x.dead).length;
    end.hidden = false;
    end.innerHTML =
      s.phase === 'won'
        ? `<div><h2>The field is quiet</h2><p>Won in ${s.round} rounds with ${alive} standing. The battle's Ichor stays on the field; the company's stock was never touched.</p><button class="btn primary" type="button" data-return>Return to Lantern Gate</button></div>`
        : alive
          ? `<div><h2>The Wound takes the field</h2><p>After ${RULES.lastRound} rounds the ground gives way beneath the fight. The company is lost with it.</p><button class="btn primary" type="button" data-return>Read the Ledger</button></div>`
          : `<div><h2>The company is gone</h2><p>Fell on round ${s.round}.</p><button class="btn primary" type="button" data-return>Read the Ledger</button></div>`;
  }
}
