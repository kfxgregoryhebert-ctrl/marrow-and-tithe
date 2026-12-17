// The campaign layer: the company between battles, following the Act 1 script in act1.ts.
// Pure TypeScript, like the rest of src/core. Numbers live in CAMPAIGN below and are
// recorded in the Combat Rules Sheet's campaign section.
import { GATE_EVENTS, type GateEventId, type GateView, ACT_1, BRANCHES, CLASS_UNLOCKS, EVENTS, JOBS, JOB_GOALS, STORY, STORY_MEMBERS, type BranchId, type EventId, type Faction, type Protected, type Step, type StoryId, type StoryMemberId } from './act1';
import type { BattleOptions, Scenario } from './battle';
import { BASE_CLASSES, RULES, SQUAD } from './data';
import { MAPS, type BattleMap } from './scenarios';
import { PIECE_SETS, buildLayout, setsOpen } from './pieces';
import { TRAITS, WOUNDS, mergeMods, takenAsTithe, type TraitId, type WoundId } from './traits';
import type { BattleState, Elite, EnemyKind, Objective, Pos, SquadKind, UpgradeId } from './types';
import { CLASS_UPGRADES, RANKS, RANK_HP, UPGRADES, pendingRank, rankOf, rankReached } from './growth';
import { placeOfMap, trailOf, type TrailStop } from './atlas';
import { FAMILY_NAMES, FIRST_NAMES, FOUNDER_NAMES, cleanName, suggestName, type BackgroundId, type Difficulty, type KeepsakeId, type UnlockId } from './opening';
import type { SetupId } from './act1';

export type { Faction } from './act1';

export const CAMPAIGN = {
  startingIchor: 5,
  startingDebt: 300,
  /** Most Ichor a squad can carry into one battle. */
  /** Act 1's Tithe takes most of the stock, as the Story Outline says. */
  firstTithe: 15,
  titheIncrease: 2,
  /** Ichor an optional contract pays, inclusive range. */
  rewardMin: 1,
  rewardMax: 3,
  /** Interest added to the debt at every Tithe, as a fraction. */
  debtInterest: 0.15,
  debtPaidPerContract: 10,
  /** How many members go into a battle. */
  squadSize: 3,
  /** Interest the debt gathers over every battle's days, as a fraction: it keeps pace with the pay, by design. */
  battleInterest: 0.03,
  /** Optional contracts cost time: this many marks of interest accrue while the company works. */
  optionalInterest: 15,
  restHealFraction: 0.5,
  /** What the Church charges for a contract the Tally failed and limped home from (Gentle and Hard). */
  failedContract: 20,
  /** A member who sits a battle out at the gate rests this much Quieting off. The only steady way back from chalk. */
  benchCalm: 1,
  /** A Watchman founder knows where a company can sleep: rest heals this much instead. */
  watchmanHeal: 0.75,
  /** A Tithe-runner founder knows which figures the collector rounds: the Tithe is this much less. */
  runnerTitheOff: 2,
  restDreadRecovery: 1,
  /** Extra Ichor a salvage job pays for each Grave-robber who comes back from it. */
  graverobberSalvage: 2,
  /** How many of the mother's trades each new company is offered. */
  tradesOffered: 5,
  tonicCost: 1,
  recruitCost: 2,
  relicHp: 2,
  shadowBattles: 2,
  rosterSize: 4,
  maxTrust: 3,
  /** Recruits waiting at the gate to choose from. */
  candidates: 3,
  /** A member ending a won battle at or below this fraction of max HP takes a lasting wound. */
  woundAt: 0.25,
  treatCost: 3,
  /** Ichor tonic cost for a Gutter-Born member. */
  gutterTonicCost: 2,
  orphanBloodDread: 2,
  /** Side work from this many battles fought on has an elite among the enemies. */
  eliteFrom: 4,
  /** How often side work is on a board put together from pieces rather than a hand-made map. */
  piecedChance: 0.5,
  /** Chance that something happens at the gate on coming back from a battle, and the battles between two. */
  gateEventChance: 0.35,
  gateEventGap: 2,
  /** Unspent battle Ichor brought home after a won battle: 1 company Ichor for every this many left. */
  bottleEvery: 2,
  /** Striking a member from the Ledger: their debt goes back on the Church's rolls, and this much lands on yours. */
  strikeDebt: 20,
  /** Added to that for each rank they reached (Blooded, Hardened): the Church knows what they were worth. */
  strikeDebtPerRank: 10,
  /** A recruit who never fought is barely on the books; the Church is glad to be rid of the Faithless (this much less). */
  strikeDebtStranger: 10,
  strikeDebtFaithless: 10,
  /** Dread for those who stay, by who left: a stranger, a member, a veteran (Hardened or this many battles), or a mercy. */
  strikeDread: { stranger: 0, member: 1, veteran: 2, mercy: -1 },
  strikeVeteranBattles: 5,
  /** An Orphan takes this much more whenever someone they fought beside is let go. */
  strikeOrphanDread: 1,
  optionalEnemies: 6,
  /** Barrels to bring out in a salvage job; each pays 1 Ichor. */
  barrels: 3,
  /** Rounds to hold out in a hold job. */
  holdRounds: 5,
  /** Pay lost for each protected person who dies. */
  neutralLossPay: 1,
} as const;

export interface Member {
  id: number;
  name: string;
  kind: SquadKind;
  hp: number;
  maxHp: number;
  dread: number;
  quieting: number;
  relic: string | null;
  battles: number;
  trait: TraitId;
  wounds: WoundId[];
  /** Set for the named people who join in the story. */
  story?: StoryMemberId;
  /** Old saves: held back from the next battle. Replaced by `inSquad`. */
  resting?: boolean;
  /** Chosen to go into the next battle. */
  inSquad?: boolean;
  /** Class upgrades picked, one per rank reached (growth.ts). */
  upgrades?: UpgradeId[];
}

export interface Contract {
  id: number;
  title: string;
  giver: Faction;
  /** The place's hand-made map; a side job on a pieced board keeps it to say where it is. */
  mapId: string;
  /** A board put together from pieces for this job, used instead of the hand-made map. */
  layout?: BattleMap;
  enemies: EnemyKind[];
  reward: number;
  spawnRounds: number[];
  spawnKinds?: EnemyKind[];
  objective?: Objective;
  spasmInterval?: number;
  /** People to protect in this battle. */
  neutrals?: Protected[];
  /** Set for story battles; optional contracts have none. */
  story?: StoryId;
  /** A lost battle offered again: its road (if any) was taken already. */
  retake?: boolean;
  /** What an optional job asks, for the briefing (story battles keep theirs in the script). */
  goal?: string;
  /** Which of the enemies (by index) are elites, and their extra. */
  elites?: { at: number; kind: Elite }[];
  /** Set when this contract is one road of a branch. */
  road?: { branch: BranchId; index: number };
}

/** A member the company lost: who they were, and how they left it. */
export interface Gone {
  name: string;
  kind: SquadKind;
  rank: number;
  battles: number;
  day: number;
  /** A few words: "fell into the Wound at the Pilgrim shrine", "was given to the Church for the Tithe". */
  how: string;
}

export interface LedgerEntry {
  day: number;
  /** Which of the Tithe-house's bells had last rung when it was written (6 is morning, 22 the last before the vigil). Missing in older saves. */
  bell?: number;
  text: string;
  /** A struck-through line: the dead and the taken. */
  struck?: boolean;
}

/** What one battle did to the company, shown on the after-action page until the player moves on. */
export interface Report {
  title: string;
  won: boolean;
  rounds: number;
  /** Members lost, and how. */
  fallen: { name: string; kind: SquadKind; how: string }[];
  /** Lasting wounds taken. */
  wounded: { name: string; wound: string; effect: string }[];
  /** The squad that came back, after the rest. */
  back: { name: string; kind: SquadKind; hp: number; maxHp: number; dread: number; quieting?: number }[];
  /** Lost, and limped home: what it cost. Gentle may also fight it again from the start. */
  limped?: { debt: number; giver: Faction };
  canRetry?: boolean;
  /** Who rested Quieting off at the gate while the others fought. */
  calmed?: { name: string; quieting: number }[];
  /** Protected people lost. */
  lost: string[];
  /** Gamblers back from the fight, and what their dice did to the Ichor stock. */
  dice?: { name: string; ichor: number }[];
  /** `bottled`: battle Ichor left unspent and brought home (counted in `total`). */
  pay: { base: number; bonus: number; docked: number; total: number; bottled?: number };
  debt: { before: number; paid: number; interest: number; extra: number; after: number };
  ichor: { before: number; after: number };
  /** Everything the Ledger gained from the battle, oldest first. */
  lines: string[];
  /** The one line about this fight from the end of the battle, repeated at the top of the report. */
  line?: string;
  /** Penn has written this report into the Ledger on screen (the page plays once). */
  penned?: boolean;
  /** Members who reached a new rank, and have an upgrade to pick. */
  promoted?: { id: number; name: string; rank: string }[];
}

/** One point on the debt's history, for the chart. */
export interface DebtPoint {
  day: number;
  debt: number;
  why: string;
}

export type CampaignPhase = 'gate' | 'battle' | 'over' | 'complete';

