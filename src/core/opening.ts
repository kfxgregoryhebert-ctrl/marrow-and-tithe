// The opening's lasting choices: the founder's own background, the keepsake of their mother's, and
// how hard the Limb is. Their words come from the World Bible ("The opening"); their numbers from the
// Combat Rules Sheet's campaign section. The mother's trades are story choices in act1.ts.

export type BackgroundId = 'bonesetter' | 'clerk' | 'gravedigger' | 'deserter' | 'runner' | 'watchman';
export type KeepsakeId = 'knife' | 'lamp' | 'beads' | 'book' | 'bones';
/** Earned by an earlier company on this browser (see hall.ts); until then the choice isn't offered. */
export type UnlockId = 'runner' | 'watchman' | 'bones' | 'fallenKeepsake';
export type Difficulty = 'gentle' | 'hard' | 'cruel';

export interface Lasting {
  name: string;
  /** What it does, in a few words, shown on the choice and the company's page. */
  effect: string;
  /** Offered only once an earlier company has earned it. */
  unlock?: UnlockId;
}

export const BACKGROUNDS: Record<BackgroundId, Lasting & { label: string; ledger: string }> = {
  bonesetter: { name: 'Bonesetter', label: 'Set bones in the Rib Quarter', effect: 'Treating an injury costs 2 Ichor instead of 3', ledger: 'The founder set bones in the Rib Quarter before the debt came due.' },
  clerk: { name: 'Clerk', label: 'Kept accounts in the counting-house', effect: 'Interest is 2 in the hundred per job instead of 3', ledger: 'The founder kept accounts in a counting-house, and reads interest like a hymn.' },
  gravedigger: { name: 'Gravedigger', label: 'Dug graves for the Rib Quarter', effect: 'Keepsakes of the dead give +3 max HP instead of +2', ledger: 'The founder dug graves in the Rib Quarter, and knows what the dead leave behind.' },
  deserter: { name: 'Deserter', label: 'Soldiered for a Baron, and walked away', effect: 'Recruits cost 1 Ichor instead of 2 · the Church trusts you less', ledger: 'The founder soldiered for a Baron and walked away from it. Hard people know the look.' },
  runner: { name: 'Tithe-runner', unlock: 'runner', label: 'Ran slates for the Tithe-collector', effect: 'The Tithe costs 2 Ichor less', ledger: 'The founder ran slates for the Tithe-collector as a child, and knows which figures he rounds.' },
  watchman: { name: 'Watchman', unlock: 'watchman', label: 'Walked the night watch at the gate', effect: 'Rest at the gate heals three quarters of HP instead of half', ledger: 'The founder walked the night watch at Lantern Gate, and knows where a company can sleep.' },
};

export const KEEPSAKES: Record<KeepsakeId, Lasting & { label: string; ledger: string }> = {
  knife: { name: 'Her tapping knife', label: 'Her tapping knife', effect: 'Gold abilities deal +1 damage', ledger: 'The founder carries Mother\'s tapping knife, still sharp.' },
  lamp: { name: 'Her lamp', label: 'Her lamp', effect: 'Every battle starts with 1 more Ichor', ledger: 'The founder carries Mother\'s lamp, a thumb of Ichor still in it.' },
  beads: { name: 'Her Pilgrim beads', label: 'Her Pilgrim beads', effect: 'Each squad member shrugs off the first Quieting an enemy gives them in a battle', ledger: 'The founder carries Mother\'s Pilgrim beads, chalk-white and worn smooth.' },
  book: { name: 'Her account book', label: 'Her account book', effect: 'Each job takes 12 marks off the debt instead of 10', ledger: 'The founder carries Mother\'s account book. Every payment she made is in it.' },
  bones: { name: 'Her prayer-bones', unlock: 'bones', label: 'Her prayer-bones', effect: 'Rest at the gate takes 2 Dread off instead of 1', ledger: 'The founder carries Mother\'s prayer-bones, knuckles of some saint, wrapped in red thread.' },
};

