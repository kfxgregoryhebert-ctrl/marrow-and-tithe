// Core battle types. Nothing in src/core may import Phaser or touch the DOM:
// the rules run the same in the game, in tests and in AI simulations.

/** neutral: people on the battlefield the squad must protect (Coyle's tappers). They never move or act. */
export type Side = 'squad' | 'enemy' | 'neutral';
export type Tile = 'floor' | 'wall' | 'pit' | 'crack';
export type Phase = 'player' | 'won' | 'lost';

export interface Pos {
  x: number;
  y: number;
}

export type SquadKind = 'warden' | 'leech' | 'tithe' | 'gunner' | 'binder' | 'lamplighter';
export type EnemyKind = 'husk' | 'spitter' | 'penitent' | 'inquisitor' | 'pikeman' | 'chanter' | 'chalkMother' | 'hireling' | 'churchPike' | 'hound' | 'ringer' | 'knife' | 'scab' | 'scabling';

/** An elite enemy's extra: armoured takes 1 less from each hit, enraged strikes 1 harder, chanting adds Quieting to its strikes. */
export type Elite = 'armoured' | 'enraged' | 'chanting';
export type NeutralKind = 'tapper' | 'wren' | 'statue' | 'cart' | 'barrel';
export type UnitKind = SquadKind | EnemyKind | NeutralKind;

/** 'fled': an enemy cut off by the Wound gives up the fight (no Dread either way). */
/** 'taken': a protected person carried off alive (Wren). */
export type DeathCause = 'slain' | 'fell' | 'quiet' | 'fled' | 'taken';

/** Lasting changes to a squad unit from its trait and wounds. All optional; numbers add. */
export interface UnitMods {
  /** Added to every attack's damage. */
  damage?: number;
  /** Added to damage from Ichor abilities. */
  ichorDamage?: number;
  /** Added to damage against Inquisitors. */
  vsInquisitor?: number;
  /** Added to move range (never below 1). */
  move?: number;
  /** Taken off damage from Inquisitors. */
  inquisitorWard?: number;
  /** No Dread from allies or protected people falling. */
  fearless?: boolean;
  /** The first Quieting an enemy gives this unit in a battle is shrugged off (Pilgrim beads); each 1 is one more. */
  quietWard?: number;
  /** A Pilgrim Chanter's song adds no Quieting (Lapsed Pilgrim). */
  chantWard?: boolean;
  /** Added to damage against Pilgrims (Zealot). */
  vsPilgrim?: number;
  /** Dread gained whenever the squad burns Ichor (Zealot). */
  ichorDread?: number;
  /** Quieting's damage bonus comes this many levels sooner (Sleep-talker). */
  quietEarly?: number;
  /** Added to move range while below half HP (Coward). */
  fleeMove?: number;
  /** When an ally falls, +1 damage for the rest of the battle and 1 more Dread (Mourner). */
  grief?: boolean;
}

/** A class upgrade a member picks on reaching a rank (growth.ts). */
export type UpgradeId =
  | 'heavyHands' | 'ironRibs' | 'wideSlam' | 'hardShove'
  | 'deepDrain' | 'longMend' | 'calmHands' | 'bloodletter'
  | 'longHook' | 'sharpHook' | 'longToll' | 'fleet'
  | 'longBarrel' | 'tightShell' | 'heavyBolt' | 'bigShell'
  | 'farHush' | 'sharpHush' | 'deepHush' | 'broadBack'
  | 'farTurn' | 'hotPole' | 'hardTurn' | 'wideFlare';

export interface Unit {
  id: number;
  /** Class upgrades this member has picked. */
  upgrades?: UpgradeId[];
  /** The beads' ward has been used up this battle (older battles in progress). */
  wardUsed?: boolean;
  /** How many Quieting wards have been used this battle. */
  wardsUsed?: number;
  /** A Mourner whose friend has fallen this battle: +1 damage. */
  grieving?: boolean;
  /** The round enemies last added Quieting to this unit, and how much that round. */
  /** A protected person who, struck down, is carried off hurt rather than killed. */
  carriedOff?: boolean;
  quietedRound?: number;
  quietedBy?: number;
  /** Hushed by a Chalk-Binder: enemy phases left in which this enemy cannot move. */
  hushed?: number;
  kind: UnitKind;
  side: Side;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  /** Actions left this round (squad only). */
  ap: number;
  /** Has used its one ability this round (a unit may move twice, or move and act, but not act twice). */
  acted?: boolean;
  /** The round an enemy was last pushed or dragged (the Warden's Strike hits it harder that round). */
  movedRound?: number;
  /** 0–5. At RULES.shakenAt or more the unit gets 1 action per round. */
  dread: number;
  /** 0–4. Raised by Ichor abilities. */
  quieting: number;
  /** Set once the unit has dropped to half HP, so Dread rises only once per drop. */
  halfHpTriggered: boolean;
  /** The company member this unit represents, when the battle is part of a campaign. */
  memberId?: number;
  mods?: UnitMods;
  dead: boolean;
  deathCause?: DeathCause;
  /** The round it died in. */
  /** An elite enemy: gold-rimmed, +2 HP, and one extra. */
  elite?: Elite;
  /** Ichor a Gutter Knife has stolen this battle; it bleeds back when the Knife dies. */
  stolen?: number;
  /** The Chalk Mother has called her Penitents (at half health). */
  rallied?: boolean;
  /** Enemies this unit's own actions killed this battle (pushes into the Wound included), for the roll call. */
  kills?: number;
  diedRound?: number;
}

