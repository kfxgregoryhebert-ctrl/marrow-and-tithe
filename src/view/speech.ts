// Speech on the battle board: a line in a bubble over whoever says it (a squad member, a protected
// person, an enemy, or someone off the board, heard from its edge), and the scenes made of such lines
// and a few board effects (view of act1's `Beat`s). A scene holds the board: a click or a key moves on
// a line, Esc skips the rest. A single remark (the company's own lines) just shows and fades.
import { sound, type Sfx } from '../audio';
import type { Beat, Speaker } from '../core/act1';
import { ENEMIES, SQUAD } from '../core/data';
import type { BattleState, Unit } from '../core/types';
import type { BattleScene } from './BattleScene';

export interface SpeechCtx {
  scene: BattleScene;
  state: BattleState;
  /** Squad members' names by member id. */
  names: Record<number, string>;
  /** The protected people's names, in the battle's order. */
  neutralNames: string[];
  founder: string;
  /** Writes the line into the battle log. */
  log(line: string): void;
}

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const first = (name: string) => name.split(/[ ,]/)[0];

/** Who a speaker is on this board: the unit (if on it) and the name to show. */
function resolve(ctx: SpeechCtx, who: Speaker): { unit?: Unit; name: string; edge?: 'top' | 'bottom' } | null {
  const s = ctx.state;
  const alive = (u: Unit) => !u.dead;
  if ('squad' in who) {
    const squad = s.units.filter((u) => u.side === 'squad' && alive(u));
    const u = (who.squad === true ? undefined : squad.find((x) => x.kind === who.squad)) ?? squad[0];
    if (!u) return null;
    return { unit: u, name: (u.memberId !== undefined && ctx.names[u.memberId]) || SQUAD[u.kind as keyof typeof SQUAD]?.name || 'The Tally' };
  }
  if ('named' in who) {
    const u = s.units.find((x) => x.side === 'squad' && alive(x) && x.memberId !== undefined && ctx.names[x.memberId]?.startsWith(who.named));
    if (!u) return null;
    return { unit: u, name: ctx.names[u.memberId!] };
  }
  if ('neutral' in who) {
    const u = s.units.filter((x) => x.side === 'neutral')[who.neutral];
    if (!u || u.dead) return null;
    return { unit: u, name: ctx.neutralNames[who.neutral] ?? 'Someone' };
  }
  if ('enemy' in who) {
    const u = s.units.find((x) => x.side === 'enemy' && x.kind === who.enemy && alive(x));
    if (!u) return null;
    return { unit: u, name: ENEMIES[who.enemy].name };
  }
  return { name: who.off, edge: who.from ?? 'top' };
}

let shown: HTMLElement[] = [];

