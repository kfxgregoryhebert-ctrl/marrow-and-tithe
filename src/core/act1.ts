// Act 1, "The Debt": the order of beats, the story battles and the choices, from the Story Outline.
// Words live here so writers can change them without touching the rules in campaign.ts.
import { BACKGROUNDS, KEEPSAKES, type BackgroundId, type KeepsakeId } from './opening';
import type { TraitId } from './traits';
import type { EnemyKind, NeutralKind, Objective, SquadKind, UpgradeId } from './types';

export type Faction = 'church' | 'barons' | 'pilgrims' | 'gutter';

export type StoryId = 'ledges' | 'race' | 'holdfast' | 'lanternRoad' | 'fouled' | 'lines' | 'joint' | 'deep' | 'mother' | 'flight' | 'seizure' | 'spasm';
export type EventId = 'origin' | 'background' | 'keepsake' | 'arrival' | 'foundling' | 'tamAsk' | 'skim' | 'deserter' | 'lanternsFirst' | 'motherFate' | 'leak' | 'brannocFate' | 'pennLedger' | 'actEnd';
export type BranchId = 'morning' | 'shrineWay' | 'barrels';
/** Named people who can join the company in the story. */
export type StoryMemberId = 'tam' | 'brannoc';

export type Flags = Record<string, boolean>;

/** A step can be skipped when its condition on the company's flags is false. */
/** Opening pages that ask for more than a choice: the founder's name and how hard the Limb is; the first three members. */
export type SetupId = 'signing' | 'squad';

export type Step = ({ kind: 'event'; id: EventId } | { kind: 'setup'; id: SetupId } | { kind: 'story'; id: StoryId } | { kind: 'branch'; id: BranchId } | { kind: 'optional' } | { kind: 'tithe' }) & {
  when?: (f: Flags) => boolean;
  /** Set on the first step of each chapter: its title, shown at Lantern Gate. */
  chapter?: string;
};

/** Act 1 in order. Optional contracts can be skipped; a branch takes exactly one road. */
export const ACT_1: Step[] = [
  { kind: 'setup', id: 'signing', chapter: 'The first contract' },
  { kind: 'event', id: 'origin' },
  { kind: 'event', id: 'background' },
  { kind: 'setup', id: 'squad' },
  { kind: 'event', id: 'keepsake' },
  { kind: 'event', id: 'arrival' },
  { kind: 'story', id: 'ledges' },
  { kind: 'event', id: 'foundling' },
  { kind: 'event', id: 'tamAsk', when: (f) => !f.tamDied },
  { kind: 'branch', id: 'morning', chapter: 'Two roads' },
  { kind: 'event', id: 'skim' },
  { kind: 'event', id: 'deserter' },
  { kind: 'story', id: 'lanternRoad', when: (f) => !!f.brannocJoined },
  { kind: 'optional' },
  { kind: 'story', id: 'fouled', chapter: 'The Chalk Mother' },
  { kind: 'event', id: 'lanternsFirst' },
  { kind: 'branch', id: 'shrineWay' },
  { kind: 'story', id: 'mother' },
  { kind: 'event', id: 'motherFate' },
  { kind: 'event', id: 'leak', chapter: 'The Tithe', when: (f) => !(f.brannocJoined && f.brannocDead) },
  { kind: 'event', id: 'brannocFate', when: (f) => !!f.accusedBrannoc },
  { kind: 'tithe' },
  { kind: 'event', id: 'pennLedger' },
  { kind: 'optional' },
  { kind: 'branch', id: 'barrels', chapter: 'The way down' },
  { kind: 'story', id: 'spasm' },
  { kind: 'event', id: 'actEnd' },
];

/**
 * Each chapter opens on a card over the whole window (view/chapterCard.ts): which drawn scene sits
 * behind it and a line on where the Tally stands. Keyed by the chapter's title in ACT_1.
 */
export const CHAPTERS: Record<string, { scene: string; line: (f: Flags) => string }> = {
  'The first contract': { scene: 'arrival', line: () => 'The Tally has a name, a debt in the Ledger, and a contract on the notice board. Ness is at the foundling-house window.' },
  'Two roads': { scene: 'skim', line: (f) => (f.tamJoined ? 'The Church and the Barons both want the Tally now, and one of the Baron\'s own walks in its ranks. Every road taken is one not taken.' : 'The Church and the Barons both want the Tally now. Every road taken is one not taken.') },
  'The Chalk Mother': { scene: 'motherFate', line: () => 'Chalk is coming up through the tapping lines, and every tapper on the Limb knows whose singing it is.' },
  'The Tithe': { scene: 'arrival', line: () => 'The Tithe-house bell rings for the reckoning. Brother Penn has the Ledger open at the Tally\'s page.' },
  'The way down': { scene: 'actEnd', line: () => 'The Sleeper is stirring. Whatever the Tally owes, it will owe it somewhere deeper.' },
};

/**
 * Classes beyond the first three join through the story. After every story choice, each class not yet
 * open is checked: when its condition holds, one of them waits at the gate to be signed, and the Ledger says why.
 */
export interface ClassUnlock {
  kind: SquadKind;
  when: (f: Flags) => boolean;
  /** The Ledger line. `name` is the recruit waiting at the gate. */
  ledger: (f: Flags, name: string) => string;
}

export const CLASS_UNLOCKS: ClassUnlock[] = [
  {
    kind: 'gunner',
    when: (f) => !!(f.roadHoldfast || f.tookBribe),
    ledger: (f, name) =>
      f.roadHoldfast
        ? `${name}, who worked a bolt-gun on Coyle's holdfast wall, comes down to Lantern Gate to sign with the Tally. Scaffold-Gunners can now be signed at the gate.`
        : `Coyle sends ${name}, one of his scaffold-gunners, to the gate: to watch the Tally's back, and his secret. Scaffold-Gunners can now be signed at the gate.`,
  },
  {
    kind: 'binder',
    when: (f) => !!f.motherSpared,
    ledger: (_f, name) =>
      `${name}, a Pilgrim who turned back from the chalk, waits at the gate. The Mother sent her, she says, to carry what the Tally cannot. Chalk-Binders can now be signed at the gate.`,
  },
  {
    kind: 'lamplighter',
    when: (f) => !!(f.leakStopped || f.accusedBrannoc || f.accusedTam || f.leakIgnored || (f.brannocDead && (f.motherKilled || f.motherSpared))),
    ledger: (_f, name) =>
      `${name}, one of Ser Odile's lamplighters, is sick of being paid to spy. She comes to the gate with her lamp still lit and asks to sign. Lamplighters can now be signed at the gate.`,
  },
];

export interface StoryMember {
  name: string;
  kind: SquadKind;
  trait: TraitId;
  /** The Blooded upgrade they come with. */
  upgrade?: UpgradeId;
}

export const STORY_MEMBERS: Record<StoryMemberId, StoryMember> = {
  // Both come Blooded: they have been on the Limb longer than the Tally.
  tam: { name: 'Tam Coyle', kind: 'leech', trait: 'refinery', upgrade: 'deepDrain' },
  brannoc: { name: 'Brannoc Reede', kind: 'warden', trait: 'faithless', upgrade: 'heavyHands' },
};

/** A person to protect in a story battle. */
export interface Protected {
  kind: NeutralKind;
  x: number;
  y: number;
  name: string;
  /** Flag set if they are lost. */
  flag?: string;
  /** Struck down, they are carried off hurt rather than killed: this Ledger line, and no `flag`. */
  hurt?: string;
  /** Set when they are carried off hurt. */
  hurtFlag?: string;
  /** The Ledger line if they are lost. */
  lost?: string;
  /** Losing them costs no pay (the Quieted are no one's contract). */
  noPay?: boolean;
  /** Trust moved the first time one of these is lost (its flag must be set). */
  trust?: Partial<Record<Faction, number>>;
}

const statue = (x: number, y: number): Protected => ({
  kind: 'statue',
  x,
  y,
  name: 'A Quieted pilgrim',
  flag: 'brokeStatue',
  noPay: true,
  trust: { pilgrims: -1 },
  lost: 'A Quieted pilgrim breaks in the gallery. Whoever they were is gone now.',
});

/** Who speaks a line on the battle board. */
export type Speaker =
  /** A squad member: of that class if one stands, else the first still standing. */
  | { squad: true | SquadKind }
  /** A squad member by (the start of) their name, if they're on the board: Tam, Brannoc. */
  | { named: string }
  /** A protected person, by their place in the battle's `neutrals`. */
  | { neutral: number }
  /** The first of that kind of enemy still standing. */
  | { enemy: EnemyKind }
  /** Someone off the board, heard from its top or bottom edge. */
  | { off: string; from?: 'top' | 'bottom' };

/**
 * One beat of a scene played on the battle board (view/speech.ts): a line spoken over whoever says it,
 * the ground heaving, a wash of colour, a sound, a pause. In a line, {founder} is the founder's name
 * and {me} the speaker's first name.
 */
export type Beat =
  | { who: Speaker; say: string }
  | { shake: number }
  | { tint: 'chalk' | 'blood' | 'dark' | 'clear'; ms?: number }
  | { sfx: string }
  | { wait: number };

