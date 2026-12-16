// Every tunable number lives here and mirrors the Combat Rules Sheet (v1).
// Change a number in the sheet first, then here, and log it in the sheet's change log.
import type { AbilityId, Elite, EnemyKind, NeutralKind, SquadKind, UnitKind } from './types';

export const RULES = {
  actionsPerRound: 2,
  /** Burning Ichor into a free ability: its cost in battle Ichor (and the Quieting it gives the user). */
  empowerCost: 1,
  /** Of a unit's actions each round, only one may be an ability: move and act, act and move, or move twice. */
  oneAbilityPerRound: true,
  /** How far a melee striker follows a mark who stepped away before its strike lands (0: not at all). */
  lunge: 1,
  /** Walking away from an adjacent enemy that can hit: each such enemy hits for this much as you go. */
  disengageDamage: 1,
  /** Chanters the Chalk Mother calls when first brought to half health. */
  motherRally: 1,
  /** How far a Bell-Ringer's toll reaches. */
  tollReach: 2,
  shakenActions: 1,
  shakenAt: 3,
  maxDread: 5,
  dreadOnHalfHp: 1,
  dreadOnAllyLost: 2,
  dreadOnProtectedLost: 1,
  dreadOnEnemyKilled: -1,
  /** The most battle Ichor the squad can hold. */
  ichorPool: 5,
  /** Battle Ichor at the start of every fight. It is the battle's own, never the company's stock. */
  battleIchorStart: 2,
  /** Battle Ichor gained for every enemy killed (struck down or fallen), up to the pool. */
  ichorPerKill: 1,
  maxQuieting: 4,
  /** The most Quieting enemies can add to one member in one round. */
  enemyQuietingPerRound: 1,
  quietingBonusAt: 2,
  quietingDamageBonus: 1,
  spasmInterval: 3,
  cracksPerSpasm: 4,
  bumpDamage: 1,
  spawnBlockDamage: 1,
  mendHeal: 5,
  mendDread: 2,
  drainHeal: 2,
  /** A battle still being fought after this round is lost: the Wound takes the field. Stops stalemates. */
  lastRound: 20,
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
   * chant: any squad unit within 3 tiles, adding Quieting · benediction: a squad unit within 3 tiles and the 4 tiles around it ·
   * toll: its own tile; when it lands, every squad unit within tollReach is pushed 1 tile straight away from it.
   */
  reach: 'melee' | 'line' | 'pike' | 'chant' | 'benediction' | 'toll';
  /** Quieting each strike adds to a squad unit it hits. */
  quieting?: number;
  /** Cannot be shoved or dragged; it takes the bump damage instead. */
  heavy?: boolean;
  /** Hunts whoever stands alone: prefers a squad unit with no ally beside it. */
  hunter?: boolean;
  /** Its hit on a squad unit steals 1 Ichor from the battle's pool; what it stole bleeds back when it dies. */
  thief?: boolean;
  /** Killed (not by a fall), it splits into two of these on open tiles beside it. */
  splits?: EnemyKind;
  blurb: string;
}

export const SQUAD: Record<SquadKind, UnitDef & { role: string; abilities: AbilityId[] }> = {
  warden: { name: 'Bone-Warden', hp: 12, move: 3, role: 'Front line, shoves enemies into pits', abilities: ['strike', 'shove', 'slam'] },
  leech: { name: 'Leechwright', hp: 9, move: 3, role: 'Healer, drains to stay alive', abilities: ['drain', 'mend'] },
  tithe: { name: 'Tithe-Collector', hp: 10, move: 4, role: 'Hooks enemies across the board', abilities: ['hook', 'lash', 'toll'] },
  gunner: { name: 'Scaffold-Gunner', hp: 8, move: 3, role: 'Shoots over heads from range; weak up close', abilities: ['bolt', 'burst'] },
  binder: { name: 'Chalk-Binder', hp: 9, move: 3, role: 'Pins enemies in place and takes the Quiet from friends', abilities: ['hush', 'takeChalk'] },
  lamplighter: { name: 'Lamplighter', hp: 9, move: 3, role: 'Turns enemy blows aside and puts out what claws up', abilities: ['pole', 'turn', 'flare'] },
};

/** The three classes every company starts with. The others join through the story. */
export const BASE_CLASSES: SquadKind[] = ['warden', 'leech', 'tithe'];

