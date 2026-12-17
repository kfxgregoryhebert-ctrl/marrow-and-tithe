import { RULES } from '../src/core/data';
import { ACT_1, EVENTS, STORY, STORY_MEMBERS } from '../src/core/act1';
import { CLASS_UPGRADES, RANK_HP, UPGRADES, pendingRank, rankOf } from '../src/core/growth';
import { createBattle, endTurn } from '../src/core/battle';
import {
  CAMPAIGN,
  canTakeContract,
  promote,
  promotionChoices,
  waitingPromotion,
  choose,
  currentEvent,
  currentStep,
  deferTithe,
  finishBattle,
  makeOffers,
  mapOf,
  newCampaign,
  skipSetup,
  sign,
  pickStarters,
  openClasses,
  refreshCandidates,
  currentSetup,
  treatCost,
  jobRate,
  relicHp,
  storyContract,
  recruitCost,
  debtPaid,
  battleFor,
  payTitheBlood,
  strikeFromLedger,
  cantStrike,
  strikeTerms,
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
  rollGateEvent,
  startGateEvent,
  chooseGate,
  gateChoiceOpen,
  gateWords,
  type CampaignState,
} from '../src/core/campaign';
import { GATE_EVENTS } from '../src/core/act1';
import type { BattleState } from '../src/core/types';

/** A new company past the signing (suggested name, Hard), standing at its mother's trade, as before the opening existed. */
function fresh(seed: number): CampaignState {
  const c = newCampaign(seed);
  skipSetup(c);
  return c;
}

/** Walk the opening's lasting choices without keeping their effects, so the numbers stay the plain ones. */
function plainOpening(c: CampaignState): boolean {
  const st = currentStep(c);
  if (st?.kind === 'setup') return skipSetup(c);
  if (st?.kind === 'event' && (st.id === 'background' || st.id === 'keepsake')) {
    choose(c, 0);
    delete c.background;
    delete c.keepsake;
    return true;
  }
  return false;
}

/** Start the first contract on offer and return its battle, as the game would. */
function startBattle(c: CampaignState): BattleState {
  const t = takeContract(ready(c), c.offers[0].id)!;
  return createBattle(t.scenario, t.seed, t.options).state;
}

/** Win a battle instantly, in a given number of rounds. */
function win(b: BattleState, rounds = 3): BattleState {
  for (const u of b.units) if (u.side === 'enemy') u.dead = true;
  b.spawns = [];
  b.round = rounds;
  b.phase = 'won';
  // Everything spent: unspent battle Ichor coming home has its own test.
  b.ichor = 0;
  return b;
}

/** Play forward until the given step kind is current: first choice in events, skip the optional pair, pay the Tithe. */
function advanceTo(c: CampaignState, kind: string, id?: string): void {
  for (let guard = 0; guard < 40; guard++) {
    const st = currentStep(c)!;
    if (st.kind === kind && (!id || ('id' in st && st.id === id))) return;
    if (plainOpening(c)) continue;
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
    const c = fresh(7);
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
    const c = fresh(7);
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
    const v = eventVars(fresh(7));
    expect(v.jobRate).toBe(Math.round(CAMPAIGN.battleInterest * 100));
    expect(v.titheRate).toBe(Math.round(CAMPAIGN.debtInterest * 100));
    expect(v.paid).toBe(CAMPAIGN.debtPaidPerContract);
  });
});

describe('a new company', () => {
  it('starts with three members, the starting Ichor and debt, at the arrival event', () => {
    const c = fresh(7);
    expect(c.members).toHaveLength(3);
    expect(c.ichor).toBe(CAMPAIGN.startingIchor);
    expect(currentEvent(c)).toBe('origin');
    expect(takeContract(ready(c), 1)).toBeNull();
  });
  it('is offered five of the mother\'s ten trades, a different five for different companies', () => {
    const seen = new Set<string>();
    const sets = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const c = fresh(seed);
      const shown = EVENTS.origin.choices.filter((ch) => !ch.shown || ch.shown(c.flags));
      expect(shown).toHaveLength(CAMPAIGN.tradesOffered);
      shown.forEach((ch) => seen.add(ch.label));
      sets.add(shown.map((ch) => ch.label).join('|'));
      // The same company is always offered the same five.
      expect(EVENTS.origin.choices.filter((ch) => !ch.shown || ch.shown(fresh(seed).flags)).map((ch) => ch.label)).toEqual(shown.map((ch) => ch.label));
    }
    expect(EVENTS.origin.choices).toHaveLength(10);
    expect(seen.size).toBe(10);
    expect(sets.size).toBeGreaterThan(10);
  });

  it('a company begun before there were ten trades sees them all', () => {
    const c = fresh(3);
    for (const k of Object.keys(c.flags)) if (k.startsWith('offer:')) delete c.flags[k];
    expect(EVENTS.origin.choices.every((ch) => !ch.shown || ch.shown(c.flags))).toBe(true);
  });

  it('a mother who washed the dead makes keepsakes of the dead worth 1 more max HP', () => {
    const c = fresh(3);
    const before = relicHp(c);
    c.flags.originOssuary = true;
    expect(relicHp(c)).toBe(before + 1);
  });
});