export interface StoryBattle {
  title: string;
  giver: Faction;
  mapId: string;
  intro: string;
  /** Shown on the contract card: what wins this battle. */
  goal: string;
  enemies: EnemyKind[];
  /** People to protect, at fixed tiles. Each one lost costs 1 Ichor of the pay. */
  neutrals?: Protected[];
  spawnRounds: number[];
  spawnKinds: EnemyKind[];
  objective: Objective;
  spasmInterval?: number;
  reward: number;
  /** Changes to the battle that follow earlier choices. */
  vary?: (f: Flags) => Partial<Pick<StoryBattle, 'intro' | 'goal' | 'enemies'>>;
  /** Win within this many rounds for the bonus (the Lantern race). */
  /**
   * The act's last battle, won, ends on a longer held moment: `held` shows over the still board, then the card
   * takes `title` and adds `line` to what happened in the fight.
   */
  finale?: { held: string; title: string; line: string };
  /** Played on the board before round 1. */
  opening?: (f: Flags) => Beat[];
  /** Played on the board when the battle ends, before the aftermath. */
  closing?: (f: Flags, won: boolean) => Beat[];
  /** The march out, shown over the map of the Limb as the company walks there: one or two sentences. */
  march?: string;
  /** The march home after a win, if this battle has its own words for it. */
  home?: (f: Flags) => string | undefined;
  par?: number;
  parBonus?: number;
}

