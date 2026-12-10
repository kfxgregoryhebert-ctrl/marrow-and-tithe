import { RULES } from '../src/core/data';
import { ACT_1, STORY } from '../src/core/act1';
import { createBattle, endTurn } from '../src/core/battle';
import {
  CAMPAIGN,
  choose,
  currentEvent,
  currentStep,
  deferTithe,
  finishBattle,
  makeOffers,
  newCampaign,
  payTitheBlood,
  payTitheIchor,
  recruit,
  skipOptional,
  takeContract,
  tithe,
  tonic,
  fielded,
  toggleSquad,
  fillSquad,
  charterLines,
  nessLine,
  chooseRoad,
  storyDef,
  eventVars,
  type CampaignState,
} from '../src/core/campaign';
import type { BattleState } from '../src/core/types';

/** Start the first contract on offer and return its battle, as the game would. */
function startBattle(c: CampaignState): BattleState {
  const t = takeContract(c, c.offers[0].id)!;
  return createBattle(t.scenario, t.seed, t.options).state;
}

/** Win a battle instantly, in a given number of rounds. */
function win(b: BattleState, rounds = 3): BattleState {
  for (const u of b.units) if (u.side === 'enemy') u.dead = true;
  b.spawns = [];
  b.round = rounds;
  b.phase = 'won';
  return b;
}

/** Play forward until the given step kind is current: first choice in events, skip the optional pair, pay the Tithe. */
function advanceTo(c: CampaignState, kind: string, id?: string): void {
  for (let guard = 0; guard < 30; guard++) {
    const st = currentStep(c)!;
    if (st.kind === kind && (!id || ('id' in st && st.id === id))) return;
    if (st.kind === 'event') choose(c, st.id === 'origin' ? 1 : 0); // a refinery hand's child: no trust either way
    else if (st.kind === 'optional') skipOptional(c);
    else if (st.kind === 'tithe') {
      c.ichor += 20;
      payTitheIchor(c);
    } else finishBattle(c, win(startBattle(c)));
  }
  throw new Error(`never reached ${kind}`);
}

describe('the after-action report', () => {
  it('sets out the pay, the debt statement and the Ledger lines of the battle just fought', () => {
    const c = newCampaign(7);
    advanceTo(c, 'story', 'ledges');
    const b = startBattle(c);
    b.units.filter((u) => u.kind === 'tapper')[0].dead = true;
    const debt = c.debt;
    const ichor = c.ichor;
    finishBattle(c, win(b));
    const r = c.report!;
    expect(r.won).toBe(true);
    expect(r.pay).toEqual({ base: STORY.ledges.reward, bonus: 0, docked: CAMPAIGN.neutralLossPay, total: STORY.ledges.reward - CAMPAIGN.neutralLossPay });
    expect(r.debt.before).toBe(debt);
    expect(r.debt.paid).toBe(CAMPAIGN.debtPaidPerContract);
    expect(r.debt.interest).toBe(Math.round(debt * CAMPAIGN.battleInterest));
    expect(r.debt.after).toBe(debt - r.debt.paid + r.debt.interest);
    expect(r.debt.after).toBe(c.debt);
    expect([r.ichor.before, r.ichor.after]).toEqual([ichor, c.ichor]);
    expect(r.lost).toHaveLength(1);
    expect(r.lines.length).toBeGreaterThan(0);
    expect(r.back).toHaveLength(3);
  });

  it('the debt history starts at signing and follows every battle and Tithe', () => {
    const c = newCampaign(7);
    advanceTo(c, 'tithe');
    const h = c.debtHistory!;
    expect(h[0].why).toBe('Signed');
    expect(h[h.length - 1].debt).toBe(c.debt);
    const n = h.length;
    c.ichor += 20;
    payTitheIchor(c);
    expect(c.debtHistory!).toHaveLength(n + 1);
    expect(c.debtHistory![n].why).toBe('The Tithe');
  });

  it('the story can quote the interest rates the debt runs at', () => {
    const v = eventVars(newCampaign(7));
    expect(v.jobRate).toBe(Math.round(CAMPAIGN.battleInterest * 100));
    expect(v.titheRate).toBe(Math.round(CAMPAIGN.debtInterest * 100));
    expect(v.paid).toBe(CAMPAIGN.debtPaidPerContract);
  });
});

