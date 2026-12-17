// The end of a battle, before the report: a held moment on the board, then a card with one line about
// this fight and a roll call of the squad, then the way back to the gate.
import type { Report } from '../core/campaign';
import { RULES, SQUAD } from '../core/data';
import type { BattleState, SquadKind, Unit } from '../core/types';
import { spriteUrl } from './pixelArt';

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const WORDS = ['no one', 'one', 'both', 'all three', 'all four'];

export interface Ending {
  won: boolean;
  title: string;
  /** One or two sentences about what happened in this fight. */
  line: string;
  /** Health as the fight ended, by member name (the report shows it after the rest). */
  hp: Record<string, [number, number]>;
  /** How each member ended the fight, by name: Quieting, Dread and kills, before the rest at the gate. */
  stats?: Record<string, { quieting: number; dread: number; kills: number }>;
  /** The act's last battle, won: words held over the still board before the card. */
  held?: string;
}

/** The title and the one line for the end of a battle, from what happened in it. */
export function ending(s: BattleState, names: Record<number, string>): Ending {
  const first = (u: Unit | undefined) => (u?.memberId !== undefined && names[u.memberId] ? names[u.memberId].split(' ')[0] : u ? SQUAD[u.kind as SquadKind]?.name ?? 'Someone' : 'Someone');
  const squad = s.units.filter((u) => u.side === 'squad');
  const fallen = squad.filter((u) => u.dead).sort((a, b) => (a.diedRound ?? 0) - (b.diedRound ?? 0));
  const standing = squad.filter((u) => !u.dead);
  const how = (u: Unit) => (u.deathCause === 'fell' ? 'fell into the Wound' : u.deathCause === 'quiet' ? 'turned to chalk' : 'did not get up');
  const won = s.phase === 'won';
  const parts: string[] = [];
  if (won) {
    const o = s.objective;
    const blow = s.lastBlow ? s.units.find((u) => u.id === s.lastBlow!.by) : undefined;
    const fled = s.units.some((u) => u.side === 'enemy' && u.deathCause === 'fled');
    if (o.type === 'valves') parts.push(blow && s.lastBlow?.what === 'valve' ? `${first(blow)} shut the last valve on round ${s.lastBlow.round}.` : 'The last valve was shut from below.');
    else if (o.type === 'salvage') {
      const got = s.salvaged?.length ?? 0;
      parts.push(`${blow && s.lastBlow?.what === 'barrel' ? `${first(blow)} took the last barrel on round ${s.lastBlow.round}. ` : ''}${got === o.tiles.length ? `All ${got} barrels came out.` : `${got} of ${o.tiles.length} barrels came out; the Wound has the rest.`}`);
    } else if (o.type === 'reach') parts.push(`They made it across on round ${s.round}.`);
    else if (o.type === 'survive' || o.type === 'escort') parts.push(`They held until round ${s.round - 1}.`);
    else if (fled) parts.push(blow ? `${first(blow)} struck the last blow that mattered, and the rest of them fled.` : 'The rest of them fled.');
    else {
      // The last enemy to die may have gone some other way than a blow (a pit, the Spasm, its own side's strike).
      const foes = s.units.filter((u) => u.side === 'enemy' && u.dead);
      const lastRound = Math.max(0, ...foes.map((u) => u.diedRound ?? 0));
      const lastFoe = foes.filter((u) => u.diedRound === lastRound).at(-1);
      if (blow && s.lastBlow?.what === 'kill' && s.lastBlow.round >= lastRound) parts.push(`${first(blow)} struck the last blow on round ${s.lastBlow.round}.`);
      else if (lastFoe?.deathCause === 'fell') parts.push(`The last of them went into the Wound on round ${lastRound || s.round}.`);
      else parts.push(`The last of them fell on round ${lastRound || s.round}.`);
    }
  } else if (standing.length) parts.push(s.objective.type === 'salvage' ? 'Every barrel went into the Wound.' : 'The ground gave way under the fight.');
  else {
    const last = fallen[fallen.length - 1];
    parts.push(`${first(last)} was the last to fall, on round ${last?.diedRound ?? s.round}.`);
  }
  const lost = won || standing.length ? fallen : fallen.slice(0, -1);
  if (lost.length > 2) parts.push(`${lost.length} of them did not come back.`);
  else for (const u of lost) parts.push(`${first(u)} ${how(u)} on round ${u.diedRound ?? s.round}.`);
  if (won && !fallen.length) parts.push(`${WORDS[squad.length] ?? 'Everyone'} came back.`.replace(/^./, (c) => c.toUpperCase()));
  const title = won ? 'The field is quiet' : standing.length ? 'The Wound takes the field' : 'The company is gone';
  const hp: Record<string, [number, number]> = {};
  const stats: NonNullable<Ending['stats']> = {};
  for (const u of squad) {
    const n = u.memberId !== undefined ? names[u.memberId] : undefined;
    if (!n) continue;
    if (!u.dead) hp[n] = [u.hp, u.maxHp];
    stats[n] = { quieting: u.quieting, dread: u.dread, kills: u.kills ?? 0 };
  }
  return { won, title, line: parts.join(' '), hp, stats };
}