describe('the Act 1 script', () => {
  it('runs arrival, two story battles, the skim, optional work, the Chalk Mother, her fate, the Tithe, the Spasm and the end', () => {
    expect(ACT_1.map((s) => ('id' in s ? s.id : s.kind))).toEqual(['signing', 'origin', 'background', 'squad', 'keepsake', 'arrival', 'ledges', 'foundling', 'tamAsk', 'morning', 'skim', 'deserter', 'lanternRoad', 'optional', 'fouled', 'lanternsFirst', 'shrineWay', 'mother', 'motherFate', 'leak', 'brannocFate', 'tithe', 'pennLedger', 'optional', 'barrels', 'spasm', 'actEnd']);
  });

  it('story battles pay but do not move trust', () => {
    const c = fresh(7);
    advanceTo(c, 'story', 'ledges');
    const ichor = c.ichor;
    finishBattle(c, win(startBattle(c)));
    expect(c.ichor).toBe(ichor + STORY.ledges.reward);
    expect(c.trust).toEqual({ church: 0, barons: 0, pilgrims: 0, gutter: 0 });
  });

  it("the first contract puts two of Coyle's tappers on the field; each one lost costs 1 Ichor of the pay", () => {
    const c = fresh(7);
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
    const fast = fresh(7);
    advanceTo(fast, 'branch');
    const a = fast.ichor;
    finishBattle(fast, win(startBattle(fast), STORY.race.par));
    expect(fast.ichor).toBe(a + STORY.race.reward + STORY.race.parBonus!);

    const slow = fresh(7);
    advanceTo(slow, 'branch');
    const b = slow.ichor;
    finishBattle(slow, win(startBattle(slow), STORY.race.par! + 1));
    expect(slow.ichor).toBe(b + STORY.race.reward);
  });

  it("Coyle's skim: reporting him helps the Church; his share helps the Barons and pays 2 Ichor", () => {
    // The race road, taken on the way, gives the Church +1 first.
    const a = fresh(7);
    advanceTo(a, 'event', 'skim');
    choose(a, 0);
    expect([a.trust.church, a.trust.barons]).toEqual([2, -1]);

    const b = fresh(7);
    advanceTo(b, 'event', 'skim');
    const ichor = b.ichor;
    choose(b, 1);
    expect([b.trust.church, b.trust.barons]).toEqual([0, 1]);
    expect(b.ichor).toBe(ichor + 2);
    expect(b.flags.tookBribe).toBe(true);
  });

  it('an optional contract moves trust with its giver and costs interest; it can be skipped', () => {
    const c = fresh(7);
    advanceTo(c, 'optional');
    expect(c.offers.map((o) => o.giver)).toEqual(['church', 'barons']);
    const debt = c.debt;
    const barons = c.trust.barons;
    const t = takeContract(ready(c), c.offers[1].id)!;
    finishBattle(c, win(createBattle(t.scenario, t.seed, t.options).state));
    expect(c.trust.barons).toBe(barons + 1);
    const withTime = debt + CAMPAIGN.optionalInterest;
    expect(c.debt).toBe(withTime - CAMPAIGN.debtPaidPerContract + Math.round(withTime * CAMPAIGN.battleInterest));
    expect(currentStep(c)).toMatchObject({ kind: 'story', id: 'fouled' });

    const d = fresh(7);
    advanceTo(d, 'optional');
    skipOptional(d);
    expect(currentStep(d)).toMatchObject({ kind: 'story', id: 'fouled' });
  });

  it('the Chalk Mother battle is a boss fight; sparing her wins the Pilgrims', () => {
    const c = fresh(7);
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
    const c = fresh(7);
    advanceTo(c, 'story', 'spasm');
    const b = startBattle(c);
    expect(b.objective).toEqual({ type: 'survive', rounds: 6 });
    expect(b.spasmInterval).toBe(2);
  });

  it('the act ends after the last event', () => {
    const c = fresh(7);
    advanceTo(c, 'event', 'actEnd');
    choose(c, 0);
    expect(c.phase).toBe('complete');
  });
});

describe('battles carry over', () => {
  it('the squad enters battle with its current HP, Dread and Quieting, and at most 5 Ichor', () => {
    const c = fresh(7);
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
    const c = fresh(7);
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
    const c = fresh(7);
    advanceTo(c, 'story', 'ledges');
    const b = startBattle(c);
    const dead = b.units.find((u) => u.side === 'squad')!;
    dead.dead = true;
    dead.deathCause = 'fell';
    finishBattle(c, win(b));
    expect(c.members).toHaveLength(2);
    expect(c.ledger.some((e) => e.struck)).toBe(true);
    expect(c.relics).toHaveLength(1);
    expect(c.gone).toHaveLength(1);
    expect(c.gone![0].how).toMatch(/^fell into the Wound/);
    recruit(c, c.candidates.find((m) => m.kind === 'warden')!.id);
    expect(c.members[2].relic).not.toBeNull();
    expect(c.members[2].maxHp).toBe(12 + CAMPAIGN.relicHp);
  });

  it('losing a battle ends the campaign', () => {
    const c = fresh(7);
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
    const c = fresh(7);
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
    const given = c.members.find((m) => m.trait !== 'faithless')!;
    payTitheBlood(c, given.id);
    expect(c.members).toHaveLength(before - 1);
    expect(c.trust.church).toBe(church + 1);
    expect(c.relics).toHaveLength(0);
    // The end of the act remembers who was given.
    expect(c.gone?.at(-1)).toMatchObject({ name: given.name, kind: given.kind, how: 'was given to the Church for the Tithe' });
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
    const c = fresh(11);
    for (let i = 0; i < 20; i++) {
      makeOffers(c);
      for (const o of c.offers) {
        // Salvage pays by the barrel brought out, at most one per barrel.
        if (o.objective?.type === 'salvage') {
          expect(o.reward).toBe(0);
          expect(o.objective.tiles.length).toBeLessThanOrEqual(CAMPAIGN.rewardMax);
          continue;
        }
        expect(o.reward).toBeGreaterThanOrEqual(CAMPAIGN.rewardMin);
        expect(o.reward).toBeLessThanOrEqual(CAMPAIGN.rewardMax);
      }
    }
  });

  it('the two side jobs posted together are different kinds, on different maps, with their goal in words', () => {
    const c = fresh(12);
    const seen = new Set<string>();
    for (let i = 0; i < 30; i++) {
      makeOffers(c);
      const [a, b] = c.offers;
      expect(a.objective?.type ?? 'rout').not.toBe(b.objective?.type ?? 'rout');
      expect(a.mapId).not.toBe(b.mapId);
      for (const o of c.offers) {
        expect(o.goal).toBeTruthy();
        seen.add(o.objective?.type ?? 'rout');
        const map = mapOf(o);
        // Valves and barrels sit on open floor, never on the squad's start.
        if (o.objective?.type === 'valves' || o.objective?.type === 'salvage')
          for (const t of o.objective.tiles) {
            expect(map.map[t.y][t.x]).toBe('.');
            expect(map.squad.some((p) => p.x === t.x && p.y === t.y)).toBe(false);
          }
      }
    }
    expect([...seen].sort()).toEqual(['rout', 'salvage', 'survive', 'valves']);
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
    const c = fresh(7);
    const m = c.members[0];
    m.hp = 1;
    expect(tonic(c, m.id)).toBe(true);
    expect(m.hp).toBe(m.maxHp);
    expect(m.quieting).toBe(1);
  });

  it('cannot recruit past a full roster', () => {
    const full = fresh(7);
    full.ichor = 20;
    expect(recruit(full, full.candidates[0].id)).toBe(true);
    expect(full.members).toHaveLength(CAMPAIGN.rosterSize);
    expect(recruit(full, full.candidates[0].id)).toBe(false);
  });
});