describe('a new company', () => {
  it('starts with three members, the starting Ichor and debt, at the arrival event', () => {
    const c = newCampaign(7);
    expect(c.members).toHaveLength(3);
    expect(c.ichor).toBe(CAMPAIGN.startingIchor);
    expect(currentEvent(c)).toBe('origin');
    expect(takeContract(c, 1)).toBeNull();
  });
});

describe('the Act 1 script', () => {
  it('runs arrival, two story battles, the skim, optional work, the Chalk Mother, her fate, the Tithe, the Spasm and the end', () => {
    expect(ACT_1.map((s) => ('id' in s ? s.id : s.kind))).toEqual(['origin', 'arrival', 'ledges', 'foundling', 'tamAsk', 'morning', 'skim', 'deserter', 'lanternRoad', 'optional', 'fouled', 'lanternsFirst', 'shrineWay', 'mother', 'motherFate', 'leak', 'brannocFate', 'tithe', 'pennLedger', 'optional', 'barrels', 'spasm', 'actEnd']);
  });

  it('story battles pay but do not move trust', () => {
    const c = newCampaign(7);
    advanceTo(c, 'story', 'ledges');
    const ichor = c.ichor;
    finishBattle(c, win(startBattle(c)));
    expect(c.ichor).toBe(ichor + STORY.ledges.reward);
    expect(c.trust).toEqual({ church: 0, barons: 0, pilgrims: 0, gutter: 0 });
  });

  it("the first contract puts two of Coyle's tappers on the field; each one lost costs 1 Ichor of the pay", () => {
    const c = newCampaign(7);
    advanceTo(c, 'story', 'ledges');
    const b = startBattle(c);
    const tappers = b.units.filter((u) => u.kind === 'tapper');
    expect(tappers).toHaveLength(2);
    tappers[0].dead = true;
    const ichor = c.ichor;
    finishBattle(c, win(b));
    expect(c.ichor).toBe(ichor + STORY.ledges.reward - CAMPAIGN.neutralLossPay);
    expect(c.ledger.some((e) => e.struck && e.text.includes(STORY.ledges.neutrals![0].name))).toBe(true);
  });

  it('beating the Lanterns to the shrine within par pays the bonus; losing the race does not', () => {
    const fast = newCampaign(7);
    advanceTo(fast, 'branch');
    const a = fast.ichor;
    finishBattle(fast, win(startBattle(fast), STORY.race.par));
    expect(fast.ichor).toBe(a + STORY.race.reward + STORY.race.parBonus!);

    const slow = newCampaign(7);
    advanceTo(slow, 'branch');
    const b = slow.ichor;
    finishBattle(slow, win(startBattle(slow), STORY.race.par! + 1));
    expect(slow.ichor).toBe(b + STORY.race.reward);
  });

  it("Coyle's skim: reporting him helps the Church; his share helps the Barons and pays 2 Ichor", () => {
    // The race road, taken on the way, gives the Church +1 first.
    const a = newCampaign(7);
    advanceTo(a, 'event', 'skim');
    choose(a, 0);
    expect([a.trust.church, a.trust.barons]).toEqual([2, -1]);

    const b = newCampaign(7);
    advanceTo(b, 'event', 'skim');
    const ichor = b.ichor;
    choose(b, 1);
    expect([b.trust.church, b.trust.barons]).toEqual([0, 1]);
    expect(b.ichor).toBe(ichor + 2);
    expect(b.flags.tookBribe).toBe(true);
  });

  it('an optional contract moves trust with its giver and costs interest; it can be skipped', () => {
    const c = newCampaign(7);
    advanceTo(c, 'optional');
    expect(c.offers.map((o) => o.giver)).toEqual(['church', 'barons']);
    const debt = c.debt;
    const barons = c.trust.barons;
    const t = takeContract(c, c.offers[1].id)!;
    finishBattle(c, win(createBattle(t.scenario, t.seed, t.options).state));
    expect(c.trust.barons).toBe(barons + 1);
    const withTime = debt + CAMPAIGN.optionalInterest;
    expect(c.debt).toBe(withTime - CAMPAIGN.debtPaidPerContract + Math.round(withTime * CAMPAIGN.battleInterest));
    expect(currentStep(c)).toMatchObject({ kind: 'story', id: 'fouled' });

    const d = newCampaign(7);
    advanceTo(d, 'optional');
    skipOptional(d);
    expect(currentStep(d)).toMatchObject({ kind: 'story', id: 'fouled' });
  });

  it('the Chalk Mother battle is a boss fight; sparing her wins the Pilgrims', () => {
    const c = newCampaign(7);
    advanceTo(c, 'story', 'mother');
    const b = startBattle(c);
    expect(b.objective).toEqual({ type: 'boss' });
    expect(b.units.some((u) => u.kind === 'chalkMother')).toBe(true);
    finishBattle(c, win(b));
    expect(currentEvent(c)).toBe('motherFate');
    choose(c, 1);
    expect(c.trust.pilgrims).toBe(2);
    expect(c.flags.motherSpared).toBe(true);
  });

  it('the great Spasm is a survival battle with a faster Spasm', () => {
    const c = newCampaign(7);
    advanceTo(c, 'story', 'spasm');
    const b = startBattle(c);
    expect(b.objective).toEqual({ type: 'survive', rounds: 6 });
    expect(b.spasmInterval).toBe(2);
  });

  it('the act ends after the last event', () => {
    const c = newCampaign(7);
    advanceTo(c, 'event', 'actEnd');
    choose(c, 0);
    expect(c.phase).toBe('complete');
  });
});

