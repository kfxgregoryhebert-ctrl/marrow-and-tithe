// The campaign layer: the company between battles. Pure TypeScript, like the rest of src/core.
// Numbers live in CAMPAIGN below and are recorded in the Combat Rules Sheet's campaign section.
import type { BattleOptions, Scenario } from './battle';
import { SQUAD } from './data';
import { MAPS, type BattleMap } from './scenarios';
import type { BattleState, EnemyKind, SquadKind } from './types';

export const CAMPAIGN = {
  startingIchor: 5,
  startingDebt: 300,
  /** Most Ichor a squad can carry into one battle. */
  battleIchor: 5,
  contractsPerTithe: 3,
  firstTithe: 6,
  titheIncrease: 2,
  /** Ichor paid per contract, inclusive range. */
  rewardMin: 1,
  rewardMax: 3,
  /** Interest added to the debt at every Tithe, as a fraction. */
  debtInterest: 0.15,
  debtPaidPerContract: 20,
  restHealFraction: 0.5,
  restDreadRecovery: 1,
  tonicCost: 1,
  recruitCost: 2,
  relicHp: 2,
  shadowBattles: 2,
  /** Contracts in this build before the end-of-build screen. */
  buildLength: 6,
  rosterSize: 3,
} as const;

export type Faction = 'church' | 'barons' | 'pilgrims' | 'gutter';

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
}

export interface Contract {
  id: number;
  title: string;
  giver: Faction;
  mapId: string;
  enemies: EnemyKind[];
  reward: number;
  spawnRounds: number[];
}

export interface LedgerEntry {
  day: number;
  text: string;
  /** A struck-through line: the dead and the taken. */
  struck?: boolean;
}

export type CampaignPhase = 'gate' | 'battle' | 'over' | 'complete';

export interface CampaignState {
  day: number;
  contractsDone: number;
  ichor: number;
  debt: number;
  titheAmount: number;
  titheDue: boolean;
  deferUsed: boolean;
  /** Next Tithe is doubled because the last one was deferred. */
  titheDoubled: boolean;
  /** Battles left in which an inquisitor shadows the company. */
  shadowed: number;
  trust: Record<Faction, number>;
  members: Member[];
  /** Relics waiting for a bearer: each is a fallen member's keepsake. */
  relics: string[];
  offers: Contract[];
  active: Contract | null;
  ledger: LedgerEntry[];
  phase: CampaignPhase;
  rng: number;
  nextId: number;
}

// ---- Randomness ------------------------------------------------------------

export function rand(c: CampaignState): number {
  c.rng = (c.rng * 16807) % 2147483647;
  return (c.rng - 1) / 2147483646;
}

const pick = <T>(c: CampaignState, list: readonly T[]): T => list[Math.floor(rand(c) * list.length)];

// ---- Names and words -------------------------------------------------------

const FIRST = ['Aldo', 'Maren', 'Tobin', 'Wick', 'Hester', 'Corin', 'Edda', 'Garret', 'Ysolde', 'Brannoc', 'Sabe', 'Ottilie', 'Fen', 'Ruth', 'Ansel', 'Mab'];
const LAST = ['Rusk', 'Coll', 'Hale', 'Marrowby', 'Thorne', 'Pell', 'Ashdown', 'Crane', 'Voss', 'Tallow', 'Grieve', 'Stroud', 'Lark', 'Duncombe'];
const KEEPSAKES: Record<SquadKind, string[]> = {
  warden: ['cracked buckler', 'knucklebone charm', 'dented helm'],
  leech: ['glass lancet', 'bloodied apron', 'leech jar'],
  tithe: ['ledger hook', 'rusted chain link', 'tally stick'],
};

const CONTRACTS: Record<Faction, string[]> = {
  church: ['Clear the shrine squatters', 'Escort the Tithe-cart', 'Purge a fouled tapping line'],
  barons: ['Hold Coyle\'s ledge', 'Break a rival\'s tappers', 'Guard the night barrels'],
  pilgrims: ['Carry the Quiet down', 'Keep the chanters safe'],
  gutter: ['Open a way below', 'Bring back the lost'],
};