/** What each elite extra does, in words, and its numbers. */
export const ELITES: Record<Elite, { name: string; effect: string }> = {
  armoured: { name: 'Armoured', effect: 'Takes 1 less from each hit.' },
  enraged: { name: 'Enraged', effect: 'Strikes 1 harder.' },
  chanting: { name: 'Chanting', effect: 'Its strikes also add 1 Quieting.' },
};
export const ELITE_HP = 2;

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  husk: { name: 'Husk', hp: 5, move: 3, damage: 2, reach: 'melee', blurb: 'Shambling dead. Moves 3, hits an adjacent tile for 2.' },
  spitter: { name: 'Bile Spitter', hp: 4, move: 2, damage: 2, reach: 'line', blurb: 'Spits 2–3 tiles in a straight line for 2. Cannot hit adjacent tiles.' },
  penitent: { name: 'Chalk Penitent', hp: 8, move: 1, damage: 4, reach: 'melee', blurb: 'A half-Quieted pilgrim. Moves 1, hits for 4.' },
  inquisitor: { name: 'Inquisitor', hp: 7, move: 3, damage: 3, reach: 'melee', blurb: 'Church enforcer. Moves 3, hits for 3.' },
  pikeman: { name: 'Baron Pikeman', hp: 6, move: 2, damage: 2, reach: 'pike', blurb: 'Coyle\'s soldier. Strikes 1–2 tiles away in a straight line for 2.' },
  chanter: { name: 'Pilgrim Chanter', hp: 4, move: 2, damage: 0, quieting: 1, reach: 'chant', blurb: 'Sings the Quiet. Marks a squad unit within 3 tiles: it gains 1 Quieting unless the Chanter is moved or killed first.' },
  churchPike: { name: 'Church Pike', hp: 6, move: 2, damage: 2, reach: 'pike', blurb: 'A Tithe-house guard in the Church\'s white. Strikes 1–2 tiles away in a straight line for 2.' },
  hireling: { name: 'Lantern Hireling', hp: 6, move: 2, damage: 2, reach: 'pike', blurb: 'A pike hired by Vell\'s Lanterns. Strikes 1–2 tiles away in a straight line for 2. Paid to fight, not to die.' },
  hound: { name: 'Marrow Hound', hp: 4, move: 5, damage: 2, reach: 'melee', hunter: true, blurb: 'A starved thing bred in the marrow. Moves 5, hits an adjacent tile for 2, and goes for whoever stands alone.' },
  ringer: { name: 'Bell-Ringer', hp: 5, move: 2, damage: 0, reach: 'toll', blurb: 'A Pilgrim with a cracked hand-bell. Its toll pushes every squad unit within 2 tiles 1 tile straight away from it, into a pit if there is one. Moved or killed first, it never rings.' },
  knife: { name: 'Gutter Knife', hp: 5, move: 4, damage: 1, reach: 'melee', thief: true, blurb: 'A Gutter cutpurse for hire. Moves 4, hits an adjacent tile for 1 and steals 1 Ichor from the squad. Kill it and the Ichor bleeds back.' },
  scab: { name: 'Scab', hp: 6, move: 2, damage: 2, reach: 'melee', splits: 'scabling', blurb: 'A crust of the Wound that walks. Moves 2, hits for 2. Killed, it splits into two Scablings, unless it dies in a pit.' },
  scabling: { name: 'Scabling', hp: 2, move: 3, damage: 1, reach: 'melee', blurb: 'Half a Scab, still crawling. Moves 3, hits for 1.' },
  chalkMother: { name: 'The Chalk Mother', hp: 16, move: 1, damage: 2, quieting: 1, reach: 'benediction', heavy: true, blurb: 'The Pilgrims\' leader. Her Benediction hits a squad unit within 3 tiles and the four tiles around it: 2 damage and 1 Quieting each. Brought to half health, she calls a Chanter to her side. Too heavy to shove or drag.' },
};

export interface AbilityDef {
  name: string;
  /** Ichor spent; 1 also adds 1 Quieting to the user. */
  ichor: 0 | 1;
  description: string;
  /** A free ability's Ichor-burnt form: what spending 1 Ichor (and taking 1 Quieting) adds. */
  empowered?: string;
}