export interface CampaignState {
  day: number;
  /** Index into ACT_1. */
  step: number;
  contractsDone: number;
  ichor: number;
  debt: number;
  /** What the debt really was, in Penn's copy (set by the founder's background). */
  trueDebt?: number;
  titheAmount: number;
  titheDue: boolean;
  deferUsed: boolean;
  /** Next Tithe is doubled because the last one was deferred. */
  titheDoubled: boolean;
  /** Battles left in which an inquisitor shadows the company. */
  shadowed: number;
  trust: Record<Faction, number>;
  flags: Record<string, boolean>;
  members: Member[];
  /** Relics waiting for a bearer: each is a fallen member's keepsake. */
  relics: string[];
  /** Everyone the company has lost, in order, for the roll at the end. Missing in saves from before it was kept. */
  gone?: Gone[];
  /** Recruits waiting at the gate. */
  candidates: Member[];
  /** Classes the story has opened beyond the first three, in the order they opened. */
  unlocked?: SquadKind[];
  /** Dread added at the start of the current battle by traits and wounds, taken off again afterwards. */
  battleDread?: Record<number, number>;
  offers: Contract[];
  active: Contract | null;
  ledger: LedgerEntry[];
  /** The last battle's after-action report, until the player has read it. */
  report?: Report | null;
  /** How the last battle went, for the talk around the Tally's house that day. */
  lastFight?: { won: boolean; fallen: string[]; day: number };
  /** The last chapter whose card the player has seen (1-based). */
  chapterSeen?: number;
  /** Chapters in which the Tally has already limped home from a lost battle (Hard allows one each). */
  failedChapters?: number[];
  /** Gentle: the company as it was before the current battle, so a lost one can be fought again. */
  before?: string;
  /** The debt after each thing that moved it. */
  debtHistory?: DebtPoint[];
  /** Every battle fought, in order, for the map of the Limb. Missing in saves from before it was kept. */
  trail?: TrailStop[];
  /** The founder's name, written into the Ledger at the signing. Old saves have none. */
  founder?: string;
  /** How hard the Limb is. Old saves are Hard. */
  difficulty?: Difficulty;
  /** The founder's own trade, and what they kept of their mother's. */
  background?: BackgroundId;
  keepsake?: KeepsakeId;
  /** The two debtors of each class to choose the first three from, at the start. */
  starters?: Member[];
  /** Something happening at the gate, waiting on the player's choice; `who` is the member it happens to. */
  gateEvent?: { id: GateEventId; who?: number } | null;
  /** Gate events already met this run (each happens once). */
  gateSeen?: GateEventId[];
  /** contractsDone when the last gate event happened. */
  lastGateEvent?: number;
  /** Which company this is, for the Hall of the Fallen. Old saves get one when loaded. */
  runId?: number;
  phase: CampaignPhase;
  rng: number;
  nextId: number;
}

// ---- Randomness ------------------------------------------------------------

/** The founder's name, or "the founder" for a save from before names. */
export function founderName(c: CampaignState): string {
  return c.founder ?? 'the founder';
}

export function firstName(c: CampaignState): string {
  return c.founder ? c.founder.split(' ')[0] : 'you';
}

/** Ledger text speaks of "the founder"; once the founder has a name, the Ledger uses it. */
function named(c: CampaignState, text: string): string {
  if (!c.founder) return text;
  return text.replace(/\bThe founder\b/g, c.founder).replace(/\bthe founder\b/g, c.founder);
}

// ---- What the opening's choices change -----------------------------------------

export const treatCost = (c: CampaignState): number => (c.background === 'bonesetter' ? 2 : CAMPAIGN.treatCost);
export const recruitCost = (c: CampaignState): number => (c.background === 'deserter' ? 1 : CAMPAIGN.recruitCost);
export const relicHp = (c: CampaignState): number => (c.background === 'gravedigger' ? 3 : CAMPAIGN.relicHp) + (c.flags.originOssuary ? 1 : 0);
export const debtPaid = (c: CampaignState): number => (c.keepsake === 'book' ? 12 : CAMPAIGN.debtPaidPerContract);
/** Interest per battle, as a fraction: the clerk's 2 in the hundred or the usual 3, halved again if Penn rewrote the paper. */
export const jobRate = (c: CampaignState): number => (c.background === 'clerk' ? 0.02 : CAMPAIGN.battleInterest) * (c.flags.pennRewrote ? 0.5 : 1);
/** Ichor every battle starts with. */
export const battleIchor = (c: CampaignState): number => RULES.battleIchorStart + (c.keepsake === 'lamp' ? 1 : 0) + (c.difficulty === 'gentle' ? 1 : 0);
/** How much the difficulty moves the Tithe. */
const TITHE_SHIFT: Record<Difficulty, number> = { gentle: -3, hard: 0, cruel: 3 };

/** A contract as hard as the company chose: Gentle drops an enemy and a reinforcement, Cruel adds one of each. */
function tune(c: CampaignState, o: Contract): Contract {
  const d = c.difficulty ?? 'hard';
  // Hard has one reinforcement more than the battle lists (the first comes twice); Cruel also an enemy more and
  // a reinforcement on top; Gentle one enemy fewer and the battle's own reinforcements.
  const more = (n: number) => {
    for (let k = 0; k < n && o.spawnRounds.length; k++) o.spawnRounds = [...o.spawnRounds, o.spawnRounds[k % o.spawnRounds.length] + (k > 0 ? 1 : 0)].sort((a, b) => a - b);
  };
  // The first contract is a lesson, the same on Gentle and Hard; Cruel adds to it as to everything.
  const lesson = o.story === 'ledges' && d !== 'cruel';
  if (lesson) {
    // nothing
  } else if (d === 'gentle') {
    let i = o.enemies.length - 1;
    while (i >= 0 && o.enemies[i] === 'chalkMother') i--;
    if (i >= 0 && o.enemies.length > 2) o.enemies.splice(i, 1);
  } else if (d === 'hard') more(1);
  else if (d === 'cruel') {
    o.enemies.push(o.spawnKinds?.[0] ?? 'husk');
    more(2);
  }
  // Elites: side work later in the act has one; Cruel adds one to side work. Story battles after the
  // first few have one on Hard and Cruel. Never the Chalk Mother.
  const late = c.contractsDone >= CAMPAIGN.eliteFrom;
  const n = o.story ? (d !== 'gentle' && late ? 1 : 0) : (late ? 1 : 0) + (d === 'cruel' ? 1 : 0) - (d === 'gentle' ? 1 : 0);
  const open = o.enemies.map((k, i) => (k === 'chalkMother' ? -1 : i)).filter((i) => i >= 0);
  const kinds: Elite[] = ['armoured', 'enraged', 'chanting'];
  o.elites = [];
  for (let k = 0; k < n && open.length; k++) {
    const at = open.splice(Math.floor(rand(c) * open.length), 1)[0];
    o.elites.push({ at, kind: pick(c, kinds) });
  }
  return o;
}

export function rand(c: CampaignState): number {
  c.rng = (c.rng * 16807) % 2147483647;
  return (c.rng - 1) / 2147483646;
}

const pick = <T>(c: CampaignState, list: readonly T[]): T => list[Math.floor(rand(c) * list.length)];

// ---- Names and words -------------------------------------------------------

const FIRST = FIRST_NAMES;
const LAST = FAMILY_NAMES;
const KEEPSAKES: Record<SquadKind, string[]> = {
  warden: ['cracked buckler', 'knucklebone charm', 'dented helm'],
  leech: ['glass lancet', 'bloodied apron', 'leech jar'],
  tithe: ['ledger hook', 'rusted chain link', 'tally stick'],
  gunner: ['spent bolt-case', 'scaffold rope', 'powder horn'],
  binder: ['chalk stub', 'hymn ribbon', 'cracked prayer slate'],
  lamplighter: ['lamp-wick', 'snuffer', 'cut Lantern badge'],
};

export type ShownFaction = 'church' | 'barons' | 'pilgrims';

/** Index 0 is trust −3, index 6 is +3. The +2 line says the faction would follow the company: an ending has opened. */
const TRUST_WORDS: Record<ShownFaction, string[]> = {
  church: [
    'The Church has struck the Tally from its books.',
    'Inquisitors ask after the Tally by name.',
    'The Church watches the Tally closely.',
    'The Church counts the Tally among its debtors.',
    'The Church finds the Tally useful.',
    'The Church would trust the Tally with its rites.',
    'The Church speaks of the Tally as its own.',
  ],
  barons: [
    'Coyle\'s men spit when the Tally passes.',
    'The Barons will not hire the Tally.',
    'The Barons count the Tally as the Church\'s dogs.',
    'The Barons know the Tally\'s name, and little else.',
    'The Barons pay the Tally on time.',
    'Coyle would stand beside the Tally.',
    'The Barons drink to the Tally.',
  ],
  pilgrims: [
    'The Pilgrims sing the Tally\'s names as a curse.',
    'The Pilgrims call the Tally butchers.',
    'The Pilgrims fall silent when the Tally passes.',
    'The Pilgrims do not know the Tally.',
    'The Pilgrims leave chalk marks where the Tally sleeps.',
    'The Pilgrims would follow the Tally into the Quiet.',
    'The Pilgrims sing of the Tally at their altars.',
  ],
};

export function trustWords(c: CampaignState, f: ShownFaction): string {
  return TRUST_WORDS[f][Math.max(-3, Math.min(3, c.trust[f])) + 3];
}

/** The latest word of the founder's daughter, for the Ledger. */
export function nessLine(c: CampaignState): string {
  const f = c.flags;
  if (c.phase === 'over') return 'Ness has been taken into Church service.';
  if (f.pennExposed || f.pennRewrote || f.pennSpared) return `Ness was never coming home by paying. The Tally needs another way: a Free Company charter. On the foundling-house wall she has drawn ${firstName(c)} holding a key.`;
  if (c.deferUsed) return 'An inquisitor has asked after Ness by name.';
  if (f.metAgnes) return 'Ness is at the foundling house. Agnes Penn keeps her, and Ness draws the company in chalk on the wall.';
  return 'Ness is at the foundling house at Lantern Gate, surety for the contract.';
}

export interface Seal {
  name: string;
  state: 'held' | 'lost' | 'open';
  note: string;
}

/** The Free Company charter's three seals, once the company knows of the charter. */
export function charterSeals(c: CampaignState): Seal[] {
  const f = c.flags;
  if (!(f.pennExposed || f.pennRewrote || f.pennSpared)) return [];
  return [
    f.pennExposed
      ? { name: 'The true paper', state: 'lost', note: 'Given to the Church auditor. This seal is lost.' }
      : { name: 'The true paper', state: 'held', note: `Held: ${c.trueDebt ?? 40} marks in Penn's hand.` },
    { name: 'A patron\'s seal', state: 'open', note: 'Not yet. One faction must trust the Tally enough to sign.' },
    { name: 'Standing at the heart', state: 'open', note: 'Not yet.' },
  ];
}

/** The Free Company charter's three seals, in words. */
export function charterLines(c: CampaignState): string[] {
  return charterSeals(c).map((s) => `${s.name}: ${s.note[0].toLowerCase()}${s.note.slice(1)}`);
}