const TRUST_WORDS: Record<'church' | 'barons', string[]> = {
  // Index 0 is trust −3, index 6 is +3. Church lines from the Story Outline.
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
};

export function trustWords(c: CampaignState, f: 'church' | 'barons'): string {
  return TRUST_WORDS[f][Math.max(-3, Math.min(3, c.trust[f])) + 3];
}

export const FACTION_NAMES: Record<Faction, string> = { church: 'Church of the Marrow', barons: 'Hollow Barons', pilgrims: 'Quiet Pilgrims', gutter: 'Gutter Folk' };

// ---- Set-up ----------------------------------------------------------------

function newMember(c: CampaignState, kind: SquadKind): Member {
  const hp = SQUAD[kind].hp;
  const m: Member = { id: c.nextId++, name: `${pick(c, FIRST)} ${pick(c, LAST)}`, kind, hp, maxHp: hp, dread: 0, quieting: 0, relic: null, battles: 0 };
  const relic = c.relics.shift();
  if (relic) {
    m.relic = relic;
    m.maxHp += CAMPAIGN.relicHp;
    m.hp += CAMPAIGN.relicHp;
  }
  return m;
}

function log(c: CampaignState, text: string, struck = false) {
  c.ledger.unshift({ day: c.day, text, struck });
}

export function newCampaign(seed: number): CampaignState {
  const c: CampaignState = {
    day: 1,
    contractsDone: 0,
    ichor: CAMPAIGN.startingIchor,
    debt: CAMPAIGN.startingDebt,
    titheAmount: CAMPAIGN.firstTithe,
    titheDue: false,
    deferUsed: false,
    titheDoubled: false,
    shadowed: 0,
    trust: { church: 0, barons: 0, pilgrims: 0, gutter: 0 },
    members: [],
    relics: [],
    offers: [],
    active: null,
    ledger: [],
    phase: 'gate',
    rng: (Math.abs(Math.floor(seed)) % 2147483646) + 1,
    nextId: 1,
  };
  for (const kind of ['warden', 'leech', 'tithe'] as SquadKind[]) c.members.push(newMember(c, kind));
  log(c, `The founder signs the family debt of ${CAMPAIGN.startingDebt} marks over to the Tally. The Church accepts it in labour.`);
  makeOffers(c);
  return c;
}

/** Two contracts from rival factions. Difficulty grows with each contract completed. */
export function makeOffers(c: CampaignState): void {
  const givers: [Faction, Faction] = ['church', 'barons'];
  c.offers = givers.map((giver) => {
    const n = c.contractsDone;
    const count = 4 + Math.floor((n + 1) / 2);
    const pool: EnemyKind[] = n < 1 ? ['husk', 'husk', 'spitter', 'penitent'] : ['husk', 'husk', 'spitter', 'penitent', 'inquisitor'];
    const enemies = Array.from({ length: count }, () => pick(c, pool));
    return {
      id: c.nextId++,
      title: pick(c, CONTRACTS[giver]),
      giver,
      mapId: pick(c, MAPS).id,
      enemies,
      reward: CAMPAIGN.rewardMin + Math.floor(rand(c) * (CAMPAIGN.rewardMax - CAMPAIGN.rewardMin + 1)),
      spawnRounds: n >= 4 ? [2, 4, 6] : [2, 4],
    };
  });
}

// ---- Between battles -------------------------------------------------------

export function tithe(c: CampaignState): number {
  return c.titheDoubled ? c.titheAmount * 2 : c.titheAmount;
}

export function canTakeContract(c: CampaignState): boolean {
  return c.phase === 'gate' && !c.titheDue && c.members.length > 0;
}