describe('the expanded Act 1', () => {
  it('Tam asks to join only if he lived through the first contract', () => {
    const c = fresh(7);
    advanceTo(c, 'story', 'ledges');
    const b = startBattle(c);
    b.units.filter((u) => u.kind === 'tapper')[1].dead = true; // Tam is the second tapper listed
    finishBattle(c, win(b));
    expect(c.flags.tamDied).toBe(true);
    choose(c, 0); // the foundling house
    expect(currentStep(c)?.kind).toBe('branch');

    const d = fresh(7);
    advanceTo(d, 'event', 'tamAsk');
    choose(d, 0);
    const tam = d.members.find((m) => m.story === 'tam')!;
    expect(tam.name).toBe('Tam Coyle');
    expect(tam.kind).toBe('leech');
    expect(d.members).toHaveLength(4);
  });

  it('a branch offers one battle per road; taking one sets its flag, moves trust and logs the road not taken', () => {
    const c = fresh(7);
    advanceTo(c, 'branch');
    expect(c.offers.map((o) => o.story)).toEqual(['race', 'holdfast']);
    const barons = c.trust.barons;
    takeContract(ready(c), c.offers[1].id);
    expect(c.flags.roadHoldfast).toBe(true);
    expect(c.flags.odileHelpedCoyle).toBeUndefined();
    expect(c.trust.barons).toBe(barons + 1);
    expect(c.flags.roadRace).toBeUndefined();
    expect(c.ledger.some((e) => e.text.includes('Lanterns clear Rib Hollow'))).toBe(true);
  });

  it('the holdfast puts Wren on the field; struck down, she is carried off, not killed', () => {
    const c = fresh(7);
    advanceTo(c, 'branch');
    const t = takeContract(ready(c), c.offers[1].id)!;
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
    const c = fresh(7);
    advanceTo(c, 'event', 'tamAsk');
    choose(c, 0);
    expect(fielded(c)).toHaveLength(3);
    const first = c.members[0];
    expect(toggleSquad(c, first.id)).toBe('out');
    expect(fielded(c).map((m) => m.id)).not.toContain(first.id);
    const t = takeContract(ready(c), c.offers[0].id)!;
    expect(t.options.members!.map((m) => m.memberId)).not.toContain(first.id);
  });

  it('Brannoc can join as a named Bone-Warden', () => {
    const c = fresh(7);
    advanceTo(c, 'event', 'deserter');
    choose(c, 0);
    const b = c.members.find((m) => m.story === 'brannoc')!;
    expect([b.name, b.kind, b.trait]).toEqual(['Brannoc Reede', 'warden', 'faithless']);
  });
});

describe('choosing the squad', () => {
  it('a newcomer waits at the gate when the squad is full', () => {
    const c = fresh(7);
    advanceTo(c, 'event', 'tamAsk');
    choose(c, 0);
    const tam = c.members.find((m) => m.story === 'tam')!;
    expect(tam.inSquad).toBe(false);
    expect(fielded(c).map((m) => m.id)).not.toContain(tam.id);
  });

  it('a full squad refuses a member until someone is taken out; nobody is swapped behind your back', () => {
    const c = fresh(7);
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
    const c = fresh(7);
    advanceTo(c, 'event', 'tamAsk');
    choose(c, 0);
    toggleSquad(c, c.members[0].id);
    toggleSquad(c, c.members[1].id);
    expect(fielded(c)).toHaveLength(1);
    fillSquad(c);
    expect(fielded(c)).toHaveLength(3);
  });

  it('with three members or fewer, everyone goes', () => {
    const c = fresh(7);
    toggleSquad(c, c.members[0].id);
    expect(fielded(c)).toHaveLength(3);
  });

  it('an old save (held back by roster order) becomes the same squad, by toggle', () => {
    const c = fresh(7);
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
    const a = fresh(7);
    advanceTo(a, 'event', 'deserter');
    choose(a, 1); // turn him away
    expect(currentStep(a)?.kind).toBe('optional');

    const b = fresh(7);
    advanceTo(b, 'event', 'deserter');
    choose(b, 0);
    expect(currentStep(b)).toMatchObject({ kind: 'story', id: 'lanternRoad' });
  });

  it('the second branch offers three roads to the Mother', () => {
    const c = fresh(7);
    advanceTo(c, 'branch', 'shrineWay');
    expect(c.offers.map((o) => o.story)).toEqual(['lines', 'joint', 'deep']);
  });

  it('breaking a Quieted pilgrim costs Pilgrim trust once, and no pay', () => {
    const c = fresh(7);
    advanceTo(c, 'branch', 'shrineWay');
    const t = takeContract(ready(c), c.offers[2].id)!;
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
      const t = takeContract(ready(c), c.offers[0].id)!;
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
    const a = fresh(7);
    advanceTo(a, 'event', 'pennLedger');
    choose(a, 0);
    expect(charterLines(a)[0]).toMatch(/lost/);

    const b = fresh(7);
    advanceTo(b, 'event', 'pennLedger');
    choose(b, 1);
    expect(charterLines(b)[0]).toMatch(/held/);
    expect(nessLine(b)).toMatch(/charter/);
  });

  it('making Penn rewrite the paper halves the interest at later Tithes', () => {
    const c = fresh(7);
    advanceTo(c, 'event', 'pennLedger');
    choose(c, 1);
    c.titheDue = true;
    c.ichor = 100;
    const debt = c.debt;
    payTitheIchor(c);
    expect(c.debt).toBe(debt + Math.round(debt * CAMPAIGN.debtInterest * 0.5));
  });

  it('losing the company enters Ness into Church service', () => {
    const c = fresh(7);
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
    const c = fresh(7);
    choose(c, 1); // a refinery hand's child: about 300 marks
    const start = c.debt;
    advanceTo(c, 'event', 'pennLedger');
    expect(c.debt).toBeGreaterThan(start);
  });
});

describe('Act 1, stage 4: the barrels and the Spasm', () => {
  it('the third branch: two battles and a road with none', () => {
    const c = fresh(7);
    advanceTo(c, 'branch', 'barrels');
    expect(c.offers.map((o) => o.story)).toEqual(['flight', 'seizure']);
    expect(chooseRoad(c, 2)).toBe(true);
    expect(c.flags.roadStayOut).toBe(true);
    expect(currentStep(c)).toMatchObject({ kind: 'story', id: 'spasm' });
  });

  it("Wren's flight is fought on a 10-wide board, against the Church", () => {
    const c = fresh(7);
    advanceTo(c, 'branch', 'barrels');
    const church = c.trust.church;
    const t = takeContract(ready(c), c.offers[0].id)!;
    expect(c.trust.church).toBe(Math.max(-3, church - 2));
    const b = createBattle(t.scenario, t.seed, t.options).state;
    expect(b.width).toBe(10);
    expect(b.units.some((u) => u.kind === 'cart')).toBe(true);
    expect(b.units.some((u) => u.kind === 'churchPike')).toBe(true);
  });

  it('the Spasm: the Lanterns hold the high shelf unless the informer was turned', () => {
    const a = fresh(7);
    advanceTo(a, 'story', 'spasm');
    expect(a.offers[0].enemies.filter((k) => k === 'hireling')).toHaveLength(a.flags.brannocTurned || a.flags.leakStopped ? 0 : 2);
    a.flags.brannocTurned = true;
    expect(storyDef(a, 'spasm').intro).toMatch(/wrong ledge/);
  });
});