describe('battles carry over', () => {
  it('the squad enters battle with its current HP, Dread and Quieting, and at most 5 Ichor', () => {
    const c = newCampaign(7);
    advanceTo(c, 'story', 'ledges');
    c.members[0].hp = 5;
    c.members[0].quieting = 2;
    c.ichor = 9;
    const b = startBattle(c);
    const u = b.units.find((x) => x.memberId === c.members[0].id)!;
    expect(u.hp).toBe(5);
    expect(u.quieting).toBe(2);
    expect(b.ichor).toBe(RULES.battleIchorStart); // the battle's own, however much the company holds
  });

  it('battle Ichor never touches the stock, and the company rests after a win', () => {
    const c = newCampaign(7);
    advanceTo(c, 'story', 'ledges');
    const b = startBattle(c);
    b.ichor -= 2;
    const hurt = b.units.find((u) => u.side === 'squad')!;
    hurt.hp = 2;
    finishBattle(c, win(b));
    expect(c.ichor).toBe(CAMPAIGN.startingIchor + 1 + STORY.ledges.reward); // +1 from the refinery background
    const m = c.members.find((x) => x.id === hurt.memberId)!;
    expect(m.hp).toBe(Math.min(m.maxHp, 2 + Math.ceil(m.maxHp * CAMPAIGN.restHealFraction)));
  });

  it('a fallen member is struck from the Ledger and leaves a relic for the next recruit', () => {
    const c = newCampaign(7);
    advanceTo(c, 'story', 'ledges');
    const b = startBattle(c);
    const dead = b.units.find((u) => u.side === 'squad')!;
    dead.dead = true;
    dead.deathCause = 'fell';
    finishBattle(c, win(b));
    expect(c.members).toHaveLength(2);
    expect(c.ledger.some((e) => e.struck)).toBe(true);
    expect(c.relics).toHaveLength(1);
    recruit(c, c.candidates.find((m) => m.kind === 'warden')!.id);
    expect(c.members[2].relic).not.toBeNull();
    expect(c.members[2].maxHp).toBe(12 + CAMPAIGN.relicHp);
  });

  it('losing a battle ends the campaign', () => {
    const c = newCampaign(7);
    advanceTo(c, 'story', 'ledges');
    const b = startBattle(c);
    let guard = 0;
    while (b.phase === 'player' && guard++ < 40) endTurn(b);
    finishBattle(c, b);
    expect(c.phase).toBe('over');
  });
});