/** Drink an Ichor tonic: full heal, but +1 Quieting. At the maximum the member goes Quiet. */
export function tonic(c: CampaignState, memberId: number): boolean {
  const m = c.members.find((x) => x.id === memberId);
  if (!m || c.ichor < CAMPAIGN.tonicCost || m.hp >= m.maxHp) return false;
  c.ichor -= CAMPAIGN.tonicCost;
  m.hp = m.maxHp;
  m.quieting++;
  if (m.quieting >= 4) {
    loseMember(c, m, `${m.name} drank one tonic too many and went Quiet at Lantern Gate.`);
  } else log(c, `${m.name} drinks an Ichor tonic and is whole again.`);
  checkComplete(c);
  return true;
}

export function recruit(c: CampaignState, kind: SquadKind): boolean {
  if (c.members.length >= CAMPAIGN.rosterSize || c.ichor < CAMPAIGN.recruitCost) return false;
  c.ichor -= CAMPAIGN.recruitCost;
  const m = newMember(c, kind);
  c.members.push(m);
  log(c, `${m.name} signs the Ledger as a ${SQUAD[kind].name}${m.relic ? `, carrying the ${m.relic}` : ''}.`);
  return true;
}

function loseMember(c: CampaignState, m: Member, text: string, keepsake = true) {
  c.members = c.members.filter((x) => x.id !== m.id);
  log(c, text, true);
  if (keepsake) {
    const relic = `${pick(c, KEEPSAKES[m.kind])} of ${m.name}`;
    c.relics.push(relic);
    log(c, `The ${relic} is kept for whoever signs next.`);
  }
}

// ---- The Tithe -------------------------------------------------------------

export function payTitheIchor(c: CampaignState): boolean {
  const amount = tithe(c);
  if (!c.titheDue || c.ichor < amount) return false;
  c.ichor -= amount;
  closeTithe(c, `The Tithe is paid: ${amount} Ichor to the Church.`);
  return true;
}

export function payTitheBlood(c: CampaignState, memberId: number): boolean {
  const m = c.members.find((x) => x.id === memberId);
  if (!c.titheDue || !m) return false;
  c.members = c.members.filter((x) => x.id !== m.id);
  log(c, `${m.name} is taken into Church service in payment of the Tithe.`, true);
  c.trust.church = Math.min(3, c.trust.church + 1);
  closeTithe(c, 'The Tithe is paid in blood.');
  return true;
}

export function deferTithe(c: CampaignState): boolean {
  if (!c.titheDue || c.deferUsed) return false;
  c.deferUsed = true;
  c.titheDue = false;
  c.titheDoubled = true;
  c.shadowed = CAMPAIGN.shadowBattles;
  c.trust.church = Math.max(-3, c.trust.church - 1);
  log(c, 'The Tithe is deferred. It will be doubled, and an inquisitor now follows the Tally.');
  return true;
}

function closeTithe(c: CampaignState, text: string) {
  c.titheDue = false;
  c.titheDoubled = false;
  const interest = Math.round(c.debt * CAMPAIGN.debtInterest);
  c.debt += interest;
  c.titheAmount += CAMPAIGN.titheIncrease;
  log(c, `${text} The Church adds ${interest} marks of interest. The debt stands at ${c.debt}.`);
  checkComplete(c);
}

// ---- Battles ---------------------------------------------------------------

