import { createBattle, endTurn } from '../src/core/battle';
import {
  CAMPAIGN,
  deferTithe,
  finishBattle,
  makeOffers,
  newCampaign,
  payTitheBlood,
  payTitheIchor,
  recruit,
  takeContract,
  tithe,
  tonic,
  type CampaignState,
} from '../src/core/campaign';
import type { BattleState } from '../src/core/types';

/** Start the first offered contract and return the battle, as the game would. */
function startBattle(c: CampaignState): BattleState {
  const t = takeContract(c, c.offers[0].id)!;
  return createBattle(t.scenario, t.seed, t.options).state;
}

/** Win a battle instantly by removing every enemy and reinforcement. */
function win(b: BattleState): BattleState {
  for (const u of b.units) if (u.side === 'enemy') u.dead = true;
  b.spawns = [];
  b.phase = 'won';
  return b;
}

describe('a new company', () => {
  it('starts with three members, the starting Ichor and debt, and two rival offers', () => {
    const c = newCampaign(7);
    expect(c.members).toHaveLength(3);
    expect(c.ichor).toBe(CAMPAIGN.startingIchor);
    expect(c.debt).toBe(CAMPAIGN.startingDebt);
    expect(c.offers.map((o) => o.giver)).toEqual(['church', 'barons']);
    expect(c.ledger.length).toBeGreaterThan(0);
  });
});

describe('the Ichor economy', () => {
  it('contracts pay within the reward range', () => {
    const c = newCampaign(11);
    for (let i = 0; i < 20; i++) {
      makeOffers(c);
      for (const o of c.offers) {
        expect(o.reward).toBeGreaterThanOrEqual(CAMPAIGN.rewardMin);
        expect(o.reward).toBeLessThanOrEqual(CAMPAIGN.rewardMax);
      }
    }
  });

  it('at average pay, a company that never spends Ichor ends the second Tithe poorer than it started', () => {
    const pay = (CAMPAIGN.rewardMin + CAMPAIGN.rewardMax) / 2;
    const afterFirst = CAMPAIGN.startingIchor + CAMPAIGN.contractsPerTithe * pay - CAMPAIGN.firstTithe;
    const afterSecond = afterFirst + CAMPAIGN.contractsPerTithe * pay - (CAMPAIGN.firstTithe + CAMPAIGN.titheIncrease);
    // So every Ichor spent in battle, on a tonic or on a recruit, is taken from the Tithe.
    expect(afterFirst).toBeGreaterThanOrEqual(0);
    expect(afterSecond).toBeLessThan(CAMPAIGN.startingIchor);
  });
});

describe('battles carry over', () => {
  it('the squad enters battle with its current HP, Dread and Quieting, and at most 5 Ichor', () => {
    const c = newCampaign(7);
    c.members[0].hp = 5;
    c.members[0].quieting = 2;
    const b = startBattle(c);
    const u = b.units.find((x) => x.memberId === c.members[0].id)!;
    expect(u.hp).toBe(5);
    expect(u.quieting).toBe(2);
    expect(b.ichor).toBe(CAMPAIGN.battleIchor);
  });

  it('spent Ichor leaves the stock; the reward, rest and trust apply after a win', () => {
    const c = newCampaign(7);
    const reward = c.offers[0].reward;
    const b = startBattle(c);
    b.ichor -= 2;
    const hurt = b.units.find((u) => u.side === 'squad')!;
    hurt.hp = 2;
    finishBattle(c, win(b));
    expect(c.ichor).toBe(CAMPAIGN.startingIchor - 2 + reward);
    const m = c.members.find((x) => x.id === hurt.memberId)!;
    expect(m.hp).toBe(Math.min(m.maxHp, 2 + Math.ceil(m.maxHp * CAMPAIGN.restHealFraction)));
    expect(c.trust.church).toBe(1);
    expect(c.debt).toBe(CAMPAIGN.startingDebt - CAMPAIGN.debtPaidPerContract);
  });

  it('a fallen member is struck from the Ledger and leaves a relic for the next recruit', () => {
    const c = newCampaign(7);
    const b = startBattle(c);
    const dead = b.units.find((u) => u.side === 'squad')!;
    dead.dead = true;
    dead.deathCause = 'fell';
    finishBattle(c, win(b));
    expect(c.members).toHaveLength(2);
    expect(c.ledger.some((e) => e.struck)).toBe(true);
    expect(c.relics).toHaveLength(1);
    recruit(c, 'warden');
    const fresh = c.members[2];
    expect(fresh.relic).not.toBeNull();
    expect(fresh.maxHp).toBe(12 + CAMPAIGN.relicHp);
  });

  it('losing the battle ends the campaign', () => {
    const c = newCampaign(7);
    const b = startBattle(c);
    let guard = 0;
    while (b.phase === 'player' && guard++ < 40) endTurn(b);
    finishBattle(c, b);
    expect(c.phase).toBe('over');
  });
});