/** The numbers the story text can mention. */
export function eventVars(c: CampaignState) {
  return {
    debt: c.debt,
    trueDebt: c.trueDebt ?? 40,
    paid: debtPaid(c),
    jobRate: Math.round(jobRate(c) * 100),
    founder: c.founder ?? 'the founder',
    first: firstName(c),
    titheRate: Math.round(CAMPAIGN.debtInterest * 100),
  };
}

/** Note the debt as it stands, for the chart. */
function noteDebt(c: CampaignState, why: string) {
  (c.debtHistory ??= []).push({ day: c.day, debt: c.debt, why });
}

/** Mark the after-action report read. */
export function dismissReport(c: CampaignState): void {
  c.report = null;
}

/** The roads the company took through the act, for the closing page. */
export function recapLines(c: CampaignState): string[] {
  const f = c.flags;
  const pick = (...pairs: [boolean | undefined, string][]) => pairs.find(([ok]) => ok)?.[1] ?? '';
  return [
    `${f.originTapper ? 'The founder, a ledge-tapper\'s child,' : f.originServant ? 'The founder, child of a Tithe-house servant,' : f.originPilgrim ? 'The founder, child of a Pilgrims\' seamstress,' : f.originSmuggler ? 'The founder, a smuggler\'s child,' : f.originMidwife ? 'The founder, the midwife\'s child,' : f.originHoist ? 'The founder, child of the hoist crews\' cook,' : f.originOssuary ? 'The founder, child of the ossuary\'s washer of the dead,' : f.originChoir ? 'The founder, child of a woman who walked out of the Chalk choir,' : f.originBought ? 'The founder, child of a Tithe bought back,' : 'The founder, child of a refinery hand,'} signed the family debt over to the Tally. Ness was held at Lantern Gate as surety.`,
    pick([f.tamDied, 'Tam Coyle died on the ledges in the first contract.'], [f.accusedTam, 'Tam Coyle joined the Tally, and was wrongly accused of the leak.'], [f.tamStruck, 'Tam Coyle joined the Tally, and was struck from its Ledger.'], [f.tamJoined, 'Tam Coyle joined the Tally.'], [f.tamSentHome, 'Tam Coyle was sent home to his uncle.']),
    pick([f.roadRace, 'The Tally raced Vell\'s Lanterns to Rib Hollow.'], [f.wrenTaken, 'The Tally defended Coyle\'s holdfast, and the Pilgrims carried Wren off.'], [f.roadHoldfast, 'The Tally defended Coyle\'s holdfast and kept Wren safe.']),
    pick([f.reportedCoyle, 'Coyle\'s untithed barrels were reported to the Church.'], [f.tookBribe, 'The Tally took Coyle\'s share and kept his secret.']),
    pick([f.brannocTaken, 'Brannoc Reede, the informer, was handed to the inquisitor.'], [f.brannocTurned, 'Brannoc Reede, the informer, was turned against Odile.'], [f.brannocCast, 'Brannoc Reede, the informer, was cast out.'], [f.brannocStruck, 'Brannoc Reede joined the Tally, and was struck from its Ledger.'], [f.brannocJoined && f.leakIgnored, 'Brannoc Reede joined the Tally. The leak was never named.'], [f.brannocTurnedAway, 'Brannoc Reede was turned away at the gate.']),
    pick([f.roadLines, 'The Tally went down the tapping lines with Coyle\'s guides.'], [f.roadJoint, 'The Tally took Ser Odile\'s truce for the assault on the shrine.'], [f.roadDeep, f.brokeStatue ? 'The Tally took the deep path, and broke some of the Quieted on the way.' : 'The Tally took the deep path through the Quieted, and broke none of them.']),
    pick([f.motherSpared, 'The Chalk Mother was let go into the deep Wound.'], [f.motherKilled, 'The Chalk Mother died at her altar.']),
    pick([f.paidInBlood, 'The first Tithe was paid in blood.'], [c.deferUsed, 'The first Tithe was deferred.'], [true, 'The first Tithe was paid in Ichor.']),
    pick([f.pennExposed, 'Penn was exposed to the Church, and the true paper went with him.'], [f.pennRewrote, 'Penn was made to halve the interest. The founder kept the true paper.'], [f.pennSpared, 'The founder took Penn\'s true paper and left him be.']),
    pick([f.wrenSeized, 'The inquisitors took Wren off the Limb road.'], [f.roadFlight, 'The Tally got Wren out of the Limb, against the Church.'], [f.roadSeizure, 'The Tally seized Coyle\'s barrels for the Church.'], [f.roadStayOut, 'The Tally stayed out of the fight over Coyle\'s barrels.']),
  ]
    .filter(Boolean)
    .map((l) => named(c, l));
}

export const FACTION_NAMES: Record<Faction, string> = { church: 'Church of the Marrow', barons: 'Hollow Barons', pilgrims: 'Quiet Pilgrims', gutter: 'Gutter Folk' };

// ---- Set-up ----------------------------------------------------------------

function newMember(c: CampaignState, kind: SquadKind): Member {
  const trait = pick(c, Object.keys(TRAITS) as TraitId[]);
  const hp = SQUAD[kind].hp + (TRAITS[trait].maxHp ?? 0);
  // First names stay unique among the company and the candidates, so buttons and the Ledger are unambiguous.
  const taken = new Set([...c.members, ...(c.candidates ?? []), ...(c.starters ?? []), ...(c.founder ? [{ name: c.founder }] : [])].map((m) => m.name.split(' ')[0]));
  const free = FIRST.filter((f) => !taken.has(f));
  const first = pick(c, free.length ? free : FIRST);
  return { id: c.nextId++, name: `${first} ${pick(c, LAST)}`, kind, hp, maxHp: hp, dread: 0, quieting: TRAITS[trait].quieting ?? 0, relic: null, battles: 0, trait, wounds: [] };
}

/**
 * The debtors waiting were named before the founder was: one who shares the founder's first name takes
 * another (the first free one, not a roll, so nothing else in the company's seeded future changes).
 */
function renameAfterFounder(c: CampaignState) {
  const mine = c.founder?.split(' ')[0];
  if (!mine) return;
  const everyone = [...c.members, ...(c.candidates ?? []), ...(c.starters ?? [])];
  for (const m of everyone) {
    const [first, ...rest] = m.name.split(' ');
    if (first !== mine) continue;
    const taken = new Set([mine, ...everyone.map((o) => o.name.split(' ')[0])]);
    const free = FIRST.find((f) => !taken.has(f));
    if (free) m.name = [free, ...rest].join(' ');
  }
}

/** A member joins the company, carrying the oldest waiting relic if there is one. */
function join(c: CampaignState, m: Member) {
  const relic = c.relics.shift();
  if (relic) {
    m.relic = relic;
    m.maxHp += relicHp(c);
    m.hp += relicHp(c);
  }
  // A newcomer takes an empty place in the squad if there is one; otherwise waits at the gate.
  normalizeSquad(c);
  m.inSquad = c.members.filter((x) => x.inSquad).length < CAMPAIGN.squadSize;
  c.members.push(m);
}

/** The classes the company can sign: the first three, then those the story has opened. */
export function openClasses(c: CampaignState): SquadKind[] {
  return [...BASE_CLASSES, ...(c.unlocked ?? [])];
}

/** Fresh faces at the gate: one of each open class, each with a trait. */
export function refreshCandidates(c: CampaignState): void {
  c.candidates = [];
  for (const k of openClasses(c)) c.candidates.push(newMember(c, k));
}

/** After a story choice: any class whose condition now holds opens, and one of them waits at the gate. */
function checkUnlocks(c: CampaignState): void {
  for (const u of CLASS_UNLOCKS) {
    if (c.unlocked?.includes(u.kind) || !u.when(c.flags)) continue;
    (c.unlocked ??= []).push(u.kind);
    const m = newMember(c, u.kind);
    c.candidates = [m, ...c.candidates.filter((x) => x.kind !== u.kind)];
    log(c, u.ledger(c.flags, m.name));
  }
}

function log(c: CampaignState, text: string, struck = false) {
  const t = named(c, text);
  c.ledger.unshift({ day: c.day, bell: bellFor(c.ledger[0], c.day, t), text: t, struck });
}

/**
 * The bell a new Ledger line is written at: a new day starts in the morning (the 6th to 8th bell), and
 * each line after moves the day on by up to two bells (most by none or one), never past the 22nd. Made up from the words
 * themselves, not the company's seeded dice, so it changes nothing else.
 */
export function bellFor(last: LedgerEntry | undefined, day: number, text: string): number {
  let h = day * 31;
  for (let i = 0; i < text.length; i++) h = (h * 33 + text.charCodeAt(i)) >>> 0;
  if (!last || last.day !== day || last.bell === undefined) return 6 + (h % 3);
  return Math.min(22, last.bell + [0, 0, 1, 1, 2][h % 5]);
}

function addTrust(c: CampaignState, f: Faction, n: number) {
  c.trust[f] = Math.max(-CAMPAIGN.maxTrust, Math.min(CAMPAIGN.maxTrust, c.trust[f] + n));
}

/**
 * A new company. `known` lists classes the player has opened in earlier companies (kept outside the
 * rules, with the player's settings): two debtors of each wait among the first three to choose from.
 */
/**
 * A new company. `known` are classes earlier companies opened; `unlocks` what earlier companies earned
 * (hall.ts); `fallen` a debtor an earlier company lost, whose keepsake this one carries if that is unlocked.
 */