export const STORY: Record<StoryId, StoryBattle> = {
  ledges: {
    title: 'The first contract',
    giver: 'church',
    mapId: 'tapping-ledges',
    opening: (f) => [
      { who: { enemy: 'chanter' }, say: 'Hush now, tapper. Put down the hook. The Sleeper is so tired, and so are you.' },
      { who: { neutral: 0 }, say: 'They\'re singing us under! I can\'t feel my hands!' },
      { who: { neutral: 1 }, say: f.originTapper ? 'You\'re her child, aren\'t you? From the ledges? Then you know: get between us and them!' : f.originMidwife ? 'You\'re the midwife\'s child! She brought my two into the world. Get between us and them!' : 'Church sent you? Then earn it. Get between us and them!' },
      { who: { squad: true }, say: 'First contract, {founder}. Let\'s not make it our last.' },
    ],
    closing: (f, won) =>
      won
        ? [
            f.tamHurt
              ? { who: { off: 'Tam Coyle', from: 'bottom' }, say: 'I\'m fine! It\'s only the arm. Is Abner — is Abner all right?' }
              : { who: { neutral: 1 }, say: 'You came back for us. Uncle never once did.' },
            { who: { squad: true }, say: 'That\'s one line in the Ledger. Only about a thousand to go.' },
          ]
        : [{ who: { squad: true }, say: 'Back. Back up the ledges. We\'ll come again.' }],
    march: 'Down from Lantern Gate onto Coyle\'s ledges, the first time the Tally walks out as a company. You can hear the singing a mile off.',
    home: (f) => (f.tamHurt ? 'Back up to the gate. Tam Coyle rides on a tapper\'s cart with his arm strapped to his chest and won\'t stop apologising.' : undefined),
    intro: 'Pilgrims have taken Baron Coyle\'s tapping ledges and are singing the tappers Quiet. The Church wants them gone before the next harvest.',
    goal: 'Kill every enemy. Keep Coyle\'s two tappers alive: each one lost costs 1 Ichor of the pay. Your squad can walk past them, or trade places with one standing beside you.',
    // The first battle is a lesson, the same on Gentle and Hard (tune() leaves it alone; Cruel still adds):
    // the tappers start a row clear of the Pilgrims and in reach of the squad, and no Chanters come late.
    enemies: ['husk', 'husk', 'husk', 'chanter', 'penitent'],
    neutrals: [
      { kind: 'tapper', x: 1, y: 4, name: 'Old Abner', lost: 'Old Abner died on the ledges. The Church docks the pay.' },
      { kind: 'tapper', x: 6, y: 4, name: 'Tam Coyle, the Baron\'s nephew', flag: 'tamDied', lost: 'Tam Coyle, the Baron\'s nephew, died on the ledges. The Church docks the pay.', hurt: 'Tam Coyle, the Baron\'s nephew, was carried off the ledges with his arm broken. The Church docks the pay.', hurtFlag: 'tamHurt' },
    ],
    spawnRounds: [3, 4],
    spawnKinds: ['husk'],
    objective: { type: 'rout' },
    reward: 2,
  },
  race: {
    title: 'The race for Rib Hollow',
    giver: 'church',
    mapId: 'rib-hollow',
    opening: () => [
      { sfx: 'bell' },
      { who: { off: 'Ser Odile Vell', from: 'top' }, say: 'Good hunting, Tally! First to the far side drinks at the other\'s expense!' },
      { who: { squad: true }, say: 'She means it, too. Six rounds, {founder}. Let\'s make her buy.' },
      { who: { enemy: 'chanter' }, say: 'Two companies of debtors, racing to kill the faithful. The Sleeper weeps for you both.' },
    ],
    closing: (_f, won) =>
      won
        ? [{ who: { off: 'Ser Odile Vell', from: 'top' }, say: 'Well run! Lanterns, we\'re buying. Don\'t tell the Church.' }]
        : [{ who: { off: 'Ser Odile Vell', from: 'top' }, say: 'Fall back to us, Tally! Nobody owes the Church a corpse today!' }],
    march: 'East along the rim road to Rib Hollow. Somewhere on the other track, Vell\'s Lanterns are marching for the same purse.',
    intro: 'Vell\'s Lanterns hold the same contract: whoever clears the Pilgrims out of Rib Hollow first is paid in full. Ser Odile Vell wishes you luck, and means it.',
    goal: 'Kill every enemy. Win within 6 rounds to beat the Lanterns for +1 Ichor.',
    enemies: ['husk', 'husk', 'husk', 'chanter', 'chanter', 'spitter', 'penitent'],
    spawnRounds: [2, 3, 3],
    spawnKinds: ['husk', 'chanter'],
    objective: { type: 'rout' },
    reward: 2,
    par: 6,
    parBonus: 1,
  },
  holdfast: {
    title: 'Coyle\'s holdfast',
    giver: 'barons',
    mapId: 'coyles-holdfast',
    opening: () => [
      { sfx: 'quiet' },
      { tint: 'dark', ms: 600 },
      { who: { enemy: 'chanter' }, say: 'Come, little Wren. You are already halfway. We will carry you the rest.' },
      { who: { neutral: 0 }, say: 'I can hear it in the walls. It sounds like my mother.' },
      { who: { off: 'Baron Coyle', from: 'top' }, say: 'Whatever the Church pays you, I\'ll double it! Just keep them off her!' },
      { tint: 'clear', ms: 600 },
    ],
    closing: (f, won) =>
      won && !f.wrenTaken
        ? [
            { who: { neutral: 0 }, say: 'It stopped. The singing stopped. Is it gone, or am I?' },
            { who: { off: 'Baron Coyle', from: 'top' }, say: 'Wren! Wren, here, come to me. Debtors, I won\'t forget this.' },
          ]
        : [{ who: { off: 'Baron Coyle', from: 'top' }, say: 'Where is she? Where is my daughter?' }],
    march: 'North across the rim to Coyle\'s holdfast, running the last mile. The singing comes over the wall before you see it.',
    home: () => 'Back across the rim. Behind you, Coyle stands in his gateway with Wren asleep against his shoulder, and watches you all the way to the bend.',
    intro: 'Pilgrims came over the wall of Baron Coyle\'s holdfast in the night, singing. They are not after his barrels. They are after his daughter Wren, who is already halfway to the Quiet, and whom they mean to carry the rest of the way.',
    goal: 'Kill every enemy. Keep Wren and the two servants alive. If Wren falls, the Pilgrims carry her off.',
    enemies: ['husk', 'husk', 'hound', 'spitter', 'chanter', 'penitent'],
    neutrals: [
      { kind: 'wren', x: 3, y: 5, name: 'Wren Coyle', flag: 'wrenTaken', lost: 'The Pilgrims carry Wren Coyle off over the wall. Her father pays them to give her back. He does not pay the Tally.' },
      { kind: 'tapper', x: 2, y: 4, name: 'Mags, the cook', lost: 'Mags, Coyle\'s cook, died in the holdfast. The Baron docks the pay.' },
      { kind: 'tapper', x: 5, y: 4, name: 'Hob, the stable lad', lost: 'Hob, Coyle\'s stable lad, died in the holdfast. The Baron docks the pay.' },
    ],
    spawnRounds: [2, 3, 3, 4],
    spawnKinds: ['husk', 'chanter'],
    objective: { type: 'rout' },
    reward: 2,
  },
  lanternRoad: {
    title: 'The Lantern road',
    giver: 'church',
    mapId: 'lantern-road',
    opening: (f) => [
      { who: { enemy: 'pikeman' }, say: 'Reede! Step out and the rest of you walk on. Odile\'s word.' },
      f.brannocJoined
        ? { who: { named: 'Brannoc' }, say: 'Odile\'s word is good, sergeant. Yours never was.' }
        : { who: { squad: true }, say: 'He signed a ledger once. So did all of us. Clear the road.' },
      { who: { enemy: 'hireling' }, say: 'They\'re only paying us for one of them, lads. Mind that.' },
    ],
    closing: (_f, won) => (won ? [{ who: { squad: true }, say: 'Hired pikes. They run when the pay looks thin. Remember that about everyone on this Limb.' }] : []),
    march: 'South onto the Lantern road with Brannoc walking at the back, where he can see who follows.',
    intro: 'Two days out from the gate, pikes in Lantern coats step out of the scrub and block the road. "We\'re here for Reede," their sergeant calls. "Nobody else needs to bleed for him."',
    goal: 'Kill every enemy. Hirelings fight for pay, not for Odile: once five of them fall, the rest run.',
    enemies: ['hireling', 'hireling', 'hireling', 'hireling', 'hireling', 'hireling', 'pikeman'],
    spawnRounds: [],
    spawnKinds: ['hireling'],
    objective: { type: 'rout', breakAt: 0.7 },
    reward: 1,
  },
  fouled: {
    title: 'The fouled line',
    giver: 'church',
    mapId: 'tapping-lines',
    opening: () => [
      { tint: 'chalk', ms: 1200 },
      { who: { enemy: 'chanter' }, say: 'Do you hear how quiet it is? That is the Sleeper resting at last.' },
      { who: { squad: true }, say: 'The tappers are still holding the wheels. They\'ve gone to chalk on the valves.' },
      { who: { squad: true }, say: 'Shut all three, {founder}. Quick, before it reaches the gate.' },
      { tint: 'clear', ms: 1500 },
    ],
    closing: (_f, won) => (won ? [{ sfx: 'chalk' }, { who: { squad: true }, say: 'Listen. The valves are hissing again. Somebody up the line just woke up.' }] : []),
    march: 'Down the Wound to the tapping lines. The valves have stopped hissing. Somebody is still holding every one of them.',
    intro: 'Chalk is coming up through Coyle\'s tapping lines. Tappers are going Quiet at their posts with their hands still on the valves. The Church wants the lines shut before the chalk reaches the gate.',
    goal: 'Shut all three valves: move a squad member onto each gold wheel. If an enemy stands on one, shove or hook it off. Chanters raise Quieting across the field while you work.',
    enemies: ['chanter', 'chanter', 'ringer', 'husk', 'husk', 'penitent', 'penitent'],
    spawnRounds: [2, 2, 3, 4],
    spawnKinds: ['husk', 'chanter'],
    objective: {
      type: 'valves',
      tiles: [
        { x: 1, y: 2 },
        { x: 6, y: 4 },
        { x: 4, y: 0 },
      ],
    },
    reward: 2,
  },
  lines: {
    title: 'Down the tapping lines',
    giver: 'barons',
    mapId: 'tapping-lines-lower',
    opening: () => [
      { who: { neutral: 0 }, say: 'Below here the Baron doesn\'t pay us to go. Below here, you lead.' },
      { who: { neutral: 1 }, say: 'Mind the scabs. They split when you hit them, and the halves bite.' },
    ],
    closing: (_f, won) => (won ? [{ who: { neutral: 1 }, say: 'The shrine\'s past that rib. We\'ll go no further, and I wouldn\'t either, in your place.' }] : []),
    march: 'Down past the last scaffold Coyle\'s men will climb, with two of his tappers leading and not talking.',
    intro: 'Coyle\'s men know the tapping lines like their own veins. Two of them lead the Tally down toward the shrine, and the Pilgrims are waiting on the lower terraces.',
    goal: 'Kill every enemy. Keep Coyle\'s two guides alive: each one lost costs 1 Ichor of the pay.',
    enemies: ['husk', 'husk', 'scab', 'chanter', 'spitter', 'penitent'],
    neutrals: [
      { kind: 'tapper', x: 1, y: 6, name: 'Ferrin, Coyle\'s guide', lost: 'Ferrin, one of Coyle\'s guides, died on the lower lines. Coyle docks the pay.' },
      { kind: 'tapper', x: 6, y: 6, name: 'Ada, Coyle\'s guide', lost: 'Ada, one of Coyle\'s guides, died on the lower lines. Coyle docks the pay.' },
    ],
    spawnRounds: [2, 3, 4, 4],
    spawnKinds: ['husk', 'chanter'],
    objective: { type: 'rout' },
    reward: 2,
  },
  joint: {
    title: 'The joint assault',
    giver: 'church',
    mapId: 'pilgrim-shrine',
    opening: () => [
      { sfx: 'bell' },
      { who: { off: 'Ser Odile Vell', from: 'top' }, say: 'East flank\'s yours, Tally! Try not to let the Church see you enjoy it!' },
      { who: { squad: true }, say: 'Half pay for half a fight. Feels like a trick, {founder}.' },
    ],
    closing: (_f, won) => (won ? [{ who: { off: 'Ser Odile Vell', from: 'top' }, say: 'Clean work! The Church will take its half out of both of us by morning.' }] : []),
    march: 'To the shrine, the Lanterns half a mile to your right the whole way, their lamps bobbing through the scrub.',
    intro: 'Ser Odile\'s Lanterns take the west flank of the shrine, the Tally the east. You can hear them fighting through the rock. It is easier than it should be, and Odile will be paid half of it.',
    goal: 'Kill every enemy on the east flank. The Lanterns hold the rest. Half pay.',
    enemies: ['husk', 'husk', 'spitter', 'chanter', 'chanter', 'penitent'],
    spawnRounds: [2, 3],
    spawnKinds: ['husk', 'chanter'],
    objective: { type: 'rout' },
    reward: 1,
  },
  deep: {
    title: 'The deep path',
    giver: 'pilgrims',
    mapId: 'quieted-gallery',
    opening: () => [
      { tint: 'dark', ms: 800 },
      { who: { squad: true }, say: 'They\'re all looking up. Every one of them, at the same spot on the ceiling.' },
      { who: { enemy: 'chanter' }, say: 'Walk softly. They can hear you. They can hear everything, forever.' },
      { tint: 'clear', ms: 800 },
    ],
    closing: (_f, won) => (won ? [{ who: { squad: true }, say: 'Don\'t look back at them. I mean it. Don\'t.' }] : []),
    march: 'Into the deep path under the shrine, where the light gives out and the walls are faces.',
    intro: 'The deep path runs through a gallery where the Pilgrims bring their Quieted to stand. Dozens of them, chalk-white, faces lifted. They say the Quieted are still aware. Pilgrims guard the far side.',
    goal: 'Bring the whole squad to the far edge (the gold row). The Quieted block your way like walls. Breaking one costs the Pilgrims\' trust.',
    enemies: ['husk', 'husk', 'hound', 'spitter', 'hound', 'chanter', 'penitent'],
    neutrals: [statue(1, 3), statue(5, 3), statue(3, 5), statue(6, 5), statue(2, 1), statue(4, 2)],
    spawnRounds: [2, 2, 3, 4, 5],
    spawnKinds: ['husk'],
    objective: { type: 'reach', row: 0 },
    reward: 2,
  },
  mother: {
    title: 'The Chalk Mother',
    giver: 'church',
    mapId: 'pilgrim-shrine',
    opening: (f) => [
      { sfx: 'quiet' },
      { tint: 'chalk', ms: 1600 },
      { shake: 500 },
      { who: { enemy: 'chalkMother' }, say: f.originPilgrim ? '{founder}. She mended our robes, your mother. She sang with us, at the end. Did no one tell you?' : f.originChoir ? '{founder}. Your mother stood beside me in the choir. She walked out in the middle of a hymn. We kept her place. We kept yours.' : '{founder}. Your mother\'s child. I can hear her in you, under all that debt.' },
      { who: { squad: true }, say: 'Don\'t listen to her. That\'s how she does it.' },
      { who: { enemy: 'chalkMother' }, say: 'Put down the Ledger, little debtor. Nothing you owe is real. Come and rest.' },
      { tint: 'clear', ms: 1400 },
    ],
    closing: (_f, won) =>
      won
        ? [{ shake: 400 }, { who: { squad: true }, say: 'She\'s still smiling. Even now. Why is she still smiling?' }]
        : [{ who: { enemy: 'chalkMother' }, say: 'Go, then. You will come back. Everyone comes back to me.' }],
    march: 'To the Pilgrim shrine, the last climb. Every tapper you pass on the lines has stopped working to watch you go by.',
    intro: 'The Pilgrims\' leader in the Wound is spreading the Quieting through the tapping lines. The Church wants her stopped. She is waiting at her altar, and she is not afraid.',
    goal: 'Bring down the Chalk Mother. Her followers scatter when she falls.',
    enemies: ['chalkMother', 'chanter', 'chanter', 'penitent', 'husk', 'husk'],
    spawnRounds: [2, 3, 4],
    spawnKinds: ['chanter', 'penitent'],
    objective: { type: 'boss' },
    reward: 2,
  },
  flight: {
    title: 'Wren\'s flight',
    giver: 'barons',
    mapId: 'limb-road',
    opening: () => [
      { who: { enemy: 'inquisitor' }, say: 'In the name of the Tithe-house: that cart and what\'s in it belong to the Church.' },
      { who: { off: 'Wren Coyle', from: 'bottom' }, say: 'Don\'t let them take me back. Please. I\'d rather go Quiet.' },
      { who: { squad: true }, say: 'Keep the wheels turning, {founder}. Everything else is noise.' },
    ],
    closing: (f, won) => (won && !f.wrenSeized ? [{ who: { off: 'Wren Coyle', from: 'bottom' }, say: 'I can see the edge of the Limb. I never saw it before. It\'s so big.' }] : []),
    march: 'Down the Limb road with the handcart, Wren under a tarpaulin and Coyle\'s barrels clinking at every rut.',
    intro: 'Coyle loads Wren into a handcart with the last of his barrels and puts the handles in your hands. "Get her off the Limb. There\'s a physician in the Gut who doesn\'t work for the Church." The Tithe-house guards are already on the road.',
    goal: 'Get Wren\'s cart to the far edge: it rolls 2 tiles east each enemy turn if the way is clear. If the cart is lost, survive 6 rounds instead.',
    enemies: ['churchPike', 'churchPike', 'churchPike', 'churchPike', 'inquisitor', 'inquisitor'],
    neutrals: [{ kind: 'cart', x: 0, y: 3, name: 'Wren\'s cart', flag: 'wrenSeized', lost: 'The inquisitors take Wren\'s cart on the Limb road, and Wren with it. Coyle pays the Tally nothing.' }],
    spawnRounds: [2, 3, 4],
    spawnKinds: ['churchPike', 'inquisitor'],
    objective: { type: 'escort', toX: 9, speed: 2, rounds: 6 },
    reward: 2,
  },
  seizure: {
    title: 'The seizure',
    giver: 'church',
    mapId: 'coyles-holdfast',
    opening: () => [
      { who: { off: 'The inquisitor', from: 'bottom' }, say: 'Every barrel is tithed. Every one. Burn a single drop and you burn with it.' },
      { who: { enemy: 'pikeman' }, say: 'Torches up, lads! Better the fire has it than the Church!' },
      { who: { squad: true }, say: 'Both sides want the barrels gone, {founder}. Only one wants them gone into its own pocket.' },
    ],
    closing: (_f, won) => (won ? [{ who: { squad: true }, say: 'Smoke on the stairs. Coyle never came down. Not once.' }] : []),
    march: 'Back to Coyle\'s holdfast with the inquisitor\'s writ. The smoke is already rising from the cellar doors.',
    intro: 'The inquisitor has a writ for every barrel in Coyle\'s cellar. Coyle\'s pikemen have torches, and they would rather burn the Ichor than hand it over. Coyle is not with them. He is upstairs, with Wren.',
    goal: 'Kill every enemy. Coyle\'s men will try to burn the barrels: each one lost costs 1 Ichor of the pay.',
    enemies: ['pikeman', 'pikeman', 'pikeman', 'pikeman', 'knife'],
    neutrals: [
      { kind: 'barrel', x: 2, y: 4, name: 'A barrel', lost: 'One of Coyle\'s barrels burns. The Church docks the pay.' },
      { kind: 'barrel', x: 5, y: 4, name: 'A barrel', lost: 'One of Coyle\'s barrels burns. The Church docks the pay.' },
      { kind: 'barrel', x: 3, y: 5, name: 'A barrel', lost: 'One of Coyle\'s barrels burns. The Church docks the pay.' },
    ],
    spawnRounds: [2, 3, 4],
    spawnKinds: ['pikeman'],
    objective: { type: 'rout' },
    reward: 3,
  },
  spasm: {
    title: 'The great Spasm',
    giver: 'church',
    mapId: 'spasm-split',
    vary: (f) =>
      f.brannocTurned || f.leakStopped
        ? { intro: 'The Sleeper convulses as it has not in forty years. The Limb is splitting open, Coyle\'s men are fleeing through you, and the only way out is down. The Lanterns are nowhere: Brannoc\'s last letter sent them to the wrong ledge.' }
        : {
            intro: 'The Sleeper convulses as it has not in forty years. The Limb is splitting open, Coyle\'s men are fleeing through you, and the only way out is down. Ser Odile\'s hirelings already hold the high shelf, and in the chaos no one is asking who is on whose side.',
            enemies: ['pikeman', 'knife', 'husk', 'scab', 'inquisitor', 'penitent', 'hireling', 'hireling'],
          },
    opening: () => [
      { sfx: 'spasm' },
      { shake: 900 },
      { tint: 'blood', ms: 700 },
      { who: { squad: true }, say: 'The whole Limb is moving! {founder}, the road\'s gone!' },
      { shake: 600 },
      { who: { squad: true }, say: 'Down, then. If the only way out is down, we go down.' },
      { tint: 'clear', ms: 1200 },
    ],
    closing: (_f, won) => (won ? [{ shake: 700 }, { sfx: 'crack' }, { who: { squad: true }, say: 'Hold on to each other. Whatever is under the Limb, we\'re about to owe it too.' }] : []),
    march: 'Down to the split as the Limb heaves. The ground is moving under the road and the road is moving with it.',
    intro: 'The Sleeper convulses as it has not in forty years. The Limb is splitting open, Coyle\'s men are fleeing through you, and the only way out is down.',
    goal: 'Survive 6 rounds. The ground gives way every 2 rounds.',
    finale: {
      held: 'The Sleeper is still.',
      title: 'The Limb is open',
      line: 'Where the ledge was, the dark goes all the way down, and far below it there is lamplight.',
    },
    enemies: ['pikeman', 'pikeman', 'husk', 'scab', 'inquisitor', 'penitent'],
    spawnRounds: [2, 3, 4, 5],
    spawnKinds: ['husk', 'pikeman', 'knife'],
    objective: { type: 'survive', rounds: 6 },
    spasmInterval: 2,
    reward: 2,
  },
};