describe('chapters', () => {
  it('the act has five chapters, and the company moves through them in order', async () => {
    const { chapterOf } = await import('../src/core/campaign');
    const c = fresh(7);
    expect(chapterOf(c)).toEqual({ index: 1, total: 5, title: 'The first contract' });
    advanceTo(c, 'branch', 'morning');
    expect(chapterOf(c).index).toBe(2);
    advanceTo(c, 'event', 'actEnd');
    expect(chapterOf(c)).toMatchObject({ index: 5, title: 'The way down' });
  });
});

describe('the opening', () => {
  /** Through the signing with a name and a difficulty, to the mother's trade. */
  function signed(name: string, d: 'gentle' | 'hard' | 'cruel' = 'hard'): CampaignState {
    const c = newCampaign(5);
    expect(currentSetup(c)).toBe('signing');
    expect(sign(c, name, d)).toBe(true);
    return c;
  }
  /** Make the opening's choices by index, then stand at the arrival. */
  function opened(c: CampaignState, trade: number, background: number, keepsake: number, pickSecond = false): CampaignState {
    choose(c, trade);
    choose(c, background);
    const ids = c.starters!.filter((_m, i) => (pickSecond ? i % 2 === 1 : i % 2 === 0)).map((m) => m.id);
    expect(pickStarters(c, ids)).toBe(true);
    choose(c, keepsake);
    expect(currentEvent(c)).toBe('arrival');
    return c;
  }

  it('writes the founder\'s name into the Ledger, and the Ledger uses it from then on', () => {
    const c = signed('  Ada   <b>Quill</b> ');
    expect(c.founder).toBe('Ada bQuill/b');
    const c2 = signed('Ada Quill');
    opened(c2, 0, 0, 0);
    expect(c2.ledger.some((e) => e.text.startsWith("Ada Quill's mother tapped"))).toBe(true);
    expect(c2.ledger.every((e) => !/the founder/i.test(e.text))).toBe(true);
    expect(eventVars(c2).founder).toBe('Ada Quill');
    const blank = newCampaign(5);
    const suggested = blank.founder;
    sign(blank, '   ', 'hard');
    expect(blank.founder).toBe(suggested);
  });

  it('offers two debtors of each class with different traits, and signs the three chosen', () => {
    const c = signed('Ada Quill');
    choose(c, 0);
    choose(c, 0);
    expect(c.starters).toHaveLength(6);
    for (const k of ['warden', 'leech', 'tithe'] as const) {
      const two = c.starters!.filter((m) => m.kind === k);
      expect(two).toHaveLength(2);
      expect(two[0].trait).not.toBe(two[1].trait);
    }
    const second = c.starters!.filter((_, i) => i % 2 === 1);
    pickStarters(c, second.map((m) => m.id));
    expect(c.members.map((m) => m.name)).toEqual(second.map((m) => m.name));
    expect(c.members.every((m) => m.inSquad)).toBe(true);
    expect(c.starters).toBeUndefined();
  });

  it('a background changes the gate: treating, recruits, keepsakes of the dead and interest', () => {
    const bone = opened(signed('A B'), 1, 0, 0);
    expect(treatCost(bone)).toBe(2);
    const clerk = opened(signed('A B'), 1, 1, 0);
    expect(jobRate(clerk)).toBeCloseTo(0.02);
    const grave = opened(signed('A B'), 1, 2, 0);
    expect(relicHp(grave)).toBe(3);
    const church = signed('A B').trust.church;
    const des = opened(signed('A B'), 1, 3, 0);
    expect(recruitCost(des)).toBe(1);
    expect(des.trust.church).toBe(church - 1);
  });

  it('a keepsake changes every battle, or the debt', () => {
    const knife = opened(signed('A B'), 1, 0, 0);
    choose(knife, 0);
    const k = battleFor(knife, knife.offers[0]);
    expect(k.options.members!.every((m) => (m.mods?.ichorDamage ?? 0) >= 1)).toBe(true);
    const lamp = opened(signed('A B'), 1, 0, 1);
    expect(battleFor(lamp, (choose(lamp, 0), lamp.offers[0])).options.ichor).toBe(RULES.battleIchorStart + 1);
    const beads = opened(signed('A B'), 1, 0, 2);
    choose(beads, 0);
    expect(battleFor(beads, beads.offers[0]).options.members!.every((m) => m.mods?.quietWard === 1)).toBe(true);
    const book = opened(signed('A B'), 1, 0, 3);
    expect(debtPaid(book)).toBe(12);
  });

  it('how hard the Limb is changes the enemies, the reinforcements, the battle Ichor and the Tithe', () => {
    const at = (d: 'gentle' | 'hard' | 'cruel') => {
      const c = opened(signed('A B', d), 1, 0, 3);
      choose(c, 0);
      return c;
    };
    const [g, h, x] = [at('gentle'), at('hard'), at('cruel')];
    const o = (c: CampaignState) => c.offers[0];
    // The first contract is a lesson: the same on Gentle and Hard, as written; Cruel still adds to it.
    expect(o(g).story).toBe('ledges');
    expect(o(g).enemies).toEqual(STORY.ledges.enemies);
    expect(o(h).enemies).toEqual(STORY.ledges.enemies);
    expect(o(h).spawnRounds).toEqual(STORY.ledges.spawnRounds);
    expect(o(g).spawnRounds).toEqual(STORY.ledges.spawnRounds);
    expect(o(x).enemies.length).toBe(o(h).enemies.length + 1);
    expect(o(x).spawnRounds.length).toBe(o(h).spawnRounds.length + 2);
    // From the second contract on, each difficulty changes the fight.
    const second = (c: CampaignState) => {
      for (let k = 0; k < 8 && (c.offers[0]?.story === 'ledges' || !c.offers[0]); k++) {
        if (c.gateEvent) chooseGate(c, 0);
        else if (currentStep(c)?.kind === 'event') choose(c, 0);
        else if (currentStep(c)?.kind === 'optional') skipOptional(c);
        else finishBattle(c, win(startBattle(c)));
      }
      return c.offers[0];
    };
    const [g2, h2, x2] = [second(g), second(h), second(x)];
    expect(g2.story).toBe(h2.story);
    expect(g2.enemies.length).toBe(h2.enemies.length - 1);
    expect(x2.enemies.length).toBe(h2.enemies.length + 1);
    expect(battleFor(g, g2).options.ichor).toBe(RULES.battleIchorStart + 1);
    expect([tithe(g), tithe(h), tithe(x)]).toEqual([CAMPAIGN.firstTithe - 3, CAMPAIGN.firstTithe, CAMPAIGN.firstTithe + 3]);
    // The boss is never the enemy Gentle takes away.
    const boss = STORY.mother.enemies;
    expect(boss[0]).toBe('chalkMother');
  });

  it('the smuggler\'s child is followed by an inquisitor into the first battle', () => {
    const c = opened(signed('A B'), 4, 0, 3);
    choose(c, 0);
    expect(battleFor(c, c.offers[0]).scenario.enemies.some((e) => e.kind === 'inquisitor')).toBe(true);
  });
});