describe('the Tithe', () => {
  function atTithe(): CampaignState {
    const c = newCampaign(7);
    advanceTo(c, 'tithe');
    return c;
  }

  it('falls due after the Chalk Mother and blocks the next contract until settled', () => {
    const c = atTithe();
    expect(c.titheDue).toBe(true);
    expect(tithe(c)).toBe(CAMPAIGN.firstTithe);
  });

  it('paying in Ichor costs the Tithe, adds interest and moves on to the Spasm', () => {
    const c = atTithe();
    c.ichor = CAMPAIGN.firstTithe + 3;
    const debt = c.debt;
    expect(payTitheIchor(c)).toBe(true);
    expect(c.ichor).toBe(3);
    expect(c.debt).toBe(debt + Math.round(debt * CAMPAIGN.debtInterest));
    expect(currentStep(c)).toEqual({ kind: 'event', id: 'pennLedger' });
  });

  it('paying in blood gives up a member and raises Church trust', () => {
    const c = atTithe();
    const before = c.members.length;
    const church = c.trust.church;
    payTitheBlood(c, c.members.find((m) => m.trait !== 'faithless')!.id);
    expect(c.members).toHaveLength(before - 1);
    expect(c.trust.church).toBe(church + 1);
    expect(c.relics).toHaveLength(0);
  });

  it('deferring works once, doubles the next Tithe and sends an inquisitor after the company', () => {
    const c = atTithe();
    expect(deferTithe(c)).toBe(true);
    expect(tithe(c)).toBe(CAMPAIGN.firstTithe * 2);
    choose(c, 2); // Penn's ledger: take the paper
    const b = startBattle(c);
    expect(b.units.filter((u) => u.kind === 'inquisitor').length).toBeGreaterThan(0);
  });
});

describe('the Ichor economy', () => {
  it('optional contracts pay within the reward range', () => {
    const c = newCampaign(11);
    for (let i = 0; i < 20; i++) {
      makeOffers(c);
      for (const o of c.offers) {
        expect(o.reward).toBeGreaterThanOrEqual(CAMPAIGN.rewardMin);
        expect(o.reward).toBeLessThanOrEqual(CAMPAIGN.rewardMax);
      }
    }
  });

  it('at average pay, with nothing spent, the first Tithe takes most of the stock', () => {
    const optional = (CAMPAIGN.rewardMin + CAMPAIGN.rewardMax) / 2;
    // One road through Act 1 to the Tithe: ledges, race, one optional contract, the fouled works, the lines, the Mother.
    const before = CAMPAIGN.startingIchor + STORY.ledges.reward + STORY.race.reward + optional
      + STORY.fouled.reward + STORY.lines.reward + STORY.mother.reward;
    const after = before - CAMPAIGN.firstTithe;
    expect(after).toBeGreaterThanOrEqual(0);
    expect(after).toBeLessThanOrEqual(before / 2);
  });

  it('an Ichor tonic heals fully but adds Quieting', () => {
    const c = newCampaign(7);
    const m = c.members[0];
    m.hp = 1;
    expect(tonic(c, m.id)).toBe(true);
    expect(m.hp).toBe(m.maxHp);
    expect(m.quieting).toBe(1);
  });

  it('cannot recruit past a full roster', () => {
    const full = newCampaign(7);
    expect(recruit(full, full.candidates[0].id)).toBe(false);
  });
});