export const ABILITIES: Record<AbilityId, AbilityDef> = {
  strike: { name: 'Strike', ichor: 0, description: 'Adjacent enemy takes 2, or 3 if it was pushed or dragged this round.', empowered: 'Burn Ichor: takes 2 more.' },
  shove: { name: 'Shove', ichor: 0, description: 'Push an adjacent enemy 1 tile; its strike moves with it. Into a pit, it falls.', empowered: 'Burn Ichor: pushed 2 tiles.' },
  slam: { name: 'Quake Slam', ichor: 1, description: 'Every adjacent enemy takes 2 and is pushed away. Target the Warden.' },
  drain: { name: 'Drain', ichor: 0, description: 'Adjacent enemy takes 2; heal yourself 2.', empowered: 'Burn Ichor: takes 1 more, and heal 2 more.' },
  mend: { name: 'Ichor Mend', ichor: 1, description: 'Ally within 3 tiles heals 5 and sheds 2 Dread.' },
  hook: { name: 'Hook', ichor: 0, description: 'Enemy 2–4 tiles away in a line takes 1 and is dragged to you. Over a pit, it falls.', empowered: 'Burn Ichor: reaches 6 tiles and takes 1 more.' },
  lash: { name: 'Lash', ichor: 0, description: 'Adjacent enemy takes 2.', empowered: 'Burn Ichor: takes 4.' },
  toll: { name: 'Blood Toll', ichor: 1, description: 'Enemy up to 4 tiles away in a line takes 4.' },
  bolt: { name: 'Bolt', ichor: 0, description: 'Enemy 2–5 tiles away in a line takes 1 and is knocked back 1; its strike moves with it. Fires over people, not walls.', empowered: 'Burn Ichor: takes 1 more and is knocked back 2.' },
  burst: { name: 'Burst Shell', ichor: 1, description: 'Enemy 2–5 tiles away in a line takes 3; everyone next to it takes 1, friends too.' },
  hush: { name: 'Hush', ichor: 0, description: 'Enemy within 2 tiles takes 1, loses its strike and cannot move next enemy turn. Not the heavy.', empowered: 'Burn Ichor: reaches 1 tile further and holds it two enemy turns.' },
  takeChalk: { name: 'Take the Chalk', ichor: 1, description: 'Ally within 3 tiles sheds up to 2 Quieting onto the Binder. She never takes enough to go past 3.' },
  pole: { name: 'Lamp-Pole', ichor: 0, description: 'Enemy 1–2 tiles away in a line takes 2.', empowered: 'Burn Ichor: takes 1 more and is pushed 1 tile away.' },
  turn: { name: 'Turn the Blow', ichor: 0, description: 'An enemy strike within 4 tiles lands 1 tile further on. Into a wall or off the edge, it is lost.', empowered: 'Burn Ichor: the strike moves 1 tile further still.' },
  flare: { name: 'Flare', ichor: 1, description: 'Pick a tile within 4: enemies on it and next to it take 1 and lose their strikes; a dashed circle there is put out.' },
};

/** People to protect. Enemies can strike them; they never move or act. */
export const NEUTRALS: Record<NeutralKind, UnitDef & { blurb: string; carried?: boolean; solid?: boolean; ignored?: boolean }> = {
  cart: { name: 'Wren\'s cart', hp: 8, move: 0, solid: true, blurb: 'A covered handcart with Wren Coyle and her father\'s last barrels in it. It rolls 2 tiles east each enemy turn if the way is clear. Enemies will strike it.' },
  barrel: { name: 'Untithed barrel', hp: 3, move: 0, blurb: 'One of Coyle\'s barrels of ichor. His men would rather burn it than see the Church take it. Each one lost costs 1 Ichor of the pay.' },
  statue: { name: 'Quieted pilgrim', hp: 3, move: 0, solid: true, ignored: true, blurb: 'A pilgrim gone fully to chalk, still aware, they say. Blocks movement and lines like a wall. Enemies leave the Quieted alone; a blow or a shove into one can break it.' },
  wren: { name: 'Wren Coyle', hp: 5, move: 0, carried: true, blurb: 'The Baron\'s daughter, fourteen, grey to the second knuckle. The Pilgrims want her alive: if she falls, they carry her off.' },
  tapper: { name: 'Coyle\'s tapper', hp: 6, move: 0, blurb: 'One of Baron Coyle\'s ichor tappers, too frightened to run. Enemies will strike him. Each tapper lost costs 1 Ichor of the pay.' },
};

function def(kind: UnitKind): UnitDef {
  if (kind in SQUAD) return SQUAD[kind as SquadKind];
  if (kind in NEUTRALS) return NEUTRALS[kind as NeutralKind];
  return ENEMIES[kind as EnemyKind];
}

export const unitName = (kind: UnitKind): string => def(kind).name;
export const moveRange = (kind: UnitKind): number => def(kind).move;
export const unitHp = (kind: UnitKind): number => def(kind).hp;
export const sideOf = (kind: UnitKind) => (kind in SQUAD ? 'squad' : kind in NEUTRALS ? 'neutral' : 'enemy') as 'squad' | 'neutral' | 'enemy';