/** A telegraphed enemy attack: lands on `target` next enemy phase unless cancelled. */
export interface Strike {
  by: number;
  from: Pos;
  target: Pos;
  /** Extra tiles hit along with the target (the Chalk Mother's Benediction). */
  area?: Pos[];
  damage: number;
  /** Quieting added to each squad unit hit. */
  quieting: number;
  /** A melee strike is aimed at a person: if they step away, the striker may lunge after them (RULES.lunge). */
  mark?: number;
}

/** What wins a battle. Every battle is also lost if the whole squad falls. */
export type Objective =
  /** Kill every enemy. With breakAt, the rest flee once that share of the enemies has fallen. */
  | { type: 'rout'; breakAt?: number }
  /** Shut every valve tile by moving a squad member onto it. */
  | { type: 'valves'; tiles: Pos[] }
  /** Bring every living squad member to this row. */
  | { type: 'reach'; row: number }
  /** A cart rolls east each enemy phase; win when it reaches column toX. If it is lost, survive until `rounds` instead. */
  | { type: 'escort'; toX: number; speed: number; rounds: number }
  | { type: 'boss' }
  | { type: 'survive'; rounds: number }
  /**
   * Bring out the barrels: a squad member who steps onto one takes it. The Spasm can swallow a barrel, and one the
   * Wound cuts off from the squad is lost. Won when none are left on the ground, if at least one was taken.
   */
  | { type: 'salvage'; tiles: Pos[] };

export interface PendingSpawn {
  at: Pos;
  kind: EnemyKind;
}

/** What the place looks like. Only the view uses it. */
export type Theme = 'flesh' | 'ledges' | 'holdfast' | 'gallery' | 'road' | 'shrine';

export interface BattleState {
  width: number;
  height: number;
  tiles: Tile[][];
  units: Unit[];
  strikes: Strike[];
  spawns: PendingSpawn[];
  round: number;
  ichor: number;
  /** Enemy phases until the next Spasm. Cracks appear when this reaches 1. */
  spasmIn: number;
  phase: Phase;
  /** Rounds (1-based) at whose start a reinforcement is marked. */
  spawnRounds: number[];
  /** Kinds a reinforcement can be. */
  /** Valve tiles already shut (the valves objective). */
  shut?: Pos[];
  /** The squad member whose own action last killed an enemy or shut a valve, and the round: for the end of battle. */
  /** Squad members who turned to chalk: their tiles are walls, drawn as statues of them. */
  chalked?: { x: number; y: number; kind: UnitKind; unit: number }[];
  /** Barrels taken and barrels lost, in a salvage battle. */
  salvaged?: Pos[];
  lostBarrels?: Pos[];
  lastBlow?: { by: number; round: number; what: 'kill' | 'valve' | 'barrel' };
  /** Enemies on the field at the start, for objectives that break the enemy. */
  startEnemies?: number;
  /** The look of the place (art only). */
  theme?: Theme;
  spawnKinds: EnemyKind[];
  /** Enemy phases between Spasms in this battle. */
  spasmInterval: number;
  objective: Objective;
  rng: number;
  nextId: number;
}

export type AbilityId =
  | 'strike'
  | 'shove'
  | 'slam'
  | 'drain'
  | 'mend'
  | 'hook'
  | 'lash'
  | 'toll'
  | 'bolt'
  | 'burst'
  | 'hush'
  | 'takeChalk'
  | 'pole'
  | 'turn'
  | 'flare';

/** Everything that happens, in order, so the view can animate it and the log can describe it. */
export type GameEvent =
  | { type: 'move'; unit: number; from: Pos; to: Pos; forced: boolean; climbed?: boolean }
  | { type: 'barrel'; at: Pos; by: number }
  | { type: 'tolled'; by: number; pushed: number[] }
  | { type: 'stolen'; by: number; from: number }
  | { type: 'split'; unit: number; into: number[] }
  | { type: 'rallied'; unit: number; called: number[] }
  | { type: 'barrelLost'; at: Pos; cutOff?: boolean }
  | { type: 'bump'; unit: number; into: Pos }
  | { type: 'damage'; unit: number; amount: number; hpAfter: number }
  | { type: 'heal'; unit: number; amount: number; hpAfter: number }
  | { type: 'death'; unit: number; cause: DeathCause }
  | { type: 'ability'; unit: number; ability: AbilityId; target: Pos; power?: boolean }
  | { type: 'strikeLands'; by: number; target: Pos; hit: number | null; area?: Pos[] }
  | { type: 'strikeCancelled'; by: number }
  | { type: 'graze'; by: number; unit: number }
  | { type: 'crack'; tiles: Pos[] }
  | { type: 'collapse'; tiles: Pos[] }
  | { type: 'spawnMarked'; at: Pos }
  | { type: 'spawn'; unit: number }
  | { type: 'spawnBlocked'; at: Pos; by: number }
  | { type: 'quieting'; unit: number; level: number; byEnemy?: boolean }
  | { type: 'unmoved'; unit: number }
  | { type: 'valve'; at: Pos; /** Shut from below because the Spasms cut it off from the squad. */ cutOff?: boolean }
  | { type: 'warded'; unit: number; by?: 'hymn' }
  /** A Mourner's friend has fallen: +1 damage for the rest of the battle. */
  | { type: 'grief'; unit: number }
  | { type: 'hushed'; unit: number }
  | { type: 'strikeTurned'; by: number; from: Pos; to: Pos; carried?: boolean }
  | { type: 'snuffed'; at: Pos }
  | { type: 'ichorGain'; unit: number; amount: number }
  | { type: 'enemyMove'; unit: number; from: Pos; to: Pos }
  | { type: 'round'; round: number }
  | { type: 'phase'; phase: Phase };