export function newCampaign(seed: number, known: SquadKind[] = [], unlocks: UnlockId[] = [], fallen?: { name: string; kind: SquadKind }): CampaignState {
  const c: CampaignState = {
    day: 1,
    step: 0,
    contractsDone: 0,
    ichor: CAMPAIGN.startingIchor,
    debt: CAMPAIGN.startingDebt,
    titheAmount: CAMPAIGN.firstTithe,
    titheDue: false,
    deferUsed: false,
    titheDoubled: false,
    shadowed: 0,
    trust: { church: 0, barons: 0, pilgrims: 0, gutter: 0 },
    flags: {},
    members: [],
    relics: [],
    gone: [],
    candidates: [],
    offers: [],
    active: null,
    ledger: [],
    trail: [],
    phase: 'gate',
    rng: (Math.abs(Math.floor(seed)) % 2147483646) + 1,
    nextId: 1,
  };
  // Two debtors of each class wait at the gate; the first of each signs on until the player chooses.
  c.difficulty = 'hard';
  c.founder = suggestName(() => rand(c));
  c.starters = [];
  const extra = CLASS_UNLOCKS.map((u) => u.kind).filter((k) => known.includes(k));
  for (const kind of [...BASE_CLASSES, ...extra]) {
    const a = newMember(c, kind);
    c.starters.push(a);
    let b = newMember(c, kind);
    for (let i = 0; i < 6 && b.trait === a.trait; i++) b = { ...newMember(c, kind), id: b.id };
    c.starters.push(b);
  }
  for (const kind of BASE_CLASSES) join(c, { ...c.starters.find((m) => m.kind === kind)! });
  c.runId = seed;
  for (const u of unlocks) c.flags[`unlocked:${u}`] = true;
  // Five of the mother's ten trades are offered to each company, drawn from the seed on dice of their
  // own, so the company's seeded future is the same whichever five come up.
  let r = (Math.abs(Math.floor(seed)) % 2147483646) + 7;
  const trades = EVENTS.origin.choices.map((ch) => ch.effect.flag!).filter(Boolean);
  for (let i = trades.length - 1; i > 0; i--) {
    r = (r * 48271) % 2147483647;
    const j = r % (i + 1);
    [trades[i], trades[j]] = [trades[j], trades[i]];
  }
  for (const f of trades.slice(0, CAMPAIGN.tradesOffered)) c.flags[`offer:${f}`] = true;
  // A keepsake of someone an earlier company lost, for whoever signs first.
  if (fallen && unlocks.includes('fallenKeepsake')) c.relics.push(`${pick(c, KEEPSAKES[fallen.kind])} of ${fallen.name}`);
  // Which clue points at the informer is drawn per company, so replays differ.
  c.flags[rand(c) < 0.5 ? 'clueWick' : 'clueLetter'] = true;
  refreshCandidates(c);
  enterStep(c);
  return c;
}

// ---- The Act 1 script ------------------------------------------------------

export function currentStep(c: CampaignState): Step | undefined {
  return ACT_1[c.step];
}

/** The opening page that asks for more than a choice, if the company is on one. */
export function currentSetup(c: CampaignState): SetupId | null {
  const st = currentStep(c);
  return c.phase === 'gate' && st?.kind === 'setup' ? st.id : null;
}

/** The signing: the founder's name and how hard the Limb is. */
export function sign(c: CampaignState, name: string, difficulty: Difficulty): boolean {
  if (currentSetup(c) !== 'signing') return false;
  c.founder = cleanName(name) ?? c.founder ?? FOUNDER_NAMES[0];
  renameAfterFounder(c);
  c.difficulty = difficulty;
  c.titheAmount = CAMPAIGN.firstTithe + TITHE_SHIFT[difficulty];
  log(c, `${c.founder} opens a fresh Ledger at Lantern Gate.`);
  advance(c);
  return true;
}

/** The first three: one chosen debtor of each class, from the two waiting. */
export function pickStarters(c: CampaignState, ids: number[]): boolean {
  if (currentSetup(c) !== 'squad' || !c.starters) return false;
  // Any three debtors, no two of the same class; places left open go to the first of each first class.
  const chosen: Member[] = [];
  for (const id of ids) {
    const m = c.starters.find((x) => x.id === id);
    if (m && chosen.length < CAMPAIGN.squadSize && !chosen.some((x) => x.kind === m.kind)) chosen.push(m);
  }
  for (const k of BASE_CLASSES) {
    if (chosen.length >= CAMPAIGN.squadSize) break;
    if (!chosen.some((x) => x.kind === k)) chosen.push(c.starters.find((m) => m.kind === k)!);
  }
  c.members = [];
  for (const m of chosen) {
    const n = { ...m };
    join(c, n);
    log(c, `${m.name} signs the Ledger as a ${SQUAD[m.kind].name}. ${TRAITS[m.trait].name}: ${TRAITS[m.trait].origin}${n.relic ? ` Carries the ${n.relic}, left by a company that fell before the Tally.` : ''}`);
  }
  c.starters = undefined;
  advance(c);
  return true;
}

/** Finish an opening page as it stands (the suggested name and Hard, or the first debtor of each class). */
export function skipSetup(c: CampaignState): boolean {
  const id = currentSetup(c);
  if (id === 'signing') return sign(c, c.founder ?? FOUNDER_NAMES[0], c.difficulty ?? 'hard');
  if (id === 'squad') return pickStarters(c, []);
  return false;
}

export function currentEvent(c: CampaignState): EventId | null {
  const st = currentStep(c);
  return c.phase === 'gate' && st?.kind === 'event' ? st.id : null;
}

/** A story battle as it stands for this company: its words and enemies can follow earlier choices. */
export function storyDef(c: CampaignState, id: StoryId) {
  const b = STORY[id];
  return { ...b, ...(b.vary?.(c.flags) ?? {}) };
}

export function storyContract(c: CampaignState, id: StoryId): Contract {
  const b = storyDef(c, id);
  return tune(c, { id: c.nextId++, title: b.title, giver: b.giver, mapId: b.mapId, enemies: [...b.enemies], neutrals: b.neutrals, reward: b.reward, spawnRounds: [...b.spawnRounds], spawnKinds: b.spawnKinds, objective: b.objective, spasmInterval: b.spasmInterval, story: id });
}

/** Set up whatever the current step needs: a story contract, a branch's roads, an optional pair, or the Tithe. */
function enterStep(c: CampaignState) {
  // Steps whose condition fails are passed over.
  while (currentStep(c)?.when && !currentStep(c)!.when!(c.flags)) c.step++;
  const st = currentStep(c);
  c.offers = [];
  if (!st) return;
  if (st.kind === 'story') c.offers = [storyContract(c, st.id)];
  else if (st.kind === 'branch') {
    BRANCHES[st.id].roads.forEach((r, index) => {
      if (r.story) c.offers.push({ ...storyContract(c, r.story), road: { branch: st.id, index } });
    });
  } else if (st.kind === 'optional') makeOffers(c);
  else if (st.kind === 'tithe') {
    c.titheDue = true;
    log(c, `The Tithe is due: ${tithe(c)} Ichor, or blood. The Ledger shows the debt has grown since the contract was signed.`);
  }
}

function advance(c: CampaignState) {
  c.step++;
  enterStep(c);
}

/** Make a choice in the current story event. */
export function choose(c: CampaignState, index: number): boolean {
  const id = currentEvent(c);
  if (!id) return false;
  const choice = EVENTS[id].choices[index];
  if (!choice || (choice.when && !choice.when(c.flags))) return false;
  const e = choice.effect;
  for (const [f, n] of Object.entries(e.trust ?? {})) addTrust(c, f as Faction, n);
  if (e.ichor) c.ichor += e.ichor;
  if (e.flag) c.flags[e.flag] = true;
  if (e.background) c.background = e.background;
  if (e.keepsake) c.keepsake = e.keepsake;
  if (e.shadow) c.shadowed = Math.max(c.shadowed, e.shadow);
  log(c, e.ledger);
  checkUnlocks(c);
  if (e.join) joinStoryMember(c, e.join);
  if (e.origin) {
    c.debt = e.origin.debt + Math.round(rand(c) * 40) - 20;
    c.trueDebt = e.origin.trueDebt;
    c.debtHistory = [];
    noteDebt(c, 'Signed');
    log(c, `The Church's books say the founder's mother died owing ${c.debt} marks.`);
  }
  if (e.leave) {
    const m = c.members.find((x) => x.story === e.leave);
    if (m) c.members = c.members.filter((x) => x !== m);
    if (m && e.struck) c.ledger[0].struck = true;
  }
  if (e.endsAct) {
    c.phase = 'complete';
    return true;
  }
  advance(c);
  return true;
}

/** A named person from the story joins: fixed name, class and trait. They can take the company past its usual size. */
function joinStoryMember(c: CampaignState, id: StoryMemberId) {
  const s = STORY_MEMBERS[id];
  const hp = SQUAD[s.kind].hp + (TRAITS[s.trait].maxHp ?? 0);
  // A hired recruit with the same first name steps aside, so names stay unambiguous.
  const first = s.name.split(' ')[0];
  c.candidates = c.candidates.filter((m) => m.name.split(' ')[0] !== first);
  const m: Member = { id: c.nextId++, name: s.name, kind: s.kind, hp, maxHp: hp, dread: 0, quieting: TRAITS[s.trait].quieting ?? 0, relic: null, battles: 0, trait: s.trait, wounds: [], story: id };
  if (s.upgrade) {
    m.battles = RANKS[1].at;
    m.upgrades = [s.upgrade];
    const extra = RANK_HP + (UPGRADES[s.upgrade].hp ?? 0);
    m.hp += extra;
    m.maxHp += extra;
  }
  join(c, m);
}

/** Which chapter of the act the company is in: 1-based, out of how many, and its title. */
export function chapterOf(c: CampaignState): { index: number; total: number; title: string } {
  const starts = ACT_1.map((s, i) => ({ i, title: s.chapter })).filter((s) => s.title) as { i: number; title: string }[];
  let index = 0;
  starts.forEach((s, k) => {
    if (s.i <= c.step) index = k;
  });
  return { index: index + 1, total: starts.length, title: starts[index].title };
}

/** The current branch, if the company stands at one. */
export function currentBranch(c: CampaignState): BranchId | null {
  const st = currentStep(c);
  return c.phase === 'gate' && st?.kind === 'branch' ? st.id : null;
}

/** Take one road of a branch: trust, flags and the Ledger, for the road taken and the ones left. */
function takeRoad(c: CampaignState, branch: BranchId, index: number) {
  BRANCHES[branch].roads.forEach((r, i) => {
    if (i === index) {
      c.flags[r.flag] = true;
      for (const [f, n] of Object.entries(r.trust ?? {})) addTrust(c, f as Faction, n);
      log(c, r.taken);
    } else {
      if (r.notTakenFlag) c.flags[r.notTakenFlag] = true;
      if (r.notTaken) log(c, r.notTaken);
    }
  });
}

/** Take a road with no battle on it. */
export function chooseRoad(c: CampaignState, index: number): boolean {
  const id = currentBranch(c);
  const road = id && BRANCHES[id].roads[index];
  if (!id || !road || road.story) return false;
  takeRoad(c, id, index);
  advance(c);
  return true;
}

