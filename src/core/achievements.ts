// Deeds: achievements earned across every company on this browser, worked out from the Hall of the Fallen.
// The web build shows them in the Hall; the desktop build also reports them to Steam under these ids,
// which must match the achievements set up on the game's Steamworks page.
import type { HallEntry } from './hall';

export interface Deed {
  /** The Steam API name. */
  id: string;
  name: string;
  /** What it asks, as the Hall and Steam show it. */
  how: string;
  earned: (hall: HallEntry[]) => boolean;
}

const done = (e: HallEntry) => e.outcome === 'complete';

export const DEEDS: Deed[] = [
  { id: 'FIRST_LOSS', name: 'What the Fallen Leave', how: 'Lose a debtor.', earned: (h) => h.some((e) => e.lost.length > 0) },
  { id: 'TITHE_IN_ICHOR', name: 'Paid in Blood of Another Kind', how: 'Pay a Tithe in Ichor.', earned: (h) => h.some((e) => e.titheIchor) },
  { id: 'CHAPTER_THREE', name: 'Down the Limb', how: 'Reach the third chapter of Act 1.', earned: (h) => h.some((e) => e.chapter >= 3) },
  { id: 'ACT_ONE', name: 'Through the Limb', how: 'See a company through Act 1.', earned: (h) => h.some(done) },
  { id: 'ACT_ONE_CRUEL', name: 'The Cruel Limb', how: 'See a company through Act 1 on Cruel.', earned: (h) => h.some((e) => done(e) && e.difficulty === 'cruel') },
  { id: 'ACT_ONE_NO_LOSS', name: 'No Name Struck', how: 'See a company through Act 1 without losing anyone.', earned: (h) => h.some((e) => done(e) && e.lost.length === 0) },
  { id: 'FIVE_COMPANIES', name: 'The Long Book', how: 'Found five companies.', earned: (h) => h.length >= 5 },
];

export function deedsFrom(hall: HallEntry[]): string[] {
  return DEEDS.filter((d) => d.earned(hall)).map((d) => d.id);
}