describe('the expanded Act 1', () => {
  it('Tam asks to join only if he lived through the first contract', () => {
    const c = newCampaign(7);
    advanceTo(c, 'story', 'ledges');
    const b = startBattle(c);
    b.units.filter((u) => u.kind === 'tapper')[1].dead = true; // Tam is the second tapper listed
    finishBattle(c, win(b));
    expect(c.flags.tamDied).toBe(true);
    choose(c, 0); // the foundling house
    expect(currentStep(c)?.kind).toBe('branch');

    const d = newCampaign(7);
    advanceTo(d, 'event', 'tamAsk');
    choose(d, 0);
    const tam = d.members.find((m) => m.story === 'tam')!;
    expect(tam.name).toBe('Tam Coyle');
    expect(tam.kind).toBe('leech');
    expect(d.members).toHaveLength(4);
  });

  it('a branch offers one battle per road; taking one sets its flag, moves trust and logs the road not taken', () => {
    const c = newCampaign(7);
    advanceTo(c, 'branch');
    expect(c.offers.map((o) => o.story)).toEqual(['race', 'holdfast']);
    const barons = c.trust.barons;
    takeContract(c, c.offers[1].id);
    expect(c.flags.roadHoldfast).toBe(true);
    expect(c.flags.odileHelpedCoyle).toBeUndefined();
    expect(c.trust.barons).toBe(barons + 1);
    expect(c.flags.roadRace).toBeUndefined();
    expect(c.ledger.some((e) => e.text.includes('Lanterns clear the Rib Hollow'))).toBe(true);
  });

  it('the holdfast puts Wren on the field; struck down, she is carried off, not killed', () => {
    const c = newCampaign(7);
    advanceTo(c, 'branch');
    const t = takeContract(c, c.offers[1].id)!;
    const { state: b } = createBattle(t.scenario, t.seed, t.options);
    const wren = b.units.find((u) => u.kind === 'wren')!;
    expect(wren).toBeDefined();
    wren.hp = 1;
    const foe = b.units.find((u) => u.side === 'enemy' && !u.dead)!;
    b.strikes = [{ by: foe.id, from: { x: foe.x, y: foe.y }, target: { x: wren.x, y: wren.y }, damage: 2, quieting: 0 }];
    endTurn(b);
    expect(wren.dead).toBe(true);
    expect(wren.deathCause).toBe('taken');
    finishBattle(c, win(b));
    expect(c.flags.wrenTaken).toBe(true);
  });

  it('only three members go into battle; a member taken out stays at the gate', () => {
    const c = newCampaign(7);
    advanceTo(c, 'event', 'tamAsk');
    choose(c, 0);
    expect(fielded(c)).toHaveLength(3);
    const first = c.members[0];
    expect(toggleSquad(c, first.id)).toBe('out');
    expect(fielded(c).map((m) => m.id)).not.toContain(first.id);
    const t = takeContract(c, c.offers[0].id)!;
    expect(t.options.members!.map((m) => m.memberId)).not.toContain(first.id);
  });

  it('Brannoc can join as a named Bone-Warden', () => {
    const c = newCampaign(7);
    advanceTo(c, 'event', 'deserter');
    choose(c, 0);
    const b = c.members.find((m) => m.story === 'brannoc')!;
    expect([b.name, b.kind, b.trait]).toEqual(['Brannoc Reede', 'warden', 'faithless']);
  });
});

describe('choosing the squad', () => {
  it('a newcomer waits at the gate when the squad is full', () => {
    const c = newCampaign(7);
    advanceTo(c, 'event', 'tamAsk');
    choose(c, 0);
    const tam = c.members.find((m) => m.story === 'tam')!;
    expect(tam.inSquad).toBe(false);
    expect(fielded(c).map((m) => m.id)).not.toContain(tam.id);
  });

  it('a full squad refuses a member until someone is taken out; nobody is swapped behind your back', () => {
    const c = newCampaign(7);
    advanceTo(c, 'event', 'tamAsk');
    choose(c, 0);
    const tam = c.members.find((m) => m.story === 'tam')!;
    const before = fielded(c).map((m) => m.id);
    expect(toggleSquad(c, tam.id)).toBe('full');
    expect(fielded(c).map((m) => m.id)).toEqual(before);
    toggleSquad(c, before[1]);
    expect(toggleSquad(c, tam.id)).toBe('in');
    expect(fielded(c).map((m) => m.id)).toEqual([before[0], before[2], tam.id]);
  });

  it('a squad can go in short, and filling it takes those waiting in roster order', () => {
    const c = newCampaign(7);
    advanceTo(c, 'event', 'tamAsk');
    choose(c, 0);
    toggleSquad(c, c.members[0].id);
    toggleSquad(c, c.members[1].id);
    expect(fielded(c)).toHaveLength(1);
    fillSquad(c);
    expect(fielded(c)).toHaveLength(3);
  });

  it('with three members or fewer, everyone goes', () => {
    const c = newCampaign(7);
    toggleSquad(c, c.members[0].id);
    expect(fielded(c)).toHaveLength(3);
  });

  it('an old save (held back by roster order) becomes the same squad, by toggle', () => {
    const c = newCampaign(7);
    advanceTo(c, 'event', 'tamAsk');
    choose(c, 0);
    for (const m of c.members) delete m.inSquad;
    c.members[0].resting = true;
    expect(fielded(c).map((m) => m.name)).toEqual([c.members[1].name, c.members[2].name, c.members[3].name]);
    expect(c.members[0].inSquad).toBe(false);
  });
});