/** A row of small marks, filled up to `v` of `max`, as the battle's own pips draw them. */
function pips(v: number, max: number, cls: string): string {
  return `<span class="dots ${cls}">${Array.from({ length: max }, (_, i) => `<i class="${i < v ? 'on' : ''}"></i>`).join('')}</span>`;
}

/**
 * The roll call: for each who came back, health, Quieting and Dread as the fight ended, kills, and
 * anything that needs seeing to (one Ichor from chalk, shaken, a new injury, a new rank); then the fallen.
 */
function rollCall(r: Report, end: Ending): string {
  const rows = [
    ...r.back.map((m) => {
      const up = r.promoted?.find((p) => p.name === m.name);
      const hurt = r.wounded.find((w) => w.name === m.name);
      const [hp, max] = end.hp[m.name] ?? [m.hp, m.maxHp];
      const st = end.stats?.[m.name] ?? { quieting: 0, dread: m.dread, kills: 0 };
      const pct = Math.max(0, Math.min(100, (hp / max) * 100));
      const flags = [
        st.quieting >= RULES.maxQuieting - 1 ? '<span class="rflag bad">One more Ichor turns them to chalk</span>' : '',
        // r.back holds Dread after the rest at the gate: what they carry into the next battle.
        m.dread >= RULES.shakenAt
          ? '<span class="rflag bad">Still shaken after the rest: one action less next battle</span>'
          : st.dread >= RULES.shakenAt
            ? '<span class="rflag">Shaken in this fight; the rest at the gate steadies them</span>'
            : '',
        hurt ? `<span class="rflag bad">Injured: ${esc(hurt.wound)}</span>` : '',
        up ? `<span class="rflag up">Now ${esc(up.rank)}: choose an upgrade at the gate</span>` : '',
      ].join('');
      return `<li><img src="${spriteUrl(m.kind, m.name)}" alt="" width="44" height="44"><span class="who">
        <span class="top"><b>${esc(m.name)}</b><span class="note">${st.kills ? `${st.kills} kill${st.kills === 1 ? '' : 's'}` : ''}</span></span>
        <span class="hp"><i style="width:${pct}%"></i></span>
        <span class="stats"><span>${hp}/${max} HP</span><span title="Quieting">Quieting ${pips(st.quieting, RULES.maxQuieting, 'quiet')}</span><span title="Dread">Dread ${pips(st.dread, RULES.maxDread, 'dread')}</span></span>
        ${flags ? `<span class="flags">${flags}</span>` : ''}
      </span></li>`;
    }),
    ...r.fallen.map((m) => {
      const k = end.stats?.[m.name]?.kills ?? 0;
      return `<li class="fallen"><img src="${spriteUrl(m.kind, m.name)}" alt="" width="44" height="44"><span class="who"><b>${esc(m.name)}</b><span class="note">${esc(m.how)}${k ? ` · ${k} kill${k === 1 ? '' : 's'}` : ''}</span></span></li>`;
    }),
  ];
  return rows.map((h, i) => h.replace('<li', `<li style="--i:${i}"`)).join('');
}

