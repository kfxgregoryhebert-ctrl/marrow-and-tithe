// Traits (who a member was before the Tally) and injuries (lasting harm from battle; `Wound` in the code,
// "injury" on screen, so it is never confused with the Long Wound).
// Traits come from the World Bible; effects are adapted to the systems the game has so far.
import type { UnitMods } from './types';

export type TraitId =
  | 'executioner' | 'refinery' | 'faithless' | 'gutter' | 'drunkard' | 'orphan'
  | 'lapsed' | 'gambler' | 'mourner' | 'veteran' | 'zealot' | 'coward' | 'graverobber' | 'sleeper';
export type WoundId = 'brokenArm' | 'crackedRibs' | 'limp' | 'shakingHands';

export interface Trait {
  name: string;
  /** One line for the Ledger and the member card. */
  origin: string;
  effect: string;
  mods?: UnitMods;
  /** Change to max HP, given when they sign on. */
  maxHp?: number;
  /** Dread added at the start of every battle. */
  dread?: number;
  /** The Church will not take them as Tithe. */
  refusedAsTithe?: boolean;
  /** Quieting they sign on with. */
  quieting?: number;
  /** The rest of the squad starts each battle with +1 Dread (not more, however many unsettle them). */
  unsettles?: boolean;
}

export const TRAITS: Record<TraitId, Trait> = {
  executioner: {
    name: 'Former Executioner',
    origin: 'Served the Church scaffold.',
    effect: 'No Dread when allies fall. The rest of the squad starts each battle with +1 Dread.',
    mods: { fearless: true },
    unsettles: true,
  },
  refinery: {
    name: 'Refinery Hand',
    origin: 'Years in the ichor works.',
    effect: 'Signs on at Quieting 1. Gold abilities deal +1 damage.',
    mods: { ichorDamage: 1 },
    quieting: 1,
  },
  faithless: {
    name: 'Faithless',
    origin: 'Renounced the Church.',
    effect: 'Takes 1 less damage from Inquisitors. The Church will not take them as Tithe.',
    mods: { inquisitorWard: 1 },
    refusedAsTithe: true,
  },
  gutter: {
    name: 'Gutter-Born',
    origin: 'Grew up inside the body.',
    effect: 'Moves 1 tile further. Distrusted at the gate: Ichor tonics cost them 2.',
    mods: { move: 1 },
  },
  drunkard: {
    name: 'Drunkard',
    origin: 'Drinks thinned ichor to sleep.',
    effect: 'Starts each battle with 1 action more or 1 less, at random.',
  },
  orphan: {
    name: 'Tithe Orphan',
    origin: 'Taken as a child in payment.',
    effect: 'Deals +1 damage to Inquisitors. +2 Dread whenever the Tithe is paid in blood.',
    mods: { vsInquisitor: 1 },
  },
  // Added in build 0.15 (not yet in the World Bible): more kinds of debtor at the gate.
  lapsed: {
    name: 'Lapsed Pilgrim',
    origin: 'Took the chalk once, and spat it out.',
    effect: 'Signs on at Quieting 1. Knows the hymns: a Pilgrim Chanter\'s song can\'t Quiet them.',
    mods: { chantWard: true },
    quieting: 1,
  },
  gambler: {
    name: 'Gambler',
    origin: 'Owes three dice-houses in the Rib Quarter.',
    effect: 'After each battle they come back from, the company wins or loses 1 Ichor on their dice.',
  },
  mourner: {
    name: 'Mourner',
    origin: 'Buried a whole family to the Quiet.',
    effect: 'When a friend falls: +1 damage for the rest of that battle, and 1 Dread more than anyone else.',
    mods: { grief: true },
  },
  veteran: {
    name: 'Old Soldier',
    origin: 'Twenty years on a Baron\'s wall.',
    effect: '+2 max HP. Moves 1 tile less.',
    mods: { move: -1 },
    maxHp: 2,
  },
  zealot: {
    name: 'Zealot',
    origin: 'Prays the Sleeper back to sleep, every night, aloud.',
    effect: '+1 damage to Pilgrims, but not the Chalk Mother. +1 Dread each time anyone in the squad burns Ichor.',
    mods: { vsPilgrim: 1, ichorDread: 1 },
  },
  coward: {
    name: 'Coward',
    origin: 'Ran from a Baron\'s line once, and lived.',
    effect: 'Starts each battle with +1 Dread. Below half HP, moves 1 tile further.',
    mods: { fleeMove: 1 },
    dread: 1,
  },
  graverobber: {
    name: 'Grave-robber',
    origin: 'Dug up the Church\'s dead for their teeth.',
    effect: 'Salvage jobs pay 2 Ichor more when they go. The Church will not take them as Tithe.',
    refusedAsTithe: true,
  },
  sleeper: {
    name: 'Sleep-talker',
    origin: 'Talks to the Sleeper at night. Sometimes it answers.',
    effect: 'Quieting\'s +1 damage comes at Quieting 1, not 2. Talks all night: the rest of the squad starts each battle with +1 Dread.',
    mods: { quietEarly: 1 },
    unsettles: true,
  },
};

/** The Pilgrims and their chalk-touched, for the Zealot (the Chalk Mother herself is beyond their prayers). */
export const PILGRIM_KINDS = ['penitent', 'chanter', 'ringer'] as const;

/** Whether the Church will take this member as Tithe. */
export const takenAsTithe = (trait: TraitId): boolean => !TRAITS[trait].refusedAsTithe;

export interface Wound {
  name: string;
  effect: string;
  mods?: UnitMods;
  /** Change to max HP while the wound lasts. */
  maxHp?: number;
  /** Dread added at the start of every battle. */
  dread?: number;
}

export const WOUNDS: Record<WoundId, Wound> = {
  brokenArm: { name: 'Broken arm', effect: '−1 damage on every attack.', mods: { damage: -1 } },
  crackedRibs: { name: 'Cracked ribs', effect: '−2 max HP.', maxHp: -2 },
  limp: { name: 'Torn leg', effect: 'Moves 1 tile less.', mods: { move: -1 } },
  shakingHands: { name: 'Shaking hands', effect: 'Starts each battle with +1 Dread.', dread: 1 },
};

/** Combine modifiers: numbers add, flags combine with "or". */
export function mergeMods(...list: (UnitMods | undefined)[]): UnitMods {
  const out: UnitMods = {};
  for (const m of list) {
    if (!m) continue;
    for (const k of ['damage', 'ichorDamage', 'vsInquisitor', 'move', 'inquisitorWard', 'quietWard', 'vsPilgrim', 'ichorDread', 'quietEarly', 'fleeMove'] as const) if (m[k]) out[k] = (out[k] ?? 0) + m[k]!;
    if (m.fearless) out.fearless = true;
    if (m.grief) out.grief = true;
    if (m.chantWard) out.chantWard = true;
  }
  return out;
}