/** What a choice does. Trust changes are never shown as numbers: the Ledger describes them in words. */
export interface ChoiceEffect {
  trust?: Partial<Record<Faction, number>>;
  ichor?: number;
  flag?: string;
  /** The Ledger line written when this choice is made. */
  ledger: string;
  /** Ends Act 1. */
  endsAct?: boolean;
  /** A named person joins the company. */
  join?: StoryMemberId;
  /** The founder's mother's trade: sets the debt the Church claims (give or take 20) and what it really was. */
  origin?: { debt: number; trueDebt: number };
  /** The founder's own trade before the debt: a lasting help at the gate. */
  background?: BackgroundId;
  /** What the founder kept of their mother's: a lasting help in battle. */
  keepsake?: KeepsakeId;
  /** An inquisitor follows the company for this many battles. */
  shadow?: number;
  /** A named person leaves the company. */
  leave?: StoryMemberId;
  /** The leaving is struck through in the Ledger (taken, not walked away). */
  struck?: boolean;
}

/** Numbers the story text can mention. */
export interface EventVars {
  /** What the Church's books say the debt is. */
  debt: number;
  /** What the debt really was, in Penn's own copy. */
  trueDebt: number;
  /** Marks each job takes off the debt. */
  paid: number;
  /** Interest per job and at each Tithe, in the hundred. */
  jobRate: number;
  titheRate: number;
  /** The founder's name as the player wrote it, and the first word of it. */
  founder: string;
  first: string;
}

export interface StoryEvent {
  title: string;
  /** Paragraphs. A function receives the company's flags (and a few of its numbers) so text can follow earlier choices. */
  text: (flags: Record<string, boolean>, v: EventVars) => string[];
  /** What the player has seen so far that bears on this choice, set out as a list under the text. */
  clues?: (flags: Record<string, boolean>, v: EventVars) => string[];
  /** `note` is a consequence the player can count on that the game can't work out from the effect. */
  choices: { label: string; effect: ChoiceEffect; when?: (f: Flags) => boolean; note?: string; shown?: (f: Flags) => boolean }[];
}

/**
 * The mother's trades: ten, of which five are offered to each company (drawn in newCampaign). `shown`
 * hides the rest on the page; the rules still accept any of them. A company begun before there were
 * ten has no offer flags and sees them all.
 */
const offered = (flag: string) => (f: Flags) => !!f[`offer:${flag}`] || !Object.keys(f).some((k) => k.startsWith('offer:'));

