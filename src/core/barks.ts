// The company's own voices: short lines a squad member says on the battle board when something
// happens to them or near them, and what they say around the Tally's house between battles. Words
// only (view/chatter.ts picks and shows them). A member's trait lines come first when there are any,
// then their class's, then anyone's. In a line, {fallen} is the fallen member's first name and {me}
// the speaker's.
import type { SquadKind } from './types';
import type { TraitId } from './traits';

export type BarkWhen = 'firstKill' | 'allyFalls' | 'quiet3' | 'lowHp' | 'won' | 'lostProtected' | 'burn';

export interface BarkSet {
  any: string[];
  kind?: Partial<Record<SquadKind, string[]>>;
  trait?: Partial<Record<TraitId, string[]>>;
}

export const BARKS: Record<BarkWhen, BarkSet> = {
  firstKill: {
    any: ['One down.', 'That\'s one off the Ledger.', 'It stays down. Good.'],
    kind: {
      warden: ['Bone holds. They don\'t.', 'Next.'],
      leech: ['There. That\'s a vein I won\'t be closing.'],
      tithe: ['Paid in full.', 'Collected.'],
      gunner: ['Clean shot. Mostly.'],
      binder: ['Hush. There.'],
      lamplighter: ['Lights out for that one.'],
    },
    trait: {
      executioner: ['Quicker than the Church does it.', 'Old work. Same hands.'],
      drunkard: ['That one\'s on me.'],
      faithless: ['Didn\'t pray. Didn\'t help it.'],
      zealot: ['Sleep. Sleep, and stay asleep.'],
      veteran: ['Same as on the wall. Over the top, down they go.'],
      gambler: ['Ha! Who had money on that one?'],
      graverobber: ['I\'ll have its teeth after.'],
      coward: ['Is it — it\'s dead? Good. Good.'],
    },
  },
  allyFalls: {
    any: ['{fallen}! No —', 'Get {fallen} out of — no. No.', 'Somebody strike {fallen} from the Ledger. Later. Fight now.'],
    kind: {
      warden: ['Close up. Close up where {fallen} stood.'],
      leech: ['I can\'t close that. I can\'t close that one.'],
    },
    trait: {
      orphan: ['Not another one. Not again.'],
      faithless: ['No Sleeper wakes for {fallen}. Just us.'],
      mourner: ['Not {fallen}. I\'ve buried enough. Someone pays for {fallen}.', 'I know this. I know exactly what this is.'],
      coward: ['{fallen}\'s down — we should go, we should go now —'],
      zealot: ['The Sleeper keep you, {fallen}.'],
    },
  },
  quiet3: {
    any: ['It\'s so quiet in my head.', 'I can hear the Sleeper breathing.', 'One more and I\'m chalk. Keep me off the gold.'],
    trait: {
      refinery: ['I\'ve seen hands go white like this. On the vats.'],
      drunkard: ['Can\'t even feel the drink any more.'],
      lapsed: ['I know this taste. I spat it out once. I can again.'],
      sleeper: ['It\'s talking louder now. In the daytime.', 'Shh. It\'s saying my name.'],
      zealot: ['No. Not me. I pray every night —'],
    },
  },
  lowHp: {
    any: ['I\'m still up. Barely.', 'Bleeding. Not dead. Not yet.', 'Get me off the line.'],
    kind: {
      warden: ['Still standing. Mostly.'],
      leech: ['Physician, heal thyself. Right.'],
    },
    trait: {
      gutter: ['Had worse in the gutters. Not much worse.'],
      veteran: ['Had worse on the wall. Twice.'],
      coward: ['I\'m out, I\'m out, get me out —'],
      gambler: ['Bad hand. Still playing.'],
    },
  },
  won: {
    any: ['That\'s the field.', 'Done. Everyone breathe.', 'Count heads.'],
    trait: {
      executioner: ['Quiet now. The proper kind.'],
      drunkard: ['First round\'s on the Church.'],
      orphan: ['Tell Ness we\'re coming back.'],
      gambler: ['Told you. Never bet against us.'],
      mourner: ['Count heads. Count them twice.'],
      veteran: ['Stand down. Water first, then the dead.'],
    },
  },
  lostProtected: {
    any: ['We were paid to keep them alive.', 'That one\'s on us.', 'Penn will dock that. He\'ll enjoy it.'],
  },
  burn: {
    any: ['Burning it. Don\'t let me do that twice.', 'Feel that? That\'s the marrow.'],
    trait: {
      refinery: ['Smells like the vats.'],
      faithless: ['The Church\'s holy oil. Tastes like rust.'],
      zealot: ['Forgive me. Forgive us. It\'s His blood.'],
      sleeper: ['It felt that. It\'s turning over.'],
    },
  },
};

/** What the company says around the house after a battle, by how it went. {fallen} as above. */
export const HOUSE_TALK = {
  fallen: [
    'Someone has set {fallen}\'s bowl out anyway. Nobody moves it.',
    '"{fallen} owed me two marks," {me} says. "I\'ll write it off. Don\'t tell Penn."',
    '{me} is scratching {fallen}\'s name into the doorframe with a knife, under the others.',
  ],
  won: [
    '{me} is asleep sitting up, boots still on.',
    '"Did you see it go down?" {me} says, to anyone. Nobody answers. Everyone saw.',
    '{me} is cleaning someone else\'s blood off their sleeve and not talking about it.',
  ],
  lost: ['Nobody says much. {me} keeps looking at the door.', '"We\'ll go back," {me} says. "Not tonight."'],
};