/** Turn a contract into a battle: scenario, the squad's condition, and the Ichor it carries. */
export function battleFor(c: CampaignState, contract: Contract): { scenario: Scenario; options: BattleOptions } {
  const map: BattleMap = MAPS.find((m) => m.id === contract.mapId) ?? MAPS[0];
  const members = c.members.slice(0, map.squad.length);
  const enemies = [...contract.enemies];
  if (c.shadowed > 0) enemies.push('inquisitor');
  const slots: { x: number; y: number }[] = [];
  for (const y of map.enemyRows) for (let x = 0; x < map.map[y].length; x++) if (map.map[y][x] === '.') slots.push({ x, y });
  const placed = enemies.slice(0, slots.length).map((kind) => ({ kind, ...slots.splice(Math.floor(rand(c) * slots.length), 1)[0] }));
  return {
    scenario: {
      name: map.name,
      map: map.map,
      squad: members.map((m, i) => ({ kind: m.kind, ...map.squad[i] })),
      enemies: placed,
      spawnRounds: contract.spawnRounds,
    },
    options: {
      ichor: Math.min(c.ichor, CAMPAIGN.battleIchor),
      members: members.map((m) => ({ memberId: m.id, kind: m.kind, hp: m.hp, maxHp: m.maxHp, dread: m.dread, quieting: m.quieting })),
    },
  };
}

export function takeContract(c: CampaignState, contractId: number): { scenario: Scenario; options: BattleOptions; seed: number } | null {
  const contract = c.offers.find((o) => o.id === contractId);
  if (!contract || !canTakeContract(c)) return null;
  c.active = contract;
  c.phase = 'battle';
  const { scenario, options } = battleFor(c, contract);
  return { scenario, options, seed: Math.floor(rand(c) * 2147483646) + 1 };
}

/** Apply a finished battle to the company: losses, Ichor spent, rewards, rest, and the Tithe clock. */
export function finishBattle(c: CampaignState, b: BattleState): void {
  const contract = c.active;
  if (!contract) return;
  const brought = Math.min(c.ichor, CAMPAIGN.battleIchor);
  c.ichor -= brought - b.ichor;
  c.day += 2;

  for (const u of b.units) {
    if (u.side !== 'squad' || u.memberId === undefined) continue;
    const m = c.members.find((x) => x.id === u.memberId);
    if (!m) continue;
    m.battles++;
    if (u.dead) {
      const how = u.deathCause === 'fell' ? 'fell into the Wound' : u.deathCause === 'quiet' ? 'went Quiet' : 'was slain';
      loseMember(c, m, `${m.name} ${how} at ${contract.title.toLowerCase()}.`);
      continue;
    }
    m.hp = u.hp;
    m.dread = u.dread;
    m.quieting = u.quieting;
  }

  if (b.phase === 'lost' || !c.members.length) {
    c.phase = 'over';
    c.active = null;
    log(c, 'The Tally is gone. The debt passes to the next of kin.', true);
    return;
  }

  c.contractsDone++;
  c.ichor += contract.reward;
  c.debt = Math.max(0, c.debt - CAMPAIGN.debtPaidPerContract);
  c.trust[contract.giver] = Math.min(3, c.trust[contract.giver] + 1);
  if (c.shadowed > 0) c.shadowed--;
  log(c, `Contract done: ${contract.title.toLowerCase()} for the ${FACTION_NAMES[contract.giver]}. +${contract.reward} Ichor, ${CAMPAIGN.debtPaidPerContract} marks off the debt.`);

  for (const m of c.members) {
    m.hp = Math.min(m.maxHp, m.hp + Math.ceil(m.maxHp * CAMPAIGN.restHealFraction));
    m.dread = Math.max(0, m.dread - CAMPAIGN.restDreadRecovery);
  }

  c.active = null;
  c.phase = 'gate';
  if (c.contractsDone % CAMPAIGN.contractsPerTithe === 0) {
    c.titheDue = true;
    log(c, `The Tithe is due: ${tithe(c)} Ichor, or blood.`);
  } else checkComplete(c);
  makeOffers(c);
}

function checkComplete(c: CampaignState) {
  if (c.phase !== 'gate') return;
  if (!c.members.length && c.ichor < CAMPAIGN.recruitCost) {
    c.phase = 'over';
    log(c, 'No one is left to sign, and nothing is left to pay them with. The Tally is finished.', true);
  } else if (c.contractsDone >= CAMPAIGN.buildLength && !c.titheDue) c.phase = 'complete';
}