describe("the founder's background", () => {
  it('sets the debt within 20 of its base, the true figure, and a small edge', () => {
    for (const [i, base, truth] of [[0, 220, 30], [1, 300, 40], [2, 380, 50], [3, 260, 30], [4, 340, 40]] as const) {
      const c = fresh(11 + i);
      const before = { ...c.trust, ichor: c.ichor };
      choose(c, i);
      expect(Math.abs(c.debt - base)).toBeLessThanOrEqual(20);
      expect(c.trueDebt).toBe(truth);
      expect(currentEvent(c)).toBe('background');
      if (i === 3) expect(c.trust.pilgrims).toBe(before.pilgrims + 1);
      if (i === 4) expect([c.ichor, c.trust.church, c.shadowed]).toEqual([before.ichor + 2, before.church - 1, 1]);
      if (i === 0) expect(c.trust.barons).toBe(before.barons + 1);
      if (i === 1) expect(c.ichor).toBe(before.ichor + 1);
      if (i === 2) expect(c.trust.church).toBe(before.church + 1);
    }
  });

  it("Penn's paper shows the true figure", () => {
    const c = fresh(7);
    choose(c, 2);
    advanceTo(c, 'event', 'pennLedger');
    choose(c, 2);
    expect(charterLines(c)[0]).toMatch(/50 marks/);
  });
});

describe('classes opened by the story', () => {
  const at = (c: CampaignState, id: string) => {
    for (let i = 0; i < 40 && currentEvent(c) !== id; i++) {
      const st = currentStep(c);
      if (st?.kind === 'event') choose(c, 0);
      else return false;
    }
    return currentEvent(c) === id;
  };

  it('the company starts with the first three classes only, and holds four', () => {
    const c = newCampaign(5);
    expect(openClasses(c)).toEqual(['warden', 'leech', 'tithe']);
    expect(c.starters!.every((m) => ['warden', 'leech', 'tithe'].includes(m.kind))).toBe(true);
    expect(CAMPAIGN.rosterSize).toBe(4);
  });

  it('keeping Coyle\'s secret sends a Scaffold-Gunner to the gate', () => {
    const c = newCampaign(5);
    skipSetup(c);
    c.flags.tookBribe = false;
    // Jump straight to the skim scene.
    c.step = ACT_1.findIndex((s) => s.kind === 'event' && s.id === 'skim');
    const bribe = EVENTS.skim.choices.findIndex((x) => x.effect.flag === 'tookBribe');
    choose(c, bribe);
    expect(c.unlocked).toEqual(['gunner']);
    expect(c.candidates[0].kind).toBe('gunner');
    expect(c.ledger.some((l) => l.text.includes('Scaffold-Gunners can now be signed'))).toBe(true);
    refreshCandidates(c);
    expect(c.candidates.map((m) => m.kind)).toContain('gunner');
  });

  it('reporting Coyle opens nothing unless the Tally held his holdfast', () => {
    const c = newCampaign(6);
    skipSetup(c);
    c.step = ACT_1.findIndex((s) => s.kind === 'event' && s.id === 'skim');
    choose(c, EVENTS.skim.choices.findIndex((x) => x.effect.flag === 'reportedCoyle'));
    expect(c.unlocked ?? []).toEqual([]);
    const d = newCampaign(6);
    skipSetup(d);
    d.flags.roadHoldfast = true;
    d.step = ACT_1.findIndex((s) => s.kind === 'event' && s.id === 'skim');
    choose(d, EVENTS.skim.choices.findIndex((x) => x.effect.flag === 'reportedCoyle'));
    expect(d.unlocked).toEqual(['gunner']);
  });

  it('sparing the Chalk Mother opens the Chalk-Binder; the leak opens the Lamplighter', () => {
    const c = newCampaign(7);
    skipSetup(c);
    c.step = ACT_1.findIndex((s) => s.kind === 'event' && s.id === 'motherFate');
    choose(c, EVENTS.motherFate.choices.findIndex((x) => x.effect.flag === 'motherSpared'));
    expect(c.unlocked).toEqual(['binder']);
    expect(at(c, 'leak')).toBe(true);
    choose(c, EVENTS.leak.choices.findIndex((x) => !x.when || x.when(c.flags)));
    expect(c.unlocked).toEqual(['binder', 'lamplighter']);
  });
});

describe('classes remembered from earlier companies', () => {
  it('offers two debtors of each remembered class among the first three, but signs the first three classes by default', () => {
    const c = newCampaign(9, ['lamplighter', 'gunner']);
    expect([...new Set(c.starters!.map((m) => m.kind))]).toEqual(['warden', 'leech', 'tithe', 'gunner', 'lamplighter']);
    const d = newCampaign(9, ['lamplighter', 'gunner']);
    for (let i = 0; i < 5 && d.starters; i++) {
      if (currentSetup(d)) skipSetup(d);
      else choose(d, 0);
    }
    expect(d.members.map((m) => m.kind)).toEqual(['warden', 'leech', 'tithe']);
  });

  it('lets the player sign any three, no two of a class, and fills empty places from the first classes', () => {
    const c = newCampaign(9, ['gunner', 'binder', 'lamplighter']);
    for (let i = 0; i < 5 && currentSetup(c) !== 'squad'; i++) {
      if (currentSetup(c)) skipSetup(c);
      else choose(c, 0);
    }
    const s = c.starters!;
    const pick = (k: string, n = 0) => s.filter((m) => m.kind === k)[n].id;
    pickStarters(c, [pick('gunner'), pick('gunner', 1), pick('binder')]);
    expect(c.members.map((m) => m.kind)).toEqual(['gunner', 'binder', 'warden']);
  });

  it('a remembered class is not open for recruiting until the story opens it again', () => {
    const c = newCampaign(9, ['gunner']);
    expect(openClasses(c)).toEqual(['warden', 'leech', 'tithe']);
  });
});