describe('the Tithe', () => {
  function threeContracts(): CampaignState {
    const c = newCampaign(7);
    for (let i = 0; i < CAMPAIGN.contractsPerTithe; i++) finishBattle(c, win(startBattle(c)));
    return c;
  }

  it('falls due every three contracts and blocks new contracts until settled', () => {
    const c = threeContracts();
    expect(c.titheDue).toBe(true);
    expect(takeContract(c, c.offers[0].id)).toBeNull();
  });

  it('paying in Ichor costs the Tithe and adds interest to the debt', () => {
    const c = threeContracts();
    const ichor = c.ichor;
    const debt = c.debt;
    expect(payTitheIchor(c)).toBe(true);
    expect(c.ichor).toBe(ichor - CAMPAIGN.firstTithe);
    expect(c.debt).toBe(debt + Math.round(debt * CAMPAIGN.debtInterest));
    expect(c.titheAmount).toBe(CAMPAIGN.firstTithe + CAMPAIGN.titheIncrease);
  });

  it('paying in blood gives up a member and raises Church trust', () => {
    const c = threeContracts();
    c.trust.church = 0;
    const church = c.trust.church;
    payTitheBlood(c, c.members[0].id);
    expect(c.members).toHaveLength(2);
    expect(c.trust.church).toBe(church + 1);
    expect(c.relics).toHaveLength(0);
  });

  it('deferring works once, doubles the next Tithe and sends an inquisitor after the company', () => {
    const c = threeContracts();
    expect(deferTithe(c)).toBe(true);
    expect(c.titheDoubled).toBe(true);
    expect(tithe(c)).toBe(CAMPAIGN.firstTithe * 2);
    expect(c.shadowed).toBe(CAMPAIGN.shadowBattles);
    const b = startBattle(c);
    expect(b.units.filter((u) => u.kind === 'inquisitor').length).toBeGreaterThan(0);
    c.titheDue = true;
    expect(deferTithe(c)).toBe(false);
  });
});

describe('Lantern Gate', () => {
  it('an Ichor tonic heals fully but adds Quieting', () => {
    const c = newCampaign(7);
    const m = c.members[0];
    m.hp = 1;
    expect(tonic(c, m.id)).toBe(true);
    expect(m.hp).toBe(m.maxHp);
    expect(m.quieting).toBe(1);
    expect(c.ichor).toBe(CAMPAIGN.startingIchor - CAMPAIGN.tonicCost);
  });

  it('cannot recruit past a full roster', () => {
    const c = newCampaign(7);
    expect(recruit(c, 'warden')).toBe(false);
  });

  it('the build ends after six contracts', () => {
    const c = newCampaign(7);
    while (c.contractsDone < CAMPAIGN.buildLength) {
      if (c.titheDue) {
        c.ichor += 20;
        payTitheIchor(c);
      }
      finishBattle(c, win(startBattle(c)));
    }
    if (c.titheDue) {
      c.ichor += 20;
      payTitheIchor(c);
    }
    expect(c.phase).toBe('complete');
  });
});