/** The members who go into the next battle: those not held back first, in roster order. */
/**
 * Saves from before the squad toggle chose the squad by roster order and a "held back" mark.
 * Turn that into the toggle once; with no more members than a squad holds, everyone goes.
 */
export function normalizeSquad(c: CampaignState): void {
  if (c.members.some((m) => m.inSquad === undefined)) {
    const old = [...c.members.filter((m) => !m.resting), ...c.members.filter((m) => m.resting)].slice(0, CAMPAIGN.squadSize);
    for (const m of c.members) {
      m.inSquad = old.includes(m);
      delete m.resting;
    }
  }
  if (c.members.length <= CAMPAIGN.squadSize) for (const m of c.members) m.inSquad = true;
}

/** The members who go into the next battle: exactly those chosen, in roster order. */
export function fielded(c: CampaignState, size: number = CAMPAIGN.squadSize): Member[] {
  normalizeSquad(c);
  return c.members.filter((m) => m.inSquad).slice(0, size);
}

/** Put a member into the squad or take them out. A full squad refuses a newcomer: take someone out first. */
export function toggleSquad(c: CampaignState, memberId: number): 'in' | 'out' | 'full' | 'none' {
  const m = c.members.find((x) => x.id === memberId);
  if (!m || c.phase !== 'gate') return 'none';
  normalizeSquad(c);
  if (m.inSquad) {
    m.inSquad = false;
    return 'out';
  }
  if (fielded(c).length >= CAMPAIGN.squadSize) return 'full';
  m.inSquad = true;
  return 'in';
}

/** Fill any empty places in the squad from those waiting at the gate, in roster order. */
export function fillSquad(c: CampaignState): void {
  normalizeSquad(c);
  for (const m of c.members) if (!m.inSquad && fielded(c).length < CAMPAIGN.squadSize) m.inSquad = true;
}

/** Two optional contracts from rival factions, each a different kind of job. Taking one moves trust; skipping moves on. */
export function makeOffers(c: CampaignState): void {
  const givers: ['church', 'barons'] = ['church', 'barons'];
  // Side work happens where the company has been: the open maps, and any story map it has fought on.
  const been = new Set(trailOf(c).map((t) => t.place));
  const maps = MAPS.filter((m) => m.id !== 'spasm-split' && (!m.storyOnly || been.has(placeOfMap(m.id))));
  const sets = setsOpen((id) => maps.some((m) => m.id === id) || been.has(placeOfMap(id)));
  const kinds: string[] = [];
  c.offers = givers.map((giver) => {
    const jobs = JOBS[giver].filter((j) => !kinds.includes(j.kind));
    const job = pick(c, jobs);
    kinds.push(job.kind);
    // Half the time a board put together from the pieces of a place the company knows; otherwise a hand-made one.
    let map: BattleMap;
    let layout: BattleMap | undefined;
    if (sets.length && rand(c) < CAMPAIGN.piecedChance) {
      const set = pick(c, sets);
      map = layout = buildLayout(set, () => rand(c));
    } else map = pick(c, maps);
    // The two jobs are in different places.
    if (maps.some((m) => m.id === map.id)) maps.splice(maps.findIndex((m) => m.id === map.id), 1);
    for (let i = sets.length - 1; i >= 0; i--) if (PIECE_SETS[sets[i]].near === map.id) sets.splice(i, 1);
    // The Barons' work brings out their pikes and the Gutter's knives; the Church's, the Pilgrims and what the Wound breeds.
    const pool: EnemyKind[] = giver === 'barons' ? ['pikeman', 'pikeman', 'husk', 'inquisitor', 'knife', 'scab'] : ['husk', 'spitter', 'chanter', 'penitent', 'ringer', 'hound'];
    const spawnKinds: EnemyKind[] = giver === 'barons' ? ['pikeman', 'knife', 'husk'] : ['husk', 'hound', 'chanter'];
    let count = CAMPAIGN.optionalEnemies;
    let spawnRounds = [2, 4];
    let spasmInterval: number | undefined;
    let objective: Objective | undefined;
    let n = 0;
    if (job.kind === 'seal') {
      objective = { type: 'valves', tiles: spreadTiles(c, map, 2) };
      n = objective.tiles.length;
    } else if (job.kind === 'salvage') {
      objective = { type: 'salvage', tiles: spreadTiles(c, map, CAMPAIGN.barrels) };
      n = objective.tiles.length;
      count--;
      // The ground under a stash is rotten: the Sleeper spasms every other round.
      spasmInterval = 2;
    } else if (job.kind === 'hold') {
      // Fewer at the start, more out of the Wound.
      n = CAMPAIGN.holdRounds;
      objective = { type: 'survive', rounds: n };
      count -= 1;
      spawnRounds = [2, 3, 4, 5];
    }
    return tune(c, {
      id: c.nextId++,
      title: pick(c, job.titles),
      giver,
      mapId: map.id,
      ...(layout ? { layout } : {}),
      enemies: Array.from({ length: count }, () => pick(c, pool)),
      // A salvage job pays by the barrel instead.
      reward: job.kind === 'salvage' ? 0 : CAMPAIGN.rewardMin + Math.floor(rand(c) * (CAMPAIGN.rewardMax - CAMPAIGN.rewardMin + 1)),
      spawnRounds,
      spawnKinds,
      objective,
      spasmInterval,
      goal: JOB_GOALS[job.kind].replace('{n}', String(n)),
    });
  });
}

/**
 * `n` floor tiles for valves or barrels, spread across the enemy's half of the map, all within walking distance of
 * the squad's start.
 */
export function spreadTiles(c: CampaignState, map: BattleMap, n: number): Pos[] {
  const h = map.map.length;
  const floor = (x: number, y: number) => map.map[y]?.[x] === '.';
  const start = map.squad[0];
  const seen = new Set([`${start.x},${start.y}`]);
  const queue = [start];
  while (queue.length) {
    const p = queue.shift()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const q = { x: p.x + dx, y: p.y + dy };
      if (floor(q.x, q.y) && !seen.has(`${q.x},${q.y}`)) seen.add(`${q.x},${q.y}`), queue.push(q);
    }
  }
  const near = (p: Pos) => map.squad.some((s) => Math.abs(s.x - p.x) + Math.abs(s.y - p.y) <= 2);
  const options: Pos[] = [];
  // In the enemy's half of the board (the squad starts at the foot), off the very top edge.
  for (let y = 1; y < Math.floor(h / 2); y++) for (let x = 0; x < map.map[y].length; x++) if (seen.has(`${x},${y}`) && !near({ x, y })) options.push({ x, y });
  const out: Pos[] = [];
  while (out.length < n && options.length) {
    // The candidate farthest from those already chosen, with a little luck to break ties.
    let best = 0;
    let bestScore = -1;
    options.forEach((p, i) => {
      const d = out.length ? Math.min(...out.map((o) => Math.abs(o.x - p.x) + Math.abs(o.y - p.y))) : 0;
      const score = d + rand(c);
      if (score > bestScore) (best = i), (bestScore = score);
    });
    out.push(options.splice(best, 1)[0]);
  }
  return out;
}

export function skipOptional(c: CampaignState): boolean {
  if (c.phase !== 'gate' || currentStep(c)?.kind !== 'optional') return false;
  log(c, 'The Tally passes over the work posted at the gate and presses on.');
  advance(c);
  return true;
}

// ---- Between battles -------------------------------------------------------

export function tithe(c: CampaignState): number {
  const due = c.titheDoubled ? c.titheAmount * 2 : c.titheAmount;
  return Math.max(0, due - (c.background === 'runner' ? CAMPAIGN.runnerTitheOff : 0));
}

export function canTakeContract(c: CampaignState): boolean {
  const kind = currentStep(c)?.kind;
  return c.phase === 'gate' && !c.titheDue && !c.gateEvent && c.members.length > 0 && !waitingPromotion(c) && (kind === 'story' || kind === 'optional' || kind === 'branch');
}

/** A member going into the next battle who has reached a rank and not yet picked its upgrade. */
export function waitingPromotion(c: CampaignState): Member | undefined {
  return fielded(c).find((m) => pendingRank(m) > 0);
}

/** The two upgrades a member can pick now, or none. */
export function promotionChoices(m: Member): UpgradeId[] {
  const r = pendingRank(m);
  return r ? CLASS_UPGRADES[m.kind][r - 1] ?? [] : [];
}

/** Pick a member's upgrade for the rank they have reached: the upgrade, plus the rank's max HP. */
export function promote(c: CampaignState, memberId: number, upgrade: UpgradeId): boolean {
  const m = c.members.find((x) => x.id === memberId);
  if (!m || c.phase !== 'gate' || !promotionChoices(m).includes(upgrade)) return false;
  (m.upgrades ??= []).push(upgrade);
  const extra = RANK_HP + (UPGRADES[upgrade].hp ?? 0);
  m.maxHp += extra;
  m.hp += extra;
  log(c, `${m.name} is ${RANKS[rankOf(m)].name}: ${UPGRADES[upgrade].name}. ${UPGRADES[upgrade].effect}`);
  return true;
}

/** Drink an Ichor tonic: full heal, but +1 Quieting. At the maximum the member goes Quiet. */
export function tonicCost(m: Member): number {
  return m.trait === 'gutter' ? CAMPAIGN.gutterTonicCost : CAMPAIGN.tonicCost;
}

export function tonic(c: CampaignState, memberId: number): boolean {
  const m = c.members.find((x) => x.id === memberId);
  if (!m || c.ichor < tonicCost(m) || m.hp >= m.maxHp) return false;
  c.ichor -= tonicCost(m);
  m.hp = m.maxHp;
  m.quieting++;
  if (m.quieting >= 4) loseMember(c, m, `${m.name} drank one tonic too many and went Quiet at Lantern Gate.`, 'went Quiet from a tonic at Lantern Gate');
  else log(c, `${m.name} drinks an Ichor tonic and is whole again.`);
  checkStranded(c);
  return true;
}

