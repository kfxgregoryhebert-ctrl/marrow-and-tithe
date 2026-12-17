// The company speaks up: after each action or enemy turn has played out on the board, at most one
// squad member says something about what just happened (core/barks.ts has the words): a first kill, a
// friend falling, Quieting at 3, nearly dead, Ichor burnt, someone they were paid to keep lost, the
// field won. The player's Company chatter setting: on, less (only a friend falling, Quieting and the
// win), or off. Not the battle's dice: these are presentation, and pick with Math.random.
import { loadSettings } from '../audio';
import { BARKS, type BarkWhen } from '../core/barks';
import type { TraitId } from '../core/traits';
import type { GameEvent, Unit } from '../core/types';
import { say, type SpeechCtx } from './speech';

const LESS: BarkWhen[] = ['allyFalls', 'quiet3', 'won'];
const first = (name: string) => name.split(' ')[0];
const pick = <T,>(xs: T[]): T | undefined => xs[Math.floor(Math.random() * xs.length)];

let said = new Set<string>();
let lastAt = -Infinity;

/** A new battle: everyone has everything left to say. */
export function chatterBegin(): void {
  said = new Set();
  lastAt = -Infinity;
}

function lineFor(when: BarkWhen, u: Unit, traits: Record<number, TraitId>): string | undefined {
  const set = BARKS[when];
  const trait = u.memberId !== undefined ? traits[u.memberId] : undefined;
  const own = trait ? set.trait?.[trait] : undefined;
  const kind = set.kind?.[u.kind as keyof NonNullable<typeof set.kind>];
  // A trait's line half the time when there is one, else the class's half the time, else anyone's.
  return (own && Math.random() < 0.5 ? pick(own) : undefined) ?? (kind && Math.random() < 0.5 ? pick(kind) : undefined) ?? pick(set.any);
}

/** Speak for one moment, if the setting and the pacing allow. */
function speak(ctx: SpeechCtx, traits: Record<number, TraitId>, when: BarkWhen, u: Unit | undefined, fallen?: string, force = false): boolean {
  const setting = loadSettings().chatter ?? 'on';
  if (!u || setting === 'off' || (setting === 'less' && !LESS.includes(when))) return false;
  const now = performance.now();
  if (!force && now - lastAt < 6000) return false;
  const text = lineFor(when, u, traits);
  if (!text || u.memberId === undefined) return false;
  lastAt = now;
  say(ctx, { named: ctx.names[u.memberId] }, fallen ? text.replace(/\{fallen\}/g, fallen) : text);
  return true;
}

/** After a batch of events has played: the one thing worth a word, most important first. */
export function chatterAfter(events: GameEvent[], ctx: SpeechCtx, traits: Record<number, TraitId>): void {
  const s = ctx.state;
  if (s.phase !== 'player') return;
  const unit = (id: number) => s.units.find((u) => u.id === id);
  const standing = s.units.filter((u) => u.side === 'squad' && !u.dead);
  const other = (not?: Unit) => pick(standing.filter((u) => u !== not));
  for (const e of events) {
    if (e.type !== 'death') continue;
    const u = unit(e.unit);
    if (u?.side === 'squad' && u.memberId !== undefined) {
      if (speak(ctx, traits, 'allyFalls', other(), first(ctx.names[u.memberId] ?? 'them'), true)) return;
    }
  }
  for (const e of events) {
    if (e.type === 'quieting' && e.level === 3 && !said.has(`q${e.unit}`)) {
      said.add(`q${e.unit}`);
      if (speak(ctx, traits, 'quiet3', unit(e.unit), undefined, true)) return;
    }
  }
  const actor = events.find((e) => e.type === 'ability');
  const killer = actor && actor.type === 'ability' ? unit(actor.unit) : undefined;
  if (killer?.side === 'squad' && !said.has('kill') && events.some((e) => e.type === 'death' && unit(e.unit)?.side === 'enemy')) {
    said.add('kill');
    if (speak(ctx, traits, 'firstKill', killer)) return;
  }
  if (events.some((e) => e.type === 'death' && unit(e.unit)?.side === 'neutral') && speak(ctx, traits, 'lostProtected', other())) return;
  if (actor && actor.type === 'ability' && actor.power && !said.has('burn') && killer?.side === 'squad') {
    said.add('burn');
    if (speak(ctx, traits, 'burn', killer)) return;
  }
  for (const e of events) {
    if (e.type !== 'damage') continue;
    const u = unit(e.unit);
    if (u?.side === 'squad' && !u.dead && e.hpAfter > 0 && e.hpAfter <= Math.ceil(u.maxHp / 3) && !said.has(`hp${u.id}`)) {
      said.add(`hp${u.id}`);
      if (speak(ctx, traits, 'lowHp', u)) return;
    }
  }
}

/** The field won (a battle with no closing scene of its own): someone says so. */
export function chatterWon(ctx: SpeechCtx, traits: Record<number, TraitId>): void {
  const standing = ctx.state.units.filter((u) => u.side === 'squad' && !u.dead);
  speak(ctx, traits, 'won', pick(standing), undefined, true);
}