describe('ranks', () => {
  it('a member reaches Blooded after 2 battles and Hardened after 5, picking one of two upgrades each time', () => {
    const c = fresh(11);
    const m = c.members[0];
    expect(pendingRank(m)).toBe(0);
    m.battles = 2;
    expect(promotionChoices(m)).toEqual(CLASS_UPGRADES[m.kind][0]);
    expect(waitingPromotion(c)?.id).toBe(m.id);
    expect(canTakeContract(c)).toBe(false);
    const hp = m.maxHp;
    expect(promote(c, m.id, CLASS_UPGRADES[m.kind][1][0])).toBe(false);
    expect(promote(c, m.id, CLASS_UPGRADES[m.kind][0][0])).toBe(true);
    expect(m.maxHp).toBe(hp + RANK_HP + (UPGRADES[CLASS_UPGRADES[m.kind][0][0]].hp ?? 0));
    expect(rankOf(m)).toBe(1);
    expect(waitingPromotion(c)).toBeUndefined();
    m.battles = 5;
    expect(promotionChoices(m)).toEqual(CLASS_UPGRADES[m.kind][1]);
    promote(c, m.id, CLASS_UPGRADES[m.kind][1][1]);
    expect(rankOf(m)).toBe(2);
    m.battles = 20;
    expect(pendingRank(m)).toBe(0);
  });

  it('surviving a battle counts toward rank and the report says who was promoted; the bench does not', () => {
    const c = fresh(12);
    advanceTo(c, 'story');
    c.ichor = 20;
    recruit(c, c.candidates[0].id);
    const bench = c.members.find((m) => !m.inSquad)!;
    for (const m of c.members) m.battles = 1;
    const t = takeContract(ready(c), c.offers[0].id)!;
    const b = createBattle(t.scenario, t.seed, t.options).state;
    for (const u of b.units) if (u.side === 'enemy') u.dead = true;
    b.phase = 'won';
    finishBattle(c, b);
    expect(c.report!.promoted!.map((p) => p.rank)).toEqual(['Blooded', 'Blooded', 'Blooded']);
    expect(bench.battles).toBe(1);
    expect(c.ledger.some((l) => l.text.includes('is Blooded'))).toBe(true);
  });

  it('a member who sits a battle out rests 1 Quieting off; those who fought keep theirs', () => {
    const c = fresh(14);
    advanceTo(c, 'story');
    c.ichor = 20;
    recruit(c, c.candidates[0].id);
    const bench = c.members.find((m) => !m.inSquad)!;
    const fighter = c.members.find((m) => m.inSquad)!;
    bench.quieting = 3;
    fighter.quieting = 2;
    finishBattle(c, win(startBattle(c)));
    expect(bench.quieting).toBe(3 - CAMPAIGN.benchCalm);
    expect(fighter.quieting).toBe(2);
    expect(c.report!.calmed).toEqual([{ name: bench.name, quieting: 3 - CAMPAIGN.benchCalm }]);
    expect(c.report!.back.find((m) => m.name === fighter.name)!.quieting).toBe(2);
  });

  it('upgrades reach the battle: Light Feet moves further', () => {
    const c = fresh(13);
    advanceTo(c, 'story');
    const tithe = c.members.find((m) => m.kind === 'tithe')!;
    tithe.battles = 5;
    tithe.upgrades = ['longHook', 'fleet'];
    const t = takeContract(ready(c), c.offers[0].id)!;
    const opt = t.options.members!.find((m) => m.memberId === tithe.id)!;
    expect(opt.upgrades).toEqual(['longHook', 'fleet']);
    expect(opt.mods?.move).toBe(1);
  });

  it('Tam and Brannoc join Blooded with their upgrade picked', () => {
    expect(STORY_MEMBERS.tam.upgrade).toBe('deepDrain');
    expect(STORY_MEMBERS.brannoc.upgrade).toBe('heavyHands');
  });
});

/** Pick the first upgrade for anyone with a promotion waiting, so the next battle can be taken. */
function ready(c: CampaignState): CampaignState {
  // Gate events have their own tests; here they're waved past unanswered.
  c.gateEvent = null;
  for (const m of c.members) while (promotionChoices(m).length) promote(c, m.id, promotionChoices(m)[0]);
  return c;
}

describe('striking a member from the Ledger', () => {
  /** A company at the gate with a full roster of four. */
  function four(seed = 31): CampaignState {
    const c = fresh(seed);
    // Through the opening to the first contract.
    for (let i = 0; i < 12; i++) if (!plainOpening(c) && !choose(c, 0)) break;
    c.ichor = 99;
    refreshCandidates(c);
    while (c.members.length < CAMPAIGN.rosterSize && c.candidates.length) recruit(c, c.candidates[0].id);
    return c;
  }

  /** Make the others plain (no Orphan, no Executioner) and steady, so the numbers read straight. */
  const plain = (c: CampaignState) => c.members.forEach((m) => ((m.trait = 'drunkard' as typeof m.trait), (m.dread = 1), (m.quieting = 0), (m.wounds = [])));

  it('a member who fought: 20 marks, and the rest take 1 Dread at once; no keepsake is made', () => {
    const c = four();
    plain(c);
    const m = c.members[1];
    m.battles = 2;
    const debt = c.debt;
    expect(cantStrike(c, m)).toBeNull();
    expect(strikeTerms(c, m).leaving).toBe('member');
    expect(strikeFromLedger(c, m.id)).toBe(true);
    expect(c.members.some((x) => x.id === m.id)).toBe(false);
    expect(c.debt).toBe(debt + CAMPAIGN.strikeDebt);
    expect(c.members.every((o) => o.dread === 2)).toBe(true);
    expect(c.gone?.at(-1)).toMatchObject({ name: m.name, how: 'was struck from the Ledger' });
    expect(c.relics).toHaveLength(0);
  });

  it('a stranger who never fought costs little and unsettles no one', () => {
    const c = four(35);
    plain(c);
    const m = c.members[3];
    m.battles = 0;
    const t = strikeTerms(c, m);
    expect(t.leaving).toBe('stranger');
    expect(t.debt).toBe(CAMPAIGN.strikeDebtStranger);
    expect(Object.values(t.dread).every((d) => d === 0)).toBe(true);
  });

  it('a veteran costs by rank and shakes the company; an Orphan takes it harder, an Executioner not at all', () => {
    const c = four(36);
    plain(c);
    const [m, orphan, exec] = c.members;
    m.battles = 6;
    m.upgrades = [CLASS_UPGRADES[m.kind][0][0]];
    orphan.trait = 'orphan';
    exec.trait = 'executioner';
    const t = strikeTerms(c, m);
    expect(t.leaving).toBe('veteran');
    expect(t.debt).toBe(CAMPAIGN.strikeDebt + CAMPAIGN.strikeDebtPerRank);
    expect(t.dread[orphan.id]).toBe(CAMPAIGN.strikeDread.veteran + CAMPAIGN.strikeOrphanDread);
    expect(t.dread[exec.id]).toBe(0);
    expect(t.dread[c.members[3].id]).toBe(CAMPAIGN.strikeDread.veteran);
  });

  it('letting go someone one Ichor from chalk, or badly hurt, is a mercy: the rest are steadied', () => {
    const c = four(37);
    plain(c);
    const m = c.members[0];
    m.battles = 3;
    m.quieting = RULES.maxQuieting - 1;
    expect(strikeTerms(c, m).leaving).toBe('mercy');
    strikeFromLedger(c, m.id);
    expect(c.members.every((o) => o.dread === 0)).toBe(true);
  });

  it('the Church takes the Faithless back cheaper, and a carried keepsake is left behind', () => {
    const c = four(32);
    plain(c);
    const m = c.members[2];
    m.battles = 2;
    m.trait = 'faithless';
    m.relic = 'bone dice of Aldo Marl';
    expect(strikeTerms(c, m).debt).toBe(CAMPAIGN.strikeDebt - CAMPAIGN.strikeDebtFaithless);
    strikeFromLedger(c, m.id);
    expect(c.relics).toContain('bone dice of Aldo Marl');
  });

  it('never leaves fewer than three to fight, and waits while the Tithe is due', () => {
    const c = four(33);
    c.titheDue = true;
    expect(cantStrike(c, c.members[0])).toMatch(/Tithe/);
    c.titheDue = false;
    strikeFromLedger(c, c.members[0].id);
    expect(c.members).toHaveLength(CAMPAIGN.squadSize);
    expect(cantStrike(c, c.members[0])).toMatch(/at least 3/);
    expect(strikeFromLedger(c, c.members[0].id)).toBe(false);
  });

  it('a story member struck from the Ledger is gone from the story too, and remembered that way', () => {
    const c = four(34);
    const m = c.members[0];
    m.story = 'tam';
    strikeFromLedger(c, m.id);
    expect(c.flags.tamDead).toBe(true);
    expect(c.flags.tamStruck).toBe(true);
    expect(c.ledger.some((e) => e.text.startsWith(`${m.name} is struck from the Ledger. He goes home to his uncle`))).toBe(true);
  });
});

