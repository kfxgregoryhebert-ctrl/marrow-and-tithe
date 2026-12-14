// How company members grow: ranks reached by surviving battles, and the class upgrade picked at each.
// Mirrors the Combat Rules Sheet's "Ranks and upgrades". Pure data and helpers; campaign.ts applies them.
import type { AbilityId, SquadKind, UnitMods, UpgradeId } from './types';

export interface Rank {
  name: string;
  /** Battles survived to reach it. */
  at: number;
}

/** Rank 0 is where everyone starts. Act 1 stops at Hardened. */
export const RANKS: Rank[] = [
  { name: 'Debtor', at: 0 },
  { name: 'Blooded', at: 2 },
  { name: 'Hardened', at: 5 },
];

/** Max HP gained on picking each rank's upgrade. */
export const RANK_HP = 1;

export interface Upgrade {
  name: string;
  /** What it does, in the player's words. */
  effect: string;
  /** Extra max HP it gives on top of the rank's own. */
  hp?: number;
  /** A lasting modifier, merged with traits and wounds in battle. */
  mods?: UnitMods;
  /** The ability it changes, so the battle panel can show it there. */
  ability?: AbilityId;
}

export const UPGRADES: Record<UpgradeId, Upgrade> = {
  heavyHands: { name: 'Heavy Hands', effect: 'Strike does 3 (4 on an enemy moved this round).', ability: 'strike' },
  ironRibs: { name: 'Iron Ribs', effect: '+3 max HP.', hp: 3 },
  wideSlam: { name: 'Wide Slam', effect: 'Quake Slam throws enemies 2 tiles.', ability: 'slam' },
  hardShove: { name: 'Hard Shove', effect: 'Shove also does 1 damage.', ability: 'shove' },
  deepDrain: { name: 'Deep Drain', effect: 'Drain heals 3.', ability: 'drain' },
  longMend: { name: 'Long Reach', effect: 'Ichor Mend reaches 4 tiles.', ability: 'mend' },
  calmHands: { name: 'Calm Hands', effect: 'Ichor Mend takes away all Dread.', ability: 'mend' },
  bloodletter: { name: 'Bloodletter', effect: 'Drain does 3.', ability: 'drain' },
  longHook: { name: 'Long Hook', effect: 'Hook reaches 5 tiles.', ability: 'hook' },
  sharpHook: { name: 'Barbed Hook', effect: 'Hook does 2.', ability: 'hook' },
  longToll: { name: 'Long Toll', effect: 'Blood Toll reaches 5 tiles.', ability: 'toll' },
  fleet: { name: 'Light Feet', effect: '+1 move.', mods: { move: 1 } },
  longBarrel: { name: 'Long Barrel', effect: 'Bolt and Burst Shell reach 6 tiles.', ability: 'bolt' },
  tightShell: { name: 'Tight Shell', effect: 'Burst Shell spares friends.', ability: 'burst' },
  heavyBolt: { name: 'Heavy Bolt', effect: 'Bolt does 2.', ability: 'bolt' },
  bigShell: { name: 'Big Shell', effect: 'Burst Shell does 2 to everyone next to the target.', ability: 'burst' },
  farHush: { name: 'Far Hush', effect: 'Hush reaches 3 tiles.', ability: 'hush' },
  sharpHush: { name: 'Sharp Hush', effect: 'Hush does 2.', ability: 'hush' },
  deepHush: { name: 'Deep Hush', effect: 'Hush holds an enemy still for 2 enemy turns.', ability: 'hush' },
  broadBack: { name: 'Broad Back', effect: 'Take the Chalk moves up to 3 Quieting (still never past 3 on her).', ability: 'takeChalk' },
  farTurn: { name: 'Long Reach', effect: 'Turn the Blow reaches 5 tiles.', ability: 'turn' },
  hotPole: { name: 'Hot Lamp', effect: 'Lamp-Pole does 3.', ability: 'pole' },
  hardTurn: { name: 'Hard Turn', effect: 'Turn the Blow moves a strike 2 tiles.', ability: 'turn' },
  wideFlare: { name: 'Wide Flare', effect: 'Flare lights the whole 3×3 square.', ability: 'flare' },
};

/** The two upgrades offered at each rank, for each class: [Blooded pair, Hardened pair]. */
export const CLASS_UPGRADES: Record<SquadKind, [UpgradeId, UpgradeId][]> = {
  warden: [['heavyHands', 'ironRibs'], ['wideSlam', 'hardShove']],
  leech: [['deepDrain', 'longMend'], ['calmHands', 'bloodletter']],
  tithe: [['longHook', 'sharpHook'], ['longToll', 'fleet']],
  gunner: [['longBarrel', 'tightShell'], ['heavyBolt', 'bigShell']],
  binder: [['farHush', 'sharpHush'], ['deepHush', 'broadBack']],
  lamplighter: [['farTurn', 'hotPole'], ['hardTurn', 'wideFlare']],
};

/** The rank a member has reached by battles survived (whether or not the upgrade is picked yet). */
export function rankReached(battles: number): number {
  let r = 0;
  RANKS.forEach((k, i) => {
    if (battles >= k.at) r = i;
  });
  return r;
}

/** The rank whose upgrade a member still has to pick, or 0 if none is waiting. */
export function pendingRank(m: { battles: number; upgrades?: UpgradeId[] }): number {
  const picked = m.upgrades?.length ?? 0;
  return rankReached(m.battles) > picked ? picked + 1 : 0;
}

/** The rank a member holds: one per upgrade picked. */
export const rankOf = (m: { upgrades?: UpgradeId[] }): number => m.upgrades?.length ?? 0;
