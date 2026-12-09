// Every tunable number lives here and mirrors the Combat Rules Sheet (v1).
// Change a number in the sheet first, then here, and log it in the sheet's change log.
import type { AbilityId, EnemyKind, SquadKind, UnitKind } from './types';

export const RULES = {
  actionsPerRound: 2,
  shakenActions: 1,
  shakenAt: 3,
  maxDread: 5,
  dreadOnHalfHp: 1,
  dreadOnAllyLost: 2,
  dreadOnEnemyKilled: -1,
  ichorPool: 5,
  maxQuieting: 4,
  quietingBonusAt: 2,
  quietingDamageBonus: 1,
  spasmInterval: 3,
  cracksPerSpasm: 4,
  bumpDamage: 1,
  spawnBlockDamage: 1,
  mendHeal: 5,
  mendDread: 2,
  drainHeal: 2,
} as const;

export interface UnitDef {
  name: string;
  hp: number;
  move: number;
}

export interface EnemyDef extends UnitDef {
  damage: number;
  /**
   * melee: an adjacent tile · line: 2–3 tiles away in a straight line · pike: 1–2 tiles in a straight line ·
   * chant: any squad unit within 3 tiles, adding Quieting · benediction: a squad unit within 3 tiles and the 4 tiles around it.
   */
  reach: 'melee' | 'line' | 'pike' | 'chant' | 'benediction';
  /** Quieting each strike adds to a squad unit it hits. */
  quieting?: number;
  /** Cannot be shoved or dragged; it takes the bump damage instead. */
  heavy?: boolean;
  blurb: string;
}

export const SQUAD: Record<SquadKind, UnitDef & { role: string; abilities: AbilityId[] }> = {
  warden: { name: 'Bone-Warden', hp: 12, move: 3, role: 'Front line, shoves enemies into pits', abilities: ['strike', 'shove', 'slam'] },
  leech: { name: 'Leechwright', hp: 9, move: 3, role: 'Healer, drains to stay alive', abilities: ['drain', 'mend'] },
  tithe: { name: 'Tithe-Collector', hp: 10, move: 4, role: 'Hooks enemies across the board', abilities: ['hook', 'lash', 'toll'] },
};

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  husk: { name: 'Husk', hp: 4, move: 3, damage: 2, reach: 'melee', blurb: 'Shambling dead. Moves 3, hits an adjacent tile for 2.' },
  spitter: { name: 'Bile Spitter', hp: 3, move: 2, damage: 2, reach: 'line', blurb: 'Spits 2–3 tiles in a straight line for 2. Cannot hit adjacent tiles.' },
  penitent: { name: 'Chalk Penitent', hp: 7, move: 1, damage: 4, reach: 'melee', blurb: 'A half-Quieted pilgrim. Moves 1, hits for 4.' },
  inquisitor: { name: 'Inquisitor', hp: 6, move: 3, damage: 3, reach: 'melee', blurb: 'Church enforcer. Moves 3, hits for 3.' },
  pikeman: { name: 'Baron Pikeman', hp: 5, move: 2, damage: 2, reach: 'pike', blurb: 'Coyle\'s soldier. Strikes 1–2 tiles away in a straight line for 2.' },
  chanter: { name: 'Pilgrim Chanter', hp: 3, move: 2, damage: 0, quieting: 1, reach: 'chant', blurb: 'Sings the Quiet. Marks a squad unit within 3 tiles: it gains 1 Quieting unless the Chanter is moved or killed first.' },
  chalkMother: { name: 'The Chalk Mother', hp: 14, move: 1, damage: 2, quieting: 1, reach: 'benediction', heavy: true, blurb: 'The Pilgrims\' leader. Her Benediction hits a squad unit within 3 tiles and the four tiles around it: 2 damage and 1 Quieting each. Too heavy to shove or drag.' },
};

export interface AbilityDef {
  name: string;
  /** Ichor spent; 1 also adds 1 Quieting to the user. */
  ichor: 0 | 1;
  description: string;
}

export const ABILITIES: Record<AbilityId, AbilityDef> = {
  strike: { name: 'Strike', ichor: 0, description: 'Adjacent enemy takes 3.' },
  shove: { name: 'Shove', ichor: 0, description: 'Push an adjacent enemy 1 tile. It loses its strike; into a pit, it falls.' },
  slam: { name: 'Quake Slam', ichor: 1, description: 'Every adjacent enemy takes 2 and is pushed away. Target the Warden.' },
  drain: { name: 'Drain', ichor: 0, description: 'Adjacent enemy takes 2; heal yourself 2.' },
  mend: { name: 'Ichor Mend', ichor: 1, description: 'Ally within 3 tiles heals 5 and sheds 2 Dread.' },
  hook: { name: 'Hook', ichor: 0, description: 'Enemy 2–4 tiles away in a line takes 1 and is dragged to you. Over a pit, it falls.' },
  lash: { name: 'Lash', ichor: 0, description: 'Adjacent enemy takes 2.' },
  toll: { name: 'Blood Toll', ichor: 1, description: 'Enemy up to 4 tiles away in a line takes 4.' },
};

export function unitName(kind: UnitKind): string {
  return kind in SQUAD ? SQUAD[kind as SquadKind].name : ENEMIES[kind as EnemyKind].name;
}

export function moveRange(kind: UnitKind): number {
  return kind in SQUAD ? SQUAD[kind as SquadKind].move : ENEMIES[kind as EnemyKind].move;
}