export const DIFFICULTIES: Record<Difficulty, Lasting & { blurb: string }> = {
  gentle: { name: 'Gentle', effect: 'One enemy fewer and no extra reinforcement each battle, 1 more battle Ichor, a lighter Tithe. A lost battle can be fought again', blurb: 'For learning the game, or for the story. New to tactics games? Start here.' },
  hard: { name: 'Hard', effect: 'The Limb as it was made to be played: one reinforcement more than each battle lists, and an elite enemy in the later story battles. The first lost battle in a chapter costs debt and trust (the dead stay dead); a second ends the Tally', blurb: 'Every fight costs something.' },
  cruel: { name: 'Cruel', effect: 'One enemy and two reinforcements more each battle, a heavier Tithe. One lost battle ends the Tally', blurb: 'For those who have already lost the Tally once.' },
};

/**
 * Names of the Limb: plain, worn, a little old. Founders and every debtor the gate sends are drawn from
 * these (any first name with any family name). None is a name the story already uses (Penn, Odile, Ness,
 * Coyle, Harrow, Wren, Tam, Brannoc, Vell).
 */
export const FIRST_NAMES = [
  'Aldo', 'Maren', 'Tobin', 'Wick', 'Hester', 'Corin', 'Edda', 'Garret', 'Ysolde', 'Osric', 'Sabe', 'Ottilie', 'Fen', 'Ruth', 'Ansel', 'Mab',
  'Agnes', 'Bram', 'Cass', 'Dorrit', 'Elsbeth', 'Fitch', 'Gilda', 'Hob', 'Ivo', 'Jessamy', 'Kit', 'Leda', 'Merrick', 'Nell', 'Orla', 'Piety',
  'Quince', 'Roderic', 'Sorrel', 'Teague', 'Ulla', 'Verity', 'Walt', 'Yarrow', 'Abel', 'Clem', 'Dace', 'Greer', 'Hollis', 'Jory', 'Lettice', 'Mott',
  'Noll', 'Prue', 'Rook', 'Sim', 'Thaddeus', 'Una', 'Wenna', 'Ada', 'Bastian', 'Cressida', 'Dunstan', 'Effie', 'Gideon', 'Honor', 'Isaak', 'Jude',
];
export const FAMILY_NAMES = [
  'Rusk', 'Coll', 'Hale', 'Marrowby', 'Thorne', 'Pell', 'Ashdown', 'Crane', 'Voss', 'Tallow', 'Grieve', 'Stroud', 'Lark', 'Duncombe', 'Marl', 'Vane',
  'Quill', 'Fell', 'Ashe', 'Calloway', 'Ostley', 'Tanner', 'Bellweather', 'Cinder', 'Drayle', 'Egget', 'Flint', 'Gallow', 'Hask', 'Ivers', 'Jessop', 'Kettle',
  'Lowe', 'Mudge', 'Nettleford', 'Orme', 'Pike', 'Rattray', 'Scold', 'Tench', 'Underhill', 'Vetch', 'Wade', 'Yew', 'Barrow', 'Coldwell', 'Dunmore', 'Graft',
  'Hollins', 'Knap', 'Sallow', 'Brine', 'Clagg', 'Dregg', 'Fallow', 'Gutteridge', 'Hatch', 'Ruddock', 'Slake', 'Tolley', 'Wormald', 'Abbot', 'Bracken', 'Chant',
];

/** A suggested founder name; the player can write any name. `r` gives a number in [0, 1). */
export function suggestName(r: () => number, not?: string): string {
  for (let i = 0; i < 20; i++) {
    const n = `${FIRST_NAMES[Math.floor(r() * FIRST_NAMES.length)]} ${FAMILY_NAMES[Math.floor(r() * FAMILY_NAMES.length)]}`;
    if (n !== not) return n;
  }
  return 'Edda Marl';
}

/** Kept for older code and tests: a few names that read well together. */
export const FOUNDER_NAMES = ['Edda Marl', 'Corin Vane', 'Hester Quill', 'Osric Fell', 'Ysolde Thorne', 'Garret Ashe', 'Ruth Calloway', 'Wick Tanner'];

export const NAME_MAX = 24;

/** A name the Ledger can hold: trimmed, one line, and not too long. Empty gives null. */
export function cleanName(raw: string): string | null {
  const n = raw.replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
  return n || null;
}
