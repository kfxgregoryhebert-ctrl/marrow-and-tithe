// Traits (who a member was before the Tally) and injuries (lasting harm from battle; `Wound` in the code,
// "injury" on screen, so it is never confused with the Long Wound).
// Traits come from the World Bible; effects are adapted to the systems the game has so far.
import type { UnitMods } from './types';

export type TraitId = 'executioner' | 'refinery' | 'faithless' | 'gutter' | 'drunkard' | 'orphan';
export type WoundId = 'brokenArm' | 'crackedRibs' | 'limp' | 'shakingHands';

export interface Trait {
  name: string;
  /** One line for the Ledger and the member card. */
  origin: string;
  effect: string;
  mods?: UnitMods;
}

export const TRAITS: Record<TraitId, Trait> = {
  executioner: {
    name: 'Former Executioner',
    origin: 'Served the Church scaffold.',
    effect: 'No Dread when allies fall. The rest of the squad starts each battle with +1 Dread.',
    mods: { fearless: true },
  },
  refinery: {
    name: 'Refinery Hand',
    origin: 'Years in the ichor works.',
    effect: 'Signs on at Quieting 1. Gold abilities deal +1 damage.',
    mods: { ichorDamage: 1 },
  },
  faithless: {
    name: 'Faithless',
    origin: 'Renounced the Church.',
    effect: 'Takes 1 less damage from Inquisitors. The Church will not take them as Tithe.',
    mods: { inquisitorWard: 1 },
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
};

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
    for (const k of ['damage', 'ichorDamage', 'vsInquisitor', 'move', 'inquisitorWard', 'quietWard'] as const) if (m[k]) out[k] = (out[k] ?? 0) + m[k]!;
    if (m.fearless) out.fearless = true;
  }
  return out;
}