describe('Act 1, stage 2', () => {
  it('the Lantern road is fought only if Brannoc joined', () => {
    const a = newCampaign(7);
    advanceTo(a, 'event', 'deserter');
    choose(a, 1); // turn him away
    expect(currentStep(a)?.kind).toBe('optional');

    const b = newCampaign(7);
    advanceTo(b, 'event', 'deserter');
    choose(b, 0);
    expect(currentStep(b)).toMatchObject({ kind: 'story', id: 'lanternRoad' });
  });

  it('the second branch offers three roads to the Mother', () => {
    const c = newCampaign(7);
    advanceTo(c, 'branch', 'shrineWay');
    expect(c.offers.map((o) => o.story)).toEqual(['lines', 'joint', 'deep']);
  });

  it('breaking a Quieted pilgrim costs Pilgrim trust once, and no pay', () => {
    const c = newCampaign(7);
    advanceTo(c, 'branch', 'shrineWay');
    const t = takeContract(c, c.offers[2].id)!;
    const b = createBattle(t.scenario, t.seed, t.options).state;
    const statues = b.units.filter((u) => u.kind === 'statue');
    expect(statues).toHaveLength(6);
    statues[0].dead = true;
    statues[1].dead = true;
    const pilgrims = c.trust.pilgrims;
    const ichor = c.ichor;
    finishBattle(c, win(b));
    expect(c.trust.pilgrims).toBe(pilgrims - 1);
    expect(c.ichor).toBe(ichor + STORY.deep.reward);
    expect(c.flags.brokeStatue).toBe(true);
  });

  it('valve tiles are never an enemy start tile', () => {
    for (let seed = 1; seed < 20; seed++) {
      const c = newCampaign(seed);
      advanceTo(c, 'story', 'fouled');
      const t = takeContract(c, c.offers[0].id)!;
      const tiles = (t.scenario.objective as { tiles: { x: number; y: number }[] }).tiles;
      for (const e of t.scenario.enemies) expect(tiles.some((p) => p.x === e.x && p.y === e.y)).toBe(false);
    }
  });
});

describe('Act 1, stage 3: the leak and the paper', () => {
  /** Through the act with Tam and Brannoc both signed on, to the leak. */
  function toLeak(seed = 7): CampaignState {
    const c = newCampaign(seed);
    advanceTo(c, 'event', 'leak');
    return c;
  }

  it('with both Tam and Brannoc in the company, the founder can accuse either', () => {
    const c = toLeak();
    expect(c.members.some((m) => m.story === 'tam')).toBe(true);
    expect(c.members.some((m) => m.story === 'brannoc')).toBe(true);
    const barons = c.trust.barons;
    choose(c, 0); // accuse Tam: wrong
    expect(c.members.some((m) => m.story === 'tam')).toBe(false);
    expect(c.trust.barons).toBe(barons - 1);
    expect(currentStep(c)?.kind).toBe('tithe');
  });

  it('accusing Brannoc leads to his fate; handing him over strikes him from the Ledger and pleases the Church', () => {
    const c = toLeak();
    choose(c, 1);
    expect(currentEvent(c)).toBe('brannocFate');
    const church = c.trust.church;
    choose(c, 2);
    expect(c.members.some((m) => m.story === 'brannoc')).toBe(false);
    expect(c.trust.church).toBe(church + 1);
    expect(c.ledger.find((e) => e.text.includes('handed to the Church'))?.struck).toBe(true);
  });

  it('one informer clue is drawn per company', () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed < 30; seed++) {
      const f = newCampaign(seed).flags;
      expect(!!f.clueWick !== !!f.clueLetter).toBe(true);
      kinds.add(f.clueWick ? 'wick' : 'letter');
    }
    expect(kinds.size).toBe(2);
  });

  it("Penn's ledger: keeping the paper is the first charter seal; exposing him loses it", () => {
    const a = newCampaign(7);
    advanceTo(a, 'event', 'pennLedger');
    choose(a, 0);
    expect(charterLines(a)[0]).toMatch(/lost/);

    const b = newCampaign(7);
    advanceTo(b, 'event', 'pennLedger');
    choose(b, 1);
    expect(charterLines(b)[0]).toMatch(/held/);
    expect(nessLine(b)).toMatch(/charter/);
  });

  it('making Penn rewrite the paper halves the interest at later Tithes', () => {
    const c = newCampaign(7);
    advanceTo(c, 'event', 'pennLedger');
    choose(c, 1);
    c.titheDue = true;
    c.ichor = 100;
    const debt = c.debt;
    payTitheIchor(c);
    expect(c.debt).toBe(debt + Math.round(debt * CAMPAIGN.debtInterest * 0.5));
  });

  it('losing the company enters Ness into Church service', () => {
    const c = newCampaign(7);
    advanceTo(c, 'story', 'ledges');
    const b = startBattle(c);
    for (const u of b.units) if (u.side === 'squad') u.dead = true;
    b.phase = 'lost';
    finishBattle(c, b);
    expect(nessLine(c)).toMatch(/Church service/);
    expect(c.ledger.some((e) => e.text.includes('Ness'))).toBe(true);
  });
});