export const EVENTS: Record<EventId, StoryEvent> = {
  origin: {
    title: 'Your mother\'s trade',
    text: () => [
      'Your mother is two days buried in the Rib Quarter. She left you her cot and a debt to the Church that grew every season she was alive. She helped you raise Ness, your daughter, who is nine. Now it is only you.',
      'The clerks at the Tithe-house will want to know what she did with her life. It decides what they say she owed, and who on the Limb still remembers her name.',
    ],
    choices: [
      { shown: offered('originTapper'), label: 'She tapped the ledges for Baron Coyle', effect: { origin: { debt: 220, trueDebt: 30 }, trust: { barons: 1 }, flag: 'originTapper', ledger: 'The founder\'s mother tapped Coyle\'s ledges for thirty years. The Barons remember her.' } },
      { shown: offered('originRefinery'), label: 'She worked the Church\'s refinery', effect: { origin: { debt: 300, trueDebt: 40 }, ichor: 1, flag: 'originRefinery', ledger: 'The founder\'s mother worked the refinery until her hands went white. She left a little Ichor put by.' } },
      { shown: offered('originServant'), label: 'She kept the Tithe-house lamps', effect: { origin: { debt: 380, trueDebt: 50 }, trust: { church: 1 }, flag: 'originServant', ledger: 'The founder\'s mother kept the Tithe-house lamps. The Church remembers her, and lent her more than she could ever pay.' } },
      { shown: offered('originPilgrim'), label: 'She mended robes for the Pilgrims', effect: { origin: { debt: 260, trueDebt: 30 }, trust: { pilgrims: 1 }, flag: 'originPilgrim', ledger: 'The founder\'s mother mended Pilgrim robes, and never took the chalk herself. The Pilgrims remember her kindly.' } },
      { shown: offered('originSmuggler'), label: 'She ran untithed Ichor past the gate', note: 'An inquisitor joins your first battle', effect: { origin: { debt: 340, trueDebt: 40 }, ichor: 2, trust: { church: -1 }, shadow: 1, flag: 'originSmuggler', ledger: 'The founder\'s mother ran untithed Ichor past Lantern Gate for twenty years. The Church never proved it. It has not forgotten either.' } },
      // Added in build 0.15 (not yet in the World Bible).
      { shown: offered('originMidwife'), label: 'She was the Rib Quarter\'s midwife', effect: { origin: { debt: 240, trueDebt: 20 }, trust: { gutter: 1 }, flag: 'originMidwife', ledger: 'The founder\'s mother brought half the Rib Quarter into the world. The Gutter Folk remember her.' } },
      { shown: offered('originHoist'), label: 'She cooked for Coyle\'s hoist crews', effect: { origin: { debt: 320, trueDebt: 40 }, trust: { barons: 1, gutter: 1 }, flag: 'originHoist', ledger: 'The founder\'s mother fed Coyle\'s hoist crews for twenty years and never once ran short. Barons and Gutter both remember her.' } },
      { shown: offered('originOssuary'), label: 'She washed the dead in the Church\'s ossuary', note: 'Keepsakes of the dead give 1 more max HP', effect: { origin: { debt: 300, trueDebt: 40 }, trust: { church: 1 }, flag: 'originOssuary', ledger: 'The founder\'s mother washed the Church\'s dead in the ossuary, and taught her child what the dead leave behind.' } },
      { shown: offered('originChoir'), label: 'She sang in the Chalk choir, and walked back out', effect: { origin: { debt: 280, trueDebt: 30 }, trust: { pilgrims: 2, church: -1 }, flag: 'originChoir', ledger: 'The founder\'s mother sang in the Chalk Mother\'s choir for a year, then walked out in the middle of a hymn. The Pilgrims kept her place. The Church kept her name.' } },
      { shown: offered('originBought'), label: 'She was given as Tithe as a girl, and bought back', effect: { origin: { debt: 420, trueDebt: 60 }, ichor: 2, trust: { church: -1 }, flag: 'originBought', ledger: 'The founder\'s mother was given to the Church as Tithe at eight and bought back at twelve, with a loan she spent her life repaying. She put 2 Ichor by against the day they came for Ness.' } },
    ],
  },
  background: {
    title: 'What you were',
    text: () => [
      'Before the debt was yours you had a trade of your own. It won\'t pay the Church, but it will be some use to a company.',
    ],
    choices: (Object.keys(BACKGROUNDS) as BackgroundId[]).map((id) => ({
      when: (f: Flags) => !BACKGROUNDS[id].unlock || !!f[`unlocked:${BACKGROUNDS[id].unlock}`],
      label: BACKGROUNDS[id].label,
      note: BACKGROUNDS[id].effect,
      effect: { background: id, ledger: BACKGROUNDS[id].ledger, ...(id === 'deserter' ? { trust: { church: -1 } } : {}) },
    })),
  },
  keepsake: {
    title: 'What you kept of hers',
    text: (f) => [
      'Everything else of hers went to the Church\'s clerks to be weighed against the debt. You kept one thing back, and you carry it into the Wound.',
      f.originSmuggler ? 'The clerks went through her things twice. They did not find the false bottom in the lamp, and you did not mention it.' : '',
    ].filter(Boolean),
    choices: (Object.keys(KEEPSAKES) as KeepsakeId[]).map((id) => ({
      when: (f: Flags) => !KEEPSAKES[id].unlock || !!f[`unlocked:${KEEPSAKES[id].unlock}`],
      label: KEEPSAKES[id].label,
      note: KEEPSAKES[id].effect,
      effect: { keepsake: id, ledger: KEEPSAKES[id].ledger },
    })),
  },
  arrival: {
    title: 'Lantern Gate',
    text: (_f, v) => [
      `At the mouth of the Long Wound the Church keeps its Tithe-house, lit day and night with Ichor lamps. The Church's books say your mother died owing ${v.debt} marks, and the debt is yours now. The clerk does not look up.`,
      'There is a way to keep your daughter out of Church service: sign the debt over to a company, and pay it in labour. Dangerous work, in the wounds no one else will take. The Church asks one thing more, a surety. Ness will live in the foundling house here at the gate for as long as the contract runs. If the company fails, she is the Church\'s.',
      `Brother Mattias Penn copies the debt into a fresh Ledger under your name, ${v.founder}. He writes a figure, scrapes it out with his thumbnail, and writes ${v.debt} over it. "The interest," he says, before you can ask. "${v.jobRate} in the hundred for every job, ${v.titheRate} at every Tithe. The Church takes ${v.paid} marks off for each job done." He does not say what that comes to. You work it out on the walk to the foundling house: the interest eats nearly all of it.`,
      'You call the company the Tally, after the scratches the clerks make for every debtor on their books.',
      'Ness is nine. She holds your hand all the way to the foundling-house door, and lets go of it herself.',
    ],
    choices: [{ label: 'Sign the Ledger and found the Tally', effect: { flag: 'sawCorrection', ledger: 'The Tally takes its first contract from the Church: clear the Pilgrims from Coyle\'s ledges.' } }],
  },
  foundling: {
    title: 'The foundling house',
    text: (f) => [
      'Ness is at the foundling-house window when the Tally comes back from the ledges, counting you. She counts twice.',
      'The woman beside her has the clerk\'s face, older and thinner. Agnes Penn, taken in blood payment eleven years ago. She keeps the foundlings fed and their hair cut, and tells them nothing about the Wound. "She draws you," Agnes says. "All of you, on the wall, in chalk."',
      f.originMidwife ? '"Your mother brought half these children into the world," Agnes says. "Some of them she brought back here, after. She never stopped visiting."' : '',
      f.originBought ? '"Your mother lived in this house once," Agnes says. "Bought out of it, at twelve. Nobody is bought out any more. I looked."' : '',
      f.tamDied ? 'Ness asks about the young tapper who didn\'t come back from the ledges. You tell her his name.' : '',
      f.tamHurt ? 'Ness asks about the young tapper they carried past the window with his arm strapped up. You tell her he\'ll mend. She draws him with the arm in a sling anyway.' : '',
    ].filter(Boolean),
    choices: [{ label: 'Go back to work', effect: { flag: 'metAgnes', ledger: 'Ness is well at the foundling house. Agnes Penn, the clerk\'s sister, keeps her.' } }],
  },
  tamAsk: {
    title: 'The Baron\'s nephew',
    text: (f) => [
      f.tamHurt
        ? 'Tam Coyle finds you at the gate with his right arm strapped across his chest, his tapping hook over the other shoulder and his uncle\'s mark still on his coat. He might be nineteen.'
        : 'Tam Coyle finds you at the gate with his tapping hook over his shoulder and his uncle\'s mark still on his coat. He might be nineteen.',
      ...(f.originTapper ? ['"I knew your mother," he says. "She showed me where the veins run, when I was small enough to fit the scaffolds."'] : []),
      ...(f.originHoist ? ['"Your mother fed us on the hoist," he says. "Thick soup, and she\'d rap your knuckles for taking two. My uncle cried at her burying. Don\'t tell him I said."'] : []),
      '"I\'ve bled the ledges since I was nine. I know where the veins run, and I can close a cut as well as any leech." He looks back up toward the Limb. "I\'d rather owe the Church than owe my uncle one more year."',
      ...(f.tamHurt ? ['"The arm will knit," he says, before you can look at it. "A leech works with one hand as well as two. You saw what you\'d have lost on the ledges without someone to pull folk out."'] : []),
    ],
    choices: [
      { label: 'Sign Tam on', effect: { join: 'tam', flag: 'tamJoined', ledger: 'Tam Coyle, the Baron\'s nephew, signs the Ledger as a Leechwright.' } },
      { label: 'Send him home to his uncle', effect: { flag: 'tamSentHome', ledger: 'The Tally sends Tam Coyle home to the ledges.' } },
    ],
  },
  deserter: {
    title: 'A deserter at the gate',
    text: (f) => [
      'A big man in a Lantern coat, the lamp badge cut off it, is waiting at the gate when you come back. Brannoc Reede, he says. Late of Vell\'s Lanterns.',
      f.roadRace ? 'You saw him at Rib Hollow on Odile\'s flank. He fought well, and he stopped to close a dead Pilgrim\'s eyes.' : 'You have heard the name. Odile Vell\'s best pike, they said at the gate, and the only one who argues with her.',
      f.originOssuary ? 'He stands with his hands folded low, the way your mother folded the hands of the dead in the ossuary.' : '',
      '"Odile sent us to clear a Quieting ward. Folk half gone to chalk, still breathing. I wouldn\'t do it. So she sold my paper back to the Church." He holds out his hands, palms up. "I can hold a line. I come cheap. And they\'ll be coming for me."',
    ],
    choices: [
      { label: 'Take him in', effect: { join: 'brannoc', flag: 'brannocJoined', ledger: 'Brannoc Reede, a deserter from Vell\'s Lanterns, signs the Ledger as a Bone-Warden.' } },
      { label: 'Turn him away', effect: { flag: 'brannocTurnedAway', ledger: 'The Tally turns away Brannoc Reede, a Lantern deserter. He walks back up toward the Limb.' } },
    ],
  },
  skim: {
    title: 'Coyle\'s barrels',
    text: (f) => [
      f.roadHoldfast
        ? 'In the holdfast cellar, behind casks that are not wine, you saw them: barrels of Ichor with no Church seal. Untithed, hidden, worth a fortune. Coyle saw you see them. When the Pilgrims are gone he comes to find you with a purse in his hand.'
        : 'Behind the tapping ledges you find barrels of Ichor with no Church seal: untithed, hidden, worth a fortune. Baron Harrow Coyle finds you finding them.',
      ...(f.originSmuggler ? ['You know these barrels. Your mother ran ones like them past the gate, under sacking, in the Church\'s own carts.'] : []),
      ...(f.originHoist ? ['"Your mother fed my crews for twenty years," Coyle says, before anything else. "I can feed her child."'] : []),
      'He offers you a share to keep quiet. When you press him, he says it is not for him. His daughter Wren is Quieting, and the Church\'s physicians want Ichor for every month they hold it back.',
      f.roadHoldfast
        ? f.wrenTaken
          ? 'He looks ten years older than he did yesterday. His men brought Wren back at dawn, and he paid the Pilgrims\' price to do it.'
          : 'Wren watches from the stair, grey to the second knuckle. She has her father\'s jaw and none of his hope.'
        : '',
      f.tamJoined ? 'Tam does not look at his uncle once.' : '',
    ].filter(Boolean),
    choices: [
      { label: 'Report him to the Church', effect: { trust: { church: 1, barons: -1 }, flag: 'reportedCoyle', ledger: 'The Tally reports Baron Coyle\'s untithed barrels to the Church.' } },
      { label: 'Take his share and say nothing', note: 'Coyle will owe you a gunner', effect: { trust: { barons: 1, church: -1 }, ichor: 2, flag: 'tookBribe', ledger: 'The Tally takes Coyle\'s share and keeps his secret.' } },
    ],
  },
  lanternsFirst: {
    title: 'The Lanterns were there first',
    text: (f, v) => [
      'Ser Odile\'s people were at the fouled line an hour before you, though the Church posted the contract to the Tally alone. They took nothing and fought no one. They were watching.',
      `One of them left a message with the tappers, for "${v.founder}, of the Tally": good hunting. Nobody outside the company has used your name since Penn wrote it down.`,
      'On every valve wheel someone has scratched the same seven words: rest now, the heart is tired too. It is the Chalk Mother\'s hymn.',
      f.brannocJoined ? 'Brannoc says Odile always did like to know where her rivals sleep. He says it lightly, and doesn\'t look at you.' : '',
      f.tamJoined ? 'Tam was gone half the night before you marched. He came back with his hands smelling of Ichor and nothing to say about it.' : '',
    ].filter(Boolean),
    choices: [
      { label: 'Count the company\'s Ichor', when: (f) => !!f.tamJoined, effect: { flag: 'ichorMissing', ledger: 'The Tally\'s stores are short by a measure of Ichor. No one says where it went.' } },
      { label: 'Note it in the Ledger and march', effect: { flag: 'lanternsFirst', ledger: 'Vell\'s Lanterns reached the fouled line before the Tally. Someone told them where to go.' } },
    ],
  },
  leak: {
    title: 'The leak',
    text: (f) => {
      const knew = f.motherSpared
        ? 'how the Chalk Mother died, since no one has found her body'
        : f.tookBribe
          ? 'what became of Coyle\'s untithed barrels'
          : 'which road the Tally means to take down to the Spasm';
      if (!f.brannocJoined)
        return [
          `At the gate an inquisitor stops you and asks, pleasantly, ${knew}. Only the company knew that.`,
          'It takes two nights to find him: a Lantern drinking at the gate tavern on Ser Odile\'s money, buying rounds for anyone who has marched with the Tally.',
        ];
      return [
        `At the gate an inquisitor stops you and asks, pleasantly, ${knew}. Only the company knew that. Someone is talking to the Lanterns, and the Lanterns talk to the Church.`,
        'You go back over everything since Brannoc came.',
      ];
    },
    clues: (f) =>
      f.brannocJoined
        ? [
            'The Lanterns were at the fouled line before the Church had even posted the contract.',
            'The hirelings on the Lantern road broke the moment the fight turned, as if told not to try too hard.',
            f.clueWick ? 'In Brannoc\'s kit there is a fresh Lantern lamp-wick, the kind Odile issues each week.' : 'Brannoc writes letters, though he says he has no one left to write to.',
            f.ichorMissing ? 'The company\'s Ichor was short the night Tam went out, and Tam won\'t say where he goes.' : '',
            f.tamJoined && !f.tamDead && !f.ichorMissing ? 'Tam slips out after dark more nights than not, and won\'t say where he goes.' : '',
          ].filter(Boolean)
        : [],
    choices: [
      { label: 'Accuse Tam', when: (f) => !!f.tamJoined && !f.tamDead && !!f.brannocJoined, effect: { leave: 'tam', trust: { barons: -1 }, flag: 'accusedTam', ledger: 'The founder accuses Tam Coyle of selling the Tally\'s business. He was carrying Ichor to his cousin Wren. He goes home to his uncle and does not come back.' } },
      { label: 'Accuse Brannoc', when: (f) => !!f.brannocJoined && !f.brannocDead, effect: { flag: 'accusedBrannoc', ledger: 'The founder accuses Brannoc Reede. He doesn\'t deny it.' } },
      { label: 'Have the Lantern thrown out of the gate', when: (f) => !f.brannocJoined, effect: { flag: 'leakStopped', ledger: 'A Lantern spy is thrown out of Lantern Gate. Ser Odile sends her apologies, and doesn\'t mean them.' } },
      { label: 'Say nothing and watch', when: (f) => !!f.brannocJoined && !f.brannocDead, effect: { flag: 'leakIgnored', ledger: 'The founder says nothing, and watches the company more closely.' } },
    ],
  },
  brannocFate: {
    title: 'Brannoc',
    text: () => [
      '"She bought my paper back," Brannoc says. "One condition: tell her where the Tally goes until the first Tithe. I meant to stop before now." He doesn\'t ask for anything.',
      '"I never told her about your girl. She asked."',
    ],
    choices: [
      { label: 'Cast him out', effect: { leave: 'brannoc', flag: 'brannocCast', ledger: 'Brannoc Reede is cast out of the Tally. He goes back to Ser Odile, who now knows she was caught.' } },
      { label: 'Keep him, and feed Odile lies', note: 'Brannoc stays. Odile hears what you want her to.', effect: { flag: 'brannocTurned', ledger: 'Brannoc Reede stays with the Tally, and from now on tells Ser Odile what the founder wants her to hear.' } },
      { label: 'Hand him to the inquisitor', effect: { leave: 'brannoc', struck: true, trust: { church: 1 }, flag: 'brannocTaken', ledger: 'Brannoc Reede is handed to the Church\'s inquisitor. His debt goes back to the Church, and he goes with it.' } },
    ],
  },
  pennLedger: {
    title: 'Penn\'s ledger',
    clues: (f, v) => [
      f.sawCorrection ? `The day you signed, Penn scraped out a figure and wrote ${v.debt} over it.` : '',
      `Every job takes ${v.paid} marks off the debt, and the interest puts most of them back.`,
    ].filter(Boolean),
    text: (f, v) => [
      'With the Tithe settled, the Ledger shows the interest has already eaten more than the Tally has earned. No company could pay this. You go to Penn after dark.',
      `His own copy is in a locked drawer. On the night your mother died, the debt was ${v.trueDebt} marks. Every line after that is in his hand.`,
      ...(f.originServant ? ['"Your mother lit this lamp every night for nineteen years," he says, before anything else. "I liked her."'] : f.originRefinery ? ['"Your mother\'s hands were white to the wrist when she came to sign for the last loan," he says. "I gave it to her anyway. I gave everyone everything."'] : f.originOssuary ? ['"Your mother washed my brother when they brought him up out of the Wound," he says, before anything else. "She closed his eyes before I could get there. I never thanked her."'] : f.originBought ? ['"Your mother\'s buy-back is in the old books," he says, before anything else. "Forty marks, the year I came to the gate. The last one ever written. I wrote it."'] : []),
      '"Agnes has three years left," he says. "Every company I bind to a debt it can\'t pay takes a month off her service. Yours is the twentieth. I\'m sorry about your girl. I am."',
      'He tells you one more thing, because he owes you that much. A company that answers to no one can hold a Free Company charter, and the Church cannot call in a chartered company\'s people. Not its members. Not their children. With a charter, Ness walks out of the foundling house.',
      'A charter needs three seals. The first is the true paper: proof of what your mother really owed. It is in your hand.',
    ],
    choices: [
      { label: 'Expose him to the Church auditor', note: 'The true paper goes to the Church: you lose the first seal.', effect: { trust: { church: 1 }, flag: 'pennExposed', ledger: 'The founder hands Penn\'s true copy to the Church auditor. Penn is sent down the Wound; Agnes stays in service. The paper is the Church\'s now.' } },
      { label: 'Make him write the interest down', note: 'Interest is halved from now on. You keep the true paper: the first seal.', effect: { flag: 'pennRewrote', ledger: 'Penn rewrites the Tally\'s interest at half the rate. The founder keeps his true copy: the first seal toward a Free Company charter.' } },
      { label: 'Take the paper and leave him be', note: 'You keep the true paper: the first seal.', effect: { flag: 'pennSpared', ledger: 'The founder takes Penn\'s true copy and says nothing to anyone. Penn does not thank them. The paper is the first seal toward a Free Company charter.' } },
    ],
  },
  motherFate: {
    title: 'The Chalk Mother kneels',
    text: (f) => [
      'She is on her knees at the altar, chalk creeping up her throat, smiling at you. "You hear it too," she says. "The heart is slowing. We are only going ahead of everyone."',
      ...(f.originPilgrim ? ['She looks at your sleeve, where your mother\'s stitching still holds. "She mended my robe once," she says. "She would not take the chalk. I never held it against her."'] : []),
      ...(f.originChoir ? ['She hums a few notes. You know them: your mother sang them over the washing, and never said where she had learned them.'] : []),
      f.roadJoint ? 'The Church paid for her death. Ser Odile\'s people are still fighting on the west flank. No one is watching.' : 'The Church paid for her death. No one is watching.',
    ],
    choices: [
      { label: 'Kill her', effect: { trust: { pilgrims: -1 }, flag: 'motherKilled', ledger: 'The Chalk Mother dies at her altar by the Tally\'s hand.' } },
      { label: 'Let her walk into the deep Wound', note: 'The Church is told she is dead. One of her Pilgrims may follow you.', effect: { trust: { pilgrims: 2 }, flag: 'motherSpared', ledger: 'The Tally lets the Chalk Mother walk down into the deep Wound. The Church is told she is dead.' } },
    ],
  },
  actEnd: {
    title: 'The way down',
    text: (f, v) => [
      'When the Sleeper is still again, the Limb has split clean open. Below it, lamplight: the Church\'s refinery in the Gut, and the warrens of the people who live there.',
      f.roadSeizure
        ? 'Coyle\'s men saw the Tally ride in beside the inquisitor. They will remember it.'
        : f.roadFlight
          ? f.reportedCoyle
            ? 'Coyle has not forgotten who reported him to the Church. He also knows who pushed the cart.'
            : 'Coyle\'s men saw who stood with them on the Limb road. Some of them will remember.'
          : f.reportedCoyle
            ? 'Coyle lost his barrels, and his daughter\'s cure with them. He knows whose name to curse.'
            : f.tookBribe
              ? 'Coyle kept his barrels secret as long as he could. The Tally kept its word. That counts for something on the Limb.'
              : '',
      f.motherSpared ? 'Somewhere below, the Chalk Mother is still singing.' : 'The Pilgrims have a new leader now, and a reason to hate you.',
      f.tamJoined && !f.accusedTam && !f.tamDead ? 'Tam Coyle looks back at the Limb once, and doesn\'t again.' : '',
      f.brannocTurned ? 'Brannoc Reede keeps to the back of the line. Somewhere above, Ser Odile is reading his last letter, and believing it.' : '',
      f.pennExposed ? 'You have no paper now, only the Church\'s word.' : `In your coat, wrapped in oilcloth, is a debt of ${v.trueDebt} marks in Penn's hand.`,
      f.wrenSeized
        ? 'The inquisitors took Wren off the Limb road. No one at the gate will say where.'
        : f.roadFlight
          ? 'Wren rode out of the Limb in a handcart. The Church will want to know who pushed it.'
          : f.roadSeizure
            ? 'Coyle\'s barrels are in the Church\'s cellar now. Wren\'s cure stops at the end of the month.'
            : f.roadStayOut
              ? 'The Church took Coyle\'s barrels without you. Wren\'s cure stops at the end of the month.'
              : '',
      'Ness is at the foundling-house window as the Tally goes down. She does not wave. She is counting.',
      'The Church sends word: the Tally will go down into the Gut. The debt is not finished with you.',
    ].filter(Boolean),
    choices: [{ label: 'Close the Ledger on Act 1', effect: { ledger: 'End of Act 1. The Tally goes down into the Gut.', endsAct: true } }],
  },
};

