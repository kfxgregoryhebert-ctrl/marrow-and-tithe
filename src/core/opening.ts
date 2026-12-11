// The opening's lasting choices: the founder's own background, the keepsake of their mother's, and
// how hard the Limb is. Their words come from the World Bible ("The opening"); their numbers from the
// Combat Rules Sheet's campaign section. The mother's trades are story choices in act1.ts.

export type BackgroundId = 'bonesetter' | 'clerk' | 'gravedigger' | 'deserter';
export type KeepsakeId = 'knife' | 'lamp' | 'beads' | 'book';
export type Difficulty = 'gentle' | 'hard' | 'cruel';

export interface Lasting {
  name: string;
  /** What it does, in a few words, shown on the choice and the company's page. */
  effect: string;
}

export const BACKGROUNDS: Record<BackgroundId, Lasting & { label: string; ledger: string }> = {
  bonesetter: { name: 'Bonesetter', label: 'Set bones in the Rib Quarter', effect: 'Treating an injury costs 2 Ichor instead of 3', ledger: 'The founder set bones in the Rib Quarter before the debt came due.' },
  clerk: { name: 'Clerk', label: 'Kept accounts in the counting-house', effect: 'Interest is 2 in the hundred per job instead of 3', ledger: 'The founder kept accounts in a counting-house, and reads interest like a hymn.' },
  gravedigger: { name: 'Gravedigger', label: 'Dug graves for the Rib Quarter', effect: 'Keepsakes of the dead give +3 max HP instead of +2', ledger: 'The founder dug graves in the Rib Quarter, and knows what the dead leave behind.' },
  deserter: { name: 'Deserter', label: 'Soldiered for a Baron, and walked away', effect: 'Recruits cost 1 Ichor instead of 2 · the Church trusts you less', ledger: 'The founder soldiered for a Baron and walked away from it. Hard people know the look.' },
};

export const KEEPSAKES: Record<KeepsakeId, Lasting & { label: string; ledger: string }> = {
  knife: { name: 'Her tapping knife', label: 'Her tapping knife', effect: 'Gold abilities deal +1 damage', ledger: 'The founder carries Mother\'s tapping knife, still sharp.' },
  lamp: { name: 'Her lamp', label: 'Her lamp', effect: 'Every battle starts with 1 more Ichor', ledger: 'The founder carries Mother\'s lamp, a thumb of Ichor still in it.' },
  beads: { name: 'Her Pilgrim beads', label: 'Her Pilgrim beads', effect: 'Each squad member shrugs off the first Quieting an enemy gives them in a battle', ledger: 'The founder carries Mother\'s Pilgrim beads, chalk-white and worn smooth.' },
  book: { name: 'Her account book', label: 'Her account book', effect: 'Each job takes 12 marks off the debt instead of 10', ledger: 'The founder carries Mother\'s account book. Every payment she made is in it.' },
};

export const DIFFICULTIES: Record<Difficulty, Lasting & { blurb: string }> = {
  gentle: { name: 'Gentle', effect: 'One enemy and one reinforcement fewer each battle, 1 more battle Ichor, a lighter Tithe', blurb: 'For learning the game, or for the story.' },
  hard: { name: 'Hard', effect: 'The Limb as it was made to be played', blurb: 'Every fight costs something.' },
  cruel: { name: 'Cruel', effect: 'One enemy and one reinforcement more each battle, a heavier Tithe', blurb: 'For those who have already lost the Tally once.' },
};

/** Suggested founder names; the player can write any name. */
export const FOUNDER_NAMES = ['Edda Marl', 'Corin Vane', 'Hester Quill', 'Osric Fell', 'Ysolde Thorne', 'Garret Ashe', 'Ruth Calloway', 'Fen Harrow', 'Mab Ostley', 'Wick Tanner'];

export const NAME_MAX = 24;

/** A name the Ledger can hold: trimmed, one line, and not too long. Empty gives null. */
export function cleanName(raw: string): string | null {
  const n = raw.replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
  return n || null;
}
