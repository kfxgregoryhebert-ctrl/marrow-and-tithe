// Act 1, "The Debt": the order of beats, the story battles and the choices, from the Story Outline.
// Words live here so writers can change them without touching the rules in campaign.ts.
import type { EnemyKind, NeutralKind, Objective } from './types';

export type Faction = 'church' | 'barons' | 'pilgrims' | 'gutter';

export type StoryId = 'ledges' | 'race' | 'mother' | 'spasm';
export type EventId = 'arrival' | 'skim' | 'motherFate' | 'actEnd';

export type Step = { kind: 'event'; id: EventId } | { kind: 'story'; id: StoryId } | { kind: 'optional' } | { kind: 'tithe' };

/** Act 1 in order. The optional contract pair can be skipped. */
export const ACT_1: Step[] = [
  { kind: 'event', id: 'arrival' },
  { kind: 'story', id: 'ledges' },
  { kind: 'story', id: 'race' },
  { kind: 'event', id: 'skim' },
  { kind: 'optional' },
  { kind: 'story', id: 'mother' },
  { kind: 'event', id: 'motherFate' },
  { kind: 'tithe' },
  { kind: 'story', id: 'spasm' },
  { kind: 'event', id: 'actEnd' },
];

export interface StoryBattle {
  title: string;
  giver: Faction;
  mapId: string;
  intro: string;
  /** Shown on the contract card: what wins this battle. */
  goal: string;
  enemies: EnemyKind[];
  /** People to protect, at fixed tiles. Each one lost costs 1 Ichor of the pay. */
  neutrals?: { kind: NeutralKind; x: number; y: number; name: string }[];
  spawnRounds: number[];
  spawnKinds: EnemyKind[];
  objective: Objective;
  spasmInterval?: number;
  reward: number;
  /** Win within this many rounds for the bonus (the Lantern race). */
  par?: number;
  parBonus?: number;
}