/** A point where the road splits. The company takes exactly one road; the others happen without it. */
export interface Road {
  label: string;
  /** The battle on this road. A road without one is chosen with a button and costs no fight. */
  story?: StoryId;
  trust?: Partial<Record<Faction, number>>;
  flag: string;
  /** Ledger line when the company takes this road. */
  taken: string;
  /** Ledger line when the company takes another road. */
  notTaken: string;
  /** Flag set when the company takes another road. */
  notTakenFlag?: string;
}

export interface Branch {
  title: string;
  lead: string | ((f: Flags) => string);
  roads: Road[];
}

export const BRANCHES: Record<BranchId, Branch> = {
  morning: {
    title: 'Two contracts, one morning',
    lead: 'Two contracts are nailed to the gate on the same morning, and the Tally can only be in one place. Whatever you leave, someone else will take.',
    roads: [
      {
        label: 'Race the Lanterns to Rib Hollow',
        story: 'race',
        trust: { church: 1 },
        flag: 'roadRace',
        taken: 'The Tally takes the Church\'s Rib Hollow contract, and races Vell\'s Lanterns for it.',
        notTaken: 'Vell\'s Lanterns clear Rib Hollow for the Church, unopposed, and are paid in full.',
      },
      {
        label: 'Defend Coyle\'s holdfast',
        story: 'holdfast',
        trust: { barons: 1 },
        flag: 'roadHoldfast',
        taken: 'The Tally answers Baron Coyle\'s call: the Pilgrims are over his wall.',
        notTaken: 'Coyle\'s holdfast holds against the Pilgrims, barely. Vell\'s Lanterns were on the road below and lent a hand. Coyle owes Ser Odile now.',
        notTakenFlag: 'odileHelpedCoyle',
      },
    ],
  },
  barrels: {
    title: 'The Church comes for the barrels',
    lead: (f) =>
      `${f.reportedCoyle ? 'The Church has come for Coyle\'s untithed Ichor, as the Tally told it to.' : 'Word comes down from the gate: the Church knows about Coyle\'s untithed Ichor.'} An inquisitor is riding out with a writ for the barrels, and another for Wren, for the debt her cure has run up. Coyle sends a boy to ask for the Tally. So does the inquisitor.`,
    roads: [
      {
        label: 'Get Wren out of the Limb',
        story: 'flight',
        trust: { barons: 2, church: -2 },
        flag: 'roadFlight',
        taken: 'The Tally takes Wren Coyle and her father\'s last barrels down the Limb road, ahead of the Church.',
        notTaken: 'No one carries Wren out of the Limb.',
      },
      {
        label: 'Seize the barrels for the Church',
        story: 'seizure',
        trust: { church: 1, barons: -2 },
        flag: 'roadSeizure',
        taken: 'The Tally rides out with the inquisitor to seize Coyle\'s barrels.',
        notTaken: '',
      },
      {
        label: 'Stay out of it',
        trust: {},
        flag: 'roadStayOut',
        taken: 'The Tally stays out of it. The Church takes Coyle\'s barrels, and Wren\'s cure stops at the end of the month.',
        notTaken: '',
      },
    ],
  },
  shrineWay: {
    title: 'The way to the Mother',
    lead: 'The Chalk Mother\'s shrine lies below the tapping lines, past the gallery of the Quieted. There are three ways down, and three people who want to choose for you.',
    roads: [
      {
        label: 'Down the tapping lines, with Coyle\'s guides',
        story: 'lines',
        trust: { barons: 1 },
        flag: 'roadLines',
        taken: 'Coyle sends two of his men to guide the Tally down the tapping lines.',
        notTaken: 'Coyle\'s guides wait at the top of the lines until dark, then go home.',
      },
      {
        label: 'Ser Odile\'s truce: a joint assault',
        story: 'joint',
        trust: { church: 1 },
        flag: 'roadJoint',
        taken: 'The Tally takes Ser Odile\'s truce: the Lanterns take the west flank, the Tally the east, and the pay is split.',
        notTaken: 'Ser Odile goes down to the shrine with her own people, and does not wait for an answer.',
      },
      {
        label: 'The deep path, through the Quieted',
        story: 'deep',
        trust: { pilgrims: 1 },
        flag: 'roadDeep',
        taken: 'The Tally takes the deep path, through the gallery where the Pilgrims keep their Quieted.',
        notTaken: 'No one takes the deep path. The Quieted keep their gallery.',
      },
    ],
  },
};