/** Sign one of the candidates waiting at the gate. */
export function recruit(c: CampaignState, candidateId: number): boolean {
  const m = c.candidates.find((x) => x.id === candidateId);
  if (!m || c.members.length >= CAMPAIGN.rosterSize || c.ichor < recruitCost(c)) return false;
  c.ichor -= recruitCost(c);
  c.candidates = c.candidates.filter((x) => x.id !== candidateId);
  join(c, m);
  log(c, `${m.name} signs the Ledger as a ${SQUAD[m.kind].name}. ${TRAITS[m.trait].name}: ${TRAITS[m.trait].origin}${m.relic ? ` Carries the ${m.relic}.` : ''}`);
  return true;
}

/** A Church physician at the gate sets one wound, for Ichor. */
export function treatWound(c: CampaignState, memberId: number, wound: WoundId): boolean {
  const m = c.members.find((x) => x.id === memberId);
  if (!m || !m.wounds.includes(wound) || c.ichor < treatCost(c)) return false;
  c.ichor -= treatCost(c);
  m.wounds = m.wounds.filter((w) => w !== wound);
  if (WOUNDS[wound].maxHp) m.maxHp -= WOUNDS[wound].maxHp!;
  log(c, `A Church physician treats ${m.name}'s ${WOUNDS[wound].name.toLowerCase()}.`);
  return true;
}

function addWound(c: CampaignState, m: Member) {
  const options = (Object.keys(WOUNDS) as WoundId[]).filter((w) => !m.wounds.includes(w));
  if (!options.length) return;
  const w = pick(c, options);
  m.wounds.push(w);
  const hpChange = WOUNDS[w].maxHp ?? 0;
  if (hpChange) {
    m.maxHp += hpChange;
    m.hp = Math.max(1, Math.min(m.hp, m.maxHp));
  }
  log(c, `${m.name} comes back injured: ${WOUNDS[w].name.toLowerCase()}. ${WOUNDS[w].effect}`);
}

function loseMember(c: CampaignState, m: Member, text: string, how: string, keepsake = true) {
  c.members = c.members.filter((x) => x.id !== m.id);
  remember(c, m, how);
  if (m.story) c.flags[`${m.story}Dead`] = true;
  log(c, text, true);
  if (keepsake) {
    const relic = `${pick(c, KEEPSAKES[m.kind])} of ${m.name}`;
    c.relics.push(relic);
    log(c, `The ${relic} is kept for whoever signs next.`);
  }
}

function remember(c: CampaignState, m: Member, how: string) {
  (c.gone ??= []).push({ name: m.name, kind: m.kind, rank: rankOf(m), battles: m.battles, day: c.day, how });
}

/** The interest the debt gathers while the Tally works one battle. Halved once Penn rewrites the paper. */
export function battleInterest(c: CampaignState): number {
  return Math.round(c.debt * jobRate(c));
}

// ---- The Tithe -------------------------------------------------------------

export function payTitheIchor(c: CampaignState): boolean {
  const amount = tithe(c);
  if (!c.titheDue || c.ichor < amount) return false;
  c.ichor -= amount;
  c.flags.titheIchor = true;
  closeTithe(c, `The Tithe is paid: ${amount} Ichor to the Church.`);
  return true;
}

export function payTitheBlood(c: CampaignState, memberId: number): boolean {
  const m = c.members.find((x) => x.id === memberId);
  if (!c.titheDue || !m || !takenAsTithe(m.trait)) return false;
  c.members = c.members.filter((x) => x.id !== m.id);
  remember(c, m, 'was given to the Church for the Tithe');
  log(c, `${m.name} is taken into Church service in payment of the Tithe.`, true);
  for (const o of c.members.filter((x) => x.trait === 'orphan')) {
    o.dread = Math.min(5, o.dread + CAMPAIGN.orphanBloodDread);
    log(c, `${o.name} watches them go, and says nothing for a long time.`);
  }
  c.flags.paidInBlood = true;
  addTrust(c, 'church', 1);
  closeTithe(c, 'The Tithe is paid in blood.');
  return true;
}

/** How the company sees someone let go. */
export type Leaving = 'stranger' | 'member' | 'veteran' | 'mercy';

/** What striking a member from the Ledger costs, and why: shown before it is done, applied when it is. */
export interface StrikeTerms {
  leaving: Leaving;
  debt: number;
  /** The reasons behind the debt, in words. */
  debtWhy: string[];
  /** Dread change for each member who stays, by member id (can be negative: a mercy steadies them). */
  dread: Record<number, number>;
}

export function strikeTerms(c: CampaignState, m: Member): StrikeTerms {
  const rank = rankOf(m);
  const leaving: Leaving =
    m.battles === 0
      ? 'stranger'
      : m.quieting >= RULES.maxQuieting - 1 || m.wounds.length > 0
        ? 'mercy'
        : rank >= 2 || m.battles >= CAMPAIGN.strikeVeteranBattles
          ? 'veteran'
          : 'member';
  const debtWhy: string[] = [];
  let debt: number;
  if (leaving === 'stranger') {
    debt = CAMPAIGN.strikeDebtStranger;
    debtWhy.push(`${CAMPAIGN.strikeDebtStranger} marks: they never fought for the Tally`);
  } else {
    debt = CAMPAIGN.strikeDebt + CAMPAIGN.strikeDebtPerRank * rank;
    debtWhy.push(`${CAMPAIGN.strikeDebt} marks`);
    if (rank) debtWhy.push(`+${CAMPAIGN.strikeDebtPerRank * rank} for ${RANKS[rank].name}`);
  }
  if (m.trait === 'faithless') {
    const off = Math.min(CAMPAIGN.strikeDebtFaithless, debt - CAMPAIGN.strikeDebtStranger);
    if (off > 0) {
      debt -= off;
      debtWhy.push(`−${off}: the Church is glad to be rid of the Faithless`);
    }
  }
  const dread: Record<number, number> = {};
  for (const o of c.members) {
    if (o.id === m.id) continue;
    if (o.trait === 'executioner') {
      dread[o.id] = 0;
      continue;
    }
    dread[o.id] = CAMPAIGN.strikeDread[leaving] + (o.trait === 'orphan' && leaving !== 'stranger' ? CAMPAIGN.strikeOrphanDread : 0);
  }
  return { leaving, debt, debtWhy, dread };
}

/** What striking this member from the Ledger adds to the debt. */
export function strikeCost(c: CampaignState, m: Member): number {
  return strikeTerms(c, m).debt;
}

/** Why this member can't be struck from the Ledger now, or null when they can. */
export function cantStrike(c: CampaignState, m: Member): string | null {
  if (c.phase !== 'gate') return 'Only at the gate.';
  if (c.titheDue) return 'Not while the Tithe is waiting.';
  if (c.members.length <= CAMPAIGN.squadSize) return `The Tally needs at least ${CAMPAIGN.squadSize} to fight.`;
  if (!c.members.includes(m)) return 'They are not on the Ledger.';
  return null;
}

/**
 * Strike a member from the Ledger: they walk out of the gate. Their debt goes back on the Church's rolls
 * and part of it lands on the company's; those who stay are unsettled for the next battle. They leave any
 * keepsake they carried behind, and nothing of their own: they are not dead.
 */
export function strikeFromLedger(c: CampaignState, memberId: number): boolean {
  const m = c.members.find((x) => x.id === memberId);
  if (!m || cantStrike(c, m)) return false;
  const terms = strikeTerms(c, m);
  const cost = terms.debt;
  c.members = c.members.filter((x) => x.id !== m.id);
  remember(c, m, 'was struck from the Ledger');
  c.debt += cost;
  noteDebt(c, `${m.name} struck`);
  const words: Record<string, string> = {
    tam: `${m.name} is struck from the Ledger. He goes home to his uncle, and does not look back.`,
    brannoc: `${m.name} is struck from the Ledger. He shrugs, as if he expected it, and walks toward the Lantern camp.`,
  };
  log(c, `${words[m.story ?? ''] ?? `${m.name} is struck from the Ledger and walks out of Lantern Gate.`} Their debt goes back to the Church: ${cost} marks of it land on the Tally.`, true);
  if (m.relic) {
    c.relics.push(m.relic);
    log(c, `They leave the ${m.relic} behind.`);
  }
  if (m.story) {
    // The story treats them as gone from the company, as if they had died, and remembers why.
    c.flags[`${m.story}Dead`] = true;
    c.flags[`${m.story}Struck`] = true;
  }
  // Those who stay take it as it was: a stranger shrugged off, a veteran's going felt, a mercy a relief.
  for (const o of c.members) {
    const d = terms.dread[o.id] ?? 0;
    o.dread = Math.max(0, Math.min(RULES.maxDread, o.dread + d));
  }
  const mood: Record<Leaving, string> = {
    stranger: 'Hardly anyone knew their name.',
    member: 'The others watch them go, and wonder who is next.',
    veteran: 'If they can be let go, anyone can. The company is shaken.',
    mercy: 'They are let go before the Limb could take them. The others breathe a little easier.',
  };
  log(c, mood[terms.leaving]);
  fillSquad(c);
  return true;
}

export function deferTithe(c: CampaignState): boolean {
  if (!c.titheDue || c.deferUsed) return false;
  c.deferUsed = true;
  c.titheDue = false;
  c.titheDoubled = true;
  c.shadowed = CAMPAIGN.shadowBattles;
  addTrust(c, 'church', -1);
  log(c, 'The Tithe is deferred. It will be doubled, and an inquisitor now follows the Tally.');
  advance(c);
  return true;
}

function closeTithe(c: CampaignState, text: string) {
  c.titheDue = false;
  c.titheDoubled = false;
  // Penn, made to rewrite the Tally's paper, halves its interest from then on.
  const interest = Math.round(c.debt * CAMPAIGN.debtInterest * (c.flags.pennRewrote ? 0.5 : 1));
  c.debt += interest;
  c.titheAmount += CAMPAIGN.titheIncrease;
  log(c, `${text} The Church adds ${interest} marks of interest. The debt stands at ${c.debt}.`);
  noteDebt(c, 'The Tithe');
  advance(c);
  checkStranded(c);
}

// ---- Battles ---------------------------------------------------------------

/** The board a contract is fought on: its own pieced board, or the place's hand-made map. */
export function mapOf(contract: Pick<Contract, 'mapId' | 'layout'>): BattleMap {
  return contract.layout ?? MAPS.find((m) => m.id === contract.mapId) ?? MAPS[0];
}