export const STORY: Record<StoryId, StoryBattle> = {
  ledges: {
    title: 'The first contract',
    giver: 'church',
    mapId: 'tapping-ledges',
    intro: 'Pilgrims have taken Baron Coyle\'s tapping ledges and are singing the tappers Quiet. The Church wants them gone before the next harvest.',
    goal: 'Kill every enemy. Keep Coyle\'s two tappers alive: each one lost costs 1 Ichor of the pay. Your squad can walk past them, or trade places with one standing beside you.',
    enemies: ['husk', 'husk', 'husk', 'chanter', 'penitent'],
    neutrals: [
      { kind: 'tapper', x: 1, y: 4, name: 'Old Abner' },
      { kind: 'tapper', x: 6, y: 4, name: 'Tam Coyle, the Baron\'s nephew' },
    ],
    spawnRounds: [2, 4],
    spawnKinds: ['husk', 'chanter'],
    objective: { type: 'rout' },
    reward: 2,
  },
  race: {
    title: 'The race for the shrine',
    giver: 'church',
    mapId: 'rib-hollow',
    intro: 'Vell\'s Lanterns hold the same contract: whoever clears the Pilgrims from the Rib Hollow first is paid in full. Ser Odile Vell wishes you luck, and means it.',
    goal: 'Kill every enemy. Win within 6 rounds to beat the Lanterns for +1 Ichor.',
    enemies: ['husk', 'husk', 'chanter', 'chanter', 'spitter', 'penitent'],
    spawnRounds: [3],
    spawnKinds: ['husk', 'chanter'],
    objective: { type: 'rout' },
    reward: 2,
    par: 6,
    parBonus: 1,
  },
  mother: {
    title: 'The Chalk Mother',
    giver: 'church',
    mapId: 'pilgrim-shrine',
    intro: 'The Pilgrims\' leader in the Wound is spreading the Quieting through the tapping lines. The Church wants her stopped. She is waiting at her altar, and she is not afraid.',
    goal: 'Bring down the Chalk Mother. Her followers scatter when she falls.',
    enemies: ['chalkMother', 'chanter', 'chanter', 'penitent', 'husk'],
    spawnRounds: [2, 4],
    spawnKinds: ['chanter', 'penitent'],
    objective: { type: 'boss' },
    reward: 2,
  },
  spasm: {
    title: 'The great Spasm',
    giver: 'church',
    mapId: 'spasm-split',
    intro: 'The Sleeper convulses as it has not in forty years. The Limb is splitting open, Coyle\'s men are fleeing through you, and the only way out is down.',
    goal: 'Survive 5 rounds. The ground gives way every 2 rounds.',
    enemies: ['pikeman', 'pikeman', 'husk', 'husk', 'inquisitor'],
    spawnRounds: [2, 3, 4],
    spawnKinds: ['husk', 'pikeman'],
    objective: { type: 'survive', rounds: 5 },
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
}

export interface StoryEvent {
  title: string;
  /** Paragraphs. A function receives the company's flags so text can follow earlier choices. */
  text: (flags: Record<string, boolean>) => string[];
  choices: { label: string; effect: ChoiceEffect }[];
}

export const EVENTS: Record<EventId, StoryEvent> = {
  arrival: {
    title: 'Lantern Gate',
    text: () => [
      'At the mouth of the Long Wound the Church keeps its Tithe-house, lit day and night with ichor lamps. Your family owes 300 marks. The clerk does not look up.',
      'There is a way to keep your children out of Church service: sign the debt over to a company, and pay it in labour. Dangerous work, in the wounds no one else will take.',
    ],
    choices: [{ label: 'Sign the Ledger and found the Tally', effect: { ledger: 'The Tally takes its first contract from the Church: clear the Pilgrims from Coyle\'s ledges.' } }],
  },
  skim: {
    title: 'Coyle\'s barrels',
    text: () => [
      'Behind the tapping ledges you find barrels of ichor with no Church seal: untithed, hidden, worth a fortune. Baron Harrow Coyle finds you finding them.',
      'He offers you a share to keep quiet. When you press him, he says it is not for him. His daughter Wren is Quieting, and the Church\'s physicians want ichor for every month they hold it back.',
    ],
    choices: [
      { label: 'Report him to the Church', effect: { trust: { church: 1, barons: -1 }, flag: 'reportedCoyle', ledger: 'The Tally reports Baron Coyle\'s untithed barrels to the Church.' } },
      { label: 'Take his share and say nothing (+2 Ichor)', effect: { trust: { barons: 1, church: -1 }, ichor: 2, flag: 'tookBribe', ledger: 'The Tally takes Coyle\'s share and keeps his secret.' } },
    ],
  },
  motherFate: {
    title: 'The Chalk Mother kneels',
    text: () => [
      'She is on her knees at the altar, chalk creeping up her throat, smiling at you. "You hear it too," she says. "The heart is slowing. We are only going ahead of everyone."',
      'The Church paid for her death. No one is watching.',
    ],
    choices: [
      { label: 'Kill her', effect: { trust: { pilgrims: -1 }, flag: 'motherKilled', ledger: 'The Chalk Mother dies at her altar by the Tally\'s hand.' } },
      { label: 'Let her walk into the deep Wound', effect: { trust: { pilgrims: 2 }, flag: 'motherSpared', ledger: 'The Tally lets the Chalk Mother walk down into the deep Wound. The Church is told she is dead.' } },
    ],
  },
  actEnd: {
    title: 'The way down',
    text: (f) => [
      'When the Sleeper is still again, the Limb has split clean open. Below it, lamplight: the Church\'s refinery in the Gut, and the warrens of the people who live there.',
      f.tookBribe ? 'Coyle\'s men saw who stood with them on the ledges. Some of them will remember.' : f.reportedCoyle ? 'Coyle lost his barrels, and his daughter\'s cure with them. He knows whose name to curse.' : '',
      f.motherSpared ? 'Somewhere below, the Chalk Mother is still singing.' : 'The Pilgrims have a new leader now, and a reason to hate you.',
      'The Church sends word: the Tally will go down into the Gut. The debt is not finished with you.',
    ].filter(Boolean),
    choices: [{ label: 'Close the Ledger on Act 1', effect: { ledger: 'End of Act 1. The Tally goes down into the Gut.', endsAct: true } }],
  },
};

export const OPTIONAL_TITLES: Record<'church' | 'barons', string[]> = {
  church: ['Escort the Tithe-cart', 'Purge a fouled tapping line', 'Clear the shrine squatters'],
  barons: ['Hold Coyle\'s ledge', 'Break a rival\'s tappers', 'Guard the night barrels'],
};
