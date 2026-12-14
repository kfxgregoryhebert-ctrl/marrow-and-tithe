// The Hall of the Fallen: one line for every company founded on this browser, how far it got, who it lost and
// how. What earlier companies did also opens small things for later ones (a founder's trade, a keepsake, a dead
// debtor's keepsake to carry). Pure rules: the browser storage is in src/hallStore.ts.
import { chapterOf, type CampaignState } from './campaign';
import type { Difficulty, UnlockId } from './opening';
import type { SquadKind } from './types';

export type HallOutcome = 'playing' | 'fell' | 'complete' | 'abandoned';

export interface HallEntry {
  /** The company's run id. */
  id: number;
  founder: string;
  difficulty: Difficulty;
  outcome: HallOutcome;
  day: number;
  battles: number;
  /** The furthest chapter reached, 1-based, and its title. */
  chapter: number;
  chapterTitle: string;
  /** Where its last battle was, for "fell at …". */
  lastBattle?: string;
  debtStart?: number;
  debt: number;
  /** Everyone it lost, in order. */
  lost: { name: string; kind: SquadKind; how: string; day: number; rank: number }[];
  /** Who was left at the end (or now). */
  company: { name: string; kind: SquadKind; battles: number }[];
  /** It paid a Tithe in Ichor. */
  titheIchor: boolean;
  /** When this line was last written (ms since 1970), for ordering. */
  updated: number;
}

/** The Hall keeps this many companies; the oldest finished ones go first. */
export const HALL_MAX = 60;

/** The line for this company as it stands. `outcome` overrides what its phase says (an abandoned run). */
export function hallEntry(c: CampaignState, now: number, outcome?: HallOutcome): HallEntry {
  const ch = chapterOf(c);
  const trail = c.trail ?? [];
  return {
    id: c.runId ?? 0,
    founder: c.founder ?? 'A founder',
    difficulty: c.difficulty ?? 'hard',
    outcome: outcome ?? (c.phase === 'over' ? 'fell' : c.phase === 'complete' ? 'complete' : 'playing'),
    day: c.day,
    battles: c.contractsDone,
    chapter: ch.index,
    chapterTitle: ch.title,
    lastBattle: trail.length ? trail[trail.length - 1].title : undefined,
    debtStart: c.debtHistory?.[0]?.debt,
    debt: c.debt,
    lost: (c.gone ?? []).map((g) => ({ name: g.name, kind: g.kind, how: g.how, day: g.day, rank: g.rank })),
    company: c.members.map((m) => ({ name: m.name, kind: m.kind, battles: m.battles })),
    titheIchor: !!c.flags.titheIchor,
    updated: now,
  };
}

/** Put a company's line in the Hall (replacing its earlier line), newest first, trimmed to HALL_MAX. */
export function recordInHall(hall: HallEntry[], e: HallEntry): HallEntry[] {
  // A finished line is never reopened by a later save of the same company.
  const old = hall.find((h) => h.id === e.id);
  if (old && old.outcome !== 'playing' && e.outcome === 'playing') return hall;
  const out = [e, ...hall.filter((h) => h.id !== e.id)].sort((a, b) => b.updated - a.updated);
  while (out.length > HALL_MAX) {
    const i = out.map((h) => h.outcome !== 'playing').lastIndexOf(true);
    out.splice(i >= 0 ? i : out.length - 1, 1);
  }
  return out;
}

/** What an earlier company must do to open each thing, and what it opens. */
export const UNLOCKS: { id: UnlockId; name: string; opens: string; how: string; earned: (h: HallEntry[]) => boolean }[] = [
  { id: 'runner', name: 'Tithe-runner', opens: 'A founder\'s trade: the Tithe costs 2 Ichor less.', how: 'Pay a Tithe in Ichor.', earned: (h) => h.some((e) => e.titheIchor) },
  { id: 'bones', name: 'Her prayer-bones', opens: 'A keepsake of your mother\'s: rest at the gate takes 2 Dread off instead of 1.', how: 'Reach the third chapter of Act 1.', earned: (h) => h.some((e) => e.chapter >= 3) },
  { id: 'watchman', name: 'Watchman', opens: 'A founder\'s trade: rest at the gate heals three quarters of HP instead of half.', how: 'See a company through Act 1.', earned: (h) => h.some((e) => e.outcome === 'complete') },
  { id: 'fallenKeepsake', name: 'What the fallen leave', opens: 'Each new company carries a keepsake of a debtor lost by the company before it: +HP for whoever signs first.', how: 'Lose a debtor.', earned: (h) => h.some((e) => e.lost.length > 0) },
];

export function unlocksFrom(hall: HallEntry[]): UnlockId[] {
  return UNLOCKS.filter((u) => u.earned(hall)).map((u) => u.id);
}

/** The debtor whose keepsake a new company carries: the last one lost by the most recent company that lost anyone. */
export function fallenToCarry(hall: HallEntry[]): { name: string; kind: SquadKind } | undefined {
  const e = [...hall].sort((a, b) => b.updated - a.updated).find((h) => h.lost.length);
  const g = e?.lost[e.lost.length - 1];
  return g && { name: g.name, kind: g.kind };
}

/** One line on how a company ended (or where it is). */
export function hallSummary(e: HallEntry): string {
  const days = `day ${e.day}`;
  const fights = `${e.battles} battle${e.battles === 1 ? '' : 's'}`;
  switch (e.outcome) {
    case 'complete':
      return `Saw the Limb through: ${fights}, ${days}.`;
    case 'fell':
      return `Fell${e.lastBattle ? ` after ${e.lastBattle.replace(/^The /, 'the ')}` : ''}, ${days}. ${fights}, chapter ${e.chapter}.`;
    case 'abandoned':
      return `Struck from the Ledger by its founder, ${days}. ${fights}, chapter ${e.chapter}.`;
    default:
      return `Still working the Limb: chapter ${e.chapter}, ${e.chapterTitle}. ${fights}, ${days}.`;
  }
}