describe('the debt', () => {
  it('is built never to be paid: through Act 1 it ends higher than it started', () => {
    const c = newCampaign(7);
    choose(c, 1); // a refinery hand's child: about 300 marks
    const start = c.debt;
    advanceTo(c, 'event', 'pennLedger');
    expect(c.debt).toBeGreaterThan(start);
  });
});

describe('Act 1, stage 4: the barrels and the Spasm', () => {
  it('the third branch: two battles and a road with none', () => {
    const c = newCampaign(7);
    advanceTo(c, 'branch', 'barrels');
    expect(c.offers.map((o) => o.story)).toEqual(['flight', 'seizure']);
    expect(chooseRoad(c, 2)).toBe(true);
    expect(c.flags.roadStayOut).toBe(true);
    expect(currentStep(c)).toMatchObject({ kind: 'story', id: 'spasm' });
  });

  it("Wren's flight is fought on a 10-wide board, against the Church", () => {
    const c = newCampaign(7);
    advanceTo(c, 'branch', 'barrels');
    const church = c.trust.church;
    const t = takeContract(c, c.offers[0].id)!;
    expect(c.trust.church).toBe(Math.max(-3, church - 2));
    const b = createBattle(t.scenario, t.seed, t.options).state;
    expect(b.width).toBe(10);
    expect(b.units.some((u) => u.kind === 'cart')).toBe(true);
    expect(b.units.some((u) => u.kind === 'churchPike')).toBe(true);
  });

  it('the Spasm: the Lanterns hold the high shelf unless the informer was turned', () => {
    const a = newCampaign(7);
    advanceTo(a, 'story', 'spasm');
    expect(a.offers[0].enemies.filter((k) => k === 'hireling')).toHaveLength(a.flags.brannocTurned || a.flags.leakStopped ? 0 : 2);
    a.flags.brannocTurned = true;
    expect(storyDef(a, 'spasm').intro).toMatch(/wrong ledge/);
  });
});

describe('chapters', () => {
  it('the act has five chapters, and the company moves through them in order', async () => {
    const { chapterOf } = await import('../src/core/campaign');
    const c = newCampaign(7);
    expect(chapterOf(c)).toEqual({ index: 1, total: 5, title: 'The first contract' });
    advanceTo(c, 'branch', 'morning');
    expect(chapterOf(c).index).toBe(2);
    advanceTo(c, 'event', 'actEnd');
    expect(chapterOf(c)).toMatchObject({ index: 5, title: 'The way down' });
  });
});

describe("the founder's background", () => {
  it('sets the debt within 20 of its base, the true figure, and a small edge', () => {
    for (const [i, base, truth] of [[0, 220, 30], [1, 300, 40], [2, 380, 50]] as const) {
      const c = newCampaign(11 + i);
      const before = { ...c.trust, ichor: c.ichor };
      choose(c, i);
      expect(Math.abs(c.debt - base)).toBeLessThanOrEqual(20);
      expect(c.trueDebt).toBe(truth);
      expect(currentEvent(c)).toBe('arrival');
      if (i === 0) expect(c.trust.barons).toBe(before.barons + 1);
      if (i === 1) expect(c.ichor).toBe(before.ichor + 1);
      if (i === 2) expect(c.trust.church).toBe(before.church + 1);
    }
  });

  it("Penn's paper shows the true figure", () => {
    const c = newCampaign(7);
    choose(c, 2);
    advanceTo(c, 'event', 'pennLedger');
    choose(c, 2);
    expect(charterLines(c)[0]).toMatch(/50 marks/);
  });
});