describe('elites', () => {
  it('side work late in the act has an elite, Cruel more; never the Chalk Mother', () => {
    const c = fresh(41);
    makeOffers(c);
    expect(c.offers.every((o) => !o.elites?.length)).toBe(true);
    c.contractsDone = CAMPAIGN.eliteFrom;
    makeOffers(c);
    expect(c.offers.every((o) => o.elites?.length === 1)).toBe(true);
    c.difficulty = 'cruel';
    makeOffers(c);
    expect(c.offers.every((o) => o.elites?.length === 2)).toBe(true);
    // The elite is placed with its extra on the battle's enemy.
    const { scenario } = battleFor(c, c.offers[0]);
    expect(scenario.enemies.filter((e) => e.elite)).toHaveLength(2);
  });

  it('story battles later in the act have one elite on Hard and Cruel, none on Gentle, never the Chalk Mother', () => {
    const c = fresh(41);
    expect(storyContract(c, 'lanternRoad').elites ?? []).toHaveLength(0);
    c.contractsDone = CAMPAIGN.eliteFrom;
    for (const d of ['hard', 'cruel'] as const) {
      c.difficulty = d;
      expect(storyContract(c, 'lanternRoad').elites).toHaveLength(1);
      const mother = storyContract(c, 'mother');
      for (const e of mother.elites ?? []) expect(mother.enemies[e.at]).not.toBe('chalkMother');
    }
    c.difficulty = 'gentle';
    expect(storyContract(c, 'lanternRoad').elites ?? []).toHaveLength(0);
  });
});

describe('side work on pieced boards', () => {
  it('some side jobs come on a board from pieces, fought on that board, in a place the company may work', () => {
    let pieced = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const c = fresh(seed);
      makeOffers(c);
      for (const o of c.offers) {
        if (!o.layout) continue;
        pieced++;
        // Hand-made maps the company has not reached are never the place of a pieced board.
        expect(['rib-hollow', 'tapping-ledges']).toContain(o.mapId);
        const { scenario } = battleFor(c, o);
        expect(scenario.map).toEqual(o.layout.map);
        expect(scenario.name).toBe(o.layout.name);
      }
      expect(c.offers[0].mapId).not.toBe(c.offers[1].mapId);
    }
    expect(pieced).toBeGreaterThan(10);
  });
});

describe('gate events', () => {
  /** A company at the gate with its first contract posted. */
  function atGate(seed = 5): CampaignState {
    const c = fresh(seed);
    advanceTo(c, 'story');
    return c;
  }

  it('happen now and then on coming back from a battle, never two close together, each once a run', () => {
    const seen: string[] = [];
    let any = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const c = atGate(seed);
      const at: number[] = [];
      for (let k = 0; k < 8 && c.phase === 'gate'; k++) {
        c.contractsDone++;
        c.gateEvent = null;
        rollGateEvent(c);
        const ge = c.gateEvent as CampaignState['gateEvent'];
        if (ge) at.push(c.contractsDone), seen.push(ge.id);
      }
      any += at.length;
      for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeGreaterThanOrEqual(CAMPAIGN.gateEventGap);
      expect(new Set(c.gateSeen).size).toBe(c.gateSeen?.length ?? 0);
    }
    expect(any).toBeGreaterThan(20);
    expect(new Set(seen).size).toBeGreaterThan(4);
  });

  it('never during the Tithe or a story scene, and the next contract waits for the choice', () => {
    const c = atGate();
    c.titheDue = true;
    for (let i = 0; i < 30; i++) rollGateEvent(c);
    expect(c.gateEvent).toBeFalsy();
    c.titheDue = false;
    startGateEvent(c, 'debtor');
    expect(canTakeContract(c)).toBe(false);
    chooseGate(c, 2);
    expect(canTakeContract(c)).toBe(true);
  });

  it('a gift costs Ichor and steadies everyone; a choice the company cannot pay for cannot be taken', () => {
    const c = atGate();
    for (const m of c.members) m.dread = 2;
    c.ichor = 1;
    startGateEvent(c, 'debtor');
    expect(gateChoiceOpen(c, 0)).toBe(false);
    expect(chooseGate(c, 0)).toBe(false);
    c.ichor = 5;
    expect(chooseGate(c, 0)).toBe(true);
    expect(c.ichor).toBe(3);
    expect(c.members.every((m) => m.dread === 1)).toBe(true);
    expect(c.ledger[0].text).toContain('Aldo Prentice');
    expect(c.gateEvent).toBeNull();
  });

  it('a fight costs blood but never a life; names go into the words', () => {
    const c = atGate();
    startGateEvent(c, 'brawl');
    const who = c.members.find((m) => m.id === c.gateEvent!.who)!;
    who.hp = 2;
    expect(gateWords(c, GATE_EVENTS.brawl.text[0])).toContain(who.name.split(' ')[0]);
    chooseGate(c, 2);
    expect(who.hp).toBe(1);
    expect(c.ledger[0].text).toContain(who.name.split(' ')[0]);
  });

  it('only a founder who kept accounts can check the auditor\'s sums', () => {
    const c = atGate();
    startGateEvent(c, 'audit');
    expect(gateChoiceOpen(c, 2)).toBe(false);
    c.background = 'clerk';
    const before = c.debt;
    expect(chooseGate(c, 2)).toBe(true);
    expect(c.debt).toBe(before - 10);
  });

  it('the Pilgrims ease the most Quieted member; the widow\'s hook waits for the next recruit', () => {
    const c = atGate();
    c.members[1].quieting = 2;
    startGateEvent(c, 'cistern');
    expect(c.gateEvent!.who).toBe(c.members[1].id);
    chooseGate(c, 0);
    expect(c.members[1].quieting).toBe(1);
    c.ichor = 5;
    startGateEvent(c, 'widow');
    chooseGate(c, 0);
    expect(c.relics).toContain('Tapping hook of a Ledges man');
  });
});