/** The kinds of side work posted at Lantern Gate. Each giver posts the kinds it would want done. */
export type JobKind = 'cull' | 'seal' | 'hold' | 'salvage';

export const JOBS: Record<'church' | 'barons', { kind: JobKind; titles: string[] }[]> = {
  church: [
    { kind: 'cull', titles: ['Clear the shrine squatters', 'Burn out a Pilgrim nest', 'Clean out a tapping gallery'] },
    { kind: 'seal', titles: ['Purge a fouled tapping line', 'Stop a seep under the Rib Quarter', 'Close the Pilgrims\' tap'] },
    { kind: 'hold', titles: ['Keep the ward lamps lit', 'Hold the chapel stair', 'Stand watch over a Quieting ward'] },
  ],
  barons: [
    { kind: 'cull', titles: ['Break a rival\'s tappers', 'Run off claim-jumpers', 'Clear a squatted ledge'] },
    { kind: 'hold', titles: ['Hold Coyle\'s ledge', 'Guard the night barrels', 'Keep the hoist running'] },
    { kind: 'salvage', titles: ['Bring up a fallen cart\'s barrels', 'Salvage a collapsed tapping', 'Recover a rival\'s stash'] },
  ],
};

/** What each kind of job asks, as the briefing says it. `{n}` is the number of valves, barrels or rounds. */
export const JOB_GOALS: Record<JobKind, string> = {
  cull: 'Kill every enemy.',
  seal: 'Shut both valves: move a squad member onto each gold wheel. If an enemy stands on one, shove or hook it off. Killing every enemy doesn\'t win it.',
  hold: 'Hold out until round {n} ends. Enemies keep coming out of the Wound; staying alive is the job.',
  salvage: 'Bring out the {n} Ichor barrels: step onto a barrel to take it. Each one taken pays 1 Ichor. The ground here is rotten and the Spasm comes every other round; it swallows any barrel on ground that gives way, and if every barrel is lost the job fails.',
};

/**
 * The Tithe at Lantern Gate: Penn collects it in person. `amount` is what is owed now, `doubled` whether it is
 * the doubled Tithe of one deferred before.
 */
export const TITHE_SCENE = {
  title: 'The Tithe',
  text: (amount: number, doubled: boolean): string[] => [
    `Brother Penn sets the Church's book on the gate-post and opens it at the Tally's page. He does not look up. "${doubled ? 'Doubled, as was written. ' : ''}${amount} Ichor," he says. "Or one of yours, for Church service. Those are the ways it can be paid."`,
    'Behind him the collector\'s men wait with the cart. Across the square, Ness is at the foundling-house window.',
  ],
  ichor: 'Pay in Ichor',
  ichorNote: (amount: number, have: number): string =>
    have >= amount ? `${amount} Ichor from the stock: ${have} → ${have - amount}.` : `The company holds ${have} Ichor. It is not enough.`,
  defer: 'Ask Penn to write it down against you',
  deferNote: (next: number, battles: number): string =>
    `The next Tithe is doubled, to ${next}. An inquisitor follows the Tally into the next ${battles} battles. The Church will remember. Only once.`,
  blood: 'Pay in blood',
  bloodNote: 'The one you give goes into Church service and is not seen again. The Church will not take the Faithless, or a Grave-robber.',
  confirm: (name: string): string => `Give ${name} to the Church? Penn writes the name in the book. This can't be undone.`,
  orphan: (names: string): string => `${names} will watch them go.`,
};

/** The page that closes Act 1 (and the one for a company that fell): headings, and what comes next. */
export const ACT_END = {
  kicker: 'End of Act 1',
  title: 'The Debt',
  lostKicker: 'The end',
  lostTitle: 'The Tally is gone',
  company: 'The Tally at the end of the Limb',
  gone: 'Those the Limb kept',
  noneGone: 'No one was lost. On the Limb, that is rarer than a paid debt.',
  next: {
    title: 'Act 2: The Lie',
    text: 'Down in the Gut, the Church keeps its refinery, its lamplight and its secrets. The Tally goes down with a debt that cannot be paid and a daughter still held at the gate. Act 2 comes in a later build.',
  },
};