/** Show one line; resolves when it has been read (its time, or `skip()`). */
export function say(ctx: SpeechCtx, who: Speaker, text: string, opts: { held?: boolean } = {}): { done: Promise<void>; skip(): void } {
  const r = resolve(ctx, who);
  const nothing = { done: Promise.resolve(), skip() {} };
  const canvas = document.querySelector<HTMLCanvasElement>('#board canvas');
  if (!r || !canvas) return nothing;
  const me = first(r.name);
  const line = text.replace(/\{founder\}/g, ctx.founder).replace(/\{me\}/g, me);
  ctx.log(`${r.name}: "${line}"`);
  const b = document.createElement('div');
  b.className = `speech ${r.unit ? r.unit.side : 'off'}${opts.held ? ' held' : ''}`;
  b.setAttribute('role', 'status');
  b.innerHTML = `<b>${esc(r.name)}</b><span>${esc(line)}</span>`;
  document.body.append(b);
  shown.push(b);
  // Over the speaker (under them if they're on the top row), or at the board's edge, kept on the board.
  const place = () => {
    const c = canvas.getBoundingClientRect();
    const W = ctx.state.width;
    const H = ctx.state.height;
    const bw = b.offsetWidth;
    const bh = b.offsetHeight;
    let x: number;
    let y: number;
    let below = false;
    if (r.unit) {
      const cx = c.left + ((r.unit.x + 0.5) / W) * c.width;
      const top = c.top + (r.unit.y / H) * c.height;
      below = top - bh - 10 < c.top;
      x = cx - bw / 2;
      y = below ? top + c.height / H + 6 : top - bh - 6;
      b.style.setProperty('--tail', `${Math.round(cx - Math.max(c.left + 4, Math.min(c.right - bw - 4, x)))}px`);
    } else {
      x = c.left + c.width / 2 - bw / 2;
      y = r.edge === 'bottom' ? c.bottom - bh - 10 : c.top + 10;
    }
    x = Math.max(c.left + 4, Math.min(c.right - bw - 4, x));
    b.style.left = `${Math.round(x + window.scrollX)}px`;
    b.style.top = `${Math.round(y + window.scrollY)}px`;
    b.classList.toggle('below', below);
  };
  place();
  requestAnimationFrame(() => b.classList.add('in'));
  sound.play('tick');
  let finish: () => void = () => {};
  const done = new Promise<void>((res) => {
    const ms = Math.min(5200, Math.max(1800, 900 + line.length * 48));
    const id = setTimeout(() => finish(), ms);
    finish = () => {
      clearTimeout(id);
      b.classList.remove('in');
      setTimeout(() => {
        b.remove();
        shown = shown.filter((x) => x !== b);
      }, 220);
      res();
    };
  });
  return { done, skip: () => finish() };
}

/** Clears any lines still showing (a new battle, the end). */
export function hush(): void {
  for (const b of shown) b.remove();
  shown = [];
}

const TINTS: Record<string, [number, number]> = { chalk: [0xe8e0d0, 0.28], blood: [0x5a0f0a, 0.32], dark: [0x050302, 0.45], clear: [0x000000, 0] };

/**
 * Play a scene's beats on the board, holding it: a click or key ends the current line, Esc the
 * whole scene. Resolves when it's over.
 */
export async function playBeats(ctx: SpeechCtx, beats: Beat[]): Promise<void> {
  if (!beats.length) return;
  const hint = document.createElement('p');
  hint.className = 'speech-hint';
  hint.textContent = 'Click or press a key to go on · Esc skips';
  document.body.append(hint);
  document.body.classList.add('scene-playing');
  let skipLine: (() => void) | null = null;
  let skipAll = false;
  let wake: (() => void) | null = null;
  const onPress = (e: Event) => {
    if (e instanceof KeyboardEvent) {
      if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return;
      if (e.key === 'Escape') skipAll = true;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    skipLine?.();
    wake?.();
  };
  const eat = (e: Event) => (e.preventDefault(), e.stopImmediatePropagation());
  window.addEventListener('pointerdown', onPress, true);
  window.addEventListener('keydown', onPress, true);
  window.addEventListener('click', eat, true);
  const pause = (ms: number) =>
    new Promise<void>((res) => {
      const id = setTimeout(() => ((wake = null), res()), ms);
      wake = () => (clearTimeout(id), (wake = null), res());
    });
  try {
    for (const beat of beats) {
      if (skipAll) break;
      if ('say' in beat) {
        const line = say(ctx, beat.who, beat.say, { held: true });
        skipLine = line.skip;
        await line.done;
        skipLine = null;
        if (!skipAll) await pause(160);
      } else if ('shake' in beat) ctx.scene.quake(beat.shake);
      else if ('tint' in beat) {
        const [color, alpha] = TINTS[beat.tint];
        ctx.scene.tint(color, alpha, beat.ms ?? 900);
      } else if ('sfx' in beat) sound.play(beat.sfx as Sfx);
      else if ('wait' in beat) await pause(beat.wait);
    }
  } finally {
    hush();
    window.removeEventListener('pointerdown', onPress, true);
    window.removeEventListener('keydown', onPress, true);
    // The click that ends a scene shouldn't land on the board under it.
    setTimeout(() => window.removeEventListener('click', eat, true), 50);
    hint.remove();
    document.body.classList.remove('scene-playing');
  }
}