/** Turn a contract into a battle: scenario, the squad's condition, and the Ichor it carries. */
export function battleFor(c: CampaignState, contract: Contract): { scenario: Scenario; options: BattleOptions } {
  const map = mapOf(contract);
  const members = fielded(c, map.squad.length);
  const enemies = [...contract.enemies];
  if (c.shadowed > 0) enemies.push('inquisitor');
  const neutrals = contract.neutrals ?? [];
  const slots: { x: number; y: number }[] = [];
  // Enemies never start on a protected person or on an objective tile.
  const valves = contract.objective?.type === 'valves' || contract.objective?.type === 'salvage' ? contract.objective.tiles : [];
  const blocked = (x: number, y: number) => neutrals.some((n) => n.x === x && n.y === y) || valves.some((p) => p.x === x && p.y === y);
  for (const y of map.enemyRows) for (let x = 0; x < map.map[y].length; x++) if (map.map[y][x] === '.' && !blocked(x, y)) slots.push({ x, y });
  const placed = enemies.slice(0, slots.length).map((kind, i) => ({ kind, ...slots.splice(Math.floor(rand(c) * slots.length), 1)[0], ...(contract.elites?.find((e) => e.at === i) ? { elite: contract.elites.find((e) => e.at === i)!.kind } : {}) }));
  return {
    scenario: {
      name: map.name,
      map: map.map,
      squad: members.map((m, i) => ({ kind: m.kind, ...map.squad[i] })),
      enemies: placed,
      neutrals: neutrals.map(({ kind, x, y, hurt }) => ({ kind, x, y, ...(hurt ? { carried: true } : {}) })),
      spawnRounds: contract.spawnRounds,
      spawnKinds: contract.spawnKinds,
      objective: contract.objective,
      spasmInterval: contract.spasmInterval,
      theme: map.theme,
    },
    options: {
      // Battle Ichor is the battle's own: it starts the same every fight and never touches the stock.
      ichor: battleIchor(c),
      members: members.map((m) => {
        c.battleDread ??= {};
        // Trait and wounds become modifiers; some change the squad's starting Dread or actions.
        // Any Former Executioner or Sleep-talker in the squad unsettles the others by 1; more than one doesn't add up.
        const executioners = members.some((o) => o.id !== m.id && TRAITS[o.trait].unsettles) ? 1 : 0;
        const woundDread = m.wounds.reduce((n, w) => n + (WOUNDS[w].dread ?? 0), 0) + (TRAITS[m.trait].dread ?? 0);
        c.battleDread[m.id] = executioners + woundDread;
        return {
          memberId: m.id,
          kind: m.kind,
          hp: m.hp,
          maxHp: m.maxHp,
          dread: m.dread + executioners + woundDread,
          quieting: m.quieting,
          mods: mergeMods(TRAITS[m.trait].mods, ...m.wounds.map((w) => WOUNDS[w].mods), ...(m.upgrades ?? []).map((u) => UPGRADES[u].mods), c.keepsake === 'knife' ? { ichorDamage: 1 } : undefined, c.keepsake === 'beads' ? { quietWard: 1 } : undefined),
          upgrades: m.upgrades,
          apDelta: m.trait === 'drunkard' ? (rand(c) < 0.5 ? -1 : 1) : 0,
        };
      }),
    },
  };
}

export function takeContract(c: CampaignState, contractId: number): { scenario: Scenario; options: BattleOptions; seed: number } | null {
  const contract = c.offers.find((o) => o.id === contractId);
  if (!contract || !canTakeContract(c)) return null;
  // On Gentle a lost battle can be fought again from the start: keep the company as it was.
  if (c.difficulty === 'gentle') {
    const { before: _b, report: _r, ...rest } = c;
    c.before = JSON.stringify({ ...rest, retryOf: contractId });
  } else delete c.before;
  if (contract.road) takeRoad(c, contract.road.branch, contract.road.index);
  c.active = contract;
  c.phase = 'battle';
  c.battleDread = {};
  const { scenario, options } = battleFor(c, contract);
  return { scenario, options, seed: Math.floor(rand(c) * 2147483646) + 1 };
}

/** Apply a finished battle to the company: losses, Ichor spent, rewards, rest, then the next step. */
export function finishBattle(c: CampaignState, b: BattleState): void {
  const contract = c.active;
  if (!contract) return;
  c.day += 2;
  const ledgerBefore = c.ledger.length;
  const debtBefore = c.debt;
  const ichorBefore = c.ichor;
  const report: Report = {
    title: contract.title,
    won: b.phase === 'won',
    rounds: b.round,
    fallen: [],
    wounded: [],
    back: [],
    lost: [],
    pay: { base: contract.reward, bonus: 0, docked: 0, total: 0 },
    debt: { before: debtBefore, paid: 0, interest: 0, extra: 0, after: debtBefore },
    ichor: { before: ichorBefore, after: ichorBefore },
    lines: [],
  };
  if (c.trail) c.trail.push({ place: placeOfMap(contract.mapId), title: contract.title, day: c.day, story: contract.story });
  const finish = () => {
    report.lines = c.ledger.slice(0, c.ledger.length - ledgerBefore).reverse().map((e) => e.text);
    report.ichor.after = c.ichor;
    report.debt.after = c.debt;
    c.report = report;
    c.lastFight = { won: report.won, fallen: report.fallen.map((f) => f.name), day: c.day };
    if (!report.canRetry) delete c.before;
  };

  for (const u of b.units) {
    if (u.side !== 'squad' || u.memberId === undefined) continue;
    const m = c.members.find((x) => x.id === u.memberId);
    if (!m) continue;
    const rankBefore = rankReached(m.battles);
    m.battles++;
    if (!u.dead && rankReached(m.battles) > rankBefore) {
      const rank = RANKS[rankReached(m.battles)].name;
      (report.promoted ??= []).push({ id: m.id, name: m.name, rank });
      log(c, `${m.name} has lived through ${m.battles} battles with the Tally, and is ${rank}.`);
    }
    if (u.dead) {
      const how = u.deathCause === 'fell' ? 'fell into the Wound' : u.deathCause === 'quiet' ? 'went Quiet' : 'was slain';
      report.fallen.push({ name: m.name, kind: m.kind, how });
      loseMember(c, m, `${m.name}${rankOf(m) ? `, ${RANKS[rankOf(m)].name},` : ''} ${how}: ${contract.title.toLowerCase()}.`, `${how} at ${(/^(The|A|An) /.test(mapOf(contract).name) ? mapOf(contract).name.replace(/^(The|A|An) /, (w) => w.toLowerCase()) : mapOf(contract).name)}`);
      continue;
    }
    m.hp = u.hp;
    m.dread = Math.max(0, u.dread - (c.battleDread?.[m.id] ?? 0));
    m.quieting = u.quieting;
    // A Gambler back from a fight goes straight to the dice-houses with the company's purse.
    if (m.trait === 'gambler') {
      const d = rand(c) < 0.5 ? -1 : 1;
      const was = c.ichor;
      c.ichor = Math.max(0, c.ichor + d);
      (report.dice ??= []).push({ name: m.name, ichor: c.ichor - was });
      log(c, d > 0 ? `${m.name} wins 1 Ichor at dice in the Rib Quarter.` : c.ichor < was ? `${m.name} loses 1 Ichor at dice in the Rib Quarter.` : `${m.name} goes to the dice-houses with nothing to lose, and loses it.`);
    }
    if (b.phase === 'won' && u.hp <= Math.ceil(u.maxHp * CAMPAIGN.woundAt)) {
      const had = m.wounds.length;
      addWound(c, m);
      if (m.wounds.length > had) {
        const w = WOUNDS[m.wounds[m.wounds.length - 1]];
        report.wounded.push({ name: m.name, wound: w.name, effect: w.effect });
      }
    }
  }

  c.active = null;
  // Only Cruel ends the run at the first lost battle. On Gentle and Hard the company limps home, if
  // anyone is left: the dead stay dead, the failed contract costs debt and the giver's trust, and the
  // same battle waits to be fought again.
  const chapter = chapterOf(c).index;
  const secondThisChapter = c.difficulty === 'hard' && (c.failedChapters ?? []).includes(chapter);
  if (b.phase === 'lost' && c.members.length && c.difficulty !== 'cruel' && !secondThisChapter) {
    (c.failedChapters ??= []).push(chapter);
    c.debt += CAMPAIGN.failedContract;
    addTrust(c, contract.giver, -1);
    report.limped = { debt: CAMPAIGN.failedContract, giver: contract.giver };
    report.canRetry = !!c.before;
    report.debt.extra = CAMPAIGN.failedContract;
    noteDebt(c, `${contract.title} (failed)`);
    log(c, `The Tally limps home from ${contract.title.toLowerCase()}, beaten. The ${FACTION_NAMES[contract.giver]} charge ${CAMPAIGN.failedContract} marks for the failed contract.`, true);
    for (const m of c.members) {
      const benched = !b.units.some((u) => u.memberId === m.id);
      m.hp = benched ? m.maxHp : Math.max(1, Math.min(m.maxHp, m.hp + Math.ceil(m.maxHp * CAMPAIGN.restHealFraction)));
      m.dread = benched ? 0 : Math.max(0, m.dread - CAMPAIGN.restDreadRecovery);
    }
    report.back = c.members.filter((m) => b.units.some((u) => u.memberId === m.id)).map((m) => ({ name: m.name, kind: m.kind, hp: m.hp, maxHp: m.maxHp, dread: m.dread, quieting: m.quieting }));
    c.phase = 'gate';
    // The same fight waits: a story battle (its road already taken) is offered again; side work is posted afresh.
    const st = currentStep(c);
    if (contract.story && (st?.kind === 'story' || st?.kind === 'branch')) c.offers = [{ ...storyContract(c, contract.story), retake: true }];
    else enterStep(c);
    refreshCandidates(c);
    checkStranded(c);
    finish();
    return;
  }
  if (b.phase === 'lost' || !c.members.length) {
    c.phase = 'over';
    if (secondThisChapter) log(c, 'A second failed contract in as many weeks: the Church tears up the Tally\'s paper.', true);
    log(c, 'The Tally is gone. The debt passes to the next of kin.', true);
    log(c, 'Ness, the founder\'s daughter, is entered into Church service, as the contract allowed.', true);
    finish();
    return;
  }

  c.contractsDone++;
  // Salvage pays by the barrel brought out.
  if (contract.objective?.type === 'salvage') report.pay.base = contract.reward = (b.salvaged ?? []).length;
  let reward = contract.reward;
  // A Grave-robber knows where the worth is in a wreck.
  if (contract.objective?.type === 'salvage') {
    const robbers = c.members.filter((m) => m.trait === 'graverobber' && b.units.some((u) => u.memberId === m.id && !u.dead));
    if (robbers.length) {
      const more = CAMPAIGN.graverobberSalvage * robbers.length;
      reward += more;
      report.pay.bonus += more;
      log(c, `${robbers.map((m) => m.name.split(' ')[0]).join(' and ')} pry${robbers.length > 1 ? '' : 's'} the fittings off the wreck as well: +${more} Ichor.`);
    }
  }
  // Protected people come back in the battle in the order the contract lists them.
  const protectedUnits = b.units.filter((u) => u.side === 'neutral');
  (contract.neutrals ?? []).forEach((n, i) => {
    if (!protectedUnits[i]?.dead) return;
    if (!n.noPay && reward > 0) {
      reward = Math.max(0, reward - CAMPAIGN.neutralLossPay);
      report.pay.docked += CAMPAIGN.neutralLossPay;
    }
    report.lost.push(n.name);
    // Carried off hurt, not killed: the pay is docked, but the story goes on with them.
    if (n.hurt && protectedUnits[i].deathCause === 'taken') {
      // A contract saved by an older build may lack the flag: the story's own list has it.
      const hurtFlag = n.hurtFlag ?? (contract.story ? STORY[contract.story].neutrals?.[i]?.hurtFlag : undefined);
      if (hurtFlag) c.flags[hurtFlag] = true;
      return void log(c, n.hurt, true);
    }
    if (n.flag && !c.flags[n.flag]) for (const [f, v] of Object.entries(n.trust ?? {})) addTrust(c, f as Faction, v);
    if (n.flag) c.flags[n.flag] = true;
    log(c, n.lost ?? `${n.name} died. The pay is docked.`, true);
  });
  if (contract.story) {
    const story = STORY[contract.story];
    if (story.par) {
      if (b.round <= story.par) {
        reward += story.parBonus ?? 0;
        report.pay.bonus += story.parBonus ?? 0;
        log(c, 'The Tally clears Rib Hollow before Vell\'s Lanterns. Ser Odile Vell salutes, and pays for the drinks.');
      } else log(c, 'Vell\'s Lanterns clear Rib Hollow first. The Church pays them in full and the Tally the usual rate.');
    }
    log(c, `${story.title}: done. +${reward} Ichor, ${debtPaid(c)} marks off the debt, and ${battleInterest(c)} marks of interest on it.`);
  } else {
    addTrust(c, contract.giver, 1);
    c.debt += CAMPAIGN.optionalInterest;
    report.debt.extra = CAMPAIGN.optionalInterest;
    log(c, `Work done: ${contract.title.toLowerCase()} for the ${FACTION_NAMES[contract.giver]}. +${reward} Ichor; the time cost ${CAMPAIGN.optionalInterest} marks in interest.`);
  }
  // Battle Ichor left unspent is bottled and brought home: 1 for every CAMPAIGN.bottleEvery left in the pool.
  const bottled = Math.floor(Math.max(0, b.ichor) / CAMPAIGN.bottleEvery);
  if (bottled > 0) {
    report.pay.bottled = bottled;
    log(c, `${b.ichor} Ichor left unspent in the fight is bottled and brought home: +${bottled}.`);
  }
  c.ichor += reward + bottled;
  report.pay.total = reward + bottled;
  report.debt.paid = debtPaid(c);
  report.debt.interest = battleInterest(c);
  if (!c.debtHistory?.length) c.debtHistory = [{ day: c.day - 2, debt: debtBefore, why: 'Before' }];
  c.debt = Math.max(0, c.debt - debtPaid(c) + report.debt.interest);
  noteDebt(c, contract.title);
  if (c.shadowed > 0) c.shadowed--;

  for (const m of c.members) {
    // Whoever sat this battle out at the gate gets a full rest: every HP back and no Dread.
    const benched = !b.units.some((u) => u.memberId === m.id);
    m.hp = benched ? m.maxHp : Math.min(m.maxHp, m.hp + Math.ceil(m.maxHp * (c.background === 'watchman' ? CAMPAIGN.watchmanHeal : CAMPAIGN.restHealFraction)));
    m.dread = benched ? 0 : Math.max(0, m.dread - CAMPAIGN.restDreadRecovery - (c.keepsake === 'bones' ? 1 : 0));
    // Days away from the Wound quiet the marrow: the one steady way back from chalk.
    if (benched && m.quieting > 0) {
      m.quieting = Math.max(0, m.quieting - CAMPAIGN.benchCalm);
      (report.calmed ??= []).push({ name: m.name, quieting: m.quieting });
      log(c, `${m.name} sat the fight out at the gate; the marrow quiets a little (Quieting ${m.quieting}).`);
    }
  }

  report.back = c.members.filter((m) => b.units.some((u) => u.memberId === m.id)).map((m) => ({ name: m.name, kind: m.kind, hp: m.hp, maxHp: m.maxHp, dread: m.dread, quieting: m.quieting }));
  c.phase = 'gate';
  refreshCandidates(c);
  advance(c);
  checkStranded(c);
  rollGateEvent(c);
  finish();
}