// ---- Gate events ------------------------------------------------------------
// Small things that happen at Lantern Gate between contracts: now and then on coming back from a battle, each at
// most once a run. One choice, a small cost or a small help. `{who}` is the member it happens to, `{first}` the
// founder's first name.

export type GateEventId = 'debtor' | 'brawl' | 'audit' | 'widow' | 'cistern' | 'apprentice' | 'runner' | 'loudNight';

/** What a gate event can look at, to decide whether it happens and who to. */
export interface GateView {
  flags: Record<string, boolean>;
  ichor: number;
  debt: number;
  background?: BackgroundId;
  members: { id: number; name: string; hp: number; maxHp: number; dread: number; quieting: number }[];
}

export interface GateEffect {
  /** Ichor gained (or, negative, paid). A choice the company can't pay for is shown but can't be taken. */
  ichor?: number;
  /** Marks added to (or taken off) the debt. */
  debt?: number;
  trust?: Partial<Record<Faction, number>>;
  /** Dread for every member (negative steadies them). */
  dread?: number;
  /** Dread for the member it happens to, on top. */
  whoDread?: number;
  /** HP the member it happens to loses; never below 1. */
  whoHurt?: number;
  /** Quieting taken off the member it happens to. */
  whoCalm?: number;
  /** Everyone back to full HP. */
  heal?: boolean;
  /** A keepsake for the next recruit to carry (+max HP, like the dead's). */
  relic?: string;
  /** The Ledger line. */
  ledger: string;
}

export interface GateEvent {
  title: string;
  /** Whether it can happen now. */
  when?: (v: GateView) => boolean;
  /** Who it happens to: anyone, the most Quieted, or the most hurt. None: it happens to the company. */
  who?: 'anyone' | 'quietest' | 'hurt';
  text: string[];
  choices: { label: string; effect: GateEffect; when?: (v: GateView) => boolean }[];
}

export const GATE_EVENTS: Record<GateEventId, GateEvent> = {
  debtor: {
    title: 'A man at the gate',
    text: [
      'A man waits by the Tally\'s door with his hat in both hands. Aldo Prentice: his company went down at the Bleeding Steps, and he is the only one who came back up.',
      'The Church has put the whole of their debt on him. He doesn\'t ask to sign. He asks for enough Ichor to see a physician about his hands, which shake.',
    ],
    choices: [
      { label: 'Give him 2 Ichor', effect: { ichor: -2, dread: -1, ledger: 'The Tally gave 2 Ichor to Aldo Prentice, last of a fallen company. No one said much about it. Everyone slept better.' } },
      { label: 'Send him to the Church\'s alms-house', effect: { trust: { church: 1 }, ledger: 'The Tally sent Aldo Prentice to the Church\'s alms-house. The Church thanked the company for its obedience.' } },
      { label: 'Turn him away', effect: { whoDread: 1, ledger: 'The Tally turned Aldo Prentice away. {who} watched him go.' } },
    ],
    who: 'anyone',
  },
  brawl: {
    title: 'A fight in the Rib Quarter',
    who: 'anyone',
    text: [
      'Word comes up from the Rib Quarter before dawn: {who} got into it with two of Vell\'s Lanterns over a spilled cup, and Baron Coyle\'s watch has them in the lock-up.',
      'The watch will let {who} go for a fine. Or they can sit there until the next contract. Or the Tally can go down and make a point.',
    ],
    choices: [
      { label: 'Pay the fine (3 Ichor)', effect: { ichor: -3, ledger: 'The Tally paid the Baron\'s watch 3 Ichor for {who}, after a fight with Vell\'s Lanterns.' } },
      { label: 'Leave {who} in the lock-up', effect: { whoDread: 2, trust: { barons: 1 }, ledger: '{who} spent two nights in Baron Coyle\'s lock-up. The watch noted the Tally kept to the Baron\'s law.' } },
      { label: 'Go down and get {who} out', effect: { whoHurt: 2, dread: -1, trust: { barons: -1 }, ledger: 'The Tally went down to the Rib Quarter and took {who} back from the watch. It cost some blood. The company held its head higher after.' } },
    ],
  },
  audit: {
    title: 'A Church audit',
    when: (v) => v.debt > 0,
    text: [
      'An auditor of the Church sits at the Tally\'s table with three ledgers and a sand-glass. He is checking the company\'s accounts against the Church\'s, as the contract allows, at the company\'s expense.',
      'He is finding errors. Every one of them is in the Church\'s favour.',
    ],
    choices: [
      { label: 'Let him correct the books', effect: { debt: 15, trust: { church: 1 }, ledger: 'A Church auditor found errors in the Tally\'s books and corrected them: 15 marks on the debt. He praised the company\'s co-operation.' } },
      { label: 'Ease his hand (3 Ichor)', effect: { ichor: -3, ledger: 'A Church auditor went over the Tally\'s books and found them in order, after 3 Ichor changed hands.' } },
      { label: 'Check his sums against yours', when: (v) => v.background === 'clerk', effect: { debt: -10, trust: { church: -1 }, ledger: '{first} went through the auditor\'s sums line by line and found his errors instead: 10 marks off the debt. He left without his sand-glass.' } },
    ],
  },
  widow: {
    title: 'A widow with something to sell',
    when: (v) => v.ichor >= 1,
    text: [
      'A tapper\'s widow comes to the gate with her husband\'s hook wrapped in sacking. He tapped the Ledges for twenty years and fell on his last morning there.',
      'She wants 2 Ichor for it. Whoever carries a dead man\'s tool, the tappers say, carries a little of his luck.',
    ],
    choices: [
      { label: 'Buy the hook (2 Ichor)', effect: { ichor: -2, relic: 'Tapping hook of a Ledges man', ledger: 'The Tally bought a dead tapper\'s hook from his widow for 2 Ichor. The next to sign will carry it.' } },
      { label: 'Give her 1 Ichor, and let her keep it', effect: { ichor: -1, trust: { barons: 1 }, ledger: 'The Tally gave a tapper\'s widow 1 Ichor and let her keep her husband\'s hook. The Ledges heard about it.' } },
      { label: 'Send her on', effect: { ledger: 'A tapper\'s widow tried to sell the Tally her husband\'s hook. The company sent her on.' } },
    ],
  },
  cistern: {
    title: 'Pilgrims at the cistern',
    who: 'quietest',
    when: (v) => v.members.some((m) => m.quieting > 0),
    text: [
      'Two Quiet Pilgrims sit by the gate cistern with their bowls of chalk-water. They watch {who} the way a mother watches a child with a fever.',
      '"We can take a little of the weight," one says. "Only a little. Only if you want it." The Church\'s men at the gate are watching too.',
    ],
    choices: [
      { label: 'Let them ease {who}', effect: { whoCalm: 1, trust: { pilgrims: 1, church: -1 }, ledger: 'Quiet Pilgrims at the cistern took some of the chalk from {who}, and the Church\'s men saw it.' } },
      { label: 'Report them to the Church', effect: { trust: { church: 1, pilgrims: -1 }, ledger: 'The Tally reported two Quiet Pilgrims at the gate cistern. They were gone by evening, and not by the road.' } },
      { label: 'Walk past', effect: { ledger: 'Quiet Pilgrims offered to ease {who}\'s chalk. The Tally walked past.' } },
    ],
  },
  apprentice: {
    title: 'A physician\'s apprentice',
    when: (v) => v.members.some((m) => m.hp < m.maxHp),
    who: 'hurt',
    text: [
      'A physician\'s apprentice, not yet sworn to the Church, has been seeing to debtors on the quiet for half the price. She looks at {who}\'s wounds and clicks her tongue.',
      '"Two Ichor for the lot of you. Don\'t tell my master."',
    ],
    choices: [
      { label: 'Pay her (2 Ichor)', effect: { ichor: -2, heal: true, ledger: 'A physician\'s apprentice patched up the whole Tally for 2 Ichor, on the quiet.' } },
      { label: 'Thank her, and say no', effect: { ledger: 'A physician\'s apprentice offered the Tally cheap care. The company said no.' } },
    ],
  },
  runner: {
    title: 'The collector\'s runner',
    when: (v) => v.debt > 0 && v.ichor >= 5,
    text: [
      'The Tithe-collector\'s runner, a boy of twelve with a slate, says his master will take Ichor against the debt today at a better rate than the books allow. Today only.',
      'It is likely true. It is also likely that the collector keeps the difference.',
    ],
    choices: [
      { label: 'Pay 5 Ichor against the debt', effect: { ichor: -5, debt: -20, ledger: 'The Tally paid 5 Ichor to the Tithe-collector\'s runner: 20 marks off the debt, on a slate.' } },
      { label: 'Send the boy away', effect: { ledger: 'The Tithe-collector\'s runner offered a better rate on the debt. The Tally sent him away.' } },
    ],
  },
  loudNight: {
    title: 'A loud night',
    text: [
      'The Sleeper\'s heart beats loud tonight, loud enough to shake the cups on the table. No one at the gate sleeps. The old hands say it is nothing. The old hands say it every time.',
    ],
    choices: [
      { label: 'Buy the company a round (1 Ichor)', when: (v) => v.ichor >= 1, effect: { ichor: -1, ledger: 'A loud night at the gate. The Tally drank through it on 1 Ichor\'s worth of spirit.' } },
      { label: 'Sit it out', effect: { dread: 1, ledger: 'A loud night at the gate. The Tally sat it out, and no one slept.' } },
    ],
  },
};