/**
 * Play the end of a battle in `el` (over the board). The board's own moment plays first with nothing to
 * press; a tap skips ahead. `k` scales every pause (the Speed setting).
 */
export function playAftermath(
  el: HTMLElement,
  end: Ending,
  report: Report | null,
  k: number,
  hooks: { moment(won: boolean, ms: number): void; dim(alpha: number): void; onReturn(): void },
): void {
  const company = !end.won && !report?.back.length;
  // The act's last battle holds longer, with a line of its own over the still board.
  const hold = (end.held ? 4200 : end.won ? 2200 : company ? 3400 : 2800) * k;
  const step = 450 * k;
  // Out from the board's box to the page itself, so the card and its bar sit over the whole screen
  // (the board's box contains anything fixed inside it).
  if (el.parentElement !== document.body) document.body.append(el);
  document.body.classList.add('battle-over');
  el.hidden = false;
  el.className = 'end held';
  el.innerHTML = end.held ? `<p class="held-line">${esc(end.held)}</p>` : '';
  hooks.moment(end.won, hold);
  let shown = false;
  const timers: number[] = [];
  const card = () => {
    if (shown) return;
    shown = true;
    timers.forEach((t) => window.clearTimeout(t));
    const rows = report ? rollCall(report, end) : '';
    const n = (report?.back.length ?? 0) + (report?.fallen.length ?? 0);
    el.className = `end card ${end.won ? 'won' : 'lost'}`;
    el.style.setProperty('--step', `${step}ms`);
    el.innerHTML = `<div class="after-card">
      <h2>${esc(end.title)}</h2>
      <p class="after-line">${esc(end.line)}</p>
      ${rows ? `<ul class="roll">${rows}</ul>` : ''}
      <div class="after-acts" style="--i:${n + 1}">
        <button class="btn" type="button" data-peek disabled>Look at the field</button>
        <button class="btn primary" type="button" data-return disabled>${end.won ? 'Back to the gate' : 'Read the Ledger'}</button>
      </div>
    </div>
    <div class="peek-bar"><span>The battle is over.</span><button class="btn" type="button" data-unpeek>Show the card</button><button class="btn primary" type="button" data-return>${end.won ? 'Back to the gate' : 'Read the Ledger'}</button></div>`;
    // The buttons wake once the roll call has been read out.
    timers.push(window.setTimeout(() => el.querySelectorAll<HTMLButtonElement>('.after-acts button').forEach((b) => (b.disabled = false)), 1400 + (n + 1) * step + 300));
  };
  timers.push(window.setTimeout(card, hold));
  el.onclick = (e) => {
    const t = e.target as HTMLElement;
    if (!shown) return card();
    if (t.closest('[data-return]:not([disabled])')) {
      document.body.classList.remove('battle-over');
      return hooks.onReturn();
    }
    if (t.closest('[data-peek]:not([disabled])')) {
      el.classList.add('peek');
      hooks.dim(0.08);
      return;
    }
    if (t.closest('[data-unpeek]')) {
      el.classList.remove('peek');
      el.classList.add('settled');
      hooks.dim(end.won ? 0.35 : 0.7);
      return;
    }
    // A tap on the card while it reads out finishes it at once.
    if (!el.classList.contains('settled')) {
      el.classList.add('settled');
      el.querySelectorAll<HTMLButtonElement>('.after-acts button').forEach((b) => (b.disabled = false));
    }
  };
}