/**
 * Gentle: fight a lost battle again from its start. The company goes back to how it was before the
 * battle (the fallen with it); returns the contract to take again, or null if there's nothing to go back to.
 */
export function retryBattle(c: CampaignState): number | null {
  if (!c.before) return null;
  const snap = JSON.parse(c.before) as CampaignState & { retryOf: number };
  for (const k of Object.keys(c)) delete (c as unknown as Record<string, unknown>)[k];
  const { retryOf, ...rest } = snap;
  Object.assign(c, rest);
  log(c, 'The Tally goes back out to try it again.');
  return retryOf;
}

// ---- Gate events -------------------------------------------------------------

export function gateView(c: CampaignState): GateView {
  return { flags: c.flags, ichor: c.ichor, debt: c.debt, background: c.background, members: c.members.map(({ id, name, hp, maxHp, dread, quieting }) => ({ id, name, hp, maxHp, dread, quieting })) };
}

/**
 * Now and then, back at the gate after a battle, something happens there. Not in the opening, not when the Tithe
 * or a story scene is waiting, never two close together, and each at most once a run.
 */
export function rollGateEvent(c: CampaignState): void {
  const st = currentStep(c);
  if (c.phase !== 'gate' || c.titheDue || !c.members.length || !st || !['story', 'optional', 'branch'].includes(st.kind)) return;
  if (c.contractsDone - (c.lastGateEvent ?? -CAMPAIGN.gateEventGap) < CAMPAIGN.gateEventGap) return;
  if (rand(c) >= CAMPAIGN.gateEventChance) return;
  const v = gateView(c);
  const open = (Object.keys(GATE_EVENTS) as GateEventId[]).filter((id) => !c.gateSeen?.includes(id) && (GATE_EVENTS[id].when?.(v) ?? true));
  if (!open.length) return;
  startGateEvent(c, pick(c, open));
}

/** Put a gate event in front of the player, choosing who it happens to. */
export function startGateEvent(c: CampaignState, id: GateEventId): void {
  const ev = GATE_EVENTS[id];
  let who: Member | undefined;
  if (ev.who === 'anyone') who = pick(c, c.members);
  else if (ev.who === 'quietest') who = [...c.members].sort((a, b) => b.quieting - a.quieting)[0];
  else if (ev.who === 'hurt') who = [...c.members].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  c.gateEvent = { id, ...(who ? { who: who.id } : {}) };
  (c.gateSeen ??= []).push(id);
  c.lastGateEvent = c.contractsDone;
}

/** A gate event's words with the member's and founder's names in. */
export function gateWords(c: CampaignState, text: string): string {
  const who = c.members.find((m) => m.id === c.gateEvent?.who);
  return text.replace(/\{who\}/g, who?.name.split(' ')[0] ?? 'one of the Tally').replace(/\{first\}/g, c.founder ? firstName(c) : 'The founder');
}

/** Whether a choice in the current gate event can be taken: its condition holds and the company can pay. */
export function gateChoiceOpen(c: CampaignState, index: number): boolean {
  const ev = c.gateEvent && GATE_EVENTS[c.gateEvent.id];
  const ch = ev?.choices[index];
  if (!ch) return false;
  if (ch.when && !ch.when(gateView(c))) return false;
  return c.ichor + (ch.effect.ichor ?? 0) >= 0;
}

export function chooseGate(c: CampaignState, index: number): boolean {
  if (!c.gateEvent || !gateChoiceOpen(c, index)) return false;
  const e = GATE_EVENTS[c.gateEvent.id].choices[index].effect;
  const who = c.members.find((m) => m.id === c.gateEvent!.who);
  c.ichor += e.ichor ?? 0;
  if (e.debt) {
    c.debt = Math.max(0, c.debt + e.debt);
    noteDebt(c, GATE_EVENTS[c.gateEvent.id].title);
  }
  for (const [f, n] of Object.entries(e.trust ?? {})) addTrust(c, f as Faction, n);
  for (const m of c.members) {
    const d = (e.dread ?? 0) + (m === who ? e.whoDread ?? 0 : 0);
    m.dread = Math.max(0, Math.min(RULES.maxDread, m.dread + d));
    if (e.heal) m.hp = m.maxHp;
  }
  if (who && e.whoHurt) who.hp = Math.max(1, who.hp - e.whoHurt);
  if (who && e.whoCalm) who.quieting = Math.max(0, who.quieting - e.whoCalm);
  if (e.relic) c.relics.push(e.relic);
  log(c, gateWords(c, e.ledger));
  c.gateEvent = null;
  return true;
}

/** With no one left and nothing to hire with, the company is finished. */
function checkStranded(c: CampaignState) {
  if (c.phase === 'gate' && !c.members.length && c.ichor < recruitCost(c)) {
    c.phase = 'over';
    log(c, 'No one is left to sign, and nothing is left to pay them with. The Tally is finished.', true);
  }
}