describe('unspent battle Ichor', () => {
  it('is bottled and brought home after a won battle, one for every two left', () => {
    const c = fresh(11);
    advanceTo(c, 'story');
    const b = win(startBattle(c));
    b.ichor = 5;
    const before = c.ichor;
    finishBattle(c, b);
    const bottled = Math.floor(5 / CAMPAIGN.bottleEvery);
    expect(c.report!.pay.bottled).toBe(bottled);
    expect(c.ichor).toBe(before + c.report!.pay.total);
    expect(c.report!.pay.total).toBe(c.report!.pay.base + c.report!.pay.bonus - c.report!.pay.docked + bottled);
    expect(c.ledger.some((l) => /bottled/.test(l.text))).toBe(true);
  });
});

describe('the Ledger keeps the time', () => {
  it('a new day starts in the morning and the bells only move on', async () => {
    const { bellFor } = await import('../src/core/campaign');
    const first = bellFor(undefined, 1, 'The Tally is founded.');
    expect(first).toBeGreaterThanOrEqual(6);
    expect(first).toBeLessThanOrEqual(8);
    let last = { day: 1, bell: first, text: '' };
    for (let i = 0; i < 40; i++) {
      const b = bellFor(last, 1, `line ${i}`);
      expect(b).toBeGreaterThanOrEqual(last.bell);
      expect(b).toBeLessThanOrEqual(22);
      last = { day: 1, bell: b, text: '' };
    }
    expect(bellFor(last, 3, 'Back from the ledges.')).toBeLessThanOrEqual(8);
  });
});

describe('the founder\'s name', () => {
  it('no debtor waiting shares the founder\'s first name', async () => {
    const { newCampaign, sign } = await import('../src/core/campaign');
    const c = newCampaign(11);
    const first = (c.starters ?? [])[0].name.split(' ')[0];
    sign(c, `${first} Holt`, 'hard');
    const all = [...c.members, ...(c.candidates ?? []), ...(c.starters ?? [])];
    expect(all.some((m) => m.name.split(' ')[0] === first)).toBe(false);
  });
});

describe('the first contract is a lesson', () => {
  it('Tam struck down on the ledges is carried off hurt, not killed: the pay is docked, the story keeps him', async () => {
    const { kill } = await import('../src/core/effects');
    const c = fresh(21);
    advanceTo(c, 'story', 'ledges');
    const b = startBattle(c);
    const tam = b.units.filter((u) => u.side === 'neutral')[1];
    kill({ s: b, events: [] }, tam, 'slain');
    expect(tam.deathCause).toBe('taken');
    finishBattle(c, win(b));
    expect(c.flags.tamDied).toBeFalsy();
    expect(c.flags.tamHurt).toBe(true);
    expect(c.report!.pay.docked).toBeGreaterThan(0);
    expect(c.ledger.some((l) => l.text.includes('carried off the ledges'))).toBe(true);
  });
});

describe('a lost battle', () => {
  const lose = (b: BattleState) => {
    const sq = b.units.filter((u) => u.side === 'squad');
    sq[0].dead = true;
    sq[0].deathCause = 'slain';
    b.phase = 'lost';
    return b;
  };
  it('on Hard the company limps home: the dead stay dead, debt and trust are charged, the same fight waits', async () => {
    const { retryBattle } = await import('../src/core/campaign');
    const c = fresh(31);
    advanceTo(c, 'story', 'ledges');
    const members = c.members.length;
    const debt = c.debt;
    const b = startBattle(c);
    finishBattle(c, lose(b));
    expect(c.phase).toBe('gate');
    expect(c.members.length).toBe(members - 1);
    expect(c.debt).toBe(debt + CAMPAIGN.failedContract);
    expect(c.report!.limped).toBeTruthy();
    expect(c.report!.canRetry).toBe(false);
    expect(retryBattle(c)).toBeNull();
    expect(c.offers[0].story).toBe('ledges');
    expect(c.offers[0].retake).toBe(true);
    expect(currentStep(c)).toEqual({ kind: 'story', id: 'ledges' });
    // A second loss in the same chapter ends it.
    finishBattle(c, lose(startBattle(c)));
    expect(c.phase).toBe('over');
  });
  it('on Gentle it can be fought again from the start, as if it never happened', async () => {
    const { retryBattle } = await import('../src/core/campaign');
    const c = newCampaign(32);
    sign(c, 'Una Voss', 'gentle');
    advanceTo(c, 'story', 'ledges');
    const names = c.members.map((m) => m.name);
    const debt = c.debt;
    finishBattle(c, lose(startBattle(c)));
    expect(c.report!.canRetry).toBe(true);
    const id = retryBattle(c);
    expect(id).not.toBeNull();
    expect(c.members.map((m) => m.name)).toEqual(names);
    expect(c.debt).toBe(debt);
    expect(c.offers.some((o) => o.id === id)).toBe(true);
  });
  it('on Cruel one lost battle ends the Tally', () => {
    const c = newCampaign(33);
    sign(c, 'Una Voss', 'cruel');
    advanceTo(c, 'story', 'ledges');
    finishBattle(c, lose(startBattle(c)));
    expect(c.phase).toBe('over');
  });
});
